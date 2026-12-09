import asyncio
import base64
import json
import tempfile
import threading
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock, patch

import httpx2 as httpx
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from google import genai
from PIL import Image

import app
from test_image_generation import completed_content, make_image_bytes


def alpha_image(alpha=0):
    buffer = BytesIO()
    image = Image.new("RGBA", (64, 64), (90, 120, 150, 255))
    image.putpixel((0, 0), (90, 120, 150, alpha))
    image.save(buffer, format="PNG")
    return buffer.getvalue()


class ImageToolsTests(unittest.TestCase):
    def setUp(self):
        self.output_dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(app, "OUTPUTS_DIR", self.output_dir))
        self.enterContext(patch.dict(app.os.environ))
        app.os.environ.pop("STORE", None)

    def test_transparency_checks_pixels_not_only_color_mode(self):
        for alpha, transparent in ((0, True), (128, True), (255, False)):
            with self.subTest(alpha=alpha):
                data = alpha_image(alpha)
                info = app.inspect_image(data)
                self.assertEqual((info["width"], info["height"], info["format"]), (64, 64, "PNG"))
                self.assertEqual(info["has_transparency"], transparent)
                output = app.save_output_image(data, info["mime_type"])
                saved = self.output_dir / Path(output).name
                self.assertEqual(saved.read_bytes(), data)
                thumb = saved.with_name(saved.name + app.THUMBNAIL_SUFFIX)
                self.assertEqual(app.inspect_image(thumb.read_bytes())["has_transparency"], transparent)
        self.assertEqual(len(list(self.output_dir.glob("*.png"))), 3)

    def test_upscale_dimension_boundaries_and_8k_gate(self):
        for width, height, allowed in (
            (16, 16, False), (512, 512, False), (1024, 1024, False),
            (1024, 2048, False), (1025, 2048, True),
            (2048, 2048, True), (4096, 512, True), (16384, 4096, True),
        ):
            with self.subTest(width=width, height=height):
                info = {"width": width, "height": height, "format": "PNG"}
                self.assertEqual(app.validate_upscale_input(info)["can_upscale_8k"], allowed)
                if allowed:
                    app.validate_upscale_input(info, "8K")
                else:
                    with self.assertRaises(HTTPException):
                        app.validate_upscale_input(info, "8K")
                app.validate_upscale_input(info, "4K")
        for width, height in ((15, 16), (16385, 4096), (8193, 8192), (512, 4097)):
            with self.subTest(width=width, height=height), self.assertRaises(HTTPException):
                app.validate_upscale_input({"width": width, "height": height, "format": "PNG"})
        for data in (b"not an image", b"\x89PNG\r\n\x1a\n"):
            with self.assertRaises(HTTPException):
                app.inspect_image(data)

    def test_sdk_serializes_background_without_unsupported_mime_options(self):
        for background in ("AUTO", "OPAQUE", "TRANSPARENT"):
            with self.subTest(background=background):
                def send(request, **_kwargs):
                    body = json.loads(request.content)
                    version = "v1" if background == "AUTO" else "v1beta"
                    self.assertEqual(request.url.path, f"/{version}/models/{app.NANO_BANANA_3_MODEL}:generateContent")
                    config = body["generationConfig"]["imageConfig"]
                    self.assertEqual(config, {"imageSize": "2K", **(
                        {} if background == "AUTO" else {"background": background}
                    )})
                    return httpx.Response(200, request=request, json=completed_content(
                        alpha_image()
                    ).model_dump(mode="json", by_alias=True, exclude_none=True))

                with patch.object(httpx.Client, "send", side_effect=send) as transport:
                    with genai.Client(api_key="test-only") as client:
                        app.generate_image_via_content(
                            client, app.NANO_BANANA_3_MODEL, "icon",
                            resolution="2K", background=background,
                        )
                self.assertEqual(transport.call_count, 1)

    def test_sdk_upscale_is_image_only_and_preserves_storage_and_alpha(self):
        for transparent, store in ((False, False), (True, False), (True, True)):
            with self.subTest(transparent=transparent, store=store):
                app.os.environ["STORE"] = " TRUE " if store else "false"
                data = alpha_image() if transparent else make_image_bytes(64, 64)
                output = data if transparent else make_image_bytes(128, 128, "JPEG")
                mime = "image/png" if transparent else "image/jpeg"
                response = completed_content(output, text=None)
                response.candidates[0].content.parts[0].inline_data.mime_type = mime

                def send(request, **_kwargs):
                    self.assertEqual(request.url.path, f"/v1beta/models/{app.NANO_BANANA_3_MODEL}:generateContent")
                    body = json.loads(request.content)
                    self.assertIs(body["store"], store)
                    parts = body["contents"][0]["parts"]
                    self.assertEqual(len(parts), 1)
                    self.assertEqual(base64.urlsafe_b64decode(parts[0]["inlineData"]["data"]), data)
                    self.assertNotIn("text", parts[0])
                    self.assertEqual(body["generationConfig"], {
                        "responseModalities": ["IMAGE"],
                        "imageConfig": {
                            "task": "UPSCALE", "imageSize": "4K",
                            **({"background": "TRANSPARENT"} if transparent else {}),
                        },
                    })
                    self.assertEqual(request.extensions["timeout"]["read"], 900)
                    return httpx.Response(200, request=request, json=response.model_dump(
                        mode="json", by_alias=True, exclude_none=True,
                    ))

                with patch.object(httpx.Client, "send", side_effect=send) as transport:
                    with patch.object(app, "get_genai_client", side_effect=lambda: genai.Client(api_key="test-only")):
                        result = app.upscale_image_sync(data, app.inspect_image(data), "4K")
                self.assertEqual(transport.call_count, 1)
                self.assertEqual(result["image_info"]["mime_type"], mime)
                self.assertEqual(result["image_info"]["has_transparency"], transparent)
                self.assertEqual((self.output_dir / Path(result["output_file"]).name).read_bytes(), output)

    def test_upscale_rejects_lost_alpha_or_incomplete_output(self):
        client = MagicMock()
        client.__enter__.return_value = client
        with patch.object(app, "get_genai_client", return_value=client):
            for response in (
                completed_content(alpha_image(255)),
                completed_content(None, "no image"),
                completed_content(alpha_image(), finish_reason="MAX_TOKENS"),
            ):
                with self.subTest(response=response):
                    client.models.generate_content.return_value = response
                    with self.assertRaises(RuntimeError):
                        data = alpha_image()
                        app.upscale_image_sync(data, app.inspect_image(data), "2K")
        self.assertEqual(list(self.output_dir.iterdir()), [])


class ImageToolsEndpointTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.output_dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(app, "OUTPUTS_DIR", self.output_dir))
        self.enterContext(patch.dict(app.image_chat_sessions, {}, clear=True))
        self.enterContext(patch.dict(app.image_jobs, {}, clear=True))
        self.enterContext(patch.object(app, "image_job_tasks", set()))
        self.client = MagicMock()
        self.client.__enter__.return_value = self.client
        self.enterContext(patch.object(app, "get_genai_client", return_value=self.client))
        self.client.models.generate_content.return_value = completed_content(alpha_image())

    async def test_background_is_inherited_and_can_be_reset_in_both_endpoints(self):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app.app), base_url="http://test") as client:
            for endpoint in ("text-to-image", "image-to-image"):
                files = {"files": ("test.png", alpha_image(), "image/png")} if endpoint == "image-to-image" else None
                response = await client.post(f"/api/{endpoint}", data={
                    "prompt": "icon", "background": "TRANSPARENT",
                }, files=files)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertTrue(response.json()["image_info"]["has_transparency"])
                session_id = response.json()["session_id"]
                response = await client.post(f"/api/{endpoint}", data={
                    "prompt": "blue", "is_new": "false", "session_id": session_id,
                })
                self.assertEqual(response.status_code, 200, response.text)
                config = self.client.models.generate_content.call_args.kwargs["config"]
                self.assertEqual(config.image_config.background, "TRANSPARENT")
                self.assertEqual(app.image_chat_sessions[session_id]["background"], "TRANSPARENT")
                response = await client.post(f"/api/{endpoint}", data={
                    "prompt": "scene", "is_new": "false", "session_id": session_id, "background": "AUTO",
                })
                self.assertEqual(response.status_code, 200, response.text)
                self.assertIsNone(self.client.models.generate_content.call_args.kwargs["config"].image_config.background)
                for model, background in (
                    (app.NANO_BANANA_21_MODEL, "TRANSPARENT"),
                    (app.OPENAI_FLARE_MODEL, "OPAQUE"),
                    (app.NANO_BANANA_3_MODEL, "invalid"),
                ):
                    response = await client.post(f"/api/{endpoint}", data={
                        "prompt": "bad", "model": model, "background": background,
                    }, files=files)
                    self.assertEqual(response.status_code, 400, response.text)

    async def test_upscale_job_lifecycle_and_metadata(self):
        loop_thread = threading.get_ident()
        worker_threads = []

        def generate(**_kwargs):
            worker_threads.append(threading.get_ident())
            return completed_content(alpha_image())

        self.client.models.generate_content.side_effect = generate
        files = {"files": ("input.png", alpha_image(), "image/png")}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app.app), base_url="http://test") as client:
            info = await client.post("/api/image-upscale/inspect", files=files)
            self.assertEqual(info.status_code, 200, info.text)
            self.assertTrue(info.json()["has_transparency"])
            self.assertFalse(info.json()["can_upscale_8k"])
            self.client.models.generate_content.assert_not_called()
            queued = await client.post("/api/image-jobs/upscale", files=files, data={"resolution": "4K"})
            self.assertEqual(queued.status_code, 202, queued.text)
            await asyncio.gather(*app.image_job_tasks)
            status = await client.get(f"/api/image-jobs/{queued.json()['job_id']}")
            self.assertEqual(status.json()["status"], "success", status.text)
            result = status.json()["result"]
            self.assertEqual(result["resolution"], "4K")
            filename = Path(result["output_file"]).name
            metadata = await client.get(f"/api/image-info/{filename}")
            self.assertEqual(metadata.json(), result["image_info"])
            self.assertNotEqual(worker_threads, [loop_thread])
            self.assertEqual(len(worker_threads), 1)
            self.client.models.generate_content.side_effect = ValueError("upstream failure")
            queued = await client.post("/api/image-jobs/upscale", files=files)
            await asyncio.gather(*app.image_job_tasks)
            failed = await client.get(f"/api/image-jobs/{queued.json()['job_id']}")
            self.assertEqual(failed.json()["status"], "error")
            self.assertEqual(failed.json()["detail"], "upstream failure")
            self.assertEqual((await client.get("/api/image-jobs/missing")).status_code, 404)
            self.assertEqual((await client.get("/api/image-info/missing.png")).status_code, 404)

    async def test_upscale_rejects_bad_requests_before_queueing(self):
        png = ("files", ("input.png", alpha_image(), "image/png"))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app.app), base_url="http://test") as client:
            for files, resolution in (
                ([png], "8K"), ([png], "1K"), ([png, png], "2K"),
                ([("files", ("bad.png", b"invalid", "image/png"))], "2K"),
                ([("files", ("bmp.png", make_image_bytes(64, 64, "BMP"), "image/png"))], "2K"),
            ):
                with self.subTest(resolution=resolution, count=len(files)):
                    response = await client.post("/api/image-jobs/upscale", files=files, data={"resolution": resolution})
                    self.assertEqual(response.status_code, 400, response.text)
            self.assertEqual((await client.post("/api/image-jobs/upscale")).status_code, 422)
        self.client.models.generate_content.assert_not_called()
        self.assertFalse(app.image_jobs)

    async def test_shared_job_runner_preserves_video_json_responses(self):
        async def operation():
            return JSONResponse({"status": "success", "output_file": "/outputs/video.mp4"})

        jobs, tasks = {}, set()
        job_id = app.start_generation_job(operation(), jobs, tasks)
        await asyncio.gather(*tasks)
        self.assertEqual(jobs[job_id]["status"], "success")
        self.assertEqual(jobs[job_id]["result"]["output_file"], "/outputs/video.mp4")


if __name__ == "__main__":
    unittest.main()

import json
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock, patch

import httpx2 as httpx
from google import genai
from PIL import Image

import app
from test_image_generation import completed_content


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


class ImageToolsEndpointTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.output_dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(app, "OUTPUTS_DIR", self.output_dir))
        self.enterContext(patch.dict(app.image_chat_sessions, {}, clear=True))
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


if __name__ == "__main__":
    unittest.main()

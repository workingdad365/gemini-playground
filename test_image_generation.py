import asyncio
import base64
import json
import tempfile
import threading
import unittest
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, patch

import httpx2 as httpx
from fastapi import HTTPException, UploadFile
from google import genai
from google.genai import types
from PIL import Image

import app


def completed_content(image_data=b"image", text="done", finish_reason="STOP"):
    parts = [types.Part(text=text)] if text else []
    if image_data:
        parts.append(types.Part(
            inline_data=types.Blob(data=image_data, mime_type="image/png"),
            thought_signature=b"image-signature",
        ))
    return types.GenerateContentResponse(candidates=[
        types.Candidate(
            content=types.Content(role="model", parts=parts),
            finish_reason=finish_reason,
        ),
    ])


class ImageGenerationTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(app.os.environ))
        app.os.environ.pop("STORE", None)
        self.client = Mock()
        self.response = completed_content()
        self.client.models.generate_content.return_value = self.response

    def generate(self, **kwargs):
        return app.generate_image_via_content(
            self.client, app.ADVANCED_MODEL, "test prompt", **kwargs
        )

    def test_all_image_models_disable_storage_and_preserve_inputs(self):
        for model in (app.NANO_BANANA_3_MODEL, app.NANO_BANANA_21_MODEL, app.STANDARD_MODEL, app.LITE_MODEL, app.ADVANCED_MODEL):
            with self.subTest(model=model):
                result = app.generate_image_via_content(
                    self.client, model, "test",
                    input_images=[(b"input", "image/png")],
                    aspect_ratio="16:9", resolution="1K",
                )
                self.assertEqual(result[1:], (b"image", "image/png", "done"))
                body = self.client.models.generate_content.call_args.kwargs
                self.assertEqual(body["model"], model)
                self.assertIs(body["config"].store, False)
                self.assertEqual(body["config"].response_modalities, ["TEXT", "IMAGE"])
                self.assertEqual(body["config"].image_config.image_size, "1K")
                self.assertEqual(body["config"].image_config.aspect_ratio, "16:9")
                self.assertEqual(body["config"].http_options.timeout, 900000)
                self.assertEqual(body["config"].http_options.retry_options.attempts, 1)
                self.assertEqual(body["contents"][0].parts[0].inline_data.data, b"input")
                self.assertEqual(body["contents"][0].parts[1].text, "test")
                self.assertEqual([item.role for item in result[0]], ["user", "model"])
        self.client.interactions.create.assert_not_called()
        self.client.interactions.get.assert_not_called()

    def test_resolution_mapping(self):
        for resolution, expected in (("0.5K", "512"), ("1K", "1K"), ("2K", "2K"), ("4K", "4K")):
            with self.subTest(resolution=resolution):
                self.generate(resolution=resolution)
                config = self.client.models.generate_content.call_args.kwargs["config"]
                self.assertEqual(config.image_config.image_size, expected)

    def test_multiturn_preserves_full_model_content_and_added_references(self):
        model_content = self.response.candidates[0].content
        model_content.parts.insert(0, types.Part(text="internal thought", thought=True))
        model_content.parts.insert(1, types.Part(
            inline_data=types.Blob(data=b"draft image", mime_type="image/png"), thought=True,
        ))
        first_history, image, _, text = self.generate(input_images=[(b"original", "image/png")])
        self.assertEqual((image, text), (b"image", "done"))
        self.assertIs(first_history[1], model_content)
        result = self.generate(history=first_history, input_images=[(b"extra", "image/jpeg")])
        body = self.client.models.generate_content.call_args.kwargs
        self.assertEqual(len(first_history), 2)
        self.assertEqual(len(result[0]), 4)
        self.assertEqual([item.role for item in body["contents"]], ["user", "model", "user"])
        self.assertEqual(body["contents"][0].parts[0].inline_data.data, b"original")
        self.assertIs(body["contents"][1], model_content)
        self.assertEqual(body["contents"][1].parts[-1].thought_signature, b"image-signature")
        self.assertEqual(body["contents"][2].parts[0].inline_data.data, b"extra")
        self.assertIs(body["config"].store, False)

    def test_failed_generation_preserves_history_and_is_not_retried(self):
        history = self.generate()[0]
        for error in (ConnectionError("server disconnected"), ValueError("API_KEY_INVALID")):
            with self.subTest(error=error):
                self.client.models.generate_content.reset_mock()
                self.client.models.generate_content.side_effect = error
                with self.assertRaises(type(error)):
                    self.generate(history=history)
                self.assertEqual(len(history), 2)
                self.client.models.generate_content.assert_called_once()

    def test_incomplete_or_blocked_response_does_not_return_partial_output(self):
        for reason in ("MAX_TOKENS", "SAFETY", "IMAGE_SAFETY", "OTHER", None):
            with self.subTest(reason=reason):
                self.client.models.generate_content.return_value = completed_content(finish_reason=reason)
                with self.assertRaises(RuntimeError):
                    self.generate()

    def test_empty_and_thought_only_responses_fail(self):
        for response in (
            types.GenerateContentResponse(),
            types.GenerateContentResponse(prompt_feedback={"block_reason": "SAFETY"}),
            types.GenerateContentResponse(candidates=[types.Candidate(finish_reason="STOP")]),
            completed_content(None, None),
            types.GenerateContentResponse(candidates=[types.Candidate(
                finish_reason="STOP",
                content=types.Content(parts=[types.Part(text="thought", thought=True)]),
            )]),
        ):
            with self.subTest(response=response):
                self.client.models.generate_content.return_value = response
                with self.assertRaises(RuntimeError):
                    self.generate()

    def test_text_only_response_is_preserved(self):
        self.client.models.generate_content.return_value = completed_content(None, "text only")
        result = self.generate()
        self.assertEqual(result[1:], (None, "image/png", "text only"))
        self.assertEqual(result[0][-1].parts[0].text, "text only")

    def test_installed_sdk_uses_store_environment_and_replays_signatures(self):
        for model, resolution, api_version, value, expected_store in (
            (app.NANO_BANANA_3_MODEL, "2K", "v1", None, False),
            (app.NANO_BANANA_3_MODEL, "2K", "v1", "false", False),
            (app.NANO_BANANA_3_MODEL, "2K", "v1", "true", True),
            (app.NANO_BANANA_3_MODEL, "2K", "v1", " TRUE ", True),
            (app.NANO_BANANA_3_MODEL, "2K", "v1", "", False),
            (app.NANO_BANANA_3_MODEL, "2K", "v1", "invalid", False),
            (app.NANO_BANANA_3_MODEL, "8K", "v1beta", None, False),
            (app.NANO_BANANA_3_MODEL, "8K", "v1beta", "true", True),
            (app.NANO_BANANA_21_MODEL, "4K", "v1", None, False),
            (app.NANO_BANANA_21_MODEL, "4K", "v1", "true", True),
        ):
            with self.subTest(model=model, resolution=resolution, store=value):
                if value is None:
                    app.os.environ.pop("STORE", None)
                else:
                    app.os.environ["STORE"] = value
                requests = []

                def send(request, **_kwargs):
                    self.assertEqual(request.method, "POST")
                    self.assertEqual(request.url.path, f"/{api_version}/models/{model}:generateContent")
                    body = json.loads(request.content)
                    requests.append(body)
                    self.assertIs(body["store"], expected_store)
                    self.assertNotIn("store", body["generationConfig"])
                    self.assertNotIn("previous_interaction_id", body)
                    self.assertEqual(body["generationConfig"]["imageConfig"], {"aspectRatio": "16:9", "imageSize": resolution})
                    self.assertEqual(request.extensions["timeout"]["read"], 900)
                    return httpx.Response(
                        200, json=self.response.model_dump(mode="json", by_alias=True, exclude_none=True),
                        request=request,
                    )

                with patch.object(httpx.Client, "send", side_effect=send) as transport:
                    with genai.Client(api_key="test-only") as client:
                        first = app.generate_image_via_content(
                            client, model, "test",
                            input_images=[(b"original", "image/png")], aspect_ratio="16:9", resolution=resolution,
                        )
                        second = app.generate_image_via_content(
                            client, model, "edit", history=first[0],
                            input_images=[(b"extra", "image/jpeg")], aspect_ratio="16:9", resolution=resolution,
                        )
                self.assertEqual(transport.call_count, 2)
                self.assertEqual(second[1:], (b"image", "image/png", "done"))
                self.assertEqual(requests[1]["contents"][0], requests[0]["contents"][0])
                model_parts = requests[1]["contents"][1]["parts"]
                self.assertEqual(base64.b64decode(model_parts[-1]["inlineData"]["data"]), b"image")
                self.assertEqual(base64.b64decode(model_parts[-1]["thoughtSignature"]), b"image-signature")
                self.assertEqual(base64.b64decode(requests[1]["contents"][2]["parts"][0]["inlineData"]["data"]), b"extra")

    def test_installed_sdk_does_not_retry_generation_on_503(self):
        def send(request, **_kwargs):
            return httpx.Response(503, request=request, json={
                "error": {"code": 503, "message": "unavailable", "status": "UNAVAILABLE"},
            })
        with patch.object(httpx.Client, "send", side_effect=send) as transport:
            with genai.Client(api_key="test-only") as client:
                with self.assertRaises(genai.errors.ServerError):
                    app.generate_image_via_content(client, app.ADVANCED_MODEL, "test")
        self.assertEqual(transport.call_count, 1)


class ImageEndpointTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.dict(app.os.environ))
        app.os.environ.pop("STORE", None)
        self.output_dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(app, "OUTPUTS_DIR", self.output_dir))
        self.enterContext(patch.dict(app.image_chat_sessions, {}, clear=True))
        self.client = MagicMock()
        self.client.__enter__.return_value = self.client
        self.enterContext(patch.object(app, "get_genai_client", return_value=self.client))
        self.client.models.generate_content.return_value = completed_content(make_image_bytes(64, 64))

    async def test_default_model_and_resolution_in_both_http_endpoints(self):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app), base_url="http://test",
        ) as client:
            config = (await client.get("/api/config")).json()
            self.assertEqual(config["image_default_model"], "gemini-nano-banana-3")
            self.assertEqual(config["nano_banana_3_model"], "gemini-nano-banana-3")
            self.assertEqual(config["nano_banana_3_model_alias"], "Nano Banana 3")
            self.assertEqual(config["nano_banana_21_model"], "gemini-nano-banana-2.1")
            self.assertEqual(config["nano_banana_21_model_alias"], "Nano Banana 2.1")
            self.assertEqual(config["pricing"]["image_output"][app.NANO_BANANA_3_MODEL], {
                "1K": 0.0336, "2K": 0.0504, "4K": 0.1134, "8K": 0.3402,
            })
            for endpoint in ("text-to-image", "image-to-image"):
                with self.subTest(endpoint=endpoint):
                    files = {"files": ("test.png", b"input", "image/png")} if endpoint == "image-to-image" else None
                    response = await client.post(f"/api/{endpoint}", data={"prompt": "test"}, files=files)
                    self.assertEqual(response.status_code, 200, response.text)
                    body = self.client.models.generate_content.call_args.kwargs
                    self.assertEqual(body["model"], app.NANO_BANANA_3_MODEL)
                    self.assertEqual(body["config"].image_config.image_size, "2K")
                    self.assertIs(body["config"].store, False)
                    session_id = response.json()["session_id"]
                    history = app.image_chat_sessions[session_id]["history"]
                    response = await client.post(f"/api/{endpoint}", data={
                        "prompt": "edit", "is_new": "false", "session_id": session_id,
                    })
                    self.assertEqual(response.status_code, 200, response.text)
                    self.assertEqual(response.json()["session_id"], session_id)
                    body = self.client.models.generate_content.call_args.kwargs
                    self.assertEqual(body["contents"][:2], history)
                    self.assertEqual(body["contents"][2].parts[-1].text, "edit")
                    self.assertIs(body["config"].store, False)
                    self.assertEqual(len(app.image_chat_sessions[session_id]["history"]), 4)
                    if files:
                        response = await client.post(f"/api/{endpoint}", data={
                            "prompt": "add reference", "is_new": "false", "session_id": session_id,
                        }, files={"files": ("extra.jpg", b"extra", "image/jpeg")})
                        self.assertEqual(response.status_code, 200, response.text)
                        contents = self.client.models.generate_content.call_args.kwargs["contents"]
                        self.assertEqual(contents[-1].parts[0].inline_data.data, b"extra")
                    legacy = await client.post(f"/api/{endpoint}", data={
                        "prompt": "use 2.1", "model": app.NANO_BANANA_21_MODEL,
                    }, files=files)
                    self.assertEqual(legacy.status_code, 200, legacy.text)
                    self.assertEqual(self.client.models.generate_content.call_args.kwargs["model"], app.NANO_BANANA_21_MODEL)
        self.client.interactions.create.assert_not_called()
        self.assertEqual(self.client.__exit__.call_count, 7)

    async def test_text_only_then_failed_edit_preserves_session(self):
        self.client.models.generate_content.return_value = completed_content(None, "text only")
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app), base_url="http://test",
        ) as client:
            for endpoint in ("text-to-image", "image-to-image"):
                with self.subTest(endpoint=endpoint):
                    self.client.models.generate_content.side_effect = None
                    files = {"files": ("test.png", b"input", "image/png")} if endpoint == "image-to-image" else None
                    first = await client.post(f"/api/{endpoint}", data={"prompt": "test"}, files=files)
                    self.assertEqual(first.status_code, 200, first.text)
                    self.assertTrue(first.json()["text_only"])
                    session_id = first.json()["session_id"]
                    previous_session = app.image_chat_sessions[session_id]
                    self.client.models.generate_content.side_effect = ValueError("API_KEY_INVALID")
                    failed = await client.post(f"/api/{endpoint}", data={
                        "prompt": "edit", "is_new": "false", "session_id": session_id,
                    })
                    self.assertEqual(failed.status_code, 401, failed.text)
                    self.assertIs(app.image_chat_sessions[session_id], previous_session)
                    self.assertEqual(len(previous_session["history"]), 2)
        self.assertEqual(list(self.output_dir.iterdir()), [])

    async def test_new_image_to_image_session_requires_an_image(self):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app), base_url="http://test",
        ) as client:
            response = await client.post("/api/image-to-image", data={"prompt": "test"})
        self.assertEqual(response.status_code, 400)
        self.client.models.generate_content.assert_not_called()

    async def test_both_endpoints_generate_outside_event_loop(self):
        event_loop_thread = threading.get_ident()
        worker_threads = []

        def generate(**_kwargs):
            worker_threads.append(threading.get_ident())
            return completed_content(None, "text only")

        with patch.object(self.client.models, "generate_content", side_effect=generate):
            responses = [
                await app.text_to_image(
                    prompt="test", aspect_ratio="16:9", model=app.ADVANCED_MODEL,
                    resolution="4K", is_new=True, session_id=None,
                ),
                await app.image_to_image(
                    prompt="test", files=[UploadFile(BytesIO(b"input"), filename="test.png")],
                    model=app.ADVANCED_MODEL, resolution="4K", is_new=True, session_id=None,
                ),
            ]
            for response in responses:
                payload = json.loads(response.body)
                self.assertEqual(payload["status"], "success")
                self.assertTrue(payload["text_only"])
                self.assertEqual(len(app.image_chat_sessions[payload["session_id"]]["history"]), 2)
        self.assertEqual(len(worker_threads), 2)
        self.assertTrue(all(worker != event_loop_thread for worker in worker_threads))


def make_image_bytes(width: int, height: int, image_format: str = "PNG") -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (width, height), color=(120, 180, 240)).save(buffer, format=image_format)
    return buffer.getvalue()


class OpenAIImageGenerationTests(unittest.TestCase):
    def test_all_preset_sizes_satisfy_openai_constraints(self):
        for resolution, ratios in app.OPENAI_IMAGE_SIZE_MAP.items():
            for ratio_key, size_str in ratios.items():
                with self.subTest(resolution=resolution, ratio=ratio_key):
                    width, height = map(int, size_str.split("x"))
                    self.assertEqual(width % 16, 0)
                    self.assertEqual(height % 16, 0)
                    self.assertLessEqual(max(width, height), app.OPENAI_IMAGE_MAX_EDGE)
                    self.assertGreaterEqual(width * height, app.OPENAI_IMAGE_MIN_PIXELS)
                    self.assertLessEqual(width * height, app.OPENAI_IMAGE_MAX_PIXELS)
                    self.assertGreaterEqual(width / height, 1 / 3)
                    self.assertLessEqual(width / height, 3.0)

    def test_resolve_openai_image_size_from_input_image(self):
        landscape_png = make_image_bytes(1600, 900, "PNG")
        size_2k = app.resolve_openai_image_size("2K", input_images=[(landscape_png, "image/png")])
        width, height = map(int, size_2k.split("x"))
        self.assertEqual(width % 16, 0)
        self.assertEqual(height % 16, 0)
        self.assertGreater(width, height)
        self.assertLessEqual(width * height, app.OPENAI_IMAGE_MAX_PIXELS)

        self.assertEqual(app.resolve_openai_image_size("auto", aspect_ratio="16:9"), "auto")

        extreme_png = make_image_bytes(1000, 100, "PNG")
        self.assertEqual(
            app.resolve_openai_image_size("1K", input_images=[(extreme_png, "image/png")]),
            "auto",
        )

    def test_openai_generate_omits_response_format_and_decodes_b64(self):
        png_bytes = make_image_bytes(64, 64, "PNG")
        b64_payload = base64.b64encode(png_bytes).decode("ascii")
        client = Mock()
        client.images.generate.return_value = SimpleNamespace(
            output_format="png",
            data=[SimpleNamespace(b64_json=b64_payload)],
        )

        for model in (app.OPENAI_SUNBURST_MODEL, app.OPENAI_FLARE_MODEL):
            with self.subTest(model=model):
                image_bytes, mime_type = app.generate_image_via_openai(
                    client,
                    model,
                    "a studio photo",
                    aspect_ratio="16:9",
                    resolution="1K",
                    quality="high",
                    complexity="medium",
                )
                self.assertEqual(image_bytes, png_bytes)
                self.assertEqual(mime_type, "image/png")
                kwargs = client.images.generate.call_args.kwargs
                self.assertEqual(kwargs["model"], model)
                self.assertEqual(kwargs["size"], "1536x864")
                self.assertEqual(kwargs["quality"], "high")
                self.assertEqual(kwargs["complexity"], "medium")
                self.assertEqual(kwargs["output_format"], "png")
                self.assertNotIn("response_format", kwargs)

    def test_openai_edit_supports_multiple_images_and_converts_bmp(self):
        png_bytes = make_image_bytes(64, 64, "PNG")
        bmp_bytes = make_image_bytes(64, 64, "BMP")
        out_bytes = make_image_bytes(64, 64, "PNG")
        client = Mock()
        client.images.edit.return_value = SimpleNamespace(
            output_format="png",
            data=[SimpleNamespace(b64_json=base64.b64encode(out_bytes).decode("ascii"))],
        )

        image_bytes, mime_type = app.generate_image_via_openai(
            client,
            app.OPENAI_SUNBURST_MODEL,
            "combine images",
            input_images=[(png_bytes, "image/png"), (bmp_bytes, "image/bmp")],
            resolution="auto",
            quality="xhigh",
            complexity="high",
        )
        self.assertEqual(image_bytes, out_bytes)
        self.assertEqual(mime_type, "image/png")
        kwargs = client.images.edit.call_args.kwargs
        self.assertEqual(len(kwargs["image"]), 2)
        self.assertEqual(kwargs["image"][0][2], "image/png")
        self.assertEqual(kwargs["image"][1][2], "image/png")
        self.assertEqual(kwargs["size"], "auto")
        self.assertNotIn("response_format", kwargs)

    def test_openai_invalid_options_raise_400(self):
        client = Mock()
        with self.assertRaises(HTTPException) as ctx:
            app.generate_image_via_openai(client, app.OPENAI_FLARE_MODEL, "test", quality="invalid")
        self.assertEqual(ctx.exception.status_code, 400)

        with self.assertRaises(HTTPException) as ctx:
            app.generate_image_via_openai(client, app.OPENAI_FLARE_MODEL, "test", complexity="extreme")
        self.assertEqual(ctx.exception.status_code, 400)


class OpenAIImageEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_openai_endpoints_and_multiturn_session(self):
        first_png = make_image_bytes(64, 64, "PNG")
        second_png = make_image_bytes(64, 64, "PNG")
        fake_client = Mock()
        fake_client.images.generate.return_value = SimpleNamespace(
            output_format="png",
            data=[SimpleNamespace(b64_json=base64.b64encode(first_png).decode("ascii"))],
        )
        fake_client.images.edit.return_value = SimpleNamespace(
            output_format="png",
            data=[SimpleNamespace(b64_json=base64.b64encode(second_png).decode("ascii"))],
        )

        with (
            tempfile.TemporaryDirectory() as tmpdir,
            patch.object(app, "OUTPUTS_DIR", Path(tmpdir)),
            patch.object(app, "get_openai_client", return_value=fake_client),
            patch.dict(app.image_chat_sessions, {}, clear=True),
        ):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://test",
            ) as client:
                config = (await client.get("/api/config")).json()
                self.assertEqual(config["openai_sunburst_model"], "gpt-image-2.6-sunburst")
                self.assertEqual(config["openai_flare_model"], "gpt-image-2.6-flare")
                self.assertEqual(config["video_omni_model"], "gemini-omni-1.2-flash")
                self.assertEqual(config["video_default_model"], "gemini-omni-1.2-flash")

                # 1턴: Text to Image 생성
                resp1 = await client.post(
                    "/api/text-to-image",
                    data={
                        "prompt": "red apple",
                        "aspect_ratio": "16:9",
                        "model": app.OPENAI_SUNBURST_MODEL,
                        "resolution": "1K",
                        "quality": "high",
                        "complexity": "high",
                    },
                )
                self.assertEqual(resp1.status_code, 200, resp1.text)
                session_id = resp1.json()["session_id"]
                self.assertEqual(fake_client.images.generate.call_count, 1)

                # 2턴: 동일 세션 멀티턴 편집 -> images.edit 호출
                resp2 = await client.post(
                    "/api/text-to-image",
                    data={
                        "prompt": "make it green",
                        "model": app.OPENAI_SUNBURST_MODEL,
                        "resolution": "1K",
                        "is_new": "false",
                        "session_id": session_id,
                    },
                )
                self.assertEqual(resp2.status_code, 200, resp2.text)
                self.assertEqual(resp2.json()["session_id"], session_id)
                self.assertEqual(fake_client.images.edit.call_count, 1)
                self.assertEqual(fake_client.images.edit.call_args.kwargs["image"][0][1], first_png)

                # 제공자 불일치 세션 이어가기 -> 409 오류
                resp_conflict = await client.post(
                    "/api/text-to-image",
                    data={
                        "prompt": "switch to gemini",
                        "model": app.NANO_BANANA_21_MODEL,
                        "is_new": "false",
                        "session_id": session_id,
                    },
                )
                self.assertEqual(resp_conflict.status_code, 409)

                # Image to Image 신규 생성 (Flare)
                resp_i2i = await client.post(
                    "/api/image-to-image",
                    data={
                        "prompt": "add sunset",
                        "model": app.OPENAI_FLARE_MODEL,
                        "resolution": "auto",
                        "quality": "medium",
                        "complexity": "low",
                    },
                    files={"files": ("input.png", first_png, "image/png")},
                )
                self.assertEqual(resp_i2i.status_code, 200, resp_i2i.text)
                self.assertEqual(fake_client.images.edit.call_args.kwargs["model"], app.OPENAI_FLARE_MODEL)
                self.assertEqual(fake_client.images.edit.call_args.kwargs["complexity"], "low")


class OmniVideoModelTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(app.os.environ))
        app.os.environ.pop("STORE", None)

    def test_omni_default_model_and_pricing_updated_to_12_flash(self):
        self.assertEqual(app.OMNI_MODEL, "gemini-omni-1.2-flash")
        self.assertEqual(app.VIDEO_DEFAULT_MODEL, "gemini-omni-1.2-flash")
        self.assertEqual(app.VIDEO_MODELS, {app.OMNI_MODEL: "Gemini Omni 1.2 Flash"})
        self.assertEqual(app.OMNI_VIDEO_OUTPUT_PRICE_PER_MILLION_TOKENS, 12.00)
        self.assertEqual(app.VIDEO_PRICES_PER_SECOND[app.OMNI_MODEL]["720p"], 0.07)

    def test_generate_omni_video_sync_calls_12_flash(self):
        fake_client = Mock()
        completed = SimpleNamespace(
            id="omni-job-1",
            status="completed",
            output_video=SimpleNamespace(
                data=base64.b64encode(b"fake-mp4").decode("ascii"),
                uri=None,
            ),
        )
        fake_client.interactions.create.return_value = completed

        with patch.object(app.genai, "Client", return_value=fake_client):
            interaction_id, video_bytes = app._generate_omni_video_sync(
                prompt="ocean waves",
                resolution="720p",
                aspect_ratio="16:9",
            )

        self.assertIsNone(interaction_id)
        self.assertEqual(video_bytes, b"fake-mp4")
        kwargs = fake_client.interactions.create.call_args.kwargs
        self.assertEqual(kwargs["model"], "gemini-omni-1.2-flash")
        self.assertIs(kwargs["store"], False)
        self.assertIs(kwargs["background"], False)
        self.assertIs(kwargs["stream"], False)
        fake_client.interactions.get.assert_not_called()
        self.assertEqual(kwargs["extra_body"]["response_format"], {
            "type": "video",
            "delivery": "inline",
            "aspect_ratio": "16:9",
            "resolution": "720p",
            "duration": "10s",
        })

    def test_omni_duration_validation_accepts_3_to_15_and_rejects_out_of_range(self):
        self.assertEqual(app.validate_video_options(app.OMNI_MODEL, "720p", 3), 3)
        self.assertEqual(app.validate_video_options(app.OMNI_MODEL, "720p", 15), 15)
        self.assertEqual(app.validate_video_options(app.OMNI_MODEL, "720p", None), 10)
        for invalid in (2, 16, 0, -1):
            with self.subTest(duration=invalid), self.assertRaises(HTTPException) as ctx:
                app.validate_video_options(app.OMNI_MODEL, "720p", invalid)
                self.assertEqual(ctx.exception.status_code, 400)

    def test_installed_sdk_omni_storage_policy_and_result(self):
        def send(request, **_kwargs):
            body = json.loads(request.content)
            self.assertEqual(request.url.path, "/v1beta/interactions")
            self.assertEqual(body["model"], app.OMNI_MODEL)
            self.assertIs(body["store"], expected_store)
            self.assertIs(body["background"], expected_store)
            self.assertFalse(body["stream"])
            self.assertEqual(
                body["response_format"]["delivery"],
                "uri" if expected_store and resolution in {"1080p", "4k"} else "inline",
            )
            self.assertEqual(body["response_format"]["duration"], "10s")
            self.assertEqual(body["input"][0]["type"], "user_input")
            self.assertEqual(body["input"][0]["content"][0]["type"], "image")
            self.assertEqual(body["input"][0]["content"][0]["data"], base64.b64encode(b"input").decode("ascii"))
            return httpx.Response(200, request=request, json={
                **({"id": "omni-job"} if expected_store else {}),
                "object": "interaction", "status": "completed",
                "model": app.OMNI_MODEL,
                "steps": [{"type": "model_output", "content": [{
                    "type": "video", "mime_type": "video/mp4",
                    "data": base64.b64encode(b"fake-mp4").decode("ascii"),
                }]}],
            })
        for value, expected_store in (("false", False), ("invalid", False), (" TrUe ", True)):
            for resolution in ("720p", "1080p", "4k"):
                with (
                    self.subTest(store=value, resolution=resolution),
                    patch.dict(app.os.environ, {"GOOGLE_GENAI_API_VERSION": "v1", "STORE": value}),
                    patch.object(httpx.Client, "send", side_effect=send) as transport,
                ):
                    result = app._generate_omni_video_sync(
                        "waves", resolution, "16:9", input_images=[(b"input", "image/png")],
                    )
                    self.assertEqual(result, ("omni-job" if expected_store else None, b"fake-mp4"))
                    self.assertEqual(transport.call_count, 1)

    def test_stateless_request_rejects_extension_before_api_call(self):
        with patch.object(app.genai, "Client") as client:
            with self.assertRaises(HTTPException) as ctx:
                app._generate_omni_video_sync(
                    "continue", "720p", "16:9", previous_interaction_id="old-job",
                )
            self.assertEqual(ctx.exception.status_code, 400)
            client.assert_not_called()

    def test_stateless_request_does_not_poll_incomplete_response(self):
        client = Mock()
        client.interactions.create.return_value = SimpleNamespace(status="in_progress")
        with patch.object(app.genai, "Client", return_value=client):
            with self.assertRaisesRegex(RuntimeError, "incomplete response"):
                app._generate_omni_video_sync("waves", "720p", "16:9")
        client.interactions.get.assert_not_called()

    def test_stateless_completed_response_still_requires_video(self):
        client = Mock()
        client.interactions.create.return_value = SimpleNamespace(status="completed", output_video=None)
        with patch.object(app.genai, "Client", return_value=client):
            with self.assertRaisesRegex(RuntimeError, "no video data"):
                app._generate_omni_video_sync("waves", "720p", "16:9")
        client.interactions.get.assert_not_called()

    def test_stored_request_rejects_missing_interaction_id(self):
        client = Mock()
        client.interactions.create.return_value = SimpleNamespace(status="in_progress", id="")
        with patch.dict(app.os.environ, {"STORE": "true"}), patch.object(app.genai, "Client", return_value=client):
            with self.assertRaisesRegex(RuntimeError, "interaction ID"):
                app._generate_omni_video_sync("waves", "720p", "16:9")
        client.interactions.get.assert_not_called()

    def test_stored_request_preserves_background_polling(self):
        client = Mock()
        client.interactions.create.return_value = SimpleNamespace(id="job", status="in_progress")
        client.interactions.get.return_value = SimpleNamespace(
            id="job", status="completed",
            output_video=SimpleNamespace(data=base64.b64encode(b"mp4").decode("ascii")),
        )
        with (
            patch.dict(app.os.environ, {"STORE": "true"}),
            patch.object(app.genai, "Client", return_value=client),
            patch.object(app.time, "sleep"),
        ):
            result = app._generate_omni_video_sync("continue", "720p", "16:9", previous_interaction_id="old-job")
        self.assertEqual(result, ("job", b"mp4"))
        self.assertTrue(client.interactions.create.call_args.kwargs["store"])
        self.assertEqual(client.interactions.create.call_args.kwargs["previous_interaction_id"], "old-job")
        client.interactions.get.assert_called_once_with(id="job", include_input=False)


class OmniVideoEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_stateless_video_results_disable_extension(self):
        gemini = Mock()
        gemini.interactions.create.return_value = SimpleNamespace(
            status="completed", output_video=SimpleNamespace(data=base64.b64encode(b"mp4").decode("ascii")),
        )
        with (
            patch.dict(app.os.environ, {"STORE": "false"}),
            tempfile.TemporaryDirectory() as tmpdir,
            patch.object(app, "OUTPUTS_DIR", Path(tmpdir)),
            patch.object(app.genai, "Client", return_value=gemini),
            patch.dict(app.video_objects_cache, {}, clear=True),
            patch.dict(app.video_jobs, {}, clear=True),
        ):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://test",
            ) as client:
                for endpoint in (
                    "/api/text-to-video", "/api/image-to-video",
                    "/api/video-jobs/text-to-video", "/api/video-jobs/image-to-video",
                ):
                    files = {"files": ("test.png", b"image", "image/png")} if "image-to-video" in endpoint else None
                    response = await client.post(endpoint, data={"prompt": "waves"}, files=files)
                    if "/video-jobs/" in endpoint:
                        self.assertEqual(response.status_code, 202, response.text)
                        await asyncio.gather(*app.video_job_tasks)
                        job = await client.get(f"/api/video-jobs/{response.json()['job_id']}")
                        self.assertEqual(job.json()["status"], "success", job.text)
                        result = job.json()["result"]
                    else:
                        self.assertEqual(response.status_code, 200, response.text)
                        result = response.json()
                    self.assertFalse(result["can_extend"])
                    self.assertEqual(result["extension_unavailable_reason"], "storage_disabled")
                    self.assertEqual((Path(tmpdir) / Path(result["output_file"]).name).read_bytes(), b"mp4")
                    self.assertIsNone(app.video_objects_cache[result["video_uuid"]]["interaction_id"])
                    extension = await client.post(
                        "/api/extend-video", data={"prompt": "continue", "video_uuid": result["video_uuid"]},
                    )
                    self.assertEqual(extension.status_code, 400, extension.text)
                self.assertEqual(gemini.interactions.create.call_count, 4)
                gemini.interactions.get.assert_not_called()

    async def test_config_exposes_only_omni_and_rejects_retired_models(self):
        with patch.object(app, "_generate_omni_video_sync") as generate:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://test",
            ) as client:
                config = (await client.get("/api/config")).json()
                self.assertEqual(config["video_model_aliases"], {app.OMNI_MODEL: "Gemini Omni 1.2 Flash"})
                self.assertNotIn("video_standard_model", config)
                self.assertNotIn("video_fast_model", config)
                self.assertNotIn("video_lite_model", config)
                self.assertEqual(set(config["pricing"]["video_per_second"]), {app.OMNI_MODEL})
                for model in (
                    "veo-3.1-generate-preview",
                    "veo-3.1-fast-generate-preview",
                    "veo-3.1-lite-generate-preview",
                ):
                    for endpoint in (
                        "/api/text-to-video", "/api/image-to-video",
                        "/api/video-jobs/text-to-video", "/api/video-jobs/image-to-video",
                    ):
                        with self.subTest(model=model, endpoint=endpoint):
                            files = {"files": ("test.png", b"input", "image/png")} if "image-to-video" in endpoint else None
                            response = await client.post(endpoint, data={"prompt": "test", "model": model}, files=files)
                            self.assertEqual(response.status_code, 400, response.text)
            generate.assert_not_called()

    async def test_omni_custom_duration_and_extension_limit(self):
        captured_durations: list[int] = []

        def fake_omni_sync(
            prompt,
            resolution,
            aspect_ratio,
            input_images=None,
            previous_interaction_id=None,
            duration_seconds=10,
        ):
            captured_durations.append(duration_seconds)
            return f"omni-job-{len(captured_durations)}", b"fake-mp4-data"

        with (
            patch.dict(app.os.environ, {"STORE": "true"}),
            tempfile.TemporaryDirectory() as tmpdir,
            patch.object(app, "OUTPUTS_DIR", Path(tmpdir)),
            patch.object(app, "_generate_omni_video_sync", side_effect=fake_omni_sync),
            patch.dict(app.video_objects_cache, {}, clear=True),
        ):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://test",
            ) as client:
                config = (await client.get("/api/config")).json()
                self.assertEqual(config["video_omni_duration_range"], {"min": 3, "max": 15, "default": 10})

                # 범위 밖 길이 거부
                bad_resp = await client.post(
                    "/api/text-to-video",
                    data={"prompt": "test", "model": app.OMNI_MODEL, "resolution": "720p", "duration": "16"},
                )
                self.assertEqual(bad_resp.status_code, 400)

                # 초기 15초 생성
                resp_init = await client.post(
                    "/api/text-to-video",
                    data={
                        "prompt": "ocean sunset",
                        "model": app.OMNI_MODEL,
                        "resolution": "720p",
                        "aspect_ratio": "16:9",
                        "duration": "15",
                    },
                )
                self.assertEqual(resp_init.status_code, 200, resp_init.text)
                payload_init = resp_init.json()
                self.assertEqual(payload_init["duration_seconds"], 15)
                self.assertEqual(payload_init["cumulative_duration_seconds"], 15)
                self.assertTrue(payload_init["can_extend"])
                self.assertIsNone(payload_init["extension_unavailable_reason"])

                # 1차 연장 (+10초 -> 누적 25초, 추가 연장 가능)
                resp_ext1 = await client.post(
                    "/api/extend-video",
                    data={
                        "prompt": "continue waves",
                        "video_uuid": payload_init["video_uuid"],
                        "resolution": "720p",
                        "aspect_ratio": "16:9",
                    },
                )
                self.assertEqual(resp_ext1.status_code, 200, resp_ext1.text)
                payload_ext1 = resp_ext1.json()
                self.assertEqual(payload_ext1["cumulative_duration_seconds"], 25)
                self.assertTrue(payload_ext1["can_extend"])
                self.assertIsNone(payload_ext1["extension_unavailable_reason"])

                # 2차 연장 (+10초 -> 누적 35초, 입력 30초 초과로 추가 연장 불가)
                resp_ext2 = await client.post(
                    "/api/extend-video",
                    data={
                        "prompt": "night sky",
                        "video_uuid": payload_ext1["video_uuid"],
                        "resolution": "720p",
                        "aspect_ratio": "16:9",
                    },
                )
                self.assertEqual(resp_ext2.status_code, 200, resp_ext2.text)
                payload_ext2 = resp_ext2.json()
                self.assertEqual(payload_ext2["cumulative_duration_seconds"], 35)
                self.assertFalse(payload_ext2["can_extend"])
                self.assertEqual(payload_ext2["extension_unavailable_reason"], "limit_reached")

                # 3차 연장 시도 시 400 차단
                resp_ext3 = await client.post(
                    "/api/extend-video",
                    data={
                        "prompt": "too long",
                        "video_uuid": payload_ext2["video_uuid"],
                        "resolution": "720p",
                        "aspect_ratio": "16:9",
                    },
                )
                self.assertEqual(resp_ext3.status_code, 400)

                # Image to Video에서 커스텀 길이 5초 전달 확인
                png_bytes = make_image_bytes(64, 64, "PNG")
                resp_i2v = await client.post(
                    "/api/image-to-video",
                    data={
                        "prompt": "animate gently",
                        "model": app.OMNI_MODEL,
                        "resolution": "720p",
                        "aspect_ratio": "9:16",
                        "duration": "5",
                    },
                    files={"files": ("frame.png", png_bytes, "image/png")},
                )
                self.assertEqual(resp_i2v.status_code, 200, resp_i2v.text)
                self.assertEqual(resp_i2v.json()["cumulative_duration_seconds"], 5)

        self.assertEqual(captured_durations, [15, 10, 10, 5])


if __name__ == "__main__":
    unittest.main()

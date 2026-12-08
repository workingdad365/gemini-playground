import base64
import json
import tempfile
import threading
import unittest
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, patch

import httpx
from fastapi import HTTPException, UploadFile
from google import genai
from PIL import Image

import app


def completed_interaction(image_data=b"image", text="done"):
    return SimpleNamespace(
        id="test-job",
        status="completed",
        output_text=text,
        output_image=SimpleNamespace(data=image_data, mime_type="image/png"),
    )


class ImageGenerationTests(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        self.stream = MagicMock()
        self.stream.__enter__.return_value = iter([
            SimpleNamespace(event_type="interaction.created", interaction=SimpleNamespace(id="test-job")),
            SimpleNamespace(event_type="interaction.completed", interaction=SimpleNamespace(id="test-job", status="completed")),
        ])
        self.client.interactions.create.return_value = self.stream
        self.client.interactions.get.return_value = completed_interaction()
        self.sleep = self.enterContext(patch.object(app.time, "sleep"))

    def set_completion(self, status="completed", interaction_id="test-job"):
        self.stream.__enter__.return_value = iter([
            SimpleNamespace(
                event_type="interaction.completed",
                interaction=SimpleNamespace(id=interaction_id, status=status),
            ),
        ])

    def generate(self, **kwargs):
        return app.generate_image_via_interaction(
            self.client, app.ADVANCED_MODEL, "test prompt", **kwargs
        )

    def test_streaming_4k_request_preserves_input_and_output(self):
        result = self.generate(
            input_images=[(b"input", "image/png")], resolution="4K"
        )
        self.assertEqual(result, ("test-job", b"image", "image/png", "done"))
        body = self.client.interactions.create.call_args.kwargs
        self.assertNotIn("background", body)
        self.assertTrue(body["stream"])
        self.assertEqual(body["timeout"], 900)
        self.assertTrue(body["store"])
        self.assertEqual(body["generation_config"]["image_config"], {"image_size": "4K"})
        self.assertEqual(base64.b64decode(body["input"][0]["data"]), b"input")
        self.client.interactions.get.assert_called_once_with(
            id="test-job", include_input=False, timeout=900
        )
        self.stream.__exit__.assert_called_once()

    def test_nano_banana_21_uses_image_format_for_generation_and_editing(self):
        for previous_id in (None, "previous-job"):
            with self.subTest(previous_id=previous_id):
                self.set_completion()
                result = app.generate_image_via_interaction(
                    self.client, app.NANO_BANANA_21_MODEL, "test",
                    previous_interaction_id=previous_id,
                    input_images=[(b"input", "image/png")],
                    aspect_ratio="16:9", resolution="2K",
                )
                self.assertEqual(result, ("test-job", b"image", "image/png", "done"))
                body = self.client.interactions.create.call_args.kwargs
                self.assertEqual(body["model"], "gemini-nano-banana-2.1")
                self.assertEqual(body["response_format"], [
                    {"type": "text"},
                    {"type": "image", "aspect_ratio": "16:9", "image_size": "2K"},
                ])
                self.assertNotIn("generation_config", body)
                self.assertNotIn("response_modalities", body)
                self.assertEqual(body.get("previous_interaction_id"), previous_id)
                self.assertEqual(base64.b64decode(body["input"][0]["data"]), b"input")

    def test_disconnected_result_retrieval_retries_without_recreating(self):
        self.client.interactions.get.side_effect = [
            ConnectionError("Server disconnected without sending a response."),
            completed_interaction(),
        ]
        self.assertEqual(self.generate()[1], b"image")
        self.client.interactions.create.assert_called_once()
        self.assertEqual(self.client.interactions.get.call_count, 2)

    def test_disconnected_create_is_not_retried(self):
        self.client.interactions.create.side_effect = ConnectionError("server disconnected")
        with self.assertRaises(ConnectionError):
            self.generate()
        self.client.interactions.create.assert_called_once()
        self.client.interactions.get.assert_not_called()

    def test_permanent_result_error_is_not_retried(self):
        self.client.interactions.get.side_effect = ValueError("API_KEY_INVALID")
        with self.assertRaisesRegex(ValueError, "API_KEY_INVALID"):
            self.generate()
        self.client.interactions.get.assert_called_once()

    def test_terminal_failure_does_not_return_partial_output(self):
        for status in ("failed", "cancelled", "requires_action"):
            with self.subTest(status=status):
                self.set_completion(status=status)
                with self.assertRaisesRegex(RuntimeError, status):
                    self.generate()
        self.client.interactions.get.assert_not_called()

    def test_missing_job_id_fails_before_result_retrieval(self):
        self.set_completion(interaction_id=None)
        with self.assertRaises(RuntimeError):
            self.generate()
        self.client.interactions.get.assert_not_called()

    def test_incomplete_stream_is_not_successful(self):
        self.stream.__enter__.return_value = iter([])
        with self.assertRaises(RuntimeError):
            self.generate()
        self.client.interactions.create.assert_called_once()
        self.client.interactions.get.assert_not_called()
        self.stream.__exit__.assert_called_once()

    def test_stream_error_is_reported(self):
        self.stream.__enter__.return_value = iter([
            SimpleNamespace(event_type="error", error=SimpleNamespace(message="generation failed")),
        ])
        with self.assertRaisesRegex(RuntimeError, "generation failed"):
            self.generate()
        self.client.interactions.get.assert_not_called()
        self.stream.__exit__.assert_called_once()

    def test_disconnection_during_stream_is_not_retried(self):
        def events():
            yield SimpleNamespace(event_type="interaction.created", interaction=SimpleNamespace(id="test-job"))
            raise ConnectionError("server disconnected")

        self.stream.__enter__.return_value = events()
        with self.assertRaises(ConnectionError):
            self.generate()
        self.client.interactions.create.assert_called_once()
        self.client.interactions.get.assert_not_called()
        self.stream.__exit__.assert_called_once()

    def test_result_decodes_base64(self):
        self.client.interactions.get.return_value = completed_interaction(
            base64.b64encode(b"image").decode("ascii")
        )
        self.assertEqual(self.generate()[1], b"image")

    def test_continuation_preserves_context_and_existing_retry(self):
        self.client.interactions.create.side_effect = [
            RuntimeError("thought_signature"),
            self.stream,
        ]
        self.generate(previous_interaction_id="previous-job", resolution="4K")
        body = self.client.interactions.create.call_args.kwargs
        self.assertEqual(body["previous_interaction_id"], "previous-job")
        self.assertNotIn("generation_config", body)
        self.assertNotIn("background", body)
        self.assertTrue(body["stream"])
        self.assertEqual(self.client.interactions.create.call_count, 2)

    def test_text_only_response_is_preserved(self):
        self.client.interactions.get.return_value = completed_interaction(None, "text only")
        self.assertEqual(self.generate(), ("test-job", None, "image/png", "text only"))

    def test_installed_sdk_stream_and_result_parsing(self):
        self.check_installed_sdk_stream_and_result_parsing(app.ADVANCED_MODEL, "4K")

    def test_installed_sdk_nano_banana_21_request_and_result(self):
        self.check_installed_sdk_stream_and_result_parsing(app.NANO_BANANA_21_MODEL, "2K")

    def check_installed_sdk_stream_and_result_parsing(self, model, resolution):
        interaction = {
            "id": "test-job", "status": "completed", "object": "interaction",
            "model": model,
        }
        events = [
            {"event_type": "interaction.created", "interaction": {**interaction, "status": "in_progress"}},
            {"event_type": "interaction.completed", "interaction": interaction},
        ]
        stream_data = "".join(
            f"event: {event['event_type']}\ndata: {json.dumps(event)}\n\n"
            for event in events
        ) + "event: done\ndata: [DONE]\n\n"

        def send(request, **_kwargs):
            if request.method == "POST":
                body = json.loads(request.content)
                self.assertTrue(body["stream"])
                self.assertNotIn("background", body)
                self.assertEqual(body["model"], model)
                if model == app.NANO_BANANA_21_MODEL:
                    self.assertEqual(body["response_format"], [
                        {"type": "text"}, {"type": "image", "image_size": resolution},
                    ])
                    self.assertNotIn("generation_config", body)
                    self.assertNotIn("response_modalities", body)
                return httpx.Response(
                    200, headers={"content-type": "text/event-stream"},
                    content=stream_data, request=request,
                )
            self.assertEqual(request.method, "GET")
            self.assertEqual(request.url.params["include_input"], "false")
            return httpx.Response(200, json={
                **interaction,
                "steps": [{"type": "model_output", "content": [
                    {"type": "text", "text": "done"},
                    {"type": "image", "data": base64.b64encode(b"image").decode("ascii"), "mime_type": "image/png"},
                ]}],
            }, request=request)

        with patch.object(httpx.Client, "send", side_effect=send) as transport:
            with genai.Client(api_key="test-only") as client:
                result = app.generate_image_via_interaction(
                    client, model, "test", resolution=resolution
                )
        self.assertEqual(result, ("test-job", b"image", "image/png", "done"))
        self.assertEqual(transport.call_count, 2)


class ImageEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_default_model_and_resolution_in_both_http_endpoints(self):
        with (
            patch.object(app, "get_genai_client", return_value=Mock()),
            patch.object(app, "generate_image_via_interaction", return_value=(
                "test-job", None, "image/png", "text only",
            )) as generate,
            patch.dict(app.image_chat_sessions, {}, clear=True),
        ):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://test",
            ) as client:
                config = (await client.get("/api/config")).json()
                self.assertEqual(config["image_default_model"], "gemini-nano-banana-2.1")
                for endpoint in ("text-to-image", "image-to-image"):
                    with self.subTest(endpoint=endpoint):
                        files = {"files": ("test.png", b"input", "image/png")} if endpoint == "image-to-image" else None
                        response = await client.post(
                            f"/api/{endpoint}", data={"prompt": "test"}, files=files,
                        )
                        self.assertEqual(response.status_code, 200, response.text)
                        self.assertEqual(generate.call_args.args[1], "gemini-nano-banana-2.1")
                        self.assertEqual(generate.call_args.kwargs["resolution"], "2K")
                        session_id = response.json()["session_id"]
                        response = await client.post(f"/api/{endpoint}", data={
                            "prompt": "edit", "is_new": "false", "session_id": session_id,
                        })
                        self.assertEqual(response.status_code, 200, response.text)
                        self.assertEqual(response.json()["session_id"], session_id)
                        self.assertEqual(generate.call_args.kwargs["previous_interaction_id"], "test-job")

    async def test_both_endpoints_generate_outside_event_loop(self):
        event_loop_thread = threading.get_ident()
        worker_threads = []

        def generate(*_args, **_kwargs):
            worker_threads.append(threading.get_ident())
            return "test-job", None, "image/png", "text only"

        with (
            patch.object(app, "get_genai_client", return_value=Mock()),
            patch.object(app, "generate_image_via_interaction", side_effect=generate),
            patch.dict(app.image_chat_sessions, {}, clear=True),
        ):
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
                self.assertEqual(
                    app.image_chat_sessions[payload["session_id"]]["interaction_id"],
                    "test-job",
                )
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

        self.assertEqual(interaction_id, "omni-job-1")
        self.assertEqual(video_bytes, b"fake-mp4")
        kwargs = fake_client.interactions.create.call_args.kwargs
        self.assertEqual(kwargs["model"], "gemini-omni-1.2-flash")
        self.assertTrue(kwargs["background"])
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


class OmniVideoEndpointTests(unittest.IsolatedAsyncioTestCase):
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

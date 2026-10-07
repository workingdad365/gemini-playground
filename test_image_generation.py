import base64
import json
import threading
import unittest
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, patch

import httpx
from fastapi import UploadFile
from google import genai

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


if __name__ == "__main__":
    unittest.main()

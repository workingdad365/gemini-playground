import base64
import json
import tempfile
import threading
import unittest
import wave
from datetime import date
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import httpx2 as httpx
from google import genai
from pydantic import ValidationError

import app


def wav_bytes():
    buffer = BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        output.writeframes(b"\x00\x00" * 2400)
    return buffer.getvalue()


def script(**changes):
    return app.TTSRequest.model_validate({
        "speakers": [{"speaker": "A", "voice": "Zephyr"}],
        "turns": [{"speaker": "A", "text": "Hello <short pause> again.", "style": "warm"}],
        **changes,
    })


class TTSGenerationTests(unittest.TestCase):
    def setUp(self):
        self.output_dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(app, "OUTPUTS_DIR", self.output_dir))
        self.client = MagicMock()
        self.client.__enter__.return_value = self.client
        self.response = SimpleNamespace(
            status="completed", usage=None,
            output_audio=SimpleNamespace(
                data=base64.b64encode(wav_bytes()).decode("ascii"), mime_type="audio/wav",
            ),
        )
        self.client.interactions.create.return_value = self.response
        self.enterContext(patch.object(app, "get_genai_client", return_value=self.client))

    def test_single_speaker_metadata_and_complete_wav(self):
        result = app.generate_speech_via_interaction(script())
        body = self.client.interactions.create.call_args.kwargs
        self.assertEqual(body["model"], "gemini-3.8-flash-tts")
        self.assertFalse(body["store"])
        self.assertNotIn("background", body)
        self.assertNotIn("stream", body)
        self.assertEqual(body["input"][0]["content"][0], {
            "type": "text", "text": "Hello <short pause> again.",
            "annotations": [{"type": "speech_metadata", "style": "warm"}],
        })
        self.assertEqual((self.output_dir / Path(result["output_file"]).name).read_bytes(), wav_bytes())
        self.assertEqual(result["duration_seconds"], 0.1)
        self.client.__exit__.assert_called_once()

    def test_dialogue_preserves_speakers_styles_and_backchannels(self):
        request = script(
            model="gemini-3.8-flash-lite-tts", mode="dialogue",
            speakers=[{"speaker": "A", "voice": "Puck"}, {"speaker": "B", "voice": "Kore"}],
            turns=[{"speaker": "A", "text": "Ready? |yes|", "style": "excited"},
                   {"speaker": "B", "text": "Let's go."}],
        )
        app.generate_speech_via_interaction(request)
        body = self.client.interactions.create.call_args.kwargs
        self.assertEqual(body["model"], request.model)
        self.assertEqual(body["generation_config"]["speech_config"], {
            "mode": "conversational", "speakers": [speaker.model_dump() for speaker in request.speakers],
        })
        self.assertEqual(body["input"][0]["content"][1]["annotations"], [{"type": "speech_metadata", "speaker": "B"}])

    def test_invalid_requests(self):
        for changes in (
            {"model": "gemini-2.5-pro-preview-tts"}, {"turns": []},
            {"turns": [{"text": "  "}]}, {"turns": [{"text": "Hi", "speaker": "B"}]},
            {"turns": [{"text": "Hi |yes|"}]}, {"mode": "dialogue"},
            {"speakers": [{"speaker": "A", "voice": "voice_custom"}]},
            {"speakers": [{"speaker": "A", "voice": "Kore"}] * 2},
            {"turns": [{"text": "a" * 13000}] * 2},
        ):
            with self.subTest(changes=str(changes)[:100]), self.assertRaises(ValidationError):
                script(**changes)

    def test_failed_or_invalid_audio_never_saves_output(self):
        for status, audio in (
            ("failed", self.response.output_audio), ("in_progress", self.response.output_audio),
            ("completed", None),
            ("completed", SimpleNamespace(data="not base64", mime_type="audio/wav")),
            ("completed", SimpleNamespace(data=base64.b64encode(wav_bytes()[:-4]).decode(), mime_type="audio/wav")),
            ("completed", SimpleNamespace(data="AAAA", mime_type="audio/l16")),
        ):
            self.response.status, self.response.output_audio = status, audio
            with self.subTest(status=status), self.assertRaises(Exception):
                app.generate_speech_via_interaction(script())
            self.assertEqual(list(self.output_dir.iterdir()), [])

    def test_unique_output_names(self):
        first = app.generate_speech_via_interaction(script())
        second = app.generate_speech_via_interaction(script())
        self.assertNotEqual(first["output_file"], second["output_file"])

    def test_installed_sdk_serialization_and_response(self):
        def send(request, **kwargs):
            body = json.loads(request.content)
            self.assertEqual(body["input"][0]["content"][0]["annotations"][0]["style"], "warm")
            self.assertEqual(body["response_format"]["mime_type"], "audio/wav")
            return httpx.Response(200, request=request, json={
                "id": "tts-test", "object": "interaction", "status": "completed",
                "model": app.TTS_MODEL,
                "steps": [{"type": "model_output", "content": [{
                    "type": "audio", "mime_type": "audio/wav", "data": self.response.output_audio.data,
                }]}],
            })

        with patch.object(httpx.Client, "send", side_effect=send):
            with genai.Client(api_key="test-only") as client:
                with patch.object(app, "get_genai_client", return_value=client):
                    result = app.generate_speech_via_interaction(script())
        self.assertEqual(result["duration_seconds"], 0.1)

    def test_pricing_boundary(self):
        before = app.get_tts_pricing(date(2026, 12, 31))
        after = app.get_tts_pricing(date(2027, 1, 1))
        self.assertEqual(before["models"][app.TTS_MODEL]["output_per_million_tokens"], 9)
        self.assertEqual(after["models"][app.TTS_MODEL]["output_per_million_tokens"], 18)
        self.assertIsNone(after["effective_until"])


class TTSEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_generation_runs_off_event_loop(self):
        loop_thread = threading.get_ident()

        def generate(request):
            self.assertNotEqual(threading.get_ident(), loop_thread)
            return {"status": "success"}

        with patch.object(app, "generate_speech_via_interaction", side_effect=generate):
            result = await app.text_to_speech(script())
        self.assertEqual(result.status_code, 200)

    async def test_http_validation_prevents_generation(self):
        transport = httpx.ASGITransport(app=app.app)
        with patch.object(app, "generate_speech_via_interaction") as generate:
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                response = await client.post("/api/text-to-speech", json={"turns": []})
        self.assertEqual(response.status_code, 422)
        generate.assert_not_called()


if __name__ == "__main__":
    unittest.main()

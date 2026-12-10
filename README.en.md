# Gemini Playground

**English** | [한국어](README.md)

A FastAPI-based web application for generating images, videos, and speech with the Google Gemini API.



![](screenshot.en.webp)

## Features

### Supported Tasks
- **Text to Image**: Generate images from a text prompt (Gemini generateContent, `store=False` by default)
- **Image to Image**: Generate new images based on input images (Gemini generateContent, `store=False` by default)
- **Text to Video**: Generate videos from a text prompt with Gemini Omni 1.2 Flash
- **Image to Video**: Turn input images into a video with Gemini Omni 1.2 Flash
- **Text to Speech**: Single-speaker narration and two-speaker dialogue with Gemini 3.8 Flash / Flash-Lite TTS (30 voices, Interactions API)

### Web UI
- Responsive design (desktop and mobile)
- Drag-and-drop file upload (desktop)
- Real-time log panel
- Preview and download generated files
- Save and manage prompts
- English / Korean UI (English by default; the selection is saved in the browser)

## Installation and Running

### Running with uv (recommended)

0. If uv is not installed
```bash
pip install uv
```

1. **Create the .env file**
```env
cp .env.example .env
vi .env
```

2. **Run the web application**
```bash
uv run app.py
```

uv automatically creates the virtual environment and installs dependencies.
Once the server is up, http://localhost:33000 opens automatically in the default browser.
- To disable it, set `OPEN_BROWSER=false` in `.env`
- It is skipped automatically on Linux without a GUI display (SSH servers, systemd, etc.), and a missing browser never affects the server

3. **Access**
- Local: http://localhost:33000
- Remote: http://[server IP]:33000

## Server Deployment (Background Execution)

### Option 1: Shell scripts (Linux/Mac)

```bash
# Grant execute permission
chmod +x start_server.sh stop_server.sh

# Start the server
./start_server.sh

# Check logs
tail -f server.log

# Stop the server
./stop_server.sh
```

### Option 2: nohup directly

```bash
cd /path/to/gemini-playground
nohup uv run app.py > server.log 2>&1 &
echo $! > server.pid

# Stop the server
kill $(cat server.pid)
```

### Option 3: systemd service (recommended - Linux)

1. **Edit the service file**
```bash
# Edit the following in gemini-playground.service:
# - YOUR_USERNAME: your actual username
# - /path/to/gemini-playground: the actual path
```

2. **Install the service**
```bash
sudo cp gemini-playground.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable gemini-playground
sudo systemctl start gemini-playground
```

3. **Manage the service**
```bash
# Check status
sudo systemctl status gemini-playground

# View logs
sudo journalctl -u gemini-playground -f

# Stop the service
sudo systemctl stop gemini-playground

# Restart the service
sudo systemctl restart gemini-playground
```

### Option 4: screen or tmux

```bash
# Using screen
screen -S gemini-playground
cd /path/to/gemini-playground
uv run app.py
# Detach with Ctrl+A, D

# Reattach
screen -r gemini-playground

# Using tmux
tmux new -s gemini-playground
cd /path/to/gemini-playground
uv run app.py
# Detach with Ctrl+B, D

# Reattach
tmux attach -t gemini-playground
```

### Windows Deployment

```cmd
# Run start_server.bat
start_server.bat
```

To register it as a Windows service, NSSM (Non-Sucking Service Manager) is recommended.

## Directory Structure

```
/
├── app.py                      # FastAPI backend
├── pyproject.toml              # uv project settings
├── requirements.txt            # Python dependencies
├── README.md                   # Documentation (Korean)
├── README.en.md                # Documentation (English)
├── .gitignore                  # Git settings
├── start_server.sh             # Server start script (Linux/Mac)
├── stop_server.sh              # Server stop script (Linux/Mac)
├── start_server.bat            # Server start script (Windows)
├── gemini-playground.service   # systemd service file
├── data.db                     # Prompt database (auto-generated, ignored by Git)
├── server.log                  # Server log (auto-generated, ignored by Git)
├── server.pid                  # Process ID (auto-generated, ignored by Git)
├── static/                     # Static files
│   ├── index.html             # Main HTML
│   ├── css/
│   │   └── style.css          # Custom CSS
│   └── js/
│       ├── i18n.js            # UI translations (English/Korean)
│       └── main.js            # Client JavaScript
├── uploads/                   # Temporary storage for uploads (auto-generated)
└── outputs/                   # Generated files (auto-generated)
```

## API Endpoints

### Tasks
- `POST /api/text-to-image` - Generate an image from text
- `POST /api/image-to-image` - Generate an image from images
- `POST /api/image-upscale/inspect` - Inspect an upscale input and check 8K eligibility
- `POST /api/image-jobs/upscale` - Start single-image upscaling (`files`, `resolution`)
- `GET /api/image-jobs/{job_id}` - Retrieve upscale status / result
- `GET /api/image-info/{filename}` - Inspect output dimensions / format / actual transparency
- `POST /api/text-to-video` - Generate a video from text
- `POST /api/image-to-video` - Generate a video from images
- `POST /api/text-to-speech` - Generate speech from text

### Image Requests

- The default image model is Nano Banana 3 (`gemini-nano-banana-3`); Nano Banana 2.1 remains available in the model selector.
- Nano Banana 3 supports 1K / 2K / 4K / 8K output, with this app defaulting to 2K. Requests for 8K use `v1beta`. Nano Banana 2.1 supports 1K / 2K / 4K.
- Gemini image generation and editing use `generateContent` with `store=False` by default, excluding the requests and responses from AI Studio project logs.
- Set `STORE=true` in `.env` to send `store=True`. Matching ignores case and surrounding whitespace; all other values or an unset variable use `store=False`. Restart the server after changing `.env`.
- Follow-up edits resend the full conversation from application memory, including input images and model response `thought_signature` fields. Restarting the server resets editing sessions.
- Requires `google-genai>=3.8.0,<4.0.0`; `uv.lock` pins version 3.8.0.

### Video Requests

- Text to Video / Image to Video use the same `STORE` setting, defaulting to `false`, through the `v1beta` Interactions API.
- With storage disabled, requests send `store=False`, `background=False`, `stream=False`, and `delivery="inline"`. The app saves the video from a completed response even if Gemini omits its interaction ID. The UI polls using the app's own job ID.
- Large videos, especially 1080p / 4K, may exceed inline response size limits. Service-hosted URI downloads require `STORE=true`; size-limit errors never trigger an automatic switch to storage.
- Stateless results disable ID-based video extension because conversation history is not retained by the API. `STORE=true` enables API background execution, URI downloads for 1080p / 4K, and ID-based extension; requests and responses are stored in AI Studio project logs.
- For a video generated without storage, the result panel explains how to set `STORE=true` in `.env`, restart the server, and generate a new video. The original video still cannot be extended.
- Changing this setting does not delete existing AI Studio logs.

### Transparent PNG / Upscaling

- Nano Banana 3 generation / editing offers Auto / Opaque / Transparent PNG backgrounds. The optional `background` form field accepts `AUTO` / `OPAQUE` / `TRANSPARENT`, defaulting to `AUTO`. Omitting it during a same-model edit inherits the previous background setting.
- Opaque / transparent settings use `v1beta` and `image_config.background`. Transparent output uses the API's default PNG format; originals and thumbnails preserve the alpha channel.
- Checkerboards in results / gallery and the viewer's checkerboard / white / black backgrounds affect preview only. Dimensions and transparency are inspected from actual image pixels; downloads retain the original file.
- Select Image Upscale or use the Upscale action in a result / gallery viewer. Upload one PNG / JPEG / WebP and choose 2K / 4K / 8K. Requests use Nano Banana 3, `v1beta`, and `task="UPSCALE"`, with no text prompt or aspect ratio.
- 8K requires more than 2,048 patches of 32x32 pixels or a long side of at least 4,096px. Smaller inputs must be upscaled to 2K first. Input dimensions, aspect ratio, and 8K eligibility are also validated by the server.
- Actual dimensions depend on the input: a 512x512 image requested at 4K outputs 2048x2048. The cost estimate is an upper bound including 1,120 input tokens and the requested output tier; actual billing follows the decoded output tier.
- Upscaling returns a job ID and polls status. The UI shows elapsed time, original / output dimensions, comparison switching, and 100% viewing. Transparent inputs require PNG output with transparent pixels preserved. The same `STORE` setting applies; in-memory job status is cleared on server restart.

### Speech Request

Call `POST /api/text-to-speech` with `Content-Type: application/json`. The previous Form fields `prompt` and `voice_name` are no longer supported.

```json
{
   "model": "gemini-3.8-flash-tts",
   "mode": "dialogue",
   "speakers": [
      {"speaker": "A", "voice": "Puck"},
      {"speaker": "B", "voice": "Kore"}
   ],
   "turns": [
      {"speaker": "A", "text": "Shall we take a walk? |Yes|", "style": "warm and friendly"},
      {"speaker": "B", "text": "<short pause> Let's go.", "style": "calm and relaxed"}
   ]
}
```

- Choose `gemini-3.8-flash-tts` or `gemini-3.8-flash-lite-tts`.
- `mode: "single"` uses speaker A only. `dialogue` requires both A and B to be defined and to have speaking turns.
- Style instructions are sent separately from spoken text. Supported insertions include `<laugh>`, `<sigh>`, `<cough>`, `<breath>`, `<short pause>`, and `<long pause>`. Backchannels such as `|Yes|` are dialogue-only.
- App limits: 1-100 turns, 16,000 text characters and 500 style characters per turn, and 24,000 text/style characters in total. Model input token limits apply separately.
- Responses include `output_file`, `model`, `duration_seconds`, `elapsed_seconds`, `usage`, and `script`. Output is a complete 24kHz mono PCM16 WAV, saved after generation finishes.

### Prompt Management
- `GET /api/prompts` - List prompts
- `POST /api/prompts` - Save a prompt
- `PUT /api/prompts/{id}` - Update a prompt
- `DELETE /api/prompts/{id}` - Delete a prompt

### File Download
- `/outputs/{filename}` - Download a generated file

## Usage

1. Open the application in a browser
2. Select a task type
3. Upload input files if needed (drag-and-drop or file picker)
4. Adjust settings (image aspect ratio, video resolution, voice, etc.)
5. Enter a prompt
6. Click the Run button
7. Review and download the result

### Speech Script Editor

#### What a Line Means

`Line 1`, `Line 2`, and so on represent **speaking turns**, not individual sentences. A line can contain several sentences spoken by the same speaker. Start a new line when the speaker changes or when you want a different delivery style for another part of the same speaker's speech.

Lines are read from top to bottom. Add turns with the add-line button, reorder them with the up/down arrows, or remove them with the trash button. Fill in or remove empty lines before running generation.

#### Single Speaker

1. Select `Text to Speech` and expand **Settings**.
2. Choose a TTS model and select **Single speaker**.
3. Choose a voice under **Voice A**, such as `Zephyr`.
4. Enter the text in the script lines. Every line uses A's voice, but each line can have its own delivery style.
5. Run generation, then play the result in the audio player or download the WAV.

#### Two Speakers

1. Select **Two speakers** in Settings.
2. Choose **Voice A** and **Voice B** separately. For example, assign `Puck` to A and `Kore` to B.
3. Use the **A/B selector at the top of each line** to choose who reads that line. Do not add `A:` or `B:` to the spoken text itself.
4. Enter at least one line for each speaker, then run generation. Lines do not have to alternate between A and B.

| Line | Speaker selection | Text | Voice used |
| --- | --- | --- | --- |
| Line 1 | A | Where shall we go today? | Puck |
| Line 2 | B | Let's go to the park. The weather is lovely. | Kore |
| Line 3 | A | Sounds good. Let's leave now. | Puck |

**The line number does not determine the speaker.** Every line assigned to A uses Voice A from Settings; every line assigned to B uses Voice B. In single-speaker mode, the per-line A/B selectors and Voice B setting are hidden.

#### Voice vs. Delivery Style

- **Voice** is the voice identity selected per speaker in Settings. Changing Voice A applies to every line assigned to A.
- **Delivery style** controls the tone and emotion of an individual line. The same voice can sound calm in one line and excited in another.
- Choose a style preset or select the custom option and enter instructions such as `Speak slowly and warmly.` Style instructions are sent separately from spoken text; do not put them in the dialogue itself.

#### Vocalization / Pause Tags

Click the insertion point in a line's text, then choose an item from **Vocalization / pause**. The tag is inserted at that line's cursor position, replacing any selected text. You can select the same tag again to insert it repeatedly. Delete or move inserted tags directly in the text.

| Tag | Meaning |
| --- | --- |
| `<laugh>` | Laughter |
| `<sigh>` | A sigh |
| `<cough>` | A cough |
| `<breath>` | A breath |
| `<short pause>` | A short pause |
| `<long pause>` | A long pause |

For example, `Let me think. <short pause> All right, let's begin.` requests a brief pause in the middle. Tags do not change the speaker, and exact pause lengths or vocal expressions can vary between generations.

#### Other Speaker Reactions (Backchannels)

An **Other speaker reaction** is a short response from the other speaker during the current speaker's turn. Use it for acknowledgements such as `Yes`, `Exactly`, or `Hmm`. This feature is available **only in two-speaker mode**.

Click the insertion point in the line's text, enter `Exactly` in that line's reaction field, and click the adjacent **Insert backchannel** button. The button adds the delimiters automatically, producing `|Exactly|`; enter only the reaction in the field, without pipe characters. You can also type `|Exactly|` directly into the script.

For example, assign this line to speaker A:

```text
The weather is lovely today. |Exactly| It's perfect for a walk.
```

The ordinary text is assigned to A's voice, while `Exactly` requests a reaction in B's voice. A backchannel in a B line instead uses A's voice. The model generates the actual timing and intonation.

A separate B line gives B a speaking turn; a backchannel within A's line inserts a brief response during A's turn. Put longer replies in separate lines. Backchannels do not replace the other speaker's required script line: the current app requires at least one separate line assigned to each of A and B. Before generating a dialogue script in single-speaker mode, remove its `|reaction|` segments or rewrite them as ordinary text.

#### Saving and Costs

Structured speech scripts are not persisted yet; the existing prompt Save/List buttons are hidden for speech tasks. Streaming playback, Voice Design, voice replication, and A/B comparisons are not included.

Estimated costs use input/output tokens in USD. Through 2026-12-31, input costs $0.50 per million tokens for both models; audio output costs $9 for Flash and $6 for Flash-Lite. From 2027-01-01, rates become $1, $18, and $12 respectively (server UTC). Per-minute estimates use 25 audio tokens per second and exclude input costs. Check [official pricing](https://ai.google.dev/gemini-api/docs/pricing) for actual billing.

Run speech and image regression tests with `uv run python -m unittest test_tts test_image_generation -q`. Tests mock API responses and do not perform paid generation.

### Language Setting

Use the language selector in the top-right corner of the page (or the login page) to switch between English and Korean. The default is English, and your choice is stored in the browser's `localStorage` and restored on your next visit. The same value is also stored in a `lang` cookie so that server-side error messages and the login page follow the selected language.

## Tech Stack

### Backend
- **FastAPI**: Web framework
- **Uvicorn**: ASGI server
- **google-generativeai**: Gemini API (Image to Image)
- **google-genai**: Gemini API (other tasks)
- **Pillow**: Image processing
- **SQLite**: Prompt storage

### Frontend
- **Bootstrap 5**: UI framework
- **Bootstrap Icons**: Icons
- **Vanilla JavaScript**: Client logic

## Troubleshooting

### Checking Logs

```bash
# Follow logs in real time
tail -f server.log

# View the whole log
cat server.log

# View the last 100 lines
tail -n 100 server.log
```

### Health Check

Check whether the server is running properly:
```bash
curl http://localhost:33000/health
```

Example response:
```json
{
  "status": "healthy",
  "api_key_loaded": true,
   "outputs_dir": "/path/to/gemini-playground/outputs",
  "outputs_dir_exists": true,
   "db_path": "/path/to/gemini-playground/data.db",
  "db_exists": true
}
```

### Common Issues

1. **500 Internal Server Error**
   - Check `server.log` for the detailed error message
   - Verify that the API key is loaded: `curl http://localhost:33000/health`
   - Check the environment variable: `echo $GEMINI_API_KEY`

2. **API key issues**
   ```bash
   # Check the .env file location
   ls -la ../.env
   
   # Check the .env file (key value hidden)
   cat ../.env | grep GEMINI_API_KEY
   ```

3. **Port conflict**
   ```bash
   # Find the process using port 33000
   lsof -i :33000
   netstat -tlnp | grep 33000
   ```

4. **Permission issues**
   ```bash
   # Check permissions of the uploads and outputs directories
   ls -ld uploads outputs
   
   # Grant permissions
   chmod 755 uploads outputs
   ```

5. **Remote access issues**
   - Make sure port 33000 is open in the firewall
   - Check the server IP address: `ip addr` or `ifconfig`
   - Test the connection from the client: `telnet [server IP] 33000`

### Enabling Verbose Logging

Detailed logging is enabled by default, but if you need more information:

```python
# Change the logging level at the top of app.py
logging.basicConfig(
    level=logging.DEBUG,  # change INFO -> DEBUG
    ...
)
```

## Notes

- Video generation can take a long time (several minutes to tens of minutes)
- Uploading large files may cause timeouts
- For remote access, port 33000 must be open in the firewall
- For HTTPS, use a separate reverse proxy (nginx, Caddy, etc.)
- The web app uses its own SQLite database (`data.db`)
  - Prompts are managed separately from the desktop GUI version

## Security

- Adding an authentication/authorization system is recommended for production
- Never expose the API key to the client
- Setting a file upload size limit is recommended
- Adjust the CORS settings to fit your needs

## License

MIT License

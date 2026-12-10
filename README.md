# Gemini Playground

[English](README.en.md) | **한국어**

FastAPI 기반 웹 애플리케이션으로 Google Gemini API를 활용한 이미지, 비디오, 음성 생성 도구



![](screenshot.webp)

## 주요 기능

### 지원 작업
- **Text to Image**: 텍스트 프롬프트로 이미지 생성 (Gemini generateContent, 기본 `store=False`)
- **Image to Image**: 입력 이미지를 기반으로 새로운 이미지 생성 (Gemini generateContent, 기본 `store=False`)
- **Text to Video**: Gemini Omni 1.2 Flash로 텍스트 프롬프트에서 비디오 생성
- **Image to Video**: Gemini Omni 1.2 Flash로 입력 이미지를 비디오로 변환
- **Text to Speech**: Gemini 3.8 Flash / Flash-Lite TTS로 단일 낭독 및 두 화자 대화 생성 (30가지 음성, Interactions API)

### 웹 UI 기능
- 반응형 디자인 (PC 및 모바일 지원)
- 드래그앤드롭 파일 업로드 (PC)
- 실시간 로그 표시
- 생성된 파일 미리보기 및 다운로드
- 프롬프트 저장/관리
- 영어/한국어 UI 지원 (기본값 영어, 선택한 언어는 브라우저에 저장)

## 설치 및 실행

### uv를 이용한 실행 (권장)

0. uv가 설치되어 있지 않다면
```bash
pip install uv
```

1. **.env 파일 생성**
```env
cp .env.example .env
vi .env
```

2. **웹 애플리케이션 실행**
```bash
uv run app.py
```

uv가 자동으로 가상환경 생성 및 의존성 설치를 처리.
서버가 뜨면 기본 브라우저로 http://localhost:33000 이 자동으로 열린다.
- 끄려면 `.env`에 `OPEN_BROWSER=false` 지정
- GUI 디스플레이가 없는 Linux(ssh 접속 서버, systemd 등)에서는 자동으로 건너뛰며, 브라우저를 찾지 못해도 서버 실행에는 영향이 없다

3. **접속**
- 로컬: http://localhost:33000
- 외부: http://[서버IP]:33000

## 서버 배포 (백그라운드 실행)

### 방법 1: 셸 스크립트 사용 (Linux/Mac)

```bash
# 실행 권한 부여
chmod +x start_server.sh stop_server.sh

# 서버 시작
./start_server.sh

# 로그 확인
tail -f server.log

# 서버 중지
./stop_server.sh
```

### 방법 2: nohup 직접 사용

```bash
cd /path/to/gemini-playground
nohup uv run app.py > server.log 2>&1 &
echo $! > server.pid

# 서버 중지
kill $(cat server.pid)
```

### 방법 3: systemd 서비스 (권장 - Linux)

1. **서비스 파일 수정**
```bash
# gemini-playground.service 파일에서 다음 항목 수정:
# - YOUR_USERNAME: 실제 사용자명
# - /path/to/gemini-playground: 실제 경로
```

2. **서비스 설치**
```bash
sudo cp gemini-playground.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable gemini-playground
sudo systemctl start gemini-playground
```

3. **서비스 관리**
```bash
# 상태 확인
sudo systemctl status gemini-playground

# 로그 확인
sudo journalctl -u gemini-playground -f

# 서비스 중지
sudo systemctl stop gemini-playground

# 서비스 재시작
sudo systemctl restart gemini-playground
```

### 방법 4: screen 또는 tmux 사용

```bash
# screen 사용
screen -S gemini-playground
cd /path/to/gemini-playground
uv run app.py
# Ctrl+A, D로 detach

# 다시 접속
screen -r gemini-playground

# tmux 사용
tmux new -s gemini-playground
cd /path/to/gemini-playground
uv run app.py
# Ctrl+B, D로 detach

# 다시 접속
tmux attach -t gemini-playground
```

### Windows 배포

```cmd
# start_server.bat 실행
start_server.bat
```

또는 Windows 서비스로 등록하려면 NSSM(Non-Sucking Service Manager) 사용 권장

## 디렉토리 구조

```
/
├── app.py                      # FastAPI 백엔드
├── pyproject.toml              # uv 프로젝트 설정
├── requirements.txt            # Python 의존성
├── README.md                   # 문서 (한국어)
├── README.en.md                # 문서 (영어)
├── .gitignore                  # Git 설정
├── start_server.sh             # 서버 시작 스크립트 (Linux/Mac)
├── stop_server.sh              # 서버 중지 스크립트 (Linux/Mac)
├── start_server.bat            # 서버 시작 스크립트 (Windows)
├── gemini-playground.service   # systemd 서비스 파일
├── data.db                     # 프롬프트 데이터베이스 (자동 생성, Git 무시)
├── server.log                  # 서버 로그 (자동 생성, Git 무시)
├── server.pid                  # 프로세스 ID (자동 생성, Git 무시)
├── static/                     # 정적 파일
│   ├── index.html             # 메인 HTML
│   ├── css/
│   │   └── style.css          # 커스텀 CSS
│   └── js/
│       ├── i18n.js            # UI 번역 사전 (영어/한국어)
│       └── main.js            # 클라이언트 JavaScript
├── uploads/                   # 업로드된 파일 임시 저장 (자동 생성)
└── outputs/                   # 생성된 파일 저장 (자동 생성)
```

## API 엔드포인트

### 작업 실행
- `POST /api/text-to-image` - 텍스트로 이미지 생성
- `POST /api/image-to-image` - 이미지로 이미지 생성
- `POST /api/image-upscale/inspect` - 업스케일 입력 정보 / 8K 가능 여부 확인
- `POST /api/image-jobs/upscale` - 단일 이미지 업스케일 시작 (`files`, `resolution`)
- `GET /api/image-jobs/{job_id}` - 업스케일 상태 / 결과 조회
- `GET /api/image-info/{filename}` - 출력 이미지 크기 / 형식 / 실제 투명도 조회
- `POST /api/text-to-video` - 텍스트로 비디오 생성
- `POST /api/image-to-video` - 이미지로 비디오 생성
- `POST /api/text-to-speech` - 텍스트로 음성 생성

### 이미지 생성 요청

- 기본 이미지 모델은 Nano Banana 3 (`gemini-nano-banana-3`)이며, Nano Banana 2.1도 모델 선택 목록에서 계속 사용할 수 있다.
- Nano Banana 3는 1K / 2K / 4K / 8K 출력을 지원하며, 이 앱의 기본 해상도는 2K이다. 8K 요청에는 `v1beta`를 사용한다. Nano Banana 2.1은 1K / 2K / 4K를 지원한다.
- Gemini 이미지 생성과 편집은 기본적으로 `generateContent`의 `store=False`로 호출하여 AI Studio 프로젝트 로그에 해당 요청과 응답을 저장하지 않는다.
- `.env`에 `STORE=true`를 지정하면 `store=True`로 호출한다. 값은 대소문자와 앞뒤 공백을 무시하며, `true` 이외의 값이나 미설정 상태에서는 `store=False`를 사용한다. `.env` 변경 후에는 서버를 재시작한다.
- 이어서 편집할 때는 입력 이미지와 모델 응답의 `thought_signature`를 포함한 전체 대화 이력을 애플리케이션 메모리에서 재전송한다. 서버를 재시작하면 편집 세션이 초기화된다.
- SDK 의존성은 `google-genai>=3.8.0,<4.0.0`이며, `uv.lock`에는 3.8.0을 고정한다.

### 비디오 생성 요청

- Text to Video / Image to Video에도 동일한 `STORE` 설정을 적용하며 기본값은 `false`이다. Interactions API는 `v1beta`를 사용한다.
- 비저장 모드에서는 `store=False`, `background=False`, `stream=False`, `delivery="inline"`으로 호출한다. Gemini 작업 ID 없이도 완료 응답에 포함된 비디오를 저장하며, 화면에서는 앱 자체의 작업 ID로 진행 상태를 조회한다.
- 큰 비디오, 특히 1080p / 4K는 inline 응답 크기 제한으로 실패할 수 있다. 서비스 제공 URI 다운로드에는 `STORE=true`가 필요하며, 크기 제한 오류가 발생해도 저장 모드로 자동 전환하지 않는다.
- 비저장 결과는 서버에 대화 이력을 보관하지 않으므로 기존 ID 기반 비디오 연장 기능을 비활성화한다. `STORE=true`이면 API 백그라운드 실행, 1080p / 4K URI 다운로드와 ID 기반 연장을 사용하며 AI Studio 프로젝트 로그에 요청과 응답을 저장한다.
- 비저장 모드의 결과 화면에는 `.env`에 `STORE=true`를 지정하고 서버를 재시작한 뒤 새 비디오를 생성하라는 안내가 표시된다. 이미 비저장 모드로 생성한 비디오는 연장할 수 없다.
- 설정 변경은 기존 AI Studio 로그를 삭제하지 않는다.

### 투명 PNG / 업스케일

- Nano Banana 3의 이미지 생성 / 편집 설정에서 배경을 자동 / 불투명 / 투명 PNG로 선택한다. `background` Form 필드는 `AUTO` / `OPAQUE` / `TRANSPARENT`를 받으며 기본값은 `AUTO`이다. 같은 모델로 이어서 편집할 때 생략하면 이전 배경 옵션을 유지한다.
- 불투명 / 투명 옵션은 `v1beta`의 `image_config.background`로 전달한다. 투명 출력은 API의 기본 PNG 형식을 사용하며, 원본과 썸네일의 알파 채널을 보존한다.
- 결과 / 갤러리의 체커보드와 원본 뷰어의 체커보드 / 흰색 / 검정 선택은 미리보기에만 적용한다. 크기 / 투명도 표시는 실제 이미지 픽셀을 검사하며 다운로드 파일은 변경하지 않는다.
- 작업 목록의 이미지 업스케일, 생성 결과 또는 갤러리 뷰어의 업스케일 버튼으로 입력한다. PNG / JPEG / WebP 한 장을 선택하고 2K / 4K / 8K 목표 해상도로 실행한다. 프롬프트와 비율은 전송하지 않으며 Nano Banana 3의 `v1beta` / `task="UPSCALE"`을 사용한다.
- 8K 입력은 32x32 패치 2,048개 초과 또는 긴 변 4,096px 이상이어야 한다. 조건에 못 미치면 8K를 선택할 수 없으며 먼저 2K로 처리한다. 입력 크기 / 비율 조건은 서버에서도 검사한다.
- 실제 출력 크기는 입력에 따라 달라진다. 예를 들어 512x512 입력의 4K 요청 결과는 2048x2048이다. 예상 비용은 입력 1,120토큰과 요청 등급의 출력 비용을 합친 상한이며, 실제 출력 등급에 따라 과금한다.
- 업스케일은 작업 ID를 반환한 뒤 상태를 조회한다. 화면에는 경과 시간, 원본 / 결과 크기, 비교 전환과 100% 보기를 제공한다. 투명 입력은 PNG 출력과 투명 픽셀 보존 여부를 검증한다. `STORE` 설정을 동일하게 적용하며, 서버 재시작 시 메모리의 작업 상태는 초기화된다.

### 음성 생성 요청

`POST /api/text-to-speech`는 `Content-Type: application/json`으로 호출한다. 기존 Form의 `prompt`, `voice_name` 형식은 지원하지 않는다.

```json
{
   "model": "gemini-3.8-flash-tts",
   "mode": "dialogue",
   "speakers": [
      {"speaker": "A", "voice": "Puck"},
      {"speaker": "B", "voice": "Kore"}
   ],
   "turns": [
      {"speaker": "A", "text": "산책할까요? |좋아요|", "style": "warm and friendly"},
      {"speaker": "B", "text": "<short pause> 같이 가요.", "style": "calm and relaxed"}
   ]
}
```

- 모델은 `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts` 중 선택한다.
- `mode: "single"`은 화자 A만 사용하며, `dialogue`는 A와 B를 모두 정의하고 각 화자의 대사를 포함해야 한다.
- 스타일은 대사와 별도로 전달한다. `<laugh>`, `<sigh>`, `<cough>`, `<breath>`, `<short pause>`, `<long pause>`를 삽입할 수 있으며, `|반응|` 맞장구는 두 화자 모드에서만 사용한다.
- 앱 제한은 1~100행, 행당 대사 16,000자·스타일 500자, 전체 대사와 스타일 합계 24,000자다. 모델의 입력 토큰 제한은 별도로 적용된다.
- 응답에는 `output_file`, `model`, `duration_seconds`, `elapsed_seconds`, `usage`, `script`가 포함된다. 출력은 24kHz 모노 PCM16 WAV이며 전체 생성 완료 후 저장한다.

### 프롬프트 관리
- `GET /api/prompts` - 프롬프트 목록 조회
- `POST /api/prompts` - 프롬프트 저장
- `PUT /api/prompts/{id}` - 프롬프트 수정
- `DELETE /api/prompts/{id}` - 프롬프트 삭제

### 파일 다운로드
- `/outputs/{filename}` - 생성된 파일 다운로드

## 사용 방법

1. 브라우저에서 애플리케이션 접속
2. 작업 유형 선택
3. 필요시 입력 파일 업로드 (드래그앤드롭 또는 파일 선택)
4. 설정 조정 (이미지 비율, 비디오 해상도, 음성 등)
5. 프롬프트 입력
6. 실행 버튼 클릭
7. 결과 확인 및 다운로드

### 음성 대본 편집

#### Line(대사 행)의 의미

영어 UI의 `Line 1`, `Line 2`는 한국어 UI의 `대사 1`, `대사 2`에 해당한다. 한 행은 **한 화자가 말하는 차례**이며, 문장 하나로 제한하지 않는다. 같은 화자가 이어서 말할 여러 문장을 한 행에 넣어도 된다. 화자가 바뀌거나 같은 화자의 말투를 구간별로 바꾸려면 행을 나눈다.

대본은 화면의 위에서 아래 순서로 읽는다. 행 추가 버튼으로 새 대사를 만들고, 위/아래 화살표로 순서를 바꾸거나 휴지통 버튼으로 행을 삭제한다. 빈 행은 채우거나 삭제한 뒤 실행한다.

#### 단일 낭독

1. 작업에서 `Text to Speech`를 선택하고 **설정(Settings)**을 펼친다.
2. TTS 모델을 선택하고 **단일 낭독(Single speaker)**을 선택한다.
3. **화자 A 음성(Voice A)**에서 목소리를 선택한다. 예를 들어 `Zephyr`를 선택한다.
4. 대사 행에 읽을 내용을 입력한다. 모든 행은 A의 목소리로 읽으며, 행마다 발화 스타일을 다르게 지정할 수 있다.
5. 실행 후 결과의 오디오 플레이어에서 재생하거나 WAV를 다운로드한다.

#### 두 화자 대화

1. 설정에서 **두 화자 대화(Two speakers)**를 선택한다.
2. **화자 A 음성(Voice A)**과 **화자 B 음성(Voice B)**을 각각 선택한다. 예를 들어 A는 `Puck`, B는 `Kore`로 지정한다.
3. 각 대사 행 상단의 **A/B 선택란**으로 해당 행을 읽을 화자를 지정한다. 대사 안에 `A:`나 `B:`를 직접 적을 필요는 없다.
4. 두 화자 모두 최소 한 행씩 대사를 입력한 뒤 실행한다. A/B를 반드시 번갈아 배치할 필요는 없다.

| 행 | 화자 선택 | 대사 | 사용 목소리 |
| --- | --- | --- | --- |
| Line 1 / 대사 1 | A | 오늘 어디 갈까요? | Puck |
| Line 2 / 대사 2 | B | 공원에 가요. 날씨가 좋네요. | Kore |
| Line 3 / 대사 3 | A | 좋아요. 지금 출발해요. | Puck |

**행 번호가 화자를 결정하지 않는다.** A로 지정한 모든 행에는 설정의 A 음성을, B로 지정한 모든 행에는 B 음성을 사용한다. 단일 낭독에서는 행별 A/B 선택란과 B 음성 설정을 표시하지 않는다.

#### 목소리와 발화 스타일의 차이

- **목소리**는 설정에서 화자별로 정하는 음색이다. A의 목소리를 바꾸면 A가 읽는 모든 행에 적용된다.
- **발화 스타일(Delivery style)**은 각 행의 말투와 감정이다. 같은 목소리로도 행마다 차분하게 또는 신나게 읽도록 지정할 수 있다.
- 스타일 프리셋을 선택하거나 직접 입력 옵션에서 `Speak slowly and warmly.` 같은 지시를 입력한다. 지시는 대사와 별도로 전달하므로, 읽을 문장 안에 스타일 설명을 적을 필요는 없다.

#### 발성 / 휴지 태그

대사에서 삽입할 위치를 클릭한 뒤 **발성 / 휴지(Vocalization / pause)** 목록에서 항목을 선택한다. 선택한 태그가 해당 행의 커서 위치에 삽입되며, 대사 일부를 선택한 상태라면 그 부분을 대체한다. 같은 태그를 연속으로 선택해 여러 번 넣을 수도 있다. 삽입된 태그는 대사에서 직접 삭제하거나 이동한다.

| 태그 | 의미 |
| --- | --- |
| `<laugh>` | 웃음 |
| `<sigh>` | 한숨 |
| `<cough>` | 기침 |
| `<breath>` | 숨소리 |
| `<short pause>` | 짧은 휴지 |
| `<long pause>` | 긴 휴지 |

예를 들어 `잠깐 생각해 볼게요. <short pause> 좋아요, 시작해요.`는 중간에 잠깐 쉬도록 지시한다. 태그는 화자를 바꾸는 기능이 아니며, 정확한 휴지 길이나 표현은 생성 결과에 따라 달라질 수 있다.

#### 상대 화자의 맞장구

**맞장구(Other speaker reaction)**는 현재 화자가 말하는 중간에 상대 화자가 짧게 반응하도록 넣는 대사다. `네`, `맞아요`, `음` 같은 추임새에 사용하며 **두 화자 대화에서만 사용**한다.

대사에서 삽입할 위치를 클릭하고, 해당 행의 맞장구 입력란에 `맞아요`를 입력한 뒤 옆의 **맞장구 삽입(Insert backchannel)** 버튼을 누른다. 버튼이 자동으로 `|맞아요|` 형식을 만들므로 입력란에는 세로줄 없이 반응만 적는다. 대사에 `|맞아요|`를 직접 입력해도 된다.

화자 A의 행에 다음과 같이 입력한다.

```text
오늘 날씨가 정말 좋네요. |맞아요| 산책하기 딱 좋겠어요.
```

일반 대사는 A의 목소리로 읽고, `맞아요`는 B의 목소리로 반응하도록 요청한다. B의 행에 맞장구를 넣으면 반대로 A가 반응한다. 실제 반응 타이밍과 억양은 모델이 생성한다.

별도 B 행을 추가하면 B에게 발언 차례를 넘기는 것이고, A 행 안의 맞장구는 A의 발화에 짧은 반응을 끼워 넣는 것이다. 긴 답변은 별도 행으로 작성한다. 맞장구만 넣어서는 상대 화자의 대사 행을 대신할 수 없으며, 현재 앱에서는 A와 B 모두 별도 대사 행이 필요하다. 맞장구가 있는 대본을 단일 낭독으로 바꾸면 `|반응|` 부분을 제거하거나 일반 대사로 수정해야 실행할 수 있다.

#### 저장 및 비용

구조화된 음성 대본은 아직 저장하지 않으며, 음성 작업에서는 기존 프롬프트 저장/목록 버튼을 표시하지 않는다. 스트리밍 재생, Voice Design, 음성 복제, A/B 비교는 포함하지 않는다.

예상 비용은 입력·출력 토큰 기준 USD다. 2026-12-31까지 입력은 두 모델 모두 $0.50/백만 토큰, 음성 출력은 Flash $9·Flash-Lite $6/백만 토큰이다. 2027-01-01부터 각각 $1, $18, $12를 적용한다(서버 UTC 기준). 분당 예상치는 초당 25개 음성 토큰으로 계산한 출력 비용이며 입력 비용은 별도다. 실제 청구는 [공식 요금](https://ai.google.dev/gemini-api/docs/pricing)을 확인한다.

음성 및 이미지 회귀 테스트는 `uv run python -m unittest test_tts test_image_generation -q`로 실행한다. 테스트는 API 응답을 모의하며 실제 유료 생성은 수행하지 않는다.

### 언어 설정

페이지(또는 로그인 페이지) 우측 상단의 언어 선택으로 영어/한국어를 전환한다. 기본값은 영어이며, 선택한 언어는 브라우저 `localStorage`에 저장되어 다음 접속 시에도 유지된다. 서버 오류 메시지와 로그인 페이지도 같은 언어로 표시되도록 선택값을 `lang` 쿠키에도 함께 저장한다.

## 기술 스택

### 백엔드
- **FastAPI**: 웹 프레임워크
- **Uvicorn**: ASGI 서버
- **google-generativeai**: Gemini API (Image to Image)
- **google-genai**: Gemini API (기타 작업)
- **Pillow**: 이미지 처리
- **SQLite**: 프롬프트 저장

### 프론트엔드
- **Bootstrap 5**: UI 프레임워크
- **Bootstrap Icons**: 아이콘
- **Vanilla JavaScript**: 클라이언트 로직

## 문제 해결 (Troubleshooting)

### 로그 확인 방법

```bash
# 실시간 로그 확인
tail -f server.log

# 전체 로그 보기
cat server.log

# 최근 100줄만 보기
tail -n 100 server.log
```

### 헬스 체크

서버가 정상적으로 실행 중인지 확인:
```bash
curl http://localhost:33000/health
```

응답 예시:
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

### 일반적인 문제

1. **500 Internal Server Error 발생 시**
   - `server.log` 파일에서 상세한 에러 메시지 확인
   - API 키가 올바르게 로드되었는지 확인: `curl http://localhost:33000/health`
   - 환경 변수 확인: `echo $GEMINI_API_KEY`

2. **API 키 문제**
   ```bash
   # .env 파일 위치 확인
   ls -la ../.env
   
   # .env 파일 내용 확인 (키 값은 숨김)
   cat ../.env | grep GEMINI_API_KEY
   ```

3. **포트 충돌**
   ```bash
   # 33000 포트 사용 중인 프로세스 확인
   lsof -i :33000
   netstat -tlnp | grep 33000
   ```

4. **권한 문제**
   ```bash
   # uploads, outputs 디렉토리 권한 확인
   ls -ld uploads outputs
   
   # 권한 부여
   chmod 755 uploads outputs
   ```

5. **원격 접속 문제**
   - 방화벽에서 33000 포트가 열려있는지 확인
   - 서버 IP 주소 확인: `ip addr` 또는 `ifconfig`
   - 클라이언트에서 연결 테스트: `telnet [서버IP] 33000`

### 상세 로그 활성화

기본적으로 상세 로깅이 활성화되어 있지만, 더 자세한 정보가 필요한 경우:

```python
# app.py 상단의 로깅 레벨 변경
logging.basicConfig(
    level=logging.DEBUG,  # INFO -> DEBUG로 변경
    ...
)
```

## 주의사항

- 비디오 생성은 시간이 오래 걸릴 수 있습니다 (수 분 ~ 수십 분)
- 대용량 파일 업로드 시 타임아웃이 발생할 수 있습니다
- 외부 접속 시 방화벽에서 33000 포트를 열어야 합니다
- HTTPS 설정은 별도로 리버스 프록시(nginx, Caddy 등)를 사용하세요
- 웹앱은 독립적인 SQLite 데이터베이스(`data.db`)를 사용합니다
  - 데스크톱 GUI 버전의 프롬프트와 별도로 관리됩니다

## 보안

- 프로덕션 환경에서는 인증/인가 시스템 추가 권장
- API 키는 절대 클라이언트에 노출하지 않도록 주의
- 파일 업로드 크기 제한 설정 권장
- CORS 설정을 필요에 맞게 조정하세요

## 라이선스

MIT License


// 다국어(i18n) 지원
// 언어 선택은 localStorage에 저장하고, 서버 오류 메시지/로그인 페이지 언어 결정을 위해 "lang" 쿠키에도 동기화한다.
// 정적 요소는 data-i18n / data-i18n-placeholder / data-i18n-title / data-i18n-alt 속성으로 번역한다.

const LANG_STORAGE_KEY = 'lang';
const SUPPORTED_LANGS = ['en', 'ko'];
const DEFAULT_LANG = 'en';

const I18N = {
    en: {
        'nav.galleryToggle': 'Show/hide gallery',
        'nav.logout': 'Logout',
        'nav.language': 'Language',
        'gallery.title': 'Generated Media',
        'gallery.hide': 'Hide',
        'gallery.empty': 'No media generated yet.',
        'op.title': 'Select Task',
        'image.background': 'Background',
        'image.auto': 'Auto',
        'image.opaque': 'Opaque',
        'image.transparent': 'Transparent PNG',
        'image.backgroundHelp': 'Transparent output is saved as PNG. Describe the subject without a solid background.',
        'image.previewBackground': 'Preview background',
        'image.checker': 'Checkerboard',
        'image.white': 'White',
        'image.black': 'Black',
        'image.actualSize': '100% view',
        'image.fit': 'Fit to view',
        'image.info': '{width} x {height} px / {format} / {alpha}',
        'image.alpha': 'Transparent',
        'image.noAlpha': 'Opaque',
        'image.infoFailed': 'Could not read image details.',
        'upscale.title': 'Image Upscale',
        'upscale.action': 'Upscale',
        'upscale.run': 'Run Upscale',
        'upscale.help': 'Nano Banana 3 / One image at a time. Preserves the original composition and aspect ratio.',
        'upscale.resolution': 'Target resolution',
        'upscale.sizeHelp': 'Actual output size depends on the input. For example, 512 x 512 at 4K produces 2048 x 2048.',
        'upscale.needsInput': 'Select an image to check 8K availability.',
        'upscale.needs2k': '8K needs a larger input. Upscale to 2K first.',
        'upscale.ready8k': 'This input supports 8K upscaling.',
        'upscale.inspecting': 'Checking image dimensions and transparency...',
        'upscale.selectOne': 'Choose one PNG / JPEG / WebP image.',
        'upscale.original': 'Original',
        'upscale.result': 'Upscaled',
        'upscale.target': 'Requested tier: {resolution}',
        'upscale.progress': 'Upscaling... {seconds}s elapsed',
        'upscale.queued': 'Upscale job queued: {id}',
        'upscale.failed': 'Image upscaling failed.',
        'upscale.cost': 'Up to {price} / image',
        'upscale.costHelp': 'Estimate includes 1,120 input image tokens. Output is billed by the actual size, capped at the requested tier. As of {date}.',
        'file.title': 'Input Files (max {n})',
        'file.drop': 'Drag and drop files here, or',
        'file.choose': 'Choose Files',
        'file.selectedOne': 'Selected file: {name}',
        'file.selectedMany': 'Selected files: {n}',
        'settings.title': 'Settings',
        'settings.show': 'Show',
        'settings.hide': 'Hide',
        'settings.imageModel': 'Image Model',
        'settings.imageResolution': 'Image Resolution',
        'settings.imageRatio': 'Aspect Ratio',
        'settings.imageQuality': 'Image Quality',
        'settings.imageComplexity': 'Complexity',
        'settings.videoModel': 'Video Model',
        'settings.videoResolution': 'Video Resolution',
        'settings.videoRatio': 'Video Aspect Ratio',
        'settings.videoDuration': 'Video Duration',
        'settings.seconds': '{sec}s',
        'settings.landscape': '16:9 (Landscape)',
        'settings.portrait': '9:16 (Portrait)',
        'settings.voice': 'Voice',
        'tts.model': 'Speech Model',
        'tts.single': 'Single speaker',
        'tts.dialogue': 'Two speakers',
        'tts.voiceA': 'Voice A',
        'tts.voiceB': 'Voice B',
        'tts.script': 'Script',
        'tts.line': 'Line {n}',
        'tts.speaker': 'Speaker',
        'tts.text': 'Dialogue text',
        'tts.style': 'Delivery style',
        'tts.customStyle': 'Custom delivery style',
        'tts.natural': 'Natural',
        'tts.warm': 'Warm and friendly',
        'tts.calm': 'Calm and relaxed',
        'tts.excited': 'Excited and energetic',
        'tts.whisper': 'Soft whisper',
        'tts.narration': 'Clear narration',
        'tts.custom': 'Custom',
        'tts.addTurn': 'Add line',
        'tts.remove': 'Remove line',
        'tts.up': 'Move line up',
        'tts.down': 'Move line down',
        'tts.tag': 'Vocalization / pause',
        'tts.laugh': 'Laugh',
        'tts.sigh': 'Sigh',
        'tts.cough': 'Cough',
        'tts.breath': 'Breath',
        'tts.shortPause': 'Short pause',
        'tts.longPause': 'Long pause',
        'tts.reaction': 'Other speaker reaction',
        'tts.insertReaction': 'Insert backchannel',
        'tts.empty': 'Enter dialogue text for every line.',
        'tts.bothSpeakers': 'Enter at least one line for each speaker.',
        'tts.invalidReaction': 'Backchannels require two speakers and paired |reaction| delimiters.',
        'tts.tooLong': 'Script and styles must total at most 24,000 characters (100 lines max).',
        'tts.generated': '{model} · {duration}s audio · generated in {elapsed}s',
        'tts.cost': 'Estimated token cost: {price}',
        'tts.promo': 'Promotional rate through {date}',
        'tts.effective': 'Rate effective {date}',
        'pricing.title': 'Estimated Cost',
        'pricing.source': 'Official pricing',
        'pricing.na': 'No pricing info',
        'pricing.perImage': '{price} / image',
        'pricing.imageDetail': 'Per output image · input text and reference images billed separately · as of {date}',
        'pricing.openaiImageDetail': 'Text input {textInput} / 1M tokens, image input {imageInput} / 1M tokens, image output {output} / 1M tokens (as of {date})',
        'pricing.perMillionOutput': '{price} / 1M output tokens',
        'pricing.approxPerDuration': '~{price} / {sec}s',
        'pricing.omniDetailNoRate': 'Input {input} / 1M tokens · per-second rate for the selected resolution is not officially published · as of {date}',
        'pricing.omniDetail': '~{perSec} / sec · video output {output} / 1M tokens · {tps} tokens/sec at 720p · input {input} / 1M tokens · as of {date}',
        'pricing.perDuration': '{price} / {sec}s',
        'pricing.asOf': 'As of {date}',
        'pricing.videoDetail': '{perSec} / sec · audio included · billed only for generated video · as of {date}',
        'pricing.perMinute': '{price} / 1 min of output',
        'pricing.ttsDetail': '{model} · output {tps} tokens/sec · input text {input} / 1M tokens · as of {date}',
        'prompt.title': 'Prompt',
        'prompt.save': 'Save',
        'prompt.list': 'List',
        'prompt.placeholder': 'Enter your prompt... (any language is fine)',
        'prompt.modalTitle': 'Saved Prompts',
        'prompt.empty': 'No saved prompts.',
        'btn.run': 'Run',
        'btn.edit': 'Edit',
        'progress.processing': 'Processing...',
        'progress.videoGenerating': 'Generating video...',
        'progress.videoExtending': 'Extending video...',
        'result.title': 'Result',
        'result.textResponse': 'Text Response',
        'result.omniExtendTitle': 'Extend Scene',
        'result.omniExtendHelp': 'Currently {sec}s · extend 10s at a time, up to 40s in total.',
        'result.extendPlaceholder': 'Enter a prompt describing what to add...',
        'result.extendRun': 'Extend Video',
        'result.extendUnavailable': 'Video Extension Unavailable',
        'result.omniStorageDisabled': 'This video was generated with storage disabled and cannot be extended. To enable extension, set STORE=true in .env, restart the server, and generate a new video. With storage enabled, AI Studio logs requests and responses.',
        'result.omniMaxReached': 'The Gemini Omni video has reached the maximum extension limit (up to 30s input / 40s total).',
        'log.title': 'Log',
        'log.ready': 'Ready',
        'log.appReady': 'Web application ready',
        'log.configFailed': 'Failed to load model config, using defaults',
        'log.fileRemoved': 'File removed ({n} remaining)',
        'log.filesAdded': 'Files added: {added} (total: {total})',
        'log.maxFilesChanged': 'Max files changed: {n}',
        'log.videoFilesTrimmed': 'Input images trimmed to {n} due to the selected video model\'s limit.',
        'log.filesTrimmed': 'File count exceeded the limit and was trimmed to {n}.',
        'log.taskStart': 'Task started: {op} ({mode})',
        'log.sessionSaved': 'Session ID saved: {id}',
        'log.llmResponse': 'LLM response: {text}',
        'log.taskDone': 'Task completed',
        'log.error': 'Error: {msg}',
        'log.multiturn': 'Multi-turn mode: using session {id}',
        'log.multiturnNoImage': 'Multi-turn mode: using session {id} (sending prompt only, no images)',
        'log.videoGenerating': 'Generating video... (this may take a while)',
        'log.videoExtending': 'Extending video... (this may take a while)',
        'log.videoJobQueued': 'Video job queued: {id}',
        'log.extendStart': 'Video extension started',
        'log.extendDone': 'Video extension completed',
        'log.extendError': 'Video extension error: {msg}',
        'log.promptSaved': 'Prompt saved',
        'log.promptSaveError': 'Prompt save error: {msg}',
        'log.promptLoaded': 'Loaded prompt ID {id}',
        'log.promptDeleted': 'Prompt deleted',
        'log.promptListError': 'Prompt list load error: {msg}',
        'log.galleryFailed': 'Failed to load gallery',
        'log.baseImageLoaded': 'Base image loaded for {mode} editing: {name}',
        'log.editImageLoadFailed': 'Failed to load image for editing: {msg}',
        'log.mediaDeleted': 'Deleted {media}: {name}',
        'log.mediaDeleteFailed': 'Failed to delete {media}: {msg}',
        'alert.maxFiles': 'You can select up to {n} files.',
        'alert.enterPrompt': 'Please enter a prompt.',
        'alert.selectFile': 'Please select an input file.',
        'alert.taskFailed': 'Task failed. See the log for details.',
        'alert.enterExtendPrompt': 'Please enter a prompt for the extension.',
        'alert.noVideoToExtend': 'No video to extend.',
        'alert.extendFailed': 'Video extension failed. See the log for details.',
        'alert.enterPromptToSave': 'Please enter a prompt to save.',
        'alert.promptSaved': 'Prompt saved.',
        'alert.promptSaveError': 'An error occurred while saving the prompt.',
        'alert.promptDeleteError': 'An error occurred while deleting the prompt.',
        'alert.promptListError': 'An error occurred while loading the prompt list.',
        'alert.editImageLoadFailed': 'Could not load the image for editing.',
        'alert.mediaDeleteError': 'An error occurred while deleting the {media}.',
        'confirm.deletePrompt': 'Delete this prompt?',
        'confirm.deleteMedia': 'Delete this {media}?',
        'error.taskFailed': 'Task failed',
        'error.videoJobStart': 'Failed to start video job',
        'error.videoJobStatus': 'Failed to check video job status',
        'error.videoFailed': 'Video generation failed',
        'error.nonJson': 'Server returned {type} instead of JSON. HTTP {status}',
        'error.deleteFailed': 'Delete failed',
        'common.unknown': 'unknown',
        'common.download': 'Download',
        'common.remove': 'Remove',
        'viewer.image': 'Image',
        'viewer.video': 'Video',
        'viewer.editImage': 'Edit Image',
        'viewer.editVideo': 'Edit as Video',
        'viewer.delete': 'Delete',
        'viewer.originalAlt': 'Original image',
        'media.image': 'image',
        'media.video': 'video'
    },
    ko: {
        'nav.galleryToggle': '갤러리 보이기/숨기기',
        'nav.logout': '로그아웃',
        'nav.language': '언어',
        'gallery.title': '생성된 미디어',
        'gallery.hide': '숨기기',
        'gallery.empty': '아직 생성된 미디어가 없습니다.',
        'op.title': '작업 선택',
        'image.background': '배경',
        'image.auto': '자동',
        'image.opaque': '불투명',
        'image.transparent': '투명 PNG',
        'image.backgroundHelp': '투명 출력은 PNG로 저장합니다. 단색 배경 대신 피사체를 중심으로 설명하세요.',
        'image.previewBackground': '미리보기 배경',
        'image.checker': '체커보드',
        'image.white': '흰색',
        'image.black': '검정',
        'image.actualSize': '100% 보기',
        'image.fit': '화면에 맞추기',
        'image.info': '{width} x {height} px / {format} / {alpha}',
        'image.alpha': '투명',
        'image.noAlpha': '불투명',
        'image.infoFailed': '이미지 정보를 읽지 못했습니다.',
        'upscale.title': '이미지 업스케일',
        'upscale.action': '업스케일',
        'upscale.run': '업스케일 실행',
        'upscale.help': 'Nano Banana 3 / 한 장씩 처리하며 원본 구도와 비율을 유지합니다.',
        'upscale.resolution': '목표 해상도',
        'upscale.sizeHelp': '실제 출력 크기는 입력에 따라 달라집니다. 예를 들어 512 x 512 이미지를 4K로 요청하면 2048 x 2048로 출력합니다.',
        'upscale.needsInput': '이미지를 선택하면 8K 지원 여부를 확인합니다.',
        'upscale.needs2k': '8K에는 더 큰 입력이 필요합니다. 먼저 2K로 업스케일하세요.',
        'upscale.ready8k': '8K 업스케일을 지원하는 입력입니다.',
        'upscale.inspecting': '이미지 크기와 투명도를 확인하고 있습니다...',
        'upscale.selectOne': 'PNG / JPEG / WebP 이미지를 한 장 선택하세요.',
        'upscale.original': '원본',
        'upscale.result': '업스케일 결과',
        'upscale.target': '요청 해상도 등급: {resolution}',
        'upscale.progress': '업스케일 중... {seconds}초 경과',
        'upscale.queued': '업스케일 작업 등록됨: {id}',
        'upscale.failed': '이미지 업스케일에 실패했습니다.',
        'upscale.cost': '최대 {price} / 장',
        'upscale.costHelp': '입력 이미지 1,120토큰을 포함한 추정 상한입니다. 실제 출력 크기에 따라 과금하며 요청 등급을 넘지 않습니다. {date} 기준입니다.',
        'file.title': '입력 파일 (최대 {n}장)',
        'file.drop': '여기에 파일을 드래그앤드롭하거나',
        'file.choose': '파일 선택',
        'file.selectedOne': '선택된 파일: {name}',
        'file.selectedMany': '선택된 파일: {n}개',
        'settings.title': '설정',
        'settings.show': '보이기',
        'settings.hide': '숨기기',
        'settings.imageModel': '이미지 생성 모델',
        'settings.imageResolution': '이미지 해상도',
        'settings.imageRatio': '이미지 비율',
        'settings.imageQuality': '이미지 품질',
        'settings.imageComplexity': '복잡도 (Complexity)',
        'settings.videoModel': '비디오 생성 모델',
        'settings.videoResolution': '비디오 해상도',
        'settings.videoRatio': '비디오 비율',
        'settings.videoDuration': '비디오 길이',
        'settings.seconds': '{sec}초',
        'settings.landscape': '16:9 (가로)',
        'settings.portrait': '9:16 (세로)',
        'settings.voice': '음성 선택',
        'tts.model': '음성 모델',
        'tts.single': '단일 낭독',
        'tts.dialogue': '두 화자 대화',
        'tts.voiceA': '화자 A 음성',
        'tts.voiceB': '화자 B 음성',
        'tts.script': '대본',
        'tts.line': '대사 {n}',
        'tts.speaker': '화자',
        'tts.text': '읽을 대사',
        'tts.style': '발화 스타일',
        'tts.customStyle': '직접 입력한 발화 스타일',
        'tts.natural': '자연스럽게',
        'tts.warm': '따뜻하고 친근하게',
        'tts.calm': '차분하고 편안하게',
        'tts.excited': '신나고 활기차게',
        'tts.whisper': '부드러운 속삭임',
        'tts.narration': '또렷한 내레이션',
        'tts.custom': '직접 입력',
        'tts.addTurn': '대사 추가',
        'tts.remove': '대사 삭제',
        'tts.up': '대사 위로 이동',
        'tts.down': '대사 아래로 이동',
        'tts.tag': '발성 / 휴지',
        'tts.laugh': '웃음',
        'tts.sigh': '한숨',
        'tts.cough': '기침',
        'tts.breath': '숨소리',
        'tts.shortPause': '짧은 휴지',
        'tts.longPause': '긴 휴지',
        'tts.reaction': '상대 화자의 맞장구',
        'tts.insertReaction': '맞장구 삽입',
        'tts.empty': '모든 행에 읽을 대사를 입력해야 합니다.',
        'tts.bothSpeakers': '각 화자의 대사를 한 행 이상 입력해야 합니다.',
        'tts.invalidReaction': '맞장구는 두 화자 모드에서 |반응| 형식으로 입력해야 합니다.',
        'tts.tooLong': '대본과 스타일은 합계 24,000자, 최대 100행까지 입력할 수 있습니다.',
        'tts.generated': '{model} · 음성 {duration}초 · 생성 {elapsed}초',
        'tts.cost': '토큰 기준 예상 비용: {price}',
        'tts.promo': '{date}까지 프로모션 요금',
        'tts.effective': '{date}부터 적용 요금',
        'pricing.title': '예상 비용',
        'pricing.source': '공식 가격표',
        'pricing.na': '가격 정보 없음',
        'pricing.perImage': '{price} / 장',
        'pricing.imageDetail': '출력 이미지 1장 기준 · 입력 텍스트와 참조 이미지는 별도 과금 · {date} 기준',
        'pricing.openaiImageDetail': '텍스트 입력 {textInput} / 100만 토큰, 이미지 입력 {imageInput} / 100만 토큰, 이미지 출력 {output} / 100만 토큰 ({date} 기준)',
        'pricing.perMillionOutput': '{price} / 출력 100만 토큰',
        'pricing.approxPerDuration': '약 {price} / {sec}초',
        'pricing.omniDetailNoRate': '입력 {input} / 100만 토큰 · 선택 해상도의 초당 환산가는 공식 미제공 · {date} 기준',
        'pricing.omniDetail': '약 {perSec} / 초 · 비디오 출력 {output} / 100만 토큰 · 720p 초당 {tps} 토큰 · 입력 {input} / 100만 토큰 · {date} 기준',
        'pricing.perDuration': '{price} / {sec}초',
        'pricing.asOf': '{date} 기준',
        'pricing.videoDetail': '{perSec} / 초 · 오디오 포함 · 생성된 동영상만 과금 · {date} 기준',
        'pricing.perMinute': '{price} / 출력 1분',
        'pricing.ttsDetail': '{model} · 출력 {tps} 토큰/초 · 입력 텍스트 {input} / 100만 토큰 · {date} 기준',
        'prompt.title': '프롬프트 입력',
        'prompt.save': '저장',
        'prompt.list': '목록',
        'prompt.placeholder': '프롬프트를 입력하세요... (프롬프트는 한국어로 작성해도 됩니다)',
        'prompt.modalTitle': '프롬프트 목록',
        'prompt.empty': '저장된 프롬프트가 없습니다.',
        'btn.run': '실행하기',
        'btn.edit': '편집하기',
        'progress.processing': '처리 중...',
        'progress.videoGenerating': '비디오 생성 중...',
        'progress.videoExtending': '비디오 확장 중...',
        'result.title': '결과',
        'result.textResponse': '텍스트 응답',
        'result.omniExtendTitle': '장면 연장',
        'result.omniExtendHelp': '현재 {sec}초 · 한 번에 10초씩 최대 누적 40초까지 연장할 수 있습니다.',
        'result.extendPlaceholder': '확장할 내용에 대한 프롬프트를 입력하세요...',
        'result.extendRun': '비디오 확장 실행',
        'result.extendUnavailable': '비디오 확장 불가',
        'result.omniStorageDisabled': '이 비디오는 비저장 모드로 생성되어 연장할 수 없습니다. 연장하려면 .env에서 STORE=true로 설정하고 서버를 재시작한 뒤 새 비디오를 생성하세요. 이 설정을 켜면 요청과 응답이 AI Studio에 저장됩니다.',
        'result.omniMaxReached': 'Gemini Omni 비디오가 최대 연장 한도(입력 최대 30초, 누적 최대 40초)에 도달했습니다.',
        'log.title': '로그',
        'log.ready': '준비 완료',
        'log.appReady': 'Web application ready',
        'log.configFailed': '모델 설정 로드 실패, 기본값 사용',
        'log.fileRemoved': '파일 제거됨 (남은 파일: {n}개)',
        'log.filesAdded': '파일 추가됨: {added}개 (전체: {total}개)',
        'log.maxFilesChanged': '최대 파일 수 변경: {n}장',
        'log.videoFilesTrimmed': '선택한 비디오 모델의 제한에 따라 입력 이미지를 {n}장으로 조정했습니다.',
        'log.filesTrimmed': '파일 개수가 최대 제한을 초과하여 {n}개로 조정되었습니다.',
        'log.taskStart': '작업 시작: {op} ({mode})',
        'log.sessionSaved': '세션 ID 저장됨: {id}',
        'log.llmResponse': 'LLM 응답: {text}',
        'log.taskDone': '작업 완료',
        'log.error': '오류 발생: {msg}',
        'log.multiturn': 'Multi-turn 모드: 세션 {id} 사용',
        'log.multiturnNoImage': 'Multi-turn 모드: 세션 {id} 사용 (이미지 없이 프롬프트만 전송)',
        'log.videoGenerating': '비디오 생성 중... (시간이 다소 걸릴 수 있습니다)',
        'log.videoExtending': '비디오 확장 중... (시간이 다소 걸릴 수 있습니다)',
        'log.videoJobQueued': '비디오 작업 등록됨: {id}',
        'log.extendStart': '비디오 확장 작업 시작',
        'log.extendDone': '비디오 확장 완료',
        'log.extendError': '비디오 확장 오류: {msg}',
        'log.promptSaved': '프롬프트 저장됨',
        'log.promptSaveError': '프롬프트 저장 오류: {msg}',
        'log.promptLoaded': '프롬프트 ID {id} 불러옴',
        'log.promptDeleted': '프롬프트 삭제됨',
        'log.promptListError': '프롬프트 목록 불러오기 오류: {msg}',
        'log.galleryFailed': '갤러리 로드 실패',
        'log.baseImageLoaded': '{mode} 편집용 base 이미지 로드됨: {name}',
        'log.editImageLoadFailed': '편집용 이미지 로드 실패: {msg}',
        'log.mediaDeleted': '{media} 삭제됨: {name}',
        'log.mediaDeleteFailed': '{media} 삭제 실패: {msg}',
        'alert.maxFiles': '최대 {n}개의 파일만 선택할 수 있습니다.',
        'alert.enterPrompt': '프롬프트를 입력하세요.',
        'alert.selectFile': '입력 파일을 선택하세요.',
        'alert.taskFailed': '작업 실패: 자세한 내용은 로그를 확인하세요.',
        'alert.enterExtendPrompt': '확장할 내용에 대한 프롬프트를 입력하세요.',
        'alert.noVideoToExtend': '확장할 비디오 정보가 없습니다.',
        'alert.extendFailed': '비디오 확장 실패: 자세한 내용은 로그를 확인하세요.',
        'alert.enterPromptToSave': '저장할 프롬프트를 입력하세요.',
        'alert.promptSaved': '프롬프트가 저장되었습니다.',
        'alert.promptSaveError': '프롬프트 저장 중 오류가 발생했습니다.',
        'alert.promptDeleteError': '프롬프트 삭제 중 오류가 발생했습니다.',
        'alert.promptListError': '프롬프트 목록을 불러오는 중 오류가 발생했습니다.',
        'alert.editImageLoadFailed': '편집용 이미지를 불러오지 못했습니다.',
        'alert.mediaDeleteError': '{media} 삭제 중 오류가 발생했습니다.',
        'confirm.deletePrompt': '이 프롬프트를 삭제하시겠습니까?',
        'confirm.deleteMedia': '이 {media}를 삭제하시겠습니까?',
        'error.taskFailed': '작업 실패',
        'error.videoJobStart': '비디오 작업 시작 실패',
        'error.videoJobStatus': '비디오 작업 상태 조회 실패',
        'error.videoFailed': '비디오 생성 실패',
        'error.nonJson': '서버가 JSON 대신 {type} 응답을 반환했습니다. HTTP {status}',
        'error.deleteFailed': '삭제 실패',
        'common.unknown': '알 수 없음',
        'common.download': '다운로드',
        'common.remove': '삭제',
        'viewer.image': '이미지',
        'viewer.video': '비디오',
        'viewer.editImage': '이미지 편집',
        'viewer.editVideo': '비디오 편집',
        'viewer.delete': '삭제',
        'viewer.originalAlt': '원본 이미지',
        'media.image': '이미지',
        'media.video': '비디오'
    }
};

// 저장된 언어를 읽는다. localStorage > 쿠키 > 기본값(en) 순으로 사용한다.
function loadLang() {
    try {
        const stored = localStorage.getItem(LANG_STORAGE_KEY);
        if (SUPPORTED_LANGS.includes(stored)) {
            return stored;
        }
    } catch (e) {
        // 스토리지 접근이 차단된 환경에서는 쿠키/기본값을 사용한다.
    }
    const cookieLang = document.cookie.match(/(?:^|;\s*)lang=(\w+)/)?.[1];
    return SUPPORTED_LANGS.includes(cookieLang) ? cookieLang : DEFAULT_LANG;
}

let currentLang = loadLang();

// 현재 언어를 localStorage와 쿠키(서버 메시지 언어용)에 저장한다.
function persistLang() {
    try {
        localStorage.setItem(LANG_STORAGE_KEY, currentLang);
    } catch (e) {
        // 저장 실패 시 쿠키만으로 유지한다.
    }
    document.cookie = `lang=${currentLang}; path=/; max-age=31536000; SameSite=Lax`;
}

// 키에 해당하는 번역 문자열을 반환한다. {name} 형태의 자리표시자는 params 값으로 치환한다.
function t(key, params = {}) {
    const template = I18N[currentLang][key] ?? I18N[DEFAULT_LANG][key] ?? key;
    return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
}

// 요소에 번역 키를 기록하고 텍스트를 설정한다. 언어 변경 시 applyI18n()이 다시 번역한다.
function setI18n(el, key, params) {
    el.dataset.i18n = key;
    if (params) {
        el.dataset.i18nParams = JSON.stringify(params);
    } else {
        delete el.dataset.i18nParams;
    }
    el.textContent = t(key, params);
}

// data-i18n* 속성이 지정된 모든 요소를 현재 언어로 번역한다.
function applyI18n(root = document) {
    document.documentElement.lang = currentLang;
    const disableTranslation = currentLang === 'en';
    document.documentElement.classList.toggle('notranslate', disableTranslation);
    if (disableTranslation) {
        document.documentElement.setAttribute('translate', 'no');
    } else {
        document.documentElement.removeAttribute('translate');
    }
    let translationMeta = document.head.querySelector('meta[name="google"][content="notranslate"]');
    if (disableTranslation && !translationMeta) {
        translationMeta = document.createElement('meta');
        translationMeta.name = 'google';
        translationMeta.content = 'notranslate';
        document.head.appendChild(translationMeta);
    } else if (!disableTranslation && translationMeta) {
        translationMeta.remove();
    }
    root.querySelectorAll('[data-i18n]').forEach(el => {
        const params = el.dataset.i18nParams ? JSON.parse(el.dataset.i18nParams) : {};
        el.textContent = t(el.dataset.i18n, params);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    root.querySelectorAll('[data-i18n-alt]').forEach(el => {
        el.alt = t(el.dataset.i18nAlt);
    });
    root.querySelectorAll('[data-i18n-title]').forEach(el => {
        const text = t(el.dataset.i18nTitle);
        // Bootstrap 툴팁이 초기화된 요소는 title 대신 data-bs-original-title을 사용한다.
        if (el.hasAttribute('data-bs-original-title')) {
            el.setAttribute('data-bs-original-title', text);
        } else {
            el.title = text;
        }
    });
}

// 언어를 변경하고 저장한 뒤 화면을 다시 번역한다.
function setLang(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) {
        return;
    }
    currentLang = lang;
    persistLang();
    applyI18n();
}

persistLang();
applyI18n();

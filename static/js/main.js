// DOM 요소
const operationType = document.getElementById('operationType');
const fileInputCard = document.getElementById('fileInputCard');
const fileInputCardTitle = document.getElementById('fileInputCardTitle');
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const dropZoneText = document.getElementById('dropZoneText');
const fileInputHint = document.getElementById('fileInputHint');
const selectedFileName = document.getElementById('selectedFileName');
const imageModelGroup = document.getElementById('imageModelGroup');
const imageModel = document.getElementById('imageModel');
const imageResolutionGroup = document.getElementById('imageResolutionGroup');
const imageResolution = document.getElementById('imageResolution');
const imageRatioGroup = document.getElementById('imageRatioGroup');
const openaiImageOptionsGroup = document.getElementById('openaiImageOptionsGroup');
const imageQuality = document.getElementById('imageQuality');
const imageComplexity = document.getElementById('imageComplexity');
const videoSettingsGroup = document.getElementById('videoSettingsGroup');
const voiceSettingsGroup = document.getElementById('voiceSettingsGroup');
const aspectRatio = document.getElementById('aspectRatio');
const videoModel = document.getElementById('videoModel');
const videoResolution = document.getElementById('videoResolution');
const videoAspectRatio = document.getElementById('videoAspectRatio');
const videoDurationGroup = document.getElementById('videoDurationGroup');
const videoDuration = document.getElementById('videoDuration');
const voiceName = document.getElementById('voiceName');
const ttsModel = document.getElementById('ttsModel');
const voiceNameB = document.getElementById('voiceNameB');
const ttsEditor = document.getElementById('ttsEditor');
const ttsTurns = document.getElementById('ttsTurns');
const ttsValidation = document.getElementById('ttsValidation');
const promptText = document.getElementById('promptText');
const executeBtn = document.getElementById('executeBtn');
const executeBtnLabel = document.getElementById('executeBtnLabel');
const progressAlert = document.getElementById('progressAlert');
const progressMessage = document.getElementById('progressMessage');
const resultCard = document.getElementById('resultCard');
const resultContent = document.getElementById('resultContent');
const logContainer = document.getElementById('logContainer');
const savePromptBtn = document.getElementById('savePromptBtn');
const loadPromptBtn = document.getElementById('loadPromptBtn');
const promptModal = new bootstrap.Modal(document.getElementById('promptModal'));
const promptList = document.getElementById('promptList');
const imagePreviewContainer = document.getElementById('imagePreviewContainer');
const newSessionBtn = document.getElementById('newSessionBtn');
const toggleSettingsBtn = document.getElementById('toggleSettingsBtn');
const settingsBody = document.getElementById('settingsBody');
const pricingSummary = document.getElementById('pricingSummary');
const pricingValue = document.getElementById('pricingValue');
const pricingDetail = document.getElementById('pricingDetail');
const pricingSourceLink = document.getElementById('pricingSourceLink');

// 갤러리 관련 DOM 요소
const appLayout = document.getElementById('appLayout');
const galleryToggleBtn = document.getElementById('galleryToggleBtn');
const galleryCloseBtn = document.getElementById('galleryCloseBtn');
const galleryBackdrop = document.getElementById('galleryBackdrop');
const galleryThumbs = document.getElementById('galleryThumbs');
const galleryEmpty = document.getElementById('galleryEmpty');
const imageViewerModal = new bootstrap.Modal(document.getElementById('imageViewerModal'));
const viewerImage = document.getElementById('viewerImage');
const viewerVideo = document.getElementById('viewerVideo');
const viewerTitle = document.getElementById('viewerTitle');
const viewerEditImageBtn = document.getElementById('viewerEditImageBtn');
const viewerEditVideoBtn = document.getElementById('viewerEditVideoBtn');
const viewerDeleteBtn = document.getElementById('viewerDeleteBtn');
const viewerDownloadBtn = document.getElementById('viewerDownloadBtn');

// 현재 뷰어에 표시 중인 이미지 정보
let currentViewerImage = null;
const GALLERY_PAGE_SIZE = 30;
let galleryOffset = 0;
let galleryHasMore = true;
let galleryLoading = false;
let galleryLoadController = null;

let selectedFiles = [];
let currentPromptId = null;
let MAX_FILES = 3;
let lastGeneratedVideoUUID = null; // 마지막 생성된 비디오 UUID 저장
let lastVideoResolution = null; // 마지막 생성된 비디오 해상도 저장
let lastVideoModel = null; // 마지막 생성에 사용한 동영상 모델 저장
let lastOmniExtensionCount = 0;
let lastOmniCanExtend = false;
let lastOmniCumulativeDuration = 10;
let lastImageSessionId = null; // 마지막 이미지 생성 세션 ID (Multi-turn용)
let lastImageSessionProvider = null; // 마지막 이미지 세션 제공자 ('gemini' 또는 'openai')
let isSettingsVisible = false;
let lastOperationType = null;
let isGenerating = false;

// 모델 설정 (서버에서 로드)
let modelConfig = {
    nano_banana_3_model: 'gemini-nano-banana-3',
    nano_banana_3_model_alias: 'Nano Banana 3',
    nano_banana_21_model: 'gemini-nano-banana-2.1',
    nano_banana_21_model_alias: 'Nano Banana 2.1',
    image_default_model: 'gemini-nano-banana-3',
    standard_model: 'gemini-3.1-flash-image',
    lite_model: 'gemini-3.1-flash-lite-image',
    pro_model: 'gemini-3-pro-image',
    advanced_model: 'gemini-3-pro-image',
    standard_model_alias: 'Nano Banana 2',
    lite_model_alias: 'Nano Banana 2 Lite',
    pro_model_alias: 'Nano Banana Pro',
    advanced_model_alias: 'Nano Banana Pro',
    openai_sunburst_model: 'gpt-image-2.6-sunburst',
    openai_sunburst_model_alias: 'GPT Image 2.6 Sunburst',
    openai_flare_model: 'gpt-image-2.6-flare',
    openai_flare_model_alias: 'GPT Image 2.6 Flare',
    openai_image_models: ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'],
    video_omni_model: 'gemini-omni-1.2-flash',
    video_default_model: 'gemini-omni-1.2-flash',
    video_model_aliases: {
        'gemini-omni-1.2-flash': 'Gemini Omni 1.2 Flash'
    },
    video_omni_duration_range: {
        min: 3,
        max: 15,
        default: 10
    },
    pricing: {
        image_output: {
            'gemini-nano-banana-3': {'1K': 0.0336, '2K': 0.0504, '4K': 0.1134, '8K': 0.3402},
            'gemini-nano-banana-2.1': {'1K': 0.0336, '2K': 0.0504, '4K': 0.1134},
            'gemini-3.1-flash-image': {'0.5K': 0.045, '1K': 0.067, '2K': 0.101, '4K': 0.151},
            'gemini-3.1-flash-lite-image': {'1K': 0.0336},
            'gemini-3-pro-image': {'1K': 0.134, '2K': 0.134, '4K': 0.24}
        },
        image_updated_at: {
            'gemini-nano-banana-3': '2026-12-09'
        },
        openai_image: {
            models: ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'],
            text_input_per_million_tokens: 5.00,
            image_input_per_million_tokens: 8.00,
            image_output_per_million_tokens: 30.00,
            updated_at: '2026-11-22',
            source_url: 'https://developers.openai.com/api/docs/pricing'
        },
        video_per_second: {
            'gemini-omni-1.2-flash': {'360p': 0.023, '720p': 0.07, '1080p': 0.104, '4k': 0.209}
        },
        video_durations_seconds: {
            'gemini-omni-1.2-flash': 10
        },
        omni: {
            model: 'gemini-omni-1.2-flash',
            input_per_million_tokens: 1.50,
            text_output_per_million_tokens: 9.00,
            video_output_per_million_tokens: 12.00,
            tokens_per_second_720p: 5792
        },
        tts: null,
        updated_at: '2026-08-28',
        source_url: 'https://ai.google.dev/gemini-api/docs/pricing'
    }
};

function isOpenAIImageModel(model) {
    const models = modelConfig.openai_image_models || [
        modelConfig.openai_sunburst_model,
        modelConfig.openai_flare_model
    ];
    return models.includes(model);
}

function populateVideoDurations() {
    if (!videoDuration) return;
    const range = modelConfig.video_omni_duration_range || {min: 3, max: 15, default: 10};
    const prevValue = Number(videoDuration.value);
    const selectedValue = (prevValue >= range.min && prevValue <= range.max) ? prevValue : range.default;
    videoDuration.innerHTML = '';
    for (let sec = range.min; sec <= range.max; sec++) {
        const option = document.createElement('option');
        option.value = String(sec);
        option.textContent = t('settings.seconds', {sec});
        option.selected = sec === selectedValue;
        videoDuration.appendChild(option);
    }
}

// 서버에서 모델 설정 로드
async function loadModelConfig() {
    try {
        const response = await fetch('/api/config');
        if (response.ok) {
            modelConfig = {...modelConfig, ...await response.json()};
        }
    } catch (e) {
        log(t('log.configFailed'));
    }
    // 이미지 모델 옵션 업데이트. Nano Banana 3를 기본값으로 사용한다.
    const imageModelSelect = document.getElementById('imageModel');
    imageModelSelect.innerHTML = '';
    [
        [modelConfig.nano_banana_3_model, modelConfig.nano_banana_3_model_alias],
        [modelConfig.nano_banana_21_model, modelConfig.nano_banana_21_model_alias],
        [modelConfig.standard_model, modelConfig.standard_model_alias],
        [modelConfig.lite_model, modelConfig.lite_model_alias],
        [modelConfig.advanced_model, modelConfig.advanced_model_alias],
        [modelConfig.openai_sunburst_model, modelConfig.openai_sunburst_model_alias],
        [modelConfig.openai_flare_model, modelConfig.openai_flare_model_alias]
    ].forEach(([value, label]) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        imageModelSelect.appendChild(opt);
    });
    imageModelSelect.value = modelConfig.image_default_model;

    // 비디오 모델 옵션 업데이트. Omni를 기본값으로 사용한다.
    videoModel.innerHTML = '';
    Object.keys(modelConfig.video_model_aliases).forEach(model => {
        const option = document.createElement('option');
        option.value = model;
        option.textContent = modelConfig.video_model_aliases[model] || model;
        option.selected = model === modelConfig.video_default_model;
        videoModel.appendChild(option);
    });
    populateVideoDurations();
    updateVideoOptions();
    if (modelConfig.tts_model_aliases) {
        ttsModel.replaceChildren(...Object.entries(modelConfig.tts_model_aliases).map(([model, label]) => new Option(label, model)));
        ttsModel.value = modelConfig.tts_default_model;
    }
    pricingSourceLink.href = modelConfig.pricing.source_url;
}

function formatUsd(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 4
    }).format(amount);
}

function updateEstimatedCost() {
    const operation = operationType.value;
    const pricing = modelConfig.pricing;
    pricingSummary.style.display = 'block';
    pricingSourceLink.href = pricing.source_url;

    if (operation === 'image-upscale') {
        const model = modelConfig.nano_banana_3_model;
        const price = pricing.image_output[model]?.[upscaleResolution.value];
        const inputCost = pricing.image_upscale?.input_per_image ?? 0.00168;
        pricingValue.textContent = price === undefined
            ? t('pricing.na') : t('upscale.cost', {price: formatUsd(price + inputCost)});
        pricingDetail.textContent = t('upscale.costHelp', {
            date: pricing.image_updated_at?.[model] || pricing.updated_at
        });
        pricingSourceLink.href = 'https://aistudio.google.com/docs/image-generation?generate-content=true#direct-upsampling-rules';
        return;
    }

    if (operation === 'text-to-image' || operation === 'image-to-image') {
        if (isOpenAIImageModel(imageModel.value)) {
            const openaiPricing = pricing.openai_image;
            if (openaiPricing) {
                pricingSourceLink.href = openaiPricing.source_url;
                pricingValue.textContent = t('pricing.perMillionOutput', {
                    price: formatUsd(openaiPricing.image_output_per_million_tokens)
                });
                pricingDetail.textContent = t('pricing.openaiImageDetail', {
                    textInput: formatUsd(openaiPricing.text_input_per_million_tokens),
                    imageInput: formatUsd(openaiPricing.image_input_per_million_tokens),
                    output: formatUsd(openaiPricing.image_output_per_million_tokens),
                    date: openaiPricing.updated_at
                });
            } else {
                pricingValue.textContent = t('pricing.na');
                pricingDetail.textContent = '';
            }
            return;
        }
        const price = pricing.image_output[imageModel.value]?.[imageResolution.value];
        pricingValue.textContent = price === undefined ? t('pricing.na') : t('pricing.perImage', {price: formatUsd(price)});
        pricingDetail.textContent = t('pricing.imageDetail', {
            date: pricing.image_updated_at?.[imageModel.value] || pricing.updated_at
        });
        return;
    }

    if (operation === 'text-to-video' || operation === 'image-to-video') {
        const perSecond = pricing.video_per_second[videoModel.value]?.[videoResolution.value];
        const durationSeconds = Number(videoDuration?.value) || pricing.video_durations_seconds[videoModel.value] || 10;
        const omni = pricing.omni;
        pricingValue.textContent = perSecond === undefined
            ? t('pricing.perMillionOutput', {price: formatUsd(omni.video_output_per_million_tokens)})
            : t('pricing.approxPerDuration', {price: formatUsd(perSecond * durationSeconds), sec: durationSeconds});
        pricingDetail.textContent = perSecond === undefined
            ? t('pricing.omniDetailNoRate', {input: formatUsd(omni.input_per_million_tokens), date: pricing.updated_at})
            : t('pricing.omniDetail', {
                perSec: formatUsd(perSecond),
                output: formatUsd(omni.video_output_per_million_tokens),
                tps: omni.tokens_per_second_720p.toLocaleString('en-US'),
                input: formatUsd(omni.input_per_million_tokens),
                date: pricing.updated_at
            });
        return;
    }

    if (operation === 'text-to-speech') {
        const tts = pricing.tts;
        const rate = tts?.models[ttsModel.value];
        if (!rate) {
            pricingValue.textContent = t('pricing.na');
            pricingDetail.textContent = '';
            return;
        }
        const outputPerMinute = rate.output_per_million_tokens
            * tts.audio_tokens_per_second * 60 / 1_000_000;
        pricingValue.textContent = t('pricing.perMinute', {price: formatUsd(outputPerMinute)});
        pricingDetail.textContent = t('pricing.ttsDetail', {
            model: ttsModel.value,
            tps: tts.audio_tokens_per_second,
            input: formatUsd(rate.input_per_million_tokens),
            date: tts.updated_at
        }) + ' · ' + t(tts.effective_until ? 'tts.promo' : 'tts.effective', {date: tts.effective_until || tts.effective_from});
        return;
    }

    pricingSummary.style.display = 'none';
}

// 로그 추가 함수
function log(message, isLlmResponse = false) {
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const logEntry = document.createElement('div');
    logEntry.className = isLlmResponse ? 'log-entry llm-response' : 'log-entry';
    logEntry.style.whiteSpace = 'pre-wrap'; // 줄바꿈 유지
    logEntry.textContent = `[${timestamp}] ${message}`;
    logContainer.appendChild(logEntry);
    logContainer.scrollTop = logContainer.scrollHeight;
}

// 에러 로그 추가 함수 (빨간색)
function logError(message) {
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';
    logEntry.style.whiteSpace = 'pre-wrap'; // 줄바꿈 유지
    logEntry.style.color = '#ff4444'; // 빨간색
    logEntry.style.fontWeight = 'bold';
    logEntry.textContent = `[${timestamp}] ${message}`;
    logContainer.appendChild(logEntry);
    logContainer.scrollTop = logContainer.scrollHeight;
}

// 세션 UI 업데이트 함수
function updateSessionUI() {
    const operation = operationType.value;
    const isImageOperation = (operation === 'text-to-image' || operation === 'image-to-image');
    
    if (isImageOperation && lastImageSessionId) {
        // 세션이 있으면 새 실행 버튼과 세션 알림 표시
        newSessionBtn.classList.remove('d-none');
        setI18n(executeBtnLabel, 'btn.edit');
    } else {
        // 세션이 없으면 숨김
        newSessionBtn.classList.add('d-none');
        setI18n(executeBtnLabel, operation === 'image-upscale' ? 'upscale.run' : 'btn.run');
    }
}

// 설정 표시 토글
function toggleSettingsVisibility() {
    if (!settingsBody || !toggleSettingsBtn) {
        return;
    }
    isSettingsVisible = !isSettingsVisible;
    if (isSettingsVisible) {
        settingsBody.classList.remove('d-none');
        toggleSettingsBtn.innerHTML = `<i class="bi bi-chevron-up me-1"></i> <span data-i18n="settings.hide">${t('settings.hide')}</span>`;
    } else {
        settingsBody.classList.add('d-none');
        toggleSettingsBtn.innerHTML = `<i class="bi bi-chevron-down me-1"></i> <span data-i18n="settings.show">${t('settings.show')}</span>`;
    }
}

if (toggleSettingsBtn) {
    toggleSettingsBtn.addEventListener('click', (event) => {
        event.preventDefault();
        toggleSettingsVisibility();
    });
    toggleSettingsBtn.addEventListener('touchstart', (event) => {
        event.preventDefault();
        toggleSettingsVisibility();
    }, { passive: false });
}

// 이미지/비디오 미리보기 업데이트 함수
function updateImagePreview() {
    imagePreviewContainer.innerHTML = '';
    inspectSelectedUpscaleImage();
    
    if (selectedFiles.length === 0) {
        selectedFileName.textContent = '';
        return;
    }
    
    if (selectedFiles.length === 1) {
        selectedFileName.textContent = t('file.selectedOne', {name: selectedFiles[0].name});
    } else {
        selectedFileName.textContent = t('file.selectedMany', {n: selectedFiles.length});
    }
    
    const operation = operationType.value;
    
    selectedFiles.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            if (selectedFiles[index] !== file || operationType.value !== operation) return;
            const previewItem = document.createElement('div');
            previewItem.className = 'image-preview-item';
            
            // 비디오 파일인 경우
            if (operation === 'video-to-video' && file.type.startsWith('video/')) {
                previewItem.innerHTML = `
                    <div class="image-number">${index + 1}</div>
                    <video src="${e.target.result}" style="width: 100%; height: 100%; object-fit: cover;"></video>
                    <button class="remove-image" data-index="${index}" title="${t('common.remove')}">×</button>
                `;
            } else {
                // 이미지 파일인 경우
                previewItem.innerHTML = `
                    <div class="image-number">${index + 1}</div>
                    <img src="${e.target.result}" alt="Preview ${index + 1}">
                    <button class="remove-image" data-index="${index}" title="${t('common.remove')}">×</button>
                `;
            }
            
            const removeBtn = previewItem.querySelector('.remove-image');
            removeBtn.addEventListener('click', () => removeFile(index));
            
            imagePreviewContainer.appendChild(previewItem);
        };
        reader.readAsDataURL(file);
    });
}

// 파일 제거 함수
function removeFile(index) {
    if (imageToolsBusy) return;
    selectedFiles.splice(index, 1);
    updateImagePreview();
    log(t('log.fileRemoved', {n: selectedFiles.length}));
}

// 파일 추가 함수
function addFiles(files) {
    if (imageToolsBusy) return;
    const newFiles = Array.from(files);
    
    if (selectedFiles.length + newFiles.length > MAX_FILES) {
        alert(t('alert.maxFiles', {n: MAX_FILES}));
        const allowedCount = MAX_FILES - selectedFiles.length;
        selectedFiles = selectedFiles.concat(newFiles.slice(0, allowedCount));
    } else {
        selectedFiles = selectedFiles.concat(newFiles);
    }
    
    updateImagePreview();
    log(t('log.filesAdded', {added: newFiles.length, total: selectedFiles.length}));
}

// MAX_FILES 업데이트 함수
function updateMaxFiles() {
    const operation = operationType.value;
    
    if (operation === 'image-to-image') {
        MAX_FILES = isOpenAIImageModel(imageModel.value) ? 16 : 14;
        setI18n(fileInputCardTitle, 'file.title', {n: MAX_FILES});
        log(t('log.maxFilesChanged', {n: MAX_FILES}));
    } else if (operation === 'image-to-video') {
        MAX_FILES = 6;
        setI18n(fileInputCardTitle, 'file.title', {n: MAX_FILES});
    } else if (operation === 'image-upscale') {
        MAX_FILES = 1;
        setI18n(fileInputCardTitle, 'file.title', {n: MAX_FILES});
    }
}

// 비디오 모델별 지원 해상도와 참조 이미지 개수를 반영한다.
function updateVideoOptions() {
    const previousResolution = videoResolution.value;
    const resolutions = ['360p', '720p', '1080p', '4k'];

    videoResolution.innerHTML = '';
    resolutions.forEach(resolution => {
        const option = document.createElement('option');
        option.value = resolution;
        option.textContent = resolution === '4k' ? '4K' : resolution;
        option.selected = resolutions.includes(previousResolution)
            ? resolution === previousResolution
            : resolution === '720p';
        videoResolution.appendChild(option);
    });

    if (videoDurationGroup) {
        videoDurationGroup.style.display = 'block';
    }

    if (operationType.value === 'image-to-video') {
        updateMaxFiles();
        if (selectedFiles.length > MAX_FILES) {
            selectedFiles = selectedFiles.slice(0, MAX_FILES);
            updateImagePreview();
            log(t('log.videoFilesTrimmed', {n: MAX_FILES}));
        }
    }
    updateEstimatedCost();
}

// 모델에 따른 해상도 옵션 표시/숨김 및 옵션 업데이트
function updateResolutionVisibility() {
    const operation = operationType.value;
    const selectedModel = imageModel.value;
    const isOpenAI = isOpenAIImageModel(selectedModel);
    const isImageOp = (operation === 'text-to-image' || operation === 'image-to-image');
    
    // text-to-image 또는 image-to-image일 때 해상도 표시
    imageResolutionGroup.style.display = isImageOp ? 'block' : 'none';
    openaiImageOptionsGroup.style.display = (isImageOp && isOpenAI) ? 'block' : 'none';
    
    // 해상도 옵션 동적 업데이트
    const prevResolution = imageResolution.value;
    imageResolution.innerHTML = '';
    const isAdvanced = (selectedModel === modelConfig.advanced_model);
    const isNano3 = (selectedModel === modelConfig.nano_banana_3_model);
    const isNano21 = (selectedModel === modelConfig.nano_banana_21_model);
    const isLite = (selectedModel === modelConfig.lite_model);

    // Nano Banana 2 Lite는 1K 해상도만 지원, OpenAI GPT Image 2.6은 Auto/1K/2K/4K 지원
    const resolutions = isOpenAI
        ? [{v:'auto',t:'Auto'},{v:'1K',t:'1K'},{v:'2K',t:'2K'},{v:'4K',t:'4K'}]
        : isNano3
            ? [{v:'1K',t:'1K'},{v:'2K',t:'2K'},{v:'4K',t:'4K'},{v:'8K',t:'8K'}]
            : isLite
                ? [{v:'1K',t:'1K'}]
                : (isAdvanced || isNano21)
                    ? [{v:'1K',t:'1K'},{v:'2K',t:'2K'},{v:'4K',t:'4K'}]
                    : [{v:'0.5K',t:'0.5K'},{v:'1K',t:'1K'},{v:'2K',t:'2K'},{v:'4K',t:'4K'}];
    const defaultRes = isOpenAI
        ? (operation === 'image-to-image' ? 'auto' : '1K')
        : isLite
            ? '1K'
            : '2K';
    
    resolutions.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.v;
        opt.textContent = r.t;
        opt.selected = (prevResolution && resolutions.some(x => x.v === prevResolution))
            ? r.v === prevResolution
            : r.v === defaultRes;
        imageResolution.appendChild(opt);
    });
    
    // 비율 옵션 동적 업데이트
    const prevRatio = aspectRatio.value;
    aspectRatio.innerHTML = '';
    
    const baseRatios = [
        {v:'1:1',t:'1:1'},{v:'2:3',t:'2:3'},{v:'3:2',t:'3:2'},
        {v:'3:4',t:'3:4'},{v:'4:3',t:'4:3'},
        {v:'9:16',t:'9:16'},{v:'16:9',t:'16:9'},{v:'21:9',t:'21:9'}
    ];
    const extraRatios = [
        {v:'1:4',t:'1:4'},{v:'1:8',t:'1:8'},
        {v:'4:1',t:'4:1'},{v:'8:1',t:'8:1'}
    ];
    
    const allRatios = isOpenAI
        ? [...baseRatios, {v:'4:5',t:'4:5'}, {v:'5:4',t:'5:4'}, {v:'9:21',t:'9:21'}]
        : isNano3
        ? [...baseRatios, ...extraRatios, {v:'4:5',t:'4:5'}, {v:'5:4',t:'5:4'}]
        : isNano21
        ? [...baseRatios, ...extraRatios, {v:'4:5',t:'4:5'}, {v:'5:4',t:'5:4'}, {v:'9:21',t:'9:21'}]
        : isAdvanced
        ? [
            {v:'1:1',t:'1:1'},{v:'1:4',t:'1:4'},{v:'1:8',t:'1:8'},
            {v:'2:3',t:'2:3'},{v:'3:2',t:'3:2'},{v:'3:4',t:'3:4'},
            {v:'4:1',t:'4:1'},{v:'4:3',t:'4:3'},{v:'8:1',t:'8:1'},
            {v:'9:16',t:'9:16'},{v:'16:9',t:'16:9'},{v:'21:9',t:'21:9'}
          ]
        : baseRatios;
    const defaultRatio = '9:16';
    
    allRatios.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.v;
        opt.textContent = r.t;
        opt.selected = (prevRatio && allRatios.some(x => x.v === prevRatio))
            ? r.v === prevRatio
            : r.v === defaultRatio;
        aspectRatio.appendChild(opt);
    });
    updateImageToolsUI();
    updateEstimatedCost();
}

// 작업 유형에 따른 UI 업데이트 함수
function updateUIForOperation() {
    const operation = operationType.value;

    // 작업 유형 변경 시 이미지 세션 초기화
    if (lastOperationType && lastOperationType !== operation) {
        lastImageSessionId = null;
        lastImageSessionProvider = null;
    }
    lastOperationType = operation;
    
    // 파일 입력 초기화
    selectedFiles = [];
    fileInput.value = '';
    selectedFileName.textContent = '';
    imagePreviewContainer.innerHTML = '';
    fileInputHint.textContent = '';
    
    // 비디오 확장 관련 초기화
    lastGeneratedVideoUUID = null;
    lastVideoResolution = null;
    lastVideoModel = null;
    lastOmniExtensionCount = 0;
    lastOmniCanExtend = false;
    lastOmniCumulativeDuration = 10;
    
    // 파일 입력 표시 여부
    if (operation === 'image-to-image' || operation === 'image-to-video' || operation === 'image-upscale') {
        fileInputCard.style.display = 'block';
        if (operation === 'image-to-image') {
            updateMaxFiles();
        } else {
            updateMaxFiles();
        }
        setI18n(dropZoneText, 'file.drop');
        fileInput.accept = operation === 'image-upscale' ? 'image/png,image/jpeg,image/webp' : 'image/*';
        fileInput.multiple = operation !== 'image-upscale';
    } else {
        fileInputCard.style.display = 'none';
    }
    
    // 설정 표시 여부
    imageModelGroup.style.display = (operation === 'text-to-image' || operation === 'image-to-image') ? 'block' : 'none';
    imageRatioGroup.style.display = operation === 'text-to-image' ? 'block' : 'none';
    videoSettingsGroup.style.display = (operation === 'text-to-video' || operation === 'image-to-video') ? 'block' : 'none';
    voiceSettingsGroup.style.display = operation === 'text-to-speech' ? 'block' : 'none';
    ttsEditor.hidden = operation !== 'text-to-speech';
    promptText.hidden = operation === 'text-to-speech';
    document.getElementById('promptActions').hidden = operation === 'text-to-speech';
    setI18n(document.getElementById('promptTitle'), operation === 'text-to-speech' ? 'tts.script' : 'prompt.title');
    
    // 해상도 옵션 표시 여부 업데이트
    updateResolutionVisibility();
    if (operation === 'text-to-video' || operation === 'image-to-video') {
        populateVideoDurations();
        updateVideoOptions();
    }
    
    // 세션 UI 업데이트
    updateSessionUI();
    inspectSelectedUpscaleImage();
    if (operation === 'image-upscale' && !isSettingsVisible) toggleSettingsVisibility();
    if (operation !== 'image-upscale') executeBtn.disabled = isGenerating;
    updateEstimatedCost();
}

// 작업 유형 변경 시
operationType.addEventListener('change', updateUIForOperation);

// 이미지 모델 변경 시
imageModel.addEventListener('change', () => {
    const nextProvider = isOpenAIImageModel(imageModel.value) ? 'openai' : 'gemini';
    if (lastImageSessionId && lastImageSessionProvider && lastImageSessionProvider !== nextProvider) {
        lastImageSessionId = null;
        lastImageSessionProvider = null;
        updateSessionUI();
    }
    updateMaxFiles();
    updateResolutionVisibility();
    // 파일이 이미 선택되어 있고 MAX_FILES를 초과하는 경우 처리
    if (selectedFiles.length > MAX_FILES) {
        selectedFiles = selectedFiles.slice(0, MAX_FILES);
        updateImagePreview();
        log(t('log.filesTrimmed', {n: MAX_FILES}));
    }
});

videoModel.addEventListener('change', updateVideoOptions);
videoResolution.addEventListener('change', updateEstimatedCost);
if (videoDuration) {
    videoDuration.addEventListener('change', updateEstimatedCost);
}
imageResolution.addEventListener('change', () => {
    updateImageSettingsSummary();
    updateEstimatedCost();
});

// 파일 선택
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        addFiles(e.target.files);
        fileInput.value = '';
    }
});

// 드래그앤드롭 이벤트
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => {
        dropZone.classList.add('drag-over');
    }, false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => {
        dropZone.classList.remove('drag-over');
    }, false);
});

dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    
    if (files.length > 0) {
        addFiles(files);
    }
});

// 공통 실행 함수
async function executeOperation(isNew = false) {
    if (isGenerating) return;
    const operation = operationType.value;
    const prompt = promptText.value.trim();
    let speechRequest;
    if (operation === 'text-to-speech') {
        try {
            speechRequest = collectTtsRequest();
            ttsValidation.textContent = '';
        } catch (error) {
            ttsValidation.textContent = error.message;
            return;
        }
    }
    
    // 유효성 검사
    if (operation !== 'text-to-speech' && operation !== 'image-upscale' && !prompt) {
        alert(t('alert.enterPrompt'));
        return;
    }
    
    // Image to Image에서 새로 만들기 모드일 때만 파일 필수
    if (operation === 'image-to-image' && isNew && selectedFiles.length === 0) {
        alert(t('alert.selectFile'));
        return;
    }
    
    // Image to Video는 항상 파일 필수
    if (operation === 'image-to-video' && selectedFiles.length === 0) {
        alert(t('alert.selectFile'));
        return;
    }
    if (operation === 'image-upscale' && (!upscaleInput || upscaleInput.file !== selectedFiles[0])) {
        alert(t('upscale.selectOne'));
        return;
    }
    
    // UI 상태 변경
    isGenerating = true;
    executeBtn.disabled = true;
    newSessionBtn.disabled = true;
    progressAlert.classList.remove('d-none');
    resultCard.classList.add('d-none');
    if (operation === 'image-upscale') setUpscaleBusy(true);
    
    const modeText = isNew ? t('btn.run') : (lastImageSessionId ? t('btn.edit') : t('btn.run'));
    log(t('log.taskStart', {op: operation, mode: modeText}));
    progressMessage.textContent = t('progress.processing');
    
    try {
        let result;
        
        switch (operation) {
            case 'text-to-image':
                result = await executeTextToImage(prompt, aspectRatio.value, imageModel.value, imageResolution.value, isNew);
                break;
            case 'image-to-image':
                result = await executeImageToImage(prompt, selectedFiles, imageModel.value, imageResolution.value, isNew);
                break;
            case 'image-upscale':
                result = await executeImageUpscale();
                break;
            case 'text-to-video':
                result = await executeTextToVideo(prompt, videoModel.value, videoResolution.value, videoAspectRatio.value);
                break;
            case 'image-to-video':
                result = await executeImageToVideo(prompt, selectedFiles, videoModel.value, videoResolution.value, videoAspectRatio.value);
                break;
            case 'text-to-speech':
                result = await executeTextToSpeech(speechRequest);
                break;
        }
        
        if (result && result.status === 'success') {
            // 세션 ID 저장 (Text to Image, Image to Image인 경우)
            if ((operation === 'text-to-image' || operation === 'image-to-image') && result.session_id) {
                lastImageSessionId = result.session_id;
                lastImageSessionProvider = isOpenAIImageModel(imageModel.value) ? 'openai' : 'gemini';
                log(t('log.sessionSaved', {id: lastImageSessionId}));
                updateSessionUI();
            }
            
            // LLM 응답이 있으면 로그에 표시 (파란색으로)
            if (result.llm_response) {
                log(t('log.llmResponse', {text: result.llm_response}), true);
            }
            log(t('log.taskDone'));
            displayResult(result, operation);

            // 이미지가 생성된 경우 갤러리 갱신
            if ((operation.includes('image') || operation.includes('video')) && result.output_file) {
                loadGallery(true);
            }
        } else {
            throw new Error(t('error.taskFailed'));
        }
        
    } catch (error) {
        // 로그에는 전체 에러 내용 출력 (빨간색으로 표시)
        if (error.details) {
            logError(t('log.error', {msg: `\n${error.details}`}));
        } else {
            logError(t('log.error', {msg: error.message}));
        }
        // 팝업은 간단하게
        alert(t('alert.taskFailed'));
    } finally {
        isGenerating = false;
        executeBtn.disabled = false;
        newSessionBtn.disabled = false;
        progressAlert.classList.add('d-none');
        if (operation === 'image-upscale') setUpscaleBusy(false);
        else if (operationType.value === 'image-upscale') updateUpscaleAvailability();
    }
}

// 실행 버튼 (Multi-turn 모드 또는 새로 만들기)
executeBtn.addEventListener('click', async () => {
    const operation = operationType.value;
    const isImageOperation = (operation === 'text-to-image' || operation === 'image-to-image');
    
    // 이미지 작업이고 세션이 있으면 Multi-turn 모드 (isNew=false)
    // 세션이 없으면 새로 만들기 모드 (isNew=true)
    const isNew = !isImageOperation || !lastImageSessionId;
    await executeOperation(isNew);
});

// 새로 만들기 버튼 (세션 초기화 후 실행)
newSessionBtn.addEventListener('click', async () => {
    // 세션 초기화
    lastImageSessionId = null;
    lastImageSessionProvider = null;
    updateSessionUI();
    
    // 새로 만들기 모드로 실행
    await executeOperation(true);
});

// API 호출 함수들
async function executeTextToImage(prompt, aspectRatio, model, resolution, isNew = true) {
    const formData = new FormData();
    formData.append('prompt', prompt);
    formData.append('aspect_ratio', aspectRatio);
    formData.append('model', model);
    formData.append('resolution', resolution);
    formData.append('is_new', isNew);
    if (model === modelConfig.nano_banana_3_model) formData.append('background', selectedImageBackground());
    if (isOpenAIImageModel(model)) {
        formData.append('quality', imageQuality.value);
        formData.append('complexity', imageComplexity.value);
    }

    // Multi-turn 모드: 세션 ID 전달
    if (!isNew && lastImageSessionId) {
        formData.append('session_id', lastImageSessionId);
        log(t('log.multiturn', {id: lastImageSessionId}));
    }

    const response = await fetch('/api/text-to-image', {
        method: 'POST',
        body: formData
    });
    
    const result = await readJsonResponse(response);
    
    if (!response.ok) {
        const error = new Error(result.detail || t('error.taskFailed'));
        error.details = result.detail;
        throw error;
    }
    
    return result;
}

async function executeImageToImage(prompt, files, model, resolution, isNew = true) {
    const formData = new FormData();
    formData.append('prompt', prompt);
    formData.append('model', model);
    formData.append('resolution', resolution);
    formData.append('is_new', isNew);
    if (model === modelConfig.nano_banana_3_model) formData.append('background', selectedImageBackground());
    if (isOpenAIImageModel(model)) {
        formData.append('quality', imageQuality.value);
        formData.append('complexity', imageComplexity.value);
    }

    // Multi-turn 모드: 세션 ID 전달 (파일은 전송하지 않음)
    if (!isNew && lastImageSessionId) {
        formData.append('session_id', lastImageSessionId);
        log(t('log.multiturnNoImage', {id: lastImageSessionId}));
    } else {
        // 새로 만들기 모드: 멀티 파일 업로드
        files.forEach((file, index) => {
            formData.append('files', file);
        });
    }
    
    const response = await fetch('/api/image-to-image', {
        method: 'POST',
        body: formData
    });
    
    const result = await readJsonResponse(response);
    
    if (!response.ok) {
        const error = new Error(result.detail || t('error.taskFailed'));
        error.details = result.detail;
        throw error;
    }
    
    return result;
}

async function executeTextToVideo(prompt, model, resolution, aspectRatio) {
    log(t('log.videoGenerating'));
    
    const formData = new FormData();
    formData.append('prompt', prompt);
    formData.append('model', model);
    formData.append('resolution', resolution);
    formData.append('aspect_ratio', aspectRatio);
    if (videoDuration?.value) {
        formData.append('duration', videoDuration.value);
    }
    
    const result = await executeVideoJob('/api/video-jobs/text-to-video', formData);
        
    // 비디오 UUID 및 해상도 저장 (확장 기능용)
    log(`Response video_uuid: ${result.video_uuid}`);
    if (result.video_uuid) {
        lastGeneratedVideoUUID = result.video_uuid;
        lastVideoResolution = resolution;
        lastVideoModel = result.model || model;
        lastOmniExtensionCount = result.extension_count || 0;
        lastOmniCanExtend = result.can_extend !== undefined ? Boolean(result.can_extend) : (lastOmniExtensionCount < 3);
        lastOmniCumulativeDuration = result.cumulative_duration_seconds || Number(videoDuration?.value) || 10;
        log(`Saved video UUID: ${lastGeneratedVideoUUID}, model: ${lastVideoModel}, resolution: ${lastVideoResolution}`);
    } else {
        log(`No video_uuid in response`);
    }

    return result;
}

async function executeImageToVideo(prompt, files, model, resolution, aspectRatio) {
    log(t('log.videoGenerating'));
    
    const formData = new FormData();
    formData.append('prompt', prompt);
    formData.append('model', model);
    
    // 멀티 파일 업로드
    files.forEach((file, index) => {
        formData.append('files', file);
    });
    
    formData.append('resolution', resolution);
    formData.append('aspect_ratio', aspectRatio);
    if (videoDuration?.value) {
        formData.append('duration', videoDuration.value);
    }
    
    const result = await executeVideoJob('/api/video-jobs/image-to-video', formData);
        
    // 비디오 UUID 및 해상도 저장 (확장 기능용)
    log(`Response video_uuid: ${result.video_uuid}`);
    if (result.video_uuid) {
        lastGeneratedVideoUUID = result.video_uuid;
        lastVideoResolution = resolution;
        lastVideoModel = result.model || model;
        lastOmniExtensionCount = result.extension_count || 0;
        lastOmniCanExtend = result.can_extend !== undefined ? Boolean(result.can_extend) : (lastOmniExtensionCount < 3);
        lastOmniCumulativeDuration = result.cumulative_duration_seconds || Number(videoDuration?.value) || 10;
        log(`Saved video UUID: ${lastGeneratedVideoUUID}, model: ${lastVideoModel}, resolution: ${lastVideoResolution}`);
    } else {
        log(`No video_uuid in response`);
    }

    return result;
}

async function executeVideoExtension(prompt, videoUUID, resolution, aspectRatio) {
    log(t('log.videoExtending'));
    
    const formData = new FormData();
    formData.append('prompt', prompt);
    formData.append('video_uuid', videoUUID);
    formData.append('resolution', resolution);
    formData.append('aspect_ratio', aspectRatio);
    
    const result = await executeVideoJob('/api/video-jobs/extend-video', formData);
        
    // 확장된 비디오 UUID 및 해상도 저장 (반복 확장 가능)
    log(`Response extended video_uuid: ${result.video_uuid}`);
    if (result.video_uuid) {
        lastGeneratedVideoUUID = result.video_uuid;
        if (result.model === modelConfig.video_omni_model) {
            lastOmniExtensionCount = result.extension_count || 0;
            lastOmniCanExtend = result.can_extend !== undefined ? Boolean(result.can_extend) : (lastOmniExtensionCount < 3);
            if (result.cumulative_duration_seconds) {
                lastOmniCumulativeDuration = result.cumulative_duration_seconds;
            }
        }
        // 확장 시 해상도는 동일하게 유지됨
        log(`Saved extended video UUID: ${lastGeneratedVideoUUID}, resolution: ${lastVideoResolution}`);
    }

    return result;
}

// 장시간 비디오 작업을 시작한 뒤 짧은 상태 조회 요청으로 완료를 기다린다.
// 각 HTTP 요청이 빠르게 끝나므로 Cloudflare/nginx 등의 프록시 타임아웃을 피할 수 있다.
async function executeVideoJob(endpoint, formData) {
    const startResponse = await fetch(endpoint, { method: 'POST', body: formData });
    const startResult = await readJsonResponse(startResponse);
    if (!startResponse.ok) {
        const error = new Error(startResult.detail || t('error.videoJobStart'));
        error.details = startResult.detail;
        throw error;
    }

    const jobId = startResult.job_id;
    log(t('log.videoJobQueued', {id: jobId}));

    while (true) {
        const statusResponse = await fetch(`/api/video-jobs/${encodeURIComponent(jobId)}`, {
            cache: 'no-store'
        });
        const statusResult = await readJsonResponse(statusResponse);
        if (!statusResponse.ok) {
            const error = new Error(statusResult.detail || t('error.videoJobStatus'));
            error.details = statusResult.detail;
            throw error;
        }
        if (statusResult.status === 'success') {
            return statusResult.result;
        }
        if (statusResult.status === 'error') {
            const error = new Error(statusResult.detail || t('error.videoFailed'));
            error.details = statusResult.detail;
            throw error;
        }
        progressMessage.textContent = t('progress.videoGenerating');
        await new Promise(resolve => setTimeout(resolve, 5000));
    }
}

// 프록시 오류 페이지처럼 JSON이 아닌 응답도 이해 가능한 오류로 변환한다.
async function readJsonResponse(response) {
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch (error) {
        const contentType = response.headers.get('content-type') || t('common.unknown');
        const responseError = new Error(t('error.nonJson', {type: contentType, status: response.status}));
        responseError.details = text || responseError.message;
        throw responseError;
    }
}

async function executeTextToSpeech(request) {
    const response = await fetch('/api/text-to-speech', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(request)
    });
    
    const result = await readJsonResponse(response);
    
    if (!response.ok) {
        const detail = Array.isArray(result.detail)
            ? result.detail.map(issue => issue.msg).join('\n') : result.detail;
        const error = new Error(detail || t('error.taskFailed'));
        error.details = detail;
        throw error;
    }
    
    return result;
}

// 결과 표시
function displayResult(result, operation) {
    releaseResultOriginal();
    resultCard.classList.remove('d-none');
    if (operation === 'text-to-speech') {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.className = 'w-100 mb-3';
        audio.src = result.output_file;
        const metadata = document.createElement('p');
        metadata.className = 'small text-muted';
        metadata.textContent = t('tts.generated', {
            model: modelConfig.tts_model_aliases?.[result.model] || result.model,
            duration: result.duration_seconds, elapsed: result.elapsed_seconds
        });
        const download = document.createElement('a');
        download.href = result.output_file;
        download.download = '';
        download.className = 'btn btn-primary';
        download.innerHTML = '<i class="bi bi-download me-1"></i>';
        download.append(document.createTextNode(t('common.download') + ' WAV'));
        resultContent.replaceChildren(audio, metadata, download);
        const rate = modelConfig.pricing.tts?.models[result.model];
        if (rate && result.usage?.total_input_tokens != null && result.usage?.total_output_tokens != null) {
            const cost = (result.usage.total_input_tokens * rate.input_per_million_tokens
                + result.usage.total_output_tokens * rate.output_per_million_tokens) / 1_000_000;
            const costText = document.createElement('p');
            costText.className = 'small text-muted mt-3 mb-0';
            costText.textContent = t('tts.cost', {price: formatUsd(cost)});
            resultContent.append(costText);
        }
        return;
    }
    
    // 텍스트 전용 응답인 경우 (이미지 생성이 아닌 질문/번역 등)
    if (result.text_only) {
        resultContent.innerHTML = `
            <div class="alert alert-info text-start">
                <h6 class="alert-heading"><i class="bi bi-chat-dots"></i> ${t('result.textResponse')}</h6>
                <hr>
                <p class="mb-0" style="white-space: pre-wrap;">${result.llm_response}</p>
            </div>
        `;
        return;
    }
    
    const fileType = operation.includes('video') ? 'video' : 
                     operation.includes('speech') ? 'audio' : 'image';
    
    let content = '';
    
    if (fileType === 'image') {
        displayImageResult(result);
        return;
    } else if (fileType === 'video') {
        content = `
            <video controls class="result-media mb-3">
                <source src="${result.output_file}" type="video/mp4">
            </video>
            <div class="mb-3">
                <a href="${result.output_file}" download class="btn btn-primary">
                    <i class="bi bi-download"></i> ${t('common.download')}
                </a>
            </div>
        `;
        
        // 비디오 확장 기능 추가 (Text to Video, Image to Video인 경우)
        if (operation === 'text-to-video' || operation === 'image-to-video') {
            if (lastOmniCanExtend) {
                const actionTitle = t('result.omniExtendTitle');
                const actionHelp = t('result.omniExtendHelp', {sec: lastOmniCumulativeDuration});
                content += `
                    <div class="card mt-3">
                        <div class="card-header bg-info text-white">
                            <h6 class="mb-0"><i class="bi bi-arrow-right-circle"></i> ${actionTitle}</h6>
                        </div>
                        <div class="card-body">
                            <p class="text-muted small mb-2">${actionHelp}</p>
                            <textarea class="form-control mb-2" id="extendPrompt" rows="3" 
                                placeholder="${t('result.extendPlaceholder')}"></textarea>
                            <button class="btn btn-info" id="extendVideoBtn">
                                <i class="bi bi-plus-circle"></i> ${t('result.extendRun')}
                            </button>
                        </div>
                    </div>
                `;
            } else {
                const reason = result.extension_unavailable_reason === 'storage_disabled'
                    ? t('result.omniStorageDisabled')
                    : t('result.omniMaxReached');
                content += `
                    <div class="card mt-3">
                        <div class="card-header bg-warning text-dark">
                            <h6 class="mb-0"><i class="bi bi-exclamation-triangle"></i> ${t('result.extendUnavailable')}</h6>
                        </div>
                        <div class="card-body">
                            <p class="text-muted small mb-0">
                                <i class="bi bi-info-circle"></i> ${reason}
                            </p>
                        </div>
                    </div>
                `;
            }
        }
    } else if (fileType === 'audio') {
        content = `
            <audio controls class="w-100 mb-3">
                <source src="${result.output_file}">
            </audio>
            <div>
                <a href="${result.output_file}" download class="btn btn-primary">
                    <i class="bi bi-download"></i> ${t('common.download')}
                </a>
            </div>
        `;
    }
    
    resultContent.innerHTML = content;
    resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    
    // 비디오 확장 버튼 이벤트 리스너 추가
    if (fileType === 'video'
        && (operation === 'text-to-video' || operation === 'image-to-video')
        && lastOmniCanExtend) {
        const extendBtn = document.getElementById('extendVideoBtn');
        if (extendBtn) {
            extendBtn.addEventListener('click', handleVideoExtension);
        }
    }
}

// 비디오 확장 처리 함수
async function handleVideoExtension() {
    if (isGenerating) return;
    const extendPrompt = document.getElementById('extendPrompt').value.trim();
    
    if (!extendPrompt) {
        alert(t('alert.enterExtendPrompt'));
        return;
    }
    
    log(`Current lastGeneratedVideoUUID: ${lastGeneratedVideoUUID}`);
    
    if (!lastGeneratedVideoUUID) {
        alert(t('alert.noVideoToExtend'));
        return;
    }
    
    // UI 상태 변경
    isGenerating = true;
    executeBtn.disabled = true;
    document.getElementById('extendVideoBtn').disabled = true;
    progressAlert.classList.remove('d-none');
    progressMessage.textContent = t('progress.videoExtending');
    
    log(t('log.extendStart'));
    
    try {
        const result = await executeVideoExtension(
            extendPrompt,
            lastGeneratedVideoUUID,
            videoResolution.value,
            videoAspectRatio.value
        );
        
        if (result && result.status === 'success') {
            log(t('log.extendDone'));
            
            // 결과 업데이트
            const operation = operationType.value;
            displayResult(result, operation);
        }
    } catch (error) {
        if (error.details) {
            logError(t('log.extendError', {msg: `\n${error.details}`}));
        } else {
            logError(t('log.extendError', {msg: error.message}));
        }
        alert(t('alert.extendFailed'));
    } finally {
        isGenerating = false;
        executeBtn.disabled = false;
        const extendVideoBtn = document.getElementById('extendVideoBtn');
        if (extendVideoBtn) {
            extendVideoBtn.disabled = false;
        }
        progressAlert.classList.add('d-none');
        if (operationType.value === 'image-upscale') updateUpscaleAvailability();
    }
}

// 프롬프트 저장
savePromptBtn.addEventListener('click', async () => {
    const prompt = promptText.value.trim();
    
    if (!prompt) {
        alert(t('alert.enterPromptToSave'));
        return;
    }
    
    try {
        const response = await fetch('/api/prompts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ content: prompt })
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            log(t('log.promptSaved'));
            alert(t('alert.promptSaved'));
        }
    } catch (error) {
        logError(t('log.promptSaveError', {msg: error.message}));
        alert(t('alert.promptSaveError'));
    }
});

// 프롬프트 목록 불러오기
loadPromptBtn.addEventListener('click', async () => {
    try {
        const response = await fetch('/api/prompts');
        const result = await response.json();
        
        promptList.innerHTML = '';
        
        if (result.prompts.length === 0) {
            promptList.innerHTML = `<div class="text-muted text-center p-3">${t('prompt.empty')}</div>`;
        } else {
            result.prompts.forEach(prompt => {
                const preview = prompt.content.substring(0, 100);
                const displayText = prompt.content.length > 100 ? preview + '...' : preview;
                const savedAt = formatPromptSavedAt(prompt.created_at);
                
                const item = document.createElement('button');
                item.className = 'list-group-item list-group-item-action';
                item.innerHTML = `
                    <div class="d-flex justify-content-between align-items-start">
                        <div class="flex-grow-1">
                            <div class="fw-bold">${savedAt}</div>
                            <div class="text-muted small mt-1">${displayText}</div>
                        </div>
                        <button class="btn btn-sm btn-danger ms-2 delete-prompt" data-id="${prompt.id}">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                `;
                
                item.addEventListener('click', (e) => {
                    if (!e.target.closest('.delete-prompt')) {
                        promptText.value = prompt.content;
                        currentPromptId = prompt.id;
                        promptModal.hide();
                        log(t('log.promptLoaded', {id: prompt.id}));
                    }
                });
                
                const deleteBtn = item.querySelector('.delete-prompt');
                deleteBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    
                    if (!confirm(t('confirm.deletePrompt'))) {
                        return;
                    }
                    
                    try {
                        const response = await fetch(`/api/prompts/${prompt.id}`, {
                            method: 'DELETE'
                        });
                        
                        const result = await response.json();
                        
                        if (result.status === 'success') {
                            item.remove();
                            log(t('log.promptDeleted'));
                        }
                    } catch (error) {
                        alert(t('alert.promptDeleteError'));
                    }
                });
                
                promptList.appendChild(item);
            });
        }
        
        promptModal.show();
    } catch (error) {
        logError(t('log.promptListError', {msg: error.message}));
        alert(t('alert.promptListError'));
    }
});

function formatPromptSavedAt(timestamp) {
    if (!timestamp) return '';

    const utcTimestamp = timestamp.includes('T')
        ? timestamp
        : `${timestamp.replace(' ', 'T')}Z`;
    const savedAt = new Date(utcTimestamp);
    if (Number.isNaN(savedAt.getTime())) return timestamp;

    return new Intl.DateTimeFormat(currentLang === 'ko' ? 'ko-KR' : 'en-US', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).format(savedAt);
}

// ===== 갤러리 (생성 이미지 사이드바) =====

// 갤러리 표시/숨김 토글
function toggleGallery() {
    appLayout.classList.toggle('collapsed');
}

// 데스크탑 여부 확인
function isDesktopViewport() {
    return window.matchMedia('(min-width: 992px)').matches;
}

// 뷰포트에 따른 초기 표시 상태 설정 (데스크탑: 표시, 모바일: 숨김)
function initGalleryVisibility() {
    if (isDesktopViewport()) {
        appLayout.classList.remove('collapsed');
    } else {
        appLayout.classList.add('collapsed');
    }
}

// 갤러리 목록 로드 및 렌더링
async function loadGallery(reset = false) {
    if (reset) {
        galleryLoadController?.abort();
        galleryLoadController = null;
        galleryLoading = false;
        galleryOffset = 0;
        galleryHasMore = true;
        galleryThumbs.innerHTML = '';
    }
    if (galleryLoading || !galleryHasMore) {
        return;
    }

    const requestOffset = galleryOffset;
    const controller = new AbortController();
    galleryLoadController = controller;
    galleryLoading = true;

    try {
        const params = new URLSearchParams({
            offset: requestOffset.toString(),
            limit: GALLERY_PAGE_SIZE.toString()
        });
        const response = await fetch(`/api/gallery?${params}`, { signal: controller.signal });
        if (!response.ok) {
            return;
        }
        const data = await response.json();
        const images = data.images || [];
        renderGallery(images, requestOffset === 0);
        galleryOffset = Number.isInteger(data.next_offset)
            ? data.next_offset
            : requestOffset + images.length;
        galleryHasMore = data.has_more === true;
    } catch (error) {
        if (error.name !== 'AbortError') {
            log(t('log.galleryFailed'));
        }
    } finally {
        if (galleryLoadController === controller) {
            galleryLoadController = null;
            galleryLoading = false;
        }
    }
}

// 썸네일 렌더링
function renderGallery(images, isFirstPage) {
    if (isFirstPage && images.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'text-muted small text-center p-3';
        setI18n(empty, 'gallery.empty');
        galleryThumbs.appendChild(empty);
        return;
    }

    images.forEach(img => {
        const item = document.createElement('div');
        const thumbnail = document.createElement('img');
        item.className = 'gallery-thumb-item';
        thumbnail.src = img.thumb_url;
        thumbnail.alt = img.filename;
        thumbnail.loading = 'lazy';
        item.appendChild(thumbnail);
        const badge = document.createElement('span');
        badge.className = 'gallery-media-badge';
        badge.dataset.i18nTitle = img.media_type === 'video' ? 'viewer.video' : 'viewer.image';
        badge.title = t(badge.dataset.i18nTitle);
        badge.innerHTML = `<i class="bi ${img.media_type === 'video' ? 'bi-play-fill' : 'bi-image'}"></i>`;
        item.appendChild(badge);
        item.addEventListener('click', () => openImageViewer(img));
        galleryThumbs.appendChild(item);
    });
}

// 이미지 뷰어 모달 열기
function openImageViewer(img) {
    currentViewerImage = img;
    updateViewerImageTools(img);
    const isVideo = img.media_type === 'video';
    viewerTitle.innerHTML = `<i class="bi ${isVideo ? 'bi-film' : 'bi-image'} me-2"></i><span data-i18n="${isVideo ? 'viewer.video' : 'viewer.image'}"></span>`;
    applyI18n(viewerTitle);
    viewerImage.classList.toggle('d-none', isVideo);
    viewerVideo.classList.toggle('d-none', !isVideo);
    viewerEditImageBtn.classList.toggle('d-none', isVideo);
    viewerEditVideoBtn.classList.toggle('d-none', isVideo);
    if (isVideo) {
        viewerImage.removeAttribute('src');
        viewerVideo.src = img.original_url;
    } else {
        viewerVideo.pause();
        viewerVideo.removeAttribute('src');
        viewerImage.src = img.original_url;
    }
    viewerDownloadBtn.href = img.original_url;
    viewerDownloadBtn.setAttribute('download', img.filename);
    imageViewerModal.show();
}

// 편집: 지정한 작업 모드로 전환하고 원본을 base 이미지로 로드
// targetOperation: 'image-to-image'(이미지 편집) 또는 'image-to-video'(비디오 편집)
async function editViewerImage(targetOperation) {
    if (!currentViewerImage || imageToolsBusy) {
        return;
    }
    const { original_url, filename } = currentViewerImage;
    try {
        const response = await fetch(original_url);
        const blob = await response.blob();
        const file = new File([blob], filename, { type: blob.type || 'image/png' });

        // 대상 작업 모드로 전환 (updateUIForOperation이 selectedFiles/세션 초기화 수행)
        operationType.value = targetOperation;
        updateUIForOperation();

        // 전환 후 base 이미지 세팅
        selectedFiles = [file];
        updateImagePreview();

        // 이미지 편집인 경우 새 편집 세션 시작
        if (targetOperation === 'image-to-image') {
            lastImageSessionId = null;
            lastImageSessionProvider = null;
            updateSessionUI();
        }

        imageViewerModal.hide();
        const modeLabel = t(targetOperation === 'image-to-video' ? 'media.video' : 'media.image');
        log(t('log.baseImageLoaded', {mode: modeLabel, name: filename}));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // 데스크탑 듀얼 패널에서는 입력 패널이 독립 스크롤되므로 함께 맨 위로 이동
        document.getElementById('inputPanel')?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
        logError(t('log.editImageLoadFailed', {msg: error.message}));
        alert(t('alert.editImageLoadFailed'));
    }
}

// 삭제: 원본 + 썸네일 삭제
async function deleteViewerImage() {
    if (!currentViewerImage) {
        return;
    }
    const mediaLabel = t(currentViewerImage.media_type === 'video' ? 'media.video' : 'media.image');
    if (!confirm(t('confirm.deleteMedia', {media: mediaLabel}))) {
        return;
    }
    const { filename } = currentViewerImage;
    try {
        const response = await fetch(`/api/outputs/${encodeURIComponent(filename)}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            throw new Error(t('error.deleteFailed'));
        }
        imageViewerModal.hide();
        log(t('log.mediaDeleted', {media: mediaLabel, name: filename}));
        currentViewerImage = null;
        await loadGallery(true);
    } catch (error) {
        logError(t('log.mediaDeleteFailed', {media: mediaLabel, msg: error.message}));
        alert(t('alert.mediaDeleteError', {media: mediaLabel}));
    }
}

// 갤러리 이벤트 바인딩
galleryToggleBtn.addEventListener('click', toggleGallery);
galleryCloseBtn.addEventListener('click', toggleGallery);
galleryBackdrop.addEventListener('click', toggleGallery);
galleryThumbs.addEventListener('scroll', () => {
    const remainingScroll = galleryThumbs.scrollHeight
        - galleryThumbs.scrollTop
        - galleryThumbs.clientHeight;
    if (remainingScroll < 400) {
        loadGallery();
    }
});
viewerEditImageBtn.addEventListener('click', () => editViewerImage('image-to-image'));
viewerEditVideoBtn.addEventListener('click', () => editViewerImage('image-to-video'));
viewerDeleteBtn.addEventListener('click', deleteViewerImage);
document.getElementById('imageViewerModal').addEventListener('hidden.bs.modal', () => {
    viewerVideo.pause();
    viewerVideo.removeAttribute('src');
});

// 언어 선택: 변경 시 정적 텍스트를 다시 번역하고 동적으로 계산되는 문구를 갱신한다.
// 이미 출력된 로그와 결과 카드는 기존 언어를 유지한다.
const langSelect = document.getElementById('langSelect');
langSelect.value = currentLang;
langSelect.addEventListener('change', () => {
    setLang(langSelect.value);
    populateVideoDurations();
    updateEstimatedCost();
    updateImageSettingsSummary();
    if (selectedFiles.length > 0) {
        updateImagePreview();
    }
});

// 초기화
const ttsStyles = [
    ['', 'natural'], ['warm and friendly', 'warm'], ['calm and relaxed', 'calm'],
    ['excited and energetic', 'excited'], ['soft whisper', 'whisper'],
    ['clear narration', 'narration'], ['custom', 'custom']
];
const ttsTags = [
    ['<laugh>', 'laugh'], ['<sigh>', 'sigh'], ['<cough>', 'cough'],
    ['<breath>', 'breath'], ['<short pause>', 'shortPause'], ['<long pause>', 'longPause']
];
let ttsTurnId = 0;

function ttsMode() {
    return document.querySelector('input[name="ttsMode"]:checked').value;
}

function addTtsTurn(speaker = 'A') {
    if (ttsTurns.children.length >= 100) return;
    const turn = document.createElement('section');
    const id = `ttsTurn${++ttsTurnId}`;
    turn.className = 'tts-turn';
    turn.innerHTML = `
        <div class="tts-turn-header mb-2">
            <strong class="tts-line small"></strong>
            <select class="form-select form-select-sm tts-speaker" aria-label="${t('tts.speaker')}">
                <option value="A">A</option><option value="B">B</option>
            </select>
            <div class="tts-turn-actions">
                <button type="button" class="btn btn-sm btn-outline-secondary tts-up" data-i18n-title="tts.up"><i class="bi bi-arrow-up"></i></button>
                <button type="button" class="btn btn-sm btn-outline-secondary tts-down" data-i18n-title="tts.down"><i class="bi bi-arrow-down"></i></button>
                <button type="button" class="btn btn-sm btn-outline-danger tts-remove" data-i18n-title="tts.remove"><i class="bi bi-trash"></i></button>
            </div>
        </div>
        <label class="visually-hidden" for="${id}Text" data-i18n="tts.text"></label>
        <textarea id="${id}Text" class="form-control tts-text mb-2" rows="3" maxlength="16000" data-i18n-placeholder="tts.text"></textarea>
        <div class="tts-delivery">
            <div>
                <label for="${id}Style" class="form-label small" data-i18n="tts.style"></label>
                <select id="${id}Style" class="form-select form-select-sm tts-style"></select>
            </div>
            <div>
                <label for="${id}Tag" class="form-label small" data-i18n="tts.tag"></label>
                <select id="${id}Tag" class="form-select form-select-sm tts-tag"></select>
            </div>
        </div>
        <label for="${id}Custom" class="visually-hidden" data-i18n="tts.customStyle"></label>
        <input id="${id}Custom" class="form-control form-control-sm tts-custom mt-2" maxlength="500" data-i18n-placeholder="tts.customStyle" hidden>
        <div class="tts-reaction-group input-group input-group-sm mt-2">
            <label for="${id}Reaction" class="visually-hidden" data-i18n="tts.reaction"></label>
            <input id="${id}Reaction" class="form-control tts-reaction" maxlength="200" data-i18n-placeholder="tts.reaction">
            <button type="button" class="btn btn-outline-secondary tts-insert" data-i18n-title="tts.insertReaction"><i class="bi bi-chat-quote"></i></button>
        </div>`;
    turn.querySelector('.tts-speaker').value = speaker;
    const style = turn.querySelector('.tts-style');
    ttsStyles.forEach(([value, key]) => {
        const option = new Option('', value);
        setI18n(option, `tts.${key}`);
        style.append(option);
    });
    const tags = turn.querySelector('.tts-tag');
    const placeholder = new Option('', '', true, true);
    placeholder.disabled = true;
    placeholder.hidden = true;
    setI18n(placeholder, 'tts.tag');
    tags.append(placeholder);
    ttsTags.forEach(([value, key]) => {
        const option = new Option('', value);
        setI18n(option, `tts.${key}`);
        tags.append(option);
    });
    const text = turn.querySelector('.tts-text');
    const insertText = value => {
        if (text.value.length - (text.selectionEnd - text.selectionStart) + value.length > text.maxLength) return;
        text.setRangeText(value, text.selectionStart, text.selectionEnd, 'end');
        text.focus();
    };
    tags.addEventListener('change', () => {
        if (tags.value) insertText(tags.value);
        tags.value = '';
    });
    style.addEventListener('change', () => {
        turn.querySelector('.tts-custom').hidden = style.value !== 'custom';
    });
    const reaction = turn.querySelector('.tts-reaction');
    const insertReaction = turn.querySelector('.tts-insert');
    insertReaction.disabled = true;
    reaction.addEventListener('input', () => {
        insertReaction.disabled = !reaction.value.trim() || reaction.value.includes('|');
    });
    insertReaction.addEventListener('click', () => {
        insertText(`|${reaction.value.trim()}|`);
        reaction.value = '';
        insertReaction.disabled = true;
    });
    turn.querySelector('.tts-up').addEventListener('click', () => {
        if (turn.previousElementSibling) ttsTurns.insertBefore(turn, turn.previousElementSibling);
        updateTtsTurns();
        text.focus();
    });
    turn.querySelector('.tts-down').addEventListener('click', () => {
        if (turn.nextElementSibling) ttsTurns.insertBefore(turn.nextElementSibling, turn);
        updateTtsTurns();
        text.focus();
    });
    turn.querySelector('.tts-remove').addEventListener('click', () => {
        if (ttsTurns.children.length > 1) turn.remove();
        updateTtsTurns();
    });
    ttsTurns.append(turn);
    applyI18n(turn);
    updateTtsTurns();
    return turn;
}

function updateTtsTurns() {
    const dialogue = ttsMode() === 'dialogue';
    document.getElementById('ttsVoiceBGroup').hidden = !dialogue;
    [...ttsTurns.children].forEach((turn, index, turns) => {
        setI18n(turn.querySelector('.tts-line'), 'tts.line', {n: index + 1});
        turn.querySelector('.tts-speaker').hidden = !dialogue;
        turn.querySelector('.tts-reaction-group').hidden = !dialogue;
        turn.querySelector('.tts-up').disabled = index === 0;
        turn.querySelector('.tts-down').disabled = index === turns.length - 1;
        turn.querySelector('.tts-remove').disabled = turns.length === 1;
        turn.querySelectorAll('button[data-i18n-title]').forEach(button => {
            button.setAttribute('aria-label', t(button.dataset.i18nTitle));
        });
        turn.querySelector('.tts-speaker').setAttribute('aria-label', t('tts.speaker'));
    });
    document.getElementById('ttsAddTurn').disabled = ttsTurns.children.length >= 100;
    ttsValidation.textContent = '';
}

function collectTtsRequest() {
    const mode = ttsMode();
    const speakers = [{speaker: 'A', voice: voiceName.value}];
    if (mode === 'dialogue') speakers.push({speaker: 'B', voice: voiceNameB.value});
    const turns = [...ttsTurns.children].map(turn => ({
        speaker: mode === 'single' ? 'A' : turn.querySelector('.tts-speaker').value,
        text: turn.querySelector('.tts-text').value.trim(),
        style: turn.querySelector('.tts-style').value === 'custom'
            ? turn.querySelector('.tts-custom').value.trim() : turn.querySelector('.tts-style').value
    }));
    if (turns.some(turn => !turn.text)) throw new Error(t('tts.empty'));
    if (mode === 'dialogue' && new Set(turns.map(turn => turn.speaker)).size !== 2) throw new Error(t('tts.bothSpeakers'));
    if (turns.some(turn => turn.text.includes('|') && (mode !== 'dialogue' || (turn.text.match(/\|/g) || []).length % 2))) throw new Error(t('tts.invalidReaction'));
    if (turns.reduce((total, turn) => total + turn.text.length + turn.style.length, 0) > 24000) throw new Error(t('tts.tooLong'));
    return {model: ttsModel.value, mode, speakers, turns};
}

voiceNameB.replaceChildren(...[...voiceName.options].map(option => option.cloneNode(true)));
voiceNameB.value = 'Kore';
addTtsTurn();
document.getElementById('ttsAddTurn').addEventListener('click', () => {
    const previous = ttsTurns.lastElementChild.querySelector('.tts-speaker').value;
    const turn = addTtsTurn(ttsMode() === 'dialogue' && previous === 'A' ? 'B' : 'A');
    turn?.querySelector('.tts-text').focus();
});
document.querySelectorAll('input[name="ttsMode"]').forEach(input => input.addEventListener('change', () => {
    if (ttsMode() === 'dialogue' && ttsTurns.children.length === 1) addTtsTurn('B');
    updateTtsTurns();
}));
ttsModel.addEventListener('change', updateEstimatedCost);
langSelect.addEventListener('change', updateTtsTurns);

initGalleryVisibility();
loadModelConfig().then(() => {
    updateUIForOperation();
});
loadGallery(true);

// Bootstrap 툴팁 초기화 (호버 가능한 데스크탑 환경에서만)
// 터치 기기에서는 hover에 대응하는 mouseleave가 없어 툴팁이 사라지지 않으므로 비활성화한다.
if (window.matchMedia('(hover: hover)').matches) {
    const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
    tooltipTriggerList.forEach(tooltipTriggerEl => new bootstrap.Tooltip(tooltipTriggerEl));
}

log(t('log.appReady'));


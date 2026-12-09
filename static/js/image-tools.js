// Nano Banana 3 배경 옵션, 단일 이미지 업스케일과 원본 미리보기.
const imageBackgroundGroup = document.getElementById('imageBackgroundGroup');
const imageSettingsSummary = document.getElementById('imageSettingsSummary');
const upscaleSettings = document.getElementById('upscaleSettings');
const upscaleResolution = document.getElementById('upscaleResolution');
const upscaleInputInfo = document.getElementById('upscaleInputInfo');
const upscale8kHint = document.getElementById('upscale8kHint');
const viewerImageStage = document.getElementById('viewerImageStage');
const viewerImageTools = document.getElementById('viewerImageTools');
const viewerImageInfo = document.getElementById('viewerImageInfo');
const viewerUpscaleBtn = document.getElementById('viewerUpscaleBtn');
const viewerBackground = document.getElementById('viewerBackground');
const viewerActualSize = document.getElementById('viewerActualSize');
let upscaleInput = null;
let upscaleInspection = null;
let imageToolsBusy = false;
let resultOriginalUrl = null;

function selectedImageBackground() {
    return document.querySelector('input[name="imageBackground"]:checked').value;
}

function imageInfoText(info) {
    return t('image.info', {...info, alpha: t(info.has_transparency ? 'image.alpha' : 'image.noAlpha')});
}

function updateImageSettingsSummary() {
    const operation = operationType.value;
    if (operation === 'image-upscale') {
        imageSettingsSummary.textContent = `${modelConfig.nano_banana_3_model_alias} / ${upscaleResolution.value}`;
    } else if (operation === 'text-to-image' || operation === 'image-to-image') {
        const label = imageModel.selectedOptions[0]?.textContent || imageModel.value;
        const background = imageModel.value === modelConfig.nano_banana_3_model
            ? ` / ${t({AUTO: 'image.auto', OPAQUE: 'image.opaque', TRANSPARENT: 'image.transparent'}[selectedImageBackground()])}`
            : '';
        imageSettingsSummary.textContent = `${label} / ${imageResolution.value}${background}`;
    } else {
        imageSettingsSummary.textContent = '';
    }
}

function updateImageToolsUI() {
    const operation = operationType.value;
    const isUpscale = operation === 'image-upscale';
    const isGeneration = operation === 'text-to-image' || operation === 'image-to-image';
    imageBackgroundGroup.hidden = !isGeneration || imageModel.value !== modelConfig.nano_banana_3_model;
    upscaleSettings.hidden = !isUpscale;
    upscaleInputInfo.hidden = !isUpscale;
    document.getElementById('promptCard').hidden = isUpscale;
    if (isUpscale) {
        setI18n(fileInputHint, 'upscale.selectOne');
        updateUpscaleAvailability();
    }
    updateImageSettingsSummary();
}

function updateUpscaleAvailability() {
    const info = upscaleInput && upscaleInput.file === selectedFiles[0] ? upscaleInput.info : null;
    const option8k = upscaleResolution.querySelector('option[value="8K"]');
    option8k.disabled = !info?.can_upscale_8k;
    if (option8k.disabled && upscaleResolution.value === '8K') upscaleResolution.value = '2K';
    setI18n(upscale8kHint, !info ? 'upscale.needsInput' : info.can_upscale_8k ? 'upscale.ready8k' : 'upscale.needs2k');
    if (operationType.value === 'image-upscale') executeBtn.disabled = isGenerating || imageToolsBusy || !info;
    updateImageSettingsSummary();
    updateEstimatedCost();
}

async function inspectSelectedUpscaleImage() {
    upscaleInspection?.abort();
    upscaleInspection = null;
    const file = selectedFiles[0];
    if (operationType.value !== 'image-upscale') {
        upscaleInput = null;
        return;
    }
    upscaleInputInfo.classList.remove('text-danger');
    if (upscaleInput?.file === file && file) {
        upscaleInputInfo.textContent = imageInfoText(upscaleInput.info);
        updateUpscaleAvailability();
        return;
    }
    upscaleInput = null;
    updateUpscaleAvailability();
    if (!file) {
        delete upscaleInputInfo.dataset.i18n;
        upscaleInputInfo.textContent = '';
        return;
    }
    const controller = new AbortController();
    upscaleInspection = controller;
    setI18n(upscaleInputInfo, 'upscale.inspecting');
    const form = new FormData();
    form.append('files', file);
    try {
        const response = await fetch('/api/image-upscale/inspect', {
            method: 'POST', body: form, signal: controller.signal
        });
        const info = await readJsonResponse(response);
        if (!response.ok) throw new Error(info.detail || t('image.infoFailed'));
        if (selectedFiles[0] !== file || operationType.value !== 'image-upscale') return;
        upscaleInput = {file, info};
        delete upscaleInputInfo.dataset.i18n;
        upscaleInputInfo.textContent = imageInfoText(info);
    } catch (error) {
        if (controller.signal.aborted) return;
        if (selectedFiles[0] !== file || operationType.value !== 'image-upscale') return;
        delete upscaleInputInfo.dataset.i18n;
        upscaleInputInfo.textContent = error.message;
        upscaleInputInfo.classList.add('text-danger');
    } finally {
        if (upscaleInspection === controller) {
            upscaleInspection = null;
            updateUpscaleAvailability();
        }
    }
}

function setUpscaleBusy(busy) {
    imageToolsBusy = busy;
    operationType.disabled = busy;
    fileInput.disabled = busy;
    upscaleResolution.disabled = busy;
    viewerUpscaleBtn.disabled = busy;
    updateUpscaleAvailability();
}

async function executeImageUpscale() {
    const file = selectedFiles[0];
    if (!file || upscaleInput?.file !== file) throw new Error(t('upscale.selectOne'));
    const form = new FormData();
    form.append('files', file);
    form.append('resolution', upscaleResolution.value);
    const started = Date.now();
    const updateProgress = () => {
        progressMessage.textContent = t('upscale.progress', {seconds: Math.floor((Date.now() - started) / 1000)});
    };
    updateProgress();
    const timer = setInterval(updateProgress, 1000);
    try {
        const response = await fetch('/api/image-jobs/upscale', {method: 'POST', body: form});
        const queued = await readJsonResponse(response);
        if (!response.ok) throw new Error(queued.detail || t('upscale.failed'));
        log(t('upscale.queued', {id: queued.job_id}));
        while (true) {
            const statusResponse = await fetch(`/api/image-jobs/${encodeURIComponent(queued.job_id)}`, {cache: 'no-store'});
            const status = await readJsonResponse(statusResponse);
            if (!statusResponse.ok || status.status === 'error') throw new Error(status.detail || t('upscale.failed'));
            if (status.status === 'success') {
                return {...status.result, originalUrl: URL.createObjectURL(file)};
            }
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    } finally {
        clearInterval(timer);
    }
}

async function loadImageForUpscale(image) {
    if (isGenerating || imageToolsBusy) return;
    try {
        const response = await fetch(image.original_url);
        if (!response.ok) throw new Error(t('image.infoFailed'));
        const blob = await response.blob();
        if (isGenerating || imageToolsBusy) return;
        operationType.value = 'image-upscale';
        updateUIForOperation();
        selectedFiles = [new File([blob], image.filename, {type: blob.type})];
        updateImagePreview();
        imageViewerModal.hide();
        document.getElementById('inputPanel').scrollTo({top: 0, behavior: 'smooth'});
        fileInputCard.scrollIntoView({block: 'start', behavior: 'smooth'});
    } catch (error) {
        logError(error.message);
        alert(t('alert.editImageLoadFailed'));
    }
}

function imageToolButton(key, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-outline-secondary btn-sm';
    setI18n(button, key);
    button.addEventListener('click', handler);
    return button;
}

function toggleImageActualSize(stage, button) {
    const actual = stage.classList.toggle('actual-size');
    button.setAttribute('aria-pressed', String(actual));
    setI18n(button, actual ? 'image.fit' : 'image.actualSize');
}

function releaseResultOriginal() {
    if (resultOriginalUrl) URL.revokeObjectURL(resultOriginalUrl);
    resultOriginalUrl = null;
}

function displayImageResult(result) {
    resultOriginalUrl = result.originalUrl || null;
    const stage = document.createElement('div');
    stage.className = 'image-stage checkerboard';
    stage.tabIndex = 0;
    const image = document.createElement('img');
    image.src = result.output_file;
    image.alt = t('viewer.image');
    stage.append(image);
    const toolbar = document.createElement('div');
    toolbar.className = 'image-toolbar mb-3';
    const actual = imageToolButton('image.actualSize', () => toggleImageActualSize(stage, actual));
    actual.setAttribute('aria-pressed', 'false');
    if (result.originalUrl) {
        const original = imageToolButton('upscale.original', () => selectVersion(true));
        const output = imageToolButton('upscale.result', () => selectVersion(false));
        function selectVersion(showOriginal) {
            image.src = showOriginal ? result.originalUrl : result.output_file;
            original.setAttribute('aria-pressed', String(showOriginal));
            output.setAttribute('aria-pressed', String(!showOriginal));
            original.classList.toggle('active', showOriginal);
            output.classList.toggle('active', !showOriginal);
        }
        selectVersion(false);
        toolbar.append(original, output);
    }
    toolbar.append(actual);
    const metadata = document.createElement('p');
    metadata.className = 'small text-muted my-3';
    if (result.image_info) {
        metadata.textContent = imageInfoText(result.image_info);
        if (result.input_info) {
            metadata.textContent = `${t('upscale.original')}: ${result.input_info.width} x ${result.input_info.height} px / `
                + `${t('upscale.result')}: ${metadata.textContent} / ${t('upscale.target', {resolution: result.resolution})}`;
        }
    }
    const actions = document.createElement('div');
    actions.className = 'image-toolbar';
    const download = document.createElement('a');
    download.className = 'btn btn-primary';
    download.href = result.output_file;
    download.download = '';
    setI18n(download, 'common.download');
    actions.append(download, imageToolButton('upscale.action', () => loadImageForUpscale({
        original_url: result.output_file, filename: result.output_file.split('/').pop()
    })));
    resultContent.replaceChildren(toolbar, stage, metadata, actions);
    resultCard.scrollIntoView({behavior: 'smooth', block: 'start'});
}

async function updateViewerImageTools(img) {
    const isVideo = img.media_type === 'video';
    viewerImageStage.hidden = isVideo;
    viewerImageTools.hidden = isVideo;
    viewerImageInfo.hidden = isVideo;
    viewerUpscaleBtn.classList.toggle('d-none', isVideo);
    viewerImageStage.classList.remove('actual-size');
    viewerActualSize.setAttribute('aria-pressed', 'false');
    setI18n(viewerActualSize, 'image.actualSize');
    viewerImageInfo.textContent = '';
    if (isVideo) return;
    try {
        const response = await fetch(`/api/image-info/${encodeURIComponent(img.filename)}`);
        if (!response.ok) throw new Error(t('image.infoFailed'));
        const info = await response.json();
        if (currentViewerImage === img) viewerImageInfo.textContent = imageInfoText(info);
    } catch (error) {
        if (currentViewerImage === img) viewerImageInfo.textContent = t('image.infoFailed');
    }
}

document.querySelectorAll('input[name="imageBackground"]').forEach(input => {
    input.addEventListener('change', updateImageSettingsSummary);
});
upscaleResolution.addEventListener('change', updateUpscaleAvailability);
viewerBackground.addEventListener('change', () => {
    viewerImageStage.dataset.background = viewerBackground.value;
});
viewerActualSize.addEventListener('click', () => toggleImageActualSize(viewerImageStage, viewerActualSize));
viewerUpscaleBtn.addEventListener('click', () => {
    if (currentViewerImage?.media_type !== 'video' && currentViewerImage) loadImageForUpscale(currentViewerImage);
});

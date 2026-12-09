// Nano Banana 3 배경 옵션과 원본 미리보기.
const imageBackgroundGroup = document.getElementById('imageBackgroundGroup');
const imageSettingsSummary = document.getElementById('imageSettingsSummary');
const viewerImageStage = document.getElementById('viewerImageStage');
const viewerImageTools = document.getElementById('viewerImageTools');
const viewerImageInfo = document.getElementById('viewerImageInfo');
const viewerBackground = document.getElementById('viewerBackground');
const viewerActualSize = document.getElementById('viewerActualSize');

function selectedImageBackground() {
    return document.querySelector('input[name="imageBackground"]:checked').value;
}

function imageInfoText(info) {
    return t('image.info', {...info, alpha: t(info.has_transparency ? 'image.alpha' : 'image.noAlpha')});
}

function updateImageSettingsSummary() {
    const operation = operationType.value;
    if (operation === 'text-to-image' || operation === 'image-to-image') {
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
    const isGeneration = operation === 'text-to-image' || operation === 'image-to-image';
    imageBackgroundGroup.hidden = !isGeneration || imageModel.value !== modelConfig.nano_banana_3_model;
    updateImageSettingsSummary();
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

function displayImageResult(result) {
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
    toolbar.append(actual);
    const metadata = document.createElement('p');
    metadata.className = 'small text-muted my-3';
    if (result.image_info) {
        metadata.textContent = imageInfoText(result.image_info);
    }
    const actions = document.createElement('div');
    actions.className = 'image-toolbar';
    const download = document.createElement('a');
    download.className = 'btn btn-primary';
    download.href = result.output_file;
    download.download = '';
    setI18n(download, 'common.download');
    actions.append(download);
    resultContent.replaceChildren(toolbar, stage, metadata, actions);
    resultCard.scrollIntoView({behavior: 'smooth', block: 'start'});
}

async function updateViewerImageTools(img) {
    const isVideo = img.media_type === 'video';
    viewerImageStage.hidden = isVideo;
    viewerImageTools.hidden = isVideo;
    viewerImageInfo.hidden = isVideo;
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
viewerBackground.addEventListener('change', () => {
    viewerImageStage.dataset.background = viewerBackground.value;
});
viewerActualSize.addEventListener('click', () => toggleImageActualSize(viewerImageStage, viewerActualSize));

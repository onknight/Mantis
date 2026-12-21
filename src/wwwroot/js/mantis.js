// ==========================================================================
// Mantis additions to the SwarmUI page.
// - Hides the Comfy Workflow tab button (the ComfyUI backend still works).
// - Edit tab: loads the miniPaint editor the first time the tab is opened,
//   so it uses no memory until it's needed.
// - "Send to Edit" button on images: opens the picture in the Edit tab.
// ==========================================================================

/** Hides the Comfy Workflow tab button in the top bar. */
function mantisHideComfyWorkflowTab() {
    let button = document.getElementById('maintab_comfyworkflow');
    if (button && button.parentElement) {
        button.parentElement.classList.add('mantis-hidden');
    }
}

/** Loads miniPaint into the Edit tab if it isn't loaded yet. Calls 'onReady' with the editor's window once it's ready. */
function mantisEnsureEditor(onReady = null) {
    let frame = document.getElementById('mantis_editor_frame');
    if (!frame) {
        return;
    }
    let isReady = () => {
        let w = frame.contentWindow;
        return w && w.FileOpen && w.Layers && w.AppConfig;
    };
    if (!frame.src || frame.src == 'about:blank') {
        frame.src = frame.dataset.src;
    }
    if (!onReady) {
        return;
    }
    let tries = 0;
    let wait = () => {
        if (isReady()) {
            onReady(frame.contentWindow);
        }
        else if (tries++ < 100) {
            setTimeout(wait, 100);
        }
        else {
            showError('The Mantis editor did not finish loading. Try opening the Edit tab again.');
        }
    };
    wait();
}

/** Switches to the Edit tab. */
function mantisShowEditTab() {
    let tabButton = document.getElementById('mantisedittabbutton');
    if (tabButton) {
        tabButton.click();
    }
}

/** Opens an image (by its page address) in the Edit tab, replacing what's there. */
function mantisSendToEdit(src) {
    if (!src) {
        return;
    }
    let url = src.startsWith('data:') ? src : new URL(src, window.location.href).href;
    mantisShowEditTab();
    mantisEnsureEditor((editor) => {
        let layers = editor.AppConfig.layers || [];
        let hasWork = layers.length > 1 || (layers.length == 1 && layers[0].type != null);
        if (hasWork && !confirm('Replace what is in the Edit tab with this picture?\n(Anything not saved will be lost.)')) {
            return;
        }
        editor.Layers.reset_layers(false).then(() => {
            editor.FileOpen.file_open_url_handler({ url: url });
        });
    });
}


// ---------------- Finished tab ----------------

/** Folder (inside your output folder) where finished pictures are saved. */
const mantisFinishedFolder = 'finished';

/** Lists the Finished folder for the gallery. Shows an empty gallery if nothing has been saved yet. */
function mantisListFinished(path, isRefresh, callback, depth, filter = null) {
    let fullPath = path ? `${mantisFinishedFolder}/${path}` : mantisFinishedFolder;
    let prefix = `${fullPath}/`;
    genericRequest('ListImages', { 'path': fullPath, 'depth': depth, 'sortBy': 'Date', 'sortReverse': false, 'filter': filter }, data => {
        let folders = (data.folders || []).sort((a, b) => b.toLowerCase().localeCompare(a.toLowerCase()));
        let mapped = (data.files || []).map(f => {
            let fullSrc = `${prefix}${f.src}`;
            return { 'name': `${path ? path + '/' : ''}${f.src}`, 'data': { 'src': `${getImageOutPrefix()}/${fullSrc}`, 'fullsrc': fullSrc, 'name': f.src, 'metadata': interpretMetadata(f.metadata) } };
        });
        callback(folders, mapped);
    }, 0, () => callback([], []));
}

/** Opens a finished picture big when you click it. */
function mantisSelectFinished(image, div) {
    imageFullView.showImage(image.data.src, image.data.metadata);
}

let mantisFinishedBrowser = new GenPageBrowserClass('mantis_finished_browser', mantisListFinished, 'mantisfinishedbrowser', 'Big Thumbnails', describeOutputFile, mantisSelectFinished, '', 3);

/** Shows or refreshes the Finished gallery. */
function mantisRefreshFinished() {
    if (!mantisFinishedBrowser.everLoaded) {
        mantisFinishedBrowser.navigate('');
    }
    else {
        mantisFinishedBrowser.lightRefresh();
    }
}

/** Saves what's in the Edit tab (all layers flattened) into the Finished folder. */
function mantisSaveToFinished() {
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (!editor || !editor.Layers || !editor.AppConfig) {
        showError('Open a picture in the Edit tab first.');
        return;
    }
    let config = editor.AppConfig;
    let hasImage = (config.layers || []).some(l => l.type != null);
    if (!hasImage) {
        showError('There is nothing in the editor to save yet.');
        return;
    }
    let canvas = editor.document.createElement('canvas');
    canvas.width = config.WIDTH;
    canvas.height = config.HEIGHT;
    let ctx = canvas.getContext('2d');
    editor.Layers.convert_layers_to_canvas(ctx, null, false);
    let dataUrl = canvas.toDataURL('image/png');
    let now = new Date();
    let pad = (n) => `${n}`.padStart(2, '0');
    let day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    let button = document.getElementById('mantis_save_finished_button');
    if (button) {
        button.disabled = true;
        button.innerText = 'Saving...';
    }
    let done = () => {
        if (button) {
            button.disabled = false;
            button.innerText = 'Save to Finished';
        }
    };
    genericRequest('AddImageToHistory', {
        'image': dataUrl,
        'Image Format': 'PNG',
        'Override Outpath Format': `${mantisFinishedFolder}/${day}/${time}-mantis`
    }, res => {
        done();
        if (button) {
            let rect = button.getBoundingClientRect();
            doNoticePopover('Saved to Finished!', 'notice-pop-green', rect.left, rect.bottom + 10);
        }
        mantisRefreshFinished();
    }, 0, (e) => {
        done();
        showError(`Could not save to Finished: ${e}`);
    });
}

/** Closes whatever is in the editor, leaving a blank canvas. */
function mantisClosePicture() {
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (!editor || !editor.Layers || !editor.AppConfig) {
        return;
    }
    if (!confirm('Close this picture? Anything not saved to Finished will be lost.')) {
        return;
    }
    editor.Layers.reset_layers(true);
}

// ---------------- Civitai browser ----------------

/** The models currently shown, by Civitai model id. */
let mantisCivitaiModels = {};
/** Address of the next page of results, if there is one. */
let mantisCivitaiNextPage = null;
/** Counts searches, so an old slow answer can't overwrite a newer one. */
let mantisCivitaiSearchId = 0;

/** Builds the Civitai search address from the pull-downs and search box. */
function mantisCivitaiBuildUrl() {
    let params = new URLSearchParams();
    params.set('limit', '24');
    params.set('types', getRequiredElementById('mantis_civitai_type').value);
    params.set('sort', getRequiredElementById('mantis_civitai_sort').value);
    let base = getRequiredElementById('mantis_civitai_base').value;
    if (base) {
        params.set('baseModels', base);
    }
    let query = getRequiredElementById('mantis_civitai_search').value.trim();
    if (query) {
        params.set('query', query);
    }
    return `https://civitai.red/api/v1/models?${params.toString()}`;
}

/** Runs a fresh search. */
function mantisCivitaiSearch() {
    getRequiredElementById('mantis_civitai_grid').innerHTML = '';
    mantisCivitaiModels = {};
    mantisCivitaiLoad(mantisCivitaiBuildUrl());
}

/** Loads the next page of results. */
function mantisCivitaiMore() {
    if (mantisCivitaiNextPage) {
        mantisCivitaiLoad(mantisCivitaiNextPage);
    }
}

/** Fetches one page of results through Mantis (which talks to Civitai for us) and adds the cards. */
function mantisCivitaiLoad(url) {
    let searchId = ++mantisCivitaiSearchId;
    let status = getRequiredElementById('mantis_civitai_status');
    let more = getRequiredElementById('mantis_civitai_more');
    status.innerText = 'Searching Civitai...';
    more.style.display = 'none';
    genericRequest('ForwardMetadataRequest', { 'url': url }, data => {
        if (searchId != mantisCivitaiSearchId) {
            return;
        }
        let response = data.response || {};
        let items = response.items || [];
        let grid = getRequiredElementById('mantis_civitai_grid');
        for (let model of items) {
            if (!model.modelVersions || mantisCivitaiModels[model.id]) {
                continue;
            }
            model.modelVersions = model.modelVersions.filter(v => mantisCivitaiIsDownloadable(v));
            if (model.modelVersions.length == 0) {
                continue;
            }
            if (!getRequiredElementById('mantis_civitai_show_paid').checked) {
                model.modelVersions = model.modelVersions.filter(v => mantisCivitaiIsFree(v));
                if (model.modelVersions.length == 0 || (model.availability && model.availability != 'Public')) {
                    continue;
                }
            }
            mantisCivitaiModels[model.id] = model;
            grid.appendChild(mantisCivitaiCard(model));
        }
        mantisCivitaiNextPage = response.metadata ? response.metadata.nextPage : null;
        more.style.display = mantisCivitaiNextPage ? '' : 'none';
        status.innerText = grid.children.length == 0 ? (mantisCivitaiNextPage ? 'Only paid models on this page. Try Load More or other filters.' : 'Nothing found. Try other filters.') : '';
    }, 0, e => {
        if (searchId != mantisCivitaiSearchId) {
            return;
        }
        status.innerText = `Could not reach Civitai: ${e}`;
    });
}

/** True if a model version has a real model file to download (website-only services like Seedance or Kling have none). */
function mantisCivitaiIsDownloadable(version) {
    return (version.files || []).some(f => f.type != 'VAE' && f.type != 'Text Encoder' && f.downloadUrl
        && /\.(safetensors|sft|gguf)$/i.test(f.name || ''));
}

/** True if a model version is free to download now (not paid early access). */
function mantisCivitaiIsFree(version) {
    if (version.availability && version.availability != 'Public') {
        return false;
    }
    let ends = version.earlyAccessEndsAt || version.earlyAccessDeadline;
    if (ends && new Date(ends) > new Date()) {
        return false;
    }
    if (version.earlyAccessConfig && version.earlyAccessConfig.chargeForDownload) {
        let until = version.earlyAccessConfig.timeframeEndsAt || ends;
        if (!until || new Date(until) > new Date()) {
            return false;
        }
    }
    return true;
}

/** Picks the card picture for a version: a still image if there is one, else a video. Returns {url, isVideo} or null. */
function mantisCivitaiPicture(version) {
    let media = version.images || [];
    let still = media.find(i => i.type == 'image' || !i.type);
    if (still) {
        return { url: still.url, isVideo: false };
    }
    let video = media.find(i => i.type == 'video');
    if (video) {
        return { url: video.url, isVideo: true };
    }
    return null;
}

/** Card picture for a model: the chosen version first, then any other version. */
function mantisCivitaiModelPicture(model, version) {
    let pic = mantisCivitaiPicture(version);
    if (pic) {
        return pic;
    }
    for (let v of model.modelVersions) {
        pic = mantisCivitaiPicture(v);
        if (pic) {
            return pic;
        }
    }
    return null;
}

/** HTML for a card picture. */
function mantisCivitaiPictureHtml(pic) {
    if (!pic) {
        return '<span>No picture</span>';
    }
    if (pic.isVideo) {
        return `<video src="${escapeHtmlNoBr(pic.url)}" muted loop autoplay playsinline></video>`;
    }
    return `<img loading="lazy" src="${escapeHtmlNoBr(pic.url)}" alt="">`;
}

/** Makes one model card: picture, name, maker, version pick, and a Download button. */
function mantisCivitaiCard(model) {
    let card = createDiv(null, 'mantis-civitai-card');
    let firstVersion = model.modelVersions[0];
    let downloads = model.stats && model.stats.downloadCount ? model.stats.downloadCount.toLocaleString() : '0';
    let versionOptions = model.modelVersions.map(v => `<option value="${v.id}">${escapeHtml(v.name)} (${escapeHtml(v.baseModel || '?')})${mantisCivitaiIsFree(v) ? '' : ' - PAID'}</option>`).join('');
    card.innerHTML = `
        <div class="mantis-civitai-picture"></div>
        <div class="mantis-civitai-info">
            <div class="mantis-civitai-name" title="${escapeHtmlNoBr(model.name)}">${escapeHtml(model.name)}</div>
            <div class="mantis-civitai-meta">${escapeHtml(model.creator ? model.creator.username : '')} &middot; ${downloads} downloads</div>
            <select class="mantis-civitai-version">${versionOptions}</select>
            <div class="mantis-civitai-actions">
                <button class="basic-button mantis-civitai-download">Download</button>
                <a class="mantis-civitai-link" href="https://civitai.red/models/${model.id}" target="_blank" rel="noreferrer noopener">View on Civitai</a>
            </div>
        </div>`;
    let pictureBox = card.querySelector('.mantis-civitai-picture');
    let select = card.querySelector('.mantis-civitai-version');
    let showVersion = () => {
        let version = model.modelVersions.find(v => `${v.id}` == select.value) || firstVersion;
        let paid = !mantisCivitaiIsFree(version);
        pictureBox.innerHTML = mantisCivitaiPictureHtml(mantisCivitaiModelPicture(model, version)) + (paid ? '<span class="mantis-civitai-paid-badge">PAID</span>' : '');
        card.classList.toggle('mantis-civitai-card-paid', paid);
    };
    showVersion();
    select.addEventListener('change', showVersion);
    card.querySelector('.mantis-civitai-download').addEventListener('click', (e) => {
        mantisCivitaiDownload(model, select.value, e.target);
    });
    return card;
}

/** Downloads the chosen version into the right model folder, with its picture and details. */
function mantisCivitaiDownload(model, versionId, button) {
    button.disabled = true;
    button.innerText = 'Getting details...';
    modelDownloader.getCivitaiMetadata(`${model.id}`, `${versionId}`, (rawData, rawVersion, metadata, modelType, downloadUrl, img, imgs, errMsg) => {
        button.disabled = false;
        button.innerText = 'Download';
        if (!rawData || errMsg) {
            showError(errMsg || 'Could not get the details for that model from Civitai.');
            return;
        }
        if (!modelType) {
            showError(`Mantis doesn't know where to put this kind of model (${rawData.type}).`);
            return;
        }
        let name = `${rawData.name}_${rawVersion.name}`.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
        let fakeDownloader = { activeZone: getRequiredElementById('mantis_civitai_downloads') };
        let download = new ActiveModelDownload(fakeDownloader, name, downloadUrl, img, modelType, JSON.stringify(metadata));
        download.download();
    }, model.name, true, null, model);
}

// ---------------- Restart ----------------

/** Restarts Mantis, then reloads this page once it's back up. */
function mantisRestartServer() {
    if (!confirm('Restart Mantis now? Anything generating will be stopped.')) {
        return;
    }
    genericRequest('RestartServer', {}, data => {
        let area = document.getElementById('shutdown_notice_area');
        if (area) {
            area.innerText = ' Restarting... this page will reload by itself.';
        }
        let tries = 0;
        let check = () => {
            tries++;
            fetch('API/GetNewSession', { method: 'POST', body: '{}' }).then(r => {
                if (r.ok) {
                    location.reload();
                }
                else if (tries < 60) {
                    setTimeout(check, 2000);
                }
            }).catch(() => {
                if (tries < 60) {
                    setTimeout(check, 2000);
                }
            });
        };
        setTimeout(check, 6000);
    });
}

// ---------------- Splash screen ----------------

/** Fades the splash out once the page has loaded (shown for at least 1.5 seconds). */
function mantisHideSplash() {
    let splash = document.getElementById('mantis_splash');
    if (!splash) {
        return;
    }
    let shownFor = performance.now();
    let wait = Math.max(0, 1500 - shownFor);
    setTimeout(() => {
        splash.classList.add('mantis-splash-hide');
        setTimeout(() => splash.remove(), 700);
    }, wait);
}
window.addEventListener('load', mantisHideSplash);
setTimeout(mantisHideSplash, 10000); // never stay stuck on the splash

document.addEventListener('DOMContentLoaded', () => {
    mantisHideComfyWorkflowTab();
    let tabButton = document.getElementById('mantisedittabbutton');
    if (tabButton) {
        tabButton.addEventListener('shown.bs.tab', () => mantisEnsureEditor());
    }
    let civitaiButton = document.getElementById('mantiscivitaitabbutton');
    if (civitaiButton) {
        civitaiButton.addEventListener('shown.bs.tab', () => {
            if (getRequiredElementById('mantis_civitai_grid').children.length == 0) {
                mantisCivitaiSearch();
            }
        });
    }
    let civitaiSearchBox = document.getElementById('mantis_civitai_search');
    if (civitaiSearchBox) {
        civitaiSearchBox.addEventListener('keydown', (e) => {
            if (e.key == 'Enter') {
                mantisCivitaiSearch();
            }
        });
    }
    for (let id of ['mantis_civitai_type', 'mantis_civitai_base', 'mantis_civitai_sort']) {
        let elem = document.getElementById(id);
        if (elem) {
            let saved = localStorage.getItem(`mantis_${id}`);
            if (saved != null && [...elem.options].some(o => o.value == saved)) {
                elem.value = saved;
            }
            elem.addEventListener('change', () => {
                localStorage.setItem(`mantis_${id}`, elem.value);
                mantisCivitaiSearch();
            });
        }
    }
    let showPaid = document.getElementById('mantis_civitai_show_paid');
    if (showPaid) {
        showPaid.checked = localStorage.getItem('mantis_civitai_show_paid') == 'true';
        showPaid.addEventListener('change', () => {
            localStorage.setItem('mantis_civitai_show_paid', `${showPaid.checked}`);
            mantisCivitaiSearch();
        });
    }
    let finishedButton = document.getElementById('mantisfinishedtabbutton');
    if (finishedButton) {
        finishedButton.addEventListener('shown.bs.tab', () => mantisRefreshFinished());
    }
});

registerMediaButton('Send to Edit', (src) => mantisSendToEdit(src), 'Opens this picture in the Mantis Edit tab', ['image'], true, true);

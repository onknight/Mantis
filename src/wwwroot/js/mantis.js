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
        button.parentElement.style.display = 'none';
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

document.addEventListener('DOMContentLoaded', () => {
    mantisHideComfyWorkflowTab();
    let tabButton = document.getElementById('mantisedittabbutton');
    if (tabButton) {
        tabButton.addEventListener('shown.bs.tab', () => mantisEnsureEditor());
    }
    let finishedButton = document.getElementById('mantisfinishedtabbutton');
    if (finishedButton) {
        finishedButton.addEventListener('shown.bs.tab', () => mantisRefreshFinished());
    }
});

registerMediaButton('Send to Edit', (src) => mantisSendToEdit(src), 'Opens this picture in the Mantis Edit tab', ['image'], true, true);

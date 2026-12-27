/** Translates a piece of Mantis text into the chosen language, if a translation exists. */
function mantisT(text) {
    return typeof translate == 'function' ? translate(text) : text;
}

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
            showError(mantisT('The Mantis editor did not finish loading. Try opening the Edit tab again.'));
        }
    };
    wait();
}

// ---------------- Editor right-click Copy / Paste ----------------

/** Turns an editor canvas into a PNG blob. */
function mantisCanvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) {
                resolve(blob);
            }
            else {
                reject('Could not make a picture to copy.');
            }
        }, 'image/png');
    });
}

/** Copies the current layer (or the whole flattened picture) to the clipboard. */
async function mantisEditorCopy(editor, wholePicture) {
    try {
        let canvas;
        if (wholePicture) {
            canvas = editor.document.createElement('canvas');
            canvas.width = editor.AppConfig.WIDTH;
            canvas.height = editor.AppConfig.HEIGHT;
            editor.Layers.convert_layers_to_canvas(canvas.getContext('2d'), null, false);
        }
        else {
            let layer = editor.AppConfig.layer;
            if (!layer || layer.type == null) {
                showError(mantisT('This layer is empty, so there is nothing to copy.'));
                return;
            }
            canvas = editor.Layers.convert_layer_to_canvas(null);
        }
        let blob = await mantisCanvasToBlob(canvas);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        let frameRect = getRequiredElementById('mantis_editor_frame').getBoundingClientRect();
        doNoticePopover(wholePicture ? 'Picture copied' : 'Layer copied', 'notice-pop-green', frameRect.left + frameRect.width / 2, frameRect.top + 60);
    }
    catch (e) {
        showError(`Could not copy: ${e}`);
    }
}

/** Pastes a picture from the clipboard into the editor as a new layer. */
async function mantisEditorPaste(editor) {
    try {
        let items = await navigator.clipboard.read();
        for (let item of items) {
            for (let type of item.types) {
                if (type.startsWith('image/')) {
                    let blob = await item.getType(type);
                    mantisFloatImage(editor, URL.createObjectURL(blob));
                    return;
                }
            }
        }
        showError(mantisT('There is no picture on the clipboard to paste.'));
    }
    catch (e) {
        showError(`Could not paste. If Firefox shows a small "Paste" button, click it. (${e})`);
    }
}

/** Turns a mouse position inside the editor into a position on the picture. */
function mantisEditorWorldPos(editor, clientX, clientY) {
    let canvas = editor.document.getElementById('canvas_minipaint');
    let rect = canvas.getBoundingClientRect();
    return editor.Layers.get_world_coords(clientX - rect.left, clientY - rect.top);
}

/** Adds a picture as a new layer that follows the mouse until you click to drop it (like Paint Shop Pro's "Paste as New Selection"). */
function mantisFloatImage(editor, url) {
    let config = editor.AppConfig;
    let oldIds = new Set((config.layers || []).map(l => l.id));
    editor.FileOpen.file_open_url_handler({ url: url });
    let tries = 0;
    let waitForLayer = () => {
        let layer = (config.layers || []).find(l => !oldIds.has(l.id) && l.type == 'image');
        if (layer) {
            mantisStartFloating(editor, layer);
        }
        else if (tries++ < 50) {
            setTimeout(waitForLayer, 100);
        }
    };
    waitForLayer();
}

/** Makes a layer follow the mouse; a click drops it, Escape drops it where it is. */
function mantisStartFloating(editor, layer) {
    let doc = editor.document;
    let config = editor.AppConfig;
    let place = (pos) => {
        layer.x = Math.round(pos.x - layer.width / 2);
        layer.y = Math.round(pos.y - layer.height / 2);
        config.need_render = true;
    };
    place({ x: config.WIDTH / 2, y: config.HEIGHT / 2 });
    let hint = doc.createElement('div');
    hint.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:100000;background:#121B22;border:1px solid #00E676;color:#E6F1F5;border-radius:8px;padding:6px 14px;font:14px sans-serif;pointer-events:none;';
    hint.innerText = mantisT('Move the mouse to place it, then click to drop it. (Esc drops it where it is.)');
    doc.body.appendChild(hint);
    let onMove = (e) => {
        place(mantisEditorWorldPos(editor, e.clientX, e.clientY));
    };
    let finish = () => {
        doc.removeEventListener('mousemove', onMove, true);
        doc.removeEventListener('mousedown', onDown, true);
        doc.removeEventListener('keydown', onKey, true);
        hint.remove();
        config.need_render = true;
    };
    let onDown = (e) => {
        if (e.button != 0) {
            return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        place(mantisEditorWorldPos(editor, e.clientX, e.clientY));
        finish();
    };
    let onKey = (e) => {
        if (e.key == 'Escape') {
            e.preventDefault();
            finish();
        }
    };
    doc.addEventListener('mousemove', onMove, true);
    doc.addEventListener('mousedown', onDown, true);
    doc.addEventListener('keydown', onKey, true);
}

/** Lets you pick a picture file and drops it in as a floating new layer. */
function mantisEditorOpenAsSelection(editor) {
    let input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => {
        if (input.files && input.files[0]) {
            mantisFloatImage(editor, URL.createObjectURL(input.files[0]));
        }
    });
    input.click();
}

/** Closes the editor's right-click menu, if it is open. */
function mantisCloseEditorMenu(editor) {
    let old = editor.document.getElementById('mantis_editor_menu');
    if (old) {
        old.remove();
    }
}

/** Shows the right-click menu inside the editor. */
function mantisShowEditorMenu(editor, x, y) {
    mantisCloseEditorMenu(editor);
    let doc = editor.document;
    let menu = doc.createElement('div');
    menu.id = 'mantis_editor_menu';
    menu.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:100000;background:#121B22;border:1px solid #00E676;border-radius:8px;padding:4px 0;min-width:190px;box-shadow:0 6px 20px rgba(0,0,0,0.6);font:15px sans-serif;`;
    let entries = [
        [mantisT('Copy layer'), () => mantisEditorCopy(editor, false)],
        [mantisT('Copy whole picture'), () => mantisEditorCopy(editor, true)],
        [mantisT('Paste as new selection'), () => mantisEditorPaste(editor)],
        [mantisT('Open file as new selection...'), () => mantisEditorOpenAsSelection(editor)]
    ];
    for (let [label, action] of entries) {
        let item = doc.createElement('div');
        item.innerText = label;
        item.style.cssText = 'padding:7px 14px;color:#E6F1F5;cursor:pointer;';
        item.addEventListener('mouseenter', () => {
            item.style.background = '#1E2D38';
            item.style.color = '#00E676';
        });
        item.addEventListener('mouseleave', () => {
            item.style.background = '';
            item.style.color = '#E6F1F5';
        });
        item.addEventListener('mousedown', (e) => {
            e.stopPropagation();
        });
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            mantisCloseEditorMenu(editor);
            action();
        });
        menu.appendChild(item);
    }
    doc.body.appendChild(menu);
    let rect = menu.getBoundingClientRect();
    if (rect.right > editor.innerWidth) {
        menu.style.left = `${Math.max(0, x - rect.width)}px`;
    }
    if (rect.bottom > editor.innerHeight) {
        menu.style.top = `${Math.max(0, y - rect.height)}px`;
    }
}

/** Adds the right-click menu and a working Ctrl+C to the editor (once). */
function mantisInstallEditorExtras(editor) {
    if (editor.mantisExtrasInstalled) {
        return;
    }
    editor.mantisExtrasInstalled = true;
    let doc = editor.document;
    doc.addEventListener('contextmenu', (e) => {
        if (!e.target.closest || !e.target.closest('#canvas_wrapper')) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        mantisShowEditorMenu(editor, e.clientX, e.clientY);
    }, true);
    doc.addEventListener('mousedown', (e) => {
        if (!e.target.closest || !e.target.closest('#mantis_editor_menu')) {
            mantisCloseEditorMenu(editor);
        }
    }, true);
    doc.addEventListener('paste', (e) => {
        let tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (tag == 'input' || tag == 'textarea' || !e.clipboardData) {
            return;
        }
        for (let item of e.clipboardData.items) {
            if (item.type.startsWith('image/')) {
                e.preventDefault();
                e.stopImmediatePropagation();
                mantisFloatImage(editor, URL.createObjectURL(item.getAsFile()));
                return;
            }
        }
    }, true);
    doc.addEventListener('keydown', (e) => {
        if (e.key == 'Escape') {
            mantisCloseEditorMenu(editor);
            return;
        }
        let tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (tag == 'input' || tag == 'textarea' || tag == 'select' || (e.target && e.target.isContentEditable)) {
            return;
        }
        // miniPaint's own Ctrl+C fails in Firefox, so Mantis handles it instead.
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'c' && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            mantisEditorCopy(editor, false);
        }
    }, true);
}

/** Watches the editor frame and adds the Mantis extras whenever it (re)loads. */
function mantisWatchEditorFrame() {
    let frame = document.getElementById('mantis_editor_frame');
    if (!frame) {
        return;
    }
    let tryInstall = (tries) => {
        let editor = frame.contentWindow;
        if (editor && editor.FileOpen && editor.Layers && editor.AppConfig && editor.document.body) {
            mantisInstallEditorExtras(editor);
        }
        else if (tries < 100) {
            setTimeout(() => tryInstall(tries + 1), 150);
        }
    };
    frame.addEventListener('load', () => tryInstall(0));
    tryInstall(0);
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
    mantisCloseCompare();
    mantisEnsureEditor((editor) => {
        let layers = editor.AppConfig.layers || [];
        let hasWork = layers.length > 1 || (layers.length == 1 && layers[0].type != null);
        if (hasWork && !confirm(mantisT('Replace what is in the Edit tab with this picture?\n(Anything not saved will be lost.)'))) {
            return;
        }
        editor.Layers.reset_layers(false).then(() => {
            editor.FileOpen.file_open_url_handler({ url: url });
            mantisEditOriginalUrl = url;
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
            return { 'name': `${path ? path + '/' : ''}${f.src}`, 'data': { 'src': `${getImageOutPrefix()}/${fullSrc}`, 'fullsrc': fullSrc, 'name': mantisNoExt(f.src.split('/').pop()), 'metadata': interpretMetadata(f.metadata) } };
        });
        callback(folders, mapped);
    }, 0, () => callback([], []));
}

/** Opens a finished picture big when you click it. */
function mantisSelectFinished(image, div) {
    mantisFreeFullViewModal();
    imageFullView.showImage(image.data.src, image.data.metadata);
}

/** The big picture viewer lives inside the Generate tab, so it can't show on other tabs. Moves it to the page itself so it works everywhere. */
function mantisFreeFullViewModal() {
    let modal = document.getElementById('image_fullview_modal');
    if (modal && modal.parentElement != document.body) {
        document.body.appendChild(modal);
    }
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

// ---------------- Before / After ----------------

/** Address of the picture that was sent to the Edit tab, for Before / After. */
let mantisEditOriginalUrl = null;

/** Flattens everything in the editor into one picture (a data URL), or null if the editor is empty. */
function mantisFlattenEditor() {
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (!editor || !editor.Layers || !editor.AppConfig) {
        return null;
    }
    let config = editor.AppConfig;
    if (!(config.layers || []).some(l => l.type != null)) {
        return null;
    }
    let canvas = editor.document.createElement('canvas');
    canvas.width = config.WIDTH;
    canvas.height = config.HEIGHT;
    editor.Layers.convert_layers_to_canvas(canvas.getContext('2d'), null, false);
    return canvas.toDataURL('image/png');
}

/** Hides the Before / After view. */
function mantisCloseCompare() {
    let box = document.getElementById('mantis_compare');
    if (box) {
        box.style.display = 'none';
        box.innerHTML = '';
    }
    let button = document.getElementById('mantis_compare_button');
    if (button) {
        button.innerText = mantisT('Before / After');
    }
}

/** Shows or hides a slider that wipes between the original picture and your edit. */
function mantisToggleCompare() {
    let box = getRequiredElementById('mantis_compare');
    if (box.style.display != 'none') {
        mantisCloseCompare();
        return;
    }
    if (!mantisEditOriginalUrl) {
        showError(mantisT('Use "Send to Edit" on a picture first, so there is an original to compare with.'));
        return;
    }
    let after = mantisFlattenEditor();
    if (!after) {
        showError(mantisT('There is nothing in the editor to compare yet.'));
        return;
    }
    box.innerHTML = `
        <div class="mantis-compare-stage">
            <div class="mantis-compare-frame">
                <img class="mantis-compare-after" src="${after}" alt="After" draggable="false">
                <img class="mantis-compare-before" src="${escapeHtmlNoBr(mantisEditOriginalUrl)}" alt="Before" draggable="false">
                <div class="mantis-compare-line"><div class="mantis-compare-knob">&#x21C6;</div></div>
                <span class="mantis-compare-label mantis-compare-label-before">BEFORE</span>
                <span class="mantis-compare-label mantis-compare-label-after">AFTER</span>
            </div>
        </div>
        <div class="mantis-compare-hint">${mantisT('Drag across the picture to compare. Click "Back to Editing" when you\'re done.')}</div>`;
    box.style.display = '';
    getRequiredElementById('mantis_compare_button').innerText = mantisT('Back to Editing');
    let frame = box.querySelector('.mantis-compare-frame');
    let before = box.querySelector('.mantis-compare-before');
    let line = box.querySelector('.mantis-compare-line');
    let setSplit = (percent) => {
        percent = Math.max(0, Math.min(100, percent));
        before.style.clipPath = `inset(0 ${100 - percent}% 0 0)`;
        line.style.left = `${percent}%`;
    };
    setSplit(50);
    let dragging = false;
    let moveTo = (e) => {
        let rect = frame.getBoundingClientRect();
        setSplit((e.clientX - rect.left) / rect.width * 100);
    };
    frame.addEventListener('pointerdown', (e) => {
        dragging = true;
        frame.setPointerCapture(e.pointerId);
        moveTo(e);
    });
    frame.addEventListener('pointermove', (e) => {
        if (dragging) {
            moveTo(e);
        }
    });
    frame.addEventListener('pointerup', () => dragging = false);
    frame.addEventListener('pointercancel', () => dragging = false);
}

// ---------------- Auto-sign ----------------

/** The loaded signature picture, or null if none is set. */
let mantisSignatureImage = null;

/** Loads the saved signature and auto-sign setting. */
function mantisLoadSignature() {
    let data = null;
    let on = false;
    try {
        data = localStorage.getItem('mantis_signature');
        on = localStorage.getItem('mantis_autosign_on') == 'true';
    }
    catch (e) {
        // No saved signature.
    }
    getRequiredElementById('mantis_autosign_on').checked = on;
    let preview = getRequiredElementById('mantis_signature_preview');
    if (!data) {
        mantisSignatureImage = null;
        preview.style.display = 'none';
        return;
    }
    let img = new Image();
    img.onload = () => {
        mantisSignatureImage = mantisTrimSignature(img);
    };
    img.src = data;
    mantisSignatureImage = img;
    preview.src = data;
    preview.style.display = '';
}

/** Cuts away the see-through border around a signature, so it sits right in the corner. */
function mantisTrimSignature(img) {
    let canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    let ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    let pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width;
    let top = canvas.height;
    let right = -1;
    let bottom = -1;
    for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
            if (pixels[(y * canvas.width + x) * 4 + 3] > 8) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
            }
        }
    }
    if (right < 0) {
        return img;
    }
    let trimmed = document.createElement('canvas');
    trimmed.width = right - left + 1;
    trimmed.height = bottom - top + 1;
    trimmed.getContext('2d').drawImage(canvas, left, top, trimmed.width, trimmed.height, 0, 0, trimmed.width, trimmed.height);
    return trimmed;
}

/** Saves the auto-sign on/off choice. */
function mantisSaveSignatureSettings() {
    try {
        localStorage.setItem('mantis_autosign_on', `${getRequiredElementById('mantis_autosign_on').checked}`);
    }
    catch (e) {
        // Just won't be remembered.
    }
}

/** Lets you pick your signature picture, and remembers it. */
function mantisChooseSignature() {
    let input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => {
        let file = input.files && input.files[0];
        if (!file) {
            return;
        }
        let reader = new FileReader();
        reader.onload = () => {
            mantisConfirmSignature(reader.result, () => {
                try {
                    localStorage.setItem('mantis_signature', reader.result);
                }
                catch (e) {
                    showError(mantisT('That signature picture is too big to remember. Try a smaller PNG.'));
                    return;
                }
                mantisLoadSignature();
                if (!getRequiredElementById('mantis_autosign_on').checked) {
                    doNoticePopover(mantisT('Signature saved. Tick Auto-sign to have it added for you.'), 'notice-pop-green');
                    return;
                }
                // Auto-sign is on, so put it on the picture straight away.
                let img = new Image();
                img.onload = () => {
                    if (mantisPlaceSignatureInEditor(mantisTrimSignature(img))) {
                        doNoticePopover(mantisT('Signature added to the picture. Drag it with the Move tool if you want it somewhere else.'), 'notice-pop-green');
                    }
                    else {
                        doNoticePopover(mantisT('Signature set. It will be added when you Save to Finished.'), 'notice-pop-green');
                    }
                };
                img.src = reader.result;
            });
        };
        reader.readAsDataURL(file);
    });
    input.click();
}

/** Shows the signature you picked and asks if it's the right one. Calls onYes if you say yes. */
function mantisConfirmSignature(dataUrl, onYes) {
    let back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;';
    let box = document.createElement('div');
    box.style.cssText = 'background:#121B22;border:1px solid #00E676;border-radius:10px;padding:18px 22px;color:#E6F1F5;text-align:center;max-width:520px;';
    let title = document.createElement('div');
    title.style.cssText = 'font-size:18px;margin-bottom:12px;';
    title.innerText = mantisT('Use this signature?');
    let pic = document.createElement('img');
    pic.src = dataUrl;
    pic.style.cssText = 'max-width:460px;max-height:200px;display:block;margin:0 auto 16px;background:repeating-conic-gradient(#888 0% 25%, #bbb 0% 50%) 50% / 16px 16px;';
    let yes = document.createElement('button');
    yes.className = 'basic-button';
    yes.innerText = mantisT('Yes');
    yes.style.marginRight = '12px';
    let no = document.createElement('button');
    no.className = 'basic-button';
    no.innerText = mantisT('No');
    let close = () => {
        document.removeEventListener('keydown', onKey, true);
        back.remove();
    };
    let onKey = (e) => {
        if (e.key == 'Enter') {
            e.preventDefault();
            close();
            onYes();
        }
        else if (e.key == 'Escape') {
            e.preventDefault();
            close();
        }
    };
    yes.addEventListener('click', () => {
        close();
        onYes();
    });
    no.addEventListener('click', close);
    box.append(title, pic, yes, no);
    back.appendChild(box);
    document.body.appendChild(back);
    document.addEventListener('keydown', onKey, true);
    yes.focus();
}

/** The name given to the signature layer Mantis adds to the editor. */
let mantisSignatureLayerName = 'Signature';

/** Adds the signature to the picture in the Edit tab as its own layer, in the bottom-right corner. Returns false if there's no picture open. */
function mantisPlaceSignatureInEditor(sig) {
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (!editor || !editor.FileOpen || !editor.AppConfig || !sig) {
        return false;
    }
    let config = editor.AppConfig;
    if (!(config.layers || []).some(l => l.type == 'image' && l.name != mantisSignatureLayerName)) {
        return false;
    }
    // Swap out a signature placed earlier, so there's only ever one.
    for (let old of (config.layers || []).filter(l => l.name == mantisSignatureLayerName)) {
        try {
            editor.Layers.delete(old.id);
        }
        catch (e) {
            console.log('Mantis signature: ' + e);
        }
    }
    let naturalWidth = sig.naturalWidth || sig.width;
    let naturalHeight = sig.naturalHeight || sig.height;
    let sigWidth = Math.max(1, Math.min(naturalWidth, Math.round(config.WIDTH * 0.2)));
    let sigHeight = Math.max(1, Math.round(naturalHeight * sigWidth / naturalWidth));
    let margin = Math.round(config.WIDTH * 0.015);
    let sized = document.createElement('canvas');
    sized.width = sigWidth;
    sized.height = sigHeight;
    sized.getContext('2d').drawImage(sig, 0, 0, sigWidth, sigHeight);
    let oldIds = new Set((config.layers || []).map(l => l.id));
    editor.FileOpen.file_open_url_handler({ url: sized.toDataURL('image/png') });
    let tries = 0;
    let waitForLayer = () => {
        let layer = (config.layers || []).find(l => !oldIds.has(l.id) && l.type == 'image');
        if (layer) {
            layer.name = mantisSignatureLayerName;
            layer.x = config.WIDTH - sigWidth - margin;
            layer.y = config.HEIGHT - sigHeight - margin;
            config.need_render = true;
            try {
                editor.Layers.refresh_layers_list && editor.Layers.refresh_layers_list();
            }
            catch (e) {
                // Just a cosmetic refresh.
            }
        }
        else if (tries++ < 50) {
            setTimeout(waitForLayer, 100);
        }
    };
    waitForLayer();
    return true;
}

/** Draws the signature in the bottom-right corner of a finished picture, if auto-sign is on. */
function mantisApplySignature(ctx, width, height) {
    if (!getRequiredElementById('mantis_autosign_on').checked || !mantisSignatureImage) {
        return;
    }
    // Already signed in the editor (it's one of the layers), so don't sign twice.
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (editor && editor.AppConfig && (editor.AppConfig.layers || []).some(l => l.name == mantisSignatureLayerName)) {
        return;
    }
    let sig = mantisSignatureImage;
    let naturalWidth = sig.naturalWidth || sig.width;
    let naturalHeight = sig.naturalHeight || sig.height;
    if (!naturalWidth || (sig.complete === false)) {
        showError(mantisT('Your signature has not loaded yet, so this one was saved without it.'));
        return;
    }
    let sigWidth = Math.min(naturalWidth, Math.round(width * 0.2));
    let sigHeight = Math.round(naturalHeight * sigWidth / naturalWidth);
    let margin = Math.round(width * 0.015);
    ctx.drawImage(sig, width - sigWidth - margin, height - sigHeight - margin, sigWidth, sigHeight);
}

/** Makes a piece name safe to use as a file name: keeps letters, numbers, spaces, dots, dashes and underscores. */
function mantisCleanFileName(name) {
    return name.replace(/\.png$/i, '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').substring(0, 120);
}

/** Saves what's in the Edit tab (all layers flattened) into the Finished folder. */
function mantisSaveToFinished() {
    let frame = document.getElementById('mantis_editor_frame');
    let editor = frame ? frame.contentWindow : null;
    if (!editor || !editor.Layers || !editor.AppConfig) {
        showError(mantisT('Open a picture in the Edit tab first.'));
        return;
    }
    let config = editor.AppConfig;
    let hasImage = (config.layers || []).some(l => l.type != null);
    if (!hasImage) {
        showError(mantisT('There is nothing in the editor to save yet.'));
        return;
    }
    let canvas = editor.document.createElement('canvas');
    canvas.width = config.WIDTH;
    canvas.height = config.HEIGHT;
    let ctx = canvas.getContext('2d');
    editor.Layers.convert_layers_to_canvas(ctx, null, false);
    mantisApplySignature(ctx, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL('image/png');
    let now = new Date();
    let pad = (n) => `${n}`.padStart(2, '0');
    let day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    let defaultName = `${time}-mantis`;
    let chosen = prompt(mantisT('Name this finished piece:'), defaultName);
    if (chosen == null) {
        return;
    }
    let fileName = mantisCleanFileName(chosen) || defaultName;
    let button = document.getElementById('mantis_save_finished_button');
    if (button) {
        button.disabled = true;
        button.innerText = mantisT('Saving...');
    }
    let done = () => {
        if (button) {
            button.disabled = false;
            button.innerText = mantisT('Save to Finished');
        }
    };
    genericRequest('AddImageToHistory', {
        'image': dataUrl,
        'Image Format': 'PNG',
        'Override Outpath Format': `${mantisFinishedFolder}/${day}/${fileName}`
    }, res => {
        done();
        if (button) {
            let rect = button.getBoundingClientRect();
            doNoticePopover(`Saved to Finished as "${fileName}"`, 'notice-pop-green', rect.left, rect.bottom + 10);
        }
        mantisRefreshFinished();
        // Offer to save a copy somewhere else now. If not, the Download button on the picture does it any time later.
        let saved = res && res.images && res.images[0] ? res.images[0].image : null;
        if (saved && confirm(mantisT('Saved to Finished. Would you like to download a copy now?'))) {
            mantisDownloadCopy(saved);
        }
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
    if (!confirm(mantisT('Close this picture? Anything not saved to Finished will be lost.'))) {
        return;
    }
    editor.Layers.reset_layers(true);
    mantisEditOriginalUrl = null;
    mantisCloseCompare();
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
    status.innerText = mantisT('Searching Civitai...');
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
        return `<span>${mantisT('No picture')}</span>`;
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
                <button class="basic-button mantis-civitai-download">${mantisT('Download')}</button>
                <a class="mantis-civitai-link" href="https://civitai.red/models/${model.id}" target="_blank" rel="noreferrer noopener">${mantisT('View on Civitai')}</a>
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
    button.innerText = mantisT('Getting details...');
    modelDownloader.getCivitaiMetadata(`${model.id}`, `${versionId}`, (rawData, rawVersion, metadata, modelType, downloadUrl, img, imgs, errMsg) => {
        button.disabled = false;
        button.innerText = mantisT('Download');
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

// ---------------- Model update checks ----------------

/** Folder (inside each model type's folder) where the one previous version of an updated model is kept. */
const mantisBackupFolder = 'Mantis_Backups';

/** Word added to the end of every backup's name, so it reads as a backup in your model lists. */
const mantisBackupSuffix = '_BACKUP';

/** Backup name for a model, eg 'Folder/model' becomes 'Mantis_Backups/Folder/model_BACKUP'. */
function mantisBackupNameFor(name) {
    return `${mantisBackupFolder}/${name}${mantisBackupSuffix}`;
}

/** Original model name for a backup file name (folder and _BACKUP removed). */
function mantisOriginalNameForBackup(backupFileName) {
    let name = mantisNoExt(backupFileName.substring(mantisBackupFolder.length + 1));
    return name.endsWith(mantisBackupSuffix) ? name.substring(0, name.length - mantisBackupSuffix.length) : name;
}

/** Wraps a Mantis API call as a promise. */
function mantisApi(name, data) {
    return new Promise((resolve, reject) => {
        genericRequest(name, data, resolve, 0, reject);
    });
}

/** Lists all local models of one type (eg 'Stable-Diffusion' or 'LoRA'). */
async function mantisListLocalModels(subtype) {
    let data = await mantisApi('ListModels', { 'path': '', 'depth': 20, 'subtype': subtype, 'allowRemote': false });
    return data.files || [];
}

/** Model name without its file extension, eg 'Folder/model'. */
function mantisNoExt(name) {
    let dot = name.lastIndexOf('.');
    let slash = name.lastIndexOf('/');
    return dot > slash ? name.substring(0, dot) : name;
}

/** Re-scans the model folders, then calls back. */
function mantisRefreshModels() {
    return new Promise(resolve => {
        let finished = false;
        let finish = () => {
            if (!finished) {
                finished = true;
                resolve();
            }
        };
        refreshParameterValues(true, null, finish);
        setTimeout(finish, 15000); // don't wait forever if the refresh has nothing to report
    });
}

/** Checks every Civitai-downloaded checkpoint and LoRA for a newer version, and lists backups that can be reverted. */
async function mantisCheckForUpdates() {
    let panel = getRequiredElementById('mantis_updates');
    let button = getRequiredElementById('mantis_update_check_button');
    panel.style.display = '';
    panel.innerHTML = `<div class="mantis-updates-title">${mantisT('Checking your models for updates...')}</div>`;
    button.disabled = true;
    let showPaid = getRequiredElementById('mantis_civitai_show_paid').checked;
    let updates = [];
    let backups = [];
    try {
        let byCivitaiId = {};
        for (let subtype of ['Stable-Diffusion', 'LoRA']) {
            for (let file of await mantisListLocalModels(subtype)) {
                if (file.name.startsWith(`${mantisBackupFolder}/`)) {
                    backups.push({ subtype: subtype, file: file });
                    continue;
                }
                let url = getCivitUrlGuessFor(file);
                if (!url) {
                    continue;
                }
                let [id, versId] = modelDownloader.parseCivitaiUrl(url);
                if (!id || !versId) {
                    continue;
                }
                (byCivitaiId[id] = byCivitaiId[id] || []).push({ subtype: subtype, file: file, versId: `${versId}` });
            }
        }
        let ids = Object.keys(byCivitaiId);
        let done = 0;
        let worker = async () => {
            while (ids.length > 0) {
                let id = ids.shift();
                try {
                    let data = await mantisApi('ForwardMetadataRequest', { 'url': `https://civitai.red/api/v1/models/${id}` });
                    let model = data.response;
                    if (model && model.modelVersions) {
                        let usable = model.modelVersions.filter(v => mantisCivitaiIsDownloadable(v) && (showPaid || mantisCivitaiIsFree(v)));
                        let newest = usable[0];
                        for (let local of byCivitaiId[id]) {
                            let localIndex = model.modelVersions.findIndex(v => `${v.id}` == local.versId);
                            let newestIndex = newest ? model.modelVersions.indexOf(newest) : -1;
                            if (newest && `${newest.id}` != local.versId && (localIndex == -1 || newestIndex < localIndex)) {
                                let current = localIndex == -1 ? null : model.modelVersions[localIndex];
                                updates.push({ ...local, model: model, newest: newest, currentName: current ? current.name : 'older version' });
                            }
                        }
                    }
                }
                catch (e) {
                    console.log(`Mantis update check failed for Civitai model ${id}: ${e}`);
                }
                done++;
                panel.querySelector('.mantis-updates-title').innerText = `Checking your models for updates... ${done} checked`;
            }
        };
        await Promise.all([worker(), worker(), worker()]);
    }
    catch (e) {
        panel.innerHTML = `<div class="mantis-updates-title">Could not check for updates: ${escapeHtml(`${e}`)}</div>`;
        button.disabled = false;
        return;
    }
    button.disabled = false;
    mantisShowUpdates(updates, backups);
}

/** Shows the list of available updates and revertable backups. */
function mantisShowUpdates(updates, backups) {
    let panel = getRequiredElementById('mantis_updates');
    panel.innerHTML = '';
    let title = createDiv(null, 'mantis-updates-title');
    title.innerText = updates.length == 0 ? 'All your Civitai models are up to date.' : `${updates.length} update${updates.length == 1 ? '' : 's'} available`;
    panel.appendChild(title);
    for (let update of updates) {
        let row = createDiv(null, 'mantis-update-row');
        let name = mantisNoExt(update.file.name);
        row.innerHTML = `<span class="mantis-update-badge">UPDATE</span>
            <span class="mantis-update-name">${escapeHtml(name)}</span>
            <span class="mantis-update-versions">${escapeHtml(update.currentName)} &rarr; ${escapeHtml(update.newest.name)}</span>
            <button class="basic-button mantis-civitai-download">${mantisT('Update')}</button>
            <span class="mantis-update-status"></span>`;
        row.querySelector('button').addEventListener('click', (e) => mantisDoUpdate(update, row, e.target));
        panel.appendChild(row);
    }
    if (backups.length > 0) {
        let backupTitle = createDiv(null, 'mantis-updates-title');
        backupTitle.innerText = mantisT('Previous versions you can go back to');
        panel.appendChild(backupTitle);
        for (let backup of backups) {
            let row = createDiv(null, 'mantis-update-row');
            let name = mantisOriginalNameForBackup(backup.file.name);
            row.innerHTML = `<span class="mantis-update-name">${escapeHtml(name)}</span>
                <span class="mantis-update-versions">${backup.subtype == 'LoRA' ? 'LoRA' : 'Checkpoint'} backup</span>
                <button class="basic-button">${mantisT('Revert')}</button>
                <span class="mantis-update-status"></span>`;
            row.querySelector('button').addEventListener('click', (e) => mantisDoRevert(backup, row, e.target));
            panel.appendChild(row);
        }
    }
}

/** Downloads a model through Mantis, reporting progress. Resolves when done, rejects on error. */
function mantisDownloadModel(url, type, name, metadata, onProgress) {
    return new Promise((resolve, reject) => {
        makeWSRequest('DoModelDownloadWS', { 'url': url, 'type': type, 'name': name, 'metadata': metadata }, data => {
            if (data.overall_percent) {
                onProgress(data.current_percent || data.overall_percent);
            }
            else if (data.success) {
                resolve();
            }
        }, 0, e => reject(e));
    });
}

/** Updates one model: keeps the old file as the single backup, then downloads the new version in its place. */
async function mantisDoUpdate(update, row, button) {
    let status = row.querySelector('.mantis-update-status');
    let name = mantisNoExt(update.file.name);
    let backupName = mantisBackupNameFor(name);
    let subtype = update.subtype;
    button.disabled = true;
    try {
        status.innerText = mantisT('Getting details...');
        let meta = await new Promise((resolve, reject) => {
            modelDownloader.getCivitaiMetadata(`${update.model.id}`, `${update.newest.id}`, (rawData, rawVersion, metadata, modelType, downloadUrl, img, imgs, errMsg) => {
                if (!rawData || errMsg) {
                    reject(errMsg || 'Could not get the new version details from Civitai.');
                    return;
                }
                resolve({ metadata: metadata, downloadUrl: downloadUrl });
            }, update.model.name, true, null, update.model);
        });
        status.innerText = mantisT('Backing up the old version...');
        await mantisRefreshModels();
        let existingBackups = await mantisListLocalModels(subtype);
        let oldBackup = existingBackups.find(f => mantisNoExt(f.name) == backupName);
        if (oldBackup) {
            await mantisApi('DeleteModel', { 'modelName': oldBackup.name, 'subtype': subtype });
        }
        await mantisApi('RenameModel', { 'oldName': update.file.name, 'newName': backupName, 'subtype': subtype });
        status.innerText = mantisT('Downloading the new version...');
        try {
            await mantisDownloadModel(meta.downloadUrl, subtype, name, JSON.stringify(meta.metadata), (pct) => {
                status.innerText = `Downloading... ${roundToStr(pct * 100, 1)}%`;
            });
        }
        catch (e) {
            status.innerText = mantisT('Download failed, putting the old version back...');
            await mantisRefreshModels();
            let list = await mantisListLocalModels(subtype);
            let backup = list.find(f => mantisNoExt(f.name) == backupName);
            if (backup) {
                await mantisApi('RenameModel', { 'oldName': backup.name, 'newName': name, 'subtype': subtype });
            }
            throw e;
        }
        await mantisRefreshModels();
        status.innerText = mantisT('Updated! The old version is saved as a backup.');
        button.innerText = mantisT('Done');
    }
    catch (e) {
        status.innerText = `Update failed: ${e}`;
        button.disabled = false;
    }
}

/** Puts a backup back: removes the current version and restores the previous one. */
async function mantisDoRevert(backup, row, button) {
    let status = row.querySelector('.mantis-update-status');
    let name = mantisOriginalNameForBackup(backup.file.name);
    let subtype = backup.subtype;
    if (!confirm(`Go back to the previous version of ${name}?\nThe newer version will be deleted.`)) {
        return;
    }
    button.disabled = true;
    try {
        status.innerText = mantisT('Reverting...');
        await mantisRefreshModels();
        let list = await mantisListLocalModels(subtype);
        let current = list.find(f => mantisNoExt(f.name) == name);
        if (current) {
            await mantisApi('DeleteModel', { 'modelName': current.name, 'subtype': subtype });
        }
        await mantisApi('RenameModel', { 'oldName': backup.file.name, 'newName': name, 'subtype': subtype });
        await mantisRefreshModels();
        status.innerText = mantisT('Reverted to the previous version.');
        button.innerText = mantisT('Done');
    }
    catch (e) {
        status.innerText = `Revert failed: ${e}`;
        button.disabled = false;
    }
}

// ---------------- Free Memory ----------------

/** Frees graphics card memory and system RAM used by ComfyUI (same as Server > Free VRAM + Free System RAM). */
function mantisFreeMemory() {
    let button = getRequiredElementById('mantis_free_memory_button');
    button.disabled = true;
    button.innerText = mantisT('Freeing...');
    let done = (text) => {
        button.innerText = text;
        setTimeout(() => {
            button.innerText = mantisT('Free Memory');
            button.disabled = false;
        }, 2500);
    };
    genericRequest('FreeBackendMemory', { 'system_ram': true }, data => {
        done(data.result === false ? 'Nothing to free' : 'Memory freed!');
        setTimeout(mantisUpdateRamMeter, 1500);
    }, 0, e => {
        done('Could not free');
        showError(`Could not free memory: ${e}`);
    });
}

// ---------------- Model Cleanup (usage log + Trash) ----------------

/** Every checkpoint and LoRA with its usage, from the server. */
let mantisCleanupModels = [];

/** Models currently in the Mantis Trash. */
let mantisTrashModels = [];

/** Turns a byte count into readable text, eg '6.5 GB'. */
function mantisFormatSize(bytes) {
    if (!bytes) {
        return '?';
    }
    if (bytes >= 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    }
    return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/** Turns a unix time into a short month-first date, or 'never'. */
function mantisFormatLastUsed(unixSeconds) {
    if (!unixSeconds) {
        return 'never';
    }
    let date = new Date(unixSeconds * 1000);
    let year = `${date.getFullYear()}`.substring(2);
    return `${date.getMonth() + 1}/${date.getDate()}/${year}`;
}

/** Loads usage and Trash lists from the server and shows them. */
async function mantisCleanupLoad() {
    let list = getRequiredElementById('mantis_cleanup_list');
    list.innerText = mantisT('Loading your models...');
    try {
        let [usage, trash] = await Promise.all([mantisApi('MantisModelUsage', {}), mantisApi('MantisListTrash', {})]);
        mantisCleanupModels = usage.models || [];
        mantisTrashModels = trash.models || [];
    }
    catch (e) {
        list.innerText = `Could not load your models: ${e}`;
        return;
    }
    mantisCleanupRender();
    mantisTrashRender();
}

/** Shows the model list, filtered and sorted by the pickers. */
function mantisCleanupRender() {
    let list = getRequiredElementById('mantis_cleanup_list');
    let type = getRequiredElementById('mantis_cleanup_type').value;
    let sort = getRequiredElementById('mantis_cleanup_sort').value;
    let models = [];
    for (let model of mantisCleanupModels) {
        if (type == '' || model.type == type) {
            models.push(model);
        }
    }
    if (sort == 'most') {
        models.sort((a, b) => b.count - a.count || b.last_used - a.last_used);
    }
    else if (sort == 'oldest') {
        models.sort((a, b) => a.last_used - b.last_used || a.count - b.count);
    }
    else if (sort == 'size') {
        models.sort((a, b) => b.size - a.size);
    }
    else {
        models.sort((a, b) => a.count - b.count || a.last_used - b.last_used || b.size - a.size);
    }
    let totalSize = 0;
    let neverUsed = 0;
    for (let model of models) {
        totalSize += model.size;
        if (model.count == 0) {
            neverUsed++;
        }
    }
    getRequiredElementById('mantis_cleanup_summary').innerText = `${models.length} models · ${mantisFormatSize(totalSize)} · ${neverUsed} never used since tracking began`;
    list.innerHTML = '';
    if (models.length == 0) {
        list.innerText = mantisT('No models found.');
        return;
    }
    for (let model of models) {
        let row = createDiv(null, 'mantis-update-row');
        let uses = model.count == 1 ? '1 use' : `${model.count} uses`;
        row.innerHTML = `<span class="mantis-cleanup-type">${model.type == 'LoRA' ? 'LoRA' : 'Checkpoint'}</span>
            <span class="mantis-update-name">${escapeHtml(mantisNoExt(model.name))}</span>
            <span class="mantis-update-versions">${uses} · last used ${mantisFormatLastUsed(model.last_used)} · ${mantisFormatSize(model.size)}</span>
            <button class="basic-button mantis-cleanup-trash-button">${mantisT('Move to Trash')}</button>
            <span class="mantis-update-status"></span>`;
        row.querySelector('button').addEventListener('click', (e) => mantisCleanupTrash(model, row, e.target));
        list.appendChild(row);
    }
}

/** Shows the Trash panel with Restore and Delete buttons. */
function mantisTrashRender() {
    let panel = getRequiredElementById('mantis_trash_panel');
    panel.innerHTML = '';
    if (mantisTrashModels.length == 0) {
        panel.style.display = 'none';
        return;
    }
    panel.style.display = '';
    let totalSize = 0;
    for (let model of mantisTrashModels) {
        totalSize += model.size;
    }
    let title = createDiv(null, 'mantis-updates-title mantis-trash-title');
    title.innerHTML = `<span>Trash: ${mantisTrashModels.length} model${mantisTrashModels.length == 1 ? '' : 's'} (${mantisFormatSize(totalSize)}). These are hidden from Mantis until you restore them.</span>
        <button class="basic-button mantis-trash-empty-button">${mantisT('Empty Trash')}</button>`;
    title.querySelector('button').addEventListener('click', () => mantisEmptyTrash());
    panel.appendChild(title);
    for (let model of mantisTrashModels) {
        let row = createDiv(null, 'mantis-update-row');
        row.innerHTML = `<span class="mantis-cleanup-type">${model.type == 'LoRA' ? 'LoRA' : 'Checkpoint'}</span>
            <span class="mantis-update-name">${escapeHtml(mantisNoExt(model.name))}</span>
            <span class="mantis-update-versions">${mantisFormatSize(model.size)}</span>
            <button class="basic-button mantis-civitai-download">${mantisT('Restore')}</button>
            <button class="basic-button mantis-cleanup-trash-button">${mantisT('Delete for Good')}</button>
            <span class="mantis-update-status"></span>`;
        let buttons = row.querySelectorAll('button');
        buttons[0].addEventListener('click', (e) => mantisRestoreFromTrash(model, row, e.target));
        buttons[1].addEventListener('click', (e) => mantisDeleteFromTrash(model, row, e.target));
        panel.appendChild(row);
    }
}

/** Moves one model to the Trash. */
async function mantisCleanupTrash(model, row, button) {
    if (!confirm(`Move "${mantisNoExt(model.name)}" to the Trash?\n\nIt will disappear from Mantis, but you can restore it from the Trash list at the top of this tab.`)) {
        return;
    }
    let status = row.querySelector('.mantis-update-status');
    button.disabled = true;
    status.innerText = mantisT('Moving...');
    try {
        await mantisApi('MantisTrashModel', { 'modelName': model.name, 'subtype': model.type });
    }
    catch (e) {
        status.innerText = `${e}`;
        button.disabled = false;
        return;
    }
    await mantisRefreshModels();
    await mantisCleanupLoad();
}

/** Puts one model back from the Trash. */
async function mantisRestoreFromTrash(model, row, button) {
    let status = row.querySelector('.mantis-update-status');
    button.disabled = true;
    status.innerText = mantisT('Restoring...');
    try {
        await mantisApi('MantisRestoreModel', { 'modelName': model.name, 'subtype': model.type, 'root': model.root });
    }
    catch (e) {
        status.innerText = `${e}`;
        button.disabled = false;
        return;
    }
    await mantisRefreshModels();
    await mantisCleanupLoad();
}

/** Deletes one model from the Trash for good (it goes to the Windows Recycle Bin). */
async function mantisDeleteFromTrash(model, row, button) {
    if (!confirm(`Delete "${mantisNoExt(model.name)}" for good?\n\nIt will go to the Windows Recycle Bin.`)) {
        return;
    }
    let status = row.querySelector('.mantis-update-status');
    button.disabled = true;
    status.innerText = mantisT('Deleting...');
    try {
        await mantisApi('MantisDeleteFromTrash', { 'modelName': model.name, 'subtype': model.type, 'root': model.root });
    }
    catch (e) {
        status.innerText = `${e}`;
        button.disabled = false;
        return;
    }
    await mantisCleanupLoad();
}

/** Deletes everything in the Trash for good (to the Windows Recycle Bin). */
async function mantisEmptyTrash() {
    if (!confirm(`Delete all ${mantisTrashModels.length} models in the Trash for good?\n\nThey will go to the Windows Recycle Bin.`)) {
        return;
    }
    let failed = 0;
    for (let model of mantisTrashModels) {
        try {
            await mantisApi('MantisDeleteFromTrash', { 'modelName': model.name, 'subtype': model.type, 'root': model.root });
        }
        catch (e) {
            failed++;
        }
    }
    await mantisCleanupLoad();
    if (failed > 0) {
        showError(`${failed} model${failed == 1 ? '' : 's'} could not be deleted.`);
    }
}

// ---------------- Translations for Mantis's own screens ----------------

/** Parts of the page that Mantis added, whose fixed text should be translated. */
let mantisTranslateRoots = ['mantis_edit_tab', 'mantis_finished_tab', 'mantis_ram_settings', 'mantis_free_memory_button', 'Utilities-Cleanup-Tab', 'Utilities-Civitai-Tab', 'mantisedittabbutton', 'mantisfinishedtabbutton', 'mantiscleanuptabbutton', 'mantiscivitaitabbutton', 'mantis_restart_top_button'];

/** Parts whose text Mantis changes while running, so they're left alone. */
let mantisTranslateSkip = ['mantis_ram_label', 'mantis_ram_limit_text', 'mantis_guard_danger_text', 'mantis_guard_minutes_text', 'mantis_print_status', 'mantis_ollama_status', 'mantis_cleanup_summary', 'mantis_cleanup_list', 'mantis_trash_panel', 'mantis_updates', 'mantis_civitai_grid', 'mantis_civitai_downloads', 'mantis_finished_browser', 'mantis_editor_frame', 'mantis_compare', 'mantis_signature_preview', 'mantis_print_program'];

/** Marks Mantis's fixed text so SwarmUI's translator translates it into the chosen language. */
function mantisMarkTranslatable() {
    let isSkipped = (elem) => {
        for (let node = elem; node; node = node.parentElement) {
            if (node.id && mantisTranslateSkip.includes(node.id)) {
                return true;
            }
        }
        return false;
    };
    let hasLetters = (text) => /\p{L}/u.test(text);
    for (let id of mantisTranslateRoots) {
        let root = document.getElementById(id);
        if (!root || isSkipped(root)) {
            continue;
        }
        let elems = [root, ...root.querySelectorAll('*')];
        for (let elem of elems) {
            if (isSkipped(elem) || ['SCRIPT', 'STYLE', 'IFRAME', 'IMG', 'SELECT'].includes(elem.tagName)) {
                continue;
            }
            if (elem.children.length == 0) {
                if (hasLetters(elem.textContent) || elem.title || elem.placeholder) {
                    elem.classList.add('translate');
                }
                continue;
            }
            for (let node of [...elem.childNodes]) {
                if (node.nodeType != Node.TEXT_NODE || !hasLetters(node.textContent)) {
                    continue;
                }
                let text = node.textContent;
                let trimmed = text.trim();
                let span = document.createElement('span');
                span.className = 'translate';
                span.textContent = trimmed;
                let lead = text.substring(0, text.indexOf(trimmed));
                let tail = text.substring(text.indexOf(trimmed) + trimmed.length);
                let frag = document.createDocumentFragment();
                if (lead) {
                    frag.appendChild(document.createTextNode(lead));
                }
                frag.appendChild(span);
                if (tail) {
                    frag.appendChild(document.createTextNode(tail));
                }
                node.replaceWith(frag);
            }
        }
    }
    if (typeof applyTranslations == 'function') {
        applyTranslations();
    }
}

// ---------------- Graphics card crash helper ----------------

/** Error text that means the graphics card driver crashed, so nothing more can run until a restart. */
let mantisGpuCrashPattern = /HIP error|hipError|CUDA error|cudaError|unspecified launch failure|device[- ]lost|DEVICE_LOST|illegal memory access/i;

/** When the crash box was last shown, so a run of failing queued pictures only shows it once. */
let mantisGpuCrashShownAt = 0;

/** Shows a box explaining the graphics card crashed, with a one-click Restart. */
function mantisShowGpuCrash() {
    if (Date.now() - mantisGpuCrashShownAt < 60000 || document.getElementById('mantis_gpu_crash')) {
        return;
    }
    mantisGpuCrashShownAt = Date.now();
    let overlay = createDiv('mantis_gpu_crash', 'mantis-ram-warning');
    overlay.innerHTML = `<div class="mantis-ram-warning-box">
            <div class="mantis-ram-warning-title">${mantisT('Your graphics card crashed')}</div>
            <div class="mantis-ram-warning-text">${mantisT('The graphics card driver stopped responding while making a picture, so ComfyUI cannot make any more until Mantis restarts. Anything still queued will fail.')}</div>
            <div class="mantis-ram-warning-text">${mantisT('Tip: let each picture finish before switching models.')}</div>
            <div class="mantis-ram-warning-buttons">
                <button class="basic-button" data-choice="restart">${mantisT('Restart Mantis now')}</button>
                <button class="basic-button" data-choice="close">${mantisT('Close')}</button>
            </div>
        </div>`;
    for (let button of overlay.querySelectorAll('button')) {
        button.addEventListener('click', () => {
            overlay.remove();
            if (button.dataset.choice == 'restart') {
                mantisRestartServer(true);
            }
        });
    }
    document.body.appendChild(overlay);
}

/** Watches error messages for a graphics card crash, and shows the crash box instead of a wall of error text. */
function mantisHookGpuCrashErrors() {
    let originalShowError = showError;
    showError = (message) => {
        if (typeof message == 'string' && mantisGpuCrashPattern.test(message)) {
            console.log(`Mantis: graphics card crash detected: ${message}`);
            mantisShowGpuCrash();
            return;
        }
        originalShowError(message);
    };
}

// ---------------- Percentage on pictures being made ----------------

/** Translates a stage name from the server (like "Drawing (step 12 of 30)"), keeping the step numbers. */
function mantisTranslateStage(stage) {
    let match = /^(.*) \(step (\d+) of (\d+)\)$/.exec(stage);
    if (match) {
        return `${mantisT(match[1])} (${match[2]}/${match[3]})`;
    }
    return mantisT(stage);
}

/** Shows a percentage over each picture that's still being made, from its progress bar. */
function mantisUpdateProgressPercents() {
    for (let inner of document.querySelectorAll('.image-preview-progress-inner')) {
        let overall = inner.querySelector('.image-preview-progress-overall');
        if (!overall) {
            continue;
        }
        let percent = parseFloat(overall.style.width) || 0;
        let label = inner.querySelector('.mantis-progress-pct');
        if (!label) {
            label = createDiv(null, 'mantis-progress-pct');
            inner.appendChild(label);
        }
        // ComfyUI's overall progress can jump back a little between stages, so only ever count up.
        let best = Math.max(percent, parseFloat(label.dataset.best || '0'));
        label.dataset.best = `${best}`;
        // In the last stretch (decoding and finishing), the green bar takes over the number and counts it up to 100.
        let stageNow = inner.dataset.stage || '';
        let finalStretch = stageNow.startsWith('Decoding') || stageNow.startsWith('Finishing');
        let shown = best;
        if (finalStretch) {
            if (!label.dataset.finalStart) {
                label.dataset.finalStart = `${best}`;
            }
            let start = parseFloat(label.dataset.finalStart);
            let current = inner.querySelector('.image-preview-progress-current');
            let currentPercent = current ? (parseFloat(current.style.width) || 0) : 0;
            shown = Math.max(start + (100 - start) * currentPercent / 100, parseFloat(label.dataset.shownBest || '0'));
            label.dataset.shownBest = `${shown}`;
        }
        let text = `${Math.min(100, Math.round(shown))}%`;
        if (label.innerText != text) {
            label.innerText = text;
        }
        // What it's doing right now (Drawing, Decoding...), under the percentage.
        let stage = inner.dataset.stage || '';
        let stageLabel = inner.querySelector('.mantis-progress-stage');
        if (stage && !stageLabel) {
            stageLabel = createDiv(null, 'mantis-progress-stage');
            inner.appendChild(stageLabel);
        }
        if (stageLabel) {
            let stageText = mantisTranslateStage(stage);
            if (stageLabel.innerText != stageText) {
                stageLabel.innerText = stageText;
            }
        }
        // The number takes the colour of the bar that's driving it: blue while drawing, green in the last stretch (whatever the theme makes them).
        let currentBar = inner.querySelector('.image-preview-progress-current');
        let barColor = getComputedStyle(finalStretch && currentBar ? currentBar : overall).backgroundColor;
        if (barColor && barColor != 'rgba(0, 0, 0, 0)' && label.dataset.color != barColor) {
            label.dataset.color = barColor;
            label.style.color = barColor;
            label.style.borderColor = barColor;
            label.style.textShadow = `0 0 6px ${barColor}`;
        }
    }
}
setInterval(mantisUpdateProgressPercents, 250);

// ---------------- Fold away the prompt boxes ----------------

/** True while the prompt boxes are folded down to one short line. */
let mantisPromptFolded = false;

/** Folds or unfolds the prompt boxes, and remembers the choice. */
function mantisSetPromptFolded(folded) {
    mantisPromptFolded = folded;
    let region = document.getElementById('alt_prompt_region');
    let button = document.getElementById('mantis_prompt_fold_button');
    if (!region || !button) {
        return;
    }
    region.classList.toggle('mantis-prompt-folded', folded);
    let boxes = region.querySelector('.alt_prompt_textboxes');
    if (boxes) {
        boxes.dataset.mantisFoldedLabel = mantisT('Prompt folded away. Click here to show it.');
    }
    button.innerHTML = folded ? '&#x25B4;' : '&#x25BE;';
    button.title = folded ? mantisT('Show the prompt boxes') : mantisT('Fold the prompt boxes away');
    if (typeof genTabLayout != 'undefined') {
        genTabLayout.altPromptSizeHandle();
    }
    mantisFixFoldedPromptTop();
}

/** Moves the Generate button up into the top bar, between the tabs and the RAM meter, so it's always in reach. */
function mantisMoveGenerateToTop() {
    let button = document.getElementById('alt_generate_button');
    let spot = document.querySelector('.mantis-free-memory-item');
    if (!button || !spot || button.classList.contains('mantis-top-generate')) {
        return;
    }
    button.classList.add('mantis-top-generate');
    // Move the whole original button group (Generate, the arrow menu and the stop X) so it looks just like it did under the prompt.
    let group = button.closest('.alt-prompt-buttons-wrapper');
    if (group) {
        group.classList.add('mantis-top-generate-group');
        spot.insertBefore(group, spot.firstChild);
    }
    else {
        spot.insertBefore(button, spot.firstChild);
    }
}

// ---------------- Favourites: a star on each card, and a "Favourites" button in the Models and LoRAs lists ----------------

/** Lists that get stars and a Favourites button: browser id, model type, and the wrapper holding the browser. */
let mantisFavoriteTargets = [
    { id: 'modelbrowser', type: 'Stable-Diffusion', wrapper: () => typeof sdModelBrowser != 'undefined' ? sdModelBrowser : null },
    { id: 'sdlorabrowser', type: 'LoRA', wrapper: () => typeof sdLoraBrowser != 'undefined' ? sdLoraBrowser : null }
];

/** Reads the saved favourites for a model type. */
function mantisGetFavorites(type) {
    try {
        let list = JSON.parse(localStorage.getItem(`mantis_favorites_${type}`) || '[]');
        return Array.isArray(list) ? list : [];
    }
    catch (e) {
        return [];
    }
}

/** Adds or removes one model from the favourites. */
function mantisToggleFavorite(type, name) {
    let list = mantisGetFavorites(type);
    if (list.includes(name)) {
        list = list.filter(n => n != name);
    }
    else {
        list.push(name);
    }
    try {
        localStorage.setItem(`mantis_favorites_${type}`, JSON.stringify(list));
    }
    catch (e) {
        // Just won't be remembered.
    }
    mantisWatchFavorites();
}

/** Whether a list is showing favourites only. */
function mantisFavoritesOnly(type) {
    try {
        return localStorage.getItem(`mantis_favorites_only_${type}`) == 'true';
    }
    catch (e) {
        return false;
    }
}

/** Flips a list between all models and favourites only. Each view remembers its own card size (eg Big Cards for favourites, Small Cards for everything). */
function mantisToggleFavoritesOnly(target) {
    let type = target.type;
    let wasOnly = mantisFavoritesOnly(type);
    let wrapper = target.wrapper();
    let browser = wrapper ? wrapper.browser : null;
    try {
        if (browser && browser.format) {
            localStorage.setItem(`mantis_favorites_format_${type}_${wasOnly ? 'favs' : 'all'}`, browser.format);
        }
        localStorage.setItem(`mantis_favorites_only_${type}`, `${!wasOnly}`);
        let wanted = localStorage.getItem(`mantis_favorites_format_${type}_${wasOnly ? 'all' : 'favs'}`);
        let selector = browser ? document.getElementById(`${browser.id}-format-selector`) : null;
        if (wanted && selector && selector.value != wanted) {
            selector.value = wanted;
            selector.dispatchEvent(new Event('change'));
        }
    }
    catch (e) {
        console.log('Mantis favourites: ' + e);
    }
    mantisWatchFavorites();
}

/** Keeps the stars, the Favourites button and the filter in step for one list. */
function mantisUpdateFavorites(target) {
    let wrapper = target.wrapper();
    if (!wrapper || !wrapper.browser || !wrapper.browser.contentDiv) {
        return;
    }
    let browser = wrapper.browser;
    let favorites = mantisGetFavorites(target.type);
    let only = mantisFavoritesOnly(target.type);
    for (let card of browser.contentDiv.children) {
        if (!card.dataset || !card.dataset.name) {
            continue;
        }
        let star = card.querySelector('.mantis-fav-star');
        if (!star) {
            star = createDiv(null, 'mantis-fav-star');
            star.title = mantisT('Add to or remove from your favourites');
            star.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                mantisToggleFavorite(target.type, card.dataset.name);
            });
            card.classList.add('mantis-fav-card');
            card.appendChild(star);
        }
        let on = favorites.includes(card.dataset.name);
        card.classList.toggle('mantis-fav-is-on', on);
        star.classList.toggle('mantis-fav-on', on);
        let symbol = on ? '\u2605' : '\u2606';
        if (star.innerText != symbol) {
            star.innerText = symbol;
        }
    }
    browser.contentDiv.classList.toggle('mantis-favorites-only', only);
    let header = browser.headerBar || document.getElementById(`${target.id}-header`);
    if (!header) {
        return;
    }
    let button = header.querySelector('.mantis-favorites-button');
    if (!button) {
        button = document.createElement('button');
        button.className = 'basic-button mantis-favorites-button';
        button.title = mantisT('Show only your favourites (click again to show everything)');
        button.addEventListener('click', (e) => {
            e.preventDefault();
            mantisToggleFavoritesOnly(target);
        });
        header.prepend(button);
    }
    let label = `\u2605 ${mantisT('Favourites')}${favorites.length ? ` (${favorites.length})` : ''}`;
    if (button.innerText != label) {
        button.innerText = label;
    }
    button.classList.toggle('mantis-favorites-button-on', only);
}

/** Runs every so often, since the lists rebuild themselves. Never lets an error reach the rest of the page. */
function mantisWatchFavorites() {
    for (let target of mantisFavoriteTargets) {
        try {
            mantisUpdateFavorites(target);
        }
        catch (e) {
            console.log('Mantis favourites: ' + e);
        }
    }
}
setInterval(mantisWatchFavorites, 1500);

// ---------------- Arrow to slide the folder tree (Root, raw, finished...) away in every list ----------------

/** Whether a list's folder tree is slid away. */
function mantisTreeShut(id) {
    try {
        return localStorage.getItem(`mantis_tree_shut_${id}`) == 'true';
    }
    catch (e) {
        return false;
    }
}

/** Adds the arrow to each list's top bar and keeps the tree shut or open as chosen. */
function mantisWatchFolderTrees() {
    for (let header of document.querySelectorAll('.browser-header-bar')) {
        try {
            let full = header.parentElement;
            let container = full ? full.parentElement : null;
            if (!container || !header.id || !header.id.endsWith('-header')) {
                continue;
            }
            let id = header.id.substring(0, header.id.length - '-header'.length);
            if (!document.getElementById(`${id}-foldertree`)) {
                continue;
            }
            let shut = mantisTreeShut(id);
            let button = header.querySelector('.mantis-tree-toggle');
            if (!button) {
                button = document.createElement('button');
                button.className = 'basic-button mantis-tree-toggle';
                button.addEventListener('click', (e) => {
                    e.preventDefault();
                    try {
                        localStorage.setItem(`mantis_tree_shut_${id}`, `${!mantisTreeShut(id)}`);
                    }
                    catch (ex) {
                        // Just won't be remembered.
                    }
                    mantisWatchFolderTrees();
                });
                header.prepend(button);
            }
            let symbol = shut ? '\u21DB' : '\u21DA';
            if (button.innerText != symbol) {
                button.innerText = symbol;
                button.title = shut ? mantisT('Show the folders') : mantisT('Slide the folders away');
            }
            container.classList.toggle('mantis-tree-shut', shut);
        }
        catch (e) {
            console.log('Mantis folder tree arrow: ' + e);
        }
    }
}
setInterval(mantisWatchFolderTrees, 1000);

/** Adds the fold button beside the + button, and unfolds automatically when you click into the prompt. */
function mantisSetupPromptFold() {
    let wrapper = document.querySelector('.alt-text-add-button-wrapper');
    if (!wrapper || document.getElementById('mantis_prompt_fold_button')) {
        return;
    }
    let button = document.createElement('span');
    button.className = 'basic-button mantis-prompt-fold-button';
    button.id = 'mantis_prompt_fold_button';
    button.addEventListener('click', () => mantisSetPromptFolded(!mantisPromptFolded));
    wrapper.appendChild(button);
    let prompt = document.getElementById('alt_prompt_textbox');
    if (prompt) {
        prompt.addEventListener('focus', () => {
            if (mantisPromptFolded) {
                mantisSetPromptFolded(false);
            }
        });
    }
    let boxes = document.querySelector('#alt_prompt_region .alt_prompt_textboxes');
    if (boxes) {
        boxes.addEventListener('click', () => {
            if (mantisPromptFolded) {
                mantisSetPromptFolded(false);
            }
        });
    }
    try {
        localStorage.removeItem('mantis_prompt_folded');
        if (typeof genTabLayout != 'undefined' && !genTabLayout.mantisFoldWrapped) {
            genTabLayout.mantisFoldWrapped = true;
            let original = genTabLayout.reapplyPositions.bind(genTabLayout);
            genTabLayout.reapplyPositions = function () {
                original();
                mantisFixFoldedPromptTop();
            };
        }
    }
    catch (e) {
        console.log('Mantis prompt fold: ' + e);
    }
    // The prompt always opens unfolded, so a reload always brings it back.
    mantisSetPromptFolded(false);
}

/** While folded, the layout only counts the hidden text boxes, so the folded line slid off the bottom. This lifts it back into view. */
function mantisFixFoldedPromptTop() {
    try {
        if (!mantisPromptFolded || typeof genTabLayout == 'undefined' || genTabLayout.isSmallWindow) {
            return;
        }
        let region = document.getElementById('alt_prompt_region');
        let boxes = region ? region.querySelector('.alt_prompt_textboxes') : null;
        if (!boxes || !genTabLayout.altImageRegion) {
            return;
        }
        region.style.top = `calc(-${boxes.offsetHeight + genTabLayout.altImageRegion.offsetHeight}px - 1rem - 7px)`;
    }
    catch (e) {
        console.log('Mantis prompt fold: ' + e);
    }
}

/** Updates the RAM meter in the top bar. Green normally, amber when getting full, red when nearly full. */
function mantisUpdateRamMeter() {
    if (document.hidden) {
        return;
    }
    genericRequest('GetServerResourceInfo', {}, data => {
        let ram = data.system_ram;
        if (!ram || !ram.total) {
            return;
        }
        let gb = (bytes) => (bytes / (1024 * 1024 * 1024)).toFixed(1);
        let percent = ram.used / ram.total * 100;
        let totalGb = ram.total / (1024 * 1024 * 1024);
        if (Math.round(totalGb) != Math.round(mantisRamTotalGb)) {
            mantisRamTotalGb = totalGb;
            getRequiredElementById('mantis_ram_limit').max = `${Math.round(totalGb)}`;
            getRequiredElementById('mantis_guard_danger').max = `${Math.round(totalGb)}`;
            mantisShowRamLimit();
        }
        let fill = getRequiredElementById('mantis_ram_fill');
        fill.style.width = `${Math.min(100, percent)}%`;
        fill.classList.toggle('mantis-ram-warn', percent >= 75 && percent < 90);
        fill.classList.toggle('mantis-ram-danger', percent >= 90);
        let text = `RAM ${gb(ram.used)} / ${gb(ram.total)} GB`;
        let gpus = data.gpus ? Object.values(data.gpus) : [];
        if (gpus.length > 0 && gpus[0].total_memory) {
            text += ` · VRAM ${gb(gpus[0].used_memory)} / ${gb(gpus[0].total_memory)} GB`;
        }
        getRequiredElementById('mantis_ram_label').innerText = text;
    }, 0, () => { });
}

// ---------------- RAM Watchdog ----------------

/** Total system RAM in GB, from the last meter update. */
let mantisRamTotalGb = 32;

/** Reads a saved watchdog setting from browser storage. */
function mantisGetRamSetting(key, fallback) {
    try {
        let value = localStorage.getItem(key);
        return value == null ? fallback : value;
    }
    catch (e) {
        return fallback;
    }
}

/** Fills the watchdog panel from saved settings. */
function mantisLoadRamSettings() {
    getRequiredElementById('mantis_watchdog_on').checked = mantisGetRamSetting('mantis_watchdog_on', 'true') == 'true';
    getRequiredElementById('mantis_ram_limit').value = mantisGetRamSetting('mantis_ram_limit', '24');
    getRequiredElementById('mantis_ollama_address').value = mantisGetRamSetting('mantis_ollama_address', 'http://localhost:11434');
    mantisShowRamLimit();
}

/** Saves the watchdog panel's settings. */
function mantisSaveRamSettings() {
    try {
        localStorage.setItem('mantis_watchdog_on', `${getRequiredElementById('mantis_watchdog_on').checked}`);
        localStorage.setItem('mantis_ram_limit', getRequiredElementById('mantis_ram_limit').value);
        localStorage.setItem('mantis_ollama_address', getRequiredElementById('mantis_ollama_address').value);
    }
    catch (e) {
        // Settings just won't be remembered.
    }
    mantisShowRamLimit();
}

/** Updates the limit text and the limit mark on the RAM bar. */
function mantisShowRamLimit() {
    let slider = getRequiredElementById('mantis_ram_limit');
    let limit = parseFloat(slider.value);
    getRequiredElementById('mantis_ram_limit_text').innerText = `${limit} GB of ${Math.round(mantisRamTotalGb)} GB`;
    let mark = getRequiredElementById('mantis_ram_limit_mark');
    let on = getRequiredElementById('mantis_watchdog_on').checked;
    mark.style.display = on ? '' : 'none';
    mark.style.left = `${Math.min(100, limit / mantisRamTotalGb * 100)}%`;
}

/** Moves the RAM limit up or down by whole GB. */
function mantisStepRamLimit(change) {
    let slider = getRequiredElementById('mantis_ram_limit');
    let value = parseInt(slider.value) + change;
    value = Math.max(parseInt(slider.min), Math.min(parseInt(slider.max), value));
    slider.value = `${value}`;
    mantisSaveRamSettings();
}

/** Unix time of the last emergency stop already shown, so old ones aren't shown again. */
let mantisGuardSeenTrip = -1;

/** Updates the emergency stop labels from the sliders. */
function mantisShowRamGuard() {
    getRequiredElementById('mantis_guard_danger_text').innerText = `${parseFloat(getRequiredElementById('mantis_guard_danger').value)} GB`;
    let minutes = parseInt(getRequiredElementById('mantis_guard_minutes').value);
    getRequiredElementById('mantis_guard_minutes_text').innerText = minutes == 1 ? '1 minute' : `${minutes} minutes`;
}

/** Saves the emergency stop settings to the server. */
function mantisSaveRamGuard() {
    mantisShowRamGuard();
    genericRequest('MantisSetRamGuard', {
        'on': getRequiredElementById('mantis_guard_on').checked,
        'danger_gb': parseFloat(getRequiredElementById('mantis_guard_danger').value),
        'minutes': parseInt(getRequiredElementById('mantis_guard_minutes').value)
    }, () => { });
}

/** Loads emergency stop settings, and tells you if it stopped a picture since last time. */
function mantisCheckRamGuard(firstLoad) {
    genericRequest('MantisGetRamGuard', {}, data => {
        if (firstLoad) {
            getRequiredElementById('mantis_guard_on').checked = data.on;
            getRequiredElementById('mantis_guard_danger').value = `${data.danger_gb}`;
            getRequiredElementById('mantis_guard_minutes').value = `${Math.round(data.minutes)}`;
            mantisShowRamGuard();
        }
        if (mantisGuardSeenTrip < 0) {
            mantisGuardSeenTrip = data.last_trip;
            return;
        }
        if (data.last_trip > mantisGuardSeenTrip) {
            mantisGuardSeenTrip = data.last_trip;
            showError(`Emergency stop: ${data.last_trip_message}`);
            mantisUpdateRamMeter();
        }
    }, 0, () => { });
}

/** Opens or closes the watchdog panel under the RAM meter. */
function mantisToggleRamSettings() {
    let panel = getRequiredElementById('mantis_ram_settings');
    panel.style.display = panel.style.display == 'none' ? '' : 'none';
}

/** Asks Ollama to drop its loaded models from memory. Resolves true if it worked. */
async function mantisUnloadOllama() {
    let status = getRequiredElementById('mantis_ollama_status');
    status.innerText = mantisT('Unloading...');
    try {
        let data = await mantisApi('MantisUnloadOllama', { 'address': getRequiredElementById('mantis_ollama_address').value });
        status.innerText = data.unloaded > 0 ? `Unloaded ${data.unloaded} model${data.unloaded == 1 ? '' : 's'}` : 'Nothing was loaded';
        setTimeout(mantisUpdateRamMeter, 1500);
        return true;
    }
    catch (e) {
        status.innerText = `${e}`;
        return false;
    }
}

/** Frees Mantis's own memory (graphics card and RAM). Resolves when done. */
function mantisFreeMemoryAsync() {
    return new Promise(resolve => {
        genericRequest('FreeBackendMemory', { 'system_ram': true }, () => resolve(true), 0, () => resolve(false));
    });
}

/** Shows the over-the-limit warning with choices. */
function mantisShowRamWarning(usedGb, limitGb, go) {
    let old = document.getElementById('mantis_ram_warning');
    if (old) {
        old.remove();
    }
    let overlay = createDiv('mantis_ram_warning', 'mantis-ram-warning');
    overlay.innerHTML = `<div class="mantis-ram-warning-box">
            <div class="mantis-ram-warning-title">${mantisT('RAM is running high')}</div>
            <div class="mantis-ram-warning-text">Your computer is using <b>${usedGb.toFixed(1)} GB</b> of RAM, which is over your limit of <b>${limitGb} GB</b>. Generating now could lock things up.</div>
            <div class="mantis-ram-warning-buttons">
                <button class="basic-button" data-choice="free">${mantisT('Free Memory, then Generate')}</button>
                <button class="basic-button" data-choice="ollama">${mantisT('Unload Ollama, then Generate')}</button>
                <button class="basic-button" data-choice="both">${mantisT('Do Both, then Generate')}</button>
                <button class="basic-button" data-choice="anyway">${mantisT('Generate Anyway')}</button>
                <button class="basic-button" data-choice="cancel">${mantisT('Cancel')}</button>
            </div>
            <div class="mantis-ram-warning-status"></div>
        </div>`;
    let status = overlay.querySelector('.mantis-ram-warning-status');
    for (let button of overlay.querySelectorAll('button')) {
        button.addEventListener('click', async () => {
            let choice = button.dataset.choice;
            if (choice == 'cancel') {
                overlay.remove();
                return;
            }
            for (let other of overlay.querySelectorAll('button')) {
                other.disabled = true;
            }
            if (choice == 'ollama' || choice == 'both') {
                status.innerText = mantisT('Unloading Ollama...');
                await mantisUnloadOllama();
            }
            if (choice == 'free' || choice == 'both') {
                status.innerText = mantisT('Freeing memory...');
                await mantisFreeMemoryAsync();
            }
            if (choice != 'anyway') {
                status.innerText = mantisT('Letting memory settle...');
                await new Promise(resolve => setTimeout(resolve, 1500));
                mantisUpdateRamMeter();
            }
            overlay.remove();
            go();
        });
    }
    document.body.appendChild(overlay);
}

/** Checks RAM before a generation. Runs go() right away if under the limit, otherwise asks first. */
function mantisWatchdogCheck(go) {
    if (!getRequiredElementById('mantis_watchdog_on').checked) {
        go();
        return;
    }
    let limitGb = parseFloat(getRequiredElementById('mantis_ram_limit').value);
    genericRequest('GetServerResourceInfo', {}, data => {
        let ram = data.system_ram;
        if (!ram || !ram.total) {
            go();
            return;
        }
        let usedGb = ram.used / (1024 * 1024 * 1024);
        if (usedGb < limitGb) {
            go();
            return;
        }
        mantisShowRamWarning(usedGb, limitGb, go);
    }, 0, () => go());
}

/** Makes the Generate button (and Enter key) go through the RAM check first. */
function mantisHookGenerateButton() {
    let original = mainGenHandler.doGenerateButton.bind(mainGenHandler);
    mainGenHandler.doGenerateButton = (e) => {
        let altKey = e && e.altKey;
        mantisWatchdogCheck(() => original({ 'altKey': altKey }));
    };
}

setInterval(mantisUpdateRamMeter, 3000);
document.addEventListener('visibilitychange', mantisUpdateRamMeter);

// ---------------- Restart ----------------

/** Restarts Mantis, then reloads this page once it's back up. */
function mantisRestartServer(skipConfirm) {
    if (!skipConfirm && !confirm(mantisT('Restart Mantis now? Anything generating will be stopped.'))) {
        return;
    }
    genericRequest('RestartServer', {}, data => {
        let area = document.getElementById('shutdown_notice_area');
        if (area) {
            area.innerText = mantisT(' Restarting... this page will reload by itself.');
        }
        doNoticePopover(mantisT('Restarting Mantis... this page will reload by itself.'), 'notice-pop-green', window.innerWidth / 2, 80);
        let tries = 0;
        let check = () => {
            tries++;
            fetch('API/GetNewSession', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(r => {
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

/** Fades the splash out once the page has loaded (shown for at least 3 seconds). */
function mantisHideSplash() {
    let splash = document.getElementById('mantis_splash');
    if (!splash) {
        return;
    }
    let shownFor = performance.now();
    let wait = Math.max(0, 3000 - shownFor);
    setTimeout(() => {
        splash.classList.add('mantis-splash-hide');
        setTimeout(() => splash.remove(), 1100);
    }, wait);
}
window.addEventListener('load', mantisHideSplash);
setTimeout(mantisHideSplash, 10000); // never stay stuck on the splash

document.addEventListener('DOMContentLoaded', () => {
    mantisHideComfyWorkflowTab();
    mantisLoadRamSettings();
    mantisHookGenerateButton();
    mantisWatchEditorFrame();
    mantisLoadSignature();
    mantisLoadPrintProgram();
    mantisMoveGenerateToTop();
    mantisSetupPromptFold();
    mantisHookGpuCrashErrors();
    mantisMarkTranslatable();
    mantisCheckRamGuard(true);
    setInterval(() => mantisCheckRamGuard(false), 5000);
    mantisUpdateRamMeter();
    getRequiredElementById('mantiscleanuptabbutton').addEventListener('shown.bs.tab', () => mantisCleanupLoad());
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
    // If Mantis reopens straight onto the Civitai tab (eg after a restart), the "tab opened" event never fires, so load the list here too.
    let mantisCivitaiAutoLoad = () => {
        let pane = document.getElementById('Utilities-Civitai-Tab');
        let grid = document.getElementById('mantis_civitai_grid');
        if (pane && grid && pane.classList.contains('active') && grid.children.length == 0 && mantisCivitaiSearchId == 0) {
            mantisCivitaiSearch();
        }
    };
    setTimeout(mantisCivitaiAutoLoad, 1500);
    for (let link of document.querySelectorAll('a[href="#utilities_tab"]')) {
        link.addEventListener('shown.bs.tab', mantisCivitaiAutoLoad);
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

/** Sends a picture to the printer: opens the normal Windows print window, with the picture fitted to the page and turned to match its shape. */
function mantisPrintImage(src) {
    if (!src) {
        return;
    }
    let url = new URL(src, window.location.href).href;
    let img = new Image();
    img.onload = () => {
        let landscape = img.naturalWidth > img.naturalHeight;
        let frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(frame);
        let doc = frame.contentDocument;
        doc.open();
        doc.write(`<!DOCTYPE html><html><head><title>Mantis Print</title><style>
            @page { size: ${landscape ? 'landscape' : 'portrait'}; margin: 0.25in; }
            html, body { margin: 0; padding: 0; height: 100%; background: #fff; }
            body { display: flex; align-items: center; justify-content: center; }
            img { max-width: 100%; max-height: 100vh; object-fit: contain; }
        </style></head><body><img src="${escapeHtml(url)}"></body></html>`);
        doc.close();
        let printImg = doc.querySelector('img');
        let go = () => {
            frame.contentWindow.focus();
            frame.contentWindow.print();
            setTimeout(() => frame.remove(), 60000);
        };
        if (printImg.complete) {
            go();
        }
        else {
            printImg.onload = go;
        }
    };
    img.onerror = () => showError(mantisT('Could not load that picture to print.'));
    img.src = url;
}

/** The printing program Mantis hands pictures to, or '' to use Firefox's printing. */
let mantisPrintProgram = '';

/** Loads the printing program setting from the server. */
function mantisLoadPrintProgram() {
    genericRequest('MantisGetPrintProgram', {}, data => {
        mantisPrintProgram = data.program || '';
        getRequiredElementById('mantis_print_program').value = mantisPrintProgram;
    }, 0, () => { });
}

/** Saves the printing program setting. */
function mantisSavePrintProgram() {
    let status = getRequiredElementById('mantis_print_status');
    let program = getRequiredElementById('mantis_print_program').value.trim();
    status.innerText = mantisT('Saving...');
    genericRequest('MantisSetPrintProgram', { 'program': program }, () => {
        mantisPrintProgram = program.replace(/^"|"$/g, '');
        status.innerText = program == '' ? 'Saved. Print will use Firefox.' : 'Saved. Print will open your printing program.';
    }, 0, (e) => {
        status.innerText = `${e}`;
    });
}

/** Turns a picture address into its path inside the output folder, or null if it isn't one. */
function mantisOutputPathFor(src) {
    let path = decodeURIComponent(new URL(src, window.location.href).pathname).replace(/^\/+/, '');
    let prefix = `${getImageOutPrefix()}/`;
    return path.startsWith(prefix) ? path.substring(prefix.length) : null;
}

/** Print button: hands the picture to the printing program if one is set, otherwise prints from Firefox. */
function mantisPrint(src) {
    let outPath = mantisPrintProgram ? mantisOutputPathFor(src) : null;
    if (!outPath) {
        mantisPrintImage(src);
        return;
    }
    genericRequest('MantisPrintWithProgram', { 'path': outPath }, async (data) => {
        if (!data.store_app) {
            doNoticePopover(mantisT('Opening in your printing program...'), 'notice-pop-green');
            return;
        }
        let copied = false;
        try {
            await navigator.clipboard.writeText(data.file);
            copied = true;
        }
        catch (e) {
            // Clipboard not allowed; show the location instead.
        }
        if (copied) {
            doNoticePopover(mantisT('Opening your printing program. The picture\'s location is copied: paste it with Ctrl+V when you pick the file.'), 'notice-pop-green');
        }
        else {
            prompt(mantisT('Opening your printing program. Copy this location to find the picture:'), data.file);
        }
    }, 0, (e) => {
        showError(`${e} Printing from Firefox instead.`);
        mantisPrintImage(src);
    });
}

/** Download button: opens a Windows Save As window so you pick the folder (and name), then saves a copy there. */
function mantisDownloadCopy(src) {
    let outPath = mantisOutputPathFor(src);
    if (!outPath) {
        // Not a saved picture (eg still a preview), so let Firefox download it.
        let link = document.createElement('a');
        link.href = src;
        link.download = '';
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
    }
    doNoticePopover(mantisT('Pick where to save it in the window that opens...'), 'notice-pop-green');
    genericRequest('MantisSaveCopyAs', { 'path': outPath }, data => {
        if (data.cancelled) {
            return;
        }
        doNoticePopover(mantisT('Saved a copy to') + ` ${data.file}`, 'notice-pop-green');
    }, 0, (e) => {
        showError(`${e}`);
    });
}

registerMediaButton('Print', (src) => mantisPrint(src), 'Prints this picture, fitted to the page', ['image'], true, true);
registerMediaButton('Download', (src) => mantisDownloadCopy(src), 'Saves a copy of this picture wherever you pick', ['image'], true, true);
registerMediaButton('Send to Edit', (src) => mantisSendToEdit(src), 'Opens this picture in the Mantis Edit tab', ['image'], true, true);

// ---------------- Legend for the progress bars ----------------

/** Puts a small key on the far right of the bottom tab row, saying what the two progress bars mean. Not a tab: just a label that sits there. */
function mantisPlaceProgressLegend() {
    try {
        let tabs = document.getElementById('bottombartabcollection');
        let bar = document.getElementById('t2i_bottom_bar');
        if (!tabs || !bar) {
            return;
        }
        let legend = document.getElementById('mantis_progress_legend');
        if (!legend) {
            legend = createDiv('mantis_progress_legend', 'mantis-progress-legend');
            legend.innerHTML = `<span class="mantis-legend-swatch mantis-legend-overall"></span><span class="mantis-legend-overall-text"></span><span class="mantis-legend-swatch mantis-legend-current"></span><span class="mantis-legend-current-text"></span>`;
            legend.querySelector('.mantis-legend-overall-text').innerText = mantisT('Whole picture');
            legend.querySelector('.mantis-legend-current-text').innerText = mantisT('Current step');
            legend.title = mantisT('What the two bars on a picture being made mean');
            // Hidden copies of the real bars, so the key always matches the theme's colours.
            let sample = createDiv(null, 'image-preview-progress-inner mantis-legend-sample');
            sample.innerHTML = `<div class="image-preview-progress-overall"></div><div class="image-preview-progress-current"></div>`;
            legend.appendChild(sample);
            bar.appendChild(legend);
        }
        // Copy the colours from the hidden bars, so switching themes updates the key too.
        let sample = legend.querySelector('.mantis-legend-sample');
        for (let [from, to] of [['.image-preview-progress-overall', '.mantis-legend-overall'], ['.image-preview-progress-current', '.mantis-legend-current']]) {
            let style = getComputedStyle(sample.querySelector(from));
            let swatch = legend.querySelector(to);
            if (swatch.style.backgroundColor != style.backgroundColor) {
                swatch.style.backgroundColor = style.backgroundColor;
            }
            if (swatch.style.boxShadow != style.boxShadow) {
                swatch.style.boxShadow = style.boxShadow;
            }
        }
        // Line it up with the tab row, on the far right.
        let top = tabs.offsetTop + Math.round((tabs.offsetHeight - legend.offsetHeight) / 2);
        if (legend.style.top != `${top}px`) {
            legend.style.top = `${top}px`;
        }
        legend.style.display = tabs.offsetHeight > 0 ? '' : 'none';
    }
    catch (e) {
        console.log('Mantis progress legend: ' + e);
    }
}
setInterval(mantisPlaceProgressLegend, 1000);

// ---------------- Filter the Models and LoRAs lists by base (SDXL, Illustrious, Pony, Flux...) ----------------

/** Lists that get a base filter. Same ones as the favourites. */
let mantisBaseTargets = [
    { id: 'modelbrowser', type: 'Stable-Diffusion', wrapper: () => typeof sdModelBrowser != 'undefined' ? sdModelBrowser : null },
    { id: 'sdlorabrowser', type: 'LoRA', wrapper: () => typeof sdLoraBrowser != 'undefined' ? sdLoraBrowser : null }
];

/** For each list, the base of each model by name, and the bases seen. */
let mantisBaseByName = {};

/**
 * Works out a model's base. The model file itself only says "SDXL" for Illustrious, Pony and NoobAI,
 * so those are spotted from the name, tags and description.
 */
function mantisModelBase(data) {
    let helpers = typeof modelsHelpers != 'undefined' ? modelsHelpers : null;
    // Illustrious, NoobAI and Pony are all built on SDXL, so only an SDXL model (or one of unknown type) can be one of them.
    // A Flux or Krea model that merely mentions Illustrious in its notes stays where it belongs.
    let couldBeXlFamily = !data.compat_class || data.compat_class == 'stable-diffusion-xl-v1';
    if (couldBeXlFamily) {
        let text = `${data.name || ''} ${data.title || ''} ${data.tags || ''} ${data.description || ''} ${data.usage_hint || ''} ${data.merged_from || ''}`.toLowerCase();
        if (/illustrious|noobai|noob-ai|\bnoob\b/.test(text)) {
            return 'Illustrious';
        }
        if (/\bpony\b|ponyxl|pony diffusion/.test(text)) {
            return 'Pony';
        }
    }
    let compat = helpers && data.compat_class ? helpers.compatClasses[data.compat_class] : null;
    if (compat && compat.shortCode) {
        return compat.shortCode;
    }
    let arch = helpers && data.architecture ? helpers.modelClasses[data.architecture] : null;
    if (arch && arch.name) {
        return arch.name.replace(/\s*\/?\s*LoRA$/i, '');
    }
    return mantisT('Unknown');
}

/** The base chosen in a list's filter, or '' for all. */
function mantisBaseChoice(type) {
    try {
        return localStorage.getItem(`mantis_base_filter_${type}`) || '';
    }
    catch (e) {
        return '';
    }
}

/** Hooks into each list so every model's base is noted when its card is made, then redraws once. */
function mantisHookBaseFilters() {
    for (let target of mantisBaseTargets) {
        let wrapper = target.wrapper();
        if (!wrapper || !wrapper.modelDescribeCallbacks || wrapper.mantisBaseHooked) {
            continue;
        }
        wrapper.mantisBaseHooked = true;
        mantisBaseByName[target.type] = {};
        wrapper.modelDescribeCallbacks.push((result, model) => {
            try {
                if (model && model.data) {
                    mantisBaseByName[target.type][model.name] = mantisModelBase(model.data);
                }
            }
            catch (e) {
                console.log('Mantis base filter: ' + e);
            }
        });
        try {
            if (wrapper.browser && wrapper.browser.rerender) {
                wrapper.browser.rerender();
            }
        }
        catch (e) {
            console.log('Mantis base filter: ' + e);
        }
    }
}

/** Keeps the base dropdown and the hidden cards in step for one list. */
function mantisUpdateBaseFilter(target) {
    let wrapper = target.wrapper();
    if (!wrapper || !wrapper.browser || !wrapper.browser.contentDiv) {
        return;
    }
    let browser = wrapper.browser;
    let bases = mantisBaseByName[target.type] || {};
    let choice = mantisBaseChoice(target.type);
    let header = browser.headerBar || document.getElementById(`${target.id}-header`);
    if (header) {
        let select = header.querySelector('.mantis-base-filter:not(.mantis-kind-filter)');
        if (!select) {
            select = document.createElement('select');
            select.className = 'mantis-base-filter';
            select.title = mantisT('Show only models made for one base, like Illustrious or Flux');
            select.addEventListener('change', () => {
                try {
                    localStorage.setItem(`mantis_base_filter_${target.type}`, select.value);
                }
                catch (e) {
                    // Just won't be remembered.
                }
                mantisWatchBaseFilters();
            });
            let favButton = header.querySelector('.mantis-favorites-button');
            if (favButton) {
                favButton.after(select);
            }
            else {
                header.prepend(select);
            }
        }
        let seen = [...new Set(Object.values(bases))].sort((a, b) => a.localeCompare(b));
        if (choice && !seen.includes(choice)) {
            seen.push(choice);
        }
        let wanted = ['', ...seen];
        let have = [...select.options].map(o => o.value);
        if (wanted.join('|') != have.join('|')) {
            select.innerHTML = '';
            for (let base of wanted) {
                let option = document.createElement('option');
                option.value = base;
                option.innerText = base == '' ? mantisT('All bases') : base;
                select.appendChild(option);
            }
        }
        if (select.value != choice) {
            select.value = choice;
        }
        select.classList.toggle('mantis-base-filter-on', choice != '');
    }
    for (let card of browser.contentDiv.children) {
        if (!card.dataset || !card.dataset.name) {
            continue;
        }
        let base = bases[card.dataset.name];
        let hide = choice != '' && base != null && base != choice;
        card.classList.toggle('mantis-base-hidden', hide);
    }
}

/** Runs every so often, since the lists rebuild themselves. Never lets an error reach the rest of the page. */
function mantisWatchBaseFilters() {
    try {
        mantisHookBaseFilters();
    }
    catch (e) {
        console.log('Mantis base filter: ' + e);
    }
    for (let target of mantisBaseTargets) {
        try {
            mantisUpdateBaseFilter(target);
        }
        catch (e) {
            console.log('Mantis base filter: ' + e);
        }
    }
}
setInterval(mantisWatchBaseFilters, 1500);

// ---------------- Show all models, only picture models, or only video models, in the Models and LoRAs lists ----------------

/** For each list, the compatibility class ID of each model by name. */
let mantisCompatByName = {};

/** Returns 'video' or 'picture' for a model, or null when its kind isn't known. Unknown models are never hidden. */
function mantisModelKind(compatId) {
    let compat = compatId && typeof modelsHelpers != 'undefined' ? modelsHelpers.compatClasses[compatId] : null;
    if (!compat || compat.isAudioModel) {
        return null;
    }
    // The Cosmos Predict2 "t2i" classes are marked as video, but they make pictures.
    if (compat.id.includes('-t2i-')) {
        return 'picture';
    }
    return compat.isText2Video || compat.isImage2Video ? 'video' : 'picture';
}

/** The kind chosen for a list: 'picture', 'video', or '' for all. */
function mantisKindChoice(type) {
    try {
        return localStorage.getItem(`mantis_kind_filter_${type}`) || '';
    }
    catch (e) {
        return '';
    }
}

/** Hooks into one list so each model's compatibility class is noted when its card is made, then redraws once. */
function mantisHookKindFilter(target) {
    let wrapper = target.wrapper();
    if (!wrapper || !wrapper.modelDescribeCallbacks || wrapper.mantisKindHooked) {
        return;
    }
    wrapper.mantisKindHooked = true;
    mantisCompatByName[target.type] = {};
    wrapper.modelDescribeCallbacks.push((result, model) => {
        if (model && model.data) {
            mantisCompatByName[target.type][model.name] = model.data.compat_class;
        }
    });
    if (wrapper.browser && wrapper.browser.rerender) {
        wrapper.browser.rerender();
    }
}

/** Keeps the All / Pictures / Video dropdown and the hidden cards in step for one list. */
function mantisUpdateKindFilter(target) {
    let wrapper = target.wrapper();
    if (!wrapper || !wrapper.browser || !wrapper.browser.contentDiv) {
        return;
    }
    let browser = wrapper.browser;
    let choice = mantisKindChoice(target.type);
    let header = browser.headerBar || document.getElementById(`${target.id}-header`);
    if (header) {
        let select = header.querySelector('.mantis-kind-filter');
        if (!select) {
            select = document.createElement('select');
            select.className = 'mantis-base-filter mantis-kind-filter';
            select.title = mantisT('Show everything, only models that make pictures, or only models that make video');
            for (let [value, label] of [['', 'Pictures and video'], ['picture', 'Pictures only'], ['video', 'Video only']]) {
                let option = document.createElement('option');
                option.value = value;
                option.innerText = mantisT(label);
                select.appendChild(option);
            }
            select.addEventListener('change', () => {
                try {
                    localStorage.setItem(`mantis_kind_filter_${target.type}`, select.value);
                }
                catch (e) {
                    // Just won't be remembered.
                }
                mantisWatchKindFilters();
            });
            let baseSelect = header.querySelector('.mantis-base-filter:not(.mantis-kind-filter)');
            if (baseSelect) {
                baseSelect.before(select);
            }
            else {
                header.prepend(select);
            }
        }
        if (select.value != choice) {
            select.value = choice;
        }
        select.classList.toggle('mantis-base-filter-on', choice != '');
    }
    let compats = mantisCompatByName[target.type] || {};
    for (let card of browser.contentDiv.children) {
        if (!card.dataset || !card.dataset.name) {
            continue;
        }
        let kind = mantisModelKind(compats[card.dataset.name]);
        card.classList.toggle('mantis-kind-hidden', choice != '' && kind != null && kind != choice);
    }
}

/** Runs every so often, since the lists rebuild themselves. Never lets an error reach the rest of the page. */
function mantisWatchKindFilters() {
    for (let target of mantisBaseTargets) {
        try {
            mantisHookKindFilter(target);
            mantisUpdateKindFilter(target);
        }
        catch (e) {
            console.log('Mantis kind filter: ' + e);
        }
    }
}
setInterval(mantisWatchKindFilters, 1500);

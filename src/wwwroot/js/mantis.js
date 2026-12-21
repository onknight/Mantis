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

document.addEventListener('DOMContentLoaded', () => {
    mantisHideComfyWorkflowTab();
    let tabButton = document.getElementById('mantisedittabbutton');
    if (tabButton) {
        tabButton.addEventListener('shown.bs.tab', () => mantisEnsureEditor());
    }
});

registerMediaButton('Send to Edit', (src) => mantisSendToEdit(src), 'Opens this picture in the Mantis Edit tab', ['image'], true, true);

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { listHistory, saveHistory, deleteHistory, clearHistory } from "./history.mjs";

const ORIGINAL = "Original prompt";
const PREVIEW = "Preview layout";
const GENERATE = "Generate approved layout";
const DRAFT_ID = /^[0-9a-f]{64}$/;
const pendingPreviews = new Map();
const UI_VERSION = "1.1.4";
const REVIEW_TYPE = "MossLayoutDraftPreview";
const FRAME = "#303030";
const SURFACE = "#000000";
const HEADER = SURFACE;
const ACCENT = "#dbff37";
const railWidth = node => node.properties?.moss_layout_history_key ? 245 : 115;
const ICONS = {
    layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11"/>',
    expand: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
    code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-14-4 16"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    clear: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    frame: '<path d="M9 3H3v6m12-6h6v6m0 6v6h-6M3 15v6h6"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
};

function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

function widget(node, name) {
    return node?.widgets?.find((candidate) => candidate.name === name);
}

function writeWidget(node, name, value) {
    const entry = widget(node, name);
    if (!entry) throw new Error(`Missing MOSS Layout control: ${name}`);
    entry.value = value;
    entry.callback?.(value);
}

function nodesOfType(graph, type) {
    return graph?._nodes?.filter((node) => node.comfyClass === type || node.type === type) ?? [];
}

function hostFor(review) {
    const index = review.inputs?.findIndex(({ name }) => name === "mode") ?? -1;
    let source = index >= 0 ? review.getInputNode?.(index) : undefined;
    const seen = new Set();
    while (source?.type === "GetNode" && !seen.has(source)) {
        seen.add(source);
        source = source.findSetter?.(source.graph)?.getInputNode?.(0);
    }
    return source;
}

function controlsFor(review) {
    const [controls] = nodesOfType(hostFor(review)?.subgraph, "MossLayoutControls");
    return controls;
}

function reviewKey(review) {
    return JSON.stringify([review.graph?.id, hostFor(review)?.id, review.id]);
}

function reviewFor(controls, host) {
    const root = controls.graph?.rootGraph ?? app.rootGraph;
    const matches = nodesOfType(root, "MossLayoutDraftPreview")
        .filter((review) => controlsFor(review) === controls && (!host || hostFor(review) === host));
    if (matches.length !== 1) throw new Error("Connect one MOSS Layout Draft Preview to this layout subgraph.");
    return matches[0];
}

function layoutEnabled(review) {
    const host = hostFor(review);
    if (host?.properties?.moss_layout_unified) {
        const input = host.inputs?.findIndex(({ name }) => name === "select") ?? -1;
        const linked = input >= 0 && host.inputs[input].link != null;
        const selection = linked ? widget(host.getInputNode?.(input), "value") : widget(host, "select");
        return Number(selection?.value) === 3;
    }
    const index = host?.inputs?.findIndex(({ name }) => name === "layout_enabled") ?? -1;
    if (index < 0) return undefined;
    const isConnected = host.isInputConnected?.(index) ?? host.inputs[index].link != null;
    if (!isConnected) return widget(host, "layout_enabled")?.value;
    // When linked to a dynamic node, the backend evaluates the effective value.
    const inputNode = host.getInputNode?.(index);
    if (inputNode?.type === "PrimitiveBoolean" || inputNode?.comfyClass === "PrimitiveBoolean") {
        return widget(inputNode, "value")?.value;
    }
    return undefined;
}

function requireEnabled(review) {
    if (layoutEnabled(review) === false) {
        if (hostFor(review)?.properties?.moss_layout_unified) {
            throw new Error("Set PROMPTING METHOD to 3 · LAYOUT PROMPTING on #110.");
        }
        throw new Error("Turn on AUTO LAYOUT ON/OFF on the PROMPTING subgraph before previewing or approving.");
    }
}

function redraw(node) {
    node?.graph?.change();
    node?.setDirtyCanvas?.(true, true);
}

function restoreReviewOutput(review) {
    const key = String(review.id);
    const output = review.mossLayoutOutput;
    if (app.nodeOutputs) {
        if (output) app.nodeOutputs[key] = output;
        else delete app.nodeOutputs[key];
    }
    if (app.nodePreviewImages) delete app.nodePreviewImages[key];
}

function resetReview(review, status = "", detail = "") {
    review.mossLayoutDraftId = undefined;
    review.mossLayoutOutput = undefined;
    review.mossLayoutTransient = { status, detail };
    leaveHistory(review);
    restoreReviewOutput(review);
    renderReviewPanel(review, status, detail);
    redraw(review);
}

function clearReview(review, status, detail) {
    pendingPreviews.delete(reviewKey(review));
    const controls = controlsFor(review);
    if (controls) {
        writeWidget(controls, "mode", ORIGINAL);
        writeWidget(controls, "draft_id", "");
        redraw(controls);
    }
    resetReview(review, status, detail);
}

function showPreviewError({ detail }) {
    const type = detail?.node_type;
    if (type !== "MossLayoutPlan" && type !== "MossLayoutDraftPreview") return;
    const requestField = type === "MossLayoutPlan" ? "review_request_id" : "request_id";
    const requestId = detail.current_inputs?.[requestField]?.[0];
    if (typeof requestId !== "string" || !requestId.startsWith("preview:")) return;
    const nodeId = String(detail.node_id);
    for (const review of nodesOfType(app.rootGraph, "MossLayoutDraftPreview")) {
        const controls = controlsFor(review);
        if (!controls || layoutEnabled(review) === false || pendingPreviews.get(reviewKey(review)) !== requestId) continue;
        const host = hostFor(review);
        const ownsError = type === "MossLayoutPlan"
            ? nodesOfType(host.subgraph, "MossLayoutPlan").some((node) => nodeId === `${host.id}:${node.id}`)
            : nodeId === String(review.id);
        if (!ownsError) continue;
        const message = detail.exception_message?.trim() || "See the ComfyUI console for the traceback.";
        const title = detail.exception_type || "Execution error";
        clearReview(review, "Preview failed", `${nodeId} ${type}\n${title}\n\n${message}`);
    }
}

async function runAction(action) {
    try {
        await action();
    } catch (error) {
        console.error("[MOSS Layout]", error);
        window.alert(error.message);
    }
}

async function previewLayout(controls, host) {
    const review = reviewFor(controls, host);
    requireEnabled(review);
    resetReview(review, "Queued");
    const requestId = `preview:${globalThis.crypto?.randomUUID?.() ?? Date.now() + ":" + Math.random()}`;
    const key = reviewKey(review);
    pendingPreviews.set(key, requestId);
    writeWidget(controls, "mode", PREVIEW);
    writeWidget(controls, "draft_id", requestId);
    redraw(controls);

    const promptNodes = review.graph._nodes.filter((node) => node.properties?.moss_layout_prompt_preview && !node.mode);
    const targets = [review, ...promptNodes].map((node) => String(node.id));
    if (await app.queuePrompt(0, 1, targets) === false && pendingPreviews.get(key) === requestId) {
        const activeReview = app.rootGraph?.getNodeById(review.id);
        if (activeReview && reviewKey(activeReview) === key) {
            clearReview(activeReview, "Queue rejected", "ComfyUI did not accept the preview. Check the queue error before retrying.");
        } else pendingPreviews.delete(key);
    }
}

async function approveAndGenerate(controls, host) {
    const review = reviewFor(controls, host);
    requireEnabled(review);
    if (review.mossLayoutPanel?.archive?.selected) {
        throw new Error("Return to LIVE PREVIEW before approving.");
    }
    const draftId = widget(controls, "draft_id")?.value;
    if (!DRAFT_ID.test(draftId ?? "") ||
        (review.mossLayoutDraftId && review.mossLayoutDraftId !== draftId)) {
        const message = "A finished layout is required before approving. Check #6075 Regions for the preview result.";
        app.extensionManager?.toast?.add({ severity: "warn", summary: "MOSS Layout", detail: message });
        console.warn("[MOSS Layout]", message);
        return;
    }
    writeWidget(controls, "mode", GENERATE);
    redraw(controls);
    // The full queue includes image outputs and the original prompt preview nodes.
    await app.queuePrompt(0, 1);
}

const reviewActions = [
    ["preview_layout_trigger", "1. Preview Layout", previewLayout],
    ["approve_generate_trigger", "2. Approve & Generate", approveAndGenerate],
];
const boundHosts = new WeakSet();
const boundActionWidgets = new WeakSet();

function addReviewButton(node, name, label, action) {
    const button = node.addWidget("button", name, undefined, () => runAction(action), { serialize: false });
    button.serialize = false;
    button.label = label;
    const slot = node.inputs?.find((input) => input.name === name);
    if (slot) slot.widget = { name };
    // The boundary link exposes a command, so it does not disable the child button.
    Object.defineProperties(button, {
        connectionSuppressed: { configurable: true, get: () => false, set() {} },
        computedDisabled: { configurable: true, get: () => button.disabled, set() {} },
    });
    // Render the action with LiteGraph's button drawing in the connected child row.
    button.draw = function (ctx, _node, width, _y, _height, lowQuality) {
        this.drawWidget(ctx, { width, showText: !lowQuality });
    };
}

function actionControls(host, name) {
    const slot = host.inputs?.findIndex((input) => input.name === name) ?? -1;
    if (slot < 0 || !host.subgraph) return undefined;
    const links = host.resolveSubgraphInputLinks?.(slot) ?? [];
    return links.find(({ input, inputNode }) => input?.name === name &&
        (inputNode?.comfyClass === "MossLayoutControls" || inputNode?.type === "MossLayoutControls"))?.inputNode;
}

function exposeReviewActions(host) {
    if (!host?.subgraph || boundHosts.has(host) ||
        !host.inputs?.some((input) => reviewActions.some(([name]) => name === input.name))) return;
    const widgets = Object.getOwnPropertyDescriptor(host, "widgets");
    if (!widgets?.get || !widgets.configurable) return;
    boundHosts.add(host);
    const serialize = host.serialize;
    host.serialize = function (...args) {
        const data = serialize.apply(this, args);
        // ComfyUI clones the exported workflow on import. The promoted box editor
        // exposes its array through a reactive store, so export it as plain JSON.
        if (Array.isArray(data.widgets_values)) {
            data.widgets_values = data.widgets_values.map((value) =>
                Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : value);
        }
        return data;
    };
    // Both renderers read this accessor. Rebind whenever the frontend recreates a projection.
    Object.defineProperty(host, "widgets", {
        ...widgets,
        get() {
            const current = widgets.get.call(this);
            for (const [name, label, action] of reviewActions) {
                const button = current.find((item) => item.name === name && item.type === "button");
                if (!button || boundActionWidgets.has(button)) continue;
                button.callback = () => runAction(() => {
                    const controls = actionControls(host, name);
                    if (!controls) throw new Error(`Reconnect the ${label} trigger to MOSS Layout Review Controls.`);
                    return action(controls, host);
                });
                boundActionWidgets.add(button);
            }
            return current;
        },
    });
    // Also bind the projections created during the initial graph configuration.
    void host.widgets;
}

function renderReviewPanel(review, status, detail = "", image, draftId, info, json) {
    const ui = review.mossLayoutPanel;
    if (!ui) return;
    ui.panel.dataset.status = status === "Ready" || status === "History" ? "ready" : status === "Queued" ? "queued" : detail ? "error" : "idle";
    ui.status.textContent = (status || "Awaiting preview").toUpperCase();
    const dimensions = Number.isInteger(info?.width) && Number.isInteger(info?.height)
        ? `${info.width} × ${info.height}` : "";
    ui.dimensions.textContent = dimensions;
    ui.dimensions.hidden = !dimensions;
    const count = Number.isInteger(info?.region_count) ? info.region_count : null;
    ui.count.textContent = count === null ? "" : `${count} ${count === 1 ? "REGION" : "REGIONS"}`;
    ui.count.hidden = count === null;
    ui.copyText = detail;
    ui.copyFeedback.textContent = "";
    ui.copy.disabled = !detail;
    ui.clear.disabled = !status && !detail;
    ui.expand.disabled = true;
    ui.lightbox?.close();
    ui.draft.textContent = draftId ? draftId.slice(0, 10) : "";
    ui.draft.title = draftId ? `Draft ID: ${draftId}` : "";
    ui.draft.hidden = !draftId;
    ui.regions.textContent = detail || (image ? "No region text." : "Layout regions will appear here.");
    ui.regions.scrollTop = 0;
    ui.json.raw = typeof json === "string" ? json : "";
    let formattedJson = ui.json.raw;
    if (formattedJson) {
        try {
            formattedJson = JSON.stringify(JSON.parse(formattedJson), null, 2);
        } catch {
            // Preserve the server payload if an older server sends a different format.
        }
    }
    ui.json.pre.textContent = formattedJson || "Final JSON appears after layout preview.";
    ui.json.pre.scrollTop = 0;
    ui.syncScroll();
    ui.json.copy.disabled = !formattedJson;
    ui.json.expand.disabled = !formattedJson;
    ui.json.feedback.textContent = "";
    ui.placeholder.textContent = status === "Queued" ? "Generating preview…" : "No layout preview";
    ui.emptyState.hidden = false;
    ui.image.hidden = true;
    ui.image.removeAttribute("src");
    const imageUrl = typeof image === "string" ? image : previewImageUrl(image);
    if (imageUrl) {
        ui.placeholder.textContent = "Loading preview…";
        ui.image.src = imageUrl;
    }
    if (ui.archive) {
        ui.archive.preview.disabled = status === "Queued" || pendingPreviews.has(reviewKey(review));
        ui.archive.approve.disabled = status !== "Ready";
    }
}

function previewImageUrl(image) {
    if (!image?.filename) return null;
    const query = new URLSearchParams({
        filename: image.filename, subfolder: image.subfolder || "", type: image.type || "temp",
    });
    return api.apiURL(`/view?${query}`);
}

function leaveHistory(review) {
    const archive = review.mossLayoutPanel?.archive;
    if (!archive) return;
    archive.selected = "";
    if (archive.imageUrl) URL.revokeObjectURL(archive.imageUrl);
    archive.imageUrl = null;
    renderHistoryList(review);
}

function showLiveReview(review) {
    leaveHistory(review);
    const output = review.mossLayoutOutput;
    if (output) {
        renderReviewPanel(review, "Ready", output.moss_layout_legend?.[0], output.images?.[0],
            review.mossLayoutDraftId, output.moss_layout_info?.[0], output.moss_layout_json?.[0]);
    } else if (pendingPreviews.has(reviewKey(review))) {
        renderReviewPanel(review, "Queued");
    } else {
        const { status = "", detail = "" } = review.mossLayoutTransient || {};
        renderReviewPanel(review, status, detail);
    }
}

function showArchivedReview(review, record) {
    leaveHistory(review);
    const archive = review.mossLayoutPanel.archive;
    archive.selected = record.id;
    archive.imageUrl = URL.createObjectURL(record.image);
    renderReviewPanel(review, "History", record.legend, archive.imageUrl, record.draftId, record.info, record.json);
    renderHistoryList(review);
}

function renderHistoryList(review) {
    const archive = review.mossLayoutPanel.archive;
    archive.list.replaceChildren();
    archive.live.setAttribute("aria-pressed", String(!archive.selected));
    const addOption = (id, label, action, title = "", draft = "") => {
        const entry = document.createElement("button");
        entry.type = "button";
        entry.className = "moss-history-option";
        const name = document.createElement("span");
        name.textContent = label;
        entry.append(name);
        if (draft) {
            const hash = document.createElement("small");
            hash.textContent = draft;
            entry.append(hash);
        }
        entry.title = title;
        entry.setAttribute("aria-pressed", String(archive.selected === id));
        entry.addEventListener("click", () => {
            setHistoryDropdown(archive, false);
            action();
        });
        archive.list.append(entry);
    };
    const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "medium" });
    for (const record of archive.records) {
        addOption(record.id, dateFormat.format(record.created), () => showArchivedReview(review, record),
            `${record.info?.width ?? ""} × ${record.info?.height ?? ""} · ${record.draftId.slice(0, 10)}`,
            record.draftId.slice(0, 8));
    }
    archive.syncScroll();
    archive.count.textContent = String(archive.records.length);
    archive.clearSelection.disabled = !archive.selected;
    archive.clearAll.disabled = archive.records.length === 0;
}

function updateHistory(review, operation) {
    const archive = review.mossLayoutPanel.archive;
    archive.work = archive.work.then(async () => {
        await operation?.(archive);
        archive.records = await listHistory(archive.scope);
        archive.message.textContent = "";
        renderHistoryList(review);
    }).catch(error => {
        console.error("[MOSS Layout] History", error);
        archive.message.textContent = "HISTORY IS UNAVAILABLE";
    });
    return archive.work;
}

function rememberPreview(review, output) {
    if (!review.mossLayoutPanel?.archive) return;
    const url = previewImageUrl(output.images?.[0]);
    if (!url) return;
    const record = {
        id: output.moss_layout_request[0],
        draftId: output.moss_layout_draft[0],
        legend: output.moss_layout_legend?.[0] || "",
        json: output.moss_layout_json?.[0] || "",
        info: output.moss_layout_info?.[0],
        created: Date.now(),
    };
    updateHistory(review, async archive => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not cache preview image (${response.status}).`);
        await saveHistory({ ...record, scope: archive.scope, image: await response.blob() });
    });
}

function setHistoryDropdown(archive, open) {
    archive.dropdown.hidden = !open;
    archive.toggle.setAttribute("aria-expanded", String(open));
    if (open) archive.syncScroll();
}

function enableReviewSidebar(review) {
    const ui = review.mossLayoutPanel;
    const scope = review.properties?.moss_layout_history_key;
    if (!ui || !scope || ui.archive) return;
    const sidebar = document.createElement("aside");
    sidebar.className = "moss-review-sidebar";
    sidebar.setAttribute("aria-label", "MOSS layout controls");
    sidebar.innerHTML = `
        <button type="button" class="moss-history-toggle" aria-expanded="false">
            ${icon("layers")} <span>HISTORY</span><span data-history-count>0</span><span aria-hidden="true">▾</span>
        </button>
        <div class="moss-history-dropdown" hidden>
            <button type="button" class="moss-history-option moss-history-live">LIVE PREVIEW</button>
            <div class="moss-history-scroll-area moss-layout-scroll-area">
                <div class="moss-history-list" aria-label="Completed previews" tabindex="0" data-capture-wheel="true"></div>
                <input class="moss-layout-scroll" type="range" min="0" max="0" step="1" value="0"
                    aria-label="Scroll history" aria-orientation="vertical">
            </div>
        </div>
        <div class="moss-history-tools">
            <button type="button" data-clear-selection>CLEAR SELECTION</button>
            <button type="button" data-clear-history>CLEAR ALL</button>
        </div>
        <span class="moss-history-message" role="status"></span>
        <div class="moss-review-actions">
            <button type="button" data-preview-action>${icon("layout")} PREVIEW LAYOUT</button>
            <button type="button" data-approve-action>${icon("frame")} APPROVE &amp; GENERATE</button>
        </div>`;
    const archive = ui.archive = {
        scope, selected: "", records: [], work: Promise.resolve(),
        toggle: sidebar.querySelector(".moss-history-toggle"),
        dropdown: sidebar.querySelector(".moss-history-dropdown"),
        live: sidebar.querySelector(".moss-history-live"),
        list: sidebar.querySelector(".moss-history-list"),
        count: sidebar.querySelector("[data-history-count]"),
        message: sidebar.querySelector(".moss-history-message"),
        clearSelection: sidebar.querySelector("[data-clear-selection]"),
        clearAll: sidebar.querySelector("[data-clear-history]"),
        preview: sidebar.querySelector("[data-preview-action]"),
        approve: sidebar.querySelector("[data-approve-action]"),
    };
    ui.widget.dataset.sidebar = "";
    ui.widget.prepend(sidebar);
    archive.approve.disabled = !review.mossLayoutDraftId;
    archive.syncScroll = bindReviewScroller(archive.list);
    ui.scrollObserver.observe(archive.list);
    archive.toggle.addEventListener("click", () => {
        const open = archive.dropdown.hidden;
        setHistoryDropdown(archive, open);
        if (open) updateHistory(review);
    });
    archive.live.addEventListener("click", () => {
        setHistoryDropdown(archive, false);
        showLiveReview(review);
    });
    archive.clearSelection.addEventListener("click", () => {
        const id = archive.selected;
        if (!id) return;
        updateHistory(review, async state => {
            await deleteHistory(state.scope, id);
            if (state.selected === id) showLiveReview(review);
        });
    });
    archive.clearAll.addEventListener("click", () => {
        if (!window.confirm("Clear all remembered previews for this node?")) return;
        updateHistory(review, async state => {
            await clearHistory(state.scope);
            if (state.selected) showLiveReview(review);
        });
    });
    const invoke = action => runAction(() => {
        const host = hostFor(review);
        const controls = controlsFor(review);
        if (!controls) throw new Error("Connect the MOSS layout review controls to #6075.");
        return action(controls, host);
    });
    archive.preview.addEventListener("click", () => invoke(previewLayout));
    archive.approve.addEventListener("click", () => invoke(approveAndGenerate));
    for (const event of ["pointerdown", "mousedown", "touchstart", "touchmove", "keydown"]) {
        sidebar.addEventListener(event, event => event.stopPropagation());
    }
    renderHistoryList(review);
    updateHistory(review);
}

function openReviewDialog(ui, label, markup) {
    if (ui.lightbox?.open) return null;
    const dialog = document.createElement("dialog");
    dialog.className = "moss-preview-dialog";
    dialog.setAttribute("aria-label", label);
    dialog.innerHTML = markup;
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
        dialog.remove();
        if (ui.lightbox === dialog) ui.lightbox = null;
    }, { once: true });
    ui.lightbox = dialog;
    document.body.appendChild(dialog);
    dialog.showModal();
    return dialog;
}

function openPreview(ui) {
    const url = ui.image.getAttribute("src");
    if (!url || !ui.image.naturalWidth) return;
    const dialog = openReviewDialog(ui, "Bounding box preview", `
        <header>
            <strong>${icon("frame")} Bounding box preview</strong>
            <div class="moss-preview-dialog-tools">
                <button type="button" data-scale="fit" aria-pressed="true" autofocus>Fit</button>
                <button type="button" data-scale="actual" aria-pressed="false">100%</button>
                <button type="button" data-close aria-label="Close preview" title="Close preview">${icon("close")}<span>CLOSE</span></button>
            </div>
        </header>
        <div class="moss-preview-dialog-view" tabindex="0"><img alt="Layout bounding boxes"></div>`);
    if (!dialog) return;
    const [fit, actual] = dialog.querySelectorAll("[data-scale]");
    for (const button of [fit, actual]) {
        button.addEventListener("click", () => {
            const useActual = button === actual;
            dialog.classList.toggle("is-actual-size", useActual);
            fit.setAttribute("aria-pressed", String(!useActual));
            actual.setAttribute("aria-pressed", String(useActual));
        });
    }
    dialog.querySelector("img").src = url;
}

function openJson(ui) {
    if (!ui.json.raw) return;
    const dialog = openReviewDialog(ui, "Final JSON prompt", `
        <header>
            <strong>${icon("code")} FINAL JSON</strong>
            <div class="moss-preview-dialog-tools">
                <span data-feedback role="status"></span>
                <button type="button" data-copy aria-label="Copy JSON prompt" title="Copy JSON prompt">${icon("copy")}<span>COPY</span></button>
                <button type="button" data-close aria-label="Close JSON" title="Close JSON">${icon("close")}<span>CLOSE</span></button>
            </div>
        </header>
        <pre class="moss-json-dialog-content" tabindex="0" aria-label="Final JSON prompt"></pre>`);
    if (!dialog) return;
    const pre = dialog.querySelector("pre");
    const feedback = dialog.querySelector("[data-feedback]");
    pre.textContent = ui.json.pre.textContent;
    dialog.querySelector("[data-copy]").addEventListener("click", () => copyText(() => ui.json.raw, pre, feedback));
    pre.focus();
}

async function copyText(currentValue, display, feedback) {
    const value = currentValue();
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        if (currentValue() === value) feedback.textContent = "Copied";
    } catch {
        if (currentValue() !== value) return;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(display);
        selection?.removeAllRanges();
        selection?.addRange(range);
        display.focus();
        feedback.textContent = "Press Ctrl+C";
    }
}

function scrollReviewText(event) {
    // ComfyUI's canvas captures wheel events before they reach the widget.
    const region = event.target instanceof Element &&
        event.target.closest(".moss-layout-scroll-area")?.querySelector("pre, .moss-history-list");
    if (!region || event.ctrlKey || event.metaKey || event.deltaY === 0) return;
    event.stopPropagation();
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? region.clientHeight : 1;
    region.scrollTop += event.deltaY * unit;
}

function bindReviewScroller(text) {
    const bar = text.parentElement.querySelector(".moss-layout-scroll");
    const sync = () => {
        const max = Math.max(0, text.scrollHeight - text.clientHeight);
        bar.max = String(max);
        bar.value = String(text.scrollTop);
        bar.disabled = max === 0;
    };
    text.addEventListener("scroll", sync);
    bar.addEventListener("input", () => { text.scrollTop = Number(bar.value); });
    text.addEventListener("keydown", (event) => {
        const positions = {
            Home: 0,
            End: text.scrollHeight,
            ArrowUp: text.scrollTop - 24,
            ArrowDown: text.scrollTop + 24,
            PageUp: text.scrollTop - text.clientHeight,
            PageDown: text.scrollTop + text.clientHeight,
        };
        if (!Object.hasOwn(positions, event.key)) return;
        event.preventDefault();
        text.scrollTop = positions[event.key];
    });
    let touchY;
    text.addEventListener("touchstart", (event) => {
        touchY = event.touches.length === 1 ? event.touches[0].clientY : undefined;
    });
    text.addEventListener("touchmove", (event) => {
        if (touchY === undefined || event.touches.length !== 1) return;
        const nextY = event.touches[0].clientY;
        text.scrollTop += touchY - nextY;
        touchY = nextY;
        event.preventDefault();
    }, { passive: false });
    for (const event of ["touchend", "touchcancel"]) {
        text.addEventListener(event, () => { touchY = undefined; });
    }
    return sync;
}

function paintBox(ctx, x, y, width, height, radius, color, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

function styleCanvasNode(node) {
    // The classic renderer still owns all hit areas, selection and drag interactions.
    node.widgets_start_y = 4;
    node.onDrawBackground = function (ctx) {
        if (this.flags.collapsed) return;
        ctx.save();
        const titleHeight = window.LiteGraph?.NODE_TITLE_HEIGHT ?? 30;
        const titleTop = this.title_mode === 1 ? 0 : -titleHeight;
        paintBox(ctx, 0.5, titleTop + 0.5, this.size[0] - 1, this.size[1] - titleTop - 1, 9, SURFACE, FRAME);
        ctx.fillStyle = FRAME;
        ctx.fillRect(railWidth(this), 9, 1, Math.max(0, this.size[1] - 18));
        const hasSidebar = this.properties?.moss_layout_history_key;
        if (hasSidebar) {
            paintBox(ctx, 11, 6, railWidth(this) - 24, 29, 8, "#202020", "#3a3b43");
            ctx.strokeStyle = "#f3f4f6";
            ctx.lineWidth = 1;
            ctx.strokeRect(20.5, 15.5, 11, 10);
            ctx.beginPath();
            ctx.moveTo(21, 19.5);
            ctx.lineTo(31, 19.5);
            ctx.moveTo(24.5, 20);
            ctx.lineTo(24.5, 25);
            ctx.stroke();
        }
        ctx.font = hasSidebar ? "650 11px system-ui, sans-serif" : "600 10px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = hasSidebar ? "#f3f4f6" : "#acadb2";
        ctx.fillText("INPUTS", hasSidebar ? 39 : 12, hasSidebar ? 20.5 : 24);
        ctx.restore();
    };
    node.onDrawTitleBar = function (ctx, height, [width]) {
        ctx.save();
        const radius = this.flags.collapsed ? 9 : [9, 9, 0, 0];
        paintBox(ctx, 0.5, 0.5 - height, width - 1, height - 1, radius, HEADER, FRAME);
        ctx.restore();
    };
    node.onDrawTitleBox = function (ctx, height) {
        ctx.save();
        const x = height / 2, y = -height / 2;
        paintBox(ctx, x - 8, y - 8, 16, 16, 4, SURFACE, FRAME);
        ctx.translate(x, y);
        if (this.flags.collapsed) ctx.rotate(-Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(-3.5, -1.5);
        ctx.lineTo(0, 2);
        ctx.lineTo(3.5, -1.5);
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
    };
    node.onDrawTitleText = function (ctx, height, [width], scale) {
        if (scale < 0.4) return;
        ctx.save();
        ctx.font = "650 13px system-ui, sans-serif";
        ctx.fillStyle = "#f0f1f3";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const right = this.title_buttons?.some((button) => button.visible) ? 57 : 10;
        const available = Math.max(0, width - height - right);
        const title = this.getTitle().toUpperCase() + (this.pinned ? " 📌" : "");
        const text = [...title];
        if (ctx.measureText(title).width > available) {
            while (text.length && ctx.measureText(text.join("") + "…").width > available) text.pop();
            text.push("…");
        }
        if (available > 0) ctx.fillText(text.join(""), height, -height / 2, available);
        ctx.restore();
    };
    if (typeof node.drawSlots === "function") {
        const drawSlots = node.drawSlots;
        node.drawSlots = function (ctx, options) {
            ctx.save();
            ctx.font = "12px system-ui, sans-serif";
            this.inputs.forEach((_, index) => {
                const point = this.getInputPos?.(index) ?? this.getConnectionPos(true, index);
                const y = point[1] - this.pos[1];
                if (y >= 8) paintBox(ctx, 3, y - 8.5, railWidth(this) - 11, 17, 5, SURFACE, FRAME);
            });
            // Draw the existing sockets and labels with ComfyUI's type colors and error states.
            drawSlots.call(this, ctx, options);
            ctx.restore();
        };
    }
}

let observedVuePane;
const reviewShellObserver = new MutationObserver(syncVueReviewShells);

function syncVueReviewShells() {
    const pane = document.querySelector('[data-testid="transform-pane"]');
    if (pane !== observedVuePane) {
        reviewShellObserver.disconnect();
        if (pane) reviewShellObserver.observe(pane, { childList: true });
        observedVuePane = pane;
    }
    const graph = app.canvas?.graph;
    for (const shell of pane?.querySelectorAll(".lg-node[data-node-id]") ?? []) {
        const node = graph?.getNodeById(shell.dataset.nodeId);
        shell.toggleAttribute("data-moss-layout-review", node?.type === REVIEW_TYPE);
    }
}

function createReviewPanel(review) {
    if (review.mossLayoutPanel) return;
    // Keep the normal history image, but render it only inside this panel.
    review.hideOutputImages = true;
    styleCanvasNode(review);
    const panel = document.createElement("div");
    panel.className = "moss-layout-panel";
    const container = document.createElement("div");
    container.className = "moss-layout-widget";
    container.append(panel);
    panel.innerHTML = `
        <section class="moss-layout-section moss-layout-preview" aria-label="Layout preview">
            <header class="moss-layout-section-bar">
                <h3>${icon("layout")} <span>Preview</span></h3>
                <span class="moss-layout-tag moss-layout-dimensions" data-moss-dimensions hidden></span>
                <div class="moss-layout-tools">
                    <button class="moss-layout-expand" type="button" aria-label="Expand preview" title="Expand preview">${icon("expand")}<span>EXPAND</span></button>
                </div>
            </header>
            <div class="moss-layout-image-well">
                <div class="moss-layout-placeholder"><span>${icon("frame")}</span><span data-moss-placeholder></span></div>
                <img alt="Layout bounding boxes" draggable="false" hidden>
            </div>
        </section>
        <section class="moss-layout-section moss-layout-region-section" aria-label="Regions">
            <header class="moss-layout-section-bar">
                <h3>${icon("layers")} <span>Regions</span></h3>
                <span class="moss-layout-tag moss-layout-count" data-moss-count hidden></span>
                <div class="moss-layout-tools">
                    <button class="moss-layout-copy" type="button" aria-label="Copy regions" title="Copy regions">${icon("copy")}<span>COPY</span></button>
                    <button class="moss-layout-clear" type="button" aria-label="Clear" title="Clear the preview, regions, and layout draft">${icon("clear")}<span>CLEAR</span></button>
                </div>
                <span class="moss-layout-feedback" role="status" data-moss-copy-feedback></span>
            </header>
            <div class="moss-layout-region-body moss-layout-scroll-area">
                <pre class="moss-layout-regions" tabindex="0" aria-label="Region details" data-capture-wheel="true"></pre>
                <input class="moss-layout-scroll" type="range" min="0" max="0" step="1" value="0"
                    aria-label="Scroll Regions" aria-orientation="vertical">
            </div>
        </section>
        <section class="moss-layout-section moss-layout-json-section" aria-label="Final JSON prompt">
            <header class="moss-layout-section-bar">
                <h3>${icon("code")} <span>Final JSON</span></h3>
                <div class="moss-layout-tools">
                    <button class="moss-layout-json-copy" type="button" aria-label="Copy JSON prompt" title="Copy the exact final JSON prompt">${icon("copy")}<span>COPY</span></button>
                    <button class="moss-layout-json-expand" type="button" aria-label="Expand JSON prompt" title="Expand JSON prompt">${icon("expand")}<span>EXPAND</span></button>
                </div>
                <span class="moss-layout-json-feedback moss-layout-feedback" role="status"></span>
            </header>
            <div class="moss-layout-json-body moss-layout-scroll-area">
                <pre class="moss-layout-json" tabindex="0" aria-label="Final JSON prompt" data-capture-wheel="true"></pre>
                <input class="moss-layout-scroll" type="range" min="0" max="0" step="1" value="0"
                    aria-label="Scroll final JSON" aria-orientation="vertical">
            </div>
        </section>
        <footer class="moss-layout-status-bar">
            <div class="moss-layout-status" role="status"><span class="moss-layout-indicator" aria-hidden="true"></span><span data-moss-status></span></div>
            <span class="moss-layout-tag moss-layout-draft" data-moss-draft hidden></span>
            <span class="moss-layout-version">UI ${UI_VERSION}</span>
        </footer>`;
    const ui = {
        panel, widget: container,
        status: panel.querySelector("[data-moss-status]"),
        draft: panel.querySelector("[data-moss-draft]"),
        placeholder: panel.querySelector("[data-moss-placeholder]"),
        emptyState: panel.querySelector(".moss-layout-placeholder"),
        dimensions: panel.querySelector("[data-moss-dimensions]"),
        count: panel.querySelector("[data-moss-count]"),
        copyFeedback: panel.querySelector("[data-moss-copy-feedback]"),
        expand: panel.querySelector(".moss-layout-expand"),
        copy: panel.querySelector(".moss-layout-copy"),
        clear: panel.querySelector(".moss-layout-clear"),
        image: panel.querySelector("img"),
        regions: panel.querySelector("pre"),
        json: {
            pre: panel.querySelector(".moss-layout-json"),
            copy: panel.querySelector(".moss-layout-json-copy"),
            expand: panel.querySelector(".moss-layout-json-expand"),
            feedback: panel.querySelector(".moss-layout-json-feedback"),
        },
    };
    const syncRegions = bindReviewScroller(ui.regions);
    const syncJson = bindReviewScroller(ui.json.pre);
    ui.syncScroll = () => {
        syncRegions();
        syncJson();
        ui.archive?.syncScroll();
    };
    const observer = ui.scrollObserver = new ResizeObserver(ui.syncScroll);
    observer.observe(ui.regions);
    observer.observe(ui.json.pre);
    review.mossLayoutPanel = ui;
    ui.expand.addEventListener("click", () => openPreview(ui));
    ui.copy.addEventListener("click", () => copyText(() => ui.copyText, ui.regions, ui.copyFeedback));
    ui.json.copy.addEventListener("click", () => copyText(() => ui.json.raw, ui.json.pre, ui.json.feedback));
    ui.json.expand.addEventListener("click", () => openJson(ui));
    ui.clear.addEventListener("click", () => clearReview(review));
    ui.image.addEventListener("load", () => {
        if (!ui.image.getAttribute("src") || !ui.image.naturalWidth) return;
        ui.emptyState.hidden = true;
        ui.image.hidden = false;
        ui.expand.disabled = false;
    });
    ui.image.addEventListener("error", () => {
        if (ui.image.getAttribute("src")) ui.placeholder.textContent = "Preview image could not load.";
    });
    for (const event of ["pointerdown", "mousedown", "touchstart", "touchmove", "keydown"]) {
        panel.addEventListener(event, (e) => e.stopPropagation());
    }
    renderReviewPanel(review, "");
    const panelWidget = review.addDOMWidget("Layout review", "moss-layout-panel", container, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => 280,
        margin: 10,
    });
    panelWidget.serialize = false;
    const onRemove = panelWidget.onRemove;
    panelWidget.onRemove = function (...args) {
        observer.disconnect();
        ui.lightbox?.close();
        if (ui.archive?.imageUrl) URL.revokeObjectURL(ui.archive.imageUrl);
        return onRemove?.apply(this, args);
    };
}

function configureReviewUI(node) {
    exposeReviewActions(node);
    if (node.comfyClass === REVIEW_TYPE || node.type === REVIEW_TYPE) {
        for (const slot of [...(node.inputs ?? []), ...(node.outputs ?? [])]) {
            const label = (slot.label || slot.localized_name || slot.name).replaceAll("_", " ").toUpperCase();
            if (slot.label !== label) slot.label = label;
        }
        createReviewPanel(node);
        enableReviewSidebar(node);
        requestAnimationFrame(syncVueReviewShells);
    }
}

app.registerExtension({
    name: "MossLayout.Review",
    setup() {
        const stylesheet = document.createElement("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = new URL(`./layout-review-v${UI_VERSION}.css`, import.meta.url).href;
        document.head.appendChild(stylesheet);
        window.addEventListener("wheel", scrollReviewText, { capture: true, passive: false });
        api.addEventListener("execution_error", showPreviewError);
        requestAnimationFrame(syncVueReviewShells);
    },
    nodeCreated: configureReviewUI,
    loadedGraphNode: configureReviewUI,
    afterConfigureGraph() {
        for (const node of app.rootGraph?._nodes ?? []) {
            configureReviewUI(node);
            if (node.mossLayoutPanel?.archive && hostFor(node)?.properties?.moss_layout_unified) {
                const controls = controlsFor(node);
                for (const [name] of reviewActions) {
                    const action = widget(controls, name);
                    if (action) action.hidden = true;
                }
            }
            if (node.mossLayoutPanel && pendingPreviews.has(reviewKey(node))) {
                renderReviewPanel(node, "Queued");
            }
        }
        requestAnimationFrame(syncVueReviewShells);
    },
    beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name === "MossLayoutControls") {
            const original = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function (...args) {
                const result = original?.apply(this, args);
                for (const [name, label, action] of reviewActions) addReviewButton(this, name, label, () => action(this));
                return result;
            };
        }
        if (nodeData.name === REVIEW_TYPE) {
            nodeType.slot_start_y = 36;
            const original = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function (...args) {
                const result = original?.apply(this, args);
                createReviewPanel(this);
                return result;
            };
            const originalExecuted = nodeType.prototype.onExecuted;
            nodeType.prototype.onExecuted = function (output) {
                const draftId = output?.moss_layout_draft?.[0];
                const controls = controlsFor(this);
                const requestId = output?.moss_layout_request?.[0];
                const key = reviewKey(this);
                if (typeof draftId !== "string" || !DRAFT_ID.test(draftId) ||
                    !controls || typeof requestId !== "string" ||
                    layoutEnabled(this) === false || pendingPreviews.get(key) !== requestId) {
                    restoreReviewOutput(this);
                    this.setDirtyCanvas?.(true, true);
                    return;
                }

                pendingPreviews.delete(key);
                this.mossLayoutOutput = output;
                originalExecuted?.apply(this, arguments);
                this.mossLayoutDraftId = draftId;
                const archive = this.mossLayoutPanel?.archive;
                if (archive?.selected) {
                    archive.preview.disabled = false;
                } else {
                    renderReviewPanel(
                        this, "Ready", output.moss_layout_legend?.[0], output.images?.[0], draftId,
                        output.moss_layout_info?.[0], output.moss_layout_json?.[0],
                    );
                }
                writeWidget(controls, "draft_id", draftId);
                writeWidget(controls, "mode", GENERATE);
                rememberPreview(this, output);
                redraw(controls);
                redraw(this);
            };
        }
    },
});

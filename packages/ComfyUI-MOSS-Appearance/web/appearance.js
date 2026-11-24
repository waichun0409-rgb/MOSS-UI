import { app } from "../../scripts/app.js";
import { MOSS, syncSkin, validTheme } from "./skin.mjs";
import { DEFAULT_TAG_ANGLE, TAG_DEFAULT, TAG_DIRECTIONS, TAG_VARIANTS, setTitleTag, validTitleTag } from "./title-tags.mjs";
import { mixedCss, shellColors, validMix, WHOLE_PRESETS, wholePreset } from "./whole-style.mjs";

const KEY = "mossAppearance";
let panel;
let shown = true;
const COMPACT = "gradient";
const COMPACT_LIME = "lime";

function activeGraph() {
    const canvas = app.canvas;
    const root = app.rootGraph;
    const graph = canvas?.graph;
    const stage = canvas?.canvas?.closest("#graph-canvas-container");
    if (!root?.extra || !stage || !graph?.getNodeById) return;
    const scope = graph === root ? "root" : graph.id ? `subgraph:${graph.id}` : null;
    if (!scope) return;
    const config = root.extra[KEY];
    return { canvas, root, graph, stage, scope, config,
        supported: config === undefined || config?.version === 1 };
}

function selection(state) {
    if (!state?.supported) return [];
    return [...(state.canvas.selectedItems ?? [])].flatMap(item => {
        const node = item.id != null && typeof item.type === "string"
            && state.graph.getNodeById(item.id);
        return node && node.type === item.type ? [`node:${node.id}`] : [];
    });
}

function update(theme, collapsed, tag) {
    const state = activeGraph();
    const ids = selection(state);
    if (!ids.length) return;
    const { root, config, scope } = state;
    const scopes = { ...config?.scopes };
    const styles = { ...scopes[scope] };
    let changed = false;
    for (const id of ids) {
        if (theme || collapsed || tag !== undefined) {
            const current = styles[id];
            const nextTheme = theme ?? current?.theme;
            if (!validTheme(nextTheme)) continue;
            const next = { ...current, theme: nextTheme };
            if (collapsed === COMPACT_LIME) next.collapsed = COMPACT_LIME;
            else if (collapsed) delete next.collapsed;
            if (tag === null) delete next.tag;
            else if (tag) next.tag = tag;
            if (JSON.stringify(current) === JSON.stringify(next)) continue;
            styles[id] = next;
        } else {
            if (!Object.hasOwn(styles, id)) continue;
            delete styles[id];
        }
        changed = true;
    }
    if (!changed) return;
    if (Object.keys(styles).length) scopes[scope] = styles;
    else delete scopes[scope];
    root.beforeChange();
    if (Object.keys(scopes).length) root.extra[KEY] = { version: 1, scopes };
    else delete root.extra[KEY];
    root.afterChange();
    refresh();
}

function tagInput() {
    const { field } = panel;
    const direction = field("tag-direction").value;
    const tag = { variant: field("tag-variant").value, first: field("tag-first").value,
        second: field("tag-second").value, direction };
    if (direction === "custom") tag.angle = field("tag-angle").valueAsNumber;
    return tag;
}

function updateTagPreview() {
    const { field } = panel;
    const tag = tagInput();
    const active = Object.hasOwn(TAG_VARIANTS, tag.variant);
    for (const name of ["tag-first", "tag-second", "tag-direction"]) field(name).disabled = !active;
    const angle = field("tag-angle");
    angle.parentElement.hidden = !active || tag.direction !== "custom";
    angle.disabled = angle.parentElement.hidden;
    setTitleTag(field("tag-preview"), validTitleTag(tag) ? tag : null);
}

function syncTagEditor(state, ids, selectedStyles) {
    const { field, tagFields } = panel;
    tagFields.disabled = !selectedStyles.length;
    field("tag-help").hidden = !tagFields.disabled;
    const tags = new Set(selectedStyles.map(style => validTitleTag(style.tag) ? JSON.stringify(style.tag) : ""));
    const signature = JSON.stringify([state?.scope, ids, [...tags]]);
    if (panel.tagGraph !== state?.graph || panel.tagSignature !== signature) {
        panel.tagGraph = state?.graph;
        panel.tagSignature = signature;
        const tag = tags.size === 1 && tags.values().next().value ? JSON.parse(tags.values().next().value) : null;
        field("tag-variant").value = tags.size > 1 ? "mixed" : tag?.variant ?? "";
        field("tag-first").value = tag?.first ?? TAG_DEFAULT.first;
        field("tag-second").value = tag?.second ?? TAG_DEFAULT.second;
        field("tag-direction").value = tag?.direction ?? TAG_DEFAULT.direction;
        field("tag-angle").value = tag?.angle ?? DEFAULT_TAG_ANGLE;
        updateTagPreview();
    }
    const title = ids.length === 1 ? state.graph.getNodeById(ids[0].slice(5))?.getTitle?.() : null;
    const label = title || "節點標題";
    if (field("tag-preview").textContent !== label) field("tag-preview").textContent = label;
}

function wholeInput() {
    const { field } = panel;
    return {
        title: field("whole-title").value,
        surface: field("whole-surface").value,
        accent: field("whole-accent").value,
        mix: {
            first: field("whole-first").value, second: field("whole-second").value,
            angle: field("whole-angle").valueAsNumber, opacity: field("whole-opacity").valueAsNumber / 100,
        },
    };
}

function previewWhole() {
    const { field } = panel;
    const theme = wholeInput();
    field("whole-opacity-value").textContent = `${Math.round(theme.mix.opacity * 100)}%`;
    if (!validMix(theme.mix)) return;
    const { first, second, angle } = theme.mix;
    field("whole-preview-title").style.backgroundImage = mixedCss(angle, shellColors(theme, "title"));
    field("whole-preview-body").style.backgroundImage = mixedCss(angle, shellColors(theme, "surface"));
    field("whole-preview-action").style.backgroundImage = mixedCss(angle, [first, second]);
}

function syncWholeEditor(state, ids, selectedStyles) {
    const { field } = panel;
    const saved = selectedStyles.length === 1 ? selectedStyles[0].theme : null;
    const signature = JSON.stringify([state?.scope, ids, saved]);
    if (panel.wholeGraph === state?.graph && panel.wholeSignature === signature) return;
    panel.wholeGraph = state?.graph;
    panel.wholeSignature = signature;
    const draft = validMix(saved?.mix) ? saved : {
        ...wholePreset(Object.hasOwn(WHOLE_PRESETS, saved?.palette) ? saved.palette : "mint"), ...saved,
    };
    const mix = validMix(draft.mix) ? draft.mix : wholePreset("mint").mix;
    for (const key of ["title", "surface", "accent"]) field(`whole-${key}`).value = draft[key];
    for (const key of ["first", "second", "angle"]) field(`whole-${key}`).value = mix[key];
    field("whole-opacity").value = Math.round(mix.opacity * 100);
    previewWhole();
}

function refresh() {
    if (document.hidden) return;
    const state = activeGraph();
    if (panel?.host.isConnected) {
        const ids = selection(state);
        const count = ids.length;
        const status = !state?.supported ? "目前畫布無法套用外觀" :
            count ? `已選取 ${count} 個節點` : "請在畫布選取節點";
        if (panel.status.textContent !== status) panel.status.textContent = status;
        for (const button of panel.actions) button.disabled = count === 0;
        const styles = state?.config?.scopes?.[state.scope];
        const selectedStyles = ids.map(id => styles?.[id]).filter(style => validTheme(style?.theme));
        const choices = new Set(selectedStyles.map(style => style.collapsed === COMPACT_LIME ? COMPACT_LIME : COMPACT));
        panel.compact.disabled = !choices.size;
        const choice = choices.size > 1 ? "mixed" : choices.values().next().value ?? COMPACT;
        if (panel.compact.value !== choice) panel.compact.value = choice;
        syncTagEditor(state, ids, selectedStyles);
        syncWholeEditor(state, ids, selectedStyles);
    }
    const styles = shown && state?.supported && state.config?.scopes?.[state.scope];
    const entries = styles ? Object.entries(styles).filter(([key, item]) =>
        key.startsWith("node:") && validTheme(item?.theme)) : [];
    syncSkin(state, entries, state?.stage.querySelector('[data-testid="transform-pane"]'));
}

function renderTab(container) {
    const host = document.createElement("div");
    host.dataset.mossAppearancePanel = "";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("./panel.css", import.meta.url).href;
    const section = document.createElement("section");
    const options = entries => entries.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
    section.innerHTML = `
        <header><h2>MOSS 節點</h2><label class="toggle"><input name="shown" type="checkbox"> 顯示</label></header>
        <div class="info"><span>INFO</span><p role="status"></p></div>
        <div class="appearance-tabs" role="tablist" aria-label="節點外觀選項">
            <button type="button" role="tab" id="default-tab" name="default-tab" aria-controls="default-content" aria-selected="true">標題與外觀</button>
            <button type="button" role="tab" id="whole-tab" name="whole-tab" aria-controls="whole-content" aria-selected="false" tabindex="-1">整體風格</button>
        </div>
        <div class="appearance-tab-content" id="default-content" name="default-content" role="tabpanel" aria-labelledby="default-tab">
        <button type="button" name="preset" class="primary">套用 #6075 節點風格</button>
        <div class="fields">
            <label>標題列 <input name="title" type="color" value="${MOSS.title}"></label>
            <label>底色 <input name="surface" type="color" value="${MOSS.surface}"></label>
            <label>操作強調色 <input name="accent" type="color" value="${MOSS.accent}"></label>
            <label>最小化樣式
                <select name="compact" title="只調整已套用 MOSS 外觀的節點">
                    <option value="gradient">深黑漸層</option>
                    <option value="lime">黃綠標籤</option>
                    <option value="mixed" disabled>多種樣式</option>
                </select>
            </label>
        </div>
        <button type="button" name="apply">套用自訂外觀</button>
        <details>
            <summary>標題 TAG CONTAIN</summary>
            <p name="tag-help" hidden>請先選取已套用 MOSS 外觀的節點。</p>
            <fieldset class="fields tag-fields" aria-label="節點標題 TAG">
                <div class="tag-preview"><span name="tag-preview">節點標題</span></div>
                <label>風格 <select name="tag-variant">
                    <option value="">原有標題</option>
                    ${options(Object.entries(TAG_VARIANTS))}
                    <option value="mixed" disabled>多種樣式</option>
                </select></label>
                <label>起色 <input name="tag-first" type="color"></label>
                <label>終色 <input name="tag-second" type="color"></label>
                <label>漸層方向 <select name="tag-direction">
                    ${options(Object.entries(TAG_DIRECTIONS).map(([id, [label]]) => [id, label]))}
                </select></label>
                <label hidden>角度（0–359°） <input name="tag-angle" type="number" min="0" max="359" step="1" required></label>
            </fieldset>
        </details>
        </div>
        <div class="appearance-tab-content" id="whole-content" name="whole-content" role="tabpanel" aria-labelledby="whole-tab" hidden>
            <div class="presets whole-presets">
                ${Object.entries(WHOLE_PRESETS).map(([id, [label, first, second]]) =>
                    `<button type="button" name="${id}" style="--swatch:${mixedCss(90, [first, second])}">${label}</button>`).join("")}
            </div>
            <div class="whole-preview" aria-hidden="true">
                <div name="whole-preview-title"></div>
                <div name="whole-preview-body"><span name="whole-preview-action"></span></div>
            </div>
            <div class="fields" name="whole-fields">
                <label>漸層起色 <input name="whole-first" type="color"></label>
                <label>漸層終色 <input name="whole-second" type="color"></label>
                <label>角度（0–359°） <input name="whole-angle" type="number" min="0" max="359" step="1" required></label>
                <label class="whole-opacity"><span>背景不透明度 <output name="whole-opacity-value"></output></span>
                    <input name="whole-opacity" type="range" min="0" max="100" step="1"></label>
                <label>標題底色 <input name="whole-title" type="color"></label>
                <label>節點底色 <input name="whole-surface" type="color"></label>
                <label>操作強調色 <input name="whole-accent" type="color"></label>
            </div>
            <button type="button" name="whole-apply" class="primary">套用自訂整體風格</button>
        </div>
        <button type="button" name="clear">還原原生外觀</button>
    `;
    shadow.append(style, section);
    container.replaceChildren(host);
    const field = name => section.querySelector(`[name="${name}"]`);
    field("shown").checked = shown;
    field("shown").addEventListener("change", event => {
        shown = event.target.checked;
        refresh();
    });
    const apply = field("apply"), clear = field("clear");
    const presets = [[field("preset"), MOSS], ...Object.keys(WHOLE_PRESETS).map(id => [field(id), wholePreset(id)])];
    const compact = field("compact");
    const tagFields = section.querySelector(".tag-fields");
    panel = { host, field, compact, tagFields, status: section.querySelector("[role=status]"),
        actions: [...presets.map(([button]) => button), apply, field("whole-apply"), clear] };
    const tabs = ["default", "whole"];
    function selectTab(active) {
        for (const id of tabs) {
            const selected = id === active;
            field(`${id}-tab`).setAttribute("aria-selected", String(selected));
            field(`${id}-tab`).tabIndex = selected ? 0 : -1;
            field(`${id}-content`).hidden = !selected;
        }
    }
    for (const id of tabs) {
        const tab = field(`${id}-tab`);
        tab.addEventListener("click", () => selectTab(id));
        tab.addEventListener("keydown", event => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === "Home" ? "default" : event.key === "End" ? "whole"
                : id === "default" ? "whole" : "default";
            selectTab(next);
            field(`${next}-tab`).focus();
        });
    }
    compact.addEventListener("change", () => update(undefined, compact.value));
    for (const [button, theme] of presets) button.addEventListener("click", () => update(theme));
    clear.addEventListener("click", () => update(null));
    apply.addEventListener("click", () => {
        const theme = { title: field("title").value, surface: field("surface").value, accent: field("accent").value };
        if (validTheme(theme)) update(theme);
    });
    field("whole-fields").addEventListener("input", previewWhole);
    field("whole-apply").addEventListener("click", () => {
        if (!field("whole-angle").reportValidity()) return;
        const theme = wholeInput();
        if (validTheme(theme) && validMix(theme.mix)) update(theme);
    });
    tagFields.addEventListener("input", updateTagPreview);
    tagFields.addEventListener("change", () => {
        updateTagPreview();
        const tag = tagInput();
        if (tag.variant === "") update(undefined, undefined, null);
        else if (validTitleTag(tag)) update(undefined, undefined, tag);
        else if (tag.direction === "custom") field("tag-angle").reportValidity();
    });
    host.addEventListener("keydown", event => event.stopPropagation());
    refresh();
}

app.registerExtension({
    name: "MOSS.Appearance",
    setup() {
        if (typeof app.extensionManager?.registerSidebarTab !== "function") return;
        const stylesheet = document.createElement("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = new URL("./skin.css", import.meta.url).href;
        document.head.append(stylesheet);
        app.extensionManager.registerSidebarTab({
            id: "moss-appearance", title: "MOSS 節點", tooltip: "MOSS 節點",
            icon: "pi pi-palette", type: "custom", render: renderTab,
        });
        setInterval(refresh, 50);
    },
});

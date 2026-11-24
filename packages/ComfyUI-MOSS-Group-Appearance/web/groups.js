import { app } from "../../scripts/app.js";
import { CATEGORIES, CONTAINERS, DEFAULT_TAGS, ICONS, drawGroupTags, readTags } from "./group-tags.mjs";

const KEY = "mossGroupAppearance";
const PRESET = {
    title: "#000000", surface: "#000000", frame: "#dbff37",
    gradient: "horizontal", opacity: null,
};
const DIRECTIONS = {
    horizontal: ["由左至右", 90], reverse: ["由右至左", 270],
    vertical: ["由上至下", 180], upward: ["由下至上", 0],
    diagonal: ["左上至右下", "to bottom right"], custom: ["自訂角度"],
};
const DEFAULT_ANGLE = 135;
const BLENDS = {
    mint: ["薄荷青檸", "#59e6ac", "#e3ff88"],
    ember: ["琥珀橙金", "#fc742b", "#ffdb79"],
    lagoon: ["青藍冷光", "#4ce7d3", "#7faeff"],
};
const NATIVE_OPACITY_PREVIEW = 25;
const installed = new Map();
let panel;
let shown = true;
let paintedCanvas;

function themeIsValid(theme) {
    if (!theme || !["title", "surface", "frame"].every(key =>
        typeof theme[key] === "string" && /^#[\da-f]{6}$/i.test(theme[key]))) return false;
    const opacity = Number.isFinite(theme.opacity) && theme.opacity <= 1;
    if (theme.gradient === undefined) return opacity && theme.opacity >= 0.2;
    return Object.hasOwn(DIRECTIONS, theme.gradient) &&
        (theme.gradient !== "custom" || validAngle(theme.angle)) &&
        (theme.opacity === null || (opacity && theme.opacity >= 0));
}

function validAngle(angle) {
    return Number.isInteger(angle) && angle >= 0 && angle < 360;
}

function activeGraph() {
    const canvas = app.canvas;
    const root = app.rootGraph;
    const graph = canvas?.graph;
    if (!root?.extra || !Array.isArray(graph?.groups)) return;
    const scope = graph === root ? "root" : graph.id ? `subgraph:${graph.id}` : null;
    if (!scope) return;
    const config = root.extra[KEY];
    return { canvas, root, graph, scope, config, supported: config === undefined || config?.version === 1 };
}

const itemKey = group => `group:${group.id}`;

function explicitTargets(state) {
    if (!state?.supported || !panel) return [];
    const choice = panel.picker.value;
    if (choice !== "selection") return state.graph.groups.filter(group => itemKey(group) === choice);
    const selection = new Set([...(state.canvas.selectedItems ?? [])]
        .filter(item => typeof item.isInResize === "function" && typeof item.type !== "string")
        .map(itemKey));
    return state.graph.groups.filter(group => selection.has(itemKey(group)));
}

function change(styleForGroup, keepDraft = false) {
    const state = activeGraph();
    const groups = explicitTargets(state);
    if (!groups.length) return;
    const { root, config, scope } = state;
    const scopes = { ...config?.scopes };
    const styles = { ...scopes[scope] };
    let changed = false;
    for (const group of groups) {
        const key = itemKey(group);
        const saved = styles[key];
        const next = styleForGroup(saved);
        if (next) {
            if (JSON.stringify(saved) === JSON.stringify(next)) continue;
            styles[key] = next;
        } else {
            if (!Object.hasOwn(styles, key)) continue;
            delete styles[key];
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
    // A direction change keeps any colour and opacity edits still open in the sidebar.
    if (keepDraft && groups.length === 1 && panel.selected === groups[0]) {
        panel.saved = root.extra[KEY].scopes[scope][itemKey(groups[0])];
    }
    refresh();
}

function ink(color) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 145 ? "#f3f4f6" : "#161616";
}

function shade(color, factor) {
    const channels = [1, 3, 5].map(start => Math.round(parseInt(color.slice(start, start + 2), 16) * factor));
    return `rgb(${channels.join(",")})`;
}

function groupGradient(ctx, box, theme, start, end, border = false) {
    const [x, y, width, height] = box;
    const direction = theme.gradient;
    const radians = (direction === "custom" ? theme.angle : DIRECTIONS[direction][1]) * Math.PI / 180;
    // A diagonal preset joins the corners; custom angles follow CSS angle conventions.
    const u = direction === "diagonal" ? height : Math.sin(radians);
    const v = direction === "diagonal" ? width : -Math.cos(radians);
    const reach = (Math.abs(u) * width + Math.abs(v) * height) / (2 * (u ** 2 + v ** 2) || 1);
    const cx = x + width / 2, cy = y + height / 2;
    const gradient = ctx.createLinearGradient(cx - u * reach, cy - v * reach, cx + u * reach, cy + v * reach);
    gradient.addColorStop(0, start);
    if (theme.blend !== true) {
        gradient.addColorStop(0.55, start);
        gradient.addColorStop(0.84, shade(end, border ? 0.74 : 0.48));
    }
    gradient.addColorStop(1, end);
    return gradient;
}

function groupPaint(ctx, group, canvas, theme) {
    let fills = 0;
    const bounds = group.getBounding();
    const [x, y, width, height] = bounds;
    const band = Math.min(height, group.titleHeight || LiteGraph.NODE_TITLE_HEIGHT);
    const alpha = canvas.editor_alpha ?? 1;
    const direction = theme.gradient;
    const tags = theme.tags && readTags(theme.tags);
    const methods = {
        fill(...args) {
            const pass = fills++;
            if (pass > 2) return ctx.fill(...args);
            ctx.save();
            try {
                if (direction) {
                    if (pass === 0) ctx.fillStyle = groupGradient(ctx, [x, y, width, band], theme, theme.title, theme.frame);
                    else if (pass === 1) {
                        ctx.fillStyle = groupGradient(ctx, bounds, theme, theme.surface, theme.frame);
                        if (theme.opacity !== null) ctx.globalAlpha = alpha * theme.opacity;
                    } else ctx.fillStyle = theme.frame;
                    return ctx.fill(...args);
                }
                ctx.fillStyle = [theme.title, theme.surface, theme.frame][pass];
                ctx.globalAlpha = alpha * [0.98, theme.opacity, 0.8][pass];
                if (pass === 1) return ctx.fillRect(x + 0.5, y + band + 0.5, width, Math.max(0, height - band));
                return ctx.fill(...args);
            } finally { ctx.restore(); }
        },
        stroke(...args) {
            if (fills !== 2) return ctx.stroke(...args);
            ctx.save();
            try {
                ctx.strokeStyle = direction
                    ? groupGradient(ctx, bounds, theme, theme.blend === true ? theme.surface : shade(theme.frame, 0.40), theme.frame, true)
                    : theme.frame;
                return ctx.stroke(...args);
            } finally { ctx.restore(); }
        },
        fillText(text, ...coords) {
            ctx.save();
            try {
                const label = String(text).toUpperCase();
                const color = theme.blend === true ? "#f3f4f6" : ink(theme.title);
                const outline = color === "#f3f4f6" ? "#131507" : "#ecf4ca";
                if (tags && (tags.titleIcon !== "none" || tags.category !== "none")) {
                    const [tx, ty] = coords;
                    return drawGroupTags(ctx, label, tx, ty, x + width - tx - 6, tags, color, direction && outline);
                }
                ctx.fillStyle = color;
                if (direction) {
                    ctx.strokeStyle = outline;
                    ctx.lineWidth = 2.25;
                    ctx.lineJoin = "round";
                    ctx.strokeText(label, ...coords);
                }
                return ctx.fillText(label, ...coords);
            } finally { ctx.restore(); }
        },
    };
    return new Proxy(ctx, {
        get(target, key) {
            if (Object.hasOwn(methods, key)) return methods[key];
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
        set(target, key, value) {
            return Reflect.set(target, key, value, target);
        },
    });
}

function attach(group, theme) {
    const original = group.draw;
    const own = Object.getOwnPropertyDescriptor(group, "draw");
    if (typeof original !== "function" || (own && (!own.configurable || !Object.hasOwn(own, "value")))
        || (!own && !Object.isExtensible(group))) return;
    const record = { theme, release };
    function draw(canvas, ctx, ...rest) {
        if (installed.get(this) !== record) return original.call(this, canvas, ctx, ...rest);
        return original.call(this, canvas, groupPaint(ctx, this, canvas, record.theme), ...rest);
    }
    function release() {
        if (group.draw !== draw) return;
        if (own) Object.defineProperty(group, "draw", own);
        else delete group.draw;
    }
    Object.defineProperty(group, "draw", { value: draw, configurable: true, writable: true });
    return record;
}

function syncDrawing(state) {
    const styles = shown && state?.supported && state.config?.scopes?.[state.scope];
    const desired = new Map();
    if (styles) {
        for (const group of state.graph.groups) {
            const theme = styles[itemKey(group)];
            if (themeIsValid(theme)) desired.set(group, theme);
        }
    }
    let dirty = false;
    for (const [group, record] of installed) {
        if (desired.has(group)) continue;
        installed.delete(group);
        record.release();
        dirty = true;
    }
    for (const [group, theme] of desired) {
        const record = installed.get(group);
        if (!record) {
            const attached = attach(group, theme);
            if (!attached) continue;
            installed.set(group, attached);
            dirty = true;
        } else if (record.theme !== theme) {
            record.theme = theme;
            dirty = true;
        }
    }
    if (dirty) {
        paintedCanvas?.setDirty(true, true);
        if (state?.canvas && state.canvas !== paintedCanvas) state.canvas.setDirty(true, true);
    }
    paintedCanvas = state?.canvas;
}

function syncPicker(state) {
    if (!panel?.host.isConnected) return;
    const groups = state?.graph.groups ?? [];
    const signature = JSON.stringify(groups.map(group => [group.id, group.title]));
    if (signature !== panel.signature || state?.graph !== panel.graph) {
        const last = state?.graph === panel.graph ? panel.picker.value : "selection";
        panel.signature = signature;
        panel.graph = state?.graph;
        const options = [new Option("畫布上選取的群組", "selection")];
        for (const group of groups) options.push(new Option(`${group.title || "群組"}  ·  #${group.id}`, itemKey(group)));
        panel.picker.replaceChildren(...options);
        panel.picker.value = options.some(option => option.value === last) ? last : "selection";
    }
    const targets = explicitTargets(state);
    const status = !state?.supported ? "目前畫布無法套用群組樣式" :
        targets.length ? `作用於 ${targets.length} 個群組` : "在清單指定群組，或在畫布選取群組";
    if (panel.status.textContent !== status) panel.status.textContent = status;
    for (const button of panel.actions) button.disabled = targets.length === 0;
    panel.field("gradient").disabled = targets.length === 0;
    panel.tagFields.disabled = targets.length === 0;
    const selected = targets.length === 1 ? targets[0] : null;
    const saved = selected && state.config?.scopes?.[state.scope]?.[itemKey(selected)];
    if (panel.selected !== selected || panel.saved !== saved) {
        panel.selected = selected;
        panel.saved = saved;
        const theme = themeIsValid(saved) ? saved : PRESET;
        for (const key of ["title", "surface", "frame"]) panel.field(key).value = theme[key];
        panel.field("gradient").value = theme.gradient ?? PRESET.gradient;
        panel.field("angle").value = validAngle(theme.angle) ? theme.angle : DEFAULT_ANGLE;
        panel.field("blend").value = theme.blend === true ? "even" : "moss";
        panel.field("native-opacity").checked = theme.opacity === null;
        panel.field("opacity").value = theme.opacity === null ? NATIVE_OPACITY_PREVIEW : Math.round(theme.opacity * 100);
        for (const [key, value] of Object.entries(readTags(theme.tags))) panel.field(`tag-${key}`).value = value;
        updatePreview();
        updateTagPreview();
    }
}

function updatePreview() {
    const { field } = panel;
    const opacity = field("opacity");
    const native = field("native-opacity").checked;
    const percent = native ? NATIVE_OPACITY_PREVIEW : opacity.valueAsNumber;
    opacity.disabled = native;
    field("opacity-value").textContent = native ? "原生" : `${percent}%`;
    const sample = field("preview").style;
    const start = field("surface").value, end = field("frame").value;
    const { gradient, angle } = directionInput();
    field("angle").parentElement.hidden = gradient !== "custom";
    const angleOrCorner = gradient === "custom" ? angle : DIRECTIONS[gradient]?.[1];
    const direction = typeof angleOrCorner === "string" ? angleOrCorner : `${angleOrCorner ?? 90}deg`;
    const stops = field("blend").value === "even" ? `${start}, ${end}` : `${start} 55%, ${shade(end, 0.48)} 84%, ${end}`;
    sample.backgroundImage = `linear-gradient(${direction}, ${stops})`;
    sample.opacity = percent / 100;
}

function directionInput() {
    const gradient = panel.field("gradient").value;
    if (gradient !== "custom") return { gradient };
    const angle = panel.field("angle").valueAsNumber;
    return { gradient, angle: validAngle(angle) ? angle : DEFAULT_ANGLE };
}

function updateDirection() {
    const direction = directionInput();
    if (!Object.hasOwn(DIRECTIONS, direction.gradient)) return;
    if (direction.gradient === "custom") panel.field("angle").value = direction.angle;
    updatePreview();
    change(saved => {
        const next = { ...(themeIsValid(saved) ? saved : PRESET), ...direction };
        if (next.gradient !== "custom") delete next.angle;
        return next;
    }, true);
}

function tagInput() {
    return readTags(Object.fromEntries(Object.keys(DEFAULT_TAGS).map(key => [key, panel.field(`tag-${key}`).value])));
}

function updateTagPreview() {
    const tags = tagInput();
    const text = panel.field("tag-text");
    const custom = tags.category === "custom";
    text.parentElement.hidden = !custom;
    text.disabled = !custom;
    text.required = custom;
    const sample = panel.field("tag-preview");
    const ctx = sample.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const width = sample.width / 2, height = sample.height / 2;
    ctx.clearRect(0, 0, width, height);
    ctx.font = "650 13px system-ui, sans-serif";
    drawGroupTags(ctx, (panel.selected?.title || "群組標題").toUpperCase(), 9, height / 2, width - 18,
        tags, "#f3f4f6");
}

function refresh() {
    if (document.hidden) return;
    const state = activeGraph();
    syncPicker(state);
    syncDrawing(state);
}

function renderTab(container) {
    const host = document.createElement("div");
    host.dataset.mossGroupPanel = "";
    const shadow = host.attachShadow({ mode: "open" });
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("./group-panel.css", import.meta.url).href;
    const section = document.createElement("section");
    const options = entries => entries.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
    const iconOptions = Object.entries(ICONS).map(([id, [label]]) => [id, label]);
    section.innerHTML = `
        <header><h2>MOSS 群組</h2><label><input name="shown" type="checkbox"> 顯示</label></header>
        <label class="picker">群組 <select name="group"></select></label>
        <p role="status"></p>
        <button type="button" name="preset" class="primary">套用 MOSS 群組風格</button>
        <div class="blend-presets">
            ${Object.entries(BLENDS).map(([id, [label, first, second]]) =>
                `<button type="button" name="blend-${id}" style="--swatch:linear-gradient(90deg,${first},${second})">${label}</button>`).join("")}
        </div>
        <div class="fields" data-group-appearance>
            <div class="preview" aria-hidden="true"><div name="preview"></div></div>
            <label>漸層方向
                <select name="gradient">
                    ${options(Object.entries(DIRECTIONS).map(([id, [label]]) => [id, label]))}
                </select>
            </label>
            <label hidden>角度（0–359°） <input name="angle" type="number" min="0" max="359" step="1"></label>
            <label>漸層分佈 <select name="blend">
                <option value="moss">深黑過渡</option><option value="even">雙色均勻</option>
            </select></label>
            <label>標題起色 <input name="title" type="color"></label>
            <label>底色起色 <input name="surface" type="color"></label>
            <label>漸層終點／框線 <input name="frame" type="color"></label>
            <label>沿用原生底色透明度 <input name="native-opacity" type="checkbox"></label>
            <label class="opacity">
                <span>底色不透明度 <output name="opacity-value"></output></span>
                <input name="opacity" type="range" min="0" max="100" step="1">
            </label>
        </div>
        <button type="button" name="apply">套用自訂群組風格</button>
        <details>
            <summary>群組 TAG</summary>
            <fieldset class="fields tag-fields" aria-label="群組 TAG">
                <canvas name="tag-preview" width="540" height="72" aria-hidden="true"></canvas>
                <label>群組標題圖示 <select name="tag-titleIcon">${options([["none", "無"], ...iconOptions])}</select></label>
                <label>分類 TAG <select name="tag-category">
                    ${options([["none", "無"], ...Object.entries(CATEGORIES).map(([id, [label]]) => [id, label]), ["custom", "自訂"]])}
                </select></label>
                <label hidden>自訂文字 <input name="tag-text" type="text" maxlength="48"></label>
                <label>分類 TAG 圖示 <select name="tag-icon">${options([["auto", "依分類"], ...iconOptions])}</select></label>
                <label>TAG CONTAIN <select name="tag-container">${options(Object.entries(CONTAINERS))}</select></label>
                <label>左側色 <input name="tag-first" type="color"></label>
                <label>右側色 <input name="tag-second" type="color"></label>
                <button type="button" name="tag-apply">套用 TAG</button>
            </fieldset>
        </details>
        <button type="button" name="clear">還原原生群組外觀</button>
    `;
    shadow.append(css, section);
    container.replaceChildren(host);
    const field = name => section.querySelector(`[name="${name}"]`);
    const preset = field("preset"), apply = field("apply"), clear = field("clear"), picker = field("group");
    const tagFields = section.querySelector(".tag-fields");
    const blends = Object.entries(BLENDS).map(([id, colors]) => [field(`blend-${id}`), colors]);
    panel = { host, field, picker, tagFields, status: section.querySelector("[role=status]"),
        actions: [preset, apply, clear, ...blends.map(([button]) => button)] };
    field("shown").checked = shown;
    field("shown").addEventListener("change", event => {
        shown = event.target.checked;
        refresh();
    });
    picker.addEventListener("change", refresh);
    section.querySelector("[data-group-appearance]").addEventListener("input", updatePreview);
    field("gradient").addEventListener("change", updateDirection);
    field("angle").addEventListener("change", () => {
        if (field("angle").reportValidity()) updateDirection();
    });
    preset.addEventListener("click", () => change(saved => ({ ...PRESET, ...directionInput(), ...savedTagFields(saved) })));
    for (const [button, [, first, second]] of blends) button.addEventListener("click", () => change(saved => {
        const previous = themeIsValid(saved) ? saved : PRESET;
        return { ...previous, gradient: previous.gradient ?? PRESET.gradient,
            title: first, surface: first, frame: second, blend: true };
    }));
    clear.addEventListener("click", () => change(() => null));
    apply.addEventListener("click", () => {
        if (field("gradient").value === "custom" && !field("angle").reportValidity()) return;
        const theme = { title: field("title").value, surface: field("surface").value,
            frame: field("frame").value, ...directionInput(),
            opacity: field("native-opacity").checked ? null : field("opacity").valueAsNumber / 100 };
        if (field("blend").value === "even") theme.blend = true;
        if (themeIsValid(theme)) change(saved => ({ ...theme, ...savedTagFields(saved) }));
    });
    tagFields.addEventListener("input", updateTagPreview);
    tagFields.addEventListener("change", updateTagPreview);
    field("tag-apply").addEventListener("click", () => {
        const tags = tagInput();
        if (tags.category === "custom" && !tags.text) {
            const text = field("tag-text");
            text.value = "";
            text.reportValidity();
            return;
        }
        change(saved => {
            const next = { ...(themeIsValid(saved) ? saved : PRESET) };
            if (tags.titleIcon !== "none" || tags.category !== "none") next.tags = tags;
            else if (themeIsValid(saved)) delete next.tags;
            else return null;
            return next;
        });
    });
    host.addEventListener("keydown", event => event.stopPropagation());
    refresh();
}

function savedTagFields(theme) {
    return theme?.tags ? { tags: theme.tags } : {};
}

app.registerExtension({
    name: "MOSS.GroupAppearance",
    setup() {
        if (typeof app.extensionManager?.registerSidebarTab !== "function") return;
        app.extensionManager.registerSidebarTab({
            id: "moss-group-appearance", title: "MOSS 群組",
            tooltip: "MOSS 群組", icon: "pi pi-th-large", type: "custom", render: renderTab,
        });
        setInterval(refresh, 75);
    },
});

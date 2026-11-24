import { drawTitleTag, setTitleTag, validTitleTag } from "./title-tags.mjs";
import { mixedCss, mixedGradient, shellColors, validMix } from "./whole-style.mjs";

const FRAME = "#303030";
const INK = "#f3f4f6";
const MUTED = "#b5b7bd";
const BUTTON_INK = "#161c0e";
const DATA = "data-moss-appearance-skin";
const CSS_TOKENS = ["title", "surface", "accent", "well", "title-ink", "body-ink",
    "action-start", "action-stop", "action-end", "compact-accent",
    "mixed-title", "mixed-body", "mixed-compact", "mixed-action", "mixed-number", "mixed-ink"];
const CONTROL = "data-moss-appearance-control";
const COMPACT = "data-moss-appearance-compact";
const VALUE = "--moss-skin-value";
let canvasOwner;
let releaseShape;
let popupOrigin;
const nodes = new Map();
let elements = new Map();
let controls = new Map();
const numericReadouts = new Map();
let valueMetrics;
let collapsedHeaders = new Map();
let titleTags = new Map();

export const MOSS = { title: "#000000", surface: "#202020", accent: "#dbff37" };
const ACTION_COLORS = {
    graphite: { start: "#57e6ae", stop: 0.55, end: "#e4ff89" },
    olive: { start: "#ffec82", stop: 0.40, end: "#8de961" },
};
const DEFAULT_ACTION = { start: "#74f986", stop: 0.75, end: "#ebff56" };

export function hexColor(color) {
    return typeof color === "string" && /^#[\da-f]{6}$/i.test(color);
}

export function validTheme(theme) {
    return !!theme && [theme.title, theme.surface, theme.accent].every(hexColor);
}

function actionColors(theme) {
    return Object.hasOwn(ACTION_COLORS, theme.palette) ? ACTION_COLORS[theme.palette] : DEFAULT_ACTION;
}

function valueRatio(value, min, max) {
    const range = max - min;
    return [value, min, max, range].every(Number.isFinite) && range > 0
        ? Math.min(1, Math.max(0, (value - min) / range)) : null;
}

function replaceMethod(owner, name, wrap) {
    const original = owner[name];
    if (typeof original !== "function") return () => {};
    const own = Object.getOwnPropertyDescriptor(owner, name);
    if (own && (!own.configurable || !Object.hasOwn(own, "value"))) return () => {};
    if (!own && !Object.isExtensible(owner)) return () => {};
    const method = wrap(original);
    Object.defineProperty(owner, name, { value: method, configurable: true, writable: true });
    return () => {
        if (owner[name] !== method) return;
        if (own) Object.defineProperty(owner, name, own);
        else delete owner[name];
    };
}

function paintContext(ctx, methods = {}, colors) {
    return new Proxy(ctx, {
        get(target, key) {
            if (Object.hasOwn(methods, key)) return (...args) => methods[key](target, ...args);
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
        set(target, key, value) {
            const paint = colors && (key === "fillStyle" || key === "strokeStyle");
            return Reflect.set(target, key, paint ? colors(key, value) : value, target);
        },
    });
}

function widgetColors(ctx, node, theme) {
    const modes = {
        [LiteGraph.WIDGET_BGCOLOR]: scaleColor(theme.surface, 0.67),
        [LiteGraph.WIDGET_TEXT_COLOR]: contrastingInk(theme.surface),
        [LiteGraph.WIDGET_SECONDARY_TEXT_COLOR]: contrastingInk(theme.surface) === INK ? MUTED : "#34363a",
        [LiteGraph.WIDGET_OUTLINE_COLOR]: FRAME,
        [LiteGraph.WIDGET_ADVANCED_OUTLINE_COLOR]: "#515a2a",
        [LiteGraph.WIDGET_DISABLED_TEXT_COLOR]: "#9b9da4",
        "#89a": theme.accent,
        "#678": scaleColor(theme.accent, 0.39),
    };
    const buttonRows = (node.widgets ?? []).filter(widget =>
        widget.type === "button" && !widget.disabled && !widget.computedDisabled);
    const fields = (node.widgets ?? []).filter(widget =>
        ["number", "combo", "slider"].includes(widget.type) && !widget.disabled && !widget.computedDisabled);
    const byTop = y => buttonRows.find(widget => Math.abs(widget.y - y) < 0.5);
    const byText = y => buttonRows.some(widget =>
        Math.abs(widget.y + LiteGraph.NODE_WIDGET_HEIGHT * 0.7 - y) < 0.5);
    const fieldAt = y => fields.find(widget => Math.abs(widget.y - y) < 0.5);
    const fieldAtText = y => fieldAt(y - LiteGraph.NODE_WIDGET_HEIGHT * 0.7);
    let pathField;
    let arrowField;
    let arrowX;
    const edges = new Map();
    const sliderProgress = new Set();
    const action = actionColors(theme);
    const mix = validMix(theme.mix) ? theme.mix : null;
    const controlInk = mix && contrastingInk(mix.first) === INK && contrastingInk(mix.second) === INK ? INK : BUTTON_INK;
    function gradient(target, x, y, width, height) {
        if (mix) return mixedGradient(target, mix.angle, [x, y, width, height], [mix.first, mix.second]);
        const lime = target.createLinearGradient(x, y, x + width, y + height);
        lime.addColorStop(0, action.start);
        lime.addColorStop(action.stop, theme.accent);
        lime.addColorStop(1, action.end);
        return lime;
    }
    function fieldPaint(target, { widget, x, y, width, height }) {
        if (widget.type === "combo") return gradient(target, x, y, width, height);
        const ratio = valueRatio(widget.value, widget.options?.min, widget.options?.max) ?? 0;
        edges.set(widget, x + width * ratio);
        if (ratio === 0) return "#000000";
        const paint = target.createLinearGradient(x, y, x + width, y);
        paint.addColorStop(0, mix?.first ?? action.start);
        if (!mix) paint.addColorStop(action.stop * ratio, theme.accent);
        paint.addColorStop(ratio, mix?.second ?? action.end);
        if (ratio < 1) {
            paint.addColorStop(ratio, "#000000");
            paint.addColorStop(1, "#000000");
        }
        return paint;
    }
    const track = (target, x, y, width, height) => {
        const widget = width > 35 && Math.abs(height - LiteGraph.NODE_WIDGET_HEIGHT) < 1 && fieldAt(y);
        pathField = widget ? { widget, x, y, width, height } : undefined;
    };
    return paintContext(ctx, {
        beginPath(target) {
            pathField = undefined;
            arrowField = undefined;
            return target.beginPath();
        },
        moveTo(target, x, y) {
            arrowField = fields.find(widget => y >= widget.y && y < widget.y + LiteGraph.NODE_WIDGET_HEIGHT);
            arrowX = x;
            return target.moveTo(x, y);
        },
        roundRect(target, x, y, width, height, radii) {
            track(target, x, y, width, height);
            return target.roundRect(x, y, width, height, radii);
        },
        rect(target, x, y, width, height) {
            track(target, x, y, width, height);
            return target.rect(x, y, width, height);
        },
        fill(target, ...args) {
            const old = target.fillStyle;
            const field = pathField;
            if (field) {
                target.fillStyle = fieldPaint(target, field);
            } else if (arrowField) {
                if ([LiteGraph.WIDGET_TEXT_COLOR, contrastingInk(theme.surface)].some(color =>
                    color?.toLowerCase() === old)) {
                    target.fillStyle = arrowField.type === "combo" || arrowX < edges.get(arrowField) ? controlInk : INK;
                }
            }
            try { return target.fill(...args); }
            finally { target.fillStyle = old; }
        },
        stroke(target, ...args) {
            const old = target.strokeStyle;
            if (pathField) target.strokeStyle = "#515a2a";
            try { return target.stroke(...args); }
            finally { target.strokeStyle = old; }
        },
        fillRect(target, x, y, width, height) {
            const field = fieldAt(y);
            if (field?.type === "slider" && edges.has(field)) {
                if (sliderProgress.has(field)) return target.fillRect(x, y, width, height);
                sliderProgress.add(field);
                return;
            }
            if ((!byTop(y) && !field) || width < 35 || height < 6) return target.fillRect(x, y, width, height);
            const old = target.fillStyle;
            target.fillStyle = field ? fieldPaint(target, { widget: field, x, y, width, height })
                : gradient(target, x, y, width, height);
            if (field?.type === "slider") {
                try { return target.fillRect(x, y, width, height); }
                finally { target.fillStyle = old; }
            }
            target.beginPath();
            target.roundRect(x, y, width, height, Math.min(6, height / 2));
            target.fill();
            target.fillStyle = old;
        },
        fillText(target, text, x, y, ...rest) {
            const field = fieldAtText(y);
            if (!field && !byText(y)) return target.fillText(text, x, y, ...rest);
            const old = target.fillStyle;
            if (field && field.type !== "combo") {
                const edge = edges.get(field);
                const width = Math.min(target.measureText(text).width, rest[0] ?? Infinity);
                const offset = target.textAlign === "center" ? width / 2
                    : ["right", "end"].includes(target.textAlign) ? width : 0;
                const start = x - offset;
                target.fillStyle = start + width <= edge ? "#000000" : "#ffffff";
                if (start < edge && edge < start + width) {
                    const position = (edge - start) / width;
                    const textInk = target.createLinearGradient(start, y, start + width, y);
                    textInk.addColorStop(0, "#000000");
                    textInk.addColorStop(position, "#000000");
                    textInk.addColorStop(position, "#ffffff");
                    textInk.addColorStop(1, "#ffffff");
                    target.fillStyle = textInk;
                }
            } else target.fillStyle = controlInk;
            try { return target.fillText(field ? text : String(text).toUpperCase(), x, y, ...rest); }
            finally { target.fillStyle = old; }
        },
    }, (key, value) => {
        if (typeof value !== "string") return value;
        if (Object.hasOwn(modes, value)) return modes[value];
        const lower = value.toLowerCase();
        return Object.hasOwn(modes, lower) ? modes[lower] : value;
    });
}

function scaleColor(color, scale) {
    const channels = [1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * scale));
    return `rgb(${channels.join(",")})`;
}

function contrastingInk(color) {
    const luminance = [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
        const value = parseInt(color.slice(index * 2 + 1, index * 2 + 3), 16) / 255;
        return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    }, 0);
    return luminance < 0.18 ? INK : "#121212";
}

function controlPopup(event) {
    popupOrigin = undefined;
    const canvas = canvasOwner;
    if (event.button !== 0 || !canvas?.graph || !canvas.ds?.convertCanvasToOffset) return;
    const rect = canvas.canvas.getBoundingClientRect();
    const [x, y] = canvas.ds.convertCanvasToOffset([event.clientX - rect.x, event.clientY - rect.y]);
    const node = canvas.graph.getNodeOnPos?.(x, y);
    if (!nodes.has(node) || node.flags?.collapsed) return;
    const row = node.widgets?.find(widget => {
        const top = widget.last_y ?? widget.y;
        return Number.isFinite(top) && y - node.pos[1] >= top
            && y - node.pos[1] < top + LiteGraph.NODE_WIDGET_HEIGHT;
    });
    const selector = row?.type === "combo" ? ".litecontextmenu"
        : ["text", "string", "number"].includes(row?.type) ? ".graphdialog" : null;
    if (!selector) return;
    popupOrigin = { node, selector, before: new Set(document.querySelectorAll(selector)),
        expires: performance.now() + 600 };
}

function releaseCanvas() {
    releaseShape?.();
    releaseShape = undefined;
    canvasOwner?.canvas.removeEventListener("pointerdown", controlPopup, true);
    canvasOwner = undefined;
    popupOrigin = undefined;
}

function chevron(ctx, node, options, accent) {
    const height = options?.title_height ?? LiteGraph.NODE_TITLE_HEIGHT ?? 30;
    const x = height / 2;
    ctx.save();
    ctx.translate(x, -x);
    ctx.beginPath();
    ctx.roundRect(-8, -8, 16, 16, 4);
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.strokeStyle = FRAME;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (node.flags?.collapsed) ctx.rotate(-Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-3.5, -1.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(3.5, -1.5);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function collapsedPaint(ctx, node, style) {
    const { theme, collapsed } = style;
    const width = node.renderingSize?.[0] ?? node._collapsed_width ?? node.size[0];
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    if (collapsed === "lime") {
        const action = actionColors(theme);
        gradient.addColorStop(0, action.start);
        gradient.addColorStop(action.stop, action === DEFAULT_ACTION ? MOSS.accent : theme.accent);
        gradient.addColorStop(1, action.end);
    } else {
        const dark = scaleColor(theme.title, 0.15);
        gradient.addColorStop(0, theme.accent);
        gradient.addColorStop(0.025, theme.accent);
        gradient.addColorStop(0.025, dark);
        gradient.addColorStop(0.42, dark);
        gradient.addColorStop(1, scaleColor(theme.accent, 0.24));
    }
    return gradient;
}

function compactMix(theme) {
    const { opacity, first, second } = theme.mix;
    const alpha = Math.round(opacity * 255).toString(16).padStart(2, "0");
    return [first + alpha, second + alpha];
}

function mixedBar(ctx, node, style, height) {
    const { theme, collapsed } = style;
    const colors = node.flags?.collapsed && collapsed === "lime" ? compactMix(theme) : shellColors(theme, "title");
    return mixedGradient(ctx, theme.mix.angle, [0, -height, node.renderingSize[0], height], colors);
}

function attachNode(node, style) {
    const record = { style, release: [] };
    const add = (method, wrap) => record.release.push(replaceMethod(node, method, wrap));
    add("drawTitleBarBackground", original => function (ctx, ...args) {
        const { theme } = record.style;
        const collapsed = this.flags?.collapsed;
        const mixed = validMix(theme.mix);
        if (!nodes.has(this) || (this.onDrawTitleBar && !collapsed && !mixed)) return original.call(this, ctx, ...args);
        const height = args[0]?.title_height ?? LiteGraph.NODE_TITLE_HEIGHT;
        const fill = mixed ? mixedBar(ctx, this, record.style, height)
            : collapsed ? collapsedPaint(ctx, this, record.style) : theme.title;
        return original.call(this, paintContext(ctx, {}, (key, color) =>
            key === "fillStyle" ? fill : color), ...args);
    });
    add("drawTitleBox", original => function (ctx, ...args) {
        if (!nodes.has(this) || this.onDrawTitleBox || this.boxcolor ||
            this.execute_triggered > 0 || this.action_triggered > 0) {
            return original.call(this, ctx, ...args);
        }
        return chevron(ctx, this, args[0], record.style.theme.accent);
    });
    add("drawTitleText", original => function (ctx, ...args) {
        const { theme, collapsed } = record.style;
        const tag = validTitleTag(record.style.tag) ? record.style.tag : null;
        const compact = this.flags?.collapsed;
        if (!nodes.has(this) || (this.onDrawTitleText && !compact && !tag)) return original.call(this, ctx, ...args);
        const mixed = validMix(theme.mix);
        const ink = mixed ? INK : compact ? (collapsed === "lime" ? BUTTON_INK : theme.accent) : contrastingInk(theme.title);
        const titleHeight = args[0]?.title_height ?? LiteGraph.NODE_TITLE_HEIGHT;
        const node = this;
        return original.call(this, paintContext(ctx, {
            measureText: (target, text) => target.measureText(String(text).toUpperCase()),
            fillText(target, text, x, y, maxWidth) {
                const label = String(text).toUpperCase();
                if (!tag || !label || Math.abs(x - titleHeight) > 1) {
                    if (mixed) {
                        target.save();
                        target.strokeStyle = "#111411";
                        target.lineWidth = 2;
                        target.lineJoin = "round";
                        if (maxWidth === undefined) target.strokeText(label, x, y);
                        else target.strokeText(label, x, y, maxWidth);
                        target.restore();
                    }
                    return maxWidth === undefined ? target.fillText(label, x, y) : target.fillText(label, x, y, maxWidth);
                }
                const measured = Math.min(target.measureText(label).width, maxWidth ?? Infinity);
                const available = node.renderingSize[0] - x - 5;
                const width = Math.min(measured, available);
                if (width <= 0) return;
                drawTitleTag(target, tag, x - 4, -titleHeight + 4, width + 8, titleHeight - 8);
                const old = target.fillStyle;
                target.fillStyle = INK;
                try { return target.fillText(label, x, y, width); }
                finally { target.fillStyle = old; }
            },
        }, (key, color) => key === "fillStyle" ? ink : color), ...args);
    });
    add("drawWidgets", original => function (ctx, ...args) {
        if (!nodes.has(this)) return original.call(this, ctx, ...args);
        return original.call(this, widgetColors(ctx, this, record.style.theme), ...args);
    });
    return record;
}

function syncInstances(current, desired, attach) {
    let changed = false;
    for (const [item, record] of current) {
        if (desired.has(item)) continue;
        current.delete(item);
        for (const release of record.release) release();
        changed = true;
    }
    for (const [item, style] of desired) {
        const record = current.get(item);
        if (!record) {
            current.set(item, attach(item, style));
            changed = true;
        } else if (record.style !== style) {
            record.style = style;
            changed = true;
        }
    }
    return changed;
}

function syncElements(desired) {
    for (const element of elements.keys()) {
        if (desired.has(element)) continue;
        element.removeAttribute(DATA);
        element.removeAttribute("data-moss-node-mix");
        for (const key of CSS_TOKENS) element.style.removeProperty(`--moss-skin-${key}`);
    }
    for (const [element, style] of desired) {
        if (elements.get(element) === style) continue;
        element.setAttribute(DATA, "");
        const action = actionColors(style);
        const tokens = { ...style, well: scaleColor(style.surface, 0.67),
            "title-ink": contrastingInk(style.title), "body-ink": contrastingInk(style.surface),
            "action-start": action.start, "action-stop": `${action.stop * 100}%`, "action-end": action.end,
            "compact-accent": action === DEFAULT_ACTION ? MOSS.accent : style.accent };
        const mix = validMix(style.mix) ? style.mix : null;
        element.toggleAttribute("data-moss-node-mix", !!mix);
        if (mix) {
            tokens["mixed-title"] = mixedCss(mix.angle, shellColors(style, "title"));
            tokens["mixed-body"] = mixedCss(mix.angle, shellColors(style, "surface"));
            tokens["mixed-compact"] = mixedCss(mix.angle, compactMix(style));
            tokens["mixed-action"] = mixedCss(mix.angle, [mix.first, mix.second]);
            tokens["mixed-number"] = mixedCss(90, [mix.first, mix.second]);
            tokens["mixed-ink"] = contrastingInk(mix.first) === INK && contrastingInk(mix.second) === INK ? INK : BUTTON_INK;
        }
        for (const key of CSS_TOKENS) {
            const property = `--moss-skin-${key}`;
            if (tokens[key] === undefined) element.style.removeProperty(property);
            else element.style.setProperty(property, tokens[key]);
        }
    }
    elements = desired;
}

function markControls(container, desired) {
    for (const el of container.querySelectorAll('select, [role="combobox"], .p-select, .p-dropdown, button[aria-haspopup="listbox"]')) {
        const anchor = el.closest(".p-select, .p-dropdown")
            ?? (el.tagName === "BUTTON" ? el.parentElement : el);
        if (anchor && anchor !== container && container.contains(anchor)) desired.set(anchor, "combo");
    }
    for (const trigger of container.querySelectorAll('button[class*="justify-between"]:has([class*="chevron-down"])')) {
        desired.set(trigger, "combo");
    }
    for (const el of container.querySelectorAll('input[type="number"], [role="spinbutton"], .p-inputnumber-input')) {
        const anchor = el.closest(".p-inputnumber")
            ?? el.parentElement.closest('[class*="bg-component-node-widget-background"]') ?? el.parentElement;
        if (anchor && anchor !== container && container.contains(anchor) && !desired.has(anchor)) {
            desired.set(anchor, "number");
        }
    }
}

function removeReadout(input, readout) {
    input.removeAttribute("data-moss-value-mirror");
    input.removeAttribute("data-moss-value-flat");
    input.style.removeProperty("--moss-value-edit-ink");
    readout?.remove();
    numericReadouts.delete(input);
}

function visibleNumericInk(input, row, ratio) {
    if (!(input instanceof HTMLInputElement) || !input.parentElement) return false;
    if (!numericReadouts.has(input)) {
        // The native scrubber's positioned value area holds the mirror without affecting interaction.
        let readout = null;
        if (getComputedStyle(input).position === "absolute") {
            readout = document.createElement("span");
            readout.className = "moss-number-readout";
            readout.setAttribute("aria-hidden", "true");
            input.after(readout);
            input.setAttribute("data-moss-value-mirror", "");
        } else input.setAttribute("data-moss-value-flat", "");
        numericReadouts.set(input, readout);
    }
    const value = numericReadouts.get(input);
    const bounds = row.getBoundingClientRect(), field = input.getBoundingClientRect();
    const cut = field.width ? Math.min(100, Math.max(0, (bounds.left + bounds.width * ratio - field.left) * 100 / field.width)) : 0;
    if (value) {
        if (input.nextElementSibling !== value) input.after(value);
        const nextCut = `${cut.toFixed(2)}%`;
        if (value.style.getPropertyValue("--moss-value-ink-cut") !== nextCut) value.style.setProperty("--moss-value-ink-cut", nextCut);
        if (value.textContent !== input.value) value.textContent = input.value;
    }
    if (!value || document.activeElement === input) {
        const css = getComputedStyle(input), width = input.offsetWidth;
        valueMetrics ??= document.createElement("canvas").getContext("2d");
        valueMetrics.font = css.font;
        const inStart = Number.parseFloat(css.paddingLeft) || 0;
        const inEnd = width - (Number.parseFloat(css.paddingRight) || 0);
        const text = Math.min(valueMetrics.measureText(input.value).width, Math.max(0, inEnd - inStart));
        const middle = css.textAlign === "right" ? inEnd - text / 2
            : css.textAlign === "center" ? width / 2 : inStart + text / 2;
        const editInk = cut >= middle / width * 100 ? "#000000" : "#ffffff";
        if (input.style.getPropertyValue("--moss-value-edit-ink") !== editInk) input.style.setProperty("--moss-value-edit-ink", editInk);
    }
    return true;
}

function syncControls(desired) {
    const activeInputs = new Set();
    for (const element of controls.keys()) {
        if (desired.has(element)) continue;
        element.removeAttribute(CONTROL);
        element.style.removeProperty(VALUE);
    }
    for (const [element, kind] of desired) {
        if (controls.get(element) !== kind) {
            element.setAttribute(CONTROL, kind);
            element.style.removeProperty(VALUE);
        }
        if (kind !== "number") continue;
        const input = element.matches('input, [role="spinbutton"]') ? element
            : element.querySelector('input[role="spinbutton"], input[type="number"], .p-inputnumber-input');
        if (!input) continue;
        const read = name => {
            const value = input.getAttribute(`aria-value${name}`) ?? (name === "now" ? input.value : input.getAttribute(name));
            return value == null || String(value).trim() === "" ? NaN : Number(value);
        };
        const ratio = valueRatio(read("now"), read("min"), read("max"));
        const value = ratio === null ? "" : `${ratio * 100}%`;
        if (element.style.getPropertyValue(VALUE) !== value) element.style.setProperty(VALUE, value);
        if (visibleNumericInk(input, element, ratio ?? 0)) activeInputs.add(input);
    }
    controls = desired;
    for (const [input, readout] of numericReadouts) {
        if (!activeInputs.has(input)) removeReadout(input, readout);
    }
}

export function syncSkin(state, entries, vuePane) {
    const nextNodes = new Map(), nextElements = new Map(), nextControls = new Map();
    const nextCollapsed = new Map();
    const nextTitleTags = new Map();
    for (const [key, style] of entries) {
        if (!style.theme) continue;
        const id = key.slice(key.indexOf(":") + 1);
        const node = state.graph.getNodeById(id);
        if (!node) continue;
        if (vuePane) {
            const shell = vuePane.querySelector(`.lg-node[data-node-id="${CSS.escape(id)}"]`);
            if (shell) {
                nextElements.set(shell, style.theme);
                nextCollapsed.set(shell, style.collapsed === "lime" ? "lime" : "gradient");
                if (validTitleTag(style.tag)) nextTitleTags.set(shell, style.tag);
                const widgets = shell.querySelector('.lg-node-widgets, [data-testid^="node-widgets-"]');
                if (widgets) markControls(widgets, nextControls);
                for (const trigger of shell.querySelectorAll('.lg-node-widgets [aria-expanded="true"][aria-controls]')) {
                    const controlled = document.getElementById(trigger.getAttribute("aria-controls"));
                    if (controlled && !shell.contains(controlled)) {
                        const popup = controlled.closest('[data-testid="widget-select-default-overlay"], [data-slot="select-content"], .p-select-overlay')
                            ?? controlled;
                        nextElements.set(popup, style.theme);
                    }
                }
            }
        } else {
            nextNodes.set(node, style);
            for (const widget of node.widgets ?? []) {
                if (widget.element instanceof HTMLElement) {
                    nextElements.set(widget.element, style.theme);
                    markControls(widget.element, nextControls);
                }
            }
        }
    }
    if (canvasOwner && (canvasOwner !== state?.canvas || !nextNodes.size)) releaseCanvas();
    if (nextNodes.size && !releaseShape) {
        canvasOwner = state.canvas;
        releaseShape = replaceMethod(canvasOwner, "drawNodeShape", original =>
            function (node, ctx, size, color, background, ...args) {
                const theme = nodes.get(node)?.style.theme;
                if (validMix(theme?.mix)) {
                    const [width, height] = size;
                    const fill = mixedGradient(ctx, theme.mix.angle, [0, 0, width, height], shellColors(theme, "surface"));
                    let bodyPending = true;
                    const bodyContext = paintContext(ctx, { fill(target, ...params) {
                        if (!bodyPending) return target.fill(...params);
                        bodyPending = false;
                        if (node.flags?.collapsed) return;
                        const clip = new Path2D();
                        clip.rect(-1, 0, width + 2, height + 2);
                        target.save();
                        try {
                            target.clip(clip);
                            return target.fill(...params);
                        } finally { target.restore(); }
                    } });
                    return original.call(this, node, bodyContext, size, color, fill, ...args);
                }
                return original.call(this, node, ctx, size, color, theme?.surface ?? background, ...args);
            });
        canvasOwner.canvas.addEventListener("pointerdown", controlPopup, { capture: true, passive: true });
    }
    if (popupOrigin) {
        const theme = nextNodes.get(popupOrigin.node)?.theme;
        if (theme && !popupOrigin.element && performance.now() <= popupOrigin.expires) {
            popupOrigin.element = [...document.querySelectorAll(popupOrigin.selector)]
                .find(element => !popupOrigin.before.has(element));
        }
        if (theme && popupOrigin.element?.isConnected) nextElements.set(popupOrigin.element, theme);
        else if (!theme || popupOrigin.element || performance.now() > popupOrigin.expires) popupOrigin = undefined;
    }
    const nodeChanged = syncInstances(nodes, nextNodes, attachNode);
    syncElements(nextElements);
    syncControls(nextControls);
    for (const shell of collapsedHeaders.keys()) {
        if (!nextCollapsed.has(shell)) shell.removeAttribute(COMPACT);
    }
    for (const [shell, variant] of nextCollapsed) {
        if (collapsedHeaders.get(shell) !== variant) shell.setAttribute(COMPACT, variant);
    }
    collapsedHeaders = nextCollapsed;
    for (const shell of titleTags.keys()) {
        if (!nextTitleTags.has(shell)) setTitleTag(shell, null);
    }
    for (const [shell, tag] of nextTitleTags) {
        if (titleTags.get(shell) !== tag) setTitleTag(shell, tag);
    }
    titleTags = nextTitleTags;
    if (nodeChanged) state?.canvas.setDirty(true, true);
}

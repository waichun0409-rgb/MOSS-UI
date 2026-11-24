export const ICONS = {
    workflow: ["流程", "M12 6v4m-6 7v-4h12v4M10 2h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM4 17h4v4H4zm12 0h4v4h-4z"],
    prompt: ["提示詞", "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 4h8m-8 4h5"],
    image: ["圖像", "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 12 5-5 4 4 3-3 6 6M17 8h.01"],
    video: ["影片", "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm5 4 5 3-5 3V9Z"],
    voice: ["聲音", "M10 5a2 2 0 0 1 4 0v6a2 2 0 0 1-4 0V5Zm-3 6v1a5 5 0 0 0 10 0v-1m-5 6v4m-3 0h6"],
    model: ["模型", "M8 3h8l5 9-5 9H8l-5-9 5-9Zm4 4 4 5-4 5-4-5 4-5Z"],
    cube: ["3D 資產", "m12 2 8 5v10l-8 5-8-5V7l8-5Zm0 10 8-5M4 7l8 5v10"],
    translate: ["翻譯", "M3 6h10m-5-3v3m-3 3c1 3 4 6 7 7M11 6c-1 5-4 8-8 10m10 4 4-9 4 9m-7-2h6"],
    compare: ["視覺比較", "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm8-2v18M6 15l3-3m6 3 3-3"],
    levels: ["調整", "M4 6h16M4 12h16m-16 6h16M8 4v4m8 2v4m-6 2v4"],
    sampling: ["取樣", "m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 0v9m8-4.5-8 4.5-8-4.5m8 4.5v9"],
};

export const CATEGORIES = {
    sampling: ["SAMPLING", "sampling"],
    compare: ["VISUAL COMPARISON", "compare"],
    prompting: ["PROMPTING", "prompt"],
};

export const CONTAINERS = { outline: "雙色細框", blend: "雙色漸層底", split: "雙色分區" };
export const DEFAULT_TAGS = {
    titleIcon: "none", category: "none", icon: "auto", text: "",
    container: "outline", first: "#dbff37", second: "#63dec5",
};
const paths = new Map();

export function readTags(value) {
    return {
        titleIcon: Object.hasOwn(ICONS, value?.titleIcon) ? value.titleIcon : "none",
        category: (value?.category === "custom" || Object.hasOwn(CATEGORIES, value?.category))
            ? value.category : "none",
        icon: Object.hasOwn(ICONS, value?.icon) ? value.icon : "auto",
        text: typeof value?.text === "string" ? value.text.trim().slice(0, 48) : "",
        container: Object.hasOwn(CONTAINERS, value?.container) ? value.container : DEFAULT_TAGS.container,
        first: /^#[\da-f]{6}$/i.test(value?.first) ? value.first : DEFAULT_TAGS.first,
        second: /^#[\da-f]{6}$/i.test(value?.second) ? value.second : DEFAULT_TAGS.second,
    };
}

function drawIcon(ctx, icon, x, y, size, color) {
    if (!paths.has(icon)) paths.set(icon, new Path2D(ICONS[icon][1]));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.5;
    ctx.stroke(paths.get(icon));
    ctx.restore();
}

function fitText(ctx, text, width) {
    if (width <= 0) return "";
    if (ctx.measureText(text).width <= width) return text;
    const characters = Array.from(text);
    while (characters.length && ctx.measureText(characters.join("") + "…").width > width) characters.pop();
    return characters.length ? characters.join("") + "…" : "";
}

function badge(ctx, x, y, width, label, icon, tags) {
    const { first, second, container } = tags;
    const height = 23;
    const top = y - height / 2;
    const contour = new Path2D();
    contour.roundRect(x, top, width, height, container === "blend" ? 11.5 : 7);
    const fill = ctx.createLinearGradient(x, top, x + width, top);
    if (container === "split") {
        const boundary = Math.min(1, 26 / width);
        fill.addColorStop(0, first + "72");
        fill.addColorStop(boundary, first + "42");
        fill.addColorStop(boundary, second + "31");
        fill.addColorStop(1, second + "55");
    } else {
        const opacity = container === "blend" ? "56" : "15";
        fill.addColorStop(0, first + opacity);
        fill.addColorStop(1, second + opacity);
    }
    const edge = ctx.createLinearGradient(x, top, x + width, top);
    edge.addColorStop(0, first);
    edge.addColorStop(1, second);
    ctx.fillStyle = "#101313";
    ctx.fill(contour);
    ctx.fillStyle = fill;
    ctx.fill(contour);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke(contour);
    drawIcon(ctx, icon, x + 6, y - 7, 14, "#eef5f3");
    ctx.fillStyle = "#f3f4f6";
    ctx.fillText(fitText(ctx, label, width - 31), x + 24, y + 0.25);
}

export function drawGroupTags(ctx, title, x, y, width, tags, ink, outline) {
    const category = tags.category === "custom" ? [tags.text, "workflow"] : CATEGORIES[tags.category];
    const label = category?.[0] ?? "";
    const icon = tags.icon === "auto" ? category?.[1] : tags.icon;
    const titleFont = ctx.font;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const badgeFont = "650 11px system-ui, sans-serif";
    ctx.font = badgeFont;
    const reserve = tags.titleIcon === "none" ? 0 : 28;
    const badgeWidth = label ? Math.min(ctx.measureText(label).width + 31, Math.max(0, width - reserve - 26), width * 0.59) : 0;
    const showBadge = badgeWidth >= 28;
    ctx.font = titleFont;
    if (reserve && width >= 20) {
        const tile = new Path2D();
        tile.roundRect(x, y - 10, 20, 20, 5);
        ctx.fillStyle = "#151a19";
        ctx.fill(tile);
        ctx.strokeStyle = "#424b43";
        ctx.lineWidth = 1;
        ctx.stroke(tile);
        drawIcon(ctx, tags.titleIcon, x + 3, y - 7, 14, "#eef5f3");
    }
    const titleText = fitText(ctx, title, width - reserve - (showBadge ? badgeWidth + 8 : 0));
    if (outline && titleText) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.25;
        ctx.lineJoin = "round";
        ctx.strokeText(titleText, x + reserve, y);
    }
    ctx.fillStyle = ink;
    if (titleText) ctx.fillText(titleText, x + reserve, y);
    if (showBadge) {
        const at = x + reserve + (titleText ? ctx.measureText(titleText).width + 8 : 0);
        ctx.font = badgeFont;
        badge(ctx, at, y, badgeWidth, label, icon, tags);
    }
}

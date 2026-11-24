export const TAG_VARIANTS = {
    outline: "雙色細框",
    blend: "雙色漸層底",
    split: "雙色分區",
};

export const TAG_DIRECTIONS = {
    horizontal: ["由左至右", 90],
    reverse: ["由右至左", 270],
    vertical: ["由上至下", 180],
    upward: ["由下至上", 0],
    diagonal: ["左上至右下", "to bottom right"],
    custom: ["自訂角度"],
};

export const TAG_DEFAULT = {
    variant: "outline",
    first: "#dbff37",
    second: "#63dec5",
    direction: "horizontal",
};

export const DEFAULT_TAG_ANGLE = 135;
const TAG_BACKGROUND = [16, 21, 19];

export function validTitleTag(tag) {
    return !!tag && Object.hasOwn(TAG_VARIANTS, tag.variant) && Object.hasOwn(TAG_DIRECTIONS, tag.direction)
        && [tag.first, tag.second].every(color => typeof color === "string" && /^#[\da-f]{6}$/i.test(color))
        && (tag.direction !== "custom" || (Number.isInteger(tag.angle) && tag.angle >= 0 && tag.angle < 360));
}

function mix(color, amount) {
    const channels = TAG_BACKGROUND.map((base, index) => {
        const hex = 1 + index * 2;
        return Math.round(base + (parseInt(color.slice(hex, hex + 2), 16) - base) * amount);
    });
    return `rgb(${channels.join(", ")})`;
}

function design({ variant, first, second }) {
    const edge = [[0, first], [1, second]];
    if (variant === "split") {
        const left = mix(first, 0.38), right = mix(second, 0.24);
        return { edge, radius: 5, fill: [[0, left], [0.32, left], [0.32, right], [1, right]] };
    }
    const intensity = variant === "blend" ? 0.35 : 0.10;
    const radius = variant === "blend" ? 100 : 6;
    return { edge, radius, fill: [[0, mix(first, intensity)], [1, mix(second, intensity)]] };
}

function angleOf(tag) {
    return tag.direction === "custom" ? tag.angle : TAG_DIRECTIONS[tag.direction][1];
}

export function setTitleTag(element, tag) {
    if (!tag) {
        element.removeAttribute("data-moss-node-tag");
        for (const property of ["fill", "edge", "radius"]) element.style.removeProperty(`--moss-node-tag-${property}`);
        return;
    }
    const { edge, fill, radius } = design(tag);
    const angle = angleOf(tag);
    const direction = typeof angle === "string" ? angle : `${angle}deg`;
    const gradient = stops => `linear-gradient(${direction}, ${stops.map(([at, color]) => `${color} ${at * 100}%`).join(", ")})`;
    element.dataset.mossNodeTag = tag.variant;
    element.style.setProperty("--moss-node-tag-fill", gradient(fill));
    element.style.setProperty("--moss-node-tag-edge", gradient(edge));
    element.style.setProperty("--moss-node-tag-radius", `${radius}px`);
}

export function drawTitleTag(ctx, tag, x, y, width, height) {
    if (width <= 0 || height <= 0) return;
    const { edge, fill, radius } = design(tag);
    const angle = angleOf(tag);
    const radians = typeof angle === "number" ? angle * Math.PI / 180 : 0;
    const u = tag.direction === "diagonal" ? height : Math.sin(radians);
    const v = tag.direction === "diagonal" ? width : -Math.cos(radians);
    const reach = (Math.abs(u) * width + Math.abs(v) * height) / (2 * (u ** 2 + v ** 2));
    const cx = x + width / 2, cy = y + height / 2;
    const gradient = stops => {
        const g = ctx.createLinearGradient(cx - u * reach, cy - v * reach, cx + u * reach, cy + v * reach);
        for (const [at, color] of stops) g.addColorStop(at, color);
        return g;
    };
    // A separate path preserves the node renderer's current canvas path.
    const border = new Path2D();
    border.roundRect(x + 0.5, y + 0.5, Math.max(0, width - 1), Math.max(0, height - 1),
        Math.min(radius, height / 2));
    ctx.save();
    ctx.fillStyle = gradient(fill);
    ctx.fill(border);
    ctx.strokeStyle = gradient(edge);
    ctx.lineWidth = 1;
    ctx.stroke(border);
    ctx.restore();
}

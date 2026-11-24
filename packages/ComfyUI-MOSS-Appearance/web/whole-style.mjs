export const WHOLE_PRESETS = {
    graphite: ["石墨綠", "#57e6ae", "#e4ff89", "#121614", "#252c29", "#b6f45e", 105],
    olive: ["深橄欖黃", "#ffec82", "#8de961", "#191a0c", "#292b1d", "#f1f86a", 105],
    mint: ["薄荷青檸", "#59e6ac", "#e3ff88", "#0b1410", "#151d17", "#a4f5a1", 105],
    ember: ["餘燼琥珀", "#fc742b", "#ffdb79", "#1a0e09", "#251812", "#ffb462", 125],
    lagoon: ["潟湖青藍", "#4ce7d3", "#7faeff", "#08141b", "#111c26", "#64d6f0", 145],
    orchid: ["蘭紫玫瑰", "#aaa0ff", "#ff9ecb", "#130e19", "#1f1828", "#e1a7f2", 115],
    chartreuse: ["青檸冰藍", "#c5fa59", "#70dcf6", "#111614", "#1c2120", "#b0ec9e", 155],
};

export function wholePreset(id) {
    const [, first, second, title, surface, accent, angle] = WHOLE_PRESETS[id];
    return { title, surface, accent, mix: { first, second, angle, opacity: 0.94 } };
}

export function validMix(mix) {
    return !!mix
        && [mix.first, mix.second].every(c => typeof c === "string" && /^#[\da-f]{6}$/i.test(c))
        && Number.isInteger(mix.angle) && mix.angle >= 0 && mix.angle < 360
        && Number.isFinite(mix.opacity) && mix.opacity >= 0 && mix.opacity <= 1;
}

const channels = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));

export function shellColors(theme, part) {
    const base = channels(theme[part]);
    const tint = part === "title" ? 0.38 : 0.24;
    return [theme.mix.first, theme.mix.second].map(color => {
        const rgb = channels(color).map((value, index) => Math.round(base[index] * (1 - tint) + value * tint));
        return `rgba(${rgb.join(", ")}, ${theme.mix.opacity})`;
    });
}

export function mixedGradient(ctx, angle, [x, y, width, height], [first, second]) {
    const radians = angle * Math.PI / 180;
    const u = Math.sin(radians), v = -Math.cos(radians);
    const reach = (Math.abs(u) * width + Math.abs(v) * height) / 2;
    const cx = x + width / 2, cy = y + height / 2;
    const gradient = ctx.createLinearGradient(cx - u * reach, cy - v * reach, cx + u * reach, cy + v * reach);
    gradient.addColorStop(0, first);
    gradient.addColorStop(1, second);
    return gradient;
}

export function mixedCss(angle, [first, second]) {
    return `linear-gradient(${angle}deg, ${first}, ${second})`;
}

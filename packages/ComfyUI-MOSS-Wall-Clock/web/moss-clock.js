import { api } from "../../scripts/api.js";
import { app } from "../../scripts/app.js";

const views = new Set();
const labels = { idle: "待命", running: "執行中", complete: "已完成", cancelled: "已取消", error: "錯誤" };
const colors = { idle: "#9aa0b8", running: "#00e5ff", complete: "#39ff14", cancelled: "#ff6a00", error: "#ff2a55" };
let state = { status: "idle", elapsed_ms: 0 };
let anchor = performance.now();
let offset = null;
let bestRTT = Infinity;
let connected = false;
let syncing = false;

function accept(next, receipt = performance.now()) {
    if (next.epoch === state.epoch) {
        if (next.revision < state.revision) return;
        if (next.revision === state.revision && next.server_ms < state.server_ms) return;
    } else {
        offset = null;
        bestRTT = Infinity;
    }
    state = next;
    anchor = receipt;
    connected = true;
}

async function sync() {
    if (syncing) return;
    syncing = true;
    try {
        const begin = performance.now();
        // The RGB and MOSS packages use one observer when installed together.
        const response = await api.fetchApi("/ge_rgb_clock/state", { cache: "no-store" });
        if (!response.ok) throw new Error("Clock unavailable");
        const next = await response.json();
        const end = performance.now();
        accept(next, end);
        const rtt = end - begin;
        if (rtt < bestRTT) {
            bestRTT = rtt;
            offset = next.server_ms - (begin + end) / 2;
        }
    } catch {
        connected = false;
    } finally {
        syncing = false;
    }
}

function elapsed() {
    if (state.status !== "running" || !connected) return state.elapsed_ms || 0;
    const advance = offset === null ? performance.now() - anchor : performance.now() + offset - state.server_ms;
    return Math.max(0, state.elapsed_ms + advance);
}

function duration(ms) {
    const n = Math.max(0, Math.floor(ms));
    const minutes = String(Math.floor(n / 60000)).padStart(2, "0");
    const seconds = String(Math.floor(n / 1000) % 60).padStart(2, "0");
    const milliseconds = String(n % 1000).padStart(3, "0");
    return `${minutes}:${seconds}:${milliseconds}`;
}

function buildView() {
    const el = document.createElement("div");
    el.className = "ge-moss-wall-clock";
    el.innerHTML = `<div class="heading"><span class="brand">WALL CLOCK</span><span class="chip">待命</span></div><div class="dial"><div class="digits">00:00:000</div><div class="caption">QUEUE · ELAPSED TIME</div></div><div class="prompt">等待 Queue 任務</div>`;
    const chip = el.querySelector(".chip");
    const digits = el.querySelector(".digits");
    const prompt = el.querySelector(".prompt");

    return {
        el,
        render() {
            chip.textContent = connected ? labels[state.status] || state.status : "連線中斷";
            chip.style.color = connected ? colors[state.status] : "#ff6a00";
            digits.textContent = duration(elapsed());
            prompt.textContent = state.prompt_id ? `TASK / ${state.prompt_id}` : "等待 Queue 任務 · 無需接線";
        },
    };
}

app.registerExtension({
    name: "GraphEngineering.MossWallClock",
    setup() {
        const stylesheet = document.createElement("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = new URL("./moss-clock.css", import.meta.url).href;
        document.head.append(stylesheet);

        api.addEventListener("ge_rgb_clock", event => accept(event.detail));
        api.addEventListener("reconnecting", () => {
            state = { ...state, elapsed_ms: elapsed() };
            connected = false;
        });
        api.addEventListener("reconnected", () => {
            bestRTT = Infinity;
            void sync();
        });
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) {
                bestRTT = Infinity;
                void sync();
            }
        });
        void sync();
        setInterval(() => {
            if (views.size && !document.hidden) void sync();
        }, 3000);

        function frame() {
            if (!document.hidden) for (const view of views) view.render();
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    },
    registerCustomNodes() {
        class MossWallClock extends LiteGraph.LGraphNode {
            constructor() {
                super();
                this.title = "MOSS WALL CLOCK · 牆鐘";
                this.isVirtualNode = true;
                this.color = "#000000";
                this.bgcolor = "#000000";
                this.size = [520, 345];
                this.clockView = buildView();
                this.addDOMWidget("clock", "ge-wall-clock", this.clockView.el, {
                    serialize: false,
                    hideOnZoom: false,
                    getMinHeight: () => 310,
                    getHeight: () => 310,
                });
            }

            onAdded() {
                views.add(this.clockView);
                void sync();
            }

            onRemoved() {
                views.delete(this.clockView);
            }

            onResize(size) {
                size[0] = Math.max(500, size[0]);
                size[1] = Math.max(345, size[1]);
            }
        }

        LiteGraph.registerNodeType("Graph Engineering/MOSS Wall Clock", MossWallClock);
        MossWallClock.category = "Graph Engineering";
        MossWallClock.title = "MOSS Wall Clock · 牆鐘";
    },
});

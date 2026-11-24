# UI 元件模式與行為協議

本文件把 `#6075` 真正的視覺模式轉成可重用的規範。`P0` 為必須遵守；`P1` 是參考尺寸；`P2` 只有明確需要才加入。程式細節可在 `reference/` 查看。

## 1. 全節點構圖

```text
┌────────────────────────────── JET BLACK NODE TITLE ─────────────────────────────┐
│ 245px SIDE RAIL │  PREVIEW [256 × 192]                 [ICON EXPAND] │ FINAL JSON [ICON COPY] [ICON EXPAND] │
│ INPUTS + ICON   │  ┌─────────────────────────┐                     │ ┌──────────────────────────────────┐ │
│ SOCKET A        │  │   DARK-GRAY PREVIEW     │                     │ │     DARK-GRAY MONOSPACE JSON     │ │
│ SOCKET B        │  └─────────────────────────┘                     │ │         VERTICAL SCROLL          │ │
│ HISTORY [COUNT] │  REGIONS [3 REGIONS]        [COPY] [CLEAR]        │ │                                  │ │
│ [4 scroll rows] │  ┌─────────────────────────┐                     │ └──────────────────────────────────┘ │
│ CLEAR SELECTION │  │ DARK-GRAY TEXT + SCROLL │                     │                                      │
│ CLEAR ALL       │  └─────────────────────────┘                     │                                      │
│ [PREVIEW LAYOUT]│  ● READY                                 [INFO ID] │                                      │
│ [APPROVE & GEN] │                                              STATUS BAR                                    │
└───────────────────────────────────────────────────────────────────────────────────┘
```

這是三 INDEX 範本，不是所有新節點的固定 layout。沒有相應內容，不應建立空白的 PREVIEW / REGIONS / JSON。

## 2. 水平固定標題列

**結構**：`[ICON + SECTION TITLE] [DYNAMIC INFO TAG] [flex spacer] [FUNCTIONS]`，同一行。可以縮放內容區，但不能為了寬度犧牲標題行。INFO 貼著標題，按鈕靠右，不可蓋住按鈕。

精確預設：`section header 42px`、`nowrap`、`title font 650 11px`、`info pill min-height 21px`、`function buttons min-height 29px / compact width 64px`。正文不是標題，JSON 欄不需要強制 uppercase。

## 3. INDEX / CANVAS

- `PREVIEW`：中間顯示圖像或可視化。底色 `#202020` + 14px 點陣圖案；圖像不因容器變化變形。`EXPAND` 打開大圖，必要時 `FIT / 100%`。
- `REGIONS`：顯示元素清單、標籤與對應座標；正文等寬、可複製、可上下捲動。`COPY` 複製原文，`CLEAR` 依業務需求清除當前交付的**所有相關可視內容**（例如 preview + regions + final JSON），不應遺漏圖形。
- `FINAL JSON`：清楚列出真正下游使用的 JSON（不是另一份偽預覽）。保留完整的原始資料，排版顯示可 prettier，但 COPY 必須取規範的來源內容，勿改寫 JSON 欄位。
- `STATUS`：保持主節點底部固定，並用 **READY** 等大寫文字、狀態小點和可選 INFO TAG。狀態不應只用顏色表達。

## 4. 側欄與 HISTORY

`INPUTS` 在側欄頂部，以帶 icon 的深灰標籤標示；原生 Socket UI 及連線能力保留。`HISTORY` 在 socket 列下方，同樣用 icon + label + count tag 呈現。

- 展開後：`LIVE PREVIEW` 在上方；最多可見四筆歷史紀錄，每筆 32px 並相隔 4px。多於四筆則保留同一高度並以滾輪 / 側邊 Slide/Roll bar 捲動。
- 選擇一筆：同步回看與該筆交付**成套對應**的索引資料和預覽圖；不把舊紀錄當新指令執行。
- `CLEAR SELECTION`：清除所選筆的快取與清單記錄；`CLEAR ALL`：要求確認，再清空該節點歷史。清除預覽內容和清除歷史是兩種不同操作，不能混淆。
- 保存位置由新節點適用情況決定。錨點用 IndexedDB，並有 node-scoped key；新節點不可默認共享舊節點的儲存 key。

## 5. 按鈕層級和觸發

`COPY / EXPAND / CLEAR` 是小型工具列功能，使用同一 neon-gradient 語言；`PREVIEW / APPROVE` 是高優先級大按鈕（v1.1.2 min-height 88px），可在 25%、40%、55% ComfyUI 畫布縮放下使用。

- 每個按鈕都要有可辨識 icon 與**完整名稱**；不是裝飾。
- 按下後必須執行其標稱動作，或顯示清楚的缺少前提條件；不能實際做別的事。
- Approve 在沒有已完成草稿時應禁用；如在 HISTORY 回看狀態，不能不經授權直接用舊結果核准。
- 重複發起、延遲回報、失敗、重試都要有狀態回饋；不要把 `Queued` 誤報為 `Ready`。

## 6. 最常用的狀態切換

| 狀態 | 顯示 | 動作 |
| --- | --- | --- |
| EMPTY | `AWAITING PREVIEW` / `NO DATA` | 適時禁用 COPY/EXPAND/APPROVE |
| QUEUED | `QUEUED`，琥珀色提示點 | 避免同工作重複送出 |
| READY | `READY`，螢光色提示點 | 可以查看及（如有功能）核准 |
| ERROR | `ERROR` 或 `PREVIEW FAILED`，紅色提示點 | 明確錯誤文字，可修正後重試 |
| HISTORY | `HISTORY` | 可以閱讀；核准前回 LIVE PREVIEW |
| DISABLED | 低透明度，游標不可點 | 不准默默觸發後端 |

## 7. 相容與降級

- 新節點可只有一個 INDEX，不需為了「像」MOSS 而硬湊三 INDEX。
- 屏寬不足時，允許內容區水平捲動或獨立 EXPAND dialog，但不得換行工具列或遮蓋 socket。
- 在低縮放下，按鈕的實際點擊面積須測試；不能因 ComfyUI 自動隱藏 DOM widget 就聲稱已支援 25%。
- 字體層級、色彩和 Info Tag 規則優先於具體版面大小。對需顯示中文正文的節點，正文可為中文；英文 UI control labels 維持全大寫。

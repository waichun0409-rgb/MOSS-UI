# MOSS UI 驗收矩陣｜每項必須逐一標記

**打勾規則**：只有真正完成且有對應證據才可標 `PASS`；寫過但未測、部分完成或結果不一致應標 `PENDING` 或 `FAIL`，並指出原由。所有新節點 UI 任務建議附一份結果表。

| ID | 優先級 | 驗收準則 | 驗收方法 |
| --- | --- | --- | --- |
| UI-001 | P0 | 主體、標題、工具列、狀態列確實是 `#000000` | 檢查 CSS computed style + Vue/Classic 截圖 |
| UI-002 | P0 | 內容區為獨立 `#202020` 深灰，並非整個外殼灰化 | 檢查 preview/regions/JSON 級別 |
| UI-003 | P0 | 所有同類 FUNCTION BUTTON 的背景、邊框、字體、圖示一致 | 檢視 `COPY`、`CLEAR`、`EXPAND` 全部實例 |
| UI-004 | P0 | 功能按鈕**每個都帶 icon + 具名大寫標題** | 檢查 toolbar + sidebar + dialogs |
| UI-005 | P0 | 標題、INFO TAG、BUTTON 位於同一水平行，標題工具列不換行 | 用長 INFO/多按鈕測試 |
| UI-006 | P0 | 所有 UI tags / socket 名 / 狀態大寫；內容資料**保留原文** | 查 `READY`、`3 REGIONS`、JSON value |
| UI-007 | P0 | 所有動態 INFO 框同色同高同效果 | 尺寸、數量、hash 等至少各測一個 |
| UI-008 | P0 | 長 REGIONS / FINAL JSON 內部可滑動，節點外框大小不變 | 插入長文本並量測 node dimensions |
| UI-009 | P0 | PREVIEW / JSON / REGIONS 真正各有對應輸出，無 placeholder 假資料或串台 | 檢查 output payload 與 UI 渲染一致 |
| UI-010 | P0 | CLEAR 的範圍符合業務規格，關聯內容與圖片同步清除 | 操作後檢查全部 IDX 與 cache |
| UI-011 | P0 | 不修改沒有授權的既有節點、input、output、連線或原生開關 | 比對 Workflow JSON diff |
| UI-012 | P0 | 本節點啟停及模式不搶其他通路；未選中的 LLM/Editor 不會被呼叫 | 真實 Queue branch matrix |
| UI-013 | P0 | 25%、40%、55% 節點縮放均能點中預期大按鈕 | Vue/Classic Playwright 或人工重複測試 |
| UI-014 | P0 | UI 不遮蓋原生 Input/Output Socket；原本連線和拖曳仍可用 | Vue/Classic pointer tests |
| UI-015 | P0 | HISTORY 同時重現該筆所有索引與預覽，LIVE PREVIEW 可回當前資料 | 兩筆不同輸出比較 |
| UI-016 | P0 | HISTORY 清單可見最多四筆、能以滾輪與 Slider 查閱第五筆後的記錄 | 建立至少七筆紀錄測試 |
| UI-017 | P0 | 刪除單筆與 CLEAR ALL 的 UI、cache、重新載入效果一致 | 操作前後與 reload 測試 |
| UI-018 | P0 | QUEUED/READY/ERROR/禁用狀態真實對應執行結果 | 成功、故意報錯、重複點擊場景 |
| UI-019 | P1 | SIDE BAR 245px（三區範本）且 INPUTS/HISTORY 同家族、帶 icon | 以 computed style 與截圖驗證 |
| UI-020 | P1 | 大按鈕 min-height 88px、14px 文字、18px 圖示 | computed style + 縮放實測 |
| UI-021 | P1 | Dialog 可關閉、focus 合理，JSON 及圖像可放大 | 鍵盤、滑鼠、滾動互動測試 |
| UI-022 | P1 | 原始 JSON 精確保留，Copy 與下游使用正確資料 | 用 Unicode / 多行 JSON 驗證 |
| UI-023 | P1 | 新增程式範圍只作用於目標 node / class | 检查 CSS/JS selector scope |
| UI-024 | P1 | 有完整回退檔案與變更清單 | 比對 ZIP 與 workflow 差異 |

## 建議填寫的報告模板

```text
BUILD: <node package / workflow filename>
ANCHOR: MOSS UI 002 / v1.1.2
TEST ENV: <ComfyUI version, Vue/Classic, OS, model info>
CHECK: UI-001 PASS | screenshot <path>
CHECK: UI-002 PASS | computed background=...
CHECK: UI-008 PENDING | 尚未以長資料測試
CHECK: UI-012 FAIL | branch 2 accidentally invoked Layout node ...
P0 PASS: <N>/18 | P0 FAIL: <N> | P0 PENDING: <N>
P1 PASS: <N>/6 | P1 FAIL: <N> | P1 PENDING: <N>
UNTESTED: <clear list>
RESULT: NOT APPROVED unless all applicable P0 cases PASS
```

P0 規則中，不適用的新節點元件標記 `N/A`，寫明原因，**不要假裝已通過該元件的測試**。

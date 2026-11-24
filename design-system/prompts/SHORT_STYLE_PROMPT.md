# MOSS UI · 快速注入版

請把本次新 ComfyUI 節點設計成 **MOSS LAYOUT 錨點 002**（`MOSS_Layout_Review_Custom_Nodes_v1.1.2.zip` 的 `#6075`）同款 UI 家族：**JET BLACK + NEON-LIME**。

硬性視覺規格：節點主體、標題、toolbar、status 真正 `#000000`；只有 PREVIEW/REGIONS/JSON 等內容 canvas 用 `#202020`；框線 `#303030`；螢光品牌色 `#dbff37`；所有 FUNCTION BUTTON 使用統一漸層 `linear-gradient(105deg,#74f986 0%,#d8ff35 75%,#ebff56 100%)`，按鈕左側 icon、右側完整大寫名稱（`COPY` / `CLEAR` / `EXPAND`）。全部 UI 標題、socket 名稱、INFO 與 `READY` 等狀態大寫；正文和 JSON 不得改大小寫。動態 INFO pill 統一 `background #2b2f1b / border #515a2a / text #dfff6b`。INDEX toolbar 單行水平排：`TITLE [INFO] ..... [FUNCTIONS]`，**不可換行、錯位或疊到按鈕**。長資料在內部滾動並有 Slide/Roll bar，不能撐高節點。含左右區的複雜節點可使用 **245px sidebar**；需要大型動作時，按鈕 **min-height 88px / 14px 字 / 18px icon**，且需在畫布 25%、40%、55% 縮放可點擊。HISTORY 只有需要才增加，每次最多四筆顯示，能滾動更多，舊資料與 LIVE 資料明確分離。

**工程約束**：只繼承設計系統，**不強行複製三區結構、不新增無用按鈕、不重複模型選單或 LLM 開關、不更動未授權原節點和原 Workflow 接線**；維持 ComfyUI Vue/Classic 操作與 socket 連接；每項驗收必須有真實證據，未測不能稱 PASS。需要完整規格可查 `MOSS_UI_DESIGN_EXPERIENCE_PACK_v1.0.zip` 的 `docs/`、`data/` 和 `reference/`。

以下是本次新節點任務：<貼上新節點的功能與原始檔案／接口／允許改動範圍>。

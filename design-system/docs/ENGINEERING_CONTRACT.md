# ComfyUI 自訂節點 UI 工程協議

本文件保留錨點 002 的工程教訓，但**不把 #6075 專用方法當成所有新節點通用 API**。每次接入前以使用者提供的 ComfyUI 版本、原生 API、現有節點類別、Input/Output 資料型別、Subgraph 接線與實際行為為準。

## 1. 前後端責任

- **Python**：資料模型、輸入驗證、計算、推理、I/O、明確的輸出。正確回傳該節點已有的輸出類型；不讓 UI 文案影響模型邏輯。
- **JavaScript**：UI 交互（展開、清除當前顯示、複製、預覽、紀錄切換）、狀態視覺化、ComfyUI 事件聯接。不能假設 JS 顯示成功等於後端執行成功。
- **CSS**：以節點專屬 selector/class 前綴限制作用範圍，避免污染原生 ComfyUI 或其他節點樣式。
- **資料來源唯一**：如果新節點已有 LLM 模型選單、啟用切換、卸載控制、原生 Queue，不得新增第二套看似相同的控制。多通路要由原有 selector 統一，而不是每個子節點各自競爭開關。

## 2. UI 不可破壞 Workflow

禁止為了 UI 外觀擅自替換、刪除或改寫使用者原有的非目標節點、節點 ID、Subgraph 邊界、wire 連線、Widget values、Prompt 結構。UI 改造需要變更接線時，先列出理由、最小差異、回退方式、測試矩陣。

**重點教訓：** 僅檢查節點可載入不足以證明流程正確。三路提示詞選擇為 1/2/3 時，沒有選到的路徑不得多跑 LLM / Layout / 原生 Editor 輸出，也不能因未接的 optional input 令流程失敗。對有 lazy input、原生 output node、subgraph Proxy、Set/Get 的工程更要執行真實 Queue 測試。

## 3. Vue Nodes / Classic Canvas 相容

錨點原始碼展示兩組 UI 呈現層：

- **Vue Nodes**：為節點加上特定 data attribute、使用 scoped `.lg-node` 選擇器與 `DOMWidget` 組裝；保留原生 widget、slot 與框架 lifecycle。
- **Classic Canvas**：可能需要繪製背景/標題/INPUTS tag，但不可覆蓋 LiteGraph 內建的 hit-testing、連線、拖曳及節點選取。若包覆 `drawSlots`，必須再執行原生 draw。
- **低縮放**：錨點的 `addDOMWidget` 指定 `hideOnZoom: false`，這是針對低縮放被隱藏問題的解法；新工程要按照實際 ComfyUI 版本檢查該屬性是否仍有效，不能原樣貼上後就宣稱通過。
- **事件**：必要時阻擋 DOM widget 中 `pointerdown`、`mousedown`、`touch`、`keydown` 向圖畫布冒泡，但不得阻擋滑鼠滾輪在資料區正常捲動。對 UI 以外的空白畫布需維持拖曳/縮放。

## 4. Scroll 行為，不只是視覺

滑塊不是裝飾。錨點以 `input[type=range]` 作為可見的垂直 Slide/Roll bar，配合元素實際 `scrollTop`、`scrollHeight - clientHeight`、`wheel`、`touch`、`ResizeObserver` 同步。新節點需驗證：

1. 可看到四筆歷史以外的記錄；捲動不造成節點增加外框高度。
2. 可看到 REGIONS / JSON 的末端文字；滑塊位置隨捲動更新，拉動滑塊也能控制內容。
3. 清空內容、切換 HISTORY、變更尺寸後，滾動範圍/滑塊上限重新計算。
4. 以真正大於容器長度的測試資料進行測試；短資料不能證明捲動已通過。

## 5. History 與即時資料

`LIVE PREVIEW` 與 `HISTORY` 是不同資料檢視狀態。錨點 `history.mjs` 使用 IndexedDB，以 scope/node id 隔離儲存，內容包括圖片 Blob、JSON、REGIONS、尺寸與草稿標識。新節點可以採用適合的儲存方案，但必須：避免跨節點資料串台；管理圖片物件 URL 記憶體；明確對應各筆紀錄；單筆刪除和清空後同步 UI；有操作失敗的訊息。

**不得**把已讀回的 History 內容偷偷當成即時已核准資料，或把 `CLEAR PREVIEW` 等同 `CLEAR HISTORY`。

## 6. 原始輸出不可被格式化邏輯改寫

- JSON 文本在螢幕可經 `JSON.stringify(..., null, 2)` 美化，但原始資料應另有 `raw` 欄保存，COPY/下游應使用設計指定的精確值。
- DATA / REGIONS 是工作結果，不能因為樣式要求全大寫而改寫內容。
- 預覽圖需與本次輸出一致；狀態 `READY` 只在真正有完成交付後顯示，不能只根據按鈕曾被按下推斷。

## 7. 實驗與驗收證據分級

| 等級 | 可聲稱內容 | 不可聲稱內容 |
| --- | --- | --- |
| L0 | 規格完成、JSON 可解析、CSS/JS 語法可通過 | UI 實際可點擊、可出圖 |
| L1 | 靜態 UI 截圖、DOM/BROWSER 渲染正確 | ComfyUI Queue 成功 |
| L2 | 在 Vue 和 Classic 的 ComfyUI 測試，事件、低縮放與捲動有效 | 真實本機 GPU 模型出圖，除非有執行證據 |
| L3 | 真實環境三通路/資料路由、預覽、保存及相應輸出實測 | 不受測試覆蓋的型號與系統 |

**務必報告已驗證環境、測試用例、失敗項、未測項**，不要將「已寫好」當成「已驗證成功」。

## 8. 參考源碼說明

`reference/anchor002_v1.1.2_original.css`、`reference/anchor002_v1.1.2_original.js` 和 `reference/anchor002_history.mjs` 是 **真實錨點 source reference**，其中保留多種 #6075 專用函式和節點 ID / Dataflow；**不可直接覆蓋到不同節點包**。請抽取設計 token、模式和可復用技巧，按新節點 ID、class 和 I/O 重新寫，並做 regression test。

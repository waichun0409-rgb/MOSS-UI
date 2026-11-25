# License / 授權狀態

## Wall Clock migration — v0.2.0

獨立套件內含 GPL-3.0-only 授權全文和來源公告。已檢視兩個牆鐘的前端、共享後端及樣式。ComfyUI、前端 LiteGraph 和 aiohttp 為主程式提供的執行環境。新套件內只包含牆鐘程式碼、樣式與文件。My Markdown 的 Mermaid、marked、DOMPurify 授權留在該套件。見 [MOSS Wall Clock NOTICE](../packages/ComfyUI-MOSS-Wall-Clock/NOTICE.md)。

## Integration Anchor 001 — v0.1.0

授權選擇：GNU General Public License version 3 only（`GPL-3.0-only`），適用於 MOSS UI 貢獻者持有必要權利的原創程式碼及原創文件。根目錄 `LICENSE` 為完整 GPL v3 原文，`NOTICE.md` 明確列出授權適用範圍。依使用者授權製作本授權版本，以 GitHub 帳號 `waichun0409-rgb` 作維護者標識；不推定其真實姓名或第三方權利歸屬。

三套件原始 ZIP 都沒有 LICENSE/COPYING 或可識別的 SPDX 聲明。為維護錨點逐位元組一致性，原始 ZIP 及解壓原始檔不加註、不覆寫；本發佈版另於各套件目錄提供新增的 `LICENSE` 與 `LICENSE_NOTICE.md`。不主張新授權回溯適用於先前發出的檔案。設計經驗包及整合工具的原創部分亦依 `NOTICE.md` 辦理。

## 第三方及公開發佈門檻

- ComfyUI：GPL-3.0，外部執行環境；未重新散布。參考 https://github.com/Comfy-Org/ComfyUI/blob/master/LICENSE 。
- LM Studio、模型、其他自訂節點：外部依賴或服務，不在本包，適用各自條款。
- 內嵌 SVG／Canvas icon path：已見實作，但尚未證實每個圖示的原始權利來源；不聲稱已完成來源或第三方授權稽核。
- 原始 Workflow 不隨包發佈；僅保留靜態結構說明。
- 本版先供私人 Repository 保存與測試。公開發佈前，權利人應確認所有原創貢獻授權權限、第三方衍生片段與應附聲明，並在需要時補充 notices。GPL-3.0-only 不代表第三方內容已自動取得授權。

授權原文：https://www.gnu.org/licenses/gpl-3.0.html 。本檔是專案範圍與來源紀錄，不是法律意見。

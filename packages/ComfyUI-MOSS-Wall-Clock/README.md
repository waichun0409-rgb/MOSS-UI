# MOSS Wall Clock · 牆鐘

ComfyUI 的免接線牆鐘。顯示目前或上一個 Queue 任務的 `MM:SS:mmm` 耗時。任務實際開始時歸零，完成、失敗或取消時鎖定最後時間。MOSS 面板沿用黑色外框、黃綠呼吸效果和減少動態效果設定。

1. 關閉 ComfyUI，將整個 `ComfyUI-MOSS-Wall-Clock` 資料夾放入 `custom_nodes`。
2. 若既有 `ComfyUI-RGB-WallClock/web/` 內有 `moss-clock.js` 和 `moss-clock.css`，先將這兩個舊版 MOSS 檔案移到 `custom_nodes` 以外的備份目錄。RGB 套件的 `__init__.py`、`clock.py`、`web/clock.js` 及其他檔案仍可原地使用。
3. 啟動 ComfyUI 並重新載入前端。現有工作流程直接載入。新增時可在 **Graph Engineering** 找到 **MOSS Wall Clock · 牆鐘**。

節點類型為 `Graph Engineering/MOSS Wall Clock`，相容既有工作流程中的 `#6118`。節點是前端虛擬節點，無需接線。`ComfyUI-My-Markdown` 和 RGB-only 套件皆可同裝。MOSS 也可單獨使用，所需 Python API 與前端 API 均由 ComfyUI 提供。

計時使用後端的單調時鐘。執行中前端會校準顯示，結束時使用後端記錄的結果。所有牆鐘顯示同一後端的目前或最後任務。雙套件共用單一計時觀察器、路由和 WebSocket 事件。

回退時先關閉 ComfyUI，移走獨立套件，將已備份的兩個 MOSS 檔案放回 RGB 套件，再重啟。

[授權原文](LICENSE) · [來源與授權範圍](NOTICE.md) · [版本與檔案清單](VERSION_MANIFEST.json) · [變更紀錄](CHANGELOG.md)

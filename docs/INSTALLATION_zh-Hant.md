# 安裝、更新與回退

## 安裝

完全關閉 ComfyUI Desktop／Server，確認實際使用的 `custom_nodes` 目錄。將下列資料夾按需要直接放入該目錄，不需要整個 repo 作為 Python 套件安裝：

```text
ComfyUI/custom_nodes/
├── ComfyUI-MOSS-Appearance/       # v0.6.0
├── ComfyUI-MOSS-Group-Appearance/ # v0.4.0
├── ComfyUI-MOSS-Wall-Clock/      # v0.1.0
└── moss_layout_review/           # v1.1.4
```

MOSS Wall Clock 可獨立安裝。原有 `Graph Engineering/MOSS Wall Clock` 節點會直接開啟。原先在 RGB 套件內裝有 MOSS 牆鐘時，依照[牆鐘遷移及回退說明](../packages/ComfyUI-MOSS-Wall-Clock/README.md)處理該套件內的兩個 MOSS 檔案。

兩套外觀擴充沒有額外 Python 節點類別，也沒有原始 ZIP 宣告的額外 pip 依賴；前端依賴 ComfyUI 的 app、Vue/Classic API。Layout 使用 ComfyUI backend/frontend API 和本機 LM Studio；模型須支援相應 JSON Schema 回應，CLI 卸載功能需要 `lms` 可用。原版 Layout README 所述 TA Smart LLM、三路 switch、Bounding Boxes 等是特定整合配置，不是所有外觀擴充的安裝依賴。`My_Markdown` 等第三方套件不在這三個 ZIP 裡。

保留既有外觀設定：節點使用 `extra.mossAppearance`、群組使用 `extra.mossGroupAppearance`，其 scope 設定保留於原 Workflow。不要手動改寫或移除。Layout 歷史屬瀏覽器/服務網址/節點識別的 IndexedDB 資料；ZIP 不包含使用者瀏覽器歷史。

## 回退

1. 退出 ComfyUI；備份已安裝套件及 workflow。把新版資料夾移出 `custom_nodes`（不要在載入路徑內留副本）。
2. 取 `archives/` 對應原始 ZIP，核對 VERSION_MANIFEST.json SHA-256，解壓至 `custom_nodes` 的同名資料夾。
3. 重啟並清除前端快取或重新載入；先使用 workflow 副本確認舊版外觀及功能。

`archives/` 內兩套 OUTLOOK 001 的原始 ZIP 必須保持原樣。Layout 同樣保留本次上傳的 v1.1.4 原始 ZIP，並保留原包的 README 在 `docs/upstream/moss_layout_review/`（並非安裝時必要檔案）。未針對使用者現行 Desktop 與第三方完整擴充組合進行執行測試。

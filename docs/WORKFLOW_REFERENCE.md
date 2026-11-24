# Workflow reference — V1.7.2 3WAY

來源：本次上傳的 `MOSS_IMAGE_LLM_PROMPTING_V1.7.2_3WAY(1).json`；兩份上傳完全相同。原檔 SHA-256 見 manifest。只做靜態結構分析，沒有修改原檔，不隨本包發佈，也不是安裝或執行外觀擴充的必備檔案。

| 檢查項目 | 觀察值 |
|---|---|
| 主畫布節點 | 71 |
| 主畫布群組 | 13 |
| 子圖定義 | 20 |
| 全部節點（含子圖） | 222 |
| 全部群組（含子圖） | 29 |
| `extra.mossAppearance` | schema 1，15 個 scope |
| `extra.mossGroupAppearance` | schema 1，6 個 scope |

## Layout integration points

| Node ID（僅來源範例） | Type |
|---|---|
| #6075 | `MossLayoutDraftPreview` |
| #6080 | `MossLayoutPlan` |
| #6082 | `MossLayoutPromptRoute` |
| #6074 | `MossLayoutControls` |

`MOSS.Appearance` 與 `MOSS.GroupAppearance` 有各自的 sidebar、外觀序列化鍵與獨立前端入口。Layout 使用 `MossLayout.Review` 並在 backend 註冊 on-prompt handler。其路由識別基於 `ImpactSwitch` 或 `ThreeWaySwitch`、橋接及 Controls 的連線型態；未符合結構時不套用路由隔離。原版含 `moss_layout_unified` 與 `moss_layout_prompt_preview` 等屬性，以及範例 ID 文字（如 #6075、#185）。不應推論任何任意接線皆已驗證或 Layout 完全無拓撲要求。新 workflow 須建立相容連線並自行驗證。

## OUTLOOK anchor acceptance

節點七款雙色預設、獨立標題 TAG、數值條依比例填色及分色文字；群組三款雙色預設、保留方向／透明度／TAG。這些來自原 ZIP 的實作與 README，前次 Codex 的隔離 Vue/Classic 驗證記錄保留在套件 README。本次沒有重新做完整 Vue/Classic 瀏覽器測試。

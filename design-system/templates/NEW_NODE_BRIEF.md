# 新 ComfyUI 節點任務表｜沿用 MOSS UI 錨點 002

> 每次新節點任務複製本表，填入確定資訊；不知道的欄位可留空，不應由 LLM 自行猜成事實。附上 `prompts/ONE_SHOT_FULL_PROMPT.md` 或整個 MOSS UI DESIGN EXPERIENCE PACK。

| 項目 | 內容 |
| --- | --- |
| NEW NODE NAME | `...` |
| 既有節點／Workflow 版本 | `...` |
| 功能目的 | `...` |
| INPUTS (名稱、型別、可否手動輸入) | `...` |
| OUTPUTS (名稱、型別) | `...` |
| UI 所需顯示區塊 | `...` |
| 確實需要的 ACTIONS | `...` |
| 預覽的資料來源 | `...` |
| HISTORY 是否必要？範圍？ | `...` |
| INFO TAG 動態資訊 | `...` |
| 狀態與失敗回饋 | `...` |
| 綁定到哪個 Subgraph | `...` |
| 保留不可變的原有節點／接線 | `...` |
| 可改動的範圍 | `...` |
| 版本目標與交付檔案名 | `...` |
| ComfyUI 版本 / Vue / Classic | `...` |

## 設計風格要求

- 強制使用 `MOSS UI DESIGN EXPERIENCE PACK v1.0` 的 **P0**。
- 預設採 Jet Black `#000000` 外框、深灰 `#202020` 內容區、螢光黃綠按鈕。
- UI 標題全大寫，具有 ICON + TEXT 的功能按鈕，同級 function buttons 一致。
- 只在功能必要時加入特殊 INDEX/HISTORY/APPROVE；不要為了外觀增加無用功能。
- 需要實際驗收，不許把未驗證的功能宣稱已完成。

## 交付要求

請提供：
1. 新節點的原始碼／所需 ZIP，和必要的 Workflow JSON。
2. 完整的 UI 設計參數與變更清單。
3. `docs/ACCEPTANCE_TESTS.md` 所列適用項目 PASS/FAIL/PENDING/N/A，以及可查的測試證據。
4. 保持既有節點與原連線可還原的備份或 diff。

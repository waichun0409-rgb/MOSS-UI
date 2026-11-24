# MOSS UI DESIGN CONSTITUTION｜設計憲章

**風格代號**：`MOSS / JET-BLACK NEON WORKBENCH`  
**溯源**：錨點 002 / `MOSS_Layout_Review_Custom_Nodes_v1.1.2.zip` / `#6075`  
**設計目標**：專業、時尚、精準、緊湊，但不壓迫內容；於高密度 ComfyUI 畫布中保持可讀、可查、可操作。

## 一、不可變的視覺 DNA（P0）

| 規則 | 要求 | 避免 |
| --- | --- | --- |
| `VIS-001` | **JET-BLACK 核心背景 `#000000`**，包括節點外框內部主底、頂部標題、工具列與狀態列。 | 用 `#151515`、`#202020`、深灰當作整個節點的主背景。 |
| `VIS-002` | **只在內容區使用深灰 `#202020`**：PREVIEW/CANVAS、REGIONS 文字區、FINAL JSON 文字區、次級選單或 Tag。 | 各區塊深灰漫到整個節點；預覽黑得與外框沒有層次。 |
| `VIS-003` | 主品牌螢光黃綠 **`#dbff37`**；高優先級功能按鈕的精確漸層 **`linear-gradient(105deg,#74f986 0%,#d8ff35 75%,#ebff56 100%)`**。 | 只有某個按鈕亮色、其他 COPY/CLEAR/EXPAND 暗色；退化成單調綠色。 |
| `VIS-004` | **標題、Tag、Status、Function、socket label 全以 BIG CAPITAL LETTER**。內容正文可依語種保持原始大小寫，尤其 JSON/提示詞不可改。 | `Ready`、`3 regions`、`Copy` 與其他大寫 UI 混用。 |
| `VIS-005` | 功能按鈕採 **icon + uppercase verb**，不能只有 icon：`[ICON] COPY`、`[ICON] CLEAR`、`[ICON] EXPAND`。同類按鈕尺寸、顏色和字級一致。 | 同款功能框一個寫 EXPAND、一個只有圖示；不一致的按鈕底色。 |
| `VIS-006` | 每個 INDEX 的**標題、INFO TAG、FUNCTIONS 同一行水平排列，永不拆成上下兩排**；工具列高度固定。 | 尺寸框騎在右上角、功能按鈕無故降一行、標題列撐高。 |
| `VIS-007` | **資料量增加不應延長節點外框**。內容區定高、內部捲動，保留明確 Roll/Slide bar。 | 長 JSON、REGIONS、HISTORY 自動把節點撐大遮住其他節點。 |
| `VIS-008` | `PREVIEW | REGIONS | FINAL JSON` 這類多 INDEX 工具維持清楚分區、格線和低調圓角，整體仍 JET BLACK。 | 把區塊全部堆疊在一欄、REGIONS 或 JSON 消失。 |
| `VIS-009` | **動態 INFO TAG 同款**（尺寸、記錄數、版本/Hash 等）：草綠文字、橄欖黑底、低對比橄欖邊框；一律用大寫標籤。 | 相同語意的框不同色、不同高度、錯誤覆蓋按鈕。 |
| `VIS-010` | 不得降低原生 ComfyUI socket、節點拖曳、折疊、縮放、選取與原有執行的能力。 | DOM 遮蓋 socket、重建原本已存在的 LLM/Queue 開關、修改未授權原節點。 |

## 二、保留的預設規格（P1；可按節點用途調整）

- 三 INDEX 範本採側邊欄 **245px**，與主區內容間隔 **9px**；並非所有新節點都必須有側欄。過於簡單的節點不需要套三區結構。
- 兩欄主 INDEX：左上 PREVIEW、左下 REGIONS、右側 FINAL JSON 跨兩行。兩欄比例 `1.28fr : 1fr`、行比例 `1.6fr : 1fr`；INDEX 間距 `10px`，狀態列高 `35px`。
- INDEX 頂部工具列 `42px` 高、外圍圓角 `11px`、內容最小寬度分別 `288px` 和 `226px`。狹窄時採水平捲動或調整適用版面，不得為了硬塞而使標題按鈕換行。
- 側邊 `PREVIEW LAYOUT` / `APPROVE & GENERATE` 兩個大按鈕各 **min-height 88px**，字級 **14px**，圖示 **18px**；需要兼顧 ComfyUI 畫布習慣縮放 **25%、40%、55%**。
- HISTORY 清單可見 **最多 4 筆**，每筆 `32px`、間距 `4px`，其餘使用滑鼠滾輪 / 垂直 Slide bar；`LIVE PREVIEW` 可獨立留在清單上方。
- 字體：UI `system-ui, "Segoe UI", sans-serif`、原始輸出 `ui-monospace, "Cascadia Code", Consolas, monospace`。UI Title `650 11px`、主要內容 `13px`、資料內容 `12px/1.65`。

## 三、可選的元件（P2；只有確實有需求才使用）

- HISTORY、COPY、CLEAR、EXPAND、PREVIEW、JSON 檢視、數值 INFO、生成進度、對話框、LLM 狀態、圖像畫布。
- 只要新節點沒有 JSON，便不創造 `FINAL JSON` 區；沒有歷史需求，不強塞 HISTORY；沒有第二階段核准，不加 APPROVE。
- 選單/INFO 文字內容及 ICON 可隨領域調整，但名稱、對齊、狀態和配色要延續設計系統。

## 四、反模式（從多輪設計修正歸納）

1. **整個節點深灰，外觀過時**：是錯誤方向；黑色要 `#000000`。
2. **只做局部 UI**：不能只修 PREVIEW，REGIONS/JSON/HISTORY/FUNCTIONS/STATUS 均需同一語言。
3. **沒有具名 function buttons**：只有小 icon 不足以讓使用者一眼辨識。
4. **信息徽章浮到按鈕右上方**：缺乏單行工具列系統，必須修正。
5. **長輸出導致節點長高**：資料區必須有捲動，不能修改節點外框造成遮擋。
6. **額外製造不必要控制器**：尤其模型、enable、unload、approve 等功能不能重複建造並造成流程衝突。
7. **只改 CSS、沒有驗證互動**：需測試按鈕實際觸發、捲動、顯示/隱藏及切換通路是否隔離。

## 五、版本與優先級衝突處理

本包是**視覺與 UI 行為規範**，並非通用 Node business logic。當新節點功能與 `#6075` 的專用功能不相同，必須保留 P0 風格，但可跳過 P2 元件。當預設 245px 或三欄布局與功能矛盾時，可更改 P1 尺寸並記錄理由，**不得隱藏必要內容、降低可操作性，或改動未授權流程**。

# MOSS Layout Review 1.1.4

## 安裝

1. 完全退出 ComfyUI Desktop。將 ZIP 內的 `moss_layout_review` 資料夾覆蓋至 `ComfyUI/custom_nodes`。
2. 重開 ComfyUI Desktop，開啟 `MOSS_IMAGE_LLM_PROMPTING_V1.7.1_3WAY.json`。
3. 主畫布上的 `#6117` 為操作指南，`#6115` 為對應 SWITCH VALUE 指南。兩個節點沿用錨點 002 的 `My_Markdown`。

## 通路與存檔

| `#110` 的 PROMPTING METHOD | 通路 | 執行 |
| --- | --- | --- |
| 1 | LLM PROMPTING | 填寫 USER PROMPT，開啟 LLM ON/OFF，按 Queue |
| 2 | FIXED PROMPTING | 填寫 FIXED PROMPT，按 Queue |
| 3 | LAYOUT PROMPTING | 在 `#6075` 按 PREVIEW LAYOUT，核對後按 APPROVE & GENERATE |

`#6113` 送往正向編碼的提示詞，同時透過既有的 PROMPTING Set/Get 通道送到 `#5629` 的 positive 欄位。方法 3 寫入核准的 FINAL JSON。`#5952` 提供 CONCATENATE CHANNEL、IMG LOADER 與三個圖像輸入的設定。

方法 3 在 `#110` 選用支援 JSON Schema 回覆的 LM Studio 模型。需要指定畫面中的原文時，可在 `#6074` 填寫 Required text。修改畫布尺寸、提示詞或指定文字後，請重新預覽。

## 側欄與紀錄

- `#6075` 使用 245 px 側欄。INPUTS 和 HISTORY 使用同款深色標籤，兩個生成動作有加大的按鈕。
- HISTORY 一次顯示最多四筆紀錄。捲動滑鼠滾輪或拖曳右側捲軸可查看其餘紀錄。LIVE PREVIEW 在清單上方。
- CLEAR SELECTION 刪除所選紀錄。CLEAR ALL 經確認後清空節點歷史。REGIONS 的 CLEAR 清除目前預覽狀態。
- 歷史記錄以同一 ComfyUI 服務網址、瀏覽器及節點識別資料保存。若從歷史頁回到當前工作，請先選 LIVE PREVIEW。

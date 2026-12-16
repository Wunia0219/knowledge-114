# 偵探案件製作

## 入口與資料

- 案件欄位見 `assets/js/detective/cases/golden-owl.js` 檔頭。新增案件需 cases 資料、獨立圖片目錄、React 入口、pages HTML 及 `navigation.ts` 入口。
- 黃金貓頭鷹案件的永久 ID 為 `owl`，用來定位瀏覽器進度。
- 圖片以案件 script URL 建立絕對位置，不以頁面 URL 猜路徑；每案分資料夾，避免覆蓋同名圖片。
- 載入案件資料後直接啟動引擎。引擎讀取瀏覽器進度，再載入起始或接續場景。

## 存檔

- 瀏覽器以 `detective.progress.<id>` 記錄案件進度。重新整理可接續調查，選擇「重新開始」並確認會清除目前案件的進度。
- 讀取失敗時禁止自動寫入，避免覆蓋舊進度；離開頁面時寫入待存進度。
- snapshotState 須涵蓋 state、visitedScenes、dropPlayed、objPositions、pickOrder、misjudge、closed、flags；謎題進度寫 ctx.flags，再呼叫 ctx.save。
- 還原時驗證格式並丟棄未知 ID。更改 `SAVE_VERSION` 時須處理瀏覽器的舊存檔。

## 設計與視覺

- 畫布 960×600；場景、物品欄與對話區分層，互動熱點不得落在底部 UI 後方。
- 偵探案件的遊玩區填滿可視視窗，場景左上有返回遊戲選單及重新開始的圓形按鈕。手機直向時以 CSS 旋轉遊戲區，並將觸控座標反向映射回 Pixi 畫布。全螢幕套用在旋轉區的外層，固定畫布維持同比例縮放。文字與觸控大小仍須用實機驗收。
- 對話框高 70px，會縮至 12px；solvedText 預留系統附加的「新線索」一行，完整解說放 after。
- 線索 desc 只寫一行結論；道具欄最多 12 格。任何解題資訊都要能再次點擊讀取。
- 回饋不透露錯誤格數／類別，避免逐格試答案；密碼由多來源資訊推理，不直接截取單一數字。
- 拖曳按完整 hit box 排版；pickOrder 決定上層，組裝需支援兩個拖曳方向。
- 放大鏡與拖曳手勢的原稿和輸出見 [偵探圖示清單](../../world/art/manifests/detective-icons-manifest.json)，由 [prepare-detective-icons.py](../../../scripts/prepare-detective-icons.py) 加工。
- 多結局由最嚴格條件先判；accuseMinClues 與按鈕鎖定門檻一致，misjudgeLimit 控制誤判結案。
- 場景先載首幕，其餘按需載入；任何繞過 transitionTo 的顯示路徑也須等待圖片。
- 驗收重點包括直接進入案件、長對話、線索再次閱讀、熱點遮擋、雙向拖曳、讀檔失敗時禁止寫入、離場後接續與重新開始。

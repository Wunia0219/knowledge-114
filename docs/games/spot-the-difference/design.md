# 大耳狗來找碴

玩家協助名畫展開幕前的比對工作，在兩張看似相同的畫作中，辨認顏色、形狀、數量與物件有無的變化。沿用既有的獨立名畫主題。

## 場景與操作

- 從[布告欄](../../../src/content/gameEntrances.ts)進入霧藍展廳。紙雕角色和美術字對準背景拱門，橫向並排、直向上下排列。指路牌可返回遊戲選單。
- 展間在窄直向視窗上下排列兩幅畫。點選任一幅的差異，兩圖同步標出相同編號。鍵盤以方向鍵移動準星，按住 Shift 微調，Enter 或空白鍵確認。重複點擊只讓編號彈跳。大面積差異緊鄰小物件時，依[遮罩輪廓](../../../src/games/spot-the-difference/levels.ts)判定歸屬。
- 左上角回大廳，右上角切換音樂與全螢幕。全螢幕可跨模式保留，瀏覽器不支援原生全螢幕時改用放大檢視，按 Escape 或退出鍵復原。

## 單人與競賽

- **單人**不限時、不計分。找齊五處後自動換畫，直到玩家離開。
- **競賽**在[設定頁](../../../src/games/spot-the-difference/Competition.tsx)填寫組數、各組人數與選填組名。每組確認開始後輪流玩，每人一題。組別和順位顯示在畫作兩側。組間交接可展開上一組成績，最後依平均分數排名，同分並列。組名與成績只保留在當次競賽。
- **計分**答對新差異加分，點錯扣秒。找齊時鎖定剩餘時間換算加分，時間到只計答對分。減少動態時直接呈現結果。配分、倒數、換關延遲和排名以 [rules.ts](../../../src/games/spot-the-difference/rules.ts) 為準。
- **抽題**兩種模式共用[瀏覽器紀錄](../../../src/games/spot-the-difference/exhibit-deck.ts)。畫作可玩才記錄，設定、交接和載入失敗不消耗題目。換輪避開近期題目，競賽優先使用當場沒出現過的畫，全部用過才從最早出現的開始。瀏覽器拒絕儲存時，僅在目前頁面保留紀錄。

## 載入與驗收

1. [製作腳本](../../../scripts/prepare-spot-the-difference.py) 讀取本機 `.art-output/spot-the-difference/verified/` 的雙圖，從左上角定位並略過分隔線。逐像素驗證左圖、透明差異層合成的右圖及灰階遮罩，將尺寸、檔案大小與 SHA-256 寫入[關卡索引](../../../assets/images/spot-the-difference/levels/index.json)。
2. [入口](../../../src/games/spot-the-difference/GalleryEntrance.tsx)同步準備大廳圖片、背景樂與完整題庫。題庫先傳大檔，依通過校驗的位元組更新進度。大廳圖片解碼及題庫驗證完成才開放遊玩。網路中斷可按「繼續載入」，沿用這次已驗收的題庫檔。音樂預載失敗仍能入場，[進度動畫](../../../assets/vendor/README.md)不可用或偏好減少動態時使用原生進度條。
3. [展間](../../../src/games/spot-the-difference/ExhibitBoard.tsx)只解碼當關，原尺寸還原右圖並讀取答案後才開始計時。WebGL 不可用時沿用相同圖像和判定。離場取消請求並釋放暫存網址。
4. 驗收時檢查中斷續載、錯誤重試、快速離場、鍵盤操作、觸控、直橫向、扣秒至零和組間交接。題庫發布檔由[建置檢查](../../../scripts/check-build.mjs)逐檔比對。

## 美術與聲音

- [美術清單](art-manifest.json)保留原圖、製作提示、尺寸、留白與採用狀態。[展廳圖片](../../../src/games/spot-the-difference/GalleryArt.tsx)和[游標熱點](../../../src/games/spot-the-difference/home.css)以實作為準。布告欄縮圖見[網站美術清單](../../world/art/site/manifest.json)。
- 大廳、單人與競賽共用 ithappy studios《Joyland Music Pack》的〈Joyride〉。瀏覽器阻擋自動播放時，首次點擊或按鍵會再嘗試。
- [音效](../../../src/games/spot-the-difference/sound-effects.ts)來自 Case Portman Audio《Cute & Cozy UI Audio Free Sample》。答對播放 `Dialogue_Blip`，過關播放降調縮短的 `Confirm` 並短暫降低背景樂。音樂按鈕同時控制兩者。

# Anita老師 冒險者公會

## 首頁與選單

首頁以像素島嶼地圖鋪滿視窗。木牌和五張告示依可用空間縮放，切換選單時沿用首頁外框。寬版上排是遊戲、實驗、虛擬世界，下排是素材、老師工具。直式採兩欄，虛擬世界置於末列中央，顯示「敬請期待」。

五張告示共用[科學小實驗的羊皮紙序列](../world/art/site/lobby-science-paper-turn-v1.png)。滑鼠移入掀角、移出倒播，點選後翻開並展開選單。開啟減少動態時直接切換；返回時焦點回到原告示。[播放設定](../../src/app/notice-turn.json) · [翻頁製作](../../scripts/render-notice-folds.py)

| 選單 | 內容與操作 |
| --- | --- |
| 學習小遊戲 | 用遊戲素材合成縮圖，點卡片開啟滿版遊戲。遊戲內提供返回及全螢幕操作。 |
| 科學小實驗 | 縮圖取自實際操作畫面，點選後進入可垂直捲動的簡報。 |
| 素材下載 | 檔名、格式、大小列在卡片上，點選即可下載。 |
| 老師工具 | 在同一分頁登入 Google，通過管理員驗證後可開啟上傳素材表單及登出。 |

遊戲、實驗與素材選單支援左右按鈕、拖曳與觸控滑動。木雕按鈕與獨立紙卡的輸出方式見[選單美術腳本](../../scripts/prepare-lobby-game-art.py)。活動目錄另有搜尋和分頁，[活動元件](../../src/app/Activities.tsx)管理分類與預覽數量。

## 遊戲視窗

從遊戲入口進入後，遊戲頁面立即占滿瀏覽器的可視區域。頁面本身鎖定水平與垂直捲動。切換直式、橫式或縮小視窗時，遊戲畫面與控制項應縮放或重新排版，讓必要操作留在視窗內。

## 字體與美術

木牌刻字由 Fraktur 英文及簡語生活體中文組成。執行 `python scripts/draw-guild-wordmark.py NotoSansMath-Regular.ttf AbbrFesFont.ttf` 重建透明原稿。

羊皮紙大標使用簡語生活體，小字使用芫荽。安裝 fonttools、brotli 後，修改入口、選單或卡片標題時可執行 `python scripts/prepare-guild-font.py --check` 檢查手寫字是否齊全。執行 `python scripts/prepare-guild-font.py Iansui-Regular.ttf AbbrFesFont.ttf` 重建兩套 WOFF2 子集。[簡語生活體授權](../../assets/fonts/site/abbr-fes-ofl.txt) · [芫荽授權](../../assets/fonts/site/OFL.txt)

[原稿與來源](../world/art/site/manifest.json) · [現役網站圖片清單](../world/art/site/display-manifest.json) · [網站圖片輸出](../../scripts/prepare-site-art.py) · [首頁樣式](../../src/styles/home-forest.css)

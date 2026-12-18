# 網站架構

React、Vite 與 TypeScript 多頁網站。[Vite](../../vite.config.ts) 收集根目錄與 `pages/` 的 HTML 入口。各分頁自行匯入樣式，由 [mountPage](../../src/mountPage.tsx) 掛載 React 與錯誤邊界。偵探入口單次掛載外部遊戲引擎。

| 功能 | 程式位置與責任 |
| --- | --- |
| 公會首頁 | `src/app/App.tsx` 呈現地圖、告示與版號，依選擇載入選單。版本取自 [config.json](../../config.json)。 |
| 活動與教材 | 布告欄和活動頁共用[遊戲](../../src/content/gameEntrances.ts)與[實驗](../../src/content/scienceEntrances.ts)資料。[活動頁](../../src/app/Activities.tsx)提供搜尋與分類，`src/lessons` 各自提供滿版互動簡報。 |
| 老師工具與素材 | `src/features/materials` 透過公開唯讀 API 下載私有 Cloudflare R2 桶中的教材。老師 API 在每次寫入前驗證 Google 管理員，並使用 R2 目錄版本防止並行修改互相覆蓋。[設定方式](../../README.md#老師工具的-google-登入) |
| 山溪精靈對戰 | `src/games/creature-duel` 包含背包配招、回合規則與 Pixi 戰鬥場。[玩法與素材](../games/creature-duel/design.md) |
| 魔法工坊 | `src/games/magic-workshop` 包含量取規則、抽題與 Pixi 場景。 |
| 魔法禁書庫 | `src/games/side-scroller` 包含平台碰撞、切色、鏡頭、手冊與輸入。 |
| 大耳狗來找碴 | [畫廊入口](../../src/games/spot-the-difference/GalleryEntrance.tsx)協調載入與暫存，[展間](../../src/games/spot-the-difference/ExhibitBoard.tsx)共用單人與競賽判定。見[載入與驗收](../games/spot-the-difference/design.md#載入與驗收)。 |
| 偵探遊戲 | `src/features/detective` 載入案件後啟動 `assets/js/detective`，進度存在瀏覽器。[案件與存檔規格](../games/detective/authoring.md) |

配色取自 `assets/css/theme.css`。首頁、選單、活動目錄與遊戲各自載入樣式，遊戲畫面使用[本地 Pixi](../../assets/vendor/README.md)。

建置時 Vite 檢查首頁依賴。[靜態檔案複製](../../scripts/copy-static.mjs)補入遊戲與下載資源，[建置檢查](../../scripts/check-build.mjs)核對入口和素材，[效能預算](../../scripts/check-performance-budget.mjs)限制首次載入大小。部署方式與停用服務規則見 [README](../../README.md#部署)。

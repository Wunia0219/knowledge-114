# 魔法禁書庫

[遊戲目錄](../README.md)

## 遊戲概述

- **委託**：陪暮光森林的工坊學徒米洛穿過色彩魔法小徑，找到傳送出口。
- **學習目標**：以跳躍、紅藍組色與選路練習觀察及反應；尚未加入學科教材。
- **核心操作**：固定向右跑、一段跳、獨立切換紅藍燈；碰到出口完成，跌落由最近落腳區重生。
- **場景**：零至三星為晴空沙地，四、五星為暮色石徑；一至三星各有五條同級路線，以書架選擇。框內上方放功能與難度、左上放收藏、底部放三個觸控鍵。
- **彩蛋**：每關四顆寶石為可選探索，不列入手冊或通關條件。
- **試錯與驗收**：手冊提供凍結示範；驗證各關路線、切色、重生、收集、操作時機容錯與手機／全螢幕。

## 關卡與規則

關卡、時長、座標、物理及透明度以 [model.ts](../../../src/games/side-scroller/model.ts) 為唯一來源。`LEVEL_TIERS` 按零至五星分組，`LEVEL_TIER_NAMES` 是入口固定名稱；一至三星各有五條可自由選的獨立路線，選書不改變入口標籤。`levelSeconds` 計算無失誤時長；選項不顯示秒數。

| 難度 | 入口名稱 | 路線重點 |
| --- | --- | --- |
| 0 | 點燈起步 | 平地、小洞、緩坡與分散切燈 |
| 1 | 跳臺書架 | 浮空書徑、斷頁橋、高低書脊、低谷浮橋、坡頂三橋：各以分散切燈、缺口、浮空平台與坡面變化練習觀察及跳躍；彩色地板不相鄰 |
| 2 | 換燈書架 | 雙光迴廊、雙色接縫、折頁坡道、下坡換燈、三橋換燈：沿用一星操作，兩處相鄰色塊需起跳後換燈；平台與坡面的出現時機各異 |
| 3 | 斷谷高臺 | 斷谷高臺、高坡後橋、谷底長橋、半途連橋、坡下橋群：重排跨谷橋、登高、低地與連續換色的出現時機；維持同級操作量 |
| 4 | 石橋岔路 | 直立障礙、短距離上下岔路 |
| 5 | 燈牆連跳 | 延伸四星，提高跳躍與空中切色頻率 |

紅藍燈各按一次切換，兩燈同開為紫色。正常地板始終可踩，特殊地板只有與目前光色完全相同才實體化；紫光不支撐紅、藍地板。切走腳下顏色會失去支撐，空中切色不瞬移、不增加跳躍次數。色塊另以紅三角、藍圓形、紫菱形辨識。

直立障礙採相反規則：同色光使方塊半透明且可穿過，關燈或異色使其恢復實體，撞上會掉落。巡覽每圈與冒險使用相同規則。四、五星下路較寬、跳躍較少，上路需要較早起跳及連續換色；兩路都可抵達出口。

緩坡可步行，高臺離緣自然下墜；重生高度依落腳區表面計算，保留燈色。必須接觸出口才完成，角色隨後淡出。巡覽可切燈但不能跳躍，手冊與完成冒險時停用切燈。

## 寶石彩蛋

每關按前、中前、中後、後段配置黃、綠、紅、藍各一顆，由 `touchesGem` 判定拾取。零至三星可沿通關路線收齊；四、五星的綠、紅寶石放在兩段上路，下路仍能通關。寶石與燈色無關，只有冒險中尚未撞倒的米洛能拾取。

左上四個 Pixi 圖示由淡色轉為完整原色，世界中的已收集寶石隱藏；DOM 提供收藏狀態語意。跌落、切燈及重看手冊保留收藏；回巡覽、新冒險及換關清空，不跨局儲存。

素材為 Kenney New Platformer Pack 1.1 的 `Sprites/Tiles/Double/gem_yellow/green/red/blue.png`，現役檔位於 [collectibles](../../../assets/images/side-scroller/collectibles/) 的同名 WebP。四圖各 128×128、中心錨點 (64,64)，完整縮放、無裁切。

## 操作與手冊

空白鍵跳躍，鍵盤 1／2 切換紅／藍燈；多指跳躍與切燈互不干擾，長按不重複切換。底部按鍵由 Pixi 九宮格圖片與文字呈現，DOM 提供透明操作範圍、語意與 pointer capture。開燈維持壓下外觀，放開跳躍鍵則回彈。

畫布填滿瀏覽器可視區，上方提供世界巡覽、玩法手冊、音樂與音效開關、全螢幕、回遊戲選單及六個難度選項。難度、「開始冒險」與返回連結可用鍵盤選取。選一至三星會打開原生 modal 書架，五本書各有名稱及一句路線重點；選書後載入對應的世界巡覽，由玩家決定何時開始。書架開啟時凍結跑道，關閉後接續原局；一至三星通關後可重玩、切下一本或重開書架。巡覽畫面中央顯示「開始冒險」。

[Tutorial.tsx](../../../src/games/side-scroller/Tutorial.tsx) 維護四頁短文：委託與跳躍、同色地板、混成紫光、淡化障礙與岔路。首次開場顯示手冊，切換四、五星不強制重看；寶石不列入教學。[TutorialDemo.tsx](../../../src/games/side-scroller/TutorialDemo.tsx) 共用遊戲素材提供 Pixi 示範。

手冊為原生 modal dialog，支援翻頁鍵、頁碼、左右方向鍵、水平滑動與 Escape。外框以九宮格邊框隨視窗伸縮，頂部與翻頁區保持可見，中央示範可獨立捲動。重看時凍結跑道，關閉後接續；「先看世界」進入巡覽。關閉手冊或開始時先將焦點交還遊戲，再放行跑道。失焦／背景自動凍結，返回後接續；減少動態停止背景視差及按鍵過渡，不改物理規則。窄版功能列分排，場景依可用高度調整，觸控鍵保持可操作。

## 程式與載入

| 模組 | 責任 |
| --- | --- |
| [SideScroller.tsx](../../../src/games/side-scroller/SideScroller.tsx) | React 語意、鍵盤／觸控、換關及載入取消 |
| [model.ts](../../../src/games/side-scroller/model.ts) | 關卡、固定步長物理、碰撞、重生與收藏 |
| [scene.ts](../../../src/games/side-scroller/scene.ts) | Pixi 場景、鏡頭、地形篩選、光色、收藏圖示及狀態回報 |
| [controls.ts](../../../src/games/side-scroller/controls.ts) | 框內選單與觸控按鍵繪製 |
| [assets.ts](../../../src/games/side-scroller/assets.ts) | 素材分類路徑、可取消載入與本頁圖片快取 |
| [art.ts](../../../src/games/side-scroller/art.ts) | 固定格動畫、獨立紋理及角色動作 |
| [audio.ts](../../../src/games/side-scroller/audio.ts) | 互動後才建立背景音樂與音效；隱藏頁面暫停，離場釋放 |

遊戲 HTML 以 `modulepreload` 提早準備本地 Pixi，`vite-ignore` 保留與動態 import 相同的 vendor URL，避免額外打包第二份引擎；首頁不預載。圖片準備與本地 Pixi 渲染器初始化平行進行，各關只載入所需地板。已載入圖片在本遊戲頁面中重用，離場清空；場景與教學透過 `Texture.from(image, true)` 各自持有紋理來源，換關、翻頁不互相銷毀。手冊每頁只建立需要的動畫。開手冊、失焦或背景時停止主場景 ticker；手冊示範在背景或減少動態時停止 ticker。功能列透過 DOM 變更通知同步，避免每幀重新讀取按鈕。狀態只有變化才通知 React。網站路徑使用 `BASE_URL`，不保存玩家資料。

音樂由使用者提供的 `Mario Odyssey OST Fossil Falls 8 Bit - Gaming2070 Music.mp3` 壓至 64 kbps MP3，四分鐘約 1.92 MB；僅在玩家操作後開始，與 Pixi 載入平行且不列入場景就緒條件。功能列可分別關閉音樂與音效；六個短音效為 Kenney Interface Sounds 1.0 的 CC0 Ogg，採按需載入：起跳 `pluck_001`、落地 `drop_001`、切燈 `toggle_002`、寶石 `glass_001`、跌落 `error_004`、出口 `maximize_007`。執行檔與授權在 [音訊目錄](../../../assets/audio/side-scroller/)；音樂的公開使用權須由提供者確認，未在此文件視為已授權發布。

## 素材與文件維護

米洛在本遊戲採 Q 版右向側視、空手造型與粗輪廓。執行圖片按用途分類，來源、提示與加工規格集中在 [製作清單](../../world/art/side-scroller/manifests/)，場景與介面原圖在 [原稿目錄](../../world/art/side-scroller/sources/)。米洛造型見 [本作角色母圖](../../world/art/characters/milo/milo-platformer-master-v1.png)。

| 執行素材目錄 | 內容 |
| --- | --- |
| [sprites](../../../assets/images/side-scroller/sprites/) | 米洛跑跳、傳送門動畫與固定格 metadata |
| [world](../../../assets/images/side-scroller/world/) | `backgrounds` 背景、`terrain` 地板、`obstacles` 障礙 |
| [collectibles](../../../assets/images/side-scroller/collectibles/) | 四種寶石 |
| [ui](../../../assets/images/side-scroller/ui/) | 手冊外框、難度星星與 `controls` 觸控鍵 |
| [licenses](../../../assets/images/side-scroller/licenses/) | 圖片套件授權；來源名稱不當作素材分類 |
| [audio](../../../assets/audio/side-scroller/) | `music` 背景音樂、`sfx` 短音效及其授權 |

| 素材 | 來源與唯一紀錄 |
| --- | --- |
| 地形、背景、方塊、寶石 | 使用者提供的 `C:\Users\nini9\Downloads\kenney_new-platformer-pack-1.1`；保留原套件檔名，採用檔案見 [assets.ts](../../../src/games/side-scroller/assets.ts)，[CC0 授權](../../../assets/images/side-scroller/licenses/kenney-platformer.txt) |
| 觸控鍵 | [Kenney UI Pack 來源清單](../../world/art/side-scroller/manifests/touch-controls-manifest.json) |
| 米洛跑跳、旋轉傳送門 | [原稿、提示與固定格製作清單](../../world/art/side-scroller/manifests/sprites-manifest.json)、[執行 metadata](../../../assets/images/side-scroller/sprites/sprites-v1.json) |
| 手冊外框、難度星星 | [外框來源](../../world/art/side-scroller/manifests/manual-frame-manifest.json)、[星星來源](../../world/art/side-scroller/manifests/difficulty-star-manifest.json) |

現役圖片採 WebP。PNG 轉換使用無損模式，逐像素驗證透明度與可見顏色，保留尺寸、格位、錨點及留白；不保留重複執行 PNG，原稿與授權仍按來源目錄保存。既有 WebP 若重新編碼更大則保留。

[動畫加工腳本](../../../scripts/side-scroller/prepare-sprites.mjs) 與[預覽模板](../../../scripts/side-scroller/sprite-preview.html) 集中在 `scripts/side-scroller/`，重建無損 WebP 圖表並在 `.art-output/side-scroller/animation/` 產生可刪除、可重建的逐幀 PNG、GIF 與預覽。[壓縮驗證腳本](../../../scripts/side-scroller/optimize-images.mjs) 預設只比較，加入 `--write` 才替換較小且像素驗證通過的執行圖；兩者需 Node 與 Sharp，可透過 `NODE_PATH` 指定已安裝套件。

地形依模型表面拼接，三色濾鏡套在整組地形以避免重疊加深；紫色障礙由藍方塊染色。米洛依物理狀態選跳躍姿勢，傳送門維持固定格循環，時鐘與跑道一起凍結。

## 驗證

相關測試涵蓋各關無重生通關、上下路與收集、起跳容錯、地形支撐與障礙反向規則、重生／出口及不同步長；介面測試涵蓋載入取消、手冊、焦點及觸控。依 [專案驗證規則](../../../AGENTS.md#驗證與交付) 執行測試、檢查及兩種 base 建置；瀏覽器確認教學、巡覽、鍵盤／觸控、收藏、手機與全螢幕。實際難度仍需玩家試跑調整。

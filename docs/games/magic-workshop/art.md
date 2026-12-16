# 魔法工坊｜場景美術

[遊戲設計](design.md) · [工坊角色造型與原圖](characters.md)

## 場景與材質

- 主要畫面是可操作的插畫工作台，參考親切角色的動作回饋、清楚的液體辨識與溫暖工坊氣氛。瓶子、魔力泉、回收釜與角色共用低俯視角、上左暖光與霧面材質；避免耀眼金屬、大面積白色高光。
- 工作台保留連續牆面、桌面及桌緣。角色站在櫃檯後，使用遮罩形成前後關係；背景只畫一次。物件接觸陰影與玻璃反光讓它們落在場景中。
- 魔力泉採開放式石池、後方小瀑泉與右側出水缺口；回收釜採銅褐中間調、低亮度紫光。兩者比瓶身有份量，並保留桌緣留白。
- 瓶身大小依容量決定，液量只改水位。羊皮紙承載委託、木牌承載操作，魔法書選難度、藥水表示關卡進度、結晶表示步數評價。全部採細緻插畫，幾何只用於不可見裁切。

角色動線、開場訂單、桌機／手機分區與全螢幕規則集中於 [玩法文件的場景與操作](design.md#場景與操作)。實際座標、瓶身尺寸與遮罩由 [scene-layout.ts](../../../src/games/magic-workshop/scene-layout.ts) 定義，不另抄一份像素表。

## 字體與資訊層次

使用本地 [Workshop Rounded](../../../assets/fonts/workshop/README.md)；標題與數字厚實圓潤，搭配深色描邊與短陰影。目標最醒目，瓶身數字清楚，米洛台詞中等字重，步數較小。字體載入失敗回退系統繁體字體。

紙面標題避開金屬封印，角色臉、目標與結晶分列；人物縮圖以 [portrait-framing.ts](../../../src/games/magic-workshop/portrait-framing.ts) 的臉部中心定位。文字不靠縮小字級塞滿，對話長度由 [story.ts](../../../src/games/magic-workshop/story.ts) 管理。出口用深木底象牙白叉號，保留可及性名稱。

## 動作與液體

- 首訪手勢直接示範操作；角色台詞保留陪伴語氣，不變成長篇教學面板。
- 拿放有抬升與落下，無效操作有短促回饋；液面依瓶內輪廓與有效面積呈現份量，傾倒時保持水平。光暈與水花不得遮住容量、目標或出口。
- 水流使用完整插畫貼圖變形；只有落點用少量水花。抬瓶、傾倒、收流與歸位以 [liquid-geometry.ts](../../../src/games/magic-workshop/liquid-geometry.ts) 的時序為準。
- 待機動態低幅度；背景分頁及減少動態直接收斂到必要結果。音效掛點與生命週期見 [動畫、素材與音訊](design.md#動畫素材與音訊)。

## 圖層順序

背景／遠景 → 訂單與進度 → 桌面 → 接觸陰影與環境光 → 角色及泉／釜 → 瓶後壁、液體、瓶前高光與數字 → 拖曳瓶、水流與焦點 → 對話、教學手勢與過關效果。角色與前景依櫃檯遮罩配置；光影不能壓暗關鍵資訊。

## 素材來源與重建

工坊的[背景與道具原稿](../../world/art/workshop/)和[素材來源清單](../../world/art/manifests/)保留尺寸、格位及生成提示。現役工作台、石泉及回收釜的載入設定見 [play-scene.ts](../../../src/games/magic-workshop/play-scene.ts) 與 [rustic-art.ts](../../../src/games/magic-workshop/rustic-art.ts)。

安裝 Pillow 後，可在專案根目錄執行相應的 Python 腳本。[來源路徑模組](../../../scripts/workshop_art_paths.py)解析原稿，WebP 輸出至 [display](../../../assets/images/magic-workshop/display/)。

| 加工項目 | 腳本 |
| --- | --- |
| 角色、感謝表情與初期道具 | [prepare-magic-workshop-art.py](../../../scripts/prepare-magic-workshop-art.py) |
| 客人步態 | [prepare-workshop-guests.py](../../../scripts/prepare-workshop-guests.py) |
| 客人正視修正 | [prepare-workshop-gaze.py](../../../scripts/prepare-workshop-gaze.py) |
| 石泉、回收釜與見習筆記 | [prepare-workshop-rustic.py](../../../scripts/prepare-workshop-rustic.py) |
| 介面素材表與水流 | [prepare-workshop-ui.py](../../../scripts/prepare-workshop-ui.py) |

新增圖片及動畫幀依 [AGENTS 素材邊界](../../../AGENTS.md#修改邊界)檢查完整原圖與切出幀。實機操作驗收見 [遊戲驗收範圍](design.md#驗收範圍)。

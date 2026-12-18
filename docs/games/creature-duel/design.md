# 山溪精靈對戰

從「學習小遊戲」或活動目錄的「互動學習」進入學生大廳。大廳提供背包、Boss 戰與競技。

- 背包可選擇滴羽鳥、炭咩咩或芽甲獸。點選已裝備的技能欄位，再從技能庫指定技能。若技能已在其他欄位，兩者互換。瀏覽器保存目前的出戰精靈及三隻精靈各自的配招。
- Boss 戰以背包選好的精靈和配招直接挑戰森盾甲獸。玩家先選招，Boss 接著行動。技能按鈕可用數字鍵 1–4 觸發。體力歸零決定勝負，每次重新挑戰都重設體力及 PP。
- 競技目前開放戰鬥畫面預覽。好友連線與對戰待實作。

Boss 戰與競技共用戰場。雙方左右相向，套用相同的地面高度與縮放，血條分列上方兩側。底部操作列顯示最新戰況、技能及撤退按鈕，完整紀錄從底部「紀錄」展開。大廳、背包與戰鬥依照[遊戲視窗規格](../../project/site-design.md#遊戲視窗)填滿視窗。配招、屬性倍率與技能數值以 [rules.ts](../../../src/games/creature-duel/rules.ts) 為準。

## 美術來源

- 精靈由使用者提供，取自「原創精靈設計手冊與御三家素材／美術設計／遊戲素材」中的 Battle 與 Icon 單圖。編號 01、04、07、09 分別輸出為 `dripwing`、`emberlamb`、`sproutshell`、`forestshield` 的無損 WebP，保留原始透明留白。戰鬥圖為 512 × 512，地面錨點為 (256, 416)，頭像為 128 × 128。位移、待機、命中和護盾效果由 [場景程式](../../../src/games/creature-duel/scene.ts) 繪製。
- 山溪背景由內建 ImageGen 生成。[PNG 原稿](art/creek-arena-v1.png) 為 1774 × 887，顯示版 [creek-arena-v1.webp](../../../assets/images/creature-duel/creek-arena-v1.webp) 縮為 1500 × 750，供戰場與遊戲入口共用。

背景生成提示

> Use case: illustration-story. Game background for an original creature-duel JRPG named 山溪精靈對戰. Wide landscape around 2:1. A bright turquoise mountain creek crossing a lush wooded valley, with soft layered jade ridges, luminous pale blue sky and cloud, a small distant waterfall on the left edge, and quiet green grasses and flattened pale stones on both banks in the lower half. View at shallow elevated angle, looking across the glade; upper half silhouettes sit farther away; keep a quiet light open central swath, with grass and rounded river stones to both sides and unbroken negative space for sprite staging. Painterly Japanese animation background with fine watercolor grain and clean readable color masses, pale mint, turquoise, soft amber afternoon sunlight, warm ivory highlights, rich deep-teal evergreens at the outer framing edges. Polished hand-painted level backdrop. Natural composition with the opening centered and strongest foliage framing at far left and far right. No creature, people, text, UI, frames, borders, watermark, obvious round platforms, or game logos. Full bleed horizontal image.

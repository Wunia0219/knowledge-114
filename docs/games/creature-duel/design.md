# 山溪精靈對戰

從「學習小遊戲」或活動目錄的「互動學習」進入。玩家選擇滴羽鳥、炭咩咩或芽甲獸，點選已裝備的技能欄位，再從戰前背包指定技能。選到已裝備的技能會交換兩個欄位的位置。瀏覽器各自保存三隻精靈的配招。

寬版把戰場和背包並排。窄版或矮視窗以頂部按鈕切換戰場、戰前背包及戰鬥紀錄。打開背包時會保留技能欄位，配好招式後可直接開始練習戰。戰鬥紀錄用左右鍵鈕翻頁。

練習戰由玩家先選招，電腦對手接著行動。底部技能按鈕可用數字鍵 1–4 觸發，剩餘使用次數以 PP 表示。勝敗以體力歸零判定，每次開戰會重設體力及 PP。配招、屬性倍率與技能數值的唯一來源是 [rules.ts](../../../src/games/creature-duel/rules.ts)。

## 美術來源

- 精靈由使用者提供，取自「原創精靈設計手冊與御三家素材／美術設計／遊戲素材」中的 Battle 與 Icon 單圖。編號 01、04、07 分別輸出為 `dripwing`、`emberlamb`、`sproutshell` 的無損 WebP，保留原始透明留白。戰鬥圖為 512 × 512，地面錨點為 (256, 416)，頭像為 128 × 128。位移、待機、命中和護盾效果由 [場景程式](../../../src/games/creature-duel/scene.ts) 繪製。
- 山溪背景由內建 ImageGen 生成。[PNG 原稿](art/creek-arena-v1.png) 為 1774 × 887，顯示版 [creek-arena-v1.webp](../../../assets/images/creature-duel/creek-arena-v1.webp) 縮為 1500 × 750，供戰場與遊戲入口共用。

背景生成提示

> Use case: illustration-story. Game background for an original creature-duel JRPG named 山溪精靈對戰. Wide landscape around 2:1. A bright turquoise mountain creek crossing a lush wooded valley, with soft layered jade ridges, luminous pale blue sky and cloud, a small distant waterfall on the left edge, and quiet green grasses and flattened pale stones on both banks in the lower half. View at shallow elevated angle, looking across the glade; upper half silhouettes sit farther away; keep a quiet light open central swath, with grass and rounded river stones to both sides and unbroken negative space for sprite staging. Painterly Japanese animation background with fine watercolor grain and clean readable color masses, pale mint, turquoise, soft amber afternoon sunlight, warm ivory highlights, rich deep-teal evergreens at the outer framing edges. Polished hand-painted level backdrop. Natural composition with the opening centered and strongest foliage framing at far left and far right. No creature, people, text, UI, frames, borders, watermark, obvious round platforms, or game logos. Full bleed horizontal image.

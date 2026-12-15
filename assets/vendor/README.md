# 本地遊戲依賴

| 檔案 | 版本 | 載入遊戲 |
| --- | --- | --- |
| pixi.esm.min.js | 8.20.1 | 偵探、魔法工坊、魔法禁書庫與來找碴 |
| [sakuga-progress.js](https://sakuga-vfx.vercel.app/progress/progress.js) | [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx) 核心 v2，[MIT](sakuga-LICENSE.txt) | 來找碴入口，透過本地擴充 `check-placement="end"` 將完成勾勾放在進度條右側 |

升版時從官方取得發行檔並保留授權。發布時確認 JavaScript MIME 正確、沒有指向缺失檔案的 source map，並驗證遊戲的畫布與離場清理。

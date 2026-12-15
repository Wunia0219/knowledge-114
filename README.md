# Anita老師 冒險者公會

國小互動教學網站。公會布告欄提供學習遊戲、科學實驗、素材下載與老師工具。網站版號由 [config.json](config.json) 管理。

## 開發

使用 Node.js 24；pnpm 版本以 [package.json](package.json) 的 `packageManager` 為準。

- 安裝：`pnpm install --frozen-lockfile`
- 開發：`pnpm dev` → http://127.0.0.1:4195/，與老師登入回呼共用固定網址。連接埠已被占用時會停止啟動，避免自動換網址。
- 檢查：`pnpm check`、`pnpm test`、`pnpm build`
- 建置預覽：`pnpm preview` → http://127.0.0.1:4173/

首頁與布告欄可用 `/`、`/#games`、`/#science`、`/#downloads`、`/#teacher-tools` 分享。遊戲與實驗的[短網址對照](src/page-routes.ts)也支援直接開啟、重新整理及舊版書籤。

## 部署

只發布建置後的 `dist`；直接發布原始 HTML／TSX 會造成空白頁。

- 正式站 [anitaguild.dev](https://anitaguild.dev/) 使用 [Cloudflare Workers 設定](wrangler.jsonc)。在根路徑執行 `pnpm build`，以 `pnpm exec wrangler deploy --dry-run` 檢查封裝，取得部署授權後執行 `pnpm exec wrangler deploy`。
- GitHub Pages：[workflow](.github/workflows/static.yml) 驗證並發布 `dist`，路徑為 `/knowledge-114/`。
- 部署後執行 `pnpm smoke:url <網站網址>`。舊班級 RPG／偵探驗證碼服務的 [停用規則](firestore.rules) 須另行發布到原 Firebase 專案。

### 網站防護

- [建置設定](vite.config.ts) 將指令碼政策寫入每個入口，只有使用本地 Pixi 的遊戲允許動態產生函式。Cloudflare 另套用[靜態標頭](src/worker/_headers)，[老師 API](src/worker/teacher.mjs) 自行設定禁止快取、嵌入和內容類型推測的標頭。
- [限流設定](wrangler.jsonc) 將登入與回呼、公開教材讀取分開依 IP 計數，教材寫入則按已驗證的老師身分計數。超量回傳 HTTP 429。調整時需考慮教室共用網路，計數範圍見 [Cloudflare 說明](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)。
- 本機與正式站共用[教材驗證](src/features/materials/contract.ts)，依實際收到的位元組限制請求，再解析 JSON。公開下載不需登入，請勿上傳學生個資或非公開檔案。

### 老師工具的 Google 登入

老師工具在同一分頁開啟 Google 登入。返回網站時，[老師 API](src/worker/teacher.mjs) 向 Firebase 兌換授權碼，驗證身分與管理員名單後回到布告欄。請在 Firebase Authentication 啟用 Google 並加入教學站網域，在該專案的 Google 網頁 OAuth 用戶端加入完整的授權重新導向 URI `https://anitaguild.dev/api/teacher/callback`。本機使用 `http://127.0.0.1:4195/api/teacher/callback`。[Firebase 登入授權 URI](https://cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/createAuthUri)

正式站的來源網址和私有 R2 綁定由 Wrangler 設定。首次部署以 `--secrets-file` 匯入 Firebase 設定、管理員名單與獨立的簽署密鑰，後續部署沿用 Worker Secrets。本機開發可在 Git 忽略的 `.env` 設定，執行 `pnpm dev`。

| 變數 | 用途 |
| --- | --- |
| `TEACHER_ORIGIN` | 教學網站的 HTTPS origin。本機預覽為 `http://127.0.0.1:4195`。 |
| `TEACHER_FIREBASE_PROJECT_ID`、`TEACHER_FIREBASE_API_KEY` | Firebase 網頁應用程式設定中的 `projectId`、`apiKey`。 |
| `TEACHER_ADMIN_EMAILS` | 以逗號分隔的管理員 Google 帳號。 |
| `TEACHER_SESSION_SECRET` | 至少 32 位元組的隨機簽署密鑰。 |
| `MATERIALS` | 正式站的 R2 桶綁定。教材讀寫使用原有 `catalog.json` 及其 ETag。 |
| `TEACHER_R2_STORAGE` | 僅 Vite 本機連接教材桶時使用的 JSON，包含 `account`、`bucket`、`accessKeyId`、`secretAccessKey`。金鑰只授權教材桶的物件讀寫。 |

GitHub Pages 的公開教學內容可獨立部署，教材下載與老師登入使用[正式站來源](src/features/materials/api.ts)。檔案上限由[素材契約](src/features/materials/contract.ts)設定。

## 文件

[專案導覽與分類](docs/README.md) · [暮光森林世界觀](docs/world/README.md) · [角色圖鑑與母圖](docs/world/characters.md) · [工作指引](AGENTS.md)

# Anita老師 冒險者公會

國小互動教學網站。公會布告欄提供學習遊戲、科學實驗、素材下載與老師工具。網站版號由 [config.json](config.json) 管理。

## 開發

使用 Node.js 24；pnpm 版本以 [package.json](package.json) 的 `packageManager` 為準。

- 安裝：`pnpm install --frozen-lockfile`
- 開發：`pnpm dev` → http://127.0.0.1:5173/
- 檢查：`pnpm check`、`pnpm test`、`pnpm build`
- 建置預覽：`pnpm preview` → http://127.0.0.1:4173/

首頁與布告欄可用 `/`、`/#games`、`/#science`、`/#downloads`、`/#teacher-tools` 分享。遊戲與實驗的[短網址對照](src/page-routes.ts)也支援直接開啟、重新整理及舊版書籤。

## 部署

只發布建置後的 `dist`；直接發布原始 HTML／TSX 會造成空白頁。

- Netlify：[netlify.toml](netlify.toml) 指定 `pnpm build`、`dist`、根路徑 `/`。
- GitHub Pages：[workflow](.github/workflows/static.yml) 驗證並發布 `dist`，路徑為 `/knowledge-114/`。
- 部署後執行 `pnpm smoke:url <網站網址>`。舊班級 RPG／偵探驗證碼服務的 [停用規則](firestore.rules) 須另行發布到原 Firebase 專案。

### 老師工具的 Google 登入

老師工具在同一分頁開啟 Google 登入。返回網站時，[老師 API](netlify/functions/teacher.mjs) 向 Firebase 兌換授權碼，驗證身分與管理員名單後回到布告欄。請在 Firebase Authentication 啟用 Google 並加入教學站網域，在該專案的 Google 網頁 OAuth 用戶端加入完整的授權重新導向 URI `TEACHER_ORIGIN/api/teacher/callback`。本機使用 `http://127.0.0.1:4195/api/teacher/callback`。[Firebase 登入授權 URI](https://cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/createAuthUri)

正式站將下列值放入 Netlify Functions 的執行環境。本機開發可在 Git 忽略的 `.env` 設定，執行 `pnpm dev --port 4195 --strictPort`。

| 變數 | 用途 |
| --- | --- |
| `TEACHER_ORIGIN` | Netlify 教學網站的 HTTPS origin。本機預覽為 `http://127.0.0.1:4195`。 |
| `TEACHER_FIREBASE_PROJECT_ID`、`TEACHER_FIREBASE_API_KEY`、`TEACHER_FIREBASE_APP_ID` | Firebase 網頁應用程式設定中的 `projectId`、`apiKey`、`appId`。 |
| `TEACHER_ADMIN_EMAILS` | 以逗號分隔的管理員 Google 帳號。 |
| `TEACHER_SESSION_SECRET` | 至少 32 位元組的隨機簽署密鑰。 |
| `TEACHER_R2_STORAGE` | 伺服器專用 JSON，包含 `account`（Cloudflare 帳戶 ID）、`bucket`、`accessKeyId`、`secretAccessKey`。金鑰只授權教材桶的物件讀寫。 |

GitHub Pages 的公開教學內容可獨立部署。設定 GitHub Actions 的儲存庫變數 `TEACHER_PORTAL_URL` 為 Netlify 教學網站的 HTTPS origin，GitHub Pages 上的老師工具登入便會前往同一個登入服務。檔案上限由[素材契約](src/features/materials/contract.ts)設定，以符合 [Netlify Functions 請求大小限制](https://docs.netlify.com/build/functions/configuration/)。

## 文件

[專案導覽與分類](docs/README.md) · [暮光森林世界觀](docs/world/README.md) · [角色圖鑑與母圖](docs/world/characters.md) · [工作指引](AGENTS.md)

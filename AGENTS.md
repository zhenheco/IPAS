# IPAS

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## 使用者偏好（自 magpie 記憶搬入，2026-12-09）

### 規則

- IPAS 寄信規則：magic link 與聯絡表單走 cf-email 中繼（Worker service binding env.CF_EMAIL.fetch，寄件者 no-reply@zhenhe-co.com；2026-11-04 起取代 Resend，因為與 cf-email 同一 Cloudflare 帳號、直接 URL 呼叫被擋）。API key 絕不可出現在錯誤訊息或 log（含 JSON 轉義形式）；不得回傳 relay 原始回應，錯誤與 log 只留 HTTP status、格式檢查過的 error code、message id。cf-email 不支援 reply-to，訪客 email 只放在主旨與內文。Magic link 5 分鐘內有效。金鑰存放在 1Password：CF_EMAIL_API_KEY_IPAS（寄信）、CF_EMAIL_STATUS_KEY_IPAS（查狀態）、BETTER_AUTH_SECRET_IPAS；ANTHROPIC_API_KEY 只從環境變數以 op read 載入；ADMIN_EMAILS 設為 Worker secret，不放進 committed wrangler vars。（why：從 Hindsight 知識頁 Key decisions and rationale／Initiatives and enhancements 萃取（2026-11-13）；記錄於 2026-11-13）
- IPAS 廣告規則：只使用手動建立的 AdSense 廣告單元（ipas-home、ipas-session、ipas-result，實際 ID 在 src/lib/adUnits.ts），不開自動廣告（自動廣告會對付費會員顯示廣告）。答題頁廣告必須放在所有作答控制項（題目、選項、上下題、題號表）下方，不可夾在選項與作答按鈕之間，以符合 AdSense 防誤點政策。付費會員與模考／全真模考／錯題重做不顯示廣告。AdSense loader 只在設定 PUBLIC_ADSENSE_CLIENT 時（deploy:app 的 production build）注入 Base.astro。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）
- IPAS 專案規則：iPAS 官方樣題與試題原文不得寫進會 commit 的檔案、公開或與原創題並列；官方題只放本機 git-ignored 的 data/official/，不部署，INCLUDE_OFFICIAL=1 只供擁有者本機自學 build。擁有者備考須以官方歷屆試題為主。部署建置若公開題庫含官方題或變體題必須失敗（npm run check:dist，ADR 0004）；線上題庫只放 Opus 原創題。評鑑內容／學習指引可用於規劃，頁尾與條款須使用原句「評鑑主題與學習範圍參考：經濟部產業人才能力鑑定（iPAS）官網公告之評鑑內容」，註明版本「115 年度簡章 0410 版」與「以官方最新公告為準」，且只能引用已驗證版本（中級版本尚待確認）。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）

### 偏好

- IPAS 專案：產生題目時使用 Opus API，因為目前還有 API credit 沒用完（credit 用完後需重新確認）。（why：使用者要求用 Opus API 產題，理由是 API credit 還沒用完（2026-11-10）。；記錄於 2026-11-13）
- IPAS 專案：解答頁不要顯示「原創」標籤，也不要顯示 L21102 這類題目代碼。（why：使用者認為不需要顯示（2026-11-10）。；記錄於 2026-11-13）
- IPAS 今日備考偏好（擁有者 2026-11-07 要求）：練習以「科目」為單位，同一天同科目的知識點合併成一份完整 50 題，先放需加強的知識點，不足再從同科其他題補滿（不要一個知識點一份，曾出現只有 1 題的練習）。「排除已答對題目」為可選勾選框、預設不勾；已答對＝至少答對一次且目前不在錯題本。某科「已完成」＝當天交過一份該科練習。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）
- IPAS 專案清理分支或 worktree 時：先檢查有無未提交變更，以及是否已併入 main；清理時分支和工作資料夾要一起刪除。（why：使用者在分支刪除後追加要求刪除工作資料夾（2026-11-10）。；記錄於 2026-11-13）

### 做法

- IPAS 部署流程：部署需擁有者同意；含 Worker／聯絡表單後端的版本必須用 npm run deploy:app（npm run deploy 只部署靜態站，不會更新 Worker）。順序：merge 到 main → 手動套用 production D1 migration → 以 workflow_dispatch 觸發 deploy-cloudflare.yml（會先檢查所有 prod migration 已套用）。任務完成條件：npx astro build、npx vitest run、npm run check:dist 全過。Cloudflare 部分故障回 503 時，重試即可（2026-11-06 兩次失敗後重試成功）。網址 ipas.zhenhe-co.com；兩份設定：wrangler.jsonc（純靜態）、wrangler.app.jsonc（Worker + D1 + Assets，只有 /api/* 走 Worker）。（why：從 Hindsight 知識頁 Key decisions and rationale／Conventions and patterns 萃取（2026-11-13）；記錄於 2026-11-13）

### 參考

- IPAS 專案：免費版網址是 ipas.zhenhe-co.com，沒有個人化服務並放廣告；付費版提供個人化功能。（why：使用者說明免費與付費版的分界，並指定免費版網址（2026-11-10）。；記錄於 2026-11-13）

### 事件紀錄

- IPAS 專案的收款路由決策（2026-11-05，commit c0b3204）：IPAS 不直接呼叫 PAYUNi、不持有 HashKey／HashIV；結帳透過 zhenheco affiliate 微服務建立一次性 TWD 付款（worker/payment/gateway-client.ts，需與 affiliate SDK 固定 commit 的檔案逐位元組一致），只接受簽章驗證通過的通知。理由：商店代號 NPPA83446730 為共用，callback 只能指向 affiliate，所有 PAYUNi 站都必須走 affiliate。未採用 Stripe，因為要先等台灣會計師確認稅籍與營業稅。週期扣款 payuni_period_enabled 維持 0，只開一次性付款。退款為後台手動處理，網站不呼叫退款 API、不收退款 webhook，發票需手動作廢或折讓。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）
- IPAS 聯絡表單與 SEO 決策（2026-11-05/06）：浮動聯絡按鈕改為小表單 POST /api/contact，經 cf-email 寄到 ace@zhenheai.com；不用 Telegram（要另管 bot、token、chat-id，回覆仍需 email），也不用 mailto（沒有郵件程式的裝置常沒反應）。含 honeypot 欄位，每 IP 60 秒最多 3 次（設定在 wrangler.app.jsonc）。全站 noindex 已移除（68c548a，原為自用時設定、擋住 Google 索引），僅登入、帳號、作答中、結果頁保留 noindex（Base.astro 的 noindex prop／NOINDEX_PATHS）。SEO 關鍵字規劃見 docs/seo/keyword-clusters.md（/guide/ 一頁加六篇文章）。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）
- IPAS 技術選型決策（2026-11-04）：站台與 API 部署在 Cloudflare Workers + static assets（取代原本「純靜態 Cloudflare Pages、無後端」），資料庫用 D1、forward-only SQL migration，schema 維持 SQLite／Postgres 可攜，D1 達 5 GB 時依 ADR 0002 遷移到 Neon。登入用 Better Auth email magic link（無密碼，避免忘記密碼與外洩風險），Google 登入延後到有轉換數據再做。執行期零 AI 呼叫、零 token：Opus 只在出題時透過 API 使用。付費功能由 PUBLIC_PAYWALL_ENABLED=1 開關，未開時全部本機執行。理由：backend-stack-selection 規則 Cloudflare 優先、網域已在 Cloudflare、靜態頁利於搜尋索引。價格與權益由伺服器端計算與強制。（why：從 Hindsight 知識頁 Key decisions and rationale 萃取（2026-11-13）；記錄於 2026-11-13）

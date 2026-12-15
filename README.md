# PrismTW Open

開源台股盤後數據與籌碼結構分析工作台。彙整臺灣上市櫃普通股與 ETF 每日盤後行情、三大法人流向及多維度關聯圖譜，提供無廣告、無投顧訊號的純數據研究介面。

![Preview](./public/preview.png)

---

## 核心功能

| 功能模組 | 說明 |
| --- | --- |
| 市場總覽 (`/market`) | 加權指數、全市場普通股漲跌家數寬度、市場情緒指標、產業成交額與強弱排序 |
| 資金流向 (`/flow`) | 市場熱力圖、三大法人分光流向圖、近 15 日資金輪動回放與籌碼日報 |
| 關聯圖譜 (`/graph`) | 整合同產業、報酬連動、籌碼共現與有向先後連動（Lead-Lag）四種邊的互動網路 |
| 多因子篩選 (`/screener`) | 均線位階、本益比、殖利率、法人連買天數與籌碼集中度過濾，條件儲存於本機 |
| 個股與 ETF 頁面 (`/stock/[id]`, `/etf/[id]`) | 日 K 線與均線扣抵標示、6 維全市場 PR 分布、集保大戶比例與 ETF 規模統計 |
| 觀察清單與研究 (`/watchlist`, `/research`) | 自選追蹤清單與多股條件對照，資料全數儲存於瀏覽器 `localStorage` |

---

## 資料來源與限制

所有盤後數據均來自官方公開端點，依政府資料開放授權條款第 1 版（OGDL 1.0）使用與標示來源：

- **臺灣證券交易所（TWSE）**：盤後價量、三大法人買賣超、估值指標、官方重大訊息
- **證券櫃檯買賣中心（TPEx）**：上櫃股票盤後行情、三大法人、處置資訊與重訊
- **臺灣集中保管結算所（TDCC）**：每週股權分散表（大戶與散戶持股比例）、ETF 受益人數

**資料區間限制**：受限於官方 API 僅提供近期盤後報表，目前倉庫內無多年歷史回測資料，歷史區間將隨系統每日自動累積。若需自行載入多年期資料，可使用內建的 `scripts/import_local_csv.py` 匯入本地歷史日線 CSV。

---

## 技術棧與架構

- **前端框架**：Next.js 15（App Router / Static Export）、React 19、TypeScript
- **介面與圖表**：Tailwind CSS v4、TradingView Lightweight Charts、Lucide Icons
- **資料管線**：Python（官方 OpenAPI 抓取、關聯圖譜建構與本地 CSV 匯入腳本）
- **開源版與正式站差異**：本開源倉庫採純靜態輸出（`output: 'export'`），不需連線後端資料庫即可於本地運行；線上正式站 [prismtwstock.com](https://prismtwstock.com/) 另透過 Cloudflare Pages / Workers 與 Supabase 提供雲端自選同步與社群功能。

---

## 本地啟動

倉庫內已附帶精簡範例資料（`web/public/data/`），下載後即可直接啟動開發伺服器。

```bash
git clone https://github.com/ian05012/prismtw-open.git
cd prismtw-open/web
cp .env.example .env.local
npm install
npm run dev
```

啟動後於瀏覽器開啟 `http://localhost:3000`。

### 更新當日盤後資料或匯入本地 CSV（選用）

```bash
cd prismtw-open
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt

# 抓取最新官方盤後 OpenAPI
python scripts/export_web_snapshot.py --fetch-live --out web/public/data/market_snapshot.json

# 或匯入本地歷史日線 CSV（欄位：date,stock_id,open,high,low,close,volume）
python scripts/import_local_csv.py --input ./my_history_csv --out-data-dir web/public/data
```

---

## 參與貢獻與授權

歡迎提交 Issue 或 Pull Request（PRs Welcome），詳細規範請參閱 [CONTRIBUTING.md](./CONTRIBUTING.md)。

本專案採用 [PolyForm Noncommercial License 1.0.0](./LICENSE) 授權：允許個人學習、研究、修改與提交 PR；禁止任何形式之商業使用或營利性再發布。

---

## 免責聲明

資料來源為臺灣證券交易所（TWSE）、證券櫃檯買賣中心（TPEx）與集保結算所（TDCC）盤後公開資訊。本專案僅提供數據整理、篩選與視覺化工具，不構成任何投資建議或買賣依據。

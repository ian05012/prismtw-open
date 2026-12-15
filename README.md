# PrismTW Open — 台股盤後結構研究工作台（純前端開源版）

**PrismTW Open** 是 [PrismTW](https://prismtwstock.com/) 的純靜態開源版本，移除所有後端認證、社群論壇、即時討論室與廣告程式碼，專注於**台股盤後客觀量化研究**。

你可以直接 `clone` 下來在本地執行、載入自己收藏的台股歷史日線 CSV 進行分析，或開發自己需要的功能並提交 PR 回饋給官方主站。

---

## 核心功能

- **市場總覽（`/market`）**：加權指數、全市場普通股漲跌寬度、市場情緒指標、產業成交額與強弱排序。
- **族群與動態關聯圖譜（`/graph`）**：融合同產業聚落、60 日報酬連動、籌碼結構共現與**有向先後連動（Lead-Lag 動態流動箭頭）**的互動式網路圖。
- **多因子篩選器（`/screener`）**：均線位階、波動度、殖利率、獲利能力、籌碼集中度與自訂區間篩選，支援本機儲存常用條件。
- **個股深度拆解（`/stock/[id]`）**：純日 K 互動走勢圖（`lightweight-charts`，支援均線扣抵、布林通道與副圖）及 6 維全市場統計 PR 雷達圖。
- **資金流向（`/flow`）與 ETF 專區（`/etf`）**：三大法人板塊流向、歷史回放與 ETF 結構比較。
- **本機自選與進階研究（`/watchlist`、`/research`）**：完全儲存在本機瀏覽器 `localStorage`，無需註冊或架設資料庫。

---

## 快速啟動（免後端、免 API Key）

倉庫內已附帶一組 12 檔台股權值股與 5 檔熱門 ETF 的精簡範例資料（`web/public/data/`），`clone` 後即可直接啟動：

```bash
git clone https://github.com/ian05012/prismtw-open.git
cd prismtw-open/web
npm install
npm run dev
```

開啟瀏覽器前往 `http://localhost:3000` 即可瀏覽完整工作台。

---

## 載入真實盤後資料或你自己的歷史資料

### 方式 A：抓取官方盤後公開 OpenAPI（TWSE / TPEx / TDCC，OGDL 1.0）

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt

python scripts/export_web_snapshot.py --fetch-live --out web/public/data/market_snapshot.json
```

### 方式 B：匯入你自己的本地歷史日線 CSV

如果你手邊有自己的歷史 OHLCV CSV（例如 1 年以上歷史日線），可以使用內建工具直接轉為 PrismTW 分片並重算 60 日價格連動與先後連動圖譜：

```bash
# 支援單一合併檔（含 date,stock_id,open,high,low,close,volume）
# 或資料夾內多檔 <stock_id>.csv（例如 2330.csv、2454.csv）
python scripts/import_local_csv.py --input ./my_history_csv --out-data-dir web/public/data
```

---

## 授權條款（License）

本專案採用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)**：

- ✅ **允許**：個人學習研究、載入自有歷史資料於本地運行、修改程式碼、提交 Pull Request。
- ❌ **禁止**：任何商業用途，包括但不限於將本專案程式碼另行架站營利、置入廣告、收費訂閱或作為付費產品之一部分。

資料來源為臺灣證券交易所、櫃檯買賣中心與集保結算所盤後公開資訊（OGDL 1.0）。本工具僅供客觀數據整理與結構研究，不構成任何投資建議。

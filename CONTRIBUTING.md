# 貢獻指南（Contributing to PrismTW Open）

感謝你對 **PrismTW** 開源版的關注與貢獻！歡迎提交 Issue、Bug 修復、指標強化或新視覺化元件的 Pull Request。

## 開發流程

1. Fork 本倉庫並建立功能分支（例如 `git checkout -b feat/my-indicator`）。
2. 在本地安裝並啟動前端（內建 12 檔範例資料，無需任何後端或 API Key 即可跑起來）：
   ```bash
   cd web
   npm install
   npm run dev
   ```
3. 提交 PR 前請先確認型別與靜態建置通過：
   ```bash
   cd web
   npx tsc --noEmit
   npm run build
   ```
4. 嚴禁於程式碼中寫入任何 API 金鑰、個人帳號資訊或投資建議／目標價／買賣推薦等字眼（本站僅提供客觀盤後統計與結構分析工具）。

## 授權與主站合併說明

- 本倉庫原始碼採用 **PolyForm Noncommercial License 1.0.0** 授權（個人研究、學習、載入自有歷史資料本地運行皆免費開放；禁止任何商業用途與營利架站）。
- 當你向本倉庫提交 Pull Request 並經維護者審核合併時，即表示你同意你的貢獻同時授權予 PrismTW 原維護者以任何必要方式（包含於官方主站 [prismtwstock.com](https://prismtwstock.com/) 營運部署）使用、修改與發佈。

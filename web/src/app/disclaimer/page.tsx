import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_PAGES } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.disclaimer);

export default function DisclaimerPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="hairline-b pb-4">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          免責聲明
        </h1>
      </header>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          1. 服務定位與非投資建議聲明
        </h2>
        <p>
          PrismTW 為個人獨立開發之台股盤後數據查詢與篩選工具，呈現臺灣上市與上櫃普通股及 ETF 之<strong>盤後公開歷史數據</strong>與統計整理結果。
        </p>
        <p>
          本網站不經營證券投資顧問業務，全站內容絕不構成任何形式之有價證券買賣建議、投資推薦、目標價預測、操作訊號或獲利保證。使用者基於本網站任何數據、百分位分佈、關聯圖譜或自訂篩選結果所為之投資判斷與交易損益，均由使用者自行評估並承擔全部風險。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          2. 原始數據與衍生指標區分
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>官方盤後原始數據</strong>：包含每日收盤價、開高低量、月營收、財報比率與集保股權分散比例，均取自官方開放資料介面，未做任意竄改。
          </li>
          <li>
            <strong>本網站衍生統計指標</strong>：包含全市場橫截面百分位、圖神經網路樞紐中心性、族群關聯邊權重與結構相似標的，均為無監督數學模型對歷史資料之計算結果，不涉及任何未來報酬預測模型。
          </li>
        </ul>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          3. 官方開放資料顯名聲明
        </h2>
        <p
          className="rounded-[4px] p-3 font-mono text-[11px] leading-relaxed"
          style={{
            backgroundColor: "var(--bg-canvas)",
            border: "1px solid var(--border-line)",
            color: "var(--ink-primary)",
          }}
        >
          臺灣證券交易所、證券櫃檯買賣中心、臺灣集中保管結算所 2026 各上市櫃普通股盤後日成交資訊、本益比殖利率、月營收、財務比率及集保戶股權分散表開放資料集。此開放資料依政府資料開放授權條款第 1 版進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。
        </p>
        <p>
          授權條款全文請參閱{" "}
          <a
            href="https://data.gov.tw/license"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
            style={{ color: "var(--accent-ink)" }}
          >
            https://data.gov.tw/license
          </a>
          。本網站與上述單位無任何隸屬、核准或背書關係。詳細資料集端點清單請參閱{" "}
          <Link href="/legal/" className="underline underline-offset-2" style={{ color: "var(--accent-ink)" }}>
            資料來源明細頁
          </Link>
          。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          4. 社群論壇與討論室防詐騙及免責聲明
        </h2>
        <p>
          本網站社群論壇與即時討論室中之所有文章、留言與訊息均屬使用者個人觀點，不代表本站開發者立場，亦不構成任何投資建議。請勿輕信任何陌生人提供之明牌、代操、帶單、加 LINE 投資群組或匯款邀請，遇有疑似投資詐騙請立即警覺並撥打 165 反詐騙專線。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          5. 資料正確性與中斷免責
        </h2>
        <p>
          本網站為個人維護專案，力求每日盤後排程更新之正確性，惟受限於公開開放介面之維護、延遲或網路傳輸異常，不保證資料 100% 無誤或不中斷，亦不對因資料延遲、缺漏或系統維護所衍生之任何直接或間接損失負責。
        </p>
      </section>
    </div>
  );
}

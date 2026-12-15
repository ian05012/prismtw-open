import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.legal);

export default function LegalPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="hairline-b pb-4">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          資料來源與開放授權
        </h1>
      </header>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          1. 公開資料來源清單
        </h2>
        <p>
          PrismTW 所有盤後行情與籌碼數據皆逐日取自下列官方開放資料介面並獨立累積，保持原始公開數據完整而不竄改：
        </p>

        <div className="overflow-x-auto pt-1">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                <th className="py-2 pr-3 pl-2 font-medium">資料來源單位</th>
                <th className="py-2 pr-3 font-medium">官方開放介面</th>
                <th className="py-2 pr-3 font-medium">涵蓋公開項目</th>
                <th className="py-2 pr-2 font-medium">授權條款</th>
              </tr>
            </thead>
            <tbody
              className="divide-y"
              style={{ borderColor: "var(--border-line)", color: "var(--ink-primary)" }}
            >
              <tr style={{ borderColor: "var(--border-line)" }}>
                <td className="py-2.5 pr-3 pl-2 whitespace-nowrap font-medium">
                  臺灣證券交易所
                </td>
                <td
                  className="py-2.5 pr-3 font-mono text-[11px]"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  openapi.twse.com.tw/v1
                </td>
                <td className="py-2.5 pr-3">
                  上市盤後價量、三大法人、本益比殖利率、融資券、處置公告、月營收、財報彙總、大盤指數
                </td>
                <td className="py-2.5 pr-2 whitespace-nowrap font-mono text-[11px]">
                  <a
                    href="https://data.gov.tw/license"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                    style={{ color: "var(--accent-ink)" }}
                  >
                    OGDL 1.0
                  </a>
                </td>
              </tr>
              <tr style={{ borderColor: "var(--border-line)" }}>
                <td className="py-2.5 pr-3 pl-2 whitespace-nowrap font-medium">
                  證券櫃檯買賣中心
                </td>
                <td
                  className="py-2.5 pr-3 font-mono text-[11px]"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  www.tpex.org.tw/openapi/v1
                </td>
                <td className="py-2.5 pr-3">
                  上櫃盤後價量、三大法人、估值、處置公告、月營收、財報彙總
                </td>
                <td className="py-2.5 pr-2 whitespace-nowrap font-mono text-[11px]">
                  <a
                    href="https://data.gov.tw/license"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                    style={{ color: "var(--accent-ink)" }}
                  >
                    OGDL 1.0
                  </a>
                </td>
              </tr>
              <tr style={{ borderColor: "var(--border-line)" }}>
                <td className="py-2.5 pr-3 pl-2 whitespace-nowrap font-medium">
                  臺灣集中保管結算所
                </td>
                <td
                  className="py-2.5 pr-3 font-mono text-[11px]"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  openapi.tdcc.com.tw/v1
                </td>
                <td className="py-2.5 pr-3">
                  每週集保戶股權分散統計與 ETF 受益人數
                </td>
                <td className="py-2.5 pr-2 whitespace-nowrap font-mono text-[11px]">
                  <a
                    href="https://data.gov.tw/license"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                    style={{ color: "var(--accent-ink)" }}
                  >
                    OGDL 1.0
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          2. 政府資料開放授權條款顯名標示
        </h2>
        <p
          className="rounded-[4px] p-3 font-mono text-[11px] leading-relaxed"
          style={{
            backgroundColor: "var(--bg-canvas)",
            border: "1px solid var(--border-line)",
            color: "var(--ink-primary)",
          }}
        >
          臺灣證券交易所、證券櫃檯買賣中心、臺灣集中保管結算所 2026 年上市及上櫃個股日成交資訊、本益比殖利率股價淨值比、融資融券、處置有價證券、月營業收入、財務報表彙總、市場指數及集保戶股權分散表等開放資料集。此開放資料依政府資料開放授權條款（Open Government Data License）第 1 版進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。
        </p>
        <p>
          授權條款全文請參閱{" "}
          <a
            href="https://data.gov.tw/license"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono underline underline-offset-2"
            style={{ color: "var(--accent-ink)" }}
          >
            https://data.gov.tw/license
          </a>
          。PrismTW 為獨立運作之數據檢索工具，與上述單位均無任何隸屬、合作、贊助、推薦或核准關係。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          3. 收錄範圍與更新節奏
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>收錄範圍</strong>：涵蓋臺灣上市（TWSE）與上櫃（TPEx）普通股及上市櫃 ETF，不含興櫃、存託憑證（TDR）、權證及期權衍生商品。
          </li>
          <li>
            <strong>更新時間</strong>：{SITE_INFO.updateSchedule}，所有頁面均於頂部或底部標註當前資料基準日。
          </li>
          <li>
            <strong>免責與使用規範</strong>：關於非投資建議聲明、原始數據與衍生指標區分，請參閱{" "}
            <Link href="/disclaimer/" className="underline underline-offset-2" style={{ color: "var(--accent-ink)" }}>
              免責聲明頁
            </Link>
            。
          </li>
        </ul>
      </section>
    </div>
  );
}

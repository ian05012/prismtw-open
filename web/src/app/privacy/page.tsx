import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_PAGES } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.privacy);

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="hairline-b pb-4">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          隱私權政策
        </h1>
        <p className="mt-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
          最後更新日期：2026-12-13 · 適用網域：prismtwstock.com
        </p>
      </header>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          1. 資訊蒐集與使用範圍
        </h2>
        <p>
          PrismTW 為免費開放之臺灣股市盤後統計與結構研究工具。訪客瀏覽本網站之公開數據與圖表時，無須提供個人姓名、電話或金融帳戶資訊。
        </p>
        <p>
          若您選擇使用 Google 帳號或電子郵件登入以啟用完整功能、同步自選觀察清單與盤後庫存，或參與論壇與討論室，本網站僅保存您的登入驗證資訊、公開顯示暱稱與您主動建立之自選庫存清單，絕不將個人資料出售、出租或揭露予無關之第三方。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          2. Google AdSense 與第三方 Cookie 聲明
        </h2>
        <p>
          為維持伺服器與公開資料處理之長期免費運作，本網站可能於部分頁面展示由 <strong>Google AdSense</strong> 提供之廣告內容。
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            包括 Google 在內的第三方供應商會使用 Cookie，根據使用者先前造訪本網站或其他網站的紀錄來放送相關廣告。
          </li>
          <li>
            Google 使用廣告 Cookie 後，Google 及其合作夥伴便能根據使用者造訪本網站及其他網站的紀錄，放送更符合興趣的廣告。
          </li>
          <li>
            您可隨時前往{" "}
            <a
              href="https://adssettings.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
              style={{ color: "var(--accent-ink)" }}
            >
              Google 廣告設定
            </a>{" "}
            停用個人化廣告，或前往{" "}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
              style={{ color: "var(--accent-ink)" }}
            >
              aboutads.info
            </a>{" "}
            管理第三方供應商之個人化廣告 Cookie。
          </li>
        </ul>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          3. 瀏覽器本地端儲存
        </h2>
        <p>
          本網站會於您的瀏覽器本地端記錄介面偏好設定，包含日間或夜間模式、左側欄展開狀態與未登入前之訪客瀏覽紀錄。登入會員後，自選觀察清單、分組與手動庫存會同步儲存於您的雲端帳號資料庫中，方便於手機與電腦跨裝置存取。
        </p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          4. 政策修訂與聯絡方式
        </h2>
        <p>
          本網站得因應法規更新或功能調整修訂本政策，修訂後將直接公告於本頁。若您對隱私權保護或帳號資料刪除有任何疑問，請參閱{" "}
          <Link href="/about/" className="underline underline-offset-2" style={{ color: "var(--accent-ink)" }}>
            關於 PrismTW 與聯絡方式
          </Link>{" "}
          與我們聯繫。
        </p>
      </section>
    </div>
  );
}

import type { Metadata } from "next";

/**
 * ============================================================================
 * PrismTW 全站集中文案與 SEO 設定檔
 * ============================================================================
 * 之後只要改這個檔案，全站首頁、導覽列、各頁標題、按鈕、空狀態、SEO Meta
 * 與頁尾免責聲明都會同步更新，不需要去翻各個元件程式碼。
 *
 * 修改原則：
 * 1. 直接講功能與指標，不反覆強調「客觀」或堆砌工程名詞。
 * 2. 法律與資料來源免責聲明統一集中在最下方的 FOOTER_COPY，一般頁面不重複寫。
 * ============================================================================
 */

export const SITE_INFO = {
  /** 品牌名稱 */
  name: "PrismTW",
  /** 正式網域（不含尾端斜線） */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://prismtwstock.com").replace(/\/+$/, ""),
  /** 聯絡信箱 */
  email: "contact@prismtwstock.com",
  /** 每日更新時間說明 */
  updateSchedule: "官方盤後自動更新",
  /** 社群分享預覽圖（1200x630） */
  ogImage: "/og-prismtw.png",
  /** 版權文字 */
  copyright: "© 2026 PrismTW",
} as const;

/**
 * ============================================================================
 * 1. 全站頁尾與單一免責聲明（全站統一集中於此處）
 * ============================================================================
 */
export const FOOTER_COPY = {
  /** 桌機底部狀態列與首頁頁尾共用的免責聲明 */
  disclaimer:
    "資料來源：TWSE、TPEx、TDCC 盤後公開資訊，PrismTW 僅提供數據整理與篩選工具，不構成任何投資建議。",
  /** 精簡版資料授權標籤 */
  licenseLabel: "OGDL 1.0",
  licenseUrl: "https://data.gov.tw/license",
  /** 同步中狀態字樣 */
  syncingText: "資料同步中",
  /** 頁尾連結文字 */
  links: [
    { href: "/about/", label: "關於我們" },
    { href: "/privacy/", label: "隱私權政策" },
    { href: "/disclaimer/", label: "免責聲明" },
    { href: "/legal/", label: "資料來源" },
  ],
} as const;

/**
 * ============================================================================
 * 2. 全站導覽列與麵包屑文案
 * ============================================================================
 */
export const NAV_COPY = {
  /** 首頁頂部導覽連結 */
  landingLinks: [
    { href: "/market/", label: "市場總覽" },
    { href: "/flow/", label: "資金流向" },
    { href: "/etf/", label: "ETF 專區" },
    { href: "/graph/", label: "關聯圖譜" },
    { href: "/screener/", label: "多因子篩選" },
    { href: "/forum/", label: "社群論壇" },
    { href: "/guide/", label: "使用教學" },
  ],
  /** 首頁右上角主按鈕 */
  enterWorkbench: "進入工作台",
  /** 頂部與側欄通用按鈕 */
  login: "登入",
  logout: "登出帳號",
  chat: "討論室",
  themeLight: "日間",
  themeDark: "夜間",
  collapseRail: "收合側欄",
  expandRail: "展開側欄",
  mobileSearch: "搜尋",
} as const;

/**
 * ============================================================================
 * 3. 各頁面 SEO Metadata 集中設定（搜尋引擎標題與描述）
 * ============================================================================
 */
export interface PageSeoConfig {
  /** 頁面標題（自動套用「標題｜PrismTW」，首頁除外） */
  title: string;
  /** 搜尋結果摘要描述（建議 60–90 字） */
  description: string;
  /** 標準網址路徑（需含前後斜線，例如 /market/） */
  canonical: string;
  /** 是否允許搜尋引擎收錄（預設 true） */
  noIndex?: boolean;
}

export const SEO_PAGES = {
  /** 首頁 / */
  home: {
    title: "首頁｜PrismTW",
    description:
      "每日更新 1,900+ 檔上市櫃股票與 370+ 檔 ETF 盤後數據，從大盤多空風向、資金流向到個股籌碼結構，提供投資人清晰、好上手的股市研究工具。",
    canonical: "/",
  },
  /** 市場總覽 /market/ */
  market: {
    title: "市場總覽",
    description:
      "每日台股加權指數、上市櫃普通股漲跌家數、站上月線比例、貪婪恐懼情緒指標與產業成交金額排行。",
    canonical: "/market/",
  },
  /** 資金流向 /flow/ */
  flow: {
    title: "三大法人資金流向",
    description:
      "整理每日外資、投信、自營商買賣超排行、融資融券增減、產業流向圖與 10 日板塊熱力矩陣，快速對照法人資金動向。",
    canonical: "/flow/",
  },
  /** ETF 專區 /etf/ */
  etf: {
    title: "台股 ETF 專區",
    description:
      "比較 370+ 檔上市櫃股票與債券 ETF，查詢 0050、0056、00878、00919 規模、集保受益人數、定期定額排行、除息預告與存股試算。",
    canonical: "/etf/",
  },
  /** 關聯圖譜 /graph/ */
  graph: {
    title: "產業關聯圖譜",
    description:
      "以同產業、價格連動、籌碼共現與先後連動繪製台股關聯網路，快速找出族群樞紐股、跨產業橋接股與走勢結構相似標的。",
    canonical: "/graph/",
  },
  /** 多因子篩選 /screener/ */
  screener: {
    title: "多因子篩選",
    description:
      "依殖利率、本益比、股價淨值比、月營收年增、毛利率、均線位階、外資投信連買與集保大戶比例篩選台股，支援儲存條件與分享連結。",
    canonical: "/screener/",
  },
  /** 進階研究 /research/ */
  research: {
    title: "進階研究",
    description:
      "並排對照多檔個股 6 維百分位與關聯路徑，追蹤產業關聯漂移、集保 400 張與 1,000 張大戶週變化，並以自訂條件統計歷史淨值走勢。",
    canonical: "/research/",
  },
  /** 自選庫存 /watchlist/ */
  watchlist: {
    title: "自選與庫存",
    description:
      "跨裝置雲端同步自選股分組清單與盤後庫存，追蹤外資投信連買天數、未實現損益與產業配置比例。",
    canonical: "/watchlist/",
  },
  /** 社群論壇 /forum/ */
  forum: {
    title: "台股交流論壇",
    description:
      "分享台股盤後觀察、籌碼流向筆記、ETF 配置心得與選股條件用法。",
    canonical: "/forum/",
  },
  /** 使用教學 /guide/ */
  guide: {
    title: "使用教學",
    description:
      "快速上手 PrismTW 市場總覽、資金流向、ETF 專區、關聯圖譜與常見籌碼、均線指標。",
    canonical: "/guide/",
  },
  /** 關於我們 /about/ */
  about: {
    title: "關於我們",
    description:
      "關於 PrismTW 台股盤後查詢與分析工具、核心功能總覽、更新時間與聯絡信箱。",
    canonical: "/about/",
  },
  /** 隱私權政策 /privacy/ */
  privacy: {
    title: "隱私權政策",
    description:
      "說明 PrismTW 如何處理會員登入資訊、網站偏好設定與第三方廣告 Cookie，保障您的資料與瀏覽隱私。",
    canonical: "/privacy/",
  },
  /** 免責聲明 /disclaimer/ */
  disclaimer: {
    title: "免責聲明",
    description:
      "說明 PrismTW 的平台服務性質、盤後資料使用須知與防詐騙提醒。",
    canonical: "/disclaimer/",
  },
  /** 資料來源 /legal/ */
  legal: {
    title: "資料來源與授權說明",
    description:
      "PrismTW 公開資料來源清單。",
    canonical: "/legal/",
  },
  /** 個人檔案 /profile/ */
  profile: {
    title: "個人檔案設定",
    description: "設定論壇與討論室顯示名稱、頭像與個人簡介。",
    canonical: "/profile/",
    noIndex: true,
  },
} satisfies Record<string, PageSeoConfig>;

/** 產生每頁一致且完整的 Next.js Metadata（含 canonical、og:url、og:image、Twitter） */
export function buildPageMetadata(cfg: PageSeoConfig, isRoot = false): Metadata {
  const fullUrl = `${SITE_INFO.url}${cfg.canonical}`;
  const ogTitle = isRoot ? cfg.title : `${cfg.title}｜${SITE_INFO.name}`;
  return {
    title: isRoot ? { absolute: cfg.title } : cfg.title,
    description: cfg.description,
    alternates: { canonical: cfg.canonical },
    openGraph: {
      type: "website",
      locale: "zh_TW",
      siteName: SITE_INFO.name,
      url: fullUrl,
      title: ogTitle,
      description: cfg.description,
      images: [
        {
          url: `${SITE_INFO.url}${SITE_INFO.ogImage}`,
          width: 1200,
          height: 630,
          alt: `${SITE_INFO.name} 台股盤後數據工作台`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: cfg.description,
      images: [`${SITE_INFO.url}${SITE_INFO.ogImage}`],
    },
    ...(cfg.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

/**
 * ============================================================================
 * 4. 首頁 Landing Page（/）文案
 * ============================================================================
 */
export const LANDING_COPY = {
  /** 首屏副標（供搜尋引擎與螢幕閱讀器理解首頁定位） */
  heroSrSubtitle: "台股盤後大盤、三大法人資金流向、產業關聯圖譜與多因子篩選工具",
  /** 資料載入中字樣 */
  loadingStatus: "同步盤後資料中...",
  /** 往下捲動提示 */
  scrollCue: "往下捲動進入螢幕",
  /** 底部 5 個動畫章節標籤 */
  sceneNav: [
    { id: 0, label: "大盤全貌", targetP: 0.02 },
    { id: 1, label: "法人動向", targetP: 0.28 },
    { id: 2, label: "族群連動", targetP: 0.5 },
    { id: 3, label: "條件篩選", targetP: 0.7 },
    { id: 4, label: "進入工作台", targetP: 0.94 },
  ],
  /** 結尾大標題與按鈕 */
  outroHeading: "現在，換你了",
  outroCta: "找出下一個強勢股",
  /** 首頁底部精簡功能導覽（同時提供搜尋引擎直接索引的純文字入口） */
  directoryTitle: "每交易日自動同步全市場盤後數據",
  directoryItems: [
    {
      href: "/market/",
      title: "市場總覽",
      desc: "加權指數、上市櫃漲跌家數、站上月線比例與情緒指標。",
    },
    {
      href: "/flow/",
      title: "資金流向與籌碼日報",
      desc: "三大法人買賣超排行、產業流向圖與 10 日板塊熱力矩陣。",
    },
    {
      href: "/etf/",
      title: "ETF 專區",
      desc: "370+ 檔上市櫃 ETF 規模、受益人數、定期定額排行與存股試算。",
    },
    {
      href: "/graph/",
      title: "產業關聯圖譜",
      desc: "同產業、價格連動、籌碼共現與先後連動網路，快速查相似股。",
    },
    {
      href: "/screener/",
      title: "多因子篩選器",
      desc: "自訂本益比、殖利率、均線與法人連買條件，支援儲存與分享。",
    },
    {
      href: "/forum/",
      title: "社群論壇",
      desc: "盤後籌碼筆記、ETF 配置心得交流。",
    },
  ],
} as const;

/**
 * ============================================================================
 * 5. 各功能頁面文案（標題、按鈕、空狀態）
 * ============================================================================
 */
export const MARKET_COPY = {
  /** 頁面主標題 */
  pageTitle: "市場總覽",
  taiexLabel: "加權股價指數",
  breadthLabel: "普通股漲跌寬度",
  industriesTitle: "產業資金與寬度明細",
  hubsTitle: "族群樞紐排行",
  openGraphLink: "開啟圖譜",
  fearGreedTitle: "台股情緒指標",
  fearGreedFactorsTitle: "五項組成因子",
  watchlistStripTitle: "自選觀察",
  emptyHubs: "該產業目前無樞紐標的。",
  loadErrorPrefix: "無法載入盤後資料：",
} as const;

export const FLOW_COPY = {
  /** 頁面主標題 */
  pageTitle: "資金流向與籌碼日報",
  replayPlay: "播放回放",
  replayPause: "暫停",
  guideButton: "圖表說明",
  dailyRankSuffix: "前 30 名",
  emptyState: "暫無資金流向資料，請稍後再試。",
} as const;

export const ETF_COPY = {
  /** 頁面主標題 */
  pageTitle: "ETF 專區",
  tabs: {
    browse: "分類排行",
    compare: "三檔對比",
    calc: "存股試算",
  },
  sortLabel: "排序依據：",
  detailBackLink: "返回 ETF 專區",
  detailSummaryTitleSuffix: "盤後摘要",
} as const;

export const GRAPH_COPY = {
  /** 頁面主標題 */
  pageTitle: "產業關聯圖譜",
  prSectionTitle: "全市場百分位",
  /** 右上角 ? 說明彈窗（白話、無工程黑話） */
  helpDialog: {
    title: "關聯圖譜說明",
    edgesLabel: "四種關聯連線建構方式",
    edgesBody: "涵蓋全市場非處置普通股，依以下四種統計維度建立邊線（若多維度同時成立，依權重取主導色）：",
    edgeDetails: [
      {
        key: "ind",
        colorVar: "var(--dim-ind)",
        name: "同產業聚落",
        desc: "同屬相同上市櫃產業分類中，近 60 日報酬連動度最高的前 6 檔同族群個股。",
      },
      {
        key: "corr",
        colorVar: "var(--dim-corr)",
        name: "價格連動",
        desc: "計算兩檔個股近 60 個交易日「同一天」日報酬率的皮爾森相關係數，相關度達門檻即連線，反映盤面同步漲跌。",
      },
      {
        key: "chip",
        colorVar: "var(--dim-chip)",
        name: "籌碼共現",
        desc: "綜合集保 400 張與 1000 張大戶比例、50 張以下散戶比例、融資使用率與成交規模，籌碼結構高度相似即建立連線。",
      },
      {
        key: "ll",
        colorVar: "var(--dim-ll)",
        name: "先後連動（動態流動箭頭）",
        desc: "計算「A 股昨日（t-1）報酬率」與「B 股今日（t）報酬率」在近 60 日的跨日領先相關係數。動態箭頭由領先股流向跟隨股（A → B），代表過去 60 日統計中，A 股收盤變動後隔日 B 股常出現同向波動。",
      },
    ],
    peersLabel: "結構相似標的：",
    peersBody: "將基本面與鄰居網路特徵綜合比對後，列出整體結構最接近的個股。",
    visualLabel: "圓圈與外環：",
    visualBody: "圓圈大小對應成交金額，外環進度條代表網路樞紐位置，非個股評分。",
  },
} as const;

export const SCREENER_COPY = {
  /** 頁面主標題 */
  pageTitle: "多因子篩選器",
  advancedButton: "進階條件",
  volatilityButton: "歷史波動試算",
  shareButton: "分享條件",
  shareCopied: "已複製連結",
  resetButton: "重設",
  presetPlaceholder: "命名儲存條件...",
  saveButton: "儲存",
  searchPlaceholder: "輸入代號或名稱篩選...",
  emptyState: "目前沒有符合條件的標的，請放寬部分參數。",
} as const;

export const RESEARCH_COPY = {
  tabs: {
    compare: "多股對照",
    drift: "關聯漂移",
    tdcc: "集保結構",
    backtest: "條件統計",
  },
  authTitle: "進階研究",
  authDesc: "包含多股對照、關聯漂移、集保大戶週變化與自訂條件歷史統計。登入即可免費使用。",
  tdccTitle: "集保股權分散與週變化",
  driftTitle: "關聯漂移追蹤",
  backtestTitleMulti: "自訂條件歷史統計",
  backtestTitleSingle: "自訂條件統計",
  backtestEmpty: "目前無符合標的，請放寬參數。",
} as const;

export const WATCHLIST_COPY = {
  /** 頁面主標題 */
  pageTitle: "自選追蹤與盤後庫存",
  authTitle: "自選追蹤與盤後庫存",
  authDesc: "登入帳號即可跨裝置雲端同步自選分組、法人連買追蹤與盤後庫存試算，手機與電腦皆即時同步。",
  syncBadgeSynced: "已雲端同步",
  syncBadgeSaving: "同步中...",
  holdingsTableTitle: "持股盤後損益與財務檢核",
  holdingsCheckCol: "財務檢核",
  holdingsEmpty: "尚未建立庫存紀錄，於上方輸入代號、張數與成本即可試算。",
} as const;

export const STOCK_DETAIL_COPY = {
  notFoundHint: "此處收錄上市與上櫃四碼普通股，查詢 ETF 請前往 ETF 專區。",
  backToMarket: "返回市場總覽",
  radarTitle: "6 維百分位",
  radarHelpTitle: "6 維百分位說明",
  radarHelpFooter: "各項指標獨立排名，不加權合計，非個股評分。",
  metricsTitle: "盤後核心指標",
  highlightsTitle: "前 15% 高分位項目",
  highlightsEmpty: "各項百分位位於全市場中段區間（PR 15–85）。",
  microstructureTitle: "異動檢核",
  ssrSummaryTitleSuffix: "盤後摘要",
} as const;

export const FORUM_COPY = {
  /** 頁面主標題 */
  pageTitle: "台股交流論壇",
  newPostButton: "發表文章",
  backToList: "返回文章列表",
  emptyPosts: "目前尚無符合條件的文章。",
} as const;

export const GUIDE_COPY = {
  /** 頁面主標題 */
  pageTitle: "使用教學",
  workflowHeading: "一、收盤後 10 分鐘看盤順序",
  scheduleHeading: "二、資料更新時間",
  scheduleBody:
    "每個交易日於臺灣證券交易所與櫃買中心官方開放資料釋出後自動同步上市櫃收盤價、三大法人、融資融券、ETF 與關聯圖譜（系統於每日 18:30、22:00 與隔日 06:00 自動檢查更新）；集保股權分散表依每週公布時間更新。各頁頂部與底部皆會標註最新基準日。",
  glossaryHeading: "三、常用指標白話解說",
} as const;

export const ABOUT_COPY = {
  /** 頁面主標題 */
  pageTitle: "關於 PrismTW",
  storyHeading: "開發初衷",
  storyP1:
    "PrismTW 是我個人開發以及維護的台股盤後查詢工具。最初是為了方便自己每天收盤後整理上市櫃普通股與 ETF 的盤後行情、族群連動與法人籌碼，後來乾脆整理成網站免費開放給同樣習慣看數據研究市場的人使用。",
  storyP2:
    "此網站目前完全免費，專注把盤後價量、籌碼流向、產業關聯與篩選工具做得乾淨好查，希望能替大家省下每天整理數據的時間，讓盤後做功課變得更單純。",
  modulesHeading: "核心功能",
  contactHeading: "更新時間與聯絡方式",
  contactSchedule: "每個交易日於官方開放資料釋出後自動同步收盤行情、法人籌碼與日 K（系統每日 18:30、22:00、06:00 自動檢查更新）。",
  contactNote: "若發現數據異常、功能建議或其他問題，歡迎來信告知。",
} as const;

export const AUTH_COPY = {
  unlockButton: "登入",
  footerNote: "免費使用",
} as const;

import type { Metadata } from "next";
import { EventsTimelineClient } from "@/components/EventsTimelineClient";

export const metadata: Metadata = {
  title: "市場事件時間軸",
  description:
    "整合台股盤後族群異動、三大法人籌碼大單、TWSE 與 TPEx 官方重大訊息及財經媒體標題索引的即時盤後時間軸。",
};

export default function EventsPage() {
  return <EventsTimelineClient />;
}

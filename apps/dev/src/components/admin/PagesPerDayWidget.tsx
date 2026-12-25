import { aggregate, readRange } from "@focus-reactive/payload-plugin-admin-kit";
import { Columns, WidgetFrame } from "@focus-reactive/payload-plugin-admin-kit/ui";
import type { WidgetServerProps } from "payload";

export const PagesPerDayWidget = async ({ req }: WidgetServerProps) => {
  const range = readRange(req);
  const { total, buckets = [] } = await aggregate(req, {
    collection: "pages",
    date: "createdAt",
    range,
    bucket: "day",
  });
  const title = "Pages created per day";
  return (
    <WidgetFrame
      description={`${total} in the last ${range.days} days`}
      emptyText="No pages created in this period."
      state={total > 0 ? "ready" : "empty"}
      title={title}
    >
      <Columns
        bucket="day"
        locale={req.i18n.language}
        points={buckets.map((bucket) => ({ start: bucket.start, current: bucket.value }))}
        title={title}
      />
    </WidgetFrame>
  );
};

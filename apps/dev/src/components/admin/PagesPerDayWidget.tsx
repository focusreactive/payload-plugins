import { countsByDay } from "@focus-reactive/payload-plugin-admin-kit";
import { CountsOverTime, WidgetFrame } from "@focus-reactive/payload-plugin-admin-kit/ui";
import type { WidgetServerProps } from "payload";

const DAYS = 14;

export const PagesPerDayWidget = async ({ req }: WidgetServerProps) => {
  const data = await countsByDay(req, { collection: "pages", days: DAYS });
  const total = data.reduce((sum, day) => sum + day.count, 0);
  const title = `Pages created, last ${DAYS} days`;
  return (
    <WidgetFrame count={total} empty="No pages created in this period." title={title}>
      {total > 0 ? (
        <CountsOverTime countHeading="Pages" data={data} locale={req.i18n.language} title={title} />
      ) : null}
    </WidgetFrame>
  );
};

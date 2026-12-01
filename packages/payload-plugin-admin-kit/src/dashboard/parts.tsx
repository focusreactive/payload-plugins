import "./parts.css";

import { Link } from "@payloadcms/ui";
import type { PayloadRequest } from "payload";
import type { ReactNode } from "react";

import { WidgetFrame } from "../ui/WidgetFrame.js";
import { formatDateTime, formatRelative, translate } from "./shared.js";

export type Row = { key: string; href: string; title: string; meta?: ReactNode };

export const Rows = ({ rows }: { rows: Row[] }) => (
  <ul className="admin-kit-rows">
    {rows.map((row) => (
      <li className="admin-kit-rows__row" key={row.key}>
        <Link className="admin-kit-rows__title" href={row.href} prefetch={false}>
          {row.title}
        </Link>
        {row.meta ? <span className="admin-kit-rows__meta">{row.meta}</span> : null}
      </li>
    ))}
  </ul>
);

export const When = ({
  req,
  date,
  now,
  text,
}: {
  req: PayloadRequest;
  date: Date;
  now: Date;
  text?: (when: string) => string;
}) => {
  const relative = formatRelative(date, now, req.i18n.language);
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(date, req.i18n.language)}>
      {text ? text(relative) : relative}
    </time>
  );
};

export const failedFrame = (req: PayloadRequest, title: string, error: unknown) => {
  req.payload.logger.error({ err: error, msg: `admin-kit: the "${title}" widget failed` });
  return <WidgetFrame empty={null} error={translate(req)("widgetError")} title={title} />;
};

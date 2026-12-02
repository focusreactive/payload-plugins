import "./charts.css";

import { Link } from "@payloadcms/ui";

import type { RankedModel, RankedRow } from "../../types.js";
import { ChartEmpty } from "./ChartEmpty.js";
import { formatNumber } from "./scale.js";

export type RankedBarsProps = {
  title: string;
  model: RankedModel;
  thumbnails?: boolean;
  locale?: string;
};

const BoxIcon = () => (
  <svg aria-hidden="true" fill="none" height="15" viewBox="0 0 20 20" width="15">
    <path
      d="m3 6 7-3 7 3v8l-7 3-7-3V6Zm0 0 7 3 7-3m-7 3v8"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  </svg>
);

const ChevronIcon = () => (
  <svg aria-hidden="true" className="admin-kit-ranked__chevron" fill="none" viewBox="0 0 16 16">
    <path d="m6 4 4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
  </svg>
);

export const RankedBars = ({
  title,
  model,
  thumbnails = false,
  locale = "en",
}: RankedBarsProps) => {
  const max = Math.max(0, ...model.rows.map((row) => row.value));
  if (max === 0) {
    return <ChartEmpty />;
  }

  const content = (row: RankedRow) => (
    <>
      {thumbnails ? (
        row.image ? (
          // oxlint-disable-next-line next/no-img-element -- a 48px admin thumbnail, next/image adds nothing
          <img
            alt={row.image.alt}
            className="admin-kit-ranked__thumb"
            loading="lazy"
            src={row.image.src}
          />
        ) : (
          <span className="admin-kit-ranked__glyph">
            <BoxIcon />
          </span>
        )
      ) : null}
      <span className="admin-kit-ranked__main">
        <span className="admin-kit-ranked__name">{row.label}</span>
        <span aria-hidden="true" className="admin-kit-ranked__track">
          <i
            className="admin-kit-ranked__fill"
            style={{ width: `${Math.round((100 * row.value) / max)}%` }}
          />
        </span>
      </span>
      <span className="admin-kit-ranked__value">{formatNumber(row.value, locale)}</span>
    </>
  );

  return (
    <ol aria-label={title} className="admin-kit-chart admin-kit-ranked">
      {model.rows.map((row) => (
        <li key={row.key}>
          {row.href ? (
            <Link className="admin-kit-ranked__row" href={row.href} prefetch={false}>
              {content(row)}
              <ChevronIcon />
            </Link>
          ) : (
            <div className="admin-kit-ranked__row">{content(row)}</div>
          )}
        </li>
      ))}
    </ol>
  );
};

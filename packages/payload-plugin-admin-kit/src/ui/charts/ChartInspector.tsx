"use client";

import "./charts.css";

import { Fragment, type ReactNode, useRef, useState } from "react";

export type InspectPoint = {
  x: number;
  width: number;
  title: string;
  lines: { key: string; label: ReactNode; value: string }[];
};

export const nextIndex = (key: string, index: number, length: number): number | undefined => {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return Math.min(index + 1, length - 1);
    case "ArrowLeft":
    case "ArrowDown":
      return Math.max(index - 1, 0);
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return undefined;
  }
};

export const ChartInspector = ({ points }: { points: InspectPoint[] }) => {
  const [active, setActive] = useState<number>();
  const [focusable, setFocusable] = useState(0);
  const hits = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = active === undefined ? undefined : points[active];

  return (
    <div className="admin-kit-inspector" onPointerLeave={() => setActive(undefined)}>
      {points.map((point, index) => {
        const left = Math.max(0, point.x - point.width / 2);
        return (
          <button
            className="admin-kit-inspector__hit"
            data-active={index === active ? "" : undefined}
            key={point.title}
            onBlur={() => setActive(undefined)}
            onFocus={() => {
              setActive(index);
              setFocusable(index);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setActive(undefined);
                return;
              }
              const next = nextIndex(event.key, index, points.length);
              if (next !== undefined) {
                event.preventDefault();
                hits.current[next]?.focus();
              }
            }}
            onPointerEnter={() => setActive(index)}
            ref={(element) => {
              hits.current[index] = element;
            }}
            style={{
              left: `${left}%`,
              width: `${Math.min(100, point.x + point.width / 2) - left}%`,
            }}
            tabIndex={index === focusable ? 0 : -1}
            type="button"
          >
            <span className="admin-kit-chart__sr">
              {point.title}
              {point.lines.map((line) => (
                <Fragment key={line.key}>
                  , {line.label} {line.value}
                </Fragment>
              ))}
            </span>
          </button>
        );
      })}
      {shown ? (
        <div
          aria-hidden="true"
          className="admin-kit-inspector__tip"
          style={{ left: `clamp(72px, ${shown.x}%, calc(100% - 72px))` }}
        >
          <strong>{shown.title}</strong>
          {shown.lines.map((line) => (
            <span key={line.key}>
              {line.label} · {line.value}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
};

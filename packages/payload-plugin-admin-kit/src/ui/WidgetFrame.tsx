import "./WidgetFrame.css";

import { Link, Pill } from "@payloadcms/ui";
import type { ReactNode } from "react";

export type WidgetFrameProps = {
  title: ReactNode;
  count?: number | string;
  viewAll?: { href: string; label: ReactNode };
  empty: ReactNode;
  error?: string;
  children?: ReactNode;
};

const isEmpty = (children: ReactNode) =>
  children === null || children === undefined || children === false;

export const WidgetFrame = ({
  title,
  count,
  viewAll,
  empty,
  error,
  children,
}: WidgetFrameProps) => {
  let body: ReactNode = children;
  if (error) {
    body = <p className="admin-kit-widget__error">{error}</p>;
  } else if (isEmpty(children)) {
    body = <div className="admin-kit-widget__empty">{empty}</div>;
  }
  return (
    <section className="admin-kit-widget">
      <header className="admin-kit-widget__header">
        <h2 className="admin-kit-widget__title">
          {title}
          {count === undefined || error ? null : (
            <Pill className="admin-kit-widget__count" pillStyle="light-gray" size="small">
              {count}
            </Pill>
          )}
        </h2>
        {viewAll && !error ? (
          <Link className="admin-kit-widget__all" href={viewAll.href} prefetch={false}>
            {viewAll.label}
          </Link>
        ) : null}
      </header>
      {body}
    </section>
  );
};

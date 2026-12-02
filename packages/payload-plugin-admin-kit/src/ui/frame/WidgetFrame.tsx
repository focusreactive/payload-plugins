"use client";

import "./WidgetFrame.css";

import { Button, Link } from "@payloadcms/ui";
import { useRouter } from "next/navigation.js";
import type { ReactNode } from "react";

import type { FrameState } from "../../types.js";
import { useKitText } from "../KitText.js";

export type FrameLink = { href: string; label: ReactNode };

export type WidgetFrameProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: FrameLink;
  aside?: ReactNode;
  state?: FrameState;
  emptyText?: ReactNode;
  emptyAction?: FrameLink;
  noAccess?: string;
  error?: { message?: string; href?: string };
  tone?: "default" | "feature";
  skeleton?: "metric" | "chart" | "list";
  children?: ReactNode;
};

const SKELETON_LINES = { metric: 2, chart: 1, list: 3 } as const;

const ArrowIcon = () => (
  <svg aria-hidden="true" fill="none" height="13" viewBox="0 0 16 16" width="13">
    <path d="M3 8h10m-4-4 4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
  </svg>
);

const LockIcon = () => (
  <svg aria-hidden="true" className="admin-kit-frame__icon" fill="none" viewBox="0 0 20 20">
    <rect height="8" rx="2" stroke="currentColor" strokeWidth="1.5" width="12" x="4" y="9" />
    <path d="M7 9V6.5a3 3 0 0 1 6 0V9" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const FrameAnchor = ({ link, className }: { link: FrameLink; className: string }) => (
  <Link className={className} href={link.href} prefetch={false}>
    {link.label}
    <ArrowIcon />
  </Link>
);

const Retry = () => {
  const router = useRouter();
  const text = useKitText();
  return (
    <Button buttonStyle="secondary" margin={false} onClick={() => router.refresh()} size="small">
      {text("frameRetry")}
    </Button>
  );
};

export const WidgetFrame = ({
  title,
  description,
  action,
  aside,
  state = "ready",
  emptyText,
  emptyAction,
  noAccess,
  error,
  tone = "default",
  skeleton = "list",
  children,
}: WidgetFrameProps) => {
  const text = useKitText();

  let body: ReactNode = children;
  if (state === "loading") {
    body = (
      <div
        aria-label={text("frameLoading")}
        className={`admin-kit-frame__skeleton admin-kit-frame__skeleton--${skeleton}`}
        role="status"
      >
        {Array.from({ length: SKELETON_LINES[skeleton] }, (_, index) => (
          <span key={index} />
        ))}
      </div>
    );
  } else if (state === "empty") {
    body = (
      <div className="admin-kit-frame__state">
        <p>{emptyText ?? text("frameEmpty")}</p>
        {emptyAction ? (
          <FrameAnchor className="admin-kit-frame__action" link={emptyAction} />
        ) : null}
      </div>
    );
  } else if (state === "no-access") {
    body = (
      <div className="admin-kit-frame__state">
        <LockIcon />
        <p>{text("frameNoAccess", { label: noAccess ?? "" })}</p>
      </div>
    );
  } else if (state === "error") {
    body = (
      <div className="admin-kit-frame__state" role="alert">
        <p>{error?.message ?? text("frameError")}</p>
        <div className="admin-kit-frame__controls">
          <Retry />
          {error?.href ? (
            <FrameAnchor
              className="admin-kit-frame__action"
              link={{ href: error.href, label: text("frameOpenList") }}
            />
          ) : null}
        </div>
      </div>
    );
  }

  const showAction = action && (state === "ready" || state === "empty" || state === "loading");
  return (
    <section
      aria-busy={state === "loading" ? true : undefined}
      className="admin-kit-frame"
      data-state={state}
      data-tone={tone}
    >
      <header className="admin-kit-frame__head">
        <div className="admin-kit-frame__heading">
          <h2 className="admin-kit-frame__title">{title}</h2>
          {description ? <p className="admin-kit-frame__description">{description}</p> : null}
        </div>
        {state === "ready" ? aside : null}
        {showAction ? <FrameAnchor className="admin-kit-frame__action" link={action} /> : null}
      </header>
      <div className="admin-kit-frame__body">{body}</div>
    </section>
  );
};

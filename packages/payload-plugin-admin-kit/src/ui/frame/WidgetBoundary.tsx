"use client";

import { Component, type ReactNode, Suspense } from "react";

import { WidgetFrame, type WidgetFrameProps } from "./WidgetFrame";

export type BoundaryFrame = Omit<WidgetFrameProps, "state" | "children" | "noAccess" | "error">;

type BackstopProps = { fallback: ReactNode; children: ReactNode };

class Backstop extends Component<BackstopProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidUpdate(previous: BackstopProps, { failed }: { failed: boolean }) {
    if (failed && this.state.failed && previous.children !== this.props.children) {
      this.setState({ failed: false });
    }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export const WidgetBoundary = ({
  frame,
  fallback,
  children,
}: {
  frame: BoundaryFrame;
  fallback?: ReactNode;
  children: ReactNode;
}) => (
  <Backstop fallback={<WidgetFrame {...frame} state="error" />}>
    <Suspense fallback={fallback ?? <WidgetFrame {...frame} state="loading" />}>
      {children}
    </Suspense>
  </Backstop>
);

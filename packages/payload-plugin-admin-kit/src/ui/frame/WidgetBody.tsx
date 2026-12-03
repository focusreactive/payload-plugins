"use client";

import { Component, type ReactNode, Suspense, use } from "react";

import type { WidgetState } from "../../types.js";
import { WidgetFrame, type WidgetFrameProps } from "./WidgetFrame.js";

type FrameProps = Omit<WidgetFrameProps, "state" | "children" | "noAccess" | "error">;

export type WidgetBodyProps<M> = FrameProps & {
  data: Promise<WidgetState<M>>;
  render: (model: M) => ReactNode;
};

// use() suspends again on a new promise, so each loader promise maps to one guarded copy.
const settled = new WeakMap<Promise<unknown>, Promise<WidgetState<unknown>>>();

const fallBack = async <M,>(data: Promise<WidgetState<M>>): Promise<WidgetState<M>> => {
  try {
    return await data;
  } catch {
    return { state: "error" };
  }
};

const settle = <M,>(data: Promise<WidgetState<M>>): Promise<WidgetState<M>> => {
  let safe = settled.get(data);
  if (!safe) {
    safe = fallBack(data);
    settled.set(data, safe);
  }
  // The entry was stored for this same data promise, so its model is M.
  return safe as Promise<WidgetState<M>>;
};

class Backstop extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const Resolved = <M,>({
  data,
  render,
  frame,
}: {
  data: Promise<WidgetState<M>>;
  render: (model: M) => ReactNode;
  frame: FrameProps;
}) => {
  const result = use(settle(data));
  switch (result.state) {
    case "ready":
      return (
        <WidgetFrame {...frame} state="ready">
          {render(result.model)}
        </WidgetFrame>
      );
    case "no-access":
      return <WidgetFrame {...frame} noAccess={result.label} state="no-access" />;
    case "error":
      return <WidgetFrame {...frame} error={result} state="error" />;
    default:
      return <WidgetFrame {...frame} state="empty" />;
  }
};

export const WidgetBody = <M,>({ data, render, ...frame }: WidgetBodyProps<M>) => (
  <Backstop fallback={<WidgetFrame {...frame} state="error" />}>
    <Suspense fallback={<WidgetFrame {...frame} state="loading" />}>
      <Resolved data={data} frame={frame} render={render} />
    </Suspense>
  </Backstop>
);

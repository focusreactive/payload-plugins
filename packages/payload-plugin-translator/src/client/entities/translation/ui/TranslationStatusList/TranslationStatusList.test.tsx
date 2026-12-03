// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TranslationStatusRow } from "../../model/statusRows.js";

import { TranslationStatusList } from "./TranslationStatusList.js";

vi.mock("@payloadcms/ui", () => ({ toast: { error: vi.fn() } }));

const JOB_ACTIONS = ["Retry", "Run now", "Cancel"];

const row = (
  state: "failed" | "running" | "pending",
  targetLocale: string,
  canManage: boolean
): TranslationStatusRow => ({ targetLocale, sourceLocale: "en", state, jobId: "job-1", canManage });

const show = (canManage: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TranslationStatusList
        rows={[
          row("failed", "de", canManage),
          row("running", "fr", canManage),
          row("pending", "it", canManage),
        ]}
        collection="posts"
        id="1"
      />
    </QueryClientProvider>
  );

const offered = () =>
  JOB_ACTIONS.filter((name) => screen.queryAllByRole("button", { name }).length > 0);

afterEach(cleanup);

describe("the job actions on a document's translation status", () => {
  it("are not offered on a job the user may not run or cancel", () => {
    show(false);
    expect(offered()).toEqual([]);
  });

  it("are offered on a job the user may run and cancel", () => {
    show(true);
    expect(offered()).toEqual(JOB_ACTIONS);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import { isEditingTheDraft } from "@/dal/isEditingTheDraft";

const preview = vi.hoisted(() => ({
  auth: vi.fn(async (): Promise<{ user: object | null }> => ({ user: null })),
  isDraftMode: true,
}));

vi.mock("next/headers", () => ({
  draftMode: async () => ({ isEnabled: preview.isDraftMode }),
  headers: async () => new Headers(),
}));

vi.mock("@/dal/payload-client", () => ({
  getPayloadClient: async () => ({ auth: preview.auth }),
}));

describe("isEditingTheDraft", () => {
  beforeEach(() => {
    preview.isDraftMode = true;
    preview.auth.mockClear();
    preview.auth.mockResolvedValue({ user: null });
  });

  it("is false outside draft mode, without asking who is signed in", async () => {
    preview.isDraftMode = false;

    expect(await isEditingTheDraft()).toBe(false);
    expect(preview.auth).not.toHaveBeenCalled();
  });

  it("is false for a draft read without a signed-in user", async () => {
    expect(await isEditingTheDraft()).toBe(false);
  });

  it("is true for a draft read by a signed-in editor", async () => {
    preview.auth.mockResolvedValue({ user: { id: 1 } });

    expect(await isEditingTheDraft()).toBe(true);
  });
});

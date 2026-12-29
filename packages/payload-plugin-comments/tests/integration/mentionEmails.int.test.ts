import { expect, it, vi } from "vitest";
import { boot, call, tenantFixture } from "../support/fixture";
import { seedTenants } from "../support/seed";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

it("keeps an unread mention without sending mail even when email is configured", async () => {
  vi.stubEnv("RESEND_API_KEY", "test-key-not-real");
  vi.stubEnv("RESEND_FROM_EMAIL", "comments@test.local");
  const booted = await boot(tenantFixture({ mentionEmails: false }));
  try {
    const { headers, staff, pages } = await seedTenants(booted);
    const target = { collectionSlug: "pages", documentId: pages.a };
    const response = await call(
      booted,
      "/create",
      {
        ...target,
        fieldPath: "title",
        text: `@(${staff.viewer.id}) Check this`,
        mentionEmails: true,
      },
      headers.editor
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      mentions: [{ userIdSnapshot: staff.viewer.id }],
    });
    const unread = await call(booted, "/unread-mentions-count", target, headers.viewer);
    expect(await unread.json()).toEqual({ count: 1 });
    expect(send).not.toHaveBeenCalled();
  } finally {
    await booted.cleanup();
    vi.unstubAllEnvs();
  }
});

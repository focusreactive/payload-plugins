import type { Access, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { signPreviewGrant } from "../../src/server/previewGrant";
import { VE_UNSAVED_RICH_TEXT_PATH } from "../../src/shared/protocol";
import { documentAddressOf } from "../../src/shared/veDocument";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { page, seedPages } from "../support/richTextPages";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

describe("the user a preview grant reads as", () => {
  let payload: Payload;
  let teamOfReader: unknown = null;

  const rememberTheTeam: Access = ({ req }) => {
    teamOfReader = req.user?.team;
    return true;
  };

  beforeAll(async () => {
    payload = await startRealPayload({
      canRead: rememberTheTeam,
      name: "preview-grant-user-depth",
      plugin: { instantPreview: true },
      userDepth: 1,
    });
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  it("is loaded with the depth of its collection, as Payload loads the user of a session", async () => {
    const pages = await seedPages(payload);
    const team = await payload.create({ collection: "authors", data: { name: "Editors" } });
    const { user } = await payload.auth({ headers: await signIn(payload, EDITOR) });
    await payload.update({ collection: "users", data: { team: team.id }, id: user!.id });
    const grant = signPreviewGrant(
      {
        document: documentAddressOf(page(pages.landing)),
        expiresAt: Date.now() + 60_000,
        sid: (user as { _sid?: string })._sid,
        userCollection: "users",
        userId: user!.id,
      },
      payload.secret
    );
    const endpoint = payload.config.endpoints.find(
      (candidate) => candidate.path === VE_UNSAVED_RICH_TEXT_PATH
    );
    const headers = new Headers({ "Content-Type": "application/json" });
    const req = await createLocalReq({ req: { headers } as Partial<PayloadRequest> }, payload);
    withBody(
      req,
      JSON.stringify({ grant, request: { field: { ...page(pages.landing), key: "body" } } })
    );

    const response = (await endpoint!.handler(req)) as Response;

    expect(((await response.json()) as { value: unknown }).value).not.toBeNull();
    expect(teamOfReader).toMatchObject({ id: team.id });
  });
});

import { describe, expect, it } from "vitest";

import { panelPrincipal } from "../panelPrincipal.js";
import { USER, collaboratorsWith, newRequestScope, payloadWith } from "./panelDoubles.js";

const panel = () => ({ headers: new Headers({ cookie: "a=b" }), payload: payloadWith() });

describe("the panel principal", () => {
  it("runs the strategies once for one request however many gates ask, without a permission pass", async () => {
    const { collaborators, authenticate } = collaboratorsWith();
    const target = panel();

    await Promise.all(Array.from({ length: 21 }, () => panelPrincipal(target, collaborators)));

    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(authenticate).toHaveBeenCalledWith({
      headers: target.headers,
      payload: target.payload,
      canSetHeaders: false,
    });
    expect(target.payload.auth).not.toHaveBeenCalled();
  });

  it("keeps the principal, not a request", async () => {
    const { collaborators, buildRequest } = collaboratorsWith();

    expect(await panelPrincipal(panel(), collaborators)).toBe(USER);
    expect(buildRequest).not.toHaveBeenCalled();
  });

  it("makes two calls for two request scopes", async () => {
    const first = collaboratorsWith({ scope: newRequestScope() });
    const second = { ...first.collaborators, scope: newRequestScope() };

    await panelPrincipal(panel(), first.collaborators);
    await panelPrincipal(panel(), second);

    expect(first.authenticate).toHaveBeenCalledTimes(2);
  });

  it("answers null when no one is signed in", async () => {
    const { collaborators } = collaboratorsWith({ user: null });

    expect(await panelPrincipal(panel(), collaborators)).toBeNull();
  });
});

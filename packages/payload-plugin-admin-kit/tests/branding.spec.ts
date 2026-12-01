import type { I18nClient } from "@payloadcms/translations";
import type { Config } from "payload";
import { isValidElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { applyBranding } from "../src/branding/config.js";
import { LoginBrand } from "../src/branding/LoginBrand.js";

const RSC = "@focus-reactive/payload-plugin-admin-kit/rsc";

const host = (): Config =>
  ({
    secret: "x",
    collections: [],
    admin: {
      meta: { titleSuffix: "- Host", description: "Host admin" },
      components: {
        graphics: { Logo: "./host#Logo" },
        beforeLogin: ["./host#Notice"],
        afterLogin: ["./host#SsoButtons"],
        providers: ["./host#Provider"],
      },
    },
  }) as unknown as Config;

describe("applyBranding", () => {
  it("leaves the config as it is without a branding option", () => {
    const config = host();
    expect(applyBranding(config, {})).toBe(config);
  });

  it("sets every branding key from one option", () => {
    const result = applyBranding(host(), {
      branding: {
        titleSuffix: "– Brewline",
        favicon: "/brand/favicon.svg",
        logo: { src: "/brand/logo.svg", alt: "Brewline" },
        icon: { src: "/brand/icon.svg", alt: "Brewline" },
        login: { image: { src: "/brand/login.jpg", alt: "Roastery" }, tagline: "Roasted daily" },
        accent: "#1a56db",
      },
    });
    const admin = result.admin ?? {};
    const components = admin.components ?? {};

    expect(admin.meta?.titleSuffix).toBe("– Brewline");
    expect(admin.meta?.icons).toEqual([{ rel: "icon", url: "/brand/favicon.svg" }]);
    expect(admin.meta?.description).toBe("Host admin");
    expect(components.graphics?.Logo).toEqual({
      path: `${RSC}#BrandImage`,
      serverProps: { src: "/brand/logo.svg", alt: "Brewline", variant: "logo" },
    });
    expect(components.graphics?.Icon).toEqual({
      path: `${RSC}#BrandImage`,
      serverProps: { src: "/brand/icon.svg", alt: "Brewline", variant: "icon" },
    });
    expect(components.beforeLogin).toEqual([
      "./host#Notice",
      {
        path: `${RSC}#LoginBrand`,
        serverProps: {
          image: { src: "/brand/login.jpg", alt: "Roastery" },
          tagline: "Roasted daily",
        },
      },
    ]);
    expect(components.afterLogin).toEqual(["./host#SsoButtons"]);
    expect(components.providers).toHaveLength(2);
    expect(components.providers?.[0]).toBe("./host#Provider");
    expect(components.providers?.[1]).toMatchObject({
      path: `${RSC}#AccentStyle`,
      serverProps: {
        light: { accent: "#1a56db", fg: "#ffffff" },
        dark: { accent: "#1a56db", fg: "#ffffff" },
      },
    });
  });

  it("keeps the host's keys for every branding key left unset", () => {
    const config = host();
    const result = applyBranding(config, { branding: { titleSuffix: "– Brewline" } });
    const components = result.admin?.components ?? {};

    expect(result.admin?.meta).toEqual({ titleSuffix: "– Brewline", description: "Host admin" });
    expect(components).toEqual(config.admin?.components);
    expect(components.graphics).toBe(config.admin?.components?.graphics);
  });

  it("adds no login banner for a login option with neither image nor tagline", () => {
    const result = applyBranding(host(), { branding: { login: {} } });
    expect(result.admin?.components?.beforeLogin).toEqual(["./host#Notice"]);
  });

  it("works on a config with no admin key", () => {
    const result = applyBranding({ secret: "x" } as Config, {
      branding: { logo: { src: "/l.svg", alt: "L" }, login: { tagline: "Hi" } },
    });
    expect(result.admin?.meta).toBeUndefined();
    expect(result.admin?.components?.beforeLogin).toHaveLength(1);
    expect(result.admin?.components?.graphics?.Logo).toBeDefined();
  });

  it("throws at config time on an accent that is not #rrggbb", () => {
    expect(() => applyBranding(host(), { branding: { accent: "tomato" } })).toThrow(/#rrggbb/u);
  });
});

describe("LoginBrand", () => {
  const i18n = { language: "de", fallbackLanguage: "en" } as unknown as I18nClient;

  it("renders the image and the tagline in the viewer's language", () => {
    const element = LoginBrand({
      i18n,
      image: { src: "/brand/login.jpg", alt: "Roastery" },
      tagline: { en: "Roasted daily", de: "Täglich geröstet" },
    }) as ReactElement<{ className: string; children: ReactElement<Record<string, unknown>>[] }>;

    expect(element.props.className).toBe("admin-kit-login");
    const [image, tagline] = element.props.children;
    expect(image?.props).toMatchObject({ src: "/brand/login.jpg", alt: "Roastery" });
    expect(tagline?.props.children).toBe("Täglich geröstet");
  });

  it("renders nothing without an image or a tagline", () => {
    expect(LoginBrand({ i18n })).toBeNull();
    expect(isValidElement(LoginBrand({ i18n, tagline: "Hi" }))).toBe(true);
  });
});

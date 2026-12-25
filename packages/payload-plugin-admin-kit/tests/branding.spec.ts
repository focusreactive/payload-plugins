import type { I18nClient } from "@payloadcms/translations";
import type { Config } from "payload";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BrandImage } from "../src/branding/BrandImage";
import { applyBranding } from "../src/branding/config";
import { LoginBrand } from "../src/branding/LoginBrand";
import { parseTokens, tokensCss } from "../src/branding/tokens";
import { brewlineTokens } from "./brewline-tokens";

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
        tokens: brewlineTokens(),
        fonts: { display: "Newsreader, serif" },
        radius: { s: 8, m: 12, l: 18 },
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
    expect(components.providers?.[1]).toEqual({
      path: `${RSC}#TokensStyle`,
      serverProps: {
        css: tokensCss({
          tokens: parseTokens(brewlineTokens()),
          fonts: { display: "Newsreader, serif" },
          radius: { s: 8, m: 12, l: 18 },
        }),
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

  it("turns Payload's link-preview image off with the icon, unless the project chose one", () => {
    const icon = { src: "/brand/icon.svg", alt: "Client" };
    const chosen = { admin: { meta: { defaultOGImageType: "static" } } } as unknown as Config;

    expect(applyBranding({} as Config, { branding: { icon } }).admin?.meta).toEqual({
      defaultOGImageType: "off",
    });
    expect(applyBranding(chosen, { branding: { icon } }).admin?.meta).toEqual({
      defaultOGImageType: "static",
    });
  });

  it("adds the tokens provider once when the plugin runs twice", () => {
    const options = { branding: { tokens: brewlineTokens() } };
    const twice = applyBranding(applyBranding(host(), options), options);
    const providers = twice.admin?.components?.providers ?? [];
    expect(providers).toHaveLength(2);
    expect(providers[0]).toBe("./host#Provider");
    expect(providers[1]).toMatchObject({ path: `${RSC}#TokensStyle` });
  });

  it("adds the provider for fonts or radii alone", () => {
    const result = applyBranding(host(), { branding: { radius: { s: 4, m: 6, l: 10 } } });
    expect(result.admin?.components?.providers?.[1]).toEqual({
      path: `${RSC}#TokensStyle`,
      serverProps: { css: tokensCss({ radius: { s: 4, m: 6, l: 10 } }) },
    });
  });

  it("throws at config time on a bad token, font or radius, naming the option", () => {
    const tokens = brewlineTokens();
    tokens.dark.accent = "tomato";
    expect(() => applyBranding(host(), { branding: { tokens } })).toThrow(
      "branding.tokens.dark.accent"
    );
    expect(() => applyBranding(host(), { branding: { fonts: { body: "x;}" } } })).toThrow(
      "branding.fonts.body"
    );
    expect(() => applyBranding(host(), { branding: { radius: { s: 4, m: 6, l: 99 } } })).toThrow(
      "branding.radius.l"
    );
  });
});

describe("BrandImage", () => {
  const markup = (graphic: { src: string; srcDark?: string }) =>
    renderToStaticMarkup(BrandImage({ ...graphic, alt: "Brewline", variant: "logo" }));

  it("renders one image without a dark version", () => {
    expect(markup({ src: "/logo.svg" })).not.toContain("data-theme-only");
  });

  it("renders an image for each theme when there is a dark version", () => {
    const html = markup({ src: "/logo.svg", srcDark: "/logo-dark.svg" });
    expect(html).toMatch(/data-theme-only="light" src="\/logo.svg"/u);
    expect(html).toMatch(/data-theme-only="dark" src="\/logo-dark.svg"/u);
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

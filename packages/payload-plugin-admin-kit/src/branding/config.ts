import type { Config, CustomComponent } from "payload";

import { RSC } from "../constants.js";
import type { AdminKitOptions, BrandingOptions } from "../types.js";
import { accentColors, parseAccent } from "./accent.js";

type Provider = NonNullable<
  NonNullable<NonNullable<Config["admin"]>["components"]>["providers"]
>[number];

const BRAND_IMAGE = `${RSC}#BrandImage`;

export type ReplacedGraphic = { name: "Logo" | "Icon"; option: "logo" | "icon"; path: string };

export const replacedGraphics = (config: Config, options: AdminKitOptions): ReplacedGraphic[] => {
  const graphics = config.admin?.components?.graphics;
  return (
    [
      { name: "Logo", option: "logo" },
      { name: "Icon", option: "icon" },
    ] as const
  ).flatMap(({ name, option }) => {
    const current = graphics?.[name];
    const path = typeof current === "object" ? current.path : current;
    return options.branding?.[option] && path && path !== BRAND_IMAGE
      ? [{ name, option, path }]
      : [];
  });
};

const brandImage = (image: { src: string; alt: string }, variant: "logo" | "icon") => ({
  path: BRAND_IMAGE,
  serverProps: { src: image.src, alt: image.alt, variant },
});

const loginBrand = (login: NonNullable<BrandingOptions["login"]>): CustomComponent | undefined =>
  login.image || login.tagline
    ? ({
        path: `${RSC}#LoginBrand`,
        serverProps: {
          ...(login.image ? { image: { src: login.image.src, alt: login.image.alt } } : {}),
          ...(login.tagline ? { tagline: login.tagline } : {}),
        },
      } as CustomComponent)
    : undefined;

const accentStyle = (accent: NonNullable<BrandingOptions["accent"]>): Provider => {
  const { light, dark } = parseAccent(accent);
  return {
    path: `${RSC}#AccentStyle`,
    serverProps: { light: accentColors(light), dark: accentColors(dark) },
  } as Provider;
};

export const applyBranding = (config: Config, options: AdminKitOptions): Config => {
  const branding = options.branding;
  if (!branding) {
    return config;
  }

  const admin = config.admin ?? {};
  const components = admin.components ?? {};

  const meta = {
    ...(branding.titleSuffix ? { titleSuffix: branding.titleSuffix } : {}),
    ...(branding.favicon ? { icons: [{ rel: "icon", url: branding.favicon }] } : {}),
  };
  const graphics = {
    ...(branding.logo ? { Logo: brandImage(branding.logo, "logo") } : {}),
    ...(branding.icon ? { Icon: brandImage(branding.icon, "icon") } : {}),
  };
  const login = branding.login ? loginBrand(branding.login) : undefined;
  const accent = branding.accent ? accentStyle(branding.accent) : undefined;

  return {
    ...config,
    admin: {
      ...admin,
      ...(Object.keys(meta).length > 0 ? { meta: { ...admin.meta, ...meta } } : {}),
      components: {
        ...components,
        ...(Object.keys(graphics).length > 0
          ? { graphics: { ...components.graphics, ...graphics } }
          : {}),
        ...(login ? { beforeLogin: [...(components.beforeLogin ?? []), login] } : {}),
        ...(accent ? { providers: [...(components.providers ?? []), accent] } : {}),
      },
    },
  };
};

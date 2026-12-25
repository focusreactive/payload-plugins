import type { Config, CustomComponent } from "payload";

import { RSC } from "../constants";
import type { AdminKitOptions, BrandGraphic, BrandingOptions } from "../types";
import { parseFonts, parseRadius, parseTokens, tokensCss } from "./tokens";

type Provider = NonNullable<
  NonNullable<NonNullable<Config["admin"]>["components"]>["providers"]
>[number];

const BRAND_IMAGE = `${RSC}#BrandImage`;
const TOKENS_STYLE = `${RSC}#TokensStyle`;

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

const brandImage = ({ src, srcDark, alt }: BrandGraphic, variant: "logo" | "icon") => ({
  path: BRAND_IMAGE,
  serverProps: { src, alt, variant, ...(srcDark ? { srcDark } : {}) },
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

const tokensStyle = ({ tokens, fonts, radius }: BrandingOptions): Provider | undefined =>
  tokens || fonts || radius
    ? ({
        path: TOKENS_STYLE,
        serverProps: {
          css: tokensCss({
            ...(tokens ? { tokens: parseTokens(tokens) } : {}),
            ...(fonts ? { fonts: parseFonts(fonts) } : {}),
            ...(radius ? { radius: parseRadius(radius) } : {}),
          }),
        },
      } as Provider)
    : undefined;

const isTokensStyle = (provider: Provider): boolean =>
  (typeof provider === "object" && provider ? provider.path : provider) === TOKENS_STYLE;

export const applyBranding = (config: Config, options: AdminKitOptions): Config => {
  const branding = options.branding;
  if (!branding) {
    return config;
  }

  const admin = config.admin ?? {};
  const components = admin.components ?? {};

  // Payload's preview image renders graphics.Icon outside the admin, where BrandImage fails it with a 500.
  const ownImage = admin.meta?.defaultOGImageType;
  const meta = {
    ...(branding.titleSuffix ? { titleSuffix: branding.titleSuffix } : {}),
    ...(branding.favicon ? { icons: [{ rel: "icon", url: branding.favicon }] } : {}),
    ...(branding.icon && !ownImage ? { defaultOGImageType: "off" as const } : {}),
  };
  const graphics = {
    ...(branding.logo ? { Logo: brandImage(branding.logo, "logo") } : {}),
    ...(branding.icon ? { Icon: brandImage(branding.icon, "icon") } : {}),
  };
  const login = branding.login ? loginBrand(branding.login) : undefined;
  const style = tokensStyle(branding);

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
        ...(style
          ? {
              providers: [
                ...(components.providers ?? []).filter((provider) => !isTokensStyle(provider)),
                style,
              ],
            }
          : {}),
      },
    },
  };
};

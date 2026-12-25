import "./LoginBrand.css";

import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { StaticLabel } from "payload";

export type LoginBrandProps = {
  i18n: I18nClient;
  image?: { src: string; alt: string };
  tagline?: StaticLabel;
};

export const LoginBrand = ({ i18n, image, tagline }: LoginBrandProps) => {
  const text = tagline ? getTranslation(tagline, i18n) : undefined;
  if (!(image || text)) {
    return null;
  }
  return (
    <div className="admin-kit-login">
      {image ? <img alt={image.alt} className="admin-kit-login__image" src={image.src} /> : null}
      {text ? <p className="admin-kit-login__tagline">{text}</p> : null}
    </div>
  );
};

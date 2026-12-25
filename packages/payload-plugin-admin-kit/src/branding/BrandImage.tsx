import "./BrandImage.css";

import type { BrandGraphic } from "../types";

export type BrandImageProps = BrandGraphic & { variant: "logo" | "icon" };

export const BrandImage = ({ src, srcDark, alt, variant }: BrandImageProps) => {
  const className = `admin-kit-brand-image admin-kit-brand-image--${variant}`;
  if (!srcDark) {
    return <img alt={alt} className={className} src={src} />;
  }
  return (
    <>
      <img alt={alt} className={className} data-theme-only="light" src={src} />
      <img alt={alt} className={className} data-theme-only="dark" src={srcDark} />
    </>
  );
};

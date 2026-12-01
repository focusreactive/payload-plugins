import "./BrandImage.css";

export type BrandImageProps = { src: string; alt: string; variant: "logo" | "icon" };

export const BrandImage = ({ src, alt, variant }: BrandImageProps) => (
  <img alt={alt} className={`admin-kit-brand-image admin-kit-brand-image--${variant}`} src={src} />
);

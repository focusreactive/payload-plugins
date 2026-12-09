import {
  visualEditingImage,
  withVisualEditingPath,
} from "@focus-reactive/payload-plugin-visual-editing/client";

import { ImageAspectRatio } from "@/components/media/types";
import type { ImageOverrides, PreparedMedia } from "@/components/media/types";
import { getMediaUrl } from "@/lib/utils/getMediaUrl";
import type { EditedField } from "@/lib/visualEditing/editedRows";
import type { Media } from "@/payload-types";

export interface MediaFieldData extends Partial<Omit<ImageOverrides, "aspectRatio">> {
  image?: Media | number | null;
  aspectRatio?: ImageAspectRatio | string | null;
  alt?: string;
  width?: number;
  height?: number;
  preferredSize?: keyof NonNullable<Media["sizes"]>;
}

const validRatios = Object.values(ImageAspectRatio) as string[];

function resolveAspectRatio(raw: ImageAspectRatio | string | null | undefined): ImageAspectRatio {
  return validRatios.includes(raw ?? "") ? (raw as ImageAspectRatio) : ImageAspectRatio.auto;
}

const emptyImageOf = (
  data: MediaFieldData | null | undefined,
  { document, key, path }: EditedField
): PreparedMedia => {
  const aspectRatio = resolveAspectRatio(data?.aspectRatio);
  return {
    data: {
      kind: "image",
      src: "",
      ...(data?.width !== undefined && { width: data.width }),
      ...(data?.height !== undefined && { height: data.height }),
    },
    imageProps: { aspectRatio },
    visualEditing: visualEditingImage(document, path, key === undefined ? {} : { key }),
  };
};

const hasNoImage = (data: MediaFieldData | null | undefined): boolean =>
  data?.image === null || data?.image === undefined;

export function prepareMediaProps(
  data: MediaFieldData | null | undefined,
  emptyImageField?: EditedField
): PreparedMedia {
  if (emptyImageField && hasNoImage(data)) return emptyImageOf(data, emptyImageField);

  const {
    image,
    aspectRatio: aspectRatioProp,
    alt: altOverride,
    width: widthOverride,
    height: heightOverride,
    preferredSize,
    ...imageAttributes
  } = data ?? {};

  const visualEditing = withVisualEditingPath(image);
  const media = image && typeof image === "object" ? image : null;
  const isVideo = Boolean(media?.mimeType?.includes("video"));

  if (isVideo && media) {
    return {
      data: { kind: "video", src: getMediaUrl(media.url, media.filesize) },
      visualEditing,
    };
  }

  const preferredUrl = preferredSize ? media?.sizes?.[preferredSize]?.url : undefined;
  const src = getMediaUrl(preferredUrl ?? media?.url, media?.filesize);

  const aspectRatio = resolveAspectRatio(aspectRatioProp);
  const hasConcreteAspectRatio = aspectRatio !== ImageAspectRatio.auto;
  const focalStyle =
    typeof media?.focalX === "number" && typeof media?.focalY === "number"
      ? { objectPosition: `${media.focalX}% ${media.focalY}%` }
      : undefined;

  const imageProps: ImageOverrides = {
    fit: "cover",
    sizes: "(max-width: 1280px) 100vw, 1280px",
    quality: 85,
    aspectRatio,
    ...(focalStyle ? { style: focalStyle } : {}),
    ...(hasConcreteAspectRatio ? { fill: true } : {}),
    ...(imageAttributes as ImageOverrides),
  };

  return {
    data: {
      kind: "image",
      src,
      alt: altOverride ?? media?.alt ?? "",
      width: widthOverride ?? media?.width ?? undefined,
      height: heightOverride ?? media?.height ?? undefined,
    },
    visualEditing,
    imageProps,
  };
}

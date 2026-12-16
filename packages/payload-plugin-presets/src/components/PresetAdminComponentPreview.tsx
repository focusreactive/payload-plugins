"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useField, useTranslation, ShimmerEffect } from "@payloadcms/ui";
import { EmptyPlaceholder, type MediaData } from "./shared/index";
import { usePresetsConfig } from "./usePresetsConfig";

import "./PresetAdminComponent.scss";

export const PresetAdminComponentPreview: React.FC = () => {
  const { mediaCollection } = usePresetsConfig();
  const { t } = useTranslation();
  const { value } = useField<number | MediaData | null>({ path: "preview" });
  const [media, setMedia] = useState<MediaData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failedUrl, setFailedUrl] = useState<string>();

  const mediaId = typeof value === "number" ? value : value?.id;

  useEffect(() => {
    if (!mediaId) {
      setIsLoading(false);
      return;
    }

    if (typeof value === "object" && value !== null) {
      setMedia(value as MediaData);
      setIsLoading(false);
      return;
    }

    if (media?.id === mediaId) {
      return;
    }

    const loadMedia = async () => {
      try {
        const res = await fetch(`/api/${mediaCollection}/${mediaId}`);
        const data = await res.json();
        setMedia(data);
        setIsLoading(false);
      } catch {
        setMedia(null);
        setIsLoading(false);
      }
    };

    setIsLoading(true);
    void loadMedia();
  }, [mediaId, value, mediaCollection]);

  if (isLoading) {
    return <ShimmerEffect height="300px" className="preset-admin-preview" />;
  }

  const mediaUrl = media?.url;

  return (
    <div className="preset-admin-preview">
      {!mediaUrl || mediaUrl === failedUrl ? (
        <EmptyPlaceholder
          style={{
            objectFit: "contain",
            maxHeight: "var(--preset-admin-preview-max-height)",
            maxWidth: "var(--preset-admin-preview-max-width)",
            width: "100%",
          }}
        />
      ) : (
        <Image
          alt={media?.alt || t("presetsPlugin:blocksDrawer:presetPreview" as never)}
          src={mediaUrl}
          className="preset-admin-preview__image"
          width={400}
          height={300}
          unoptimized
          onError={() => setFailedUrl(mediaUrl)}
        />
      )}
    </div>
  );
};

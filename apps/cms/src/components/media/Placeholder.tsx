import { ImageIcon } from "lucide-react";
import NextImage from "next/image";

import { cn } from "@/components/utils";

import type { ImageAspectRatio, VisualEditingAttrs } from "./types";

const TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const DEFAULT_ASPECT_RATIO = "3/2";

interface MediaPlaceholderProps {
  className?: string;
  aspectRatio?: ImageAspectRatio;
  width?: number;
  height?: number;
  fill?: boolean;
  visualEditing: VisualEditingAttrs;
}

const aspectRatioOf = ({ aspectRatio, height, width }: MediaPlaceholderProps): string => {
  if (aspectRatio && aspectRatio !== ("auto" as ImageAspectRatio)) return aspectRatio;
  return width && height ? `${width}/${height}` : DEFAULT_ASPECT_RATIO;
};

export function MediaPlaceholder(props: MediaPlaceholderProps) {
  return (
    <div
      {...props.visualEditing}
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden bg-surface-muted text-muted-foreground",
        props.className
      )}
      style={props.fill ? undefined : { aspectRatio: aspectRatioOf(props) }}
    >
      <ImageIcon
        aria-hidden
        className="size-1/4 max-h-12 max-w-12 min-h-4 min-w-4"
        strokeWidth={1.5}
      />
      <NextImage
        alt=""
        className="object-cover"
        fill
        sizes="100vw"
        src={TRANSPARENT_PIXEL}
        unoptimized
      />
    </div>
  );
}

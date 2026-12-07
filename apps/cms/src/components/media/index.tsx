import { Fragment } from "react";

import { Image } from "./Image";
import { MediaPlaceholder } from "./Placeholder";
import type { MediaProps, PreparedMedia } from "./types";
import { Video } from "./Video";

export type { MediaData, MediaProps, ImageOverrides, VideoOverrides, PreparedMedia } from "./types";
export { ImageAspectRatio } from "./types";

const isMarkedForEditing = (visualEditing: MediaProps["visualEditing"]): boolean =>
  Object.keys(visualEditing ?? {}).length > 0;

export const holdsMediaOrItsPlace = (media: PreparedMedia | undefined): boolean =>
  Boolean(media?.data.src) || isMarkedForEditing(media?.visualEditing);

export function Media(props: MediaProps) {
  const { className, htmlElement = "div", onClick, onLoad, visualEditing } = props;

  if (!props.src) {
    return props.kind === "image" && visualEditing && isMarkedForEditing(visualEditing) ? (
      <MediaPlaceholder
        aspectRatio={props.imageProps?.aspectRatio}
        className={className}
        fill={props.imageProps?.fill}
        height={props.height}
        visualEditing={visualEditing}
        width={props.width}
      />
    ) : null;
  }

  const Tag = htmlElement === null ? Fragment : htmlElement;
  const wrapperProps = htmlElement === null ? {} : { className, ...visualEditing };

  return (
    <Tag {...wrapperProps}>
      {props.kind === "video" ? (
        <Video
          onClick={onClick}
          poster={props.poster}
          src={props.src}
          videoProps={props.videoProps}
        />
      ) : (
        <Image
          alt={props.alt}
          height={props.height}
          imageProps={props.imageProps}
          onClick={onClick}
          onLoad={onLoad}
          src={props.src}
          width={props.width}
        />
      )}
    </Tag>
  );
}

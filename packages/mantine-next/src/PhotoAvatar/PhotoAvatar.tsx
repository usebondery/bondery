"use client";

import { Avatar, type AvatarProps } from "@mantine/core";
import { type ComponentProps, type ReactElement, useEffect, useRef } from "react";

export type PhotoAvatarProps = Omit<AvatarProps, "imageProps"> &
  Omit<ComponentProps<"div">, keyof AvatarProps>;

/**
 * Mantine `Avatar` for a photo that can be in the server-rendered HTML.
 *
 * The browser starts such a photo before React hydrates. If it fails that early, Mantine never
 * replaces it with initials, and the browser's broken-image icon stays. This component loads a
 * photo that already failed one more time. A short outage then recovers, and a second failure
 * reaches Mantine's `onError`, which shows the initials.
 */
export function PhotoAvatar({ src, ...props }: PhotoAvatarProps): ReactElement {
  const imageRef = useRef<HTMLImageElement>(null);

  // A parent effect runs after the effects of its children, so Mantine's own effect, which
  // clears its error state on mount, cannot undo the result of this retry.
  useEffect(() => {
    const image = imageRef.current;
    if (src && image?.complete && image.naturalWidth === 0) {
      image.src = src;
    }
  }, [src]);

  return <Avatar {...props} imageProps={{ ref: imageRef }} src={src} />;
}

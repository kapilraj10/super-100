"use client";
import Image, { ImageProps, StaticImageData } from "next/image";
import React, { useMemo, useState } from "react";
import fallbackAvatar from "../../public/assests/avatar.png";

type SafeImageProps = Omit<ImageProps, "src" | "onError"> & {
  // accepts a plain URL or a { public_id, url } object as stored in MongoDB
  src?: string | { url?: string } | null;
  onErrorFallback?: string | StaticImageData;
};

/**
 * Next/Image wrapper that never requests an invalid URL.
 * Bad/missing sources (the root cause of repeated `image 400` console errors)
 * are swapped for the bundled fallback before a request is made, and any
 * runtime load errors fall back as well.
 */
const SafeImage: React.FC<SafeImageProps> = ({
  src,
  onErrorFallback = fallbackAvatar,
  alt = "",
  ...rest
}) => {
  const [failed, setFailed] = useState(false);

  const resolved = useMemo(() => {
    if (failed) return onErrorFallback;
    const url =
      typeof src === "string"
        ? src
        : typeof src?.url === "string"
          ? src.url
          : undefined;
    if (url && /^(https?:\/\/|data:image\/|\/)/.test(url)) return url;
    return onErrorFallback;
  }, [src, failed, onErrorFallback]);

  return (
    <Image
      {...rest}
      src={resolved}
      alt={alt}
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
};

export default SafeImage;

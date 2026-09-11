import React from "react";
import SafeImage from "@/app/utils/SafeImage";

type AvatarProps = {
  src?: string | { url?: string } | null;
  alt?: string;
  initial?: string;
  className?: string;
};

const Avatar: React.FC<AvatarProps> = ({
  src,
  alt = "",
  initial = "U",
  className = "w-10 h-10",
}) => {
  const hasSrc =
    typeof src === "string"
      ? /^(https?:\/\/|data:image\/|\/)/.test(src)
      : typeof src?.url === "string";

  return (
    <div
      className={`relative inline-flex items-center justify-center overflow-hidden rounded-full bg-brand-100 dark:bg-brand-950 ring-1 ring-surface-100 dark:ring-surface-800 shrink-0 select-none ${className}`}
    >
      {hasSrc ? (
        <SafeImage
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 768px) 48px, 64px"
          className="object-cover"
        />
      ) : (
        <span className="text-[0.5em] font-Poppins font-semibold text-brand-700 dark:text-brand-300 uppercase">
          {initial}
        </span>
      )}
    </div>
  );
};

export default Avatar;
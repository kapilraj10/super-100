import Image from "next/image";
import Link from "next/link";
import React from "react";

// transparent, tightly-cropped original logo (666 × 410)
const LOGO_SRC = "/logo-full.png";
const LOGO_RATIO = 666 / 410;

const heights = {
  sm: 36,
  md: 52,
  lg: 64,
};

type Props = {
  collapsed?: boolean;
  href?: string;
  size?: keyof typeof heights;
  priority?: boolean;
};

const Logo: React.FC<Props> = ({
  collapsed = false,
  href = "/",
  size = "md",
  priority = false,
}) => {
  const height = collapsed ? heights.sm : heights[size];
  const width = Math.round(height * LOGO_RATIO);

  return (
    <Link
      href={href}
      aria-label="Super 100 — home"
      className="inline-flex items-center flex-shrink-0 rounded-lg focus-ring dark:bg-white dark:px-1.5 dark:py-0.5"
    >
      <Image
        src={LOGO_SRC}
        alt="Super 100 — CEE Preparation"
        width={width}
        height={height}
        priority={priority}
        style={{ height, width: "auto" }}
        className="object-contain"
      />
    </Link>
  );
};

export default Logo;

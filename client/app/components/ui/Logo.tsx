import Image from "next/image";
import Link from "next/link";
import React from "react";

type Props = {
  collapsed?: boolean;
  href?: string;
};

const Logo: React.FC<Props> = ({ collapsed = false, href = "/" }) => {
  return (
    <Link href={href} className="flex items-center gap-2 flex-shrink-0" aria-label="Super100">
      {!collapsed ? (
        <>
          <span className="relative">
            <Image
              src="/logo.png"
              alt="Super100"
              width={40}
              height={40}
              className="w-9 h-9 object-contain rounded-xl"
            />
          </span>
          <span className="text-[19px] font-extrabold font-Josefin text-surface-900 dark:text-white">
            Super<span className="text-gradient">100</span>
          </span>
        </>
      ) : (
        <Image
          src="/logo.png"
          alt="Super100"
          width={44}
          height={44}
          className="w-11 h-11 object-contain rounded-xl"
        />
      )}
    </Link>
  );
};

export default Logo;
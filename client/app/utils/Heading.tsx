"use client";
import React, { FC } from "react";
import { usePathname } from "next/navigation";

interface HeadProps {
  // page name only — the " | Super 100" suffix is added here
  title: string;
  description: string;
  keywords?: string;
}

const BRAND = "Super 100";
const PRIVATE_PATHS = [
  "/admin",
  "/batch",
  "/course-access",
  "/dashboard",
  "/delete-account",
  "/history",
  "/live-classes",
  "/meeting",
  "/mobile-meeting",
  "/notifications",
  "/payment",
  "/payments",
  "/plans",
  "/profile",
  "/quizzes",
  "/reset-password",
  "/results",
];

const Heading: FC<HeadProps> = ({ title, description, keywords }) => {
  const pathname = usePathname();
  const fullTitle = title.includes(BRAND) ? title : `${title} | ${BRAND}`;
  const canonical = pathname
    ? new URL(pathname, "https://super100.online").toString()
    : undefined;
  const isPrivatePage = PRIVATE_PATHS.some(
    (path) => pathname === path || pathname?.startsWith(`${path}/`),
  );
  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {isPrivatePage && <meta name="robots" content="noindex, nofollow" />}
      {keywords && <meta name="keywords" content={keywords} />}
      {canonical && <link rel="canonical" href={canonical} />}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      {canonical && <meta property="og:url" content={canonical} />}
      <meta property="og:site_name" content={BRAND} />
      <meta property="og:image" content="https://super100.online/og-image.png" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content="https://super100.online/og-image.png" />
    </>
  );
};

export default Heading;

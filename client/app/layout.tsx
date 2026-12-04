import "./globals.css";
import localFont from "next/font/local";
import React from "react";
import type { Metadata } from "next";
import AppProviders from "./AppProviders";

const SITE_URL = "https://super100.online";
const organizationStructuredData = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Super 100",
  url: SITE_URL,
  logo: `${SITE_URL}/logo.png`,
};
const websiteStructuredData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Super 100",
  url: SITE_URL,
  inLanguage: "en",
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/courses?title={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

// Site-wide defaults only. Page titles/descriptions are left to each page
// (most pages still render them through <Heading />), so none are set here
// to avoid duplicate <title>/<meta name="description"> tags.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Super 100",
};

// self-hosted fonts — keeps Docker builds offline-safe
const poppins = localFont({
  src: [
    { path: "./fonts/poppins-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/poppins-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/poppins-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/poppins-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-Poppins",
});

const josefin = localFont({
  src: [
    { path: "./fonts/josefin-sans-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/josefin-sans-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/josefin-sans-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/josefin-sans-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-Josefin",
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning={true}>
      <body
        className={`${poppins.variable} ${josefin.variable} !bg-white bg-no-repeat dark:bg-gradient-to-b dark:from-gray-900 dark:to-black duration-300`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              organizationStructuredData,
              websiteStructuredData,
            ]).replace(/</g, "\\u003c"),
          }}
        />
        {/* scroll-reveal content must stay visible when JS is unavailable */}
        <noscript>
          <style>{`.reveal{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

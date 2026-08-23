import "./globals.css";
import localFont from "next/font/local";
import React from "react";
import AppProviders from "./AppProviders";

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
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Home from "./Home";

export const metadata: Metadata = {
  title: "Super 100 — Smarter Learning, Better Progress",
  description:
    "Prepare for the CEE medical entrance exam with Super 100 — structured video courses, timed mock tests, live classes and progress analytics.",
  keywords: [
    "Super 100",
    "CEE preparation",
    "medical entrance",
    "MBBS entrance Nepal",
    "mock tests",
    "online courses",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Super 100",
    url: "/",
    title: "Super 100 — Smarter Learning, Better Progress",
    description:
      "Prepare for the CEE medical entrance exam with Super 100 — structured video courses, timed mock tests, live classes and progress analytics.",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Super 100 — Smarter Learning, Better Progress",
    description:
      "Prepare for the CEE medical entrance exam with Super 100 — structured video courses, timed mock tests, live classes and progress analytics.",
    images: ["/og-image.png"],
  },
};

export default function Page() {
  return <Home />;
}

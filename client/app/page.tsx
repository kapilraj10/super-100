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
};

export default function Page() {
  return <Home />;
}

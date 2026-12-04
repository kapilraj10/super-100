import type { Metadata } from "next";
import CoursesClient from "./CoursesClient";
import { fetchPublicCourses } from "../lib/publicCourses";

export const metadata: Metadata = {
  title: "CEE Medical Entrance Courses | Super 100",
  description:
    "Browse Super 100 courses for CEE medical entrance preparation, with structured lessons, curriculum details and study support.",
  alternates: { canonical: "/courses" },
  openGraph: {
    type: "website",
    title: "CEE Medical Entrance Courses | Super 100",
    description:
      "Browse Super 100 courses for CEE medical entrance preparation, with structured lessons, curriculum details and study support.",
    url: "/courses",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary",
    title: "CEE Medical Entrance Courses | Super 100",
    description:
      "Browse Super 100 courses for CEE medical entrance preparation, with structured lessons, curriculum details and study support.",
    images: ["/og-image.png"],
  },
};

type Props = {
  searchParams: { [key: string]: string | string[] | undefined };
};

export default async function Page({ searchParams }: Props) {
  const courses = await fetchPublicCourses();
  const search = searchParams.title;
  const view = searchParams.view;
  return (
    <CoursesClient
      initialCourses={courses}
      initialSearch={typeof search === "string" ? search : ""}
      initialView={view === "subjects" ? "subjects" : "courses"}
    />
  );
}

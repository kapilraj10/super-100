import type { MetadataRoute } from "next";
import {
  fetchPublicCourses,
  hasMeaningfulPublicContent,
} from "./lib/publicCourses";

const SITE_URL = "https://super100.online";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = ["", "/courses", "/leaderboard", "/cee-rankers", "/about", "/faq", "/policy"];
  const pages: MetadataRoute.Sitemap = routes.map((path) => ({
    url: path ? `${SITE_URL}${path}` : `${SITE_URL}/`,
    changeFrequency: path === "" || path === "/courses" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));

  const courses = await fetchPublicCourses();
  const coursePages = courses
    .filter(
      (course) =>
        /^[a-f\d]{24}$/i.test(course._id) &&
        hasMeaningfulPublicContent(course),
    )
    .map((course) => {
      const updatedAt = course.updatedAt ? new Date(course.updatedAt) : null;
      return {
        url: `${SITE_URL}/course/${course._id}`,
        ...(updatedAt && Number.isFinite(updatedAt.getTime())
          ? { lastModified: updatedAt }
          : {}),
        changeFrequency: "monthly" as const,
        priority: 0.8,
      };
    });

  return [...pages, ...coursePages];
}

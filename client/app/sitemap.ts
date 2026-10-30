import type { MetadataRoute } from "next";

const SITE_URL = "https://super100.online";

// public, indexable pages only
export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/courses", "/leaderboard", "/cee-rankers", "/about", "/faq", "/policy"];
  return routes.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "" || path === "/courses" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));
}

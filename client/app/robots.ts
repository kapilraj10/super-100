import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/profile",
        "/dashboard",
        "/course-access",
        "/payment",
        "/plans",
        "/payments",
        "/history",
        "/results",
        "/notifications",
        "/live-classes",
        "/meeting",
        "/mobile-meeting",
        "/batch",
        "/quizzes",
        "/reset-password",
        "/delete-account",
      ],
    },
    sitemap: "https://super100.online/sitemap.xml",
  };
}

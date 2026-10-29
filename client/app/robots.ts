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
        "/payments",
        "/history",
        "/results",
        "/notifications",
        "/meeting",
        "/mobile-meeting",
        "/reset-password",
        "/delete-account",
      ],
    },
    sitemap: "https://super100.online/sitemap.xml",
  };
}

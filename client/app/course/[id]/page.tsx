import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CourseDetailsPage from "../../components/Course/CourseDetailsPage";
import {
  fetchPublicCourse,
  hasMeaningfulPublicContent,
} from "../../lib/publicCourses";

const SITE_URL = "https://super100.online";

type Props = {
  params: { id: string };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await fetchPublicCourse(params.id);
  if (!course) {
    return {
      title: "Course not found | Super 100",
      robots: { index: false, follow: false },
    };
  }

  const title = `${course.name} | CEE Preparation Course | Super 100`;
  const description =
    course.description.replace(/\s+/g, " ").trim().slice(0, 160) ||
    `Explore the ${course.name} course from Super 100.`;
  const canonical = `${SITE_URL}/course/${encodeURIComponent(course._id)}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: hasMeaningfulPublicContent(course),
      follow: true,
    },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "Super 100",
      images: course.thumbnail?.url ? [{ url: course.thumbnail.url }] : undefined,
    },
    twitter: {
      card: course.thumbnail?.url ? "summary_large_image" : "summary",
      title,
      description,
      images: course.thumbnail?.url ? [course.thumbnail.url] : undefined,
    },
  };
}

function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export default async function Page({ params }: Props) {
  const course = await fetchPublicCourse(params.id);
  if (!course) notFound();

  const indexable = hasMeaningfulPublicContent(course);
  const courseUrl = `${SITE_URL}/course/${encodeURIComponent(course._id)}`;
  const structuredData = indexable
    ? [
        {
          "@context": "https://schema.org",
          "@type": "Course",
          name: course.name,
          description: course.description.replace(/\s+/g, " ").trim(),
          provider: {
            "@type": "Organization",
            name: "Super 100",
            url: SITE_URL,
          },
          url: courseUrl,
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            {
              "@type": "ListItem",
              position: 2,
              name: "Courses",
              item: `${SITE_URL}/courses`,
            },
            { "@type": "ListItem", position: 3, name: course.name, item: courseUrl },
          ],
        },
      ]
    : [];

  return (
    <>
      {structuredData.map((data) => (
        <JsonLd key={data["@type"]} data={data} />
      ))}
      <CourseDetailsPage course={course} />
    </>
  );
}
 
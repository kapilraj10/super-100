export type PublicCourseSummary = {
  _id: string;
  name: string;
  description: string;
  categories: string;
  tags?: string;
  level?: string;
  thumbnail?: { url?: string };
  courseData?: Array<{
    _id?: string;
    title?: string;
    subject?: string;
    unit?: string;
    chapter?: string;
    videoSection?: string;
    description?: string;
    videoLength?: number;
  }>;
  benefits?: Array<{ title?: string }>;
  prerequisites?: Array<{ title?: string }>;
  reviews?: Array<{
    _id?: string;
    rating?: number;
    comment?: string;
    createdAt?: string;
    user?: { name?: string; avatar?: string };
    commentReplies?: Array<{
      user?: { name?: string; avatar?: string };
      comment?: string;
    }>;
  }>;
  price?: number;
  estimatedPrice?: number | null;
  ratings?: number;
  demoUrl?: string;
  usesSubjects?: boolean;
  validityDays?: number;
  updatedAt?: string;
  createdAt?: string;
};

type CourseResponse = {
  success: boolean;
  course: PublicCourseSummary;
};

type CoursesResponse = {
  success: boolean;
  courses: PublicCourseSummary[];
};

const API_BASE_URL =
  process.env.NEXT_PUBLIC_SERVER_URI?.replace(/\/+$/, "") ||
  "https://api.super100.online/api/v1";

const fetchOptions = { next: { revalidate: 300 } };

export async function fetchPublicCourse(
  id: string,
): Promise<PublicCourseSummary | null> {
  const response = await fetch(
    `${API_BASE_URL}/get-course/${encodeURIComponent(id)}`,
    fetchOptions,
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Public course request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as CourseResponse;
  if (!payload.success || !payload.course || typeof payload.course.name !== "string") {
    throw new Error("Public course response did not contain a valid course");
  }
  return payload.course;
}

export async function fetchPublicCourses(): Promise<PublicCourseSummary[]> {
  const response = await fetch(`${API_BASE_URL}/get-courses`, fetchOptions);
  if (!response.ok) {
    throw new Error(`Public courses request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as CoursesResponse;
  if (!payload.success || !Array.isArray(payload.courses)) {
    throw new Error("Public courses response did not contain a course list");
  }
  return payload.courses;
}

export function hasMeaningfulPublicContent(course: PublicCourseSummary): boolean {
  const name = course.name?.trim() ?? "";
  const description = course.description?.replace(/\s+/g, " ").trim() ?? "";
  const hasCurriculum = course.courseData?.some(
    (item) =>
      Boolean(item.title?.trim()) ||
      Boolean(item.chapter?.trim()) ||
      Boolean(item.videoSection?.trim()),
  );
  const hasLearningOutcomes = Boolean(
    course.benefits?.some((benefit) => benefit.title?.trim()) ||
      course.prerequisites?.some((prerequisite) => prerequisite.title?.trim()),
  );

  return (
    name.length >= 3 &&
    description.length >= 80 &&
    Boolean(course.categories?.trim()) &&
    Boolean(hasCurriculum || hasLearningOutcomes)
  );
}

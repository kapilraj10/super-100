import { useLocalSearchParams } from "expo-router";
import React from "react";

import PayCourseScreen from "@screens/payments/pay.course.screen";

export default function PayRoute() {
  const params = useLocalSearchParams<{ id: string; subject?: string; subjects?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // optional: buy some subjects of the course instead of all of it.
  // `subjects` is a JSON array; `subject` a single name
  const raw = Array.isArray(params.subjects) ? params.subjects[0] : params.subjects;
  const single = Array.isArray(params.subject) ? params.subject[0] : params.subject;
  let subjects: string[] = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) subjects = parsed.filter((x) => typeof x === "string");
  } catch {
    subjects = [];
  }
  if (!subjects.length && single) subjects = [single];

  return (
    <PayCourseScreen
      courseId={id ?? ""}
      subjects={subjects.length ? subjects : undefined}
    />
  );
}

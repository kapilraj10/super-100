import { useLocalSearchParams } from "expo-router";
import React from "react";

import PayCourseScreen from "@screens/payments/pay.course.screen";

export default function PayRoute() {
  const params = useLocalSearchParams<{ id: string; subject?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // optional: buy a single subject of the course instead of all of it
  const subject = Array.isArray(params.subject) ? params.subject[0] : params.subject;

  return <PayCourseScreen courseId={id ?? ""} subject={subject || undefined} />;
}

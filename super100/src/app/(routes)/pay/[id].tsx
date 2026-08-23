import { useLocalSearchParams } from "expo-router";
import React from "react";

import PayCourseScreen from "@screens/payments/pay.course.screen";

export default function PayRoute() {
  const params = useLocalSearchParams<{ id: string; type?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const type = Array.isArray(params.type) ? params.type[0] : params.type;

  if (type === "plan") {
    return <PayCourseScreen planId={id ?? ""} />;
  }
  return <PayCourseScreen courseId={id ?? ""} />;
}

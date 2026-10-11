import { useLocalSearchParams } from "expo-router";
import React from "react";

import PayCourseScreen from "@screens/payments/pay.course.screen";

export default function PayRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  return <PayCourseScreen courseId={id ?? ""} />;
}

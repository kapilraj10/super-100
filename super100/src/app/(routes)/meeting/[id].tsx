import MeetingScreen from "@screens/liveclass/meeting.screen";
import { useLocalSearchParams } from "expo-router";
import React from "react";

export default function Meeting() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  return <MeetingScreen id={String(id)} title={title} />;
}

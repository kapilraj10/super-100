require("dotenv").config();
import crypto from "crypto";

// Jitsi Meet needs no API credentials — a meeting is simply a room URL.
const JITSI_BASE_URL = (
  process.env.JITSI_BASE_URL || "https://meet.jit.si"
).replace(/\/+$/, "");

/**
 * Build a Jitsi meeting URL for a live class.
 * The room slug is derived from the title plus a random suffix so
 * unguessable rooms are created on the free meet.jit.si instance
 * (or any self-hosted / JaaS instance via JITSI_BASE_URL).
 */
export function createJitsiMeeting(topic: string): {
  room: string;
  joinUrl: string;
} {
  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = crypto.randomBytes(5).toString("hex");
  const room = `${slug || "live-class"}-${suffix}`;
  return { room, joinUrl: `${JITSI_BASE_URL}/${room}` };
}

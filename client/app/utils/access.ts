// the user's batch enrollment, if still valid (no expiresAt = lifetime)
export const activeCourseEntry = (user: any, courseId: string) =>
  (user?.courses ?? []).find((c: any) => {
    const id = String(c?.courseId ?? c?._id ?? "");
    if (id !== String(courseId)) return false;
    if (!c?.expiresAt) return true;
    return new Date(c.expiresAt).getTime() > Date.now();
  });

export const hasActiveCourse = (user: any, courseId: string) =>
  Boolean(activeCourseEntry(user, courseId));

export const courseExpiry = (user: any, courseId: string): Date | null => {
  const entry = (user?.courses ?? []).find(
    (c: any) => String(c?.courseId ?? c?._id ?? "") === String(courseId)
  );
  return entry?.expiresAt ? new Date(entry.expiresAt) : null;
};

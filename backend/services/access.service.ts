import { getCourseAccess, courseSubjectNames } from "./course.service";
import { isSubjectAdmin, managedSubjectIds } from "../middleware/permissions";
import SubjectModel from "../models/subject.model";
import UserModel from "../models/user.model";

const COURSE_ENTITLEMENT_QUERY_TIMEOUT_MS = 5000;

export const canAccessCourseQuiz = (
  access: { full: boolean; subjects: string[] },
  category?: string
): boolean => access.full || access.subjects.includes(String(category ?? "").trim());

// Older QR approvals could leave the session cache behind the saved enrollment.
export const refreshCourseEntitlements = async (user: any) => {
  if (!user?._id) return user;
  const saved = await UserModel.findById(user._id)
    .select("courses subjects").lean().maxTimeMS(COURSE_ENTITLEMENT_QUERY_TIMEOUT_MS);
  return saved ? { ...user, courses: saved.courses, subjects: saved.subjects } : user;
};

export const effectiveCourseAccess = async (
  user: any,
  course: any
): Promise<{ full: boolean; subjects: string[] }> => {
  const access = getCourseAccess(user, course);
  if (access.full || !isSubjectAdmin(user) || !user?._id) return access;

  const managed = await managedSubjectIds(user);
  if (managed === "all") {
    return { full: true, subjects: courseSubjectNames(course?.courseData) };
  }
  if (!managed.length) return access;

  const subjects = await SubjectModel.find({ _id: { $in: managed } })
    .select("name")
    .lean();
  const managedNames = new Set(
    subjects.map((subject: any) => String(subject.name).trim()).filter(Boolean)
  );
  const names = courseSubjectNames(course?.courseData).filter((name) =>
    managedNames.has(name)
  );
  return {
    full: false,
    subjects: Array.from(new Set([...access.subjects, ...names])),
  };
};

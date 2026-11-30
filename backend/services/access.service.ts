import { getCourseAccess, courseSubjectNames } from "./course.service";
import { isSubjectAdmin, managedSubjectIds } from "../middleware/permissions";
import SubjectModel from "../models/subject.model";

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

// stored role values (see backend middleware/permissions.ts)
export const ROLES = {
  SUPER_ADMIN: "admin",
  SUBJECT_ADMIN: "subject_admin",
  STUDENT: "user",
} as const;

export const isSuperAdmin = (user: any) => user?.role === ROLES.SUPER_ADMIN;
export const isSubjectAdmin = (user: any) => user?.role === ROLES.SUBJECT_ADMIN;
export const canUseAdminPanel = (user: any) => isSuperAdmin(user) || isSubjectAdmin(user);

export const roleLabel = (role?: string) =>
  role === ROLES.SUPER_ADMIN
    ? "Super Admin"
    : role === ROLES.SUBJECT_ADMIN
    ? "Subject Admin"
    : "Student";

// where an admin lands when opening the panel
export const adminHome = (user: any) => (isSubjectAdmin(user) ? "/admin/subjects" : "/admin");

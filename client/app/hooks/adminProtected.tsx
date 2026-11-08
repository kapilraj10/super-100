import { redirect } from "next/navigation";
import React from "react";
import { useSelector } from "react-redux";
import { isSubjectAdmin, isSuperAdmin } from "../utils/roles";

interface ProtectedProps {
  children: React.ReactNode;
  // pages a SUBJECT_ADMIN may open (their data is scoped by the backend)
  allowSubjectAdmin?: boolean;
}

// UI gate only — every admin API enforces role + subject permissions itself
export default function AdminProtected({ children, allowSubjectAdmin = false }: ProtectedProps) {
  const { user } = useSelector((state: any) => state.auth);

  if (user) {
    if (isSuperAdmin(user)) return children;
    if (isSubjectAdmin(user)) {
      return allowSubjectAdmin ? children : redirect("/admin/subjects");
    }
    return redirect("/");
  }
}

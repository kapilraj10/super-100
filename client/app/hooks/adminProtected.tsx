"use client";
import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import Loader from "../components/Loader/Loader";
import { isSubjectAdmin, isSuperAdmin } from "../utils/roles";
import useAuthState from "./useAuthState";

interface ProtectedProps {
  children: React.ReactNode;
  // pages a SUBJECT_ADMIN may open (their data is scoped by the backend)
  allowSubjectAdmin?: boolean;
}

// UI gate only — every admin API enforces role + subject permissions itself
export default function AdminProtected({ children, allowSubjectAdmin = false }: ProtectedProps) {
  const router = useRouter();
  const { ready, user } = useAuthState();

  const allowed =
    !!user && (isSuperAdmin(user) || (allowSubjectAdmin && isSubjectAdmin(user)));
  const target = !user ? "/" : isSubjectAdmin(user) ? "/admin/subjects" : "/";

  useEffect(() => {
    if (ready && !allowed) router.replace(target);
  }, [ready, allowed, target, router]);

  if (!ready || !allowed) return <Loader />;
  return <>{children}</>;
}

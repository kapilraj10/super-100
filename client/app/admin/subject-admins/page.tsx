"use client";
import AdminShell from "@/app/components/Admin/AdminShell";
import SubjectAdmins from "@/app/components/Admin/Subjects/SubjectAdmins";

const Page = () => (
  <AdminShell title="Subject Admins" description="Teachers and the subjects they manage.">
    <SubjectAdmins />
  </AdminShell>
);

export default Page;

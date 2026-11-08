"use client";
import AdminShell from "@/app/components/Admin/AdminShell";
import AdminSubjects from "@/app/components/Admin/Subjects/AdminSubjects";

const Page = () => (
  <AdminShell title="Subjects" description="Manage subjects and their content." allowSubjectAdmin>
    <AdminSubjects />
  </AdminShell>
);

export default Page;

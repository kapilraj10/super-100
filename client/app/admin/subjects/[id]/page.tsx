"use client";
import AdminShell from "@/app/components/Admin/AdminShell";
import SubjectContentManager from "@/app/components/Admin/Subjects/SubjectContentManager";

const Page = ({ params }: { params: { id: string } }) => (
  <AdminShell title="Subject content" description="Chapters, videos, notes and live classes." allowSubjectAdmin>
    <SubjectContentManager subjectId={params.id} />
  </AdminShell>
);

export default Page;

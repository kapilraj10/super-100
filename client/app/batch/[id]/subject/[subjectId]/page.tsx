"use client";
import BatchSubjectPage from "@/app/components/Batch/BatchSubjectPage";

const Page = ({ params }: { params: { id: string; subjectId: string } }) => (
  <BatchSubjectPage batchId={params.id} subjectId={params.subjectId} />
);

export default Page;

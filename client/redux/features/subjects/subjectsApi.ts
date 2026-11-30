import { apiSlice } from "../api/apiSlice";
import { clearCsrfToken, getCsrfToken } from "../../../app/utils/csrf";

export interface Subject {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  thumbnail?: { public_id?: string; url?: string };
  order: number;
  isActive: boolean;
  stats?: { chapters: number; videos: number; pdfs: number };
  // super admin only
  batches?: { _id: string; name: string }[];
  admins?: { _id: string; name: string; email: string }[];
}

export interface ContentItem {
  _id: string;
  subjectId: string;
  chapterId: string;
  type: "video" | "pdf";
  title: string;
  description?: string;
  order: number;
  videoUrl?: string;
  videoLength?: number;
  videoPlayer?: string;
  videoPublicId?: string;
  file?: { public_id?: string; url?: string };
  materialKind?: "note" | "slide";
  isPreview?: boolean;
  locked?: boolean;
}

export interface Chapter {
  _id: string;
  subjectId: string;
  title: string;
  unit?: string;
  description?: string;
  order: number;
  contents: ContentItem[];
}

const cred = { credentials: "include" as const };

export const subjectsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMyAdminPermissions: builder.query<any, void>({
      query: () => ({ url: "admin/me/permissions", ...cred }),
    }),
    getAdminSubjects: builder.query<{ subjects: Subject[] }, void>({
      query: () => ({ url: "admin/subjects", ...cred }),
    }),
    createSubject: builder.mutation<any, Partial<Subject> & { thumbnail?: any }>({
      query: (body) => ({ url: "admin/subjects", method: "POST", body, ...cred }),
    }),
    updateSubject: builder.mutation<any, { id: string; data: any }>({
      query: ({ id, data }) => ({ url: `admin/subjects/${id}`, method: "PUT", body: data, ...cred }),
    }),
    deleteSubject: builder.mutation<any, string>({
      query: (id) => ({ url: `admin/subjects/${id}`, method: "DELETE", ...cred }),
    }),
    getAdminSubjectContent: builder.query<
      { subject: Subject; chapters: Chapter[]; liveClasses: any[] },
      string
    >({
      query: (id) => ({ url: `admin/subjects/${id}/content`, ...cred }),
    }),
    createChapter: builder.mutation<any, { subjectId: string; data: any }>({
      query: ({ subjectId, data }) => ({
        url: `admin/subjects/${subjectId}/chapters`,
        method: "POST",
        body: data,
        ...cred,
      }),
    }),
    updateChapter: builder.mutation<any, { id: string; data: any }>({
      query: ({ id, data }) => ({ url: `admin/chapters/${id}`, method: "PUT", body: data, ...cred }),
    }),
    deleteChapter: builder.mutation<any, string>({
      query: (id) => ({ url: `admin/chapters/${id}`, method: "DELETE", ...cred }),
    }),
    reorderSubject: builder.mutation<any, { subjectId: string; chapters?: string[]; contents?: Record<string, string[]> }>({
      query: ({ subjectId, ...body }) => ({
        url: `admin/subjects/${subjectId}/reorder`,
        method: "PUT",
        body,
        ...cred,
      }),
    }),
    createContent: builder.mutation<any, { chapterId: string; data: any }>({
      query: ({ chapterId, data }) => ({
        url: `admin/chapters/${chapterId}/contents`,
        method: "POST",
        body: data,
        ...cred,
      }),
    }),
    updateContent: builder.mutation<any, { id: string; data: any }>({
      query: ({ id, data }) => ({ url: `admin/contents/${id}`, method: "PUT", body: data, ...cred }),
    }),
    deleteContent: builder.mutation<any, string>({
      query: (id) => ({ url: `admin/contents/${id}`, method: "DELETE", ...cred }),
    }),

    // subject admins (super admin)
    getSubjectAdmins: builder.query<{ admins: any[] }, void>({
      query: () => ({ url: "admin/subject-admins", ...cred }),
    }),
    createSubjectAdmin: builder.mutation<any, { email: string; subjectIds: string[]; name?: string; password?: string; phone?: string }>({
      query: (body) => ({ url: "admin/subject-admins", method: "POST", body, ...cred }),
    }),
    updateSubjectAdminSubjects: builder.mutation<any, { userId: string; subjectIds: string[] }>({
      query: ({ userId, subjectIds }) => ({
        url: `admin/subject-admins/${userId}/subjects`,
        method: "PUT",
        body: { subjectIds },
        ...cred,
      }),
    }),
    removeSubjectAdmin: builder.mutation<any, string>({
      query: (userId) => ({ url: `admin/subject-admins/${userId}`, method: "DELETE", ...cred }),
    }),

    // students
    getBatchSubjects: builder.query<any, string>({
      query: (batchId) => ({ url: `batches/${batchId}/subjects`, ...cred }),
    }),
    getBatchSubjectContent: builder.query<any, { batchId: string; subjectId: string }>({
      query: ({ batchId, subjectId }) => ({ url: `batches/${batchId}/subjects/${subjectId}`, ...cred }),
    }),
  }),
});

export const {
  useGetMyAdminPermissionsQuery,
  useGetAdminSubjectsQuery,
  useCreateSubjectMutation,
  useUpdateSubjectMutation,
  useDeleteSubjectMutation,
  useGetAdminSubjectContentQuery,
  useCreateChapterMutation,
  useUpdateChapterMutation,
  useDeleteChapterMutation,
  useReorderSubjectMutation,
  useCreateContentMutation,
  useUpdateContentMutation,
  useDeleteContentMutation,
  useGetSubjectAdminsQuery,
  useCreateSubjectAdminMutation,
  useUpdateSubjectAdminSubjectsMutation,
  useRemoveSubjectAdminMutation,
  useGetBatchSubjectsQuery,
  useGetBatchSubjectContentQuery,
} = subjectsApi;

export const apiError = (error: any, fallback: string) =>
  error?.data?.message || error?.message || fallback;

// multipart upload (video or PDF) to the subject's drive-api upload route
export const uploadSubjectFile = (
  subjectId: string,
  file: File,
  onProgress: (percent: number) => void
) => {
  const xhr = new XMLHttpRequest();
  let cancelled = false;
  const abort = xhr.abort.bind(xhr);
  xhr.abort = () => {
    cancelled = true;
    abort();
  };
  const done = getCsrfToken().then(
    (csrfToken) =>
      new Promise<{ kind: string; public_id: string; url: string; thumbnail_url?: string }>(
        (resolve, reject) => {
          if (cancelled) {
            reject(new Error("Upload cancelled"));
            return;
          }
          xhr.open("POST", `${process.env.NEXT_PUBLIC_SERVER_URI}/admin/subjects/${subjectId}/upload`);
          xhr.withCredentials = true;
          xhr.setRequestHeader("X-CSRF-Token", csrfToken);
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
          };
          xhr.onload = () => {
            let data: any = {};
            try {
              data = JSON.parse(xhr.responseText);
            } catch {}
            if (
              xhr.status === 403 &&
              data?.code === "CSRF_TOKEN_REJECTED"
            ) {
              clearCsrfToken();
            }
            if (xhr.status >= 200 && xhr.status < 300 && data?.file?.url) resolve(data.file);
            else reject(new Error(data?.message || `Upload failed (${xhr.status})`));
          };
          xhr.onerror = () => reject(new Error("Network error while uploading"));
          xhr.onabort = () => reject(new Error("Upload cancelled"));
          const form = new FormData();
          form.append("file", file);
          xhr.send(form);
        }
      ),
  );
  return { xhr, done };
};

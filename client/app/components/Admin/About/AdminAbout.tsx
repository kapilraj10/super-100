"use client";
import React, { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { AiOutlineDelete, AiOutlineEdit, AiOutlinePlus } from "react-icons/ai";
import { FiImage, FiUpload, FiUser, FiX } from "react-icons/fi";
import Loader from "../../Loader/Loader";
import Modal from "../../ui/Modal";
import { ABOUT_DEFAULTS } from "@/app/about/aboutDefaults";
import {
  AboutPayload,
  TeamMember,
  TeamMemberPayload,
  useCreateTeamMemberMutation,
  useDeleteTeamMemberMutation,
  useGetAboutQuery,
  useGetAdminTeamMembersQuery,
  useUpdateAboutMutation,
  useUpdateTeamMemberMutation,
} from "@/redux/features/about/aboutApi";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const input =
  "w-full px-3 py-2 rounded-xl text-[13.5px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors";
const label = "block text-[13px] font-Poppins font-medium text-surface-700 dark:text-surface-300 mb-1";
const card =
  "rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none";
const primaryBtn =
  "inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50";
const secondaryBtn =
  "px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300";
const uploadBtn =
  "inline-flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-Poppins font-medium bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 cursor-pointer";

// reads a picked image file as a data URL after validating type and size
const readImage = (file: File | undefined, onLoad: (dataUrl: string) => void) => {
  if (!file) return;
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return toast.error("The image must be a PNG, JPG or WEBP file.");
  if (file.size > MAX_IMAGE_BYTES) return toast.error("The image must be smaller than 5 MB.");
  const reader = new FileReader();
  reader.onloadend = () => onLoad(reader.result as string);
  reader.readAsDataURL(file);
};

/* ---------------------------- About content ---------------------------- */

const AboutEditor = () => {
  const { data, isLoading, refetch } = useGetAboutQuery(undefined, { refetchOnMountOrArgChange: true });
  const [updateAbout, { isLoading: saving }] = useUpdateAboutMutation();

  const [heading, setHeading] = useState("");
  const [intro, setIntro] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [story, setStory] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [newImage, setNewImage] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);

  useEffect(() => {
    if (!data) return;
    const a = data.about;
    setHeading(a?.heading || ABOUT_DEFAULTS.heading);
    setIntro(a?.intro || ABOUT_DEFAULTS.intro);
    setStoryTitle(a?.storyTitle || ABOUT_DEFAULTS.storyTitle);
    setStory(a?.story || ABOUT_DEFAULTS.story);
    setImageUrl(a?.image?.url ?? null);
    setNewImage(null);
    setRemoveImage(false);
  }, [data]);

  const save = async () => {
    const payload: AboutPayload = {
      heading: heading.trim(),
      intro: intro.trim(),
      storyTitle: storyTitle.trim(),
      story: story.trim(),
    };
    if (newImage) payload.image = newImage;
    else if (removeImage) payload.image = null;
    try {
      await updateAbout(payload).unwrap();
      toast.success("About page updated");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not save the About page");
    }
  };

  if (isLoading) return <Loader />;
  const preview = newImage ?? (removeImage ? null : imageUrl);

  return (
    <div className={`${card} p-5 space-y-3`}>
      <div>
        <h2 className="text-[17px] font-Poppins font-semibold text-navy dark:text-white">About page content</h2>
        <p className="text-[13px] font-Poppins text-surface-500 dark:text-surface-400">
          Text and image shown on the public /about page.
        </p>
      </div>
      <div>
        <label className={label}>Heading</label>
        <input className={input} value={heading} maxLength={120} onChange={(e) => setHeading(e.target.value)} />
      </div>
      <div>
        <label className={label}>Introduction</label>
        <textarea className={`${input} min-h-[90px]`} value={intro} maxLength={1000} onChange={(e) => setIntro(e.target.value)} />
      </div>
      <div>
        <label className={label}>Story title</label>
        <input className={input} value={storyTitle} maxLength={120} onChange={(e) => setStoryTitle(e.target.value)} />
      </div>
      <div>
        <label className={label}>Story (leave a blank line between paragraphs)</label>
        <textarea className={`${input} min-h-[160px]`} value={story} maxLength={5000} onChange={(e) => setStory(e.target.value)} />
      </div>
      <div>
        <label className={label}>Image (optional, shown next to the story)</label>
        <div className="flex flex-wrap items-center gap-4">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="About" className="w-40 h-24 rounded-xl object-cover" />
          ) : (
            <div className="w-40 h-24 rounded-xl bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
              <FiImage size={22} className="text-surface-400" />
            </div>
          )}
          <label className={uploadBtn}>
            <FiUpload /> {preview ? "Change image" : "Upload image"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                readImage(e.target.files?.[0], (url) => {
                  setNewImage(url);
                  setRemoveImage(false);
                });
                e.target.value = "";
              }}
            />
          </label>
          {preview ? (
            <button
              onClick={() => {
                setNewImage(null);
                setRemoveImage(Boolean(imageUrl));
              }}
              className="inline-flex items-center gap-1 text-[13px] font-Poppins text-red-500"
            >
              <FiX /> Remove
            </button>
          ) : null}
        </div>
      </div>
      <div className="flex justify-end pt-1">
        <button onClick={save} disabled={saving} className={primaryBtn}>
          {saving ? "Saving…" : "Save About page"}
        </button>
      </div>
    </div>
  );
};

/* ---------------------------- Team members ---------------------------- */

interface MemberForm {
  id: string | null;
  name: string;
  role: string;
  bio: string;
  order: string;
  isPublished: boolean;
  photoUrl: string | null;
  newPhoto: string | null;
  removePhoto: boolean;
}

const blankMember = (order: number): MemberForm => ({
  id: null,
  name: "",
  role: "",
  bio: "",
  order: String(order),
  isPublished: true,
  photoUrl: null,
  newPhoto: null,
  removePhoto: false,
});

const TeamManager = () => {
  const { data, isLoading, refetch } = useGetAdminTeamMembersQuery(undefined, { refetchOnMountOrArgChange: true });
  const [createMember, { isLoading: creating }] = useCreateTeamMemberMutation();
  const [updateMember, { isLoading: updating }] = useUpdateTeamMemberMutation();
  const [deleteMember] = useDeleteTeamMemberMutation();

  const [form, setForm] = useState<MemberForm | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const members = data?.members ?? [];
  const patch = (changes: Partial<MemberForm>) => setForm((f) => (f ? { ...f, ...changes } : f));

  const edit = (m: TeamMember) =>
    setForm({
      id: m._id,
      name: m.name,
      role: m.role ?? "",
      bio: m.bio ?? "",
      order: String(m.order ?? 0),
      isPublished: m.isPublished,
      photoUrl: m.photo?.url ?? null,
      newPhoto: null,
      removePhoto: false,
    });

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) return toast.error("Enter a name.");
    const payload: TeamMemberPayload = {
      name: form.name.trim(),
      role: form.role.trim(),
      bio: form.bio.trim(),
      order: Number(form.order) || 0,
      isPublished: form.isPublished,
    };
    if (form.newPhoto) payload.photo = form.newPhoto;
    else if (form.removePhoto) payload.photo = null;
    try {
      if (form.id) await updateMember({ id: form.id, data: payload }).unwrap();
      else await createMember(payload).unwrap();
      toast.success(form.id ? "Team member updated" : "Team member added");
      setForm(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not save team member");
    }
  };

  const togglePublished = async (m: TeamMember) => {
    try {
      await updateMember({ id: m._id, data: { isPublished: !m.isPublished } }).unwrap();
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not update team member");
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMember(deleteId).unwrap();
      toast.success("Team member deleted.");
      setDeleteId(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not delete team member");
    }
  };

  if (isLoading) return <Loader />;
  const photoPreview = form ? form.newPhoto ?? (form.removePhoto ? null : form.photoUrl) : null;
  const nextOrder = members.length ? Math.max(...members.map((m) => m.order ?? 0)) + 1 : 1;

  return (
    <div className={`${card} overflow-hidden`}>
      <div className="px-5 py-4 border-b border-surface-100 dark:border-surface-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-Poppins font-semibold text-navy dark:text-white">Our team</h2>
          <p className="text-[13px] font-Poppins text-surface-500 dark:text-surface-400">
            Members shown in the “Our team” section of the About page, sorted by order.
          </p>
        </div>
        <button onClick={() => setForm(blankMember(nextOrder))} className={primaryBtn}>
          <AiOutlinePlus /> Add member
        </button>
      </div>

      {members.length === 0 ? (
        <div className="p-10 text-center text-[14px] font-Poppins text-surface-400">
          No team members yet. Add one to show the “Our team” section.
        </div>
      ) : (
        <div className="divide-y divide-surface-100 dark:divide-surface-800">
          {members.map((m) => (
            <div key={m._id} className="flex items-center gap-4 px-5 py-3">
              <span className="w-8 text-[13px] font-Poppins text-surface-400">{m.order}</span>
              {m.photo?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.photo.url} alt={m.name} className="w-11 h-11 rounded-full object-cover" />
              ) : (
                <div className="w-11 h-11 rounded-full bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
                  <FiUser className="text-surface-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-Poppins font-medium text-navy dark:text-white truncate">{m.name}</p>
                <p className="text-[12.5px] font-Poppins text-surface-400 truncate">{m.role || "—"}</p>
              </div>
              <button
                onClick={() => togglePublished(m)}
                className={`px-3 py-1 rounded-full text-[12px] font-Poppins font-semibold ${
                  m.isPublished
                    ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                    : "bg-surface-100 text-surface-500 dark:bg-surface-800"
                }`}
                title="Click to toggle"
              >
                {m.isPublished ? "Published" : "Hidden"}
              </button>
              <button onClick={() => edit(m)} className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800" title="Edit">
                <AiOutlineEdit className="text-brand-600 dark:text-brand-400" size={17} />
              </button>
              <button onClick={() => setDeleteId(m._id)} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30" title="Delete">
                <AiOutlineDelete className="text-red-500" size={17} />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Edit team member" : "Add team member"} maxWidth="xl">
        {form ? (
          <div className="space-y-3">
            <div className="flex items-center gap-4">
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoPreview} alt="Photo" className="w-16 h-16 rounded-full object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
                  <FiUser size={22} className="text-surface-400" />
                </div>
              )}
              <label className={uploadBtn}>
                <FiUpload /> {photoPreview ? "Change photo" : "Upload photo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    readImage(e.target.files?.[0], (url) => patch({ newPhoto: url, removePhoto: false }));
                    e.target.value = "";
                  }}
                />
              </label>
              {photoPreview ? (
                <button
                  onClick={() => patch({ newPhoto: null, removePhoto: Boolean(form.photoUrl) })}
                  className="inline-flex items-center gap-1 text-[13px] font-Poppins text-red-500"
                >
                  <FiX /> Remove
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_90px] gap-3">
              <div>
                <label className={label}>Name *</label>
                <input className={input} value={form.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
              </div>
              <div>
                <label className={label}>Role</label>
                <input className={input} value={form.role} maxLength={80} placeholder="Physics Teacher" onChange={(e) => patch({ role: e.target.value })} />
              </div>
              <div>
                <label className={label}>Order</label>
                <input className={input} inputMode="numeric" value={form.order} onChange={(e) => patch({ order: e.target.value.replace(/[^\d-]/g, "") })} />
              </div>
            </div>
            <div>
              <label className={label}>Short bio (optional)</label>
              <textarea
                className={`${input} min-h-[80px]`}
                value={form.bio}
                maxLength={400}
                placeholder="Experience, qualification or a short note"
                onChange={(e) => patch({ bio: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-[13.5px] font-Poppins text-surface-700 dark:text-surface-300">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => patch({ isPublished: e.target.checked })} />
              Published (visible on the About page)
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setForm(null)} className={secondaryBtn}>
                Cancel
              </button>
              <button onClick={save} disabled={creating || updating} className={primaryBtn}>
                {creating || updating ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={Boolean(deleteId)} onClose={() => setDeleteId(null)} title="Delete team member?" maxWidth="sm">
        <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300 mb-5">
          This member will be removed from the About page. This can&apos;t be undone.
        </p>
        <div className="flex justify-end gap-3">
          <button onClick={() => setDeleteId(null)} className={secondaryBtn}>
            Cancel
          </button>
          <button
            onClick={confirmDelete}
            className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-red-600 hover:bg-red-700"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};

const AdminAbout = () => (
  <div className="mt-[120px]">
    <div className="mx-auto max-w-[1100px] p-6 space-y-5">
      <div>
        <h1 className="text-[22px] font-Poppins font-semibold text-navy dark:text-white">About &amp; Our Team</h1>
        <p className="text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
          Everything here appears on the public About page.
        </p>
      </div>
      <AboutEditor />
      <TeamManager />
    </div>
  </div>
);

export default AdminAbout;

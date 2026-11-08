import React, { useEffect, useState } from "react";
import { AiOutlineDelete, AiOutlineMail } from "react-icons/ai";
import Loader from "../../Loader/Loader";
import { format } from "timeago.js";
import {
  useDeleteUserMutation,
  useGetAllUsersQuery,
  useUpdateUserRoleMutation,
} from "@/redux/features/user/userApi";
import { toast } from "react-hot-toast";
import Modal from "../../ui/Modal";
import UserStudyModal from "./UserStudyModal";
import UserSessionsModal from "./UserSessionsModal";
import { FiLogOut } from "react-icons/fi";
import { useGetUserStudyAnalyticsQuery } from "@/redux/features/analytics/analyticsApi";
import { AiOutlineEye } from "react-icons/ai";

type Props = {
  isTeam?: boolean;
};

const AllUsers = ({ isTeam }: Props) => {
  const [active, setActive] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("admin");
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [studyUserId, setStudyUserId] = useState<string | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const PER_PAGE = 15;

  const { data: studyData, isLoading: studyLoading } =
    useGetUserStudyAnalyticsQuery(studyUserId ?? "", {
      skip: !studyUserId,
    });

  const [updateUserRole, { error: updateError, isSuccess }] =
    useUpdateUserRoleMutation();
  const { isLoading, data, refetch } = useGetAllUsersQuery(
    {},
    { refetchOnMountOrArgChange: true },
  );
  const [deleteUser, { isSuccess: deleteSuccess, error: deleteError }] =
    useDeleteUserMutation({});

  useEffect(() => {
    if (updateError) {
      if ("data" in updateError) {
        toast.error((updateError as any).data.message);
      }
    }
    if (isSuccess) {
      refetch();
      toast.success("User role updated.");
      setActive(false);
    }
    if (deleteSuccess) {
      refetch();
      toast.success("User deleted.");
      setOpen(false);
    }
    if (deleteError) {
      if ("data" in deleteError) {
        toast.error((deleteError as any).data.message);
      }
    }
  }, [updateError, isSuccess, deleteSuccess, deleteError]);

  const rawRows: any[] = [];
  if (data?.users) {
    const items = isTeam
      ? data.users.filter((u: any) => u.role === "admin")
      : data.users;
    items.forEach((item: any) => {
      rawRows.push({
        id: item._id,
        name: item.name,
        email: item.email,
        phone: item.phone || "",
        role: item.role,
        courses: item.courses.length,
        created_at: format(item.createdAt),
      });
    });
  }

  const filtered = rawRows.filter(
    (r) =>
      r.name?.toLowerCase().includes(search.toLowerCase()) ||
      r.email?.toLowerCase().includes(search.toLowerCase()) ||
      r.phone?.includes(search.trim()),
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const handleSubmit = async () => {
    await updateUserRole({ email, role });
  };

  const handleDelete = async () => {
    await deleteUser(userId);
  };

  if (isLoading) return <Loader />;

  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1400px] p-6">
        {isTeam && (
          <div className="flex justify-end mb-6">
            <button
              className="px-5 py-2.5 rounded-xl text-[14px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 transition-colors"
              onClick={() => setActive(true)}
            >
              Add Team Member
            </button>
          </div>
        )}

        <div className="rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none overflow-hidden">
          <div className="p-4 border-b border-surface-100 dark:border-surface-800">
            <input
              type="text"
              placeholder="Search name, email or phone…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-72 px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Name
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Email
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Phone
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Role
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Courses
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Joined
                  </th>
                  <th className="text-center px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="text-center py-12 text-surface-400 font-Poppins text-[14px]"
                    >
                      No users found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-surface-50 dark:border-surface-800/60 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-[13.5px] font-Poppins font-medium text-navy dark:text-white">
                        {row.name}
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
                        {row.email}
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400 whitespace-nowrap">
                        {row.phone ? (
                          <a href={`tel:${row.phone}`} className="hover:text-brand-600">
                            {row.phone}
                          </a>
                        ) : (
                          <span className="text-surface-300 dark:text-surface-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold uppercase ${
                            row.role === "admin"
                              ? "bg-accent-100 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300"
                              : "bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
                          }`}
                        >
                          {row.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-600 dark:text-surface-300">
                        {row.courses}
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-400">
                        {row.created_at}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => setStudyUserId(row.id)}
                            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="View study analytics"
                          >
                            <AiOutlineEye
                              size={17}
                              className="text-brand-600 dark:text-brand-400"
                            />
                          </button>
                          <button
                            onClick={() => setSessionUserId(row.id)}
                            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="Login sessions (log out a stuck device)"
                          >
                            <FiLogOut
                              size={16}
                              className="text-amber-600 dark:text-amber-400"
                            />
                          </button>
                          <a
                            href={`mailto:${row.email}`}
                            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="Send email"
                          >
                            <AiOutlineMail
                              size={17}
                              className="text-brand-600 dark:text-brand-400"
                            />
                          </a>
                          <button
                            onClick={() => {
                              setOpen(true);
                              setUserId(row.id);
                            }}
                            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            title="Delete user"
                          >
                            <AiOutlineDelete
                              size={17}
                              className="text-red-500 dark:text-red-400"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100 dark:border-surface-800">
            <span className="text-[13px] font-Poppins text-surface-400">
              {filtered.length} {filtered.length === 1 ? "user" : "users"}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins font-medium text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40 transition-colors"
              >
                Previous
              </button>
              <span className="px-3 py-1.5 text-[13px] font-Poppins text-surface-500">
                {page}/{totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins font-medium text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Member Modal */}
      <Modal open={active} onClose={() => setActive(false)} title="Add Team Member">
        <div className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter email…"
            className="w-full px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors"
          >
            <option value="admin">Admin</option>
            <option value="user">User</option>
          </select>
          <button
            onClick={handleSubmit}
            className="w-full py-2.5 rounded-xl text-[14px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 transition-colors"
          >
            Submit
          </button>
        </div>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal open={open} onClose={() => setOpen(false)} title="Delete User">
        <div>
          <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300">
            Are you sure you want to delete this user? This action cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-3 mt-6">
            <button
              onClick={() => setOpen(false)}
              className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
      {/* Login sessions Modal */}
      <Modal
        open={Boolean(sessionUserId)}
        onClose={() => setSessionUserId(null)}
        title="Login sessions"
        maxWidth="lg"
      >
        {sessionUserId ? <UserSessionsModal userId={sessionUserId} /> : null}
      </Modal>
    {/* Study Analytics Modal */}
      <Modal
        open={Boolean(studyUserId)}
        onClose={() => setStudyUserId(null)}
        title="User Study Progress"
        maxWidth="lg"
      >
        {studyUserId ? (
          <UserStudyModal
            userId={studyUserId}
            data={studyData?.success ? studyData : undefined}
            isLoading={studyLoading}
          />
        ) : null}
      </Modal>
    </div>
  );
};

export default AllUsers;
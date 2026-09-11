import React, { useEffect, useState } from "react";
import { AiOutlineDelete } from "react-icons/ai";
import { FiEdit2 } from "react-icons/fi";
import {
  useDeleteCourseMutation,
  useGetAllCoursesQuery,
} from "@/redux/features/courses/coursesApi";
import Loader from "../../Loader/Loader";
import { format } from "timeago.js";
import { toast } from "react-hot-toast";
import Link from "next/link";
import Modal from "../../ui/Modal";

const AllCourses = () => {
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const PER_PAGE = 15;

  const { isLoading, data, refetch } = useGetAllCoursesQuery(
    {},
    { refetchOnMountOrArgChange: true },
  );
  const [deleteCourse, { isSuccess, error }] = useDeleteCourseMutation({});

  useEffect(() => {
    if (isSuccess) {
      setOpen(false);
      refetch();
      toast.success("Course Deleted Successfully");
    }
    if (error) {
      if ("data" in error) {
        toast.error((error as any).data.message);
      }
    }
  }, [isSuccess, error, refetch]);

  const rawRows: any[] = [];
  data?.courses?.forEach((item: any) => {
    rawRows.push({
      id: item._id,
      title: item.name,
      ratings: item.ratings,
      purchased: item.purchased,
      created_at: format(item.createdAt),
    });
  });

  const filtered = rawRows.filter((r) =>
    r.title?.toLowerCase().includes(search.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const handleDelete = async () => {
    await deleteCourse(courseId);
  };

  if (isLoading) return <Loader />;

  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1400px] p-6">
        <div className="rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none overflow-hidden">
          <div className="p-4 border-b border-surface-100 dark:border-surface-800">
            <input
              type="text"
              placeholder="Search courses..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-72 px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-surface-900 focus:border-brand-500 outline-none transition-colors"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Course Title
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Ratings
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Purchased
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Created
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
                      colSpan={5}
                      className="text-center py-12 text-surface-400 font-Poppins text-[14px]"
                    >
                      No courses found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-surface-50 dark:border-surface-800/60 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-[13.5px] font-Poppins font-medium text-surface-900 dark:text-white">
                        {row.title}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                          {Number(row.ratings || 0).toFixed(1)} ★
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-600 dark:text-surface-300">
                        {row.purchased}
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-400">
                        {row.created_at}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <Link
                            href={`/admin/edit-course/${row.id}`}
                            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="Edit course"
                          >
                            <FiEdit2
                              size={17}
                              className="text-brand-600 dark:text-brand-400"
                            />
                          </Link>
                          <button
                            onClick={() => {
                              setOpen(true);
                              setCourseId(row.id);
                            }}
                            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            title="Delete course"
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
              {filtered.length} {filtered.length === 1 ? "course" : "courses"}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins font-medium text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40 transition-colors"
              >
                Prev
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

      <Modal open={open} onClose={() => setOpen(false)} title="Delete Course">
        <div>
          <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300">
            Are you sure you want to delete this course? This action cannot be undone.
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
    </div>
  );
};

export default AllCourses;
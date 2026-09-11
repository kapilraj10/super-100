import React, { useEffect, useState } from "react";
import { AiOutlineMail } from "react-icons/ai";
import { useGetAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import Loader from "../../Loader/Loader";
import { format } from "timeago.js";
import { useGetAllOrdersQuery } from "@/redux/features/orders/ordersApi";
import { useGetAllUsersQuery } from "@/redux/features/user/userApi";

type Props = {
  isDashboard?: boolean;
};

const AllInvoices = ({ isDashboard }: Props) => {
  const { isLoading, data } = useGetAllOrdersQuery({});
  const { data: usersData } = useGetAllUsersQuery({});
  const { data: coursesData } = useGetAllCoursesQuery({});
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const PER_PAGE = isDashboard ? 5 : 15;

  const [orderData, setOrderData] = useState<any[]>([]);

  useEffect(() => {
    if (data) {
      const temp = data.orders.map((item: any) => {
        const user = usersData?.users.find(
          (user: any) => user._id === item.userId,
        );
        const course = coursesData?.courses.find(
          (course: any) => course._id === item.courseId,
        );
        return {
          id: item._id,
          userName: user?.name,
          userEmail: user?.email,
          title: course?.name,
          price: "$" + course?.price,
          created_at: format(item.createdAt),
        };
      });
      setOrderData(temp);
    }
  }, [data, usersData, coursesData]);

  const filtered = orderData.filter(
    (r) =>
      r.userName?.toLowerCase().includes(search.toLowerCase()) ||
      r.userEmail?.toLowerCase().includes(search.toLowerCase()) ||
      r.title?.toLowerCase().includes(search.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  if (isLoading) return <Loader />;

  return (
    <div className={isDashboard ? "" : "mt-[120px]"}>
      <div className={`mx-auto max-w-[1400px] ${isDashboard ? "" : "p-6"}`}>
        <div className="rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none overflow-hidden">
          {!isDashboard && (
            <div className="p-4 border-b border-surface-100 dark:border-surface-800">
              <input
                type="text"
                placeholder="Search invoices..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-72 px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-surface-900 focus:border-brand-500 outline-none transition-colors"
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Name
                  </th>
                  {!isDashboard && (
                    <>
                      <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                        Email
                      </th>
                      <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                        Course
                      </th>
                    </>
                  )}
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Price
                  </th>
                  {isDashboard ? (
                    <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                      Date
                    </th>
                  ) : (
                    <th className="text-center px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                      Mail
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isDashboard ? 3 : 5}
                      className="text-center py-8 text-surface-400 font-Poppins text-[14px]"
                    >
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-surface-50 dark:border-surface-800/60 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-[13.5px] font-Poppins font-medium text-surface-900 dark:text-white">
                        {row.userName}
                      </td>
                      {!isDashboard && (
                        <>
                          <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
                            {row.userEmail}
                          </td>
                          <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-600 dark:text-surface-300">
                            {row.title}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3 text-[13.5px] font-Poppins font-semibold text-brand-600 dark:text-brand-400">
                        {row.price}
                      </td>
                      {isDashboard ? (
                        <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-400">
                          {row.created_at}
                        </td>
                      ) : (
                        <td className="px-4 py-3 text-center">
                          <a
                            href={`mailto:${row.userEmail}`}
                            className="inline-block p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="Send email"
                          >
                            <AiOutlineMail
                              size={17}
                              className="text-brand-600 dark:text-brand-400"
                            />
                          </a>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!isDashboard && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100 dark:border-surface-800">
              <span className="text-[13px] font-Poppins text-surface-400">
                {filtered.length} {filtered.length === 1 ? "invoice" : "invoices"}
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
          )}
        </div>
      </div>
    </div>
  );
};

export default AllInvoices;
"use client";
import React, { useEffect, useState } from "react";
import { DataGrid } from "@mui/x-data-grid";
import { Box, Button, Modal } from "@mui/material";
import { AiOutlineDelete } from "react-icons/ai";
import { useTheme } from "next-themes";
import { FiEdit2 } from "react-icons/fi";
import {
  useDeleteQuizMutation,
  useEditQuizMutation,
  useGetAdminQuizzesQuery,
} from "@/redux/features/quiz/quizzesApi";
import Loader from "../../Loader/Loader";
import { format } from "timeago.js";
import { styles } from "@/app/styles/style";
import { toast } from "react-hot-toast";
import Link from "next/link";

type Props = {};

const AdminQuizzes = (props: Props) => {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const [quizId, setQuizId] = useState("");
  const { isLoading, data, refetch } = useGetAdminQuizzesQuery(
    undefined,
    { refetchOnMountOrArgChange: true }
  );
  const [deleteQuiz, { isSuccess, error }] = useDeleteQuizMutation({});
  const [editQuiz, { isSuccess: editSuccess }] = useEditQuizMutation({});

  const columns = [
    { field: "id", headerName: "ID", flex: 0.4 },
    { field: "title", headerName: "Quiz Title", flex: 1 },
    { field: "category", headerName: "Category", flex: 0.6 },
    { field: "difficulty", headerName: "Difficulty", flex: 0.5 },
    { field: "questions", headerName: "Qns", flex: 0.4 },
    { field: "duration", headerName: "Mins", flex: 0.4 },
    { field: "totalMarks", headerName: "Marks", flex: 0.5 },
    {
      field: "premium",
      headerName: "Premium",
      flex: 0.5,
      renderCell: (params: any) => {
        const isPremium = params.row.is_premium;
        return (
          <span
            className={`px-2 py-1 rounded text-[12px] font-semibold ${
              isPremium
                ? "bg-purple-100 text-purple-700"
                : "bg-green-100 text-green-700"
            }`}
          >
            {isPremium ? "PAID" : "FREE"}
          </span>
        );
      },
    },
    {
      field: "active",
      headerName: "Active",
      flex: 0.5,
      renderCell: (params: any) => {
        const isActive = params.row.is_active;
        return (
          <span
            className={`px-2 py-1 rounded text-[12px] font-semibold ${
              isActive
                ? "bg-green-100 text-green-700"
                : "bg-red-100 text-red-700"
            }`}
          >
            {isActive ? "ACTIVE" : "HIDDEN"}
          </span>
        );
      },
    },
    { field: "created_at", headerName: "Created At", flex: 0.6 },
    {
      field: "  ",
      headerName: "Edit",
      flex: 0.2,
      renderCell: (params: any) => {
        return (
          <>
            <Link href={`/admin/edit-quiz/${params.row.id}`}>
              <FiEdit2 className="dark:text-white text-black" size={20} />
            </Link>
          </>
        );
      },
    },
    {
      field: " ",
      headerName: "Delete",
      flex: 0.2,
      renderCell: (params: any) => {
        return (
          <>
            <Button
              onClick={() => {
                setOpen(!open);
                setQuizId(params.row.id);
              }}
            >
              <AiOutlineDelete
                className="dark:text-white text-black"
                size={20}
              />
            </Button>
          </>
        );
      },
    },
  ];

  const rows: any[] = [];

  {
    data &&
      data.quizzes.forEach((item: any) => {
        rows.push({
          id: item._id,
          title: item.title,
          category: item.category,
          difficulty: item.difficulty,
          questions: item.questionCount ?? item.questions?.length ?? 0,
          duration: item.durationMinutes,
          totalMarks: item.totalMarks,
          is_premium: item.isPremium,
          is_active: item.isActive,
          created_at: format(item.createdAt),
        });
      });
  }

  useEffect(() => {
    if (isSuccess) {
      setOpen(false);
      refetch();
      toast.success("Quiz Deleted Successfully");
    }
    if (editSuccess) {
      refetch();
      toast.success("Quiz Updated Successfully");
    }
    if (error) {
      if ("data" in error) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
  }, [isSuccess, error, editSuccess, refetch]);

  const handleDelete = async () => {
    const id = quizId;
    await deleteQuiz(id);
  };

  const togglePremium = async (row: any) => {
    await editQuiz({
      id: row.id,
      data: { isPremium: !row.is_premium },
    });
  };

  const toggleActive = async (row: any) => {
    await editQuiz({
      id: row.id,
      data: { isActive: !row.is_active },
    });
  };

  return (
    <div className="mt-[120px]">
      {isLoading ? (
        <Loader />
      ) : (
        <Box m="20px">
          <Box
            display="flex"
            justifyContent="space-between"
            alignItems="center"
            mb="20px"
          >
            <h1 className="text-[22px] font-Poppins font-semibold text-black dark:text-white">
              Quiz Management
            </h1>
            <div className="flex gap-3">
              <Link
                href="/admin/create-quiz"
                className="bg-[#2190ff] text-white px-4 py-2 rounded text-[14px] font-Poppins"
              >
                + Create Quiz
              </Link>
              <Link
                href="/admin/bulk-import-quiz"
                className="bg-purple-600 text-white px-4 py-2 rounded text-[14px] font-Poppins"
              >
                Excel Import
              </Link>
            </div>
          </Box>
          <Box
            m="40px 0 0 0"
            height="70vh"
            sx={{
              "& .MuiDataGrid-root": {
                border: "none",
                outline: "none",
              },
              "& .css-pqjvzy-MuiSvgIcon-root-MuiSelect-icon": {
                color: theme === "dark" ? "#fff" : "#000",
              },
              "& .MuiDataGrid-sortIcon": {
                color: theme === "dark" ? "#fff" : "#000",
              },
              "& .MuiDataGrid-row": {
                color: theme === "dark" ? "#fff" : "#000",
                borderBottom:
                  theme === "dark"
                    ? "1px solid #ffffff30!important"
                    : "1px solid #ccc!important",
              },
              "& .MuiTablePagination-root": {
                color: theme === "dark" ? "#fff" : "#000",
              },
              "& .MuiDataGrid-cell": {
                borderBottom: "none!important",
              },
              "& .MuiDataGrid-columnHeaders": {
                backgroundColor: theme === "dark" ? "#3e4396" : "#A4A9FC",
                borderBottom: "none",
                color: theme === "dark" ? "#fff" : "#000",
              },
              "& .MuiDataGrid-virtualScroller": {
                backgroundColor: theme === "dark" ? "#1F2A40" : "#F2F0F0",
              },
              "& .MuiDataGrid-footerContainer": {
                color: theme === "dark" ? "#fff" : "#000",
                borderTop: "none",
                backgroundColor: theme === "dark" ? "#3e4396" : "#A4A9FC",
              },
              "& .MuiCheckbox-root": {
                color:
                  theme === "dark" ? `#b7ebde !important` : `#000 !important`,
              },
            }}
          >
            <DataGrid
              checkboxSelection
              rows={rows}
              columns={columns}
              getRowHeight={() => "auto"}
            />
          </Box>

          <div className="mt-4 flex gap-6 text-[14px] font-Poppins text-black dark:text-white flex-wrap">
            <label className="flex items-center gap-2">
              Toggle {" "}
              <select
                className="border rounded px-2 py-1 bg-transparent text-black dark:text-white dark:bg-slate-800"
                onChange={async (e) => {
                  const row = rows.find((r) => r.id === e.target.value);
                  if (row) await togglePremium(row);
                }}
                defaultValue=""
              >
                <option value="" disabled>
                  Premium (PAID/FREE)...
                </option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Toggle{" "}
              <select
                className="border rounded px-2 py-1 bg-transparent text-black dark:text-white dark:bg-slate-800"
                onChange={async (e) => {
                  const row = rows.find((r) => r.id === e.target.value);
                  if (row) await toggleActive(row);
                }}
                defaultValue=""
              >
                <option value="" disabled>
                  Active (show/hide)...
                </option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {open && (
            <Modal
              open={open}
              onClose={() => setOpen(!open)}
              aria-labelledby="modal-modal-title"
              aria-describedby="modal-modal-description"
            >
              <Box className="absolute top-[50%] left-[50%] -translate-x-1/2 -translate-y-1/2 w-[450px] bg-white dark:bg-slate-900 rounded-[8px] shadow p-4 outline-none">
                <h1 className={`${styles.title}`}>
                  Are you sure you want to delete this quiz?
                </h1>
                <div className="flex w-full items-center justify-between mb-6 mt-4">
                  <div
                    className={`${styles.button} !w-[120px] h-[30px] bg-[#47d097]`}
                    onClick={() => setOpen(!open)}
                  >
                    Cancel
                  </div>
                  <div
                    className={`${styles.button} !w-[120px] h-[30px] bg-[#d63f3f]`}
                    onClick={handleDelete}
                  >
                    Delete
                  </div>
                </div>
              </Box>
            </Modal>
          )}
        </Box>
      )}
    </div>
  );
};

export default AdminQuizzes;
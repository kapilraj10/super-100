"use client";
import { styles } from "@/app/styles/style";
import { useGetMeetingsQuery } from "@/redux/features/liveclass/meetingApi";
import { useGetAdminQuizzesQuery } from "@/redux/features/quiz/quizzesApi";
import React, { FC } from "react";
import { IoCheckmarkCircle, IoEllipseOutline } from "react-icons/io5";

type Props = {
  linkedLiveClasses: string[];
  setLinkedLiveClasses: (ids: string[]) => void;
  linkedQuizzes: string[];
  setLinkedQuizzes: (ids: string[]) => void;
  active: number;
  setActive: (active: number) => void;
};

function toggleId(list: string[], id: string, setter: (next: string[]) => void) {
  if (list.includes(id)) {
    setter(list.filter((item) => item !== id));
  } else {
    setter([...list, id]);
  }
}

const CourseLinks: FC<Props> = ({
  linkedLiveClasses,
  setLinkedLiveClasses,
  linkedQuizzes,
  setLinkedQuizzes,
  active,
  setActive,
}) => {
  const { data: liveData, isLoading: liveLoading } = useGetMeetingsQuery(
    undefined,
    { refetchOnMountOrArgChange: true }
  );
  const { data: quizData, isLoading: quizLoading } = useGetAdminQuizzesQuery(
    undefined
  );

  const liveClasses = liveData?.meetings ?? [];
  const quizzes = quizData?.quizzes ?? [];

  const handleSubmit = (e: any) => {
    e.preventDefault();
    setActive(active + 1);
  };

  return (
    <div className="w-[80%] m-auto mt-24">
      <form onSubmit={handleSubmit} className={`${styles.label}`}>
        <div className="flex items-center justify-between flex-wrap">
          <h1 className={`${styles.label} !text-[28px] !text-brand-600`}>
            Link Live Classes &amp; Quizzes
          </h1>
          <span className="text-[14px] text-surface-400">
            Linked items unlock after a student enrolls in this course.
          </span>
        </div>

        {/* ───────── Live classes ───────── */}
        <div className="mt-6">
          <label className={styles.label}>Live classes</label>
          {liveLoading ? (
            <p className="text-[14px] text-surface-400 pt-2">Loading live classes…</p>
          ) : liveClasses.length === 0 ? (
            <p className="text-[14px] text-surface-400 pt-2">
              No live classes yet — create one from the Live Classes page first.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              {liveClasses.map((lc: any) => {
                const selected = linkedLiveClasses.includes(lc._id);
                return (
                  <div
                    key={lc._id}
                    onClick={() => toggleId(linkedLiveClasses, lc._id, setLinkedLiveClasses)}
                    className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer transition ${
                      selected
                        ? "border-brand-600 bg-brand-50"
                        : "border-[#00000026] dark:border-white/20 bg-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {selected ? (
                        <IoCheckmarkCircle className="text-[22px] text-brand-600" />
                      ) : (
                        <IoEllipseOutline className="text-[22px] text-surface-400" />
                      )}
                      <div>
                        <p className="font-Poppins text-[15px]">{lc.title}</p>
                        <p className="text-[12px] text-surface-500">
                          {lc.status} ·{" "}
                          {new Date(lc.scheduledAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ───────── Quizzes ───────── */}
        <div className="mt-8">
          <label className={styles.label}>Quizzes</label>
          {quizLoading ? (
            <p className="text-[14px] text-surface-400 pt-2">Loading quizzes…</p>
          ) : quizzes.length === 0 ? (
            <p className="text-[14px] text-surface-400 pt-2">
              No quizzes yet — create one from the Quizzes page first.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              {quizzes.map((q: any) => {
                const selected = linkedQuizzes.includes(q._id);
                return (
                  <div
                    key={q._id}
                    onClick={() => toggleId(linkedQuizzes, q._id, setLinkedQuizzes)}
                    className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer transition ${
                      selected
                        ? "border-brand-600 bg-brand-50"
                        : "border-[#00000026] dark:border-white/20 bg-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {selected ? (
                        <IoCheckmarkCircle className="text-[22px] text-brand-600" />
                      ) : (
                        <IoEllipseOutline className="text-[22px] text-surface-400" />
                      )}
                      <div>
                        <p className="font-Poppins text-[15px]">{q.title}</p>
                        <p className="text-[12px] text-surface-500">
                          {q.category} · {q.questionCount ?? q.questions?.length ?? 0} questions
                          {q.isPremium ? " · Premium" : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="mt-6 text-[13px] text-surface-400">
          Selected: {linkedLiveClasses.length} live class(es), {linkedQuizzes.length}{" "}
          quiz(zes)
        </p>

        <div className="w-full flex items-center justify-between flex-wrap mt-8 mb-5">
          <input
            type="button"
            value="Prev"
            onClick={() => setActive(active - 1)}
            className="w-full md:w-[180px] h-[40px] bg-surface-800 text-center text-[#fff] rounded cursor-pointer"
          />
          <input
            type="submit"
            value="Next"
            className="w-full md:w-[180px] h-[40px] bg-brand-600 text-center text-[#fff] rounded cursor-pointer"
          />
        </div>
      </form>
    </div>
  );
};

export default CourseLinks;
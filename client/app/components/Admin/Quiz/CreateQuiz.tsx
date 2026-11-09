"use client";
import React, { FC, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  useCreateQuizMutation,
  useGetAdminQuizzesQuery,
} from "@/redux/features/quiz/quizzesApi";
import { useRouter } from "next/navigation";
import { useQuizCategories } from "./quizCategories";
import QuizCategorySelect from "./QuizCategorySelect";
import QuestionsEditor, {
  FormQuestion,
  emptyQuestion,
  toPayloadQuestions,
  validateQuestions,
} from "./QuestionsEditor";

type Props = {};

const CreateQuiz: FC<Props> = () => {
  const router = useRouter();
  const categories = useQuizCategories();
  const [createQuiz, { isLoading, isSuccess, error }] =
    useCreateQuizMutation();
  const { refetch: refetchAdmin } = useGetAdminQuizzesQuery(undefined, {
    skip: true,
  });

  const [quizMeta, setQuizMeta] = useState({
    title: "",
    description: "",
    category: "",
    examType: "CEE",
    unit: "",
    type: "Quiz",
    mockDate: "",
    difficulty: "medium",
    durationMinutes: 15,
    isPremium: false,
    negativeMarking: false,
    isActive: true,
  });
  const [questions, setQuestions] = useState<FormQuestion[]>([emptyQuestion()]);

  const handleMetaChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target as HTMLInputElement;
    setQuizMeta((prev) => ({
      ...prev,
      [name]:
        type === "checkbox"
          ? (e.target as HTMLInputElement).checked
          : value,
    }));
  };

  const validate = (): string | null => {
    if (!quizMeta.title.trim()) return "Quiz title is required";
    if (!quizMeta.description.trim()) return "Description is required";
    if (!categories.includes(quizMeta.category))
      return "Please select a category";
    if (quizMeta.type === "Mock" && !quizMeta.mockDate)
      return "Please choose the date for this mock test";
    return validateQuestions(questions);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const payload = {
      ...quizMeta,
      durationMinutes: Number(quizMeta.durationMinutes),
      questions: toPayloadQuestions(questions),
    };

    await createQuiz(payload);
  };

  React.useEffect(() => {
    if (isSuccess) {
      toast.success("Quiz created.");
      refetchAdmin();
      router.push("/admin/quizzes");
    }
    if (error) {
      const err = error as any;
      toast.error(err?.data?.message || "Could not create quiz");
    }
  }, [isSuccess, error, refetchAdmin, router]);

  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      <h1 className={`${styles.heading3}`}>Create quiz</h1>
      <p className="pb-5 text-[15px] text-black dark:text-white">
        Build a quiz manually, then choose Free or Paid (premium) &amp; Active.
        To add many questions at once, use Excel import instead.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={`${styles.label}`}>Title *</label>
            <input
              name="title"
              className={`${styles.input}`}
              value={quizMeta.title}
              onChange={handleMetaChange}
              placeholder="e.g. Chemistry CEE Mock Test 1"
            />
          </div>
          <div className="md:col-span-2">
            <label className={`${styles.label}`}>Description *</label>
            <textarea
              name="description"
              className={`${styles.input} !h-[80px]`}
              value={quizMeta.description}
              onChange={handleMetaChange}
              placeholder="What topics does this quiz cover?"
            />
          </div>
          <QuizCategorySelect
            value={quizMeta.category}
            unit={quizMeta.unit}
            onChange={(patch) => setQuizMeta((prev) => ({ ...prev, ...patch }))}
          />
          <div>
            <label className={`${styles.label}`}>Quiz type</label>
            <select
              name="type"
              className={`${styles.input}`}
              value={quizMeta.type}
              onChange={handleMetaChange}
            >
              <option value="Quiz">Quiz</option>
              <option value="Exam">Exam</option>
              <option value="Mock">Mock Test</option>
            </select>
          </div>
          {quizMeta.type === "Mock" && (
            <div>
              <label className={`${styles.label}`}>Mock test date *</label>
              <input
                name="mockDate"
                type="date"
                min={new Date().toLocaleDateString("en-CA")}
                className={`${styles.input}`}
                value={quizMeta.mockDate}
                onChange={handleMetaChange}
              />
              <p className="mt-1 text-[12px] text-surface-500">
                Students can take this test on this date only (Nepal time).
              </p>
            </div>
          )}
          <div>
            <label className={`${styles.label}`}>Exam type</label>
            <input
              name="examType"
              className={`${styles.input}`}
              value={quizMeta.examType}
              onChange={handleMetaChange}
              placeholder="CEE"
            />
          </div>
          <div>
            <label className={`${styles.label}`}>Difficulty</label>
            <select
              name="difficulty"
              className={`${styles.input}`}
              value={quizMeta.difficulty}
              onChange={handleMetaChange}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div>
            <label className={`${styles.label}`}>Duration (minutes)</label>
            <input
              name="durationMinutes"
              type="number"
              min={1}
              className={`${styles.input}`}
              value={quizMeta.durationMinutes}
              onChange={handleMetaChange}
            />
          </div>
          <div className="flex items-center gap-6 pt-6">
            <label className="flex items-center gap-2 text-black dark:text-white">
              <input
                name="isPremium"
                type="checkbox"
                checked={quizMeta.isPremium}
                onChange={handleMetaChange}
              />
              Paid (Premium)
            </label>
            <label className="flex items-center gap-2 text-black dark:text-white">
              <input
                name="negativeMarking"
                type="checkbox"
                checked={quizMeta.negativeMarking}
                onChange={handleMetaChange}
              />
              Negative marking
            </label>
            <label className="flex items-center gap-2 text-black dark:text-white">
              <input
                name="isActive"
                type="checkbox"
                checked={quizMeta.isActive}
                onChange={handleMetaChange}
              />
              Active (visible)
            </label>
          </div>
        </div>

        <QuestionsEditor questions={questions} setQuestions={setQuestions} />

        <input
          type="submit"
          value={isLoading ? "Creating…" : "Create Quiz"}
          className={`${styles.button} cursor-pointer mt-4`}
        />
      </form>
    </div>
  );
};

export default CreateQuiz;
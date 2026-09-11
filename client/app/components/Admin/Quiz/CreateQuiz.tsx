"use client";
import React, { FC, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  useCreateQuizMutation,
  useGetAdminQuizzesQuery,
} from "@/redux/features/quiz/quizzesApi";
import { useRouter } from "next/navigation";

interface Question {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  explanation: string;
  marks: number;
  timePerQuestion: number;
}

const emptyQuestion = (): Question => ({
  questionText: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctAnswer: "A",
  explanation: "",
  marks: 1,
  timePerQuestion: 30,
});

const ANSWER_INDEX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
const OPTION_KEYS = ["optionA", "optionB", "optionC", "optionD"] as const;

type Props = {};

const CreateQuiz: FC<Props> = () => {
  const router = useRouter();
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
    type: "Mock",
    difficulty: "medium",
    durationMinutes: 15,
    isPremium: false,
    negativeMarking: false,
    isActive: true,
  });
  const [questions, setQuestions] = useState<Question[]>([emptyQuestion()]);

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

  const handleQuestionChange = (
    index: number,
    field: keyof Question,
    value: string | number
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, [field]: value } : q))
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, emptyQuestion()]);
  };

  const removeQuestion = (index: number) => {
    setQuestions((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : prev
    );
  };

  const validate = (): string | null => {
    if (!quizMeta.title.trim()) return "Quiz title is required";
    if (!quizMeta.description.trim()) return "Description is required";
    if (!quizMeta.category.trim()) return "Category is required";

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText.trim())
        return `Question ${i + 1}: question text is required`;
      if (!q.optionA.trim() || !q.optionB.trim())
        return `Question ${i + 1}: at least Option A and Option B are required`;
      const present = OPTION_KEYS.filter((k) => q[k].trim());
      const correctIdx = ANSWER_INDEX[q.correctAnswer];
      if (correctIdx >= present.length)
        return `Question ${i + 1}: correct answer "${q.correctAnswer}" needs its option filled in`;
    }
    return null;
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
      questions: questions.map((q) => {
        const options = OPTION_KEYS.filter((k) => q[k].trim()).map(
          (k) => q[k].trim()
        );
        return {
          questionText: q.questionText.trim(),
          options,
          correctIndex: ANSWER_INDEX[q.correctAnswer],
          explanation: q.explanation.trim() || undefined,
          marks: Number(q.marks) || 1,
          timePerQuestion: Number(q.timePerQuestion) || 30,
        };
      }),
    };

    await createQuiz(payload);
  };

  React.useEffect(() => {
    if (isSuccess) {
      toast.success("Quiz created successfully");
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
      <h1 className={`${styles.heading3}`}>Create New Quiz</h1>
      <p className="pb-5 text-[15px] text-black dark:text-white">
        Build a quiz manually, then choose Free or Paid (premium) &amp; Active.
        For many questions at once use the Excel import page instead.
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
          <div>
            <label className={`${styles.label}`}>Category *</label>
            <input
              name="category"
              className={`${styles.input}`}
              value={quizMeta.category}
              onChange={handleMetaChange}
              placeholder="e.g. Physics, GK, Math"
            />
          </div>
          <div>
            <label className={`${styles.label}`}>Quiz Type</label>
            <select
              name="type"
              className={`${styles.input}`}
              value={quizMeta.type}
              onChange={handleMetaChange}
            >
              <option value="Weekly">Weekly</option>
              <option value="Course">Course</option>
              <option value="Mock">Mock</option>
            </select>
          </div>
          <div>
            <label className={`${styles.label}`}>Exam Type</label>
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
              Negative Marking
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

        <div className="pt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[20px] font-Poppins font-semibold text-black dark:text-white">
              Questions ({questions.length})
            </h2>
          </div>

          {questions.map((q, index) => (
            <div
              key={index}
              className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 mb-4"
            >
              <div className="flex items-center justify-between mb-2">
                <p className="font-semibold text-black dark:text-white">
                  Question {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => removeQuestion(index)}
                  className="bg-red-500 text-white px-3 py-1 rounded text-[13px]"
                >
                  Remove
                </button>
              </div>
              <label className={`${styles.label}`}>Question Text *</label>
              <input
                className={`${styles.input}`}
                value={q.questionText}
                onChange={(e) =>
                  handleQuestionChange(index, "questionText", e.target.value)
                }
                placeholder="Enter the question"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {(["A", "B", "C", "D"] as const).map((opt) => (
                  <div key={opt}>
                    <label className={`${styles.label} !text-[14px]`}>
                      Option {opt}
                      {opt === "A" || opt === "B" ? " *" : ""}
                    </label>
                    <input
                      className={`${styles.input}`}
                      value={q[`option${opt}`]}
                      onChange={(e) =>
                        handleQuestionChange(
                          index,
                          `option${opt}`,
                          e.target.value
                        )
                      }
                      placeholder={`Option ${opt}`}
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-3">
                <div>
                  <label className={`${styles.label} !text-[14px]`}>
                    Correct Answer *
                  </label>
                  <select
                    className={`${styles.input}`}
                    value={q.correctAnswer}
                    onChange={(e) =>
                      handleQuestionChange(index, "correctAnswer", e.target.value)
                    }
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                  </select>
                </div>
                <div>
                  <label className={`${styles.label} !text-[14px]`}>Marks</label>
                  <input
                    type="number"
                    min={1}
                    className={`${styles.input}`}
                    value={q.marks}
                    onChange={(e) =>
                      handleQuestionChange(index, "marks", Number(e.target.value))
                    }
                  />
                </div>
                <div>
                  <label className={`${styles.label} !text-[14px]`}>Time (sec)</label>
                  <input
                    type="number"
                    min={0}
                    className={`${styles.input}`}
                    value={q.timePerQuestion}
                    onChange={(e) =>
                      handleQuestionChange(index, "timePerQuestion", Number(e.target.value))
                    }
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className={`${styles.label} !text-[14px]`}>
                    Explanation
                  </label>
                  <input
                    className={`${styles.input}`}
                    value={q.explanation}
                    onChange={(e) =>
                      handleQuestionChange(index, "explanation", e.target.value)
                    }
                    placeholder="Shown after quiz"
                  />
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={addQuestion}
            className="bg-[#2190ff] text-white px-4 py-2 rounded text-[14px] font-Poppins"
          >
            + Add Question
          </button>
        </div>

        <input
          type="submit"
          value={isLoading ? "Creating..." : "Create Quiz"}
          className={`${styles.button} cursor-pointer mt-4`}
        />
      </form>
    </div>
  );
};

export default CreateQuiz;
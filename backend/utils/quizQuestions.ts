import QuizModel, { IQuizQuestion } from "../models/quiz.model";
import ErrorHandler from "./ErrorHandler";

export const QUIZ_QUERY_TIMEOUT_MS = 5000;
export const INITIAL_QUIZ_REVISION = "initial";

export const toPublicQuestion = (q: IQuizQuestion) => ({
  questionText: q.questionText,
  image: q.image ?? "",
  options: q.options,
  optionImages: q.optionImages ?? [],
  marks: q.marks,
  timePerQuestion: q.timePerQuestion,
});

const loadQuestions = async (id: string, revision: string) => {
  const quiz = await QuizModel.findOne({
    _id: id,
    contentRevision: revision === INITIAL_QUIZ_REVISION ? { $exists: false } : revision,
  }).select("questions").lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  if (!quiz) throw new ErrorHandler("This quiz changed. Please open it again.", 409);
  const questions = (quiz.questions ?? []).map((question) => {
    const { questionText = "", marks = 1, timePerQuestion = 30 } = question;
    return { ...question, questionText, marks, timePerQuestion };
  });
  return {
    questions,
    publicQuestions: questions.map(toPublicQuestion),
    totalMarks: questions.reduce((total, question) => total + (question.marks || 0), 0),
  };
};

// Only trusted quiz content is shared, in worker memory. Each caller first
// loads fresh quiz metadata; edits publish a new revision and misses coalesce.
const cache = new Map<string, { until: number; value: ReturnType<typeof loadQuestions> }>();
export const getQuizQuestions = (id: string, revision: string) => {
  const key = `${id}:${revision}`;
  const existing = cache.get(key);
  if (existing && existing.until > Date.now()) return existing.value;
  cache.delete(key);
  if (cache.size >= 16) cache.delete(cache.keys().next().value!);

  const value = loadQuestions(id, revision);
  cache.set(key, { until: Date.now() + 60_000, value });
  void value.then(({ questions }) => {
    if (Buffer.byteLength(JSON.stringify(questions)) > 1024 * 1024 && cache.get(key)?.value === value) {
      cache.delete(key);
    }
  }, () => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
};

import CoursePlayer from "@/app/utils/CoursePlayer";
import {
  useAddAnswerInQuestionMutation,
  useAddNewQuestionMutation,
  useAddReplyInReviewMutation,
  useAddReviewInCourseMutation,
  useGetCourseDetailsQuery,
} from "@/redux/features/courses/coursesApi";
import { format } from "timeago.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import {
  AiFillStar,
  AiOutlineArrowLeft,
  AiOutlineArrowRight,
  AiOutlineStar,
} from "react-icons/ai";
import { BiMessage } from "react-icons/bi";
import { FiSend, FiLink, FiFileText, FiDownload, FiBookOpen } from "react-icons/fi";
import { VscVerifiedFilled } from "react-icons/vsc";
import Ratings from "@/app/utils/Ratings";
import socketIO from "socket.io-client";
import SafeImage from "../../utils/SafeImage";
import Badge from "../ui/Badge";
import Avatar from "../ui/Avatar";

const ENDPOINT = process.env.NEXT_PUBLIC_SOCKET_SERVER_URI || "";

const DEFAULT_AVATAR =
  "/assests/avatar.png";

type Props = {
  data: any;
  id: string;
  activeVideo: number;
  setActiveVideo: (activeVideo: number) => void;
  user: any;
  refetch: any;
  slides?: any[];
  notes?: any[];
  // flat indexes Previous/Next walk through (the chosen subject); all lessons when omitted
  lessonIndexes?: number[];
  // when a subject is open, only show that subject's notes/slides
  subjectFilter?: string;
};

const CourseContentMedia = ({
  data,
  id,
  activeVideo,
  setActiveVideo,
  lessonIndexes,
  user,
  refetch,
  slides = [],
  notes = [],
  subjectFilter,
}: Props) => {
  const socketRef = useRef<ReturnType<typeof socketIO> | null>(null);
  const [activeBar, setactiveBar] = useState(0);
  const [question, setQuestion] = useState("");
  const [review, setReview] = useState("");
  const [rating, setRating] = useState(1);
  const [answer, setAnswer] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [reply, setReply] = useState("");
  const [reviewId, setReviewId] = useState("");
  const [isReviewReply, setIsReviewReply] = useState(false);

  const [
    addNewQuestion,
    { isSuccess, error, isLoading: questionCreationLoading },
  ] = useAddNewQuestionMutation();
  const { data: courseData, refetch: courseRefetch } = useGetCourseDetailsQuery(
    id,
    { refetchOnMountOrArgChange: true },
  );
  const [
    addAnswerInQuestion,
    {
      isSuccess: answerSuccess,
      error: answerError,
      isLoading: answerCreationLoading,
    },
  ] = useAddAnswerInQuestionMutation();
  const course = courseData?.course;
  const [
    addReviewInCourse,
    {
      isSuccess: reviewSuccess,
      error: reviewError,
      isLoading: reviewCreationLoading,
    },
  ] = useAddReviewInCourseMutation();

  const [
    addReplyInReview,
    {
      isSuccess: replySuccess,
      error: replyError,
      isLoading: replyCreationLoading,
    },
  ] = useAddReplyInReviewMutation();

  const isReviewExists = course?.reviews?.find(
    (item: any) => item.user._id === user._id,
  );

  useEffect(() => {
    if (!ENDPOINT) return;

    const socket = socketIO(ENDPOINT, {
      transports: ["websocket"],
      reconnectionAttempts: 3,
      timeout: 5000,
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const emitNotification = (payload: {
    title: string;
    message: string;
    userId: string;
  }) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit("notification", payload);
    }
  };

  const handleQuestion = () => {
    if (question.length === 0) {
      toast.error("Write your question before submitting.");
    } else {
      addNewQuestion({
        question,
        courseId: id,
        contentId: data[activeVideo]._id,
      });
    }
  };

  useEffect(() => {
    if (isSuccess) {
      setQuestion("");
      refetch();
      emitNotification({
        title: `New Question Received`,
        message: `You have a new question in ${data[activeVideo].title}`,
        userId: user._id,
      });
    }
    if (answerSuccess) {
      setAnswer("");
      refetch();
      if (user.role !== "admin") {
        emitNotification({
          title: `New Reply Received`,
          message: `You have a new question in ${data[activeVideo].title}`,
          userId: user._id,
        });
      }
    }
    if (error) {
      if ("data" in error) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
    if (answerError) {
      if ("data" in answerError) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
    if (reviewSuccess) {
      setReview("");
      setRating(1);
      courseRefetch();
      emitNotification({
        title: `New Question Received`,
        message: `You have a new question in ${data[activeVideo].title}`,
        userId: user._id,
      });
    }
    if (reviewError) {
      if ("data" in reviewError) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
    if (replySuccess) {
      setReply("");
      courseRefetch();
    }
    if (replyError) {
      if ("data" in replyError) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
  }, [
    isSuccess,
    error,
    answerSuccess,
    answerError,
    reviewSuccess,
    reviewError,
    replySuccess,
    replyError,
  ]);

  const handleAnswerSubmit = () => {
    addAnswerInQuestion({
      answer,
      courseId: id,
      contentId: data[activeVideo]._id,
      questionId: questionId,
    });
  };

  const handleReviewSubmit = async () => {
    if (review.length === 0) {
      toast.error("Write your review before submitting.");
    } else {
      addReviewInCourse({ review, rating, courseId: id });
    }
  };

  const handleReviewReplySubmit = () => {
    if (!replyCreationLoading) {
      if (reply === "") {
        toast.error("Write your reply before submitting.");
      } else {
        addReplyInReview({ comment: reply, courseId: id, reviewId });
      }
    }
  };

  const tabs = ["Overview", "Resources", "Q&A", "Reviews"];

  const order: number[] = lessonIndexes ?? data.map((_: any, i: number) => i);
  const position = order.indexOf(activeVideo);
  const prevIndex: number | undefined = position > 0 ? order[position - 1] : undefined;
  const nextIndex: number | undefined =
    position !== -1 && position < order.length - 1 ? order[position + 1] : undefined;

  const noteGroups = useMemo(
    () => groupMaterials(notes, subjectFilter),
    [notes, subjectFilter],
  );
  const slideGroups = useMemo(
    () => groupMaterials(slides, subjectFilter),
    [slides, subjectFilter],
  );
  const showSubjectHeadings =
    !subjectFilter && new Set(notes.concat(slides).map((m) => m.subject || "")).size > 1;

  return (
    <div className="w-full">
      <div className="rounded-2xl overflow-hidden ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none">
        <CoursePlayer
          title={data[activeVideo]?.title}
          videoUrl={data[activeVideo]?.videoUrl}
          courseId={id}
          contentId={data?.[activeVideo]?._id}
        />
      </div>

      <div className="flex items-center justify-between gap-3 mt-5">
        <button
          className={`flex items-center gap-2 text-[13.5px] font-Poppins font-medium px-5 py-2.5 rounded-xl transition-colors ${
            prevIndex === undefined
              ? "cursor-not-allowed opacity-40 bg-surface-100 dark:bg-surface-800 text-surface-400"
              : "bg-brand-600 hover:bg-brand-700 text-white"
          }`}
          onClick={() => prevIndex !== undefined && setActiveVideo(prevIndex)}
        >
          <AiOutlineArrowLeft />
          Previous Lesson
        </button>
        <button
          className={`flex items-center gap-2 text-[13.5px] font-Poppins font-medium px-5 py-2.5 rounded-xl transition-colors ${
            nextIndex === undefined
              ? "cursor-not-allowed opacity-40 bg-surface-100 dark:bg-surface-800 text-surface-400"
              : "bg-brand-600 hover:bg-brand-700 text-white"
          }`}
          onClick={() => nextIndex !== undefined && setActiveVideo(nextIndex)}
        >
          Next Lesson
          <AiOutlineArrowRight />
        </button>
      </div>

      <h1 className="pt-4 text-[22px] font-[600] font-Poppins dark:text-white text-navy">
        {data[activeVideo].title}
      </h1>

      <div className="mt-4 flex flex-wrap gap-2 border-b border-surface-100 dark:border-surface-800">
        {tabs.map((text, index) => (
          <button
            key={index}
            className={`px-4 py-2.5 text-[14px] font-Poppins font-medium -mb-px border-b-2 transition-colors ${
              activeBar === index
                ? "border-brand-600 text-brand-600 dark:text-brand-400"
                : "border-transparent text-surface-400 hover:text-surface-600 dark:hover:text-surface-200"
            }`}
            onClick={() => setactiveBar(index)}
          >
            {text}
          </button>
        ))}
      </div>

      {activeBar === 0 && (
        <p className="text-[14.5px] leading-relaxed whitespace-pre-line mt-5 mb-3 dark:text-surface-200 text-surface-700 font-Poppins">
          {data[activeVideo]?.description}
        </p>
      )}

      {activeBar === 1 && (
        <div className="mt-5 space-y-4">
          {data[activeVideo]?.links.map((item: any, index: number) => (
            <div
              className="flex flex-col sm:flex-row sm:items-center gap-1.5 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/50 ring-1 ring-surface-100 dark:ring-surface-800"
              key={index}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FiLink className="text-brand-600 dark:text-brand-400 shrink-0" />
                {item.title && (
                  <h2 className="text-[14px] font-Poppins font-medium dark:text-white text-navy whitespace-nowrap">
                    {item.title} :
                  </h2>
                )}
              </div>
              <a
                className="inline-block text-[14px] font-Poppins text-brand-600 dark:text-brand-400 break-all hover:underline"
                href={item.url}
                target="_blank"
                rel="noreferrer"
              >
                {item.url}
              </a>
            </div>
          ))}
        </div>
      )}

      {activeBar === 2 && (
        <div className="mt-5">
          <div className="flex w-full gap-3">
            <Avatar
              src={user.avatar ? user.avatar.url : DEFAULT_AVATAR}
              alt=""
              className="w-[50px] h-[50px]"
            />
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              cols={40}
              rows={4}
              placeholder="Ask a question about this lesson…"
              className="outline-none bg-transparent border border-surface-200 dark:border-surface-700 dark:text-white text-navy dark:placeholder:text-surface-500 w-full p-3 rounded-xl text-[14px] font-Poppins resize-none focus:border-brand-500 dark:focus:border-brand-500 transition-colors"
            ></textarea>
          </div>
          <div className="w-full flex justify-end mt-3">
            <button
              className={`flex items-center gap-2 text-[14px] font-Poppins font-medium px-5 py-2.5 rounded-xl text-white bg-brand-600 hover:bg-brand-700 transition-colors ${
                questionCreationLoading && "cursor-not-allowed opacity-60"
              }`}
              onClick={questionCreationLoading ? () => {} : handleQuestion}
            >
              <FiSend />
              Post Question
            </button>
          </div>
          <CommentReply
            data={data}
            activeVideo={activeVideo}
            answer={answer}
            setAnswer={setAnswer}
            handleAnswerSubmit={handleAnswerSubmit}
            user={user}
            questionId={questionId}
            setQuestionId={setQuestionId}
            answerCreationLoading={answerCreationLoading}
          />
        </div>
      )}

      {activeBar === 3 && (
        <div className="w-full mt-5">
          {!isReviewExists && (
            <>
              <div className="flex w-full gap-3">
                <Avatar
                  src={user.avatar ? user.avatar.url : DEFAULT_AVATAR}
                  alt=""
                  className="w-[50px] h-[50px]"
                />
                <div className="w-full">
                  <h5 className="text-[16px] font-[500] font-Poppins dark:text-white text-navy">
                    Give a Rating <span className="text-red-500">*</span>
                  </h5>
                  <div className="flex w-full pb-3 pt-1">
                    {[1, 2, 3, 4, 5].map((i) =>
                      rating >= i ? (
                        <AiFillStar
                          key={i}
                          className="mr-1 cursor-pointer"
                          color="rgb(246,186,0)"
                          size={25}
                          onClick={() => setRating(i)}
                        />
                      ) : (
                        <AiOutlineStar
                          key={i}
                          className="mr-1 cursor-pointer"
                          color="rgb(246,186,0)"
                          size={25}
                          onClick={() => setRating(i)}
                        />
                      ),
                    )}
                  </div>
                  <textarea
                    value={review}
                    onChange={(e) => setReview(e.target.value)}
                    cols={40}
                    rows={4}
                    placeholder="Share your thoughts on this course…"
                    className="outline-none bg-transparent border border-surface-200 dark:border-surface-700 dark:text-white text-navy dark:placeholder:text-surface-500 w-full p-3 rounded-xl text-[14px] font-Poppins resize-none focus:border-brand-500 dark:focus:border-brand-500 transition-colors"
                  ></textarea>
                </div>
              </div>
              <div className="w-full flex justify-end mt-3">
                <button
                  className={`flex items-center gap-2 text-[14px] font-Poppins font-medium px-5 py-2.5 rounded-xl text-white bg-brand-600 hover:bg-brand-700 transition-colors ${
                    reviewCreationLoading && "cursor-not-allowed opacity-60"
                  }`}
                  onClick={
                    reviewCreationLoading ? () => {} : handleReviewSubmit
                  }
                >
                  <FiSend />
                  Post Review
                </button>
              </div>
            </>
          )}
          <div className="w-full space-y-6 mt-6">
            {(course?.reviews && [...course.reviews].reverse())?.map(
              (item: any, index: number) => (
                <div
                  className="w-full p-4 rounded-2xl bg-surface-50 dark:bg-surface-800/40 ring-1 ring-surface-100 dark:ring-surface-800 dark:text-white text-navy font-Poppins"
                  key={index}
                >
                  <div className="w-full flex items-start gap-3">
                    <Avatar
                      src={
                        item.user.avatar
                          ? item.user.avatar.url
                          : DEFAULT_AVATAR
                      }
                      alt={item?.user.name}
                      initial={(item?.user.name || "U")[0]?.toUpperCase()}
                      className="w-[46px] h-[46px]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h1 className="text-[15px] font-medium truncate">
                          {item?.user.name}
                        </h1>
                        <small className="text-[12px] text-surface-400 shrink-0">
                          {format(item.createdAt)}
                        </small>
                      </div>
                      <Ratings rating={item.rating} />
                      <p className="text-[14px] mt-1.5">{item.comment}</p>
                    </div>
                  </div>
                  {user.role === "admin" &&
                    item.commentReplies.length === 0 && (
                      <span
                        className="inline-block ml-[58px] mt-2 text-[13px] text-brand-600 dark:text-brand-400 cursor-pointer font-medium"
                        onClick={() => {
                          setIsReviewReply(true);
                          setReviewId(item._id);
                        }}
                      >
                        Add Reply
                      </span>
                    )}

                  {isReviewReply && reviewId === item._id && (
                    <div className="w-full flex relative ml-[58px] mt-2">
                      <input
                        type="text"
                        placeholder="Write a reply…"
                        value={reply}
                        onChange={(e: any) => setReply(e.target.value)}
                        className="block outline-none bg-transparent border-b border-surface-300 dark:border-surface-600 dark:text-white text-navy p-[5px] w-full font-Poppins text-[14px] focus:border-brand-500"
                      />
                      <button
                        type="submit"
                        className="absolute right-0 bottom-1 text-[14px] text-brand-600 dark:text-brand-400 font-medium"
                        onClick={handleReviewReplySubmit}
                        disabled={replyCreationLoading}
                      >
                        Post Reply
                      </button>
                    </div>
                  )}

                  {item.commentReplies.map((i: any, index: number) => (
                    <div
                      className="w-full flex gap-3 mt-4 ml-[58px]"
                      key={index}
                    >
                      <Avatar
                        src={i.user.avatar ? i.user.avatar.url : DEFAULT_AVATAR}
                        alt={i.user.name}
                        initial={i.user.name?.[0]?.toUpperCase()}
                        className="w-[40px] h-[40px]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center">
                          <h5 className="text-[14.5px] font-medium">
                            {i.user.name}
                          </h5>
                          <VscVerifiedFilled className="text-brand-500 ml-2 text-[15px]" />
                        </div>
                        <p className="text-[13.5px]">{i.comment}</p>
                        <small className="text-[12px] text-surface-400">
                          {format(i.createdAt)}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {(slideGroups.length > 0 || noteGroups.length > 0) && (
        <div className="mt-8">
          {noteGroups.length > 0 && (
            <div className="mb-6">
              <h3 className="text-[16px] font-[600] font-Poppins dark:text-white text-navy mb-3 flex items-center gap-2">
                <FiFileText className="text-emerald-600" /> Course Notes
              </h3>
              <div className="space-y-5">
                {noteGroups.map((group) => (
                  <div key={group.key}>
                    <h4 className="mb-2 flex items-center gap-2 text-[12.5px] font-[600] font-Poppins uppercase tracking-wide text-surface-500 dark:text-surface-400">
                      <FiBookOpen className="text-emerald-600 dark:text-emerald-400" size={14} />
                      <span className="truncate">{groupTitle(group, showSubjectHeadings)}</span>
                      <span className="ml-auto shrink-0 text-[11px] font-normal normal-case text-surface-400">
                        {group.items.length}
                      </span>
                    </h4>
                    <div className="space-y-2">
                      {group.items.map((note, index) => (
                        <a
                          key={`${note.url}-${index}`}
                          href={note.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 p-3.5 rounded-xl bg-surface-50 dark:bg-surface-800/40 ring-1 ring-surface-100 dark:ring-surface-800 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                        >
                          <span className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                            <FiFileText className="text-emerald-600 dark:text-emerald-400" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-[14px] font-Poppins font-medium dark:text-white text-navy truncate">
                              {note.title || `Note ${index + 1}`}
                            </span>
                            <span className="block text-[12px] font-Poppins text-surface-400 truncate">
                              {note.url}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 text-[12.5px] font-Poppins font-medium text-brand-600 dark:text-brand-400 shrink-0">
                            <FiDownload /> Download
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {slideGroups.length > 0 && (
            <div>
              <h3 className="text-[16px] font-[600] font-Poppins dark:text-white text-navy mb-3 flex items-center gap-2">
                Slides
              </h3>
              <div className="space-y-5">
                {slideGroups.map((group) => (
                  <div key={group.key}>
                    <h4 className="mb-2 flex items-center gap-2 text-[12.5px] font-[600] font-Poppins uppercase tracking-wide text-surface-500 dark:text-surface-400">
                      <FiBookOpen className="text-brand-500" size={14} />
                      <span className="truncate">{groupTitle(group, showSubjectHeadings)}</span>
                      <span className="ml-auto shrink-0 text-[11px] font-normal normal-case text-surface-400">
                        {group.items.length}
                      </span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {group.items.map((slide, index) =>
                        isSlideImage(slide.url) ? (
                          <a
                            key={`${slide.url}-${index}`}
                            href={slide.url}
                            target="_blank"
                            rel="noreferrer"
                            className="group relative rounded-xl overflow-hidden ring-1 ring-surface-100 dark:ring-surface-800 bg-surface-100 dark:bg-surface-800"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={slide.url}
                              alt={slide.title || `Slide ${index + 1}`}
                              className="w-full aspect-[16/10] object-cover group-hover:scale-105 transition-transform"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/40 to-transparent px-3 py-2">
                              <span className="text-[12px] font-Poppins font-medium text-white truncate block">
                                {slide.title || `Slide ${index + 1}`}
                              </span>
                            </div>
                          </a>
                        ) : (
                          <a
                            key={`${slide.url}-${index}`}
                            href={slide.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex flex-col items-center justify-center gap-2 aspect-[16/10] rounded-xl bg-surface-50 dark:bg-surface-800/40 ring-1 ring-surface-100 dark:ring-surface-800 text-surface-400 hover:text-brand-600 transition-colors"
                          >
                            <FiFileText size={26} />
                            <span className="text-[12px] font-Poppins text-center px-2 truncate max-w-full">
                              {slide.title || `Slide ${index + 1}`}
                            </span>
                          </a>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const isSlideImage = (url: string) =>
  /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i.test(url);

type MaterialGroup = {
  key: string;
  subject: string;
  unit: string;
  chapter: string;
  items: any[];
};

// group notes/slides by subject → unit → chapter (mirrors the lesson list)
const groupMaterials = (
  items: any[] = [],
  subjectFilter?: string,
): MaterialGroup[] => {
  const groups: MaterialGroup[] = [];
  const byKey = new Map<string, MaterialGroup>();
  for (const item of items) {
    const subject = String(item?.subject ?? "").trim();
    if (subjectFilter && subject !== subjectFilter) continue;
    const unit = String(item?.unit ?? "").trim();
    const chapter = String(item?.chapter ?? "").trim();
    const key = `${subject}\u0000${unit}\u0000${chapter}`;
    let group = byKey.get(key);
    if (!group) {
      group = { key, subject, unit, chapter, items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
};

const groupTitle = (group: MaterialGroup, showSubject: boolean) => {
  const path = [group.unit, group.chapter].filter(Boolean).join(" › ");
  const parts = showSubject && group.subject ? [group.subject, path] : [path];
  return parts.filter(Boolean).join(" · ") || "General";
};

const CommentReply = ({
  data,
  activeVideo,
  answer,
  setAnswer,
  handleAnswerSubmit,
  questionId,
  setQuestionId,
  answerCreationLoading,
}: any) => {
  return (
    <div className="w-full my-4">
      {data[activeVideo].questions.map((item: any, index: any) => (
        <CommentItem
          key={index}
          data={data}
          activeVideo={activeVideo}
          item={item}
          index={index}
          answer={answer}
          setAnswer={setAnswer}
          questionId={questionId}
          setQuestionId={setQuestionId}
          handleAnswerSubmit={handleAnswerSubmit}
          answerCreationLoading={answerCreationLoading}
        />
      ))}
    </div>
  );
};

const CommentItem = ({
  questionId,
  setQuestionId,
  item,
  answer,
  setAnswer,
  handleAnswerSubmit,
  answerCreationLoading,
}: any) => {
  const [replyActive, setreplyActive] = useState(false);
  return (
    <div className="my-5">
      <div className="flex items-start gap-3">
        <Avatar
          src={item.user.avatar ? item.user.avatar.url : DEFAULT_AVATAR}
          alt={item?.user.name}
          initial={(item?.user.name || "U")[0]?.toUpperCase()}
          className="w-[46px] h-[46px]"
        />
        <div className="pl-1 dark:text-white text-navy font-Poppins min-w-0">
          <div className="flex items-center gap-2">
            <h5 className="text-[15px] font-medium">{item?.user.name}</h5>
            {item?.user.role === "admin" && (
              <Badge variant="purple" size="sm">
                Admin
              </Badge>
            )}
          </div>
          <p className="text-[14px]">{item?.question}</p>
          <small className="text-[12px] text-surface-400">
            {!item.createdAt ? "" : format(item?.createdAt)}
          </small>
        </div>
      </div>
      <div className="w-full flex items-center mt-2 pl-[58px]">
        <span
          className="text-[13px] text-brand-600 dark:text-brand-400 cursor-pointer mr-3 font-medium"
          onClick={() => {
            setreplyActive(!replyActive);
            setQuestionId(item._id);
          }}
        >
          {!replyActive
            ? item.questionReplies.length !== 0
              ? "All Replies"
              : "Add Reply"
            : "Hide Replies"}
        </span>
        <BiMessage size={18} className="text-surface-400" />
        <span className="pl-1 mt-[-2px] text-[13px] text-surface-400 cursor-pointer">
          {item.questionReplies.length}
        </span>
      </div>

      {replyActive && questionId === item._id && (
        <>
          {item.questionReplies.map((item: any) => (
            <div
              className="w-full flex gap-3 my-4 pl-[58px] text-black dark:text-white"
              key={item._id}
            >
              <Avatar
                  src={item.user.avatar ? item.user.avatar.url : DEFAULT_AVATAR}
                  alt={item.user.name}
                  initial={item.user.name?.[0]?.toUpperCase()}
                  className="w-[40px] h-[40px]"
                />
              <div className="min-w-0">
                <div className="flex items-center">
                  <h5 className="text-[14.5px] font-medium">
                    {item.user.name}
                  </h5>
                  {item.user.role === "admin" && (
                    <VscVerifiedFilled className="text-brand-500 ml-2 text-[15px]" />
                  )}
                </div>
                <p className="text-[13.5px]">{item.answer}</p>
                <small className="text-[12px] text-surface-400">
                  {format(item.createdAt)}
                </small>
              </div>
            </div>
          ))}
          <div className="w-full flex relative pl-[58px] dark:text-white text-navy">
            <input
              type="text"
              placeholder="Write your answer…"
              value={answer}
              onChange={(e: any) => setAnswer(e.target.value)}
              className={`block outline-none bg-transparent border-b border-surface-300 dark:border-surface-600 dark:text-white text-navy p-[5px] w-full font-Poppins text-[14px] focus:border-brand-500 ${
                answer === "" ||
                (answerCreationLoading && "cursor-not-allowed")
              }`}
            />
            <button
              type="submit"
              className="absolute right-0 bottom-1 text-[14px] text-brand-600 dark:text-brand-400 font-medium"
              onClick={handleAnswerSubmit}
              disabled={answer === "" || answerCreationLoading}
            >
              Post Answer
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default CourseContentMedia;
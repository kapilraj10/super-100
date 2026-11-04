import CoursePlayer from "@/app/utils/CoursePlayer";
import Ratings from "@/app/utils/Ratings";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { IoCheckmarkDoneOutline } from "react-icons/io5";
import { format } from "timeago.js";
import CourseContentList from "../Course/CourseContentList";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { useGetCoursePaymentStatusQuery } from "@/redux/features/payments/paymentsApi";
import SafeImage from "../../utils/SafeImage";
import Badge from "../ui/Badge";
import {
  FiCheck,
  FiUsers,
  FiClock,
  FiPlay,
  FiStar,
  FiLayers,
  FiBookOpen,
  FiLock,
  FiShield,
  FiAward,
  FiCheckSquare,
  FiSquare,
} from "react-icons/fi";

type Props = {
  data: any;
  setRoute: any;
  setOpen: any;
};

const CourseDetails = ({ data, setRoute, setOpen: openAuthModal }: Props) => {
  const router = useRouter();
  const { data: userData } = useLoadUserQuery(undefined, {});
  const [user, setUser] = useState<any>();

  useEffect(() => {
    setUser(userData?.user);
  }, [userData]);

  const dicountPercentenge =
    ((data?.estimatedPrice - data.price) / data?.estimatedPrice) * 100;
  const discountPercentengePrice = dicountPercentenge.toFixed(0);

  const isPurchased =
    (user &&
      user?.courses?.find(
        (item: any) => item.courseId === data._id || item._id === data._id,
      )) ||
    Number(data.price) === 0;

  // per-subject purchase state (logged-in users); visitors just see prices
  const { data: payStatus } = useGetCoursePaymentStatusQuery(data._id, {
    skip: !user,
    refetchOnMountOrArgChange: true,
  });
  const subjectOptions: {
    subject: string;
    price: number;
    estimatedPrice?: number;
    status: string;
  }[] =
    payStatus?.subjects ??
    (data.subjectPrices ?? []).map((p: any) => ({
      ...p,
      status: Number(p.price) === 0 ? "OWNED" : "AVAILABLE",
    }));
  const ownedSubjects: string[] =
    payStatus?.ownedSubjects ??
    (user?.subjects ?? [])
      .filter((s: any) => s.courseId === data._id)
      .map((s: any) => s.subject);
  const hasSomeSubjects = !isPurchased && ownedSubjects.length > 0;
  const coursePayable = payStatus?.payableCoursePrice ?? data.price;
  const coursePending = payStatus?.status === "PENDING";

  // ---- what to buy: one checklist, every buyable subject ticked = full course
  // ?subject=Biology (from the subject listing) pre-ticks just that subject
  const searchParams = useSearchParams();
  const preselected = searchParams?.getAll("subject") ?? [];
  const isOwnedOpt = (opt: { subject: string; status: string }) =>
    opt.status === "OWNED" || ownedSubjects.includes(opt.subject);
  const buyable = subjectOptions.filter(
    (opt) => !isOwnedOpt(opt) && opt.status !== "PENDING" && Number(opt.price) > 0,
  );
  const anySubjectPending = subjectOptions.some((opt) => opt.status === "PENDING");
  const [picked, setPicked] = useState<string[] | null>(null);
  const preselectedBuyable = preselected.filter((name) =>
    buyable.some((opt) => opt.subject === name),
  );
  const selected =
    picked ??
    (preselectedBuyable.length
      ? preselectedBuyable
      : buyable.map((opt) => opt.subject));
  const allPicked = buyable.length > 0 && selected.length === buyable.length;
  // every remaining subject ticked (and nothing pending) → plain course purchase
  const buyingFullCourse = allPicked && !anySubjectPending;
  const selectedTotal = buyingFullCourse
    ? coursePayable
    : Math.min(
        buyable
          .filter((opt) => selected.includes(opt.subject))
          .reduce((sum, opt) => sum + (Number(opt.price) || 0), 0),
        coursePayable,
      );
  const toggleSubject = (name: string) =>
    setPicked(
      selected.includes(name)
        ? selected.filter((x) => x !== name)
        : [...selected, name],
    );

  const handleOrder = async (subjects?: string[]) => {
    if (user) {
      const qs = (subjects ?? [])
        .map((name) => `subject=${encodeURIComponent(name)}`)
        .join("&");
      router.push(`/payment/qr/${data._id}${qs ? `?${qs}` : ""}`);
    } else {
      setRoute("Login");
      openAuthModal(true);
    }
  };

  const totallessons = data?.courseData?.length ?? 0;
  const totalDuration =
    (data?.courseData ?? []).reduce(
      (sum: number, item: any) => sum + (Number(item.videoLength) || 0),
      0,
    );

  return (
    <div className="bg-white dark:bg-surface-900">
      <div className="container-main py-8">
        <div className="flex flex-col-reverse lg:flex-row gap-8">
          {/* Left column */}
          <div className="flex-1 lg:pr-5 min-w-0">
            <div className="flex items-center gap-2 mb-3">
              <Badge variant="info">{data.categories}</Badge>
              <Badge variant="purple">{data.level}</Badge>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white leading-tight">
              {data.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 mt-4 mb-8">
              <div className="flex items-center gap-1.5">
                <Ratings rating={data.ratings} />
                <span className="text-sm font-semibold text-navy dark:text-white font-Poppins">
                  {Number(data.ratings).toFixed(1)}
                </span>
                <span className="text-sm text-surface-400 font-Poppins">
                  ({data.reviews?.length} reviews)
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiUsers size={15} />
                {data.purchased} Students
              </div>
              <div className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiLayers size={15} />
                {totallessons} Lessons
              </div>
              <div className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiClock size={15} />
                {totalDuration} hrs
              </div>
            </div>

            {/* What you'll learn */}
            <div className="mb-8">
              <h2 className="text-xl font-bold text-navy dark:text-white font-Poppins mb-4 flex items-center gap-2">
                <FiBookOpen size={18} className="text-brand-600" />
                What you will learn
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                {data.benefits?.map((item: any, index: number) => (
                  <div className="flex items-start" key={index}>
                    <FiCheck size={16} className="text-emerald-600 mt-0.5 shrink-0" />
                    <p className="ml-2 text-sm text-surface-700 dark:text-surface-300 font-Poppins">
                      {item.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Prerequisites */}
            {data.prerequisites?.length > 0 && (
              <div className="mb-8">
                <h2 className="text-xl font-bold text-navy dark:text-white font-Poppins mb-4">
                  Prerequisites
                </h2>
                <div className="space-y-1">
                  {data.prerequisites.map((item: any, index: number) => (
                    <div className="flex items-start" key={index}>
                      <FiCheck size={16} className="text-emerald-600 mt-0.5 shrink-0" />
                      <p className="ml-2 text-sm text-surface-700 dark:text-surface-300 font-Poppins">
                        {item.title}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Description */}
            <div className="mb-8">
              <h2 className="text-xl font-bold text-navy dark:text-white font-Poppins mb-3">
                Course description
              </h2>
              <p className="text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed whitespace-pre-line">
                {data.description}
              </p>
            </div>

            {/* Curriculum */}
            <div className="mb-8">
              <h2 className="text-xl font-bold text-navy dark:text-white font-Poppins mb-4">
                Course curriculum
              </h2>
              <CourseContentList data={data?.courseData} isDemo={true} />
            </div>

            {/* Reviews */}
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="flex items-center">
                  <FiStar size={20} className="fill-amber-400 text-amber-400 mr-1.5" />
                  <h5 className="text-xl font-bold text-navy dark:text-white font-Poppins">
                    {Number(data?.ratings).toFixed(1)}
                  </h5>
                </div>
                <span className="text-sm text-surface-400 font-Poppins">
                  Course Rating · {data?.reviews?.length} Reviews
                </span>
              </div>
              <div className="space-y-4">
                {(data?.reviews && [...data.reviews].reverse()).map(
                  (item: any, index: number) => (
                    <div key={index} className="p-5 rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900">
                      <div className="flex items-start gap-3">
                        <SafeImage
                          src={item.user.avatar}
                          width={44}
                          height={44}
                          alt=""
                          className="w-11 h-11 rounded-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <h5 className="text-sm font-semibold text-navy dark:text-white font-Poppins">
                                {item.user.name}
                              </h5>
                              <Ratings rating={item.rating} />
                            </div>
                            <span className="text-xs text-surface-400 font-Poppins">
                              {format(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-surface-600 dark:text-surface-400 font-Poppins mt-1.5">
                            {item.comment}
                          </p>
                          {item.commentReplies.map((i: any, replyIndex: number) => (
                            <div key={replyIndex} className="mt-3 pt-3 border-t border-surface-100 dark:border-surface-800">
                              <div className="flex items-start gap-2.5">
                                <SafeImage
                                  src={i.user.avatar}
                                  width={32}
                                  height={32}
                                  alt=""
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                                <div>
                                  <h5 className="text-xs font-semibold text-surface-700 dark:text-surface-300 font-Poppins">
                                    {i.user.name}
                                  </h5>
                                  <p className="text-xs text-surface-500 dark:text-surface-400 font-Poppins mt-0.5">
                                    {i.comment}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>

          {/* Sticky sidebar */}
          <div className="lg:w-[380px] flex-shrink-0">
            <div className="lg:sticky lg:top-24">
              <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden shadow-soft-xl dark:shadow-none">
                <CoursePlayer videoUrl={data?.demoUrl} title={data?.title} />
                <div className="p-6">
                  <div className="flex items-baseline gap-3 mb-1">
                    <h1 className="text-3xl font-bold font-Poppins text-navy dark:text-white">
                      {data.price === 0 ? "Free" : `Rs. ${data.price}`}
                    </h1>
                    {data.estimatedPrice > data.price && (
                      <div className="flex items-center gap-2">
                        <h5 className="text-base text-surface-400 line-through font-Poppins">
                          Rs. {data.estimatedPrice}
                        </h5>
                        <Badge variant="success">{discountPercentengePrice}% Off</Badge>
                      </div>
                    )}
                  </div>

                  {isPurchased || hasSomeSubjects ? (
                    <Link
                      href={`/course-access/${data._id}`}
                      className="mt-4 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-emerald-600 text-white text-sm font-semibold font-Poppins hover:bg-emerald-700 transition-all active:scale-[0.98]"
                    >
                      <FiPlay size={16} />
                      {hasSomeSubjects
                        ? `Continue Learning · ${ownedSubjects.length} subject${ownedSubjects.length === 1 ? "" : "s"}`
                        : "Continue Learning"}
                    </Link>
                  ) : null}
                  {!isPurchased && subjectOptions.length <= 1 && (
                    <button
                      onClick={() => handleOrder()}
                      disabled={coursePending}
                      className="mt-3 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <FiLock size={16} />
                      {coursePending
                        ? "Payment pending verification"
                        : data.price === 0
                          ? "Enroll for Free"
                          : `Enroll Now · Rs. ${data.price}`}
                    </button>
                  )}

                  {/* subject-wise purchase: one checklist + one button */}
                  {!isPurchased && subjectOptions.length > 1 && (
                    <div className="mt-5">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-semibold text-navy dark:text-white font-Poppins">
                          Choose subjects
                        </p>
                        {buyable.length > 1 && (
                          <button
                            onClick={() =>
                              setPicked(allPicked ? [] : buyable.map((o) => o.subject))
                            }
                            className="text-xs font-semibold font-Poppins text-brand-600 dark:text-brand-400"
                          >
                            {allPicked ? "Clear" : "Select all"}
                          </button>
                        )}
                      </div>
                      <div className="space-y-2">
                        {subjectOptions.map((opt) => {
                          const owned = isOwnedOpt(opt);
                          const pending = !owned && opt.status === "PENDING";
                          const free = !owned && Number(opt.price) === 0;
                          const disabled = owned || pending || free;
                          const checked = owned || free || selected.includes(opt.subject);
                          return (
                            <button
                              key={opt.subject}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleSubject(opt.subject)}
                              className={`w-full flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                                checked && !disabled
                                  ? "border-brand-500 bg-brand-50/60 dark:bg-brand-950/30"
                                  : "border-surface-100 dark:border-surface-800"
                              } ${disabled ? "cursor-default" : "cursor-pointer hover:border-brand-300"}`}
                            >
                              <span
                                className={`shrink-0 ${
                                  owned || free
                                    ? "text-emerald-600"
                                    : checked
                                      ? "text-brand-600"
                                      : "text-surface-300"
                                }`}
                              >
                                {checked ? <FiCheckSquare size={20} /> : <FiSquare size={20} />}
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className="block text-sm font-semibold text-navy dark:text-white font-Poppins truncate">
                                  {opt.subject}
                                </span>
                                {Number(opt.estimatedPrice) > Number(opt.price) && !owned && (
                                  <span className="block text-xs line-through text-surface-400 font-Poppins">
                                    Rs. {opt.estimatedPrice}
                                  </span>
                                )}
                              </span>
                              <span
                                className={`shrink-0 text-sm font-semibold font-Poppins ${
                                  owned || free
                                    ? "text-emerald-600"
                                    : pending
                                      ? "text-amber-600"
                                      : "text-navy dark:text-white"
                                }`}
                              >
                                {owned
                                  ? "Owned"
                                  : pending
                                    ? "Pending"
                                    : free
                                      ? "Free"
                                      : `Rs. ${opt.price}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {buyable.length > 0 && (
                        <>
                          <div className="flex items-center justify-between mt-4 font-Poppins">
                            <span className="text-sm text-surface-500">
                              {buyingFullCourse
                                ? "Full course"
                                : `${selected.length} subject${selected.length === 1 ? "" : "s"} selected`}
                            </span>
                            <span className="text-xl font-bold text-navy dark:text-white">
                              Rs. {selectedTotal}
                            </span>
                          </div>
                          <button
                            onClick={() =>
                              handleOrder(buyingFullCourse ? undefined : selected)
                            }
                            disabled={selected.length === 0 || coursePending}
                            className="mt-3 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <FiLock size={16} />
                            {coursePending
                              ? "Payment pending verification"
                              : selected.length === 0
                                ? "Select at least one subject"
                                : buyingFullCourse
                                  ? `${hasSomeSubjects ? "Get" : "Buy"} Full Course · Rs. ${selectedTotal}`
                                  : `Buy ${selected.length} Subject${selected.length === 1 ? "" : "s"} · Rs. ${selectedTotal}`}
                          </button>
                          <p className="mt-2 text-xs text-center text-surface-400 font-Poppins">
                            Untick subjects you don&apos;t need. One payment for everything selected.
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  <div className="mt-6 space-y-3">
                    <p className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-400 font-Poppins">
                      <FiBookOpen className="text-brand-600" size={15} />
                      Access to every lesson in this course
                    </p>
                    <p className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-400 font-Poppins">
                      <FiAward className="text-emerald-600" size={15} />
                      Ask questions on any lesson
                    </p>
                    <p className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-400 font-Poppins">
                      <FiShield className="text-accent-600" size={15} />
                      Message a mentor from your profile
                    </p>
                    <p className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-400 font-Poppins">
                      <FiPlay className="text-brand-600" size={15} />
                      {totallessons} video lessons
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseDetails;
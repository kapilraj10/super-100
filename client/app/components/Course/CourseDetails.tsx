import CoursePlayer from "@/app/utils/CoursePlayer";
import Ratings from "@/app/utils/Ratings";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { IoCheckmarkDoneOutline } from "react-icons/io5";
import { format } from "timeago.js";
import CourseContentList from "../Course/CourseContentList";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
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

  const handleOrder = async () => {
    if (user) {
      router.push(`/payment/qr/${data._id}`);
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

                  {isPurchased ? (
                    <Link
                      href={`/course-access/${data._id}`}
                      className="mt-4 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-emerald-600 text-white text-sm font-semibold font-Poppins hover:bg-emerald-700 transition-all active:scale-[0.98]"
                    >
                      <FiPlay size={16} />
                      Continue Learning
                    </Link>
                  ) : (
                    <button
                      onClick={handleOrder}
                      className="mt-4 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98]"
                    >
                      <FiLock size={16} />
                      {data.price === 0 ? "Enroll for Free" : `Enroll Now · Rs. ${data.price}`}
                    </button>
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
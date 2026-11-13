import Ratings from "@/app/utils/Ratings";
import Link from "next/link";
import React, { FC } from "react";
import { AiOutlineUnorderedList } from "react-icons/ai";
import SafeImage from "../../utils/SafeImage";
import { FiUsers } from "react-icons/fi";

type Props = {
  item: any;
  isProfile?: boolean;
};

const CourseCard: FC<Props> = ({ item, isProfile }) => {
  return (
    <Link
      href={!isProfile ? `/course/${item._id}` : `/course-access/${item._id}`}
      className="group block h-full"
    >
      <div className="h-full rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden shadow-soft dark:shadow-none transition-all duration-300 group-hover:shadow-soft-lg group-hover:-translate-y-1">
        <div className="relative w-full aspect-video bg-surface-50 dark:bg-surface-800 overflow-hidden">
          <SafeImage
            src={item.thumbnail}
            width={640}
            height={360}
            className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            alt={item.name}
          />
        </div>
        <div className="p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 font-Poppins">
              {item.categories}
            </span>
            <span className="text-[11px] text-surface-400 font-Poppins uppercase tracking-wider">
              {item.level}
            </span>
          </div>
          <h3 className="text-lg font-semibold text-navy dark:text-white font-Poppins leading-snug mb-2">
            {item.name}
          </h3>
          <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins line-clamp-2 mb-4">
            {item.description}
          </p>
          <div className="flex items-center justify-between pt-3 border-t border-surface-100 dark:border-surface-800">
            <div className="flex items-center">
              <Ratings rating={item.ratings} />
              <span className="ml-1 text-xs text-surface-500 font-Poppins">
                {item.ratings?.toFixed?.(1) || "0.0"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 text-xs text-surface-400 font-Poppins">
                <AiOutlineUnorderedList size={14} />
                {item.courseData?.length} Lessons
              </div>
              <div className="flex items-center gap-1 text-xs text-surface-400 font-Poppins">
                <FiUsers size={14} />
                {item.purchased}
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-lg font-bold text-navy dark:text-white font-Poppins">
              {item.price === 0 ? "Free" : `Rs. ${item.price}`}
            </span>
            {item.estimatedPrice > item.price && (
              <span className="text-sm text-surface-400 line-through font-Poppins">
                Rs. {item.estimatedPrice}
              </span>
            )}
          </div>
          {!isProfile && item.usesSubjects && item.subjects?.length > 0 && (
            <p className="mt-1 text-xs text-brand-600 dark:text-brand-400 font-Poppins">
              {item.subjects.length} subject{item.subjects.length === 1 ? "" : "s"} included
            </p>
          )}
        </div>
      </div>
    </Link>
  );
};

export default CourseCard;
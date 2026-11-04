import Link from "next/link";
import React, { FC } from "react";
import { FiBookOpen, FiLayers, FiPlay } from "react-icons/fi";
import SafeImage from "../../utils/SafeImage";

// one individually purchasable subject of a course (subject-wise listing)
type Props = {
  item: {
    courseId: string;
    courseName: string;
    categories?: string;
    level?: string;
    thumbnail?: any;
    subject: string;
    price: number;
    estimatedPrice?: number;
    lectureCount: number;
    chapterCount: number;
  };
};

const SubjectCard: FC<Props> = ({ item }) => (
  <Link
    href={`/course/${item.courseId}?subject=${encodeURIComponent(item.subject)}`}
    className="group block h-full"
  >
    <div className="h-full rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden shadow-soft dark:shadow-none transition-all duration-300 group-hover:shadow-soft-lg group-hover:-translate-y-1">
      <div className="relative">
        <SafeImage
          src={item.thumbnail}
          width={500}
          height={300}
          className="w-full h-36 object-cover"
          alt={item.subject}
        />
        <span className="absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-navy/80 text-white px-3 py-1 text-xs font-semibold font-Poppins">
          <FiBookOpen size={12} />
          {item.subject}
        </span>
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
        <h3 className="text-lg font-semibold text-navy dark:text-white font-Poppins leading-snug">
          {item.subject}
        </h3>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mb-4 line-clamp-1">
          from {item.courseName}
        </p>
        <div className="flex items-center gap-4 pt-3 border-t border-surface-100 dark:border-surface-800 text-xs text-surface-400 font-Poppins">
          <span className="flex items-center gap-1">
            <FiLayers size={13} /> {item.chapterCount} chapters
          </span>
          <span className="flex items-center gap-1">
            <FiPlay size={13} /> {item.lectureCount} videos
          </span>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="ml-auto order-last shrink-0 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold font-Poppins group-hover:bg-brand-700">
            {Number(item.price) === 0 ? "Open" : "Buy"}
          </span>
          <span className="text-lg font-bold text-navy dark:text-white font-Poppins">
            {Number(item.price) === 0 ? "Free" : `Rs. ${item.price}`}
          </span>
          {Number(item.estimatedPrice) > Number(item.price) && (
            <span className="text-sm text-surface-400 line-through font-Poppins">
              Rs. {item.estimatedPrice}
            </span>
          )}
        </div>
      </div>
    </div>
  </Link>
);

export default SubjectCard;

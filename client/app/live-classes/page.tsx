"use client";
import React, { FC, useEffect, useState } from "react";
import useAuthState from "@/app/hooks/useAuthState";
import Link from "next/link";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import {
  canJoinNow,
  useGetMeetingsQuery,
} from "@/redux/features/liveclass/meetingApi";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { FiVideo, FiCalendar } from "react-icons/fi";

type Props = {};

const LiveClassesPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { user, ready: authReady } = useAuthState();
  const { data, isLoading, error } = useGetMeetingsQuery(undefined, {
    skip: !user,
    refetchOnMountOrArgChange: true,
  });
  const isAdmin = user?.role === "admin";

  // re-render every 30s so Join buttons enable themselves at the right time
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const liveClasses = data?.meetings ?? [];

  const formatWhen = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return date.toLocaleString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const isUpcoming = (iso: string) => new Date(iso).getTime() > Date.now();

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Live classes"
        description="View and join scheduled Super 100 live classes."
        keywords="Live classes,Zoom,Super 100"
      />
      <Header open={open} setOpen={setOpen} activeItem={7} setRoute={setRoute} route={route} />

      <main className="container-main py-10 min-h-[70vh]">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
            <FiVideo size={20} className="text-brand-600 dark:text-brand-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
            Live classes
          </h1>
        </div>

        {!authReady ? (
          <Loader />
        ) : !user ? (
          <EmptyState
            icon={<FiVideo size={28} />}
            title="Sign in to see live classes"
            description="Live classes are available to signed-in students."
          />
        ) : isLoading ? (
          <Loader />
        ) : error ? (
          <EmptyState
            icon={<FiCalendar size={28} />}
            title="Could not load live classes"
            description="Please refresh the page and try again."
          />
        ) : liveClasses.length === 0 ? (
          <EmptyState
            icon={<FiCalendar size={28} />}
            title="No live classes scheduled"
            description="No live classes are scheduled right now. Check back soon."
          />
        ) : (
          <ul className="space-y-4 max-w-4xl">
            {liveClasses.map((cls) => {
              const upcoming = isUpcoming(cls.scheduledAt);
              return (
                <li
                  key={cls._id}
                  className="rounded-3xl border border-surface-100 dark:border-surface-800 p-6 flex flex-wrap items-center gap-4 bg-white dark:bg-surface-900 hover:shadow-soft-lg transition-all"
                >
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex items-center gap-2 pb-1.5">
                      {cls.status === "live" && <Badge variant="danger">● Live now</Badge>}
                      {upcoming && cls.status === "scheduled" && (
                        <Badge variant="info">Upcoming</Badge>
                      )}
                      {cls.status === "cancelled" && <Badge variant="danger">Cancelled</Badge>}
                    </div>
                    <p className="text-lg font-Poppins font-semibold text-navy dark:text-white">
                      {cls.title}
                    </p>
                    {cls.description && (
                      <p className="text-[14px] text-surface-500 dark:text-surface-400 pt-1 font-Poppins">
                        {cls.description}
                      </p>
                    )}
                    <p className="text-[13px] text-surface-400 font-Poppins pt-2">
                      {formatWhen(cls.scheduledAt)} · {cls.durationMinutes} min
                    </p>
                  </div>
                  {cls.hasMeeting && cls.status !== "cancelled" ? (
                    canJoinNow(cls, isAdmin) ? (
                      <Link
                        href={`/meeting/${cls._id}`}
                        className="inline-flex items-center gap-2 transition-all px-6 py-2.5 rounded-xl font-semibold text-[15px] font-Poppins bg-brand-600 hover:bg-brand-700 text-white shadow-brand hover:shadow-brand-lg"
                      >
                        <FiVideo size={15} />
                        {isAdmin ? "Start" : cls.status === "live" ? "Join Live" : "Join Class"}
                      </Link>
                    ) : (
                      <span
                        title="Joining opens 15 minutes before the class starts"
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-[15px] font-Poppins bg-surface-200 dark:bg-surface-800 text-surface-500 dark:text-surface-400 cursor-not-allowed"
                      >
                        <FiVideo size={15} />
                        {upcoming ? "Opens soon" : "Ended"}
                      </span>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default LiveClassesPage;
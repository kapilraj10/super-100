"use client";
import React, { FC, useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { useGetLiveClassesQuery, LiveClass } from "@/redux/features/liveclass/liveClassApi";
import { useSelector } from "react-redux";
import JitsiMeetEmbed from "../components/LiveClass/JitsiMeetEmbed";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { FiVideo, FiExternalLink, FiCalendar } from "react-icons/fi";

type Props = {};

const LiveClassesPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [activeClass, setActiveClass] = useState<LiveClass | null>(null);
  const { data, isLoading } = useGetLiveClassesQuery(undefined, {});
  const { user } = useSelector((state: any) => state.auth);

  const liveClasses = data?.liveClasses ?? [];

  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      weekday: "short",
      dateStyle: "medium",
      timeStyle: "short",
    });

  const isUpcoming = (iso: string) => new Date(iso).getTime() > Date.now();

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Live Classes | Super100"
        description="Join scheduled live classes"
        keywords="Live classes,Jitsi,Super100"
      />
      <Header open={open} setOpen={setOpen} activeItem={7} setRoute={setRoute} route={route} />

      <main className="container-main py-10 min-h-[70vh]">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
            <FiVideo size={20} className="text-brand-600 dark:text-brand-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-surface-900 dark:text-white">
            Live Classes
          </h1>
        </div>

        {isLoading ? (
          <Loader />
        ) : liveClasses.length === 0 ? (
          <EmptyState
            icon={<FiCalendar size={28} />}
            title="No live classes scheduled"
            description="No live classes are scheduled right now — check back soon!"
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
                      {cls.status === "live" && <Badge variant="danger">● LIVE NOW</Badge>}
                      {upcoming && cls.status === "scheduled" && (
                        <Badge variant="info">UPCOMING</Badge>
                      )}
                      {cls.status === "cancelled" && <Badge variant="danger">CANCELLED</Badge>}
                    </div>
                    <p className="text-lg font-Poppins font-semibold text-surface-900 dark:text-white">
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
                  {cls.joinUrl && cls.status !== "cancelled" ? (
                    <button
                      onClick={() => setActiveClass(cls)}
                      className={`inline-flex items-center gap-2 transition-all px-6 py-2.5 rounded-xl font-semibold text-[15px] font-Poppins ${
                        upcoming || cls.status === "live"
                          ? "bg-brand-600 hover:bg-brand-700 text-white shadow-brand hover:shadow-brand-lg"
                          : "bg-surface-200 dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-300 dark:hover:bg-surface-700"
                      }`}
                    >
                      <FiVideo size={15} />
                      {cls.status === "live" ? "Join Live" : "Join Class"}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* in-page meeting overlay */}
      {activeClass?.joinUrl && (
        <div className="fixed inset-0 z-[999] bg-black/95 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 bg-black/80 border-b border-white/10">
            <p className="text-white font-Poppins font-semibold text-[15px] truncate pr-3">
              {activeClass.title}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activeClass.joinUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-white/70 hover:text-white text-[13px] underline"
              >
                <FiExternalLink size={13} />
                New tab
              </a>
              <button
                onClick={() => setActiveClass(null)}
                className="bg-red-500 hover:bg-red-600 text-white px-4 py-1.5 rounded-lg text-[14px] font-Poppins"
              >
                Leave
              </button>
            </div>
          </div>
          <div className="flex-1 p-2 sm:p-4 min-h-0">
            <JitsiMeetEmbed url={activeClass.joinUrl} displayName={user?.name} />
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default LiveClassesPage;
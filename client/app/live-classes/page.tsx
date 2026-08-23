"use client";
import React, { FC, useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import { useGetLiveClassesQuery, LiveClass } from "@/redux/features/liveclass/liveClassApi";
import { useSelector } from "react-redux";
import JitsiMeetEmbed from "../components/LiveClass/JitsiMeetEmbed";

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

  const isUpcoming = (iso: string) =>
    new Date(iso).getTime() > Date.now();

  return (
    <div className="min-h-screen">
      <Heading
        title="Live Classes | ELearning"
        description="Join scheduled live classes"
        keywords="Live classes,Jitsi,Elearning"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={7}
        setRoute={setRoute}
        route={route}
      />
      <div className="w-full max-w-4xl mx-auto px-4 pt-24 pb-16 min-h-[70vh]">
        <h1 className={`${styles.title} !pb-6`}>Live Classes</h1>

        {isLoading ? (
          <Loader />
        ) : liveClasses.length === 0 ? (
          <p className="text-black dark:text-white text-[16px]">
            No live classes are scheduled right now — check back soon!
          </p>
        ) : (
          <ul className="space-y-4">
            {liveClasses.map((cls) => {
              const upcoming = isUpcoming(cls.scheduledAt);
              return (
                <li
                  key={cls._id}
                  className="border border-slate-200 dark:border-slate-700 rounded-xl p-5 flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900"
                >
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex items-center gap-2 pb-1">
                      {cls.status === "live" && (
                        <span className="bg-red-500 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                          ● LIVE NOW
                        </span>
                      )}
                      {upcoming && cls.status === "scheduled" && (
                        <span className="bg-[#2190ff] text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                          UPCOMING
                        </span>
                      )}
                    </div>
                    <p className="text-[18px] font-Poppins font-semibold text-black dark:text-white">
                      {cls.title}
                    </p>
                    {cls.description && (
                      <p className="text-[14px] text-slate-500 pt-1">
                        {cls.description}
                      </p>
                    )}
                    <p className="text-[13px] text-slate-500 pt-2">
                      🗓 {formatWhen(cls.scheduledAt)} · ⏱ {cls.durationMinutes}{" "}
                      min
                    </p>
                  </div>
                  {cls.joinUrl && cls.status !== "cancelled" ? (
                    <button
                      onClick={() => setActiveClass(cls)}
                      className={`${
                        upcoming || cls.status === "live"
                          ? "bg-[#2190ff] hover:bg-[#147dd8]"
                          : "bg-slate-400 hover:bg-slate-500"
                      } transition text-white px-5 py-2.5 rounded-lg font-semibold text-[15px]`}
                    >
                      {cls.status === "live" ? "Join Live" : "Join Class"}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* in-page meeting overlay */}
      {activeClass?.joinUrl && (
        <div className="fixed inset-0 z-[999] bg-black/90 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 bg-black">
            <p className="text-white font-Poppins font-semibold text-[15px] truncate pr-3">
              {activeClass.title}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activeClass.joinUrl}
                target="_blank"
                rel="noreferrer"
                className="text-white/70 hover:text-white text-[13px] underline"
              >
                New tab
              </a>
              <button
                onClick={() => setActiveClass(null)}
                className="bg-red-500 hover:bg-red-600 text-white px-4 py-1.5 rounded-lg text-[14px]"
              >
                Leave
              </button>
            </div>
          </div>
          <div className="flex-1 p-2 sm:p-4 min-h-0">
            <JitsiMeetEmbed
              url={activeClass.joinUrl}
              displayName={user?.name}
            />
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default LiveClassesPage;

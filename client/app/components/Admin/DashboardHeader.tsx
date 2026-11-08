"use client";
import { ThemeSwitcher } from "@/app/utils/ThemeSwitcher";
import {
  useGetAllNotificationsQuery,
  useUpdateNotificationStatusMutation,
} from "@/redux/features/notifications/notificationsApi";
import React, { FC, useCallback, useEffect, useRef, useState } from "react";
import { IoMdNotificationsOutline } from "react-icons/io";
import socketIO from "socket.io-client";
import { format } from "timeago.js";
import { useSelector } from "react-redux";
import { isSuperAdmin } from "@/app/utils/roles";
const ENDPOINT = process.env.NEXT_PUBLIC_SOCKET_SERVER_URI || "";

type Props = {
  open?: boolean;
  setOpen?: any;
};

const DashboardHeader: FC<Props> = ({ open, setOpen }) => {
  const socketRef = useRef<ReturnType<typeof socketIO> | null>(null);
  const { user } = useSelector((state: any) => state.auth);
  // admin notifications are super-admin data
  const { data, refetch } = useGetAllNotificationsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: typeof window === "undefined" || !isSuperAdmin(user),
  });
  const [updateNotificationStatus, { isSuccess }] =
    useUpdateNotificationStatusMutation();
  const [notifications, setNotifications] = useState<any>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playNotificationSound = useCallback(() => {
    try {
      if (typeof window === "undefined") return;
      const Ctx =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current as AudioContext;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.35);
    } catch {
      // audio is best-effort — never crash on playback failures
    }
  }, []);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (data) {
      setNotifications(
        data.notifications.filter((item: any) => item.status === "unread"),
      );
    }
    if (isSuccess) {
      refetch();
    }
  }, [data, isSuccess, refetch]);

  useEffect(() => {
    if (!ENDPOINT) return;

    const socket = socketIO(ENDPOINT, {
      transports: ["websocket"],
      reconnectionAttempts: 3,
      timeout: 5000,
    });

    socketRef.current = socket;

    const notificationHandler = () => {
      refetch();
      playNotificationSound();
    };

    socket.on("newNotification", notificationHandler);

    return () => {
      socket.off("newNotification", notificationHandler);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playNotificationSound, refetch]);

  const handleNotificationStatusChange = async (id: string) => {
    await updateNotificationStatus(id);
  };

  return (
    <div className="w-full flex items-center justify-end gap-3 py-4 px-6">
      <ThemeSwitcher />
      <div className="relative" onClick={() => setOpen(!open)}>
        <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors">
          <IoMdNotificationsOutline className="text-xl dark:text-white text-surface-700" />
        </button>
        {notifications.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-brand-600 rounded-full min-w-[20px] h-[20px] text-[11px] flex items-center justify-center text-white font-Poppins font-semibold px-1">
            {notifications.length}
          </span>
        )}
      </div>

      {open && (
        <div className="w-[350px] max-h-[60vh] overflow-y-scroll py-3 px-2 border border-surface-100 dark:border-surface-800 dark:bg-surface-900 bg-white shadow-soft-lg dark:shadow-none rounded-2xl absolute top-16 right-6 z-[1000000000]">
          <h5 className="text-center text-[18px] font-Poppins font-bold text-navy dark:text-white p-3">
            Notifications
          </h5>
          {notifications &&
            notifications.map((item: any, index: number) => (
              <div
                className="bg-surface-50 dark:bg-surface-800/50 font-Poppins rounded-xl mb-2 overflow-hidden"
                key={index}
              >
                <div className="w-full flex items-center justify-between p-3">
                  <p className="text-navy dark:text-white text-[13.5px] font-medium">
                    {item.title}
                  </p>
                  <button
                    className="text-[12px] text-brand-600 dark:text-brand-400 shrink-0 ml-2 hover:underline"
                    onClick={() => handleNotificationStatusChange(item._id)}
                  >
                    Mark as read
                  </button>
                </div>
                <p className="px-3 text-surface-500 dark:text-surface-400 text-[13px]">
                  {item.message}
                </p>
                <p className="px-3 pb-2 text-surface-400 text-[12px]">
                  {format(item.createdAt)}
                </p>
              </div>
            ))}
          {notifications.length === 0 && (
            <p className="text-center font-Poppins text-sm text-surface-400 py-8">
              No unread notifications
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default DashboardHeader;
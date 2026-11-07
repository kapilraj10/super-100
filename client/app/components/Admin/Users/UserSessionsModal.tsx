"use client";
import React, { FC } from "react";
import { toast } from "react-hot-toast";
import { format } from "timeago.js";
import { FiMonitor, FiSmartphone } from "react-icons/fi";
import {
  useGetUserSessionsQuery,
  useRemoveUserSessionsMutation,
} from "@/redux/features/user/userApi";

type Session = {
  sessionId: string;
  deviceId: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
};

const deviceLabel = (ua: string) => {
  const u = (ua || "").toLowerCase();
  const mobile = /expo|okhttp|android|iphone|ios|darwin|cfnetwork/.test(u);
  const name = /expo|okhttp|cfnetwork|darwin/.test(u)
    ? "Super100 app"
    : /edg\//.test(u)
      ? "Edge browser"
      : /chrome/.test(u)
        ? "Chrome browser"
        : /firefox/.test(u)
          ? "Firefox browser"
          : /safari/.test(u)
            ? "Safari browser"
            : "Unknown device";
  const os = /android/.test(u)
    ? "Android"
    : /iphone|ipad|ios|darwin|cfnetwork/.test(u)
      ? "iOS"
      : /windows/.test(u)
        ? "Windows"
        : /mac os/.test(u)
          ? "macOS"
          : /linux/.test(u)
            ? "Linux"
            : "";
  return { mobile, text: os ? `${name} · ${os}` : name };
};

// admin: see where a user is logged in and log them out. Login allows one
// device at a time, so a stuck student ("already logged in on another
// device") can log in again once their old session is removed.
const UserSessionsModal: FC<{ userId: string }> = ({ userId }) => {
  const { data, isLoading, refetch } = useGetUserSessionsQuery(userId, {
    refetchOnMountOrArgChange: true,
  });
  const [removeSessions, { isLoading: removing }] = useRemoveUserSessionsMutation();
  const sessions: Session[] = data?.sessions ?? [];

  const remove = async (sessionId?: string) => {
    const msg = sessionId
      ? "Log this device out? The user will need to log in again on it."
      : "Log this user out of every device? They can then log in again on any device.";
    if (!window.confirm(msg)) return;
    try {
      const res: any = await removeSessions({ id: userId, sessionId }).unwrap();
      toast.success(res?.message ?? "Session removed");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not remove the session");
    }
  };

  if (isLoading) {
    return <p className="text-[14px] font-Poppins text-surface-500">Loading sessions…</p>;
  }

  return (
    <div className="font-Poppins">
      {data?.user && (
        <p className="text-[13px] text-surface-500 mb-4">
          {data.user.name} · {data.user.email}
        </p>
      )}

      {sessions.length === 0 ? (
        <p className="text-[14px] text-surface-600 dark:text-surface-300">
          Not logged in anywhere. This user can log in on any device.
        </p>
      ) : (
        <>
          <p className="text-[13px] text-surface-500 mb-3">
            Only one device can be logged in at a time. If this user can&apos;t log in
            (&quot;already logged in on another device&quot;), remove the session below.
          </p>
          <ul className="space-y-2">
            {sessions.map((s) => {
              const d = deviceLabel(s.userAgent);
              return (
                <li
                  key={s.sessionId}
                  className="flex items-center gap-3 rounded-xl border border-surface-200 dark:border-surface-700 p-3"
                >
                  <span className="text-brand-600 dark:text-brand-400">
                    {d.mobile ? <FiSmartphone size={18} /> : <FiMonitor size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium text-navy dark:text-white truncate">
                      {d.text}
                    </p>
                    <p className="text-[12px] text-surface-400 truncate">
                      IP {s.ipAddress || "unknown"} · active {format(s.lastActiveAt)} · logged in{" "}
                      {format(s.createdAt)}
                    </p>
                  </div>
                  <button
                    disabled={removing}
                    onClick={() => remove(s.sessionId)}
                    className="shrink-0 text-[12px] px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60"
                  >
                    Log out
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            disabled={removing}
            onClick={() => remove()}
            className="mt-5 w-full py-2.5 rounded-xl text-[14px] font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 transition-colors"
          >
            {removing ? "Removing…" : "Log out from all devices"}
          </button>
        </>
      )}
    </div>
  );
};

export default UserSessionsModal;

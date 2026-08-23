"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import { toast } from "react-hot-toast";
import {
  useDeleteUserNotificationMutation,
  useGetMyNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useUpdateUserNotificationStatusMutation,
} from "@/redux/features/user/userApi";

type Props = {};

const NotificationsPage: FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading } = useGetMyNotificationsQuery(undefined, {});
  const [updateStatus] = useUpdateUserNotificationStatusMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();
  const [deleteNotification] = useDeleteUserNotificationMutation();

  const notifications: any[] = data?.notifications ?? [];
  const unread = notifications.filter((n) => n.status === "unread");

  const handleMarkAll = async () => {
    try {
      await markAllRead(undefined).unwrap();
      toast.success("All marked as read");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to update notifications.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id).unwrap();
      toast.success("Deleted");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete notification.");
    }
  };

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`Notifications - ELearning`}
          description="Your latest updates"
          keywords="Notifications"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={99}
          setRoute={setRoute}
          route={route}
        />
        <div className="mx-auto max-w-[760px] px-4 py-8">
          <div className="flex items-center justify-between mb-6">
            <h1 className={`${styles.title} !py-0`}>
              Notifications{" "}
              {unread.length > 0 && (
                <span className="text-[#2190ff]">({unread.length} new)</span>
              )}
            </h1>
            {unread.length > 0 && (
              <button
                onClick={() => void handleMarkAll()}
                className="font-Poppins text-[13.5px] text-[#2190ff] hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {isLoading ? (
            <Loader />
          ) : notifications.length === 0 ? (
            <p className="text-center font-Poppins text-black/60 dark:text-white/60 py-16">
              🔕 No notifications yet.
            </p>
          ) : (
            <div className="space-y-3 pb-8">
              {notifications.map((notification) => (
                <div
                  key={notification._id}
                  onClick={() =>
                    notification.status === "unread" &&
                    void updateStatus(notification._id)
                  }
                  className={`group rounded-xl p-4 border cursor-pointer transition ${
                    notification.status === "unread"
                      ? "bg-[#2190ff]/[0.06] border-[#2190ff]/30"
                      : "bg-white dark:bg-slate-900 border-black/5 dark:border-white/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3
                        className={`font-Poppins text-[15px] ${
                          notification.status === "unread"
                            ? "font-bold text-black dark:text-white"
                            : "font-medium text-black/70 dark:text-white/70"
                        }`}
                      >
                        {notification.status === "unread" && (
                          <span className="inline-block w-2 h-2 rounded-full bg-[#2190ff] mr-2 align-middle" />
                        )}
                        {notification.title}
                      </h3>
                      <p className="font-Poppins text-[13.5px] text-black/60 dark:text-white/60 mt-1 whitespace-pre-line">
                        {notification.message}
                      </p>
                      {notification.createdAt ? (
                        <p className="font-Poppins text-[11.5px] text-black/40 dark:text-white/40 mt-2">
                          {new Date(notification.createdAt).toLocaleString()}
                        </p>
                      ) : null}
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(notification._id);
                      }}
                      className="opacity-0 group-hover:opacity-100 transition font-Poppins text-[12px] text-red-500 shrink-0"
                      aria-label="Delete notification"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <Footer />
      </Protected>
    </div>
  );
};

export default NotificationsPage;

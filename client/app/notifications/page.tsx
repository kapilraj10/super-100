"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { toast } from "react-hot-toast";
import {
  useDeleteUserNotificationMutation,
  useGetMyNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useUpdateUserNotificationStatusMutation,
} from "@/redux/features/user/userApi";
import { TableSkeleton } from "../components/ui/Skeleton";
import EmptyState from "../components/ui/EmptyState";
import Badge from "../components/ui/Badge";
import { FiBell, FiTrash2, FiCheckCircle } from "react-icons/fi";

type Props = {};

const NotificationsPage: FC<Props> = () => {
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
      toast.success("All notifications marked as read.");
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't update your notifications. Please try again.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id).unwrap();
      toast.success("Notification deleted.");
    } catch (err: any) {
      toast.error(err?.data?.message || "Couldn't delete the notification. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title="Notifications"
          description="Your latest updates from Super 100."
          keywords="Notifications"
        />
        <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />

        <main className="container-narrow py-10">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
                <FiBell size={20} className="text-brand-600 dark:text-brand-400" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
                Notifications{" "}
                {unread.length > 0 && (
                  <Badge variant="info" className="align-middle">
                    {unread.length} new
                  </Badge>
                )}
              </h1>
            </div>
            {unread.length > 0 && (
              <button
                onClick={() => void handleMarkAll()}
                className="inline-flex items-center gap-1.5 font-Poppins text-[13px] font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                <FiCheckCircle size={15} />
                Mark All as Read
              </button>
            )}
          </div>

          {isLoading ? (
            <TableSkeleton rows={5} cols={3} />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={<FiBell size={28} />}
              title="No notifications yet"
              description="When you have updates, they will appear here."
            />
          ) : (
            <div className="space-y-3 pb-8">
              {notifications.map((notification) => (
                <div
                  key={notification._id}
                  onClick={() =>
                    notification.status === "unread" &&
                    void updateStatus(notification._id)
                  }
                  className={`group rounded-2xl p-5 border cursor-pointer transition-all ${
                    notification.status === "unread"
                      ? "bg-brand-50/50 dark:bg-brand-950/20 border-brand-200 dark:border-brand-900"
                      : "bg-white dark:bg-surface-900 border-surface-100 dark:border-surface-800 hover:shadow-soft-sm"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3
                        className={`font-Poppins text-[15px] ${
                          notification.status === "unread"
                            ? "font-bold text-navy dark:text-white"
                            : "font-medium text-surface-600 dark:text-surface-400"
                        }`}
                      >
                        {notification.status === "unread" && (
                          <span className="inline-block w-2 h-2 rounded-full bg-brand-500 mr-2 align-middle" />
                        )}
                        {notification.title}
                      </h3>
                      <p className="font-Poppins text-[13.5px] text-surface-600 dark:text-surface-400 mt-1 whitespace-pre-line">
                        {notification.message}
                      </p>
                      {notification.createdAt ? (
                        <p className="font-Poppins text-[11.5px] text-surface-400 mt-2">
                          {new Date(notification.createdAt).toLocaleString()}
                        </p>
                      ) : null}
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(notification._id);
                      }}
                      className="opacity-0 group-hover:opacity-100 transition w-8 h-8 rounded-lg flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      aria-label="Delete notification"
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default NotificationsPage;
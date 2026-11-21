import { useUpdatePasswordMutation } from "@/redux/features/user/userApi";
import React, { FC, useEffect, useState } from "react";
import { toast } from "react-hot-toast";

type Props = {};

const ChangePassword: FC<Props> = (props) => {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatePassword, { isSuccess, error, isLoading }] =
    useUpdatePasswordMutation();

  const passwordChangeHandler = async (e: any) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match.");
    } else {
      await updatePassword({ oldPassword, newPassword });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  useEffect(() => {
    if (isSuccess) {
      toast.success("Password changed.");
    }
    if (error) {
      if ("data" in error) {
        const errorData = error as any;
        toast.error(errorData.data.message);
      }
    }
  }, [isSuccess, error]);

  const inputClass =
    "w-full h-11 px-4 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 outline-none text-navy dark:text-white font-Poppins text-sm transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10";

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-xl sm:text-2xl font-bold font-Poppins text-navy dark:text-white mb-5 sm:mb-8">
        Change password
      </h1>
      <form
        onSubmit={passwordChangeHandler}
        className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-4 sm:p-8 space-y-6"
      >
        <div>
          <label className="block font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 mb-2" htmlFor="old-password">
            Current password
          </label>
          <input
            id="old-password"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            required
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="block font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 mb-2" htmlFor="new-password">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="block font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 mb-2" htmlFor="confirm-password">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        <button
          type="submit"
          disabled={isLoading}
          className="w-full sm:w-auto h-11 px-8 rounded-xl bg-brand-600 text-white font-Poppins text-sm font-semibold hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoading ? "Updating…" : "Update"}
        </button>
      </form>
    </div>
  );
};

export default ChangePassword;
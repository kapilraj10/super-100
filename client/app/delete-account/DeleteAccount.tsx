"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { useDeleteMyAccountMutation } from "@/redux/features/auth/authApi";
import CustomModal from "../utils/CustomModal";
import Login from "../components/Auth/Login";

type Props = {};

const DeleteAccount = (props: Props) => {
  const router = useRouter();
  const { user } = useSelector((state: any) => state.auth);
  const [deleteMyAccount, { isLoading, isSuccess, error }] =
    useDeleteMyAccountMutation();
  const [confirmText, setConfirmText] = useState("");
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");

  const isEmailConfirmed =
    confirmText.trim().toLowerCase() === (user?.email ?? "").toLowerCase();

  const handleDelete = async () => {
    if (!isEmailConfirmed) return;
    await deleteMyAccount();
  };

  return (
    <div className="bg-white dark:bg-surface-900">
      <main className="container-main py-12">
        <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white mb-2">
          Request Account{" "}
          <span className="text-red-600">Deletion</span>
        </h1>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mb-8">
          Last updated: September 2026
        </p>

        <div className="space-y-6 text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed text-sm sm:text-base">
          <div className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-500/10 dark:border-red-500/30 p-6">
            <h2 className="text-xl font-bold font-Josefin text-red-700 dark:text-red-400 mb-2">
              Account deletion is permanent
            </h2>
            <p>
              Deleting your account cannot be undone. You will permanently lose
              access to all purchased courses, premium subscriptions, and your
              study history. This action cannot be reversed.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-bold font-Josefin text-surface-900 dark:text-white mb-2">
              What you need to do
            </h2>
            <ol className="list-decimal pl-6 space-y-2">
              <li>Make sure you are signed in to the account you want to delete.</li>
              <li>Scroll down and confirm by typing your account email.</li>
              <li>Click {"\u201C"}Delete my account permanently{"\u201D"}.</li>
            </ol>
          </div>

          <div>
            <h2 className="text-lg font-bold font-Josefin text-surface-900 dark:text-white mb-2">
              What will be deleted
            </h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Account and profile information:</strong> your name,
                email, profile photo, target exam, and target year.
              </li>
              <li>
                <strong>Course and enrollment information:</strong> your course
                enrollments, course progress, and watched lessons.
              </li>
              <li>
                <strong>Quiz and study activity:</strong> quiz attempts,
                answers, scores, study time, and learning analytics associated
                with your account.
              </li>
              <li>
                <strong>Other personal data:</strong> notifications, messages,
                and live-class records tied to your account.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold font-Josefin text-surface-900 dark:text-white mb-2">
              What may be retained
            </h2>
            <p className="mb-2">
              We may retain limited information where required for legal,
              security, fraud-prevention, financial or accounting, or legitimate
              operational reasons. This includes:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                Financial and payment records needed to comply with accounting
                and tax obligations.
              </li>
              <li>
                Records required to detect, prevent, or investigate fraud or
                security incidents.
              </li>
              <li>
                Legal obligations, such as data we are required to keep by
                applicable law or to enforce our terms.
              </li>
            </ul>
            <p className="mt-2">
              Retained data is held only as long as necessary for these
              purposes and is protected by the same safeguards as all other
              personal data.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-bold font-Josefin text-surface-900 dark:text-white mb-2">
              Data retention period
            </h2>
            <p>
              We do not currently enforce a fixed retention period. Account
              data is retained for as long as your account exists or as needed
              to provide our services, and is deleted or anonymized once it is
              no longer required for the purposes described in this policy or
              by law.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-bold font-Josefin text-surface-900 dark:text-white mb-2">
              How to submit your request
            </h2>

            {user ? (
              <div className="rounded-2xl border border-surface-200 dark:border-surface-800 p-6 space-y-4">
                <p>
                  You are signed in as{" "}
                  <strong className="text-surface-900 dark:text-white">
                    {user.email}
                  </strong>
                  . To confirm you understand this action is permanent, type
                  your account email below.
                </p>

                <div>
                  <label className="block text-sm font-Poppins mb-1 text-surface-600 dark:text-surface-400">
                    Your account email
                  </label>
                  <input
                    type="email"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder={user.email}
                    className="w-full rounded-xl border border-surface-300 dark:border-surface-700 bg-white dark:bg-surface-900 px-4 py-3 font-Poppins text-sm outline-none focus:border-brand-500"
                  />
                </div>

                {error && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {(error as any)?.data?.message ??
                      "There was a problem deleting your account. Please try again or contact support."}
                  </p>
                )}

                <button
                  type="button"
                  disabled={!isEmailConfirmed || isLoading}
                  onClick={() => void handleDelete()}
                  className={
                    isEmailConfirmed && !isLoading
                      ? "w-full rounded-xl bg-red-600 py-3 font-Poppins text-sm font-semibold text-white hover:bg-red-700 transition-colors"
                      : "w-full rounded-xl bg-surface-200 dark:bg-surface-800 py-3 font-Poppins text-sm font-semibold text-surface-400 cursor-not-allowed"
                  }
                >
                  {isLoading
                    ? "Deleting..."
                    : isSuccess
                      ? "Account deleted"
                      : "Delete my account permanently"}
                </button>

                {isSuccess && (
                  <p className="text-sm text-green-600 dark:text-green-400">
                    Your account has been deleted. You will be redirected.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-surface-200 dark:border-surface-800 p-6 space-y-4 text-center">
                <p>
                  To request account deletion, please sign in to the account
                  you wish to delete. If you cannot sign in, contact us at{" "}
                  <a
                    href="mailto:support@super100.com"
                    className="text-brand-600 dark:text-brand-400 underline"
                  >
                    support@super100.com
                  </a>
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="rounded-xl bg-brand-600 px-8 py-3 font-Poppins text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
                >
                  Sign in to continue
                </button>
              </div>
            )}

            <p className="mt-4 text-sm text-surface-500 dark:text-surface-400">
              Need help? Contact us at{" "}
              <a
                href="mailto:support@super100.com"
                className="text-brand-600 dark:text-brand-400 underline"
              >
                support@super100.com
              </a>{" "}
              or call +977 9704167805.
            </p>
          </div>
        </div>
      </main>

      {open && (
        <CustomModal
          open={open}
          setOpen={setOpen}
          activeItem={3}
          setRoute={setRoute}
          component={Login}
        />
      )}
    </div>
  );
};

export default DeleteAccount;
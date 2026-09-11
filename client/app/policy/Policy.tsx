"use client";
import React from "react";

type Props = {};

const Policy = (props: Props) => {
  return (
    <div className="bg-white dark:bg-surface-900">
      <main className="container-main py-12">
        <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white mb-2">
          Privacy <span className="text-gradient">Policy</span>
        </h1>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mb-8">
          Last updated: September 2026
        </p>

        <div className="space-y-6 text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed text-sm sm:text-base">
          <p>
            Welcome to Super100. This Privacy Policy explains how we collect,
            use, store, and protect your personal information when you use our
            platform, including the Super100 mobile application and website.
            Your privacy and the safety of your data are important to us. By
            creating an account or using our services, you agree to the
            practices described below.
          </p>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              1. Information We Collect
            </h2>
            <p className="mb-2">We collect the following categories of information:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Account information:</strong> your name, email address,
                a securely hashed password, profile photo (if you upload one),
                your target exam type, and target year.
              </li>
              <li>
                <strong>Study and learning data:</strong> your enrolled courses,
                course progress, watched lessons, quiz attempts, quiz scores,
                study time, and learning analytics used to track your preparation.
              </li>
              <li>
                <strong>Payment and order information:</strong> payment method,
                transaction codes, payment references, and order details needed
                to verify and activate your course purchases and premium
                subscriptions. We do not store your card numbers or banking
                credentials; payments are processed by trusted third-party
                payment providers.
              </li>
              <li>
                <strong>Device and usage information:</strong> basic technical
                data such as device type, operating system, and app version, to
                help us deliver and improve our service.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              2. How We Use Your Information
            </h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>To create and maintain your account, verify your identity, and secure your login.</li>
              <li>To provide course content, quizzes, mock exams, and personalized study analytics.</li>
              <li>To process and verify payments and activate access to paid content.</li>
              <li>To send important service notifications such as payment confirmations and account updates.</li>
              <li>To improve our platform, content, and user experience.</li>
              <li>To provide customer support and respond to your requests.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              3. Data Safety and Security
            </h2>
            <p className="mb-2">
              Protecting your information is a priority. We take reasonable and
              appropriate measures to keep your data safe, including:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Passwords are stored using strong, one-way hashing; they are never stored or shared in plain text.</li>
              <li>Authentication is protected using secure access tokens and session controls.</li>
              <li>Access to user data is restricted to authorized personnel only, on a need-to-know basis.</li>
              <li>Your data is stored on secure servers with industry-standard safeguards.</li>
              <li>We regularly review our security practices and apply updates to protect your information.</li>
            </ul>
            <p className="mt-2">
              Your account credentials are your responsibility. Please choose a
              strong password and do not share your login details with anyone.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              4. Sharing of Information
            </h2>
            <p className="mb-2">
              We do not sell or rent your personal information to anyone. We
              share data only in the following limited circumstances:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Service providers:</strong> trusted third parties that
                help us operate the platform, such as hosting providers,
                payment gateways, and cloud storage, only to the extent needed
                to provide those services.
              </li>
              <li>
                <strong>Legal compliance:</strong> when required by law, court
                order, or government authority, or to protect our rights and
                safety.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              5. Your Account and Your Control
            </h2>
            <p className="mb-2">You have control over your account and data:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Update your profile:</strong> you can edit your name,
                profile photo, exam type, and target year from your profile
                page at any time.
              </li>
              <li>
                <strong>View your data:</strong> you can access your study
                analytics and learning history, including quiz results and
                course progress.
              </li>
              <li>
                <strong>Delete your account:</strong> you can delete your
                account permanently at any time from{" "}
                <a
                  href="/delete-account"
                  className="text-brand-600 dark:text-brand-400 underline"
                >
                  our account deletion page
                </a>{" "}
                or from the Super100 app (Settings &rarr; Account &rarr; Delete
                Account). Deleting your account removes your profile, course
                access, and study data. Financial records may be retained to
                comply with accounting and legal obligations.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              6. Data Retention
            </h2>
            <p>
              We retain your personal information only for as long as necessary
              to provide our services, comply with legal obligations, resolve
              disputes, and enforce our agreements. When the retention period
              ends, your data is securely deleted or anonymized.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              7. Children&apos;s Privacy
            </h2>
            <p>
              Our platform is intended for students aged 13 and above who are
              preparing for medical entrance examinations. We do not knowingly
              collect personal information from children under 13. If you
              believe a child under 13 has provided us personal information,
              please contact us and we will take steps to delete it.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              8. Changes to This Privacy Policy
            </h2>
            <p>
              We may update this Privacy Policy from time to time. Any changes
              will be posted on this page with an updated revision date. We
              encourage you to review this page periodically to stay informed
              about how your information is being protected.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold font-Josefin text-surface-900 dark:text-white mb-3">
              9. Contact Us
            </h2>
            <p className="mb-2">
              If you have any questions about this Privacy Policy, your data,
              or would like to request account deletion, you can reach us at:
            </p>
            <ul className="list-disc pl-6 space-y-1">
              <li>Email: support@super100.com</li>
              <li>Phone: +977 9704167805</li>
              <li>Address: Kathmandu, Nepal</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Policy;
"use client";
import React from "react";

type Props = {};

const Policy = (props: Props) => {
  return (
    <div className="bg-white dark:bg-surface-900">
      <main className="container-main py-12">
        <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white mb-8">
          Platform Terms and <span className="text-gradient">Conditions</span>
        </h1>

        <div className="space-y-4 text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed text-sm sm:text-base">
          <p>
            Welcome to Super100. By accessing or using our platform, you agree
            to be bound by these terms and conditions. Please read them
            carefully before using any of our services.
          </p>
          <p>
            Super100 provides medical entrance preparation materials, including
            video lessons, quizzes, mock exams, and analytics, to help students
            prepare for their entrance examinations. All content is provided for
            educational purposes only and does not constitute professional
            medical advice.
          </p>
          <p>
            Your account is your responsibility. You agree to keep your login
            credentials confidential and to notify us immediately of any
            unauthorized use of your account. You must be at least 13 years old
            to use the platform.
          </p>
          <p>
            Course purchases, premium subscriptions, and quiz access are
            personal to you and may not be shared, transferred, or resold.
            Access to paid content is activated only after payment verification
            by an administrator, which may take up to 24 hours.
          </p>
          <p>
            We respect your privacy. Your personal data is used solely to
            operate and improve the platform, and is never sold to third
            parties. Please refer to our privacy practices for more details.
          </p>
          <p>
            All course materials, question banks, video lessons, and related
            content are the intellectual property of Super100. You may not copy,
            reproduce, distribute, or create derivative works from any part of
            the platform without explicit written permission.
          </p>
          <p>
            While we make every effort to keep our content accurate and current,
            Super100 provides all materials on an &quot;as is&quot; basis and
            makes no
            guarantees regarding examination results or admission outcomes.
          </p>
          <p>
            We may update these terms from time to time. Continued use of the
            platform after changes are posted constitutes acceptance of the
            revised terms. For any questions, please contact our support team.
          </p>
        </div>
      </main>
    </div>
  );
};

export default Policy;
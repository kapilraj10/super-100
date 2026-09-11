"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "../../components/Admin/DashboardHero";
import AdminQuizzes from "../../components/Admin/Quiz/AdminQuizzes";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Quiz Management - Admin"
          description="Manage quizzes, mark them free or paid, and control visibility"
          keywords="quiz,admin,premium"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <AdminQuizzes />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;
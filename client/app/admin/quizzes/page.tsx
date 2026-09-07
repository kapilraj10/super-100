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
        <div className="flex h-screen">
          <div className="1500px:w-[16%] w-1/5">
            <AdminSidebar />
          </div>
          <div className="w-[85%]">
            <DashboardHero />
            <AdminQuizzes />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;
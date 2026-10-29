"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "../../components/Admin/DashboardHero";
import QuizImport from "../../components/Admin/Quiz/QuizImport";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Bulk quiz import · Admin"
          description="Import multiple quizzes from an Excel template."
          keywords="quiz,import,excel,admin"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <QuizImport />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;
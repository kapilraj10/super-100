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
          title="Bulk Quiz Import - Admin"
          description="Import multiple quizzes from an Excel template"
          keywords="quiz,import,excel,admin"
        />
        <div className="flex h-screen">
          <div className="1500px:w-[16%] w-1/5">
            <AdminSidebar />
          </div>
          <div className="w-[85%]">
            <DashboardHero />
            <QuizImport />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;
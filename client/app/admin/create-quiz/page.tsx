"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "../../components/Admin/DashboardHero";
import CreateQuiz from "../../components/Admin/Quiz/CreateQuiz";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <Heading
        title="Create Quiz - Admin"
        description="Create a new quiz, mark it free or paid"
        keywords="quiz,create,admin"
      />
      <div className="flex min-h-screen">
        <div className="flex-shrink-0">
          <AdminSidebar />
        </div>
        <div className="flex-1 min-w-0">
          <DashboardHero />
          <CreateQuiz />
        </div>
      </div>
    </div>
  );
};

export default page;
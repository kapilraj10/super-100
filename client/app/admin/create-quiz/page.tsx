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
      <div className="flex h-screen">
        <div className="1500px:w-[16%] w-1/5">
          <AdminSidebar />
        </div>
        <div className="w-[85%]">
          <DashboardHero />
          <CreateQuiz />
        </div>
      </div>
    </div>
  );
};

export default page;
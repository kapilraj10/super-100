"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "../../../components/Admin/DashboardHero";
import EditQuiz from "../../../components/Admin/Quiz/EditQuiz";

type Props = {};

const page = ({ params }: any) => {
  const id = params?.id;

  return (
    <div>
      <AdminProtected>
        <Heading
          title="Edit Quiz - Admin"
          description="Edit a quiz, toggle free/paid and visibility"
          keywords="quiz,edit,admin"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <EditQuiz id={id} />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;
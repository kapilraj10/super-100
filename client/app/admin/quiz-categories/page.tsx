"use client";
import DashboardHero from "@/app/components/Admin/DashboardHero";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import EditCategories from "../../components/Admin/Customization/EditCategories";
import { DEFAULT_QUIZ_CATEGORIES } from "../../components/Admin/Quiz/quizCategories";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Quiz Categories · Admin"
          description="Manage quiz categories."
          keywords="Super 100,admin,medical entrance"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <EditCategories
              type="QuizCategories"
              title="Quiz Categories"
              defaults={DEFAULT_QUIZ_CATEGORIES}
              withUnits
            />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;

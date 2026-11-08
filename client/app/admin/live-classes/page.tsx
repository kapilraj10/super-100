"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "@/app/components/Admin/DashboardHero";
import AdminLiveClasses from "@/app/components/Admin/LiveClass/AdminLiveClasses";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected allowSubjectAdmin>
        <Heading
          title="Live classes · Admin"
          description="Schedule and manage live Zoom classes."
          keywords="Live Classes,Zoom,Super 100"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <AdminLiveClasses />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;

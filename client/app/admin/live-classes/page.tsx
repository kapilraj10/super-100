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
      <AdminProtected>
        <Heading
          title="Elearning - Admin | Live Classes"
          description="Manage live Jitsi classes"
          keywords="Live Classes,Zoom,Elearning"
        />
        <div className="flex h-screen">
          <div className="1500px:w-[16%] w-1/5">
            <AdminSidebar />
          </div>
          <div className="w-[85%]">
            <DashboardHero />
            <AdminLiveClasses />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;

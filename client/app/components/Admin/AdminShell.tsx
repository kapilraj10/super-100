"use client";
import React from "react";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import AdminSidebar from "./sidebar/AdminSidebar";
import DashboardHero from "./DashboardHero";

// standard admin page frame: guard + sidebar + header
const AdminShell = ({
  title,
  description,
  allowSubjectAdmin = false,
  children,
}: {
  title: string;
  description: string;
  allowSubjectAdmin?: boolean;
  children: React.ReactNode;
}) => (
  <div>
    <AdminProtected allowSubjectAdmin={allowSubjectAdmin}>
      <Heading title={`${title} · Admin`} description={description} keywords="Super 100,admin" />
      <div className="flex min-h-screen">
        <div className="flex-shrink-0">
          <AdminSidebar />
        </div>
        <div className="flex-1 min-w-0">
          <DashboardHero />
          {children}
        </div>
      </div>
    </AdminProtected>
  </div>
);

export default AdminShell;

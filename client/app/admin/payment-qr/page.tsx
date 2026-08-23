"use client";
import AdminProtected from "@/app/hooks/adminProtected";
import Heading from "@/app/utils/Heading";
import React from "react";
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHero from "@/app/components/Admin/DashboardHero";
import AdminPaymentMethods from "@/app/components/Admin/Payments/AdminPaymentMethods";

type Props = {};

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Elearning - Admin | Payment QR"
          description="Manage payment methods and QR codes"
          keywords="Payments,Elearning"
        />
        <div className="flex h-screen">
          <div className="1500px:w-[16%] w-1/5">
            <AdminSidebar />
          </div>
          <div className="w-[85%]">
            <DashboardHero />
            <AdminPaymentMethods />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;

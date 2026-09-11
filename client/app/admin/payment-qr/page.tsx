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
          title="Super100 - Admin | Payment QR"
          description="Manage payment methods and QR codes"
          keywords="Payments,Super100"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <AdminPaymentMethods />
          </div>
        </div>
      </AdminProtected>
    </div>
  );
};

export default page;

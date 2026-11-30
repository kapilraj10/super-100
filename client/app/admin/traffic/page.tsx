"use client";

import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import DashboardHeader from "../../components/Admin/DashboardHeader";
import TrafficSecurityConsole from "../../components/Admin/Traffic/TrafficSecurityConsole";
import Heading from "../../utils/Heading";

export default function TrafficPage() {
  return (
    <div>
      <Heading
        title="Traffic & Security · Admin"
        description="Privacy-conscious application traffic analytics and security controls."
        keywords="Super100, traffic analytics, security"
      />
      <div className="flex">
        <div className="flex-shrink-0">
          <AdminSidebar />
        </div>
        <div className="min-w-0 flex-1">
          <DashboardHeader />
          <TrafficSecurityConsole />
        </div>
      </div>
    </div>
  );
}

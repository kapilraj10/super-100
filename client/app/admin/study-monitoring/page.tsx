'use client'
import DashboardHero from '@/app/components/Admin/DashboardHero'
import AdminProtected from '@/app/hooks/adminProtected'
import Heading from '@/app/utils/Heading'
import React from 'react'
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import StudyMonitoring from "../../components/Admin/Analytics/StudyMonitoring";

type Props = {}

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Study Monitoring - Super100 Admin"
          description="Monitor every student's study time on Super100."
          keywords="Super100,admin,medical entrance"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <StudyMonitoring />
          </div>
        </div>
      </AdminProtected>
    </div>
  )
}

export default page
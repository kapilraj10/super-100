'use client'
import DashboardHero from '@/app/components/Admin/DashboardHero'
import AdminProtected from '@/app/hooks/adminProtected'
import Heading from '@/app/utils/Heading'
import React from 'react'
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import AdminRoutines from "../../components/Admin/Routine/AdminRoutines";

type Props = {}

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Routines - Super100 Admin"
          description="Manage class and study routines shown in the Super100 app."
          keywords="Super100,admin,medical entrance"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <AdminRoutines />
          </div>
        </div>
      </AdminProtected>
    </div>
  )
}

export default page
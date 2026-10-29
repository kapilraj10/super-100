'use client'
import DashboardHero from '@/app/components/Admin/DashboardHero'
import AdminProtected from '@/app/hooks/adminProtected'
import Heading from '@/app/utils/Heading'
import React from 'react'
import AdminSidebar from "../../components/Admin/sidebar/AdminSidebar";
import AllUsers from "../../components/Admin/Users/AllUsers";

type Props = {}

const page = (props: Props) => {
  return (
    <div>
      <AdminProtected>
        <Heading
          title="Users · Admin"
          description="Manage student and admin accounts."
          keywords="Super 100,admin,medical entrance"
        />
        <div className="flex min-h-screen">
          <div className="flex-shrink-0">
            <AdminSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <DashboardHero />
            <AllUsers />
          </div>
        </div>
      </AdminProtected>
    </div>
  )
}

export default page
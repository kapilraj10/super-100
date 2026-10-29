"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useSelector } from "react-redux";
import DashboardSection from "../components/Profile/DashboardSection";

type Props = {};

const DashboardPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { user } = useSelector((state: any) => state.auth);

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading title="Dashboard" description="Track your study progress and recent activity." keywords="Dashboard,Analytics" />
        <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />

        <main className="container-main py-8">
          <div className="mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
              Welcome back, <span className="text-gradient">{user?.name?.split(" ")[0] || "Student"}</span>!
            </h1>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
              Your preparation at a glance.
            </p>
          </div>

          <DashboardSection />
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default DashboardPage;
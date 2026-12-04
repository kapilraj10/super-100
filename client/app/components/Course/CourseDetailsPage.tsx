"use client";
import React, { useState } from "react";
import Header from "../Header";
import Footer from "../Footer";
import CourseDetails from "./CourseDetails";
import type { PublicCourseSummary } from "@/app/lib/publicCourses";

type Props = {
  course: PublicCourseSummary;
};

const CourseDetailsPage = ({ course }: Props) => {
  const [route, setRoute] = useState("Login");
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
      <CourseDetails data={course} setRoute={setRoute} setOpen={setOpen} />
      <Footer />
    </div>
  );
};

export default CourseDetailsPage;
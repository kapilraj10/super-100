"use client";
import React, { useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import FAQ from "../components/FAQ/FAQ";

type Props = {};

const Page = (props: Props) => {
  const [open, setOpen] = useState(false);
  const [activeItem, setActiveItem] = useState(4);
  const [route, setRoute] = useState("Login");

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Frequently asked questions"
        description="Answers to common questions about Super 100 courses, quizzes, payments and your account."
        keywords="FAQ,help,Super 100"
      />
      <Header open={open} setOpen={setOpen} activeItem={activeItem} setRoute={setRoute} route={route} />
      <FAQ isPage />
      <Footer />
    </div>
  );
};

export default Page;
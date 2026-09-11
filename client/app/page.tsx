"use client";
import React from "react";
import Heading from "./utils/Heading";
import Header from "./components/Header";
import Hero from "./components/Route/Hero";
import Stats from "./components/Route/Stats";
import Features from "./components/Route/Features";
import Courses from "./components/Route/Courses";
import Reviews from "./components/Route/Reviews";
import CTA from "./components/Route/CTA";
import FAQ from "./components/FAQ/FAQ";
import Footer from "./components/Footer";

const Page = () => {
  const [open, setOpen] = React.useState(false);
  const [activeItem, setActiveItem] = React.useState(0);
  const [route, setRoute] = React.useState("Login");

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Super100 - Medical Entrance Preparation Platform"
        description="Prepare for medical entrance exams with structured courses, realistic mock tests, powerful practice tools, and performance analytics."
        keywords="medical entrance, MBBS, BDS, CEE, NEET, mock tests, practice questions, Study smart"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={activeItem}
        setRoute={setRoute}
        route={route}
      />
      <Hero />
      <Stats />
      <Features />
      <Courses />
      <Reviews />
      <CTA />
      <FAQ />
      <Footer />
    </div>
  );
};

export default Page;
"use client";
import React from "react";
import Header from "./components/Header";
import Hero from "./components/Route/Hero";
import RankersStrip from "./components/Route/RankersStrip";
import Features from "./components/Route/Features";
import HowItWorks from "./components/Route/HowItWorks";
import Courses from "./components/Route/Courses";
import Reviews from "./components/Route/Reviews";
import CTA from "./components/Route/CTA";
import FAQ from "./components/FAQ/FAQ";
import Footer from "./components/Footer";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";

const Home = () => {
  const [open, setOpen] = React.useState(false);
  const [activeItem] = React.useState(0);
  const [route, setRoute] = React.useState("Login");
  const { data: userData } = useLoadUserQuery(undefined, {});
  const isLoggedIn = !!userData;

  const openSignUp = () => {
    setRoute("Sign-Up");
    setOpen(true);
  };

  return (
    <div className="relative isolate min-h-screen bg-white dark:bg-surface-900 overflow-x-clip">
      {/* shared backdrop behind the transparent header and the hero */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-[1000px] -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[color:var(--brand-bg)] via-white to-white dark:from-surface-900 dark:via-surface-900 dark:to-surface-900" />
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_65%)]" />
        <div className="hero-orb absolute -top-24 -right-24 w-[420px] h-[420px] sm:w-[560px] sm:h-[560px] rounded-full blur-3xl" />
        <div className="hero-orb absolute top-1/4 -left-40 w-[380px] h-[380px] rounded-full blur-3xl" style={{ animationDelay: "4s" }} />
      </div>
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={activeItem}
        setRoute={setRoute}
        route={route}
      />
      <main id="main">
        <Hero isLoggedIn={isLoggedIn} onGetStarted={openSignUp} />
        <RankersStrip />
        <Features />
        <HowItWorks />
        <Courses />
        <Reviews />
        <CTA isLoggedIn={isLoggedIn} onGetStarted={openSignUp} />
        <FAQ />
      </main>
      <Footer />
    </div>
  );
};

export default Home;

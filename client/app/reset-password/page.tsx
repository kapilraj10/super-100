"use client";
import React, { Suspense, useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import ResetPassword from "./ResetPassword";

const Page = () => {
  const [open, setOpen] = useState(false);
  const [activeItem] = useState(-1);
  const [route, setRoute] = useState("Login");

  return (
    <div>
      <Heading
        title="Reset Password - Super100"
        description="Choose a new password for your Super100 account."
        keywords="reset password,forgot password,Super100"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={activeItem}
        setRoute={setRoute}
        route={route}
      />
      <Suspense fallback={null}>
        <ResetPassword
          onLogin={() => {
            setRoute("Login");
            setOpen(true);
          }}
          onRequestNew={() => {
            setRoute("Forgot-Password");
            setOpen(true);
          }}
        />
      </Suspense>
      <Footer />
    </div>
  );
};

export default Page;

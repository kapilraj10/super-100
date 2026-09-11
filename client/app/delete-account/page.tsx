"use client";
import React, { useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import DeleteAccount from "./DeleteAccount";

type Props = {};

const Page = (props: Props) => {
  const [open, setOpen] = useState(false);
  const [activeItem, setActiveItem] = useState(3);
  const [route, setRoute] = useState("Login");

  return (
    <div>
      <Heading
        title="Delete Account - Super100"
        description="Request permanent deletion of your Super100 account and personal data."
        keywords="delete account,account deletion,privacy,Super100"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={activeItem}
        setRoute={setRoute}
        route={route}
      />
      <DeleteAccount />
      <Footer />
    </div>
  );
};

export default Page;
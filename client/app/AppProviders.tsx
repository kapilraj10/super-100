"use client";

import React, { FC, useEffect, useState } from "react";
import { Toaster } from "react-hot-toast";
import { ThemeProvider } from "./utils/theme-provider";
import { Providers } from "./Provider";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import HomePopup from "./components/Route/HomePopup";
import WhatsAppButton from "./components/WhatsAppButton";
import TrafficPageViewTracker from "./components/Traffic/TrafficPageViewTracker";

type Props = {
  children: React.ReactNode;
};

const AppProviders: FC<Props> = ({ children }) => {
  return (
    <Providers>
      <AuthBootstrap />
      <TrafficPageViewTracker />
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        {children}
        <HomePopup />
        <WhatsAppButton />
        <Toaster
          position="top-center"
          reverseOrder={false}
          toastOptions={{
            className: "font-Poppins text-sm",
            style: {
              borderRadius: "12px",
              border: "1px solid rgb(226 232 240)",
              color: "#102a43",
              boxShadow: "0 12px 32px -12px rgb(16 42 67 / 0.25)",
            },
            success: { iconTheme: { primary: "#0b7cb8", secondary: "#fff" } },
            error: { iconTheme: { primary: "#d41224", secondary: "#fff" } },
          }}
        />
      </ThemeProvider>
    </Providers>
  );
};

const AuthBootstrap = () => {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useLoadUserQuery(undefined, { skip: !isClient });

  return null;
};

export default AppProviders;

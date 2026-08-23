"use client";

import React, { FC, useEffect, useState } from "react";
import { SessionProvider } from "next-auth/react";
import { Toaster } from "react-hot-toast";
import { ThemeProvider } from "./utils/theme-provider";
import { Providers } from "./Provider";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";

type Props = {
  children: React.ReactNode;
};

const AppProviders: FC<Props> = ({ children }) => {
  return (
    <Providers>
      <AuthBootstrap />
      <SessionProvider>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <Toaster position="top-center" reverseOrder={false} />
        </ThemeProvider>
      </SessionProvider>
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

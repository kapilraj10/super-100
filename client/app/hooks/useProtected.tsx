"use client";
import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import Loader from "../components/Loader/Loader";
import useAuthState from "./useAuthState";

interface ProtectedProps {
  children: React.ReactNode;
}

// signed-in pages: wait for the /me check, then show the page or send home.
// (redirect() during a client render/effect crashes the app — use the router)
export default function Protected({ children }: ProtectedProps) {
  const router = useRouter();
  const { ready, user } = useAuthState();

  useEffect(() => {
    if (ready && !user) router.replace("/");
  }, [ready, user, router]);

  if (!ready || !user) return <Loader />;
  return <>{children}</>;
}

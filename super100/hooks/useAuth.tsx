import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  activateAccount,
  fetchCurrentUser,
  logoutUser,
  registerUser,
  requestLoginOtp,
  verifyLoginOtp,
  type AuthUser,
} from "@utils/api";
import {
  clearAuthSession,
  getAuthSession,
  type AuthSession,
} from "@utils/storage";

type AuthStatus = "initializing" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  beginSignIn: (
    email: string,
    password: string
  ) => Promise<{ loginToken: string; message: string }>;
  confirmSignIn: (loginToken: string, otp: string) => Promise<void>;
  beginSignUp: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ activationToken: string; message: string }>;
  confirmSignUp: (activationToken: string, otp: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("initializing");

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const session: AuthSession | null = await getAuthSession();
      if (!session) {
        if (!cancelled) setStatus("unauthenticated");
        return;
      }

      const currentUser = await fetchCurrentUser();
      if (cancelled) return;

      if (currentUser) {
        setUser(currentUser);
        setStatus("authenticated");
      } else {
        await clearAuthSession();
        setStatus("unauthenticated");
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const beginSignIn = useCallback(
    (email: string, password: string) =>
      requestLoginOtp({ email, password }),
    []
  );

  const confirmSignIn = useCallback(async (loginToken: string, otp: string) => {
    const signedInUser = await verifyLoginOtp({ loginToken, otp });
    setUser(signedInUser);
    setStatus("authenticated");
  }, []);

  const beginSignUp = useCallback(
    (name: string, email: string, password: string) =>
      registerUser({ name, email, password }),
    []
  );

  const confirmSignUp = useCallback(
    (activationToken: string, otp: string) =>
      activateAccount({ activationToken, otp }),
    []
  );

  const signOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      beginSignIn,
      confirmSignIn,
      beginSignUp,
      confirmSignUp,
      signOut,
    }),
    [
      status,
      beginSignIn,
      confirmSignIn,
      beginSignUp,
      confirmSignUp,
      signOut,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

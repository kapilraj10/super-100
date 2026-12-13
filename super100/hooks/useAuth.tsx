import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  activateAccount,
  fetchCurrentUserOnce,
  loginUser,
  logoutUser,
  registerUser,
  resendActivationOtp,
  type AuthUser,
} from "@utils/api";
import { unregisterPushNotifications } from "@utils/notifications";
import { disconnectSocket } from "@utils/socket";
import {
  clearAuthSession,
  getAuthSession,
  type AuthSession,
} from "@utils/storage";

type AuthStatus = "initializing" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  signIn: (
    email: string,
    password: string,
    signal?: AbortSignal,
  ) => Promise<AuthUser>;
  beginSignUp: (
    name: string,
    email: string,
    phone: string,
    password: string
  ) => Promise<{ activationToken: string; message: string }>;
  confirmSignUp: (activationToken: string, otp: string) => Promise<void>;
  resendSignUpOtp: (
    activationToken: string,
  ) => Promise<{ activationToken: string; message: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("initializing");
  const authRevision = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const revision = authRevision.current;
    const isCurrent = () => !cancelled && revision === authRevision.current;

    async function restoreSession() {
      const session: AuthSession | null = await getAuthSession();
      if (!session) {
        if (isCurrent()) setStatus("unauthenticated");
        return;
      }

      let currentUser: AuthUser | null;
      try {
        currentUser = await fetchCurrentUserOnce();
      } catch {
        // offline / server hiccup — keep the stored session rather than
        // silently dropping tokens the server still considers active
        if (isCurrent()) {
          setUser(session.user);
          setStatus("authenticated");
        }
        return;
      }
      if (!isCurrent()) return;

      if (currentUser) {
        setUser(currentUser);
        setStatus("authenticated");
      } else {
        await clearAuthSession(session.refreshToken).catch(() => undefined);
        if (isCurrent()) setStatus("unauthenticated");
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string, signal?: AbortSignal) => {
      const signedInUser = await loginUser({ email, password }, signal);
      authRevision.current += 1;
      setUser(signedInUser);
      setStatus("authenticated");
      return signedInUser;
    },
    [],
  );

  const beginSignUp = useCallback(
    (name: string, email: string, phone: string, password: string) =>
      registerUser({ name, email, phone, password }),
    []
  );

  const confirmSignUp = useCallback(
    (activationToken: string, otp: string) =>
      activateAccount({ activationToken, otp }),
    []
  );

  const resendSignUpOtp = useCallback(
    (activationToken: string) => resendActivationOtp(activationToken),
    [],
  );

  const signOut = useCallback(async () => {
    authRevision.current += 1;
    try {
      await unregisterPushNotifications();
    } catch {
      // never let a push-token failure keep the user signed in
    }
    disconnectSocket();
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      signIn,
      beginSignUp,
      confirmSignUp,
      resendSignUpOtp,
      signOut,
    }),
    [
      status,
      signIn,
      beginSignUp,
      confirmSignUp,
      resendSignUpOtp,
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

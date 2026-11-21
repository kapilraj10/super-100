import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from "@expo-google-fonts/nunito";
import { Raleway_700Bold, useFonts } from "@expo-google-fonts/raleway";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef } from "react";

import { ZoomNativeHost } from "@components/liveclass/zoom.native.host";
import { NotificationsHost } from "@components/notifications/notifications.host";
import { AuthProvider, useAuth } from "@hooks/useAuth";

import "../global.css";

SplashScreen.preventAutoHideAsync();

// after logging out (or the session ending) send the user to the login
// screen and drop every screen behind it, so "back" can't reopen the app
function SignedOutRedirect() {
  const { status } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const previous = useRef(status);

  useEffect(() => {
    const was = previous.current;
    previous.current = status;
    // the reset-password screen signs out itself and then shows its own
    // "done" message with a button to the login screen
    const onResetScreen = (segments as string[]).includes("reset-password");
    if (was === "authenticated" && status === "unauthenticated" && !onResetScreen) {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, router]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Raleway_700Bold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AuthProvider>
      <NotificationsHost>
        <ZoomNativeHost>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }} />
          <SignedOutRedirect />
        </ZoomNativeHost>
      </NotificationsHost>
    </AuthProvider>
  );
}

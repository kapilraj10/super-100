import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from "@expo-google-fonts/nunito";
import { Raleway_700Bold, useFonts } from "@expo-google-fonts/raleway";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";

import { ZoomNativeHost } from "@components/liveclass/zoom.native.host";
import { NotificationsHost } from "@components/notifications/notifications.host";
import { AuthProvider } from "@hooks/useAuth";

import "../global.css";

SplashScreen.preventAutoHideAsync();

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
        </ZoomNativeHost>
      </NotificationsHost>
    </AuthProvider>
  );
}

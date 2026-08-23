import React, { useEffect, useState, useCallback } from "react";
import * as SecureStore from "expo-secure-store";
import api, { setAuthorizationHeader } from "@/configs/api";

export { setAuthorizationHeader };

export default function useUser() {
  const [user, setUser] = useState<UserType>();
  const [loader, setLoader] = useState(true);
  const [shouldRefetch, setShouldRefetch] = useState(false);

  const fetchUserData = useCallback(async () => {
    setLoader(true);
    try {
      await setAuthorizationHeader();
      const response = await api.get("/me");
      const user = response.data.user;
      if (typeof user.name === "string") {
        await SecureStore.setItemAsync("name", user.name);
      }
      if (typeof user.email === "string") {
        await SecureStore.setItemAsync("email", user.email);
      }
      if (typeof user.avatar === "string") {
        await SecureStore.setItemAsync("avatar", user.avatar);
      }
      setUser(user);
    } catch (error) {
      console.error("Error fetching user data:", error);
    } finally {
      setLoader(false);
    }
  }, []);

  useEffect(() => {
    fetchUserData();
    return () => setShouldRefetch(false);
  }, [fetchUserData, shouldRefetch]);

  const refetch = () => {
    setShouldRefetch(true);
  };

  return { user, loader, refetch };
}

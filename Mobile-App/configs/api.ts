import axios from "axios";
import * as SecureStore from "expo-secure-store";

export const api = axios.create({
  baseURL: `${process.env.EXPO_PUBLIC_SERVER_URI}/api/v1`,
});

export const setAuthorizationHeader = async () => {
  const token = await SecureStore.getItemAsync("accessToken");
  if (token) {
    // The backend authenticates requests via the `access_token` cookie
    api.defaults.headers.common["Cookie"] = `access_token=${token}`;
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  }
};

export default api;

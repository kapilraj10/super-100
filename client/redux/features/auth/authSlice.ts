import { PayloadAction, createSlice } from "@reduxjs/toolkit";

const initialState = {
  token: "",
  user: "",
  // false until the first /me check finishes — gates must wait for it
  // instead of treating "not loaded yet" as "logged out"
  authChecked: false,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    userRegistration: (state, action: PayloadAction<{token: string}>) => {
      state.token = action.payload.token;
    },
    userLoggedIn: (state, action:PayloadAction<{accessToken?:string,user:string}>) => {
      if (action.payload.accessToken) {
        state.token = action.payload.accessToken;
      }
      state.user = action.payload.user;
      state.authChecked = true;
    },
    userLoggedOut: (state) => {
      state.token = "";
      state.user = "";
      state.authChecked = true;
    },
    authCheckFinished: (state) => {
      state.authChecked = true;
    },
  },
});

export const { userRegistration, userLoggedIn, userLoggedOut, authCheckFinished } =
  authSlice.actions;

  export default authSlice.reducer;
"use client";
import SafeImage from "../utils/SafeImage";
import Link from "next/link";
import React, { FC, useEffect, useState } from "react";
import NavItems from "../utils/NavItems";
import { ThemeSwitcher } from "../utils/ThemeSwitcher";
import CustomModal from "../utils/CustomModal";
import Login from "./Auth/Login";
import SignUp from "./Auth/SignUp";
import Verification from "./Auth/Verification";
import { useSession } from "next-auth/react";
import {
  useLogOutQuery,
  useSocialAuthMutation,
} from "@/redux/features/auth/authApi";
import { toast } from "react-hot-toast";
import { signOut } from "next-auth/react";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { FiMenu, FiX, FiUser, FiLogOut, FiSettings } from "react-icons/fi";
import { useRouter, usePathname } from "next/navigation";
import { Logo } from "./ui";

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  activeItem: number;
  route: string;
  setRoute: (route: string) => void;
};

const Header: FC<Props> = ({ activeItem, setOpen, route, open, setRoute }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const { data: userData, isLoading, refetch } = useLoadUserQuery(undefined, {});
  const { data } = useSession();
  const [socialAuth, { isSuccess, error }] = useSocialAuthMutation();
  const [logout, setLogout] = useState(false);
  const [logoutInitiated, setLogoutInitiated] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const { isSuccess: logoutSuccess } = useLogOutQuery(undefined, {
    skip: !logout,
  });

  useEffect(() => {
    if (!isLoading) {
      if (!userData && data) {
        socialAuth({
          email: data?.user?.email,
          name: data?.user?.name,
          avatar: data.user?.image,
        });
        refetch();
      }
      if (data === null && !isLoading && !userData) {
        setLogout(true);
      }
      if (data === null && isSuccess) {
        toast.success("Login Successfully");
      }
    }
  }, [data, userData, isLoading]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenu(false);
    setUserMenu(false);
  }, [pathname]);

  useEffect(() => {
    if (logoutSuccess && logoutInitiated) {
      signOut({ callbackUrl: "/" });
    }
  }, [logoutSuccess, logoutInitiated]);

  const handleLogout = () => {
    setLogoutInitiated(true);
    setLogout(true);
    setUserMenu(false);
    router.push("/");
  };

  return (
    <>
      <div
        className={`w-full transition-all duration-300 ${
          scrolled
            ? "fixed top-0 left-0 z-50 bg-white/80 dark:bg-surface-900/80 backdrop-blur-xl border-b border-surface-100 dark:border-surface-800 shadow-soft-sm"
            : "relative bg-white dark:bg-surface-900 border-b border-surface-100 dark:border-surface-800"
        }`}
      >
        <div className="container-main">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Logo />

            {/* Desktop Nav */}
            <div className="hidden lg:block">
              <NavItems activeItem={activeItem} isMobile={false} isLoggedIn={!!userData} />
            </div>

            {/* Right actions */}
            <div className="flex items-center gap-2">
              <ThemeSwitcher />

              {userData ? (
                <div className="relative">
                  <button
                    onClick={() => setUserMenu(!userMenu)}
                    className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                  >
                    <SafeImage
                      src={userData?.user?.avatar}
                      alt=""
                      width={32}
                      height={32}
                      className="w-8 h-8 rounded-full ring-2 ring-surface-200 dark:ring-surface-700"
                    />
                    <span className="hidden md:block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins max-w-[120px] truncate">
                      {userData?.user?.name}
                    </span>
                  </button>

                  {userMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} />
                      <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-surface-900 rounded-xl shadow-soft-xl border border-surface-100 dark:border-surface-800 py-2 z-50 animate-slide-down">
                        <div className="px-4 py-3 border-b border-surface-100 dark:border-surface-800">
                          <p className="text-sm font-semibold text-surface-900 dark:text-white font-Poppins truncate">
                            {userData?.user?.name}
                          </p>
                          <p className="text-xs text-surface-500 font-Poppins truncate">
                            {userData?.user?.email}
                          </p>
                        </div>
                        {userData?.user?.role === "admin" && (
                          <Link
                            href="/admin"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 font-Poppins"
                          >
                            <FiSettings size={16} />
                            Admin Panel
                          </Link>
                        )}
                        <Link
                          href="/profile"
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 font-Poppins"
                        >
                          <FiUser size={16} />
                          Profile
                        </Link>
                        <div className="border-t border-surface-100 dark:border-surface-800 mt-1 pt-1">
                          <button
                            onClick={handleLogout}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 w-full font-Poppins"
                          >
                            <FiLogOut size={16} />
                            Sign Out
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setOpen(true);
                      setRoute("Login");
                    }}
                    className="px-4 py-2 text-sm font-medium text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white font-Poppins transition-colors rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setOpen(true);
                      setRoute("Sign-Up");
                    }}
                    className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl font-Poppins transition-all active:scale-[0.98]"
                  >
                    Get Started
                  </Link>
                </div>
              )}

              {/* Mobile menu button */}
              <button
                onClick={() => setMobileMenu(!mobileMenu)}
                className="lg:hidden p-2 text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-xl transition-colors"
              >
                {mobileMenu ? <FiX size={20} /> : <FiMenu size={20} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenu && (
          <div className="lg:hidden border-t border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 animate-slide-down">
            <div className="container-main py-2">
              <NavItems
                activeItem={activeItem}
                isMobile={true}
                isLoggedIn={!!userData}
                onNavigate={() => setMobileMenu(false)}
              />
              {!userData && (
                <div className="px-6 pb-4 flex flex-col gap-2">
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenu(false);
                      setOpen(true);
                      setRoute("Login");
                    }}
                    className="px-4 py-2.5 text-center text-sm font-medium text-surface-600 dark:text-surface-400 border border-surface-200 dark:border-surface-700 rounded-xl font-Poppins"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenu(false);
                      setOpen(true);
                      setRoute("Sign-Up");
                    }}
                    className="px-4 py-2.5 text-center text-sm font-semibold text-white bg-brand-600 rounded-xl font-Poppins"
                  >
                    Get Started
                  </Link>
                </div>
              )}
              {userData && (
                <div className="px-6 pb-4 border-t border-surface-100 dark:border-surface-800 pt-4 mt-2">
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 font-Poppins"
                  >
                    <FiLogOut size={16} />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Auth Modals */}
      {route === "Login" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={Login} refetch={refetch} />
      )}
      {route === "Sign-Up" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={SignUp} />
      )}
      {route === "Verification" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={Verification} />
      )}
    </>
  );
};

export default Header;

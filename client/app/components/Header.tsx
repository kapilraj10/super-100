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
import ForgotPassword from "./Auth/ForgotPassword";
import { useLogOutMutation } from "@/redux/features/auth/authApi";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { FiMenu, FiX, FiUser, FiLogOut, FiSettings } from "react-icons/fi";
import { usePathname } from "next/navigation";
import { Logo } from "./ui";
import { adminHome, canUseAdminPanel } from "../utils/roles";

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
  const { data: userData, refetch } = useLoadUserQuery(undefined, {});
  const [logOut, { isLoading: logoutLoading }] = useLogOutMutation();
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenu(false);
    setUserMenu(false);
  }, [pathname]);

  // drawer: close on Escape and lock background scroll while open
  useEffect(() => {
    if (!mobileMenu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileMenu(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mobileMenu]);

  useEffect(() => {
    if (!userMenu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setUserMenu(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [userMenu]);

  const openAuth = (target: "Login" | "Sign-Up") => {
    setMobileMenu(false);
    setOpen(true);
    setRoute(target);
  };

  const handleLogout = async () => {
    setUserMenu(false);
    setMobileMenu(false);
    try {
      await logOut(undefined).unwrap();
    } catch {
      // best-effort — still clear the local session below
    }
    window.location.href = "/";
  };

  // over the landing hero the bar starts transparent and turns solid on scroll
  const transparent = pathname === "/" && !scrolled;

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full transition-[background-color,box-shadow,border-color] duration-300 border-b ${
          transparent
            ? "bg-transparent border-transparent"
            : "bg-white/85 dark:bg-surface-900/85 backdrop-blur-lg border-surface-100 dark:border-surface-800 shadow-soft-sm"
        }`}
      >
        <div className="container-main">
          <div className="flex items-center justify-between h-[68px] gap-4">
            <Logo priority />

            {/* Desktop Nav */}
            <NavItems activeItem={activeItem} isMobile={false} isLoggedIn={!!userData} />

            {/* Right actions */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <ThemeSwitcher />

              {userData ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenu(!userMenu)}
                    aria-haspopup="menu"
                    aria-expanded={userMenu}
                    aria-label="Account menu"
                    className="flex items-center gap-2 pl-1.5 pr-1.5 md:pr-3 py-1.5 rounded-xl hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors focus-ring"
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
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-surface-900 rounded-xl shadow-soft-xl border border-surface-100 dark:border-surface-800 py-2 z-50 animate-slide-down"
                      >
                        <div className="px-4 py-3 border-b border-surface-100 dark:border-surface-800">
                          <p className="text-sm font-semibold text-navy dark:text-white font-Poppins truncate">
                            {userData?.user?.name}
                          </p>
                          <p className="text-xs text-surface-500 font-Poppins truncate">
                            {userData?.user?.email}
                          </p>
                        </div>
                        {canUseAdminPanel(userData?.user) && (
                          <Link
                            href={adminHome(userData?.user)}
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 font-Poppins"
                          >
                            <FiSettings size={16} />
                            Admin Panel
                          </Link>
                        )}
                        <Link
                          href="/profile"
                          role="menuitem"
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 font-Poppins"
                        >
                          <FiUser size={16} />
                          Profile
                        </Link>
                        <div className="border-t border-surface-100 dark:border-surface-800 mt-1 pt-1">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleLogout}
                            disabled={logoutLoading}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 w-full font-Poppins disabled:opacity-60"
                          >
                            <FiLogOut size={16} />
                            {logoutLoading ? "Signing out…" : "Sign Out"}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuth("Login")}
                    className="px-4 py-2 text-sm font-medium text-surface-700 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white font-Poppins transition-colors rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 focus-ring"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth("Sign-Up")}
                    className="px-4 h-10 text-sm font-semibold text-white bg-accent-600 hover:bg-accent-700 rounded-xl font-Poppins shadow-accent transition-all active:scale-[0.98] focus-ring"
                  >
                    Get Started
                  </button>
                </div>
              )}

              {/* Mobile menu button */}
              <button
                type="button"
                onClick={() => setMobileMenu(!mobileMenu)}
                aria-label={mobileMenu ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenu}
                aria-controls="mobile-drawer"
                className="lg:hidden w-11 h-11 flex items-center justify-center text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-xl transition-colors focus-ring"
              >
                {mobileMenu ? <FiX size={22} /> : <FiMenu size={22} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-[60] transition-[opacity,visibility] duration-300 ${
          mobileMenu ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div
          className="absolute inset-0 bg-navy/40 backdrop-blur-[2px]"
          onClick={() => setMobileMenu(false)}
        />
        <div
          id="mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className={`absolute right-0 top-0 h-full w-[85%] max-w-[340px] bg-white dark:bg-surface-900 shadow-soft-xl flex flex-col transition-transform duration-300 ease-out ${
            mobileMenu ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between h-[68px] px-4 border-b border-surface-100 dark:border-surface-800">
            <Logo size="sm" />
            <button
              type="button"
              onClick={() => setMobileMenu(false)}
              aria-label="Close menu"
              className="w-11 h-11 flex items-center justify-center text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-xl focus-ring"
            >
              <FiX size={22} />
            </button>
          </div>
          {mobileMenu && (
            <div className="flex-1 overflow-y-auto px-3">
              <NavItems
                activeItem={activeItem}
                isMobile={true}
                isLoggedIn={!!userData}
                onNavigate={() => setMobileMenu(false)}
              />
            </div>
          )}
          <div className="p-4 border-t border-surface-100 dark:border-surface-800">
            {!userData ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => openAuth("Sign-Up")}
                      className="h-12 text-sm font-semibold text-white bg-accent-600 hover:bg-accent-700 rounded-xl font-Poppins focus-ring"
                >
                  Get Started
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("Login")}
                      className="h-12 text-sm font-medium text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700 rounded-xl font-Poppins focus-ring"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                disabled={logoutLoading}
                  className="flex items-center gap-3 h-12 px-4 w-full text-sm text-red-600 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 font-Poppins disabled:opacity-60 focus-ring"
              >
                <FiLogOut size={16} />
                {logoutLoading ? "Signing out…" : "Sign Out"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auth Modals */}
      {route === "Login" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={Login} refetch={refetch} />
      )}
      {route === "Sign-Up" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={SignUp} />
      )}
      {route === "Forgot-Password" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={ForgotPassword} />
      )}
      {route === "Verification" && open && (
        <CustomModal open={open} setOpen={setOpen} setRoute={setRoute} activeItem={activeItem} component={Verification} />
      )}
    </>
  );
};

export default Header;

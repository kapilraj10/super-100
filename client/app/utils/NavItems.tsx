import Link from "next/link";
import React from "react";
import { usePathname } from "next/navigation";
import { Logo } from "../components/ui";

export const navItemsData = [
  { name: "Home", url: "/" },
  { name: "Courses", url: "/courses" },
  { name: "Quizzes", url: "/quizzes" },
  { name: "Leaderboard", url: "/leaderboard" },
  { name: "About", url: "/about" },
  { name: "FAQ", url: "/faq" },
];

type Props = {
  activeItem: number;
  isMobile: boolean;
  isLoggedIn?: boolean;
  onNavigate?: () => void;
};

const NavItems: React.FC<Props> = ({
  activeItem,
  isMobile,
  isLoggedIn,
  onNavigate,
}) => {
  const pathname = usePathname();
  const navItems = navItemsData.filter(
    (item) => item.name !== "Quizzes" || isLoggedIn,
  );

  if (isMobile) {
    return (
      <div className="flex flex-col py-4">
        <Link href="/" passHref onClick={onNavigate} className="px-6 py-2 mb-2">
          <Logo />
        </Link>
        <div className="w-full h-px bg-surface-100 dark:bg-surface-800 my-2" />
        {navItems.map((item, index) => {
          const isActive =
            item.url === "/"
              ? pathname === "/"
              : (pathname ?? "").startsWith(item.url);
          return (
            <Link href={item.url} passHref key={index} onClick={onNavigate}>
              <span
                className={`block py-3 px-6 text-[15px] font-Poppins transition-colors ${
                  isActive
                    ? "text-brand-600 dark:text-brand-400 font-semibold bg-brand-50 dark:bg-brand-950/30"
                    : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white hover:bg-surface-50 dark:hover:bg-surface-800/50"
                }`}
              >
                {item.name}
              </span>
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div className="hidden lg:flex items-center gap-1">
      {navItems.map((item, index) => {
        const isActive =
          item.url === "/"
            ? pathname === "/"
            : (pathname ?? "").startsWith(item.url);
        return (
          <Link href={item.url} passHref key={index}>
            <span
              className={`px-4 py-2 text-[14px] font-Poppins font-medium rounded-lg transition-all duration-150 ${
                isActive
                  ? "text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/30"
                  : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800"
              }`}
            >
              {item.name}
            </span>
          </Link>
        );
      })}
    </div>
  );
};

export default NavItems;

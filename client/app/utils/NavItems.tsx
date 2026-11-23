import Link from "next/link";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export const navItemsData = [
  { name: "Home", url: "/" },
  { name: "Features", url: "/#features" },
  { name: "Courses", url: "/courses" },
  { name: "Live Classes", url: "/live-classes" },
  { name: "Quizzes", url: "/quizzes" },
  { name: "Leaderboard", url: "/leaderboard" },
  { name: "About", url: "/about" },
  { name: "FAQ", url: "/faq" },
];

// on the landing page, highlight "Features" while that section is on screen
const useHomeSection = (enabled: boolean) => {
  const [section, setSection] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === "undefined") return;
    const el = document.getElementById("features");
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setSection(entry.isIntersecting ? "features" : null),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled]);

  return section;
};

type Props = {
  activeItem: number;
  isMobile: boolean;
  isLoggedIn?: boolean;
  onNavigate?: () => void;
};

const NavItems: React.FC<Props> = ({ isMobile, isLoggedIn, onNavigate }) => {
  const pathname = usePathname() ?? "";
  const onHome = pathname === "/";
  const homeSection = useHomeSection(onHome);
  const navItems = navItemsData.filter(
    (item) =>
      (item.name !== "Quizzes" && item.name !== "Live Classes") || isLoggedIn,
  );

  const isActive = (url: string) => {
    if (url === "/#features") return onHome && homeSection === "features";
    if (url === "/") return onHome && homeSection === null;
    return pathname.startsWith(url);
  };

  if (isMobile) {
    return (
      <nav aria-label="Mobile" className="flex flex-col py-2">
        {navItems.map((item) => {
          const active = isActive(item.url);
          return (
            <Link
              href={item.url}
              key={item.name}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between min-h-[48px] px-4 rounded-xl text-[15px] font-Poppins transition-colors focus-ring ${
                active
                  ? "text-brand-700 dark:text-brand-300 font-semibold bg-brand-50 dark:bg-brand-950/40"
                  : "text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white hover:bg-surface-50 dark:hover:bg-surface-800/50"
              }`}
            >
              {item.name}
              {active && <span className="w-1.5 h-1.5 rounded-full bg-accent-500" aria-hidden />}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className="hidden lg:flex items-center gap-0.5">
      {navItems.map((item) => {
        const active = isActive(item.url);
        return (
          <Link
            href={item.url}
            key={item.name}
            aria-current={active ? "page" : undefined}
            className={`relative px-3.5 py-2 text-[14px] font-Poppins font-medium rounded-lg transition-colors duration-150 focus-ring ${
              active
                ? "text-brand-700 dark:text-brand-300"
                : "text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white hover:bg-surface-100/70 dark:hover:bg-surface-800"
            }`}
          >
            {item.name}
            <span
              aria-hidden
              className={`absolute left-3.5 right-3.5 -bottom-0.5 h-0.5 rounded-full bg-accent-500 transition-transform duration-300 origin-left ${
                active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
};

export default NavItems;

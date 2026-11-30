"use client";
import { FC, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SafeImage from "../../../utils/SafeImage";
import { useLogOutMutation } from "../../../../redux/features/auth/authApi";
import { Logo } from "../../ui";
import { isSuperAdmin, roleLabel } from "../../../utils/roles";
import {
  FiHome,
  FiUsers,
  FiFileText,
  FiVideo,
  FiTv,
  FiHelpCircle,
  FiGrid,
  FiLayers,
  FiCreditCard,
  FiGlobe,
  FiBookOpen,
  FiTag,
  FiBell,
  FiSliders,
  FiInfo,
  FiAward,
  FiBarChart2,
  FiCalendar,
  FiClock,
  FiShoppingBag,
  FiLogOut,
  FiChevronLeft,
  FiChevronRight,
  FiMenu,
  FiX,
  FiBook,
  FiUserCheck,
  FiShield,
} from "react-icons/fi";

interface ItemProps {
  title: string;
  to: string;
  icon: JSX.Element;
}

const Item: FC<ItemProps & { activePath: string; collapsed: boolean; onNavigate?: () => void }> = ({
  title,
  to,
  icon,
  activePath,
  collapsed,
  onNavigate,
}) => {
  const active = activePath === to || (to !== "/admin" && activePath.startsWith(to));
  return (
    <Link
      href={to}
      onClick={onNavigate}
      title={collapsed ? title : undefined}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-Poppins text-[13.5px] font-medium transition-all ${
        active
          ? "bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-400 font-semibold"
          : "text-surface-500 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 hover:text-surface-800 dark:hover:text-surface-200"
      } ${collapsed ? "justify-center" : ""}`}
    >
      <span className="shrink-0 text-[17px]">{icon}</span>
      {!collapsed && <span className="whitespace-nowrap">{title}</span>}
    </Link>
  );
};

const SectionLabel: FC<{ children: React.ReactNode; expanded: boolean }> = ({
  children,
  expanded,
}) =>
  expanded ? (
    <p className="px-4 pt-5 pb-2 font-Poppins text-[11px] font-bold uppercase tracking-wider text-surface-400">
      {children}
    </p>
  ) : null;

const Sidebar = () => {
  const { user } = useSelector((state: any) => state.auth);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const superAdmin = isSuperAdmin(user);

  const [logOut, { isSuccess: logoutSuccess, isLoading: logoutLoading }] =
    useLogOutMutation();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (logoutSuccess) {
      window.location.href = "/";
    }
  }, [logoutSuccess]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const logOutHandler = () => {
    logOut(undefined);
  };

  if (!mounted) {
    return <aside className="hidden lg:flex w-[260px] h-screen shrink-0 bg-white dark:bg-surface-900 border-r border-surface-100 dark:border-surface-800" />;
  }

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile toggle button */}
      {!mobileOpen && (
        <button
          onClick={() => setMobileOpen(true)}
          className="fixed top-4 left-4 z-40 lg:hidden w-10 h-10 flex items-center justify-center rounded-xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300 shadow-soft-lg"
          aria-label="Open menu"
        >
          <FiMenu size={20} />
        </button>
      )}

      <aside
        className={`flex flex-col bg-white dark:bg-surface-900 border-r border-surface-100 dark:border-surface-800 transition-all duration-300 ${
          isCollapsed ? "lg:w-[72px]" : "lg:w-[260px]"
        } ${
          mobileOpen
            ? "fixed inset-y-0 left-0 z-50 w-[280px] translate-x-0"
            : "fixed inset-y-0 left-0 z-50 w-[280px] -translate-x-full"
        } lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:shrink-0`}
      >
        {/* Brand */}
        <div
          className={`flex items-center h-16 px-4 border-b border-surface-100 dark:border-surface-800 ${
            isCollapsed ? "lg:justify-center" : "lg:justify-between"
          } justify-between`}
        >
          <div className={`${isCollapsed ? "lg:hidden" : ""} block`}>
            <Logo collapsed={isCollapsed && !mobileOpen} />
          </div>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden lg:flex w-8 h-8 items-center justify-center rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800 text-surface-500 dark:text-surface-400"
            aria-label="Toggle sidebar"
          >
            {isCollapsed ? <FiChevronRight size={16} /> : <FiChevronLeft size={16} />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800 text-surface-500 dark:text-surface-400"
            aria-label="Close menu"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* Profile */}
        {(!isCollapsed || mobileOpen) && (
          <div className="px-4 py-4 border-b border-surface-100 dark:border-surface-800">
            <div className="flex items-center gap-3">
              <SafeImage
                src={user?.avatar}
                width={40}
                height={40}
                alt=""
                className="w-10 h-10 rounded-full object-cover ring-2 ring-brand-200 dark:ring-brand-800"
              />
              <div className="min-w-0">
                <p className="font-Poppins text-sm font-semibold text-navy dark:text-white truncate">
                  {user?.name}
                </p>
                <p className="font-Poppins text-[11px] capitalize text-brand-600 dark:text-brand-400">
                  {roleLabel(user?.role)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable menu */}
        {superAdmin ? (
        <nav className="flex-1 overflow-y-auto px-3 py-4 hover-scroll">
          <Item title="Dashboard" to="/admin" icon={<FiHome />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <SectionLabel expanded={!isCollapsed || mobileOpen}>Data</SectionLabel>
          <Item title="Users" to="/admin/users" icon={<FiUsers />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Invoices" to="/admin/invoices" icon={<FiFileText />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <SectionLabel expanded={!isCollapsed || mobileOpen}>Content</SectionLabel>
          <Item title="Subjects" to="/admin/subjects" icon={<FiBook />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Create Course" to="/admin/create-course" icon={<FiVideo />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Courses" to="/admin/courses" icon={<FiVideo />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Live Classes" to="/admin/live-classes" icon={<FiTv />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <Item title="Routines" to="/admin/routines" icon={<FiCalendar />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <Item title="CEE Rankers" to="/admin/cee-rankers" icon={<FiAward />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Quizzes" to="/admin/quizzes" icon={<FiHelpCircle />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Create Quiz" to="/admin/create-quiz" icon={<FiHelpCircle />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Quiz Categories" to="/admin/quiz-categories" icon={<FiTag />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Bulk Quiz Import" to="/admin/bulk-import-quiz" icon={<FiLayers />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Payment Methods" to="/admin/payment-qr" icon={<FiGrid />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Payments" to="/admin/payments" icon={<FiCreditCard />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <SectionLabel expanded={!isCollapsed || mobileOpen}>Customization</SectionLabel>
          <Item title="Hero Banner" to="/admin/hero" icon={<FiGlobe />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="FAQ" to="/admin/faq" icon={<FiBookOpen />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Categories" to="/admin/categories" icon={<FiTag />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Popups" to="/admin/popups" icon={<FiBell />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="About & Our Team" to="/admin/about" icon={<FiInfo />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <SectionLabel expanded={!isCollapsed || mobileOpen}>Management</SectionLabel>
          <Item title="Subject Admins" to="/admin/subject-admins" icon={<FiUserCheck />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Team" to="/admin/team" icon={<FiSliders />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />

          <SectionLabel expanded={!isCollapsed || mobileOpen}>Analytics</SectionLabel>
          <Item title="Traffic & Security" to="/admin/traffic" icon={<FiShield />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Course Analytics" to="/admin/courses-analytics" icon={<FiBarChart2 />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Order Analytics" to="/admin/orders-analytics" icon={<FiShoppingBag />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="User Analytics" to="/admin/users-analytics" icon={<FiUsers />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Study Monitoring" to="/admin/study-monitoring" icon={<FiClock />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
        </nav>
        ) : (
        // subject admins only get their own subjects' content + live classes
        <nav className="flex-1 overflow-y-auto px-3 py-4 hover-scroll">
          <SectionLabel expanded={!isCollapsed || mobileOpen}>My Teaching</SectionLabel>
          <Item title="My Subjects" to="/admin/subjects" icon={<FiBook />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
          <Item title="Live Classes" to="/admin/live-classes" icon={<FiTv />} activePath={pathname ?? "/"} collapsed={isCollapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
        </nav>
        )}

        {/* Logout */}
        <div className="p-3 border-t border-surface-100 dark:border-surface-800">
          <button
            onClick={logOutHandler}
            disabled={logoutLoading}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-Poppins text-[13.5px] font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-all w-full ${
              isCollapsed && !mobileOpen ? "justify-center" : ""
            } disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <FiLogOut size={17} className="shrink-0" />
            {(!isCollapsed || mobileOpen) &&
              (logoutLoading ? "Signing out…" : "Sign Out")}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
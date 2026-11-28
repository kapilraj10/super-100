import React, { FC } from "react";
import SafeImage from "../../utils/SafeImage";
import { RiLockPasswordLine } from "react-icons/ri";
import { SiCoursera } from "react-icons/si";
import { AiOutlineBarChart, AiOutlineLogout } from "react-icons/ai";
import { MdOutlineAdminPanelSettings } from "react-icons/md";
import { FiCalendar, FiClipboard, FiClock, FiGrid, FiMessageSquare, FiVideo } from "react-icons/fi";
import Link from "next/link";
import { adminHome, canUseAdminPanel } from "../../utils/roles";

type Props = {
  user: any;
  active: number;
  avatar: string | null;
  setActive: (active: number) => void;
  logOutHandler: any;
};

const SideBarProfile: FC<Props> = ({
  user,
  active,
  avatar,
  setActive,
  logOutHandler,
}) => {
  const links = [
    { id: 0, icon: <FiGrid size={20} />, label: "Dashboard" },
    {
      id: 1,
      icon: (
        <SafeImage
          src={user.avatar}
          width={28}
          height={28}
          alt=""
          className="w-7 h-7 rounded-full object-cover"
        />
      ),
      label: "My Account",
    },
    { id: 2, icon: <RiLockPasswordLine size={20} />, label: "Change Password" },
    { id: 3, icon: <SiCoursera size={20} />, label: "Enrolled Courses" },
    { id: 4, icon: <AiOutlineBarChart size={20} />, label: "My Analytics" },
    { id: 5, icon: <FiMessageSquare size={20} />, label: "Messages" },
    // 6 is the admin dashboard link below
    { id: 7, icon: <FiCalendar size={20} />, label: "Routine" },
    { id: 8, icon: <FiClock size={20} />, label: "Study Tracker" },
    { id: 9, icon: <FiClipboard size={20} />, label: "Mock Tests" },
  ];

  return (
    <div className="flex flex-row lg:flex-col h-full overflow-x-auto lg:overflow-visible no-scrollbar">
      {links.map((link) => (
        <button
          key={link.id}
          onClick={() => setActive(link.id)}
          className={`shrink-0 whitespace-nowrap flex items-center gap-2 lg:gap-3 px-3.5 lg:px-4 py-3 lg:py-3.5 font-Poppins text-[13px] lg:text-sm transition-all border-b-2 lg:border-b-0 lg:border-l-2 ${
            active === link.id
              ? "bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-400 font-semibold border-brand-500"
              : "border-transparent text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
          }`}
        >
          <span className="shrink-0">{link.icon}</span>
          <span>{link.label}</span>
        </button>
      ))}

      <Link
        href="/live-classes"
        className="shrink-0 whitespace-nowrap flex items-center gap-2 lg:gap-3 px-3.5 lg:px-4 py-3 lg:py-3.5 font-Poppins text-[13px] lg:text-sm transition-all border-b-2 lg:border-b-0 lg:border-l-2 border-transparent text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
      >
        <span className="shrink-0">
          <FiVideo size={20} />
        </span>
        <span>Live Classes</span>
      </Link>

      {canUseAdminPanel(user) && (
        <Link
          href={adminHome(user)}
          className={`shrink-0 whitespace-nowrap flex items-center gap-2 lg:gap-3 px-3.5 lg:px-4 py-3 lg:py-3.5 font-Poppins text-[13px] lg:text-sm transition-all border-b-2 lg:border-b-0 lg:border-l-2 ${
            active === 6
              ? "bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-400 font-semibold border-brand-500"
              : "border-transparent text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
          }`}
        >
          <span className="shrink-0">
            <MdOutlineAdminPanelSettings size={20} />
          </span>
          <span>Admin Dashboard</span>
        </Link>
      )}

      <button
        onClick={() => logOutHandler()}
        className="shrink-0 whitespace-nowrap flex items-center gap-2 lg:gap-3 px-3.5 lg:px-4 py-3 lg:py-3.5 font-Poppins text-[13px] lg:text-sm transition-all border-b-2 lg:border-b-0 lg:border-l-2 border-transparent text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 lg:mt-auto"
      >
        <span className="shrink-0">
          <AiOutlineLogout size={20} />
        </span>
        <span>Sign Out</span>
      </button>
    </div>
  );
};

export default SideBarProfile;
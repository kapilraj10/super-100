"use client";
import React, { FC, useEffect, useState } from "react";
import SideBarProfile from "./SideBarProfile";
import { useLogOutMutation } from "../../../redux/features/auth/authApi";
import ProfileInfo from "./ProfileInfo";
import ChangePassword from "./ChangePassword";
import CourseCard from "../Course/CourseCard";
import MyAnalytics from "./MyAnalytics";
import Messages from "./Messages";
import MyRoutine from "./MyRoutine";
import StudyTracker from "./StudyTracker";
import MockTests from "./MockTests";
import { useGetUsersAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import EmptyState from "../ui/EmptyState";
import DashboardSection from "./DashboardSection";
import { FiBookOpen } from "react-icons/fi";

type Props = {
  user: any;
};

const Profile: FC<Props> = ({ user }) => {
  const [scroll, setScroll] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [courses, setCourses] = useState([]);
  const { data, isLoading } = useGetUsersAllCoursesQuery(undefined, {});

  const [logOut, { isSuccess: logoutSuccess }] = useLogOutMutation();

  useEffect(() => {
    if (logoutSuccess) {
      window.location.href = "/";
    }
  }, [logoutSuccess]);

  const [active, setActive] = useState(0);

  const logOutHandler = () => {
    logOut(undefined);
  };

  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > 85) {
        setScroll(true);
      } else {
        setScroll(false);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (data) {
      // whole courses plus courses where only some subjects were bought
      const refIds: string[] = Array.from(
        new Set([
          ...(user.courses ?? []).map(
            (userCourse: any) => userCourse.courseId ?? userCourse._id
          ),
          ...(user.subjects ?? []).map((s: any) => s.courseId),
        ])
      );
      const filteredCourses = refIds
        .map((refId) => data.courses.find((course: any) => course._id === refId))
        .filter((course: any) => course !== undefined);
      setCourses(filteredCourses as any);
    }
  }, [data]);

  return (
    <div className="container-main flex flex-col lg:flex-row gap-5 lg:gap-8 py-5 sm:py-8 lg:py-10">
      <div
        className={`lg:w-[260px] flex-shrink-0 ${
          scroll ? "lg:top-24" : "lg:top-28"
        } lg:sticky lg:self-start`}
      >
        <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-soft-sm dark:shadow-none overflow-hidden">
          <div className="px-4 pt-4 pb-3 border-b border-surface-100 dark:border-surface-800 block lg:hidden">
            <p className="font-Poppins font-semibold text-navy dark:text-white text-sm truncate">
              {user?.name}
            </p>
            <p className="font-Poppins text-xs text-surface-400 truncate mt-0.5">
              {user?.email}
            </p>
          </div>
          <SideBarProfile
            user={user}
            active={active}
            avatar={avatar}
            setActive={setActive}
            logOutHandler={logOutHandler}
          />
        </div>
      </div>

      <div className="flex-1 min-w-0">
        {active === 0 && <DashboardSection />}

        {active === 1 && <ProfileInfo avatar={avatar} user={user} />}
        {active === 2 && <ChangePassword />}

        {active === 3 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold font-Poppins text-navy dark:text-white mb-4 sm:mb-6">
              Enrolled courses
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
              {courses.map((item: any, index: number) => (
                <CourseCard item={item} key={index} isProfile={true} />
              ))}
            </div>
            {courses.length === 0 && (
              <EmptyState
                icon={<FiBookOpen size={28} />}
                title="No enrolled courses yet"
                description="You haven't enrolled in any courses yet. Browse the catalog to get started."
              />
            )}
          </div>
        )}

        {active === 4 && <MyAnalytics user={user} />}

        {active === 5 && <Messages user={user} />}

        {active === 7 && <MyRoutine />}
        {active === 8 && <StudyTracker />}
        {active === 9 && <MockTests />}
      </div>
    </div>
  );
};

export default Profile;
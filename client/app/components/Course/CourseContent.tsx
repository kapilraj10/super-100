import { useGetCourseContentQuery } from "@/redux/features/courses/coursesApi";
import React, { useState } from "react";
import Loader from "../Loader/Loader";
import Heading from "@/app/utils/Heading";
import CourseContentMedia from "./CourseContentMedia";
import Header from "../Header";
import CourseContentList from "./CourseContentList";

type Props = {
  id: string;
  user: any;
};

const CourseContent = ({ id, user }: Props) => {
  const { data: contentData, isLoading, refetch } = useGetCourseContentQuery(
    id,
    { refetchOnMountOrArgChange: true },
  );
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const data = contentData?.content;
  const slides = contentData?.slides ?? [];
  const notes = contentData?.notes ?? [];

  const [activeVideo, setActiveVideo] = useState(0);

  return (
    <>
      {isLoading ? (
        <Loader />
      ) : (
        <>
          <Header
            activeItem={1}
            open={open}
            setOpen={setOpen}
            route={route}
            setRoute={setRoute}
          />
          <div className="bg-white dark:bg-surface-900 min-h-screen">
            <Heading
              title={data[activeVideo]?.title}
              description="Course lesson"
              keywords={data[activeVideo]?.tags}
            />
            <div className="container-main py-6 grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
              <div className="lg:col-span-7 min-w-0">
                <CourseContentMedia
                  data={data}
                  id={id}
                  activeVideo={activeVideo}
                  setActiveVideo={setActiveVideo}
                  user={user}
                  refetch={refetch}
                  slides={slides}
                  notes={notes}
                />
              </div>
              <div className="hidden lg:block lg:col-span-3">
                <CourseContentList
                  setActiveVideo={setActiveVideo}
                  data={data}
                  activeVideo={activeVideo}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default CourseContent;
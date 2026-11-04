import React, { FC } from "react";
import CoursePlayer from "../../../utils/CoursePlayer";
import { styles } from "../../../../app/styles/style";
import Ratings from "../../../../app/utils/Ratings";
import { IoCheckmarkDoneOutline } from "react-icons/io5";

type Props = {
  active: number;
  setActive: (active: number) => void;
  courseData: any;
  handleCourseCreate: any;
  isEdit?: boolean;
};

const CoursePreview: FC<Props> = ({
  courseData,
  handleCourseCreate,
  setActive,
  active,
  isEdit
}) => {
  const dicountPercentenge =
    ((courseData?.estimatedPrice - courseData?.price) /
      courseData?.estimatedPrice) *
    100;

  const discountPercentengePrice = dicountPercentenge.toFixed(0);

  const prevButton = () => {
    setActive(active - 1);
  };

  const createCourse = () => {
    handleCourseCreate();
  };

  return (
    <div className="w-[90%] m-auto py-5 mb-5">
      <div className="w-full relative">
        <div className="w-full mt-10">
          <CoursePlayer
            videoUrl={courseData?.demoUrl}
            title={courseData?.title}
          />
        </div>
        <div className="flex items-center">
          <h1 className="pt-5 text-[25px]">
            {courseData?.price === 0 ? "Free" : "Rs. " + courseData?.price}
          </h1>
          {Number(courseData?.estimatedPrice) > Number(courseData?.price) && (
            <>
              <h5 className="pl-3 text-[20px] mt-2 line-through opacity-80">
                Rs. {courseData?.estimatedPrice}
              </h5>
              <h4 className="pl-5 pt-4 text-[22px]">
                {discountPercentengePrice}% Off
              </h4>
            </>
          )}
        </div>

        <div className="flex items-center">
          <div
            className={`${styles.button} !w-[180px] my-3 font-Poppins !bg-[crimson] cursor-not-allowed`}
          >
            Buy Now Rs. {courseData?.price}
          </div>
        </div>

        {courseData?.subjectPrices?.length > 0 && (
          <div className="my-4 rounded-lg border border-brand-600/40 p-4 max-w-[480px]">
            <h3 className="text-[18px] font-Poppins font-[600] mb-2">
              Buy by subject
            </h3>
            {courseData.subjectPrices.map((p: any) => (
              <div
                key={p.subject}
                className="flex justify-between py-1 text-[15px] font-Poppins"
              >
                <span>{p.subject}</span>
                <span>
                  {p.price === 0 ? "Free" : `Rs. ${p.price}`}
                  {p.estimatedPrice > p.price && (
                    <span className="ml-2 line-through opacity-60">
                      Rs. {p.estimatedPrice}
                    </span>
                  )}
                </span>
              </div>
            ))}
            <div className="flex justify-between pt-2 mt-2 border-t border-brand-600/30 font-[600]">
              <span>Whole course</span>
              <span>Rs. {courseData.price}</span>
            </div>
          </div>
        )}

        <div className="flex items-center">
          <input
            type="text"
            name=""
            id=""
            placeholder="Discount code…"
            className={`${styles.input} xl:!w-[50%] lg:w-[60%] ml-3 !mt-0`}
          />
          <div
            className={`${styles.button} !w-[120px] my-3 ml-4 font-Poppins cursor-pointer`}
          >
            Apply
          </div>
        </div>
        <p className="pb-1">• Source code included</p>
        <p className="pb-1">• Full lifetime access</p>
        <p className="pb-1">• Certificate of completion</p>
        <p className="pb-3 md:pb-1">• Premium Support</p>
      </div>
      <div className="w-full">
        <div className="w-full md:pr-5">
          <h1 className="text-[25px] font-Poppins font-[600]">
            {courseData?.name}
          </h1>
          <div className="flex items-center justify-between pt-3">
            <div className="flex items-center">
              <Ratings rating={0} />
              <h5>0 Reviews</h5>
            </div>
            <h5>0 Students</h5>
          </div>
          <br />
          <h1 className="text-[25px] font-Poppins font-[600]">
            What you will learn
          </h1>
        </div>
        {courseData?.benefits?.map((item: any, index: number) => (
          <div className="w-full flex md:items-center py-2" key={index}>
            <div className="w-[15px] mr-1">
              <IoCheckmarkDoneOutline size={20} />
            </div>
            <p className="pl-2">{item.title}</p>
          </div>
        ))}
        <br />
        <br />
        <h1 className="text-[25px] font-Poppins font-[600]">
          Prerequisites
        </h1>
        {courseData?.prerequisites?.map((item: any, index: number) => (
          <div className="w-full flex md:items-center py-2" key={index}>
            <div className="w-[15px] mr-1">
              <IoCheckmarkDoneOutline size={20} />
            </div>
            <p className="pl-2">{item.title}</p>
          </div>
        ))}
        <br />
        <br />
        {/* course description */}
        <div className="w-full">
          <h1 className="text-[25px] font-Poppins font-[600]">
            Course details
          </h1>
          <p className="text-[18px] mt-[20px] whitespace-pre-line w-full overflow-hidden">
            {courseData?.description}
          </p>
        </div>
        <br />
        <br />
      </div>
      <div className="w-full flex items-center justify-between">
        <div
          className="w-full md:w-[180px] flex items-center justify-center h-[40px] bg-brand-600 text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => prevButton()}
        >
          Previous
        </div>
        <div
          className="w-full md:w-[180px] flex items-center justify-center h-[40px] bg-brand-600 text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => createCourse()}
        >
         {
          isEdit ? 'Update' : 'Create'
         }
        </div>
      </div>
    </div>
  );
};

export default CoursePreview;

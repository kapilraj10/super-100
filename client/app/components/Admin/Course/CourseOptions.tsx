import React, {FC} from 'react';
import { IoMdCheckmark } from 'react-icons/io';

type Props = {
    active: number;
    setActive: (active: number) => void;
    subjectMode?: boolean;
}

const CourseOptions: FC<Props> = ({ active, setActive, subjectMode }) => {
    const options = [
        "Course Information",
        "Course Options",
        "Link Live & Quiz",
        subjectMode ? "Subjects" : "Course Content",
        "Course Preview",
      ];
    return (
     <div>
      {options.map((option:any, index:number) => (
        <div key={index} className={`w-full flex py-5`}>
           <div
            className={`w-[35px] h-[35px] rounded-full flex items-center justify-center ${
              active + 1 > index ? "bg-brand-500" : "bg-surface-800"
            } relative`}
          >
            <IoMdCheckmark className="text-[25px]" />
            {index !== options.length - 1 && (
              <div
                className={`absolute h-[30px] w-1 ${
                  active + 1 > index ? "bg-brand-500" : "bg-surface-800"
                } bottom-[-100%]`}
              />
            )}
          </div>
          <h5
          className={`pl-3 ${
            active === index
              ? "dark:text-white text-black"
              : "dark:text-white text-black"
          } text-[20px]`}
          >
            {option}
          </h5>
          </div>
      ))}
     </div>
    )
}

export default CourseOptions
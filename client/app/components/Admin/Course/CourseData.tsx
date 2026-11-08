import { styles } from "@/app/styles/style";
import React, { FC } from "react";
import { AiOutlineDelete, AiOutlinePlusCircle } from "react-icons/ai";
import { toast } from "react-hot-toast";

type Props = {
  benefits: { title: string }[];
  setBenefits: (benefits: { title: string }[]) => void;
  prerequisites: { title: string }[];
  setPrerequisites: (prerequisites: { title: string }[]) => void;
  active: number;
  setActive: (active: number) => void;
};

const CourseData: FC<Props> = ({
  benefits,
  setBenefits,
  prerequisites,
  setPrerequisites,
  active,
  setActive,
}) => {

  const handleBenefitChange = (index: number, value: any) => {
    // Items on the edit page come from RTK Query and are frozen, so copy instead of mutating.
    setBenefits(benefits.map((b, i) => (i === index ? { ...b, title: value } : b)));
  };

  const handleAddBenefit = () => {
    setBenefits([...benefits, { title: "" }]);
  };

  const handleDeleteBenefit = (index: number) => {
    const remaining = benefits.filter((_, i) => i !== index);
    // Keep one empty row so the field never disappears.
    setBenefits(remaining.length ? remaining : [{ title: "" }]);
  };

  const handlePrerequisitesChange = (index: number, value: any) => {
    setPrerequisites(prerequisites.map((p, i) => (i === index ? { ...p, title: value } : p)));
  };

  const handleAddPrerequisites = () => {
    setPrerequisites([...prerequisites, { title: "" }]);
  };

  const handleDeletePrerequisites = (index: number) => {
    const remaining = prerequisites.filter((_, i) => i !== index);
    setPrerequisites(remaining.length ? remaining : [{ title: "" }]);
  };

  const prevButton = () => {
    setActive(active - 1);
  }

  const handleOptions = () => {
    if (benefits[benefits.length - 1]?.title !== "" && prerequisites[prerequisites.length - 1]?.title !== "") {
      setActive(active + 1);
    } else{
        toast.error("Fill in all fields before continuing.")
    }
  };
  

  return (
    <div className="w-[80%] m-auto mt-24 block">
      <div>
        <label className={`${styles.label} text-[20px]`} htmlFor="email">
          What will students learn in this course?
        </label>
        <br />
        {benefits.map((benefit: any, index: number) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              name="Benefit"
              placeholder="e.g. Solve CEE-level questions on cell biology"
              required
              className={`${styles.input} my-2`}
              value={benefit.title}
              onChange={(e) => handleBenefitChange(index, e.target.value)}
            />
            <button
              type="button"
              aria-label="Delete this item"
              title="Delete"
              className="shrink-0 text-red-500 hover:text-red-700"
              onClick={() => handleDeleteBenefit(index)}
            >
              <AiOutlineDelete size={20} />
            </button>
          </div>
        ))}
        <AiOutlinePlusCircle
          style={{ margin: "10px 0px", cursor: "pointer", width: "30px" }}
          onClick={handleAddBenefit}
        />
      </div>

      <div>
        <label className={`${styles.label} text-[20px]`} htmlFor="email">
        What should students know before starting?
        </label>
        <br />
        {prerequisites.map((prerequisites: any, index: number) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              name="prerequisites"
              placeholder="e.g. +2 level biology"
              required
              className={`${styles.input} my-2`}
              value={prerequisites.title}
              onChange={(e) => handlePrerequisitesChange(index, e.target.value)}
            />
            <button
              type="button"
              aria-label="Delete this item"
              title="Delete"
              className="shrink-0 text-red-500 hover:text-red-700"
              onClick={() => handleDeletePrerequisites(index)}
            >
              <AiOutlineDelete size={20} />
            </button>
          </div>
        ))}
        <AiOutlinePlusCircle
          style={{ margin: "10px 0px", cursor: "pointer", width: "30px" }}

          onClick={handleAddPrerequisites}
        />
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
          onClick={() => handleOptions()}
        >
          Next
        </div>
      </div>
    </div>
  );
};

export default CourseData;

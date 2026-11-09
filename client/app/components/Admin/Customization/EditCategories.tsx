import {
  useEditLayoutMutation,
  useGetHeroDataQuery,
} from "@/redux/features/layout/layoutApi";
import React, { useEffect, useState } from "react";
import Loader from "../../Loader/Loader";
import { styles } from "@/app/styles/style";
import { AiOutlineDelete } from "react-icons/ai";
import { IoMdAddCircleOutline } from "react-icons/io";
import { toast } from "react-hot-toast";

const UnitsEditor = ({
  units,
  onChange,
}: {
  units: string[];
  onChange: (units: string[]) => void;
}) => {
  const [draft, setDraft] = useState("");

  const add = () => {
    const unit = draft.trim().replace(/\s+/g, " ");
    if (!unit) return;
    if (!units.some((u) => u.toLowerCase() === unit.toLowerCase())) {
      onChange([...units, unit]);
    }
    setDraft("");
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
      {units.map((unit) => (
        <span
          key={unit}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
        >
          {unit}
          <button
            type="button"
            aria-label={`Remove ${unit}`}
            onClick={() => onChange(units.filter((u) => u !== unit))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        className="px-2 py-0.5 text-[13px] rounded border border-surface-200 dark:border-surface-700 bg-transparent text-black dark:text-white"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
        placeholder="Add unit, press Enter"
      />
    </div>
  );
};

type Props = {
  type?: "Categories" | "QuizCategories";
  title?: string;
  // shown until the first save, so the admin edits what is already in effect
  defaults?: string[];
  withUnits?: boolean;
};

const EditCategories = ({
  type = "Categories",
  title = "Categories",
  defaults,
  withUnits = false,
}: Props) => {
  const { data, isLoading,refetch } = useGetHeroDataQuery(type, {
    refetchOnMountOrArgChange: true,
  });
  const [editLayout, { isSuccess: layoutSuccess, error }] =
    useEditLayoutMutation();
  const [categories, setCategories] = useState<any>([]);

  useEffect(() => {
    if (data && data.layout) {
      setCategories(data.layout.categories || []);
    } else if (data && defaults) {
      setCategories(defaults.map((c) => ({ title: c, units: [] })));
    }
    if (layoutSuccess) {
        refetch();
      toast.success("Categories saved.");
    }

    if (error) {
      if ("data" in error) {
        const errorData = error as any;
        toast.error(errorData?.data?.message);
      }
    }
  }, [data, layoutSuccess, error,refetch, defaults]);

  const handleCategoriesAdd = (id: any, value: string, index: number) => {
    setCategories((prevCategory: any) =>
      (prevCategory || []).map((i: any, idx: number) => {
        if (id && i._id === id) {
          return { ...i, title: value };
        }
        if (!id && idx === index) {
          return { ...i, title: value };
        }
        return i;
      })
    );
  };

  const newCategoriesHandler = () => {
    if (categories && categories.length > 0 && categories[categories.length - 1].title === "") {
      toast.error("Enter a category title.");
    } else {
      setCategories((prevCategory: any) => [...(prevCategory || []), { title: "" }]);
    }
  };

  const areCategoriesUnchanged = (
    originalCategories: any[],
    newCategories: any[]
  ) => {
    return JSON.stringify(originalCategories || []) === JSON.stringify(newCategories || []);
  };

  const isAnyCategoryTitleEmpty = (categories: any[]) => {
    return (categories || []).some((q) => q.title === "");
  };

  const editCategoriesHandler = async () => {
    if (
      !areCategoriesUnchanged(data?.layout?.categories, categories) &&
      !isAnyCategoryTitleEmpty(categories)
    ) {
      await editLayout({
        type,
        categories,
      });
    }
  };

  return (
    <>
      {isLoading ? (
        <Loader />
      ) : (
        <div className="mt-[120px] text-center">
          <h1 className={`${styles.heading3}`}>{title}</h1>
          {categories &&
            categories.map((item: any, index: number) => {
              return (
                <div className="p-3" key={index}>
                  <div className="flex items-center w-full justify-center">
                    <input
                      className={`${styles.input} !w-[unset] !border-none !text-[20px]`}
                      value={item.title}
                      onChange={(e) =>
                        handleCategoriesAdd(item._id, e.target.value, index)
                      }
                      placeholder="Enter category title…"
                    />
                    <AiOutlineDelete
                      className="dark:text-white text-black text-[18px] cursor-pointer"
                      onClick={() => {
                        setCategories((prevCategory: any) =>
                          (prevCategory || []).filter((i: any, idx: number) => {
                            if (item._id) {
                              return i._id !== item._id;
                            }
                            return idx !== index;
                          })
                        );
                      }}
                    />
                  </div>
                  {withUnits && (
                    <UnitsEditor
                      units={item.units || []}
                      onChange={(units) =>
                        setCategories((prev: any) =>
                          prev.map((c: any, idx: number) =>
                            idx === index ? { ...c, units } : c
                          )
                        )
                      }
                    />
                  )}
                </div>
              );
            })}
          <br />
          <br />
          <div className="w-full flex justify-center">
            <IoMdAddCircleOutline
              className="dark:text-white text-black text-[25px] cursor-pointer"
              onClick={newCategoriesHandler}
            />
          </div>
          <div
            className={`${
              styles.button
            } !w-[100px] !min-h-[40px] !h-[40px] dark:text-white text-black bg-[#cccccc34] 
            ${
              areCategoriesUnchanged(data?.layout?.categories, categories) ||
              isAnyCategoryTitleEmpty(categories)
                ? "!cursor-not-allowed"
                : "!cursor-pointer !bg-brand-600"
            }
            !rounded ${withUnits ? "mt-8 mx-auto mb-12" : "absolute bottom-12 right-12"}`}
            onClick={
              areCategoriesUnchanged(data?.layout?.categories, categories) ||
              isAnyCategoryTitleEmpty(categories)
                ? () => null
                : editCategoriesHandler
            }
          >
            Save
          </div>
        </div>
      )}
    </>
  );
};

export default EditCategories;

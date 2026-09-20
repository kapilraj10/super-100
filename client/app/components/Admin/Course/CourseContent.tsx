import { styles } from "@/app/styles/style";
import React, { FC, useState } from "react";
import { toast } from "react-hot-toast";
import { AiOutlineDelete, AiOutlinePlusCircle } from "react-icons/ai";
import { BsLink45Deg, BsPencil } from "react-icons/bs";
import { MdOutlineKeyboardArrowDown } from "react-icons/md";

// placeholder section names that should never reach end users — treated as
// "unnamed" throughout the create/edit wizard
const isUntitledSection = (v: any): boolean =>
  typeof v === "string"
    ? v === "Untitled Section" || /^Untitled Section( \d+)?$/.test(v.trim())
    : false;

type Props = {
  active: number;
  setActive: (active: number) => void;
  courseContentData: any;
  setCourseContentData: (courseContentData: any) => void;
  handleSubmit: any;
  slides: any[];
  setSlides: (slides: any[]) => void;
  notes: any[];
  setNotes: (notes: any[]) => void;
};

const CourseContent: FC<Props> = ({
  courseContentData,
  setCourseContentData,
  active,
  setActive,
  handleSubmit: handlleCourseSubmit,
  slides,
  setSlides,
  notes,
  setNotes,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(
    Array(courseContentData.length).fill(false)
  );

  const [activeSection, setActiveSection] = useState(1);

  const handleSubmit = (e: any) => {
    e.preventDefault();
  };

  const handleCollapseToggle = (index: number) => {
    const updatedCollasped = [...isCollapsed];
    updatedCollasped[index] = !updatedCollasped[index];
    setIsCollapsed(updatedCollasped);
  };

  const handleRemoveLink = (index: number, linkIndex: number) => {
    const updatedData = [...courseContentData];
    updatedData[index].links.splice(linkIndex, 1);
    setCourseContentData(updatedData);
  };

  const handleAddLink = (index: number) => {
    const updatedData = [...courseContentData];
    updatedData[index].links.push({ title: "", url: "" });
    setCourseContentData(updatedData);
  };

  const newContentHandler = (item: any) => {
    if (
      item.title === "" ||
      item.description === "" ||
      item.videoUrl === "" ||
      item.links[0].title === "" ||
      item.links[0].url === "" ||
      item.videoLength === ""
    ) {
      toast.error("Please fill all the fields first!");
    } else {
      let newVideoSection = "";

      if (courseContentData.length > 0) {
        const lastVideoSection =
          courseContentData[courseContentData.length - 1].videoSection;

        // use the last videoSection if available, else use user input
        if (lastVideoSection) {
          newVideoSection = lastVideoSection;
        }
      }
      const newContent = {
        videoUrl: "",
        title: "",
        description: "",
        videoSection: newVideoSection,
        videoLength: "",
        links: [{ title: "", url: "" }],
      };

      setCourseContentData([...courseContentData, newContent]);
    }
  };

  const addNewSection = () => {
    if (
      courseContentData[courseContentData.length - 1].title === "" ||
      courseContentData[courseContentData.length - 1].description === "" ||
      courseContentData[courseContentData.length - 1].videoUrl === "" ||
      courseContentData[courseContentData.length - 1].links[0].title === "" ||
      courseContentData[courseContentData.length - 1].links[0].url === ""
    ) {
      toast.error("Please fill all the fields first!");
    } else {
      setActiveSection(activeSection + 1);
      const newContent = {
        videoUrl: "",
        title: "",
        description: "",
        videoLength: "",
        videoSection: `Untitled Section ${activeSection}`,
        links: [{ title: "", url: "" }],
      };
      setCourseContentData([...courseContentData, newContent]);
    }
  };

  const prevButton = () => {
    setActive(active - 1);
  };

  const handleOptions = () => {
    if (
      courseContentData[courseContentData.length - 1].title === "" ||
      courseContentData[courseContentData.length - 1].description === "" ||
      courseContentData[courseContentData.length - 1].videoUrl === "" ||
      courseContentData[courseContentData.length - 1].links[0].title === "" ||
      courseContentData[courseContentData.length - 1].links[0].url === ""
    ) {
      toast.error("section can't be empty!");
    } else {
      setActive(active + 1);
      handlleCourseSubmit();
    }
  };

  return (
    <div className="w-[80%] m-auto mt-24 p-3">
      <form onSubmit={handleSubmit}>
        {courseContentData?.map((item: any, index: number) => {
          const showSectionInput =
            index === 0 ||
            item.videoSection !== courseContentData[index - 1].videoSection;

          return (
            <>
              <div
                className={`w-full bg-[#cdc8c817] p-4 ${
                  showSectionInput ? "mt-10" : "mb-0"
                }`}
                key={index}
              >
                {showSectionInput && (
                  <>
                    <label className={styles.label}>Section Name</label>
                    <div className="flex w-full items-center mb-2">
                      <input
                        type="text"
                        className={`text-[20px] ${
                          isUntitledSection(item.videoSection)
                            ? "w-full"
                            : "w-min"
                        } font-Poppins cursor-pointer dark:text-white text-black bg-transparent outline-none`}
                        placeholder="e.g. Chapter 1: Getting Started"
                        value={item.videoSection}
                        onChange={(e) => {
                          const oldName = item.videoSection;
                          const newName = e.target.value;
                          // rename the whole section — every lesson that shares
                          // the current section name, not just this one lesson
                          const updatedData = courseContentData.map((it: any) =>
                            it.videoSection === oldName
                              ? { ...it, videoSection: newName }
                              : it
                          );
                          setCourseContentData(updatedData);
                        }}
                      />
                      <BsPencil className="cursor-pointer dark:text-white text-black" />
                    </div>
                    <br />
                  </>
                )}

                <div className="flex w-full items-center justify-between my-0">
                  {isCollapsed[index] ? (
                    <>
                      {item.title ? (
                        <p className="font-Poppins dark:text-white text-black">
                          {index + 1}. {item.title}
                        </p>
                      ) : (
                        <></>
                      )}
                    </>
                  ) : (
                    <div></div>
                  )}

                  {/* // arrow button for collasped video content */}
                  <div className="flex items-center">
                    <AiOutlineDelete
                      className={`dark:text-white text-[20px] mr-2 text-black ${
                        index > 0 ? "cursor-pointer" : "cursor-no-drop"
                      }`}
                      onClick={() => {
                        if (index > 0) {
                          const updatedData = [...courseContentData];
                          updatedData.splice(index, 1);
                          setCourseContentData(updatedData);
                        }
                      }}
                    />
                    <MdOutlineKeyboardArrowDown
                      fontSize="large"
                      className="dark:text-white text-black"
                      style={{
                        transform: isCollapsed[index]
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                      }}
                      onClick={() => handleCollapseToggle(index)}
                    />
                  </div>
                </div>
                {!isCollapsed[index] && (
                  <>
                    <div className="my-3">
                      <label className={styles.label}>Video Title</label>
                      <input
                        type="text"
                        placeholder="Project Plan..."
                        className={`${styles.input}`}
                        value={item.title}
                        onChange={(e) => {
                          const updatedData = [...courseContentData];
                          updatedData[index].title = e.target.value;
                          setCourseContentData(updatedData);
                        }}
                      />
                    </div>
                    <div className="mb-3">
                      <label className={styles.label}>Video Url</label>
                      <input
                        type="text"
                        placeholder="Enter video url"
                        className={`${styles.input}`}
                        value={item.videoUrl}
                        onChange={(e) => {
                          const updatedData = [...courseContentData];
                          updatedData[index].videoUrl = e.target.value;
                          setCourseContentData(updatedData);
                        }}
                      />
                    </div>
                    <div className="mb-3">
                      <label className={styles.label}>
                        Video Length (in minutes)
                      </label>
                      <input
                        type="number"
                        placeholder="20"
                        className={`${styles.input}`}
                        value={item.videoLength}
                        onChange={(e) => {
                          const updatedData = [...courseContentData];
                          updatedData[index].videoLength = e.target.value;
                          setCourseContentData(updatedData);
                        }}
                      />
                    </div>

                    <div className="mb-3">
                      <label className={styles.label}>Video Description</label>
                      <textarea
                        rows={8}
                        cols={30}
                        placeholder="Enter Video Description"
                        className={`${styles.input} !h-min py-2`}
                        value={item.description}
                        onChange={(e) => {
                          const updatedData = [...courseContentData];
                          updatedData[index].description = e.target.value;
                          setCourseContentData(updatedData);
                        }}
                      />
                      <br />
                    </div>
                    {item?.links.map((link: any, linkIndex: number) => (
                      <div className="mb-3 block" key={linkIndex}>
                        <div className="w-full flex items-center justify-between">
                          <label className={styles.label}>
                            Link {linkIndex + 1}
                          </label>
                          <AiOutlineDelete
                            className={`${
                              linkIndex === 0
                                ? "cursor-no-drop"
                                : "cursor-pointer"
                            } text-black dark:text-white text-[20px]`}
                            onClick={() =>
                              linkIndex === 0
                                ? null
                                : handleRemoveLink(index, linkIndex)
                            }
                          />
                        </div>
                        <input
                          type="text"
                          placeholder="Source Code... (Link title)"
                          className={`${styles.input}`}
                          value={link.title}
                          onChange={(e) => {
                            const updatedData = [...courseContentData];
                            updatedData[index].links[linkIndex].title =
                              e.target.value;
                            setCourseContentData(updatedData);
                          }}
                        />
                        <input
                          type="url"
                          placeholder="Source Code Url... (Link URL)"
                          className={`${styles.input} mt-6`}
                          value={link.url}
                          onChange={(e) => {
                            const updatedData = [...courseContentData];
                            updatedData[index].links[linkIndex].url =
                              e.target.value;
                            setCourseContentData(updatedData);
                          }}
                        />
                      </div>
                    ))}
                    <br />
                    {/* add link button */}
                    <div className="inline-block mb-4">
                      <p
                        className="flex items-center text-[18px] dark:text-white text-black cursor-pointer"
                        onClick={() => handleAddLink(index)}
                      >
                        <BsLink45Deg className="mr-2" /> Add Link
                      </p>
                    </div>
                  </>
                )}
                <br />
                {/* add new content */}
                {index === courseContentData.length - 1 && (
                  <div>
                    <p
                      className="flex items-center text-[18px] dark:text-white text-black cursor-pointer"
                      onClick={(e: any) => newContentHandler(item)}
                    >
                      <AiOutlinePlusCircle className="mr-2" /> Add New Content
                    </p>
                  </div>
                )}
              </div>
            </>
          );
        })}
        <br />
        <div
          className="flex items-center text-[20px] dark:text-white text-black cursor-pointer"
          onClick={() => addNewSection()}
        >
          <AiOutlinePlusCircle className="mr-2" /> Add new Section
        </div>
      </form>

      <CourseMaterialList
        label="Slides"
        items={slides}
        setItems={setSlides}
        accept="image/*,application/pdf"
      />
      <CourseMaterialList
        label="Notes"
        items={notes}
        setItems={setNotes}
        accept="application/pdf,image/*,text/plain"
      />

      <br />
      <div className="w-full flex items-center justify-between">
        <div
          className="w-full 800px:w-[180px] flex items-center justify-center h-[40px] bg-[#37a39a] text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => prevButton()}
        >
          Prev
        </div>
        <div
          className="w-full 800px:w-[180px] flex items-center justify-center h-[40px] bg-[#37a39a] text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => handleOptions()}
        >
          Next
        </div>
      </div>
      <br />
      <br />
      <br />
    </div>
  );
};

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });

// generic uploader used for course slides + notes. Files are read into base64
// data-URLs in the wizard and uploaded to Cloudinary by the backend on save;
// items that already have a hosted https url (pre-published course) are kept
// as-is until the admin chooses a replacement file.
const CourseMaterialList = ({
  label,
  items,
  setItems,
  accept,
}: {
  label: string;
  items: any[];
  setItems: (items: any[]) => void;
  accept: string;
}) => {
  const addItem = () => setItems([...items, { title: "", url: "" }]);

  const removeItem = (index: number) =>
    setItems(items.filter((_, i) => i !== index));

  const updateItem = (index: number, patch: any) =>
    setItems(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  const handleFile = async (index: number, file?: File) => {
    if (!file) return;
    try {
      const url = await readAsDataUrl(file);
      updateItem(index, { url, fileName: file.name });
    } catch {
      toast.error(`${label} file could not be read`);
    }
  };

  return (
    <div className="w-full mt-10">
      <div className="w-full flex items-center justify-between mb-3">
        <h1 className="text-[20px] font-Poppins dark:text-white text-black">
          {label}
        </h1>
        <p
          className="flex items-center text-[18px] dark:text-white text-black cursor-pointer"
          onClick={() => addItem()}
        >
          <AiOutlinePlusCircle className="mr-2" /> Add {label}
        </p>
      </div>

      {items.length === 0 ? (
        <p className="text-[14px] font-Poppins dark:text-white text-black/60">
          No {label.toLowerCase()} uploaded yet.
        </p>
      ) : (
        items.map((item, index) => (
          <div
            key={index}
            className="w-full bg-[#cdc8c817] p-4 rounded-md mb-3"
          >
            <div className="flex w-full items-center justify-between mb-3">
              <label className={styles.label}>
                {label} {index + 1}
              </label>
              <AiOutlineDelete
                className="dark:text-white text-[20px] text-black cursor-pointer"
                onClick={() => removeItem(index)}
              />
            </div>

            <div className="mb-3">
              <label className={styles.label}>Title</label>
              <input
                type="text"
                placeholder={`${label} title`}
                className={`${styles.input}`}
                value={item.title}
                onChange={(e) =>
                  updateItem(index, { title: e.target.value })
                }
              />
            </div>

            {item.fileName ? (
              <>
                <label className={styles.label}>File</label>
                <div className="flex items-center justify-between w-full dark:border-white border-[#00000026] border p-3 mb-3">
                  <span className="text-black dark:text-white">
                    {item.fileName}
                  </span>
                  <span
                    className="text-[#37a39a] cursor-pointer"
                    onClick={() =>
                      updateItem(index, { url: "", fileName: undefined })
                    }
                  >
                    Replace
                  </span>
                </div>
              </>
            ) : item.url?.startsWith("https") ? (
              <>
                <label className={styles.label}>Existing file</label>
                <div className="flex items-center justify-between gap-3 w-full dark:border-white border-[#00000026] border p-3 mb-3">
                  <span className="text-black dark:text-white truncate">
                    {item.url}
                  </span>
                  <label className="text-[#37a39a] cursor-pointer shrink-0">
                    Replace
                    <input
                      type="file"
                      accept={accept}
                      className="hidden"
                      onChange={(e) =>
                        void handleFile(index, e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
              </>
            ) : (
              <div className="mb-3">
                <label className={styles.label}>File</label>
                <input
                  type="file"
                  accept={accept}
                  className={`${styles.input}`}
                  onChange={(e) =>
                    void handleFile(index, e.target.files?.[0])
                  }
                />
              </div>
            )}

            {item.url ? (
              <div className="mb-3 block">
                <label className={styles.label}>Preview</label>
                {item.url.startsWith("data:image") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt={item.title || `${label} preview`}
                    className="max-h-[160px] object-contain border dark:border-white border-[#00000026] p-2 rounded-md w-full"
                  />
                ) : (
                  <span className="text-[12.5px] font-Poppins text-black/60 dark:text-white/60 break-all">
                    {item.fileName ?? item.url}
                  </span>
                )}
              </div>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
};

export default CourseContent;

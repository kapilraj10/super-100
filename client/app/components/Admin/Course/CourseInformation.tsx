import { styles } from "@/app/styles/style";
import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";
import React, { FC, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import VideoUploadField, {
  uploadVideoFile,
  type VideoUpload,
} from "./VideoUploadField";

type Props = {
  courseInfo: any;
  setCourseInfo: React.Dispatch<React.SetStateAction<any>>;
  active: number;
  setActive: (active: number) => void;
  // subject-based batch: one course-wise price + original price entered here
  subjectMode?: boolean;
};

// The thumbnail is sent to the API as a base64 data-URL, so uploads are limited
// by the server's body size (currently nginx's ~1MB cap). Resize + re-encode to
// JPEG so a camera photo stays well under 1MB instead of sending multi-MB base64.
const MAX_THUMB_WIDTH = 1280;
const THUMBNAIL_QUALITY = 0.8;

function compressThumbnail(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      const scale = Math.min(1, MAX_THUMB_WIDTH / image.width);
      const width = Math.round(image.width * scale);
      const height = Math.round(image.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(objectUrl);
      if (!ctx) {
        reject(new Error("Canvas is not supported in this browser"));
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", THUMBNAIL_QUALITY));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read the image file"));
    };
    image.src = objectUrl;
  });
}

const CourseInformation: FC<Props> = ({
  courseInfo,
  setCourseInfo,
  active,
  setActive,
  subjectMode = false,
}) => {
  const [dragging, setDragging] = useState(false);
  const { data } = useGetHeroDataQuery("Categories", {
    refetchOnMountOrArgChange: true,
  });
  const [categories, setCategories] = useState([]);
  const [demoUpload, setDemoUpload] = useState<VideoUpload | undefined>();
  const demoUploadRef = useRef(demoUpload);
  demoUploadRef.current = demoUpload;

  // leaving this step mid-upload would drop the result, so cancel it
  useEffect(() => () => demoUploadRef.current?.xhr.abort(), []);

  const startDemoUpload = (file: File) => {
    if (!file.type.startsWith("video/")) {
      toast.error("Please choose a video file.");
      return;
    }
    demoUploadRef.current?.xhr.abort();
    const { xhr, done } = uploadVideoFile(file, (progress) =>
      setDemoUpload((u) => (u?.xhr === xhr ? { ...u, progress } : u))
    );
    setDemoUpload({ fileName: file.name, progress: 0, xhr });
    done
      .then((url) => {
        setCourseInfo((info: any) => ({ ...info, demoUrl: url }));
        toast.success("Demo video uploaded.");
      })
      .catch((err: Error) => {
        if (err.message !== "Upload cancelled") toast.error(err.message);
      })
      .finally(() => setDemoUpload((u) => (u?.xhr === xhr ? undefined : u)));
  };

  useEffect(() => {
    if (data) {
      setCategories(data.layout?.categories);
    }
  }, [data]);

  const handleSubmit = (e: any) => {
    e.preventDefault();
    if (demoUpload) {
      toast.error("Wait for the demo video to finish uploading.");
      return;
    }
    if (!courseInfo.demoUrl) {
      toast.error("Upload a demo video.");
      return;
    }
    if (subjectMode && (courseInfo.price === "" || courseInfo.price === undefined || Number(courseInfo.price) < 0)) {
      toast.error("Enter the course price.");
      return;
    }
    if (subjectMode && courseInfo.estimatedPrice !== "" && courseInfo.estimatedPrice !== undefined && courseInfo.estimatedPrice !== null &&
        Number(courseInfo.estimatedPrice) <= Number(courseInfo.price)) {
      toast.error("Original price must be higher than the course price (or leave it empty).");
      return;
    }
    setActive(active + 1);
  };

  const handleFileChange = async (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const thumbnail = await compressThumbnail(file);
      setCourseInfo({ ...courseInfo, thumbnail });
    } catch (error: any) {
      toast.error(error?.message || "Could not read the image file");
    }
  };

  const handleDragOver = (e: any) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (e: any) => {
    e.preventDefault();
    setDragging(false);
  };

  const handleDrop = async (e: any) => {
    e.preventDefault();
    setDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      const thumbnail = await compressThumbnail(file);
      setCourseInfo({ ...courseInfo, thumbnail });
    } catch (error: any) {
      toast.error(error?.message || "Could not read the image file");
    }
  };

  return (
    <div className="w-[80%] m-auto mt-24">
      <form onSubmit={handleSubmit} className={`${styles.label}`}>
        <div>
          <label htmlFor="">Course name</label>
          <input
            type="name"
            name=""
            required
            value={courseInfo.name}
            onChange={(e: any) =>
              setCourseInfo({ ...courseInfo, name: e.target.value })
            }
            id="name"
            placeholder="e.g. CEE Biology Complete Course"
            className={`
            ${styles.input}`}
          />
        </div>
        <br />
        <div className="mb-5">
          <label className={`${styles.label}`}>Course description</label>
          <textarea
            name=""
            id=""
            cols={30}
            rows={8}
            placeholder="Describe what the course covers and who it's for"
            className={`${styles.input} !h-min !py-2`}
            value={courseInfo.description}
            onChange={(e: any) =>
              setCourseInfo({ ...courseInfo, description: e.target.value })
            }
          ></textarea>
        </div>
        <br />
        <div className="w-full flex justify-between">
          <div className="w-[45%]">
            <label className={`${styles.label}`}>Course price (Rs.)</label>
            {subjectMode ? (
              <input
                type="number"
                min={0}
                required
                value={courseInfo.price ?? ""}
                onChange={(e: any) =>
                  setCourseInfo({ ...courseInfo, price: e.target.value })
                }
                placeholder="e.g. 4999 (0 = free)"
                className={`${styles.input}`}
              />
            ) : (
              <div className={`${styles.input} flex items-center opacity-80`}>
                {courseInfo.price !== "" && courseInfo.price !== undefined
                  ? `Rs. ${courseInfo.price} — `
                  : ""}
                set per subject in the Course Content step
              </div>
            )}
          </div>
          <div className="w-[50%]">
            <label className={`${styles.label} w-[50%]`}>
              Original course price (optional)
            </label>
            <input
              type="number"
              name=""
              value={courseInfo.estimatedPrice}
              onChange={(e: any) =>
                setCourseInfo({ ...courseInfo, estimatedPrice: e.target.value })
              }
              id="price"
              placeholder={subjectMode ? "e.g. 7999 — shown struck-through as the discount" : "Leave empty to use the subjects' total"}
              className={`
            ${styles.input}`}
            />
          </div>
        </div>
        {subjectMode && (
          <>
            <br />
            <div className="w-full">
              <label className={`${styles.label}`}>Access validity (days)</label>
              <input
                type="number"
                min={0}
                max={3650}
                value={courseInfo.validityDays ?? ""}
                onChange={(e: any) =>
                  setCourseInfo({ ...courseInfo, validityDays: e.target.value })
                }
                placeholder="e.g. 365 — leave empty for lifetime access"
                className={`${styles.input}`}
              />
              <p className="text-xs text-surface-400 font-Poppins mt-1">
                Counted from the day a payment is approved. Existing students keep the access they already have.
              </p>
            </div>
          </>
        )}
        <br />
        <div className="w-full flex justify-between">
          <div className="w-[45%]">
            <label className={`${styles.label}`} htmlFor="email">
              Course tags
            </label>
            <input
              type="text"
              required
              name=""
              value={courseInfo.tags}
              onChange={(e: any) =>
                setCourseInfo({ ...courseInfo, tags: e.target.value })
              }
              id="tags"
              placeholder="e.g. Biology, CEE, MBBS"
              className={`
            ${styles.input}`}
            />
          </div>
          <div className="w-[50%]">
            <label className={`${styles.label} w-[50%]`}>
              Course category
            </label>
            <select
              name=""
              id=""
              className={`${styles.input}`}
              value={courseInfo.categories}
              onChange={(e: any) =>
                setCourseInfo({ ...courseInfo, categories: e.target.value })
              }
            >
              <option className="dark:bg-[#000] text-[#fff]" value="">
                Select a category
              </option>
              {categories &&
                categories.map((item: any) => (
                  <option
                    className="dark:bg-[#000] text-[#fff]"
                    value={item.title}
                    key={item._id}
                  >
                    {item.title}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <br />
        <div className="w-full">
          <div className="w-full">
            <label className={`${styles.label}`}>Course level</label>
            <input
              type="text"
              name=""
              value={courseInfo.level}
              required
              onChange={(e: any) =>
                setCourseInfo({ ...courseInfo, level: e.target.value })
              }
              id="level"
              placeholder="e.g. Beginner, Intermediate or Advanced"
              className={`
            ${styles.input}`}
            />
          </div>
        </div>
        <br />
        <VideoUploadField
          label="Demo Video"
          videoUrl={courseInfo.demoUrl ?? ""}
          upload={demoUpload}
          onUploadFile={startDemoUpload}
          onCancelUpload={() => demoUploadRef.current?.xhr.abort()}
          onLinkChange={(url) =>
            setCourseInfo((info: any) => ({ ...info, demoUrl: url }))
          }
        />
        <br />
        <div className="w-full">
          <input
            type="file"
            accept="image/*"
            id="file"
            className="hidden"
            onChange={handleFileChange}
          />
          <label
            htmlFor="file"
            className={`w-full min-h-[10vh] dark:border-white border-[#00000026] p-3 border flex items-center justify-center ${
              dragging ? "bg-brand-500" : "bg-transparent"
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {courseInfo.thumbnail ? (
              <img
                src={courseInfo.thumbnail}
                alt=""
                className="max-h-full w-full object-cover"
              />
            ) : (
              <span className="text-black dark:text-white">
                Drag and drop your thumbnail here or click to browse
              </span>
            )}
          </label>
        </div>
        <br />
        <div className="w-full flex items-center justify-end">
          <input
            type="submit"
            value="Next"
            className="w-full md:w-[180px] h-[40px] bg-brand-600 text-center text-[#fff] rounded mt-8 cursor-pointer"
          />
        </div>
        <br />
        <br />
      </form>
    </div>
  );
};

export default CourseInformation;

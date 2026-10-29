import { styles } from "@/app/styles/style";
import React from "react";
import { MdOutlineCloudUpload } from "react-icons/md";

export type VideoUpload = {
  fileName: string;
  progress: number;
  xhr: XMLHttpRequest;
};

// course videos (lessons + demo) are sent as multipart straight to the backend, which
// forwards them to media storage and returns the hosted url
export const uploadVideoFile = (
  file: File,
  onProgress: (percent: number) => void,
) => {
  const xhr = new XMLHttpRequest();
  const done = new Promise<string>((resolve, reject) => {
    xhr.open(
      "POST",
      `${process.env.NEXT_PUBLIC_SERVER_URI}/upload-course-video`,
    );
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && data?.video?.url) {
        resolve(data.video.url);
      } else {
        reject(new Error(data?.message || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () =>
      reject(new Error("Network error while uploading video"));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    const form = new FormData();
    form.append("video", file);
    xhr.send(form);
  });
  return { xhr, done };
};

// video picker: shows upload progress, or the current video with a preview and
// a replace option. Older courses may hold a VdoCipher id / YouTube link; those
// are shown as-is until the admin uploads a replacement.
const VideoUploadField = ({
  label = "Video",
  videoUrl,
  upload,
  onUploadFile,
  onCancelUpload,
  onDurationDetected,
}: {
  label?: string;
  videoUrl: string;
  upload?: VideoUpload;
  onUploadFile: (file: File) => void;
  onCancelUpload: () => void;
  onDurationDetected?: (minutes: number) => void;
}) => {
  const pick = (file?: File) => {
    if (!file) return;
    // read the duration locally so "Video Length" can be pre-filled
    if (onDurationDetected) {
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0)
          onDurationDetected?.(Math.max(1, Math.round(probe.duration / 60)));
        URL.revokeObjectURL(probe.src);
      };
      probe.onerror = () => URL.revokeObjectURL(probe.src);
      probe.src = URL.createObjectURL(file);
    }
    onUploadFile(file);
  };

  const fileInput = (
    <input
      type="file"
      accept="video/*"
      className="hidden"
      onChange={(e) => {
        pick(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
  const isHosted =
    /^https?:\/\//i.test(videoUrl) && !/youtu\.?be/i.test(videoUrl);

  return (
    <div className="mb-3">
      <label className={styles.label}>{label}</label>
      {upload ? (
        <div className="w-full border dark:border-white/20 border-black/15 rounded p-3 mt-1">
          <div className="flex items-center justify-between gap-3 text-[14px] dark:text-white text-black">
            <span className="truncate">{upload.fileName}</span>
            <span className="shrink-0">
              {upload.progress < 100 ? `${upload.progress}%` : "Processing…"}
            </span>
          </div>
          <div className="w-full h-[6px] rounded bg-black/10 dark:bg-white/10 mt-2 overflow-hidden">
            <div
              className="h-full bg-brand-600 transition-all"
              style={{ width: `${upload.progress}%` }}
            />
          </div>
          <span
            className="inline-block mt-2 text-[13px] text-accent-600 cursor-pointer"
            onClick={onCancelUpload}
          >
            Cancel upload
          </span>
        </div>
      ) : videoUrl ? (
        <div className="w-full border dark:border-white/20 border-black/15 rounded p-3 mt-1">
          {isHosted ? (
            <video
              src={videoUrl}
              controls
              preload="metadata"
              className="w-full max-h-[220px] rounded bg-black"
            />
          ) : (
            <p className="text-[13px] dark:text-white/70 text-black/60 break-all">
              Current video: {videoUrl}
            </p>
          )}
          <label className="inline-block mt-2 text-[14px] text-brand-600 cursor-pointer">
            Replace video
            {fileInput}
          </label>
        </div>
      ) : (
        <label
          className="flex flex-col items-center justify-center w-full min-h-[110px] mt-1 border-2 border-dashed dark:border-white/25 border-black/20 rounded cursor-pointer dark:text-white text-black"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files?.[0]);
          }}
        >
          <MdOutlineCloudUpload className="text-[30px] text-brand-600" />
          <span className="text-[14px] mt-1">
            Click or drag a video file here to upload
          </span>
          <span className="text-[12px] dark:text-white/50 text-black/50">
            MP4, WebM or MOV · up to 2 GB
          </span>
          {fileInput}
        </label>
      )}
    </div>
  );
};

export default VideoUploadField;

import React, { FC, useEffect, useState } from "react";
import axios from "axios";

type Props = {
  videoUrl: string;
  title: string;
};

const CoursePlayer: FC<Props> = ({ videoUrl }) => {
  const [videoData, setVideoData] = useState({
    otp: "",
    playbackInfo: "",
  });
  const [playerType, setPlayerType] = useState<"vdocipher" | "youtube" | "html5">("vdocipher");
  const [youtubeId, setYoutubeId] = useState("");

  useEffect(() => {
    if (!videoUrl) return;

    if (videoUrl.includes("youtube.com") || videoUrl.includes("youtu.be")) {
      setPlayerType("youtube");
      const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
      const match = videoUrl.match(regExp);
      if (match && match[2].length === 11) {
        setYoutubeId(match[2]);
      }
    } else if (/^https?:\/\//i.test(videoUrl)) {
      // any non-YouTube link is a direct file (uploaded videos, mp4/m3u8);
      // VdoCipher values are bare ids
      setPlayerType("html5");
    } else {
      setPlayerType("vdocipher");
      axios
        .post(
          `${process.env.NEXT_PUBLIC_SERVER_URI}/getVdoCipherOTP`,
          {
            videoId: videoUrl,
          },
          {
            withCredentials: true,
          }
        )
        .then((res) => {
          setVideoData(res.data);
        })
        .catch((err) => {
          console.error("VdoCipher OTP Fetch Failed:", err);
        });
    }
  }, [videoUrl]);

  return (
    <div
      style={{ position: "relative", paddingTop: "56.25%", overflow: "hidden" }}
    >
      {playerType === "youtube" && youtubeId && (
        <iframe
          src={`https://www.youtube.com/embed/${youtubeId}`}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            border: 0,
          }}
          allowFullScreen={true}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        ></iframe>
      )}
      {playerType === "html5" && (
        <video
          src={videoUrl}
          controls
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            border: 0,
          }}
        />
      )}
      {playerType === "vdocipher" && videoData.otp && videoData.playbackInfo !== "" && (
        <iframe
          src={`https://player.vdocipher.com/v2/?otp=${videoData?.otp}&playbackInfo=${videoData.playbackInfo}&player=3thUX4gz2Z2U5DvN`}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            border: 0,
          }}
          allowFullScreen={true}
          allow="encrypted-media"
        ></iframe>
      )}
    </div>
  );
};

export default CoursePlayer;

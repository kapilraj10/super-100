import React, { FC, useEffect, useState } from "react";
import SafeImage from "../../utils/SafeImage";
import { AiOutlineCamera } from "react-icons/ai";
import {
  useEditProfileMutation,
  useUpdateAvatarMutation,
} from "@/redux/features/user/userApi";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { toast } from "react-hot-toast";
import { FiUpload } from "react-icons/fi";

type Props = {
  avatar: string | null;
  user: any;
};

const ProfileInfo: FC<Props> = ({ avatar, user }) => {
  const [name, setName] = useState(user && user.name);
  const [updateAvatar, { isSuccess, error }] = useUpdateAvatarMutation();
  const [editProfile, { isSuccess: success, error: updateError }] =
    useEditProfileMutation();
  const [loadUser, setLoadUser] = useState(false);
  const {} = useLoadUserQuery(undefined, { skip: loadUser ? false : true });

  const imageHandler = async (e: any) => {
    const fileReader = new FileReader();

    fileReader.onload = () => {
      if (fileReader.readyState === 2) {
        const avatar = fileReader.result;
        updateAvatar(avatar);
      }
    };
    fileReader.readAsDataURL(e.target.files[0]);
  };

  useEffect(() => {
    if (isSuccess) {
      setLoadUser(true);
      toast.success("Profile photo updated!");
    }
    if (error || updateError) {
      console.log(error);
    }
    if (success) {
      toast.success("Profile updated successfully!");
      setLoadUser(true);
    }
  }, [isSuccess, error, success, updateError]);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (name !== "") {
      await editProfile({
        name: name,
      });
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-2xl font-bold font-Poppins text-surface-900 dark:text-white mb-8">
        My Account
      </h1>

      <div className="flex justify-center mb-10">
        <div className="relative">
          <SafeImage
            src={user.avatar}
            alt=""
            width={120}
            height={120}
            className="w-28 h-28 cursor-pointer border-[3px] border-brand-500 rounded-full object-cover"
          />
          <input
            type="file"
            name=""
            id="avatar"
            className="hidden"
            onChange={imageHandler}
            accept="image/png,image/jpg,image/jpeg,image/webp"
          />
          <label
            htmlFor="avatar"
            className="w-9 h-9 bg-brand-600 rounded-full absolute bottom-1 right-1 flex items-center justify-center cursor-pointer hover:bg-brand-700 transition-colors shadow-brand"
          >
            <FiUpload size={16} className="text-white" />
          </label>
        </div>
      </div>

      <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 sm:p-8">
        <form onSubmit={handleSubmit}>
          <div className="space-y-6">
            <div>
              <label className="block font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                Full Name
              </label>
              <input
                type="text"
                className="w-full h-11 px-4 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 outline-none text-surface-900 dark:text-white font-Poppins text-sm transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                Email Address
              </label>
              <input
                type="text"
                readOnly
                className="w-full h-11 px-4 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 outline-none text-surface-900 dark:text-white font-Poppins text-sm opacity-60 cursor-not-allowed"
                required
                value={user?.email}
              />
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto h-11 px-8 rounded-xl bg-brand-600 text-white font-Poppins text-sm font-semibold hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98]"
            >
              Update
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileInfo;
import { Request, Response, NextFunction } from "express";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import LayoutModel from "../models/layout.model";
import { uploadMedia } from "../utils/media";

// create layout
export const createLayout = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { type } = req.body;
      const isTypeExist = await LayoutModel.findOne({ type });
      if (isTypeExist) {
        return next(new ErrorHandler(`${type} already exist`, 400));
      }
      if (type === "Banner") {
        const { image, title, subTitle } = req.body;
        const myCloud = await uploadMedia(image, {
          folder: "layout",
        });
        const banner = {
          type: "Banner",
          banner: {
            image: {
              public_id: myCloud.public_id,
              url: myCloud.secure_url,
            },
            title,
            subTitle,
          },
        };
        await LayoutModel.create(banner);
      }
      if (type === "FAQ") {
        const { faq } = req.body;
        const faqItems = await Promise.all(
          faq.map(async (item: any) => {
            return {
              question: item.question,
              answer: item.answer,
            };
          })
        );
        await LayoutModel.create({ type: "FAQ", faq: faqItems });
      }
      if (type === "Categories" || type === "QuizCategories") {
        const { categories } = req.body;
        const categoriesItems = toCategoryItems(type, categories);
        await LayoutModel.create({
          type,
          categories: categoriesItems,
        });
      }

      res.status(200).json({
        success: true,
        message: "Layout created successfully",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

const cleanUnits = (units: unknown): string[] => {
  if (!Array.isArray(units)) return [];
  const seen = new Set<string>();
  return units
    .map((u) => String(u ?? "").trim().replace(/\s+/g, " "))
    .filter((u) => {
      const k = u.toLowerCase();
      if (!u || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
};

// only quiz categories carry units
const toCategoryItems = (type: string, categories: any[]) =>
  categories.map((item) =>
    type === "QuizCategories"
      ? { title: item.title, units: cleanUnits(item.units) }
      : { title: item.title }
  );

// Edit layout
export const editLayout = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { type } = req.body;
      if (type === "Banner") {
        const bannerData: any = await LayoutModel.findOne({ type: "Banner" });

        const { image, title, subTitle } = req.body;

        const data = image.startsWith("https")
          ? bannerData
          : await uploadMedia(image, {
              folder: "layout",
            });

        const banner = {
          type: "Banner",
          image: {
            public_id: image.startsWith("https")
              ? (bannerData ? bannerData.banner.image.public_id : "")
              : data?.public_id,
            url: image.startsWith("https")
              ? (bannerData ? bannerData.banner.image.url : "")
              : data?.secure_url,
          },
          title,
          subTitle,
        };

        if (bannerData) {
          await LayoutModel.findByIdAndUpdate(bannerData._id, { banner });
        } else {
          await LayoutModel.create({ type: "Banner", banner });
        }
      }

      if (type === "FAQ") {
        const { faq } = req.body;
        const FaqItem = await LayoutModel.findOne({ type: "FAQ" });
        const faqItems = await Promise.all(
          faq.map(async (item: any) => {
            return {
              question: item.question,
              answer: item.answer,
            };
          })
        );
        if (FaqItem) {
          await LayoutModel.findByIdAndUpdate(FaqItem._id, {
            type: "FAQ",
            faq: faqItems,
          });
        } else {
          await LayoutModel.create({ type: "FAQ", faq: faqItems });
        }
      }
      if (type === "Categories" || type === "QuizCategories") {
        const { categories } = req.body;
        const categoriesData = await LayoutModel.findOne({ type });
        const categoriesItems = toCategoryItems(type, categories);
        if (categoriesData) {
          await LayoutModel.findByIdAndUpdate(categoriesData._id, {
            type,
            categories: categoriesItems,
          });
        } else {
          await LayoutModel.create({
            type,
            categories: categoriesItems,
          });
        }
      }

      res.status(200).json({
        success: true,
        message: "Layout Updated successfully",
      });
    } catch (error: any) {
      console.log(error);
      
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get layout by type
export const getLayoutByType = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { type } = req.params;
      const layout = await LayoutModel.findOne({ type });
      res.status(201).json({
        success: true,
        layout,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export interface OnboardingFeature {
  emoji: string;
  label: string;
}

export type OnboardingSlideKind = "content" | "personalize";

export interface OnboardingSlideData {
  id: string;
  kind: OnboardingSlideKind;
  heroEmoji: string;
  badgeEmojis: string[];
  title: string;
  description: string;
  ctaLabel: string;
  features?: OnboardingFeature[];
}

export interface OnboardingPreferences {
  examType: string;
  targetYear: string;
}

export const EXAM_TYPES = [
  "MBBS / CEE",
  "BDS",
  "Nursing",
  "Other Health Science Entrance",
] as const;

export const TARGET_YEARS = ["2083", "2084", "2085", "Other"] as const;

export const ONBOARDING_SLIDES: OnboardingSlideData[] = [
  {
    id: "welcome",
    kind: "content",
    heroEmoji: "🩺",
    badgeEmojis: ["📚", "🎓"],
    title: "Your Journey to MBBS Starts Here\u00A0🚀",
    description:
      "Prepare smarter, practice daily, and move one step closer to your medical dream.",
    ctaLabel: "Get Started",
    features: [],
  },
  {
    id: "learn",
    kind: "content",
    heroEmoji: "📚",
    badgeEmojis: ["🧠", "📊"],
    title: "Everything You Need to Crack CEE\u00A0📚",
    description:
      "Access chapter-wise notes, practice questions, mock tests, and learning resources in one place.",
    ctaLabel: "Continue",
    features: [
      { emoji: "📖", label: "Smart Study Materials" },
      { emoji: "📝", label: "Practice Questions" },
      { emoji: "🧠", label: "Chapter-wise Preparation" },
      { emoji: "📊", label: "Track Your Progress" },
    ],
  },
  {
    id: "practice",
    kind: "content",
    heroEmoji: "🎯",
    badgeEmojis: ["📈", "🏆"],
    title: "Practice. Analyze. Improve.\u00A0🎯",
    description:
      "Take mock tests, discover your weak areas, and improve your performance every day.",
    ctaLabel: "Continue",
    features: [
      { emoji: "🧪", label: "Full-length Mock Tests" },
      { emoji: "📊", label: "Performance Analytics" },
      { emoji: "🔍", label: "Weak Area Detection" },
      { emoji: "🏆", label: "Achievements & Streaks" },
    ],
  },
  {
    id: "personalize",
    kind: "personalize",
    heroEmoji: "👋",
    badgeEmojis: ["⚙️", "✨"],
    title: "Let's Personalize Your Preparation\u00A0👋",
    description: "Tell us about your goals so we can tailor your experience.",
    ctaLabel: "Start Learning 🚀",
    features: [],
  },
];

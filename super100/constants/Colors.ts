// mirrors the website palette (client/tailwind.config.ts: brand / navy /
// accent / surface) so the app and site look like one product
export const Colors = {
  primary: "#1597D4",
  primaryDark: "#0B7CB8",
  primaryDeep: "#102A43",
  gradient: ["#1597D4", "#0A6DA3"] as const,

  background: "#FFFFFF",
  softBackground: "#F5FAFF",

  textPrimary: "#102A43",
  textMuted: "#526477",
  textOnPrimary: "#FFFFFF",

  border: "#E2E8F0",
  chipBackground: "#EEF8FE",
  dotInactive: "#CBD5E1",

  // brand accent (logo red) + status colors
  accent: "#F21D2F",
  success: "#059669",
  successSoft: "#ECFDF5",
  warning: "#F59E0B",
  warningSoft: "#FFF4E0",
  danger: "#E5484D",
  dangerSoft: "#FDECEC",
};

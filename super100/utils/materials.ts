import { Platform } from "react-native";

export type MaterialKind = "image" | "pdf" | "office" | "video" | "link";

const IMAGE_RE = /\.(png|jpe?g|gif|webp|svg|bmp|heic)(\?|#|$)/i;
const PDF_RE = /\.pdf(\?|#|$)/i;
const OFFICE_RE = /\.(docx?|pptx?|xlsx?|odt|odp)(\?|#|$)/i;
const VIDEO_RE = /\.(mp4|m3u8|webm|mov)(\?|#|$)/i;

export function materialKind(url: string): MaterialKind {
  if (IMAGE_RE.test(url)) return "image";
  if (PDF_RE.test(url)) return "pdf";
  if (OFFICE_RE.test(url)) return "office";
  if (VIDEO_RE.test(url)) return "video";
  // cloudinary image uploads without an extension are still images
  if (/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url) && !PDF_RE.test(url)) {
    return "image";
  }
  return "link";
}

export function materialBadge(kind: MaterialKind): string {
  switch (kind) {
    case "image":
      return "IMG";
    case "pdf":
      return "PDF";
    case "office":
      return "DOC";
    case "video":
      return "VIDEO";
    default:
      return "LINK";
  }
}

// Android WebView cannot render PDFs and neither platform renders Office files,
// so those go through Google's embeddable document viewer
export function embeddableUrl(url: string): string {
  const kind = materialKind(url);
  const needsViewer = kind === "office" || (kind === "pdf" && Platform.OS !== "ios");
  return needsViewer
    ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`
    : url;
}

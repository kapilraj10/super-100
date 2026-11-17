"use client";
import React from "react";
import { usePathname } from "next/navigation";
import { FaWhatsapp } from "react-icons/fa";
import { CONTACT_PHONE_DISPLAY, WHATSAPP_URL } from "../utils/contact";

// pages where a floating button would get in the way
const HIDDEN_PREFIXES = ["/admin", "/meeting", "/mobile-meeting", "/quizzes/"];

const WhatsAppButton = () => {
  const pathname = usePathname() ?? "/";
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p) && (p !== "/quizzes/" || pathname.endsWith("/take")))) {
    return null;
  }
  return (
    <a
      href={`${WHATSAPP_URL}?text=${encodeURIComponent("Hello Super 100, I have a question.")}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat on WhatsApp (${CONTACT_PHONE_DISPLAY})`}
      title={`WhatsApp ${CONTACT_PHONE_DISPLAY}`}
      className="fixed bottom-5 right-5 z-[60] w-14 h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shadow-lg shadow-black/20 hover:scale-110 hover:bg-[#1ebe5b] transition-transform focus:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
    >
      <FaWhatsapp size={30} aria-hidden />
    </a>
  );
};

export default WhatsAppButton;

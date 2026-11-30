import Link from "next/link";
import React from "react";
import { FiMail, FiPhone, FiMapPin } from "react-icons/fi";
import { Logo } from "./ui";
import {
  FaFacebookF,
  FaInstagram,
  FaTiktok,
  FaWhatsapp,
  FaYoutube,
} from "react-icons/fa";
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_TEL, WHATSAPP_URL } from "../utils/contact";

const Footer = () => {
  return (
    <footer className="bg-[color:var(--brand-bg)] dark:bg-surface-900 border-t border-surface-200/70 dark:border-surface-800">
      <div className="container-main py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo size="lg" />
            <p className="mt-5 text-sm text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed max-w-xs">
              Courses, quizzes and live classes for CEE medical entrance
              preparation. Study smarter, practice consistently, and track your
              progress.
            </p>
          </div>

          {/* Explore */}
          <div>
            <h3 className="text-sm font-semibold text-navy dark:text-white font-Poppins mb-4">
              Explore
            </h3>
            <ul className="space-y-3">
              {[
                { name: "Courses", url: "/courses" },
                { name: "Quizzes", url: "/quizzes" },
                { name: "Leaderboard", url: "/leaderboard" },
              ].map((item) => (
                <li key={item.name}>
                  <Link
                    href={item.url}
                    className="text-sm text-[color:var(--brand-text)] dark:text-surface-400 hover:text-brand-700 dark:hover:text-brand-400 font-Poppins transition-colors"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company */}
          <div>
            <h3 className="text-sm font-semibold text-navy dark:text-white font-Poppins mb-4">
              Company
            </h3>
            <ul className="space-y-3">
              {[
                { name: "About Us", url: "/about" },
                { name: "FAQ", url: "/faq" },
                { name: "Privacy Policy", url: "/policy" },
                { name: "Contact", url: "/about#contact" },
              ].map((item) => (
                <li key={item.name}>
                  <Link
                    href={item.url}
                    className="text-sm text-[color:var(--brand-text)] dark:text-surface-400 hover:text-brand-700 dark:hover:text-brand-400 font-Poppins transition-colors"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-sm font-semibold text-navy dark:text-white font-Poppins mb-4">
              Contact
            </h3>
            <ul className="space-y-3">
              <li className="flex items-center gap-2 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiMail size={14} className="flex-shrink-0" />
                <a href="mailto:support@super100.com" className="hover:text-brand-700 dark:hover:text-brand-300 transition-colors">
                  support@super100.com
                </a>
              </li>
              <li className="flex items-center gap-2 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiPhone size={14} className="flex-shrink-0" />
                <a href={CONTACT_PHONE_TEL} className="hover:text-brand-700 dark:hover:text-brand-300 transition-colors">
                  {CONTACT_PHONE_DISPLAY}
                </a>
              </li>
              <li className="flex items-center gap-2 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FaWhatsapp size={14} className="flex-shrink-0 text-[#25D366]" />
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700 dark:hover:text-brand-300 transition-colors">
                  WhatsApp us
                </a>
              </li>
              <li className="flex items-center gap-2 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                <FiMapPin size={14} className="flex-shrink-0" />
                Kathmandu, Nepal
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-10 pt-8 border-t border-surface-200 dark:border-surface-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-surface-400 dark:text-surface-500 font-Poppins">
            &copy; {new Date().getFullYear()} Super 100. All rights reserved.
            {" · "}
            Designed and developed by{" "}
            <a
              href="https://www.kapilrajkc.com.np/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
            >
              Kapilraj KC
            </a>
          </p>
          <div className="flex items-center gap-4">
            <a
              href={WHATSAPP_URL}
              aria-label="WhatsApp"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-[#25D366] transition-colors"
            >
              <FaWhatsapp aria-hidden className="w-5 h-5" />
            </a>
            <a
              href="https://www.facebook.com/p/Super-100-100069288354381/"
              aria-label="Facebook"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-[#1877F2] transition-colors"
            >
              <FaFacebookF aria-hidden className="w-5 h-5" />
            </a>
            <a
              href="https://www.instagram.com/sup_err100/"
              aria-label="Instagram"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-[#E4405F] transition-colors"
            >
              <FaInstagram aria-hidden className="w-5 h-5" />
            </a>
            <a
              href="https://www.tiktok.com/@superr_100"
              aria-label="TikTok"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors"
            >
              <FaTiktok aria-hidden className="w-5 h-5" />
            </a>
            <a
              href="https://www.youtube.com/@super100Indra"
              aria-label="YouTube"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-[#FF0000] transition-colors"
            >
              <FaYoutube aria-hidden className="w-5 h-5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

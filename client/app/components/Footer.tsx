import Link from "next/link";
import React from "react";
import { FiMail, FiPhone, FiMapPin } from "react-icons/fi";
import { Logo } from "./ui";
import { FaWhatsapp } from "react-icons/fa";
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
                { name: "Plans", url: "/plans" },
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
              href="https://www.youtube.com/"
              aria-label="YouTube"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors"
            >
              <svg aria-hidden className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </a>
            <a
              href="https://www.instagram.com/"
              aria-label="Instagram"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors"
            >
              <svg aria-hidden className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
              </svg>
            </a>
            <a
              href="https://github.com/kapilraj10"
              aria-label="GitHub"
              target="_blank"
              rel="noopener noreferrer"
              className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors"
            >
              <svg aria-hidden className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

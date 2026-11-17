"use client";
import React from "react";
import Link from "next/link";
import {
  FiTarget,
  FiPlayCircle,
  FiClock,
  FiBarChart2,
  FiMail,
  FiPhone,
  FiMapPin,
  FiArrowRight,
  FiUser,
} from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import Reveal from "../components/ui/Reveal";
import { useGetAboutQuery } from "@/redux/features/about/aboutApi";
import { ABOUT_DEFAULTS } from "./aboutDefaults";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  CONTACT_PHONE_TEL,
  WHATSAPP_URL,
} from "../utils/contact";

// each item describes a feature that exists in the product today
const values = [
  {
    icon: FiTarget,
    title: "Our mission",
    description:
      "To make focused, affordable CEE medical entrance preparation available to every student in Nepal.",
  },
  {
    icon: FiPlayCircle,
    title: "Structured courses",
    description:
      "Video lessons organised into sections, with notes, slides and a space to ask questions on each lesson.",
  },
  {
    icon: FiClock,
    title: "Timed practice",
    description:
      "Category-wise quizzes that run against the clock, with explanations to review after you submit.",
  },
  {
    icon: FiBarChart2,
    title: "Visible progress",
    description:
      "Analytics, quiz history and a leaderboard show where you stand and which topics need more work.",
  },
];

const contact = [
  { icon: FiMail, label: "Email", value: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
  { icon: FiPhone, label: "Phone", value: CONTACT_PHONE_DISPLAY, href: CONTACT_PHONE_TEL },
  { icon: FaWhatsapp, label: "WhatsApp", value: CONTACT_PHONE_DISPLAY, href: WHATSAPP_URL, external: true },
  { icon: FiMapPin, label: "Location", value: "Kathmandu, Nepal" },
];

const About = () => {
  const { data } = useGetAboutQuery();
  const saved = data?.about;
  const heading = saved?.heading || ABOUT_DEFAULTS.heading;
  const intro = saved?.intro || ABOUT_DEFAULTS.intro;
  const storyTitle = saved?.storyTitle || ABOUT_DEFAULTS.storyTitle;
  const story = (saved?.story || ABOUT_DEFAULTS.story)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const storyImage = saved?.image?.url;
  const team = data?.team ?? [];

  // highlight "Super 100" inside the heading when present
  const headingParts = heading.split(/(Super 100)/);

  return (
    <div className="bg-white dark:bg-surface-900">
      <main className="container-main py-14 lg:py-20">
        {/* Intro */}
        <Reveal className="text-center max-w-3xl mx-auto mb-16">
          <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-600 dark:text-brand-300 font-Poppins">
            <span aria-hidden className="w-5 h-0.5 rounded-full bg-accent-500" />
            About us
          </p>
          <h1 className="mt-4 text-[2rem] leading-tight sm:text-5xl font-bold font-Josefin tracking-tight text-navy dark:text-white">
            {headingParts.map((part, i) =>
              part === "Super 100" ? (
                <span key={i} className="text-accent-600 dark:text-accent-400">{part}</span>
              ) : (
                <React.Fragment key={i}>{part}</React.Fragment>
              )
            )}
          </h1>
          <p className="mt-6 text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed text-lg">
            {intro}
          </p>
        </Reveal>

        {/* Values grid */}
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-20">
          {values.map((value, index) => {
            const Icon = value.icon;
            return (
              <Reveal
                as="li"
                key={value.title}
                delay={(index % 2) * 90}
                className="p-7 rounded-2xl border border-surface-200/80 dark:border-surface-800 bg-white dark:bg-surface-900 hover:shadow-card transition-shadow"
              >
                <span className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 flex items-center justify-center mb-4">
                  <Icon size={22} aria-hidden />
                </span>
                <h2 className="text-xl font-semibold font-Poppins text-navy dark:text-white mb-2">
                  {value.title}
                </h2>
                <p className="text-sm text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                  {value.description}
                </p>
              </Reveal>
            );
          })}
        </ul>

        {/* Story */}
        <Reveal className="rounded-3xl border border-surface-200/80 dark:border-surface-800 bg-[color:var(--brand-bg)] dark:bg-surface-800/40 p-8 sm:p-12 mb-20">
          <div className={storyImage ? "grid gap-8 lg:grid-cols-[1.4fr_1fr] items-center" : ""}>
            <div>
              <h2 className="text-2xl font-bold font-Josefin text-navy dark:text-white mb-6">
                {storyTitle}
              </h2>
              <div className="space-y-4 max-w-3xl text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                {story.map((paragraph, i) => (
                  <p key={i} className="whitespace-pre-line">{paragraph}</p>
                ))}
              </div>
            </div>
            {storyImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={storyImage}
                alt={storyTitle}
                className="w-full max-h-[360px] object-cover rounded-2xl shadow-card"
              />
            ) : null}
          </div>
          <p className="mt-8 pt-6 border-t border-surface-200 dark:border-surface-700 text-lg font-semibold font-Poppins text-navy dark:text-white">
            The Super 100 team
          </p>
        </Reveal>

        {/* Our team */}
        {team.length > 0 ? (
          <section aria-labelledby="team-title" className="mb-20">
            <Reveal className="text-center max-w-2xl mx-auto mb-10">
              <h2 id="team-title" className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
                Our team
              </h2>
              <p className="mt-3 text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                The people behind Super 100.
              </p>
            </Reveal>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {team.map((member, index) => (
                <Reveal
                  as="li"
                  key={member._id}
                  delay={(index % 3) * 90}
                  className="p-6 rounded-2xl border border-surface-200/80 dark:border-surface-800 bg-white dark:bg-surface-900 hover:shadow-card transition-shadow text-center"
                >
                  {member.photo?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.photo.url}
                      alt={member.name}
                      className="w-28 h-28 mx-auto rounded-full object-cover ring-4 ring-brand-50 dark:ring-brand-900/40"
                    />
                  ) : (
                    <span className="w-28 h-28 mx-auto rounded-full bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 flex items-center justify-center">
                      <FiUser size={36} aria-hidden />
                    </span>
                  )}
                  <h3 className="mt-4 text-lg font-semibold font-Poppins text-navy dark:text-white">
                    {member.name}
                  </h3>
                  {member.role ? (
                    <p className="text-sm font-medium font-Poppins text-accent-600 dark:text-accent-400">
                      {member.role}
                    </p>
                  ) : null}
                  {member.bio ? (
                    <p className="mt-3 text-sm text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                      {member.bio}
                    </p>
                  ) : null}
                </Reveal>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Contact */}
        <section id="contact" aria-labelledby="contact-title" className="scroll-mt-24">
          <Reveal className="grid gap-8 lg:grid-cols-[1fr_1.2fr] items-start">
            <div>
              <h2 id="contact-title" className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
                Contact us
              </h2>
              <p className="mt-3 text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                Have a question about a course, a payment or your account?
                Get in touch and we&apos;ll help you out.
              </p>
              <Link
                href="/faq"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold font-Poppins text-brand-700 dark:text-brand-300 hover:underline focus-ring rounded"
              >
                Read the FAQ
                <FiArrowRight size={15} aria-hidden />
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {contact.map((item) => {
                const Icon = item.icon;
                const body = (
                  <>
                    <span className="w-10 h-10 shrink-0 rounded-xl bg-accent-50 dark:bg-accent-900/30 text-accent-600 dark:text-accent-300 flex items-center justify-center">
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-surface-500 font-Poppins">{item.label}</span>
                      <span className="block text-sm font-semibold text-navy dark:text-white font-Poppins break-words">
                        {item.value}
                      </span>
                    </span>
                  </>
                );
                const cls =
                  "flex items-center gap-3 p-4 rounded-2xl border border-surface-200/80 dark:border-surface-800 bg-white dark:bg-surface-900";
                return (
                  <li key={item.label}>
                    {item.href ? (
                      <a
                        href={item.href}
                        {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className={`${cls} hover:border-brand-300 dark:hover:border-brand-700 transition-colors focus-ring`}>
                        {body}
                      </a>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </section>
      </main>
    </div>
  );
};

export default About;

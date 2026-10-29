import React from "react";
import Reveal from "../ui/Reveal";

type Props = {
  id?: string;
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  align?: "center" | "left";
};

const SectionHeading: React.FC<Props> = ({ id, eyebrow, title, description, align = "center" }) => {
  const centered = align === "center";
  return (
    <Reveal className={centered ? "text-center max-w-3xl mx-auto" : "max-w-2xl"}>
      <p className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-600 dark:text-brand-300 font-Poppins ${centered ? "justify-center" : ""}`}>
        <span aria-hidden className="w-5 h-0.5 rounded-full bg-accent-500" />
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mt-4 text-[1.75rem] leading-tight sm:text-4xl font-bold font-Josefin tracking-tight text-navy dark:text-white"
      >
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-base text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
          {description}
        </p>
      )}
    </Reveal>
  );
};

export default SectionHeading;

export const styles = {
  heading1:
    "text-4xl sm:text-5xl lg:text-6xl font-bold font-Poppins tracking-tight text-surface-900 dark:text-white",
  heading2:
    "text-3xl sm:text-4xl font-bold font-Poppins tracking-tight text-surface-900 dark:text-white",
  heading3:
    "text-2xl sm:text-3xl font-semibold font-Poppins text-surface-900 dark:text-white",
  heading4:
    "text-xl sm:text-2xl font-semibold font-Poppins text-surface-900 dark:text-white",
  subtitle:
    "text-lg text-surface-500 dark:text-surface-400 font-Poppins leading-relaxed",
  body: "text-base text-surface-700 dark:text-surface-300 font-Poppins",
  small: "text-sm text-surface-500 dark:text-surface-400 font-Poppins",
  caption:
    "text-xs text-surface-400 dark:text-surface-500 font-Poppins uppercase tracking-wider",
  label:
    "text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins",
  input:
    "w-full text-surface-900 dark:text-white bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-xl h-11 px-4 outline-none font-Poppins text-sm transition-colors focus:border-brand-500 dark:focus:border-brand-400 focus:ring-2 focus:ring-brand-500/10",
  button:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white font-Poppins transition-all hover:bg-brand-700 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
  "button-secondary":
    "inline-flex items-center justify-center gap-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 px-6 py-3 text-sm font-semibold text-surface-700 dark:text-surface-300 font-Poppins transition-all hover:bg-surface-50 dark:hover:bg-surface-700 active:scale-[0.98]",
  "button-ghost":
    "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-surface-600 dark:text-surface-400 font-Poppins transition-all hover:bg-surface-100 dark:hover:bg-surface-800",
  "button-danger":
    "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white font-Poppins transition-all hover:bg-red-700 active:scale-[0.98]",
  card: "rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-soft dark:shadow-none",
  "card-hover":
    "rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-soft hover:shadow-soft-lg transition-all duration-300 hover:-translate-y-0.5",
  badge:
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium font-Poppins",
  "page-title":
    "text-2xl sm:text-3xl font-bold font-Poppins text-surface-900 dark:text-white",
  "section-title":
    "text-3xl sm:text-4xl font-bold font-Poppins text-surface-900 dark:text-white text-center",
} as const;

const DEFAULT_WEB_ORIGINS = [
  "https://super100.online",
  "https://www.super100.online",
  "https://super100cee.com",
  "https://www.super100cee.com",
  "https://apilms.kapilrajkc.com.np",
] as const;

const DEVELOPMENT_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
] as const;

const LEGACY_SOCKET_ORIGINS = [
  "http://127.0.0.1:3000",
  "https://elearninglms.netlify.app",
] as const;

const normalizeOrigin = (value: string): string | null => {
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
};

const canonicalOrigin = (value: string): string | null => {
  const origin = normalizeOrigin(value);
  return origin === value ? origin : null;
};

const configuredOrigins = (): string[] => [
  ...DEFAULT_WEB_ORIGINS,
  ...(process.env.NODE_ENV === "production"
    ? []
    : DEVELOPMENT_ORIGINS),
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL] : []),
  ...(process.env.ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

export const getAllowedOrigins = (): Set<string> =>
  new Set(
    configuredOrigins()
      .map(canonicalOrigin)
      .filter(
        (origin): origin is string =>
          origin !== null &&
          (process.env.NODE_ENV !== "production" ||
            origin.startsWith("https://"))
      )
  );

export const getAllowedSocketOrigins = (): Set<string> =>
  new Set(
    [
      ...configuredOrigins(),
      ...(process.env.NODE_ENV === "production" ? [] : LEGACY_SOCKET_ORIGINS),
    ]
      .map(canonicalOrigin)
      .filter(
        (origin): origin is string =>
          origin !== null &&
          (process.env.NODE_ENV !== "production" ||
            origin.startsWith("https://"))
      )
  );

export const isAllowedOrigin = (value: string | undefined): boolean => {
  if (!value || value === "null") return false;
  const normalized = normalizeOrigin(value);
  return (
    normalized !== null &&
    normalized === value &&
    getAllowedOrigins().has(normalized)
  );
};

export const isAllowedSocketOrigin = (value: string | undefined): boolean => {
  if (!value || value === "null") return false;
  const normalized = normalizeOrigin(value);
  return (
    normalized !== null &&
    normalized === value &&
    getAllowedSocketOrigins().has(normalized)
  );
};

export const getRequestOrigin = (
  originHeader: string | undefined,
  refererHeader: string | undefined
): string | null => {
  const origin = originHeader ? normalizeOrigin(originHeader) : null;
  let refererOrigin: string | null = null;
  if (refererHeader) {
    try {
      refererOrigin = normalizeOrigin(new URL(refererHeader).origin);
    } catch {
      return null;
    }
  }

  if (originHeader && (!origin || origin !== originHeader)) return null;
  if (refererHeader && !refererOrigin) return null;
  if (origin && refererOrigin && origin !== refererOrigin) return null;
  return origin ?? refererOrigin;
};

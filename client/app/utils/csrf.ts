const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;
const TOKEN_TTL_MS = 30 * 60 * 1000;
const CSRF_REQUEST_TIMEOUT_MS = 15_000;

let cachedToken: string | null = null;
let tokenRequest: Promise<string> | null = null;

const isTokenFresh = (token: string): boolean => {
  const issuedAt = Number(token.split(".", 1)[0]);
  return (
    Number.isSafeInteger(issuedAt) &&
    Date.now() < issuedAt + TOKEN_TTL_MS - TOKEN_REFRESH_MARGIN_MS
  );
};

export const clearCsrfToken = (): void => {
  cachedToken = null;
};

export const getCsrfToken = async (): Promise<string> => {
  if (cachedToken && isTokenFresh(cachedToken)) return cachedToken;
  if (tokenRequest) return tokenRequest;

  tokenRequest = (async () => {
    const baseUrl = process.env.NEXT_PUBLIC_SERVER_URI;
    if (!baseUrl) throw new Error("NEXT_PUBLIC_SERVER_URI is not configured");

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      CSRF_REQUEST_TIMEOUT_MS,
    );
    try {
      const response = await fetch(
        `${baseUrl.replace(/\/+$/, "")}/csrf-token`,
        {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        throw new Error(`Could not obtain a CSRF token (${response.status})`);
      }

      const data = (await response.json()) as { csrfToken?: unknown };
      if (typeof data.csrfToken !== "string" || !isTokenFresh(data.csrfToken)) {
        throw new Error("The CSRF token response was invalid");
      }

      cachedToken = data.csrfToken;
      return data.csrfToken;
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error("The CSRF token request timed out");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  })();

  try {
    return await tokenRequest;
  } finally {
    tokenRequest = null;
  }
};

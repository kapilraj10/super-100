import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import {
  createProxyPolicy,
  resolveVerifiedClientIp,
  verifiedClientIpMiddleware,
} from "../utils/proxySecurity";
import {
  csrfProtection,
  createCsrfToken,
  getCsrfCookieOptions,
  isValidCsrfToken,
  issueCsrfToken,
} from "../middleware/csrf";
import { createApiSecurityHeaders } from "../middleware/securityHeaders";
import {
  isAllowedOrigin,
  isAllowedSocketOrigin,
} from "../utils/originSecurity";

describe("verified proxy client addresses", () => {
  it("uses Cloudflare client addresses only when the socket peer is in its CIDRs", () => {
    expect(
      resolveVerifiedClientIp(
        "103.21.244.12",
        "198.51.100.24",
        "192.0.2.10"
      )
    ).toBe("198.51.100.24");
    expect(
      resolveVerifiedClientIp(
        "2606:4700:10::1",
        "2001:db8::44",
        "2001:db8::45"
      )
    ).toBe("2001:db8::44");
  });

  it("ignores spoofed forwarding headers from direct-origin peers", () => {
    expect(
      resolveVerifiedClientIp(
        "198.51.100.80",
        "192.0.2.80",
        "203.0.113.80"
      )
    ).toBe("198.51.100.80");
  });

  it("walks the forwarding chain only from explicitly trusted proxies", () => {
    const policy = createProxyPolicy(["10.20.0.0/16"]);
    expect(
      policy.resolveClientIp(
        "10.20.1.10",
        "192.0.2.90",
        "198.51.100.10, 10.20.1.9"
      )
    ).toBe("198.51.100.10");
    expect(() => createProxyPolicy(["0.0.0.0/0"])).toThrow(
      "Trusted proxy CIDRs"
    );
  });

  it("does not allow development or unknown browser origins in production", () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect(isAllowedOrigin("http://localhost:3000")).toBe(false);
      expect(isAllowedOrigin("https://super100.online")).toBe(true);
      expect(isAllowedOrigin("https://www.super100.online")).toBe(true);
      expect(isAllowedOrigin("https://super100cee.com")).toBe(true);
      expect(isAllowedOrigin("https://www.super100cee.com")).toBe(true);
      expect(isAllowedSocketOrigin("https://super100.online")).toBe(true);
      expect(isAllowedSocketOrigin("https://www.super100.online")).toBe(true);
      expect(isAllowedSocketOrigin("https://super100cee.com")).toBe(true);
      expect(isAllowedSocketOrigin("https://www.super100cee.com")).toBe(true);
      expect(isAllowedOrigin("https://super100.online/path")).toBe(false);
      expect(isAllowedSocketOrigin("https://attacker.invalid")).toBe(false);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("trims configured ORIGIN entries and accepts only canonical origins", () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalOrigin = process.env.ORIGIN;
    process.env.NODE_ENV = "production";
    process.env.ORIGIN =
      " https://one.example.com , https://two.example.com ";
    try {
      expect(isAllowedOrigin("https://one.example.com")).toBe(true);
      expect(isAllowedOrigin("https://two.example.com")).toBe(true);
      expect(isAllowedOrigin("https://one.example.com/")).toBe(false);
      expect(isAllowedOrigin("https://attacker.invalid")).toBe(false);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalOrigin === undefined) delete process.env.ORIGIN;
      else process.env.ORIGIN = originalOrigin;
    }
  });

  it("falls back to the Cloudflare peer if its client-IP header is invalid", () => {
    expect(
      resolveVerifiedClientIp("173.245.48.1", "spoofed", "203.0.113.4")
    ).toBe("173.245.48.1");
  });

  it("attaches the verified address to requests independently of Express proxy trust", async () => {
    const app = express();
    app.use(verifiedClientIpMiddleware);
    app.get("/", (req, res) =>
      res.json({ ip: req.verifiedClientIp, expressIp: req.ip })
    );

    const response = await request(app)
      .get("/")
      .set("CF-Connecting-IP", "203.0.113.99")
      .set("X-Forwarded-For", "203.0.113.100")
      .expect(200);
    expect(response.body.ip).toBe("127.0.0.1");
    expect(response.body.expressIp).toBe("127.0.0.1");
  });
});

describe("cookie-authenticated CSRF protection", () => {
  const app = express();

  beforeAll(() => {
    app.use(cookieParser());
    app.use(csrfProtection);
    app.get("/csrf-token", issueCsrfToken);
    app.post("/write", (_req, res) => res.status(200).json({ success: true }));
  });

  it("issues an HttpOnly token cookie and accepts a matching same-origin token", async () => {
    const issued = await request(app).get("/csrf-token").expect(200);
    const csrfCookie = issued.headers["set-cookie"][0];
    expect(csrfCookie).toContain("HttpOnly");
    expect(csrfCookie).toContain("SameSite=Lax");
    expect(issued.headers["cache-control"]).toContain("no-store");

    await request(app)
      .post("/write")
      .set("Origin", "https://super100.online")
      .set(
        "Cookie",
        `${csrfCookie.split(";")[0]}; access_token=test-auth-cookie`
      )
      .set("X-CSRF-Token", issued.body.csrfToken)
      .expect(200);
  });

  it("rejects cookie writes without a token or with a foreign origin", async () => {
    const token = createCsrfToken();

    await request(app)
      .post("/write")
      .set("Origin", "https://super100.online")
      .set("Cookie", `access_token=test-auth-cookie; csrf_token=${token}`)
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe("CSRF_TOKEN_REJECTED")
      );

    await request(app)
      .post("/write")
      .set("Origin", "https://super100.online")
      .set("Cookie", `access_token=test-auth-cookie; csrf_token=${token}`)
      .set("X-CSRF-Token", `${token.slice(0, -1)}x`)
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe("CSRF_TOKEN_REJECTED")
      );

    await request(app)
      .post("/write")
      .set("Origin", "https://attacker.invalid")
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe("CSRF_ORIGIN_REJECTED")
      );
  });

  it("requires an origin for cookie-authenticated writes and permits Bearer-only clients", async () => {
    const token = createCsrfToken();
    await request(app)
      .post("/write")
      .set("Cookie", `access_token=test-auth-cookie; csrf_token=${token}`)
      .set("X-CSRF-Token", token)
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe("CSRF_ORIGIN_REQUIRED")
      );

    await request(app)
      .post("/write")
      .set("Authorization", "Bearer mobile-token")
      .expect(200);
  });

  it("rejects expired tokens", () => {
    const token = createCsrfToken(1_000);
    expect(isValidCsrfToken(token, 1_000 + 31 * 60 * 1000)).toBe(false);
  });

  it("uses Secure and SameSite=None for production CSRF cookies", () => {
    expect(getCsrfCookieOptions(true)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
    });
  });
});

describe("API and frontend security headers", () => {
  it("sets API security headers without enabling HSTS by default", async () => {
    const app = express();
    app.use(createApiSecurityHeaders(false));
    app.get("/", (_req, res) => res.sendStatus(200));

    const response = await request(app).get("/").expect(200);
    expect(response.headers["content-security-policy"]).toContain(
      "default-src 'none'"
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["permissions-policy"]).toContain("camera=()");
    expect(response.headers["cross-origin-resource-policy"]).toBe(
      "cross-origin"
    );
    expect(response.headers["strict-transport-security"]).toBeUndefined();
  });

  it("keeps the frontend CSP integrations and external HSTS opt-in", async () => {
    const config = require("../../client/next.config.js");
    const routes = await config.headers();
    const headers = new Map(
      routes[0].headers.map((header: { key: string; value: string }) => [
        header.key.toLowerCase(),
        header.value,
      ])
    );
    const csp = String(headers.get("content-security-policy"));

    expect(csp).toContain("https://player.vdocipher.com");
    expect(csp).toContain("https://*.zoom.us");
    expect(csp).toContain("'wasm-unsafe-eval'");
    const scriptSrc = csp
      .split(";")
      .map((directive: string) => directive.trim())
      .find((directive: string) => directive.startsWith("script-src "));
    const scriptSrcElem = csp
      .split(";")
      .map((directive: string) => directive.trim())
      .find((directive: string) => directive.startsWith("script-src-elem "));
    expect(scriptSrc).not.toContain("blob:");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrcElem).toContain("blob:");
    expect(scriptSrcElem).toContain("https://source.zoom.us");
    expect(csp).toContain("https://www.youtube-nocookie.com");
    expect(csp).toContain("https://static.cloudflareinsights.com");
    expect(csp).toContain("https://cloudflareinsights.com");
    expect(csp).toContain("https://apisampannadrive.sampannatech.online");
    expect(csp).toContain("wss://");
    const mediaSrc = csp
      .split(";")
      .map((directive: string) => directive.trim())
      .find((directive: string) => directive.startsWith("media-src "));
    expect(mediaSrc).toContain("https://drive-api.kapilrajkc.com.np");
    expect(mediaSrc).toContain("https://*.vdocipher.com");
    expect(mediaSrc).toContain("https://zoom.com.cn");
    expect(mediaSrc).toContain("https://*.zoom.us");
    expect(mediaSrc).not.toMatch(/\shttps:(?!\/\/)/);
    expect(config.images.domains).toBeUndefined();
    expect(config.images.remotePatterns).toEqual(
      expect.arrayContaining([
        {
          protocol: "https",
          hostname: "drive-api.kapilrajkc.com.np",
          pathname: "/files/images/**",
        },
        {
          protocol: "https",
          hostname: "apisampannadrive.sampannatech.online",
          pathname: "/**",
        },
      ])
    );
    expect(headers.get("permissions-policy")).toContain(
      'camera=(self "https://*.zoom.us"'
    );
    expect(headers.has("strict-transport-security")).toBe(false);
  });
});

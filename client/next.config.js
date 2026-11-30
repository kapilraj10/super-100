/** @type {import('next').NextConfig} */
const apiOrigin = (() => {
  try {
    return new URL(
      process.env.NEXT_PUBLIC_SERVER_URI || "https://api.super100.online",
    ).origin;
  } catch {
    return "https://api.super100.online";
  }
})();
const websocketOrigin = apiOrigin.replace(/^http/, "ws");

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self' https://*.khalti.com",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://zoom.us https://zoom.com https://source.zoom.us https://*.zoom.us https://*.zoom.com https://dmogdx0jrul3u.cloudfront.net https://www.youtube.com",
  "style-src 'self' 'unsafe-inline' https://zoom.us https://zoom.com https://source.zoom.us https://*.zoom.us https://*.zoom.com",
  "img-src 'self' data: blob: https://drive-api.kapilrajkc.com.np https://res.cloudinary.com https://randomuser.me https://lh3.googleusercontent.com https://i.ytimg.com https://zoom.us https://zoom.com https://*.zoom.us https://*.zoom.com https://dmogdx0jrul3u.cloudfront.net",
  `connect-src 'self' ${apiOrigin} ${websocketOrigin} https://zoom.us https://zoom.com https://zoom.com.cn https://*.zoom.com.cn https://source.zoom.us https://*.zoom.us https://*.zoom.com wss://zoom.us wss://*.zoom.us wss://zoom.com wss://*.zoom.com wss://zoom.com.cn wss://*.zoom.com.cn https://dmogdx0jrul3u.cloudfront.net https://www.youtube.com https://www.googleapis.com https://*.googlevideo.com https://*.vdocipher.com https://*.vdocipher.in`,
  "font-src 'self' data: https://zoom.us https://zoom.com https://source.zoom.us https://*.zoom.us https://*.zoom.com https://dmogdx0jrul3u.cloudfront.net",
  "frame-src 'self' https://player.vdocipher.com https://*.vdocipher.com https://www.youtube.com https://www.youtube-nocookie.com https://zoom.us https://zoom.com https://*.zoom.us https://*.zoom.com",
  "media-src 'self' blob: data: https:",
  "worker-src 'self' blob:",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(self "https://*.zoom.us" "https://*.zoom.com" "https://*.zoom.com.cn"), microphone=(self "https://*.zoom.us" "https://*.zoom.com" "https://*.zoom.com.cn"), geolocation=()',
  },
  { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

if (process.env.ENABLE_HSTS === "true") {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=31536000",
  });
}

const nextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    domains: ["drive-api.kapilrajkc.com.np", "res.cloudinary.com", "randomuser.me", "lh3.googleusercontent.com"],
  },
  webpack: (config) => {
    // the Zoom Meeting SDK bundle names these only in its unused AMD
    // `define()` branch (they are inlined for CommonJS) — keep webpack from
    // trying to resolve them
    config.resolve.alias = {
      ...config.resolve.alias,
      "@zoom/download-manager": false,
      jszip: false,
    };
    return config;
  },
};

module.exports = nextConfig;

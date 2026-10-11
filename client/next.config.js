/** @type {import('next').NextConfig} */
const nextConfig = {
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
}

module.exports = nextConfig

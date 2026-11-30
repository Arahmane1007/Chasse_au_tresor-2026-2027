import type { NextConfig } from "next";

const appOrigin = process.env.APP_ORIGIN;

const nextConfig: NextConfig = {
  serverExternalPackages: ["@node-rs/argon2"],
  ...(appOrigin ? { allowedDevOrigins: [new URL(appOrigin).hostname] } : {}),
};

export default nextConfig;

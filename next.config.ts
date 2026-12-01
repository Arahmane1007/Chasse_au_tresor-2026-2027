import type { NextConfig } from "next";

const appOrigin = process.env.APP_ORIGIN;

const nextConfig: NextConfig = {
  serverExternalPackages: ["@node-rs/argon2"],
  ...(process.env.NEXT_STANDALONE === "1" ? {
    output: "standalone",
    outputFileTracingIncludes: { "/*": ["./node_modules/@node-rs/argon2*/**/*"] },
  } : {}),
  ...(appOrigin ? { allowedDevOrigins: [new URL(appOrigin).hostname] } : {}),
};

export default nextConfig;

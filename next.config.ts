import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Ditampilkan di Panel pengembang → Info sistem.
  env: {
    WAKTU_BUILD: new Date().toISOString(),
  },
  partialPrefetching: true,
  // Pembuat PDF di server (/api/pdf): biner Chromium tidak ikut dibundel.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Folder bin/ (Chromium terkompresi) dibaca lewat path, bukan require, jadi
  // tidak terlacak otomatis; tanpa ini fungsi /api/pdf di Vercel gagal.
  outputFileTracingIncludes: {
    "/api/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Header keamanan dasar: cegah dibingkai situs lain (clickjacking), tebak
  // tipe konten, dan bocornya URL lengkap ke situs luar. Kamera hanya untuk
  // aplikasi sendiri (pemindai QR generus).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        // Service worker selalu diambil versi terbaru.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/", destination: "/dashboard", permanent: false },
      // Alamat lama kuesioner (QR sharing session 6 Des 2026) tetap berlaku.
      { source: "/kuesioner/usia-mandiri", destination: "/kuesioner/generus", permanent: true },
    ];
  },
};

export default nextConfig;

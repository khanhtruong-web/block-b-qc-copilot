import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  headers: async () => [
    // Tên thư mục có Rev, đổi tài liệu là đổi địa chỉ
    { source: '/std/p/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
  // Trang 3D gốc đổi cách ghép địa chỉ file thì khung public/map3d-bridge.html vẫn lấy được dữ liệu từ đúng nơi
  redirects: async () => [{ source: '/:file([\\w-]+\\.bin)', destination: 'https://bb1-3d-piping.vercel.app/:file', permanent: false }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

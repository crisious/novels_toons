/** @type {import('next').NextConfig} */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // GitHub Pages처럼 하위 주소에 올릴 때만 NEXT_PUBLIC_BASE_PATH=/저장소이름 으로 빌드한다
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
};
export default nextConfig;

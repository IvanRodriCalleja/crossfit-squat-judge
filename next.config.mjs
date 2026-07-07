/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // onnxruntime-web y mediapipe se ejecutan en el navegador; evitar que Next
    // intente resolver módulos de Node en el bundle de cliente.
    config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false };
    return config;
  },
};

export default nextConfig;

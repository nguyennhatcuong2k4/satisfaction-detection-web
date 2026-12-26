/** @type {import('next').NextConfig} */
const NodePolyfillPlugin = require('node-polyfill-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    config.resolve.extensions.push('.ts', '.tsx');

    if (!isServer) {
      // fs giả + polyfill Node chỉ cần cho bundle chạy trên trình duyệt
      config.resolve.fallback = { fs: false };
      config.plugins.push(new NodePolyfillPlugin());
    } else {
      // better-sqlite3 là module native — không cho webpack bundle,
      // để Node tự require trực tiếp lúc chạy server, dùng fs thật
      config.externals = [...(config.externals || []), 'better-sqlite3'];
    }

    config.plugins.push(
        new CopyPlugin({
          patterns: [
            {
              from: './node_modules/onnxruntime-web/dist/*.wasm',
              to: 'static/chunks/pages/[name][ext]',
            },
            {
              from: './models',
              to: 'static/chunks/pages',
            },
          ],
        })
    );

    return config;
  },
};

module.exports = nextConfig;
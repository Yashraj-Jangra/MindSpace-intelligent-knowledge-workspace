/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: [
    '192.168.1.50:3000',
    '192.168.1.50',
    'localhost:3000',
    '*.nip.io:3000',
    '*.nip.io',
  ],
  serverExternalPackages: ['discord.js', '@discordjs/ws', 'zlib-sync', 'bufferutil', 'utf-8-validate'],
  turbopack: {},
  // Uploaded files come from users. Images still display in notes, but opening
  // one directly downloads it, and scripts inside an SVG cannot run.
  // Next.js decodes the path to find the file but not to match this rule, so
  // encoded forms have to match too: /%75ploads/a.svg and /x/..%2Fuploads/a.svg.
  async headers() {
    return [
      {
        source: '/:path(uploads/.*|[^/]*%.*|.*%(?:2F|5C).*)',
        headers: [
          { key: 'Content-Disposition', value: 'attachment' },
          { key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
  webpack: (config) => {
    config.resolve.fallback = { fs: false, path: false };
    return config;
  },
};

export default nextConfig;

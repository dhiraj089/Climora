/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/thane-live",
        destination: "/?tab=map",
        permanent: false,
      },
      {
        source: "/thane-live/:path*",
        destination: "/?tab=map",
        permanent: false,
      },
      {
        source: "/thane",
        destination: "/?tab=map",
        permanent: false,
      },
    ]
  },
}

export default nextConfig

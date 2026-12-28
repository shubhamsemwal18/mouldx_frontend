const assetBaseUrl = process.env.NEXT_PUBLIC_ASSET_BASE_URL;
const assetHost = (() => {
  if (!assetBaseUrl) return null;
  try {
    return new URL(assetBaseUrl).hostname;
  } catch {
    return null;
  }
})();

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [{ source: "/owner/onboarding/:path*", destination: "/onboarding/:path*", permanent: false }];
    // return [
    //   {
    //     // Keep the public pages and the assets they use accessible during the launch.
    //     source: "/((?!(?:coming-soon|privacy-policy|terms-and-conditions|data-deletion|favicon\\.ico|[^/]+\\.svg)/?$|(?:_next|images|videos)(?:/|$)).*)",
    //     destination: "/coming-soon",
    //     permanent: false,
    //   },
    // ];
  },
  images: {
    remotePatterns: [
      // Listing media served straight from the S3 bucket.
      { protocol: "https", hostname: "**.amazonaws.com" },
      // Explicit CDN host once ASSET_BASE_URL points at CloudFront.
      ...(assetHost ? [{ protocol: "https", hostname: assetHost }] : []),
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
};

export default nextConfig;

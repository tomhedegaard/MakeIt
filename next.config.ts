import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Wear It er en statisk side i public/wearit; /wearit skal ramme dens index.
  async rewrites() {
    return [{ source: "/wearit", destination: "/wearit/index.html" }];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);

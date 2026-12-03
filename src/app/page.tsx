import type { Viewport } from "next";
import LandingPage from "@/components/marketing/landing/LandingPage";

// The landing is always light (Glas with data-lys), whatever the phone says.
export const viewport: Viewport = {
  themeColor: "#CDCED3",
  colorScheme: "light",
};

export default function Home() {
  return <LandingPage />;
}

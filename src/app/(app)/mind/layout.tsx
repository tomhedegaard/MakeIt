import MindSubNav from "@/components/mind/MindSubNav";
import MindSafetyLine from "@/components/mind/MindSafetyLine";

import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
// A young account keeps the light chrome (glasViewport).
export const generateViewport = glasViewport;

export default function MindLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-domain="mind" className="contents">
      <MindSubNav />
      {children}
      <MindSafetyLine />
    </div>
  );
}

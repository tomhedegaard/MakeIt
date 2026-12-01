import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
// A young account keeps the light chrome (glasViewport).
export const generateViewport = glasViewport;

export default function CoachingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-domain="body" className="contents">
      {children}
    </div>
  );
}

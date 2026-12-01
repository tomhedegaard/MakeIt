import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): every HRV page is moved, so the browser chrome
// takes the surface colour in both modes for the whole section.
export const generateViewport = glasViewport;

export default function HrvLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-domain="heart" className="contents">
      {children}
    </div>
  );
}

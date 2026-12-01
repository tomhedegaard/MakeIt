import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

export default function ProgramLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-domain="body" className="contents">
      {children}
    </div>
  );
}

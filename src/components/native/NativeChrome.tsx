"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isNativeApp } from "@/lib/platform";
import { schemeFromDocument, statusBarPlugin, syncStatusBar, systemFromDocument } from "@/lib/native/status-bar";

/**
 * Reads the active theme straight from the DOM (not computed `color-scheme`,
 * which relies on `:has()` — absent in older Android WebViews) and syncs the
 * native status bar to match. Re-reads on mount, on every navigation, and via
 * a MutationObserver on <body> so a theme change without navigation (e.g. a
 * Nat-scoped sheet opening) is still picked up. Only calls the plugin when
 * the resolved scheme actually changed.
 */
export default function NativeChrome() {
  const pathname = usePathname();
  const lastScheme = useRef<string | null>(null);
  const pendingFrame = useRef<number | null>(null);

  useEffect(() => {
    if (!isNativeApp()) return;
    // A Glas surface follows the phone's light/dark setting (DESIGN.md).
    const phoneDark = window.matchMedia("(prefers-color-scheme: dark)");

    const sync = () => {
      pendingFrame.current = null;
      const scheme = schemeFromDocument(document, phoneDark.matches);
      const system = systemFromDocument(document);
      if (`${system}:${scheme}` === lastScheme.current) return;
      lastScheme.current = `${system}:${scheme}`;
      void syncStatusBar(statusBarPlugin(), scheme, system);
    };

    const scheduleSync = () => {
      if (pendingFrame.current !== null) return;
      pendingFrame.current = requestAnimationFrame(sync);
    };

    scheduleSync();

    const observer = new MutationObserver(scheduleSync);
    observer.observe(document.body, { childList: true, subtree: true });
    phoneDark.addEventListener("change", scheduleSync);

    return () => {
      observer.disconnect();
      phoneDark.removeEventListener("change", scheduleSync);
      if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    };
  }, [pathname]);

  return null;
}

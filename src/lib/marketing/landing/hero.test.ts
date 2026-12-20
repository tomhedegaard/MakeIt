import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERO_SEQUENCE, SIDE_LIFTERS } from "./hero";
import { frameUrl } from "./scroll-sequence";

const pub = (path: string) => new URL(`../../../../public${path}`, import.meta.url);

describe("hero sequence gate", () => {
  it("only points at frames that exist", () => {
    for (const seq of [HERO_SEQUENCE, ...SIDE_LIFTERS]) {
      expect(existsSync(pub(seq.poster.src))).toBe(true);
      for (let i = 0; i < seq.frameCount; i++) {
        expect(existsSync(pub(frameUrl(seq.base, i)))).toBe(true);
      }
    }
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const login = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
const da = JSON.parse(
  readFileSync(new URL("../../../messages/da/Login.json", import.meta.url), "utf8"),
) as {
  statusConnected: string;
  errors: { missing: string; need_invite: string };
  magic: { intro: string; inviteCodeLabel: string };
};
const en = JSON.parse(
  readFileSync(new URL("../../../messages/en/Login.json", import.meta.url), "utf8"),
) as {
  statusConnected: string;
  errors: { missing: string; need_invite: string };
  magic: { intro: string; inviteCodeLabel: string };
};

describe("login public status", () => {
  it("does not append env-derived Supabase project refs", () => {
    expect(login).not.toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(login).not.toMatch(/split\("\."\)\[0\]/);
  });

  it("keeps status copy as a short connected/demo label", () => {
    expect(da.statusConnected).toBe("Forbundet");
    expect(en.statusConnected).toBe("Connected");
    expect(da.statusConnected).not.toMatch(/·\s*$/);
    expect(en.statusConnected).not.toMatch(/·\s*$/);
  });
});

describe("login magic-link invite field", () => {
  it("asks every signup form for the 18-year confirmation (terms, Alder)", () => {
    const magic = login.slice(login.indexOf("async function MagicLinkForm"), login.indexOf("async function PasswordForm"));
    const password = login.slice(login.indexOf("async function PasswordForm"), login.indexOf("async function OAuthForm"));
    const oauth = login.slice(login.indexOf("async function OAuthForm"), login.indexOf("async function AdultCheckbox"));
    // Optional on magic link (existing members), enforced server-side for a new email.
    expect(magic).toContain("<AdultCheckbox required={false} />");
    expect(password).toContain("{isSignup ? <AdultCheckbox required /> : null}");
    // Optional on OAuth too: members sign in without a code; enforced when one is given.
    expect(oauth).toContain("<AdultCheckbox required={false} />");
    expect(login).toMatch(/type="checkbox" name="adult"/);
  });

  it("does not require an invite on the magic-link form", () => {
    const magicForm = login.slice(
      login.indexOf("async function MagicLinkForm"),
      login.indexOf("async function PasswordForm"),
    );
    expect(magicForm).toContain('name="code"');
    // The code input's own attributes, up to the end of its tag.
    expect(magicForm).not.toMatch(/name="code"[^>]*\brequired\b/);
    expect(magicForm).toContain('name="email"');
    expect(magicForm).toMatch(/name="email"[\s\S]*?\brequired\b/);
  });

  it("tells returning members they can skip the invite", () => {
    expect(da.magic.intro).toMatch(/ny/i);
    expect(en.magic.intro).toMatch(/new account/i);
    expect(da.errors.missing).toMatch(/^Email/i);
    expect(en.errors.missing).toMatch(/^Email/i);
    expect(da.errors.need_invite).toMatch(/invite/i);
    expect(en.errors.need_invite).toMatch(/invite/i);
    expect(da.errors.missing).not.toMatch(/kode kræves/i);
    expect(en.errors.missing).not.toMatch(/and code/i);
  });

  it("is Glas og Grafit: themed scope, chrome in the surface colour, no glow and no gradient", () => {
    expect(login).toContain('<ThemeScope theme="glas"');
    expect(login).toContain("export const viewport = GLAS_VIEWPORT;");
    expect(login).not.toMatch(/rgba\(245,\s*242,\s*236/);
    expect(login).not.toMatch(/gradient|--glow/);
  });
});

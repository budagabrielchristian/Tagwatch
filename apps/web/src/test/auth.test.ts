import { RegisterInput } from "@tagwatch/shared";
import { describe, expect, it } from "vitest";
import { initials } from "@/api/auth";
import { safeNext } from "@/routes/Auth";

describe("conturi", () => {
  it("se întoarce doar la căi din aplicație după conectare", () => {
    expect(safeNext("/p/demo-tv")).toBe("/p/demo-tv");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });

  it("face inițialele din primul și ultimul nume", () => {
    expect(initials("ana maria pop")).toBe("AP");
    expect(initials("Radu")).toBe("R");
    expect(initials("  ")).toBe("?");
  });

  it("cere 8 caractere, o literă mare, o cifră și un simbol", () => {
    const base = { name: "Ana", email: "ana@exemplu.example" };
    const ok = (password: string) => RegisterInput.safeParse({ ...base, password }).success;
    expect(ok("Ab1!")).toBe(false); // prea scurtă
    expect(ok("abcdefg1!")).toBe(false); // fără literă mare
    expect(ok("Abcdefgh!")).toBe(false); // fără cifră
    expect(ok("Abcdefg1")).toBe(false); // fără simbol
    expect(ok("Abcdefg1!")).toBe(true);
    expect(ok("Ștrudel9?")).toBe(true); // literele cu diacritice contează
  });
});

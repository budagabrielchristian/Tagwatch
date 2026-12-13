import { describe, expect, it } from "vitest";
import { sameSite } from "../src/app.ts";

describe("originea cererilor care modifică ceva", () => {
  it("local, localhost și 127.0.0.1 pe același port sunt același site", () => {
    expect(sameSite("http://127.0.0.1:5173", "http://localhost:5173")).toBe(true);
    expect(sameSite("http://[::1]:5173", "http://localhost:5173")).toBe(true);
    expect(sameSite("http://localhost:5173", "http://localhost:5173")).toBe(true);
  });

  it("alt port, alt protocol sau alt site rămân respinse", () => {
    expect(sameSite("http://127.0.0.1:4000", "http://localhost:5173")).toBe(false);
    expect(sameSite("https://localhost:5173", "http://localhost:5173")).toBe(false);
    expect(sameSite("https://site-strain.example", "https://tagwatch.example")).toBe(false);
    expect(sameSite("http://127.0.0.1", "https://tagwatch.example")).toBe(false);
    expect(sameSite("nu e o adresă", "http://localhost:5173")).toBe(false);
  });
});

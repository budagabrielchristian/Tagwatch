import { describe, expect, it } from "vitest";
import { flameSize, peopleText } from "./WatchersFlame";

describe("focul din Trending", () => {
  it("crește cu numărul de persoane, între 12 și 22 de pixeli", () => {
    expect(flameSize(1, 57)).toBe(12);
    expect(flameSize(57, 57)).toBe(22);
    expect(flameSize(4, 57)).toBeLessThan(flameSize(9, 57));
    expect(flameSize(3, 1)).toBe(12);
  });

  it("scrie numărul de persoane corect", () => {
    expect(peopleText(1)).toBe("1 persoană");
    expect(peopleText(3)).toBe("3 persoane");
    expect(peopleText(57)).toBe("57 de persoane");
    expect(peopleText(112)).toBe("112 persoane");
  });
});

describe("cel mai urmărit", () => {
  it("e primul din listă, doar dacă îl urmăresc măcar două persoane", async () => {
    const { isTop } = await import("./WatchersFlame");
    expect(isTop(0, 5)).toBe(true);
    expect(isTop(0, 1)).toBe(false);
    expect(isTop(1, 5)).toBe(false);
  });
});

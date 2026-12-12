import type { StoreOffer } from "@tagwatch/shared";
import { describe, expect, it } from "vitest";
import { cheaperElsewhere } from "./StoreOffers";

const offer = (o: Partial<StoreOffer>): StoreOffer => ({
  store: "forit",
  url: "https://www.forit.ro/telefon-bp1",
  priceBani: 300000,
  currency: "RON",
  inStock: true,
  lastCheckedAt: null,
  state: "ok",
  retryAt: null,
  tracked: false,
  ...o,
});

describe("mai ieftin în altă parte", () => {
  const used = offer({ store: "flip", priceBani: 200000, condition: "refurbished" });

  it("lângă un produs nou nu propune unul recondiționat", () => {
    const own = offer({ tracked: true, condition: "new" });
    expect(cheaperElsewhere([own, used])).toBeNull();
    const f64 = offer({ store: "f64", priceBani: 280000, condition: "new" });
    expect(cheaperElsewhere([own, used, f64])).toBe(f64);
  });

  it("lângă unul recondiționat contează orice e mai ieftin", () => {
    const own = offer({ tracked: true, condition: "refurbished" });
    expect(cheaperElsewhere([own, used])).toBe(used);
  });
});

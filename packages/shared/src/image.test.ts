import { describe, expect, it } from "vitest";
import { sizedImage } from "./image";

describe("sizedImage", () => {
  it("cere varianta mică acolo unde magazinul o oferă în link", () => {
    expect(sizedImage("https://mobexpert.ro/cdn/shop/products/a.jpg?v=1&width=1024", 600)).toBe(
      "https://mobexpert.ro/cdn/shop/products/a.jpg?v=1&width=600",
    );
    expect(sizedImage("https://media.elefant.ro/mnresize/1000/-/is/product-images/x/y_1.jpeg", 600)).toBe(
      "https://media.elefant.ro/mnresize/600/-/is/product-images/x/y_1.jpeg",
    );
    expect(sizedImage("https://fstudio.vtexassets.com/arquivos/ids/1043179/Toc.jpg?v=6", 600)).toBe(
      "https://fstudio.vtexassets.com/arquivos/ids/1043179-600-auto/Toc.jpg?v=6",
    );
    expect(sizedImage("https://fstudio.vtexassets.com/arquivos/ids/1043179-1200-1200/Toc.jpg", 600)).toBe(
      "https://fstudio.vtexassets.com/arquivos/ids/1043179-600-auto/Toc.jpg",
    );
  });

  it("lasă neschimbate celelalte poze și pe cele proprii", () => {
    expect(sizedImage("https://s1.forit.ro/images/products/2204226.webp", 600)).toBe("https://s1.forit.ro/images/products/2204226.webp");
    expect(sizedImage("/demo/casti-640.webp", 600)).toBe("/demo/casti-640.webp");
  });
});

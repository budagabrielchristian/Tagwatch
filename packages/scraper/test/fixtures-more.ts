/**
 * Pagini scurte scrise de mână pentru magazinele adăugate în decembrie 2026,
 * cu aceeași structură ca paginile reale. Numele și prețurile sunt inventate.
 */

const ld = (obj: unknown) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

export const CARREFOUR = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Telefon test 256 GB",
  sku: "42509322",
  offers: { "@type": "Offer", priceCurrency: "RON", price: 799.99, availability: "https://schema.org/InStock" },
})}</head><body>
<span id="product-price-555" data-price-amount="10" data-price-type="finalPrice"></span>
<span id="old-price-555" data-price-amount="1.00" data-price-type="oldPrice"></span>
<div class="product-info-main">
<span id="product-price-1302166" data-price-amount="799.99" data-price-type="finalPrice" class="price-wrapper" itemprop="price"></span>
<span class="old-price"><span id="old-price-1302166" data-price-amount="999.99" data-price-type="oldPrice" class="price-wrapper"></span></span>
</div></body></html>`;

/** Două variante (ml); JSON-LD are și un preț cu cod promoțional pentru varianta afișată. */
export const NOTINO = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Parfum Test",
  sku: "TEST_50",
  offers: [
    { "@type": "Offer", price: 739, priceCurrency: "RON", availability: "https://schema.org/InStock", url: "/marca/parfum-test/p-111/" },
    { "@type": "Offer", price: 314, priceCurrency: "RON", availability: "https://schema.org/OutOfStock", url: "/marca/parfum-test/p-222/" },
  ],
})}</head><body>
<span data-has-line-through="true" data-testid="originalPriceLineThroughWrapper"><span data-testid="pd-price-wrapper"><span content="549">549</span></span></span>
<div id="pd-price" data-testid="pd-price-wrapper"><span data-testid="pd-price" content="449">449</span></div>
<span>folosind codul promo</span>
</body></html>`;

export const NOTINO_NOT_STRUCK = NOTINO.replace('data-has-line-through="true"', 'data-has-line-through="false"');

export const ABOUTYOU = `<html><head>
<meta data-rh="true" content="Marca Sneaker &#x27;Test&#x27; pe Roz | ABOUT YOU" property="og:title"/>
${ld([
  {
    hasVariant: [
      { name: "Marca Sneaker 'Test' (roz, 36)", offers: { "@type": "Offer", price: 259.9, priceCurrency: "RON", availability: "https://schema.org/InStock", sku: 1 } },
      { name: "Marca Sneaker 'Test' (roz, 37)", offers: { "@type": "Offer", price: 199.9, priceCurrency: "RON", availability: "https://schema.org/OutOfStock", sku: 2 } },
      { name: "Marca Sneaker 'Test' (roz, 38)", offers: { "@type": "Offer", price: 247.92, priceCurrency: "RON", availability: "https://schema.org/InStock", sku: 3 } },
    ],
  },
])}</head><body><script>{"tracker":{"currencyCode":"RON","price":24792,"fullPrice":44790,"saleReduction":13800}}</script></body></html>`;

export const EPANTOFI = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "ProductGroup",
  name: "Cizme test negru",
  offers: { "@type": "Offer", price: 399.9, priceCurrency: "RON", url: "https://epantofi.ro/p/cizme-test-negru-5907964614111", availability: "https://schema.org/InStock" },
})}</head><body></body></html>`;

export const JYSK = `<html><head>${ld({
  "@context": "https://schema.org/",
  "@type": "ProductGroup",
  name: "TEST Prosoape",
  hasVariant: [
    { "@type": "Product", name: "Prosop TEST 30x50 bej", sku: "1", offers: { "@type": "Offer", url: "https://jysk.ro/baie/prosoape/prosop-test-30x50-bej", priceCurrency: "RON", price: "9.5" } },
    { "@type": "Product", name: "Prosop TEST 50x100 bej", sku: "2", offers: { "@type": "Offer", url: "https://jysk.ro/baie/prosoape/prosop-test-50x100-bej", priceCurrency: "RON", price: "18.5" } },
  ],
})}</head><body></body></html>`;

export const JYSK_CATEGORY = `<html><head>${ld({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Prosoape" })}</head></html>`;

const ELEFANT_ID = "7ab346e8-f0e0-4432-9a6c-23512697b198";

export const ELEFANT = `<html><body>
<div class="product-price js-vendor-price"><span class="current-price">169,99&nbsp;lei</span></div>
<button type="submit" name="addProduct" class="js-add-to-cart" data-testing-id="addToCartButton">Adaug&#259; &icirc;n coș</button>
<script>window.ish.GTMproductDetail.push( { "id": "${ELEFANT_ID}", "name": "Joc test &amp; prieteni", "price": "169.99", "brand": "Test" });</script>
</body></html>`;

export const ELEFANT_UNAVAILABLE = ELEFANT.replace(/<button[^>]*addToCartButton[^>]*>[^<]*<\/button>/, "")
  .replace("169,99&nbsp;lei", "")
  .replace('"169.99"', '"120.50"');

export const ELEFANT_URL = `https://www.elefant.ro/joc-test_${ELEFANT_ID}`;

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
    { "@type": "Offer", name: "Parfum Test 100 ml", price: 739, priceCurrency: "RON", availability: "https://schema.org/InStock", url: "/marca/parfum-test/p-111/" },
    { "@type": "Offer", name: "Parfum Test 50 ml", price: 314, priceCurrency: "RON", availability: "https://schema.org/OutOfStock", url: "/marca/parfum-test/p-222/" },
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
    hasVariant: [36, 37, 38].map((size, i) => ({
      "@type": "Product",
      name: `Marca Sneaker 'Test' (roz, ${size})`,
      size: String(size),
      color: "roz",
      offers: {
        "@type": "Offer",
        price: [259.9, 199.9, 247.92][i],
        priceCurrency: "RON",
        availability: `https://schema.org/${i === 1 ? "OutOfStock" : "InStock"}`,
        sku: 100 + i,
        url: `https://www.aboutyou.ro/p/marca/sneaker-test-32191359?vid=${100 + i}`,
      },
    })),
  },
])}</head><body><script>{"tracker":{"currencyCode":"RON","price":24792,"fullPrice":44790,"saleReduction":13800}}</script></body></html>`;

export const EPANTOFI = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "ProductGroup",
  name: "Cizme test negru",
  offers: { "@type": "Offer", price: 399.9, priceCurrency: "RON", url: "https://epantofi.ro/p/cizme-test-negru-5907964614111", availability: "https://schema.org/InStock" },
})}</head><body></body></html>`;

/** O pagină cu o ofertă pe mărime; linkul nu alege o mărime. */
export const EPANTOFI_SIZES = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "ProductGroup",
  name: "Cizme test negru",
  hasVariant: ["38", "39", "40"].map((size, i) => ({
    "@type": "Product",
    name: "Cizme test negru",
    size,
    offers: { "@type": "Offer", price: 399.9, priceCurrency: "RON", availability: `https://schema.org/${i === 1 ? "InStock" : "OutOfStock"}` },
  })),
})}</head><body></body></html>`;

export const JYSK = `<html><head>${ld({
  "@context": "https://schema.org/",
  "@type": "ProductGroup",
  name: "TEST Prosoape",
  hasVariant: [
    { "@type": "Product", name: "Prosop TEST 30x50 bej", size: "30x50", color: "bej", sku: "1", offers: { "@type": "Offer", url: "https://jysk.ro/baie/prosoape/prosop-test-30x50-bej", priceCurrency: "RON", price: "9.5" } },
    { "@type": "Product", name: "Prosop TEST 50x100 bej", size: "50x100", color: "bej", sku: "2", offers: { "@type": "Offer", url: "https://jysk.ro/baie/prosoape/prosop-test-50x100-bej", priceCurrency: "RON", price: "18.5" } },
  ],
})}</head><body></body></html>`;

export const JYSK_CATEGORY = `<html><head>${ld({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Prosoape" })}</head></html>`;

const ELEFANT_ID = "7ab346e8-f0e0-4432-9a6c-23512697b198";

export const ELEFANT = `<html><body>
<img src="https://media.elefant.ro/mnresize/1000/-/is/product-images/altele/1111/recomandare_1.jpeg">
<img src="https://media.elefant.ro/mnresize/1000/-/is/product-images/cartero/7ab346e8/f0e0/4432/9a6c/23512697b198/${ELEFANT_ID}_1.jpeg" class="product-image">
<div class="product-price js-vendor-price"><span class="current-price">169,99&nbsp;lei</span></div>
<button type="submit" name="addProduct" class="js-add-to-cart" data-testing-id="addToCartButton">Adaug&#259; &icirc;n coș</button>
<script>window.ish.GTMproductDetail.push( { "id": "${ELEFANT_ID}", "name": "Joc test &amp; prieteni", "price": "169.99", "brand": "Test" });</script>
</body></html>`;

export const ELEFANT_UNAVAILABLE = ELEFANT.replace(/<button[^>]*addToCartButton[^>]*>[^<]*<\/button>/, "")
  .replace("169,99&nbsp;lei", "")
  .replace('"169.99"', '"120.50"');

export const ELEFANT_URL = `https://www.elefant.ro/joc-test_${ELEFANT_ID}`;

/**
 * Ozone (Magento + Hyvä): prețul final în `initPrice<id>`, „PRP” (prețul recomandat) în blocul `old-price` al aceluiași id.
 * Înainte e un card al altui produs, cu alt preț, care nu trebuie confundat cu produsul paginii.
 */
export const OZONE = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "Product",
  "@id": "https://www.ozone.ro/product/laptop-test-16gb/#product",
  name: "Laptop Test 15.6 inch, 16GB",
  sku: "LT0001",
  offers: { "@type": "Offer", url: "https://www.ozone.ro/product/laptop-test-16gb/", price: "3709.99", priceCurrency: "RON", availability: "https://schema.org/InStock" },
})}</head><body>
<script>function initPrice111() { return { initialFinalPrice: 99.99 } }</script>
<div class="old-price -mb-0.5 flex"> <span id="product-price-111" class="price-wrapper"> <span class="price" x-html="hyva.formatPrice(149.99 + getCustomOptionPrice())"></span></span></div>
<script>function initPrice513407() { const regularPriceInclTaxKey = 'oldPrice'; return { initialFinalPrice: 3709.99, qty: 1 } }</script>
<div class="old-price -mb-0.5 flex"> <span id="product-price-513407" class="price-wrapper flex"> <span class="pcd-difference-price-label">PRP:</span> <span class="price" x-html="hyva.formatPrice(4134.99 + getCustomOptionPrice())"><span class="price">4.134,99 Lei</span></span></span></div>
</body></html>`;

export const OZONE_NO_PRP = OZONE.replace(/<div class="old-price[^]*?<\/div>\n<\/body>/, "</body>");

/** f64 (VTEX): `AggregateOffer` cu stocul în oferta interioară, `ListPrice`/`Price` în datele aplicației. */
export const F64 = `<html><head>${ld({
  "@context": "https://schema.org/",
  "@type": "Product",
  "@id": "https://www.f64.ro/obiectiv-test-105mm/p",
  name: "Obiectiv Test 105mm F2.8",
  sku: "00135711",
  offers: {
    "@type": "AggregateOffer",
    lowPrice: 2349.99,
    highPrice: 2349.99,
    priceCurrency: "RON",
    offers: [{ "@type": "Offer", price: 2349.99, priceCurrency: "RON", availability: "http://schema.org/InStock", sku: "00135711" }],
    offerCount: 1,
  },
})}</head><body>
<script>__STATE__ = {"Product:sp-1":{"ListPrice":129.99,"Price":99.99},"$Product:sp-2.items.0.sellers.0.commertialOffer":{"discountHighlights":[],"Price":2349.99,"ListPrice":2599.99,"Tax":0,"PriceWithoutDiscount":2599.99,"AvailableQuantity":4}}</script>
</body></html>`;

export const F64_OUT_NO_DISCOUNT = F64.replace("http://schema.org/InStock", "http://schema.org/OutOfStock").replace('"ListPrice":2599.99', '"ListPrice":2349.99');

/** Mobexpert (Shopify): JSON-LD cu ofertă pe variantă, `compare_at_price` în bani în datele produsului. */
export const MOBEXPERT = `<html><head>${ld({
  "@context": "https://schema.org",
  "@type": "Product",
  "@id": "https://mobexpert.ro/products/900100",
  name: "Canapea Test 3 locuri",
  sku: "900100",
  offers: [{ "@type": "Offer", availability: "https://schema.org/InStock", price: "2499.00", priceCurrency: "RON", url: "https://mobexpert.ro/products/900100?variant=7931729248316" }],
})}</head><body>
<script>var related = {"price":19900,"available":true,"compare_at_price":29900};</script>
<script>var meta = {"product":{"id":1,"price":249900,"price_min":249900,"available":true,"price_varies":false,"compare_at_price":319900,"compare_at_price_min":319900}};</script>
</body></html>`;

export const MOBEXPERT_ZERO = MOBEXPERT.replace('"2499.00"', '"0.00"');

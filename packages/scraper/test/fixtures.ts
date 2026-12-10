/**
 * Pagini scurte scrise de mână, cu aceeași structură ca paginile reale (decembrie 2026).
 * Nu salvăm HTML-ul magazinelor în repo.
 */

export const FORIT_DISCOUNTED = `<!doctype html><html><head>
<meta property="og:title" content="Aspirator test - ForIT">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Aspirator test 3200Pa","sku":"ASP-1","offers":{"@type":"Offer","priceCurrency":"RON","price":"1039.00","availability":"https://schema.org/InStock"}}</script>
</head><body>
<div class="p-price-row"><div class="p-price-old">9.999,00 lei</div><div class="p-price">5,00 lei</div></div>
<div class="pd-price-block"> <div class="pd-price-top"> <span class="was">1.260,80 lei</span> <span class="save">-18%</span> </div>
<div class="pd-price-now"> <span class="now"> 1.039,00 <span class="cur">lei</span> </span> </div> </div>
</body></html>`;

export const FORIT_PLAIN = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Stick USB 16GB &amp; capac","offers":{"@type":"Offer","priceCurrency":"RON","price":"27.61","availability":"https://schema.org/OutOfStock"}}</script>
</head><body><div class="pd-price-block"> <div class="pd-price-now"> <span class="now"> 27,61 <span class="cur">lei</span></span></div></div></body></html>`;

/** itGalaxy pune tab-uri brute în JSON-LD și are prețuri tăiate și în recomandări. */
export const ITGALAXY_DISCOUNTED = `<html><head>
<script type="application/ld+json">{ "@context": "https://schema.org", "@type": "Product", "name": "Litiera test\tV5", "sku": "869434",
  "offers": { "@type": "Offer", "price": 969.99, "priceCurrency": "RON" , "availability": "http://schema.org/InStock" } }</script>
</head><body>
<span class="old-price text-decoration-line-through">46,99 lei</span><span id="price-762051">39,99 lei</span>
<form action="/adaugaincos-0?is_ajax=1" id="add_main_product_869434" method="post">
 <div class="price-box row"> <p class="old_price m-0"> <del>1.195,99 lei</del> </p>
 <div class="price-value" tabindex="0" aria-label="Pret 969.99 lei"> 969<sup>,99</sup> lei</div></div>
</form>
</body></html>`;

export const ITGALAXY_PLAIN = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"x"},{"@type":"Product","name":"Laptop test 16 inch","offers":[{"@type":"Offer","price":4987.99,"priceCurrency":"RON","availability":"http://schema.org/InStock"}]}]}</script>
</head><body><span class="old-price">1.095,99 lei</span>
<form id="add_main_product_1017270"><div class="price-box row"><div class="price-value">4.987<sup>,99</sup></div></div></form></body></html>`;

export const NO_PRICE = `<html><head><title>Produs</title></head><body>Fără date structurate</body></html>`;

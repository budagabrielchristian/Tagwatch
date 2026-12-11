/**
 * Adresa pozei la lățimea cerută, acolo unde serverul magazinului o poate micșora din link. Pozele vin direct de la
 * magazin, deci varianta mică se încarcă mai repede (f64: 65 KB → 10 KB). Celelalte adrese rămân neschimbate.
 */
export function sizedImage(url: string, width: number): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  // Shopify (Mobexpert): `?width=`.
  if (u.pathname.includes("/cdn/shop/") || u.hostname === "cdn.shopify.com") {
    u.searchParams.set("width", String(width));
    return u.href;
  }
  // Elefant: `/mnresize/<lățime>/<înălțime>/`.
  if (u.hostname === "media.elefant.ro" && /^\/mnresize\/\d+\/[^/]+\//.test(u.pathname)) {
    u.pathname = u.pathname.replace(/^\/mnresize\/\d+\/[^/]+\//, `/mnresize/${width}/-/`);
    return u.href;
  }
  // Bonami: `…-1000x1000.jpeg` (serverul dă mărimea cea mai apropiată).
  if (/(^|\.)bonami\.ro$/.test(u.hostname) && /-\d+x\d+\.(jpe?g|png|webp)$/i.test(u.pathname)) {
    u.pathname = u.pathname.replace(/-\d+x\d+\.(jpe?g|png|webp)$/i, `-${width}x${width}.$1`);
    return u.href;
  }
  // VTEX (f64): `/arquivos/ids/<id>-<lățime>-auto/`.
  if (u.hostname.endsWith(".vtexassets.com") && /\/arquivos\/ids\/\d+/.test(u.pathname)) {
    u.pathname = u.pathname.replace(/\/arquivos\/ids\/(\d+)(?:-\d+-\w+)?\//, `/arquivos/ids/$1-${width}-auto/`);
    return u.href;
  }
  return url;
}

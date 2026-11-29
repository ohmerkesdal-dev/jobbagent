// Bedriftsprofil fra nettadresse: Innblikk kler seg i bedriftens egne farger, logo og skrift,
// slik at portalen oppleves som bedriftens eget verktøy. Brukes bare med bedriftens samtykke.
export type Profil = {
  url: string;
  navn: string | null;
  logo: string | null;
  ikon: string | null;
  primar: string | null; // hex, f.eks. #c8102e
  tekstPaaPrimar: "#ffffff" | "#111111" | null;
  farger: string[]; // de mest brukte fargene med metning, mest brukt først
  font: string | null;
  kilder: string[]; // hvor hvert valg kom fra, så en person kan sjekke det
};

const attr = (tag: string, navn: string) => {
  const m = tag.match(new RegExp(`\\s${navn}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "").trim() : null;
};
const tagger = (html: string, navn: string) => html.match(new RegExp(`<${navn}\\b[^>]*>`, "gi")) ?? [];

function abs(href: string | null, base: string): string | null {
  if (!href || href.startsWith("data:") && href.length > 4000) return null;
  try { return new URL(href, base).toString(); } catch { return null; }
}

function meta(html: string, nokkel: string): string | null {
  for (const t of tagger(html, "meta")) {
    const n = (attr(t, "property") ?? attr(t, "name") ?? "").toLowerCase();
    if (n === nokkel) return attr(t, "content");
  }
  return null;
}

export function normHex(c: string): string | null {
  const s = c.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return "#" + m[1].split("").map((x) => x + x).join("");
  m = s.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/);
  if (m) return "#" + m[1];
  m = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  if (m) return "#" + [m[1], m[2], m[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, "0")).join("");
  return null;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
function metning(hex: string) {
  const [r, g, b] = rgb(hex); const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  return { s: mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), l };
}
export function luminans(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const kontrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Hvit eller nesten svart tekst, det som gir best kontrast mot fargen. */
export function tekstFarge(hex: string): "#ffffff" | "#111111" {
  const l = luminans(hex);
  return kontrast(l, 1) >= kontrast(l, luminans("#111111")) ? "#ffffff" : "#111111";
}
const merkevarefarge = (hex: string) => { const { s, l } = metning(hex); return s >= 0.25 && l > 0.12 && l < 0.88; };

function rangerFarger(css: string): string[] {
  const telling = new Map<string, number>();
  for (const m of css.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)) {
    const h = normHex(m[0]);
    if (h && merkevarefarge(h)) telling.set(h, (telling.get(h) ?? 0) + 1);
  }
  return [...telling.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
}

const GENERISKE = new Set(["inherit", "initial", "sans-serif", "serif", "monospace", "system-ui", "-apple-system", "blinkmacsystemfont", "arial", "helvetica", "segoe ui", "roboto", "var"]);
function finnFont(html: string, css: string): { font: string | null; kilde: string | null } {
  for (const t of tagger(html, "link")) {
    const href = attr(t, "href") ?? "";
    const m = href.match(/fonts\.googleapis\.com\/css2?\?family=([^&:;]+)/i);
    if (m) return { font: decodeURIComponent(m[1]).replace(/\+/g, " "), kilde: "Google Fonts-lenke" };
  }
  const telling = new Map<string, number>();
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const forste = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (forste && !GENERISKE.has(forste.toLowerCase()) && !forste.startsWith("var(")) telling.set(forste, (telling.get(forste) ?? 0) + 1);
  }
  const best = [...telling.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? { font: best[0], kilde: "mest brukte font-family i CSS" } : { font: null, kilde: null };
}

function finnNavn(html: string): { navn: string | null; kilde: string | null } {
  const og = meta(html, "og:site_name") ?? meta(html, "application-name");
  if (og) return { navn: og, kilde: "og:site_name" };
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim();
  if (!t) return { navn: null, kilde: null };
  const deler = t.split(/\s[|–—-]\s/).map((s) => s.trim()).filter(Boolean);
  // Sidenavnet står oftest sist ("Om oss | Bedrift"); er bare én del, brukes den.
  return { navn: deler.length > 1 ? deler[deler.length - 1] : deler[0], kilde: "<title>" };
}

function finnLogo(html: string, base: string): { logo: string | null; kilde: string | null } {
  for (const t of tagger(html, "img")) {
    const hint = [attr(t, "class"), attr(t, "id"), attr(t, "alt"), attr(t, "src")].join(" ").toLowerCase();
    if (/logo/.test(hint)) {
      const src = abs(attr(t, "src") ?? attr(t, "data-src"), base);
      if (src) return { logo: src, kilde: "<img> merket logo" };
    }
  }
  const og = abs(meta(html, "og:logo") ?? null, base);
  if (og) return { logo: og, kilde: "og:logo" };
  return { logo: null, kilde: null };
}

function finnIkon(html: string, base: string): string | null {
  const lenker = tagger(html, "link").map((t) => ({ rel: (attr(t, "rel") ?? "").toLowerCase(), href: attr(t, "href") }));
  const pri = ["apple-touch-icon", "icon", "shortcut icon"];
  for (const p of pri) {
    const l = lenker.find((x) => x.rel === p || x.rel.split(/\s+/).includes(p));
    if (l?.href) return abs(l.href, base);
  }
  return abs("/favicon.ico", base);
}

/** Leser profilen fra HTML (og eventuelt CSS som allerede er hentet). Ren funksjon, ingen nettverk. */
export function lesProfil(html: string, url: string, eksternCss = ""): Profil {
  const kilder: string[] = [];
  const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n")
    + "\n" + [...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join(";");
  const css = inlineCss + "\n" + eksternCss;

  const { navn, kilde: nk } = finnNavn(html); if (nk) kilder.push(`Navn: ${nk}`);
  const { logo, kilde: lk } = finnLogo(html, url); if (lk) kilder.push(`Logo: ${lk}`);
  const ikon = finnIkon(html, url);

  let primar: string | null = null;
  const tema = meta(html, "theme-color") ?? meta(html, "msapplication-tilecolor");
  const temaHex = tema ? normHex(tema) : null;
  if (temaHex && merkevarefarge(temaHex)) { primar = temaHex; kilder.push("Hovedfarge: theme-color"); }
  if (!primar) {
    const v = css.match(/--(?:[\w-]*?)(?:brand|primary|primar|accent|main)[\w-]*\s*:\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\))/i);
    const h = v ? normHex(v[1]) : null;
    if (h && merkevarefarge(h)) { primar = h; kilder.push("Hovedfarge: CSS-variabel"); }
  }
  const farger = rangerFarger(css);
  if (!primar && farger[0]) { primar = farger[0]; kilder.push("Hovedfarge: mest brukte farge i CSS"); }
  const { font, kilde: fk } = finnFont(html, css); if (fk) kilder.push(`Skrift: ${fk}`);

  return {
    url, navn, logo, ikon, primar,
    tekstPaaPrimar: primar ? tekstFarge(primar) : null,
    farger: [...new Set([primar, ...farger].filter((x): x is string => !!x))].slice(0, 6),
    font, kilder,
  };
}

/** Avviser adresser som peker inn i eget nett (beskyttelse mot SSRF). */
export function tillattUrl(raa: string): URL | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raa) ? raa : `https://${raa}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return null;
  if (/^[0-9.]+$/.test(h) || h.includes(":")) return null; // ingen rå IP-adresser
  return u;
}

async function hentTekst(url: string, maks: number): Promise<string> {
  const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { "user-agent": "InnblikkProfil/0.1", accept: "text/html,text/css,*/*" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const tekst = await r.text();
  return tekst.slice(0, maks);
}

/** Henter siden og inntil tre stilark fra samme domene, og leser profilen. */
export async function hentProfil(raa: string): Promise<Profil> {
  const u = tillattUrl(raa);
  if (!u) throw new Error("Ugyldig nettadresse.");
  const html = await hentTekst(u.toString(), 1_500_000);
  const ark = tagger(html, "link")
    .filter((t) => /stylesheet/i.test(attr(t, "rel") ?? ""))
    .map((t) => abs(attr(t, "href"), u.toString()))
    .filter((x): x is string => !!x && new URL(x).hostname.endsWith(u.hostname.replace(/^www\./, "")))
    .slice(0, 3);
  const css = (await Promise.all(ark.map((a) => hentTekst(a, 800_000).catch(() => "")))).join("\n");
  return lesProfil(html, u.toString(), css);
}

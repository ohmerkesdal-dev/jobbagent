// Tallsjekk: kontrollerer at hvert beløp og hver prosent i en tekst kan regnes ut fra kildedataene.
// Deterministisk kode, ikke KI. Ren modul, testbar med `node --test`.
import type { Sammenligning } from "./types";

export type Faktum = { navn: string; verdi: number; type: "belop" | "prosent" };

export type FunnetTall = { raa: string; verdi: number; type: "belop" | "prosent"; toleranse: number };

export type Tallsjekk = {
  ok: boolean;
  kontrollert: number;
  avvik: { raa: string; verdi: number; naermeste: Faktum | null }[];
};

function endring(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return ((a - b) / Math.abs(b)) * 100;
}

function andel(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return (a / b) * 100;
}

/** Bygger listen over tall som det er lov å nevne: beløpene selv, endringer fra i fjor og marginer. */
export function byggFakta(s: Sammenligning): Faktum[] {
  const f: Faktum[] = [];
  const n = s.naa;
  const p = s.ifjor;
  const belop: [string, number | null | undefined, number | null | undefined][] = [
    ["driftsinntekter", n.driftsinntekter, p?.driftsinntekter],
    ["varekostnad", n.varekostnad, p?.varekostnad],
    ["lønnskostnad", n.lonnskostnad, p?.lonnskostnad],
    ["andre driftskostnader", n.andreDriftskostnader, p?.andreDriftskostnader],
    ["driftsresultat", n.driftsresultat, p?.driftsresultat],
    ["årsresultat", n.aarsresultat, p?.aarsresultat],
    ["sum eiendeler", n.sumEiendeler, p?.sumEiendeler],
    ["sum egenkapital", n.sumEgenkapital, p?.sumEgenkapital],
    ["sum gjeld", n.sumGjeld, p?.sumGjeld],
  ];
  for (const [navn, naa, ifjor] of belop) {
    if (naa != null) f.push({ navn, verdi: naa, type: "belop" });
    if (ifjor != null) f.push({ navn: `${navn} i fjor`, verdi: ifjor, type: "belop" });
    if (naa != null && ifjor != null) f.push({ navn: `endring i ${navn}`, verdi: naa - ifjor, type: "belop" });
    const e = endring(naa, ifjor);
    if (e !== null) f.push({ navn: `endring i ${navn} i prosent`, verdi: e, type: "prosent" });
  }
  const marg: [string, number | null | undefined][] = [
    ["driftsmargin", andel(n.driftsresultat, n.driftsinntekter)],
    ["resultatmargin", andel(n.aarsresultat, n.driftsinntekter)],
    ["lønnsandel", andel(n.lonnskostnad, n.driftsinntekter)],
    ["vareandel", andel(n.varekostnad, n.driftsinntekter)],
    ["egenkapitalandel", andel(n.sumEgenkapital ?? null, n.sumEiendeler ?? null)],
    ["driftsmargin i fjor", andel(p?.driftsresultat, p?.driftsinntekter)],
  ];
  for (const [navn, v] of marg) if (v != null) f.push({ navn, verdi: v, type: "prosent" });
  const mn = andel(n.driftsresultat, n.driftsinntekter);
  const mp = andel(p?.driftsresultat, p?.driftsinntekter);
  if (mn != null && mp != null) f.push({ navn: "endring i driftsmargin (prosentpoeng)", verdi: mn - mp, type: "prosent" });
  return f;
}

const MULT: Record<string, number> = {
  mrd: 1e9, milliard: 1e9, milliarder: 1e9,
  mill: 1e6, million: 1e6, millioner: 1e6, mnok: 1e6,
  tusen: 1e3, k: 1e3,
};

function desimaler(tall: string): number {
  const i = tall.search(/[,.]\d+$/);
  return i === -1 ? 0 : tall.length - i - 1;
}

/** Finner beløp og prosenter i norsk tekst. Årstall, datoer og ukenummer uten enhet ignoreres. */
export function finnTall(tekst: string): FunnetTall[] {
  const ut: FunnetTall[] = [];
  const t = tekst.replace(/[  ]/g, " ");
  const tallRe = "(-|−|minus\\s+)?(\\d{1,3}(?:[ .]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)";
  const prosentRe = new RegExp(`${tallRe}\\s*(%|prosent(?:poeng)?\\b)`, "gi");
  const belopRe = new RegExp(
    `(?:(?:kr\\.?|NOK)\\s*)?${tallRe}\\s*(mrd\\.?|milliard(?:er)?|mill\\.?|million(?:er)?|MNOK|tusen)?\\s*(kr\\b\\.?|kroner\\b|NOK\\b)`,
    "gi",
  );
  const belopForanRe = new RegExp(`(?:kr\\.?|NOK)\\s+${tallRe}\\s*(mrd\\.?|milliard(?:er)?|mill\\.?|million(?:er)?|tusen)?`, "gi");
  const brukt: [number, number][] = [];
  const overlapp = (a: number, b: number) => brukt.some(([x, y]) => a < y && b > x);

  for (const m of t.matchAll(prosentRe)) {
    const tall = m[2].replace(/ /g, "");
    const v = Number(tall.replace(/\./g, "").replace(",", "."));
    const d = desimaler(tall);
    ut.push({ raa: m[0].trim(), verdi: m[1] ? -v : v, type: "prosent", toleranse: d === 0 ? 0.5 : 0.5 * 10 ** -d });
    brukt.push([m.index!, m.index! + m[0].length]);
  }
  for (const re of [belopRe, belopForanRe]) {
    for (const m of t.matchAll(re)) {
      const start = m.index!;
      const slutt = start + m[0].length;
      if (overlapp(start, slutt)) continue;
      const tallRaa = m[2];
      const enhet = (m[3] ?? "").toLowerCase().replace(/\.$/, "");
      const mult = MULT[enhet] ?? 1;
      const grupper = /[ .]\d{3}(?!\d)/.test(tallRaa) && !/,\d+$/.test(tallRaa) ? tallRaa.replace(/[ .]/g, "") : tallRaa.replace(/ /g, "").replace(/\.(?=\d{3}\b)/g, "");
      const v = Number(grupper.replace(",", ".")) * mult;
      const d = desimaler(tallRaa.replace(/ /g, ""));
      // Toleranse: halvparten av siste oppgitte siffer. «341 000» runder til nærmeste tusen.
      let tol: number;
      if (mult > 1) tol = 0.5 * mult * 10 ** -d;
      else if (d > 0) tol = 0.5 * 10 ** -d;
      else {
        const nuller = /0+$/.exec(grupper)?.[0].length ?? 0;
        tol = nuller > 0 ? 0.5 * 10 ** nuller : 0.5;
      }
      ut.push({ raa: m[0].trim(), verdi: m[1] ? -v : v, type: "belop", toleranse: tol });
      brukt.push([start, slutt]);
    }
  }
  return ut;
}

/** Sjekker at alle tall i teksten stemmer med et faktum innenfor avrundingen som er brukt. */
export function sjekkTekst(tekst: string, fakta: Faktum[]): Tallsjekk {
  const funnet = finnTall(tekst);
  const avvik: Tallsjekk["avvik"] = [];
  for (const t of funnet) {
    const kandidater = fakta.filter((f) => f.type === t.type);
    let best: Faktum | null = null;
    let bestDiff = Infinity;
    for (const f of kandidater) {
      // Tillat at teksten omtaler en nedgang som et positivt tall («ned 5 %»).
      const diff = Math.min(Math.abs(f.verdi - t.verdi), Math.abs(Math.abs(f.verdi) - Math.abs(t.verdi)));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = f;
      }
    }
    if (!best || bestDiff > t.toleranse + 1e-9) avvik.push({ raa: t.raa, verdi: t.verdi, naermeste: best });
  }
  return { ok: avvik.length === 0, kontrollert: funnet.length, avvik };
}

// Gruppering av kontoer etter Norsk Standard kontoplan (NS 4102) og innlesing av saldobalanse.
// Ren modul uten avhengigheter, slik at den kan testes med `node --test`.
import type { Nokkeltall, Periode } from "./types";

export type KontoSaldo = { konto: string; navn?: string; belop: number };

export type Grupper = {
  driftsinntekter: number;
  varekostnad: number;
  lonnskostnad: number;
  andreDriftskostnader: number;
  finans: number;
  skattOgDisponering: number;
};

function klasse(konto: string): number | null {
  const m = /^(\d)\d{3}/.exec(konto.trim());
  return m ? Number(m[1]) : null;
}

/**
 * Summerer resultatkontoer (klasse 3–8) etter NS 4102.
 * I norske regnskap har inntektskontoer normalt kreditsaldo (negativt fortegn).
 * Hvis summen av klasse 3 er negativ, snus fortegnet slik at inntekter og kostnader blir positive tall.
 */
export function grupperSaldoer(saldoer: KontoSaldo[]): Grupper {
  const sum: Record<number, number> = {};
  const finans: number[] = [];
  const skatt: number[] = [];
  for (const s of saldoer) {
    const k = klasse(s.konto);
    if (k === null || k < 3 || k > 8) continue;
    if (k === 8) {
      const to = Number(s.konto.slice(0, 2));
      (to <= 81 ? finans : skatt).push(s.belop);
      continue;
    }
    sum[k] = (sum[k] ?? 0) + s.belop;
  }
  const s3 = sum[3] ?? 0;
  const fortegn = s3 < 0 ? -1 : 1; // kredit-negativ konvensjon -> snu inntekter
  const kost = (v: number | undefined) => (fortegn === -1 ? v ?? 0 : Math.abs(v ?? 0));
  return {
    driftsinntekter: s3 * fortegn,
    varekostnad: kost(sum[4]),
    lonnskostnad: kost(sum[5]),
    andreDriftskostnader: kost(sum[6]) + kost(sum[7]),
    finans: -finans.reduce((a, b) => a + b, 0) * (fortegn === -1 ? 1 : -1),
    skattOgDisponering: skatt.reduce((a, b) => a + b, 0),
  };
}

export function nokkeltallFraSaldoer(saldoer: KontoSaldo[], periode: Periode): Nokkeltall {
  const g = grupperSaldoer(saldoer);
  const drift = g.driftsinntekter - g.varekostnad - g.lonnskostnad - g.andreDriftskostnader;
  return {
    periode,
    driftsinntekter: rund(g.driftsinntekter),
    varekostnad: rund(g.varekostnad),
    lonnskostnad: rund(g.lonnskostnad),
    andreDriftskostnader: rund(g.andreDriftskostnader),
    driftsresultat: rund(drift),
    aarsresultat: null,
  };
}

function rund(n: number): number {
  return Math.round(n);
}

/** Tolker norske tall som «1 234 567,89», «-1.234,50», «(1 200)» og «1234.5». */
export function tolkTall(raa: string): number | null {
  let t = raa.trim().replace(/[   ]/g, "");
  if (!t) return null;
  let negativ = false;
  if (/^\(.*\)$/.test(t)) {
    negativ = true;
    t = t.slice(1, -1);
  }
  if (t.startsWith("-") || t.startsWith("−")) {
    negativ = true;
    t = t.slice(1);
  }
  if (t.endsWith("-")) {
    negativ = true;
    t = t.slice(0, -1);
  }
  if (t.includes(",") && t.includes(".")) {
    // Den siste av dem er desimalskilletegnet.
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (t.includes(",")) {
    t = t.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return negativ ? -n : n;
}

/**
 * Leser en saldobalanse eksportert som CSV eller tekst fra regnskapssystemet.
 * Forventer kolonnene konto, (navn), saldo. Skilletegn kan være semikolon, tabulator eller komma.
 * Linjer der første kolonne ikke er et firesifret kontonummer hoppes over (overskrifter, summer).
 */
export function lesSaldobalanse(tekst: string): KontoSaldo[] {
  const ut: KontoSaldo[] = [];
  for (const linje of tekst.split(/\r?\n/)) {
    if (!linje.trim()) continue;
    const skille = linje.includes(";") ? ";" : linje.includes("\t") ? "\t" : ",";
    const kolonner = linje.split(skille).map((c) => c.trim().replace(/^"|"$/g, ""));
    const kontoMatch = /^(\d{4})\b/.exec(kolonner[0] ?? "");
    if (!kontoMatch) continue;
    // Bruk siste kolonne som kan tolkes som tall.
    let belop: number | null = null;
    for (let i = kolonner.length - 1; i >= 1; i--) {
      belop = tolkTall(kolonner[i]);
      if (belop !== null) break;
    }
    if (belop === null) continue;
    const navn = kolonner.length > 2 ? kolonner[1] : kolonner[0].slice(4).trim() || undefined;
    ut.push({ konto: kontoMatch[1], navn, belop });
  }
  return ut;
}

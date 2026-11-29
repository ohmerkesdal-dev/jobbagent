// Klient for Brønnøysundregistrenes åpne API-er (Enhetsregisteret og Regnskapsregisteret).
// Parsefunksjonene er rene og testbare. Henting krever at data.brreg.no er tillatt i nettverket.
//
// Endepunkter (åpne, uten nøkkel):
//   https://data.brreg.no/enhetsregisteret/api/enheter/{orgnr}
//   https://data.brreg.no/enhetsregisteret/api/enheter/{orgnr}/roller
//   https://data.brreg.no/regnskapsregisteret/regnskap/{orgnr}[?år=YYYY&regnskapstype=SELSKAP|KONSERN]
//   (OpenAPI: /regnskapsregisteret/regnskap/v3/api-docs)
// Feltnavnene i Regnskapsregisteret leses defensivt (søk i hele svaret), fordi strukturen er nøstet
// og kan variere mellom selskap og konsern. Verifiser mot OpenAPI-spesifikasjonen ved første live-test.
import type { Enhet, Nokkeltall } from "./types";

const BASE = "https://data.brreg.no";

export function gyldigOrgnr(orgnr: string): boolean {
  const s = orgnr.replace(/\s/g, "");
  if (!/^\d{9}$/.test(s)) return false;
  const vekter = [3, 2, 7, 6, 5, 4, 3, 2];
  const sum = vekter.reduce((a, v, i) => a + v * Number(s[i]), 0);
  const rest = 11 - (sum % 11);
  const kontroll = rest === 11 ? 0 : rest;
  return kontroll !== 10 && kontroll === Number(s[8]);
}

type Json = Record<string, unknown>;

function obj(v: unknown): Json | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

function personNavn(person: unknown): string | null {
  const p = obj(person);
  const navn = obj(p?.navn);
  if (!navn) return null;
  return [navn.fornavn, navn.mellomnavn, navn.etternavn].filter((x) => typeof x === "string" && x).join(" ") || null;
}

/** Finner navnet på personen med en gitt rollekode (for eksempel DAGL eller LEDE) i roller-svaret. */
export function finnRolle(roller: unknown, kode: string): string | null {
  const grupper = obj(roller)?.rollegrupper;
  if (!Array.isArray(grupper)) return null;
  for (const g of grupper) {
    const liste = obj(g)?.roller;
    if (!Array.isArray(liste)) continue;
    for (const r of liste) {
      const ro = obj(r);
      if (obj(ro?.type)?.kode === kode && !ro?.fratraadt) {
        const enhetNavn = obj(ro?.enhet)?.navn;
        const navn = personNavn(ro?.person) ?? (Array.isArray(enhetNavn) ? enhetNavn.join(" ") : str(enhetNavn));
        if (navn) return navn;
      }
    }
  }
  return null;
}

export function parseEnhet(json: unknown, roller?: unknown): Enhet {
  const e = obj(json) ?? {};
  const nk = obj(e.naeringskode1);
  const adr = obj(e.forretningsadresse) ?? obj(e.postadresse);
  const ansatte = typeof e.antallAnsatte === "number" ? e.antallAnsatte : null;
  return {
    orgnr: String(e.organisasjonsnummer ?? ""),
    navn: str(e.navn) ?? "Ukjent",
    organisasjonsform: str(obj(e.organisasjonsform)?.kode),
    naeringskode: nk && str(nk.kode) ? { kode: String(nk.kode), beskrivelse: str(nk.beskrivelse) ?? "" } : null,
    antallAnsatte: e.harRegistrertAntallAnsatte === false ? null : ansatte,
    kommune: str(adr?.kommune),
    stiftelsesdato: str(e.stiftelsesdato),
    konkurs: e.konkurs === true,
    underAvvikling: e.underAvvikling === true || e.underTvangsavviklingEllerTvangsopplosning === true,
    dagligLeder: roller ? finnRolle(roller, "DAGL") : null,
    styreleder: roller ? finnRolle(roller, "LEDE") : null,
  };
}

/** Søker rekursivt etter første numeriske verdi for en av nøklene. */
export function finnTallFelt(v: unknown, nokler: string[]): number | null {
  const ønsket = new Set(nokler.map((k) => k.toLowerCase()));
  const kø: unknown[] = [v];
  while (kø.length) {
    const x = kø.shift();
    if (Array.isArray(x)) {
      kø.push(...x);
      continue;
    }
    const o = obj(x);
    if (!o) continue;
    for (const [k, val] of Object.entries(o)) {
      if (ønsket.has(k.toLowerCase()) && typeof val === "number") return val;
    }
    for (const val of Object.values(o)) if (val && typeof val === "object") kø.push(val);
  }
  return null;
}

function periodeSlutt(r: Json): string {
  return str(obj(r.regnskapsperiode)?.tilDato) ?? "";
}

/**
 * Velger selskapsregnskapet (ikke konsern) hvis svaret inneholder flere, og returnerer nøkkeltall.
 * Regnskapsregisteret returnerer de siste årene (typisk tre) for både SELSKAP og KONSERN i én liste,
 * eldste først. Uten `aar` velges nyeste periode; med `aar` velges perioden som slutter det året.
 * Det åpne API-et har bare loennskostnad og sumDriftskostnad under driftskostnad; varekostnad og
 * annen driftskostnad finnes ikke der og blir derfor null (de må komme fra saldobalansen).
 */
export function parseArsregnskap(json: unknown, aar?: number): Nokkeltall | null {
  const liste = Array.isArray(json) ? json : [json];
  let kandidater = liste.map(obj).filter((x): x is Json => !!x);
  if (aar != null) kandidater = kandidater.filter((r) => periodeSlutt(r).startsWith(String(aar)));
  if (!kandidater.length) return null;
  const type = (r: Json) => String(r.regnskapstype ?? "").toUpperCase();
  const selskap = kandidater.filter((r) => type(r) === "SELSKAP");
  const ikkeKonsern = kandidater.filter((r) => !type(r).includes("KONSERN"));
  const utvalg = selskap.length ? selskap : ikkeKonsern.length ? ikkeKonsern : kandidater;
  const valgt = utvalg.reduce((a, b) => (periodeSlutt(b) > periodeSlutt(a) ? b : a));
  const periode = obj(valgt.regnskapsperiode);
  const fra = str(periode?.fraDato);
  const til = str(periode?.tilDato);
  const inntekter = finnTallFelt(valgt, ["sumDriftsinntekter", "driftsinntekter"]);
  if (inntekter == null && finnTallFelt(valgt, ["aarsresultat"]) == null) return null;
  return {
    periode: { fra: fra ?? "", til: til ?? "" },
    driftsinntekter: inntekter,
    varekostnad: finnTallFelt(valgt, ["varekostnad"]),
    lonnskostnad: finnTallFelt(valgt, ["loennskostnad", "lonnskostnad"]),
    andreDriftskostnader: finnTallFelt(valgt, ["annenDriftskostnad", "andreDriftskostnader"]),
    driftsresultat: finnTallFelt(valgt, ["driftsresultat"]),
    aarsresultat: finnTallFelt(valgt, ["aarsresultat", "arsresultat"]),
    sumEiendeler: finnTallFelt(valgt, ["sumEiendeler"]),
    sumEgenkapital: finnTallFelt(valgt, ["sumEgenkapital"]),
    sumGjeld: finnTallFelt(valgt, ["sumGjeld"]),
  };
}

async function hentJson(url: string): Promise<unknown> {
  const svar = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (svar.status === 404) return null;
  if (!svar.ok) throw new Error(`Brønnøysund svarte ${svar.status} for ${url}`);
  return svar.json();
}

export async function hentEnhet(orgnr: string): Promise<Enhet | null> {
  const nr = orgnr.replace(/\s/g, "");
  const [enhet, roller] = await Promise.all([
    hentJson(`${BASE}/enhetsregisteret/api/enheter/${nr}`),
    hentJson(`${BASE}/enhetsregisteret/api/enheter/${nr}/roller`).catch(() => null),
  ]);
  return enhet ? parseEnhet(enhet, roller) : null;
}

/**
 * Henter nyeste årsregnskap og året før. Standardsvaret inneholder allerede de siste årene, så forrige år
 * leses fra samme svar. Mangler det, prøves `?år=<år>&regnskapstype=SELSKAP` (verifisert live: parameteren
 * virker, og gir 404 for år registeret ikke har).
 */
export async function hentArsregnskap(orgnr: string): Promise<{ naa: Nokkeltall | null; ifjor: Nokkeltall | null }> {
  const nr = orgnr.replace(/\s/g, "");
  const alle = await hentJson(`${BASE}/regnskapsregisteret/regnskap/${nr}`);
  const naa = parseArsregnskap(alle);
  const aar = naa?.periode.til ? Number(naa.periode.til.slice(0, 4)) : null;
  if (!aar) return { naa, ifjor: null };
  let ifjor = parseArsregnskap(alle, aar - 1);
  if (!ifjor) {
    try {
      const q = new URLSearchParams({ "år": String(aar - 1), regnskapstype: "SELSKAP" });
      ifjor = parseArsregnskap(await hentJson(`${BASE}/regnskapsregisteret/regnskap/${nr}?${q}`), aar - 1);
    } catch {
      ifjor = null;
    }
  }
  return { naa, ifjor };
}

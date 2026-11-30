// Ringeliste for Innblikk-intervjuene. Rene funksjoner: hvilke grupper, hvilke bedrifter som passer,
// prioritet og CSV. Selve hentingen fra Brønnøysund skjer i scripts/innblikk-ringeliste.mjs.

export type Gruppe = {
  id: string;
  navn: string;
  /** Prefiks for næringskoder. Brønnøysund gir treff på alle underkoder som starter med verdien. */
  koder: string[];
  minAnsatte: number;
  maksAnsatte: number;
  maks: number;
  spørFor: string;
  hvorfor: string;
  tester: string;
};

export const GRUPPER: Gruppe[] = [
  { id: "regnskap", navn: "Regnskapsførere", koder: ["69.2"],
    minAnsatte: 5, maksAnsatte: 40, maks: 15, spørFor: "Daglig leder eller partner",
    hvorfor: "Ring først. Har tallene og tilliten hos kundene. Vet hvordan Fiken-kunder og andre selvbetjente kunder klarer seg uten rådgiver", tester: "H12, H13" },
  { id: "ledere", navn: "Ledere 50–250 ansatte", koder: ["49.4", "49.3", "52.1", "52.2", "43.2", "41.2", "81.1", "81.2", "80.1", "87", "88.1", "55.1", "56.1"],
    minAnsatte: 50, maksAnsatte: 250, maks: 40, spørFor: "Daglig leder eller HR-leder",
    hvorfor: "Typen bedrift som QuickShip: mange ute i felt eller på gulvet, flere avdelinger. Med eller uten kommunikasjonsansvarlig", tester: "H1–H11, H14" },
  { id: "storre", navn: "Større bedrifter 251–600 ansatte", koder: ["49.4", "49.3", "52.1", "52.2", "43.2", "41.2", "42", "81.1", "81.2", "80.1", "87", "88.1", "55.1", "56.1", "35.1", "68.3"],
    minAnsatte: 251, maksAnsatte: 600, maks: 30, spørFor: "Kommunikasjonsansvarlig eller HR-leder",
    hvorfor: "Store nok til å ha en kommunikasjonsansvarlig. Innblikk blir verktøyet deres, ikke en erstatning", tester: "H3, H6, H7, H14" },
  { id: "handverk", navn: "Håndverkere 15–49 ansatte", koder: ["43.21", "43.22", "43.3", "43.9"],
    minAnsatte: 15, maksAnsatte: 49, maks: 15, spørFor: "Daglig leder",
    hvorfor: "Folk ute på jobb hele dagen, sjelden på kontoret. Tester om behovet finnes under 50 ansatte", tester: "H1, H5, H11" },
  { id: "markedsforing", navn: "Markedsførings- og reklamebyråer", koder: ["73.1"],
    minAnsatte: 10, maksAnsatte: 100, maks: 10, spørFor: "Daglig leder",
    hvorfor: "Prosjekter på tvers og høyt tempo. Selger også kommunikasjon til andre, så de vet hva kundene sliter med", tester: "H2, H6, H8" },
  { id: "kommunikasjon", navn: "Kommunikasjons- og PR-byråer", koder: ["70.21", "70.2"],
    minAnsatte: 5, maksAnsatte: 50, maks: 10, spørFor: "Rådgiver for intern kommunikasjon eller daglig leder",
    hvorfor: "Vet hva bedrifter betaler for intern kommunikasjon. Mulig salgskanal, eller konkurrent", tester: "H6, H7, H14" },
];

export type Rad = {
  prioritet: 1 | 2 | 3;
  gruppe: string;
  navn: string;
  orgnr: string;
  ansatte: number;
  naeringskode: string;
  bransje: string;
  kommune: string;
  hjemmeside: string;
  dagligLeder: string;
  spørFor: string;
  hvorfor: string;
  tester: string;
};

type Rå = Record<string, unknown>;
const o = (v: unknown): Rå | null => (v && typeof v === "object" ? (v as Rå) : null);

/** Kommunene i Akershus etter regionreformen i 2024. */
export const AKERSHUS = ["3201", "3203", "3205", "3207", "3209", "3212", "3214", "3216", "3218", "3220", "3222",
  "3224", "3226", "3228", "3230", "3232", "3234", "3236", "3238", "3240", "3242"];

/** Gjør om regionvalg («0301», «32») til kommunenumre som Brønnøysund kan filtrere på. */
export function kommunenumre(regioner: string[]): string[] {
  return [...new Set(regioner.flatMap((r) => (r === "32" ? AKERSHUS : r.length === 4 ? [r] : [])))];
}

/** Oslo (0301) og Akershus (kommunenummer som starter med 32 etter regionreformen i 2024). */
export function iRegion(kommunenummer: string, regioner: string[]): boolean {
  return regioner.some((r) => (r.length === 4 ? kommunenummer === r : kommunenummer.startsWith(r)));
}

export function passer(e: Rå, g: Gruppe, regioner: string[], ekskluder: string[]): boolean {
  const ansatte = typeof e.antallAnsatte === "number" ? e.antallAnsatte : -1;
  if (ansatte < g.minAnsatte || ansatte > g.maksAnsatte) return false;
  if (e.konkurs === true || e.underAvvikling === true || e.underTvangsavviklingEllerTvangsopplosning === true) return false;
  const adr = o(e.forretningsadresse) ?? o(e.postadresse);
  if (!iRegion(String(adr?.kommunenummer ?? ""), regioner)) return false;
  const navn = String(e.navn ?? "").toLowerCase();
  const orgnr = String(e.organisasjonsnummer ?? "");
  return !ekskluder.some((x) => x && (orgnr === x.replace(/\s/g, "") || navn.includes(x.toLowerCase())));
}

/** 1: midt i målgruppen. 2: passer. 3: i kanten (svært små eller store innen gruppen). */
export function prioritet(ansatte: number, g: Gruppe): 1 | 2 | 3 {
  const span = g.maksAnsatte - g.minAnsatte;
  const pos = (ansatte - g.minAnsatte) / span;
  if (pos >= 0.1 && pos <= 0.7) return 1;
  if (pos > 0.9) return 3;
  return 2;
}

export function tilRad(e: Rå, g: Gruppe, dagligLeder: string | null): Rad {
  const nk = o(e.naeringskode1);
  const adr = o(e.forretningsadresse) ?? o(e.postadresse);
  const ansatte = Number(e.antallAnsatte ?? 0);
  return {
    prioritet: prioritet(ansatte, g), gruppe: g.navn, navn: String(e.navn ?? ""), orgnr: String(e.organisasjonsnummer ?? ""),
    ansatte, naeringskode: String(nk?.kode ?? ""), bransje: String(nk?.beskrivelse ?? ""), kommune: String(adr?.kommune ?? ""),
    hjemmeside: String(e.hjemmeside ?? ""), dagligLeder: dagligLeder ?? "", spørFor: g.spørFor, hvorfor: g.hvorfor, tester: g.tester,
  };
}

/** Sorterer på prioritet, så sprer bransjene slik at ikke én bransje fyller hele gruppen. */
export function velg(rader: Rad[], maks: number): Rad[] {
  const sortert = [...rader].sort((a, b) => a.prioritet - b.prioritet || b.ansatte - a.ansatte);
  const perKode = new Map<string, number>();
  const tak = Math.max(3, Math.ceil(maks / 5));
  const valgt: Rad[] = [];
  for (const r of sortert) {
    const k = r.naeringskode.slice(0, 4);
    if ((perKode.get(k) ?? 0) >= tak) continue;
    perKode.set(k, (perKode.get(k) ?? 0) + 1);
    valgt.push(r);
    if (valgt.length >= maks) break;
  }
  return valgt;
}

const KOLONNER: [keyof Rad | "status" | "telefon" | "notat" | "brreg", string][] = [
  ["prioritet", "Prioritet"], ["gruppe", "Gruppe"], ["navn", "Bedrift"], ["orgnr", "Orgnr"], ["ansatte", "Ansatte"],
  ["bransje", "Bransje"], ["naeringskode", "Næringskode"], ["kommune", "Kommune"], ["dagligLeder", "Daglig leder"],
  ["spørFor", "Spør etter"], ["hjemmeside", "Nettside"], ["brreg", "Brønnøysund"], ["telefon", "Telefon"],
  ["hvorfor", "Hvorfor de er med"], ["tester", "Tester"], ["status", "Status"], ["notat", "Notat"],
];

/** CSV med semikolon og BOM, så Excel på norsk åpner den riktig. */
export function tilCsv(rader: Rad[]): string {
  const celle = (v: unknown) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const linjer = [KOLONNER.map(([, t]) => t).join(";")];
  for (const r of rader) {
    linjer.push(KOLONNER.map(([k]) => {
      if (k === "brreg") return `https://virksomhet.brreg.no/nb/oppslag/enheter/${r.orgnr}`;
      if (k === "status" || k === "telefon" || k === "notat") return "";
      return celle(r[k as keyof Rad]);
    }).join(";"));
  }
  return "﻿" + linjer.join("\r\n") + "\r\n";
}

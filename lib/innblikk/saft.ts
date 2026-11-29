// SAF-T Financial (norsk standard, Skatteetaten) som felles inngang til alle regnskapssystemer.
// Alle norske regnskapssystemer må kunne eksportere SAF-T. Én parser dekker derfor Fiken, Tripletex,
// PowerOffice, Duett, Unimicro, Visma, Xledger og resten, uten avtale eller API-nøkkel.
// Filen inneholder kontoplanen med inngående og utgående saldo for valgt periode.
import type { KontoSaldo } from "./ns4102";
import type { Periode } from "./types";

export type SaftFil = {
  firma: string | null;
  orgnr: string | null;
  programvare: string | null;
  periode: Periode | null;
  saldoer: KontoSaldo[]; // bevegelse i perioden (utgående minus inngående), debet positiv, kredit negativ
};

const entiteter: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const dekod = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entiteter[e.toLowerCase()],
  );

/** Første forekomst av <navn>…</navn> (med eller uten navnerom-prefiks) i teksten. */
function felt(xml: string, navn: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${navn}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${navn}>`));
  return m ? dekod(m[1].trim()) : null;
}

function blokker(xml: string, navn: string): string[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${navn}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${navn}>`, "g");
  return [...xml.matchAll(re)].map((m) => m[1]);
}

const tall = (s: string | null) => {
  if (!s) return 0;
  const v = Number(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) ? v : 0;
};

const sisteDag = (aar: number, mnd: number) => new Date(Date.UTC(aar, mnd, 0)).getUTCDate();
const pad = (n: number) => String(n).padStart(2, "0");

function lesPeriode(header: string): Periode | null {
  const krit = felt(header, "SelectionCriteria") ?? "";
  const fraDato = felt(krit, "SelectionStartDate");
  const tilDato = felt(krit, "SelectionEndDate");
  if (fraDato && tilDato) return { fra: fraDato.slice(0, 10), til: tilDato.slice(0, 10) };
  const fm = Number(felt(krit, "PeriodStart")), fa = Number(felt(krit, "PeriodStartYear"));
  const tm = Number(felt(krit, "PeriodEnd")), ta = Number(felt(krit, "PeriodEndYear"));
  if (fm && fa && tm && ta) return { fra: `${fa}-${pad(fm)}-01`, til: `${ta}-${pad(tm)}-${pad(sisteDag(ta, tm))}` };
  return null;
}

/** NS 4102-kontonummer: firesifret AccountID, ellers standardkonto eller grupperingskode. */
function standardKonto(konto: string): string | null {
  const id = felt(konto, "AccountID") ?? "";
  if (/^\d{4}$/.test(id)) return id;
  const std = felt(konto, "StandardAccountID") ?? felt(konto, "GroupingCode");
  if (std && /^\d{2,4}/.test(std)) return std.match(/^\d{2,4}/)![0].padEnd(4, "0");
  if (/^\d{4}/.test(id)) return id.slice(0, 4);
  return null;
}

export function erSaft(tekst: string): boolean {
  return /<(?:[\w-]+:)?AuditFile[\s>]/.test(tekst.slice(0, 4000));
}

export function lesSaft(xml: string): SaftFil {
  if (!erSaft(xml)) throw new Error("Dette ser ikke ut som en SAF-T-fil. Eksporter «SAF-T Financial» fra regnskapssystemet.");
  const header = felt(xml, "Header") ?? "";
  const firmaBlokk = felt(header, "Company") ?? "";
  const programvare = [felt(header, "SoftwareCompanyName"), felt(header, "SoftwareID")].filter(Boolean).join(" ") || null;
  const hovedbok = felt(xml, "GeneralLedgerAccounts") ?? "";
  const summer = new Map<string, KontoSaldo>();
  for (const k of blokker(hovedbok, "Account")) {
    const konto = standardKonto(k);
    if (!konto) continue;
    const inn = tall(felt(k, "OpeningDebitBalance")) - tall(felt(k, "OpeningCreditBalance"));
    const ut = tall(felt(k, "ClosingDebitBalance")) - tall(felt(k, "ClosingCreditBalance"));
    const belop = Math.round((ut - inn) * 100) / 100;
    const id = felt(k, "AccountID") ?? konto;
    const tidligere = summer.get(id);
    if (tidligere) tidligere.belop += belop;
    else summer.set(id, { konto, navn: felt(k, "AccountDescription") ?? undefined, belop });
  }
  return {
    firma: felt(firmaBlokk, "Name"),
    orgnr: (felt(firmaBlokk, "RegistrationNumber") ?? "").replace(/\D/g, "").slice(0, 9) || null,
    programvare,
    periode: lesPeriode(header),
    saldoer: [...summer.values()].filter((s) => s.belop !== 0),
  };
}

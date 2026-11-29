// Integrasjoner mot regnskapssystemene, samlet til én kundeliste for regnskapsføreren.
//
// Autentisering (verifisert mot leverandørenes dokumentasjon, november 2026):
//   Fiken:       personlig API-token som Bearer. https://api.fiken.no/api/v2
//   Tripletex:   consumer token + employee token -> session token (PUT /token/session/:create),
//                deretter Basic auth med brukernavn «0» (eget selskap) eller klientens selskaps-id.
//   PowerOffice: POST /OAuth/Token med Basic auth (applikasjonsnøkkel:klientnøkkel) og
//                headeren Ocp-Apim-Subscription-Key. Token varer 20 minutter. Demo: /Demo.
//
// IKKE verifisert ennå (markert med VERIFISER): endepunktene og feltnavnene for saldo per konto.
// Kjør scripts/innblikk-test-integrasjoner.mjs i et miljø med nettilgang for å bekrefte dem.
import { nokkeltallFraSaldoer, type KontoSaldo } from "./ns4102";
import { finnSignaler, lagStrategitips } from "./strategi";
import type { Kontekst, Kunde, KildeStatus, Nokkeltall, Periode, Sammenligning } from "./types";

export function perioder(maaned: string): { naa: Periode; ifjor: Periode } {
  const [aar, mnd] = maaned.split("-").map(Number);
  const siste = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const p = (a: number) => ({
    fra: `${a}-${String(mnd).padStart(2, "0")}-01`,
    til: `${a}-${String(mnd).padStart(2, "0")}-${String(siste(a, mnd)).padStart(2, "0")}`,
  });
  return { naa: p(aar), ifjor: p(aar - 1) };
}

export function forrigeMaaned(dato = new Date()): string {
  const d = new Date(Date.UTC(dato.getUTCFullYear(), dato.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dagFor(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function dagEtter(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function b64(s: string): string {
  return Buffer.from(s, "utf8").toString("base64");
}

async function json(url: string, init: RequestInit = {}): Promise<unknown> {
  const svar = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  if (!svar.ok) {
    const tekst = await svar.text().catch(() => "");
    throw new Error(`${svar.status} fra ${new URL(url).host}${tekst ? `: ${tekst.slice(0, 160)}` : ""}`);
  }
  return svar.json();
}

type Rad = Record<string, unknown>;
const rad = (v: unknown): Rad => (v && typeof v === "object" ? (v as Rad) : {});
const liste = (v: unknown): Rad[] => (Array.isArray(v) ? v.map(rad) : Array.isArray(rad(v).values) ? (rad(v).values as unknown[]).map(rad) : []);

function forsteTall(r: Rad, nokler: string[]): number | null {
  for (const k of nokler) {
    const v = r[k];
    if (typeof v === "number") return v;
  }
  return null;
}

function forsteTekst(r: Rad, nokler: string[]): string | null {
  for (const k of nokler) {
    const v = r[k];
    if (typeof v === "string" && v) return v;
    if (typeof v === "number") return String(v);
  }
  return null;
}

function lagKunde(base: Omit<Kunde, "signaler" | "tips">, kontekst: Kontekst = {}, antallAnsatte: number | null = null): Kunde {
  const enhet = antallAnsatte == null ? null : {
    orgnr: base.orgnr ?? "", navn: base.navn, organisasjonsform: null, naeringskode: null, antallAnsatte, kommune: null,
    stiftelsesdato: null, konkurs: false, underAvvikling: false, dagligLeder: null, styreleder: null,
  };
  const signaler = base.status === "tilkoblet" || base.status === "demo" ? finnSignaler(base.data, enhet, kontekst) : [];
  return { ...base, signaler, tips: lagStrategitips(signaler, base.data) };
}

/* ---------------- Fiken ---------------- */

const FIKEN = "https://api.fiken.no/api/v2";

async function fikenSaldoer(token: string, slug: string, dato: string): Promise<KontoSaldo[]> {
  // VERIFISER: parameter «date» og feltene code/balance. Beløp antas å være i øre (deles på 100).
  const svar = await json(`${FIKEN}/companies/${slug}/accountBalances?date=${dato}&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  return liste(svar)
    .map((r) => ({ konto: forsteTekst(r, ["code", "account", "accountCode"]) ?? "", navn: forsteTekst(r, ["name"]) ?? undefined, belop: (forsteTall(r, ["balance"]) ?? 0) / 100 }))
    .filter((s) => /^\d{4}/.test(s.konto));
}

/** Saldo for en periode = saldo ved periodens slutt minus saldo dagen før start (samme regnskapsår). */
async function fikenPeriode(token: string, slug: string, p: Periode): Promise<Nokkeltall> {
  const slutt = await fikenSaldoer(token, slug, p.til);
  if (p.fra.endsWith("-01-01")) return nokkeltallFraSaldoer(slutt, p);
  const start = await fikenSaldoer(token, slug, dagFor(p.fra));
  const forStart = new Map(start.map((s) => [s.konto, s.belop]));
  return nokkeltallFraSaldoer(slutt.map((s) => ({ ...s, belop: s.belop - (forStart.get(s.konto) ?? 0) })), p);
}

async function fikenKunder(token: string, maaned: string): Promise<Kunde[]> {
  const selskaper = liste(await json(`${FIKEN}/companies?pageSize=100`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }));
  const { naa, ifjor } = perioder(maaned);
  const ut: Kunde[] = [];
  // Fiken tillater én samtidig forespørsel per bruker, så kundene hentes én og én.
  for (const s of selskaper) {
    const slug = forsteTekst(s, ["slug"]) ?? "";
    const navn = forsteTekst(s, ["name"]) ?? slug;
    try {
      const data: Sammenligning = { naa: await fikenPeriode(token, slug, naa), ifjor: await fikenPeriode(token, slug, ifjor).catch(() => null) };
      ut.push(lagKunde({ id: `fiken:${slug}`, navn, orgnr: forsteTekst(s, ["organizationNumber"]), system: "fiken", status: "tilkoblet", melding: null, data }));
    } catch (e) {
      ut.push(lagKunde({ id: `fiken:${slug}`, navn, orgnr: null, system: "fiken", status: "feil", melding: (e as Error).message, data: null }));
    }
  }
  return ut;
}

/* ---------------- Tripletex ---------------- */

function tripletexBase(): string {
  return process.env.TRIPLETEX_BASE_URL || "https://tripletex.no/v2";
}

async function tripletexSession(base: string, consumer: string, employee: string): Promise<string> {
  const utloper = dagEtter(new Date().toISOString().slice(0, 10));
  const q = new URLSearchParams({ consumerToken: consumer, employeeToken: employee, expirationDate: utloper });
  const svar = rad(await json(`${base}/token/session/:create?${q}`, { method: "PUT", headers: { Accept: "application/json" } }));
  const token = forsteTekst(rad(svar.value), ["token"]);
  if (!token) throw new Error("Tripletex returnerte ingen session token.");
  return token;
}

async function tripletexPeriode(base: string, auth: string, p: Periode): Promise<Nokkeltall> {
  // VERIFISER: /balanceSheet med dateFrom/dateTo (dateTo antas eksklusiv) og feltet balanceChange.
  const q = new URLSearchParams({ dateFrom: p.fra, dateTo: dagEtter(p.til), accountNumberFrom: "3000", accountNumberTo: "8999", count: "1000" });
  const svar = await json(`${base}/balanceSheet?${q}`, { headers: { Authorization: auth, Accept: "application/json" } });
  const saldoer = liste(svar).map((r) => {
    const konto = rad(r.account);
    return { konto: forsteTekst(konto, ["number"]) ?? "", navn: forsteTekst(konto, ["name"]) ?? undefined, belop: forsteTall(r, ["balanceChange", "balance"]) ?? 0 };
  });
  return nokkeltallFraSaldoer(saldoer.filter((s) => /^\d{4}/.test(s.konto)), p);
}

async function tripletexKunder(consumer: string, employee: string, maaned: string): Promise<Kunde[]> {
  const base = tripletexBase();
  const token = await tripletexSession(base, consumer, employee);
  const auth = (id: string | number) => `Basic ${b64(`${id}:${token}`)}`;
  // Med regnskapsførers employee token gir /company/>withLoginAccess alle klientene. Ellers bare eget selskap.
  let klienter: { id: string; navn: string; orgnr: string | null }[] = [];
  try {
    klienter = liste(await json(`${base}/company/>withLoginAccess?count=1000`, { headers: { Authorization: auth(0), Accept: "application/json" } })).map((r) => ({
      id: forsteTekst(r, ["id"]) ?? "0",
      navn: forsteTekst(r, ["name"]) ?? "Klient",
      orgnr: forsteTekst(r, ["organizationNumber"]),
    }));
  } catch {
    klienter = [];
  }
  if (!klienter.length) {
    const meg = rad(rad(await json(`${base}/token/session/>whoAmI`, { headers: { Authorization: auth(0), Accept: "application/json" } })).value);
    const selskap = rad(meg.company);
    klienter = [{ id: "0", navn: forsteTekst(selskap, ["name"]) ?? "Eget selskap", orgnr: forsteTekst(selskap, ["organizationNumber"]) }];
  }
  const { naa, ifjor } = perioder(maaned);
  const ut: Kunde[] = [];
  for (const k of klienter) {
    try {
      const data: Sammenligning = { naa: await tripletexPeriode(base, auth(k.id), naa), ifjor: await tripletexPeriode(base, auth(k.id), ifjor).catch(() => null) };
      ut.push(lagKunde({ id: `tripletex:${k.id}`, navn: k.navn, orgnr: k.orgnr, system: "tripletex", status: "tilkoblet", melding: null, data }));
    } catch (e) {
      ut.push(lagKunde({ id: `tripletex:${k.id}`, navn: k.navn, orgnr: k.orgnr, system: "tripletex", status: "feil", melding: (e as Error).message, data: null }));
    }
  }
  return ut;
}

/* ---------------- PowerOffice Go ---------------- */

function poBase(): string {
  return process.env.POWEROFFICE_DEMO === "false" ? "https://goapi.poweroffice.net" : "https://goapi.poweroffice.net/Demo";
}

async function poToken(appKey: string, clientKey: string, subKey: string): Promise<string> {
  const svar = rad(
    await json(`${poBase()}/OAuth/Token`, {
      method: "POST",
      headers: { Authorization: `Basic ${b64(`${appKey}:${clientKey}`)}`, "Ocp-Apim-Subscription-Key": subKey, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    }),
  );
  const token = forsteTekst(svar, ["access_token"]);
  if (!token) throw new Error("PowerOffice returnerte ingen access token.");
  return token;
}

async function poPeriode(token: string, subKey: string, p: Periode): Promise<Nokkeltall> {
  // VERIFISER: sti og parametre for saldobalanse i swagger.poweroffice.net. Kan overstyres med POWEROFFICE_SALDO_PATH.
  const sti = process.env.POWEROFFICE_SALDO_PATH || "/v2/Reporting/TrialBalance";
  const q = new URLSearchParams({ fromDate: p.fra, toDate: p.til });
  const svar = await json(`${poBase()}${sti}?${q}`, { headers: { Authorization: `Bearer ${token}`, "Ocp-Apim-Subscription-Key": subKey, Accept: "application/json" } });
  const saldoer = liste(svar).map((r) => ({
    konto: forsteTekst(r, ["AccountNo", "accountNo", "accountNumber", "AccountCode", "accountCode"]) ?? "",
    navn: forsteTekst(r, ["AccountName", "accountName", "name"]) ?? undefined,
    belop: forsteTall(r, ["PeriodBalance", "periodBalance", "Balance", "balance", "Amount", "amount"]) ?? 0,
  }));
  return nokkeltallFraSaldoer(saldoer.filter((s) => /^\d{4}/.test(s.konto)), p);
}

/** POWEROFFICE_CLIENTS="Navn AS:klientnøkkel,Annen AS:klientnøkkel" – én klientnøkkel per kundeintegrasjon. */
async function powerOfficeKunder(appKey: string, subKey: string, klienter: string, maaned: string): Promise<Kunde[]> {
  const { naa, ifjor } = perioder(maaned);
  const ut: Kunde[] = [];
  for (const del of klienter.split(",").map((s) => s.trim()).filter(Boolean)) {
    const i = del.lastIndexOf(":");
    const navn = i > 0 ? del.slice(0, i) : "PowerOffice-klient";
    const klientNokkel = i > 0 ? del.slice(i + 1) : del;
    try {
      const token = await poToken(appKey, klientNokkel, subKey);
      const data: Sammenligning = { naa: await poPeriode(token, subKey, naa), ifjor: await poPeriode(token, subKey, ifjor).catch(() => null) };
      ut.push(lagKunde({ id: `poweroffice:${navn}`, navn, orgnr: null, system: "poweroffice", status: "tilkoblet", melding: null, data }));
    } catch (e) {
      ut.push(lagKunde({ id: `poweroffice:${navn}`, navn, orgnr: null, system: "poweroffice", status: "feil", melding: (e as Error).message, data: null }));
    }
  }
  return ut;
}

/* ---------------- Demo ---------------- */

function nt(p: Periode, inn: number, vare: number, lonn: number, andre: number): Nokkeltall {
  return { periode: p, driftsinntekter: inn, varekostnad: vare, lonnskostnad: lonn, andreDriftskostnader: andre, driftsresultat: inn - vare - lonn - andre, aarsresultat: null };
}

export function demoKunder(maaned: string): Kunde[] {
  const { naa, ifjor } = perioder(maaned);
  return [
    lagKunde(
      { id: "demo:nordvik", navn: "Nordvik Rør AS", orgnr: null, system: "poweroffice", status: "demo", melding: "Eksempeldata", data: { naa: nt(naa, 4212000, 1388000, 2053000, 430000), ifjor: nt(ifjor, 3974000, 1250000, 1974000, 441000) } },
      { omstilling: true, andelUtenlandske: 0.25 },
    ),
    lagKunde({ id: "demo:bolgen", navn: "Bølgen Bakeri AS", orgnr: null, system: "fiken", status: "demo", melding: "Eksempeldata", data: { naa: nt(naa, 1180000, 470000, 520000, 175000), ifjor: nt(ifjor, 1270000, 455000, 505000, 170000) } }),
    lagKunde(
      { id: "demo:havly", navn: "Havly Transport AS", orgnr: null, system: "tripletex", status: "demo", melding: "Eksempeldata", data: { naa: nt(naa, 6650000, 2400000, 3100000, 690000), ifjor: nt(ifjor, 6460000, 2380000, 2760000, 650000) } },
      { flereLokasjoner: true, nyeAnsatteSisteAar: 14 },
      52,
    ),
    lagKunde({ id: "demo:furu", navn: "Furu Arkitekter AS", orgnr: null, system: "poweroffice", status: "mangler_tilgang", melding: "Kunden har ikke gitt tilgang til regnskapet ennå.", data: null }),
  ];
}

/* ---------------- Samlet ---------------- */

export function kildeStatus(): KildeStatus[] {
  const e = process.env;
  return [
    { system: "brreg", navn: "Brønnøysundregistrene", konfigurert: true, merknad: "Åpent API uten nøkkel. Årsregnskap og roller." },
    { system: "fiken", navn: "Fiken", konfigurert: !!e.FIKEN_TOKEN, merknad: e.FIKEN_TOKEN ? "Personlig API-token er satt." : "Sett FIKEN_TOKEN (personlig API-token)." },
    { system: "tripletex", navn: "Tripletex", konfigurert: !!(e.TRIPLETEX_CONSUMER_TOKEN && e.TRIPLETEX_EMPLOYEE_TOKEN), merknad: e.TRIPLETEX_CONSUMER_TOKEN ? `Tokens er satt (${tripletexBase()}).` : "Sett TRIPLETEX_CONSUMER_TOKEN og TRIPLETEX_EMPLOYEE_TOKEN." },
    { system: "poweroffice", navn: "PowerOffice Go", konfigurert: !!(e.POWEROFFICE_APP_KEY && e.POWEROFFICE_SUBSCRIPTION_KEY && e.POWEROFFICE_CLIENTS), merknad: e.POWEROFFICE_APP_KEY ? `Nøkler er satt (${poBase()}).` : "Sett POWEROFFICE_APP_KEY, POWEROFFICE_SUBSCRIPTION_KEY og POWEROFFICE_CLIENTS." },
    { system: "saldobalanse", navn: "Opplastet saldobalanse", konfigurert: true, merknad: "Fungerer uten integrasjon: lim inn eksport fra hvilket som helst system." },
  ];
}

export async function hentKunder(maaned: string): Promise<{ kunder: Kunde[]; demo: boolean }> {
  const e = process.env;
  const jobber: Promise<Kunde[]>[] = [];
  if (e.FIKEN_TOKEN) jobber.push(fikenKunder(e.FIKEN_TOKEN, maaned));
  if (e.TRIPLETEX_CONSUMER_TOKEN && e.TRIPLETEX_EMPLOYEE_TOKEN) jobber.push(tripletexKunder(e.TRIPLETEX_CONSUMER_TOKEN, e.TRIPLETEX_EMPLOYEE_TOKEN, maaned));
  if (e.POWEROFFICE_APP_KEY && e.POWEROFFICE_SUBSCRIPTION_KEY && e.POWEROFFICE_CLIENTS) jobber.push(powerOfficeKunder(e.POWEROFFICE_APP_KEY, e.POWEROFFICE_SUBSCRIPTION_KEY, e.POWEROFFICE_CLIENTS, maaned));
  if (!jobber.length) return { kunder: demoKunder(maaned), demo: true };
  const resultater = await Promise.allSettled(jobber);
  const kunder: Kunde[] = [];
  resultater.forEach((r, i) => {
    if (r.status === "fulfilled") kunder.push(...r.value);
    else kunder.push(lagKunde({ id: `feil:${i}`, navn: "Tilkobling feilet", orgnr: null, system: "demo", status: "feil", melding: (r.reason as Error).message, data: null }));
  });
  return { kunder, demo: false };
}

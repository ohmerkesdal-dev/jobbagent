// Lager ringelisten for Innblikk-intervjuene fra Brønnøysundregistrenes åpne API.
//
//   node scripts/innblikk-ringeliste.mjs
//   node scripts/innblikk-ringeliste.mjs --ekskluder "QuickShip,123456789" --region "0301,32"
//
// Region: 0301 er Oslo, 32 er alle kommuner i Akershus. Legg til flere med komma (et firesifret
// kommunenummer, eller to siffer for et helt fylke).
// Resultat: innblikk/ringeliste.csv (åpnes i Excel). Telefonnummer fyller du inn selv fra 1881 eller Proff.
// Krever Node 22.18 eller nyere. Eldre Node: legg til --experimental-strip-types.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GRUPPER, kommunenumre, passer, tilRad, velg, tilCsv } from "../lib/innblikk/ringeliste.ts";
import { finnRolle } from "../lib/innblikk/brreg.ts";

const BASE = "https://data.brreg.no/enhetsregisteret/api";
const rot = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const valg = (n, std) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : std; };
const regioner = valg("region", "0301,32").split(",").map((s) => s.trim()).filter(Boolean);
const ekskluder = valg("ekskluder", "").split(",").map((s) => s.trim()).filter(Boolean);
const vent = (ms) => new Promise((r) => setTimeout(r, ms));
const kommuner = kommunenumre(regioner);
const bareTest = args.includes("--test");

async function json(url) {
  for (let forsok = 1; forsok <= 3; forsok++) {
    const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) }).catch((e) => ({ ok: false, status: 0, feil: e }));
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status === 400) throw new Error(`Brønnøysund avviste spørringen (400): ${url}`);
    await vent(800 * forsok);
  }
  throw new Error(`Fikk ikke svar fra Brønnøysund: ${url}`);
}

async function hentKode(kode, g) {
  const ut = [];
  let totalt = 0;
  for (let side = 0; side < 20; side++) {
    const q = new URLSearchParams({ naeringskode: kode, fraAntallAnsatte: String(g.minAnsatte), tilAntallAnsatte: String(g.maksAnsatte), size: "200", page: String(side) });
    if (kommuner.length) q.set("kommunenummer", kommuner.join(","));
    const svar = await json(`${BASE}/enheter?${q}`);
    ut.push(...(svar?._embedded?.enheter ?? []));
    totalt = svar?.page?.totalElements ?? ut.length;
    if (side + 1 >= (svar?.page?.totalPages ?? 0)) break;
  }
  return { enheter: ut, totalt };
}

if (bareTest) {
  // Én liten spørring for å se at Brønnøysund svarer og at filtrene virker.
  const g = GRUPPER.find((x) => x.id === "regnskap");
  const { enheter, totalt } = await hentKode("69.2", g);
  const iRegionen = enheter.filter((e) => passer(e, g, regioner, ekskluder)).length;
  console.log(`Brønnøysund svarer. Regnskapsførere med ${g.minAnsatte}–${g.maksAnsatte} ansatte i regionen: ${totalt} (${iRegionen} passer alle filtre).`);
  if (enheter[0]) console.log(`Eksempel: ${enheter[0].navn} · ${enheter[0].antallAnsatte} ansatte · ${enheter[0].forretningsadresse?.kommune} · ${enheter[0].naeringskode1?.kode}`);
  process.exit(0);
}

const alle = [];
const sett = new Set();
const flere = Math.max(1, Number(valg("flere", "1")) || 1);
console.log(`Region: ${regioner.join(", ")}${ekskluder.length ? ` · ekskluderer: ${ekskluder.join(", ")}` : ""}\n`);
for (const g of GRUPPER) {
  const funnet = new Map();
  for (const kode of g.koder) {
    const { enheter, totalt } = await hentKode(kode, g);
    const utenfor = enheter.filter((e) => typeof e.antallAnsatte === "number" && (e.antallAnsatte < g.minAnsatte || e.antallAnsatte > g.maksAnsatte)).length;
    const feilKode = enheter.filter((e) => !String(e.naeringskode1?.kode ?? "").startsWith(kode)).length;
    const treff = enheter.filter((e) => passer(e, g, regioner, ekskluder));
    for (const e of treff) funnet.set(e.organisasjonsnummer, e);
    const merknad = [
      enheter.length === 0 && "ingen treff: sjekk næringskoden",
      enheter.length < totalt && `hentet bare ${enheter.length} av ${totalt}`,
      utenfor && `${utenfor} utenfor ansatt-grensen`,
      feilKode && `${feilKode} har en annen hovednæring (treff på næringskode 2 eller 3)`,
    ].filter(Boolean);
    console.log(`  ${g.navn} · ${kode}: ${treff.length} passer${merknad.length ? `  (${merknad.join("; ")})` : ""}`);
  }
  const kandidater = [...funnet.values()].filter((e) => !sett.has(e.organisasjonsnummer)).map((e) => tilRad(e, g, null));
  const valgt = velg(kandidater, Math.round(g.maks * flere));
  for (const r of valgt) sett.add(r.orgnr);
  for (const r of valgt) {
    const roller = await json(`${BASE}/enheter/${r.orgnr}/roller`).catch(() => null);
    r.dagligLeder = finnRolle(roller, "DAGL") ?? "";
    await vent(120);
  }
  console.log(`  → ${valgt.length} av ${kandidater.length} valgt til listen\n`);
  alle.push(...valgt);
}

await mkdir(join(rot, "innblikk"), { recursive: true });
const fil = join(rot, "innblikk", "ringeliste.csv");
await writeFile(fil, tilCsv(alle));
console.log(`Ferdig: ${alle.length} bedrifter i ${fil}`);
for (const g of GRUPPER) {
  const rader = alle.filter((r) => r.gruppe === g.navn).slice(0, 3);
  if (rader.length) console.log(`\n${g.navn}:\n` + rader.map((r) => `  P${r.prioritet} ${r.navn} (${r.ansatte} ansatte, ${r.kommune}) · ${r.bransje} · ${r.dagligLeder || "daglig leder ukjent"}`).join("\n"));
}

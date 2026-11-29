// Live-test av Innblikks integrasjoner. Kjøres der nettverket slipper til API-ene, for eksempel i
// Claude-miljøet «jobbagent» eller lokalt:
//   node scripts/innblikk-test-integrasjoner.mjs [orgnr]
// Tester bare systemene som har nøkler i miljøvariablene. Skriver ut feltnavnene i svarene, slik at
// endepunkter merket VERIFISER i lib/innblikk/kilder.ts kan bekreftes eller rettes.
import { parseArsregnskap, parseEnhet } from "../lib/innblikk/brreg.ts";

const orgnr = process.argv[2] || "923609016";
const e = process.env;
const linje = (t) => console.log(`\n=== ${t} ===`);
const nokler = (v) => (Array.isArray(v) ? `[${v.length}] ${v[0] ? Object.keys(v[0]).join(", ") : ""}` : v && typeof v === "object" ? Object.keys(v).join(", ") : String(v));

async function hent(url, init = {}) {
  const t0 = Date.now();
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  const tekst = await r.text();
  let json = null;
  try { json = JSON.parse(tekst); } catch { /* ikke JSON */ }
  console.log(`${init.method || "GET"} ${url.replace(/(Token|token)=[^&]+/g, "$1=***")} -> ${r.status} (${Date.now() - t0} ms)`);
  if (!r.ok) console.log(`  svar: ${tekst.slice(0, 300)}`);
  return { ok: r.ok, status: r.status, json };
}

async function brreg() {
  linje(`Brønnøysund (orgnr ${orgnr})`);
  const enhet = await hent(`https://data.brreg.no/enhetsregisteret/api/enheter/${orgnr}`, { headers: { Accept: "application/json" } });
  const roller = await hent(`https://data.brreg.no/enhetsregisteret/api/enheter/${orgnr}/roller`, { headers: { Accept: "application/json" } });
  if (enhet.ok) console.log("  enhet:", JSON.stringify(parseEnhet(enhet.json, roller.json)));
  const regnskap = await hent(`https://data.brreg.no/regnskapsregisteret/regnskap/${orgnr}`, { headers: { Accept: "application/json" } });
  if (regnskap.ok) {
    console.log("  nøkler i svaret:", nokler(regnskap.json));
    console.log("  tolket:", JSON.stringify(parseArsregnskap(regnskap.json)));
    const aar = Number(parseArsregnskap(regnskap.json)?.periode.til.slice(0, 4));
    if (aar) {
      console.log("  forrige år fra samme svar:", JSON.stringify(parseArsregnskap(regnskap.json, aar - 1)));
      const q = new URLSearchParams({ "år": String(aar - 1), regnskapstype: "SELSKAP" });
      const forrige = await hent(`https://data.brreg.no/regnskapsregisteret/regnskap/${orgnr}?${q}`, { headers: { Accept: "application/json" } });
      if (forrige.ok) console.log("  forrige år via ?år=:", JSON.stringify(parseArsregnskap(forrige.json, aar - 1)?.periode));
    }
  }
}

async function fiken() {
  if (!e.FIKEN_TOKEN) return console.log("\n(Fiken hoppet over: FIKEN_TOKEN er ikke satt)");
  linje("Fiken");
  const h = { Authorization: `Bearer ${e.FIKEN_TOKEN}`, Accept: "application/json" };
  const selskaper = await hent("https://api.fiken.no/api/v2/companies", { headers: h });
  if (!selskaper.ok || !Array.isArray(selskaper.json) || !selskaper.json.length) return;
  console.log("  selskap-felt:", nokler(selskaper.json));
  const slug = selskaper.json[0].slug;
  const dato = new Date().toISOString().slice(0, 10);
  const saldo = await hent(`https://api.fiken.no/api/v2/companies/${slug}/accountBalances?date=${dato}`, { headers: h });
  if (saldo.ok) console.log("  accountBalances-felt:", nokler(saldo.json), "\n  første:", JSON.stringify(saldo.json?.[0]));
}

async function tripletex() {
  if (!e.TRIPLETEX_CONSUMER_TOKEN || !e.TRIPLETEX_EMPLOYEE_TOKEN) return console.log("\n(Tripletex hoppet over: tokens er ikke satt)");
  linje("Tripletex");
  const base = e.TRIPLETEX_BASE_URL || "https://tripletex.no/v2";
  const imorgen = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const q = new URLSearchParams({ consumerToken: e.TRIPLETEX_CONSUMER_TOKEN, employeeToken: e.TRIPLETEX_EMPLOYEE_TOKEN, expirationDate: imorgen });
  const s = await hent(`${base}/token/session/:create?${q}`, { method: "PUT" });
  const token = s.json?.value?.token;
  if (!token) return;
  const h = { Authorization: `Basic ${Buffer.from(`0:${token}`).toString("base64")}`, Accept: "application/json" };
  const meg = await hent(`${base}/token/session/>whoAmI`, { headers: h });
  if (meg.ok) console.log("  whoAmI:", nokler(meg.json?.value));
  const klienter = await hent(`${base}/company/>withLoginAccess`, { headers: h });
  if (klienter.ok) console.log("  klienter:", klienter.json?.values?.length ?? 0);
  const aar = new Date().getFullYear();
  const bal = await hent(`${base}/balanceSheet?dateFrom=${aar}-01-01&dateTo=${aar}-12-31&accountNumberFrom=3000&accountNumberTo=8999`, { headers: h });
  if (bal.ok) console.log("  balanceSheet-felt:", nokler(bal.json?.values), "\n  første:", JSON.stringify(bal.json?.values?.[0]));
}

async function poweroffice() {
  if (!e.POWEROFFICE_APP_KEY || !e.POWEROFFICE_SUBSCRIPTION_KEY || !e.POWEROFFICE_CLIENTS) return console.log("\n(PowerOffice hoppet over: nøkler er ikke satt)");
  linje("PowerOffice Go");
  const base = e.POWEROFFICE_DEMO === "false" ? "https://goapi.poweroffice.net" : "https://goapi.poweroffice.net/Demo";
  const forste = e.POWEROFFICE_CLIENTS.split(",")[0];
  const klientNokkel = forste.slice(forste.lastIndexOf(":") + 1);
  const t = await hent(`${base}/OAuth/Token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${e.POWEROFFICE_APP_KEY}:${klientNokkel}`).toString("base64")}`, "Ocp-Apim-Subscription-Key": e.POWEROFFICE_SUBSCRIPTION_KEY, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const token = t.json?.access_token;
  if (!token) return;
  const sti = e.POWEROFFICE_SALDO_PATH || "/v2/Reporting/TrialBalance";
  const aar = new Date().getFullYear();
  const saldo = await hent(`${base}${sti}?fromDate=${aar}-01-01&toDate=${aar}-12-31`, { headers: { Authorization: `Bearer ${token}`, "Ocp-Apim-Subscription-Key": e.POWEROFFICE_SUBSCRIPTION_KEY, Accept: "application/json" } });
  if (saldo.ok) console.log("  saldo-felt:", nokler(saldo.json), "\n  første:", JSON.stringify(Array.isArray(saldo.json) ? saldo.json[0] : saldo.json));
}

for (const test of [brreg, fiken, tripletex, poweroffice]) {
  try {
    await test();
  } catch (err) {
    console.log(`  FEIL: ${err.message}`);
  }
}

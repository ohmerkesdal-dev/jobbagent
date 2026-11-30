// Enhetstester for Innblikk. Kjøres uten nett og uten byggesteg:
//   node --test scripts/innblikk.test.mjs
// (Node 22.18+ fjerner TypeScript-typer automatisk ved import av .ts-filer.)
import test from "node:test";
import assert from "node:assert/strict";
import { grupperSaldoer, lesSaldobalanse, nokkeltallFraSaldoer, tolkTall } from "../lib/innblikk/ns4102.ts";
import { byggFakta, finnTall, sjekkTekst } from "../lib/innblikk/tallsjekk.ts";
import { finnSignaler, lagStrategitips } from "../lib/innblikk/strategi.ts";
import { gyldigOrgnr, parseArsregnskap, parseEnhet } from "../lib/innblikk/brreg.ts";

const SALDOBALANSE = `Konto;Navn;Saldo
3000;Salgsinntekt, avgiftspliktig;-4 212 000,00
4000;Varekjøp;1 388 000,00
5000;Lønn til ansatte;1 700 000,00
5400;Arbeidsgiveravgift;353 000,00
6300;Leie lokale;250 000,00
7100;Bilgodtgjørelse;180 000,00
8150;Rentekostnad;12 000,00
Sum;;0`;

const NAA = {
  periode: { fra: "2026-10-01", til: "2026-10-31" },
  driftsinntekter: 4212000, varekostnad: 1388000, lonnskostnad: 2053000, andreDriftskostnader: 430000,
  driftsresultat: 341000, aarsresultat: null,
};
const IFJOR = { ...NAA, periode: { fra: "2025-10-01", til: "2025-10-31" }, driftsinntekter: 3974000, varekostnad: 1250000, lonnskostnad: 1974000, andreDriftskostnader: 441000, driftsresultat: 309000 };

test("tolker norske tallformater", () => {
  assert.equal(tolkTall("-4 212 000,00"), -4212000);
  assert.equal(tolkTall("1.234,50"), 1234.5);
  assert.equal(tolkTall("(1 200)"), -1200);
  assert.equal(tolkTall("1234.5"), 1234.5);
  assert.equal(tolkTall("abc"), null);
});

test("leser saldobalanse og grupperer etter NS 4102", () => {
  const saldoer = lesSaldobalanse(SALDOBALANSE);
  assert.equal(saldoer.length, 7);
  const g = grupperSaldoer(saldoer);
  assert.equal(g.driftsinntekter, 4212000);
  assert.equal(g.varekostnad, 1388000);
  assert.equal(g.lonnskostnad, 2053000);
  assert.equal(g.andreDriftskostnader, 430000);
  const n = nokkeltallFraSaldoer(saldoer, NAA.periode);
  assert.equal(n.driftsresultat, 341000);
});

test("finner prosenter og beløp i norsk tekst, men ikke datoer og ukenummer", () => {
  const funnet = finnTall("Omsetningen var 4,2 millioner kroner, 6 % mer enn i fjor. Driftsresultatet ble 341 000 kroner. Travelt i uke 48–50 og julebord 12. desember 2026.");
  const typer = funnet.map((f) => `${f.type}:${f.verdi}`);
  assert.deepEqual(typer.sort(), ["belop:341000", "belop:4200000", "prosent:6"].sort());
});

test("tallsjekken godtar riktige tall og stopper feil", () => {
  const fakta = byggFakta({ naa: NAA, ifjor: IFJOR });
  const riktig = sjekkTekst("Omsetningen var 4,2 millioner kroner. Det er 6 % mer enn i fjor. Driftsmarginen var 8,1 %.", fakta);
  assert.equal(riktig.ok, true, JSON.stringify(riktig.avvik));
  assert.equal(riktig.kontrollert, 3);
  const feil = sjekkTekst("Driftsmarginen var 9 %, og omsetningen 4,5 millioner kroner.", fakta);
  assert.equal(feil.ok, false);
  assert.equal(feil.avvik.length, 2);
});

test("signaler og strategitips fra regnskap og kontekst", () => {
  const enhet = { orgnr: "1", navn: "Test AS", organisasjonsform: "AS", naeringskode: null, antallAnsatte: 60, kommune: null, stiftelsesdato: null, konkurs: false, underAvvikling: false, dagligLeder: null, styreleder: null };
  const sig = finnSignaler({ naa: NAA, ifjor: IFJOR }, enhet, { omstilling: true, andelUtenlandske: 0.3 });
  const ids = sig.map((s) => s.id);
  assert.ok(ids.includes("vekst"));
  assert.ok(ids.includes("omstilling"));
  assert.ok(ids.includes("informasjonsplikt"));
  assert.ok(ids.includes("mange_utenlandske"));
  const tips = lagStrategitips(sig, { naa: NAA, ifjor: IFJOR });
  assert.ok(tips.length > 0);
  assert.equal(tips[0].signal, "omstilling", "viktigste signal skal gi første råd");
  assert.ok(tips.some((t) => t.prinsipp === "hva_endres_ikke"));
});

test("nedgang og underskudd gir alvorlige signaler", () => {
  const svak = { ...NAA, driftsinntekter: 3500000, driftsresultat: -120000 };
  const ids = finnSignaler({ naa: svak, ifjor: IFJOR }, null).map((s) => s.id);
  assert.ok(ids.includes("nedgang"));
  assert.ok(ids.includes("underskudd"));
  assert.ok(ids.includes("margin_fall"));
});

test("validerer organisasjonsnummer med kontrollsiffer", () => {
  assert.equal(gyldigOrgnr("923609016"), true);
  assert.equal(gyldigOrgnr("923609017"), false);
  assert.equal(gyldigOrgnr("12345"), false);
});

test("leser enhet og roller fra Enhetsregisteret-format", () => {
  const enhet = parseEnhet(
    { organisasjonsnummer: "923609016", navn: "EKSEMPEL AS", organisasjonsform: { kode: "AS" }, naeringskode1: { kode: "43.221", beskrivelse: "Rørleggerarbeid" }, antallAnsatte: 34, harRegistrertAntallAnsatte: true, forretningsadresse: { kommune: "ÅLESUND" }, konkurs: false, underAvvikling: false },
    { rollegrupper: [{ type: { kode: "DAGL" }, roller: [{ type: { kode: "DAGL" }, person: { navn: { fornavn: "Per", etternavn: "Nordvik" } }, fratraadt: false }] }] },
  );
  assert.equal(enhet.navn, "EKSEMPEL AS");
  assert.equal(enhet.antallAnsatte, 34);
  assert.equal(enhet.naeringskode?.kode, "43.221");
  assert.equal(enhet.dagligLeder, "Per Nordvik");
});

test("leser årsregnskap defensivt og velger selskapsregnskapet", () => {
  const svar = [
    { regnskapstype: "KONSERN", regnskapsperiode: { fraDato: "2024-01-01", tilDato: "2024-12-31" }, resultatregnskapResultat: { driftsresultat: { driftsinntekter: { sumDriftsinntekter: 99 } } } },
    {
      regnskapstype: "SELSKAP",
      regnskapsperiode: { fraDato: "2024-01-01", tilDato: "2024-12-31" },
      resultatregnskapResultat: {
        driftsresultat: { driftsresultat: 3100000, driftsinntekter: { sumDriftsinntekter: 48500000 }, driftskostnad: { loennskostnad: 23000000, sumDriftskostnad: 45400000 } },
        aarsresultat: 2300000,
      },
      eiendeler: { sumEiendeler: 21000000 },
      egenkapitalGjeld: { egenkapital: { sumEgenkapital: 8000000 }, gjeldOversikt: { sumGjeld: 13000000 } },
    },
  ];
  const n = parseArsregnskap(svar);
  assert.equal(n.driftsinntekter, 48500000);
  assert.equal(n.driftsresultat, 3100000);
  assert.equal(n.lonnskostnad, 23000000);
  assert.equal(n.aarsresultat, 2300000);
  assert.equal(n.sumEgenkapital, 8000000);
  assert.equal(n.periode.til, "2024-12-31");
});

// Anonymisert utdrag av ekte svar fra Regnskapsregisteret (live-test nov. 2026): tre år for både
// KONSERN og SELSKAP i én liste, eldste først, og driftsresultat nøstet som { driftsresultat: { driftsresultat } }.
function ekteRegnskap(type, aar, inntekter, drift, resultat) {
  return {
    id: 1000 + aar,
    journalnr: `${aar + 1}000001`,
    regnskapstype: type,
    virksomhet: { organisasjonsnummer: "999999999", organisasjonsform: "AS", morselskap: type === "KONSERN" },
    regnskapsperiode: { fraDato: `${aar}-01-01`, tilDato: `${aar}-12-31` },
    valuta: "NOK",
    avviklingsregnskap: false,
    oppstillingsplan: "store",
    egenkapitalGjeld: {
      sumEgenkapitalGjeld: 1400,
      egenkapital: { sumEgenkapital: 480, opptjentEgenkapital: {}, innskuttEgenkapital: { sumInnskuttEgenkaptial: 480 } },
      gjeldOversikt: { sumGjeld: 920, kortsiktigGjeld: { sumKortsiktigGjeld: 360 }, langsiktigGjeld: { sumLangsiktigGjeld: 560 } },
    },
    eiendeler: { sumEiendeler: 1400, omloepsmidler: { sumOmloepsmidler: 620 }, anleggsmidler: { sumAnleggsmidler: 780 } },
    resultatregnskapResultat: {
      ordinaertResultatFoerSkattekostnad: resultat + 10,
      aarsresultat: resultat,
      finansresultat: { nettoFinans: 21, finansinntekt: { sumFinansinntekter: 37 }, finanskostnad: { sumFinanskostnad: 16 } },
      driftsresultat: { driftsresultat: drift, driftsinntekter: { salgsinntekter: inntekter - 5, sumDriftsinntekter: inntekter }, driftskostnad: { sumDriftskostnad: inntekter - drift } },
    },
  };
}

test("velger nyeste selskapsregnskap fra ekte flerårsstruktur, og kan velge forrige år", () => {
  const svar = [
    ekteRegnskap("KONSERN", 2023, 1071, 357, 119),
    ekteRegnskap("KONSERN", 2024, 1037, 309, 88),
    ekteRegnskap("KONSERN", 2025, 1064, 253, 70),
    ekteRegnskap("SELSKAP", 2023, 724, 106, 116),
    ekteRegnskap("SELSKAP", 2024, 725, 103, 90),
    ekteRegnskap("SELSKAP", 2025, 679, 55, 40),
  ];
  const naa = parseArsregnskap(svar);
  assert.deepEqual(naa.periode, { fra: "2025-01-01", til: "2025-12-31" });
  assert.equal(naa.driftsinntekter, 679);
  assert.equal(naa.driftsresultat, 55);
  assert.equal(naa.aarsresultat, 40);
  assert.equal(naa.sumEiendeler, 1400);
  assert.equal(naa.sumEgenkapital, 480);
  assert.equal(naa.sumGjeld, 920);
  const ifjor = parseArsregnskap(svar, 2024);
  assert.equal(ifjor.periode.til, "2024-12-31");
  assert.equal(ifjor.driftsinntekter, 725);
  assert.equal(parseArsregnskap(svar, 2019), null);
});

// ---------- SAF-T ----------
import { erSaft, lesSaft } from "../lib/innblikk/saft.ts";

const SAFT = `<?xml version="1.0" encoding="UTF-8"?>
<n1:AuditFile xmlns:n1="urn:StandardAuditFile-Taxation-Financial:NO">
  <n1:Header>
    <n1:AuditFileVersion>1.30</n1:AuditFileVersion>
    <n1:SoftwareCompanyName>Testsystem AS</n1:SoftwareCompanyName>
    <n1:SoftwareID>Regnskap</n1:SoftwareID>
    <n1:Company><n1:RegistrationNumber>NO 999 888 777 MVA</n1:RegistrationNumber><n1:Name>Fjordlink Logistikk &amp; Lager AS</n1:Name></n1:Company>
    <n1:SelectionCriteria><n1:PeriodStart>10</n1:PeriodStart><n1:PeriodStartYear>2026</n1:PeriodStartYear><n1:PeriodEnd>10</n1:PeriodEnd><n1:PeriodEndYear>2026</n1:PeriodEndYear></n1:SelectionCriteria>
  </n1:Header>
  <n1:MasterFiles><n1:GeneralLedgerAccounts>
    <n1:Account><n1:AccountID>1920</n1:AccountID><n1:AccountDescription>Bank</n1:AccountDescription><n1:AccountType>GL</n1:AccountType><n1:OpeningDebitBalance>500000.00</n1:OpeningDebitBalance><n1:ClosingDebitBalance>650000.00</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>3000</n1:AccountID><n1:AccountDescription>Salgsinntekt</n1:AccountDescription><n1:OpeningCreditBalance>30000000.00</n1:OpeningCreditBalance><n1:ClosingCreditBalance>34212000.00</n1:ClosingCreditBalance></n1:Account>
    <n1:Account><n1:AccountID>40001</n1:AccountID><n1:AccountDescription>Varekjøp</n1:AccountDescription><n1:StandardAccountID>4000</n1:StandardAccountID><n1:OpeningDebitBalance>10000000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>11388000</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>5000</n1:AccountID><n1:AccountDescription>Lønn</n1:AccountDescription><n1:OpeningDebitBalance>15000000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>16700000</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>5400</n1:AccountID><n1:AccountDescription>Arbeidsgiveravgift</n1:AccountDescription><n1:OpeningDebitBalance>2000000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>2353000</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>6300</n1:AccountID><n1:AccountDescription>Leie lokale</n1:AccountDescription><n1:OpeningDebitBalance>2250000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>2500000</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>7100</n1:AccountID><n1:AccountDescription>Bilgodtgjørelse</n1:AccountDescription><n1:OpeningDebitBalance>1000000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>1180000</n1:ClosingDebitBalance></n1:Account>
    <n1:Account><n1:AccountID>8150</n1:AccountID><n1:AccountDescription>Rentekostnad</n1:AccountDescription><n1:OpeningDebitBalance>100000</n1:OpeningDebitBalance><n1:ClosingDebitBalance>112000</n1:ClosingDebitBalance></n1:Account>
  </n1:GeneralLedgerAccounts></n1:MasterFiles>
</n1:AuditFile>`;

test("leser SAF-T: firma, periode og bevegelse i perioden", () => {
  assert.equal(erSaft(SAFT), true);
  assert.equal(erSaft(SALDOBALANSE), false);
  const f = lesSaft(SAFT);
  assert.equal(f.firma, "Fjordlink Logistikk & Lager AS");
  assert.equal(f.orgnr, "999888777");
  assert.deepEqual(f.periode, { fra: "2026-10-01", til: "2026-10-31" });
  assert.equal(f.programvare, "Testsystem AS Regnskap");
  const salg = f.saldoer.find((s) => s.konto === "3000");
  assert.equal(salg.belop, -4212000);
  assert.ok(f.saldoer.some((s) => s.konto === "4000" && s.belop === 1388000), "sekssifret konto mappes via StandardAccountID");
  const n = nokkeltallFraSaldoer(f.saldoer, f.periode);
  assert.equal(n.driftsinntekter, 4212000);
  assert.equal(n.lonnskostnad, 2053000);
  assert.equal(n.driftsresultat, 341000);
});

test("SAF-T avviser filer som ikke er SAF-T", () => {
  assert.throws(() => lesSaft("<html></html>"), /SAF-T/);
});

// ---------- Bedriftsprofil fra nettside ----------
import { lesProfil, tillattUrl, tekstFarge, normHex } from "../lib/innblikk/profil.ts";

const HTML = `<!doctype html><html><head>
<title>Om oss | Fjordlink Logistikk</title>
<meta name="theme-color" content="#0B5D8C">
<link rel="apple-touch-icon" href="/ikoner/apple.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;700&display=swap">
<style>:root{--brand-accent:#F2A900} body{color:#222;background:#fff} .knapp{background:#0b5d8c} a{color:#0B5D8C} .gul{color:#f2a900}</style>
</head><body><header><a href="/"><img class="site-logo" src="/img/fjordlink.svg" alt="Fjordlink"></a></header></body></html>`;

test("leser navn, logo, farger og skrift fra nettsiden", () => {
  const p = lesProfil(HTML, "https://www.fjordlink.example/om-oss");
  assert.equal(p.navn, "Fjordlink Logistikk");
  assert.equal(p.logo, "https://www.fjordlink.example/img/fjordlink.svg");
  assert.equal(p.ikon, "https://www.fjordlink.example/ikoner/apple.png");
  assert.equal(p.primar, "#0b5d8c");
  assert.equal(p.tekstPaaPrimar, "#ffffff");
  assert.ok(p.farger.includes("#f2a900"));
  assert.ok(!p.farger.includes("#222222"), "grått er ikke merkevarefarge");
  assert.equal(p.font, "Source Sans 3");
  assert.ok(p.kilder.some((k) => k.includes("theme-color")));
});

test("profil uten theme-color bruker CSS-variabel, og kontrastfarge velges riktig", () => {
  const p = lesProfil(`<title>Bedrift AS</title><style>:root{--color-primary:#c8102e}</style>`, "https://bedrift.example");
  assert.equal(p.primar, "#c8102e");
  assert.equal(p.navn, "Bedrift AS");
  assert.equal(tekstFarge("#f2a900"), "#111111");
  assert.equal(normHex("rgb(200, 16, 46)"), "#c8102e");
});

test("profilhenting avviser interne adresser", () => {
  assert.ok(tillattUrl("bedrift.no"));
  for (const u of ["http://localhost:3000", "http://127.0.0.1", "http://192.168.1.10", "http://10.0.0.5", "file:///etc/passwd", "http://user:pw@bedrift.no", "http://169.254.169.254/latest"]) {
    assert.equal(tillattUrl(u), null, u);
  }
});

// ---------- Tallkort og notis ----------
import { lagTallkort, kroner } from "../lib/innblikk/tallkort.ts";
import { byggNotis, notisSomTekst } from "../lib/innblikk/notis.ts";

test("tallkort oversetter regnskapet og består tallsjekken", () => {
  const kort = lagTallkort({ naa: NAA, ifjor: IFJOR }, "SAF-T");
  assert.deepEqual(kort.map((k) => k.id), ["omsetning", "resultat", "lonn", "varer", "andre"]);
  const oms = kort.find((k) => k.id === "omsetning");
  assert.equal(oms.tall, "4,2 millioner kroner");
  assert.equal(oms.endring.retning, "opp");
  assert.equal(oms.kostnad, false);
  assert.equal(kort.find((k) => k.id === "lonn").kostnad, true);
  assert.match(oms.endring.tekst, /Opp 6 % fra i fjor/);
  const res = kort.find((k) => k.id === "resultat");
  assert.match(res.forklaring, /Driftsmarginen var 8,1 %/);
  assert.match(res.forklaring, /hundrelapp/);
  assert.equal(oms.periode, "oktober 2026");
  for (const k of kort) assert.equal(k.tallsjekk.ok, true, `${k.id}: ${JSON.stringify(k.tallsjekk.avvik)}`);
  assert.deepEqual(lagTallkort(null, "x"), []);
  assert.equal(kroner(341000).replace(/\s/g, " "), "341 000 kroner");
});

test("notisen deler bare det lederen har valgt, og sjekker tallene mennesker skriver", () => {
  const kort = lagTallkort({ naa: NAA, ifjor: IFJOR }, "SAF-T");
  const fakta = byggFakta({ naa: NAA, ifjor: IFJOR });
  const { notis, varsler } = byggNotis({
    bedrift: "Fjordlink", tittel: "", rytme: "hektisk", lederNavn: "Kari",
    lederTekst: "Omsetningen er 4,2 millioner kroner, og vi har ansatt 3 nye. Overskuddet er 900 000 kroner.",
    kort: [{ kort: kort[0], deling: "alle" }, { kort: kort[1], deling: "ledelsen" }, { kort: kort[2], deling: "ikke" }],
    bidrag: [{ avdeling: "Lager", navn: "Leif", tekst: "Ny truck på plass." }, { avdeling: "Salg", navn: "", tekst: "" }],
  }, fakta);
  assert.equal(notis.tittel, "Nytt fra Fjordlink");
  assert.deepEqual(notis.kort.map((k) => k.id), ["omsetning"]);
  assert.equal(notis.bidrag.length, 1);
  assert.equal(notis.hyppighet, "Flere ganger i uka");
  assert.ok(varsler.some((v) => v.tekst.includes("900 000 kroner")), "feil tall i lederens tekst flagges");
  assert.ok(!varsler.some((v) => v.tekst.includes("4,2 millioner")), "riktig tall flagges ikke");
  assert.ok(varsler.some((v) => v.tekst.includes("Venter på: Salg")));
  assert.ok(varsler.some((v) => v.tekst.includes("bare med ledelsen")));
  const tekst = notisSomTekst(notis);
  assert.match(tekst, /SLIK GÅR DET \(oktober 2026\)/);
  assert.match(tekst, /Lager \(Leif\): Ny truck på plass\./);
  assert.ok(!tekst.includes("Lønn"));
});

// ---------- Utsending ----------
import { lesMottakerliste, lesAvdelingsliste, notisSomHtml, notisSomEpostTekst, lesestatistikk, vaskNotis } from "../lib/innblikk/utsending.ts";

test("leser mottakere og avdelinger fra innlimte lister", () => {
  const { mottakere, feil } = lesMottakerliste("Leif Hansen; LEIF@bedrift.no; Lager\nSara Moe, sara@bedrift.no\n\nugyldig linje\nleif@bedrift.no; Leif igjen");
  assert.equal(mottakere.length, 2);
  assert.deepEqual(mottakere[0], { navn: "Leif Hansen", epost: "leif@bedrift.no", avdeling: "Lager" });
  assert.equal(mottakere[1].navn, "Sara Moe");
  assert.equal(feil.length, 1);
  const a = lesAvdelingsliste("Lager; Leif Hansen; leif@bedrift.no\nSalg\nkun@epost.no");
  assert.equal(a.avdelinger.length, 2);
  assert.deepEqual(a.avdelinger[1], { navn: "Salg", leder: "", epost: "" });
  assert.equal(a.feil.length, 1);
});

test("e-posten escaper innhold og har personlig lenke", () => {
  const n = { bedrift: "Fjord & Co", tittel: "Uke <49>", lederNavn: "Kari", lederTekst: "Hei <script>", kort: [], bidrag: [{ avdeling: "Lager", navn: "", tekst: "Ny truck" }], hyppighet: "Hver uke" };
  const html = notisSomHtml(n, "https://x.no/innblikk/n/1?m=abc");
  assert.ok(html.includes("Fjord &amp; Co") && html.includes("Uke &lt;49&gt;") && !html.includes("<script>"));
  assert.ok(html.includes("https://x.no/innblikk/n/1?m=abc"));
  assert.match(notisSomEpostTekst(n, "L"), /Lager: Ny truck/);
  assert.deepEqual(lesestatistikk(48, 39), { lest: 39, totalt: 48, andel: 81 });
  assert.deepEqual(lesestatistikk(0, 3), { lest: 0, totalt: 0, andel: 0 });
});

test("notis fra nettleseren vaskes før lagring", () => {
  assert.equal(vaskNotis(null), null);
  assert.equal(vaskNotis({ tittel: "  " }), null);
  const v = vaskNotis({ tittel: "Uke 49", lederTekst: "x".repeat(5000), kort: [{ id: "oms", tittel: "Omsetning", tall: "8 mill.", endring: { tekst: "Opp", retning: "hack" } }], bidrag: [{ avdeling: "Lager", tekst: "" }, { avdeling: "Salg", tekst: "Ok" }] });
  assert.equal(v.lederTekst.length, 4000);
  assert.equal(v.kort[0].endring.retning, "flat");
  assert.equal(v.bidrag.length, 1);
});

import { GRUPPER, kommunenumre, iRegion, passer, prioritet, tilRad, velg, tilCsv } from "../lib/innblikk/ringeliste.ts";

const enhet = (navn, orgnr, ansatte, kommunenummer, kode = "49.410", ekstra = {}) => ({
  navn, organisasjonsnummer: orgnr, antallAnsatte: ansatte, naeringskode1: { kode, beskrivelse: "Godstransport på vei" },
  forretningsadresse: { kommunenummer, kommune: kommunenummer === "0301" ? "OSLO" : "BÆRUM" }, ...ekstra,
});

test("ringeliste: region, filtre og ekskludering", () => {
  const k = kommunenumre(["0301", "32"]);
  assert.equal(k[0], "0301");
  assert.equal(k.length, 22);
  assert.ok(iRegion("3201", ["0301", "32"]));
  assert.ok(!iRegion("3301", ["0301", "32"]));
  const g = GRUPPER.find((x) => x.id === "ledere");
  assert.ok(passer(enhet("Frakt AS", "111111111", 120, "0301"), g, ["0301", "32"], []));
  assert.ok(!passer(enhet("Frakt AS", "111111111", 30, "0301"), g, ["0301", "32"], []), "for få ansatte");
  assert.ok(!passer(enhet("Frakt AS", "111111111", 120, "4601"), g, ["0301", "32"], []), "utenfor regionen");
  assert.ok(!passer(enhet("Frakt AS", "111111111", 120, "0301", "49.410", { konkurs: true }), g, ["0301", "32"], []));
  assert.ok(!passer(enhet("QuickShip Logistics AS", "222222222", 120, "0301"), g, ["0301", "32"], ["quickship"]));
  assert.ok(!passer(enhet("Annet AS", "333333333", 120, "0301"), g, ["0301", "32"], ["333 333 333"]));
});

test("ringeliste: prioritet, bransjespredning og CSV", () => {
  const g = GRUPPER.find((x) => x.id === "ledere");
  assert.equal(prioritet(100, g), 1);
  assert.equal(prioritet(55, g), 2);
  assert.equal(prioritet(240, g), 3);
  const rader = [];
  for (let i = 0; i < 20; i++) rader.push(tilRad(enhet(`Frakt ${i} AS`, String(100000000 + i), 100, "0301"), g, null));
  rader.push(tilRad(enhet("Renhold AS", "999999999", 80, "3201", "81.210"), g, "Kari Nordmann"));
  const valgt = velg(rader, 10);
  assert.equal(valgt.length, 4, "maks 3 per bransje når maks er 10, pluss renhold");
  assert.ok(valgt.some((r) => r.navn === "Renhold AS"));
  const csv = tilCsv([rader.at(-1), tilRad(enhet('Navn; med "tegn"', "123", 100, "0301"), g, null)]);
  assert.ok(csv.startsWith("﻿Prioritet;Gruppe;Bedrift"));
  assert.ok(csv.includes("Renhold AS;999999999;80"));
  assert.ok(csv.includes("Kari Nordmann"));
  assert.ok(csv.includes('"Navn; med ""tegn"""'));
  assert.ok(csv.includes("https://virksomhet.brreg.no/nb/oppslag/enheter/999999999"));
});

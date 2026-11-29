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

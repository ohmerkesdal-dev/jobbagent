import { NextResponse } from "next/server";
import { lesSaldobalanse, nokkeltallFraSaldoer, type KontoSaldo } from "@/lib/innblikk/ns4102";
import { erSaft, lesSaft } from "@/lib/innblikk/saft";
import { perioder, forrigeMaaned } from "@/lib/innblikk/kilder";
import { finnSignaler, lagStrategitips } from "@/lib/innblikk/strategi";
import { lagTallkort } from "@/lib/innblikk/tallkort";
import type { Enhet, Kontekst, Sammenligning } from "@/lib/innblikk/types";

export const maxDuration = 60;

// Virker uten integrasjon: regnskapsføreren limer inn saldobalansen eller laster opp SAF-T fra hvilket som helst system.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { navn?: string; maaned?: string; naa?: string; ifjor?: string; kontekst?: Kontekst; ansatte?: number }
    | null;
  if (!body?.naa?.trim()) return NextResponse.json({ feil: "Lim inn saldobalansen for perioden." }, { status: 400 });
  const maaned = body.maaned && /^\d{4}-\d{2}$/.test(body.maaned) ? body.maaned : forrigeMaaned();
  const p = perioder(maaned);
  // SAF-T bærer egen periode, firmanavn og orgnr; vanlig saldobalanse bruker valgt måned.
  const les = (tekst: string) => {
    if (!erSaft(tekst)) return { saldoer: lesSaldobalanse(tekst), periode: null, firma: null, orgnr: null };
    const f = lesSaft(tekst);
    return { saldoer: f.saldoer, periode: f.periode, firma: f.firma, orgnr: f.orgnr };
  };
  let naaFil, ifjorFil;
  try {
    naaFil = les(body.naa);
    ifjorFil = body.ifjor ? les(body.ifjor) : null;
  } catch (e) {
    return NextResponse.json({ feil: (e as Error).message }, { status: 400 });
  }
  const naaSaldo: KontoSaldo[] = naaFil.saldoer;
  if (!naaSaldo.length) return NextResponse.json({ feil: "Fant ingen kontolinjer. Første kolonne må være et firesifret kontonummer, eller last opp en SAF-T-fil." }, { status: 400 });
  const ifjorSaldo = ifjorFil?.saldoer ?? [];
  const data: Sammenligning = {
    naa: nokkeltallFraSaldoer(naaSaldo, naaFil.periode ?? p.naa),
    ifjor: ifjorSaldo.length ? nokkeltallFraSaldoer(ifjorSaldo, ifjorFil?.periode ?? p.ifjor) : null,
  };
  const enhet: Enhet = {
    orgnr: naaFil.orgnr ?? "", navn: body.navn?.trim() || naaFil.firma || "Bedriften", organisasjonsform: null, naeringskode: null,
    antallAnsatte: typeof body.ansatte === "number" ? body.ansatte : null, kommune: null, stiftelsesdato: null,
    konkurs: false, underAvvikling: false, dagligLeder: null, styreleder: null,
  };
  const signaler = finnSignaler(data, enhet, body.kontekst ?? {});
  const tips = lagStrategitips(signaler, data);
  const kilde = naaFil.periode ? "SAF-T-fil fra regnskapssystemet" : "Opplastet saldobalanse";
  const tallkort = lagTallkort(data, kilde);
  return NextResponse.json({ enhet, data, signaler, tips, tallkort, kontoer: naaSaldo.length, kilde });
}

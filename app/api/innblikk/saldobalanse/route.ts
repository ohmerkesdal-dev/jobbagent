import { NextResponse } from "next/server";
import { lesSaldobalanse, nokkeltallFraSaldoer } from "@/lib/innblikk/ns4102";
import { perioder, forrigeMaaned } from "@/lib/innblikk/kilder";
import { finnSignaler, lagStrategitips } from "@/lib/innblikk/strategi";
import { lagProveutgave } from "@/lib/innblikk/utgave";
import type { Enhet, Kontekst, Sammenligning } from "@/lib/innblikk/types";

export const maxDuration = 60;

// Virker uten integrasjon: regnskapsføreren limer inn saldobalansen fra hvilket som helst system.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { navn?: string; maaned?: string; naa?: string; ifjor?: string; kontekst?: Kontekst; ansatte?: number }
    | null;
  if (!body?.naa?.trim()) return NextResponse.json({ feil: "Lim inn saldobalansen for perioden." }, { status: 400 });
  const maaned = body.maaned && /^\d{4}-\d{2}$/.test(body.maaned) ? body.maaned : forrigeMaaned();
  const p = perioder(maaned);
  const naaSaldo = lesSaldobalanse(body.naa);
  if (!naaSaldo.length) return NextResponse.json({ feil: "Fant ingen kontolinjer. Første kolonne må være et firesifret kontonummer." }, { status: 400 });
  const ifjorSaldo = body.ifjor ? lesSaldobalanse(body.ifjor) : [];
  const data: Sammenligning = { naa: nokkeltallFraSaldoer(naaSaldo, p.naa), ifjor: ifjorSaldo.length ? nokkeltallFraSaldoer(ifjorSaldo, p.ifjor) : null };
  const enhet: Enhet = {
    orgnr: "", navn: body.navn?.trim() || "Bedriften", organisasjonsform: null, naeringskode: null,
    antallAnsatte: typeof body.ansatte === "number" ? body.ansatte : null, kommune: null, stiftelsesdato: null,
    konkurs: false, underAvvikling: false, dagligLeder: null, styreleder: null,
  };
  const signaler = finnSignaler(data, enhet, body.kontekst ?? {});
  const tips = lagStrategitips(signaler, data);
  const utgave = await lagProveutgave(enhet, data, signaler, tips);
  return NextResponse.json({ enhet, data, signaler, tips, utgave, kontoer: naaSaldo.length, kilde: "Opplastet saldobalanse" });
}

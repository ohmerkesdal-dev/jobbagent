import { NextResponse } from "next/server";
import { gyldigOrgnr, hentArsregnskap, hentEnhet } from "@/lib/innblikk/brreg";
import { finnSignaler, lagStrategitips } from "@/lib/innblikk/strategi";
import { lagProveutgave } from "@/lib/innblikk/utgave";
import type { Kontekst, Sammenligning } from "@/lib/innblikk/types";

export const maxDuration = 60;

// Prøveutgave av offentlige data: Enhetsregisteret og siste årsregnskap fra Regnskapsregisteret.
export async function GET(req: Request, { params }: { params: Promise<{ orgnr: string }> }) {
  const { orgnr: raa } = await params;
  const orgnr = raa.replace(/\s/g, "");
  if (!gyldigOrgnr(orgnr)) {
    return NextResponse.json({ feil: "Organisasjonsnummeret er ugyldig. Det skal ha 9 siffer og riktig kontrollsiffer." }, { status: 400 });
  }
  const url = new URL(req.url);
  const kontekst: Kontekst = {
    omstilling: url.searchParams.get("omstilling") === "1",
    andelUtenlandske: url.searchParams.has("utenlandske") ? Number(url.searchParams.get("utenlandske")) / 100 : undefined,
    flereLokasjoner: url.searchParams.get("lokasjoner") === "1",
  };
  try {
    const [enhet, regnskap] = await Promise.all([hentEnhet(orgnr), hentArsregnskap(orgnr)]);
    if (!enhet) return NextResponse.json({ feil: "Fant ingen enhet med dette organisasjonsnummeret." }, { status: 404 });
    const data: Sammenligning | null = regnskap.naa ? { naa: regnskap.naa, ifjor: regnskap.ifjor } : null;
    const signaler = finnSignaler(data, enhet, kontekst);
    const tips = lagStrategitips(signaler, data);
    const utgave = await lagProveutgave(enhet, data, signaler, tips);
    return NextResponse.json({ enhet, data, signaler, tips, utgave, kilde: "Brønnøysundregistrene (årsregnskap)" });
  } catch (e) {
    return NextResponse.json(
      { feil: `Fikk ikke kontakt med Brønnøysundregistrene. Sjekk at data.brreg.no er tillatt i nettverket. (${(e as Error).message})` },
      { status: 502 },
    );
  }
}

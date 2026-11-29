import { NextResponse } from "next/server";
import { hentBedriftForToken, supabase } from "@/lib/bedrift-server";
import type { DeltakerRad } from "@/lib/bedrift-types";

type InnsjekkJoin = {
  id: string;
  drommearbeidsgiver: boolean;
  notat: string | null;
  sjekket_inn: string;
  deltakere: {
    id: string;
    navn: string;
    epost: string;
    studiested: string | null;
    studieretning: string | null;
    aarstrinn: string | null;
    interesser: string | null;
    drommerolle: string | null;
  };
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await params;
  const bedrift = await hentBedriftForToken(token);
  if (!bedrift) {
    return NextResponse.json({ error: "Fant ikke bedriften." }, { status: 404 });
  }

  const db = supabase();
  const { data: arrangement, error } = await db
    .from("arrangementer")
    .select("id, tittel, type, dato, internship_beskrivelse, innsjekk_kode, opprettet")
    .eq("id", id)
    .eq("bedrift_id", bedrift.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!arrangement) {
    return NextResponse.json({ error: "Fant ikke arrangementet." }, { status: 404 });
  }

  const { data: rader, error: feil } = await db
    .from("innsjekker")
    .select(
      "id, drommearbeidsgiver, notat, sjekket_inn, deltakere(id, navn, epost, studiested, studieretning, aarstrinn, interesser, drommerolle)",
    )
    .eq("arrangement_id", id)
    .order("sjekket_inn", { ascending: false })
    .returns<InnsjekkJoin[]>();
  if (feil) return NextResponse.json({ error: feil.message }, { status: 500 });

  const deltakerIder = (rader ?? []).map((r) => r.deltakere.id);
  const antall = new Map<string, number>();
  if (deltakerIder.length > 0) {
    const { data: alle, error: f2 } = await db
      .from("innsjekker")
      .select("deltaker_id")
      .in("deltaker_id", deltakerIder);
    if (f2) return NextResponse.json({ error: f2.message }, { status: 500 });
    for (const r of alle ?? []) antall.set(r.deltaker_id, (antall.get(r.deltaker_id) ?? 0) + 1);
  }

  const deltakere: DeltakerRad[] = (rader ?? []).map((r) => ({
    innsjekk_id: r.id,
    deltaker_id: r.deltakere.id,
    navn: r.deltakere.navn,
    epost: r.deltakere.epost,
    studiested: r.deltakere.studiested,
    studieretning: r.deltakere.studieretning,
    aarstrinn: r.deltakere.aarstrinn,
    interesser: r.deltakere.interesser,
    drommerolle: r.deltakere.drommerolle,
    drommearbeidsgiver: r.drommearbeidsgiver,
    notat: r.notat,
    sjekket_inn: r.sjekket_inn,
    antall_arrangementer: antall.get(r.deltakere.id) ?? 1,
  }));

  return NextResponse.json({ bedrift, arrangement, deltakere });
}

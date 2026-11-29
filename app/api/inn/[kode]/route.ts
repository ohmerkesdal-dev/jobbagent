import { NextResponse } from "next/server";
import { supabase, tekst } from "@/lib/bedrift-server";

type ArrangementMedBedrift = {
  id: string;
  tittel: string;
  type: string;
  dato: string | null;
  bedrift_id: string;
  bedrifter: { navn: string };
};

async function hentArrangement(kode: string) {
  const { data, error } = await supabase()
    .from("arrangementer")
    .select("id, tittel, type, dato, bedrift_id, bedrifter(navn)")
    .eq("innsjekk_kode", kode)
    .returns<ArrangementMedBedrift[]>()
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function GET(_req: Request, { params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  const a = await hentArrangement(kode);
  if (!a) return NextResponse.json({ error: "Fant ikke arrangementet." }, { status: 404 });
  return NextResponse.json({
    tittel: a.tittel,
    type: a.type,
    dato: a.dato,
    bedrift: a.bedrifter.navn,
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  const a = await hentArrangement(kode);
  if (!a) return NextResponse.json({ error: "Fant ikke arrangementet." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const navn = tekst(body?.navn, 120);
  const epost = tekst(body?.epost, 200).toLowerCase();
  if (!navn || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost)) {
    return NextResponse.json({ error: "Fyll inn navn og en gyldig e-postadresse." }, { status: 400 });
  }
  if (body?.samtykke !== true) {
    return NextResponse.json({ error: "Du må samtykke for å sjekke inn." }, { status: 400 });
  }

  const db = supabase();
  const naa = new Date().toISOString();
  const { data: deltaker, error } = await db
    .from("deltakere")
    .upsert(
      {
        bedrift_id: a.bedrift_id,
        epost,
        navn,
        studiested: tekst(body?.studiested, 150) || null,
        studieretning: tekst(body?.studieretning, 150) || null,
        aarstrinn: tekst(body?.aarstrinn, 50) || null,
        interesser: tekst(body?.interesser, 1000) || null,
        drommerolle: tekst(body?.drommerolle, 200) || null,
        samtykke_tidspunkt: naa,
        oppdatert: naa,
      },
      { onConflict: "bedrift_id,epost" },
    )
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { error: feil } = await db.from("innsjekker").upsert(
    {
      arrangement_id: a.id,
      deltaker_id: deltaker.id,
      drommearbeidsgiver: body?.drommearbeidsgiver === true,
    },
    { onConflict: "arrangement_id,deltaker_id" },
  );
  if (feil) return NextResponse.json({ error: feil.message }, { status: 500 });

  return NextResponse.json({ ok: true, bedrift: a.bedrifter.navn });
}

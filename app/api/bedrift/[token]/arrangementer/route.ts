import { NextResponse } from "next/server";
import { hentBedriftForToken, lagInnsjekkKode, supabase, tekst } from "@/lib/bedrift-server";
import { ARRANGEMENT_TYPER } from "@/lib/bedrift-types";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const bedrift = await hentBedriftForToken(token);
  if (!bedrift) {
    return NextResponse.json({ error: "Fant ikke bedriften." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const tittel = tekst(body?.tittel, 150);
  const type = ARRANGEMENT_TYPER.find((t) => t.verdi === body?.type)?.verdi;
  const dato = /^\d{4}-\d{2}-\d{2}$/.test(body?.dato ?? "") ? body.dato : null;
  if (!tittel || !type) {
    return NextResponse.json({ error: "Tittel og type må fylles ut." }, { status: 400 });
  }

  const { data, error } = await supabase()
    .from("arrangementer")
    .insert({
      bedrift_id: bedrift.id,
      tittel,
      type,
      dato,
      internship_beskrivelse: tekst(body?.internship_beskrivelse, 3000) || null,
      innsjekk_kode: lagInnsjekkKode(),
    })
    .select("id")
    .single();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ id: data.id });
}

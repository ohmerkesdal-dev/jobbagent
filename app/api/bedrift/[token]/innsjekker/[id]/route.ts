import { NextResponse } from "next/server";
import { hentBedriftForToken, supabase, tekst } from "@/lib/bedrift-server";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await params;
  const bedrift = await hentBedriftForToken(token);
  if (!bedrift) {
    return NextResponse.json({ error: "Fant ikke bedriften." }, { status: 404 });
  }

  const db = supabase();
  const { data: rad, error } = await db
    .from("innsjekker")
    .select("id, arrangementer!inner(bedrift_id)")
    .eq("id", id)
    .eq("arrangementer.bedrift_id", bedrift.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!rad) return NextResponse.json({ error: "Fant ikke innsjekken." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const { error: feil } = await db
    .from("innsjekker")
    .update({ notat: tekst(body?.notat, 2000) || null })
    .eq("id", id);
  if (feil) return NextResponse.json({ error: feil.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

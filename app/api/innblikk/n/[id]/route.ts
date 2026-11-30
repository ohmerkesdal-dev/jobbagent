import { NextResponse } from "next/server";
import { supabase } from "@/lib/innblikk/server";

// Spørsmål fra en ansatt til notisen. Mottakerkoden er valgfri, så spørsmålet kan sendes anonymt.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { tekst?: string; m?: string; anonym?: boolean } | null;
  const tekst = body?.tekst?.trim().slice(0, 1000);
  if (!tekst) return NextResponse.json({ feil: "Skriv spørsmålet ditt først." }, { status: 400 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ feil: "Fant ikke notisen." }, { status: 404 });
  try {
    const db = supabase();
    const { data: utgave } = await db.from("innblikk_utgaver").select("id, bedrift_id").eq("id", id).maybeSingle();
    if (!utgave) return NextResponse.json({ feil: "Fant ikke notisen." }, { status: 404 });
    let mottaker_id: string | null = null;
    if (body?.m && !body.anonym) {
      const { data } = await db.from("innblikk_mottakere").select("id").eq("lese_token", body.m).eq("bedrift_id", utgave.bedrift_id).maybeSingle();
      mottaker_id = data?.id ?? null;
    }
    const { error } = await db.from("innblikk_sporsmal").insert({ utgave_id: id, mottaker_id, tekst });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke sendt spørsmålet: ${(e as Error).message}` }, { status: 500 });
  }
}

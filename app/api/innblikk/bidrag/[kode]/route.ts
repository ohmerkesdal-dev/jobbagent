import { NextResponse } from "next/server";
import { supabase } from "@/lib/innblikk/server";

type Ctx = { params: Promise<{ kode: string }> };

async function finnAvdeling(kode: string) {
  if (!kode || kode.length < 16) return null;
  const { data, error } = await supabase().from("innblikk_avdelinger")
    .select("id, navn, leder_navn, innblikk_bedrifter(navn)").eq("bidrag_token", kode).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Avdelingslederens side: hvilken avdeling, og siste bidrag som ikke er sendt ennå.
export async function GET(_req: Request, { params }: Ctx) {
  const { kode } = await params;
  try {
    const a = await finnAvdeling(kode);
    if (!a) return NextResponse.json({ feil: "Lenken er ikke gyldig lenger. Be lederen om en ny." }, { status: 404 });
    const { data } = await supabase().from("innblikk_bidrag").select("tekst").eq("avdeling_id", a.id).is("brukt_i", null).order("opprettet", { ascending: false }).limit(1).maybeSingle();
    const bedrift = (a.innblikk_bedrifter as unknown as { navn: string } | null)?.navn ?? "";
    return NextResponse.json({ avdeling: a.navn, leder: a.leder_navn, bedrift, tekst: data?.tekst ?? "" });
  } catch (e) {
    return NextResponse.json({ feil: `Noe gikk galt: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  const { kode } = await params;
  const body = (await req.json().catch(() => null)) as { tekst?: string } | null;
  const tekst = body?.tekst?.trim().slice(0, 1200);
  if (!tekst) return NextResponse.json({ feil: "Skriv noen setninger først." }, { status: 400 });
  try {
    const a = await finnAvdeling(kode);
    if (!a) return NextResponse.json({ feil: "Lenken er ikke gyldig lenger. Be lederen om en ny." }, { status: 404 });
    const db = supabase();
    // Ett bidrag per runde: et nytt bidrag erstatter det forrige som ikke er sendt.
    const r1 = await db.from("innblikk_bidrag").delete().eq("avdeling_id", a.id).is("brukt_i", null);
    if (r1.error) throw new Error(r1.error.message);
    const r2 = await db.from("innblikk_bidrag").insert({ avdeling_id: a.id, tekst });
    if (r2.error) throw new Error(r2.error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke lagret: ${(e as Error).message}` }, { status: 500 });
  }
}

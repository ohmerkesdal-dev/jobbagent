import { NextResponse } from "next/server";
import { hentBedriftForToken, supabase, tekst } from "@/lib/bedrift-server";
import { genererBrief, hentDatagrunnlag } from "@/lib/kompetansebrief";
import type { BriefInput } from "@/lib/bedrift-types";

export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const bedrift = await hentBedriftForToken(token);
  if (!bedrift) {
    return NextResponse.json({ error: "Fant ikke bedriften." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const input: BriefInput = {
    bransje: tekst(body?.bransje, 200),
    lokasjon: tekst(body?.lokasjon, 200),
    antall_ansatte: tekst(body?.antall_ansatte, 50),
    dagens_kompetanse: tekst(body?.dagens_kompetanse, 3000),
    planer: tekst(body?.planer, 3000),
    roller: tekst(body?.roller, 500),
    konkurrenter: Array.isArray(body?.konkurrenter)
      ? body.konkurrenter.map((k: unknown) => tekst(k, 100)).filter(Boolean).slice(0, 5)
      : [],
  };
  if (!input.bransje) {
    return NextResponse.json({ error: "Bransje mangler." }, { status: 400 });
  }

  try {
    const datagrunnlag = await hentDatagrunnlag(bedrift.navn, input);
    const brief = await genererBrief(bedrift.navn, input, datagrunnlag);
    const { data, error } = await supabase()
      .from("kompetansebriefer")
      .insert({ bedrift_id: bedrift.id, input, datagrunnlag, brief })
      .select("id, input, datagrunnlag, brief, opprettet")
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ brief: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Ukjent feil" },
      { status: 500 },
    );
  }
}

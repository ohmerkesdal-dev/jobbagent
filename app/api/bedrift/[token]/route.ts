import { NextResponse } from "next/server";
import { hentBedriftForToken, supabase } from "@/lib/bedrift-server";
import type { ArrangementMedAntall } from "@/lib/bedrift-types";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const bedrift = await hentBedriftForToken(token);
  if (!bedrift) {
    return NextResponse.json({ error: "Fant ikke bedriften." }, { status: 404 });
  }

  const db = supabase();
  const [arr, brief] = await Promise.all([
    db
      .from("arrangementer")
      .select("id, tittel, type, dato, internship_beskrivelse, innsjekk_kode, opprettet, innsjekker(count)")
      .eq("bedrift_id", bedrift.id)
      .order("opprettet", { ascending: false }),
    db
      .from("kompetansebriefer")
      .select("id, input, datagrunnlag, brief, opprettet")
      .eq("bedrift_id", bedrift.id)
      .order("opprettet", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (arr.error || brief.error) {
    return NextResponse.json({ error: (arr.error ?? brief.error)!.message }, { status: 500 });
  }

  const arrangementer: ArrangementMedAntall[] = (arr.data ?? []).map(({ innsjekker, ...a }) => ({
    ...a,
    antall_innsjekker: (innsjekker as unknown as { count: number }[])[0]?.count ?? 0,
  }));

  return NextResponse.json({ bedrift, arrangementer, siste_brief: brief.data });
}

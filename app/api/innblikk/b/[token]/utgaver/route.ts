import { NextResponse } from "next/server";
import { grunnUrl, hentBedrift, sendEposter, supabase } from "@/lib/innblikk/server";
import { emne, notisSomEpostTekst, notisSomHtml, vaskNotis } from "@/lib/innblikk/utsending";

export const maxDuration = 60;

// Lagrer notisen, markerer avdelingenes bidrag som brukt og sender en personlig lenke til hver mottaker.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = (await req.json().catch(() => null)) as { notis?: unknown } | null;
  const notis = vaskNotis(body?.notis);
  if (!notis) return NextResponse.json({ feil: "Notisen mangler overskrift eller innhold." }, { status: 400 });
  try {
    const bedrift = await hentBedrift(token);
    if (!bedrift) return NextResponse.json({ feil: "Fant ikke bedriften. Sjekk lenken." }, { status: 404 });
    const db = supabase();
    const { data: mottakere, error } = await db.from("innblikk_mottakere").select("navn, epost, lese_token").eq("bedrift_id", bedrift.id).eq("aktiv", true);
    if (error) throw new Error(error.message);
    if (!mottakere?.length) return NextResponse.json({ feil: "Legg inn mottakerne først." }, { status: 400 });

    const { data: utgave, error: e2 } = await db.from("innblikk_utgaver")
      .insert({ bedrift_id: bedrift.id, tittel: notis.tittel, notis: { ...notis, bedrift: bedrift.navn }, antall_mottakere: mottakere.length })
      .select("id").single();
    if (e2) throw new Error(e2.message);

    const { data: avd } = await db.from("innblikk_avdelinger").select("id").eq("bedrift_id", bedrift.id);
    const ids = (avd ?? []).map((a) => a.id);
    if (ids.length) await db.from("innblikk_bidrag").update({ brukt_i: utgave.id }).in("avdeling_id", ids).is("brukt_i", null);

    const base = grunnUrl(req);
    const lenker = mottakere.map((m) => ({ navn: m.navn, epost: m.epost, lenke: `${base}/innblikk/n/${utgave.id}?m=${m.lese_token}` }));
    const svar = await sendEposter(lenker.map((l) => ({ til: l.epost, emne: emne(notis), html: notisSomHtml({ ...notis, bedrift: bedrift.navn }, l.lenke), tekst: notisSomEpostTekst(notis, l.lenke) })));
    if (svar.feil) return NextResponse.json({ feil: svar.feil, utgave: utgave.id, lenker }, { status: 502 });
    return NextResponse.json({ utgave: utgave.id, sendt: svar.sendt, manuelt: svar.manuelt, lenker: svar.manuelt ? lenker : [] });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke sendt notisen: ${(e as Error).message}` }, { status: 500 });
  }
}

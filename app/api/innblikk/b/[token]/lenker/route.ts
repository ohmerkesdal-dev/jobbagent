import { NextResponse } from "next/server";
import { grunnUrl, hentBedrift, sendEposter, supabase } from "@/lib/innblikk/server";
import { esc } from "@/lib/innblikk/utsending";

// Sender hver avdelingsleder sin lenke for å skrive dagens bidrag til notisen.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const bedrift = await hentBedrift(token);
    if (!bedrift) return NextResponse.json({ feil: "Fant ikke bedriften. Sjekk lenken." }, { status: 404 });
    const { data, error } = await supabase().from("innblikk_avdelinger").select("navn, leder_navn, leder_epost, bidrag_token").eq("bedrift_id", bedrift.id);
    if (error) throw new Error(error.message);
    const base = grunnUrl(req);
    const lenker = (data ?? []).map((a) => ({ avdeling: a.navn, navn: a.leder_navn, epost: a.leder_epost, lenke: `${base}/innblikk/bidrag/${a.bidrag_token}` }));
    if (!lenker.length) return NextResponse.json({ feil: "Legg inn avdelingene først." }, { status: 400 });
    const medEpost = lenker.filter((l) => l.epost);
    const svar = await sendEposter(medEpost.map((l) => {
      const tekst = `Hei${l.navn ? ` ${l.navn}` : ""}!\n\nHva er det viktigste fra ${l.avdeling.toLowerCase()} denne uka? To eller tre setninger holder. Det kommer med i notisen til alle ansatte i ${bedrift.navn}.\n\nSkriv her: ${l.lenke}`;
      return {
        til: l.epost,
        emne: `Hva er det viktigste fra ${l.avdeling.toLowerCase()} denne uka?`,
        tekst,
        html: `<p style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">${esc(tekst.split("\n\nSkriv her:")[0]).replace(/\n/g, "<br>")}</p><p><a href="${esc(l.lenke)}" style="display:inline-block;background:#0e5a52;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-family:Arial,sans-serif;font-weight:bold">Skriv bidraget</a></p>`,
      };
    }));
    if (svar.feil) return NextResponse.json({ feil: svar.feil, lenker }, { status: 502 });
    return NextResponse.json({ sendt: svar.sendt, manuelt: svar.manuelt, lenker, utenEpost: lenker.filter((l) => !l.epost).map((l) => l.avdeling) });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke sendt lenkene: ${(e as Error).message}` }, { status: 500 });
  }
}

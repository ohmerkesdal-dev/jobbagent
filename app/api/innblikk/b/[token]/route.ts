import { NextResponse } from "next/server";
import { hentBedrift, nyttToken, supabase } from "@/lib/innblikk/server";
import { lesAvdelingsliste, lesMottakerliste, lesestatistikk } from "@/lib/innblikk/utsending";

type Ctx = { params: Promise<{ token: string }> };

// Alt redaksjonsrommet trenger: mottakere, avdelinger, nye bidrag og sendte notiser med lesing og spørsmål.
export async function GET(_req: Request, { params }: Ctx) {
  const { token } = await params;
  try {
    const bedrift = await hentBedrift(token);
    if (!bedrift) return NextResponse.json({ feil: "Fant ikke bedriften. Sjekk lenken." }, { status: 404 });
    const db = supabase();
    const [mot, avd, utg] = await Promise.all([
      db.from("innblikk_mottakere").select("navn, epost, avdeling").eq("bedrift_id", bedrift.id).eq("aktiv", true).order("navn"),
      db.from("innblikk_avdelinger").select("id, navn, leder_navn, leder_epost, bidrag_token").eq("bedrift_id", bedrift.id).order("navn"),
      db.from("innblikk_utgaver").select("id, tittel, antall_mottakere, sendt, innblikk_lesinger(count), innblikk_sporsmal(tekst, opprettet)").eq("bedrift_id", bedrift.id).order("sendt", { ascending: false }).limit(12),
    ]);
    const feil = mot.error ?? avd.error ?? utg.error;
    if (feil) throw new Error(feil.message);
    const avdIds = (avd.data ?? []).map((a) => a.id);
    const bid = avdIds.length
      ? await db.from("innblikk_bidrag").select("avdeling_id, tekst, opprettet").in("avdeling_id", avdIds).is("brukt_i", null).order("opprettet", { ascending: false })
      : { data: [], error: null };
    if (bid.error) throw new Error(bid.error.message);
    const siste = new Map<string, { tekst: string; opprettet: string }>();
    for (const b of bid.data ?? []) if (!siste.has(b.avdeling_id)) siste.set(b.avdeling_id, { tekst: b.tekst, opprettet: b.opprettet });
    return NextResponse.json({
      bedrift: { navn: bedrift.navn },
      mottakere: mot.data ?? [],
      avdelinger: (avd.data ?? []).map((a) => ({ navn: a.navn, leder: a.leder_navn, epost: a.leder_epost, kode: a.bidrag_token, bidrag: siste.get(a.id) ?? null })),
      utgaver: (utg.data ?? []).map((u) => {
        const lest = (u.innblikk_lesinger as unknown as { count: number }[])[0]?.count ?? 0;
        return { id: u.id, tittel: u.tittel, sendt: u.sendt, ...lesestatistikk(u.antall_mottakere, lest), sporsmal: (u.innblikk_sporsmal as { tekst: string; opprettet: string }[]) ?? [] };
      }),
    });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke hentet data: ${(e as Error).message}` }, { status: 500 });
  }
}

// Lagrer mottakerlisten og avdelingene. Eksisterende personer og avdelinger beholder lenkene sine.
export async function PUT(req: Request, { params }: Ctx) {
  const { token } = await params;
  const body = (await req.json().catch(() => null)) as { mottakere?: string; avdelinger?: string } | null;
  try {
    const bedrift = await hentBedrift(token);
    if (!bedrift) return NextResponse.json({ feil: "Fant ikke bedriften. Sjekk lenken." }, { status: 404 });
    const db = supabase();
    const advarsler: string[] = [];

    if (typeof body?.mottakere === "string") {
      const { mottakere, feil } = lesMottakerliste(body.mottakere);
      advarsler.push(...feil);
      const { data: finnes, error } = await db.from("innblikk_mottakere").select("id, epost").eq("bedrift_id", bedrift.id);
      if (error) throw new Error(error.message);
      const kjente = new Map((finnes ?? []).map((m) => [m.epost, m.id]));
      const nye = mottakere.filter((m) => !kjente.has(m.epost)).map((m) => ({ ...m, bedrift_id: bedrift.id, lese_token: nyttToken(18) }));
      if (nye.length) { const r = await db.from("innblikk_mottakere").insert(nye); if (r.error) throw new Error(r.error.message); }
      for (const m of mottakere.filter((x) => kjente.has(x.epost))) {
        const r = await db.from("innblikk_mottakere").update({ navn: m.navn, avdeling: m.avdeling, aktiv: true }).eq("id", kjente.get(m.epost)!);
        if (r.error) throw new Error(r.error.message);
      }
      const behold = new Set(mottakere.map((m) => m.epost));
      const fjern = (finnes ?? []).filter((m) => !behold.has(m.epost)).map((m) => m.id);
      if (fjern.length) { const r = await db.from("innblikk_mottakere").update({ aktiv: false }).in("id", fjern); if (r.error) throw new Error(r.error.message); }
    }

    if (typeof body?.avdelinger === "string") {
      const { avdelinger, feil } = lesAvdelingsliste(body.avdelinger);
      advarsler.push(...feil);
      const { data: finnes, error } = await db.from("innblikk_avdelinger").select("id, navn").eq("bedrift_id", bedrift.id);
      if (error) throw new Error(error.message);
      const kjente = new Map((finnes ?? []).map((a) => [a.navn.toLowerCase(), a.id]));
      for (const a of avdelinger) {
        const id = kjente.get(a.navn.toLowerCase());
        const r = id
          ? await db.from("innblikk_avdelinger").update({ navn: a.navn, leder_navn: a.leder, leder_epost: a.epost }).eq("id", id)
          : await db.from("innblikk_avdelinger").insert({ bedrift_id: bedrift.id, navn: a.navn, leder_navn: a.leder, leder_epost: a.epost, bidrag_token: nyttToken(18) });
        if (r.error) throw new Error(r.error.message);
      }
      const behold = new Set(avdelinger.map((a) => a.navn.toLowerCase()));
      const fjern = (finnes ?? []).filter((a) => !behold.has(a.navn.toLowerCase())).map((a) => a.id);
      if (fjern.length) { const r = await db.from("innblikk_avdelinger").delete().in("id", fjern); if (r.error) throw new Error(r.error.message); }
    }
    return NextResponse.json({ ok: true, advarsler });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke lagret: ${(e as Error).message}` }, { status: 500 });
  }
}

import { supabase } from "@/lib/innblikk/server";
import type { Notis } from "@/lib/innblikk/notis";
import { SporsmalSkjema } from "./SporsmalSkjema";

export const dynamic = "force-dynamic";

// Notisen slik den ansatte leser den. Når siden åpnes fra en personlig lenke, registreres det at den er lest.
export default async function NotisPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const { id } = await params;
  const { m } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <Mangler />;
  let utgave: { id: string; bedrift_id: string; notis: unknown; sendt: string } | null = null;
  try {
    const db = supabase();
    const r = await db.from("innblikk_utgaver").select("id, bedrift_id, notis, sendt").eq("id", id).maybeSingle();
    utgave = r.data;
    if (utgave && m) {
      const { data: mottaker } = await db.from("innblikk_mottakere").select("id").eq("lese_token", m).eq("bedrift_id", utgave.bedrift_id).maybeSingle();
      if (mottaker) await db.from("innblikk_lesinger").upsert({ utgave_id: id, mottaker_id: mottaker.id }, { onConflict: "utgave_id,mottaker_id", ignoreDuplicates: true });
    }
  } catch {
    return <Mangler tekst="Notisen er ikke tilgjengelig akkurat nå. Prøv igjen om litt." />;
  }
  if (!utgave) return <Mangler />;

  const n = utgave.notis as Notis;
  const farge = (r: string, kostnad: boolean) => (kostnad ? "text-zinc-500" : r === "opp" ? "text-emerald-700" : r === "ned" ? "text-amber-700" : "text-zinc-500");
  return (
    <main className="mx-auto max-w-xl px-0 py-0 sm:px-5 sm:py-8">
      <article className="overflow-hidden bg-white sm:rounded-3xl sm:border sm:border-zinc-200">
        <header className="bg-emerald-800 px-5 py-5 text-white">
          <p className="text-xs opacity-80">{n.bedrift} · {new Date(utgave.sendt).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" })}</p>
          <h1 className="mt-1 text-2xl font-bold leading-snug">{n.tittel}</h1>
        </header>
        <div className="space-y-6 px-5 py-5 text-[16px] leading-relaxed text-zinc-800">
          {n.lederTekst && (
            <section>
              <p className="whitespace-pre-line">{n.lederTekst}</p>
              {n.lederNavn && <p className="mt-1 text-sm text-zinc-500">{n.lederNavn}</p>}
            </section>
          )}
          {n.kort?.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Slik går det · {n.kort[0].periode}</h2>
              <div className="mt-2 space-y-3">
                {n.kort.map((k) => (
                  <div key={k.id} className="rounded-xl bg-zinc-50 p-4">
                    <p className="font-semibold text-zinc-600">{k.tittel}: <span className="text-zinc-950">{k.tall}</span></p>
                    {k.endring && <p className={`text-sm font-medium ${farge(k.endring.retning, k.kostnad)}`}>{k.endring.tekst}</p>}
                    <p className="mt-1">{k.forklaring}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          {n.bidrag?.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Fra avdelingene</h2>
              <div className="mt-2 space-y-3">
                {n.bidrag.map((b, i) => (
                  <p key={i}><span className="font-semibold">{b.avdeling}</span>{b.navn ? <span className="text-zinc-500"> · {b.navn}</span> : null}<br />{b.tekst}</p>
                ))}
              </div>
            </section>
          )}
          <SporsmalSkjema id={id} m={m ?? ""} />
        </div>
      </article>
      <p className="px-5 py-4 text-center text-xs text-zinc-400">Sendt med Innblikk</p>
    </main>
  );
}

function Mangler({ tekst = "Fant ikke notisen. Lenken kan være feil eller gammel." }: { tekst?: string }) {
  return <main className="mx-auto max-w-lg px-5 py-10"><p className="rounded-2xl bg-zinc-100 px-4 py-3 text-zinc-700">{tekst}</p></main>;
}

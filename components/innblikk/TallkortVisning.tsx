"use client";

import type { Tallkort } from "@/lib/innblikk/tallkort";

const OK = "bg-emerald-50 text-emerald-800 ring-emerald-200";
const FEIL = "bg-red-50 text-red-800 ring-red-200";

export function TallkortVisning({ kort }: { kort: Tallkort[] }) {
  if (!kort.length) return null;
  const ok = kort.every((k) => k.tallsjekk.ok);
  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Tallkort til de ansatte · {kort[0].periode}</p>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ok ? OK : FEIL}`}>
          {ok ? "✓ Alle tall stemmer med regnskapet" : "✗ Noen tall stemmer ikke"}
        </span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {kort.map((k) => (
          <div key={k.id} className="rounded-2xl border border-zinc-200 p-4">
            <p className="text-sm font-semibold text-zinc-500">{k.tittel}</p>
            <p className="mt-1 text-xl font-bold text-zinc-950">{k.tall}</p>
            {k.endring && <p className={`mt-1 text-sm font-medium ${k.kostnad ? "text-zinc-500" : k.endring.retning === "opp" ? "text-emerald-700" : k.endring.retning === "ned" ? "text-amber-700" : "text-zinc-500"}`}>{k.endring.tekst}</p>}
            <p className="mt-2 text-[15px] leading-relaxed text-zinc-700">{k.forklaring}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-zinc-400">Kilde: {kort[0].kilde}. Tallkortene lages av regnskapet uten KI, og lederen velger hvilke som deles i notisen.</p>
    </div>
  );
}

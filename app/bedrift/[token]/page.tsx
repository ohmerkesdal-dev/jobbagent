"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import {
  ARRANGEMENT_TYPER,
  BEDRIFT_TOKEN_KEY,
  type ArrangementMedAntall,
  type ArrangementType,
  type Bedrift,
  type LagretBrief,
} from "@/lib/bedrift-types";

type Data = { bedrift: Bedrift; arrangementer: ArrangementMedAntall[]; siste_brief: LagretBrief | null };

export default function BedriftDashbord() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [feil, setFeil] = useState("");
  const [tittel, setTittel] = useState("");
  const [type, setType] = useState<ArrangementType>("besoksdag");
  const [dato, setDato] = useState("");
  const [internship, setInternship] = useState("");
  const [oppretter, setOppretter] = useState(false);

  const last = useCallback(async () => {
    const res = await fetch(`/api/bedrift/${token}`);
    const json = await res.json();
    if (!res.ok) {
      setFeil(json.error ?? "Noe gikk galt.");
      return;
    }
    setData(json);
    try {
      localStorage.setItem(BEDRIFT_TOKEN_KEY, token);
    } catch {}
  }, [token]);

  useEffect(() => {
    last();
  }, [last]);

  async function opprettArrangement(e: React.FormEvent) {
    e.preventDefault();
    setOppretter(true);
    const res = await fetch(`/api/bedrift/${token}/arrangementer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tittel, type, dato, internship_beskrivelse: internship }),
    });
    const json = await res.json();
    setOppretter(false);
    if (!res.ok) {
      setFeil(json.error ?? "Noe gikk galt.");
      return;
    }
    router.push(`/bedrift/${token}/arrangement/${json.id}`);
  }

  if (feil && !data) return <main className="mx-auto max-w-3xl px-5 py-14 text-red-600">{feil}</main>;
  if (!data) return <main className="mx-auto max-w-3xl px-5 py-14 text-zinc-500">Laster…</main>;

  const brief = data.siste_brief;

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{data.bedrift.navn}</h1>
      <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900">
        Lenken til denne siden er nøkkelen deres. Lagre den som bokmerke og del den bare med
        kolleger som skal ha tilgang.
      </p>

      <section className="mt-8 rounded-3xl border border-zinc-200 p-6">
        <h2 className="text-lg font-semibold">Kompetansebrief</h2>
        {brief ? (
          <>
            <p className="mt-2 text-sm text-zinc-700">{brief.brief.sammendrag}</p>
            <p className="mt-2 text-xs text-zinc-400">
              Laget {new Date(brief.opprettet).toLocaleDateString("nb-NO")}
            </p>
            <Link href={`/bedrift/${token}/kompetansebrief`} className={`${buttonPrimary} mt-4`}>
              Se hele briefen
            </Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-600">
              Hvilken kompetanse mangler dere de neste årene, hva gjør konkurrentene, og hvor bør
              dere være til stede for å møte de riktige studentene?
            </p>
            <Link href={`/bedrift/${token}/kompetansebrief`} className={`${buttonPrimary} mt-4`}>
              Lag kompetansebrief
            </Link>
          </>
        )}
      </section>

      <section className="mt-6 rounded-3xl border border-zinc-200 p-6">
        <h2 className="text-lg font-semibold">Arrangementer</h2>
        {data.arrangementer.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">Ingen arrangementer ennå.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {data.arrangementer.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/bedrift/${token}/arrangement/${a.id}`}
                  className="flex items-center justify-between py-3 hover:text-emerald-700"
                >
                  <span>
                    <span className="font-medium">{a.tittel}</span>
                    <span className="ml-2 text-xs text-zinc-400">
                      {ARRANGEMENT_TYPER.find((t) => t.verdi === a.type)?.label}
                      {a.dato && ` · ${new Date(a.dato).toLocaleDateString("nb-NO")}`}
                    </span>
                  </span>
                  <span className="text-sm text-zinc-500">{a.antall_innsjekker} innsjekket</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={opprettArrangement} className="mt-6 space-y-3 border-t border-zinc-100 pt-6">
          <h3 className="text-sm font-semibold">Nytt arrangement</h3>
          <input
            className={formControlRounded2xl}
            placeholder="Tittel, f.eks. «Besøksdag for økonomistudenter»"
            value={tittel}
            onChange={(e) => setTittel(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              className={formControlRounded2xl}
              value={type}
              onChange={(e) => setType(e.target.value as ArrangementType)}
            >
              {ARRANGEMENT_TYPER.map((t) => (
                <option key={t.verdi} value={t.verdi}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              className={formControlRounded2xl}
              type="date"
              value={dato}
              onChange={(e) => setDato(e.target.value)}
            />
          </div>
          <textarea
            className={formControlRounded2xl}
            rows={3}
            placeholder="Internship eller stilling dere rekrutterer til (valgfritt)"
            value={internship}
            onChange={(e) => setInternship(e.target.value)}
          />
          {feil && <p className="text-sm text-red-600">{feil}</p>}
          <button className={buttonPrimary} disabled={oppretter || !tittel.trim()}>
            {oppretter ? "Oppretter…" : "Opprett og få QR-kode"}
          </button>
        </form>
      </section>
    </main>
  );
}

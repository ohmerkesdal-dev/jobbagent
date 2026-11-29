"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { KompetansebriefVisning } from "@/components/KompetansebriefVisning";
import { buttonOutline, buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import type { Bedrift, LagretBrief } from "@/lib/bedrift-types";

const TOMT_SKJEMA = {
  bransje: "",
  lokasjon: "",
  antall_ansatte: "",
  roller: "",
  dagens_kompetanse: "",
  planer: "",
  konkurrenter: "",
};

export default function KompetansebriefSide() {
  const { token } = useParams<{ token: string }>();
  const [bedrift, setBedrift] = useState<Bedrift | null>(null);
  const [brief, setBrief] = useState<LagretBrief | null>(null);
  const [skjema, setSkjema] = useState(TOMT_SKJEMA);
  const [visSkjema, setVisSkjema] = useState(false);
  const [lager, setLager] = useState(false);
  const [feil, setFeil] = useState("");

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/bedrift/${token}`);
      const json = await res.json();
      if (!res.ok) {
        setFeil(json.error ?? "Noe gikk galt.");
        return;
      }
      setBedrift(json.bedrift);
      const siste: LagretBrief | null = json.siste_brief;
      setBrief(siste);
      setVisSkjema(!siste);
      if (siste) {
        setSkjema({ ...siste.input, konkurrenter: siste.input.konkurrenter.join(", ") });
      }
    })();
  }, [token]);

  function felt(navn: keyof typeof TOMT_SKJEMA) {
    return {
      value: skjema[navn],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setSkjema((s) => ({ ...s, [navn]: e.target.value })),
      className: formControlRounded2xl,
    };
  }

  async function lag(e: React.FormEvent) {
    e.preventDefault();
    setLager(true);
    setFeil("");
    const res = await fetch(`/api/bedrift/${token}/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...skjema,
        konkurrenter: skjema.konkurrenter.split(",").map((k) => k.trim()).filter(Boolean),
      }),
    });
    const json = await res.json();
    setLager(false);
    if (!res.ok) {
      setFeil(json.error ?? "Noe gikk galt.");
      return;
    }
    setBrief(json.brief);
    setVisSkjema(false);
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <Link href={`/bedrift/${token}`} className="text-sm text-zinc-500 hover:text-zinc-900">
        ← {bedrift?.navn ?? "Tilbake"}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Kompetansebrief</h1>

      {visSkjema ? (
        <form onSubmit={lag} className="mt-6 space-y-3">
          <p className="text-sm text-zinc-600">
            Jo mer konkret dere er, jo bedre blir briefen. Vi henter i tillegg aktive
            stillingsannonser i bransjen og hos konkurrentene.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input placeholder="Bransje, f.eks. revisjon" required {...felt("bransje")} />
            <input placeholder="Lokasjon, f.eks. Oslo" {...felt("lokasjon")} />
            <input placeholder="Antall ansatte" {...felt("antall_ansatte")} />
          </div>
          <input
            placeholder="Roller dere vil rekruttere studenter til, f.eks. revisorassistent, dataanalytiker"
            {...felt("roller")}
          />
          <textarea
            rows={4}
            placeholder="Hvilken kompetanse har dere i dag? Hvem er teamet, og hva er dere sterke på?"
            {...felt("dagens_kompetanse")}
          />
          <textarea
            rows={4}
            placeholder="Hvor skal bedriften de neste 3–5 årene? Nye tjenester, teknologi, regelverk, vekst?"
            {...felt("planer")}
          />
          <input placeholder="Konkurrenter om de samme kandidatene, kommaseparert" {...felt("konkurrenter")} />
          {feil && <p className="text-sm text-red-600">{feil}</p>}
          <div className="flex gap-3">
            <button className={buttonPrimary} disabled={lager || !skjema.bransje.trim()}>
              {lager ? "Henter data og analyserer (opptil et par minutter)…" : "Lag kompetansebrief"}
            </button>
            {brief && (
              <button type="button" className={buttonOutline} onClick={() => setVisSkjema(false)}>
                Avbryt
              </button>
            )}
          </div>
        </form>
      ) : brief ? (
        <>
          <p className="mt-1 text-xs text-zinc-400">
            Laget {new Date(brief.opprettet).toLocaleString("nb-NO")}
          </p>
          <button className={`${buttonOutline} mt-4`} onClick={() => setVisSkjema(true)}>
            Lag ny brief
          </button>
          <div className="mt-6">
            <KompetansebriefVisning brief={brief.brief} datagrunnlag={brief.datagrunnlag} />
          </div>
        </>
      ) : (
        <p className="mt-6 text-zinc-500">{feil || "Laster…"}</p>
      )}
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { buttonOutline, buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import type { Enhet, KildeStatus, Kunde, Sammenligning, Signal, Strategitips } from "@/lib/innblikk/types";
import type { Proveutgave } from "@/lib/innblikk/utgave";

type Analyse = { enhet: Enhet; data: Sammenligning | null; signaler: Signal[]; tips: Strategitips[]; utgave: Proveutgave; kilde: string };
type KundeSvar = { maaned: string; demo: boolean; kilder: KildeStatus[]; kunder: Kunde[] };

const SYSTEMNAVN: Record<string, string> = { fiken: "Fiken", tripletex: "Tripletex", poweroffice: "PowerOffice Go", brreg: "Brønnøysund", saldobalanse: "Saldobalanse", demo: "–" };

const EKSEMPEL_SALDO = `Konto;Navn;Saldo
3000;Salgsinntekt;-4 212 000
4000;Varekjøp;1 388 000
5000;Lønn til ansatte;1 700 000
5400;Arbeidsgiveravgift;353 000
6300;Leie lokale;250 000
7100;Bilgodtgjørelse;180 000`;

const EKSEMPEL_IFJOR = `3000;Salgsinntekt;-3 974 000
4000;Varekjøp;1 250 000
5000;Lønn til ansatte;1 640 000
5400;Arbeidsgiveravgift;334 000
6300;Leie lokale;250 000
7100;Bilgodtgjørelse;191 000`;

function kr(v: number | null | undefined): string {
  if (v == null) return "–";
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} mill.`;
  return `${Math.round(v).toLocaleString("nb-NO")} kr`;
}

function endring(a: number | null | undefined, b: number | null | undefined): string {
  if (a == null || b == null || b === 0) return "–";
  const e = ((a - b) / Math.abs(b)) * 100;
  return `${e >= 0 ? "+" : "−"}${Math.abs(e).toLocaleString("nb-NO", { maximumFractionDigits: 0 })} %`;
}

function margin(s: Sammenligning | null): string {
  const n = s?.naa;
  if (!n?.driftsresultat || !n.driftsinntekter) return "–";
  return `${((n.driftsresultat / n.driftsinntekter) * 100).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} %`;
}

const ALVOR: Record<Signal["alvor"], string> = {
  viktig: "bg-red-50 text-red-700 ring-red-200",
  obs: "bg-amber-50 text-amber-800 ring-amber-200",
  info: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

function SignalPill({ s }: { s: Signal }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ALVOR[s.alvor]}`}>{s.tittel}</span>;
}

function TipsListe({ tips }: { tips: Strategitips[] }) {
  if (!tips.length) return <p className="text-sm text-zinc-500">Ingen råd ennå.</p>;
  return (
    <ol className="space-y-3">
      {tips.map((t, i) => (
        <li key={`${t.signal}-${t.prinsipp}-${i}`} className="rounded-2xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{t.prinsippNavn}</p>
          <p className="mt-1 text-sm font-medium text-zinc-900">{t.gjorDette}</p>
          <p className="mt-1 text-sm text-zinc-500">{t.hvorfor}</p>
          <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 text-sm italic text-zinc-700">«{t.eksempelSetning}»</p>
        </li>
      ))}
    </ol>
  );
}

function UtgaveVisning({ u }: { u: Proveutgave }) {
  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Prøveutgave til de ansatte</p>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${u.tallsjekk.ok ? ALVOR.info : ALVOR.viktig}`}>
          {u.tallsjekk.ok ? `✓ Tallsjekk: ${u.tallsjekk.kontrollert} tall stemmer` : `✗ Tallsjekk: ${u.tallsjekk.avvik.length} avvik`}
        </span>
      </div>
      <h3 className="mt-3 text-xl font-bold text-zinc-950">{u.tittel}</h3>
      <div className="mt-3 space-y-4">
        {u.seksjoner.map((s, i) => (
          <div key={i}>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              {s.overskrift} <span className="font-normal normal-case text-zinc-400">· {s.grunnlag}</span>
            </p>
            <p className="mt-1 text-[15px] leading-relaxed text-zinc-800">{s.tekst}</p>
          </div>
        ))}
      </div>
      {!u.tallsjekk.ok && (
        <ul className="mt-4 list-disc pl-5 text-sm text-red-700">
          {u.tallsjekk.avvik.map((a, i) => (
            <li key={i}>«{a.raa}» stemmer ikke med kildedataene{a.naermeste ? ` (nærmeste: ${a.naermeste.navn})` : ""}.</li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-zinc-400">
        {u.generertAv === "claude" ? "Skrevet av Claude og kontrollert av tallsjekken." : "Laget med fast mal og kontrollert av tallsjekken."} {u.merknad}
      </p>
    </div>
  );
}

function AnalyseVisning({ a }: { a: Analyse }) {
  const n = a.data?.naa;
  const p = a.data?.ifjor;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <div className="rounded-3xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{a.kilde}</p>
          <h3 className="mt-1 text-xl font-bold text-zinc-950">{a.enhet.navn}</h3>
          <p className="mt-1 text-sm text-zinc-500">
            {[a.enhet.naeringskode?.beskrivelse, a.enhet.antallAnsatte != null ? `${a.enhet.antallAnsatte} ansatte` : null, a.enhet.kommune, a.enhet.dagligLeder ? `Daglig leder: ${a.enhet.dagligLeder}` : null].filter(Boolean).join(" · ")}
          </p>
          {n ? (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-zinc-400">
                  <th className="py-1 font-medium">Post</th>
                  <th className="py-1 text-right font-medium">{n.periode.til.slice(0, 7) || "Nå"}</th>
                  <th className="py-1 text-right font-medium">I fjor</th>
                  <th className="py-1 text-right font-medium">Endring</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {([["Driftsinntekter", n.driftsinntekter, p?.driftsinntekter], ["Lønnskostnad", n.lonnskostnad, p?.lonnskostnad], ["Driftsresultat", n.driftsresultat, p?.driftsresultat], ["Årsresultat", n.aarsresultat, p?.aarsresultat]] as const)
                  .filter(([, v]) => v != null)
                  .map(([navn, v, f]) => (
                    <tr key={navn} className="border-t border-zinc-100">
                      <td className="py-2">{navn}</td>
                      <td className="py-2 text-right">{kr(v)}</td>
                      <td className="py-2 text-right text-zinc-500">{kr(f)}</td>
                      <td className="py-2 text-right">{endring(v, f)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 text-sm text-zinc-500">Ingen regnskapstall funnet.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">{a.signaler.map((s) => <SignalPill key={s.id} s={s} />)}</div>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-zinc-900">Råd om intern kommunikasjon til lederen</h3>
          <TipsListe tips={a.tips} />
        </div>
      </div>
      <UtgaveVisning u={a.utgave} />
    </div>
  );
}

export default function InnblikkPage() {
  const [fane, setFane] = useState<"kunder" | "oppslag" | "saldo">("kunder");
  const [kunder, setKunder] = useState<KundeSvar | null>(null);
  const [valgt, setValgt] = useState<string | null>(null);
  const [orgnr, setOrgnr] = useState("");
  const [omstilling, setOmstilling] = useState(false);
  const [utenlandske, setUtenlandske] = useState("");
  const [analyse, setAnalyse] = useState<Analyse | null>(null);
  const [laster, setLaster] = useState(false);
  const [feil, setFeil] = useState<string | null>(null);
  const [saldoNavn, setSaldoNavn] = useState("Nordvik Rør AS");
  const [saldoNaa, setSaldoNaa] = useState(EKSEMPEL_SALDO);
  const [saldoIfjor, setSaldoIfjor] = useState(EKSEMPEL_IFJOR);

  useEffect(() => {
    fetch("/api/innblikk/kunder")
      .then((r) => r.json())
      .then((d: KundeSvar) => {
        setKunder(d);
        setValgt(d.kunder[0]?.id ?? null);
      })
      .catch(() => setFeil("Klarte ikke å hente kundelisten."));
  }, []);

  async function slaOpp(e: React.FormEvent) {
    e.preventDefault();
    setLaster(true);
    setFeil(null);
    setAnalyse(null);
    const q = new URLSearchParams();
    if (omstilling) q.set("omstilling", "1");
    if (utenlandske) q.set("utenlandske", utenlandske);
    try {
      const r = await fetch(`/api/innblikk/prove/${orgnr.replace(/\s/g, "")}?${q}`);
      const d = await r.json();
      if (!r.ok) setFeil(d.feil ?? "Noe gikk galt.");
      else setAnalyse(d);
    } catch {
      setFeil("Fikk ikke kontakt med serveren.");
    } finally {
      setLaster(false);
    }
  }

  async function analyserSaldo(e: React.FormEvent) {
    e.preventDefault();
    setLaster(true);
    setFeil(null);
    setAnalyse(null);
    try {
      const r = await fetch("/api/innblikk/saldobalanse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ navn: saldoNavn, naa: saldoNaa, ifjor: saldoIfjor, kontekst: { omstilling, andelUtenlandske: utenlandske ? Number(utenlandske) / 100 : undefined } }),
      });
      const d = await r.json();
      if (!r.ok) setFeil(d.feil ?? "Noe gikk galt.");
      else setAnalyse(d);
    } catch {
      setFeil("Fikk ikke kontakt med serveren.");
    } finally {
      setLaster(false);
    }
  }

  const kunde = kunder?.kunder.find((k) => k.id === valgt) ?? null;
  const kontekstFelt = (
    <div className="flex flex-wrap items-center gap-4 text-sm text-zinc-700">
      <label className="flex items-center gap-2">
        <input id="omstilling" type="checkbox" checked={omstilling} onChange={(e) => setOmstilling(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        Omstilling pågår
      </label>
      <label className="flex items-center gap-2">
        Andel med annet morsmål
        <input id="utenlandske" inputMode="numeric" value={utenlandske} onChange={(e) => setUtenlandske(e.target.value.replace(/\D/g, ""))} placeholder="%" className="w-16 rounded-xl border border-zinc-200 px-2 py-1" />
      </label>
    </div>
  );

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Innblikk for regnskapsførere</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950">Alle kundene dine, på tvers av regnskapssystemer</h1>
      <p className="mt-2 max-w-2xl text-zinc-600">Se signalene i tallene, gi lederen råd om hva de ansatte bør få vite, og lag en prøveutgave som tallsjekkes før den sendes.</p>

      {kunder && (
        <div className="mt-5 flex flex-wrap gap-2">
          {kunder.kilder.map((k) => (
            <span key={k.system} title={k.merknad} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${k.konfigurert ? ALVOR.info : "bg-zinc-50 text-zinc-500 ring-zinc-200"}`}>
              {k.konfigurert ? "●" : "○"} {k.navn}
            </span>
          ))}
        </div>
      )}

      <div className="mt-6 inline-flex rounded-2xl bg-zinc-100 p-1 text-sm" role="tablist">
        {([["kunder", "Kunder"], ["oppslag", "Slå opp bedrift"], ["saldo", "Saldobalanse eller SAF-T"]] as const).map(([id, navn]) => (
          <button key={id} role="tab" aria-selected={fane === id} onClick={() => { setFane(id); setAnalyse(null); setFeil(null); }} className={`rounded-xl px-4 py-2 font-medium ${fane === id ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500"}`}>
            {navn}
          </button>
        ))}
      </div>

      {feil && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{feil}</p>}

      {fane === "kunder" && (
        <section className="mt-6 space-y-5">
          {kunder?.demo && (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Viser eksempeldata. Sett nøkler for Fiken, Tripletex eller PowerOffice i miljøvariablene for å hente ekte kunder.
            </p>
          )}
          <div className="overflow-x-auto rounded-3xl border border-zinc-200 bg-white">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-zinc-400">
                  <th className="px-4 py-3 font-medium">Kunde</th>
                  <th className="px-4 py-3 font-medium">System</th>
                  <th className="px-4 py-3 text-right font-medium">Omsetning</th>
                  <th className="px-4 py-3 text-right font-medium">Mot i fjor</th>
                  <th className="px-4 py-3 text-right font-medium">Driftsmargin</th>
                  <th className="px-4 py-3 font-medium">Signaler</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {kunder?.kunder.map((k) => (
                  <tr key={k.id} onClick={() => setValgt(k.id)} className={`cursor-pointer border-t border-zinc-100 ${valgt === k.id ? "bg-emerald-50/60" : "hover:bg-zinc-50"}`}>
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {k.navn}
                      {k.melding && <span className="block text-xs font-normal text-zinc-400">{k.melding}</span>}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{SYSTEMNAVN[k.system]}</td>
                    <td className="px-4 py-3 text-right">{kr(k.data?.naa.driftsinntekter)}</td>
                    <td className="px-4 py-3 text-right">{endring(k.data?.naa.driftsinntekter, k.data?.ifjor?.driftsinntekter)}</td>
                    <td className="px-4 py-3 text-right">{margin(k.data)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {k.signaler.slice(0, 2).map((s) => <SignalPill key={s.id} s={s} />)}
                        {k.signaler.length > 2 && <span className="text-xs text-zinc-400">+{k.signaler.length - 2}</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {kunde && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div className="rounded-3xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{SYSTEMNAVN[kunde.system]} · {kunder?.maaned}</p>
                <h2 className="mt-1 text-xl font-bold text-zinc-950">{kunde.navn}</h2>
                <ul className="mt-4 space-y-3">
                  {kunde.signaler.map((s) => (
                    <li key={s.id}>
                      <SignalPill s={s} />
                      <p className="mt-1 text-sm text-zinc-600">{s.detalj}</p>
                    </li>
                  ))}
                  {!kunde.signaler.length && <li className="text-sm text-zinc-500">{kunde.melding ?? "Ingen signaler."}</li>}
                </ul>
              </div>
              <div>
                <h3 className="mb-3 text-sm font-semibold text-zinc-900">Råd du kan gi lederen om intern kommunikasjon</h3>
                <TipsListe tips={kunde.tips} />
              </div>
            </div>
          )}
        </section>
      )}

      {fane === "oppslag" && (
        <section className="mt-6 space-y-5">
          <form onSubmit={slaOpp} className="space-y-3 rounded-3xl border border-zinc-200 bg-white p-5">
            <label htmlFor="orgnr" className="block text-sm font-medium text-zinc-900">Organisasjonsnummer</label>
            <div className="flex flex-wrap gap-3">
              <input id="orgnr" value={orgnr} onChange={(e) => setOrgnr(e.target.value)} placeholder="9 siffer" className={`${formControlRounded2xl} max-w-xs`} />
              <button className={buttonPrimary} disabled={laster || orgnr.replace(/\s/g, "").length !== 9}>{laster ? "Henter …" : "Lag prøveutgave"}</button>
            </div>
            {kontekstFelt}
            <p className="text-xs text-zinc-400">Bruker åpne data fra Brønnøysundregistrene: Enhetsregisteret og siste årsregnskap.</p>
          </form>
          {analyse && <AnalyseVisning a={analyse} />}
        </section>
      )}

      {fane === "saldo" && (
        <section className="mt-6 space-y-5">
          <form onSubmit={analyserSaldo} className="space-y-3 rounded-3xl border border-zinc-200 bg-white p-5">
            <label htmlFor="saldonavn" className="block text-sm font-medium text-zinc-900">Kunde</label>
            <input id="saldonavn" value={saldoNavn} onChange={(e) => setSaldoNavn(e.target.value)} className={`${formControlRounded2xl} max-w-sm`} />
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="saldonaa" className="block text-sm font-medium text-zinc-900">Saldobalanse for perioden</label>
                <input id="saldonaafil" type="file" accept=".xml,.csv,.txt" aria-label="Last opp SAF-T eller saldobalanse" className="mt-1 block text-xs text-zinc-500" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSaldoNaa(await f.text()); }} />
                <textarea id="saldonaa" value={saldoNaa} onChange={(e) => setSaldoNaa(e.target.value)} rows={8} className={`${formControlRounded2xl} mt-1 font-mono text-xs`} />
              </div>
              <div>
                <label htmlFor="saldoifjor" className="block text-sm font-medium text-zinc-900">Samme periode i fjor (valgfritt)</label>
                <input id="saldoifjorfil" type="file" accept=".xml,.csv,.txt" aria-label="Last opp SAF-T eller saldobalanse" className="mt-1 block text-xs text-zinc-500" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSaldoIfjor(await f.text()); }} />
                <textarea id="saldoifjor" value={saldoIfjor} onChange={(e) => setSaldoIfjor(e.target.value)} rows={8} className={`${formControlRounded2xl} mt-1 font-mono text-xs`} />
              </div>
            </div>
            {kontekstFelt}
            <div className="flex flex-wrap items-center gap-3">
              <button className={buttonPrimary} disabled={laster}>{laster ? "Analyserer …" : "Analyser og lag prøveutgave"}</button>
              <button type="button" className={buttonOutline} onClick={() => { setSaldoNaa(EKSEMPEL_SALDO); setSaldoIfjor(EKSEMPEL_IFJOR); }}>Bruk eksempel</button>
            </div>
            <p className="text-xs text-zinc-400">Eksporter saldobalansen som CSV fra Fiken, Tripletex, PowerOffice eller et annet system. Kontoene grupperes etter NS 4102.</p>
          </form>
          {analyse && <AnalyseVisning a={analyse} />}
        </section>
      )}
    </main>
  );
}

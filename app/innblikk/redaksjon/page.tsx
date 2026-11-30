"use client";

import { useEffect, useMemo, useState } from "react";
import { buttonOutline, buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import { lagTallkort, type Tallkort } from "@/lib/innblikk/tallkort";
import { byggNotis, notisSomTekst, RYTMER, type Bidrag, type Deling, type Rytme } from "@/lib/innblikk/notis";
import { byggFakta } from "@/lib/innblikk/tallsjekk";
import type { Nokkeltall, Sammenligning } from "@/lib/innblikk/types";
import { Utsending } from "@/components/innblikk/Utsending";

// Redaksjonsrommet: lederen setter sammen notisen.
// Tallkortene lages av regnskapet. Avdelingslederne og lederen skriver selv. Lederen velger hva som deles og hvor ofte.

const nt = (fra: string, til: string, inn: number, vare: number, lonn: number, andre: number): Nokkeltall => ({
  periode: { fra, til }, driftsinntekter: inn, varekostnad: vare, lonnskostnad: lonn, andreDriftskostnader: andre,
  driftsresultat: inn - vare - lonn - andre, aarsresultat: null,
});
const EKSEMPEL: Sammenligning = {
  naa: nt("2026-10-01", "2026-10-31", 8400000, 2900000, 3900000, 980000),
  ifjor: nt("2025-10-01", "2025-10-31", 7950000, 2780000, 3620000, 1010000),
};
const EKSEMPEL_BIDRAG: Bidrag[] = [
  { avdeling: "Lager", navn: "Leif", tekst: "Den nye trucken kom på plass tirsdag. Køen ved port 3 om morgenen er borte." },
  { avdeling: "Salg", navn: "Sara", tekst: "To nye kunder i vest. Vi trenger ekstra hender til en stor levering i uke 50." },
  { avdeling: "Verksted", navn: "Per", tekst: "" },
  { avdeling: "Økonomi", navn: "", tekst: "" },
];

type Kilde = "eksempel" | "fil" | "orgnr";
type Utkast = {
  bedrift: string; tittel: string; rytme: Rytme; lederNavn: string; lederTekst: string;
  bidrag: Bidrag[]; deling: Record<string, Deling>;
};
const START: Utkast = { bedrift: "Fjordlink Logistikk", tittel: "", rytme: "normal", lederNavn: "", lederTekst: "", bidrag: EKSEMPEL_BIDRAG, deling: {} };
const NOKKEL = "innblikk-redaksjon";

const RETNING = { opp: "text-emerald-700", ned: "text-amber-700", flat: "text-zinc-500" } as const;
const farge = (k: Tallkort) => (k.kostnad || !k.endring ? "text-zinc-500" : RETNING[k.endring.retning]);

export default function RedaksjonPage() {
  const [kilde, setKilde] = useState<Kilde>("eksempel");
  const [data, setData] = useState<Sammenligning | null>(EKSEMPEL);
  const [kildeNavn, setKildeNavn] = useState("Eksempeltall");
  const [orgnr, setOrgnr] = useState("");
  const [laster, setLaster] = useState(false);
  const [feil, setFeil] = useState<string | null>(null);
  const [u, setU] = useState<Utkast>(START);
  const [kopiert, setKopiert] = useState(false);

  useEffect(() => {
    try { const lagret = localStorage.getItem(NOKKEL); if (lagret) setU({ ...START, ...JSON.parse(lagret) }); } catch { /* utkastet er bare en hjelp */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(NOKKEL, JSON.stringify(u)); } catch { /* ignorer */ }
  }, [u]);

  const kort: Tallkort[] = useMemo(() => lagTallkort(data, kildeNavn), [data, kildeNavn]);
  const fakta = useMemo(() => (data ? byggFakta(data) : []), [data]);
  const deling = (id: string): Deling => u.deling[id] ?? (id === "andre" ? "ikke" : "alle");
  const { notis, varsler } = useMemo(
    () => byggNotis({ ...u, kort: kort.map((k) => ({ kort: k, deling: deling(k.id) })) }, fakta),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [u, kort, fakta],
  );

  const sett = (patch: Partial<Utkast>) => setU((x) => ({ ...x, ...patch }));
  const settBidrag = (i: number, patch: Partial<Bidrag>) => setU((x) => ({ ...x, bidrag: x.bidrag.map((b, j) => (j === i ? { ...b, ...patch } : b)) }));

  async function lastFil(fil: File) {
    setLaster(true); setFeil(null);
    try {
      const tekst = await fil.text();
      const r = await fetch("/api/innblikk/saldobalanse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ naa: tekst, navn: u.bedrift }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.feil ?? "Fikk ikke lest filen.");
      setData(j.data); setKildeNavn(j.kilde);
      if (j.enhet?.navn && j.enhet.navn !== "Bedriften") sett({ bedrift: j.enhet.navn });
    } catch (e) { setFeil((e as Error).message); } finally { setLaster(false); }
  }
  async function slaaOpp() {
    setLaster(true); setFeil(null);
    try {
      const r = await fetch(`/api/innblikk/prove/${orgnr.replace(/\s/g, "")}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.feil ?? "Fant ikke bedriften.");
      setData(j.data); setKildeNavn(j.kilde); sett({ bedrift: j.enhet.navn });
    } catch (e) { setFeil((e as Error).message); } finally { setLaster(false); }
  }
  async function kopier() {
    try { await navigator.clipboard.writeText(notisSomTekst(notis)); setKopiert(true); setTimeout(() => setKopiert(false), 2500); }
    catch { setFeil("Nettleseren tillot ikke kopiering. Merk teksten i forhåndsvisningen og kopier den selv."); }
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Innblikk · redaksjonsrommet</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950">Sett sammen neste notis</h1>
      <p className="mt-2 max-w-2xl text-zinc-600">Tallene er hentet og forklart. Avdelingene har skrevet sitt. Du skriver ditt eget, velger hva som deles og hvor ofte notisen kommer.</p>

      {feil && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{feil}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {/* 1. Tallene */}
          <section className="rounded-3xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-zinc-950">1. Tallene</h2>
              <span className="text-xs text-zinc-500">Laget av regnskapet, sjekket mot kilden</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Velg kilde">
              {([["eksempel", "Eksempeltall"], ["fil", "Last opp SAF-T eller saldobalanse"], ["orgnr", "Slå opp årsregnskap"]] as const).map(([id, navn]) => (
                <button key={id} type="button" onClick={() => { setKilde(id); if (id === "eksempel") { setData(EKSEMPEL); setKildeNavn("Eksempeltall"); } }}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${kilde === id ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-zinc-700 ring-zinc-200"}`}>{navn}</button>
              ))}
            </div>
            {kilde === "fil" && (
              <div className="mt-3">
                <label htmlFor="r-fil" className="text-sm font-medium text-zinc-900">SAF-T-fil eller saldobalanse fra regnskapssystemet</label>
                <input id="r-fil" type="file" accept=".xml,.csv,.txt" className="mt-1 block text-sm text-zinc-600" onChange={(e) => { const f = e.target.files?.[0]; if (f) lastFil(f); }} />
              </div>
            )}
            {kilde === "orgnr" && (
              <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); slaaOpp(); }}>
                <label htmlFor="r-orgnr" className="sr-only">Organisasjonsnummer</label>
                <input id="r-orgnr" value={orgnr} onChange={(e) => setOrgnr(e.target.value)} placeholder="Organisasjonsnummer" inputMode="numeric" className={`${formControlRounded2xl} max-w-xs`} />
                <button className={buttonOutline} disabled={laster}>{laster ? "Henter …" : "Hent"}</button>
              </form>
            )}
            {kilde === "eksempel" && <p className="mt-3 text-xs text-zinc-500">Eksempeltall for en tenkt bedrift.</p>}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {kort.map((k) => (
                <div key={k.id} className={`rounded-2xl border p-4 ${deling(k.id) === "alle" ? "border-emerald-300" : "border-zinc-200 opacity-80"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-zinc-500">{k.tittel}</p>
                    <label className="sr-only" htmlFor={`d-${k.id}`}>Hvem ser {k.tittel}</label>
                    <select id={`d-${k.id}`} value={deling(k.id)} onChange={(e) => sett({ deling: { ...u.deling, [k.id]: e.target.value as Deling } })}
                      className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs">
                      <option value="alle">Deles med alle</option>
                      <option value="ledelsen">Bare ledelsen</option>
                      <option value="ikke">Ikke med</option>
                    </select>
                  </div>
                  <p className="mt-1 text-xl font-bold text-zinc-950">{k.tall}</p>
                  {k.endring && <p className={`mt-0.5 text-sm font-medium ${farge(k)}`}>{k.endring.tekst}</p>}
                  <p className="mt-2 text-sm leading-relaxed text-zinc-700">{k.forklaring}</p>
                  <p className={`mt-2 text-xs ${k.tallsjekk.ok ? "text-emerald-700" : "text-red-700"}`}>{k.tallsjekk.ok ? "✓ Stemmer med regnskapet" : "✗ Stemmer ikke med regnskapet"}</p>
                </div>
              ))}
              {!kort.length && <p className="text-sm text-zinc-500">Ingen tall ennå. Velg en kilde over.</p>}
            </div>
          </section>

          {/* 2. Avdelingene */}
          <section className="rounded-3xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-zinc-950">2. Fra avdelingene</h2>
              <span className="text-xs text-zinc-500">{u.bidrag.filter((b) => b.tekst.trim()).length} av {u.bidrag.length} har skrevet</span>
            </div>
            <p className="mt-1 text-sm text-zinc-600">Avdelingslederne skriver to eller tre setninger med egne ord. Snart får de en lenke og svarer selv, uten innlogging.</p>
            <div className="mt-4 space-y-3">
              {u.bidrag.map((b, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[140px_140px_minmax(0,1fr)_auto] sm:items-start">
                  <input aria-label="Avdeling" value={b.avdeling} onChange={(e) => settBidrag(i, { avdeling: e.target.value })} className={formControlRounded2xl} />
                  <input aria-label="Navn" value={b.navn} placeholder="Navn" onChange={(e) => settBidrag(i, { navn: e.target.value })} className={formControlRounded2xl} />
                  <textarea aria-label={`Bidrag fra ${b.avdeling}`} value={b.tekst} rows={2} placeholder="Venter på bidrag" onChange={(e) => settBidrag(i, { tekst: e.target.value })} className={formControlRounded2xl} />
                  <button type="button" className="text-sm text-zinc-500 underline-offset-2 hover:underline" onClick={() => sett({ bidrag: u.bidrag.filter((_, j) => j !== i) })}>Fjern</button>
                </div>
              ))}
              <button type="button" className={buttonOutline} onClick={() => sett({ bidrag: [...u.bidrag, { avdeling: "Ny avdeling", navn: "", tekst: "" }] })}>Legg til avdeling</button>
            </div>
          </section>

          {/* 3. Dine ord */}
          <section className="rounded-3xl border border-zinc-200 bg-white p-5">
            <h2 className="text-lg font-bold text-zinc-950">3. Dine ord og rytmen</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="r-bedrift" className="text-sm font-medium text-zinc-900">Bedrift</label>
                <input id="r-bedrift" value={u.bedrift} onChange={(e) => sett({ bedrift: e.target.value })} className={`${formControlRounded2xl} mt-1`} />
              </div>
              <div>
                <label htmlFor="r-tittel" className="text-sm font-medium text-zinc-900">Overskrift</label>
                <input id="r-tittel" value={u.tittel} placeholder={`Nytt fra ${u.bedrift}`} onChange={(e) => sett({ tittel: e.target.value })} className={`${formControlRounded2xl} mt-1`} />
              </div>
            </div>
            <label htmlFor="r-tekst" className="mt-4 block text-sm font-medium text-zinc-900">Hva er det viktigste nå, og hvorfor?</label>
            <textarea id="r-tekst" rows={5} value={u.lederTekst} onChange={(e) => sett({ lederTekst: e.target.value })}
              placeholder="Skriv med dine egne ord, som du ville sagt det på et allmøte." className={`${formControlRounded2xl} mt-1`} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="r-navn" className="text-sm font-medium text-zinc-900">Ditt navn</label>
                <input id="r-navn" value={u.lederNavn} onChange={(e) => sett({ lederNavn: e.target.value })} className={`${formControlRounded2xl} mt-1`} />
              </div>
              <div>
                <label htmlFor="r-rytme" className="text-sm font-medium text-zinc-900">Perioden vi er i</label>
                <select id="r-rytme" value={u.rytme} onChange={(e) => sett({ rytme: e.target.value as Rytme })} className={`${formControlRounded2xl} mt-1`}>
                  {(Object.keys(RYTMER) as Rytme[]).map((r) => <option key={r} value={r}>{RYTMER[r].navn}: {RYTMER[r].hyppighet.toLowerCase()}</option>)}
                </select>
              </div>
            </div>
          </section>

          <Utsending notis={notis} brukBidrag={(b) => sett({ bidrag: b })} />
        </div>

        {/* Forhåndsvisning */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {varsler.length > 0 && (
            <ul className="space-y-2">
              {varsler.map((v, i) => (
                <li key={i} className={`rounded-2xl px-4 py-2.5 text-sm ${v.niva === "obs" ? "bg-amber-50 text-amber-900" : "bg-zinc-100 text-zinc-700"}`}>{v.tekst}</li>
              ))}
            </ul>
          )}
          <div className="rounded-[2rem] bg-zinc-900 p-2.5 shadow-lg">
            <div className="max-h-[70vh] overflow-y-auto rounded-[1.6rem] bg-white">
              <div className="bg-emerald-800 px-5 py-4 text-white">
                <p className="text-xs opacity-80">{notis.bedrift} · {notis.hyppighet.toLowerCase()}</p>
                <p className="mt-0.5 text-lg font-bold leading-snug">{notis.tittel}</p>
              </div>
              <div className="space-y-5 px-5 py-4 text-[15px] leading-relaxed text-zinc-800">
                {notis.lederTekst && (
                  <div>
                    <p className="whitespace-pre-line">{notis.lederTekst}</p>
                    {notis.lederNavn && <p className="mt-1 text-sm text-zinc-500">{notis.lederNavn}</p>}
                  </div>
                )}
                {notis.kort.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Slik går det · {notis.kort[0].periode}</p>
                    <div className="mt-2 space-y-3">
                      {notis.kort.map((k) => (
                        <div key={k.id} className="rounded-xl bg-zinc-50 p-3">
                          <p className="text-sm font-semibold text-zinc-600">{k.tittel}: <span className="text-zinc-950">{k.tall}</span></p>
                          {k.endring && <p className={`text-xs font-medium ${farge(k)}`}>{k.endring.tekst}</p>}
                          <p className="mt-1 text-sm">{k.forklaring}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {notis.bidrag.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Fra avdelingene</p>
                    <div className="mt-2 space-y-2">
                      {notis.bidrag.map((b, i) => (
                        <p key={i}><span className="font-semibold">{b.avdeling}</span>{b.navn ? <span className="text-zinc-500"> · {b.navn}</span> : null}<br />{b.tekst}</p>
                      ))}
                    </div>
                  </div>
                )}
                <p className="rounded-xl border border-dashed border-zinc-300 p-3 text-sm text-zinc-600">Lurer du på noe? Svar på denne meldingen, så svarer vi i neste notis.</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={buttonPrimary} onClick={kopier}>{kopiert ? "Kopiert" : "Kopier som e-post"}</button>
            <button type="button" className={buttonOutline} onClick={() => setU(START)}>Start på nytt</button>
          </div>
          <p className="text-xs text-zinc-500">Utkastet lagres i nettleseren din til du sender.</p>
        </aside>
      </div>
    </main>
  );
}

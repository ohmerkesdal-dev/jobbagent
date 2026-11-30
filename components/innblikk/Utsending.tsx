"use client";

import { useCallback, useEffect, useState } from "react";
import { buttonOutline, buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import type { Bidrag, Notis } from "@/lib/innblikk/notis";

type Avd = { navn: string; leder: string; epost: string; kode: string; bidrag: { tekst: string; opprettet: string } | null };
type Utgave = { id: string; tittel: string; sendt: string; lest: number; totalt: number; andel: number; sporsmal: { tekst: string; opprettet: string }[] };
type Data = { bedrift: { navn: string }; mottakere: { navn: string; epost: string; avdeling: string }[]; avdelinger: Avd[]; utgaver: Utgave[] };
type Lenke = { navn: string; epost: string; lenke: string; avdeling?: string };

const NOKKEL = "innblikk-token";

// Del 4 i redaksjonsrommet: koble til bedriften, hente avdelingenes bidrag, sende notisen og se hvem som leste.
export function Utsending({ notis, brukBidrag }: { notis: Notis; brukBidrag: (b: Bidrag[]) => void }) {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [navn, setNavn] = useState("");
  const [mottakerTekst, setMottakerTekst] = useState("");
  const [avdTekst, setAvdTekst] = useState("");
  const [visOppsett, setVisOppsett] = useState(false);
  const [bekreft, setBekreft] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [feil, setFeil] = useState<string | null>(null);
  const [lenker, setLenker] = useState<Lenke[]>([]);
  const [laster, setLaster] = useState(false);

  useEffect(() => {
    const fraUrl = new URLSearchParams(window.location.search).get("t");
    let t = fraUrl;
    if (!t) { try { t = localStorage.getItem(NOKKEL); } catch { /* ignorer */ } }
    if (t) setToken(t);
  }, []);

  const hent = useCallback(async (t: string) => {
    setFeil(null);
    const r = await fetch(`/api/innblikk/b/${encodeURIComponent(t)}`);
    const j = await r.json();
    if (!r.ok) { setFeil(j.feil); return; }
    setData(j);
    setMottakerTekst(j.mottakere.map((m: Data["mottakere"][number]) => [m.navn, m.epost, m.avdeling].filter(Boolean).join("; ")).join("\n"));
    setAvdTekst(j.avdelinger.map((a: Avd) => [a.navn, a.leder, a.epost].filter(Boolean).join("; ")).join("\n"));
    if (!j.mottakere.length) setVisOppsett(true);
  }, []);

  useEffect(() => {
    if (!token) return;
    try { localStorage.setItem(NOKKEL, token); } catch { /* ignorer */ }
    const url = new URL(window.location.href);
    if (url.searchParams.get("t") !== token) { url.searchParams.set("t", token); window.history.replaceState(null, "", url.toString()); }
    hent(token);
  }, [token, hent]);

  async function kall(fn: () => Promise<void>) {
    setLaster(true); setFeil(null); setMelding(null);
    try { await fn(); } catch (e) { setFeil((e as Error).message); } finally { setLaster(false); }
  }
  const json = async (r: Response) => { const j = await r.json(); if (!r.ok) { if (j.lenker) setLenker(j.lenker); throw new Error(j.feil ?? "Noe gikk galt."); } return j; };

  const opprett = () => kall(async () => {
    const j = await json(await fetch("/api/innblikk/bedrift", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ navn }) }));
    setToken(j.token);
    setMelding("Bedriften er opprettet. Lagre lenken i adressefeltet: det er din redaksjonslenke.");
  });
  const lagre = () => kall(async () => {
    const j = await json(await fetch(`/api/innblikk/b/${token}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ mottakere: mottakerTekst, avdelinger: avdTekst }) }));
    await hent(token!);
    setVisOppsett(false);
    setMelding(j.advarsler?.length ? `Lagret, men sjekk: ${j.advarsler.join(" ")}` : "Lagret.");
  });
  const sendLenker = () => kall(async () => {
    const j = await json(await fetch(`/api/innblikk/b/${token}/lenker`, { method: "POST" }));
    if (j.manuelt) { setLenker(j.lenker); setMelding("E-post er ikke satt opp. Del lenkene under med avdelingslederne selv."); }
    else { setLenker(j.lenker.filter((l: Lenke) => !l.epost)); setMelding(`Sendt til ${j.sendt} avdelingsledere.${j.utenEpost?.length ? ` Mangler e-post for: ${j.utenEpost.join(", ")}.` : ""}`); }
  });
  const hentBidrag = () => {
    if (!data) return;
    const nye = data.avdelinger.filter((a) => a.bidrag).map((a) => ({ avdeling: a.navn, navn: a.leder, tekst: a.bidrag!.tekst }));
    brukBidrag(data.avdelinger.map((a) => nye.find((b) => b.avdeling === a.navn) ?? { avdeling: a.navn, navn: a.leder, tekst: "" }));
    setMelding(`${nye.length} av ${data.avdelinger.length} bidrag hentet inn i notisen.`);
  };
  const sendNotis = () => kall(async () => {
    const j = await json(await fetch(`/api/innblikk/b/${token}/utgaver`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ notis }) }));
    setBekreft(false);
    if (j.manuelt) { setLenker(j.lenker); setMelding("Notisen er lagret. E-post er ikke satt opp, så del de personlige lenkene under selv."); }
    else { setLenker([]); setMelding(`Notisen er sendt til ${j.sendt} ansatte.`); }
    await hent(token!);
  });
  const kopierLenker = async () => {
    const t = lenker.map((l) => `${l.avdeling ?? l.navn}${l.epost ? ` <${l.epost}>` : ""}: ${l.lenke}`).join("\n");
    try { await navigator.clipboard.writeText(t); setMelding("Lenkene er kopiert."); } catch { setFeil("Nettleseren tillot ikke kopiering. Merk lenkene og kopier dem selv."); }
  };

  const ventende = data?.avdelinger.filter((a) => a.bidrag).length ?? 0;

  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-zinc-950">4. Send og se hvem som leste</h2>
        {data && <span className="text-xs text-zinc-500">{data.bedrift.navn} · {data.mottakere.length} mottakere</span>}
      </div>

      {feil && <p className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{feil}</p>}
      {melding && <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">{melding}</p>}

      {!token && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-zinc-600">Koble redaksjonsrommet til bedriften, så kan du sende notisen og se hvem som leste den.</p>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="u-navn" className="sr-only">Bedriftens navn</label>
            <input id="u-navn" value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Bedriftens navn" className={`${formControlRounded2xl} max-w-xs`} />
            <button type="button" className={buttonPrimary} disabled={laster || !navn.trim()} onClick={opprett}>Opprett bedrift</button>
          </div>
        </div>
      )}

      {token && data && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonOutline} onClick={() => setVisOppsett((v) => !v)}>{visOppsett ? "Skjul mottakere og avdelinger" : "Mottakere og avdelinger"}</button>
            <button type="button" className={buttonOutline} disabled={laster || !data.avdelinger.length} onClick={sendLenker}>Send lenker til avdelingslederne</button>
            <button type="button" className={buttonOutline} disabled={!data.avdelinger.length} onClick={hentBidrag}>Hent bidragene ({ventende} av {data.avdelinger.length})</button>
          </div>

          {visOppsett && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="u-mottakere" className="text-sm font-medium text-zinc-900">Mottakere</label>
                <p className="text-xs text-zinc-500">Én per linje: navn; e-post; avdeling</p>
                <textarea id="u-mottakere" rows={8} value={mottakerTekst} onChange={(e) => setMottakerTekst(e.target.value)} placeholder={"Leif Hansen; leif@bedrift.no; Lager\nSara Moe; sara@bedrift.no; Salg"} className={`${formControlRounded2xl} mt-1 font-mono text-xs`} />
              </div>
              <div>
                <label htmlFor="u-avdelinger" className="text-sm font-medium text-zinc-900">Avdelinger</label>
                <p className="text-xs text-zinc-500">Én per linje: avdeling; leder; e-post</p>
                <textarea id="u-avdelinger" rows={8} value={avdTekst} onChange={(e) => setAvdTekst(e.target.value)} placeholder={"Lager; Leif Hansen; leif@bedrift.no\nSalg; Sara Moe; sara@bedrift.no"} className={`${formControlRounded2xl} mt-1 font-mono text-xs`} />
              </div>
              <div className="sm:col-span-2"><button type="button" className={buttonPrimary} disabled={laster} onClick={lagre}>Lagre</button></div>
            </div>
          )}

          {!bekreft ? (
            <button type="button" className={buttonPrimary} disabled={laster || !data.mottakere.length} onClick={() => setBekreft(true)}>Send notisen til {data.mottakere.length} ansatte</button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>Sende «{notis.tittel}» til {data.mottakere.length} ansatte nå?</span>
              <button type="button" className={buttonPrimary} disabled={laster} onClick={sendNotis}>{laster ? "Sender …" : "Ja, send"}</button>
              <button type="button" className={buttonOutline} onClick={() => setBekreft(false)}>Avbryt</button>
            </div>
          )}

          {lenker.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-zinc-900">Lenker å dele</p><button type="button" className={buttonOutline} onClick={kopierLenker}>Kopier alle</button></div>
              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-zinc-700">
                {lenker.map((l, i) => <li key={i} className="break-all"><span className="font-medium">{l.avdeling ?? l.navn}</span>: {l.lenke}</li>)}
              </ul>
            </div>
          )}

          {data.utgaver.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-zinc-900">Sendte notiser</p>
              <ul className="mt-2 space-y-2">
                {data.utgaver.map((u) => (
                  <li key={u.id} className="rounded-2xl border border-zinc-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a href={`/innblikk/n/${u.id}`} target="_blank" rel="noopener" className="font-medium text-zinc-900 underline-offset-2 hover:underline">{u.tittel}</a>
                      <span className="text-xs text-zinc-500">{new Date(u.sendt).toLocaleDateString("nb-NO")}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${u.andel}%` }} /></div>
                      <span className="text-sm font-semibold tabular-nums text-zinc-900">{u.lest} av {u.totalt} leste ({u.andel} %)</span>
                    </div>
                    {u.sporsmal.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">{u.sporsmal.map((s, i) => <li key={i}>{s.tekst}</li>)}</ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-zinc-400">Lesing telles når en ansatt åpner sin personlige lenke. E-post sendes når RESEND_API_KEY og INNBLIKK_AVSENDER er satt. Ellers får du lenkene til å dele selv.</p>
        </div>
      )}
    </section>
  );
}

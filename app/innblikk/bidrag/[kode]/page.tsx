"use client";

import { use, useEffect, useState } from "react";
import { buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";

// Siden avdelingslederen åpner fra lenken: skriv to eller tre setninger, uten innlogging.
export default function BidragPage({ params }: { params: Promise<{ kode: string }> }) {
  const { kode } = use(params);
  const [info, setInfo] = useState<{ avdeling: string; leder: string; bedrift: string } | null>(null);
  const [tekst, setTekst] = useState("");
  const [status, setStatus] = useState<"laster" | "klar" | "sender" | "sendt" | "feil">("laster");
  const [feil, setFeil] = useState("");

  useEffect(() => {
    fetch(`/api/innblikk/bidrag/${encodeURIComponent(kode)}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.feil); setInfo(j); setTekst(j.tekst ?? ""); setStatus("klar"); })
      .catch((e) => { setFeil((e as Error).message); setStatus("feil"); });
  }, [kode]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sender"); setFeil("");
    try {
      const r = await fetch(`/api/innblikk/bidrag/${encodeURIComponent(kode)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tekst }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.feil);
      setStatus("sendt");
    } catch (err) { setFeil((err as Error).message); setStatus("klar"); }
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      {status === "laster" && <p className="text-zinc-500">Henter …</p>}
      {status === "feil" && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{feil}</p>}
      {info && status !== "feil" && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{info.bedrift} · notisen</p>
          <h1 className="mt-1 text-2xl font-bold text-zinc-950">Hva er det viktigste fra {info.avdeling.toLowerCase()} denne uka?</h1>
          <p className="mt-2 text-zinc-600">To eller tre setninger holder. Skriv som du ville sagt det til kollegaene dine. Det kommer med i notisen til alle ansatte.</p>
          {status === "sendt" ? (
            <div className="mt-6 rounded-2xl bg-emerald-50 px-4 py-4 text-emerald-900">
              <p className="font-semibold">Takk! Bidraget er med i neste notis.</p>
              <button type="button" className="mt-2 text-sm underline" onClick={() => setStatus("klar")}>Endre bidraget</button>
            </div>
          ) : (
            <form onSubmit={send} className="mt-6 space-y-3">
              <label htmlFor="bidrag" className="sr-only">Bidraget ditt</label>
              <textarea id="bidrag" rows={5} value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={1200}
                placeholder="F.eks. Den nye trucken kom på plass tirsdag. Køen ved port 3 om morgenen er borte." className={formControlRounded2xl} />
              {feil && <p className="text-sm text-red-700">{feil}</p>}
              <button className={buttonPrimary} disabled={status === "sender" || !tekst.trim()}>{status === "sender" ? "Sender …" : "Send"}</button>
            </form>
          )}
        </>
      )}
    </main>
  );
}

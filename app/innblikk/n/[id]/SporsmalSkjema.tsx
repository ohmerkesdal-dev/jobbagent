"use client";

import { useState } from "react";
import { buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";

export function SporsmalSkjema({ id, m }: { id: string; m: string }) {
  const [tekst, setTekst] = useState("");
  const [anonym, setAnonym] = useState(false);
  const [status, setStatus] = useState<"klar" | "sender" | "sendt">("klar");
  const [feil, setFeil] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sender"); setFeil("");
    try {
      const r = await fetch(`/api/innblikk/n/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tekst, m, anonym }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.feil);
      setStatus("sendt"); setTekst("");
    } catch (err) { setFeil((err as Error).message); setStatus("klar"); }
  }

  if (status === "sendt") return <p className="rounded-xl bg-emerald-50 p-4 text-emerald-900">Takk! Spørsmålet er sendt, og du får svar i neste notis.</p>;
  return (
    <form onSubmit={send} className="space-y-3 rounded-xl border border-dashed border-zinc-300 p-4">
      <label htmlFor="sporsmal" className="block font-semibold text-zinc-900">Lurer du på noe?</label>
      <textarea id="sporsmal" rows={3} value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={1000} placeholder="Skriv spørsmålet ditt. Det besvares i neste notis." className={formControlRounded2xl} />
      <label className="flex items-center gap-2 text-sm text-zinc-600"><input type="checkbox" checked={anonym} onChange={(e) => setAnonym(e.target.checked)} className="accent-emerald-700" />Send anonymt</label>
      {feil && <p className="text-sm text-red-700">{feil}</p>}
      <button className={buttonPrimary} disabled={status === "sender" || !tekst.trim()}>{status === "sender" ? "Sender …" : "Send spørsmålet"}</button>
    </form>
  );
}

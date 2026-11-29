"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";
import { BEDRIFT_TOKEN_KEY } from "@/lib/bedrift-types";

export default function BedriftStart() {
  const router = useRouter();
  const [navn, setNavn] = useState("");
  const [epost, setEpost] = useState("");
  const [lagret, setLagret] = useState<string | null>(null);
  const [laster, setLaster] = useState(false);
  const [feil, setFeil] = useState("");

  useEffect(() => {
    try {
      setLagret(localStorage.getItem(BEDRIFT_TOKEN_KEY));
    } catch {}
  }, []);

  async function opprett(e: React.FormEvent) {
    e.preventDefault();
    setLaster(true);
    setFeil("");
    const res = await fetch("/api/bedrift", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ navn, kontakt_epost: epost }),
    });
    const data = await res.json();
    setLaster(false);
    if (!res.ok) {
      setFeil(data.error ?? "Noe gikk galt.");
      return;
    }
    try {
      localStorage.setItem(BEDRIFT_TOKEN_KEY, data.token);
    } catch {}
    router.push(`/bedrift/${data.token}`);
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-14">
      <h1 className="text-3xl font-bold tracking-tight">Få de beste studentene før konkurrentene</h1>
      <p className="mt-3 text-zinc-600">
        Få en kompetansebrief for de neste årene, og følg opp alle studenter dere møter på
        besøksdager, bedriftspresentasjoner og messer.
      </p>

      {lagret && (
        <button
          onClick={() => router.push(`/bedrift/${lagret}`)}
          className="mt-8 w-full rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-left text-sm font-medium text-emerald-900 hover:bg-emerald-100"
        >
          Fortsett til bedriften deres →
        </button>
      )}

      <form onSubmit={opprett} className="mt-8 space-y-3">
        <input
          className={formControlRounded2xl}
          placeholder="Bedriftsnavn"
          value={navn}
          onChange={(e) => setNavn(e.target.value)}
          required
        />
        <input
          className={formControlRounded2xl}
          placeholder="Kontakt-e-post (valgfritt)"
          type="email"
          value={epost}
          onChange={(e) => setEpost(e.target.value)}
        />
        {feil && <p className="text-sm text-red-600">{feil}</p>}
        <button className={`${buttonPrimary} w-full`} disabled={laster || !navn.trim()}>
          {laster ? "Oppretter…" : "Kom i gang"}
        </button>
      </form>
    </main>
  );
}

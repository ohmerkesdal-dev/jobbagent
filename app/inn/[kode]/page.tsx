"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getStoredUserProfile } from "@/lib/client-storage";
import { buttonPrimary, formControlRounded2xl } from "@/lib/ui-classes";

type Info = { tittel: string; type: string; dato: string | null; bedrift: string };

export default function Innsjekk() {
  const { kode } = useParams<{ kode: string }>();
  const [info, setInfo] = useState<Info | null>(null);
  const [feil, setFeil] = useState("");
  const [ferdig, setFerdig] = useState(false);
  const [sender, setSender] = useState(false);
  const [skjema, setSkjema] = useState({
    navn: "",
    epost: "",
    studiested: "",
    studieretning: "",
    aarstrinn: "",
    interesser: "",
    drommerolle: "",
  });
  const [drom, setDrom] = useState(false);
  const [samtykke, setSamtykke] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/inn/${kode}`);
      const json = await res.json();
      if (!res.ok) {
        setFeil(json.error ?? "Fant ikke arrangementet.");
        return;
      }
      setInfo(json);
      const profil = getStoredUserProfile();
      if (profil) {
        setSkjema((s) => ({
          ...s,
          navn: profil.navn || s.navn,
          studieretning: profil.utdanning || s.studieretning,
          interesser: profil.ferdigheter.join(", ") || s.interesser,
          drommerolle: profil.soker || s.drommerolle,
        }));
        const b = json.bedrift.toLowerCase();
        setDrom(profil.selskaper.some((s) => s.toLowerCase().includes(b) || b.includes(s.toLowerCase())));
      }
    })();
  }, [kode]);

  function felt(navn: keyof typeof skjema) {
    return {
      value: skjema[navn],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSkjema((s) => ({ ...s, [navn]: e.target.value })),
      className: formControlRounded2xl,
    };
  }

  async function sjekkInn(e: React.FormEvent) {
    e.preventDefault();
    setSender(true);
    setFeil("");
    const res = await fetch(`/api/inn/${kode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...skjema, drommearbeidsgiver: drom, samtykke }),
    });
    const json = await res.json();
    setSender(false);
    if (!res.ok) {
      setFeil(json.error ?? "Noe gikk galt.");
      return;
    }
    setFerdig(true);
  }

  if (!info) {
    return <main className="mx-auto max-w-md px-5 py-14 text-zinc-500">{feil || "Laster…"}</main>;
  }

  if (ferdig) {
    return (
      <main className="mx-auto max-w-md px-5 py-14 text-center">
        <p className="text-5xl">✓</p>
        <h1 className="mt-4 text-2xl font-bold">Du er sjekket inn</h1>
        <p className="mt-2 text-zinc-600">
          {info.bedrift} vet nå at du var her, og kan ta kontakt med deg etterpå.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <p className="text-sm font-medium text-emerald-700">{info.bedrift}</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">{info.tittel}</h1>
      <p className="mt-2 text-sm text-zinc-600">Sjekk inn, så kan {info.bedrift} følge deg opp etterpå.</p>

      <form onSubmit={sjekkInn} className="mt-6 space-y-3">
        <input placeholder="Fullt navn" required autoComplete="name" {...felt("navn")} />
        <input placeholder="E-post" type="email" required autoComplete="email" {...felt("epost")} />
        <input placeholder="Studiested, f.eks. BI eller NTNU" {...felt("studiested")} />
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <input placeholder="Studieretning" {...felt("studieretning")} />
          <input placeholder="Årstrinn" {...felt("aarstrinn")} />
        </div>
        <input placeholder="Hva er du interessert i?" {...felt("interesser")} />
        <input placeholder="Hvilken rolle drømmer du om?" {...felt("drommerolle")} />

        <label className="flex items-start gap-3 rounded-2xl border border-zinc-200 p-4 text-sm">
          <input type="checkbox" checked={drom} onChange={(e) => setDrom(e.target.checked)} className="mt-0.5" />
          <span>{info.bedrift} er en av drømmearbeidsgiverne mine</span>
        </label>

        <label className="flex items-start gap-3 text-xs text-zinc-600">
          <input type="checkbox" checked={samtykke} onChange={(e) => setSamtykke(e.target.checked)} className="mt-0.5" />
          <span>
            Jeg samtykker til at {info.bedrift} lagrer opplysningene over og kan kontakte meg om
            internship og jobb. Opplysningene deles ikke med andre bedrifter, og jeg kan be om å få
            dem slettet når som helst.
          </span>
        </label>

        {feil && <p className="text-sm text-red-600">{feil}</p>}
        <button className={`${buttonPrimary} w-full`} disabled={sender || !samtykke}>
          {sender ? "Sjekker inn…" : "Sjekk inn"}
        </button>
      </form>
    </main>
  );
}

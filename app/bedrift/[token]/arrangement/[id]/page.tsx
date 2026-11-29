"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { buttonOutline } from "@/lib/ui-classes";
import { ARRANGEMENT_TYPER, type Arrangement, type Bedrift, type DeltakerRad } from "@/lib/bedrift-types";

type Data = { bedrift: Bedrift; arrangement: Arrangement; deltakere: DeltakerRad[] };

function sorter(a: DeltakerRad, b: DeltakerRad): number {
  if (a.drommearbeidsgiver !== b.drommearbeidsgiver) return a.drommearbeidsgiver ? -1 : 1;
  if (a.antall_arrangementer !== b.antall_arrangementer) return b.antall_arrangementer - a.antall_arrangementer;
  return b.sjekket_inn.localeCompare(a.sjekket_inn);
}

function Notat({ token, rad }: { token: string; rad: DeltakerRad }) {
  const [tekst, setTekst] = useState(rad.notat ?? "");
  const [status, setStatus] = useState<"" | "lagrer" | "lagret" | "feil">("");

  async function lagre() {
    if (tekst === (rad.notat ?? "")) return;
    setStatus("lagrer");
    const res = await fetch(`/api/bedrift/${token}/innsjekker/${rad.innsjekk_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notat: tekst }),
    });
    setStatus(res.ok ? "lagret" : "feil");
    if (res.ok) rad.notat = tekst;
  }

  return (
    <div className="mt-2">
      <textarea
        rows={2}
        value={tekst}
        onChange={(e) => {
          setTekst(e.target.value);
          setStatus("");
        }}
        onBlur={lagre}
        placeholder="Notat fra samtalen"
        className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
      />
      {status && (
        <p className={`text-xs ${status === "feil" ? "text-red-600" : "text-zinc-400"}`}>
          {status === "lagrer" ? "Lagrer…" : status === "lagret" ? "Lagret" : "Kunne ikke lagre"}
        </p>
      )}
    </div>
  );
}

export default function ArrangementSide() {
  const { token, id } = useParams<{ token: string; id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [qr, setQr] = useState("");
  const [innsjekkUrl, setInnsjekkUrl] = useState("");
  const [feil, setFeil] = useState("");

  const last = useCallback(async () => {
    const res = await fetch(`/api/bedrift/${token}/arrangementer/${id}`);
    const json = await res.json();
    if (!res.ok) {
      setFeil(json.error ?? "Noe gikk galt.");
      return;
    }
    setData(json);
  }, [token, id]);

  useEffect(() => {
    last();
    const t = window.setInterval(last, 5000);
    return () => window.clearInterval(t);
  }, [last]);

  const kode = data?.arrangement.innsjekk_kode;
  useEffect(() => {
    if (!kode) return;
    const url = `${window.location.origin}/inn/${kode}`;
    setInnsjekkUrl(url);
    QRCode.toDataURL(url, { width: 480, margin: 1 }).then(setQr);
  }, [kode]);

  if (feil && !data) return <main className="mx-auto max-w-4xl px-5 py-14 text-red-600">{feil}</main>;
  if (!data) return <main className="mx-auto max-w-4xl px-5 py-14 text-zinc-500">Laster…</main>;

  const { arrangement, deltakere } = data;
  const sortert = [...deltakere].sort(sorter);
  const drommer = deltakere.filter((d) => d.drommearbeidsgiver).length;

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Link href={`/bedrift/${token}`} className="text-sm text-zinc-500 hover:text-zinc-900">
        ← {data.bedrift.navn}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{arrangement.tittel}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        {ARRANGEMENT_TYPER.find((t) => t.verdi === arrangement.type)?.label}
        {arrangement.dato && ` · ${new Date(arrangement.dato).toLocaleDateString("nb-NO")}`}
      </p>

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-[280px_1fr]">
        <aside className="rounded-3xl border border-zinc-200 p-5 text-center md:sticky md:top-6 md:self-start">
          {qr ? <img src={qr} alt="QR-kode for innsjekk" className="mx-auto w-full max-w-[240px]" /> : <div className="aspect-square" />}
          <p className="mt-3 text-sm font-medium">Studentene skanner for å sjekke inn</p>
          <p className="mt-1 break-all text-xs text-zinc-400">{innsjekkUrl}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button className={buttonOutline} onClick={() => navigator.clipboard.writeText(innsjekkUrl)}>
              Kopier lenke
            </button>
            {qr && (
              <a className={buttonOutline} href={qr} download={`qr-${arrangement.innsjekk_kode}.png`}>
                Last ned
              </a>
            )}
          </div>
        </aside>

        <section>
          <div className="flex gap-6">
            <div>
              <p className="text-3xl font-bold">{deltakere.length}</p>
              <p className="text-xs text-zinc-500">sjekket inn</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-emerald-700">{drommer}</p>
              <p className="text-xs text-zinc-500">har dere som drømmearbeidsgiver</p>
            </div>
          </div>

          {sortert.length === 0 ? (
            <p className="mt-8 text-sm text-zinc-500">
              Ingen har sjekket inn ennå. Listen oppdateres automatisk.
            </p>
          ) : (
            <ul className="mt-6 space-y-3">
              {sortert.map((d) => (
                <li key={d.innsjekk_id} className="rounded-2xl border border-zinc-200 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{d.navn}</span>
                    {d.drommearbeidsgiver && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        Drømmearbeidsgiver
                      </span>
                    )}
                    {d.antall_arrangementer > 1 && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                        {d.antall_arrangementer} arrangementer hos dere
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-zinc-600">
                    {[d.studieretning, d.studiested, d.aarstrinn].filter(Boolean).join(" · ") || "Ingen studieinfo"}
                  </p>
                  {d.drommerolle && <p className="mt-1 text-sm text-zinc-600">Drømmerolle: {d.drommerolle}</p>}
                  {d.interesser && <p className="mt-1 text-sm text-zinc-600">Interesser: {d.interesser}</p>}
                  <a href={`mailto:${d.epost}`} className="mt-1 inline-block text-xs text-zinc-400 hover:text-emerald-700">
                    {d.epost}
                  </a>
                  <Notat token={token} rad={d} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

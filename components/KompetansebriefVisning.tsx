import type { Datagrunnlag, Grunnlag, Kompetansebrief } from "@/lib/bedrift-types";

function GrunnlagMerke({ grunnlag }: { grunnlag: Grunnlag }) {
  return grunnlag === "data" ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
      Basert på data
    </span>
  ) : (
    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
      Vurdering
    </span>
  );
}

function NivaaMerke({ nivaa, prefiks }: { nivaa: "høy" | "middels" | "lav"; prefiks: string }) {
  const farge =
    nivaa === "høy" ? "bg-red-50 text-red-700" : nivaa === "middels" ? "bg-amber-50 text-amber-800" : "bg-zinc-50 text-zinc-600";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${farge}`}>
      {prefiks} {nivaa}
    </span>
  );
}

function Seksjon({ tittel, children }: { tittel: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{tittel}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Kort({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-zinc-200 p-4">{children}</div>;
}

export function KompetansebriefVisning({
  brief,
  datagrunnlag,
}: {
  brief: Kompetansebrief;
  datagrunnlag: Datagrunnlag;
}) {
  return (
    <article>
      <p className="text-base leading-relaxed text-zinc-800">{brief.sammendrag}</p>

      <Seksjon tittel="Kompetansehull">
        {brief.kompetansehull.map((k, i) => (
          <Kort key={i}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{k.kompetanse}</span>
              <NivaaMerke nivaa={k.hast} prefiks="Hast:" />
              <GrunnlagMerke grunnlag={k.grunnlag} />
            </div>
            <p className="mt-2 text-sm text-zinc-700">{k.hvorfor}</p>
            <p className="mt-1 text-xs text-zinc-400">Kilde: {k.kilde}</p>
          </Kort>
        ))}
      </Seksjon>

      <Seksjon tittel="Hva dere møter de neste årene">
        {brief.fremtidige_behov.map((f, i) => (
          <Kort key={i}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{f.trend}</span>
              <span className="text-xs text-zinc-500">{f.tidshorisont}</span>
              <GrunnlagMerke grunnlag={f.grunnlag} />
            </div>
            <p className="mt-2 text-sm text-zinc-700">{f.konsekvens}</p>
            <p className="mt-1 text-xs text-zinc-400">Kilde: {f.kilde}</p>
          </Kort>
        ))}
      </Seksjon>

      <Seksjon tittel="Konkurrentene">
        {brief.konkurrentbilde.map((k, i) => (
          <Kort key={i}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{k.konkurrent}</span>
              <GrunnlagMerke grunnlag={k.grunnlag} />
            </div>
            <p className="mt-2 text-sm text-zinc-700">{k.observasjon}</p>
            <p className="mt-1 text-xs text-zinc-400">Kilde: {k.kilde}</p>
          </Kort>
        ))}
      </Seksjon>

      <Seksjon tittel="Hvor dere bør være til stede">
        {brief.tilstedevaerelse.map((t, i) => (
          <Kort key={i}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{t.hvor}</span>
              <NivaaMerke nivaa={t.prioritet} prefiks="Prioritet:" />
              <GrunnlagMerke grunnlag={t.grunnlag} />
            </div>
            <p className="mt-2 text-sm text-zinc-700">{t.hvorfor}</p>
          </Kort>
        ))}
      </Seksjon>

      <Seksjon tittel="Tiltak neste semester">
        <ol className="list-decimal space-y-2 pl-5">
          {brief.tiltak_neste_semester.map((t, i) => (
            <li key={i} className="text-sm">
              <span className="font-medium">{t.tiltak}</span>
              <span className="text-zinc-600"> – {t.hvorfor}</span>
            </li>
          ))}
        </ol>
      </Seksjon>

      <Seksjon tittel="Hva briefen ikke vet sikkert">
        <p className="text-sm text-zinc-700">{brief.usikkerhet}</p>
      </Seksjon>

      <details className="mt-8 rounded-2xl bg-zinc-50 p-4 text-sm">
        <summary className="cursor-pointer font-medium">
          Datagrunnlag ({datagrunnlag.bransjestillinger.length} bransjestillinger,{" "}
          {datagrunnlag.konkurrentstillinger.length} konkurrentstillinger,{" "}
          {datagrunnlag.konkurrentnyheter.length} nettreff)
        </summary>
        <div className="mt-3 space-y-3 text-xs text-zinc-600">
          {datagrunnlag.merknader.length > 0 && (
            <ul className="list-disc pl-4 text-amber-800">
              {datagrunnlag.merknader.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
          <ul className="space-y-1">
            {[
              ...datagrunnlag.bransjestillinger.map((s) => ({ tekst: `${s.tittel}${s.bedrift ? ` (${s.bedrift})` : ""}`, url: s.url })),
              ...datagrunnlag.konkurrentstillinger.map((s) => ({ tekst: `${s.konkurrent}: ${s.tittel}`, url: s.url })),
              ...datagrunnlag.konkurrentnyheter.map((n) => ({ tekst: `${n.konkurrent}: ${n.tittel}`, url: n.url })),
            ].map((r, i) => (
              <li key={i}>
                <a href={r.url} target="_blank" rel="noreferrer" className="hover:text-emerald-700 hover:underline">
                  {r.tekst}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </article>
  );
}

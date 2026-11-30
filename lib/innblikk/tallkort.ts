// Tallkort: regnskapet oversatt til korte kort som alle ansatte forstår.
// Dette er det tunge arbeidet Innblikk gjør. Lederen velger kortene og skriver sitt eget hvorfor.
// Deterministisk og uten KI, så hvert tall kan spores. Hvert kort tallsjekkes mot kildedataene.
import { byggFakta, sjekkTekst, type Tallsjekk } from "./tallsjekk.ts";
import type { Sammenligning } from "./types";

export type Retning = "opp" | "ned" | "flat";

export type Tallkort = {
  id: "omsetning" | "resultat" | "lonn" | "varer" | "andre";
  tittel: string;
  tall: string;
  endring: { tekst: string; retning: Retning } | null;
  /** Kostnader: en økning er verken bra eller dårlig i seg selv, så den vises nøytralt. */
  kostnad: boolean;
  forklaring: string;
  kilde: string;
  periode: string;
  tallsjekk: Tallsjekk;
};

const nb = (v: number, d = 0) => v.toLocaleString("nb-NO", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/ /g, " ");

/** Beløp som en person sier det: millioner med én desimal, ellers nærmeste tusen. */
export function kroner(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `${nb(v / 1e6, 1)} millioner kroner`;
  if (a >= 10000) return `${nb(Math.round(v / 1000) * 1000)} kroner`;
  return `${nb(Math.round(v))} kroner`;
}

function prosentEndring(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return ((a - b) / Math.abs(b)) * 100;
}

function retning(e: number, terskel = 1): Retning {
  return Math.abs(e) < terskel ? "flat" : e > 0 ? "opp" : "ned";
}

function endringTekst(e: number | null): Tallkort["endring"] {
  if (e === null) return null;
  const r = retning(e);
  if (r === "flat") return { tekst: "Omtrent som i fjor", retning: r };
  return { tekst: `${r === "opp" ? "Opp" : "Ned"} ${nb(Math.abs(Math.round(e)))} % fra i fjor`, retning: r };
}

export function periodeNavn(s: Sammenligning): string {
  const { fra, til } = s.naa.periode;
  if (fra.endsWith("-01-01") && til.endsWith("-12-31")) return `hele ${fra.slice(0, 4)}`;
  const f = new Date(`${fra}T00:00:00Z`);
  const t = new Date(`${til}T00:00:00Z`);
  const mnd = (d: Date) => d.toLocaleString("nb-NO", { month: "long", timeZone: "UTC" });
  if (f.getUTCMonth() === t.getUTCMonth() && f.getUTCFullYear() === t.getUTCFullYear()) return `${mnd(f)} ${f.getUTCFullYear()}`;
  return `${mnd(f)} til ${mnd(t)} ${t.getUTCFullYear()}`;
}

/** Lager tallkort av regnskapstallene. Kort uten grunnlag i dataene utelates. */
export function lagTallkort(s: Sammenligning | null, kilde: string): Tallkort[] {
  if (!s) return [];
  const n = s.naa;
  const p = s.ifjor;
  const fakta = byggFakta(s);
  const periode = periodeNavn(s);
  const kort: Omit<Tallkort, "tallsjekk" | "kilde" | "periode" | "kostnad">[] = [];
  const inn = n.driftsinntekter;

  if (inn != null) {
    const e = prosentEndring(inn, p?.driftsinntekter);
    const r = e === null ? null : retning(e);
    kort.push({
      id: "omsetning",
      tittel: "Omsetning",
      tall: kroner(inn),
      endring: endringTekst(e),
      forklaring: r === null ? "Dette er det vi fakturerte kundene våre i perioden."
        : r === "opp" ? "Vi solgte for mer enn i samme periode i fjor."
        : r === "ned" ? "Vi solgte for mindre enn i samme periode i fjor."
        : "Vi solgte for omtrent det samme som i fjor.",
    });
  }

  if (n.driftsresultat != null && inn) {
    const m = (n.driftsresultat / inn) * 100;
    const mp = p?.driftsresultat != null && p.driftsinntekter ? (p.driftsresultat / p.driftsinntekter) * 100 : null;
    const pp = mp === null ? null : m - mp;
    kort.push({
      id: "resultat",
      tittel: "Det vi satt igjen med",
      tall: kroner(n.driftsresultat),
      endring: pp === null ? null : Math.abs(pp) < 0.1 ? { tekst: "Samme margin som i fjor", retning: "flat" }
        : { tekst: `Margin ${pp > 0 ? "opp" : "ned"} ${nb(Math.abs(pp), 1)} prosentpoeng`, retning: pp > 0 ? "opp" : "ned" },
      forklaring: n.driftsresultat >= 0
        ? `Driftsmarginen var ${nb(m, 1)} %. Av hver hundrelapp vi tok inn, satt vi igjen med omtrent ${nb(Math.round(m))} etter alle driftskostnader. Det er pengene vi kan bruke på å utvikle bedriften.`
        : "Driften kostet mer enn den ga i perioden. Lederen forklarer hvorfor og hva som gjøres.",
    });
  }

  if (n.lonnskostnad != null && inn) {
    const andel = (n.lonnskostnad / inn) * 100;
    const e = prosentEndring(n.lonnskostnad, p?.lonnskostnad);
    const eInn = prosentEndring(inn, p?.driftsinntekter);
    let forklaring = `Lønn og sosiale kostnader utgjorde ${nb(Math.round(andel))} % av omsetningen. Det er det vi bruker på folkene våre.`;
    if (e !== null && eInn !== null && e - eInn >= 3) forklaring += " Lønnskostnadene har økt mer enn omsetningen.";
    kort.push({ id: "lonn", tittel: "Lønn", tall: kroner(n.lonnskostnad), endring: endringTekst(e), forklaring });
  }

  if (n.varekostnad != null && inn) {
    const andel = (n.varekostnad / inn) * 100;
    kort.push({
      id: "varer",
      tittel: "Varer og innkjøp",
      tall: kroner(n.varekostnad),
      endring: endringTekst(prosentEndring(n.varekostnad, p?.varekostnad)),
      forklaring: `For hver hundrelapp vi tok inn, gikk omtrent ${nb(Math.round(andel))} til varer og innkjøp.`,
    });
  }

  if (n.andreDriftskostnader != null) {
    kort.push({
      id: "andre",
      tittel: "Andre kostnader",
      tall: kroner(n.andreDriftskostnader),
      endring: endringTekst(prosentEndring(n.andreDriftskostnader, p?.andreDriftskostnader)),
      forklaring: "Husleie, biler, IT, strøm og andre faste kostnader.",
    });
  }

  return kort.map((k) => ({
    ...k,
    kostnad: k.id === "lonn" || k.id === "varer" || k.id === "andre",
    kilde,
    periode,
    tallsjekk: sjekkTekst([k.tall, k.endring?.tekst ?? "", k.forklaring].join(". "), fakta),
  }));
}

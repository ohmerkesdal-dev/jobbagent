// Notisen: bedriftens interne avis. Mennesker skriver og velger, Innblikk setter den sammen og sjekker tallene.
import { sjekkTekst, type Faktum } from "./tallsjekk.ts";
import type { Tallkort } from "./tallkort";

export type Rytme = "rolig" | "normal" | "hektisk";
export const RYTMER: Record<Rytme, { navn: string; hyppighet: string }> = {
  rolig: { navn: "Rolig periode", hyppighet: "Hver 14. dag" },
  normal: { navn: "Normal periode", hyppighet: "Hver uke" },
  hektisk: { navn: "Stor hendelse eller endring", hyppighet: "Flere ganger i uka" },
};

export type Deling = "alle" | "ledelsen" | "ikke";

export type Bidrag = { avdeling: string; navn: string; tekst: string };

export type NotisUtkast = {
  bedrift: string;
  tittel: string;
  rytme: Rytme;
  lederNavn: string;
  lederTekst: string;
  kort: { kort: Tallkort; deling: Deling }[];
  bidrag: Bidrag[];
};

export type Notis = {
  bedrift: string;
  tittel: string;
  lederNavn: string;
  lederTekst: string;
  kort: Tallkort[];
  bidrag: Bidrag[];
  hyppighet: string;
};

export type Varsel = { niva: "info" | "obs"; tekst: string };

/**
 * Setter sammen notisen slik alle ansatte får den, og lister det lederen bør se på før sending.
 * Kort merket «ledelsen» eller «ikke» kommer ikke med i notisen til alle.
 * Tall som mennesker har skrevet, sjekkes mot regnskapet når fakta er oppgitt.
 */
export function byggNotis(u: NotisUtkast, fakta: Faktum[] = []): { notis: Notis; varsler: Varsel[] } {
  const varsler: Varsel[] = [];
  const kort = u.kort.filter((k) => k.deling === "alle").map((k) => k.kort);
  const bidrag = u.bidrag.filter((b) => b.tekst.trim());
  const mangler = u.bidrag.filter((b) => !b.tekst.trim()).map((b) => b.avdeling);

  if (!u.lederTekst.trim()) varsler.push({ niva: "obs", tekst: "Du har ikke skrevet noe selv ennå. Noen setninger om hvorfor og hva vi skal, gjør notisen til din." });
  if (!kort.length) varsler.push({ niva: "info", tekst: "Ingen tallkort deles med alle i denne notisen." });
  if (mangler.length) varsler.push({ niva: "info", tekst: `Venter på: ${mangler.join(", ")}.` });
  const bareLedelsen = u.kort.filter((k) => k.deling === "ledelsen").length;
  if (bareLedelsen) varsler.push({ niva: "info", tekst: `${bareLedelsen} tallkort deles bare med ledelsen.` });
  for (const k of kort) if (!k.tallsjekk.ok) varsler.push({ niva: "obs", tekst: `Tallkortet «${k.tittel}» stemmer ikke med regnskapet.` });

  if (fakta.length) {
    const tekster: [string, string][] = [["Din tekst", u.lederTekst], ...bidrag.map((b): [string, string] => [b.avdeling, b.tekst])];
    for (const [hvem, tekst] of tekster) {
      const sjekk = sjekkTekst(tekst, fakta);
      for (const a of sjekk.avvik) {
        varsler.push({ niva: "obs", tekst: `${hvem}: «${a.raa}» finner jeg ikke i regnskapet. Sjekk tallet, eller fjern det hvis det kommer fra en annen kilde.` });
      }
    }
  }

  return {
    notis: {
      bedrift: u.bedrift,
      tittel: u.tittel.trim() || `Nytt fra ${u.bedrift}`,
      lederNavn: u.lederNavn,
      lederTekst: u.lederTekst.trim(),
      kort,
      bidrag,
      hyppighet: RYTMER[u.rytme].hyppighet,
    },
    varsler,
  };
}

/** Notisen som ren tekst, til e-post eller Teams. */
export function notisSomTekst(n: Notis): string {
  const linjer: string[] = [n.tittel, ""];
  if (n.lederTekst) linjer.push(n.lederTekst, n.lederNavn ? `– ${n.lederNavn}` : "", "");
  if (n.kort.length) {
    linjer.push(`SLIK GÅR DET (${n.kort[0].periode})`);
    for (const k of n.kort) linjer.push(`• ${k.tittel}: ${k.tall}${k.endring ? ` (${k.endring.tekst.toLowerCase()})` : ""}. ${k.forklaring}`);
    linjer.push("");
  }
  if (n.bidrag.length) {
    linjer.push("FRA AVDELINGENE");
    for (const b of n.bidrag) linjer.push(`• ${b.avdeling}${b.navn ? ` (${b.navn})` : ""}: ${b.tekst.trim()}`);
    linjer.push("");
  }
  linjer.push("Lurer du på noe? Svar på denne meldingen, så svarer vi i neste notis.");
  return linjer.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").trim();
}

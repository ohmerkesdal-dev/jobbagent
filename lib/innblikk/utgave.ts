// Lager en prøveutgave til de ansatte. Bruker Claude når ANTHROPIC_API_KEY er satt, ellers en fast mal.
// Uansett kilde kjøres tallsjekken før utgaven vises.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { byggFakta, sjekkTekst, type Tallsjekk } from "./tallsjekk";
import type { Enhet, Sammenligning, Signal, Strategitips } from "./types";

const MODEL = process.env.INNBLIKK_MODEL || "claude-sonnet-5-5";

export type Seksjon = { overskrift: string; tekst: string; grunnlag: "data" | "vurdering" };
export type Proveutgave = { tittel: string; seksjoner: Seksjon[]; tallsjekk: Tallsjekk; generertAv: "claude" | "mal"; merknad: string | null };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tittel", "seksjoner"],
  properties: {
    tittel: { type: "string" },
    seksjoner: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["overskrift", "tekst", "grunnlag"],
        properties: { overskrift: { type: "string" }, tekst: { type: "string" }, grunnlag: { type: "string", enum: ["data", "vurdering"] } },
      },
    },
  },
} as const;

function kr(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} millioner kroner`;
  if (a >= 10000) return `${(Math.round(v / 1000) * 1000).toLocaleString("nb-NO")} kroner`;
  return `${Math.round(v).toLocaleString("nb-NO")} kroner`;
}

function periodeTekst(s: Sammenligning): string {
  const { fra, til } = s.naa.periode;
  if (fra.endsWith("-01-01") && til.endsWith("-12-31")) return `i ${fra.slice(0, 4)}`;
  const mnd = new Date(`${fra}T00:00:00Z`).toLocaleString("nb-NO", { month: "long", timeZone: "UTC" });
  return `i ${mnd}`;
}

function malUtgave(enhet: Enhet | null, s: Sammenligning | null, signaler: Signal[], tips: Strategitips[]): Omit<Proveutgave, "tallsjekk"> {
  const navn = enhet?.navn ?? "bedriften";
  const seksjoner: Seksjon[] = [];
  if (s?.naa.driftsinntekter != null) {
    const n = s.naa;
    const p = s.ifjor;
    let tekst = `Omsetningen ${periodeTekst(s)} var ${kr(n.driftsinntekter!)}.`;
    if (p?.driftsinntekter) {
      const e = Math.round(((n.driftsinntekter! - p.driftsinntekter) / Math.abs(p.driftsinntekter)) * 100);
      tekst += e === 0 ? " Det er omtrent som året før." : ` Det er ${Math.abs(e)} % ${e > 0 ? "mer" : "mindre"} enn året før.`;
    }
    if (n.driftsresultat != null && n.driftsinntekter) {
      const m = (n.driftsresultat / n.driftsinntekter) * 100;
      tekst += n.driftsresultat >= 0
        ? ` Driftsresultatet ble ${kr(n.driftsresultat)}, eller ${m.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} % av omsetningen.`
        : ` Driften gikk med underskudd på ${kr(Math.abs(n.driftsresultat))}.`;
    }
    seksjoner.push({ overskrift: "Slik går det", tekst, grunnlag: "data" });
  } else {
    seksjoner.push({ overskrift: "Slik går det", tekst: "Tallene for perioden er ikke klare ennå. De kommer i neste utgave.", grunnlag: "vurdering" });
  }
  const viktig = signaler.find((x) => x.alvor !== "info") ?? signaler[0];
  if (viktig) seksjoner.push({ overskrift: "Det betyr for oss", tekst: viktig.detalj, grunnlag: "vurdering" });
  const t = tips[0];
  if (t) seksjoner.push({ overskrift: "Fra ledelsen", tekst: t.eksempelSetning, grunnlag: "vurdering" });
  seksjoner.push({ overskrift: "Lurer du på noe?", tekst: "Svar på denne e-posten, så samler vi spørsmålene og svarer alle i neste utgave.", grunnlag: "vurdering" });
  return { tittel: `Slik går det hos ${navn}`, seksjoner, generertAv: "mal", merknad: process.env.ANTHROPIC_API_KEY ? null : "Laget med fast mal fordi ANTHROPIC_API_KEY ikke er satt." };
}

async function claudeUtgave(enhet: Enhet | null, s: Sammenligning | null, signaler: Signal[], tips: Strategitips[], tilbakemelding?: string): Promise<Omit<Proveutgave, "tallsjekk">> {
  const client = new Anthropic();
  const fakta = s ? byggFakta(s).map((f) => ({ ...f, verdi: Math.round(f.verdi * 10) / 10 })) : [];
  const system = [
    "Du skriver en kort månedlig utgave til ALLE ansatte i en norsk bedrift, på enkelt bokmål.",
    "Målet er informasjonsåpenhet og inkludering: alle skal forstå hvordan det går og hvorfor, også de på gulvet og de med et annet morsmål.",
    "Regler for tall: bruk BARE tall fra listen over fakta. Beløp over én million skrives med én desimal i millioner (4,2 millioner kroner). Andre beløp rundes til nærmeste tusen. Prosent skrives som heltall, unntatt marginer med én desimal.",
    "Ikke nevn lønn til enkeltpersoner. Ikke spekuler i oppsigelser. Skriv kort: 3–5 seksjoner, maks 60 ord per seksjon.",
    "Merk hver seksjon med grunnlag «data» hvis den bygger på tall, ellers «vurdering».",
  ].join("\n");
  const bruker = JSON.stringify({ bedrift: enhet ? { navn: enhet.navn, bransje: enhet.naeringskode?.beskrivelse, ansatte: enhet.antallAnsatte } : null, periode: s?.naa.periode, fakta, signaler, kommunikasjonsrad: tips.map((t) => ({ prinsipp: t.prinsippNavn, gjor: t.gjorDette })) });
  const svar = await client.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    system,
    messages: [{ role: "user", content: tilbakemelding ? `${bruker}\n\nForrige utkast hadde tall som ikke stemte: ${tilbakemelding}. Rett dem.` : bruker }],
    output_config: { effort: "medium", format: jsonSchemaOutputFormat(SCHEMA) },
  } as Parameters<typeof client.messages.parse>[0]);
  if (svar.stop_reason === "refusal" || !svar.parsed_output) throw new Error("Modellen ga ikke et gyldig utkast.");
  const ut = svar.parsed_output as { tittel: string; seksjoner: Seksjon[] };
  return { ...ut, generertAv: "claude", merknad: null };
}

export async function lagProveutgave(enhet: Enhet | null, s: Sammenligning | null, signaler: Signal[], tips: Strategitips[]): Promise<Proveutgave> {
  const fakta = s ? byggFakta(s) : [];
  const sjekk = (u: Omit<Proveutgave, "tallsjekk">) => sjekkTekst(u.seksjoner.map((x) => x.tekst).join("\n"), fakta);
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      let utkast = await claudeUtgave(enhet, s, signaler, tips);
      let kontroll = sjekk(utkast);
      if (!kontroll.ok) {
        utkast = await claudeUtgave(enhet, s, signaler, tips, kontroll.avvik.map((a) => a.raa).join(", "));
        kontroll = sjekk(utkast);
      }
      return { ...utkast, tallsjekk: kontroll, merknad: kontroll.ok ? null : "Tallsjekken fant avvik også etter nytt forsøk. Utkastet må ikke sendes før det er rettet." };
    } catch (e) {
      const mal = malUtgave(enhet, s, signaler, tips);
      return { ...mal, tallsjekk: sjekk(mal), merknad: `Claude feilet (${(e as Error).message}). Viser fast mal.` };
    }
  }
  const mal = malUtgave(enhet, s, signaler, tips);
  return { ...mal, tallsjekk: sjekk(mal) };
}

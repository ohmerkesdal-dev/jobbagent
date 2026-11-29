import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { fetchNavLedigeStillinger } from "@/lib/nav-ledige-stillinger";
import { fetchBraveWebSearch } from "@/lib/brave-search";
import type { BriefInput, Datagrunnlag, Kompetansebrief } from "@/lib/bedrift-types";

const MODEL = "claude-opus-5-5";
const MAKS_KONKURRENTER = 5;

const client = new Anthropic();

function ord(tekst: string): string[] {
  return tekst
    .toLowerCase()
    .split(/[^a-zæøå0-9-]+/)
    .filter((o) => o.length >= 4);
}

export async function hentDatagrunnlag(
  bedriftsnavn: string,
  input: BriefInput,
): Promise<Datagrunnlag> {
  const merknader: string[] = [];
  const konkurrenter = input.konkurrenter.slice(0, MAKS_KONKURRENTER);

  const bransjeJobb = fetchNavLedigeStillinger(
    {
      name: bedriftsnavn,
      seeking: input.roller,
      industry: input.bransje,
      geography: input.lokasjon,
      bio: "",
    },
    ord(`${input.bransje} ${input.roller}`),
    { size: 30 },
  ).catch(() => {
    merknader.push("NAV-stillinger for bransjen kunne ikke hentes.");
    return [];
  });

  const konkurrentJobber = konkurrenter.map((k) =>
    fetchNavLedigeStillinger(
      { name: bedriftsnavn, seeking: k, industry: "", geography: "", bio: "" },
      [k.toLowerCase()],
      { size: 15 },
    )
      .then((funn) =>
        funn
          .filter((f) => f.company?.toLowerCase().includes(k.toLowerCase()))
          .map((f) => ({ konkurrent: k, tittel: f.title, url: f.url })),
      )
      .catch(() => {
        merknader.push(`NAV-stillinger for ${k} kunne ikke hentes.`);
        return [];
      }),
  );

  const harBrave = !!process.env.BRAVE_SEARCH_API_KEY?.trim();
  if (!harBrave && konkurrenter.length > 0) {
    merknader.push("Nettsøk etter konkurrentenes studentrekruttering er av (BRAVE_SEARCH_API_KEY mangler).");
  }
  const konkurrentNyheter = harBrave
    ? konkurrenter.map(async (k) => {
        const svar = await fetchBraveWebSearch(
          `"${k}" internship OR trainee OR sommerjobb OR karrieredag OR bedriftspresentasjon`,
          { maxResults: 5 },
        );
        if (!svar.ok) {
          merknader.push(`Nettsøk for ${k} feilet: ${svar.detail}`);
          return [];
        }
        return svar.items
          .filter((i) => i.title && i.link)
          .map((i) => ({ konkurrent: k, tittel: i.title!, url: i.link!, utdrag: i.snippet }));
      })
    : [];

  const [bransje, konkJobb, konkNyheter] = await Promise.all([
    bransjeJobb,
    Promise.all(konkurrentJobber),
    Promise.all(konkurrentNyheter),
  ]);

  return {
    hentet: new Date().toISOString(),
    bransjestillinger: bransje.map((f) => ({ tittel: f.title, bedrift: f.company, url: f.url })),
    konkurrentstillinger: konkJobb.flat(),
    konkurrentnyheter: konkNyheter.flat(),
    merknader,
  };
}

const grunnlag = { type: "string", enum: ["data", "vurdering"] } as const;
const nivaa = { type: "string", enum: ["høy", "middels", "lav"] } as const;

const BRIEF_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "sammendrag",
    "kompetansehull",
    "fremtidige_behov",
    "konkurrentbilde",
    "tilstedevaerelse",
    "tiltak_neste_semester",
    "usikkerhet",
  ],
  properties: {
    sammendrag: { type: "string" },
    kompetansehull: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kompetanse", "hvorfor", "hast", "grunnlag", "kilde"],
        properties: {
          kompetanse: { type: "string" },
          hvorfor: { type: "string" },
          hast: nivaa,
          grunnlag,
          kilde: { type: "string" },
        },
      },
    },
    fremtidige_behov: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["trend", "konsekvens", "tidshorisont", "grunnlag", "kilde"],
        properties: {
          trend: { type: "string" },
          konsekvens: { type: "string" },
          tidshorisont: { type: "string" },
          grunnlag,
          kilde: { type: "string" },
        },
      },
    },
    konkurrentbilde: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["konkurrent", "observasjon", "grunnlag", "kilde"],
        properties: {
          konkurrent: { type: "string" },
          observasjon: { type: "string" },
          grunnlag,
          kilde: { type: "string" },
        },
      },
    },
    tilstedevaerelse: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["hvor", "hvorfor", "prioritet", "grunnlag"],
        properties: {
          hvor: { type: "string" },
          hvorfor: { type: "string" },
          prioritet: nivaa,
          grunnlag,
        },
      },
    },
    tiltak_neste_semester: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["tiltak", "hvorfor"],
        properties: {
          tiltak: { type: "string" },
          hvorfor: { type: "string" },
        },
      },
    },
    usikkerhet: { type: "string" },
  },
} as const;

const SYSTEM = `Du er rådgiver for norske bedrifter som vil rekruttere studenter og nyutdannede tidlig, før konkurrentene. Du skriver en kompetansebrief: én side beslutningsgrunnlag for HR og ledelse.

Regler for troverdighet:
- Sett grunnlag "data" bare når påstanden bygger på datagrunnlaget du får (stillingsannonser, nettsøk) eller på bedriftens egne opplysninger. Oppgi i "kilde" hvilke annonser, treff eller opplysninger det gjelder, konkret.
- Alt annet er grunnlag "vurdering", og kilden beskriver resonnementet kort (f.eks. "generell bransjekunnskap").
- Finn aldri på tall, navn på personer, annonser eller hendelser. Har du ikke data om en konkurrent, si det i observasjonen i stedet for å gjette.
- Skoler, studieretninger og arrangementer i "tilstedevaerelse" er vurderinger med mindre datagrunnlaget nevner dem.
- Skriv "usikkerhet" ærlig: hva briefen ikke kan si noe sikkert om, og hva bedriften bør sjekke selv.

Stil: norsk bokmål, korte setninger, konkret. 3–6 punkter per liste. Unngå floskler som "resultatorientert", "brenner for", "robuste løsninger".`;

export async function genererBrief(
  bedriftsnavn: string,
  input: BriefInput,
  data: Datagrunnlag,
): Promise<Kompetansebrief> {
  const bruker = `BEDRIFT: ${bedriftsnavn}
Bransje: ${input.bransje}
Lokasjon: ${input.lokasjon}
Antall ansatte: ${input.antall_ansatte || "ikke oppgitt"}
Roller de vil rekruttere studenter/nyutdannede til: ${input.roller || "ikke oppgitt"}

Dagens kompetanse i bedriften (bedriftens egne ord):
${input.dagens_kompetanse || "ikke oppgitt"}

Planer og retning de neste 3–5 årene (bedriftens egne ord):
${input.planer || "ikke oppgitt"}

Konkurrenter om de samme kandidatene: ${input.konkurrenter.join(", ") || "ikke oppgitt"}

DATAGRUNNLAG (hentet ${data.hentet}):

Aktive NAV-stillinger i bransjen (${data.bransjestillinger.length} treff):
${data.bransjestillinger.map((s) => `- ${s.tittel}${s.bedrift ? ` (${s.bedrift})` : ""}`).join("\n") || "- ingen treff"}

Aktive NAV-stillinger hos konkurrentene (${data.konkurrentstillinger.length} treff):
${data.konkurrentstillinger.map((s) => `- ${s.konkurrent}: ${s.tittel}`).join("\n") || "- ingen treff"}

Nettsøk om konkurrentenes studentrekruttering (${data.konkurrentnyheter.length} treff):
${data.konkurrentnyheter.map((n) => `- ${n.konkurrent}: ${n.tittel}${n.utdrag ? ` – ${n.utdrag}` : ""}`).join("\n") || "- ingen treff"}

Merknader om datainnhentingen:
${data.merknader.map((m) => `- ${m}`).join("\n") || "- ingen"}

Lag kompetansebriefen.`;

  const svar = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: "user", content: bruker }],
    output_config: { effort: "high", format: jsonSchemaOutputFormat(BRIEF_SCHEMA) },
  });

  if (svar.stop_reason === "refusal") {
    throw new Error("Modellen avslo å lage briefen. Prøv å formulere opplysningene annerledes.");
  }
  if (!svar.parsed_output) {
    throw new Error("Klarte ikke å tolke svaret fra modellen.");
  }
  return svar.parsed_output as Kompetansebrief;
}

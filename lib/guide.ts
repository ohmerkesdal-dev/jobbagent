// «Guide meg»: en omvisning der en peker glir til ekte elementer på tvers av sidene.
// Ren logikk (steg, lagring og posisjonering) ligger her så den kan testes uten nettleser.
// Mål i grensesnittet merkes med data-guide="<id>".

export type GuideSteg = {
  id: string;
  /** Siden steget hører til. Guiden navigerer dit selv. */
  sti: string;
  /** data-guide-verdien pekeren skal til. */
  mal: string;
  /** Brukes hvis målet ikke finnes (for eksempel tom side). */
  reserve?: string;
  tittel: string;
  tekst: string;
};

export const GUIDE_STEG: GuideSteg[] = [
  {
    id: "oppdater",
    sti: "/finn",
    mal: "finn-oppdater",
    reserve: "nav-finn",
    tittel: "Her starter du",
    tekst: "Trykk Oppdater, så henter jeg ferske stillinger fra NAV og vekstsignaler fra nyhetene, tilpasset profilen din.",
  },
  {
    id: "kjenn",
    sti: "/kjenn",
    mal: "kjenn-steg",
    reserve: "nav-kjenn",
    tittel: "Fortell hvem du er",
    tekst: "Fire korte steg om erfaring, verdier og arbeidsstil. Jo mer jeg vet, desto mer personlige blir søknadene.",
  },
  {
    id: "sok",
    sti: "/sok",
    mal: "sok-generer",
    reserve: "nav-sok",
    tittel: "La meg skrive søknaden",
    tekst: "Velg en stilling fra feeden din, så skriver jeg et søknadsbrev basert på profilen og CV-en din.",
  },
  {
    id: "pipeline",
    sti: "/pipeline",
    mal: "pipeline-url",
    reserve: "nav-pipeline",
    tittel: "Følg opp alt på ett sted",
    tekst: "Lim inn en lenke fra Finn, LinkedIn eller NAV. Jeg minner deg på når det er på tide å følge opp.",
  },
  {
    id: "ferdig",
    sti: "/pipeline",
    mal: "guide-knapp",
    tittel: "Det var det!",
    tekst: "Trykk Guide meg når du vil se omvisningen igjen.",
  },
];

export type GuideTilstand = { aktiv: boolean; steg: number };

export const GUIDE_NOKKEL = "jobbagent_guide";
export const GUIDE_FERDIG_NOKKEL = "jobbagent_guide_ferdig";
/** Settes første gang guiden starter, så den bare starter av seg selv én gang per bruker. */
export const GUIDE_SETT_NOKKEL = "jobbagent_guide_sett";
/** Siden alle nye brukere lander på (fra forsiden og etter onboarding). */
export const GUIDE_AUTOSTART_STI = "/finn";

/** Guiden starter av seg selv på feeden for brukere som aldri har sett den. */
export function skalAutostarte(sti: string, harSett: boolean, aktiv: boolean): boolean {
  return sti === GUIDE_AUTOSTART_STI && !harSett && !aktiv;
}

export function lesTilstand(raw: string | null): GuideTilstand {
  try {
    const t = JSON.parse(raw ?? "null") as Partial<GuideTilstand> | null;
    if (!t || t.aktiv !== true || typeof t.steg !== "number") return { aktiv: false, steg: 0 };
    return { aktiv: true, steg: klem(Math.trunc(t.steg), 0, GUIDE_STEG.length - 1) };
  } catch {
    return { aktiv: false, steg: 0 };
  }
}

export function klem(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

export type Rekt = { top: number; left: number; width: number; height: number };
export type Plassering = {
  peker: { x: number; y: number };
  boble: { x: number; y: number; under: boolean };
};

const MARG = 16;
const AVSTAND = 18;

/**
 * Regner ut hvor pekerspissen og snakkeboblen skal stå, gitt målets rektangel (viewport-koordinater),
 * vinduets størrelse og boblens størrelse. Boblen legges under målet hvis det er plass, ellers over,
 * og holdes alltid innenfor vinduet.
 */
export function beregnPlassering(
  mal: Rekt | null,
  vindu: { bredde: number; hoyde: number },
  boble: { bredde: number; hoyde: number },
): Plassering {
  const maksX = vindu.bredde - boble.bredde - MARG;
  const maksY = vindu.hoyde - boble.hoyde - MARG;
  if (!mal) {
    const x = klem((vindu.bredde - boble.bredde) / 2, MARG, maksX);
    const y = klem((vindu.hoyde - boble.hoyde) / 2, MARG, maksY);
    return { peker: { x: x + boble.bredde / 2, y: y - 8 }, boble: { x, y, under: true } };
  }
  // Spissen lander litt inn i målet, nede til høyre for midten, slik en ekte mus ville gjort.
  const peker = {
    x: klem(mal.left + Math.min(mal.width * 0.6, mal.width - 6), 4, vindu.bredde - 4),
    y: klem(mal.top + mal.height * 0.6, 4, vindu.hoyde - 4),
  };
  const plassUnder = mal.top + mal.height + AVSTAND + boble.hoyde <= vindu.hoyde - MARG;
  const plassOver = mal.top - AVSTAND - boble.hoyde >= MARG;
  const under = plassUnder || !plassOver;
  const y = klem(under ? mal.top + mal.height + AVSTAND : mal.top - AVSTAND - boble.hoyde, MARG, maksY);
  const x = klem(mal.left + mal.width / 2 - boble.bredde / 2, MARG, maksX);
  return { peker, boble: { x, y, under } };
}

// Signaler fra regnskap og register, og råd til lederen om intern kommunikasjon etter faste prinsipper.
// Ren modul, testbar med `node --test`.
import type { Enhet, Kontekst, PrinsippId, Sammenligning, Signal, SignalId, Strategitips } from "./types";

export const PRINSIPPER: Record<PrinsippId, { navn: string; hvorfor: string }> = {
  hvorfor_for_hva: {
    navn: "Forklar hvorfor før hva",
    hvorfor: "Folk godtar en beslutning lettere når de forstår grunnen. Uten grunn fyller de inn sin egen.",
  },
  hva_endres_ikke: {
    navn: "Si tydelig hva som ikke endres",
    hvorfor: "Ved endringer er usikkerhet om lønn, titler og arbeidsplass den største kilden til uro.",
  },
  alle_samtidig: {
    navn: "Alle får vite det samme, samtidig",
    hvorfor: "Når noen hører det først i lunsjen og andre aldri, oppstår rykter og en følelse av å stå utenfor.",
  },
  tidlig_og_aerlig: {
    navn: "Dårlige nyheter tidlig og ærlig",
    hvorfor: "Ansatte merker ofte at noe er galt før ledelsen sier det. Taushet tolkes som at det er verre enn det er.",
  },
  koble_til_hverdagen: {
    navn: "Koble tallene til hverdagen",
    hvorfor: "Tall betyr lite før de forklarer noe folk kjenner igjen, som hvorfor det er travelt.",
  },
  feire_delmal: {
    navn: "Feir delmål",
    hvorfor: "Synlige seire underveis holder motivasjonen oppe, særlig under lange endringer (jf. Kotters endringsmodell).",
  },
  linjen_forst: {
    navn: "Lederne i linjen først",
    hvorfor: "De ansatte spør sin nærmeste leder. Hvis avdelingslederne ikke vet mer enn dem, mister de tillit.",
  },
  toveis: {
    navn: "Gjør det toveis",
    hvorfor: "Inkludering betyr også å bli hørt. Spørsmål som blir besvart synlig bygger tillit for alle.",
  },
  gjenta: {
    navn: "Gjenta budskapet",
    hvorfor: "Et viktig budskap må høres flere ganger og i flere kanaler før det sitter.",
  },
};

function pst(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return ((a - b) / Math.abs(b)) * 100;
}

function margin(r: number | null | undefined, i: number | null | undefined): number | null {
  if (r == null || i == null || i === 0) return null;
  return (r / i) * 100;
}

export function formaterProsent(v: number): string {
  const r = Math.round(Math.abs(v));
  return `${r} %`;
}

export function finnSignaler(s: Sammenligning | null, enhet: Enhet | null, kontekst: Kontekst = {}): Signal[] {
  const sig: Signal[] = [];
  if (enhet?.konkurs || enhet?.underAvvikling) {
    sig.push({ id: "konkurs_avvikling", tittel: "Konkurs eller avvikling registrert", detalj: "Enhetsregisteret viser konkurs eller avvikling.", alvor: "viktig" });
  }
  if (!s) {
    sig.push({ id: "mangler_data", tittel: "Mangler regnskapstall", detalj: "Ingen tall er hentet ennå. Koble til regnskapet eller last opp saldobalanse.", alvor: "info" });
  } else {
    const n = s.naa;
    const p = s.ifjor;
    const vekst = pst(n.driftsinntekter, p?.driftsinntekter);
    if (vekst !== null && vekst >= 5) {
      sig.push({ id: "vekst", tittel: `Omsetningen opp ${formaterProsent(vekst)}`, detalj: "Vekst gir ofte mer å gjøre. Folk vil vite hvorfor det er travelt og om det varer.", alvor: "info" });
    }
    if (vekst !== null && vekst <= -5) {
      sig.push({ id: "nedgang", tittel: `Omsetningen ned ${formaterProsent(vekst)}`, detalj: "Nedgang merkes ofte på gulvet før den forklares. Uforklart nedgang skaper rykter.", alvor: "viktig" });
    }
    const mn = margin(n.driftsresultat, n.driftsinntekter);
    const mp = margin(p?.driftsresultat, p?.driftsinntekter);
    if (mn !== null && mp !== null && mn - mp <= -2) {
      sig.push({ id: "margin_fall", tittel: "Lavere driftsmargin enn i fjor", detalj: `Driftsmarginen falt med ${Math.round(Math.abs(mn - mp))} prosentpoeng.`, alvor: "obs" });
    }
    if (mn !== null && mp !== null && mn - mp >= 2) {
      sig.push({ id: "margin_okning", tittel: "Bedre driftsmargin enn i fjor", detalj: `Driftsmarginen økte med ${Math.round(mn - mp)} prosentpoeng.`, alvor: "info" });
    }
    if (n.driftsresultat != null && n.driftsresultat < 0) {
      sig.push({ id: "underskudd", tittel: "Driftsunderskudd", detalj: "Driftsresultatet er negativt i perioden.", alvor: "viktig" });
    }
    const lonnVekst = pst(n.lonnskostnad, p?.lonnskostnad);
    if (lonnVekst !== null && vekst !== null && lonnVekst - vekst >= 5) {
      sig.push({ id: "lonn_raskere", tittel: "Lønnskostnadene øker raskere enn omsetningen", detalj: `Lønn opp ${formaterProsent(lonnVekst)}, omsetning ${vekst >= 0 ? "opp" : "ned"} ${formaterProsent(vekst)}.`, alvor: "obs" });
    }
  }
  if (enhet?.antallAnsatte != null && enhet.antallAnsatte >= 50) {
    sig.push({ id: "informasjonsplikt", tittel: "Over 50 ansatte", detalj: "Etter arbeidsmiljøloven kapittel 8 skal virksomheter med minst 50 ansatte informere om økonomi og utvikling (må bekreftes juridisk).", alvor: "info" });
  }
  if (kontekst.omstilling) {
    sig.push({ id: "omstilling", tittel: "Omstilling pågår", detalj: "Endringer i roller, titler eller organisering er den vanligste kilden til uro.", alvor: "viktig" });
  }
  if (kontekst.andelUtenlandske != null && kontekst.andelUtenlandske >= 0.2) {
    sig.push({ id: "mange_utenlandske", tittel: "Mange med et annet morsmål", detalj: `Omtrent ${Math.round(kontekst.andelUtenlandske * 100)} % har et annet morsmål enn norsk.`, alvor: "obs" });
  }
  if (kontekst.nyeAnsatteSisteAar != null && enhet?.antallAnsatte && kontekst.nyeAnsatteSisteAar / enhet.antallAnsatte >= 0.2) {
    sig.push({ id: "mange_nyansatte", tittel: "Mange nyansatte", detalj: "Nyansatte mangler historien om hvorfor ting er som de er.", alvor: "obs" });
  }
  if (kontekst.flereLokasjoner) {
    sig.push({ id: "flere_lokasjoner", tittel: "Flere arbeidssteder", detalj: "De på andre lokasjoner hører ikke praten på hovedkontoret.", alvor: "obs" });
  }
  return sig;
}

type Regel = { prinsipp: PrinsippId; gjor: string; eksempel: (s: Sammenligning | null) => string };

function fmtMill(v: number | null | undefined): string {
  if (v == null) return "–";
  return `${(v / 1e6).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} millioner kroner`;
}

const REGLER: Partial<Record<SignalId, Regel[]>> = {
  vekst: [
    { prinsipp: "koble_til_hverdagen", gjor: "Forklar at travelheten skyldes veksten, og hvilke oppdrag som driver den.", eksempel: (s) => `Omsetningen var ${fmtMill(s?.naa.driftsinntekter)}. Det er derfor mange av dere har hatt det travelt.` },
    { prinsipp: "feire_delmal", gjor: "Takk for innsatsen, og nevn én konkret ting som gikk bra.", eksempel: () => "Takk til alle som har stått på. Veksten er deres fortjeneste." },
  ],
  nedgang: [
    { prinsipp: "tidlig_og_aerlig", gjor: "Si det før ryktene gjør det, og forklar hva ledelsen gjør med det.", eksempel: () => "Vi har hatt færre oppdrag enn i fjor. Her er hva vi gjør for å snu det, og hva det betyr for dere." },
    { prinsipp: "hva_endres_ikke", gjor: "Si tydelig hva nedgangen ikke betyr, hvis det er sant.", eksempel: () => "Dette betyr ikke nedbemanning. Vi tar ned innleie og utsetter investeringer." },
  ],
  margin_fall: [
    { prinsipp: "hvorfor_for_hva", gjor: "Forklar hvorfor marginen falt før du ber om tiltak, for eksempel høyere innkjøpspriser.", eksempel: () => "Innkjøpsprisene har økt mer enn vi har klart å ta igjen. Derfor ser vi på pris og svinn." },
  ],
  margin_okning: [
    { prinsipp: "feire_delmal", gjor: "Vis at forbedringen henger sammen med noe folk har gjort.", eksempel: () => "Bedre planlegging har gitt mindre svinn. Det synes på bunnlinjen." },
  ],
  underskudd: [
    { prinsipp: "tidlig_og_aerlig", gjor: "Vær åpen om underskuddet og om planen. Ikke vent til årsregnskapet.", eksempel: () => "Vi gikk med underskudd denne perioden. Her er hvorfor, og hva vi gjør nå." },
    { prinsipp: "linjen_forst", gjor: "Gå gjennom budskapet med avdelingslederne før det går til alle, så de kan svare på spørsmål.", eksempel: () => "Avdelingslederne har fått gjennomgangen først og kan svare på spørsmål." },
  ],
  lonn_raskere: [
    { prinsipp: "hvorfor_for_hva", gjor: "Forklar sammenhengen mellom bemanning og oppdrag, uten å peke på enkeltpersoner.", eksempel: () => "Vi har ansatt for å ta unna økt etterspørsel. Nå må oppdragene følge etter." },
  ],
  informasjonsplikt: [
    { prinsipp: "alle_samtidig", gjor: "Bruk månedsutgaven som fast kanal for informasjon om økonomi og utvikling, og del den med de tillitsvalgte.", eksempel: () => "Som vanlig får alle månedens tall og utsikter samme dag." },
  ],
  konkurs_avvikling: [
    { prinsipp: "tidlig_og_aerlig", gjor: "Søk råd før noe kommuniseres. Regnskapsfører og advokat bør se budskapet først.", eksempel: () => "Vi informerer så snart vi vet mer, og senest innen fredag." },
  ],
  omstilling: [
    { prinsipp: "hva_endres_ikke", gjor: "Si eksplisitt hva som ikke endres: lønn, titler, arbeidssted, nærmeste leder.", eksempel: () => "Lønn, titler og hvilken avdeling du tilhører endres ikke." },
    { prinsipp: "linjen_forst", gjor: "Brief avdelingslederne dagen før, så de kan svare sitt team.", eksempel: () => "Din nærmeste leder har fått informasjonen og kan svare på spørsmål." },
    { prinsipp: "toveis", gjor: "Inviter spørsmål, og svar på dem samlet i neste utgave.", eksempel: () => "Svar på denne e-posten hvis du lurer på noe. Vi svarer alle samlet." },
    { prinsipp: "gjenta", gjor: "Gjenta hovedbudskapet i flere utgaver til endringen er gjennomført.", eksempel: () => "Som nevnt forrige måned: ingen mister jobben som følge av endringen." },
  ],
  mange_utenlandske: [
    { prinsipp: "alle_samtidig", gjor: "Send utgaven på de språkene de ansatte bruker, samme dag som den norske.", eksempel: () => "Denne utgaven finnes også på polsk og engelsk." },
  ],
  mange_nyansatte: [
    { prinsipp: "koble_til_hverdagen", gjor: "Gi nyansatte de siste utgavene samlet, og forklar bakgrunnen for viktige beslutninger.", eksempel: () => "Er du ny? Her er de tre siste utgavene, så du vet hva vi har vært gjennom." },
  ],
  flere_lokasjoner: [
    { prinsipp: "alle_samtidig", gjor: "La hver lokasjon bidra med én sak, så alle ser hele bedriften.", eksempel: () => "Fra avdelingen i Ålesund: ny kunde i havbruk." },
  ],
  mangler_data: [
    { prinsipp: "alle_samtidig", gjor: "Start med det som finnes: beslutninger fra ledermøtet, datoer og nye ansatte. Tallene kan komme senere.", eksempel: () => "Denne måneden: to nye kolleger og ny vaktordning fra januar." },
  ],
};

export function lagStrategitips(signaler: Signal[], s: Sammenligning | null, maks = 6): Strategitips[] {
  const ut: Strategitips[] = [];
  const settPrinsipper = new Set<string>();
  const sortert = [...signaler].sort((a, b) => rang(b.alvor) - rang(a.alvor));
  for (const sig of sortert) {
    for (const r of REGLER[sig.id] ?? []) {
      const nokkel = `${sig.id}:${r.prinsipp}`;
      if (settPrinsipper.has(nokkel)) continue;
      settPrinsipper.add(nokkel);
      ut.push({
        signal: sig.id,
        prinsipp: r.prinsipp,
        prinsippNavn: PRINSIPPER[r.prinsipp].navn,
        hvorfor: PRINSIPPER[r.prinsipp].hvorfor,
        gjorDette: r.gjor,
        eksempelSetning: r.eksempel(s),
      });
    }
  }
  return ut.slice(0, maks);
}

function rang(a: Signal["alvor"]): number {
  return a === "viktig" ? 3 : a === "obs" ? 2 : 1;
}

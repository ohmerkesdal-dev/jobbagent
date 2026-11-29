export const BEDRIFT_TOKEN_KEY = "jobbagent_bedrift_token";

export type ArrangementType =
  | "besoksdag"
  | "bedpres"
  | "karrieremesse"
  | "skolebesok"
  | "middag"
  | "konferanse"
  | "traineeprogram"
  | "annet";

export const ARRANGEMENT_TYPER: { verdi: ArrangementType; label: string }[] = [
  { verdi: "besoksdag", label: "Besøksdag" },
  { verdi: "bedpres", label: "Bedriftspresentasjon" },
  { verdi: "karrieremesse", label: "Karrieremesse" },
  { verdi: "skolebesok", label: "Skolebesøk" },
  { verdi: "middag", label: "Middag" },
  { verdi: "konferanse", label: "Konferanse" },
  { verdi: "traineeprogram", label: "Traineeprogram" },
  { verdi: "annet", label: "Annet" },
];

export type Bedrift = {
  id: string;
  navn: string;
  kontakt_epost: string | null;
  opprettet: string;
};

export type Arrangement = {
  id: string;
  tittel: string;
  type: ArrangementType;
  dato: string | null;
  internship_beskrivelse: string | null;
  innsjekk_kode: string;
  opprettet: string;
};

export type ArrangementMedAntall = Arrangement & { antall_innsjekker: number };

export type DeltakerRad = {
  innsjekk_id: string;
  deltaker_id: string;
  navn: string;
  epost: string;
  studiested: string | null;
  studieretning: string | null;
  aarstrinn: string | null;
  interesser: string | null;
  drommerolle: string | null;
  drommearbeidsgiver: boolean;
  notat: string | null;
  sjekket_inn: string;
  antall_arrangementer: number;
};

export type BriefInput = {
  bransje: string;
  lokasjon: string;
  antall_ansatte: string;
  dagens_kompetanse: string;
  planer: string;
  konkurrenter: string[];
  roller: string;
};

export type Grunnlag = "data" | "vurdering";

export type Kompetansebrief = {
  sammendrag: string;
  kompetansehull: {
    kompetanse: string;
    hvorfor: string;
    hast: "høy" | "middels" | "lav";
    grunnlag: Grunnlag;
    kilde: string;
  }[];
  fremtidige_behov: {
    trend: string;
    konsekvens: string;
    tidshorisont: string;
    grunnlag: Grunnlag;
    kilde: string;
  }[];
  konkurrentbilde: {
    konkurrent: string;
    observasjon: string;
    grunnlag: Grunnlag;
    kilde: string;
  }[];
  tilstedevaerelse: {
    hvor: string;
    hvorfor: string;
    prioritet: "høy" | "middels" | "lav";
    grunnlag: Grunnlag;
  }[];
  tiltak_neste_semester: { tiltak: string; hvorfor: string }[];
  usikkerhet: string;
};

export type Datagrunnlag = {
  hentet: string;
  bransjestillinger: { tittel: string; bedrift?: string; url: string }[];
  konkurrentstillinger: { konkurrent: string; tittel: string; url: string }[];
  konkurrentnyheter: { konkurrent: string; tittel: string; url: string; utdrag?: string }[];
  merknader: string[];
};

export type LagretBrief = {
  id: string;
  input: BriefInput;
  datagrunnlag: Datagrunnlag;
  brief: Kompetansebrief;
  opprettet: string;
};

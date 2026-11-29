// Felles typer for Innblikk. Kun typer her, slik at modulene kan testes med Node uten byggesteg.

export type KildeSystem = "brreg" | "fiken" | "tripletex" | "poweroffice" | "saldobalanse" | "demo";

export type Periode = { fra: string; til: string }; // ISO-datoer, YYYY-MM-DD

export type Nokkeltall = {
  periode: Periode;
  driftsinntekter: number | null;
  varekostnad: number | null;
  lonnskostnad: number | null;
  andreDriftskostnader: number | null;
  driftsresultat: number | null;
  aarsresultat: number | null;
  sumEiendeler?: number | null;
  sumEgenkapital?: number | null;
  sumGjeld?: number | null;
};

export type Sammenligning = { naa: Nokkeltall; ifjor: Nokkeltall | null };

export type Enhet = {
  orgnr: string;
  navn: string;
  organisasjonsform: string | null;
  naeringskode: { kode: string; beskrivelse: string } | null;
  antallAnsatte: number | null;
  kommune: string | null;
  stiftelsesdato: string | null;
  konkurs: boolean;
  underAvvikling: boolean;
  dagligLeder: string | null;
  styreleder: string | null;
};

export type SignalId =
  | "vekst"
  | "nedgang"
  | "margin_fall"
  | "margin_okning"
  | "underskudd"
  | "lonn_raskere"
  | "informasjonsplikt"
  | "konkurs_avvikling"
  | "omstilling"
  | "mange_utenlandske"
  | "mange_nyansatte"
  | "flere_lokasjoner"
  | "mangler_data";

export type Signal = {
  id: SignalId;
  tittel: string;
  detalj: string;
  alvor: "info" | "obs" | "viktig";
};

export type PrinsippId =
  | "hvorfor_for_hva"
  | "hva_endres_ikke"
  | "alle_samtidig"
  | "tidlig_og_aerlig"
  | "koble_til_hverdagen"
  | "feire_delmal"
  | "linjen_forst"
  | "toveis"
  | "gjenta";

export type Strategitips = {
  signal: SignalId;
  prinsipp: PrinsippId;
  prinsippNavn: string;
  hvorfor: string;
  gjorDette: string;
  eksempelSetning: string;
};

// Tillegg som ikke finnes i regnskapet, men som lederen eller regnskapsføreren kan oppgi.
export type Kontekst = {
  omstilling?: boolean;
  andelUtenlandske?: number; // 0–1
  nyeAnsatteSisteAar?: number;
  flereLokasjoner?: boolean;
};

export type KundeStatus = "tilkoblet" | "mangler_tilgang" | "demo" | "feil";

export type Kunde = {
  id: string;
  navn: string;
  orgnr: string | null;
  system: KildeSystem;
  status: KundeStatus;
  melding: string | null;
  data: Sammenligning | null;
  signaler: Signal[];
  tips: Strategitips[];
};

export type KildeStatus = {
  system: KildeSystem;
  navn: string;
  konfigurert: boolean;
  merknad: string;
};

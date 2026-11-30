// Lager en lokal Innblikk-demo i en bedrifts eget design, hentet fra bedriftens nettside.
//
//   node scripts/innblikk-demo-merkevare.mjs norskluftambulanse.no --bransje beredskap
//
// Valg (overstyrer det som ble funnet på nettsiden):
//   --navn "Bedrift AS"   --farge "#c8102e"   --logo https://…/logo.png   --font "Source Sans 3"
//   --bransje logistikk | beredskap | bygg | handel
//
// Resultatet lagres i innblikk-demoer/<domene>.html (ignoreres av git). Åpne filen i nettleseren.
// Filen er til salgsmøtet med bedriften selv. Ikke publiser eller del den uten bedriftens samtykke,
// siden den bruker deres navn og merkevare.
// Krever Node 22.18 eller nyere (leser TypeScript direkte). Eldre Node: legg til --experimental-strip-types.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { hentProfil, normHex } from "../lib/innblikk/profil.ts";

const rot = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--") && !args[args.indexOf(a) - 1]?.startsWith("--"));
const valg = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const BRANSJER = ["logistikk", "beredskap", "bygg", "handel"];

if (!url) {
  console.error("Oppgi en nettadresse, f.eks.: node scripts/innblikk-demo-merkevare.mjs bedrift.no --bransje bygg");
  process.exit(1);
}

let profil;
try {
  profil = await hentProfil(url);
} catch (e) {
  console.error(`Fikk ikke lest ${url}: ${e.message}`);
  console.error("Du kan fortsatt lage demoen ved å oppgi --navn og --farge selv.");
  profil = { url, navn: null, logo: null, ikon: null, primar: null, font: null, farger: [], kilder: [] };
}

const farge = normHex(valg("farge") ?? "") ?? profil.primar ?? "#0e5a52";
const bransje = BRANSJER.includes(valg("bransje")) ? valg("bransje") : "logistikk";
const logo = valg("logo") ?? profil.logo ?? profil.ikon;
const innebygd = {
  navn: valg("navn") ?? profil.navn ?? "",
  farge,
  logo: logo && logo.startsWith("https://") ? logo : null,
  font: valg("font") ?? profil.font ?? null,
  bransje,
};

const mal = await readFile(join(rot, "public/innblikk/demo.html"), "utf8");
const json = JSON.stringify(innebygd).replace(/</g, "\\u003c");
const fontLenke = innebygd.font
  ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(innebygd.font).replace(/%20/g, "+")}:wght@400;600;700&display=swap">`
  : "";
const html = mal.replace("</head>", `${fontLenke}\n<script>window.INNBLIKK_PROFIL = ${json};</script>\n</head>`);

const domene = new URL(profil.url.startsWith("http") ? profil.url : `https://${profil.url}`).hostname.replace(/^www\./, "");
await mkdir(join(rot, "innblikk-demoer"), { recursive: true });
const ut = join(rot, "innblikk-demoer", `${domene}.html`);
await writeFile(ut, html);

console.log(`Navn:     ${innebygd.navn || "(ikke funnet, oppgi --navn)"}`);
console.log(`Farge:    ${innebygd.farge}${profil.farger?.length ? `  (andre farger: ${profil.farger.slice(1).join(", ")})` : ""}`);
console.log(`Logo:     ${innebygd.logo ?? "(ikke funnet, oppgi --logo eller last opp i demoen)"}`);
console.log(`Skrift:   ${innebygd.font ?? "(standard)"}`);
console.log(`Bransje:  ${innebygd.bransje}`);
if (profil.kilder?.length) console.log(`Kilder:   ${profil.kilder.join(" · ")}`);
console.log(`\nLagret:   ${ut}`);
console.log("Åpne filen i nettleseren. Ser noe feil ut, kjør på nytt med --farge, --navn eller --logo.");

// Utsending av notisen: mottakerlister, e-post og lesestatistikk. Rene funksjoner, testbare med Node.
import type { Notis } from "./notis";

export type Mottaker = { navn: string; epost: string; avdeling: string };
export type Avdeling = { navn: string; leder: string; epost: string };

const EPOST = /^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]{2,}$/;

function deler(linje: string): string[] {
  const biter = /[;\t]/.test(linje) ? linje.split(/[;\t]/) : linje.split(",");
  return biter.map((x) => x.trim()).filter(Boolean);
}

/** Leser en liste med én mottaker per linje: «Navn; e-post; avdeling». Avdeling kan utelates. */
export function lesMottakerliste(tekst: string): { mottakere: Mottaker[]; feil: string[] } {
  const mottakere: Mottaker[] = [];
  const feil: string[] = [];
  const sett = new Set<string>();
  tekst.split(/\r?\n/).forEach((raa, i) => {
    const linje = raa.trim();
    if (!linje) return;
    const d = deler(linje);
    const epost = d.find((x) => EPOST.test(x))?.toLowerCase();
    if (!epost) { feil.push(`Linje ${i + 1}: fant ingen gyldig e-postadresse.`); return; }
    if (sett.has(epost)) return;
    sett.add(epost);
    const resten = d.filter((x) => x.toLowerCase() !== epost);
    mottakere.push({ navn: (resten[0] ?? epost.split("@")[0]).slice(0, 120), epost, avdeling: (resten[1] ?? "").slice(0, 80) });
  });
  return { mottakere, feil };
}

/** Leser avdelinger: «Avdeling; leder; e-post til lederen». */
export function lesAvdelingsliste(tekst: string): { avdelinger: Avdeling[]; feil: string[] } {
  const avdelinger: Avdeling[] = [];
  const feil: string[] = [];
  const sett = new Set<string>();
  tekst.split(/\r?\n/).forEach((raa, i) => {
    const linje = raa.trim();
    if (!linje) return;
    const d = deler(linje);
    const epost = d.find((x) => EPOST.test(x))?.toLowerCase() ?? "";
    const resten = d.filter((x) => x.toLowerCase() !== epost);
    const navn = (resten[0] ?? "").slice(0, 80);
    if (!navn) { feil.push(`Linje ${i + 1}: mangler navn på avdelingen.`); return; }
    if (sett.has(navn.toLowerCase())) return;
    sett.add(navn.toLowerCase());
    avdelinger.push({ navn, leder: (resten[1] ?? "").slice(0, 120), epost });
  });
  return { avdelinger, feil };
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function emne(n: Notis): string {
  return n.tittel.slice(0, 140);
}

/** E-posten: lederens ord og overskriftene. Hele notisen og spørsmål ligger bak den personlige lenken. */
export function notisSomHtml(n: Notis, lenke: string): string {
  const p = (t: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#16222b">${esc(t).replace(/\n/g, "<br>")}</p>`;
  const kort = n.kort.map((k) =>
    `<tr><td style="padding:10px 12px;background:#f2f5f6;border-radius:8px"><b style="font-size:15px">${esc(k.tittel)}: ${esc(k.tall)}</b>${k.endring ? `<br><span style="font-size:13px;color:#58696f">${esc(k.endring.tekst)}</span>` : ""}<br><span style="font-size:14px">${esc(k.forklaring)}</span></td></tr><tr><td style="height:8px"></td></tr>`).join("");
  const bidrag = n.bidrag.map((b) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.5"><b>${esc(b.avdeling)}</b>${b.navn ? ` · ${esc(b.navn)}` : ""}<br>${esc(b.tekst)}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f7f7;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px">
<tr><td style="background:#0e5a52;color:#ffffff;padding:18px 20px;border-radius:12px 12px 0 0"><span style="font-size:12px;opacity:.85">${esc(n.bedrift)}</span><br><b style="font-size:20px">${esc(n.tittel)}</b></td></tr>
<tr><td style="padding:20px">
${n.lederTekst ? p(n.lederTekst) + (n.lederNavn ? `<p style="margin:0 0 16px;font-size:14px;color:#58696f">${esc(n.lederNavn)}</p>` : "") : ""}
${n.kort.length ? `<p style="margin:8px 0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#0e5a52"><b>Slik går det · ${esc(n.kort[0].periode)}</b></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kort}</table>` : ""}
${n.bidrag.length ? `<p style="margin:16px 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#0e5a52"><b>Fra avdelingene</b></p>${bidrag}` : ""}
<p style="margin:20px 0 0"><a href="${esc(lenke)}" style="display:inline-block;background:#0e5a52;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">Åpne notisen og still spørsmål</a></p>
</td></tr></table>
<p style="font-size:12px;color:#8a989d">Sendt med Innblikk</p>
</td></tr></table></body></html>`;
}

export function notisSomEpostTekst(n: Notis, lenke: string): string {
  const linjer = [n.tittel, ""];
  if (n.lederTekst) linjer.push(n.lederTekst, n.lederNavn, "");
  for (const k of n.kort) linjer.push(`${k.tittel}: ${k.tall}${k.endring ? ` (${k.endring.tekst.toLowerCase()})` : ""}. ${k.forklaring}`);
  if (n.kort.length) linjer.push("");
  for (const b of n.bidrag) linjer.push(`${b.avdeling}: ${b.tekst}`);
  linjer.push("", `Åpne notisen og still spørsmål: ${lenke}`);
  return linjer.join("\n").replace(/\n{3,}/g, "\n\n");
}

export function lesestatistikk(antallMottakere: number, antallLest: number): { lest: number; totalt: number; andel: number } {
  const totalt = Math.max(0, antallMottakere);
  const lest = Math.min(totalt, Math.max(0, antallLest));
  return { lest, totalt, andel: totalt ? Math.round((lest / totalt) * 100) : 0 };
}

/** Sjekker og vasker en notis som kommer fra nettleseren før den lagres og sendes. */
export function vaskNotis(x: unknown): Notis | null {
  if (!x || typeof x !== "object") return null;
  const n = x as Record<string, unknown>;
  const t = (v: unknown, maks: number) => (typeof v === "string" ? v.trim().slice(0, maks) : "");
  const kort = Array.isArray(n.kort) ? n.kort.slice(0, 8).map((k) => {
    const o = (k ?? {}) as Record<string, unknown>;
    const e = (o.endring ?? null) as Record<string, unknown> | null;
    return {
      id: t(o.id, 20), tittel: t(o.tittel, 80), tall: t(o.tall, 60), forklaring: t(o.forklaring, 500), kilde: t(o.kilde, 120), periode: t(o.periode, 60),
      endring: e ? { tekst: t(e.tekst, 80), retning: (["opp", "ned", "flat"].includes(String(e.retning)) ? e.retning : "flat") as "opp" | "ned" | "flat" } : null,
      kostnad: Boolean(o.kostnad), tallsjekk: { ok: true, kontrollert: 0, avvik: [] },
    };
  }) : [];
  const bidrag = Array.isArray(n.bidrag) ? n.bidrag.slice(0, 20).map((b) => {
    const o = (b ?? {}) as Record<string, unknown>;
    return { avdeling: t(o.avdeling, 80), navn: t(o.navn, 120), tekst: t(o.tekst, 1200) };
  }).filter((b) => b.tekst) : [];
  const tittel = t(n.tittel, 140);
  if (!tittel) return null;
  return {
    bedrift: t(n.bedrift, 120), tittel, lederNavn: t(n.lederNavn, 120), lederTekst: t(n.lederTekst, 4000),
    kort: kort as Notis["kort"], bidrag, hyppighet: t(n.hyppighet, 60),
  };
}

// Serverdelen av Innblikk: database (Supabase) og e-post (Resend). Brukes bare fra API-ruter og serversider.
import { randomBytes } from "crypto";
import { supabase } from "@/lib/bedrift-server";

export { supabase };

export const nyttToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

export type InnblikkBedrift = { id: string; navn: string };

export async function hentBedrift(token: string): Promise<InnblikkBedrift | null> {
  if (!token || token.length < 20) return null;
  const { data, error } = await supabase().from("innblikk_bedrifter").select("id, navn").eq("admin_token", token).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Adressen appen kjører på, så lenkene i e-postene peker riktig. */
export function grunnUrl(req: Request): string {
  const satt = process.env.INNBLIKK_URL?.trim();
  if (satt) return satt.replace(/\/$/, "");
  return new URL(req.url).origin;
}

export type Epost = { til: string; emne: string; html: string; tekst: string };

/**
 * Sender e-post via Resend når RESEND_API_KEY og INNBLIKK_AVSENDER er satt.
 * Uten dem sendes ingenting, og kalleren får beskjed om å dele lenkene selv.
 */
export async function sendEposter(eposter: Epost[]): Promise<{ sendt: number; manuelt: boolean; feil: string | null }> {
  const nokkel = process.env.RESEND_API_KEY?.trim();
  const fra = process.env.INNBLIKK_AVSENDER?.trim();
  if (!nokkel || !fra) return { sendt: 0, manuelt: true, feil: null };
  let sendt = 0;
  for (let i = 0; i < eposter.length; i += 100) {
    const del = eposter.slice(i, i + 100).map((e) => ({ from: fra, to: [e.til], subject: e.emne, html: e.html, text: e.tekst }));
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${nokkel}`, "content-type": "application/json" },
      body: JSON.stringify(del),
    });
    if (!r.ok) return { sendt, manuelt: false, feil: `E-posttjenesten svarte ${r.status}: ${(await r.text()).slice(0, 200)}` };
    sendt += del.length;
  }
  return { sendt, manuelt: false, feil: null };
}

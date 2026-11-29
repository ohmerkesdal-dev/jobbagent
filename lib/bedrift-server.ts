import { randomBytes } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Bedrift } from "@/lib/bedrift-types";

let klient: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (klient) return klient;
  const url = process.env.SUPABASE_URL?.trim();
  const nokkel = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !nokkel) {
    throw new Error("SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY må være satt.");
  }
  klient = createClient(url, nokkel, { auth: { persistSession: false } });
  return klient;
}

export function lagAdminToken(): string {
  return randomBytes(24).toString("base64url");
}

export function lagInnsjekkKode(): string {
  return randomBytes(6).toString("base64url");
}

export async function hentBedriftForToken(token: string): Promise<Bedrift | null> {
  if (!token || token.length < 20) return null;
  const { data, error } = await supabase()
    .from("bedrifter")
    .select("id, navn, kontakt_epost, opprettet")
    .eq("admin_token", token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export function tekst(verdi: unknown, maks = 2000): string {
  return typeof verdi === "string" ? verdi.trim().slice(0, maks) : "";
}

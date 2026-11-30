import { NextResponse } from "next/server";
import { nyttToken, supabase } from "@/lib/innblikk/server";

// Oppretter en bedrift og gir tilbake den hemmelige redaksjonslenken.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { navn?: string } | null;
  const navn = body?.navn?.trim().slice(0, 120);
  if (!navn) return NextResponse.json({ feil: "Skriv inn navnet på bedriften." }, { status: 400 });
  try {
    const admin_token = nyttToken();
    const { error } = await supabase().from("innblikk_bedrifter").insert({ navn, admin_token });
    if (error) throw new Error(error.message);
    return NextResponse.json({ navn, token: admin_token });
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke opprettet bedriften: ${(e as Error).message}` }, { status: 500 });
  }
}

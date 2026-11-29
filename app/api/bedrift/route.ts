import { NextResponse } from "next/server";
import { lagAdminToken, supabase, tekst } from "@/lib/bedrift-server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const navn = tekst(body?.navn, 120);
  const epost = tekst(body?.kontakt_epost, 200);
  if (!navn) {
    return NextResponse.json({ error: "Bedriftsnavn mangler." }, { status: 400 });
  }

  const admin_token = lagAdminToken();
  const { error } = await supabase()
    .from("bedrifter")
    .insert({ navn, kontakt_epost: epost || null, admin_token });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ token: admin_token });
}

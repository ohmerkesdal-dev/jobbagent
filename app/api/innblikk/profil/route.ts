import { NextResponse } from "next/server";
import { hentProfil } from "@/lib/innblikk/profil";

// Henter farger, logo og skrift fra bedriftens nettside, så portalen kan kle seg i bedriftens design.
export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get("url")?.trim();
  if (!url) return NextResponse.json({ feil: "Oppgi bedriftens nettadresse, f.eks. ?url=bedrift.no" }, { status: 400 });
  try {
    return NextResponse.json(await hentProfil(url));
  } catch (e) {
    return NextResponse.json({ feil: `Fikk ikke lest nettsiden: ${(e as Error).message}` }, { status: 502 });
  }
}

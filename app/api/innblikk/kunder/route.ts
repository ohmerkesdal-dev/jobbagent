import { NextResponse } from "next/server";
import { forrigeMaaned, hentKunder, kildeStatus } from "@/lib/innblikk/kilder";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Regnskapsførerens kundeliste på tvers av regnskapssystemer. Uten nøkler vises eksempeldata.
export async function GET(req: Request) {
  const maaned = new URL(req.url).searchParams.get("maaned") || forrigeMaaned();
  if (!/^\d{4}-\d{2}$/.test(maaned)) return NextResponse.json({ feil: "Måned må ha formatet ÅÅÅÅ-MM." }, { status: 400 });
  const { kunder, demo } = await hentKunder(maaned);
  return NextResponse.json({ maaned, demo, kilder: kildeStatus(), kunder });
}

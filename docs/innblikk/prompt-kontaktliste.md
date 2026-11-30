# Instruks til Claude i VS Code: kontaktliste for Innblikk-intervjuer

Lim inn teksten under i Claude i VS Code (i jobbagent-repoet, branch `claude/jobbagent-recruiter-module-hqi6bd`).
Fyll inn de tre feltene i hakeparentes først.

---

Jeg skal intervjue bedrifter for å validere ideen Innblikk. Les først `docs/innblikk/intervjuguide.md`. Den har hypotesene (H1–H10) og intervjuguidene per gruppe.

Lag én Excel-fil, `innblikk/kontaktliste.xlsx`, med disse fanene:

**1. Oversikt.** Én tabell med antall kontakter per gruppe, hvilke hypoteser hver gruppe tester, og rekkefølgen jeg bør ringe i.

**2. Ledere** (kjernegruppen, ca. 30 bedrifter). Bedrifter med 50–250 ansatte der mange jobber ute i felt eller på gulvet. Ta 5 bedrifter fra hver av disse bransjene:
- transport og logistikk
- bygg og anlegg
- elektro og rør
- renhold og eiendomsdrift
- private helse- og omsorgstjenester
- hotell og servering

**3. Små bedrifter** (ca. 10). 15–49 ansatte: håndverkere og markedsføringsbyråer. De tester om problemet også finnes i mindre bedrifter (H9).

**4. Regnskapsførere** (ca. 10). Regnskapsbyråer med 5–40 ansatte (H10).

**5. Kommunikasjonsbyråer** (ca. 5). PR- og kommunikasjonsbyråer med 5–50 ansatte. De kan bli en salgskanal, og de vet hva bedrifter betaler for intern kommunikasjon (H5).

**6. Store, til læring** (maks 5). For eksempel Orkla og OBOS. De er større enn målgruppen, så be om en samtale med HR eller internkommunikasjon for å lære hvordan store gjør det. Ikke for salg.

**7. Ansattsiden.** Ingen bedriftsliste. Lag en kort liste over hvilke roller jeg bør finne (tillitsvalgt, verneombud, formann eller arbeidsleder) og hvordan jeg finner dem: via eget nettverk, eller ved å spørre lederne jeg intervjuer.

**8. Spørsmål.** Kopier hypotesene og hovedspørsmålene fra intervjuguiden, med én kolonne per gruppe som viser hvilke spørsmål som gjelder for den.

Kolonner i fanene 2–6: Prioritet (1–3), Bedrift, Orgnr, Ansatte, Næringskode og navn, Kommune, Hjemmeside, Daglig leder, Hvem jeg skal be om (rolle), Hvorfor de er interessante (én linje), Hypoteser, Status (tom), Notat (tom).

**Slik finner du bedriftene:**
- Bruk Brønnøysundregistrenes åpne API (Enhetsregisteret). Sjekk dokumentasjonen for riktige parameternavn for antall ansatte, næringskode og kommune før du bruker dem. Sjekk også om næringskodene er etter gammel standard (SN2007) eller ny (SN2025), og bruk den registeret bruker nå.
- Daglig leder finner du i rolle-oppslaget for hver bedrift.
- Region: [fylke eller kommuner, f.eks. Oslo og Viken].
- Ta bare med aktive bedrifter: ikke konkurs, ikke under avvikling.
- Prioritet 1: flest ansatte i felt, og tegn på endring hvis det er synlig i offentlige data (for eksempel ny daglig leder eller nylig fusjon). Prioritet 3: usikker match.

**Ikke ta med:** [QuickShip, arbeidsgiveren min og kundene våre].

**Ikke finn på noe.** Hver bedrift skal komme fra registeret, med orgnr. Ikke skriv inn telefonnumre, e-postadresser eller fakta du ikke har hentet fra en kilde. Telefonnumre finner jeg selv.

Til slutt: vis meg 5 av bedriftene i hver fane, og si hvor mange du fant totalt. Si også hvilke parametere og næringskoder du endte med å bruke.

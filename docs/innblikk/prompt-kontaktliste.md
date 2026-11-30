# Ringeliste for Innblikk-intervjuer

Den gamle instruksen her lot Claude i VS Code velge næringskoder, filtre og grupper på egen hånd.
Det ga lister om noe helt annet (revisjonsplikt). Den er erstattet av et skript som gjør det samme hver gang.

## Kjør

I jobbagent-repoet, på en maskin der data.brreg.no er tilgjengelig:

```
node scripts/innblikk-ringeliste.mjs --test
node scripts/innblikk-ringeliste.mjs --ekskluder "QuickShip"
```

Den første linjen sjekker bare at Brønnøysund svarer. Den andre lager `innblikk/ringeliste.csv`, som du åpner i Excel.

Hvis du bruker Claude i VS Code, skriv bare: «Kjør `node scripts/innblikk-ringeliste.mjs --ekskluder "QuickShip"` og vis meg oppsummeringen.» Ikke be den lage listen selv.

## Hva listen inneholder

| Gruppe | Ansatte | Bransjer (næringskode) | Antall |
|---|---|---|---|
| Ledere: mange ute i felt | 50–250 | godstransport 49.4, lager 52.1, transporttjenester 52.2, elektro/rør 43.2, bygg 41.2, renhold og vaktmester 81.1/81.2, pleie 87, hjemmetjenester 88.1, hotell 55.1, restaurant 56.1 | 40 |
| Små bedrifter | 15–49 | elektro 43.21, rør 43.22, reklame 73.1 | 15 |
| Regnskapsførere | 5–40 | 69.2 | 15 |
| Kommunikasjonsbyråer | 5–50 | 70.21 / 70.2 | 10 |

- **Region:** Oslo (0301) og alle 21 kommuner i Akershus. Endre med `--region "0301,32"`. Et firesifret kommunenummer gir én kommune, «32» gir hele Akershus.
- **Utelatt:** konkurs, under avvikling og alt du sender med `--ekskluder`. Du kan oppgi navn eller orgnr, skilt med komma.
- **Prioritet:**
  - 1: midt i målgruppen.
  - 2: passer.
  - 3: i ytterkant av størrelsen.
- **Spredning:** maks en femdel av hver gruppe fra samme bransje, så én bransje ikke tar over.
- **Kolonner:** Prioritet, Gruppe, Bedrift, Orgnr, Ansatte, Bransje, Næringskode, Kommune, Daglig leder, Spør etter, Nettside, Brønnøysund-lenke, Telefon, Hvorfor de er med, Tester, Status, Notat.
- **Telefon:** står tom. Slå opp nummeret på 1881 eller Proff når du ringer. Skriptet finner aldri på nummer.

Utskriften viser hvor mange treff hver næringskode ga. Hvis en kode gir 0, er koden feil. Hvis en melding sier «hentet bare X av Y», ble ikke alle hentet. Gruppene og kodene endrer du i `lib/innblikk/ringeliste.ts`.

# Lager ringearket for Innblikk-intervjuene: én Excel-fil med alt du trenger når du ringer.
#
#   python3 scripts/innblikk-ringeark.py
#
# Leser innblikk/ringeliste.csv (fra scripts/innblikk-ringeliste.mjs) hvis den finnes, og lager
# innblikk/Innblikk-ringeark.xlsx. Uten CSV blir bedriftsfanene tomme, men resten av arket er komplett.
# Krever openpyxl (pip install openpyxl).
import csv
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROT = Path(__file__).resolve().parent.parent
CSV = ROT / "innblikk" / "ringeliste.csv"
UT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROT / "innblikk" / "Innblikk-ringeark.xlsx"

GRONN = "1F6B4F"
LYS = "EAF3EE"
FET = Font(bold=True)
HVIT = Font(bold=True, color="FFFFFF")
TOPP = Alignment(vertical="top", wrap_text=True)

GRUPPER = [
    "Regnskapsførere",
    "Ledere 50–250 ansatte",
    "Større bedrifter 251–600 ansatte",
    "Håndverkere 15–49 ansatte",
    "Markedsførings- og reklamebyråer",
    "Kommunikasjons- og PR-byråer",
]

HYPOTESER = [
    ("V1 Vet ansatte hvordan det går og hva som skjer på tvers?", "H1", "Ansatte vet lite om hvordan det går med bedriften og hva andre avdelinger holder på med."),
    ("", "H2", "Avdelingslederne rapporterer oppover, men lite deles på tvers eller nedover."),
    ("V2 Er informasjonen for mye og for spredt?", "H3", "Informasjonen finnes, men er spredt på for mange kanaler og for mye til at folk leser den."),
    ("", "H4", "Ansatte vil ikke ha flere kanaler, men færre og enklere."),
    ("V3 Forstår ansatte tall og resultater?", "H5", "Tall og resultater når ikke de ansatte på en måte de forstår."),
    ("V4 Hva koster det i dag, og hvem kjøper?", "H6", "Ledere bruker mye tid på intern informasjon, og bedriften betaler for verktøy eller rådgivere."),
    ("", "H7", "Én person kan si ja: daglig leder, HR eller kommunikasjonsansvarlig."),
    ("", "H14", "Kommunikasjonsansvarlige bruker mye tid på å samle inn fra avdelingene og få tall fra økonomi forklart. Der ingen har rollen, faller jobben på daglig leder."),
    ("V5 Vil ledere og avdelingsledere bidra og styre rytmen?", "H8", "Ledere vil bestemme hva som deles, og vil dele oftere når mye skjer."),
    ("", "H9", "Avdelingsledere er villige til å skrive noen setninger om sin avdeling jevnlig."),
    ("V6 Gir det samhold og retning?", "H10", "Ansatte som forstår retningen og tallene, trekker mer i samme retning."),
    ("V7 Hvem har behovet sterkest, og vil regnskapsførere være med?", "H11", "Behovet er størst der folk er spredt, og bedriften har flere avdelinger eller er i endring."),
    ("", "H12", "Regnskapsførere vil bidra med tall og kommentar til kundens ansatte, og ser det som rådgivning de kan ta betalt for."),
    ("", "H13", "Kunder med selvbetjent regnskap (som Fiken) savner et menneske som forklarer tallene, og regnskapsførere får slike henvendelser."),
]

# (gruppe, nr, spørsmål, oppfølging, hypoteser, styrker hvis, svekker hvis)
SPORSMAL = [
    ("Alle: sorter først", "S1", "Hvem skriver det som går ut til alle ansatte hos dere i dag?", "Er det noens jobb, eller faller det på daglig leder? Hvor mange ansatte er ikke på kontoret til vanlig? Hvilket regnskapsprogram bruker dere, og har dere regnskapsfører?", "H14, H7, H11", "Den som skriver (kommunikasjonsansvarlig eller leder) bruker mye tid på å samle inn", "Det går raskt, og alle leser det"),
    ("Kommunikasjonsansvarlige", "K1", "Ta meg gjennom hvordan du fikk tak i innholdet til den siste saken eller oppdateringen til alle ansatte.", "Hvem måtte du spørre? Hvor mange purringer? Hvor lang tid gikk med til å samle inn, og hvor lang tid til å skrive?", "H14, H2, H9", "Mye tid går med til å jage innhold fra avdelingene", "Innholdet kommer av seg selv"),
    ("Kommunikasjonsansvarlige", "K2", "Sist dere skulle fortelle de ansatte om resultater eller tall, hvordan fikk du tallene fra økonomi, og hvordan gjorde du dem forståelige?", "Hvem i økonomi? Hva fikk du ikke dele? Var du sikker på at tallene stemte?", "H5, H14", "Tungvint, tar tid, eller tallene blir utelatt", "Økonomi leverer ferdig forklarte tall"),
    ("Kommunikasjonsansvarlige", "K3", "Hvordan vet du hva som faktisk blir lest, og av hvem? Hva gjør du med dem som ikke sitter ved en PC?", "Hvilke kanaler og verktøy har du i dag (Teams, intranett, Workvivo e.l.)? Hva mangler?", "H3, H4, H6", "Vet ikke hvem som leser, og de i felt blir ikke nådd", "God oversikt og når alle"),
    ("Kommunikasjonsansvarlige", "K4", "Hvis du fikk to timer ekstra hver uke, hva ville du brukt dem på?", "Hva står du på i dag som du skulle sluppet?", "H6, H14", "Peker på innsamling, tall eller oppfølging", "Peker på noe Innblikk ikke gjør"),
    ("Ledere", "L1", "Ta meg gjennom den siste informasjonen du sendte til alle ansatte. Hvordan lagde du den, steg for steg?", "Hvor hentet du innholdet? Hvem bidro? Hvor lang tid tok det? Hvilken kanal? Hvordan vet du om folk leste den?", "H6, H3", "Det tok lang tid, innholdet ble samlet fra mange steder, og de vet ikke om noen leste det", "De lager det raskt og vet at folk leser det"),
    ("Ledere", "L2", "Hvordan fikk de ansatte vite hvordan det gikk med bedriften sist måned eller kvartal?", "Hvem fikk se tallene? Hvordan ble de forklart? Hva tror du de forsto?", "H5, H1", "Tallene blir i ledergruppen eller styret, eller vises uten forklaring", "Tallene deles og forklares jevnlig for alle"),
    ("Ledere", "L3", "Ta meg gjennom hvordan du får vite hva avdelingene holder på med. Hva skjer med den informasjonen etterpå?", "Rapporter, møter, Teams? Hvem andre får vite det? Hva vet for eksempel lageret om salg?", "H2, H1", "Alt går til toppen og stopper der", "Avdelingene deler jevnlig med hverandre"),
    ("Ledere", "L4", "Hvilke kanaler bruker dere for intern informasjon i dag, og hva brukes egentlig? Kan du vise meg?", "Teams, intranett, e-post, oppslag, allmøter? Hva koster de? Hva leser de som ikke sitter på kontoret?", "H3, H4, H6", "Mange kanaler, lite lesing, og de betaler for dem", "Én kanal som alle leser"),
    ("Ledere", "L5", "Fortell om sist dere var i en travel periode, med en stor hendelse eller endring. Hvordan kommuniserte dere da, sammenlignet med en rolig periode?", "Hvor ofte? Hvem bestemte hva som skulle deles? Hva holdt dere tilbake, og hvorfor?", "H8", "De varierer rytmen og vurderer bevisst hva som deles", "Ingen forskjell, eller de deler alt"),
    ("Ledere", "L6", "Hvordan merker du om de ansatte trekker i samme retning? Fortell om en gang det ikke skjedde.", "Hva visste de ikke? Hva kostet det?", "H10", "Konkrete eksempler på at folk ikke kjente målet eller retningen", "De opplever at alle er samkjørt"),
    ("Ledere", "L7", "Sist dere tok i bruk et nytt verktøy for kommunikasjon eller HR, hvem tok initiativet og hvem bestemte?", "Hvor lang tid tok det? Måtte IT eller eierne godkjenne? Hva kostet det per måned?", "H7, H6", "Én person bestemte, og de betaler for noe i dag", "Lang prosess, eller ingen budsjett"),
    ("Ledere", "L8", "Hva tror du avdelingslederne ville sagt om å skrive to eller tre setninger om avdelingen sin hver uke eller måned?", "Hva ville gjort det lett? Hva ville stoppet det?", "H9", "De tror det går, særlig hvis det er enkelt", "«Det kommer aldri til å skje»"),
    ("Ansatte og tillitsvalgte", "A1", "Ta meg gjennom hvordan du fikk vite om det siste viktige som skjedde i bedriften.", "Hvilken kanal? Fra hvem? Når, sammenlignet med andre?", "H3, H1, H11", "Sent, fra kolleger eller rykter, eller via en kanal de sjelden leser", "Tidlig og direkte fra ledelsen"),
    ("Ansatte og tillitsvalgte", "A2", "Hva vet du om hvordan det går med bedriften akkurat nå? Hvor har du det fra?", "Tall? Mål? Hvor sikker er du?", "H5, H1", "Vet lite, eller har det fra rykter", "Kan gjengi mål og status"),
    ("Ansatte og tillitsvalgte", "A3", "Hva holder en annen avdeling enn din på med for tiden? Hvordan vet du det?", "", "H2, H1", "Vet lite eller ingenting", "Vet godt, fordi det deles jevnlig"),
    ("Ansatte og tillitsvalgte", "A4", "Hvor mange meldinger og kanaler må du forholde deg til i løpet av en uke? Hva leser du, og hva hopper du over?", "Teams, e-post, intranett, oppslag? Hvorfor hopper du over?", "H3, H4", "For mye, og de hopper over det meste", "Oversiktlig, og de leser det viktigste"),
    ("Ansatte og tillitsvalgte", "A5", "Når følte du sist at alle i bedriften trakk i samme retning? Og når gjorde de ikke det?", "", "H10", "Konkrete eksempler på at de ikke visste hvorfor eller hvor", "De føler seg alltid som en del av helheten"),
    ("Ansatte og tillitsvalgte", "A6", "Hva skulle du ønske du visste om bedriften som du ikke vet i dag?", "Hvor ofte vil du vite det? Hvordan vil du helst få det?", "H1, H4, H5", "Konkrete ønsker, gjerne om tall, retning og andre avdelinger", "Ingenting"),
    ("Regnskapsførere", "R1", "Ta meg gjennom hva som skjer når du har levert tallene til en kunde. Hvem leser dem?", "Når ser de ansatte tallene? Spør noen om hva de betyr?", "H12, H5", "Bare eieren ser dem, og ingen forklarer dem videre", "Kunden deler og forklarer tallene internt selv"),
    ("Regnskapsførere", "R2", "Fortell om sist du måtte forklare tallene for en kunde. Hva var vanskelig?", "Hvem var med? Hva skjedde etterpå?", "H5, H12", "Kunden trengte hjelp, og de ansatte fikk aldri vite", "Kunden forsto alt uten hjelp"),
    ("Regnskapsførere", "R3", "Hvordan har rådgivningen og kundekontakten endret seg siden regnskapsprogrammene begynte å automatisere mer?", "Hva tjener dere på rådgivning i dag? Hvordan viser dere verdien?", "H12, H6", "De trenger nye tjenester og sliter med å vise verdien", "Rådgivningen går godt slik den er"),
    ("Regnskapsførere", "R4", "Fortell om en kunde som fører selv i et program som Fiken. Hva skjer når de trenger råd?", "Hvor ofte tar slike kunder kontakt? Hva spør de om? Tar dere betalt? Har dere fått kunder som kom fordi de manglet noen å snakke med?", "H13", "Konkrete henvendelser om råd, og kunder som kom for å få et menneske", "Selvbetjente kunder klarer seg uten råd"),
    ("Regnskapsførere", "R5", "Hvilke regnskapsprogram bruker kundene dine, og hvordan er det å jobbe på tvers av dem?", "Hvor mange program? Hva tar mest tid? Hva skulle du ønske gikk an på tvers?", "H12, H13", "Mange program og mye dobbeltarbeid i kundekontakten", "Ett program for alle, og det fungerer"),
    ("Regnskapsførere", "R6", "Hvor går grensen for hva du vil si til kundens ansatte?", "Hva måtte eieren godkjenne? Hva ville gjort det trygt?", "H12", "De vil bidra hvis eieren godkjenner", "De vil aldri snakke til kundens ansatte"),
    ("Regnskapsførere", "R7", "Ville dere prøvd å sende tallene med en kort kommentar til tre av kundene hver måned, slik at eieren kunne dele dem med de ansatte?", "Hva ville dere tatt betalt? Hva ville stoppet dere?", "H12", "Ja, og de nevner en pris eller en kunde", "Nei, eller «send meg info»"),
    ("Byråer", "B1", "Hva spør kundene dere om når det gjelder intern kommunikasjon?", "Hvor store er de? Hva betaler de? Hva leverer dere?", "H6, H7, H14", "Kunder ber om hjelp og betaler for det", "Ingen etterspørsel"),
    ("Byråer", "B2", "Hvordan holder dere egne ansatte oppdatert på tvers av prosjektene?", "Hvor går det galt? Hvem gjør jobben?", "H2, H8", "Det glipper selv hos dem som kan kommunikasjon", "Det går av seg selv"),
    ("Alle: avslutning", "X1", "Er det noe jeg ikke har spurt om som du synes er viktig?", "Hvem andre burde jeg snakke med? Kan jeg snakke med en ansatt eller tillitsvalgt hos dere også?", "", "", ""),
]

NETTVERK = [
    ("Mor", "Kommunikasjonsrådgiver i G Travel. Tidligere markedssjef i Duett og salgs- og markedssjef i Jysk", "Kjenner smerten fra begge sider: tett på tallene i Jysk, lite åpenhet nå. Vet at Duett-regnskapsførere fikk henvendelser fra Fiken-kunder som ville ha råd", "1) Intervju henne (S1, L1–L4, L6). 2) Be om introduksjon til 2–3 regnskapsførere fra Duett-tiden. 3) Be om introduksjon til en leder i G Travel", "Ledere + Regnskapsførere"),
    ("Far", "IT-sjef i et stort rederi", "Mener Teams og intranett er på vei ut. Vet hvem som bestemmer nye verktøy i en stor bedrift", "Intervju om kanaler og hvem som bestemmer (L4, L7). Be om introduksjon til HR eller kommunikasjon i rederiet", "Ledere"),
    ("Norsk Luftambulanse", "Tidligere arbeidsplass", "Omorganisering der ledelsen ikke ventet misnøyen. Ansatte leste medlemsbladet, men fikk lite vite om det som skjedde internt", "Intervju en tidligere kollega (A1–A6) og om mulig en leder (L5, L6)", "Ansatte + Ledere"),
    ("Questback-gründeren", "Bekjent av far", "Har solgt en ny arbeidsmåte til norske bedrifter fra null", "Ikke kunde. Spør om hvordan de fant de første kundene og satte prisen", "Råd"),
    ("Orkla", "Stort konsern, ditt eget forslag", "Har kommunikasjonsavdeling. Viser hva Innblikk konkurrerer mot og gir prisanker", "1–2 referansesamtaler med intern kommunikasjon. Ikke målgruppe nå", "Referanse"),
    ("OBOS", "Stort, ditt eget forslag", "Mange ansatte ute i felt (bygg og drift) og egen kommunikasjonsavdeling", "Referansesamtale: hvordan når de dem som ikke sitter på kontoret?", "Referanse"),
    ("QuickShip", "IKKE RING (arbeidsgiver)", "Riktig størrelse og type. Brukes som mal for hvem du ser etter", "Ingen kontakt", "Mal"),
]

STATUS = ["Ikke ringt", "Ringt, ikke svar", "Ring igjen", "Avtale booket", "Intervjuet", "Nei takk", "Feil person"]


def tittel(ws, tekst, under=None):
    ws["A1"] = tekst
    ws["A1"].font = Font(bold=True, size=16, color=GRONN)
    if under:
        ws["A2"] = under
        ws["A2"].font = Font(italic=True, color="555555")


def hode(ws, rad, kolonner, bredder):
    for i, (navn, b) in enumerate(zip(kolonner, bredder), start=1):
        c = ws.cell(row=rad, column=i, value=navn)
        c.font = HVIT
        c.fill = PatternFill("solid", fgColor=GRONN)
        c.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = b
    ws.freeze_panes = ws.cell(row=rad + 1, column=1)


def nedtrekk(ws, valg, omrade):
    dv = DataValidation(type="list", formula1='"' + ",".join(valg) + '"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(omrade)


def start(wb, antall):
    ws = wb.active
    ws.title = "Start her"
    ws.column_dimensions["A"].width = 30
    ws.column_dimensions["B"].width = 100
    tittel(ws, "Innblikk: ringeark", "Alt du trenger når du ringer, i én fil. Les denne fanen først.")
    rader = [
        ("Målet", "Finne ut om smerten er ekte, og hvem som betaler først: lederen (intern avis) eller regnskapsføreren (rådgivning til kundene). 15–20 samtaler på to uker."),
        ("Ring i denne rekkefølgen", "1. Varmt nettverk (egen fane). Mor, far og Luftambulansen. Gir de beste samtalene og introduksjoner videre.\n2. Regnskapsførere. Fiken-sporet: hva skjer når selvbetjente kunder trenger råd?\n3. Ledere 50–250 ansatte. Bedrifter som QuickShip. Prioritet 1 først.\n4. Håndverkere og byråer, når du har 8–10 samtaler bak deg."),
        ("Kommunikasjonsansvarlig", "Begge typer bedrifter er med. Innblikk erstatter ikke kommunikasjonsansvarlig, men er verktøyet hens: det tar innsamlingen fra avdelingene, tallene fra regnskapet og oppfølgingen av hvem som leser. Har bedriften en, er det hen du vil snakke med (bruk K1–K4). Har den ingen, er det daglig leder (L1–L8). Spør S1 de første minuttene og fyll inn kolonnen."),
        ("Slik intervjuer du", "Semistrukturert, som i en masteroppgave. Spør om SISTE GANG noe skjedde, steg for steg, ikke om hva de tror eller mener. Ikke nevn Innblikk før helt til slutt (se Manus). La dem anslå tid og kostnad selv. Skriv ned sitater ordrett. Spør «hvorfor» og «hva skjedde så» heller enn ja/nei-spørsmål."),
        ("Bevisstyrke", "Sterk: en konkret hendelse med tall (tid, kroner, antall). Middels: en konkret hendelse uten tall. Svak: en mening («det hadde vært fint»)."),
        ("Fanene", "Manus: hva du sier på telefonen.\nSpørsmål: spørsmålene per gruppe, med hva som styrker og svekker hver hypotese.\nHypoteser: kryss av etter hver samtale. Tellingen oppdaterer seg selv.\nIntervjulogg: én rad per samtale.\nVarmt nettverk: folk du kjenner.\nBedriftsfanene: hentet fra Brønnøysund. Telefon slår du opp på 1881 eller Proff."),
        ("Bedrifter i arket", f"{antall} bedrifter fra Brønnøysund (Oslo og Akershus). QuickShip er utelatt." if antall else "Bedriftsfanene er tomme. De fylles når skriptet kjøres på maskinen din (se prompten til VS Code)."),
        ("Når er du ferdig?", "Når du kan svare på: 1) Hvilken gruppe har smerten sterkest, med sterke bevis? 2) Hvem betaler, og hva betaler de for i dag? 3) Hvilke hypoteser er svekket?"),
    ]
    for i, (a, b) in enumerate(rader, start=4):
        ws.cell(row=i, column=1, value=a).font = FET
        ws.cell(row=i, column=1).alignment = TOPP
        ws.cell(row=i, column=2, value=b).alignment = TOPP


def manus(wb):
    ws = wb.create_sheet("Manus")
    ws.column_dimensions["A"].width = 26
    ws.column_dimensions["B"].width = 100
    tittel(ws, "Manus for telefonen", "Les det ikke ordrett. Det er en støtte, ikke et skript.")
    rader = [
        ("1. Åpning (30 sek)", "«Hei, jeg heter [navnet ditt]. Jeg holder på med et prosjekt om hvordan bedrifter holder de ansatte oppdatert på hva som skjer, og jeg prøver å lære av folk som faktisk gjør det. Jeg selger ingenting. Har du 20 minutter en dag denne eller neste uke?»"),
        ("Regnskapsfører-åpning", "«… et prosjekt om hvordan regnskapsførere og kundene deres snakker om tallene, særlig kunder som fører selv i Fiken og lignende. Jeg selger ingenting. Har du 20 minutter?»"),
        ("Hvis de spør hva det gjelder", "«Jeg vil forstå hvordan dere gjør det i dag, ikke presentere noe. Det tar 20 minutter, og du får gjerne det jeg finner ut til slutt.»"),
        ("Hvis nei", "«Helt i orden. Er det noen andre hos dere, eller noen du kjenner, som det hadde vært naturlig å snakke med?»"),
        ("2. Sortering (2 min)", "S1: «Hvem skriver det som går ut til alle ansatte hos dere i dag?» Noter: kommunikasjonsansvarlig ja/nei, ansatte ute i felt, regnskapsprogram."),
        ("3. Samtalen (15 min)", "Velg 4–5 spørsmål fra Spørsmål-fanen for gruppen. Start alltid med siste gang noe skjedde. Følg det de sier, ikke listen."),
        ("4. Først nå: forklar Innblikk", "«Det jeg utforsker er en kort notis til alle ansatte hver uke, eller oftere når mye skjer. Tallene hentes fra regnskapet og forklares enkelt, avdelingslederne skriver to–tre setninger, og lederen bestemmer hva som deles. Den kommer på e-post eller SMS. Ingen ny app.»"),
        ("Til en kommunikasjonsansvarlig", "«… et verktøy for deg: det samler inn fra avdelingene, henter og forklarer tallene fra regnskapet og viser hvem som har lest. Du bestemmer innholdet og tonen.»"),
        ("For regnskapsførere", "«… der regnskapsføreren legger en kort kommentar til tallene, og eieren kan dele den med de ansatte.»"),
        ("Etterpå", "«Hva er det første du tenker?» «Hva måtte vært sant for at dere ville prøvd det?» «Hva ville du sammenlignet det med?» Ikke forsvar ideen. Skriv ned."),
        ("5. Avslutning", "«Er det noe jeg ikke har spurt om?» «Hvem andre burde jeg snakke med?» «Kan jeg snakke med en ansatt eller tillitsvalgt hos dere også?» «Kan jeg komme tilbake når jeg har noe å vise?»"),
        ("Rett etter samtalen", "Fyll inn Intervjulogg og kryss av i Hypoteser mens det er ferskt. Det tar fem minutter."),
    ]
    for i, (a, b) in enumerate(rader, start=4):
        ws.cell(row=i, column=1, value=a).font = FET
        ws.cell(row=i, column=1).alignment = TOPP
        ws.cell(row=i, column=2, value=b).alignment = TOPP


def sporsmal(wb):
    ws = wb.create_sheet("Spørsmål")
    tittel(ws, "Spørsmål per gruppe", "Velg 4–5. Spør om siste gang, steg for steg. Ikke ledende.")
    hode(ws, 4, ["Gruppe", "Nr", "Spørsmål", "Oppfølging", "Hypotese", "Styrker hvis", "Svekker hvis"], [20, 6, 50, 50, 12, 36, 36])
    for r, rad in enumerate(SPORSMAL, start=5):
        for c, v in enumerate(rad, start=1):
            ws.cell(row=r, column=c, value=v).alignment = TOPP
        if rad[0].startswith("Alle"):
            for c in range(1, 8):
                ws.cell(row=r, column=c).fill = PatternFill("solid", fgColor=LYS)
    ws.auto_filter.ref = f"A4:G{4 + len(SPORSMAL)}"


def hypoteser(wb):
    ws = wb.create_sheet("Hypoteser")
    tittel(ws, "Hypoteser: kryss av etter hver samtale", "Skriv bedriftens navn i rad 4. Velg Styrker, Svekker eller Uklart. Tellingen til høyre oppdaterer seg.")
    n = 20
    kol = ["Spørsmål vi må svare på", "H", "Hypotese"] + [f"Intervju {i}" for i in range(1, n + 1)] + ["Styrker", "Svekker", "Uklart"]
    hode(ws, 3, kol, [30, 6, 55] + [12] * n + [10, 10, 10])
    ws.cell(row=4, column=3, value="Bedrift →").font = FET
    for c in range(4, 4 + n):
        ws.cell(row=4, column=c).fill = PatternFill("solid", fgColor=LYS)
    for r, (v, h, t) in enumerate(HYPOTESER, start=5):
        ws.cell(row=r, column=1, value=v).alignment = TOPP
        ws.cell(row=r, column=2, value=h).font = FET
        ws.cell(row=r, column=3, value=t).alignment = TOPP
        a, b = get_column_letter(4), get_column_letter(3 + n)
        for i, ord_ in enumerate(["Styrker", "Svekker", "Uklart"]):
            ws.cell(row=r, column=4 + n + i, value=f'=COUNTIF({a}{r}:{b}{r},"{ord_}")')
    siste = 4 + len(HYPOTESER)
    nedtrekk(ws, ["Styrker", "Svekker", "Uklart"], f"D5:{get_column_letter(3 + n)}{siste}")
    ws.freeze_panes = "D5"


def logg(wb):
    ws = wb.create_sheet("Intervjulogg")
    tittel(ws, "Intervjulogg", "Én rad per samtale. Fyll inn rett etterpå.")
    kol = ["Dato", "Bedrift", "Person", "Rolle", "Gruppe", "Har kommunikasjonsansvarlig?", "Ansatte (ca.)", "Regnskapsprogram",
           "Siste gang (hendelsen de fortalte om)", "Sitat ordrett", "Tid eller kostnad de nevnte", "Bevisstyrke",
           "Hva de bruker i dag", "Reaksjon på Innblikk", "Hypoteser styrket", "Hypoteser svekket", "Neste steg", "Introduksjon til"]
    hode(ws, 4, kol, [11, 22, 18, 16, 20, 14, 10, 14, 40, 40, 20, 12, 22, 30, 14, 14, 22, 22])
    nedtrekk(ws, ["Ja", "Nei", "Delvis"], "F5:F300")
    nedtrekk(ws, ["Sterk", "Middels", "Svak"], "L5:L300")
    nedtrekk(ws, GRUPPER + ["Varmt nettverk", "Ansatt eller tillitsvalgt", "Kommunikasjonsansvarlig"], "E5:E300")
    for r in range(5, 40):
        for c in range(1, len(kol) + 1):
            ws.cell(row=r, column=c).alignment = TOPP


def nettverk(wb):
    ws = wb.create_sheet("Varmt nettverk")
    tittel(ws, "Varmt nettverk og egne forslag", "Start her. Disse sier ja oftere og kan introdusere deg videre.")
    kol = ["Hvem", "Rolle", "Hvorfor", "Hva du ber om", "Guide", "Status", "Notat"]
    hode(ws, 4, kol, [20, 34, 50, 55, 18, 16, 30])
    for r, rad in enumerate(NETTVERK, start=5):
        for c, v in enumerate(rad, start=1):
            ws.cell(row=r, column=c, value=v).alignment = TOPP
        if rad[0] == "QuickShip":
            for c in range(1, 8):
                ws.cell(row=r, column=c).font = Font(color="999999", italic=True)
    nedtrekk(ws, STATUS, f"F5:F{4 + len(NETTVERK) + 10}")


def bedrifter(wb, rader):
    if not rader:
        kolonner = ["Prioritet", "Gruppe", "Bedrift", "Orgnr", "Ansatte", "Bransje", "Næringskode", "Kommune", "Daglig leder",
                    "Spør etter", "Nettside", "Brønnøysund", "Telefon", "Hvorfor de er med", "Tester", "Status", "Notat"]
    else:
        kolonner = list(rader[0].keys())
    i = kolonner.index("Daglig leder") + 1
    kolonner = kolonner[:i] + ["Har kommunikasjonsansvarlig?", "Regnskapsprogram"] + kolonner[i:]
    bredde = {"Prioritet": 9, "Gruppe": 18, "Bedrift": 32, "Orgnr": 11, "Ansatte": 9, "Bransje": 30, "Næringskode": 11, "Kommune": 14,
              "Daglig leder": 22, "Har kommunikasjonsansvarlig?": 15, "Regnskapsprogram": 15, "Spør etter": 24, "Nettside": 24,
              "Brønnøysund": 14, "Telefon": 14, "Hvorfor de er med": 40, "Tester": 12, "Status": 16, "Notat": 40}
    for g in GRUPPER:
        ws = wb.create_sheet(g[:31])
        egne = [r for r in rader if r.get("Gruppe") == g]
        hode(ws, 1, kolonner, [bredde.get(k, 14) for k in kolonner])
        if not egne:
            ws.cell(row=2, column=3, value="Tom til skriptet er kjørt på maskinen din.").font = Font(italic=True, color="999999")
        for r, rad in enumerate(egne, start=2):
            for c, k in enumerate(kolonner, start=1):
                v = rad.get(k, "")
                if k in ("Prioritet", "Ansatte") and v.isdigit():
                    v = int(v)
                if k == "Status" and not v:
                    v = "Ikke ringt"
                celle = ws.cell(row=r, column=c, value=v)
                if k == "Brønnøysund" and v:
                    celle.hyperlink = v
                    celle.value = "Åpne"
                    celle.font = Font(color="0563C1", underline="single")
                if k == "Nettside" and v:
                    celle.hyperlink = v if v.startswith("http") else "https://" + v
                    celle.font = Font(color="0563C1", underline="single")
        slutt = max(len(egne) + 1, 2)
        ws.auto_filter.ref = f"A1:{get_column_letter(len(kolonner))}{slutt}"
        s = get_column_letter(kolonner.index("Status") + 1)
        nedtrekk(ws, STATUS, f"{s}2:{s}{slutt + 50}")
        k = get_column_letter(kolonner.index("Har kommunikasjonsansvarlig?") + 1)
        nedtrekk(ws, ["Ja", "Nei", "Delvis"], f"{k}2:{k}{slutt + 50}")


def main():
    rader = []
    if CSV.exists():
        with CSV.open(encoding="utf-8-sig", newline="") as f:
            rader = list(csv.DictReader(f, delimiter=";"))
    wb = Workbook()
    start(wb, len(rader))
    nettverk(wb)
    manus(wb)
    sporsmal(wb)
    hypoteser(wb)
    logg(wb)
    bedrifter(wb, rader)
    UT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(UT)
    print(f"Ferdig: {UT}")
    for g in GRUPPER:
        print(f"  {g}: {sum(1 for r in rader if r.get('Gruppe') == g)} bedrifter")


if __name__ == "__main__":
    main()

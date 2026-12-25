# Sving: designnotat

24. desember 2026

## Hva og hvorfor

En vaneapp for golfere som har prøvd de vanlige vaneappene uten å bli hektet.
De feiler på tre måter:

| Type app | Hvorfor den slipper taket |
| --- | --- |
| Avkrysning med rekker | En brutt rekke føles som et nederlag, og da er det lettere å slutte enn å begynne på nytt. |
| Guidet program | Noen andres plan, mye tekst, lite eierskap. |
| Vakker 3D-reise | Belønningen er den samme hver gang. Når du har sett den, er den brukt opp. |

En golfer har allerede et sunt forhold til et tall som beveger seg sakte, tåler
dårlige dager og er verdt å jobbe for: handicapet. Appen låner hele den logikken.

## Kjernen

- **Én dag er ett hull. Én vane er ett slag.** Tre til fem om dagen er en god start, men
  det er et råd og ikke en grense.
- **Hold ballen inne, slipp når ringen lukkes.** 0,9 sekunder opp og 0,3 ned, altså
  3:1, det samme forholdet som i en god golfsving. Et vanlig trykk virker også.
- **Ballen flyr på et 3D-hull** og ligger der den landet til neste slag. Hver vane
  tegner sin egen ballbane. Når dagen er ferdig, ser du alle banene samlet.
- **Du får et nytt hull når du har spilt dagens.** 18 hull er en bane, og det er seks baner.
- **Handicapet starter på 54** og oppdateres neste morgen.

## Regler

Dagens score er antall bom, minus én hvis vannhinderet er krysset.

| Score | Navn |
| --- | --- |
| −2 | Eagle: minst fem slag, alle i full versjon, og vannet krysset |
| −1 | Birdie |
| 0 | Par |
| +1, +2, +3 | Bogey, dobbeltbogey, trippelbogey |
| Ingen slag | Ikke spilt. Hullet venter. |

Handicapet følger mønsteret fra det gamle EGA-systemet:

| Handicap | Par gir | Birdie gir | Buffersone | Utenfor |
| --- | --- | --- | --- | --- |
| 36,1 til 54 | −1,0 | −2,0 | to bom | +0,1 |
| 26,5 til 36,0 | −0,5 | −1,0 | to bom | +0,1 |
| 18,5 til 26,4 | −0,4 | −0,8 | to bom | +0,1 |
| 11,5 til 18,4 | −0,3 | −0,6 | én bom | +0,1 |
| 4,5 til 11,4 | −0,2 | −0,4 | én bom | +0,1 |
| under 4,5 | −0,1 | −0,2 | ingen | +0,1 |

- **Borte er ikke tapt.** Etter tre dager på rad uten slag stenger banen seg selv.
  Et fravær koster aldri mer enn 0,3.
- **Legg opp:** hver vane har en liten versjon som teller som gjort.
- **Mulligan:** to per bane. Dagen strykes, og hullet spilles på nytt.
- **Vannhinder:** den ene tingen du helst utsetter. Å la være koster ingenting, men
  appen teller dagene og spør på den tredje om du vil slå eller ta fridropp.
- **Vind:** du melder selv om dagen er rolig, vanlig eller tøff. I kuling viser alle
  vaner den lille versjonen først.
- **En ny vane koster ikke et bom samme dag.** Er den delen av dagen over, eller er
  dagens hull spilt, er den med fra neste gang den står på planen. Vil du ha den på
  dagens hull likevel, legger du den til for i dag.
- **Dagene er dine.** En vane kan stå på hvilke dager du vil, uansett hvor mange slag de har
  fra før. Det eneste taket er 14 køller i bagen. Flere enn fem slag spilles på hullets
  par 5, med 120 meter ekstra per slag. Bagen viser hvor mange slag hver ukedag har, og blir
  det for mye til at du slår dem, sier caddien fra.
- **Rekkefølgen er din.** En ny vane legger seg sist i sin del av dagen. Under «Endre
  rekkefølge», fra bagen eller menyen på I dag, dras den dit den skal, også til en annen del
  av dagen. Dagens hull følger etter, og det som er slått, står.
- **Et spilt hull står.** Stenger du banen etterpå, begynner pausen neste dag. Når
  kortet er signert, er dagene på det låst.

## Uttrykk

- Apples systemskrift, systemfarger og mønstre: stor tittel, grupperte lister, ark
  med håndtak, flytende meny.
- Én ting får være høylytt: hullet. Alt rundt er stille.
- «Legg i bagen» er aldri en død knapp. Mangler det noe, går den dit og sier hva.
- Aksentfargen kommer fra banen du spiller, så appen skifter drakt hver 18. dag.
- Språket er en god caddies: kort, tørt og konkret. Ingen utropstegn, ingen emojier,
  ingen peptalk.
- Caddien er regler over egne tall. Ingen språkmodell, ingenting sendes noe sted.
- Hullnotatene lover ikke noe bildet ikke viser. De nevner heller ikke lengden, for
  den følger antall vaner den dagen. Står det tåke eller støv i teksten, er det tåke
  eller støv i luften, og den letter når dagen er spilt.
- Hvit tekst over himmelen ligger på et mørkt slør som er dypere der himmelen er lys.
  Målt på åtte himler er kontrasten 4,5 til 1 eller bedre midt på skalaen, og 3,6
  på de lyseste flekkene.
- Sving, treff, flukt og landing har egne lyder. På iPhone kan en nettside fra og med
  iOS 26.5 ikke gi vibrasjon på egen hånd, bare svare på en finger på en innebygd
  bryter. Ballen og hovedknappene har derfor en usynlig bryter over seg. Toppen av
  svingen, landingen og hjulene høres der, men kjennes ikke.
- Spørsmålet om hva som stoppet deg sist, stilles én gang og brukes igjen når du er
  tilbake etter noen tomme dager.

## Hvordan det bygges

| Vei | For | Imot |
| --- | --- | --- |
| **Webapp (valgt)** | Kan brukes på telefonen samme dag. Samme kode i nettleser og som ikon på hjemskjermen. | Ingen push-varsler. Løses med kalenderfil. |
| Native SwiftUI | Varsler, en widget som deler lagring med appen, ekte haptikk. | Krever Mac, Xcode og utviklerkonto. Kan ikke testes herfra. |
| React Native | Native følelse med webkode. | Samme krav til konto, mer å vedlikeholde. |

Ren HTML, CSS og JavaScript-moduler uten byggesteg. `three` til 3D og
`htm/preact` til skjermene ligger i `vendor/`.

Data lagres lokalt først. Der appen har en lagringstjeneste, speiles alt til
brukerens private område og flettes per dag og vane, så to enheter kan brukes om
hverandre. Morgenrapporten venter på skyen i inntil tre sekunder, så en telefon som
har ligget ubrukt, ikke viser et gammelt handicap.

Det som er halvskrevet, skal ikke bli borte. Et notat lagres mens det skrives. Kommer det
en ny versjon mens siden er åpen, leverer den gamle siden fra seg skjemaene som er i
gang, og den nye tar dem opp igjen.

## Widgeten

Appen kan ikke si fra av seg selv. `widget/widget.js` er svaret på det: neste slag på
Hjem-skjermen og låseskjermen på iPhone, der blikket faller likevel.

- **Ett slag om gangen.** Widgeten viser det som står for tur, hva det henger på, og to
  knapper: «Slått» og «Legg opp». Pilen blar til et annet slag. I de første minuttene
  etter et slag er pilen en angreknapp.
- **Hullet fra siden er tallet.** Ett svev per slag, heltrukket når det er slått, og ballen
  ligger der det siste endte. Himmelen er gjennomsiktig over jorden, så motivet holder også
  på en tonet Hjem-skjerm, der bare lys og mørke er igjen.
- **Klokken bestemmer rekkefølgen.** Først det som hører til denne delen av dagen. Om
  kvelden kommer det som ble liggende, før kveldens egne slag, og fra 21 er det omvendt. Er
  kroken for lengst passert, står det «10 putter holder» i stedet for «Etter middag».
- **Den ser ikke inn i Sving.** Widgeten tegnes av en annen app, som kjører widgeter skrevet
  i JavaScript og ikke kommer til lagringen her. Bagen får den i en egen datafil. Den er
  privat og ligger ikke i dette repoet.
- **Slagene kommer hjem med lenken.** Trykker du deg fra widgeten til Sving, ligger de siste
  dagenes slag i adressen, og hullet spiller dem av. Formatet står i `js/core/pocket.js`.
  Samme lenke to ganger gjør ingenting. Det som er slått i appen, står, og det som er angret
  der etterpå, kommer ikke tilbake.
- Åpnes Sving fra ikonet i stedet, vet appen ikke om slagene før neste gang den åpnes fra
  widgeten. Det er prisen for at ingenting ligger på en server.

## Ikke med nå

Push, deling med andre, dyr på banen, egne baner.

# Blokje

Je taken en agenda in één week, voor werk en privé. Bovenaan loopt wat dagen duurt, daaronder staat wat je per uur doet.

Open de app: https://blokje.damienhaast-dh.workers.dev

Blokje is een installeerbare webapp voor telefoon en pc. Je logt in met een passkey, dus zonder wachtwoord. Daarna wordt alles bij je account bewaard en lopen je apparaten gelijk. Het werkt ook zonder internet.

## Wat het kan

- Agenda per dag, week en maand, met slepen, verlengen en meerdaagse banen
- Eigen categorieën met projecten eronder, in één kleur en inklapbaar
- Taken met eigen labels, categorie, project, notities en checklists, op de minuut in te plannen
- Taken vink je af, afspraken staan op een vast moment en gaan vanzelf voorbij
- Gewone taal: `hardlopen elke ma en do om 18:00`
- Door de agenda vegen op je telefoon of scrollen met je trackpad
- Herhalen tot een laatste keer, herinneringen, focustimer, routines op vaste dagen of een aantal keer per week, en een weekterugblik
- Taken onder elkaar of naast elkaar in kolommen, met slepen
- Licht, donker of automatisch, en volledig scherm op Android
- Back-up naar één bestand

Sneltoetsen: `N` nieuw, `Ctrl K` zoeken, `T` vandaag, `D` `W` `M` weergave, pijltjes bladeren, `Esc` sluiten.

## Techniek

React en Vite aan de voorkant, één Cloudflare Worker met D1 erachter. Gegevens staan eerst op het apparaat (IndexedDB); de Worker houdt apparaten gelijk en verstuurt elke minuut herinneringen.

| Map | Inhoud |
|---|---|
| `src` | De app |
| `worker` | De API en de herinneringen |
| `migrations` | Het databaseschema |
| `public` | Service worker, manifest en iconen |

## Zelf draaien

```sh
npm install
node scripts/vapid.mjs   # eenmalig; zet de uitkomst als VAPID_PUBLIC in wrangler.jsonc
npm run dev              # http://localhost:8787
npm test
```

Online zetten: `npx wrangler secret put VAPID_JWK` (de waarde uit `.dev.vars`) en daarna `npm run deploy`.

## Privacy

Van je account bewaart de server je naam en het openbare deel van je passkey. Geen e-mailadres, geen wachtwoord. Een apparaat krijgt een eigen sleutel, waarvan de server alleen een hash bewaart. Koppelen gaat met een code die tien minuten en één keer werkt. Je gegevens staan leesbaar in je eigen D1-database, niet versleuteld van begin tot eind. Verwijder je je account in Instellingen, dan verdwijnt alles van de server. Een passkey hoort bij het webadres: op een ander adres maak je een nieuw account.

## Iconen

[UIcons by Flaticon](https://www.flaticon.com/uicons), Regular Rounded. De gebruikte vormen staan in `src/iconen.ts`, zodat de app niets van buiten laadt.

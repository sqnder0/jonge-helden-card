# Kampkaart

Een NFC "kredietkaart" voor kampweek: tik de kaart tegen een telefoon, voer een
4-cijferige pincode in, en zie het saldo + transactieoverzicht. Een apart
beheerpaneel (`/admin`) laat je transacties toevoegen, inclusief een
voorgebouwde "Wisselkantoor" storting/afhaling.

## Hoe het werkt

- `/` — kaarthouder-scherm: pincode invoeren → saldo + transacties.
- `/admin` — beheerpaneel: wachtwoord invoeren → transacties beheren.
- Eén gedeeld saldo/kaart, opgeslagen in een klein JSON-bestand dat blijft
  bestaan dankzij een Docker volume.
- Pincode en beheerderswachtwoord worden gehasht opgeslagen (bcrypt) en zijn
  na de eerste opstart te wijzigen via het beheerpaneel.

## Lokaal testen

```bash
npm install
cp .env.example .env   # pas VIEW_PIN / ADMIN_PASSWORD aan indien gewenst
npm start
```

Open <http://localhost:3000> voor het kaarthouder-scherm en
<http://localhost:3000/admin> voor het beheerpaneel.

## Deployen met Nixpacks

Dit project bevat een `nixpacks.toml`, waardoor elk platform dat
[Nixpacks](https://nixpacks.com) gebruikt als build-methode (Railway,
Coolify, Dokploy, Render, enz.) het zonder verdere configuratie kan bouwen
en starten — een Dockerfile is daarvoor niet nodig.

1. Zet dit project in een git-repository en koppel 'm aan het platform naar
   keuze, met **Nixpacks** als builder (vaak de standaard bij "deploy from
   repo").
2. Zet dezelfde environment variabelen als in `.env.example`:
   - `SESSION_SECRET` — een lange random string
   - `VIEW_PIN` — de startpincode (bijv. `1234`)
   - `ADMIN_PASSWORD` — het startwachtwoord voor `/admin`
   - `STARTING_BALANCE` — optioneel startsaldo
   - `NODE_ENV=production` (zorgt dat sessie-cookies "secure" zijn achter HTTPS)
3. Koppel een persistent volume/disk aan het pad in `DB_PATH` (standaard
   `./data/kampkaart.json` binnen de app), en zet `DB_PATH` naar een pad op
   dat volume, bijv. `/data/kampkaart.json`. Zonder persistente opslag gaat
   het saldo verloren bij elke herdeploy.
4. Het platform herkent automatisch de `npm start` (`node server.js`) en de
   `PORT` environment variabele die het zelf meegeeft.
5. Koppel een domein met automatisch HTTPS. Deploy, en test daarna `/` en
   `/admin`.

Wijzig na de eerste deploy meteen de pincode en het beheerderswachtwoord via
het beheerpaneel — zie de opmerking hieronder bij Dokploy.

## Deployen met Dokploy (Docker Compose)

1. Zet dit project in een git-repository (GitHub/GitLab/eigen Git-server) —
   Dokploy deployt vanaf een repo.
2. Maak in Dokploy een nieuwe applicatie van het type **Docker Compose**,
   en wijs 'm naar deze repo (het bevat al een `Dockerfile` en
   `docker-compose.yml`).
3. Zet in Dokploy onder "Environment" dezelfde variabelen als in
   `.env.example`:
   - `SESSION_SECRET` — een lange random string
   - `VIEW_PIN` — de startpincode (bijv. `1234`)
   - `ADMIN_PASSWORD` — het startwachtwoord voor `/admin`
   - `STARTING_BALANCE` — optioneel startsaldo
4. Zorg dat het volume `kampkaart_data` gekoppeld blijft (dit staat al in
   `docker-compose.yml`) zodat het saldo/de transacties een herstart
   overleven.
5. Koppel een domein of subdomein in Dokploy (bijv. `kaart.jouwdomein.nl`)
   met automatisch HTTPS. HTTPS is belangrijk: de sessie-cookies worden
   alleen als "secure" ingesteld wanneer `NODE_ENV=production` (al gezet in
   de Dockerfile) — dat werkt correct achter Dokploy's HTTPS-proxy.
6. Deploy. Test daarna zelf `/` en `/admin` op het domein.

Wijzig na de eerste deploy meteen de pincode en het beheerderswachtwoord via
het beheerpaneel (onderaan, "Instellingen") — de waarden uit de environment
variabelen worden alleen gebruikt om de allereerste keer te vullen.

## De NFC-kaart programmeren

De kaart zelf hoeft niets "slims" te doen — je schrijft er gewoon een
NDEF-URL-record op die naar jullie site verwijst. Telefoons openen die URL
automatisch in de browser zodra je tikt (bij Android meestal direct, bij
iPhone soms via een tik op de NFC-notificatie, afhankelijk van iOS-versie).

1. Installeer een NFC-schrijf-app, bijv. **NFC Tools** (Android/iOS, gratis).
2. Kies "Schrijven" → voeg een record toe van het type **URL/URI**.
3. Vul het volledige domein in, bijv. `https://kaart.jouwdomein.nl/`.
4. Houd de kaart tegen de telefoon om te schrijven.
5. Test door de kaart tegen een andere telefoon te tikken — de pincode-pagina
   moet automatisch openen.

Tip: zet ook een sticker met een QR-code naar dezelfde URL op de kaart, voor
het geval een telefoon geen NFC heeft of het lezen een keer niet lukt.

## Beveiliging (praktisch, geen bank)

- Pincode-pogingen zijn beperkt (rate limiting) om random gokken lastig te
  maken, maar dit is een spel voor een kampweek, geen bankpas — behandel het
  ook zo.
- Wijzig `SESSION_SECRET`, `VIEW_PIN` en `ADMIN_PASSWORD` altijd voordat je
  live gaat; de standaardwaarden in `.env.example` zijn niet veilig.
- Alleen mensen met het beheerderswachtwoord kunnen transacties aanmaken of
  verwijderen — geef dat wachtwoord alleen aan de "bank"/wisselkantoor-ploeg.
"# jonge-helden-card" 

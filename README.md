# Vorratskammer

**Kochen mit dem, was da ist.** Eine Koch-App fürs Handy, die deinen Vorrat kennt, dir passende
Rezepte vorschlägt, beim Kochen hilft und auf Wunsch Kalorien und Makros mitzählt.
Alles bleibt auf deinem Gerät: kein Account, keine Cloud, keine Werbung.

**App öffnen:** https://adomasmockaitis.github.io/vorratskammer/

---

## Was die App kann

### Heute
- Tages-Übersicht mit Kalorien, Protein, Kohlenhydraten, Fett und Ballaststoffen
- Mahlzeiten werden automatisch nach Uhrzeit einsortiert (Frühstück, Mittag, Abend, Snacks)
- **Quick-Log** für Essen außer Haus: kurz tippen, Foto machen oder eine Sprachnachricht aufnehmen
- **Ablauf-Radar:** zeigt, was bald weg muss, mit Knopf „Daraus was kochen“

### Kochen
- **Aus Vorrat:** Rezepte aus dem, was im Kühlschrank liegt, mit Vorrang für Zutaten, die bald ablaufen
- **Freie Lust:** „Ich hab Bock auf Tacos“ – funktioniert auch mit leerem Kühlschrank, fehlende Zutaten gehen mit einem Tipp auf die Einkaufsliste
- **Bock-auf-Kochen-Regler:** Energie, Zeit, wie viele Töpfe du abwaschen willst, Stimmung (scharf, cremig, knusprig …)
- **Gäste-Modus:** für besondere Anlässe
- **Rezeptkarten** mit Zeit, Kosten pro Portion, Makros und „6/6 Zutaten da“ bzw. „2 fehlen“
- **Portionen umrechnen,** passend zu deinen Küchenutensilien: Ohne Waage gibt's EL, TL und Tassen. Salz, Gewürze und Öl werden nicht stur mal drei gerechnet.
- **Zutat tauschen:** Ein Tipp auf eine Zutat schlägt Ersatz vor, am liebsten aus deinem Vorrat
- **Koch-Modus:** große Schritte, Display bleibt an, Zeitangaben im Text sind antippbare Timer
- **„Hab ich gegessen“:** trägt die Mahlzeit ein, aktualisiert den Vorrat und speichert Reste als eigene Zutat

### Vorrat
- **Scanner** für Kühlschrank-Foto, Kassenbon-Foto, eBon-PDF, Barcode (mit Nährwerten von OpenFoodFacts) und Diktat
- **Koch-Filter:** Gummibärchen, Eistee oder Spülmittel vom Bon werden automatisch aussortiert. Vor dem Speichern prüfst du alles kurz.
- Mengen grob als „viel / wenig / fast leer“, dazu das Ablaufdatum
- **Gewürz- & Saucen-Regal:** Basics, die beim Kochen nie ausgebucht werden
- **Einkaufsliste,** erledigte Einkäufe wandern mit einem Tipp in den Vorrat

### Profil
- Küchengeräte und Mess-Utensilien, Ernährungsform, Abneigungen
- Makro-Ziele, automatisch berechnet aus Größe, Gewicht, Alter, Aktivität und Ziel
- Hell- und Dunkelmodus
- **Backup:** alles als eine JSON-Datei sichern und wiederherstellen

---

## Loslegen

1. App öffnen und auf dem Handy **„Zum Startbildschirm hinzufügen“** wählen. Dann läuft sie wie eine normale App, auch offline.
2. Einen **kostenlosen Gemini-API-Key** holen: https://aistudio.google.com/apikey
3. Key in der App einfügen und auf **„Key testen“** tippen.
4. Küche, Gewürzregal und (wenn du willst) Makro-Ziele einrichten. Fertig.

## Datenschutz

- Alle Daten (Vorrat, Rezepte, Mahlzeiten, Fotos) liegen nur in deinem Browser (IndexedDB).
- Der Gemini-Key liegt nur in deinem Browser und geht ausschließlich direkt an Google.
- An Google gehen nur die Inhalte, die du für eine KI-Funktion abschickst (z. B. ein Bon-Foto). Beim kostenlosen Gemini-Zugang darf Google diese Eingaben auswerten.
- Barcodes werden bei OpenFoodFacts nachgeschlagen.
- Weil nichts in der Cloud liegt: **Mach ab und zu ein Backup** (Profil → Daten). Die App erinnert dich einmal im Monat daran.

## Wenn die KI mal nicht will

Der kostenlose Gemini-Zugang ist manchmal überlastet. Die App wechselt dann automatisch zum
nächsten Modell und pausiert das überlastete für 5 Minuten. Unter Profil → KI & Modelle siehst du,
welche Modelle gerade bereit sind. Wenn alle ausgelastet sind, hilft ein paar Minuten warten.

---

## Für Entwickler

React 19 · TypeScript · Vite · Tailwind CSS · Dexie (IndexedDB) · vite-plugin-pwa · pdf.js · html5-qrcode

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # Typecheck + Produktions-Build nach dist/
npm run deploy     # baut und veröffentlicht auf dem Branch gh-pages
```

GitHub Pages: Settings → Pages → „Deploy from a branch“ → `gh-pages` / root.
Die App nutzt `base: './'` und einen HashRouter und läuft deshalb in jedem Unterpfad.

Aufbau, Datenbank-Schema und KI-Router: [ARCHITEKTUR.md](ARCHITEKTUR.md)

### Fahrplan
- **Phase 1 – Core** ✅ Scanner, Vorrat, Rezepte, Koch-Modus, Tracking, Backup
- **Phase 2 – Geschmack** ✅ lernendes Geschmacksprofil (Embeddings), Geschmacks-Radar und -Galaxie, Kalender und Trends, Wetter-Kontext, Swipe zum Einstieg
- **Phase 3 – Extras** ✅ Angebots-Finder für Prospekte mit Deal-Score, Supermarkt-Spontan-Check, Rezept-Import aus YouTube/Videos/Text, 3-Tage-Zutaten-Ketten, Installations-Hinweis und Offline-Modus

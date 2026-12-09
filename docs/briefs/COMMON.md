# Gemeinsame Regeln für alle Feature-Aufträge

Projekt: D:\Claude-Projekte\rezepte-app (React 19 + TS strict + Vite 8 + Tailwind 4 + Dexie 4 + react-router-dom 7 HashRouter + lucide-react).

LIES ZUERST: ARCHITEKTUR.md, src/types.ts, src/db/db.ts, src/ui/kit.tsx, src/ui/RecipeCard.tsx, src/ai/tasks.ts, src/app/constants.ts, src/app/useProfile.ts und die lib-Dateien, die dein Auftrag nennt.

HARTE REGELN
- Ändere NUR Dateien in deinem eigenen Feature-Ordner (steht im Auftrag). Kern-Dateien (src/ai, src/lib, src/db, src/ui, src/app, src/types.ts) NICHT ändern. Wenn dir im Kern etwas fehlt, schreib einen lokalen Helfer in deinem Ordner und erwähne es im Bericht.
- Default-Export der Seite muss den vorhandenen Namen behalten (App.tsx importiert sie).
- Parallel arbeiten andere Agenten in anderen Feature-Ordnern. Wenn `npx tsc -b` Fehler in FREMDEN Dateien zeigt, ignoriere sie; deine eigenen Dateien müssen fehlerfrei sein (strict, noUnusedLocals, noUnusedParameters).
- Keine neuen npm-Pakete.
- UI-Sprache Deutsch, locker und klar ("Was hast du da?", "Passt so"), keine Emojis in UI-Texten, kein Amtsdeutsch.
- Design: "Warm Editorial Kitchen" × "Apple Health": Bento-Karten (`Card`), viel Weißraum, ruhige Hierarchie, `tap`-Klasse für taktiles Feedback, Bottom-Sheets (`Sheet`) statt Modals, Zahlen mit Klasse `num`. Farben NUR über Tokens (bg-bg, bg-card, bg-card-2, border-line, text-ink, text-ink-2, text-ink-3, bg-terra, text-terra, bg-terra-soft, bg-sage, text-sage, bg-sage-soft, text-amber, bg-amber-soft, text-berry). Terrakotta = Kochen/primäre Aktion, Salbei = Vorrat/Makros/Deals. Muss in Light UND Dark gut aussehen (Tokens erledigen das).
- Layout: `<Page>` als Wurzel (max-w-xl, Platz für Bottom-Nav unten), `<PageHeader eyebrow title right>`, `<SectionTitle>`.
- Daten lesen mit `useLiveQuery` (dexie-react-hooks). Schreiben direkt über `db.<tabelle>`.
- KI nur über Funktionen aus src/ai/tasks.ts. Fehler: `toast(aiErrorText(e), 'error')`. Ladezustände mit `Button loading` oder `Skeleton`.
- Makros deterministisch: `computeRecipeMacros`, `lookupPer100`, `scaleNutrition` aus src/lib/nutrition.ts. KI-Werte nur als Fallback.
- Komponenten klein halten (mehrere Dateien im eigenen Ordner sind gut).
- Am Ende: `npx tsc -b` ausführen und eigene Fehler beheben. Bericht: Liste der Dateien, was umgesetzt ist, was bewusst fehlt.

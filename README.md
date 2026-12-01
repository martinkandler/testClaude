# sbau.akte 0.40.8 – Phase 2 (Plaene)

Lokal speichernde Baustellenakte. Stand dieses Pakets: Projekte, Bauwerke, Bauteile, Kategorien, Hell/Dunkel/Automatisch.

## Befehle
    npm install     # oder npm ci, sobald package-lock.json vorliegt
    npm run dev
    npm run build   # tsc (strict) + vite build nach dist/

## Hosting-Pfad
`vite.config.ts` setzt `base: './'`. Der Build laeuft damit unter `/` und unter `/sbau-akte/`. Es gibt keine URL-Routen, daher ist keine 404-Umleitung noetig.
Deployment: `.github/workflows/deploy.yml` (GitHub Pages, Quelle "GitHub Actions").

## Lokale Daten und Offline
Alle Daten liegen in IndexedDB (Dexie, DB `sbau-akte`) und verlassen den Browser nicht. Das ist **kein** Offline-Kaltstart: Die App selbst wird beim Start aus dem Netz geladen. Service Worker und PWA folgen nach 0.40.8.
Browser koennen IndexedDB bei Speicherknappheit loeschen. Eine Sicherung (JSON) kommt in Phase 5.

## Datenmodell (Dexie v1)
projects, structures, parts, categories (IDs: UUID). Projekt -> Bauwerk -> Bauteil. Bauwerk loeschen entfernt dessen Bauteile in einer Transaktion. Projekte werden weich geloescht (`deletedAt`).

## Phase 2
Neue Abhaengigkeit pdfjs-dist 3.11.174 (nach dem Entpacken `npm install`, Lockdatei neu einchecken).
Plankoordinaten: PDF-Punkte (Scale 1) bzw. Bildpixel. Markierungen liegen pro Plan und Seite in diesen Einheiten, Zoom und Renderaufloesung sind davon unabhaengig.
Datenmodell v2: plans, planRevisions (Blob je Revision), markers.

# Ausführbare Referenz für v1 und v2

Das Manifest enthält die SHA-256-Prüfsummen der für die Wiederholung
benötigten ReachScope-Quellen am angegebenen Git-Stand. Identische Dateien
werden direkt aus dem Arbeitsbaum gelesen. Für geänderte Dateien liegt die
ursprüngliche Fassung unter ihrem relativen Pfad in diesem Ordner. Diese
Kopien sind ausschließlich Versuchsmaterial unter Apache-2.0. Sie gehören
weder zum Produkt-Build noch zu den npm-Paketen.

`pnpm research:verify` und `pnpm research:v2:verify` prüfen das Manifest,
übersetzen die geprüften Quellen mit der gepinnten TypeScript-Version in ein
temporäres Verzeichnis und wiederholen die früheren Versuche. Die Auflösung
der ReachScope-Pakete bleibt auf diese Kopie beschränkt. Externe Werkzeuge
stammen aus dem installierten Arbeitsbereich. Es werden weder ein Git-Verlauf
noch eine zusätzliche Installation oder ein Netzzugriff benötigt.

Ändert sich eine bislang gemeinsam genutzte Referenzdatei, muss die Fassung
aus dem genannten Commit hier abgelegt werden. Eine geänderte Methode erhält
ein eigenes Ergebnisverzeichnis. Weder die manifestierten Prüfsummen noch
die aufgezeichneten Ergebnisse werden dafür nachgezogen.

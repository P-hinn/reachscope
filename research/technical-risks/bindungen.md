# F2 · Risiken der Symbolauflösung

Ein erster Test mit einem Workspace-Einstieg auf .ts führte zu einer internen
Compiler-Assertion. Der Analyzer gibt keinen Code aus und erlaubt solche Endungen
nun ausdrücklich. Ein zweiter Test ordnete einen lokalen Alias fälschlich einem
Paket namens @/a zu, weil eine benachbarte Basiskonfiguration die Pfade überschrieb.
Geänderte Konfigurationspriorität und ein Negativtest decken den Fehler ab.

Bei mehreren tatsächlich unterschiedlichen Build-Varianten bleibt die Auswahl
einer Konfiguration eine Heuristik. Für Rückgaben von Fabrikfunktionen wird keine
feste Methodenidentität angenommen. Die Tests sind Entwicklungsbelege. Der
Verfahrensvergleich erfolgt getrennt auf den eingefrorenen Versuchsdaten.

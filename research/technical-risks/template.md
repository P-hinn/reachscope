# F3 · Reichweite der Template-Zuordnung

Das ursprüngliche Skript enthält keinen AST-Knoten für einen Aufruf in einem
Template. Ein zweiter Parser liefert Ausdrücke mit relativen Offsets. Die
dekodierte Zeichenfolge kann kürzer sein als die Originalquelle. Ein Test mit
einer HTML-Zeichenreferenz und einem Unicode-Zeichen außerhalb der BMP prüft
die Rückabbildung auf UTF-16-Spalten.

Ein erster Versuch übernahm einen syntaktisch beschädigten Aufruf aus der
Fehlerkorrektur des Compilers. Die gemeldete fehlerhafte Teilposition wird jetzt
übersprungen. Ein gelesener computed-Wert führte zunächst zu einem zusätzlichen
unbekannten Bibliothekszugriff. Die Rückgabeheuristik wurde auf Aufrufe begrenzt.
Dynamische Registrierungen und Laufzeitinjektionen bleiben offen. Ob das Verfahren
die Sensitivität verbessert, ist Gegenstand des separaten Kontrollversuchs.

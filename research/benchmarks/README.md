# Synthetische Versuchsprogramme

Version 1 enthält einen Hauptsatz mit 158 Fällen und einen separat angelegten
Belastungssatz mit 32 weiteren Fällen. Jede Eingabe ist eine Dateikarte. Das
Zielfeld legt Paket und ursprünglichen Export fest. Ein Schlüsselfeld beschreibt
den Konstrukttyp. Die Sollwerte wurden vor der ersten jeweiligen Auswertung
festgelegt. Änderungen an Erwartungen oder Quelltexten verlangen eine neue Version.

Die beiden eigens geschriebenen Bibliotheken ink und paper in v1/libraries
enthalten einfache Farb- und Zeichenkettenfunktionen. Der Analyzer erhält bewusst
keine installierten Bibliotheken. Er soll die Zuordnung anhand der Konsumenten
erkennen. Minimalprogramme können nicht implementierte Umgebungsnamen,
Typplatzhalter und importierte, aber ungenutzte Namen enthalten. Sie werden als
Daten verarbeitet. Einzelne Fälle sind keine vollständigen Anwendungen.

Nur die sieben explizit importierten Dateien unter ink/control werden in der
Laufzeitkontrolle ausgeführt. Node löst den Testnamen per Paketselbstreferenz
zum fest hinterlegten Modul auf. Der separate Eingabetext app.package.json
modelliert die deklarierte Abhängigkeit des Konsumenten. Die Bibliothek führt
ein lokales Ereignisprotokoll. Weder der Dateiname aus einem JSON-Testfall noch
ein gescanntes Projekt wird als Ausführungspfad verwendet.

Der getrennte [Positionssatz](locations-v1.json) umfasst 24 weitere Projekte
und 53 markierte Aufrufstellen. Die [Auswertungsregeln](../experiments/03-positionsprotokoll.md)
wurden vor der ersten Positionsmessung festgelegt. Die Marken sind ausschließlich
für die Auswertung bestimmt. Der Analyzer erhält den bereinigten Text.

Die [dritte Messreihe](v3/PROTOKOLL.md) verwendet die bisherigen Fälle
erneut und ergänzt markierte Fremdquellen, lokale Deklarationspaare,
[typgeprüfte Konsumenten](v3/KONSUMENTEN.md), Editierfolgen und einen
[getrennten Speicherversuch](v3/SPEICHER.md). Die Quelltexte der erfassten
Fremdpakete werden nicht kopiert. Die [Referenzfassung](reference/README.md)
enthält ausschließlich eigene ReachScope-Quellen. Die
[Ergebnisübersicht](../results/v3/README.md) nennt die Befehle.

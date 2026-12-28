# Weitere Quellstellen für R6

Festlegung am 27.12.2026 vor dem ersten Vorhersagelauf über diese Stichprobe.
[Die Eingabedatei](holdout.json) trägt die SHA-256-Prüfsumme
`61a0283032157c6014317517bde8ddef65b913f8cac6989c21035e39ce8a7ff1`.

Die 66 manuell ausgewählten Stellen in 15 Dateien aus zehn weiteren
Open-Source-Paketen umfassen 38 Aufrufe einschließlich Konstruktoren und 28
Kontrollstellen ohne Aufruf. Es werden getrennte Quellpakete gegenüber
[source-points.json](source-points.json) und den Quellstellen aus v2 verwendet.
Die Paketnamen der untersuchten Quellen sind disjunkt. Importierte
Abhängigkeiten und transitive Abhängigkeiten können sich überschneiden.

Auswahlkriterien sind lokal im Lockfile verfügbare, lesbare JS- und TS-Quellen
mit benannten Importen, Namespace-Zugriffen, CommonJS, Typverwendungen,
Re-Exports und Referenzen. Stellen auf derselben Zeile zählen einzeln.
Entscheidend ist die Position des aufgerufenen Bezeichners bzw. des letzten
Members. Bei umbenannten Re-Exports wird die Stelle des exportierten Namens
mit dem ursprünglichen Bibliothekssymbol verglichen. Die Bewertung folgt dem
[Protokoll](PROTOKOLL.md). `NON_CALL` verlangt eine explizite Beobachtung.
Eine fehlende Beobachtung wird separat ausgewiesen.

Geprüft wird die Hypothese, dass die aktuelle Fassung an diesen Stellen
mindestens so viele Aufrufe und explizite Nichtaufrufe trifft wie die
Referenz, keine zusätzlichen falsch positiven Aufrufe erzeugt und nach
Ersetzung der untersuchten Datei denselben Bericht wie ein vollständiger
Lauf erzeugt. Eine nachträgliche Änderung der Sollwerte oder Anpassung des
Verfahrens an diese Stellen darf die Erstmessung nicht ersetzen.

Dies ist eine gezielte lokale Transferprüfung mit einer Annotation durch
dieselbe Arbeitsinstanz. Sie ist keine unabhängige Fremdevaluation, kein
vollständiges Inventar der Pakete und keine Messung von Laufzeitverhalten.
Die Datensätze enthalten ausschließlich Prüfsummen, Identifikatoren,
Quellkoordinaten und Annotationen. Die ursprünglichen Dateien verbleiben
in der regulären Installation der Workspace-Abhängigkeiten.

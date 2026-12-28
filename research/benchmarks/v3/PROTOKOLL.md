# Prüfplan für die dritte Messreihe

Angelegt am 27.12.2026 nach den ersten lokalen Fehlersuchen und vor der
Auswertung zusätzlicher Quellstellen aus den Werkzeugabhängigkeiten. Die
bisherigen Datensätze, ihre Fehler und die ersten lokalen Laufzeiten sind
bekannt. Dies ist eine technische Wiederholungsprüfung ohne unabhängige
Begutachtung oder formale Vorregistrierung.

## Vergleich

- Referenz ist der im [Manifest](../reference/manifest.json) genannte Commit.
  Die Referenz muss alle 14 bisherigen Archivvergleiche bestehen.
- Die neuen Verfahren laufen auf den unveränderten Eingaben. Für A bis E
  bleiben Aufruf, fehlender Aufruf und Ungewissheit getrennt. Nur ein
  bestätigter statischer Aufruf zählt als Aufruf. Prozedur C kann sich durch
  die gemeinsam genutzte Auflösung ebenfalls ändern.
- Verglichen werden die Einzelentscheidungen, Gründe und Fehlerlisten. Eine
  höhere Zahl positiver Treffer allein wäre kein Qualitätsnachweis. Separat
  geprüft werden die Identität des Exports und die exakten UTF-16-Koordinaten.
- Die Fragestellungen zu R1, R2 und R3 betreffen insbesondere konkurrierende
  Herkunft, Mutation über Aliase, asynchrone Importe und verdeckte Bindungen.
  Für R4 werden Typoberflächen und Aufrufstellen getrennt bewertet. Eine
  geänderte Signatur beweist keine Inkompatibilität einer Anwendung.

## Differenzprüfung für R5

Für jede Eingabe wird der gesamte semantische Bericht einschließlich
Reihenfolge, Diagnose und Abdeckungszeilen mit einem frischen vollständigen
Lauf verglichen. Getrennte Gruppen umfassen Modulpfade, indirekte Imports,
Wiederverwendung nach Einfügen und Entfernen von Dateien sowie deterministisch
generierte Editierfolgen. Die ersten 3.893 Schritte wurden bereits während der
Entwicklung untersucht. Dieselben Programme können in mehreren Schritten
vorkommen. Diese Schritte zählen nicht als unabhängige Testfälle. Hypothese
ist vollständige Übereinstimmung. Eine einzige Abweichung widerlegt sie im
jeweiligen Versuchsraum. Gemeinsame fachliche Fehler bleiben dabei unsichtbar.

Die Laufzeitprüfung misst die Verfahren im selben lokalen Werkzeugkontext,
mit Aufwärmläufen, wechselnder Reihenfolge und getrennten Prozessen. Der
Median beschreibt diesen Rechner und diese Programme. Für die Gleichheit
der Ergebnisse werden weder Laufzeit noch Speicherwerte gehasht. Erwartet
wird weniger Aufwand beim Aufbau der Modulgruppen sowie bei der Zuordnung
vieler API-Änderungen. Die Prüfung umfasst auch kalte und warme Sitzungen.

## Zusätzliche Quellstellen für R6

Es werden ausschließlich im Lockfile enthaltene, lesbare Quelltexte
herangezogen. Keine Ausführung oder Installation der untersuchten Projekte.
Die Auswahl erfolgt manuell anhand der Importform vor dem ersten
Vorhersagelauf über diese Stichprobe. Gespeichert werden Paketversion,
Pfad, Dateiprüfsumme, Zeile, Spalte, Ziel und Sollwert. Die Arbeitskopie
enthält keine übernommenen vollständigen Fremdquellen. Ein Testpunkt ist ein
bestimmtes Vorkommen des gesuchten Exports. Ein korrektes negatives Ergebnis
an einem Punkt sagt nichts über weitere Stellen derselben Datei aus.

Hypothese ist, dass sich direkte Aufrufe und reine Weitergaben auch bei
unvollständiger Typinformation an diesen Punkten unterscheiden lassen.
A und B liefern keine ausreichenden Standortdaten für diesen Vergleich.
Verglichen werden C, D und E anhand derselben Sollwerte. Positive und
negative Kontrollen werden ausgewiesen. Diese gezielte Auswahl ist weder
eine repräsentative Stichprobe noch eine unabhängige Zweitannotation.
Neue Korrekturen nach Sichtung werden getrennt von der ersten Auswertung
festgehalten. Frühere Archive und das manuelle Zeitprotokoll bleiben unberührt.

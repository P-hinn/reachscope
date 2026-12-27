# Technische Unsicherheiten

| Unsicherheit             | Auswirkung                                                                    | Untersuchung und verbleibende Grenze                                                                             |
| ------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Installationszustand     | Ein Versionsbereich kann mehrere Installationen erlauben.                     | Getrennte Ausgabe der deklarierten Bereiche. Keine Bestätigung einer Installation.                               |
| Alias oder fremdes Paket | Eine nicht verfügbare lokale Konfiguration kann wie ein Paketimport aussehen. | Virtueller Compiler-Host, mehrere Konfigurationen und Gegenbeispiele. Bundler-Plugins bleiben unberücksichtigt.  |
| Lexikalische Bindung     | Dieselbe Schreibweise kann auf mehrere Funktionen verweisen.                  | Vergleich der Teilmenge mit Verschattung. Objektmutation und dynamischer Kontext bleiben offen.                  |
| SFC-Projektion           | Sichtbarkeit und Spalten können sich durch Hilfscode ändern.                  | Ursprüngliche UTF-16-Offsets, Dekodierung, Vergleich mit reiner Skriptanalyse. Keine Präprozessoren.             |
| Dynamische Auswahl       | Unbeobachtete Eingaben verändern den tatsächlich aufgerufenen Export.         | Eigene Sollklasse UNKNOWN und Protokollierung der Enthaltungen. Implizite Flüsse bleiben unvollständig.          |
| Funktionsmetadaten       | Der Name allein legt keine Paketidentität fest.                               | Blockweise Zuordnung mit Feldherkunft. Konflikte bleiben sichtbar. Kein automatischer Interpretationsnachweis.   |
| Messung                  | Laufzeit und Heap hängen von JIT, Speicherdruck und Reihenfolge ab.           | Frische Prozesse, rotierende Reihenfolge, fünf Wiederholungen und Rohwerte. Keine allgemeine Skalierungsaussage. |

Vertiefungen stehen in den Notizen zu [Bindungen](technical-risks/bindungen.md)
und zur [Template-Projektion](technical-risks/template.md).

## Übertragung auf komplexe Verbraucher

Offen bleiben insbesondere wechselnde Callback-Ziele, dynamisch vermittelte
Module, implizite Framework-Bindungen und die Vollständigkeit der Invalidierung
bei mehreren Konfigurationen. [Messungen und Alternativen R1–R6](experiments/04-semantik.md).

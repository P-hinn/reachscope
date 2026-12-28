# R4 · Abgleich mit TypeScript

Stand vor dem ersten Compilerlauf über diese Eingaben am 27.12.2026.
Die früheren Fehler, 36 Strukturpaare und 36 Paare für lokale Typen sind
bekannt. [Die 46 neuen Konsumenten](consumers.json) haben die SHA-256-Summe
`1ddf2cec3c9a9dc6fe8fac026e829e88a38712326518feb1efdf09482a43266a`.
Die manuelle Erwartung umfasst 25 Programme mit einem Fehler nach dem
Wechsel und 21 ohne Fehler. Jeder Konsument muss vorher fehlerfrei sein.
Eine abweichende Compilerdiagnose bleibt im Protokoll festgehalten.

Geprüft wird für jede Variante ein eigenes Programm mit striktem TypeScript,
ESNext-Ziel, Modulerhalt, Bundler-Auflösung und der lokalen ES5-Typbibliothek.
Der Compiler prüft die synthetischen Deklarationen und den Konsumenten.
Keine Installation und keine Emission. Gespeichert werden Diagnosecodes und
Quellpositionen. Die Aufgabe von ReachScope besteht unabhängig davon darin,
Prüfaufträge zu erzeugen. Das Vergleichen zweier Typoberflächen beweist
keine konkrete Inkompatibilität.

Hypothese ist, dass die überarbeitete Zuordnung mindestens so viele der
vom Compiler beanstandeten Upgrades zur Prüfung vorlegt wie die Referenz.
Zu erheben sind gesondert Vorgänge mit Prüfauftrag und fehlerfreiem Konsumenten.
Darunter können sinnvolle Hinweise sein, etwa weil ein anderer Aufrufer den
Rückgabewert liest. Zwei gleichartige Signaturänderungen mit verschiedenem
Verwendungskontext bilden gezielte Gegenproben. Diese Auswahl ist weder
verblindet noch repräsentativ. Die TypeScript-API und das Werkzeug teilen
sich den Parser. Die Typprüfung der Konsumenten erfolgt getrennt vom
ReachScope-Verfahren.

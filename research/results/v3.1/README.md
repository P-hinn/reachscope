# Wiederholungsmessung zur Revision 3.1

Am 28.12.2026 nach Berliner Ortszeit wurden die Versuche der
[dritten Messreihe](../../experiments/05-gegenpruefung.md) nach der Anpassung
der öffentlichen Typen wiederholt. Die Rohdateien weisen UTC-Zeitpunkte aus.
Die Versuchsrevision 3.1 verwendet weiterhin das Ergebnisformat 3. Die
[Beschreibung der Änderung](../../benchmarks/v3.1/README.md) enthält auch
die Schritte zum gesonderten Wiederholen der früheren Fassung.

## Deterministische Ausgaben

```sh
pnpm research:v3:verify
pnpm research:v3:stress
```

Bei allen 16 Ausgaben änderte sich nur das Feld `method`. Die Vorhersagen,
Fehler, Reihenfolgen und Eingaben blieben identisch. Im
[Manifest](deterministic.json) ist je Dateiname ohne Endung die Prüfsumme
der [vollständigen bisherigen JSON-Datei](../v3/) unter `original` festgehalten.
Zum Rekonstruieren der neuen Datei ersetzt man im obersten Objekt nur den
Wert von `method` durch den zugehörigen Eintrag im Manifest. Die SHA-256-Summe
der neuen Datei einschließlich des letzten Zeilenumbruchs muss `sha256`
entsprechen. Der Prüflauf vergleicht außerdem die vollständige Neuberechnung.
Manipulierte Methodenkennungen und abgeänderte Nutzdaten werden in negativen
Kontrolltests getrennt geprüft.

## Laufzeit und Speicher

```sh
pnpm research:v3
node scripts/differential.ts --extended
pnpm research:v3:profile
pnpm research:v3:memory
```

Die Befehle legen eigene Dateien unter `artifacts/research/results/v3.1` ab.
Die [Zeitmessung](profiles.json) enthält vier Paare eigenständiger Prozesse
mit je zwei Aufwärm- und fünf gewerteten Durchläufen. An den 14 Aufgaben
stimmten die Eingabe- und Ausgabeprüfsummen mit der vorigen Messung überein.
Für 64 Paketkonfigurationen lagen die Mediane der Referenz und der aktiven
Fassung bei 476,28 und 46,67 ms, für eine Änderung unter 500 Dateien bei
9,45 und 2,85 ms. Die Entfernung von 1.000 Exporten benötigte 3,32 und
3,41 ms. In diesem Fall ist weiterhin kein Zeitvorteil erkennbar.

Die [Speichermessung](memory.json) enthält 48 getrennte Prozesse auf
demselben Mac mit Apple M4 Pro, macOS arm64 und Node 26.15.1. Die maximale
RSS-Belegung bei der Änderungsfolge lag im Median bei 425,20 und 285,02 MiB.
Aufwärmverhalten, Speicherbereinigung und Systemlast beeinflussen die
Messungen. Die Werte sind keine Leistungszusage für andere Eingaben oder
Plattformen. Die Versuche messen weder den vollständigen Prozessstart der
CLI noch die Kompatibilität aller Bibliothekskunden.

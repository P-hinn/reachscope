# Ausgangsbasis vor R1–R6

Am 27.12.2026 auf 840b3c0daabd22632e1d1f602252ac293eeae8b1 mit Node 26.15.1
und pnpm 12.31.0 reproduziert. pnpm research:verify verglich alle sechs
deterministischen Dateien erfolgreich. pnpm research:run lief separat in
artifacts. Keine Zeit- oder Speicherprobe wurde in den Bestand übernommen.
C erkennt im Belastungstest 15/16 positive und 3/6 unbestimmbare Fälle.
50/53 Positionen stimmen. POS-15 bis POS-17 und der Belastungstest sind
bekannte Entwicklungsdaten. R1–R6 werden getrennt ausgewertet.

## Erste v2-Variante reproduzieren

Nur in einer separaten, entbehrlichen Kopie dieses Quellstands ausführen.
Der Patch setzt die geänderten v2-Methoden und das Messskript auf den
ersten Stand zurück. Er ist kein Update für den aktuellen Arbeitsbaum.
Vorher den Patch prüfen. Keine Dateien aus fremden Projekten einsetzen.

```sh
git apply --check research/benchmarks/v2/initial.patch
git apply research/benchmarks/v2/initial.patch
pnpm install --frozen-lockfile
pnpm run build:code
node scripts/semantic-experiment.ts
```

Die sechs erzeugten Dateien direkt unter artifacts/research/results/v2
mit den gleichnamigen Dateien in research/results/v2/initial vergleichen.
Am 27.12.2026 in einer frischen Kopie mit lokalem pnpm-Cache und zusätzlichem
Installationsflag `--offline` bytegleich geprüft. Die spätere Transferprobe
und weitere externe Anker gehörten noch nicht zur ersten Messung.
Der erste Prototyp enthielt Non-Null-Assertions, die der Linter ablehnte.
Die Revision ersetzt sie durch explizite Prüfungen.

Bei der Wiederholung lief die aktuelle Testsuite versehentlich noch im
temporären Verzeichnis der ersten Variante. Dort scheiterten neun der 118
heutigen Prüfungen, darunter die späteren Regressionstests für Vue-Aliase,
dynamische Schlüssel, Typimporte und Spread-Überschreibungen. Der Patch dient
nur zur Rekonstruktion der damaligen Messung. Die aktuellen Prüfungen sind
im unveränderten Arbeitsverzeichnis der Revision auszuführen.

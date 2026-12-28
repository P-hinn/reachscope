# Revision 3.1 · Schnittstellenverträglichkeit

Grundlage sind die unveränderten [Eingaben der dritten Messreihe](../v3/PROTOKOLL.md).
Bei der Prüfung der öffentlichen Deklarationsformen im lokalen Paketbau
zeigte sich, dass zusätzliche Varianten von `change.code` einen zuvor
vollständigen TypeScript-Fallunterscheider ungültig machen können. Außerdem
hatte sich der durch Typinferenz entstandene Rückgabetyp der Bewertung
erweitert. Die Ermittlung der Verwendungen und die Sollwerte blieben gleich.

In dieser Revision führt die Bibliothek Änderungen der Wertverfügbarkeit
im Zwei-Argumente-Aufruf als Zusatzinformation zu einer Strukturänderung.
Die CLI und die Versuche zu Deklarationspaaren und Konsumenten wählen
getrennte Zeilen ausdrücklich an. Der Vergleich prüft, ob die Ergebnisse
der ausführlichen Variante einschließlich der bisherigen Fehlentscheidungen
identisch bleiben. Die Gegenprobe ist ein Test der Schnittstelle und der
Wiederholbarkeit an bekannten Daten. Sie liefert keine neue unabhängige
Validierungsstichprobe.

## Wiederholung

Die aktiven Befehle und die Messwerte stehen im
[Ergebnisverzeichnis](../../results/v3.1/README.md). Zur gesonderten
Wiederholung des v3-Ausgangsstands in einer **entbehrlichen Kopie** dieses
Arbeitsbereichs mit dem unveränderten Lockfile die folgenden Befehle verwenden.

```sh
git apply --check research/benchmarks/v3.1/restore-v3.patch
git apply research/benchmarks/v3.1/restore-v3.patch
pnpm install --frozen-lockfile --offline
pnpm research:v3:verify
pnpm research:v3:stress
```

Der [Rückpatch](restore-v3.patch) stellt die sechs für den Bau und die
Versuche benötigten Fassungen wieder her. Die zusätzlichen Schnittstellentests
der Revision 3.1 gehören nicht zum Versuchsstand v3. Der Offline-Befehl setzt
einen gefüllten lokalen pnpm-Speicher voraus. Die Kopie muss die vollständige
Verzeichnisstruktur enthalten. Keiner der Versuche installiert Abhängigkeiten
eines analysierten Projekts.

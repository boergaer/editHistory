# EditHistory

EditHistory zeigt, wie sich ein Graph über mehrere Bearbeitungszweige verändert. Eine Historienkante verbindet zwei Zustände. Ihre Balken zeigen, welche Knoten, Kanten und Attribute eingefügt, geändert oder gelöscht wurden.

## Start

Node.js ab Version 22 und einen Browser verwenden. Im Projektordner den lokalen Server starten. Die benötigte Bibliothek D3 ist enthalten.

```sh
node serve.mjs
```

Im Browser die im Terminal angezeigte Adresse öffnen, standardmäßig [127.0.0.1:8000](http://127.0.0.1:8000/). Die synthetische Beispielhistorie enthält vier Zustände. Strg+C im Terminal beendet den Server.

## Zwei Zweige vergleichen und exportieren

1. In der Beispielhistorie die Zustandsnamen `alternative` und `reduced` anklicken und **Vergleichen** wählen.
2. Der Vergleich zeigt `start` als gemeinsamen Vorfahren. Die gestrichelte Kante zu `reduced` fasst zwei Übergänge zusammen. Ein Klick auf **Knotenattribute** an dieser Kante zeigt unter anderem, wie `A.score` von 2 auf 7 steigt.
3. Mit **SVG exportieren** oder **PNG exportieren** den Vergleichsbaum samt Legende speichern. Beide Formate übernehmen die markierten Kanten mit ihren Operationsfarben in den Zuständen, in denen sie existieren. **Rückgängig** stellt die vorherige Ansicht wieder her.

## Kanten eines Übergangs in allen Zuständen verfolgen

Am gewünschten Übergang auf **Kanten** oder **Kantenattribute** klicken. Die Beschriftung und die freie Balkenfläche wählen alle Änderungen der Zeile aus. Ein farbiges Segment wählt die angezeigte Operationsart. Beispielsweise markiert der gelbe Attributbalken zwischen `start` und `expanded` die Verbindung A–B und beide Endknoten in allen vier Zuständen.

Jede Zustandskarte zeichnet eine ausgewählte Kante nur, wenn diese im jeweiligen Graphzustand existiert. Die Farbe zeigt die Operationsart. Fehlt die Kante, bleiben ihre vorhandenen Endknoten markiert und die Karte weist auf die fehlende Verbindung hin. Unter **Kanten** hebt ein zweiter Klick die Auswahl auf. Unter **Kantenattribute** lässt sie sich im Detailfenster auf einen Attributnamen eingrenzen. Sie endet beim Schließen des Fensters.

## Eigene Historie laden

Im Browser **Eigene Historie (JSON)** wählen und eine lokale Datei öffnen. Als Vorlage dient die [mitgelieferte Beispielhistorie](examples/branched-history.json). Das Objekt `root` beschreibt den Ausgangszustand mit ID, Zeitpunkt, Knoten und Kanten. Jeder Eintrag unter `transitions` verweist mit `parent` auf seinen Vorgänger und listet die Operationen unter `operations` auf. Einträge in `samples` sind Paare aus Zeitpunkt und Wert.

## Lizenz und Herkunft

Die weiterentwickelte Anwendung steht unter der [European Union Public Licence 1.2](LICENSE). Der übernommene Visualisierungscode zur Bachelorarbeit *Visual Exploration of Version Histories of Graphs* trägt den [ursprünglichen MIT-Vermerk](LICENSES/EditHistory-original-MIT.txt). Für die mitgelieferte Bibliothek D3 7.4.4 gilt die [ISC-Lizenz](src/vendor/d3-7.4.4/LICENSE).

This product includes color specifications and designs developed by Cynthia Brewer (http://colorbrewer.org/). [ColorBrewer-Hinweis](LICENSES/ColorBrewer.txt) · [Apache License 2.0](LICENSES/Apache-2.0.txt)

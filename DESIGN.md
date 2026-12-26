# Designsprache: Tinte, Rotstift, Bleistift

In der Schule verrät das Schreibgerät, wer spricht. Daraus folgt jede Farbe und jede Form in Samwise.

| Stimme | Bedeutung | Form |
|---|---|---|
| Rotstift | Noten; im Plan Ausfall und Vertretung | Handschrift nur für Noten; im Plan rote Druckschrift, durchgestrichen = Ausfall |
| Tinte | gehört dir: Ziel, freie Tage, alles Antippbare | Druckschrift, durchgezogene Linie, volle Fläche |
| Bleistift | nur gerechnet oder zurückgelegt, gilt nicht | karierter Grund, gestrichelte Linie, Schraffur |
| Druck | Text des Formulars und exakte Ergebnisse | Druckschrift |
| Textmarker | echte Warnung, sagt immer in Worten, was los ist | gelb hinterlegter Satz |

Rot warnt nie. Grau ist immer Bleistift, Nebentext ist deshalb schwarz und nur kleiner.

## Farben

| Name | Hell (Heft) | Dunkel |
|---|---|---|
| Blatt | `#ffffff` | `#24272c` |
| Druck | `#15181c` | `#f2f3f5` |
| Rotstift | `#c91a28` | `#ff9f94` |
| Tinte | `#1447a0` | `#9fc8ff` |
| Bleistift | `#5c646d` | `#adb3bc` |
| Textmarker | `#ffe45c` | `#ffe27a` (Text darauf immer `#15181c`) |
| Kästchen | `#e0eaf0` | `#363a42` |
| Linie (nur Stundenplan) | `#bccdd8` | `#4b515b` |
| Randlinie | `#e58a90` | `#a9625d` |

## Schrift und Maß

- Familjen Grotesk (400 bis 700) für alles Gedruckte: 36/38, 28 bis 32, 21/27, 18/22, 17/24, 15/20, kleinste Größe 13.
- Sedgwick Ave nur für Noten und Randbemerkungen.
- Einheit 18 px (etwa 5 mm). Auf Kariert ist jede Höhe ein Vielfaches davon. Notentasten sind 3 × 3 Kästchen. Text auf Kariert deckt die Kästchen über die ganze Breite ab.
- Eine Spalte, höchstens 720 px breit, auch am PC. Nichts steht nebeneinander, Rechner öffnen sich als Fenster.
- Ein Unterrichtsblock im Stundenplan ist eine gerahmte, gefüllte Fläche mit sichtbarem Ende. Was leer ist, ist frei.
- Radius 4 px für freie Knöpfe, 0 im Raster. Keine Schatten, keine Verläufe, keine Karten, keine Pillen.
- Gewählter Abschnitt: schwarz auf dickem blauem Balken. Textknopf: blau und unterstrichen. Gesperrter Knopf: gestrichelt in Bleistift, daneben steht, was fehlt.
- Berührflächen mindestens 44 px, Kontrast mindestens WCAG AA, Fokus sichtbar.
- Bewegung: Druck 120 ms; Fenster von unten bis 250 ms; eine neu eingetragene Note schreibt sich einmal. Sonst nichts.

## Regeln für Texte

Jede Seite beginnt mit einem Satz, der die wichtigste Frage beantwortet. Keine Versalien-Labels, keine „A · B · C“-Ketten, keine Pfeile in Knöpfen, keine Symbole vor Überschriften.

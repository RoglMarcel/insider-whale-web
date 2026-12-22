# Audit vom 22.12.2026: Berechnungen und Bewertungen

Datenbasis: Produktionsdatenbank vom 21.12.2026, 21:54 UTC, mit 56.938 archivierten Entscheidungen. Jeder Befund wurde
zuerst an diesen Daten belegt und dann behoben. Die Produktionsdaten selbst wurden nicht verändert.

Alle neu berechneten Scores: [scores.csv](scores.csv) (483 veröffentlichte Signale und drei Ticker mit wiederhergestellten Käufen).

## Behobene Fehler

| # | Fehler | Beleg | Behebung |
|---|---|---|---|
| 1 | **Ein Käufer zählte mehrfach.** Meldeten eine Person und ihre Firma getrennt, galt das als Cluster; derselbe Kauf in zwei Meldungen zählte doppelt. | 1.156 Entscheidungen bei 27 Tickern betroffen, 1.055 Scores ändern sich (1.037 sinken, 18 steigen). NKLR: 3 → 1 Käufer, 51,7 → 34,9 | `src/lib/buyers.ts` führt Käufer je Ticker über Namen und SEC-Nummer zusammen; `tradeDedup.ts` erkennt den doppelt gemeldeten Kauf |
| 2 | **Bekannte Marktkapitalisierung wurde nach 24 Stunden verworfen.** Der Score wechselte dadurch die Größenskala. | 1.115 Sprünge ab 10 Punkten innerhalb von 36 Stunden ohne neue Meldung (COPR 65,6 → 14,3 → 61,9). Mit der letzten bekannten Marktkapitalisierung bleiben 259 | Der letzte bekannte Wert gilt, bis ein neuer vorliegt; ein fehlgeschlagener Abruf überschreibt nichts |
| 3 | **SEC-Daten mit Zeitzone galten als ungültig** (`2026-12-16-05:00`) und verdrängten zugleich die gültige OpenInsider-Kopie. | 36 Zeilen bei COSM, TRAD, CELZ, VNRX, SCWO. COSM fehlte mit 571.001 $ ganz | Der Parser entfernt die Zeitzone; gespeicherte Zeilen werden beim Start einmal korrigiert |
| 4 | **Fair Value mit falscher Aktienzahl** bei ADRs und Aktiengattungen. | 104 Werte weichen bei Kurs × Aktien um mehr als 20 % von der Marktkapitalisierung ab. TSM: 53,30 $ bei 472,78 $ Kurs | Modelle, die die Aktienzahl brauchen, werden dann zurückgehalten |
| 5 | **Branchenvergleich fiel aus.** Wiederholte Warnungen blähten den Katalog auf 254,5 MB auf; die Leser brechen bei 100 MB ab. | Im letzten Lauf hatte keines von 182 bewerteten Signalen Vergleichswerte, in der Nachrechnung sind es 144 von 483 | Warnungen werden nicht mehr wiederholt; die Leser laden `peer-universe.json.gz` (0,4 MB) |
| 6 | **Bewertungen veralteten.** Aktien ohne Daten blieben immer vorn in der Warteschlange, und der Lauf las einen Katalog vom 4. Oktober. | 81 % der nächsten 2.700 Abrufe wären wieder solche Aktien gewesen; 3.657 brauchbare Werte waren älter als 31 Tage | Sortierung nach letztem Abrufversuch; der Cache wird vor dem Scrape geladen |
| 7 | **Desktop rechnete mit einem alten Stand.** Neun Web-Korrekturen vom 1. bis 17. November fehlten. | 2.519 Entscheidungen weichen ab, bis zu 36 Punkte, 27 über die Depotschwelle 70 | `electron/` ist in beiden Repositories wieder identisch |

`analysis-summary.json` enthält jetzt nur noch Aktien mit Alert (1,3 statt 160 MB). Der Browser bricht diesen Abruf nach 8 Sekunden ab.

## Wirkung auf die aktuellen Signale

Von den 399 Signalen des letzten Laufs ändern sich 117, die meisten um höchstens 1,5 Punkte durch den Branchenvergleich.
Kein Signal überschreitet oder unterschreitet dadurch 70 oder 80.

| Ticker | Vorher | Nachher | Grund |
|---|---:|---:|---|
| NKLR | 51,7 | **34,9** | Drei Meldende, ein Käufer; Kauf doppelt gezählt. WATCH → LOW |
| FLNT | 40,8 | 31,4 | Gruppe und Mitglied meldeten denselben Kauf |
| BGDE | 39,1 | 29,8 | Zwei Meldende, ein Käufer |
| GAIIX | 28,8 | 35,0 | Zwei Meldende, ein Käufer: Die ganze Kaufsumme zählt für ihn |
| LAB | 30,1 | 24,4 | Drei Meldende, zwei Käufer |
| CTEV | 17,6 | 12,5 | 4,1 Mio. $ doppelt gezählt |
| BH | 47,4 | 46,2 | Biglari und Lion Fund sind ein Käufer |
| COSM | fehlte | 49,1 | Kauf wiederhergestellt |

In `scores.csv` sind 84 Signale vom 17. bis 19.12. enthalten. Dort liegt `score_old_code` unter `published_score`, weil die
Käufe seitdem gealtert sind; das ist so vorgesehen und kein Fehler. Für COSM zeigt `score_old_code` den letzten archivierten Stand.

## Geprüft und ohne Fehler

- Scoreformel: alle 56.938 archivierten Entscheidungen lassen sich exakt nachrechnen.
- Depot: 41 Positionen, 78 Tageswerte, Einstandskurse und SPY-Vergleich stimmen.
- 145.010 Ergebnis-Labels stimmen.

## Offen

- **BORR (64,3, höchster Score) beruht fast ganz auf vier Käufen zu etwa 1,66 $, während die Aktie bei 4,28–4,65 $ schloss.**
  Ohne sie wären es 7,4. Das spricht gegen gewöhnliche Käufe am Markt, die Fußnoten der Meldungen konnten aber nicht gelesen
  werden (SEC-Abruf abgelehnt). Es wurde keine Regel geändert.
- ZVIA, SIF und PED: Mehrere Meldende wirken wie eine Gruppe, haben aber keine gemeinsame SEC-Nummer und bleiben getrennt.
- Meldet dieselbe Person zweimal gleich große Käufe (SSII, MXF, RVP), bleiben beide stehen: Es kann ein zweiter Kauf sein.
- Im letzten Lauf wurden 347 von 532 EDGAR-Meldungen aus Zeitgründen verschoben.
- Eine Wachstumsannahme von 25 % ergibt bei einzelnen Aktien sehr hohe Fair Values (z. B. JD). Das ist Methodik, kein Rechenfehler.
- Kein Live-Abruf bei stockanalysis.com und Yahoo geprüft; beide sind in der Prüfumgebung gesperrt.

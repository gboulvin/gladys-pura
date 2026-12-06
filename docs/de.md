# Pura

Pura-Duftdiffusoren: Intensität, Nachtlicht und Füllstand steuern

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Pura** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Pura-Diffusoren haben keine lokale API: Gladys erreicht sie über die **Pura-Cloud**, mit dem Konto der Pura-App.

1. Öffnen Sie den Tab **Konfiguration** und geben Sie **E-Mail** und **Passwort** Ihres Pura-Kontos ein. Sie bleiben in Gladys und werden nur an Pura gesendet.
2. Optional: **Schwelle für niedrigen Füllstand (%)**, bei der der Auslöser _Füllstand niedrig_ startet (Standard 15).
3. Speichern: Der Status zeigt, ob Pura die Anmeldung akzeptiert hat. Öffnen Sie dann den Tab **Erkennung** und fügen Sie Ihre Diffusoren hinzu.

## Nutzung

Jeder Diffusor (Home, Plus, Mini, Luxe) wird zu einem Gerät mit:

- **Diffusion**: An startet das erste eingesetzte Flakon, Aus stoppt alles;
- **Intensität** (0 bis 10): 0 stoppt, 1 bis 10 stellt das laufende Flakon ein;
- **Nachtlicht** und dessen **Helligkeit** (Modelle mit Nachtlicht);
- **Füllstand** jedes eingesetzten Flakons in %.

Die Werte werden jede Minute aktualisiert. Pura-Car-Diffusoren arbeiten nur über Bluetooth und werden nicht unterstützt.

## Szenen und Dashboards

- **Auslöser** _Füllstand niedrig_: startet einmal, wenn ein Flakon die Schwelle erreicht. Filter nach Diffusor; Variablen: Name, Fach, Duft, Rest in %.
- **Aktionen** _Diffusionsintensität einstellen_ (0 = aus, 1 bis 10), _Diffusor stoppen_ und _Nachtlicht steuern_ (an/aus, optionale Helligkeit 1 bis 10). Jede liefert `success`: false, wenn Flakon oder Nachtlicht fehlen.
- **Widget** _Pura-Diffusoren_: Zustand jedes Diffusors, Live-Kacheln für Intensität und Füllstand und eine Taste **Alles stoppen**.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-pura/issues).

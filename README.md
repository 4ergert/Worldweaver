# Worldweaver

Ein früher Angular-Prototyp für ein gemeinsames Online-Rollenspiel.

## Starten

Node.js und npm werden benötigt. Mit Node.js 24.14 wurde das Projekt getestet.

```powershell
npm install
npm start
```

Anschließend `http://localhost:4200` im Browser öffnen. Über die Navigation lassen sich die Tablet-Karte, die DM-Ansicht und die Charakteransicht auch in mehreren Browserfenstern betrachten.

## ALL-INKL Webhosting

1. `npm run build` ausführen.
2. Den Inhalt von `dist/worldweaver/browser` per (S)FTP in das Zielverzeichnis der Domain oder Subdomain hochladen. Auch die versteckte Datei `.htaccess` muss mit hochgeladen werden; sie leitet Angular-Routen wie `/charakter` auf die App weiter.
3. Für die Domain im ALL-INKL KAS SSL aktivieren und die App über HTTPS aufrufen.
4. In Supabase unter **Authentication → URL Configuration** `https://worldweaver.julian-hergert.de` als **Site URL** setzen und `https://worldweaver.julian-hergert.de/konto` als erlaubte Redirect-URL hinzufügen. Lokale URLs können für Entwicklungstests zusätzlich erlaubt bleiben.
5. Nach dem Upload die Direktaufrufe `/charakter`, `/konto` und `/spielleitung` prüfen. Sie müssen die App statt einer Server-404 anzeigen; dafür muss `.htaccess` im Webroot liegen und Apache-Rewrite greifen.

## Stand

Eine Gruppe entspricht einem Spielraum und besitzt eine eigene Welt. Der DM kann mehrere benannte Gruppen erstellen und Spieler können mehreren Gruppen beitreten und zwischen ihnen wechseln. Der DM bearbeitet den Weltnamen und die Beschreibung; Gruppenmitglieder sehen sie auf der Weltkarte. Die Taverne ist der gemeinsame Startort. In der Echtzeit-Teilnehmerliste kann der DM Spieler sehen und entfernen; entfernte Spieler dürfen mit dem Raumcode erneut beitreten. Über **Konto** sind Registrierung, Anmeldung und Passwort-Wiederherstellung mit E-Mail möglich. Dafür müssen die folgenden Supabase-Schritte einmalig eingerichtet werden. Optional kann die Spielleitung KI-Vorschläge für Szenen und NSCs anfordern. Charaktere unterstützen Name, Volk, Klasse, Lebenspunkte und Attribute; weitere Charakterwerte sind noch nicht implementiert. Die übrigen Ansichten bieten noch keinen vollständigen Zugriffsschutz und dürfen nicht für geheime Spieldaten verwendet werden.

Der Supabase-Client ist für das Worldweaver-Projekt eingerichtet. Beim Laden prüft die App die Erreichbarkeit der Supabase Auth API. Das bestätigt noch nicht, dass Datenbankzugriffe, Anmeldung oder Realtime eingerichtet sind.

Die Projekt-URL und der Publishable Key stehen in `src/app/core/auth/supabase.config.ts` und sind im Browser sichtbar. Dort dürfen niemals Secret Keys, `service_role`-Schlüssel oder Datenbankpasswörter stehen. Berechtigungen müssen serverseitig durchgesetzt werden, insbesondere mit Row Level Security; der Raumcode allein darf keine DM-Rechte vergeben.

## Spielräume einrichten

1. Im Supabase-Dashboard unter **Authentication → Sign In / Providers** anonyme Anmeldungen aktivieren.
2. Im **SQL Editor** den Inhalt von `supabase/migrations/20261209000000_game_rooms.sql` einmalig ausführen.
3. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209010000_room_participants.sql` einmalig ausführen. Er erlaubt dem DM den lesenden Zugriff auf seine Teilnehmer und aktiviert Realtime für die Teilnehmertabelle.
4. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209020000_remove_participants.sql` einmalig ausführen. Er ergänzt das Entfernen und die Benachrichtigung der Spieler.
5. Im **SQL Editor** `supabase/migrations/20261209030000_room_presence.sql` und anschließend `supabase/migrations/20261209040000_allow_players_to_read_presence.sql` einmalig ausführen. Sie erlauben der Spielleitung und aktiven Spielern das Lesen sowie aktiven Spielern das Melden der Anwesenheit über private Realtime-Kanäle.
6. Im **SQL Editor** `supabase/migrations/20261209050000_multiple_groups.sql` einmalig ausführen. Bestehende Räume bleiben erhalten und erhalten zunächst einen Namen aus „Spielraum“ und ihrem Code.
7. Im **SQL Editor** `supabase/migrations/20261209060000_group_worlds.sql` einmalig ausführen. Die Migration erstellt eine eigene Welt je Gruppe und ergänzt die Taverne als Startort.
8. Im **SQL Editor** `supabase/migrations/20261209070000_sync_default_world_name.sql` einmalig ausführen. Die Migration synchronisiert den Standard-Weltnamen mit dem Gruppennamen.
9. Im **SQL Editor** `supabase/migrations/20261210000000_campaign_start.sql` einmalig ausführen. Die Migration ergänzt den gespeicherten Kampagnenort und die DM-Hinweise.
10. Im **SQL Editor** anschließend `supabase/migrations/20261210010000_forest_encounter_and_owl_riddle.sql` einmalig ausführen. Die Migration ergänzt den Waldkampf und das Eulenrätsel als nächste Szenen.
11. Im **SQL Editor** auch `supabase/migrations/20261210020000_baba_yaga_finale.sql` einmalig ausführen. Die Migration ergänzt den Weg zu Baba Jaga und den Kampagnenabschluss in der Taverne.
12. Im **SQL Editor** anschließend `supabase/migrations/20261210030000_map_tokens.sql` einmalig ausführen. Sie ergänzt Figurenpositionen, Berechtigungen und Realtime.
13. Im **SQL Editor** anschließend `supabase/migrations/20261210040000_forest_scene_maps.sql` einmalig ausführen. Sie ergänzt Figurenpositionen für Waldrand, Waldkampf und Steinbrücke.
14. Im **SQL Editor** anschließend `supabase/migrations/20261210050000_campaign_waypoints.sql` einmalig ausführen. Sie ergänzt Weggabelung und Glühpilze und setzt Gruppen an der alten Hüttenlichtung auf die Steinbrücke zurück.
15. Im **SQL Editor** anschließend `supabase/migrations/20261210060000_shared_map_view.sql` einmalig ausführen. Sie ergänzt die gemeinsame, von der Spielleitung gesteuerte Ansicht.
16. Im **SQL Editor** anschließend `supabase/migrations/20261210070000_backfill_forest_map_tokens.sql` einmalig ausführen. Sie ergänzt fehlende Figuren für Waldrand, Waldkampf und Steinbrücke, ohne vorhandene Positionen zu verändern.
17. Im **SQL Editor** anschließend `supabase/migrations/20261210080000_forest_fog.sql` einmalig ausführen. Sie speichert die aufgedeckten Bereiche je Gruppe und erlaubt nur der Spielleitung, sie freizugeben.
18. Im **SQL Editor** anschließend `supabase/migrations/20261210090000_cover_forest_waypoints.sql` einmalig ausführen. Sie erlaubt der Spielleitung, Orte wieder zuzudecken.
19. Im **SQL Editor** anschließend `supabase/migrations/20261210100000_tavern_npcs.sql` einmalig ausführen. Sie ergänzt Mara und den Förster als NSC für bestehende und neue Gruppen.
20. Im **SQL Editor** anschließend `supabase/migrations/20261210110000_forest_encounter_npcs.sql` einmalig ausführen. Sie ergänzt drei Schattenwesen für bestehende und neue Gruppen.
21. Im **SQL Editor** anschließend `supabase/migrations/20261210120000_hide_initial_shadows.sql` einmalig ausführen. Sie blendet die drei Schattenwesen in bestehenden Gruppen einmalig aus; für neue Gruppen sind sie anfangs verborgen.
22. Im **SQL Editor** anschließend `supabase/migrations/20261210130000_forest_fork_paths.sql` einmalig ausführen. Sie ergänzt die gemeinsame Wegauswahl und einzeln freigebbare Hinweise für die Weggabelung.
23. Im **SQL Editor** anschließend `supabase/migrations/20261210140000_owl_bridge_riddle.sql` einmalig ausführen. Sie ergänzt den gruppenbezogenen Zustand des Eulenrätsels und der Steinbrücke.
24. Im **SQL Editor** anschließend `supabase/migrations/20261210150000_hut_npcs.sql` einmalig ausführen. Sie ergänzt Baba Jaga und Leni als zunächst verborgene Figuren in bestehenden und neuen Gruppen.
25. Im **SQL Editor** anschließend `supabase/migrations/20261210160000_glow_mushrooms.sql` einmalig ausführen. Sie ergänzt die drei Glühpilze und das zunächst sichtbare Schattenwesen für bestehende und neue Gruppen.
26. Im **SQL Editor** anschließend `supabase/migrations/20261210170000_campaign_finale.sql` einmalig ausführen. Sie ergänzt Leni und Baba Jaga für die Taverne sowie die Freigabe des Abschlusstextes.
27. Im **SQL Editor** anschließend `supabase/migrations/20261210180000_group_characters.sql` einmalig ausführen. Sie ergänzt die Charakterdaten und geschützte Zugriffe.
28. Im **SQL Editor** anschließend `supabase/migrations/20261210190000_character_stats.sql` einmalig ausführen. Sie ergänzt optionale Lebenspunkte und Attribute ohne bestehende Charaktere zu verändern.
29. Im **SQL Editor** anschließend `supabase/migrations/20261210200000_character_inventory.sql` einmalig ausführen. Sie ergänzt Inventare und legt bereits eingesammelte Glühpilze in allen bestehenden Gruppen einmalig zurück, damit sie neu einem Charakter zugeordnet werden können.
30. Im **SQL Editor** anschließend `supabase/migrations/20261211000000_character_notes.sql` einmalig ausführen. Sie ergänzt private Charakternotizen.
31. Im **SQL Editor** anschließend `supabase/migrations/20261211010000_shared_dice_rolls.sql` einmalig ausführen. Sie ergänzt den gemeinsamen Würfelstatus.
32. Im **SQL Editor** anschließend `supabase/migrations/20261211020000_quest_journal.sql` einmalig ausführen. Sie ergänzt das gemeinsame Questtagebuch.
33. Die App starten. In der Spielleitung eine Gruppe erstellen und in einem separaten Browserprofil unter Charakter mit dem Code und einem Anzeigenamen beitreten. Tabs im selben Profil teilen sich eine Sitzung. Neue Beitritte erscheinen in der Teilnehmerliste des DMs.

Für einen Test auf einem Notebook kann der DM im normalen Browserfenster bleiben und der Spieler die App in einem privaten Fenster öffnen. Weitere Spieler benötigen jeweils ein eigenes Browserprofil oder einen anderen Browser; private Fenster desselben Browsers teilen sich üblicherweise ebenfalls eine Sitzung. Die DM-Sitzung nicht durch Löschen der Browserdaten entfernen, da sonst der Zugang zum Raum verloren geht.

Die Liste zeigt den Online-Status beigetretener Spieler, solange deren Charakteransicht verbunden ist; auch ein Tab im Hintergrund zählt. Nach einem Verbindungsabbruch kann der Status verzögert wechseln. Ist die eigene Presence-Verbindung der Spielleitung unterbrochen, wird der Status als unbekannt angezeigt. Der Status ist eine clientseitige Anzeige und kein Identitäts- oder Berechtigungsnachweis. Realtime merkt sich Kanalberechtigungen während einer bestehenden Verbindung; ein entfernter Spieler beendet seine Presence-Verbindung in der App, serverseitig greift die Entziehung spätestens bei der nächsten Autorisierung. Beim Entfernen wird der Anzeigename gelöscht; ein inaktiver Mitgliedschaftsdatensatz mit Benutzer- und Raum-ID bleibt für die Echtzeit-Benachrichtigung erhalten. Das selbstständige Verlassen von Räumen ist noch nicht implementiert.

Anonyme Sitzungen sind an den Browser gebunden. Werden Browserdaten gelöscht oder das Gerät gewechselt, geht der Zugang verloren; insbesondere kann der DM seinen Raum dann nicht wiederherstellen. Vor einem öffentlichen Einsatz müssen anonyme Anmeldungen und Raumbeitritte gegen Missbrauch abgesichert werden, etwa mit CAPTCHA und geeigneten Limits.

Die gewählte Gruppe wird pro Rolle im aktuellen Browser-Tab gemerkt. Die Gruppenmitgliedschaft selbst liegt in Supabase; mit einem verknüpften Konto ist sie auch nach der Anmeldung auf einem anderen Gerät verfügbar. Bei Gast-Sitzungen bleibt der Zugang an das Browserprofil gebunden.

Jeder Spieler kann pro Gruppe unter **Charakter** einen Charakter mit Namen, Volk und Klasse anlegen und bearbeiten. Aktuelle und maximale Lebenspunkte sowie die sechs Attribute können optional als ganze Zahlen eingetragen werden. Attribute und aktuelle Lebenspunkte liegen zwischen 0 und 100, maximale Lebenspunkte zwischen 1 und 100. Sind beide Lebenspunktewerte gesetzt, dürfen die aktuellen das Maximum nicht überschreiten; es werden keine Werte automatisch berechnet. Die Angaben sind nur für den Spieler selbst und die Spielleitung dieser Gruppe abrufbar; die Spielleitung sieht sie unter **Charaktere der Gruppe** und kann die Liste manuell aktualisieren. Anzeigenamen und Kartenfiguren bleiben unverändert. Wird ein Spieler entfernt, ist sein Charakter nicht mehr abrufbar; bei einem erneuten Beitritt mit derselben Sitzung wird er wieder verfügbar. Bereits angezeigte Angaben lassen sich nicht zurückrufen.

Das Inventar gehört zum Charakter der jeweiligen Gruppe. Spieler können Gegenstände mit Namen und einer Anzahl von 1 bis 9999 hinzufügen, bearbeiten und entfernen; nur sie selbst und die Spielleitung können sie lesen. Änderungen werden im Charakterinventar über Realtime aktualisiert; bei Verbindungsproblemen kann erneut verbunden werden. Die Spielleitung aktualisiert ihre Charakterliste manuell.

Die Notizen im Charakterbogen sind pro Gruppencharakter gespeichert und nur für den jeweiligen Spieler abrufbar, nicht für die Spielleitung oder andere Gruppenmitglieder. Sie dürfen bis zu 5000 Zeichen enthalten. Änderungen in anderen Tabs werden nicht automatisch angezeigt; bei einem Speicherkonflikt bleibt der eigene Entwurf erhalten und die gespeicherte Fassung kann ausdrücklich neu geladen werden. Nach einem Gruppenwechsel oder Schließen der Seite bleiben nur bereits gespeicherte Notizen erhalten.

Aktive Spieler können unter **Charakter → Würfel** jeweils einen W4, W6, W8, W10, W12, W20 oder W100 für die gewählte Gruppe werfen. Der Server ermittelt das Ergebnis. Der letzte Wurf wird mit dem Anzeigenamen pro Gruppe gespeichert und über Realtime im Charakterbereich, auf der gemeinsamen Karte und in der Spielleitung angezeigt; ältere Würfe werden ersetzt. Entfernt die Spielleitung den Spieler, dessen Wurf zuletzt angezeigt wird, wird auch dieser Wurf entfernt. Eine unterbrochene Echtzeitverbindung wird angezeigt und kann erneut verbunden werden.

Das **Questtagebuch** ist in der Spielleitung und im Charakterbereich für die gewählte Gruppe sichtbar; es erfordert keinen angelegten Charakter. Die Spielleitung kann eigene Quests mit Titel, Beschreibung und Status hinzufügen, bearbeiten und nach Bestätigung löschen. Eigene Quests sind sofort für alle aktiven Gruppenmitglieder sichtbar. Änderungen werden über Realtime übertragen; bei Verbindungsproblemen kann erneut verbunden werden. Gleichzeitige Bearbeitungen derselben Quest überschreiben sich in der Reihenfolge des Speicherns.

Die Kampagnenquest „Finde Leni“ erscheint von Anfang an und gilt als abgeschlossen, wenn die Spielleitung Leni in der Hütte sichtbar macht. Dann erscheinen auch die Aufgaben, drei Glühpilze zu sammeln und Leni heimzubringen. Der Pilzstatus folgt den drei eingesammelten Pilzen, die Heimkehr dem freigegebenen Abschlusstext in der Abschlussszene. Diese automatischen Quests lassen sich nicht manuell bearbeiten und ihr Fortschritt folgt dem aktuellen Spielzustand: Zurückgenommene Freigaben, zurückgelegte Pilze oder ein Szenenwechsel können ihn wieder ändern. Für bestehende Gruppen wird der aktuelle Zustand verwendet; frühere, nicht mehr sichtbare Ereignisse werden nicht nachträglich rekonstruiert.

Die Spielleitung bearbeitet Namen und Beschreibung der gewählten Gruppenwelt unter **Spielleitung**. Auf **Weltkarte** wählen DM und Mitglieder eine ihrer Gruppen aus; Änderungen erscheinen dort über Realtime. Bei einer unterbrochenen Echtzeitverbindung kann man erneut verbinden. Die 2,5D-Karten sind statische Prototypkarten; die Waldübersicht zeigt den gespeicherten Gruppenort mit einem Marker. Am Waldrand, beim Waldkampf, an der Steinbrücke und in Baba Jagas Hütte kann zwischen der Waldübersicht und der jeweiligen Szenenkarte gewechselt werden. Nur der DM darf die Weltdaten bearbeiten; lesender Zugriff ist auf den DM und aktive Gruppenmitglieder begrenzt. Bereits angezeigte Daten können auf einem Gerät nicht nachträglich zuverlässig zurückgerufen werden.

Die Kampagne **Das Licht im Düsterwald** beginnt für jede neue Gruppe in der Taverne. Die Spielleitung führt die Gruppe über Waldrand, Schatten, Weggabelung und Steinbrücke zu Baba Jaga, den Glühpilzen und zurück in die Taverne; eine Szene zurückzugehen ist möglich. Der Fortschritt wird pro Gruppe gespeichert und auf der Düsterwaldkarte mit einem Ortsmarker gezeigt. Die Hinweise werden nur dem DM über eine serverseitig geschützte Funktion bereitgestellt. Weltbeschreibung und aktueller Ort dagegen sind für aktive Gruppenmitglieder sichtbar.

Unter **Spielleitung → Gemeinsame Ansicht** wählt die Spielleitung für ihre Gruppe Waldübersicht oder aktuellen Ort. Die Auswahl wird gespeichert und über Realtime an verbundene Weltkarten übertragen. Auf der Weltkarte kann jedes Gerät vorübergehend lokal zwischen beiden Ansichten wechseln; die nächste Auswahl der Spielleitung oder ein Szenenwechsel stellt wieder die gemeinsame Ansicht her. Eine unterbrochene Echtzeitverbindung wird angezeigt; nach dem Verbinden wird der gespeicherte Stand erneut geladen.

Unter **Spielleitung → Waldnebel** sieht die Spielleitung die vollständige Waldkarte und kann die sieben Wegpunktbereiche einzeln aufdecken und wieder zudecken. Anfangs ist die Taverne aufgedeckt; die übrigen Orte liegen im Nebel, während der Rest der Karte sichtbar bleibt. Das gilt auch für bestehende Gruppen. Der Nebelstand bleibt pro Gruppe gespeichert und wird auf der gemeinsamen Waldübersicht über Realtime angezeigt, auch wenn dort die Spielleitung angemeldet ist. Nicht aufgedeckte Wegpunkte und ihre Positionsmarker bleiben dort verborgen. Der Nebel betrifft nur die Waldübersicht, nicht die aktuelle Szenenkarte; Szenenwechsel und Freigabe sind unabhängig. Der Nebel ist eine Darstellungshilfe, kein Zugriffsschutz: Das vollständige Kartenbild ist als statische Datei abrufbar.

An den sieben Kampagnenorten erscheint für jedes aktive Gruppenmitglied eine Figur mit dem Anfangsbuchstaben seines Anzeigenamens. Figuren lassen sich mit Maus oder Finger ziehen oder mit den Pfeiltasten bewegen; Umschalt vergrößert den Schritt. Spieler bewegen nur ihre eigene Figur, die Spielleitung alle. Die Positionen werden je Gruppe und Karte gespeichert und über Realtime geteilt. Die Waldkarte bleibt über die Umschaltung als Übersicht mit dem gemeinsamen Ortsmarker erreichbar. Die Figurenfarben sind automatisch gewählt; Charakterporträts und -namen sind noch nicht angebunden.

Auf der Tavernenkarte erscheinen zusätzlich Mara und der Förster als NSC-Namensmarker. Nur die Spielleitung darf sie bewegen und unter **Spielleitung → Tavernenfiguren** ein- oder ausblenden. Positionen und Sichtbarkeit werden je Gruppe gespeichert und synchronisiert; ausgeblendete NSC sind auf der gemeinsamen Karte auch mit dem Spielleitungskonto nicht sichtbar. Aktive Gruppenmitglieder können verborgene NSC nicht erneut über die Datenbank abfragen; bereits zuvor angezeigte Informationen lassen sich nicht zurückrufen.

Auf der Waldkampfkarte gibt es drei anfangs verborgene Schattenwesen als einzeln nummerierte Marker. Die Spielleitung kann sie unter **Spielleitung → Schattenwesen** einzeln ein- oder ausblenden und sichtbare Schattenwesen bewegen. Auch hier bleiben Positionen und Sichtbarkeit pro Gruppe erhalten und werden über Realtime synchronisiert.

Auf der Szenenkarte der Weggabelung können alle aktiven Gruppenmitglieder einen der drei Wege wählen. Die letzte Wahl gilt für die Gruppe; sie kann geändert werden und löst keinen Ortswechsel aus. Die Spielleitung gibt die zugehörigen Hinweise unter **Spielleitung → Weggabelung · Hinweise** einzeln frei und kann sie wieder verbergen. Auswahl und Hinweise bleiben pro Gruppe gespeichert und werden über Realtime synchronisiert. Die Hinweise sind anfangs verborgen; das statische Kartenbild selbst zeigt allerdings bereits einzelne Motive. Bereits freigegebene Informationen lassen sich nicht zurückrufen.

An der Steinbrücke kann die Spielleitung unter **Spielleitung → Steinbrücke · Eulenrätsel** das Rätsel und den Hinweis einzeln ein- und ausblenden sowie den Weg freigeben oder wieder schließen. Auf der gemeinsamen Szenenkarte zeigt ein Status den freigegebenen Weg; Rätsel und Hinweis erscheinen erst nach Freigabe. Die Lösung bleibt in den privaten Szenennotizen. Der Status ist nur eine Anzeige und sperrt weder Figuren noch den Szenenwechsel. Er wird wie die Freigaben pro Gruppe gespeichert und über Realtime synchronisiert. Bereits angezeigte Informationen lassen sich nicht zurückrufen.

In Baba Jagas Hütte sind Baba Jaga und Leni zunächst verborgene NSC. Die Spielleitung kann sie unter **Spielleitung → Hüttenfiguren** einzeln ein- und ausblenden und sichtbare Figuren auf der Hüttenkarte bewegen. Positionen und Sichtbarkeit werden je Gruppe gespeichert und synchronisiert.

Auf der Glühpilzlichtung sind zwei Pilze und ein Schattenwesen anfangs sichtbar. Der DM kann das Schattenwesen bewegen und ein- oder ausblenden sowie den dritten Pilz unter **Spielleitung → Glühpilze** ein- und ausblenden. Spieler mit einem Charakter in der Gruppe können sichtbare Pilze durch Anklicken einsammeln. Jeder Pilz erscheint automatisch einzeln im Inventar des einsammelnden Charakters; die Spielleitung und Spieler ohne Charakter können keine Pilze einsammeln. Automatische Pilze können entfernt, aber nicht bearbeitet werden; das Entfernen ändert die Karte nicht. Nur der DM kann einen Pilz zurücklegen, wobei ein noch vorhandener automatischer Inventareintrag gelöscht wird. Die Markierungen zeigen eingesammelte Pilze weiterhin an. Der Stand wird pro Gruppe gespeichert und über Realtime synchronisiert. Die Abdeckung des dritten Pilzes auf dem statischen Kartenbild ist nur eine Darstellungshilfe, kein Zugriffsschutz.

Für die Rückkehr zur Taverne gibt es dort zusätzlich Leni und Baba Jaga als zunächst verborgene Figuren. Die Spielleitung kann sie unter **Spielleitung → Tavernenfiguren** einzeln einblenden und bewegen; ihre Positionen und Sichtbarkeit sind unabhängig von denen in der Hütte. In der Abschlussszene schaltet die Spielleitung unter **Kampagnenabschluss** den gemeinsamen Abschlusstext frei oder verbirgt ihn wieder. Der Text ist zunächst verborgen, wird pro Gruppe gespeichert und über Realtime sowohl auf der Waldübersicht als auch der Szenenkarte angezeigt. Bereits angezeigte Informationen lassen sich nicht zurückrufen.

## Konten einrichten

1. In Supabase unter **Authentication → Sign In / Providers** E-Mail-Anmeldung und die Bestätigung der E-Mail-Adresse aktivieren. Für die Verknüpfung von Gast-Sitzungen zusätzlich **Manual Linking** aktivieren.
2. Unter **Authentication → URL Configuration** die Site URL und erlaubte Redirect-URLs passend zur App setzen, z. B. `http://localhost:4200/konto` für lokale Tests. Die tatsächlich verwendete Adresse und der Port müssen freigegeben sein.
3. Für E-Mails an beliebige Nutzer einen eigenen SMTP-Dienst konfigurieren. Der Supabase-Standardversand ist auf Projektteam-Adressen beschränkt und stark limitiert.
4. Unter **Konto** registrieren oder anmelden. Eine Gast-Sitzung wird über **Konto erstellen** mit einer neuen E-Mail-Adresse verknüpft: erst die E-Mail bestätigen, danach das Passwort festlegen. Der Benutzer und seine Räume behalten dabei ihre IDs. Die E-Mail muss auf einer erlaubten App-Adresse geöffnet werden.

Ein Gast mit einem aktiven Raum kann nicht zu einem bestehenden Konto wechseln, da eine sichere Zusammenführung noch nicht implementiert ist. Die Sperre gilt auch für Bestätigungs- und Wiederherstellungslinks anderer Konten; den Link nach einem blockierten Versuch erneut anfordern. Für die Anmeldung bei einem bestehenden Konto kann ein anderes Browserprofil verwendet werden. Bereits verlorene Gast-Sitzungen lassen sich dadurch nicht wiederherstellen.

Neue Komponenten verwenden getrennte Dateien für TypeScript, HTML und SCSS.

## KI-Co-Spielleitung mit GitHub Copilot (lokaler Prototyp)

1. Die Spielräume und Konten wie oben beschrieben einrichten. Im Supabase SQL Editor erst `supabase/migrations/20261209080000_ai_request_limit.sql` und dann `supabase/migrations/20261209090000_copilot_request_limit.sql` jeweils einmalig ausführen.
2. Node.js 24 und die GitHub CLI installieren. Mit `gh auth login` an dem GitHub-Konto mit Copilot-Abo anmelden; `gh auth status` zeigt den Anmeldestatus.
3. Mit `npm install` die Abhängigkeiten installieren. In einem Terminal `npm run ai:local` starten. Der Dienst ist nur auf `127.0.0.1:4380` erreichbar und zeigt einen neuen lokalen Zugangsschlüssel an. Diesen nicht weitergeben; er wird bei jedem Start erneuert.
4. In einem zweiten Terminal `npm start` ausführen und die App über `http://localhost:4200` öffnen. Mit einem bestätigten Konto anmelden und unter **Spielleitung** eine eigene Gruppe auswählen.
5. Unter **KI-Co-Spielleitung** den lokalen Zugangsschlüssel und eine Idee für eine Szene oder einen NSC eingeben. Den Vorschlag prüfen und gegebenenfalls bearbeiten. **In Weltbeschreibung übernehmen** fügt ihn nur in das Formular ein; erst **Welt speichern** macht ihn dauerhaft und für Gruppenmitglieder sichtbar.

Der lokale Dienst bestätigt zuerst, dass er den Zugangsschlüssel kennt, bevor die App ihre Supabase-Sitzung an ihn sendet. Der Dienst prüft die Sitzung und die DM-Berechtigung über Supabase und reserviert vor jedem Modellaufruf einen Platz im projektweiten Limit von **100 Anfragen pro UTC-Tag**. Auch fehlgeschlagene oder abgebrochene Modellanfragen zählen; ein neues Limit beginnt um 00:00 UTC. Das Limit ist keine garantierte Kostenobergrenze. Je nach Copilot-Tarif und Modell gelten Nutzungslimits oder zusätzliche Kosten.

Nur die ausdrücklich eingegebene Idee und die gewählte Vorschlagsart werden an GitHub Copilot gesendet, nicht automatisch die Weltbeschreibung. Der Copilot-Dienst erhält keine Werkzeuge für Datei- oder Shellzugriff. Keine persönlichen, vertraulichen oder geheimen Informationen eingeben. Vorschläge sind nicht verlässlich und müssen vor der Übernahme geprüft werden. Der lokale Dienst ist ein persönlicher Prototyp und nicht für den öffentlichen Betrieb oder andere Nutzer geeignet.

Die frühere OpenAI Edge Function wird von der App nicht mehr verwendet, aber ein bereits veröffentlichtes Deployment und dessen Secret bleiben in Supabase bestehen, bis sie dort ausdrücklich gelöscht werden. Falls sie aktiv bleibt, kann sie weiterhin Anfragen bearbeiten und dasselbe Tageslimit verbrauchen; bei eingerichteter OpenAI-Abrechnung können Kosten entstehen.

```powershell
npm run build
npm test -- --watch=false
```

# Worldweaver

Ein früher Angular-Prototyp für ein gemeinsames Online-Rollenspiel.

## Starten

Node.js und npm werden benötigt. Mit Node.js 24.14 wurde das Projekt getestet.

```powershell
npm install
npm start
```

Anschließend `http://localhost:4200` im Browser öffnen. Über die Navigation lassen sich die Tablet-Karte, die DM-Ansicht und die Charakteransicht auch in mehreren Browserfenstern betrachten.

## Stand

Der DM kann einen Spielraum erstellen und beigetretene Spieler in einer Echtzeit-Teilnehmerliste sehen und entfernen. Entfernte Spieler dürfen mit dem Raumcode erneut beitreten. Dafür müssen die folgenden Supabase-Schritte einmalig eingerichtet werden. Charakterbearbeitung, Karten-Synchronisation und KI sind noch nicht implementiert. Die Ansichten bieten derzeit keinen Zugriffsschutz und dürfen nicht für geheime Spieldaten verwendet werden.

Der Supabase-Client ist für das Worldweaver-Projekt eingerichtet. Beim Laden prüft die App die Erreichbarkeit der Supabase Auth API. Das bestätigt noch nicht, dass Datenbankzugriffe, Anmeldung oder Realtime eingerichtet sind.

Die Projekt-URL und der Publishable Key stehen in `src/app/core/supabase.config.ts` und sind im Browser sichtbar. Dort dürfen niemals Secret Keys, `service_role`-Schlüssel oder Datenbankpasswörter stehen. Berechtigungen müssen serverseitig durchgesetzt werden, insbesondere mit Row Level Security; der Raumcode allein darf keine DM-Rechte vergeben.

## Spielräume einrichten

1. Im Supabase-Dashboard unter **Authentication → Sign In / Providers** anonyme Anmeldungen aktivieren.
2. Im **SQL Editor** den Inhalt von `supabase/migrations/20261209000000_game_rooms.sql` einmalig ausführen.
3. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209010000_room_participants.sql` einmalig ausführen. Er erlaubt dem DM den lesenden Zugriff auf seine Teilnehmer und aktiviert Realtime für die Teilnehmertabelle.
4. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209020000_remove_participants.sql` einmalig ausführen. Er ergänzt das Entfernen und die Benachrichtigung der Spieler.
5. Im **SQL Editor** `supabase/migrations/20261209030000_room_presence.sql` und anschließend `supabase/migrations/20261209040000_allow_players_to_read_presence.sql` einmalig ausführen. Sie erlauben der Spielleitung und aktiven Spielern das Lesen sowie aktiven Spielern das Melden der Anwesenheit über private Realtime-Kanäle.
6. Die App starten. In der Spielleitung einen Raum erstellen und in einem separaten Browserprofil unter Charakter mit dem Code und einem Anzeigenamen beitreten. Tabs im selben Profil teilen sich eine Sitzung. Neue Beitritte erscheinen in der Teilnehmerliste des DMs.

Für einen Test auf einem Notebook kann der DM im normalen Browserfenster bleiben und der Spieler die App in einem privaten Fenster öffnen. Weitere Spieler benötigen jeweils ein eigenes Browserprofil oder einen anderen Browser; private Fenster desselben Browsers teilen sich üblicherweise ebenfalls eine Sitzung. Die DM-Sitzung nicht durch Löschen der Browserdaten entfernen, da sonst der Zugang zum Raum verloren geht.

Die Liste zeigt den Online-Status beigetretener Spieler, solange deren Charakteransicht verbunden ist; auch ein Tab im Hintergrund zählt. Nach einem Verbindungsabbruch kann der Status verzögert wechseln. Ist die eigene Presence-Verbindung der Spielleitung unterbrochen, wird der Status als unbekannt angezeigt. Der Status ist eine clientseitige Anzeige und kein Identitäts- oder Berechtigungsnachweis. Realtime merkt sich Kanalberechtigungen während einer bestehenden Verbindung; ein entfernter Spieler beendet seine Presence-Verbindung in der App, serverseitig greift die Entziehung spätestens bei der nächsten Autorisierung. Beim Entfernen wird der Anzeigename gelöscht; ein inaktiver Mitgliedschaftsdatensatz mit Benutzer- und Raum-ID bleibt für die Echtzeit-Benachrichtigung erhalten. Das selbstständige Verlassen von Räumen ist noch nicht implementiert.

Anonyme Sitzungen sind an den Browser gebunden. Werden Browserdaten gelöscht oder das Gerät gewechselt, geht der Zugang verloren; insbesondere kann der DM seinen Raum dann nicht wiederherstellen. Vor einem öffentlichen Einsatz müssen anonyme Anmeldungen und Raumbeitritte gegen Missbrauch abgesichert werden, etwa mit CAPTCHA und geeigneten Limits.

Neue Komponenten verwenden getrennte Dateien für TypeScript, HTML und SCSS.

```powershell
npm run build
npm test -- --watch=false
```

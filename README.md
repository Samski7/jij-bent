# Jij Bent

Spelletjes voor twee, om de beurt, elk op je eigen gsm: Regenwormen, Zeeslag, Yahtzee, Scrabble, Woordraadsel en Mastermind. Er mogen uren of dagen tussen twee beurten zitten.

- `index.html`, `sw.js`: de app (GitHub Pages, een push naar `main` staat meteen live)
- `server/index.ts`: Supabase Edge Function `jij-bent` met de spelregels, de dobbelstenen en de pushmeldingen. De app stuurt de openbare sleutel van Supabase mee, en na de toegangscode ook een eigen geheime sleutel. Een wijziging moet je apart uitrollen.
- `woorden/`: Nederlandse woordenlijst van [OpenTaal](https://github.com/OpenTaal/opentaal-wordlist) (BSD of CC BY 3.0, zie `woorden/LICENSE.txt`), ingekort en per beginletter gesplitst met `test/woorden.mjs`. De server haalt ze op van de site.
- `server/supabase.sql`: de tabel, één keer uitvoeren

Testen: `node test/test.mjs`. Lokaal proberen: `node test/dev.mjs`, dan http://localhost:8772 met code 1234.

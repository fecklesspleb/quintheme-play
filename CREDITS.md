# Credits and data sources

## Valid-guess word list
- **ENABLE** (Enhanced North American Benchmark Lexicon), compiled by Alan Beale and M. Leo Cooper. Released into the **public domain** by its authors; credit is a courtesy, not a license condition. Only its 5-letter words (8,514 after the filter below) are used for checking guesses.
- File used: `enable1.txt`, a public-domain copy of the original list.
- Public-domain status: stated in the ENABLE readme (`README-enable2k.txt`) by the authors.
- A blocklist of 110 five-letter words (crude words, profanity, slurs, sexual-anatomy, extremist and drug terms) is removed from the guess list when the data file is generated. It combines words flagged by Proof (QA) with words from three public lists and a few hand additions. It is not exhaustive.
- Blocklist sources: **LDNOOBW, "List of Dirty, Naughty, Obscene and Otherwise Bad Words"** (https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), licence CC BY 4.0; **better-profanity** word list (https://github.com/snguyenthanh/better_profanity), MIT; **chucknorris-io/swear-words** (https://github.com/chucknorris-io/swear-words), CC BY 4.0. Only individual words were used as a filter; no list file is shipped. Changes: reduced to 5-letter words and reviewed by hand (ambiguous or harmless words kept).

## Daily answer lists
- The themed answer words (13 themes, 474 words) were written by hand for this project and are original selections. Every answer was checked to be a valid ENABLE word. No third-party puzzle's answer list, schedule or ordering was copied or consulted.
- The daily order is a seeded shuffle (mulberry32, seed 20261201), generated once and stored in `js/data.js`.

## Design, code and art
- All code, CSS, icons and the social image (`og.png`) were written for this project and are MIT-licensed (see LICENSE).
- Fonts: system fonts only, nothing is downloaded.
- The coloured squares in the share-text result grid are Unicode characters rendered by the viewer's own system. The game interface uses no emoji as icons.

## Names
- "Quintheme" is a made-up name. This project is not affiliated with, endorsed by, or derived from any other game or publisher.

## Sound and music (all CC0 1.0, recorded files)
- Sound effects: **Kenney, Interface Sounds** (https://kenney.nl/assets/interface-sounds, CC0 1.0). Used: click_001 (key tap), confirmation_001 (guess submitted), error_001 (invalid word), confirmation_002 (solved), pluck_002 (not solved). Pack licence: `licenses/Kenney-Interface-Sounds-License.txt`.
- Music: **"Cozy Puzzle In-Game 2"** by **MintoDog**, OpenGameArt.org (https://opengameart.org/content/cozy-puzzle-in-game-2, CC0 1.0). Re-encoded to OGG and MP3 (`audio/music_puzzle.*`), no other edits.
- CC0 legal text: `licenses/CC0-1.0.txt`. Attribution is not required; credit is a courtesy.

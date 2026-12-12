# UNO Deck Designer (web)

Static site: open index.html from any web server. No build step. Hosted on GitHub Pages like the Lorcana and Pokémon Card Finders,
and it prints on the same sheet.

How it works: pick a deck, scroll through previews of every card in it, then press **Export PDF**.

- data/designs.json: the decks. Each entry sets the four suit colours, flame colours, the logo text and fonts.
  The first deck is **OKC** (black, red, gold and white, flame streaks, the OKC fireball logo). To add a deck, add an entry
  here and run `python3 tools/build-data.py`; it shows up in the deck picker automatically.
- data/cards.json: every deck's card list, built by `tools/build-data.py` from designs.json. Each deck is the standard
  112 cards: per colour one 0, two each of 1-9, two Skip, two Reverse, two Draw Two, plus four Wild, four Wild Draw Four
  and four customizable wilds.
- art.js: draws every card face, the logo and the card back on a canvas at 734 x 1024, so there are no image files.
  Fonts come from Google Fonts (Lilita One for numbers, Anton for the logo).
- Customizable wilds: type a house rule under one to print it on the card (saved in the browser), or leave it blank to write on by hand.
- pdf.js: the print PDF. 300 x 225 mm page, 3x3 cards of 88 x 63 mm turned sideways, 3 mm gaps, R3 corners, grid centred
  (identical to the Lorcana and Pokémon sites). Options: full deck or one of each (test print), thin cut lines,
  and card backs (each page of fronts is followed by a full page of backs for double-sided printing).
- vendor/: jsPDF 2.5.2, copied from npm.

Local test: `python3 -m http.server` then open http://localhost:8000.

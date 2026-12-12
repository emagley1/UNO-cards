# UNO Deck Designer (web)

Static site: open index.html from any web server. No build step. A custom-UNO twin of the Lorcana and Pokémon Card Finders,
with the same layout, cart, "Deck to PDF" window and print PDF.

- data/designs.json: the deck designs. Each one sets the four suit colours, the flame colours, the team roundel text and the font.
  The first one is **OKC Blazers** (black, red, yellow and white, flame streaks, OKC Blazers roundel). Add a new entry to add a deck.
- data/cards.json: the card list, built by `tools/build-data.py` from designs.json (run `python3 tools/build-data.py` after
  changing designs). Every design gets the standard 112-card deck: per colour one 0, two each of 1-9, two Skip, two Reverse,
  two Draw Two, plus four Wild, four Wild Draw Four and four customizable wilds.
- art.js: draws every card face and the card back on a canvas at 734 x 1024 (the same size as the Pokémon scans), so there are
  no image files. Fonts come from Google Fonts (Lilita One).
- Customizable wilds: click one and type a house rule; it is printed on the card (saved in the browser). Leave it blank to write on by hand.
- data/decks.json: ready-made print lists ("OKC Blazers: full deck" = 112 cards, "one of each" = 55 cards for a test print).
- vendor/: jsPDF 2.5.2 and JSZip 3.10.1, copied from npm.
- deck.js: "Deck to PDF". Pick a design and paste a list like `2 Red 7`, `4 Wild Draw Four`, `1 Custom Wild 2`.
  PDF is 300 x 225 mm, 3x3 cards of 88 x 63 mm turned sideways, 3 mm gaps, R3 corners, grid centred (identical to the
  Lorcana and Pokémon sites). "Add card backs" follows each page of fronts with a full page of that design's card backs.
- Cart downloads a zip of full-size JPEGs.

Local test: `python3 -m http.server` then open http://localhost:8000.

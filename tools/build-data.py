#!/usr/bin/env python3
"""Builds data/cards.json from data/designs.json.

Every design gets the standard 112-card UNO deck: in each of the four colours one 0, two each of 1-9,
two Skip, two Reverse and two Draw Two (100), plus four Wild, four Wild Draw Four and four
customizable wilds whose house rule you type on the site (or leave blank to write on by hand).

Run from the repo root after adding or changing a design: python3 tools/build-data.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
designs = json.loads((ROOT / 'data/designs.json').read_text())

COLUMNS = ['Name', 'Design', 'Color', 'Type', 'Value', 'In a deck']


def slug(s):
    return '-'.join(s.lower().split())


cards = []
for d in designs:
    def add(color, ctype, value, copies, name):
        cards.append({
            'id': f"{d['id']}-{slug(name)}",
            'design': d['id'],
            'fileName': f"{d['name']} - {name}",
            'fields': {'Name': name, 'Design': d['name'], 'Color': color, 'Type': ctype, 'Value': value, 'In a deck': copies},
        })

    for suit in d['suits']:
        c = suit['name']
        for n in range(10):
            add(c, 'Number', str(n), 1 if n == 0 else 2, f'{c} {n}')
        for action in ('Skip', 'Reverse', 'Draw Two'):
            add(c, 'Action', action, 2, f'{c} {action}')
    add('Wild', 'Wild', 'Wild', 4, 'Wild')
    add('Wild', 'Wild', 'Wild Draw Four', 4, 'Wild Draw Four')
    for i in range(1, 5):
        add('Wild', 'Custom Wild', f'Custom {i}', 1, f'Custom Wild {i}')

filters = [{'column': col, 'values': sorted({str(c['fields'][col]) for c in cards}, key=lambda v: (
    ['Yellow', 'Red', 'Black', 'White', 'Wild'].index(v) if col == 'Color' and v in ['Yellow', 'Red', 'Black', 'White', 'Wild'] else 9, v))}
    for col in ('Design', 'Color', 'Type')]

out = {'columns': COLUMNS, 'titleField': 'Name', 'subtitleFields': ['Design', 'Type'], 'filters': filters, 'cards': cards}
(ROOT / 'data/cards.json').write_text(json.dumps(out, indent=1) + '\n')
print(f'{len(cards)} cards from {len(designs)} design(s); a full deck is {sum(c["fields"]["In a deck"] for c in cards) // len(designs)} cards')

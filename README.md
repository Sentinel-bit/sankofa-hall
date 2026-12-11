# Sankofa Hall

A walkthrough gallery of Ghanaian cloth, symbols, places and craft, for desktop, phone and VR headset.

## Start it

| Computer | Do this |
|---|---|
| Windows | Double-click `start.bat` |
| Mac | Right-click `start.command`, choose Open (or run `sh start.command`) |
| Linux | `python3 serve.py --open` |

You need Python 3. The gallery opens at http://localhost:8080/ and needs no internet, except for the
photographs, which load from Wikimedia Commons. Without a connection, built-in drawings are shown instead.
Opening `index.html` straight from disk does not work: browsers block it.

## Pages

| Page | What it is for |
|---|---|
| `index.html` | The 3D gallery |
| `text-tour.html` | The same content as a plain, readable page |
| `editor.html` | Add, change, reorder and publish exhibits, rooms and people |
| `analytics.html` | Time spent with each exhibit |

## Editing content

1. Open `editor.html`. Changes are saved as a draft in that browser.
2. **Preview draft in 3D** shows the draft without changing the live gallery.
3. **Publish** writes `content/*.json`. It works only on the computer running `serve.py`.
   The previous files are copied to `data/backups/`.

Rooms grow to fit what you put in them. Pictures are resized on upload; 3D models must be single `.glb` files.

## Controls

* **Keyboard:** arrows or WASD walk, Q/E turn, Shift faster, Enter reads or talks, Esc closes, L mouse look.
* **Touch:** drag to look, on-screen arrows to walk, tap to read.
* **VR:** left stick walks, right stick snap-turns, trigger selects or teleports, grip closes, A or X opens the menu.

## Accessibility

Text-only tour, captions for narration, speech and sound cues, four text sizes, high contrast, reduced motion
(follows the device setting; tours jump with a fade instead of gliding), keyboard control and screen-reader
announcements. This has not been audited against WCAG or tried with real screen readers by users; do both before
claiming conformance.

## Analytics

Seconds are counted per exhibit while someone is near and facing it, reading it or being shown it. No names or
device identifiers are stored. Data stays in each visitor's browser unless you switch on server collection in the
editor (then it is written to `data/analytics.jsonl`). Tell visitors if you do; check the data protection rules
that apply to you (in Ghana, the Data Protection Act, 2012). Browser data can be cleared or edited by its owner,
so treat the numbers as indicative.

## VR headsets

Browsers allow VR only on `localhost` or HTTPS.

* Headset tethered to the computer: open http://localhost:8080/ in the computer's browser and press **Enter VR**.
* Standalone headset (for example Quest) over Wi-Fi: make a certificate (for example with `mkcert`), then run
  `python3 serve.py --lan --cert cert.pem --key key.pem` and open the printed `https://` address in the headset.
* Or upload the folder to any HTTPS static host.

## Putting it online

The gallery is a static site: upload `index.html`, `text-tour.html`, `css`, `js`, `vendor`, `assets`, `content`,
`sw.js` and `manifest.webmanifest`. Publishing from the editor and server analytics need `serve.py`, which is a
small local tool, **not a hardened public web server**: it has no sign-in. Edit locally, then upload the files.

## Project layout

```
content/           exhibits, rooms and people (JSON)
js/app.js          connects everything
js/scene/          building, exhibits, lighting, textures, drawings
js/visitors/       rigged people and their behaviour
js/audio.js        synthesised sound and narration
js/tour.js  js/vr.js  js/analytics.js  js/settings.js  js/content.js
js/pages/          editor, analytics and text-tour pages
assets/            people, artefact models, baked light, uploads
vendor/            Three.js and fonts (local copies)
tools/             Blender scripts that make the assets
serve.py           local server
```

## Re-baking the lighting

Baked light matches one layout. After adding, removing or moving exhibits the gallery uses simpler painted
shadows until you re-bake (a few tens of minutes on a laptop CPU; needs Node and Python 3.11):

```
pip install "bpy==4.5.*" numpy
node tools/dump_layout.mjs > layout.json
python tools/bake_lighting.py layout.json
```

## Before selling it

* **Photographs:** they are linked from Wikimedia Commons. Check each file's licence and author, add proper
  credit in the editor, and ideally upload your own licensed copies.
* **Facts:** have the exhibit texts checked by someone who knows the subjects. Adinkra symbols, stools and other
  objects carry cultural meaning; the 3D artefacts are illustrative models, not records of real pieces.
* **Names:** the visitor characters carry personal names. Get those people's permission or change them.
* **Devices:** test on the real laptops, phones and headsets you will use. Check sound and narration by ear.
* **Third-party licences:** Three.js (MIT), Microsoft Rocketbox people (MIT, see `assets/people/`),
  Figtree and Bricolage Grotesque (SIL OFL, see `vendor/fonts/`). Keep these files with the product.
* You still need to choose a licence for your own work, and write a privacy notice if you collect statistics.

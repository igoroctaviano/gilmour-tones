# The Tone Hall

How to set the pedals and the amp for the sound of a guitarist, song by song. It started as a page of David Gilmour settings and now holds David Gilmour and Josh Homme, with room for more.

The name and the address are set in one place, [site/site.json](site/site.json). `logo` is the name split into its two staggered lines.

| Folder | What it is |
|---|---|
| [artists/](artists) | One folder per guitarist: who they are, every known set of knob positions, and one file per tone. |
| [gear/](gear) | The pedals and amps with their knobs and colours, and the list of sources. |
| [site/](site) | The website: one build script, one stylesheet, one small script. No packages to install. |
| [reference/](reference/README.md) | The photos and diagrams the settings were read from. Not published on the site. |
| [builds/](builds) | Things to build: the [WEM Super Starfinder 4x12](builds/wem-super-starfinder-4x12/README.md) (in Portuguese) and the [Alembic F2b preamp](builds/alembic-f2b/README.md). |

## Work on the site

```bash
node site/build.mjs
python3 -m http.server 8770 --bind 127.0.0.1 --directory _site/the-tone-hall
```

Then open `http://127.0.0.1:8770`. The build stops and says why if a file names a pedal, a knob, a setting or a source that doesn't exist.

## Add a tone

Put a file in `artists/<artist>/tones/`. Its name becomes the address.

```json
{
  "title": "Comfortably Numb",
  "album": "The Wall",
  "year": 1979,
  "heard": "pulse",
  "guitar": "Stratocaster, bridge pickup",
  "amps": ["hiwatt-1994"],
  "parts": [
    {"by": "kitrae", "name": "Solo", "chain": ["cs-2", ["tc-2290", "430 ms"], ["rams-head-big-muff", "", "rams-head-dogs"]]}
  ]
}
```

- `heard` is one of the `eras` in the artist's `artist.json`, and `by` is one of its `voices`.
- `chain` runs from the guitar to the amp. An entry is a pedal from `gear/gear.json`, or a list: the pedal, a remark, and the setting to use. The setting can be left out when the artist has only one for that pedal. `null` means the settings aren't known.
- `"loose": true` on a part says the signal order isn't known, so no cable is drawn.
- Also possible: `tuning`, `cab`, `note`, extra `sources`, and `amps` on a part.

## Add a setting

Settings live in `artists/<artist>/settings.json`.

| Value | Meaning |
|---|---|
| `"2:00"`, `"9:30-10:00"` | A clock position, or a range. Knobs turn from 7:00 to 5:00. |
| `"70%"`, `"4/12"` | Part of the way round, or a number on a dial that goes from 1 to 12. |
| `"max"`, `"min"`, `"-3 dB"` | All the way up or down, or a slider. |
| `"~3:00"` | Hard to read, so roughly this. |
| `"e:3:00"` | A suggestion. No source gives it. |
| `"?"` | Not known. |

Every setting says how sure it is, and the site shows it on the tape next to the knob:

- `documented`: from photos of the rig, the crew or an interview. Needs a source.
- `recreated`: dialled in by someone else to match the sound. Needs a source.
- `estimate`: a starting point, not from a source.

## Add an artist

Make `artists/<name>/` with an `artist.json`, a `settings.json` and a `tones/` folder, like the two that are there. The home page, the menu and the gear pages pick it up. `color` and `ink` are the artist's background and text colours, and `knob` is the setting drawn on the home page.

## Publishing

[publish.yml](.github/workflows/publish.yml) works the way Pulseworks does. On every push to `main` that changes `artists/`, `gear/` or `site/`, it builds the site and commits it to `public/projects/<slug>/` in `igoroctaviano.github.io`, which puts it on igoroctaviano.com. It needs the `SITE_DEPLOY_KEY` secret on this repository. Without it the job says so and stops.

There is no password, because nothing published here belongs to someone else: the knobs are drawn from the data and the words are our own. If the slug changes, delete the old folder in `igoroctaviano.github.io` by hand.

## Still wanted

- Gilmour: settings for the Sovtek Big Muff on Sorrow and on Comfortably Numb, the GE-7s, and the plate reverb for PULSE.
- Homme: the knob positions of his Ampeg VT-40s, and Little Sister, where no source found names the pedals.

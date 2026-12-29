# Five More Minutes: music and sound effects

One tune, one small band, one evening at the park. Every ride has its own arrangement of the same eight bars, with its own metre, tempo, harmony, line-up and second strain. All of it is written as notes in `score/` and played by the programs in `tools/`. Nothing is downloaded: the instruments are the samples in `hatchling/music/vendor/VSCO-2-CE` (only read) and the calculated ones in `tools/synth.py`.

## The tune

F major, 4/4, `NOTE:beats`. The first bar is the hook and says "five more min-utes". The boy asks (bars 1 and 2), asks for more (the leap in bar 6 goes higher than the one in bar 2), and answers himself.

```
1  C5:1    A4:1   D5:.5   C5:1.5            F        five more min-utes
2  C5:1    A4:1   F#5:.5  D5:1.5            D7       ... more than that
3  D5:1    B4:.5  D5:1    B4:.5  D5:1       G7
4  E5:1    C5:.5  E5:1    G5:1.5            C7
5  C5:1    A4:1   D5:.5   C5:1.5            F
6  C5:1    A4:1   F#5:.5  A5:1.5            D7       ... and more again
7  G5:1    F5:.5  D5:.5   E5:1   C5:.5  D5:.5        G7 C7
8  F5:1.5  C5:.5  F5:1    r:1               F        so there
```

It is `TUNE` in `score/common.py`.

## The arrangements

| cue | length | key, metre | plan |
|---|---|---|---|
| `title` | 40 s | F, 4/4, 96 | Lamps on, the organ far away. Music box and ukulele; then a low clarinet has the tune and the box runs after it. |
| `start` | 1.5 s | F | One bar of pickup. The ride's first bar comes 1.132 s after the start (`marks.next`). |
| `midway` | 72 s | F, two-beat, 106 | Hot ragtime. Muted trumpet; clarinet; a D minor strain in which Dad (plunger trombone) and Mum (plunger trumpet) call and the boy (clarinet) answers back; trio in B flat; full band; out chorus with stop time. |
| `love` | 65 s | E flat, 6/8, 104 | Cello croons the tune; violins with a strain of their own over a line that sinks by semitones; music-box turn into G flat; all the strings. |
| `funhouse` | 71 s | C, 7 beats (4+3), 190 | Calliope, and a xylophone that answers in the wrong key; bassoon creeping in threes; hall of mirrors (the hook together with its inversion); false ending; everybody, with wider slips. |
| `bigtop` | 72 s | A flat, 2/4, 160 | Galop, the tune at double speed; the lions in F minor; trio in D flat with the hook four times as slow; dogfight; the hook at two speeds at once. |
| `ghost` | 67 s | D minor, swing, 144 | Theremin on tiptoe; growling brass; theatre organ; one riff up a semitone every bar; the ghosts turn out to be a hot band. |
| `coaster` | 69 s | G, A flat, A, swing, 118 | Brass; clarinets; a gallop in E flat; the lift hill with its ratchet, then nothing at all at the top; the drop, a semitone higher; higher again; shout; brakes. |
| `caught` | 5.9 s | F | Dad's trombone tells the hook as a sad story and slides off the end. The clarinet has the last word. |
| `best` | 4 s | F | The hook as a fanfare. |

The tempo is the beat one runs to. It is `bpm` in `music.json`, and `beatsPerBar` counts the same beats.

## Files

`assets/music/<cue>.mp3` and `.ogg` (Opus), and `music.json`:

- `file`, `opus`: the two formats. `gain`, `bpm`, `beatsPerBar`, `length` (of the file), `bars`, `title`, `key`, `loop`.
- `offset`: time of the first downbeat. Loops have half a second of the end of the loop in front of it, and half a second of the beginning after the end.
- `loopStart`, `loopEnd`: exactly a loop apart, but not on the bar line: `tools/joins.py` looks for the place in the overlap where both compressed files pass from end to start with the least step.
- `marks.next` (only `start`): where the following cue has to begin.

`assets/sfx/sfx.mp3` and `.ogg` hold all effects in one file. `sfx.json` lists for each name its variants as `slices` (`[start, length]`), `gain`, `vary` (random detuning) and `max` (how many may sound at once). `sync` is the time of a click at the front, by which the game measures how much silence a browser's decoder adds.

Some effects build up before they strike. Call them this much ahead of the picture: `gate` 0.95 s (cymbal), `rush` 0.6 s (car alongside), `firework` 0.6 s (burst), `hammer` 0.5 s (bell; the blow is at 0), `scoop` 0.37 s (caught), `glove` 0.12 s (punch). All others speak at once.

## js/audio.js

The header of the file shows every call. Beyond the obvious:

- `audio.music('start', { then: 'midway' })` plays the pickup and puts the ride on its first beat.
- `audio.music(name)` waits for the next bar line of the running cue. Until then `beat()` still counts the old cue.
- `beat()` also gives `inBar`, `toNext` (seconds) and `cue`.
- `rate()` raises pitch together with tempo, like a film run faster. It holds for the rides that follow and leaves the title alone.
- No more than two loops are decoded at a time. `load()` of a third waits until one is no longer needed.
- `pause()` stops the music only. Effects still sound, for a menu.
- Opus is taken where the browser can play it, otherwise MP3, and the other one if the first fails.

**The ring/silent switch.** On an iPhone it mutes Web Audio. That is the default here (`silentSwitch: 'respect'`), and a podcast goes on playing under the game. `createAudio({ silentSwitch: 'ignore' })` asks for `navigator.audioSession.type = 'playback'`: the game then sounds with the switch on silent and stops other apps. It needs a Safari that has `navigator.audioSession`; on an older one nothing changes.

## Rendering again

From this folder, with `PY=%LOCALAPPDATA%/Programs/Python/Python313/python.exe`:

```
PY -B tools/compile.py             score/*.py -> scratch/build/*.json, and score/midi/*.mid
PY -B tools/validate.py            ranges, chords, clashes
PY -B tools/render.py [cue ...]    plays, mixes, encodes, writes music.json, closes the loops (about 5 minutes for all)
PY -B tools/check.py [cue ...]     loudness, peaks, joins, beat, balance, pictures in scratch/img; FILES=1 also tests the finished files
PY -B tools/heard.py [cue ...]     can the leading part be picked out of the mix?
PY -B tools/sfx.py                 all effects, sfx.json
node tools/test-audio.cjs          js/audio.js in a real, mute Chrome
```

`DRAFT=1` in front of `render.py` mixes without writing files. `scratch/` can be deleted at any time; `check.py` and `heard.py` need a fresh render afterwards. All cues are levelled to -16 LUFS in `render.py`; bit rates are in `BUDGET` there. Mix changes for one cue go into `mix=` (dB per part) and `levels=` (dB from bar) in its score.

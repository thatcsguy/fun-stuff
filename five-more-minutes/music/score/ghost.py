# GHOST TRAIN. The tune in D minor, swung, on tiptoe, over tom-toms; it gets going.
# 1 theremin, bass clarinet and plucked strings | 9 growling trumpet and trombone, call and answer | 17 theatre organ, bones, theremin above | 25 the walls close in: one riff up a semitone every bar | 33 the ghosts can play: hot band | the last bar puts its shoes in its hand again
from common import *
c = cue('ghost', 144, 40, 4, swing=.635, pulse=144, perbar=4, title='Ghost Train', key='Dm', rt=1.25, size=1.5, dr=6.5, goal=2, air=2, mix=dict(hh=4, hho=3, rim=2, toml=2, tomf=1, xyl=2, vlp=3, vap=3), levels=[(1, -1), (9, 0), (17, 0), (25, -.6), (32, .8), (33, 1.4), (39, 1.2), (40, .2)])
A = 'Dm | Bbmaj7 | Em7b5 | A7 | Dm | Bm7b5 | Em7b5 A7 | Dm'
for b in (1, 17, 33): prog(c, b, A)
prog(c, 9, 'Dm | Dm | Gm | Dm | Bb7 | A7 | Dm | A7'); prog(c, 25, 'Dm | Ebm | Em | Fm | F#m | Gm | G#o7 | A7')
c.lead = {1: 'thr', 9: 'mtp mtb', 17: 'tib', 25: 'tbn cl xyl', 33: 'tpt'}
M = "A4:1! F4:1 Bb4:.5! A4:1.5 | A4:1! F4:1 D5:.5! Bb4:1.5 | Bb4:1 G4:.5 Bb4:1 G4:.5 Bb4:1 | C#5:1 A4:.5 C#5:1 E5:1.5 | A4:1! F4:1 Bb4:.5! A4:1.5 | A4:1! F4:1 D5:.5! F5:1.5 | E5:1 D5:.5 Bb4:.5 C#5:1 A4:.5 C#5:.5 | D5:1.5 A4:.5 D5:1 r:1"
c.p('thr', 1, M, '.68>.72>.78>.7'); tip = "D3:1!' r:.5 A2:.5' D3:1' C3:1' | Bb2:1!' r:.5 F2:.5' Bb2:1' D3:1' | E3:1!' r:.5 Bb2:.5' G3:1' E3:1' | A2:1!' r:.5 C#3:.5' E3:1' C#3:1' | D3:1!' r:.5 A2:.5' D3:1' C3:1' | B2:1!' r:.5 D3:.5' F3:1' D3:1' | E3:1' Bb2:1' A2:1' C#3:1' | "
c.p('bcl', 1, tip + "D3:1!' A2:1' D3:.5!' r:.5 F3:.5' G#3:.5'", .64); c.p('bcl', 17, tip + "D3:1!' A2:1' D3:1!' r:1", .62)
walk = "D2:1 F2:1 A2:1 C2:1 | Bb1:1 D2:1 F2:1 D2:1 | E2:1 G2:1 Bb2:1 G2:1 | A2:1 G2:1 E2:1 C#2:1 | D2:1 A2:1 F2:1 C2:1 | B1:1 D2:1 F2:1 A2:1 | G2:1 E2:1 A2:1 C#2:1 | "
c.p('cbp', 1, walk + "D2:1 A1:1 D2:1 r:1", .7); c.p('cbp', 9, "D2:1 F2:1 G#2:1 A2:1 | D2:1 C2:1 A1:1 C2:1 | G2:1 Bb2:1 A2:1 G2:1 | F2:1 E2:1 D2:1 A1:1 | Bb1:1 D2:1 F2:1 Ab2:1 | A2:1 G2:1 E2:1 C#2:1 | D2:1 F2:1 A2:1 F2:1 | A1:.6! r:3.4", .72); c.p('cbp', 17, walk + "D2:1 A1:1 D2:1 A1:1", .72)
comp(c, 'vlp', 1, 8, ['.x.x', '.x.x', '.x.x', '...x.x..'], 'D4', 'E5', 3, .56, ln=.4); comp(c, 'vap', 1, 8, '.x.x', 'F3', 'E4', 2, .5, ln=.4)
c.p('xyl', 2, "r:2 r:.5 F5:.5' A5:.5' D6:.5' | E6:1!' r:3 | r:2 G5:.5' A5:.5' C#6:.5' E6:.5' | F6:.5!' r:3.5 | r:2 r:.5 A5:.5' D6:.5' F6:.5' | r:4 | r:1.5 D6:.5!' r:.5 D6:.5!' A5:.5' G#5:.5'", .66); c.p('cl', 4, "r:2 r:.5 E4:.5 C#4:.5 A3:.5 | F4:1^ r:3 | r:4 | r:4 | r:2 D4:.5' F4:.5' G#4:.5' A4:.5'".replace('A3:.5', 'E4:.5'), .5)
c.p('tib', 1, "[D4,F4]:4 | [D4,F4]:4 | [D4,G4]:4 | [C#4,G4]:4 | [D4,F4]:4 | [D4,F4]:4 | [D4,G4]:2 [C#4,G4]:2 | [D4,F4]:3 r:1", .34)
# ---- 9: growls
c.p('mtp', 9, "A4:.5+% C5:.5+% D5:2o%^ r:1 | r:4 | Bb4:.5+% C5:.5+% D5:2o%^ r:1 | r:4 | F5:1!o% D5:.5+ Ab4:1.5+% F4:1+ | G4:1+% C#5:.5+ E5:1.5!o% r:1 | D5:.5+ C5:.5+ Ab4:.5+ G4:.5+ F4:1o% D4:1+ | E5:.5!'o r:3.5".replace('D4:1+', 'F4:1+'), .78)
c.p('mtb', 9, "r:4 | D3:.5+% F3:.5+ G#3:.5+% G3:.5+ F3:1o% D3:1+ | r:4 | A3:.5+% G#3:.5+ G3:.5+% F3:.5+ D3:2o%^ | r:2 Bb2:.5+ D3:.5+ F3:1o% | r:3 A3:.5+ G3:.5+ | F3:1+ G#3:.5+ A3:1.5o% F3:1+ | E3:.5!'o r:3.5", .78)
c.p('cl', 9, "r:3 F5:.5' G#5:.5' | A5:3~ r:1 | r:3 G5:.5' A5:.5' | A5:1!' r:3 | Ab5:4~ | r:3 A5:.5' G5:.5' | F5:2~ F5:2 | G5:.5!' r:1.5 E6:.5 C#6:.5 Bb5:.5 G5:.5", .52); c.p('bcl', 9, "D3:.5!' A2:.5' r:1 D3:.5!' A2:.5' r:1 | D3:.5!' A2:.5' r:1 D3:.5' C3:.5' A2:1' | G3:.5!' D3:.5' r:1 G3:.5!' D3:.5' r:1 | D3:.5!' A2:.5' r:1 D3:.5' E3:.5' F3:1' | Bb2:.5!' F3:.5' r:1 Ab3:.5!' F3:.5' r:1 | A2:.5!' E3:.5' r:1 G3:.5!' E3:.5' r:1 | D3:.5!' A2:.5' r:1 D3:.5!' F3:.5' r:1 | A2:.5!' r:3.5", .6)
c.p('xyl', 16, "r:1 E6:.5!' r:.5 r:1 A5:.5' C#6:.5'", .7); comp(c, 'pno', 9, 15, ['..x...x.', '...x..x.'], 'F3', 'F4', 3, .5, ln=.35)
# ---- 17: the organ
block(c, 'tib*4', 17, M, '.72>.8>.76', gap=3)
c.p('xyl', 17, "D6:.5' A5:.5' F5:.5' A5:.5' D6:.5' F6:.5' D6:.5' A5:.5' | D6:.5' Bb5:.5' F5:.5' Bb5:.5' D6:.5' F6:.5' D6:.5' Bb5:.5' | r:1 G5:.5' r:.5 r:.5 G5:.5' Bb5:.5' D6:.5' | E6:.5' C#6:.5' A5:.5' G5:.5' E5:.5' G5:.5' A5:.5' C#6:.5' | D6:.5' A5:.5' F5:.5' A5:.5' D6:.5' F6:.5' D6:.5' A5:.5' | B5:.5' F5:.5' D5:.5' F5:.5' A5:.5' B5:.5' D6:.5' F6:.5' | G6:.5' E6:.5' D6:.5' Bb5:.5' G5:.5' C#6:.5' E6:.5' G6:.5' | F6:1!' r:1 D6:.5!' r:.5 A5:.5' G#5:.5'", .56)
c.p('thr', 18, "r:2 D5:1 F5:1 | D5:4 | r:1.5 G5:.5 E5:1 C#5:1 | A5:4 | r:2 F5:1 A5:1 | G5:2 E5:2 | F5:2 D5:1 r:1".replace('A5:4', 'F5:4'), .5); comp(c, 'vlp', 17, 24, '.x.x', 'D4', 'E5', 3, .5, ln=.4)
c.p('mtb', 20, "r:2.5 E3:.5+ G3:1o% | F3:1' r:3 | r:4 | r:4 | r:2.5 A3:.5+ D3:1o%^", .6)
# ---- 25: the walls. One riff, a semitone higher every bar, a new voice every two
riff = "D3:.5! D3:.5' F3:.5 A3:1! G#3:.5 A3:1!"
def r_(b, k): return move(riff, k)
for i in range(6):
    b, k = 25 + i, i; c.p('bcl', b, move(riff, k), .62 + .03 * i); c.p('cbp', b, f"{nn(38 + k)}:1 {nn(33 + k)}:1 {nn(38 + k)}:1 {nn(33 + k)}:1", .72)
    c.p('tbn', b, move(riff, k), .6 + .04 * i)
    if i >= 2: c.p('mtp', b, move("r:1.5 A4:1!% G#4:.5+ A4:1!%", k), .56 + .04 * i)
    if i >= 1: c.p('xyl', b, move("D6:.5' r:.5 F5:.5' A5:1! G#5:.5' A5:1!", k), .56 + .03 * i)
    c.p('cl', b, move("A4:4~" if i < 3 else "F5:1.5 E5:.5 F5:1 A5:1", k), .42 + .05 * i)
    if i >= 2: c.p('tib', b, f"[{nn(57 + k)},{nn(62 + k)},{nn(65 + k)}]:4", .36 + .05 * i)
c.p('thr', 27, "F#5:2@.5 G5:2 | G#5:2 A5:2 | A5:2 C#6:2 | D6:4 | D6:2 F6:2 | E6:2!~ r:2".replace('F#5:2@.5 G5:2', 'E5:2 G5:2').replace('G#5:2 A5:2', 'F5:2 Ab5:2').replace('C#6:2 | D6:4 | D6:2 F6:2 | E6:2!~', 'C#6:2 | D6:2 Bb5:2 | B5:2 D6:2 | E6:2!~'), '.42>.7')
c.p('cbp', 31, "G#2:1 B2:1 D2:1 F2:1 | A2:.6! r:3.4", .8); c.p('tbn', 31, "G#3:.5! B3:.5' D4:.5! B3:.5' G#3:.5! B3:.5' D4:1!^ | E3:.5!' r:.5 E3:.5!' r:2.5", .86); c.p('bcl', 31, "G#3:.5! B3:.5' D4:.5! B3:.5' G#3:.5! B3:.5' D4:1! | A2:.5!' r:.5 A2:.5!' r:2.5", .76); c.p('mtp', 31, "D5:.5! F5:.5' G#5:.5! F5:.5' D5:.5! F5:.5' G#5:1!% | G5:.5!' r:.5 G5:.5!' r:2.5", .82); c.p('cl', 31, "B5:.5! D6:.5' F6:.5! D6:.5' B5:.5! D6:.5' F6:1!~ | C#6:.5!' r:.5 C#6:.5!' r:2.5", .72); c.p('tib', 31, "[D4,F4,G#4,B4]:4 | [C#4,E4,G4,A4]:.5!' r:.5 [C#4,E4,G4,A4]:.5!' r:2.5", .7); c.p('xyl', 32, "r:2 A5:.5' r:.5 E5:.5' G#5:.5'", .7)
# ---- 33: they can play
H = "A4:1! F4:1' Bb4:.5! A4:1.5^ | A4:1! F4:1' D5:.5! Bb4:1.5^ | Bb4:1! G4:.5' Bb4:1! G4:.5' Bb4:1' | C#5:1! A4:.5' C#5:1! E5:1.5~ | A4:1! F4:.5' A4:.5 Bb4:.5! A4:1.5~ | A4:1! F4:.5' A4:.5 D5:.5! F5:1.5~ | E5:1! D5:.5 Bb4:.5 C#5:1! A4:.5 C#5:.5 | D5:1.5! A4:.5' D5:1!' r:1"
c.p('tpt', 33, H, '.84>.9'); k = len(c.ev); block(c, 'tpt tpt2 tpt2', 33, H.replace('~', ''), .72, gap=3); c.ev = c.ev[:k] + [e for e in c.ev[k:] if e['part'] != 'tpt']
c.p('cl', 33, "D6:1.5! A5:.5 F5:.5 A5:.5 D6:.5 E6:.5 | F6:1.5! D6:.5 Bb5:.5 A5:.5 F5:.5 Bb5:.5 | D6:1! Bb5:.5' D6:1! Bb5:.5' G5:.5 Bb5:.5 | C#6:.5 E6:.5 C#6:.5 A5:.5 G5:.5 A5:.5 C#6:.5 E6:.5 | F6:3~ D6:.5 A5:.5 | F6:1.5! D6:.5 B5:.5 A5:.5 F5:.5 B5:.5 | D6:.5 Bb5:.5 G5:.5 E5:.5 G5:.5 A5:.5 C#6:.5 E6:.5 | F6:1.5! D6:.5' F6:1!' r:1", .7)
c.p('tbn', 33, "r:1 A2:1^ D3:2^ | Bb2:1 D3:1 F3:2^ | G3:1.5 E3:.5 Bb2:1 D3:1 | E3:1 G3:1 A3:2^ | F3:2^ D3:1 A2:1 | B2:1 D3:1 F3:2^ | G3:1 Bb3:1 A3:1 G3:1 | F3:1.5! D3:.5' A2:1!' r:1", .74)
c.p('cbp', 33, walk + "D2:1 A1:1 D2:1 r:1", .78); c.p('bcl', 39, "r:4 | r:3 A2:.5' C3:.5'", .6); comp(c, 'pno', 33, 39, ['.x.x', '.x.x', '..x...x.'], 'F3', 'F4', 3, .56, ln=.4); c.p('pno', 40, "[D3,F3,A3,D4]:.6! r:3.4", .6)
c.p('xyl', 34, "r:2.5 F6:.5!' D6:.5!' Bb5:.5' | r:4 | r:2.5 E6:.5!' C#6:.5!' A5:.5' | r:4 | r:2.5 F6:.5!' D6:.5!' B5:.5' | r:4 | r:3 G#5:.5' A5:.5'", .7); c.p('tib', 33, "[D4,F4]:4 | [D4,F4]:4 | [D4,G4]:4 | [C#4,G4]:4 | [D4,F4]:4 | [D4,F4]:4 | [D4,G4]:2 [C#4,G4]:2 | [D4,F4]:1 r:3", .42)
# ---- drums: tom-toms, a dry stick, bones
jungle = {'tomf': 'X.....x.x.......', 'toml': '..x.x.....x.x.x.', 'tomh': '...o...x...o...x'}
c.grid(1, 8, .5, {'tomf': 'x.....x.x.......', 'toml': '..o.o.....o.o.o.', 'rim': '..x...x...x...x.', 'hh': 'x.oxx.ox'}, .5); c.grid(9, 7, .5, {**jungle, 'rim': '..x...x.', 'hh': 'x.oxx.ox', 'bd': 'x...x...'}, .58); c.grid(16, 1, .5, {'tomf': 'X......x', 'toml': '...xx.x.', 'tomh': '..x..x..', 'chk': 'X.......', 'bd': 'X.......'}, .66)
c.grid(17, 8, .5, {'tomf': 'x.....x.x.......', 'toml': '..o.o.....o.o.o.', 'rim': '..x...x.', 'hho': '..x...x.', 'hh': 'x..xx..x', 'bd': 'x...o...'}, .54); c.grid(25, 7, .5, {'tomf': 'X.o.x.o.', 'toml': '.xo.ox.x', 'tomh': '...x..x.', 'bd': 'x...x...', 'rim': '..x...x.'}, .52, swell=.16); c.grid(32, 1, .5, {'tomf': 'X.X..x.x', 'toml': '....x.x.', 'bdb': 'X.......', 'chk': 'X.X.....', 'sn': '......rr'}, .72)
c.grid(33, 7, .5, {'bd': 'x...x...', 'sn': '..X..oX.', 'hho': 'x...x...', 'hh': '..xx..xx', 'tomf': 'x.....x.', 'toml': '....o..x', 'cow': 'x.......'}, .6); c.grid(40, 1, .5, {'bd': 'X..xX...', 'chk': '....X...', 'sn': '..x.X...', 'rim': '......xx'}, .62)
c.hit('crash', 33, 0, .66); c.hit('gong', 1, 0, .34); c.hit('swells', 33, 0, .6); c.gliss('slw', 24, 2.2, .7, 'D5', 'D6', .4); c.gliss('slw', 32, 1.7, 1.3, 'A5', 'A4', .5)

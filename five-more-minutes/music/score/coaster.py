# ROLLER COASTER. The big one: swing band and strings at a gallop.
# 1 brass, in G | 9 clarinets by themselves, brass in the holes | 17 strain of its own in E flat, strings and horns over a gallop | 25 the lift hill: "five more, five more", up a semitone every two bars, the ratchet under it, and nothing at all at the top
# 41 the drop: the tune in A flat, violins flying | 49 the same in A, everybody | 57 the band shouts back | 65 brakes, and round again
from common import *
c = cue('coaster', 236, 68, 4, swing=.60, pulse=118, perbar=2, title='Roller Coaster', key='G', rt=1.0, size=1.3, dr=8, goal=2, air=1, mix=dict(bd=3, sn=3, hho=3, hh=3, ride=3, pno=2, bjo=1, clack=3), levels=[(1, .3), (9, -.4), (17, 0), (25, -1.8), (38, 1), (39, .6), (40, .6), (41, 1.6), (56, 1.8), (64, 1.6), (66, 0), (69, .3)])
def key(k, turn=None): t = move(CHANGES, k); return t if not turn else t.rsplit('|', 1)[0] + '| ' + turn
CH = {2: 'G | E7 | A7 | D7 | G | E7 | A7 D7 | G', 3: 'Ab | F7 | Bb7 | Eb7 | Ab | F7 | Bb7 Eb7 | Ab', 4: 'A | F#7 | B7 | E7 | A | F#7 | B7 E7 | A'}
prog(c, 1, CH[2]); prog(c, 9, CH[2]); prog(c, 8, 'G:3 D7:1'); prog(c, 16, 'G:3 Bb7:1'); prog(c, 17, 'Eb | Eb | Bb/D | Bb | Cm7 | F7 | Bb | D7')
for i, r in enumerate(('Ab7', 'A7', 'Bb7', 'B7', 'C7', 'Db7', 'D7', 'Eb7')): prog(c, 25 + 2 * i, f'{r} | {r}')
prog(c, 41, CH[3]); prog(c, 48, 'Ab:2 E7:2'); prog(c, 49, CH[4]); prog(c, 57, 'D | D#o7 | A/E | F#7 | B7 | E7 | A | A7 | Am7 | D7 | Eb7 | D7')
c.lead = {1: 'tpt', 9: 'cl cl2', 17: 'vln1 vln2 hn', 25: 'bn cl tbn', 29: 'tbn hn cl', 33: 'tpt tbn cl', 41: 'tpt vln1', 49: 'tpt vln1', 57: 'tpt', 65: 'cl xyl tpt'}
def T(k, end="F5:1.5! C5:.5' F5:1!' r:1"): return move(f"C5:1! A4:1' D5:.5! C5:1.5 | C5:1! A4:1' F#5:.5! D5:1.5~ | D5:1! B4:.5' D5:1! B4:.5' D5:1!' | E5:1! C5:.5' E5:1! G5:1.5^~ | C5:1! A4:1' D5:.5! C5:1.5 | C5:1! A4:1' F#5:.5! A5:1.5~ | G5:1! F5:.5 D5:.5 E5:1! C5:.5 D5:.5 | {end}", k)
def under(b, text, d, parts='tpt tpt2 tpt2', gap=3): k = len(c.ev); block(c, parts, b, text.replace('~', '').replace('^', ''), d, gap=gap); c.ev = c.ev[:k] + [e for e in c.ev[k:] if e['part'] != parts.split()[0]]
# ---- 1
c.p('tpt', 1, T(2), '.8>.86'); under(1, T(2), .66)
c.p('tbn', 1, "r:1 D3:1^ G3:2 | G#3:2^ B3:1 E3:1 | A3:1.5 C#4:.5 E4:1 C#4:1 | D4:1 C4:1 A3:2^ | G3:1 B3:1 D4:2^ | E4:1 D4:1 B3:1 G#3:1 | A3:1 C#4:1 C4:1 A3:1 | B3:1.5! G3:.5' D3:1!' F#3:1^", .7)
c.p('cl', 1, "r:3 G5:.5 B5:.5 | D6:1!' r:2 G#5:.5 B5:.5 | E6:1.5! C#6:.5 A5:1 G5:1 | F#5:1' r:1.5 C6:.5 D6:.5 F#6:.5 | G6:1!' r:2 G5:.5 B5:.5 | D6:1!' r:2 E6:.5 D6:.5 | C#6:1 E6:1 D6:.5 C6:.5 A5:.5 F#5:.5 | G5:1' r:3".replace('F#6', 'F#6').replace('G6:1', 'D6:1'), .62); hold(c, ['vla', 'vln2', 'vln1'], 1, 8, 'D4', 'D5', .46)
# ---- 9
S1 = "D5:1! B4:.5 D5:.5 E5:.5! D5:1 B4:.5 | D5:1! B4:.5 D5:.5 G#5:.5! E5:1 D5:.5 | E5:1! C#5:.5' E5:1! C#5:.5' E5:.5 G5:.5 | F#5:.5 A5:.5 D5:.5 F#5:1! A5:1 C6:.5 | B5:1! A5:.5 G5:.5 E5:.5! D5:1 B4:.5 | D5:.5 E5:.5 G#5:.5 B5:1! D6:1 B5:.5 | A5:1! G5:.5 E5:.5 F#5:1 D5:.5 E5:.5 | G5:1.5! D5:.5' G5:1!' r:1"
block(c, 'cl cl2 cl2', 9, S1, '.74>.84', gap=3)
c.p('tpt', 9, "r:3 B4:.5!' r:.5 | r:3 D5:.5!' r:.5 | r:4 | r:2 r:.5 A4:.5' C5:.5' D5:.5!' | r:3 D5:.5!' r:.5 | r:4 | r:4 | r:3 Ab5:1!~", .7); c.p('tpt2', 9, "r:3 [G4,E4]:.5!' r:.5 | r:3 [G#4,E4]:.5!' r:.5 | r:4 | r:2 r:.5 F#4:.5' A4:.5' A4:.5!' | r:3 [B4,G4]:.5!' r:.5 | r:4 | r:4 | r:3 [F5,D5]:1!", .62)
c.p('tbn', 9, "r:3 D4:.5!' r:.5 | r:3 D4:.5!' r:.5 | A3:2^ C#4:1 E4:1 | D4:1.5 C4:.5 A3:.5' F#3:.5' D3:1' | r:3 D4:.5!' r:.5 | G#3:2^ B3:1 D4:1 | C#4:2 C4:2 | B3:1' r:2 D4:1!^", .68)
# ---- 17
G = "G5:3! Bb5:1 | Eb6:3 D6:1 | D6:2 Bb5:1 C6:1 | D6:4 | Eb6:3! D6:.5 C6:.5 | F6:2 Eb6:1 C6:1 | D6:3 Bb5:1 | A5:2 C6:1 F#5:1"
c.p('vln1', 17, G, '.76>.84>.88'); c.p('vln2', 17, G, '.7>.78>.8', tr=-12); c.p('hn', 17, G, '.66>.76', tr=-24); c.p('fl', 17, G, .56, tr=0)
comp(c, 'vla', 17, 24, ['x.xxx.xx', 'x.xxxxxx'], 'Bb3', 'G4', 2, .56, ln=.4, art='spic'); comp(c, 'vc', 17, 24, ['x.xxx.xx', 'x.xxxxxx'], 'Eb3', 'Bb3', 1, .58, ln=.4, art='spic')
c.p('tpt', 18, "r:1 G4:.5' Bb4:.5' Eb5:1!' r:1 | r:4 | r:1 F4:.5' Bb4:.5' D5:1!' r:1 | r:4 | r:1 A4:.5' C5:.5' Eb5:1!' r:1 | r:1 F4:.5' Bb4:.5' D5:.5!' F5:.5' D5:.5!' Bb4:.5' | r:2 A4:.5' C5:.5' D5:.5!' F#5:.5!'", .7); c.p('tbn', 17, "Eb3:2^ G3:2 | Bb3:3 G3:1 | F3:2 D3:2 | F3:1 Bb3:1 A3:1 Ab3:1 | G3:2 Eb3:2 | A3:2^ C4:2 | Bb3:2 F3:2 | F#3:1' A3:1' C4:1' D4:1!^", .68); c.p('tbn2', 17, "Bb2:4= | Eb3:4= | D3:4= | D3:4= | C3:4= | C3:4= | D3:4= | D3:2 F#3:2", .5)
c.p('cl', 18, "r:1.5 Bb5:.5 G5:.5 Bb5:.5 D6:.5 Bb5:.5 | r:4 | r:.5 F5:.5 Bb5:.5 D6:.5 F6:.5! D6:.5 Bb5:.5 F5:.5 | r:4 | r:4 | r:1.5 F5:.5 A5:.5 Bb5:.5 D6:.5 F6:.5 | F#6:.5 D6:.5 C6:.5 A5:.5 F#5:.5 D5:.5 C5:.5 A4:.5".replace('D6:.5 Bb5:.5 | r:4 | r:.5', 'Eb6:.5 Bb5:.5 | r:4 | r:.5').replace('A5:.5 Bb5:.5 D6', 'Bb5:.5 C6:.5 D6'), .56)
# ---- 25: the lift. In C it goes: five more, five more, five more min-utes
U = "G4:1! E4:1' G4:1! E4:1' | A4:.5! G4:1 E4:.5' Bb4:2^"; L = "E4:1! C4:1' E4:1! C4:1' | F4:.5! E4:1 C4:.5' G4:2"; W = "C4:1! G3:1' C4:1! G3:1' | C4:.5! C4:1 G3:.5' E4:2^"
for i in range(7):
    b, k = 25 + 2 * i, -4 + i; d = .60 + .04 * i
    c.p('bn', b, move(U, k), d, tr=-12); c.p('cl', b, move(U, k), d - .04); c.p('bcl', b, move(W, k), d - .06, tr=-12)
    if i >= 1: c.p('tbn', b, move(W, k), d)
    if i >= 2: c.p('hn', b, move(L, k), d - .02, tr=0 if i < 5 else -12); c.p('xyl', b, move(U, k), d - .1, tr=12)
    if i >= 3: c.p('tpt2', b, move(L, k), d)
    if i >= 4: c.p('tpt', b, move(U, k), d + .04); c.p('cl2', b, move(L, k), d - .06)
    if i >= 5: c.p('picc', b, move(U, k), d - .12, tr=24)
    r = 38 + (k + 10) % 12 - 0; r = 36 + k; c.p('vc', b, f"[{nn(48 + k)},{nn(55 + k)}]:8", d - .16, art='trem'); c.p('vla', b, f"[{nn(58 + k)},{nn(64 + k)}]:8", d - .16, art='trem')
    c.p('vln1', b, f"{nn(72 + k)}:4 {nn(76 + k)}:4" if i % 2 == 0 else f"{nn(76 + k)}:4 {nn(70 + k + 12)}:4", d - .1, art='trem'); q = nn(36 + k); q2 = nn(31 + k) if 31 + k >= 28 else nn(43 + k); c.p('cbp', b, f"{q}:1 {q2}:1 {q}:1 {q2}:1 | {q}:1 {q2}:1 {q}:1 {nn(37 + k)}:1", d + .06); c.p('tba', b, f"{q}:.6 r:3.4 | {q}:.6 r:1.4 {q}:.6 r:1.4", d)
top = "Bb4:1! G4:1' Bb4:1! G4:1' "
for p, t, d in (('tpt', "Bb5:.5!' r:.5 Bb5:.5!' r:.5 G5:.5!' Bb5:.5!' r:1", .92), ('tpt2', "[G5,Db5]:.5!' r:.5 [G5,Db5]:.5!' r:.5 [Eb5,Bb4]:.5!' [G5,Db5]:.5!' r:1", .84), ('tbn', "Db4:.5!' r:.5 Db4:.5!' r:.5 Bb3:.5!' Db4:.5!' r:1", .88), ('hn', "G3:.5!' r:.5 G3:.5!' r:.5 G3:.5!' G3:.5!' r:1", .8), ('cl', "Db6:.5!' r:.5 Db6:.5!' r:.5 Bb5:.5!' Db6:.5!' r:1", .74), ('picc', "Bb6:.5!' r:.5 Bb6:.5!' r:.5 G6:.5!' Bb6:.5!' r:1", .7), ('tba', "Eb2:.5!' r:.5 Eb2:.5!' r:.5 Eb2:.5!' Eb2:.5!' r:1", .86), ('cbp', "Eb2:.5! r:.5 Eb2:.5! r:.5 Eb2:.5! Eb2:.5! r:1", .84)): c.p(p, 39, t, d)
c.p('vln1', 39, "r:3 Bb5:5", '.4>.62', art='trem'); c.gliss('slw', 40, 0, 1.6, 'Eb5', 'Eb6', .5); c.p('xyl', 40, "r:3 Bb5:.5' Db6:.5'", .7)
# ---- 41: down
c.p('tpt', 41, T(3, "F5:1.5! C5:.5' F5:1!' r:1"), '.88>.94'); under(41, T(3), .74)
c.p('vln1', 41, "C6:3= Eb6:1 | F6:2= Eb6:2 | D6:3= C6:1 | Db6:2= Eb6:2 | Eb6:4= | F6:2= A5:1 C6:1 | D6:2 Db6:2 | C6:2 B5:2", '.8>.88'); c.p('vln2', 41, "Ab5:3= C6:1 | C6:2= A5:2 | Bb5:3= Ab5:1 | G5:2= Bb5:2 | C6:4= | C6:2= F5:1 A5:1 | Bb5:2 Bb5:2 | Ab5:2 G#5:2", '.7>.78'); c.p('picc', 41, "C7:3 Ab6:.5 C7:.5 | A6:2 r:2 | F6:.5 Ab6:.5 Bb6:.5 D7:.5 r:2 | r:2 G6:.5 Bb6:.5 Db7:.5 Eb7:.5 | Eb7:2~ C7:1 Ab6:1 | A6:1 C7:1 Eb7:2~ | D7:1 Bb6:1 Db7:1 Bb6:1 | C7:1.5! Ab6:.5' E7:1!' r:1", .56)
CL = "C6:.5! Eb6:.5 C6:.5 Ab5:.5 Eb5:.5 Ab5:.5 C6:.5 Eb6:.5 | F6:.5! Eb6:.5 C6:.5 A5:.5 F5:.5 A5:.5 C6:.5 Eb6:.5 | D6:.5! F6:.5 D6:.5 Bb5:.5 Ab5:.5 F5:.5 Ab5:.5 Bb5:.5 | Db6:.5! Bb5:.5 G5:.5 Eb5:.5 G5:.5 Bb5:.5 Db6:.5 Eb6:.5 | C6:1.5! Eb6:.5 C6:.5 Ab5:.5 F5:.5 Eb5:.5 | F5:.5 A5:.5 C6:.5 Eb6:.5 F6:1! Eb6:.5 C6:.5 | D6:.5 Bb5:.5 F5:.5 D5:.5 Eb5:.5 G5:.5 Bb5:.5 Db6:.5 | "
c.p('cl', 41, CL + "C6:1.5! Ab5:.5' G#5:.5 B5:.5 D6:.5 E6:.5", .62)
TB = "r:1 Eb3:1^ Ab3:2 | A3:2^ C4:1 F3:1 | Bb3:1.5 D4:.5 F4:1 D4:1 | Eb4:1 Db4:1 Bb3:2^ | Ab3:1 C4:1 Eb4:2^ | F4:1 Eb4:1 C4:1 A3:1 | Bb3:1 D4:1 Db4:1 Bb3:1 | "
c.p('tbn', 41, TB + "C4:1.5! Ab3:.5' B3:1!' E3:1^", .78); hold(c, ['tbn2', 'hn'], 41, 47, 'Ab3', 'Eb4', .5)
# ---- 49: up a semitone, everybody has it
c.p('tpt', 49, T(4), '.92>.98'); under(49, T(4), .8); c.p('vln1', 49, T(4), '.86>.92'); c.p('vln2', 49, T(4), '.84>.9'); c.p('cl', 49, move(CL, 1) + "A5:1.5! C#6:.5' A5:1!' r:1", .66); c.p('picc', 49, move("C6:1! A5:1' D6:.5! C6:1.5 | C6:1! A5:1' F#6:.5! D6:1.5~ | D6:1! B5:.5' D6:1! B5:.5' D6:1!' | E6:1! C6:.5' E6:1! G6:1.5~ | C6:1! A5:1' D6:.5! C6:1.5 | C6:1! A5:1' F#6:.5! A6:1.5~ | G6:1! F6:.5 D6:.5 E6:1! C6:.5 D6:.5 | F6:1.5! C6:.5' F6:1!' r:1", 4), .62)
hero = "E3:2! C#3:2 | F#3:1! E3:3 | F#3:2 A3:2 | G#3:2 D4:2 | E4:2! C#4:2 | F#4:1! E4:3^ | D#4:2 D4:2 | C#4:1.5! A3:.5' E3:1!' r:1"          # the hook twice as slow, underneath
c.p('hn', 49, hero, .84); c.p('tbn', 49, hero, .82); c.p('vc', 49, hero, .7)
# ---- 57: the band shouts back
Q = "F#5:3!~ E5:1 | F#5:1! A5:1 C6:1! A5:1 | E5:1! C#5:1' F#5:.5! E5:1.5 | E5:1! C#5:1' A#5:.5! F#5:1.5~ | F#5:1! D#5:.5' F#5:1! D#5:.5' F#5:1!' | G#5:1! E5:.5' G#5:1! B5:1.5~ | A5:.5!' r:1 A5:.5!' r:1 A5:1!~ | C#6:3!~ r:1"
c.p('tpt', 57, Q, .92); under(57, Q, .78); c.p('vln1', 57, "A5:.5 D6:.5 F#6:.5 D6:.5 A5:.5 D6:.5 F#6:.5 D6:.5 | A5:.5 C6:.5 D#6:.5 C6:.5 A5:.5 C6:.5 D#6:.5 F#6:.5 | E6:3 C#6:1 | C#6:3 A#5:1 | B5:3 A5:1 | B5:2 D6:2 | C#6:4 | G5:3 E5:1", '.7>.8'); c.p('vln2', 57, "F#5:4= | F#5:4= | C#6:3 A5:1 | A#5:3 E5:1 | D#5:3 F#5:1 | G#5:2 B5:2 | A5:4 | E5:3 C#5:1", .68)
c.p('cl', 57, "r:2 A5:.5 D6:.5 F#6:.5 D6:.5 | r:2 C6:.5 D#6:.5 F#6:.5 D#6:.5 | r:2.5 E6:.5 C#6:.5 A5:.5 | r:2.5 E6:.5 C#6:.5 A#5:.5 | r:3 D#6:.5 F#6:.5 | r:2.5 E6:.5 D6:.5 B5:.5 | C#6:.5!' A5:.5 C#6:.5 E6:.5!' C#6:.5 A5:.5 E6:1! | G6:.5 E6:.5 C#6:.5 A5:.5 G5:.5 E5:.5 C#5:.5 A4:.5".replace('G6:.5 E6', 'E6:.5 E6').replace('E6:.5 E6:.5 C#6', 'E6:.5 C#6:.5 D6:.5 C#6:.5 A5', 1).replace('C#6:.5 A5:.5 A5:.5 G5:.5 E5:.5 C#5:.5 A4:.5', 'C#6:.5 A5:.5 G5:.5 E5:.5 C#5:.5'), .66)
c.p('tbn', 57, "D3:1! A3:1 D4:2^ | D#4:2^ C4:1 A3:1 | C#4:1 A3:1 E3:2^ | F#3:1 A#3:1 C#4:2^ | B3:1 A3:1 F#3:1 D#3:1 | E3:1 G#3:1 B3:1 D4:1 | C#4:.5!' r:1 C#4:.5!' r:1 A3:1!^ | G3:1! A3:1 C#4:1!^ r:1", .8); hold(c, ['tbn2', 'hn'], 57, 62, 'G#3', 'E4', .56)
# ---- 65: brakes
K = "E5:1! C5:.5' E5:1! C5:.5' E5:1' | F#5:1! D5:.5' F#5:1! A5:1.5 | G5:1! Eb5:.5' G5:1! Eb5:.5' G5:1' | F#5:.5!' r:1 A5:.5!' C6:1!~ r:1"
c.p('cl', 65, K, .78); c.p('xyl', 65, K.replace('~', ''), .7, tr=12); c.p('tpt', 65, "r:4 | r:4 | r:3 Bb4:1!^ | A4:.5!' r:1 C5:.5!' F#5:1!~ r:1", .76); c.p('tpt2', 67, "r:3 G4:1! | F#4:.5!' r:1 F#4:.5!' A4:1! r:1", .68); c.p('tbn', 65, "A3:1 G3:1 E3:1 C3:1 | D3:1 F#3:1 A3:1 C4:1 | Bb3:1 G3:1 Eb3:1 Db3:1 | D3:.5!' r:1 D3:.5!' A3:1!^ r:1", .76); c.p('cl2', 65, "C5:1! A4:.5' C5:1! A4:.5' C5:1' | D5:1! C5:.5' D5:1! F#5:1.5 | Eb5:1! Db5:.5' Eb5:1! Db5:.5' Eb5:1' | D5:.5!' r:1 F#5:.5!' A5:1! r:1", .66)
c.p('vln1', 65, "C6:4 | C6:4 | Bb5:4 | A5:.5!' r:1 A5:.5!' A5:2=", '.6>.76', art='trem')
# ---- the engine room
bassline(c, 'cbp', 1, 24, 'four', 'E1', 'D3', .76, ln=.86, own={8: "G2:1 D2:1 G2:1 F#2:1", 16: "G2:1 D2:1 G2:1 Bb1:1", 24: "D2:1 A1:1 C2:1 A1:1"}); bassline(c, 'cbp', 41, 68, 'four', 'E1', 'D3', .82, ln=.86, own={48: "Ab2:1 Eb2:1 E2:1 G#2:1", 56: "A2:1 E2:1 C#2:1 E2:1", 63: "A2:.5! r:1 A2:.5! r:1 A2:1!", 64: "A2:1 G2:1 E2:1 C#2:1", 68: "D2:.5! r:1 D2:.5! F#2:1! r:1"})
bassline(c, 'tba', 17, 23, 'two', 'F1', 'C3', .66, ln=.7); bassline(c, 'tba', 41, 62, 'two', 'F1', 'C3', .72, ln=.7)
comp(c, 'bjo', 1, 24, 'xXxX', 'G3', 'E5', 4, .44, ln=.55); comp(c, 'bjo', 41, 62, 'xXxX', 'G3', 'E5', 4, .5, ln=.55); comp(c, 'pno', 1, 16, ['..x...x.', '.x-..x..', '..xx....', '...x..x.'], 'G3', 'G4', 4, .5, ln=.4); comp(c, 'pno', 41, 62, ['.x-..x..', '..x...x.', '...x..x.', '..xx..x.'], 'A3', 'A4', 4, .56, ln=.4)
sw = {'bd': 'x...x...', 'hho': 'x...x...', 'hh': '..xx..xx', 'sn': '..X..oX.'}
c.grid(1, 7, .5, {**sw}, .56); c.grid(8, 1, .5, {'bd': 'x...x...', 'chk': 'X...X...', 'sn': '....X.xx', 'tomh': '.....x..'}, .64); c.grid(9, 7, .5, {'bd': 'x...x...', 'ride': 'x.xxx.xx', 'sn': '..x..oxo', 'hh': '..x...x.'}, .54); c.grid(16, 1, .5, {'bd': 'x...x...', 'sn': 'x..xoXX.', 'chk': '.....XX.'}, .64)
c.grid(17, 8, .5, {'bd': 'x...x...', 'sn': 'x.xxX.xx', 'toml': 'x...x...', 'cym': 'X...............................'}, .52); c.grid(24, 1, .5, {'sn': '....rrrr'}, .6)
c.grid(25, 14, 1, {'clack': 'XxXx'}, .56, swell=.12); c.grid(25, 4, .5, {'tomf': 'x...x...', 'hh': 'x.x.x.x.'}, .46); c.grid(29, 4, .5, {'tomf': 'x...x.x.', 'hh': 'x.xxx.xx', 'sn': 'o...o...'}, .5); c.grid(33, 4, .5, {'tomf': 'x.x.x.x.', 'hh': 'x.xxx.xx', 'sn': 'o.x.o.xx', 'bd': 'x...x...'}, .54); c.grid(37, 2, .5, {'tomf': 'x.x.x.x.xxxxxxxx', 'sn': 'x.xxx.xxrrrrrrrr', 'bd': 'x.x.x.x.x.x.x.x.'}, .6, swell=.12)
c.grid(39, 1, .5, {'sn': 'X.X.XX..', 'chk': 'X.X.XX..', 'bdb': 'X.......', 'bd': '..X.XX..'}, .72); c.grid(40, 1, .5, {'clack': 'x...x...'}, .62); c.grid(40, 1, .5, {'sn': '......XX', 'bd': '......XX'}, .72); c.hit('swells', 41, 0, .7)
hot = {'bd': 'x...x...', 'hho': 'x...x...', 'hh': '..xx..xx', 'sn': '..X..oX.', 'ride': 'x.xxx.xx'}
c.grid(41, 7, .5, hot, .62); c.grid(48, 1, .5, {'bd': 'x...x...', 'sn': 'x..xX.rr', 'chk': 'X...X...', 'tomh': '.xx..x..'}, .68); c.grid(49, 7, .5, hot, .66); c.grid(56, 1, .5, {'bd': 'x...x...', 'sn': 'x.xxX.XX', 'toml': '.x...x..', 'chk': '....X...'}, .7); c.grid(57, 6, .5, hot, .64); c.grid(63, 1, .5, {'bd': 'X..X..X.', 'sn': 'X..X..X.', 'chk': 'X..X..X.'}, .74); c.grid(64, 1, .5, {'sn': '..xxxxrr', 'tomh': 'xx......', 'toml': '..x.x...', 'bd': 'x...x...'}, .66)
c.grid(65, 3, .5, {'bd': 'x...x...', 'sn': '..x...x.', 'hh': 'x.xxx.xx', 'wb': 'x..x..x.', 'clack': 'x...x...'}, .54); c.grid(68, 1, .5, {'bd': 'X..XX...', 'chk': 'X..XX...', 'sn': 'X..XX.rr'}, .7)
for b, d in ((1, .66), (41, .95), (49, .9), (57, .8)): c.hit('crash', b, 0, d)
c.hit('bdb', 41, 0, 1.); c.hit('bdb', 49, 0, .9); c.p('timp', 37, "D3:1 D3:1 D3:1 D3:1 D3:.5 D3:.5 D3:.5 D3:.5 D3:.5 D3:.5 D3:.5 D3:.5 | Eb3:1!", '.5>.8'); c.p('timp', 41, "Ab2:1! r:3", .9); c.p('timp', 49, "A2:1! r:3", .85); c.p('glk', 49, move("C6:1! A5:1 D6:.5! C6:1.5 | C6:1! A5:1 F#6:.5! D6:1.5", 4), .56); c.gliss('slw', 41, .5, 2.6, 'Ab6', 'Ab4', .5)

# BIG TOP. A circus galop in A flat, 2/4, as fast as a brass band can: the tune at twice its speed.
# 1 cornets, then piccolo and clarinets run round it | 17 the lions: low brass in F minor, screams from the woodwind | 33 the tune | 41 trio in D flat: the same hook four times as slow, sung by euphonium and horns, piccolo filigree from 57 | 73 dogfight | 81 all of it, and from 89 the hook at two speeds at once
from common import *
c = cue('bigtop', 160, 96, 2, pulse=160, perbar=2, title='Big Top', key='Ab', rt=.9, size=1.2, dr=8.5, goal=2, mix=dict(hn2=4, picc=2, tba=1, cym=2), levels=[(1, .5), (17, 0), (33, .5), (40, 0), (41, -1.6), (57, -.8), (73, 0), (80, .6), (81, 1.4), (96, 1.4)])
A = 'Ab | F7 | Bb7 | Eb7 | Ab | F7 | Bb7 Eb7 | Ab'
for b in (1, 9, 33, 81, 89): prog(c, b, A)
prog(c, 8, 'Ab:1.5 Eb7:.5'); prog(c, 16, 'Ab:1 C7:1'); prog(c, 17, 'Fm | Fm | C7 | C7 | C7/G | C7 | Fm | Fm | Bbm | Bbm | Fm/Ab | Fm | Db7 | C7 | Fm | Eb7'); prog(c, 40, 'Ab:1 Ab7:1')
prog(c, 41, 'Db | Db | Db | Db | Ab7/C | Ab7 | Ab7/Eb | Ab7 | Ab9 | Ab9 | Ab9/C | Ab7 | Db | Db | Db/Ab | Db7 | Gb | Gb | Gbm6 | Gbm6 | Db/Ab | Db | Bb7 | Bb7 | Eb7 | Eb7 | Ab7 | Ab7 | Db | Db | Db | Db7')
prog(c, 73, 'Eb7 | Eb7 | Eo7 | Eo7 | Fm7 | F#o7 | Eb7/G | Eb7'); prog(c, 96, 'Ab:1 Eb7:1')
c.lead = {1: 'tpt', 9: 'tpt', 17: 'tbn bn', 33: 'tpt', 41: 'eup cl hn', 73: 'tbn tpt cl', 81: 'tpt'}
def s(t): return ' '.join(x if x == '|' else x + ':.25' for x in t.split())
H = "Eb5:.5! C5:.5' F5:.25! Eb5:.75"
def T(e): return f"{H} | Eb5:.5! C5:.5' A5:.25! F5:.75 | F5:.5! D5:.25' F5:.5! D5:.25' F5:.5' | G5:.5! Eb5:.25' G5:.5! Bb5:.75 | {H} | Eb5:.5! C5:.5' A5:.25! C6:.75~ | Bb5:.5! Ab5:.25 F5:.25 G5:.5! Eb5:.25 F5:.25 | {e}"
end = "Ab5:.75! Eb5:.25' Ab5:.5!' r:.5"
for b, d in ((1, .78), (9, .8), (33, .84), (81, .9), (89, .92)): c.p('tpt', b, T(end), d)
def third(b, d): block(c, 'tpt2 tpt2', b, T(end).replace('~', ''), d, gap=3); 
for b, d in ((1, .5), (33, .56), (81, .62), (89, .66)):
    k = len(c.ev); block(c, 'tpt tpt2', b, T(end).replace('~', ''), d + .1, gap=3); c.ev = c.ev[:k] + [e for e in c.ev[k:] if e['part'] == 'tpt2']          # second cornet, in thirds and sixths under the first
c.p('cl', 1, T(end).replace('~', ''), .6); c.p('picc', 1, "r:2 | r:1.25 C7:.25' A6:.25' C7:.25' | r:2 | r:1.25 Eb7:.25' Db7:.25' Bb6:.25' | r:2 | r:1.25 A6:.25' C7:.25' Eb7:.25' | r:2 | r:1 " + s("Eb6 G6 Bb6 Db7"), .6)
R = [s("Eb6 F6 Eb6 C6 Ab5 C6 Eb6 Ab6"), s("A6 G6 F6 Eb6 C6 Eb6 F6 A6"), s("Bb6 Ab6 F6 D6 Bb5 D6 F6 Ab6"), s("G6 Bb6 G6 Eb6 Db6 Eb6 G6 Bb6"), s("C7 Bb6 Ab6 Eb6 C6 Eb6 Ab6 C7"), s("A6 C7 A6 F6 Eb6 F6 A6 C7"), s("D7 Bb6 Ab6 F6 G6 Eb6 Db6 Bb5"), "C6:.5' Ab6:.5!' " + s("G6 E6 C6 Bb5")]
RE = R[:7] + ["C6:.5' Ab6:.5!' " + s("Eb6 G6 Bb6 Db7")]
c.p('picc', 9, ' | '.join(R), .66); c.p('cl', 9, ' | '.join(R), .58, tr=-12); c.p('picc', 33, ' | '.join(R[:7]) + " | C6:.5' Ab6:.5!' r:1", .66); c.p('cl', 33, ' | '.join(R[:7]) + " | C6:.5' Ab6:.5!' r:1", .58, tr=-12)
c.p('tbn', 1, "Ab3:.5' r:1.5 | r:1 A3:1^@.6 | Bb3:.5' r:1.5 | r:1 G3:1^@.6 | Ab3:.5' r:1.5 | r:1 C4:1^@.64 | D4:1 Db4:1 | C4:.5' C4:.25' Ab3:.25' Eb3:.5!' r:.5", .62)
c.p('tbn', 9, "r:1 Eb3:.5 Ab3:.5 | A3:1^ F3:.5' Eb3:.5' | D3:.5 F3:.5 Bb3:1^ | G3:1 Eb3:.5' Db3:.5' | C3:.5 Eb3:.5 Ab3:1^ | A3:1^ C4:.5' Eb4:.5' | D4:.5 Bb3:.5 G3:.5 Eb3:.5 | Ab3:.5' Eb3:.5' C3:1^", .7)
# ---- 17: the lions
lion = "F3:.5!' Ab3:.5' C4:1! | F3:.5 E3:.25 F3:.25 Ab3:1^ | E3:.5!' G3:.5' Bb3:1! | G3:.5 F#3:.25 G3:.25 C4:1^ | Bb3:.5' G3:.5' E3:.5' G3:.5' | C4:.5! Bb3:.5 G3:.5 E3:.5 | F3:.5! Ab3:.25 G3:.25 F3:.5 C3:.5 | F3:1!' r:1 | Bb3:.5!' Db4:.5' F4:1! | Bb3:.5 A3:.25 Bb3:.25 Db4:1^ | Ab3:.5!' C4:.5' F4:1! | C4:.5 Bb3:.25 C4:.25 F3:1^ | B3:.5! Ab3:.5 F3:.5 Ab3:.5 | G3:.5! E3:.5 C3:1^ | F3:.5!' C4:.5' F3:.5!' r:.5 | Eb3:.5' G3:.5' Bb3:.5' Db4:.5'"
c.p('tbn', 17, lion, '.8>.84>.86'); c.p('bn', 17, lion, .7); c.p('eup', 17, lion, .66, tr=-12) if False else c.p('hn', 17, lion, .6)
c.p('picc', 17, "r:2 | r:1 " + s("C7 B6 Bb6 A6") + " | r:2 | r:1 " + s("Bb6 A6 Ab6 G6") + " | r:2 | " + s("E6 F6 G6 Ab6 Bb6 C7 Db7 E7") + " | F7:1! r:1 | r:.5 " + s("C6 Db6 Eb6 F6 G6 Ab6") + " | Bb6:.5!' r:1.5 | r:1 " + s("Db7 C7 Bb6 A6") + " | r:2 | r:1 " + s("C7 B6 Bb6 Ab6") + " | r:.5 " + s("Ab6 B6 r Ab6 B6 r").replace('r:.25', 'r:.25') + " | r:.5 " + s("G6 Bb6 r G6 Bb6 r") + " | Ab6:.5' C7:.5' F6:.5' r:.5 | " + s("G6 F6 Eb6 Db6 Bb5 Db6 Eb6 G6"), .7)
c.p('cl', 17, "r:2 | r:1 " + s("Ab5 G5 Gb5 F5") + " | r:2 | r:1 " + s("G5 F#5 F5 E5") + " | r:2 | " + s("G5 Ab5 Bb5 C6 Db6 E6 F6 G6").replace('F6:.25 G6:.25', 'E6:.25 Db6:.25') + " | C6:1! r:1 | r:.5 " + s("Ab4 Bb4 C5 Db5 Eb5 F5") + " | F5:.5!' r:1.5 | r:1 " + s("Bb5 A5 Ab5 G5") + " | r:2 | r:1 " + s("Ab5 G5 Gb5 F5") + " | r:.5 " + s("F5 Ab5 r F5 Ab5 r") + " | r:.5 " + s("E5 G5 r E5 G5 r") + " | F5:.5' Ab5:.5' C5:.5' r:.5 | " + s("Bb5 Ab5 G5 F5 Db5 F5 G5 Bb5"), .62)
c.p('tpt', 21, "r:.5 E5:.5' r:.5 E5:.5' | r:.5 E5:.5' G5:.5' Bb5:.5' | Ab5:1!^ r:1 | r:2 | r:.5 F5:.5' r:.5 F5:.5' | r:.5 F5:.5' r:.5 F5:.5' | r:.5 F5:.5' r:.5 F5:.5' | r:.5 C5:.5' r:.5 C5:.5' | F5:.5!' r:.25 F5:.5!' r:.25 F5:.5!' | E5:.5!' r:.25 E5:.5!' r:.25 G5:.5!' | F5:.5!' Ab5:.5!' C5:.5!' r:.5 | Bb4:.5' Db5:.5' Eb5:.5' G5:.5'", .62)
# ---- 41: the trio
trio = "Ab4:1! F4:1 | Bb4:.5! Ab4:1.5 | Ab4:1 F4:1 | Db5:2 | C5:1.5 Bb4:.5 | Ab4:1 Gb4:1 | Eb4:2= | Eb4:1 r:1 | Bb4:1! Gb4:1 | C5:.5! Bb4:1.5 | Bb4:1 Gb4:1 | Eb5:2 | Db5:1.5 C5:.5 | Bb4:1 Ab4:1 | F4:2 | Ab4:1 B4:1 | Bb4:1.5 A4:.5 | Bb4:1 Db5:1 | A4:2 | Eb5:1.5 Db5:.5 | Ab4:1! F4:1 | Bb4:.5! Ab4:1.5 | Ab4:1 F4:1 | D5:.5! F5:1.5^ | Eb5:1.5 Db5:.5 | Bb4:1 G4:1 | C5:1.5 Bb4:.5 | Gb4:1 Eb4:1 | Db5:2= | Db5:1.5 r:.5 | F4:.5' Ab4:.5' Db5:.5' F5:.5' | F5:1!' r:1"
c.p('eup', 41, trio, '.6>.66>.7>.74>.7', tr=-12); c.p('hn', 41, trio, '.5>.56>.62>.56', tr=-12); c.p('cl', 41, trio, '.56>.62>.68>.7')
c.p('tbn', 41, "Db3:2 | Db3:2 | F3:1 Ab3:1 | F3:2 | Gb3:2 | Gb3:1 Eb3:1 | C3:1 Eb3:1 | Gb3:1.5 r:.5 | Eb3:2 | Eb3:1 Gb3:1 | Ab3:2 | Gb3:1 C4:1 | Ab3:2 | F3:1 Ab3:1 | Db4:1 C4:1 | B3:2^ | Db4:1.5 C4:.5 | Db4:1 Bb3:1 | A3:2 | Gb3:1 A3:1 | F3:2 | Db4:2 | D4:2^ | Ab3:1 D4:1 | Db4:1.5 Bb3:.5 | G3:1 Bb3:1 | Gb3:1 Ab3:1 | C4:1 Gb3:1 | F3:1 Ab3:1 | F3:1.5 r:.5 | F3:1 Ab3:1 | B3:1^ r:1", '.46>.52>.6', tr=0)
c.p('fl', 48, "r:.5 " + s("Eb5 F5 Gb5 Ab5 C6 Eb6") + " | r:2 | r:2 | r:2 | r:2 | r:2 | r:2 | r:.5 " + s("F5 Ab5 Db6 F6 Ab6 F6") + " | r:1 " + s("Ab6 F6 Eb6 B5"), .5)
F = ["Db6 r Bb5 Db6 Gb6 Db6 Bb5 Db6", "F6 Gb6 F6 Db6 Bb5 Db6 Gb6 Bb6", "A6 Gb6 Eb6 Db6 A5 Db6 Eb6 Gb6", "A6 r A6 Gb6 Eb6 Gb6 A6 Db7", "Ab6 r F6 Ab6 Db6 F6 Ab6 Db7", "Ab6 F6 Db6 F6 Ab6 Db7 Ab6 F6", "F6 r D6 F6 Bb6 F6 D6 F6", "Ab6 F6 D6 F6 Ab6 Bb6 Ab6 F6", "G6 r Eb6 G6 Bb6 G6 Eb6 G6", "Bb6 G6 Eb6 G6 Bb6 Db7 Bb6 G6", "Ab6 r Gb6 Eb6 C6 Eb6 Gb6 Ab6", "C7 Ab6 Gb6 Eb6 C6 Eb6 Gb6 C7", "Db7 Ab6 F6 Ab6 Db7 Ab6 F6 Ab6"]
c.p('picc', 57, ' | '.join(s(x) for x in F) + " | F6:.5' Ab6:.5' Db7:.5!' r:.5 | " + s("Db6 F6 Ab6 F6 Db6 F6 Ab6 Db7") + " | B6:.5!' r:1.5", .62)
# ---- 73: dogfight
c.p('tbn', 73, "Bb3:.5!' A3:.25 Ab3:.25 G3:.5' r:.5 | r:1 Eb3:1!^ | Db4:.5!' C4:.25 B3:.25 Bb3:.5' r:.5 | r:1 E3:1!^ | F3:.5!' Ab3:.5' C4:1!^ | F#3:.5!' A3:.5' C4:1!^ | G3:.5!' Bb3:.5' Db4:.5!' Eb4:.5' | Eb3:1!^ G3:1!^", '.8>.9')
c.p('tpt', 73, "r:1 Eb5:.25' Eb5:.25' Eb5:.5!' | G5:1!~ r:1 | r:1 E5:.25' E5:.25' E5:.5!' | G5:1!~ r:1 | r:1 Ab5:1!~ | r:1 A5:1!~ | Bb5:.5!' Bb5:.25' Bb5:.25' Bb5:.5!' Bb5:.5' | Bb5:.5!' G5:.5!' Bb5:.5!' Db6:.5!'".replace("Db6", "C6").replace("C6:.5!'", "Bb5:.5!'"), '.74>.88')
c.p('picc', 73, "r:1 " + s("Bb6 A6 Ab6 G6") + " | " + s("Eb6 F6 G6 Ab6 Bb6 C7 Db7 Eb7") + " | r:1 " + s("Db7 C7 B6 Bb6") + " | " + s("E6 F#6 G6 A6 Bb6 C7 Db7 E7") + " | F7:.5!' r:.5 " + s("C7 Ab6 F6 Ab6") + " | F#6:.5!' r:.5 " + s("C7 A6 F#6 A6") + " | " + s("G6 Bb6 Db7 Bb6 G6 Bb6 Db7 Bb6") + " | " + s("Eb6 F6 G6 Ab6 Bb6 C7 Db7 Eb7"), '.66>.76'); c.p('cl', 73, "r:1 " + s("Bb5 A5 Ab5 G5") + " | " + s("Eb5 F5 G5 Ab5 Bb5 C6 Db6 Eb6") + " | r:1 " + s("Db6 C6 B5 Bb5") + " | " + s("E5 F#5 G5 A5 Bb5 C6 Db6 E6") + " | C6:.5!' r:.5 " + s("Ab5 F5 C5 F5") + " | C6:.5!' r:.5 " + s("A5 F#5 C5 F#5") + " | " + s("Bb5 G5 Eb5 G5 Bb5 G5 Eb5 G5") + " | " + s("Eb5 F5 G5 Ab5 Bb5 C6 Db6 Eb6"), '.6>.72')
# ---- 81: all of it
c.p('picc', 81, ' | '.join(RE), .74); c.p('cl', 81, ' | '.join(RE), .66, tr=-12); c.p('picc', 89, ' | '.join(RE), .78); c.p('cl', 89, ' | '.join(RE), .7, tr=-12)
c.p('tbn', 81, "r:1 Eb3:.5 Ab3:.5 | A3:1^ F3:.5' Eb3:.5' | D3:.5 F3:.5 Bb3:1^ | G3:1 Eb3:.5' Db3:.5' | C3:.5 Eb3:.5 Ab3:1^ | A3:1^ C4:.5' Eb4:.5' | D4:.5 Bb3:.5 G3:.5 Eb3:.5 | Ab3:.5' Eb3:.5' C3:1^", .8)
big = "Eb4:1! C4:1 | F4:.5! Eb4:1.5 | D4:1 F4:1 | Db4:1 Bb3:1 | Eb4:1! C4:1 | F4:.5! Eb4:1.5^ | D4:1 Db4:1 | C4:1! Bb3:1"
c.p('tbn', 89, big, .88); c.p('hn', 89, big, .78); c.p('eup', 89, big, .74); c.p('hn', 81, "C4:1 Ab3:1 | A3:2 | Ab3:1 D4:1 | Db4:2 | C4:1 Eb4:1 | Eb4:2^ | D4:1 Bb3:1 | C4:1 r:1", .62)
# ---- the band
own = {8: "Ab2:.4 r:.1 C3:.4 r:.1 Bb2:.4 r:.1 G2:.4 r:.1", 16: "Ab2:.4 r:.6 C2:.4 r:.1 E2:.4 r:.1", 24: "F2:.4 r:.1 C2:.4 r:.1 F1:.4 r:.6", 32: "Eb2:.4 r:.1 F2:.4 r:.1 G2:.4 r:.1 Bb2:.4 r:.1", 72: "Db2:.5! r:1.5", 80: "Eb2:.4 r:.1 F2:.4 r:.1 G2:.4 r:.1 Bb2:.4 r:.1", 96: "Ab2:.4 r:.6 Eb2:.4 r:.1 G2:.4 r:.1"}
bassline(c, 'tba', 1, 96, 'two', 'F1', 'C3', .7, own=own, ln=.42)
for e in [e for e in c.ev if e['part'] == 'tba' and e['beat'] % 2 == 0 and int(e['beat'] // 2) + 1 not in own]:      # the bass band plays both beats: the fifth (or the root) on two
    s0 = at(c, e['beat'] + 1); bs, k, root, th = chord(s0); m = e['notes'][0]; q = near((root + 7) % 12 if (root + 7) % 12 in k else th, m - 3, 28, 46); q = q if q != m else near(root, m + 5, 28, 46); c.ev.append(dict(part='tba', beat=e['beat'] + 1, beats=.42, notes=[q], dyn=.64, marks='', id=c.n)); c.n += 1
for a, b, d in ((1, 16, .5), (33, 40, .52), (57, 71, .44), (73, 96, .54)): comp(c, 'hn2', a, b, '.x.x', 'Bb3', 'Ab4', 3, d, ln=.3)
comp(c, 'hn2', 17, 32, ['.x.x', '.x.x', '.x.x', '.xxx'], 'Bb3', 'Ab4', 3, .5, ln=.3); comp(c, 'tpt2', 9, 16, '.x.x', 'Eb4', 'C5', 2, .5, ln=.3); comp(c, 'hn2', 41, 56, '.x.x', 'Ab3', 'F4', 3, .4, ln=.35); comp(c, 'tpt2', 57, 71, '.x.x', 'Eb4', 'Db5', 2, .42, ln=.3)
G = 'x.xxx.xx'; G2 = 'X.xox.xxX.xxxoxx'
c.grid(1, 15, .25, {'sn': G2, 'bd': 'x...x...', 'cym': 'X.......................o.......'}, .58); c.grid(16, 1, .25, {'sn': 'X.xxrrrr', 'bd': 'x...x...', 'chk': '....X...'}, .62)
c.grid(17, 14, .25, {'sn': 'x.o.x.oo', 'bdb': 'X.......', 'toml': 'x...x...', 'chk': '........................X.......'}, .54); c.grid(31, 1, .25, {'sn': 'X...X...', 'bd': 'X...X...', 'whip': '....X...'}, .64); c.grid(32, 1, .25, {'sn': 'x.xxrrrr', 'bd': 'x...x...'}, .6)
c.grid(33, 8, .25, {'sn': G2, 'bd': 'x...x...', 'whip': '............................X...'}, .6); c.hit('cym', 33, 0, .66)
c.grid(41, 16, .25, {'sn': 'o.ooo.oo', 'bd': 'x.......', 'tri': 'x...x.x.'}, .44); c.grid(57, 14, .25, {'sn': 'x.oxo.xx', 'bd': 'x...x...', 'tri': 'x...x.x.', 'wb': '....x...'}, .5); c.grid(71, 1, .25, {'sn': 'x.x.x.x.', 'bd': 'x...x...'}, .6); c.grid(72, 1, .25, {'sn': 'X.......', 'bd': 'X.......', 'chk': 'X.......', 'cow': '....X.x.'}, .66)
c.grid(73, 7, .25, {'sn': 'X.xxoxxx', 'bdb': 'X.......', 'chk': '........X.......'}, .58, swell=.1); c.grid(80, 1, .25, {'sn': 'rrrrrrrr', 'bd': 'x.x.x.x.'}, .74); c.hit('swells', 81, 0, .7)
c.grid(81, 15, .25, {'sn': G2, 'bd': 'X...x...', 'cym': 'X...............x...............', 'whip': '............X...................'}, .64); c.grid(96, 1, .25, {'sn': 'X.xxrrrr', 'bd': 'x...x...', 'chk': 'X.......'}, .66)
for b in (81, 89): c.hit('bdb', b, 0, .95); c.hit('crash', b, 0, .8)
c.hit('crash', 1, 0, .66); c.hit('crash', 17, 0, .6); c.p('glk', 57, "r:2 | r:2 | r:2 | r:2 | Ab6:1 F6:1 | Bb6:.5 Ab6:1.5 | Ab6:1 F6:1 | D6:.5 F6:1.5", .6); c.gliss('slw', 30, 1, .9, 'C5', 'C6', .4); c.gliss('slw', 95, 1, .9, 'Eb5', 'Eb6', .5)

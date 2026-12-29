# LOVE. The tunnel of love: a lilting 6/8 in E flat, two steps to a bar, swans. Notes are counted in quavers.
# 1 the cello croons the tune an octave down, flute in the long notes | 17 violins, a strain of their own over an inner line that sinks by semitones | 33 music-box turn into G flat | 41 the whole string section, the cello sings against it
from common import *
c = cue('love', 312, 56, 6, pulse=104, perbar=2, title='Tunnel of Love', key='Eb', rt=1.5, size=1.6, dr=6.5, goal=1.5, warm=1.1, bassgrowl=.6, mix=dict(uke=6, fl=2.5, cl=2, br=3, cel=2, rim=2, vlp=3, vc=2, vla=2), levels=[(1, -.5), (17, 0), (29, 1), (33, -1.8), (39, -1), (41, 1.2), (54, 1), (56, 0)])
P = 'Eb | Cm7 | C7/G | C7 | Fm7 | Fm7/Eb | Bb7/D | Bb9 | Eb | Eb7/Db | C7 | C7/Bb | Fm7/Ab | Bb7 | Eb | '
prog(c, 1, P + 'Eb7/G'); prog(c, 17, 'Ab | Abm6 | Eb/G | F#o7 | Fm7 | Bb7 | Ebmaj7 | Eb7 | Ab | Abm6 | Gm7 | C7 | F7 | F7/A | Fm7/Bb | Bb7')
prog(c, 33, 'Gb | Gb | Gb | Eb7/G | Abm7 | Fm7b5 | Bb7 | Bb7'); prog(c, 41, P + 'Bb7')
c.lead = {1: 'croon', 17: 'vln1', 33: 'cel', 41: 'vln1 vln2'}
A = "Bb4:3 G4:3 | C5:1! Bb4:5 | Bb4:3 G4:3 | E5:1! C5:5 | C5:2 Ab4:1 C5:2 Ab4:1 | C5:3 Eb5:3 | D5:2 Bb4:1 D5:2 Bb4:1 | F5:6 | Bb4:3 G4:3 | C5:1! Bb4:5 | Bb4:3 G4:3 | E5:1! G5:5 | F5:3 Eb5:2 C5:1 | D5:3 Bb4:2 C5:1 | Eb5:6 | Eb5:3 r:3"
def croon(t): return re.sub(r'(:\d)(!?)(?= |$)', r'\1=\2', t)
c.p('croon', 1, croon(A).replace('Bb4:5=', 'Bb4:5=').replace('C5:5=', 'C5:5=^').replace('G5:5=', 'G5:5=^'), '.66>.72>.7>.76>.7>.82>.7>.6', tr=-12)
c.p('fl', 1, "r:6 | r:3 Eb5:1 G5:1 Bb5:1 | C6:3= Bb5:3= | r:3 E5:1 G5:1 Bb5:1 | Ab5:6= | Ab5:3= C6:3= | Bb5:6= | r:2 D5:1 F5:1 Ab5:1 C6:1 | Bb5:3= r:3 | r:3 Db6:1 Bb5:1 G5:1 | C6:6= | r:3 G5:1 Bb5:1 C6:1 | Eb6:3= C6:3= | D6:3= Ab5:3= | G5:1 Bb5:1 Eb6:4= | r:6", '.46>.56>.5')
c.p('cl', 1, "r:6 | r:3 C5:1 Eb5:1 G5:1 | G5:3= E5:3= | r:3 C5:1 E5:1 G5:1 | F5:6= | F5:3= Ab5:3= | F5:6= | r:2 Bb4:1 D5:1 F5:1 Ab5:1 | G5:3= r:3 | r:3 Bb5:1 G5:1 Db5:1 | E5:6= | r:3 E5:1 G5:1 E5:1 | Ab5:3= F5:3= | F5:3= D5:3= | Eb5:1 G5:1 Bb5:4= | r:6", '.42>.5>.46')
B = "Eb5:3 C5:2 Eb5:1 | Ab5:5 F5:1 | G5:3 Eb5:2 F5:1 | F#5:5 Eb5:1 | F5:3 C5:2 Eb5:1 | D5:3 F5:3 | Eb5:1 D5:1 Eb5:1 G5:3 | Db6:5 Bb5:1 | C6:3 Ab5:2 C6:1 | B5:5 Ab5:1 | Bb5:3 G5:2 Bb5:1 | Bb5:3 E5:3 | A5:3 F5:2 G5:1 | A5:1 C6:5 | Bb5:3! Ab5:2 F5:1 | D5:3 F5:2 Ab5:1"
c.p('vln1', 17, B, '.62>.7>.72>.8>.82>.7'); c.p('vln2', 17, B, '.5>.56>.6>.68>.7>.6', tr=-12)
c.p('croon', 17, "C4:3 Eb4:3 | B3:6= | Bb3:3 Eb4:3 | A3:6= | Ab3:3 C4:3 | Ab3:3 F3:3 | G3:3 Bb3:3 | G3:2 Bb3:1 Db4:3 | C4:3 Eb4:3 | B3:6= | Bb3:3 D4:3 | C4:3 E4:3^ | Eb4:6= | Eb4:3 C4:3 | C4:3 Eb4:3 | D4:6=", '.56>.62>.6>.68')
c.p('fl', 17, "r:6 | r:3 D5:1 F5:1 Ab5:1@.4 | r:6 | r:2 A5:1 C6:1 Eb6:1 C6:1 | r:6 | r:3 Bb5:1 Ab5:1 F5:1 | r:3 G5:1 Bb5:1 D6:1 | r:6 | r:3 Eb6:1 C6:1 Ab5:1 | r:3 F6:1 Eb6:1 B5:1 | r:6 | r:3 G5:1 Bb5:1 C6:1 | r:3 C6:1 Eb6:1 F6:1 | r:3 Eb6:1 C6:1 A5:1 | r:6 | r:3 D6:1 F6:1 Ab6:1".replace('D5:1 F5:1 Ab5:1@.4', 'F5:1 Ab5:1 B5:1'), '.44>.5>.56')
c.p('cel', 33, "Db6:3! Bb5:3 | Eb6:1! Db6:5 | Db6:3! Bb5:3 | G6:1! Eb6:5 | Eb6:2 B5:1 Eb6:2 B5:1 | Eb6:2 B5:1 F6:3 | D6:2 Bb5:1 D6:2 F6:1 | Ab6:2 F6:1 D6:1 Bb5:1 Ab5:1", .7)
c.p('vib', 33, "[Gb4,Bb4]:6 | [Gb4,Bb4]:6 | [F#4,Bb4]:6 | [G4,Db5]:6 | [Gb4,B4]:6 | [Ab4,B4]:6 | [F4,Ab4]:6 | [F4,D5]:6", .5)
c.p('cl', 33, "r:6 | r:3 Gb4:1 Ab4:1 Bb4:1 | Db5:3= Bb4:3= | Bb4:6= | B4:3= Ab4:3= | F4:3= Ab4:3= | Bb4:3= D5:3= | F5:3= D5:3=", '.5>.56>.64')
A2 = A.replace('E5:1! C5:5', 'E5:1! C5:3 Bb4:1 C5:1').replace('F5:6', 'F5:3 G5:1 Ab5:1 F5:1').replace('Eb5:6 | Eb5:3 r:3', 'Eb5:6= | r:6')
c.p('vln1', 41, A2, '.78>.84>.8>.88>.82>.92>.8', tr=12); c.p('vln2', 41, A2, '.72>.78>.74>.82>.78>.86>.72')
c.p('croon', 41, "G3:3 Bb3:3 | C4:1 D4:1 Eb4:1 G4:3^ | E4:3 C4:3 | r:1 C4:1 E4:1 G4:3^ | Ab4:3 F4:3 | Eb4:3 C4:3 | Bb3:3 D4:3 | r:1 F3:1 Ab3:1 D4:3 | Eb4:3 Bb3:3 | Db4:6= | C4:3 E4:3 | r:1 G3:1 C4:1 E4:3 | Eb4:3 C4:3 | D4:3 Ab3:3 | G3:2 Bb3:1 Eb4:3^ | D4:3= r:3", '.62>.7>.66>.74>.66')
c.p('fl', 41, "r:6 | r:3 G5:1 Bb5:1 C6:1 | r:6 | r:3 Bb5:1 C6:1 E6:1 | F6:6= | r:3 Eb6:1 C6:1 Ab5:1 | r:6 | r:3 Bb5:1 C6:1 D6:1 | r:6 | r:3 Db6:1 Bb5:1 G5:1 | r:6 | r:2 E6:1 C6:1 Bb5:1 G5:1 | r:6 | r:3 F6:1 D6:1 Ab5:1 | Bb5:2 G5:1! C6:1! Bb5:2 | Ab5:1 F5:1 D5:1 F5:1 Ab5:1 D6:1", '.54>.6>.52')
c.p('cel', 41, "r:6 | r:3 G6:1 Bb6:1 C7:1 | r:6 | r:3 Bb6:1 G6:1 E6:1 | r:6 | r:3 C7:1 Ab6:1 F6:1 | r:6 | r:3 D6:1 F6:1 Ab6:1 | r:6 | r:3 Bb6:1 G6:1 Db6:1 | r:6 | r:3 E6:1 G6:1 Bb6:1 | r:6 | r:6 | Bb5:2 G5:1! C6:1! Bb5:2 | Ab6:1 F6:1 D6:1 Ab5:1 F5:1 D5:1".replace('C7', 'C7'), .56)
hold(c, ['hn2', 'hn'], 17, 32, 'Eb3', 'D4', .42); hold(c, ['hn2', 'hn'], 41, 56, 'Eb3', 'Eb4', .5); hold(c, ['vc', 'vla'], 5, 16, 'C3', 'C4', .34); hold(c, ['vla'], 17, 32, 'B3', 'B4', .4)
c.p('mtp', 9, "r:6 | r:3 G4:1.5+ Bb4:1.5o | r:6 | r:6", .42)
arp(c, 'harp', 1, 32, ['012343', '012432', '013242', '023431'], 'Eb2', 'C5', 1, lambda b: .54 if b < 17 else .5); arp(c, 'harp', 33, 40, ['012345', '543212'], 'Eb3', 'Eb6', 1, .56); arp(c, 'harp', 41, 56, ['012345', '013565', '024654', '012353'], 'Eb2', 'Eb5', 1, .6)
own = {16: "Eb2:2.4 r:.6 G2:2.4 r:.6", 32: "Bb1:2.4 r:.6 D2:1 Eb2?:1".replace(' D2:1 Eb2?:1', ' F2:1 Ab2:1 G2:1'), 40: "Bb1:2.4 r:.6 Bb2:1 Ab2:1 F2:1", 48: "Bb1:2.4 r:.6 F2:1 Bb1:1 D2:1", 55: "Eb2:2.4 r:.6 Bb1:2.4 r:.6", 56: "Bb1:2.4 r:.6 D2:1 F2:1 D2:1"}
for b in range(1, 57):       # the bass: root on the first beat, fifth or chord note on the second
    if b in own: c.p('cbp', b, own[b], .72); continue
    bs, k, root, th = chord(at(c, c.st[b - 1])); a = near(bs, 35, 29, 43); f = near((root + 7) % 12 if bs == root and (root + 7) % 12 in k else root if bs != root else th, a + (4 if a < 36 else -4), 28, 45); c.p('cbp', b, f'{nn(a)}:2.4! r:.6 {nn(f)}:2.4 r:.6', .68 if b < 41 else .74)
comp(c, 'uke', 1, 32, ['..x..x', '..x.ox'], 'G3', 'D5', 4, .56, ln=.8); comp(c, 'uke', 41, 56, ['..x..x', '..xo.x'], 'G3', 'D5', 4, .58, ln=.8); comp(c, 'vlp', 33, 56, ['..x..x'], 'Bb3', 'F5', 3, .5, ln=.6)
c.grid(1, 16, 1, {'br': 'x.ox.oxoox.o', 'bd': 'x..o..'}, .5); c.grid(17, 16, 1, {'br': 'x.ox.oxoox.o', 'bd': 'x..o..', 'rim': '...x..'}, .54); c.grid(33, 8, 1, {'br': 'o.ox.o', 'tb3': 'x.o...', 'tb1': '...x.o'}, .42); c.grid(41, 16, 1, {'br': 'x.ox.oxooxoo', 'bd': 'x..x..', 'rim': '...x..', 'hho': '..x..x'}, .58)
c.hit('tri', 1, 0, .5); c.hit('tri', 17, 0, .5); c.hit('tri', 25, 0, .5); c.hit('btree', 32, 3, .5); c.hit('swell', 41, 0, .6); c.hit('cym', 41, 0, .55); c.hit('chimes', 33, 0, .5); c.p('glk', 41, "Bb5:3@.6 G5:3 | C6:1 Bb5:5 | r:6 | r:6 | r:6 | r:6 | r:6 | r:6 | Bb5:3 G5:3 | C6:1 Bb5:5 | Bb5:3 G5:3 | E6:1 G6:5", .5); c.p('timp', 41, "Eb3:3 Bb2:3", .5); c.p('timp', 48, "Bb2:1 r:2 Bb2:1 Bb2:1 Bb2:1", '.4>.6'); c.p('timp', 49, "Eb3:3 Bb2:3", .55)

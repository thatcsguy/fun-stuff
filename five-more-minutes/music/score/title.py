# TITLE. Evening, the lamps are on, and from the far side of the park the organ plays it slowly. Music box and ukulele; the second time the clarinet has it, low, and the box runs after it.
from common import *
c = cue('title', 96, 16, 4, pulse=96, perbar=4, title='Closing Time', key='F', rt=1.9, size=1.8, dr=4.5, goal=0, gain=.8, mix=dict(org=-2, uke=3, mbox=1, br=3), levels=[(1, -.4), (9, .4), (17, -.4)])
prog(c, 1, 'F | D7/F# | G7/F | C7/E | F7/Eb | D7 | Gm7 C7 | F:3 C7:1'); prog(c, 9, 'F/A | Abo7 | G7 | C7 | Fmaj7/A | D7b9/F# | Gm7 C7 | F Gm7:1 C7:1'.replace('F Gm7:1 C7:1', 'F:3 C7:1'))
prog(c, 10, 'D7/F#')
c.lead = {1: 'mbox', 9: 'cl'}
c.p('mbox', 1, "C6:1! A5:1 D6:.5! C6:1.5 | C6:1 A5:1 F#6:.5! D6:1.5 | D6:1 B5:.5 D6:1 B5:.5 D6:1 | E6:1 C6:.5 E6:1 G6:1.5 | C6:1! A5:1 D6:.5! C6:1.5 | C6:1 A5:1 F#6:.5! A6:1.5 | G6:1 F6:.5 D6:.5 E6:1 C6:.5 D6:.5 | F6:1.5 C6:.5 F6:1 r:1", '.66>.72>.76>.66')
c.p('mbox', 1, "[F4,A4]:2 r:2 | F#4:2 r:2 | [F4,G4]:2 r:2 | [E4,Bb4]:2 r:2 | [Eb4,A4]:2 r:2 | [D4,F#4]:2 r:2 | [D4,Bb4]:2 [C4,Bb4]:2 | [C4,A4]:2 r:2", .44)
c.p('cl', 9, "C5:1! A4:1 D5:.5 C5:1.5 | C5:1 A4:1 F#5:.5! D5:1.5^ | D5:1 B4:.5 D5:1 B4:.5 D5:1 | F5:1 D5:.5 E5:1 G5:1.5 | C5:1! A4:1 D5:.5 C5:1.5 | C5:1 A4:1 F#5:.5! A5:1.5^ | G5:1 F5:.5 D5:.5 E5:1 C5:.5 D5:.5 | F5:3 r:1".replace('F5:1 D5:.5 E5:1 G5:1.5', 'E5:1 C5:.5 E5:1 G5:1.5'), '.6>.68>.62')
c.p('mbox', 9, "r:2 r:.5 C6:.5 A5:.5 D6:.5 | C6:1 r:1.5 C6:.5 A5:.5 F#6:.5 | D6:1 r:2 D6:.5 B5:.5 | Bb5:1 D6:1 E6:.5 G6:.5 Bb6:1 | A6:1 r:1.5 C6:.5 A5:.5 E6:.5 | Eb6:1 r:2 D6:.5 F#6:.5 | F6:1 D6:1 Bb5:1 E6:1 | r:.5 C6:.5 A5:.5 D6:.5! C6:1 r:1", .56)
hold(c, ['org', 'org', 'org'], 1, 16, 'C4', 'D5', lambda b: .4 if b < 32 else .46); c.p('org', 5, "r:2 C5:1 D5:1 | A5:2 F#5:2 | F5:2 E5:2 | C5:3 r:1", .4)
c.p('vc', 9, "A3:2 C4:2 | A3:4 | G3:2 B3:2 | Bb3:2 Bb3:1 C4:1 | A3:2 C4:2 | C4:2 Eb4:2 | D4:2 C4:2 | A3:2 G3:1 E3:1", .42); c.p('fl', 13, "E5:3 G5:1 | F#5:4 | F5:2 E5:2 | C5:3 r:1".replace('E5:3 G5:1', 'E5:2 A5:2').replace('F#5:4', 'F#5:2 C6:2').replace('F5:2 E5:2', 'Bb5:2 G5:2').replace('C5:3', 'A5:3'), .4)
arp(c, 'uke', 1, 16, ['0.213.21', '0.231.32'], 'C4', 'C5', .5, .56, ln=2.2); comp(c, 'uke', 9, 16, ['..x...x.', '..x..ox.'], 'C4', 'C5', 4, .48, ln=.9)
bassline(c, 'cbp', 1, 16, 'two', 'E1', 'D3', .56, ln=1.7); c.grid(1, 16, .5, {'br': 'o.x.o.xo'}, .36); c.grid(9, 8, .5, {'bd': 'o.......', 'tb3': 'x.....o.', 'tb1': '....x...'}, .36); c.hit('chimes', 1, 0, .4); c.hit('tri', 9, 0, .4)

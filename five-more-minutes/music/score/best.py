# BEST. New record: the hook as a fanfare, and he gets to stay up.
from common import *
c = cue('best', 200, 2, 4, once=4.0, fade=.7, swing=.56, pulse=100, perbar=2, title='New Record', key='F', rt=1.0, dr=8, goal=1.5)
prog(c, 1, 'F:2 Bb:2 | C7:1 F:3'); c.lead = {1: 'tpt'}
c.p('tpt', 1, "C5:1! A4:.5' C5:.5' D5:.5! F5:1.5^ | G5:.5!' E5:.5' A5:3!~", .9); block(c, 'tpt2*2', 1, "A4:1! F4:.5' A4:.5' Bb4:.5! D5:1.5 | E5:.5!' C5:.5' F5:3!", .76, gap=3); c.p('tbn', 1, "F3:1! F3:.5' A3:.5' Bb3:.5! D4:1.5 | C4:.5!' Bb3:.5' C4:3!^", .8); c.p('cl', 1, "F5:.5 A5:.5 C6:.5 A5:.5 Bb5:.5 D6:.5 F6:1! | E6:.5' G5:.5 C6:.5 F6:2.5~", .7); c.p('picc', 1, "r:2 r:.5 Bb6:.5 D7:.5 F7:.5 | G6:.5' Bb6:.5' A6:3~", .56)
c.p('tba', 1, "F2:.8! r:.2 C2:.8 r:.2 Bb1:.8! r:1.2 | C2:.8! F1:2.6!", .86); c.p('pno', 1, "[F3,A3,C4,F4]:1 r:1 [Bb3,D4,F4]:1 r:1 | [C3,Bb3,E4,G4]:1 [F2,F3,A3,C4,F4,A4]:3", .68); c.p('bjo', 1, "[A3,F4,C5]:.5 [A3,F4,C5]:.5 [A3,F4,C5]:.5 [A3,F4,C5]:.5 [Bb3,D4,F4,Bb4]:.5 [Bb3,D4,F4,Bb4]:.5 [Bb3,D4,F4,Bb4]:1 | [Bb3,E4,G4,C5]:1 [A3,C4,F4,A4]:3", .66); c.p('glk', 2, "r:1 C6:.5 F6:.5 A6:.5 C7:1.5", .7); c.p('timp', 1, "F3:1! r:1 Bb2:1 r:1 | C3:1! F2:3!".replace('F2:3', 'F3:3'), .7)
c.grid(1, 1, .5, {'sn': 'X.xxX.rr', 'bd': 'X...X...'}, .66); c.grid(2, 1, .5, {'bd': 'X.X.....', 'sn': 'X.rrrr..', 'whip': '..X.....'}, .72); c.hit('crash', 2, 1, .85); c.hit('bdb', 2, 1, .85)

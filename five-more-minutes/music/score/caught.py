# CAUGHT. Over Dad's shoulder: the trombone tells the tune how the day ends, and just before the end the boy has the last word.
from common import *
c = cue('caught', 160, 4, 4, once=5.9, fade=.45, swing=.6, tempo=[(0, 1), (4, 1.06), (8, 1.22), (9.9, 1.4), (10, .72), (16, .72)], pulse=160, perbar=4, title='Caught', key='F', rt=.9, dr=8, goal=2.5)
prog(c, 1, 'F Db7 | C7 B7 | Bb7:2 N:2 | F'); c.lead = {1: 'mtb'}
c.p('mtb', 1, "C4:1!o A3:1o Db4:.5!o B3:1.5o^ | Bb3:.5o Bb3:.5o G3:.5o Bb3:.5o A3:.5o^ F#3:1.5o~ | F3:2o~_@.74".replace('F#3:1.5o~', 'D#3:1.5o^'), '.84>.76')
c.p('tba', 1, "F2:.9 r:.1 F2:.6 r:.4 Db2:1.4 r:.6 | C2:.8 r:.2 C2:.6 r:.4 B1:1.4 r:.6 | Bb1:1.7@.7_ r:.3", .74); c.p('bn', 1, "A3:1 F3:1 F3:2 | E3:1 G3:1 A3:.5 F#3:1.5 | D3:2_", .46); c.p('cl2', 1, "F4:2 F4:2 | E4:2 D#4:2 | D4:2_", .42)
c.p('pno', 1, "[A3,C4,F4]:1.6 r:.4 [Ab3,B3,F4]:1.6 r:.4 | [Bb3,E4,G4]:1.6 r:.4 [A3,D#4,F#4]:1.6 r:.4 | [Ab3,D4,F4]:1.6 r:.4", .5); c.p('cbp', 1, "F2:1 r:1 Db2:1 r:1 | C2:1 r:1 B1:1 r:1 | Bb1:1.6", .6)
c.p('cl', 3, "r:2.5 E5:.5@.6 | F5:1.0!' C5:.5' D5:.5' F5:1!' r:1".replace("r:2.5 E5:.5@.6 | F5:1.0!' C5:.5' D5:.5' F5:1!' r:1", "r:3 C5:.5' A4:.5' | D5:.5!' C5:.5' r:1 F5:1!' r:1"), .72); c.p('vlp', 4, "r:2 [A4,C5]:1 r:1", .6); c.p('pno', 4, "r:2 [F2,F3]:.5 r:1.5", .56); c.p('xyl', 4, "r:2 F6:1!", .6)
c.hit('chk', 3, 0, .3); c.grid(4, 1, .5, {'wb': '..xx....'}, .7); c.hit('bd', 4, 2, .7); c.hit('tri', 4, 2, .6); c.grid(1, 2, 1, {'br': 'o.o.'}, .4)

# START. "Five more minutes!" and he is off: one bar, four beats; the ride's first bar comes 1.132 s after the start of the file.
from common import *
c = cue('start', 212, 1, 4, swing=.555, once=1.5, fade=.3, pulse=106, perbar=2, title='Start', key='F', rt=.6, dr=10, goal=1, marks={'next': 4})
prog(c, 1, 'C7'); c.lead = {}
c.p('cl', 1, "C5:.5! E5:.5 G5:.5 Bb5:.5 C6:.5 D6:.5 E6:1!", '.66>.86'); c.p('mtp', 1, "r:2 Bb4:.5!' C5:.5' E5:1!'", .8); c.p('tbn', 1, "r:2 C3:.5!' C3:.5' G3:1!^", .8); c.p('pno', 1, "[C3,C4,E4,Bb4]:.6! r:1.4 [C2,C3]:.5 [E4,G4,Bb4]:.5 [E4,Bb4,C5]:.7!", .7); c.p('tba', 1, "C2:.6! r:1.4 G1:.4 G1:.4 C2:.8!", .8); c.p('bjo', 1, "[Bb3,E4,G4,C5]:.5 r:1.5 [Bb3,E4,G4,C5]:.5 [Bb3,E4,G4,C5]:.5 [Bb3,E4,G4,C5]:.7!", .66)
c.grid(1, 1, .5, {'wb': 'X.x.xxX.', 'wbl': '.x.x....', 'sn': '....xxX.', 'bd': 'X...x.X.'}, .7); c.hit('chk', 1, 3, .8)

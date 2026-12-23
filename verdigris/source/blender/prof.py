import kit, cafe, sys
from kit import *
def cnt(): 
    n=0
    for p in PARTS: n+=sum(len(f)-2 for f in p['f'])
    return n
for name in ['column','rail','bookcase','table','chair','cupsaucer','tablelamp','fern','sconce','shade_lamp','counter','room','hall','ignatius','bartop','backbar','bench','chandelier','gearwall','panel']:
    PARTS.clear(); a={'column':(3.05,),'rail':(8,),'bookcase':(1.7,2.5,6),'bench':(1.2,),'panel':(.6,.8)}.get(name,()); getattr(cafe,name)(*a); print(name,cnt())

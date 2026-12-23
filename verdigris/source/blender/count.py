import sys; from kit import *; import kit, sets
from collections import Counter
for n in sys.argv[1:]:
    kit.PARTS.clear(); kit.NODES.clear(); sets.BUILD[n](); o=finalize(); c=Counter(); 
    for x in o: c[x['mat']]+=len(x['P'])
    print(n,sum(c.values()),len(o),c.most_common(7))

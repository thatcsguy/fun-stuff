#!/bin/bash
cd ~/game/site/assets && python3 - <<'P'
import base64,glob,os
for f in glob.glob('*.bin'):
    j=f[:-4]+'.json'
    if not os.path.exists(j) or os.path.getmtime(j)<os.path.getmtime(f): open(j,'w').write('{"b64":"'+base64.b64encode(open(f,'rb').read()).decode()+'"}'); print(j,os.path.getsize(j))
P

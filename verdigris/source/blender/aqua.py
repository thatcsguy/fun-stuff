from export import *; import sets
sets.aqua(); out=finalize(); L=[localize(o) for o in out]
for nd in {o['node'] for o in L}: vertex_ao([o for o in L if o['node']==nd],40,.02,1.0)
pack(A+'aqua.bin',merge(L),dict(nodes=nodes_meta()))

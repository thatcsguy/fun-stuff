from export import *; import sets
sets.props(); out=finalize(); L=[localize(o) for o in out]
for nd in {o['node'] for o in L}: vertex_ao([o for o in L if o['node']==nd],40,.08,1.1)
pack(A+'props.bin',merge(L),dict(nodes=nodes_meta()))

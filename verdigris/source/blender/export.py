"""bake light groups + export to compact binary"""
import sys,json,gzip,os,time; from kit import *; import scene
A=os.path.expanduser('~/game/site/assets/')
LMW={'static':1}
def quant(x,lo,hi): return np.clip((x-lo)/(hi-lo+1e-9)*65535+.5,0,65535).astype(np.uint16)
def pack(path,prims,meta):
    """prims: node,mat,P,N,U,L(uv2)|None,C(T,3,3 0..1)|None"""
    buf=[];off=0;J=[]
    for p in prims:
        n=len(p['P'])*3; P=p['P'].reshape(n,3); N=p['N'].reshape(n,3); U=p['U'].reshape(n,2)
        lo=P.min(0);hi=P.max(0); ulo=U.min(0);uhi=U.max(0)
        cols=[quant(P,lo,hi).astype(np.int64), np.round(N*127).astype(np.int64), quant(U,ulo,uhi).astype(np.int64)]
        if p.get('L') is not None: cols.append(quant(p['L'].reshape(n,2),0,1).astype(np.int64))
        if p.get('C') is not None: cols.append(np.round(np.clip(p['C'].reshape(n,3),0,1)*255).astype(np.int64))
        K=np.concatenate(cols,1); 
        _,ix,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
        # reorder by first use for locality
        first=np.full(len(ix),n); np.minimum.at(first,inv,np.arange(n)); o=np.argsort(first); rk=np.empty_like(o); rk[o]=np.arange(len(o)); K=K[ix][o]; I=rk[inv].astype(np.int64)
        m=len(K); d=dict(node=p['node'],mat=p['mat'],nv=int(m),ni=int(n),lo=lo.round(5).tolist(),hi=hi.round(5).tolist(),ulo=ulo.round(4).tolist(),uhi=uhi.round(4).tolist(),lm=p.get('L') is not None,col=p.get('C') is not None,off=off)
        def dl(a,t): # delta coded planar
            a=a.T; b=np.diff(a,axis=1,prepend=0); return b.astype(np.int64).astype(t,casting='unsafe').tobytes()
        bs=[dl(K[:,0:3],np.uint16),dl(K[:,6:8],np.uint16)]; c=8
        if d['lm']: bs.append(dl(K[:,8:10],np.uint16)); c=10
        di=np.diff(I,prepend=0); bs.append(di.astype(np.int32).tobytes())
        bs.append(K[:,3:6].T.astype(np.int8).tobytes())
        if d['col']: bs.append(K[:,c:c+3].T.astype(np.uint8).tobytes())
        raw=b''.join(bs); raw+=b'\0'*(-len(raw)%4); buf.append(raw); off+=len(raw); J.append(d)
    h=json.dumps(dict(prims=J,**meta)).encode(); h+=b' '*(-len(h)%4)
    data=len(h).to_bytes(4,'little')+h+b''.join(buf); z=gzip.compress(data,9); open(path,'wb').write(z); print(os.path.basename(path),'raw',len(data)>>10,'KB gz',len(z)>>10,'KB prims',len(J),'verts',sum(d['nv'] for d in J),'tris',sum(d['ni'] for d in J)//3)
def nodes_meta():
    out={}
    for k,v in NODES.items():
        m=np.array(v['m']); out[k]=dict(m=[round(float(x),6) for x in m.T.reshape(-1)],parent=v['parent'])
    return out
def localize(o):
    """node-space geometry for dynamic nodes"""
    m=np.linalg.inv(np.array(NODES[o['node']]['m'])); o=dict(o); o['P']=o['P']@m[:3,:3].T+m[:3,3]; N=o['N']@m[:3,:3].T; o['N']=N/(np.linalg.norm(N,axis=-1,keepdims=True)+1e-12); return o
def merge(L):
    by={}
    for o in L: by.setdefault((o['node'],o['mat'],o.get('L') is not None,o.get('C') is not None),[]).append(o)
    R=[]
    for (n,m,l,c),v in by.items():
        d=dict(node=n,mat=m,**{k:np.concatenate([x[k] for x in v]) for k in 'PNU'})
        if l: d['L']=np.concatenate([x['L'] for x in v])
        if c: d['C']=np.concatenate([x['C'] for x in v])
        R.append(d)
    return R
def vertex_ao(L,rays=48,dist=.25,power=1.0,occl=None,skip=()):
    """AO via embree for a set of parts sharing one space -> C grey"""
    from embreex.mesh_construction import TriangleMesh; from embreex import rtcore_scene as rs
    oc=[o for o in (occl or L) if o['mat'] not in scene.GLASS and o['mat'] not in skip]
    sc=rs.EmbreeScene(); TriangleMesh(sc,np.concatenate([o['P'] for o in oc]).astype(np.float32))
    k=np.arange(rays)+.5; ph=k*2.399963; z=np.sqrt(1-k/rays); r=np.sqrt(k/rays); H=np.stack([r*np.cos(ph),r*np.sin(ph),z],1)
    for o in L:
        P=o['P'].reshape(-1,3);N=o['N'].reshape(-1,3); q=np.round(np.concatenate([P*2e4,N*20],1)).astype(np.int64); _,ix,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); p=P[ix];n=N[ix]
        a=np.where(np.abs(n[:,:1])<.8,np.array([[1.,0,0]]),np.array([[0,1.,0]])); t=np.cross(a,n); t/=np.linalg.norm(t,axis=1)[:,None]+1e-12; b=np.cross(n,t); acc=np.zeros(len(p))
        for h in H:
            d=t*h[0]+b*h[1]+n*h[2]; e=(p+n*1e-3*max(.4,dist*3)).astype(np.float32); res=sc.run(e,d.astype(np.float32),query='DISTANCE',dists=np.full(len(p),dist,np.float32)); acc+=np.where(res<dist*.999,(res/dist)**.5,1.)
        c=(acc/rays)**power; o['C']=np.repeat(c[inv].reshape(-1,3,1),3,2)

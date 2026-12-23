"""Modelling kit: numpy meshes + bmesh bevels. Everything is z-up metres."""
import bpy, bmesh, numpy as np, math
from mathutils import Vector, Matrix
from collections import defaultdict
PI=math.pi; TAU=2*PI
PARTS=[]          # dicts: v,f(list of index lists),mat,node,mode,grain,ang
_stack=[Matrix.Identity(4)]
_node=['static']; _mode=['L']; _w=[1.0]
class at:
    """transform context"""
    def __init__(self,x=0,y=0,z=0,rz=0,rx=0,ry=0,s=1,sy=None,sz=None,m=None):
        S=Matrix.Diagonal((s,sy or s,sz or s,1))
        s_=Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rx,4,'X')@S
        self.m=m@s_ if m else s_
    def __enter__(s): _stack.append(_stack[-1]@s.m)
    def __exit__(s,*a): _stack.pop()
class node:
    """named dynamic node with pivot (current transform's origin)"""
    def __init__(s,name,mode='D',parent=None): s.n=name;s.mo=mode;s.p=parent
    def __enter__(s):
        _node.append(s.n);_mode.append(s.mo); NODES[s.n]=dict(m=_stack[-1].copy(),parent=s.p,mode=s.mo)
    def __exit__(s,*a): _node.pop();_mode.pop()
class mode:
    def __init__(s,m,w=1.0): s.m=m;s.w=w
    def __enter__(s): _mode.append(s.m);_w.append(s.w)
    def __exit__(s,*a): _mode.pop();_w.pop()
NODES={}
_lod=[1.0]
class lod:
    def __init__(s,k): s.k=k
    def __enter__(s): _lod.append(s.k)
    def __exit__(s,*a): _lod.pop()
def LS(n,lo=5): return n if _lod[-1]>=1 else max(lo,int(round(n*_lod[-1])))
def add(v,f,mat,ang=40,grain=None,uvs=None):
    v=np.asarray(v,float); m=np.array(_stack[-1])
    v=v@m[:3,:3].T+m[:3,3]
    f=[list(x) for x in f]
    if np.linalg.det(m[:3,:3])<0: f=[x[::-1] for x in f]
    PARTS.append(dict(v=v,f=f,mat=mat,node=_node[-1],mode=_mode[-1],w=_w[-1],ang=ang,grain=grain,uvs=uvs,basis=m[:3,:3].copy()))
def add_bm(bm,mat,**k):
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    add([tuple(v.co) for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces],mat,**k); bm.free()
def box(sx,sy,sz,mat,b=.004,seg=2,c=(0,0,0),grain=None,base=False):
    """centred box; base=True => sits on z=0"""
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))+Vector(c)+(Vector((0,0,sz/2)) if base else Vector())
    if _lod[-1]<1: seg=1
    if b: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(b,sx*.45,sy*.45,sz*.45),segments=seg,affect='EDGES',profile=.5)
    if grain is None: grain=int(np.argmax([sx,sy,sz]))
    add_bm(bm,mat,grain=grain,ang=50)
def prism(pts,h,mat,b=0,seg=2,grain=None,center=False,ang=35):
    """extrude 2d polygon (xy ccw) along z"""
    bm=bmesh.new(); z0=-h/2 if center else 0
    vs=[bm.verts.new((p[0],p[1],z0)) for p in pts]; f=bm.faces.new(vs)
    if f.normal.z>0 or True:
        bm.normal_update()
        if f.normal.z>0: f.normal_flip()
    r=bmesh.ops.extrude_face_region(bm,geom=[f]); top=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]
    bmesh.ops.translate(bm,verts=top,vec=(0,0,h))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    if b:
        bm.normal_update()
        es=[e for e in bm.edges if e.calc_face_angle(0)>.6]
        bmesh.ops.bevel(bm,geom=es,offset=b,segments=seg,affect='EDGES',profile=.5,clamp_overlap=True)
    add_bm(bm,mat,grain=grain,ang=ang)
def grid(rows,mat,closeu=True,capa=False,capb=False,ang=40,flip=False,grain=None,uv=None):
    """rows: (R,C,3) array; closeu wraps columns"""
    a=np.asarray(rows,float); R,C=a.shape[:2]; v=a.reshape(-1,3); f=[]; uvs=[]
    n=C if closeu else C-1
    for i in range(R-1):
        for j in range(n):
            k=(j+1)%C; q=[i*C+j,i*C+k,(i+1)*C+k,(i+1)*C+j]
            f.append(q[::-1] if flip else q)
            if uv: 
                t=[(j/n,i/(R-1)),((j+1)/n,i/(R-1)),((j+1)/n,(i+1)/(R-1)),(j/n,(i+1)/(R-1))]
                uvs.append(t[::-1] if flip else t)
    if capa: f.append([j for j in range(C)][::(1 if flip else -1)]); 
    if capb: f.append([(R-1)*C+j for j in range(C)][::(-1 if flip else 1)])
    add(v,f,mat,ang=ang,grain=grain,uvs=uvs if uv and not capa and not capb else None)
def lathe(prof,mat,seg=32,ang=35,a0=0,a1=TAU,uv=False,flute=None,cap=True):
    """prof [(r,z)...] from bottom to top, outside surface"""
    seg=LS(seg,7); full=abs(a1-a0-TAU)<1e-6; n=seg if full else seg+1
    A=a0+(a1-a0)*np.arange(n)/seg
    rows=[]
    for r,z in prof:
        rr=np.full(n,max(r,1e-5))
        if flute: rr=rr*(1+flute[1]*np.cos(A*flute[0]))
        rows.append(np.stack([rr*np.cos(A),rr*np.sin(A),np.full(n,z)],1))
    rows=np.array(rows)
    grid(rows,mat,closeu=full,ang=ang,uv=uv,grain=2,capa=(cap and full and prof[0][0]>1e-4 and not uv),capb=(cap and full and prof[-1][0]>1e-4 and not uv))
def rprof(pts,r=.004,n=3):
    """round the corners of a lathe profile"""
    if _lod[-1]<1: n=1
    P=[np.array(p,float) for p in pts]; out=[P[0]]
    for i in range(1,len(P)-1):
        a,b,c=P[i-1],P[i],P[i+1]; la=np.linalg.norm(a-b); lc=np.linalg.norm(c-b)
        if la<1e-9 or lc<1e-9: continue
        q=min(r,la*.45,lc*.45); s=b+(a-b)/la*q; e=b+(c-b)/lc*q
        for t in np.linspace(0,1,n+1): out.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    out.append(P[-1]); return [tuple(p) for p in out]
def cyl(r,h,mat,seg=28,b=.003,r2=None,z=0,**k):
    r2=r if r2 is None else r2
    lathe(rprof([(1e-5,z),(r,z),(r2,z+h),(1e-5,z+h)],b,2),mat,seg,cap=False,**k)
def sphere(r,mat,seg=24,rings=14,sz=1,**k):
    lathe([(r*math.sin(PI*i/rings),-r*sz*math.cos(PI*i/rings)) for i in range(rings+1)],mat,seg,cap=False,ang=80,**k)
def torus(R,r,mat,seg=40,rs=10,a0=0,a1=TAU,sq=1):
    seg=LS(seg,8); rs=LS(rs,5); full=abs(a1-a0-TAU)<1e-6; n=seg if full else seg+1; A=a0+(a1-a0)*np.arange(n)/seg
    rows=[]
    for i in range(rs+1):
        t=TAU*i/rs; rr=R-r*math.cos(t); z=-r*math.sin(t)*sq
        rows.append(np.stack([rr*np.cos(A),rr*np.sin(A),np.full(n,z)],1))
    grid(np.array(rows),mat,closeu=full,ang=70)
def catmull(P,n=8,closed=False):
    n=LS(n,2); P=np.asarray(P,float); N=len(P); out=[]
    for i in range(N if closed else N-1):
        g=lambda k:P[k%N] if closed else P[min(max(k,0),N-1)]
        a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
        for t in np.arange(n)/n: out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    if not closed: out.append(P[-1])
    return np.array(out)
def frames(P,up=None):
    T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-12
    n=np.array(up if up is not None else ((0,0,1) if abs(T[0][2])<.9 else (1,0,0)),float)
    N=[];B=[]
    for t in T:
        n=n-t*np.dot(n,t); n/=np.linalg.norm(n)+1e-12; N.append(n); B.append(np.cross(t,n))
    return T,np.array(N),np.array(B)
def tube(P,r,mat,seg=12,caps=True,smooth=0,prof=None,up=None,ang=60):
    """tube along points; r scalar or per-point; prof optional 2d closed section"""
    P=np.asarray(P,float)
    if smooth: P=catmull(P,smooth)
    T,N,B=frames(P,up); r=np.broadcast_to(np.asarray(r,float) if np.ndim(r)==0 else np.interp(np.linspace(0,1,len(P)),np.linspace(0,1,len(r)),r),(len(P),))
    seg=LS(seg,4)
    if prof is None: a=TAU*np.arange(seg)/seg; prof=np.stack([np.cos(a),np.sin(a)],1)
    prof=np.asarray(prof,float)
    rows=P[:,None]+(N[:,None]*prof[None,:,:1]+B[:,None]*prof[None,:,1:])*r[:,None,None]
    grid(rows,mat,capa=caps,capb=caps,ang=ang)
def bend(P,rad=.05,n=6):
    """polyline with rounded corners"""
    P=[np.array(p,float) for p in P]; out=[P[0]]
    for i in range(1,len(P)-1):
        a,b,c=P[i-1],P[i],P[i+1]; la=np.linalg.norm(a-b); lc=np.linalg.norm(c-b); q=min(rad,la*.49,lc*.49)
        s=b+(a-b)/la*q; e=b+(c-b)/lc*q
        for t in np.linspace(0,1,n+1): out.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    out.append(P[-1]); return np.array(out)
def pipe(P,r,mat,rad=None,seg=14,flange=True,fmat=None):
    """plumbing pipe with collars at the joints"""
    Q=bend(P,rad or r*3); tube(Q,r,mat,seg)
    if flange:
        P=[np.array(p,float) for p in P]
        for i in range(len(P)-1):
            d=P[i+1]-P[i]; L=np.linalg.norm(d); d=d/L; o=(rad or r*3)
            for t in ([0,L] if i==0 or i==len(P)-2 else [])+([o*1.05] if i>0 and L>o*2.4 else [])+([L-o*1.05] if i<len(P)-2 and L>o*2.4 else []):
                collar(P[i]+d*t,d,r,fmat or mat)
def look(p,d):
    d=Vector(d).normalized(); return Matrix.Translation(p)@d.to_track_quat('Z','Y').to_matrix().to_4x4()
class along:
    def __init__(s,p,d): s.m=look(p,d)
    def __enter__(s): _stack.append(_stack[-1]@s.m)
    def __exit__(s,*a): _stack.pop()
def collar(p,d,r,mat):
    with along(p,d): lathe(rprof([(r*.9,-r*.55),(r*1.45,-r*.55),(r*1.45,-r*.12),(r*1.2,0),(r*1.45,r*.12),(r*1.45,r*.55),(r*.9,r*.55)],r*.1,1),mat,16,cap=False)
def rivets(P,r,mat,n=(0,0,1),seg=8):
    for p in P:
        with along(p,n): lathe([(r,0),(r*.92,r*.35),(r*.6,r*.68),(1e-5,r*.8)],mat,seg,ang=80,cap=False)
def ring_pts(R,n,z=0,a0=0): return [(R*math.cos(a0+TAU*i/n),R*math.sin(a0+TAU*i/n),z) for i in range(n)]
def gear_pts(R,n,h=None,ratio=.5,cut=.62):
    h=h or R*.16; P=[]
    for i in range(n):
        a=TAU*i/n; w=TAU/n
        for da,r in((-.30,R-h),(-.17,R),(.17,R),(.30,R-h)): P.append((r*math.cos(a+da*w),r*math.sin(a+da*w)))
    return P
def gear(R,n,th,mat,spokes=5,b=.0015,hub=None,hubmat=None,h=None,rim=.24):
    """spoked gear lying in xy, centred on z"""
    h=h or min(R*.16,TAU*R/n*.55); ro=gear_pts(R,n,h); ri=R-h-R*rim
    N=len(ro)
    # rim ring: outer teeth loop bridged to inner circle
    A=[math.atan2(p[1],p[0]) for p in ro]; inner=[(ri*math.cos(a),ri*math.sin(a)) for a in A]
    bm=bmesh.new(); z=th/2; L=[]
    for pts,zz in((ro,-z),(ro,z),(inner,z),(inner,-z)): L.append([bm.verts.new((p[0],p[1],zz)) for p in pts])
    for i in range(N):
        j=(i+1)%N
        for a in range(4): 
            c=(a+1)%4; bm.faces.new((L[a][i],L[a][j],L[c][j],L[c][i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    if b:
        bm.normal_update(); es=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>1.2 and abs(e.verts[0].co.z-e.verts[1].co.z)<1e-6]
        bmesh.ops.bevel(bm,geom=es,offset=b,segments=1,affect='EDGES',clamp_overlap=True)
    add_bm(bm,mat,ang=35)
    hb=hub or R*.2
    for i in range(spokes):
        a=TAU*i/spokes
        with at(rz=a):
            w0,w1=hb*.55,hb*.38
            prism([(hb*.7,-w0),(ri+R*.02,-w1),(ri+R*.02,w1),(hb*.7,w0)],th*.62,mat,b=b*.8,seg=1,center=True)
    lathe(rprof([(1e-5,-z*1.35),(hb,-z*1.35),(hb,z*1.35),(hb*.55,z*1.35),(hb*.5,z*1.9),(1e-5,z*2)],b*1.2,2),hubmat or mat,24,cap=False)
def text(s,size,depth,mat,font=None,b=.0,align='CENTER',grain=None,res=4):
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.size=size; cu.extrude=depth/2; cu.bevel_depth=b; cu.bevel_resolution=1; cu.align_x=align; cu.align_y='CENTER'; cu.resolution_u=res
    if font: cu.font=font
    o=bpy.data.objects.new('t',cu); bpy.context.scene.collection.objects.link(o)
    dg=bpy.context.evaluated_depsgraph_get(); me=o.evaluated_get(dg).to_mesh()
    v=[tuple(x.co) for x in me.vertices]; f=[list(p.vertices) for p in me.polygons]
    if f: add(v,f,mat,ang=35,grain=grain)
    bpy.data.objects.remove(o)
def subdiv_loft(rings,mat,n=2,capa=True,capb=True,ang=80,flip=False):
    """smooth loft through closed rings via catmull in both directions"""
    a=np.asarray(rings,float); a=np.stack([catmull(a[:,j],n) for j in range(a.shape[1])],1)
    a=np.stack([catmull(a[i],n,closed=True) for i in range(a.shape[0])],0)
    grid(a,mat,capa=capa,capb=capb,ang=ang,flip=flip)
def disc(r,mat,y=0,n=40,crown=0,pts=None):
    """flat dial facing -y with a 0..1 planar uv; pts = optional custom outline (x,z)"""
    P=pts or [(r*math.cos(TAU*i/n),r*math.sin(TAU*i/n)) for i in range(n)]; n=len(P)
    a=np.array(P); lo=a.min(0); sp=np.ptp(a,axis=0); c=a.mean(0) if pts else np.zeros(2)
    uv=lambda p:((p[0]-lo[0])/sp[0],(p[1]-lo[1])/sp[1]); Q=[(c+(np.array(p)-c)*.8) for p in P]
    v=[(c[0],y-crown,c[1])]+[(p[0],y-crown*.5,p[1]) for p in Q]+[(p[0],y,p[1]) for p in P]; f=[];U=[]
    for i in range(n):
        j=(i+1)%n; f.append([0,1+i,1+j]); U.append([uv(c),uv(Q[i]),uv(Q[j])]); f.append([1+i,1+n+i,1+n+j,1+j]); U.append([uv(Q[i]),uv(P[i]),uv(P[j]),uv(Q[j])])
    add(v,f,mat,ang=80,uvs=U)
def mirrorx():
    return at(m=Matrix.Diagonal((-1,1,1,1)))
def sweep_rect(w,h,prof,mat,closed=True):
    """picture-frame moulding round a w x h rectangle in xz plane, facing -y. prof: (outward,-y depth)"""
    c=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]; s=[(-1,-1),(1,-1),(1,1),(-1,1)]
    rows=[[(cx+sx*o,-d,cz+sz*o) for (cx,cz),(sx,sz) in zip(c,s)] for o,d in prof]
    grid(np.array(rows),mat,closeu=True,ang=25)
# ---------- finalise
def corner_normals(v,tri,ang):
    p=v[tri]; fn=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]); A=np.linalg.norm(fn,axis=1); un=fn/(A[:,None]+1e-20)
    key=np.round(v/1e-5).astype(np.int64); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
    cv=inv[tri].ravel(); cf=np.repeat(np.arange(len(tri)),3)
    order=np.argsort(cv,kind='stable'); cv_s=cv[order]; st=np.flatnonzero(np.r_[True,cv_s[1:]!=cv_s[:-1]]); cnt=np.diff(np.r_[st,len(cv_s)])
    N=np.zeros((len(cv),3)); cosT=math.cos(math.radians(ang))
    for c in np.unique(cnt):
        idx=st[cnt==c][:,None]+np.arange(c); o=order[idx]; f=cf[o]   # (G,c)
        u=un[f]; w=fn[f]; d=np.einsum('gik,gjk->gij',u,u)>=cosT
        N[o.ravel()]=np.einsum('gij,gjk->gik',d.astype(float),w).reshape(-1,3)
    N/=np.linalg.norm(N,axis=1)[:,None]+1e-20
    return N.reshape(-1,3,3)
def tris_of(part):
    v,f=part['v'],part['f']; T=[];U=[]
    from mathutils.geometry import tessellate_polygon
    for k,q in enumerate(f):
        n=len(q); uv=part['uvs'][k] if part['uvs'] else None
        if n==3: ts=[(0,1,2)]
        elif n==4: ts=[(0,1,2),(0,2,3)]
        elif n<=6: ts=[(0,i,i+1) for i in range(1,n-1)]
        else:
            ts=tessellate_polygon([[Vector(v[i]) for i in q]])
            nn=np.zeros(3)
            for i in range(n): nn+=np.cross(v[q[i]],v[q[(i+1)%n]])
            t2=[]
            for t in ts:
                a,b,c=[v[q[i]] for i in t]
                t2.append(t if np.dot(np.cross(b-a,c-a),nn)>=0 else t[::-1])
            ts=t2
        for t in ts:
            T.append([q[i] for i in t]); 
            if uv: U.append([uv[i] for i in t])
    T=np.array(T,int).reshape(-1,3); 
    p=v[T]; ok=np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)>1e-12
    return T[ok],(np.array(U)[ok] if U else None)
def finalize():
    """-> list of dict(node,mat,mode,w,P(T,3,3),N,U)"""
    out=[]
    for p in PARTS:
        T,U=tris_of(p)
        if not len(T): continue
        P=p['v'][T]; N=corner_normals(p['v'],T,p['ang'])
        if U is None:
            # box projection in the part's own frame; grain axis -> u
            b=p['basis']; R=b/(np.linalg.norm(b,axis=0)+1e-12); L=P@R; fn=np.cross(L[:,1]-L[:,0],L[:,2]-L[:,0]); ax=np.abs(fn).argmax(1)
            g=p['grain']; 
            if g is None: g=int(np.argmax(np.ptp(L.reshape(-1,3),axis=0)))
            U=np.zeros((len(T),3,2))
            for a in range(3):
                m=ax==a; o=[i for i in range(3) if i!=a]
                u=g if g in o else o[0]; w=[i for i in o if i!=u][0]
                U[m,:,0]=L[m][:,:,u]; U[m,:,1]=L[m][:,:,w]
            U=U+np.array([hash((round(float(P[0,0,0]),3),1))%97/97,hash((round(float(P[0,0,1]),3),2))%89/89])
        out.append(dict(node=p['node'],mat=p['mat'],mode=p['mode'],w=p['w'],P=P,N=N,U=U,hasuv=p['uvs'] is not None))
    return out

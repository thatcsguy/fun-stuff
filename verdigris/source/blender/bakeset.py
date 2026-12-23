import sys; from export import *; import sets
NAME=sys.argv[4]
t0=time.time(); LMS=int(sys.argv[1]); SPP=int(sys.argv[2]); VSPP=int(sys.argv[3])
class _S:
    def __contains__(s,n): return n=='static' or n.startswith(('aud','clap'))
ST=_S(); sets.BUILD[NAME](); out=finalize(); log=lambda *a:print(f'[{time.time()-t0:.0f}s]',*a,flush=True)
stat=[o for o in out if o['node'] in ST and o['mode']!='G' and o['mat'] not in scene.GLASS and o['mat'] not in('glow','opalglow','opal','firebox','winlit','winlit2','foot','dialglow','crackglow','starglow')]
rest=[o for o in out if not(o['node'] in ST and o['mode']!='G' and o['mat'] not in scene.GLASS and o['mat'] not in('glow','opalglow','opal','firebox','winlit','winlit2','foot','dialglow','crackglow','starglow'))]
LM=[];VB=[]
for o in stat:
    P=o['P']; e=np.linalg.norm(P-np.roll(P,1,1),axis=2).max(); c=P.reshape(-1,3).mean(0); fd=math.hypot(c[0]-sets.FOCUS[NAME][0],c[1]-sets.FOCUS[NAME][1],max(0,c[2]-2.5)); near=fd<3.2; o['lmw']=max(.35,min(2.6,3.2-.30*fd)) if NAME!='harbour' or o['mat']!='sea' else .6
    Ar=.5*np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1).sum(); o['area']=Ar
    ex=np.sort(np.ptp(P.reshape(-1,3),axis=0))[1]; big=np.percentile(.5*np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1),92)
    (LM if o['node']=='static' and (e>.16 and ex>.07 and big>.0015 if near else e>.6 and ex>.2 and big>.012) and o['mat'] not in('drop','foam','snow','ice','sea','wave','icecl') else VB).append(o)
log('LM parts',len(LM),'tris',sum(len(o['P']) for o in LM),'area',sum(o['area'] for o in LM),'| V parts',len(VB),'tris',sum(len(o['P']) for o in VB))
# --- casters scene
CAST=[o for o in out if o['mode'] not in('I','G') and o['mat'] not in scene.GLASS and o['mat'] not in('glow','opalglow','opal','firebox','winlit','winlit2','foot','dialglow','crackglow','starglow') and not o['node'].startswith(('dh','dm','crack','hero'))]
def _L():
    col=bpy.context.scene.collection
    def L(g,t,loc,e,size=.1,sy=None,tgt=None,spot=None):
        d=bpy.data.lights.new(g,t); d.energy=e
        if t=='AREA': d.shape='RECTANGLE'; d.size=size; d.size_y=sy or size
        elif t=='SUN': d.angle=size
        else: d.shadow_soft_size=size
        if spot: d.spot_size=spot; d.spot_blend=.35
        o=bpy.data.objects.new(g,d); o.location=loc
        if tgt is not None: o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        col.objects.link(o); scene.GROUPS.setdefault(g,[]).append(o)
    sets.lights(NAME,L)
scene.lights=_L
s=scene.build_scene([],bake=True)
for mt,(g,k) in sets.EMIT[NAME].items():
    q=[o for o in out if o['mat']==mt]
    if q:
        me=scene.np_mesh('em'+mt,np.concatenate([o['P'] for o in q])); mm=bpy.data.materials.new('em'+mt); mm.use_nodes=True; nt=mm.node_tree; nt.nodes.clear(); a_=nt.nodes.new('ShaderNodeOutputMaterial'); e_=nt.nodes.new('ShaderNodeEmission'); e_.inputs[1].default_value=k; nt.links.new(e_.outputs[0],a_.inputs[0]); me.materials.append(mm); ob_=bpy.data.objects.new('em'+mt,me); s.collection.objects.link(ob_); scene.GROUPS.setdefault(g,[]).append(ob_)
bgN=[n for n in s.world.node_tree.nodes if n.type=='BACKGROUND'][0]; bgN.inputs[0].default_value=(1,1,1,1); mats={m.name:m for m in bpy.data.materials}
def mk(name,L):
    P=np.concatenate([o['P'] for o in L]);N=np.concatenate([o['N'] for o in L]); me=np_mesh_multi(name,P,N,L); ob=bpy.data.objects.new(name,me); s.collection.objects.link(ob); return ob
def np_mesh_multi(name,P,N,L):
    me=scene.np_mesh(name,P,N); names=sorted({o['mat'] for o in L}); [me.materials.append(mats[n]) for n in names]
    me.polygons.foreach_set('material_index',np.concatenate([np.full(len(o['P']),names.index(o['mat']),np.int32) for o in L])); return me
ids=set(map(id,LM))|set(map(id,VB))
if [o for o in CAST if id(o) not in ids]: mk('cast',[o for o in CAST if id(o) not in ids])
ob=mk('lm',LM); vb=mk('vb',VB)
# --- unwrap
bpy.context.view_layer.objects.active=ob; ob.select_set(True); me=ob.data; me.uv_layers.new(name='lm')
import bmesh as bmm
bm=bmm.new(); bm.from_mesh(me); bmm.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5) if False else None; bm.free()
# weld for islands: build by position within part
def unwrap():
    """island per smooth-ish patch: group coplanar/near-coplanar connected tris inside each part, project, pack"""
    isl=[]  # (tri indices global, uv (n,3,2) metres)
    base=0
    for o in LM:
        P=o['P'];T=len(P); fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); ar=np.linalg.norm(fn,axis=1); un=fn/(ar[:,None]+1e-20)
        key=np.round(P.reshape(-1,3)/2e-5).astype(np.int64); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
        ed={}; adj=[[] for _ in range(T)]
        for t in range(T):
            for a in range(3):
                e=tuple(sorted((inv[t,a],inv[t,(a+1)%3])))
                if e in ed: 
                    for u in ed[e]: adj[t].append(u); adj[u].append(t)
                ed.setdefault(e,[]).append(t)
        seen=np.zeros(T,bool); order=np.argsort(-ar)
        for sd in order:
            if seen[sd]: continue
            st=[sd]; seen[sd]=True; g=[sd]; n0=un[sd]
            while st:
                t=st.pop()
                for u in adj[t]:
                    if not seen[u] and un[u]@n0>.72 and un[u]@un[t]>.80: seen[u]=True; st.append(u); g.append(u)
            g=np.array(g); a=np.array([1.,0,0]) if abs(n0[0])<.8 else np.array([0,1.,0]); 
            # align to longest extent
            t=np.cross(a,n0); t/=np.linalg.norm(t); b=np.cross(n0,t); q=P[g].reshape(-1,3); uv=np.stack([q@t,q@b],1)
            C=np.cov((uv-uv.mean(0)).T); w,V=np.linalg.eigh(C); 
            best=min(np.r_[np.linspace(0,PI/2,7)[:-1],math.atan2(V[1,1],V[0,1])],key=lambda r:np.prod(np.ptp(uv@np.array([[math.cos(r),-math.sin(r)],[math.sin(r),math.cos(r)]]),axis=0)+1e-3)); uv=uv@np.array([[math.cos(best),-math.sin(best)],[math.sin(best),math.cos(best)]])
            uv-=uv.min(0); 
            if np.ptp(uv[:,1])>np.ptp(uv[:,0]): uv=uv[:,::-1]
            isl.append([g+base,uv.reshape(-1,3,2)*o['lmw']])
        base+=T
    # merge tiny islands? just pack: shelf packing w/ binary search on scale
    sz=np.array([i[1].reshape(-1,2).max(0) for i in isl]); 
    def tryp(sc):
        w=np.ceil(sz*sc).astype(int)+4; o=np.lexsort((-w[:,0],-w[:,1])); pos=np.zeros((len(isl),2),int); x=y=h=0
        # skyline
        sky=np.zeros(LMS,int)
        shelf=[] 
        for i in o:
            ww,hh=w[i]
            if ww>LMS: return None
            for sh in shelf:
                if sh[2]>=hh and sh[0]+ww<=LMS and hh>=sh[2]*.6: pos[i]=(sh[0],sh[1]); sh[0]+=ww; break
            else:
                Y=(shelf[-1][1]+shelf[-1][2]) if shelf else 0
                if Y+hh>LMS: 
                    for sh in shelf:
                        if sh[2]>=hh and sh[0]+ww<=LMS: pos[i]=(sh[0],sh[1]); sh[0]+=ww; break
                    else: return None
                else: shelf.append([ww,Y,hh]); pos[i]=(0,Y)
        return pos
    lo,hi=5.,400.
    for _ in range(14):
        m=(lo+hi)/2; r=tryp(m); lo,hi=(m,hi) if r is not None else (lo,m)
    pos=tryp(lo); log('islands',len(isl),'texel/m',lo)
    UV=np.zeros((base,3,2))
    for i,(g,uv) in enumerate(isl): UV[g]=(uv*lo+pos[i]+2.)/LMS
    return UV
UV=unwrap(); me.uv_layers['lm'].data.foreach_set('uv',UV.reshape(-1).astype(np.float32)); me.update()
b=0
for o in LM: o['L']=UV[b:b+len(o['P'])]; b+=len(o['P'])
log('unwrapped')
# --- bake
s.cycles.max_bounces=5; s.cycles.diffuse_bounces=5; s.cycles.sample_clamp_indirect=8; s.cycles.use_denoising=False; s.cycles.use_adaptive_sampling=False; s.cycles.pixel_filter_type='BOX'
s.render.bake.use_pass_direct=True; s.render.bake.use_pass_indirect=True; s.render.bake.use_pass_color=False; s.render.bake.margin=3; s.render.bake.margin_type='EXTEND'
img=bpy.data.images.new('lm',LMS,LMS,float_buffer=True); 
for m in mats.values():
    n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; m.node_tree.nodes.active=n
ca=vb.data.color_attributes.new(name='bk',type='FLOAT_COLOR',domain='CORNER'); vb.data.color_attributes.active_color=ca; vb.data.attributes.active_color_name='bk'
import subprocess,pyoidn,cv2
OB=os.path.dirname(pyoidn.__file__)+'/oidn'
def pfm(p,a): open(p,'wb').write(f"PF\n{a.shape[1]} {a.shape[0]}\n-1.0\n".encode()+a.astype('<f4').tobytes())
def denoise(a):
    m=(a.sum(-1)>0).astype(np.float32); a=a.copy()
    for _ in range(10):
        w=cv2.blur(m,(3,3)); f=cv2.blur(a,(3,3))/np.maximum(w,1e-6)[...,None]; h=(m==0)&(w>1e-5); a[h]=f[h]; m[h]=1
    pfm('/tmp/i_'+NAME+'.pfm',a); os.chmod(OB+'/bin/oidnDenoise',0o755)
    r=subprocess.run([OB+'/bin/oidnDenoise','-f','RTLightmap','--hdr','/tmp/i_'+NAME+'.pfm','-o','/tmp/o_'+NAME+'.pfm','-d','cpu'],env={**os.environ,'LD_LIBRARY_PATH':OB+'/lib'},capture_output=True,text=True)
    if r.returncode: print(r.stdout[-500:],r.stderr[-500:]); return a
    d=open('/tmp/o_'+NAME+'.pfm','rb').read(); return np.frombuffer(d[-a.size*4:],'<f4').reshape(a.shape).copy()
res=[];vres=[]

for g in('moon','lamp','fire'):
    for k,l in scene.GROUPS.items():
        for o in l: o.hide_render=(k!=g)
    bgN.inputs[1].default_value=sets.SKY[NAME] if g=='moon' else 0
    for o in bpy.data.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active=ob; s.cycles.samples=SPP; s.render.bake.target='IMAGE_TEXTURES'
    bpy.ops.object.bake(type='DIFFUSE'); a=np.empty(LMS*LMS*4,np.float32); img.pixels.foreach_get(a); a=a.reshape(LMS,LMS,4)[...,:3]; log(g,'lm baked max',a.max(),'p99',np.percentile(a,99.5))
    d=a
    try: d=denoise(a)
    except Exception as e: log('denoise fail',e)
    res.append(d.mean(-1)); 
    ob.select_set(False); vb.select_set(True); bpy.context.view_layer.objects.active=vb; s.cycles.samples=VSPP; s.render.bake.target='VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE'); c=np.empty(len(vb.data.loops)*4,np.float32); ca=vb.data.color_attributes['bk']; ca.data.foreach_get('color',c); vres.append(c.reshape(-1,4)[:,:3].mean(1)); log(g,'v baked max',vres[-1].max())

L=np.stack(res,-1); V=np.stack(vres,-1)
# average vertex light over welded position+normal
P=np.concatenate([o['P'] for o in VB]).reshape(-1,3);N=np.concatenate([o['N'] for o in VB]).reshape(-1,3); q=np.round(np.concatenate([P*5e3,N*8],1)).astype(np.int64); _,inv,cn=np.unique(q,axis=0,return_inverse=True,return_counts=True); inv=inv.ravel()
V=np.stack([(np.bincount(inv,V[:,i])/cn)[inv] for i in range(3)],-1)
mx=np.array([max(np.percentile(L[...,i][L[...,i]>0],99.8),.02)*1.15 for i in range(3)]); log('scale',mx)
enc=np.sqrt(np.clip(L/mx,0,1)); img8=(enc[::-1]*255+.5).astype(np.uint8)
import cv2; cv2.imwrite(A+'set_'+NAME+'.webp',img8[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,93]); cv2.imwrite('/tmp/lm_'+NAME+'.jpg',cv2.resize(img8[...,::-1],(1024,1024),interpolation=cv2.INTER_AREA))
b=0; ve=np.sqrt(np.clip(V/mx,0,1))
for o in VB: n=len(o['P']); o['C']=ve[b:b+n*3].reshape(n,3,3); b+=n*3
# dynamic nodes: AO + local space
dyn=[o for o in rest if o['node'] not in ST]; dl=[localize(o) for o in dyn]
for nd in {o['node'] for o in dl}:
    G=[o for o in dl if o['node']==nd]; vertex_ao(G,40,.12 if NODES[nd]['mode']!='V' else .3)
st=[o for o in rest if o['node'] in ST]
pack(A+'set_'+NAME+'.bin',merge(LM)+merge(VB)+merge(st)+merge(dl),dict(nodes=nodes_meta(),lmscale=mx.round(4).tolist())); log('done')

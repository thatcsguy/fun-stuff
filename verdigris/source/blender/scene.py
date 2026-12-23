from kit import *
# name: (albedo rgb linear-ish, rough, metal, emission strength)
M={
'brass':((.72,.46,.18),.28,1),'brass_dark':((.38,.24,.10),.42,1),'copper':((.70,.33,.18),.3,1),'verdi':((.16,.42,.34),.6,.3),
'steel':((.6,.6,.62),.22,1),'iron':((.045,.05,.055),.45,.6),'gilt':((.9,.62,.22),.22,1),'signgold':((.95,.62,.2),.25,1),
'enamel':((.018,.085,.070),.15,0),'wood':((.16,.055,.028),.32,0),'wood_dark':((.06,.024,.014),.45,0),'marble':((.03,.12,.095),.12,0),
'marble_w':((.6,.56,.5),.2,0),'plaster':((.42,.38,.30),.85,0),'damask':((.05,.14,.125),.7,0),'tile':((.22,.20,.17),.25,0),'rug':((.16,.03,.03),.95,0),
'leather':((.17,.035,.03),.42,0),'china':((.8,.78,.72),.12,0),'coffee':((.03,.012,.005),.1,0),'felt':((.03,.09,.07),.95,0),
'bookr':((.2,.03,.02),.6,0),'bookg':((.03,.1,.07),.6,0),'bookb':((.03,.05,.12),.6,0),'bookt':((.3,.18,.07),.6,0),'paper':((.65,.55,.38),.8,0),
'leaf':((.05,.14,.035),.5,0),'soil':((.03,.02,.012),.95,0),'ebony':((.012,.01,.01),.25,0),'cork':((.3,.17,.08),.9,0),'gauge':((.75,.68,.52),.4,0),
'milk':((.85,.82,.75),.3,0),'botA':((.02,.12,.09),.1,0),'botB':((.25,.09,.015),.1,0),'botC':((.12,.015,.02),.1,0),'mirror':((.8,.8,.82),.05,1),
'bean0':((.05,.02,.01),.35,0),'bean1':((.14,.06,.025),.4,0),'bean2':((.09,.05,.025),.45,0),'bean3':((.025,.014,.014),.3,0),
'syr0':((.7,.5,.2),.2,0),'syr1':((.35,.15,.04),.2,0),'syr2':((.6,.2,.02),.2,0),'icecube':((.7,.8,.85),.1,0),
'glow':((1,.62,.28),.5,0,30),'opalglow':((1,.72,.42),.5,0,9),'opal':((1,.75,.45),.5,0,5),'firebox':((1,.32,.06),.5,0,12),
}
M.update({'windark':((.015,.02,.03),.1,0),'cobble':((.16,.165,.18),.4,0),'flag':((.22,.22,.21),.7,0),'brick':((.22,.09,.06),.8,0),'stone':((.26,.255,.235),.8,0),'stucco':((.34,.30,.24),.9,0),'slate':((.045,.05,.065),.5,0),'wet':((.06,.06,.07),.2,0),'puddle':((.02,.022,.03),.05,0),
'paintg':((.03,.10,.075),.4,0),'paintb':((.03,.06,.13),.4,0),'paintr':((.18,.03,.025),.4,0),'paintc':((.45,.41,.33),.4,0),'terra':((.30,.12,.06),.8,0),'cloth':((.5,.47,.40),.9,0),'clothr':((.28,.08,.07),.9,0),
'velvet':((.30,.012,.022),.9,0),'ox':((.16,.025,.022),.5,0),'ivory':((.52,.46,.36),.5,0),'plank':((.17,.085,.045),.5,0),'parquet':((.13,.055,.028),.4,0),'giltflat':((.7,.48,.16),.4,.6),'waveA':((.03,.09,.15),.6,0),'waveB':((.05,.15,.20),.6,0),'canvas':((.42,.36,.27),.9,0),'rope':((.33,.24,.14),.9,0),'aud':((.03,.03,.04),.9,0),'audr':((.10,.02,.025),.9,0),'audg':((.02,.05,.05),.9,0),'glovew':((.6,.56,.48),.8,0),'dialpaper':((.7,.64,.5),.6,0),'backdrop':((.05,.08,.16),.9,0),
'snow':((.72,.76,.82),.9,0),'ice':((.5,.62,.70),.1,0),'sea':((.015,.05,.065),.1,0),'wave':((.03,.10,.12),.1,0),'icecl':((.55,.70,.78),.08,0),'foam':((.7,.76,.80),.6,0),'drop':((.5,.62,.68),.05,0),'gullw':((.7,.7,.68),.8,0),'gullg':((.35,.36,.38),.8,0),'hull':((.06,.035,.022),.5,0),
'dome':((.02,.035,.085),.6,0),'chart':((.5,.44,.32),.9,0),'globe':((.35,.30,.19),.4,0),'glassdark':((.02,.03,.05),.05,0),'blueprint':((.04,.09,.20),.9,0),'spring':((.45,.47,.52),.25,1),'emberbean':((.05,.02,.01),.4,0),
'winlit':((1,.62,.28),.5,0,3),'winlit2':((1,.62,.28),.5,0,1.5),'foot':((1,.7,.35),.5,0,10),'dialglow':((.6,.75,1),.5,0,2),'crackglow':((1,.4,.05),.5,0,8),'starglow':((1,.85,.5),.5,0,8)})
GLASSX={'lampglass'}
for i in range(4): M[f'label{i}']=((.75,.68,.5),.4,0)
for i in range(3): M[f'slabel{i}']=((.75,.68,.5),.4,0)
GLASS={'glass','glassgreen','glassamber','winglass','stainA','stainB','stainC','lens','cupglass','lampglass'}
def make_mats(bake=False):
    out={}
    for k,v in M.items():
        m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial')
        if len(v)>3 and v[3] and not bake:
            e=nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*v[0],1); e.inputs[1].default_value=v[3]; nt.links.new(e.outputs[0],o.inputs[0])
        elif bake:
            d=nt.nodes.new('ShaderNodeBsdfDiffuse'); c=np.array(v[0]); 
            if v[2]>.5: c=c*.75
            d.inputs[0].default_value=(*c,1); nt.links.new(d.outputs[0],o.inputs[0])
        else:
            b=nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value=(*v[0],1); b.inputs['Roughness'].default_value=v[1]; b.inputs['Metallic'].default_value=v[2]; nt.links.new(b.outputs[0],o.inputs[0])
        out[k]=m
    return out
def np_mesh(name,P,N=None,uv=None):
    n=len(P); me=bpy.data.meshes.new(name); me.vertices.add(n*3); me.vertices.foreach_set('co',P.reshape(-1).astype(np.float32))
    me.loops.add(n*3); me.loops.foreach_set('vertex_index',np.arange(n*3,dtype=np.int32)); me.polygons.add(n); me.polygons.foreach_set('loop_start',np.arange(n,dtype=np.int32)*3)
    if uv is not None:
        l=me.uv_layers.new(name='lm'); l.data.foreach_set('uv',uv.reshape(-1).astype(np.float32))
    me.update(calc_edges=True)
    if N is not None: me.normals_split_custom_set(N.reshape(-1,3).tolist())
    return me
GROUPS={}
def lights():
    col=bpy.context.scene.collection
    def L(g,t,loc,e,c=(1,1,1),size=.1,rot=None,sy=None,tgt=None,spot=None):
        d=bpy.data.lights.new(g,t); d.energy=e; d.color=c
        if t=='AREA': d.shape='RECTANGLE'; d.size=size; d.size_y=sy or size
        elif t=='SUN': d.angle=size
        else: d.shadow_soft_size=size
        if spot: d.spot_size=spot; d.spot_blend=.8
        o=bpy.data.objects.new(g,d); o.location=loc
        if tgt is not None: o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        col.objects.link(o); GROUPS.setdefault(g,[]).append(o)
    blue=(1,1,1) 
    # moon: through the rose + side windows (monochrome; tinted live)
    L('moon','SUN',(0,20,12),3.2,blue,.012,tgt=(0.4,5.0,0.2) if False else None,rot=None)
    s=GROUPS['moon'][0]; s.rotation_euler=Vector((-.10,-.80,-.42)).to_track_quat('-Z','Y').to_euler()
    L('moon','AREA',(0,9.75,3.3),130,blue,3.9,tgt=(0,0,2.2))
    for sx in(-1,1):
        for y in(1.0,4.2,7.4):
            L('moon','AREA',(sx*5.42,y,3.95),26,blue,1.0,sy=1.4,tgt=(0,y-.4,1.4))
            if y>1.5: L('moon','AREA',(sx*5.42,y,1.8),20,blue,.8,sy=1.3,tgt=(0,y-.4,.6))
    L('moon','AREA',(0,3.5,7.2),150,blue,8,sy=11,tgt=(0,3.4999,0))
    # lamps
    for x in(-2.35,-.78,.78,2.35): L('lamp','POINT',(x,.25,2.36),42,size=.06)
    L('lamp','POINT',(0,4.8,4.35),150,size=.17)
    for i,(R,tx,ty) in enumerate([(.42,.5,.1),(.68,-.35,.25),(.98,.16,-.2)]):
        m=Matrix.Translation((0,4.8,4.35))@Matrix.Rotation(ty,4,'Y')@Matrix.Rotation(tx,4,'X')
        for k in range(2+i):
            a=TAU*k/(2+i)+i; L('lamp','POINT',tuple(m@Vector((R*math.cos(a),R*math.sin(a),0))),18,size=.05)
    for s in(-1,1):
        L('lamp','POINT',(s*3.1,9.2-.22,2.25),32,size=.06); L('lamp','POINT',(s*4.75,5.8,1.95),30,size=.06)
        for y in(4.2,7.4): L('lamp','POINT',(s*4.25,y+.1,1.02),9,size=.03)
        L('lamp','POINT',(s*1.18,-3.24,2.75),26,size=.06)
        L('lamp','POINT',(s*4.3,3.0,4.6),30,size=.1); L('lamp','POINT',(s*4.3,7.2,4.6),30,size=.1)
    for x,y in [(-1.75,3.9),(1.85,3.5),(1.7,6.6),(-.2,7.6)]: L('lamp','POINT',(x+.05,y+.12,1.02),8,size=.03)
    L('lamp','POINT',(-1.89,7.06,1.02),9,size=.03)
    L('lamp','AREA',(0,-3.25,3.72),18,size=2.8,sy=.5,tgt=(0,0,2.0))
    # furnace: the machine's mouth
    m=Matrix.Translation((-1.27,0,1.05))@Matrix.Rotation(.40,4,'Z')
    p=m@Vector((0,-.24,.80)); q=m@Vector((0,-1.6,.3))
    L('fire','AREA',tuple(p),26,size=.26,sy=.08,tgt=tuple(q)); L('fire','POINT',tuple(m@Vector((0,-.42,.72))),9,size=.05)
def build_scene(out,bake=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'
    mats=make_mats(bake); by={}
    for o in out:
        if o['mode']=='I' or (o['mat'] in GLASS): continue
        by.setdefault(o['mat'],[]).append(o)
    for k,l in by.items():
        me=np_mesh(k,np.concatenate([o['P'] for o in l]),np.concatenate([o['N'] for o in l])); me.materials.append(mats[k]); ob=bpy.data.objects.new(k,me); s.collection.objects.link(ob)
    lights()
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    bg=[n for n in w.node_tree.nodes if n.type=='BACKGROUND'][0]; bg.inputs[0].default_value=(.02,.05,.13,1); bg.inputs[1].default_value=0 if bake else .6
    return s
def camera(s,loc,tgt,fov=40,w=1280,h=720):
    c=bpy.data.cameras.new('c'); c.sensor_fit='VERTICAL'; c.angle_y=math.radians(fov); o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); s.collection.objects.link(o); s.camera=o
    s.render.resolution_x=w; s.render.resolution_y=h

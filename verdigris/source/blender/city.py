import sys; from kit import *; import random, cv2, os
A=os.path.expanduser('~/game/site/assets/tex/')
def house(r,x,y,w,d,h,win):
    with at(x,y,0):
        box(w,d,h,'wall',.03,1,base=True); k=r.random()
        with at(z=h):
            box(w*1.06,d*1.06,.25,'trim',.04,1,base=True)
            if k<.45: # mansard
                H=r.uniform(1.6,2.8); a,b=w*.5,d*.5; q=.62; add([(-a,-b,.25),(a,-b,.25),(a,b,.25),(-a,b,.25),(-a*q,-b*q,H),(a*q,-b*q,H),(a*q,b*q,H),(-a*q,b*q,H)],[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]],'roof',ang=20)
                for i in range(max(1,int(w/2.2))):
                    xx=-w/2+(i+.5)*w/max(1,int(w/2.2)); box(.8,.7,1.1,'wall',.02,1,c=(xx,-b*.86,.9)); 
                    if r.random()<.5: box(.42,.05,.6,'win',0,c=(xx,-b*.86-.36,.95))
                top=H
            elif k<.75: # gable
                H=r.uniform(2,3.6); a,b=w*.53,d*.53; add([(-a,-b,.25),(a,-b,.25),(a,b,.25),(-a,b,.25),(0,-b,H),(0,b,H)],[[0,1,4],[1,2,5,4],[2,3,5],[3,0,4,5]],'roof',ang=20); top=H*.6
                if r.random()<.6: 
                    with along((0,-b-.03,H*.42),(0,-1,0)): cyl(.42,.05,'win',16)
            elif k<.88: # dome
                R=min(w,d)*.42; lathe([(R,.2),(R,1.0),(R*1.08,1.05),(R*1.0,1.3),(R*.92,R*.7+1),(R*.6,R*1.15+1),(R*.25,R*1.4+1),(R*.2,R*1.7+1),(1e-5,R*2.1+1)],'roofc',24,cap=False,ang=60); top=1
            else: # tank on legs
                for q in ring_pts(.8,4): tube([(q[0],q[1],0),(q[0]*.9,q[1]*.9,2.2)],.08,'iron',5)
                with at(z=2.2): lathe([(1e-5,0),(1.1,0),(1.1,1.8),(1.2,1.85),(1e-5,2.7)],'roof',18,cap=False,ang=30)
                top=1
            for i in range(r.randint(1,3)):
                xx=r.uniform(-w*.4,w*.4); yy=r.uniform(-d*.2,d*.3); hh=top+r.uniform(1.,2.8); box(.55,.5,hh,'wall',.02,1,c=(xx,yy,hh/2)); box(.7,.62,.18,'trim',.02,1,c=(xx,yy,hh))
                for j in(-.14,.14): 
                    with at(xx+j,yy,hh): cyl(.09,.5,'roof',8)
            if r.random()<.18:
                with at(r.uniform(-w*.3,w*.3),-d*.1,top+1.4,rx=PI/2): gear(1.0,16,.18,'iron',5,b=0)
        nx=max(1,int(w/1.25)); nz=int(h/1.9)
        for i in range(nx):
            for j in range(nz):
                xx=-w/2+(i+.5)*w/nx; zz=h-1.3-j*1.9; box(.62,.08,1.05,'trim',0,c=(xx,-d/2-.02,zz)); 
                if r.random()<win: box(.48,.06,.9,r.choice(['win','win','win2']),0,c=(xx,-d/2-.07,zz)); box(.05,.08,.9,'iron',0,c=(xx,-d/2-.09,zz)); box(.48,.08,.05,'iron',0,c=(xx,-d/2-.09,zz+.1))
                else: box(.48,.06,.9,'dark',0,c=(xx,-d/2-.07,zz))
def tower():
    H=26; w=5.2
    box(w,w,H,'wall',.08,1,base=True)
    for s in(-1,1):
        for t in(-1,1): box(.7,.7,H+.6,'trim',.05,1,c=(s*w/2,t*w/2,(H+.6)/2))
    for z in(6,12,18,H-.2): box(w+.7,w+.7,.45,'trim',.1,1,c=(0,0,z))
    for z in(8,14): 
        for x in(-1.2,0,1.2): box(.6,.2,2.6,'win2' if (x+z)%3<1.5 else 'dark',.02,1,c=(x,-w/2-.05,z+1))
    with at(z=H): 
        box(w+1.4,w+1.4,.7,'trim',.12,1,base=True); box(w+.5,w+.5,6.4,'wall',.08,1,base=True)
        with at(0,-w/2-.28,3.6):
            with along((0,0,0),(0,-1,0)): 
                lathe(rprof([(2.35,-.1),(2.75,-.1),(2.75,.18),(2.55,.3),(2.38,.25)],.05),'brassy',64,cap=False); lathe([(1e-5,.06),(2.4,.06)][::-1],'face',64,cap=False)
                for i in range(12): 
                    a=TAU*i/12
                    with at(2.0*math.cos(a),2.0*math.sin(a),.1,rz=a): box(.44 if i%3==0 else .3,.12,.06,'iron',0)
        for s in(-1,1): 
            for t in(-1,1):
                with at(s*(w/2+.35),t*(w/2+.35),.7): lathe([(.45,0),(.45,5.4),(.6,5.6),(.4,6.2),(.15,8.4),(1e-5,9.4)],'roofc',12,cap=False,ang=40)
        with at(z=6.4): 
            box(w+1.3,w+1.3,.5,'trim',.1,1,base=True); a=w/2+.2
            add([(-a,-a,.5),(a,-a,.5),(a,a,.5),(-a,a,.5),(-a*.62,-a*.62,4.2),(a*.62,-a*.62,4.2),(a*.62,a*.62,4.2),(-a*.62,a*.62,4.2)],[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],'roofc',ang=20)
            with at(z=4.2):
                for q in ring_pts(1.4,8): tube([(q[0],q[1],0),(q[0],q[1],2.2)],.14,'trim',6)
                with at(z=.9): sphere(.75,'win',16,10)
                with at(z=2.2): lathe([(1.9,0),(1.9,.2),(1.5,.6),(.9,1.6),(.3,3.2),(.12,5.2),(1e-5,7.5)],'roofc',20,cap=False,ang=40)
        for s in(-1,1):
            with at(s*(w/2+.9),-w/2-.1,2.4,rx=PI/2): gear(1.25,20,.25,'iron',6,b=0)
def layer(name,fn,loc,tgt,fov,W,H,spp,fog):
    PARTS.clear(); fn(); out=finalize()
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.render.film_transparent=True; s.view_settings.view_transform='Raw'; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_mode='RGBA'
    col={'wall':(.30,.28,.27),'trim':(.42,.40,.38),'roof':(.10,.12,.14),'roofc':(.16,.36,.30),'iron':(.07,.07,.08),'dark':(.02,.02,.03),'brassy':(.5,.35,.15),'win':(0,0,0),'win2':(0,0,0),'face':(0,0,0)}
    by={}; mats={}
    for o in out: by.setdefault(o['mat'],[]).append(o)
    for k,l in by.items():
        m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); ou=nt.nodes.new('ShaderNodeOutputMaterial'); mats[k]=nt
        if k in('win','win2','face'):
            e=nt.nodes.new('ShaderNodeEmission'); e.name='E'; nt.links.new(e.outputs[0],ou.inputs[0])
        else:
            d=nt.nodes.new('ShaderNodeBsdfPrincipled'); d.inputs['Base Color'].default_value=(*col[k],1); d.inputs['Roughness'].default_value=.45 if 'roof' in k else .8; nt.links.new(d.outputs[0],ou.inputs[0])
            if k=='wall':
                n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.4; n.inputs['Detail'].default_value=8; r=nt.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value=.12; r.inputs[4].default_value=.42; nt.links.new(n.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],d.inputs['Base Color'])
        import scene as S
        me=S.np_mesh(k,np.concatenate([o['P'] for o in l]),np.concatenate([o['N'] for o in l])); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new(k,me))
    import scene as S; S.camera(s,loc,tgt,fov,W,H); s.camera.data.clip_end=2000
    sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); s.collection.objects.link(sun); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; bg=[n for n in w.node_tree.nodes if n.type=='BACKGROUND'][0]; bg.inputs[0].default_value=(1,1,1,1)
    def shot(sd,se,amb,em):
        sun.data.energy=se; sun.data.angle=.02; sun.rotation_euler=Vector(sd).to_track_quat('-Z','Y').to_euler(); bg.inputs[1].default_value=amb
        for k,v in em.items():
            if k in mats: mats[k].nodes['E'].inputs[1].default_value=v
        s.render.filepath='/tmp/c.exr'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load('/tmp/c.exr',check_existing=False); a=np.empty(W*H*4,np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(H,W,4)[::-1]
    night=shot((.45,-.75,-.42),3.2,.10,{'win':0,'win2':0,'face':0}); lit=shot((0,0,-1),0,0.0,{'win':1.0,'win2':.5,'face':1.0}); dawn=shot((-.8,.35,-.28),4.0,.45,{'win':0,'win2':0,'face':.5})
    al=night[...,3]; R=np.sqrt(np.clip(night[...,0]*.9,0,1)); G=np.sqrt(np.clip(lit[...,0],0,1)); B=np.sqrt(np.clip(dawn[...,0]*.8,0,1)); h=np.linspace(1,0,H)[:,None]
    img=np.stack([R,G,B,al],-1); o=(np.clip(img,0,1)*255+.5).astype(np.uint8); cv2.imwrite(A+name+'.webp',o[...,[2,1,0,3]],[cv2.IMWRITE_WEBP_QUALITY,90]); cv2.imwrite('/tmp/'+name+'.png',(np.clip(img[...,:3]*al[...,None]+(1-al[...,None])*.3,0,1)*255).astype(np.uint8)[...,::-1])
def near():
    r=random.Random(11)
    for row,(y,n,h0) in enumerate(((0,13,9),(9,12,13),(20,11,16.5))):
        x=-34
        while x<34:
            w=r.uniform(4,7.5); house(r,x+w/2,y+r.uniform(-1,1),w*.94,5.5,h0+r.uniform(-2.2,2.4),.33); x+=w
def far():
    r=random.Random(23)
    for y in range(0,70,14):
        x=-75
        while x<75: 
            w=r.uniform(4,9); house(r,x+w/2,y,w*.95,6,12+y*.20+r.uniform(-4,5),.22); x+=w
    for x,h,m in((-46,30,0),(-20,34,1),(28,31,1),(50,37,0),(8,27,0)):
        with at(x,40,0): lathe([(3,0),(2.6,h*.7),(3.1,h*.72),(3.1,h*.76),(2.2,h*.78),(2.0,h*.9),(1.2,h*.98),(.3,h*1.15),(1e-5,h*1.35)] if m else [(2.0,0),(1.4,h*.95),(1.8,h*.96),(1.8,h),(1.2,h)],'roofc' if m else 'wall',20,cap=False,ang=30)
if __name__=='__main__':
    with lod(.6):
        layer('city_near',near,(0,-90,20),(0,10,13.5),17,2048,840,48,0)
        layer('city_far',far,(0,-190,26),(0,30,21),13,2048,640,40,0)
        layer('city_tower',tower,(0,-85,24),(0,0,24.5),36,720,1440,64,0)

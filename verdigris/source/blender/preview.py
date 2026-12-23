import sys; from kit import *; import cafe, scene
cafe.build(); out=finalize()
s=scene.build_scene(out)
tint={'moon':(.28,.5,1),'lamp':(1,.6,.28),'fire':(1,.3,.06)}
for g,l in scene.GROUPS.items():
    for o in l: o.data.color=tint[g]
s.cycles.samples=int(sys.argv[1]) if len(sys.argv)>1 else 24
s.cycles.use_denoising=True; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.6
V={'game':((0,-2.9,1.78),(0,.6,1.42),40),'title':((1.6,5.4,1.75),(-.35,-1.2,1.75),42),'hall':((0,-1.0,2.2),(0,9,2.6),58),'ig':((-.35,-2.0,1.75),(-1.2,0,1.72),32),'right':((.9,-1.7,1.7),(1.0,.1,1.2),36)}
for v in (sys.argv[2].split(',') if len(sys.argv)>2 else V):
    scene.camera(s,*V[v],w=1120,h=630); s.render.filepath=f'/tmp/pv_{v}.png'; bpy.ops.render.render(write_still=True)

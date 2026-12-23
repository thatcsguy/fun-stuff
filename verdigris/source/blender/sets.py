"""The six places of the night she stopped. z-up metres; camera usually looks toward +y."""
from cafe import *
import cafe, random
def V3(*a): return np.array(a,float)
def slab(x0,y0,x1,y1,z,mat,n=1,m=1,grain=0):
    xs=np.linspace(x0,x1,n+1); ys=np.linspace(y0,y1,m+1); add([(x,y,z) for y in ys for x in xs],[[j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i] for j in range(m) for i in range(n)],mat,grain=grain)
def lantern(r=.13,h=.34,lit=True,node_=None):
    """hexagonal street lantern, origin at its foot"""
    lathe(rprof([(1e-5,-.05),(.03,-.05),(.035,-.02),(r*.62,0),(r*.66,.015),(r*.5,.02)],.004),'iron',18,cap=False)
    for i in range(6):
        a=TAU*i/6; tube([(r*.6*math.cos(a),r*.6*math.sin(a),.01),(r*math.cos(a),r*math.sin(a),h)],.0075,'iron',5)
    A=[TAU*i/6 for i in range(6)]; grid(np.array([[(q*math.cos(a),q*math.sin(a),z) for a in A] for q,z in((r*.58,.02),(r*.97,h-.01))]),'lampglass',ang=20)
    with at(z=h): lathe(rprof([(r*1.22,0),(r*1.22,.018),(r*.95,.03),(r*.55,.12),(r*.5,.14),(r*.58,.16),(r*.3,.2),(1e-5,.21)],.004),'iron',6,cap=False,ang=20)
    with at(z=h+.2): finial(.022,.09,'brass')
    if lit is not None:
        def fl():
            with at(z=.10): lathe([(1e-5,0),(.022,.02),(.034,.06),(.024,.11),(1e-5,.17)],'glow',12,cap=False,ang=80)
        if node_:
            with node(node_,'D'): fl()
        else: fl()
def lamppost(lit=True,node_=None,H=2.72):
    lathe(rprof([(1e-5,0),(.17,0),(.17,.10),(.13,.14),(.13,.46),(.15,.49),(.10,.56),(.075,.62)],.012),'iron',8,cap=False,ang=25)
    with at(z=.60): lathe([(.060,0),(.046,H-.95)],'iron',24,flute=(12,.05),ang=50)
    for z in(.62,1.05,H-.42): 
        with at(z=z): lathe(rprof([(.055,0),(.078,.015),(.078,.04),(.055,.055)],.006),'iron',20,cap=False)
    tube([(-.34,0,H-.24),(.34,0,H-.24)],.014,'iron',8)
    for s in(-1,1):
        with at(s*.34,0,H-.24): sphere(.024,'brass',10,8)
        scroll((s*.13,0,H-.36),.17,'iron',.010,fl=-s)
    tube([(0,0,H-.38),(0,0,H+.02)],.026,'iron',10)
    with at(z=H+.04): lantern(.15,.40,lit,node_)
def pane_window(w,h,lit,col='paintg',nx=2,nz=3,sill='stone'):
    """sash window; origin bottom centre on the wall plane, facing -y"""
    m='winlit' if lit==1 else 'winlit2' if lit==2 else 'windark'
    with at(0,-.012,h/2): add([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[[0,1,2,3]],m)
    with at(0,0,h/2): sweep_rect(w,h,[(.0,.0),(.0,.05),(.03,.065),(.075,.065),(.085,.05),(.085,0)],col)
    for i in range(1,nx): box(.028,.03,h,col,.004,1,c=(-w/2+w*i/nx,-.028,h/2))
    for k in range(1,nz): box(w,.034 if k*2!=nz else .05,.028,col,.004,1,c=(0,-.03,h*k/nz))
    box(w+.26,.20,.07,sill,.012,1,c=(0,-.07,-.075)); box(w+.24,.10,.15,sill,.012,1,c=(0,-.04,h+.155))
def door(w=.9,h=2.1,col='paintr'):
    with at(0,-.01,h/2): sweep_rect(w,h,[(0,0),(0,.05),(.04,.08),(.11,.08),(.13,.05),(.13,0)],'stone')
    box(w,.05,h,col,.004,1,c=(0,-.01,h/2))
    for x in(-w*.24,w*.24):
        for z,hh in((h*.24,h*.36),(h*.68,h*.44)):
            with at(x,-.036,z): panel(w*.40,hh,col)
    with along((w*.36,-.06,h*.47),(0,-1,0)): sphere(.03,'brass',12,8)
    with at(0,-.012,h+.17): add([(-w/2,0,-.12),(w/2,0,-.12),(w/2,0,.14),(-w/2,0,.14)],[[0,1,2,3]],'winlit')
    with at(0,-.0,h+.17): sweep_rect(w,.26,[(0,0),(0,.05),(.03,.07),(.10,.07),(.12,0)],'stone')
    box(w+.5,.42,.15,'stone',.02,1,c=(0,-.2,.075)); box(w+.3,.24,.15,'stone',.02,1,c=(0,-.12,.22))
def shopfront(w,name,col,r):
    """timber shop with big lit panes and a fascia sign"""
    for x in np.linspace(-w/2+.09,w/2-.09,4): box(.15,.16,2.6,col,.015,1,c=(x,-.08,1.3)); box(.21,.21,.22,col,.015,1,c=(x,-.09,.11)); box(.21,.21,.1,col,.015,1,c=(x,-.09,2.45))
    box(w,.12,.62,col,.01,1,c=(0,-.05,.31))
    for i in range(3):
        cx=-w/2+.09+(i+.5)*(w-.18)/3; pw=(w-.18)/3-.17
        if i==1 and w>2.6:
            box(pw,.05,2.25,col,.006,1,c=(cx,-.06,1.12)); add([(cx-pw*.38,-.09,1.0),(cx+pw*.38,-.09,1.0),(cx+pw*.38,-.09,2.1),(cx-pw*.38,-.09,2.1)],[[0,1,2,3]],'winlit')
            with at(cx,-.09,1.55): sweep_rect(pw*.76,1.1,[(0,0),(0,.02),(.03,.03),(.05,0)],col)
        else:
            add([(cx-pw/2,-.04,.66),(cx+pw/2,-.04,.66),(cx+pw/2,-.04,2.35),(cx-pw/2,-.04,2.35)],[[0,1,2,3]],'winlit')
            for k in(1,2): box(.022,.03,1.7,col,.003,1,c=(cx-pw/2+pw*k/3,-.05,1.5)); box(pw,.03,.022,col,.003,1,c=(cx,-.05,.66+1.7*k/3))
            for k in range(5): 
                x=cx-pw*.36+pw*.18*k; hh=r.uniform(.12,.42); box(.10,.05,hh,'ebony',.01,1,c=(x,-.047,.66+hh/2))
    box(w+.1,.22,.44,col,.02,1,c=(0,-.10,2.78)); box(w+.24,.36,.10,col,.02,1,c=(0,-.16,3.05))
    with at(0,-.225,2.78,rx=PI/2): text(name,.27,.02,'gilt',b=.003)
def facade(w,n,r,shop=None,col='paintg',wall='brick',lod_=1,dr=True):
    """a terraced house facing -y, ground line z=0; returns its height"""
    G=3.15; F=2.65; z=0
    with lod(lod_):
        for f in range(n+1):
            h=G if f==0 else F; jut=0 if f==0 else -.0
            box(w,1.2,h,wall if f or not shop else 'stone',0,c=(0,.6,z+h/2),grain=0)
            if f: 
                box(w+.02,.16,.13,'stone',.015,1,c=(0,-.03,z+.02)); k=2 if w<3.7 else 3
                for i in range(k):
                    with at(-w/2+(i+.5)*w/k,0,z+.62): pane_window(.86,1.45,r.choice([0,0,1,2,0,2,0]),r.choice([col,'paintc']))
                    if r.random()<.25:
                        with at(-w/2+(i+.5)*w/k,-.16,z+.50): box(.95,.16,.16,'wood_dark',.01,1); [sphere_at(r.uniform(-.4,.4),r.uniform(-.03,.03),.12,.07,'leaf') for _ in range(7)]
            elif shop:
                with at(0,0,0): shopfront(w-.24,shop,col,r)
            else:
                d=-w*.26 if r.random()<.5 else w*.26
                with at(d,0,.0): door(.9,2.1,r.choice(['paintr','paintg','paintb']))
                with at(-d*.95,0,.95): pane_window(1.15,1.45,r.choice([1,1,2]),col,3,3)
            z+=h
        box(w+.05,.34,.16,'stone',.02,1,c=(0,-.10,z+.05)); box(w+.05,.22,.12,'stone',.02,1,c=(0,-.04,z-.08))
        for i in range(int(w/.42)): box(.12,.16,.14,'stone',.01,1,c=(-w/2+.21+i*.42,-.09,z-.11))
        # slate roof, dormer, chimney
        H=1.9; add([(-w/2,-.12,z+.12),(w/2,-.12,z+.12),(w/2,1.5,z+.12+H),(-w/2,1.5,z+.12+H)],[[0,1,2,3]],'slate',grain=0)
        if r.random()<.7:
            with at(r.uniform(-w*.2,w*.2),.12,z+.25): 
                box(1.2,1.0,1.25,'slate',.01,1,c=(0,.5,.62)); 
                with at(0,0,.22): pane_window(.7,.85,r.choice([0,1]),col,2,2)
                add([(-.75,-.12,1.22),(.75,-.12,1.22),(0,-.12,1.75),(-.75,1.2,1.22),(.75,1.2,1.22),(0,1.2,1.75)],[[0,1,2],[0,2,5,3],[1,4,5,2]],'slate')
        cx=r.choice([-1,1])*(w/2-.35); box(.6,.6,2.4,'brick',.01,1,c=(cx,1.0,z+1.6)); box(.72,.72,.14,'stone',.02,1,c=(cx,1.0,z+2.8))
        for q in(-.15,.15): 
            with at(cx+q,1.0,z+2.85): lathe(rprof([(.09,0),(.075,.35),(.10,.38),(.10,.43),(.06,.43)],.01),'terra',10,cap=False)
        if r.random()<.8: tube([(w/2-.08,-.10,.05),(w/2-.08,-.10,z-.2)],.045,'iron',8)
    return z
def sphere_at(x,y,z,r,m):
    with at(x,y,z): sphere(r,m,7,5)
def hangsign(kind='key'):
    """bracket sign, origin at wall facing -y"""
    tube([(0,0,0),(0,-.95,0)],.016,'iron',6); scroll((0,-.0,-.0),.01,'iron',.004); tube(catmull([(0,0,-.42),(0,-.25,-.32),(0,-.55,-.03)],6),.012,'iron',6)
    with at(0,-.66,-.34,rz=PI/2): 
        with along((0,-.0,0),(0,-1,0)): lathe(rprof([(1e-5,-.02),(.24,-.02),(.26,-.01),(.26,.01),(.24,.02),(1e-5,.02)],.004),'paintg',28,cap=False)
        with at(0,-.03,0): 
            with along((0,0,0),(0,-1,0)): torus(.225,.008,'gilt',36,6); gear(.13,12,.015,'gilt',5,b=0)
    for y in(-.52,-.80): tube([(0,y,0),(0,y,-.10)],.005,'iron',5)
def barrel(r=.3,h=.8,m='wood_dark'):
    lathe([(r*.82,0),(r*.95,h*.2),(r,h*.5),(r*.95,h*.8),(r*.82,h)],m,20,ang=60)
    for z,q in((.08,.86),(.24,.965),(.76,.965),(.92,.86)): 
        with at(z=h*z): lathe([(r*q*1.012+.004,-.025),(r*q*1.012+.004,.025)],'iron',20,cap=False)
def crate(s=.6,m='wood_dark'):
    box(s*.94,s*.94,s*.94,m,.004,1,c=(0,0,s/2))
    for sx in(-1,1):
        for sy in(-1,1): box(.07,.07,s,m,.008,1,c=(sx*(s/2-.03),sy*(s/2-.03),s/2))
    for z in(.04,s-.04):
        for q in(-1,1): box(s,.03,.08,m,.006,1,c=(0,q*(s/2-.01),z)); box(.03,s,.08,m,.006,1,c=(q*(s/2-.01),0,z))
# ============================================================ 1. Tanner Street
def street():
    r=random.Random(11)
    slab(-2.05,-5,2.05,26,0,'cobble',6,30,grain=1)
    for s in(-1,1):
        slab(s*2.05 if s>0 else -3.1,-5,3.1 if s>0 else -2.05,26,.13,'flag',2,24,grain=1); box(.16,31,.17,'stone',.02,1,c=(s*2.02,10.5,.065),grain=1)
        for y in np.arange(-4,26,.92): box(.012,.9,.004,'ebony',0,c=(s*2.6,y,.131))
        slab(s*1.78-.14,-5,s*1.78+.14,26,.004,'wet',1,20,grain=1)
    for x,y,w,l in((-.55,1.0,.55,.34),(.5,3.6,.7,.42),(-.9,5.4,.8,.5),(.2,8.5,1.1,.5),(-.6,12,.9,.6),(.9,.1,.42,.28)):
        a=np.linspace(0,TAU,26,endpoint=False); P=[(x+w*math.cos(t)*(1+.18*math.sin(3*t+x)),y+l*math.sin(t)*(1+.15*math.cos(2*t+y)),.006) for t in a]; add(P,[list(range(26))],'puddle')
    L=[(-3.6,3.6,3,None),(0,3.4,2,'TANNER & DAUGHTER'),(3.5,3.6,3,None),(7.0,3.3,2,'CLOCKS REPAIRED'),(10.4,3.6,3,None),(14,3.6,2,None),(17.6,3.6,3,None),(21.3,3.8,3,None)]
    Rr=[(-3.4,3.8,2,None),(.35,3.6,3,'HATS AND HEADS'),(3.9,3.5,2,None),(7.5,3.7,3,'WICKS, OIL & GLASS'),(11.2,3.6,2,None),(14.8,3.6,3,None),(18.4,3.6,2,None),(22,3.8,3,None)]
    cols=['paintg','paintb','paintr','paintg','paintb']
    for s,Q in((-1,L),(1,Rr)):
        for i,(y,w,n,shop) in enumerate(Q):
            with at(s*3.1,y,.13,rz=-s*PI/2): facade(w-.02,n,r,shop,cols[(i+(s>0)*2)%5],['brick','brick','stucco','brick'][(i*3+(s>0))%4],1 if y<9 else .6)
    for s,y,z in((-1,1.85,3.55),(1,-1.0,3.5),(1,9.0,3.6),(-1,8.6,3.5)):
        with at(s*3.1,y,z,rz=-s*PI/2): hangsign()
    # lamps: the near right one is Wick's
    with at(1.72,2.4,.13): lamppost(False,'heroflame')
    for x,y in((-1.74,5.9),(1.74,9.6),(-1.74,13.4),(1.74,17.4)): 
        with at(x,y,.13): lamppost(True)
    # ladder against it
    a=V3(.98,1.86,.02); b=V3(1.60,2.33,2.72); d=(b-a)/np.linalg.norm(b-a); sd=np.cross(d,[0,0,1]); sd/=np.linalg.norm(sd)
    for q in(-1,1): tube([a+sd*q*.21,b+sd*q*.17],.022,'wood',8)
    for t in np.linspace(.07,.95,9): p=a+(b-a)*t; w=.21-.04*t; tube([p-sd*w,p+sd*w],.014,'wood',7)
    with at(.55,1.55,.0): # oil can and rags
        lathe(rprof([(1e-5,0),(.09,0),(.09,.16),(.03,.24),(.02,.27),(1e-5,.27)],.006),'copper',18,cap=False); tube([(.0,0,.2),(.10,0,.30),(.16,0,.31)],[.012,.006,.004],'copper',7)
    with at(-2.62,.35,.13): barrel(.27,.74)
    with at(-2.68,-.35,.13,rz=.2): crate(.5)
    with at(2.66,5.6,.13): barrel(.27,.74); 
    with at(2.62,6.3,.13): barrel(.25,.7)
    # arch at the end of the street
    with at(0,24.2,0):
        P=[(-4.6,0),(-2.0,0)]+[(-2.0*math.cos(PI*k/18),2.6+2.0*math.sin(PI*k/18)) for k in range(19)]+[(2.0,0),(4.6,0),(4.6,6.2),(-4.6,6.2)]
        with at(0,1.4,0,rx=PI/2): prism(P,1.8,'stone',grain=0)
        for i in range(9): box(.7,2.0,.6,'stone',.03,1,c=(-4+i,0.5,6.5))
        with at(0,-.45,5.2): 
            with along((0,0,0),(0,-1,0)): lathe(rprof([(.52,-.05),(.62,-.05),(.62,.06),(.52,.08)],.01),'gilt',36,cap=False); lathe([(1e-5,.02),(.53,.02)][::-1],'winlit2',36,cap=False)
    # washing line and bunting wires
    for y,z,sg in((4.6,5.6,.5),(10.5,5.9,.6)):
        P=[(-3.1+6.2*t,y,z-4*sg*t*(1-t)) for t in np.linspace(0,1,24)]; tube(P,.007,'iron',4)
        for k in range(3,21,3):
            x,yy,zz=P[k]; w=r.uniform(.28,.5); h=r.uniform(.4,.75); rows=[[(x-w/2+w*u,yy+.03*math.sin(u*9+k)*v,zz-h*v-.02) for u in np.linspace(0,1,7)] for v in np.linspace(0,1,5)]; m=r.choice(['cloth','cloth','clothr']); grid(np.array(rows),m,closeu=False); grid(np.array(rows)+[0,.004,0],m,closeu=False,flip=True)
# ============================================================ 2. The Corona Theatre
AUD=[0]
def patron_seat(x,y,z,rz,lod_=.45):
    """one of the audience: body in one of six swaying groups, each hand in a clapping group"""
    k=AUD[0]; AUD[0]+=1; g=(k*7)%6
    for part,nd in(('body',f'aud{g}'),('l',f'clapl{g}'),('r',f'clapr{g}')):
        with node(nd,'D'):
            with at(x,y,z,rz=rz): dummy(random.Random(100+k),lod_,part)
def dummy(r,lod_=.45,part='body'):
    """a member of the audience, seated, facing -y, hands caught mid-clap"""
    if part!='body':
        with lod(lod_):
            m=r.choice(['aud','audr','audg','aud']); g=.075; s=-1 if part=='l' else 1; tube([(s*.21,0,.44),(s*.24,-.13,.27),(s*g,-.30,.44)],[.055,.045,.03],m,6); subdiv_loft([[(s*g+w*math.cos(a),-.33+d*math.sin(a),zz) for a in np.linspace(0,TAU,8,endpoint=False)] for zz,w,d in((.42,.018,.03),(.47,.026,.042),(.53,.022,.040),(.58,.012,.022))],'glovew',1)
        return
    with lod(lod_):
        m=r.choice(['aud','audr','audg','aud']); lathe([(.17,0),(.21,.12),(.20,.32),(.23,.46),(.15,.55),(.07,.58),(.06,.62)],m,12,cap=False,ang=70)
        k=r.choice(['lamp','clock','bulb','pot','horn','hat','globe'])
        with at(z=.62,rz=r.uniform(-.25,.25)):
            if k=='lamp': lantern(.10,.22,None); sphere_at(0,0,.09,.035,'winlit2')
            elif k=='clock': 
                with along((0,.03,.15),(0,-1,0)): lathe([(1e-5,0),(.13,0),(.14,.07),(.12,.07)],'brass',18,cap=False); lathe([(1e-5,.06),(.125,.06)][::-1],'dialpaper',18,cap=False)
            elif k=='bulb': lathe([(.04,0),(.045,.05),(.10,.14),(.115,.20),(.09,.27),(1e-5,.31)],'winlit2',12,cap=False,ang=80)
            elif k=='pot': lathe([(.05,0),(.11,.06),(.09,.18),(.05,.22),(1e-5,.27)],'copper',14,cap=False,ang=60); tube([(0,-.09,.07),(0,-.17,.2)],[.025,.01],'copper',6)
            elif k=='horn': 
                with along((0,.02,.10),(0,-1,.5)): lathe([(.015,0),(.03,.05),(.08,.12),(.16,.17)],'brass',16,cap=False,ang=70); lathe([(.015,0),(.03,.05),(.08,.12),(.16,.17)][::-1],'gilt',16,cap=False,ang=70)
            elif k=='hat': sphere_at(0,0,.09,.09,'copper'); lathe([(1e-5,.12),(.16,.12),(.16,.135),(.10,.14),(.105,.34),(1e-5,.34)],'ebony',16,cap=False)
            else: sphere_at(0,0,.14,.12,r.choice(['verdi','brass','paintb']))
def seat():
    with lod(.5): box(.5,.09,.62,'velvet',.03,1,c=(0,.22,.42)); box(.48,.42,.10,'velvet',.03,1,c=(0,-.02,.40)); [box(.05,.46,.5,'wood_dark',.01,1,c=(s*.27,0,.32)) for s in(-1,1)]
def swag(x0,x1,z0,z1,y,mat='velvet',n=9,gather=None,seed=0):
    """hanging curtain with folds; gather=(x,z) ties it back"""
    U_=LS(120,40); rows=[]
    for v in np.linspace(0,1,26):
        row=[]
        for u in np.linspace(0,1,U_):
            x=x0+(x1-x0)*u; z=z1+(z0-z1)*v; a=.085
            if gather:
                gx,gz=gather; t=clampf((z1-z)/(z1-gz)); k=math.sin(min(1,t)*PI/2)**1.6 if z>gz else 1-.42*clampf((gz-z)/(gz-z0))**.8; x=x+(gx-x)*k*.80; a=.085*(1-.45*k)
            row.append((x,y-a*math.cos(u*n*TAU+seed+.4*math.sin(v*5))-.03*math.sin(u*n*2.3*TAU+v*3),z))
        rows.append(row)
    grid(np.array(rows),mat,closeu=False,ang=80,flip=True); grid(np.array(rows)+[0,.02,0],mat,closeu=False,ang=80)
    tube([rows[-1][i] for i in range(0,U_,2)],.035,'gilt',6)
def clampf(x): return max(0.,min(1.,x))
def theatre():
    r=random.Random(5)
    # the boards
    for i in range(34):
        x=-5.1+i*.31; y=-5.0
        while y<3.15: l=min(r.uniform(1.6,3.2),3.2-y); box(.302,l-.006,.05,'plank',.004,1,c=(x,y+l/2,-.025),grain=1); y+=l
    box(10.6,.10,1.2,'wood',.02,1,c=(0,3.2,-.6)); box(10.6,.24,.08,'gilt',.02,1,c=(0,3.2,.0))
    for i in range(13): # footlights
        with at(-4.2+i*.7,3.02,0,rz=0):
            lathe([(.13,0),(.15,.06),(.12,.16),(.05,.20)][::1],'brass',16,cap=False,a0=0,a1=PI,ang=70); lathe([(.125,0),(.145,.06),(.115,.155)][::-1],'gilt',16,cap=False,a0=0,a1=PI,ang=70); sphere_at(0,.02,.06,.035,'foot')
    # proscenium
    for s in(-1,1):
        with at(s*4.95,2.35,0):
            box(.95,.7,.5,'wood',.03,base=True); box(1.02,.78,.08,'gilt',.02,c=(0,0,.52)); lathe_col(5.0)
            box(.98,.74,.36,'gilt',.04,c=(0,0,5.75))
        with at(s*5.9,2.4,2.9): box(1.0,.5,6.4,'ox',.02,1)
    A=[(-4.45,5.5)]+[(4.45*math.cos(PI-PI*k/24),5.5+1.15*math.sin(PI*k/24)) for k in range(1,24)]+[(4.45,5.5),(6.6,5.5),(6.6,8.0),(-6.6,8.0),(-6.6,5.5)]
    with at(0,2.65,0,rx=PI/2): prism(A,.6,'ox',grain=0)
    P=[(4.45*math.cos(PI-PI*k/40),2.02,5.5+1.15*math.sin(PI*k/40)) for k in range(41)]; tube(P,.13,'gilt',10); tube([(x*1.03,2.65,z+.22) for x,_,z in P],.10,'gilt',10); tube([(x,2.66,z) for x,_,z in P],.12,'gilt',10)
    for yy,ry in((2.68,1),(2.0,-1)):
        with at(0,yy,6.75):
            with along((0,0,0),(0,ry,0)): gear(.62,18,.12,'gilt',8); lathe(rprof([(.40,-.02),(.46,.06),(.40,.09),(.2,.12),(1e-5,.13)],.02),'gilt',36,cap=False)
        for s in(-1,1): scroll((s*.9,yy,6.62),.55,'gilt',.05,fl=s); scroll((s*1.6,yy,6.48),.38,'gilt',.035,fl=s)
    # curtains
    swag(-4.6,-.4,.02,6.2,1.7,gather=(-4.35,1.7),n=13); swag(.4,4.6,.02,6.2,1.7,gather=(4.35,1.7),n=13,seed=2); swag(-4.7,4.7,5.0,6.5,1.95,n=26)
    # painted night: backdrop, cut-out city, moon on a rope, sea rows
    add([(-5.2,-4.6,0),(5.2,-4.6,0),(5.2,-4.6,6.8),(-5.2,-4.6,6.8)],[[3,2,1,0]],'backdrop',uvs=[[(0,1),(1,1),(1,0),(0,0)]])
    with at(1.7,-3.4,4.3,rx=PI/2):
        a=np.linspace(.5,TAU-.5,40); o=[(.75*math.cos(t),.75*math.sin(t)) for t in a]; i=[(.28+.60*math.cos(t),.60*math.sin(t)) for t in a[::-1]]; prism(o+i,.05,'giltflat',center=True)
    for x in(1.4,2.0): tube([(x,-3.4,4.9),(x,-3.4,8)],.012,'rope',5)
    for k in range(9):
        q=(r.uniform(-4,4),-3.7+.05*k,r.uniform(3.4,5.6))
        with at(*q,rx=PI/2,rz=0): prism([((.13 if j%2==0 else .055)*math.sin(j*PI/5),(.13 if j%2==0 else .055)*math.cos(j*PI/5)) for j in range(10)],.02,'giltflat',center=True)
        tube([q,(q[0],q[1],8)],.003,'rope',4)
    for k,(y,z,m) in enumerate(((-3.0,.95,'waveA'),(-2.6,.62,'waveB'))):
        P=[(-5,0)]+[(x,z+.16*math.sin(x*3.1+k*1.9)+.05*math.sin(x*9)) for x in np.linspace(-5,5,90)]+[(5,0)]
        with at(0,y,0,rx=PI/2): prism(P[::-1],.03,m,center=True,ang=20)
    # wings: flats, ropes, sandbags, a ladder, the prompt desk (right wing, where she comes in)
    for s in(-1,1):
        for k,y in enumerate((-2.0,-.2)):
            with at(s*(4.35+.25*k),y,0,rz=s*.5): box(1.5,.06,5.6,'canvas',.01,1,c=(0,0,2.8)); [box(.07,.05,5.6,'wood',.006,1,c=(q*.7,.05,2.8)) for q in(-1,0,1)]; [box(1.5,.05,.07,'wood',.006,1,c=(0,.05,z)) for z in(.5,2.4,4.6)]
        for k in range(7): x=s*(5.0+.12*k); tube([(x,-1.2-.16*k,.9),(x,-1.2-.16*k,8)],.014,'rope',5); 
        for k in range(4):
            with at(s*(5.0+.24*k),-1.3-.3*k,1.6+.4*k): lathe([(1e-5,0),(.10,.01),(.13,.12),(.11,.26),(.03,.34),(.04,.38)],'canvas',10,cap=False,ang=80)
        box(.9,.1,.1,'wood',.01,1,c=(s*5.4,-1.7,.9))
    with at(3.55,-3.5,0,rz=.3): crate(.8); 
    with at(-3.7,-3.6,0,rz=-.2): barrel(.32,.85)
    # the house
    slab(-6.6,3.25,6.6,14.5,-1.15,'rug',6,8,grain=1)
    for j in range(7):
        y=4.9+j*.98; z=-1.15+.09*j
        box(12.4,.98,.09*j+.02,'wood_dark',0,c=(0,y,-1.15+.045*j))
        for i in range(14):
            x=-5.2+i*.80+(.4 if j%2 else 0)
            if abs(x)<.45 or x>5.6: continue
            with at(x,y,z,rz=x*.03):
                seat()
            if r.random()<.86: patron_seat(x,y-.05,z+.42,x*.03)
    def balcony(z,lit,occ):
        A=np.linspace(-PI*.02,PI*1.02,64); Rx,Ry=6.1,8.2; c=(0,5.6)
        def ring(k,zz,dy=0): return [(c[0]+(Rx-k)*math.cos(a),c[1]+(Ry-k*1.0)*math.sin(a),zz) for a in A]
        rows=[ring(-.9,z-.1),ring(.0,z-.10),ring(.10,z-.02),ring(.16,z+.10),ring(.06,z+.20),ring(.10,z+.50),ring(.18,z+.62),ring(.14,z+.72),ring(-.02,z+.74),ring(-.02,z+.05),ring(-.9,z+.05)]; grid(np.array(rows),'ivory',closeu=False,ang=40)
        for q,zz,rr in((.19,z+.11,.045),(.20,z+.66,.04)): tube(ring(q,zz),rr,'gilt',7)
        for i in range(2,62,4):
            a=A[i]; n=V3(-math.cos(a),-math.sin(a)*Rx/Ry,0); n/=np.linalg.norm(n); p=V3(c[0]+(Rx-.13)*math.cos(a),c[1]+(Ry-.13)*math.sin(a),z+.38)
            with along(p,n): gear(.13,12,.03,'gilt',6,b=0)
            if i%8==2:
                with at(*(p+n*.13+[0,0,.10])): sphere(.055,'opalglow',10,8); 
                tube([p,p+n*.13+[0,0,.05]],.012,'brass',5)
            if occ and r.random()<.75:
                patron_seat(*(V3(c[0]+(Rx+.35)*math.cos(a),c[1]+(Ry+.35)*math.sin(a),z+.35)),math.atan2(-n[0],n[1])+PI,.35)
    balcony(1.35,1,True); balcony(3.75,1,True)
    A=np.linspace(-.05,PI+.05,40); grid(np.array([[(7.2*math.cos(a),5.6+9.3*math.sin(a),z) for a in A] for z in(-1.2,1.2,3.6,6.4,8.6)]),'damask',closeu=False,flip=False,ang=60)
    rows=[[(7.2*k*math.cos(a),5.6+9.3*k*math.sin(a),8.6+1.6*(1-k*k)) for a in A] for k in(1,.8,.6,.4,.2,.01)]; grid(np.array(rows),'ivory',closeu=False,flip=False,ang=80)
    for a in np.linspace(.1,PI-.1,9): tube([(7.1*k*math.cos(a),5.6+9.2*k*math.sin(a),8.5+1.6*(1-k*k)) for k in np.linspace(1,.08,12)],.05,'gilt',6)
    with at(0,8.2,6.9): # chandelier
        tube([(0,0,0),(0,0,3)],.03,'brass',8); sphere(.28,'opalglow',20,14)
        for R,n,z in((.75,8,0),(1.2,14,-.35)):
            with at(z=z): torus(R,.03,'brass',50,8); [sphere_at(R*math.cos(TAU*i/n),R*math.sin(TAU*i/n),.10,.075,'opalglow') for i in range(n)]
        for i in range(8): a=TAU*i/8; tube(catmull([(0,0,.5),(.5*math.cos(a),.5*math.sin(a),.35),(1.2*math.cos(a),1.2*math.sin(a),-.35)],6),.014,'brass',5)
def lathe_col(h):
    with at(z=.56): lathe(rprof([(.33,0),(.36,.04),(.36,.10),(.29,.16)],.015),'gilt',32,cap=False)
    with at(z=.72): lathe([(.28,0),(.25,h-1.4)],'marble_w',60,flute=(16,.05),ang=50)
    with at(z=h-.68): lathe(rprof([(.25,0),(.30,.03),(.30,.09),(.26,.14),(.34,.34),(.46,.52),(.46,.60)],.015),'gilt',36,cap=False)
# ============================================================ 3. The harbour, stopped
def seah(x,y):
    h=.16*math.sin(x*.55+y*.83)+.11*math.sin(x*1.1-y*1.35+1.2)+.06*math.sin(x*2.3+y*2.0+.6)+.035*math.sin(x*4.1-y*3.2)
    return h*(1+.05*max(0,y-6))
def link(R=.34,r=.075,m='iron'):
    """chain link lying along x"""
    a=np.linspace(0,TAU,LS(44,20),endpoint=False); P=[(R*1.0*math.cos(t)+.16*np.sign(math.cos(t))*min(1,abs(math.cos(t))*3),R*.66*math.sin(t),0) for t in a]; P=np.array(P); P=np.r_[P,P[:1]]; tube(P,r,m,LS(12,7),caps=False)
def gull():
    subdiv_loft([[(w*math.cos(a),y,z+h*math.sin(a)) for a in np.linspace(0,TAU,8,endpoint=False)] for y,w,h,z in((.24,.010,.008,.02),(.12,.045,.04,.0),(0,.06,.055,0),(-.12,.045,.045,.02),(-.19,.034,.036,.035),(-.235,.012,.013,.03))],'gullw',2)
    tube([(0,-.23,.03),(0,-.29,.022)],[.011,.003],'brass',5)
    for s in(-1,1):
        P=[(s*.04,0,.02),(s*.26,-.05,.13),(s*.48,.02,.11),(s*.72,.16,.05)]; C=catmull(P,4); W=np.interp(np.linspace(0,1,len(C)),[0,.4,.8,1],[.15,.13,.075,.01]); rows=np.array([[p+[0,-w*.35,0],p+[0,w*.15,.012],p+[0,w*.65,0]] for p,w in zip(C,W)]); 
        for f in(0,1): grid(rows+[0,0,.004*f],'gullw' if f==0 else 'gullg',closeu=False,flip=(f==0)==(s>0),ang=80)
def harbour():
    r=random.Random(8)
    # the quay
    for j in range(7):
        y=2.05-.95*(j+.5); x=-8+(j%2)*.7
        while x<8: w=r.uniform(1.1,1.7); box(w-.02,.93,.5,'stone',.035,2,c=(x+w/2,y,-.25+r.uniform(-.008,.008))); x+=w
    for k in range(3):
        x=-8+k*.5
        while x<8: w=r.uniform(1.2,1.9); box(w-.03,.6,.62,'stone',.04,2,c=(x+w/2,1.74-.02*k,-.82-.64*k)); x+=w
    slab(-12,-9,12,-4.5,-.02,'cobble',6,4); 
    # frost and drifts on the edge
    for k in range(26): 
        x=r.uniform(-7,7); 
        with at(x,1.95+r.uniform(-.1,.06),0,sz=.35): sphere(r.uniform(.10,.26),'snow',12,7)
    for k in range(60):
        x=r.uniform(-7,7); L=r.uniform(.12,.55); tube([(x,2.09,-.02),(x+r.uniform(-.02,.02),2.10,-L)],[r.uniform(.018,.04),.002],'ice',5)
    # water, stopped mid-swell
    n,m=90,120; xs=np.linspace(-26,26,n); ys=2.1+np.linspace(0,1,m)**1.7*62
    add([(x,y,-1.25+seah(x,y)) for y in ys for x in xs],[[j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i] for j in range(m-1) for i in range(n-1)],'sea',ang=80,grain=0)
    # one breaker caught curling over the edge, left of frame
    nu,nv=70,22; rows=[]
    for i in range(nu):
        u=i/(nu-1); x=-7.4+6.3*u; A=math.sin(PI*min(1,u*1.05))**.55*(1+.10*math.sin(u*21)); row=[]
        for j in range(nv):
            v=j/(nv-1); 
            if v<.45: t=v/.45; y=5.6-2.3*t; z=-1.3+(2.55*t**1.7)*A
            else: t=(v-.45)/.55; a=PI*.5-t*PI*1.18; y=3.3+.0-.92*math.cos(a)*A-.12*t; z=-1.3+2.55*A-.80*A*(1-math.sin(a))*1.0
            row.append((x+.12*math.sin(v*9+u*17),y+.10*math.sin(u*33+v*4)*v,z+.07*math.sin(u*47+v*7)*v))
        rows.append(row)
    rows=np.array(rows); lip=rows[:,-1]
    with node('breaker','D'):
        grid(rows,'wave',closeu=False,ang=80); grid(rows+[0,.05,.03],'wave',closeu=False,ang=80,flip=True)
        for i in range(0,nu):
            for k in range(16):
                q=lip[i]+[r.gauss(0,.07),r.gauss(-.05,.12),r.gauss(.02,.10)]
                with at(*q): sphere(abs(r.gauss(.028,.018))+.008,'foam',7,5)
    with node('drops','D'):
        for k in range(460): # thrown drops, hanging
            u=r.random(); i=int(u*(nu-1)); s=r.random()**.7; q=lip[i]+[r.gauss(.15*s,.35),-r.random()*2.3*s,r.gauss(.35,.45)*s+.2*s]; R=(.004+.018*r.random()**3)*(1.6-s)
            if q[2]<.03: continue
            with at(*q): sphere(R,'drop',7 if R>.01 else 5,5 if R>.01 else 3)
    # and one within arm's reach: it curls right over the quay, and it is solid ice
    nu,nv=150,76; rows=[]; X0,X1=-.20,2.0; prof=catmull([(2.22,-1.5),(2.62,-.7),(2.92,.15),(2.86,.85),(2.52,1.30),(2.10,1.38),(1.80,1.27),(1.71,1.21),(1.74,1.33),(1.96,1.62),(2.36,1.84),(2.86,1.80),(3.45,1.32),(4.1,.42),(4.8,-.5),(5.6,-1.35)],8); prof=np.array(prof); L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; tip=L_[7*8]/L_[-1]
    W=np.r_[np.linspace(0,tip*.8,26,endpoint=False),np.linspace(tip*.8,tip*1.25,26,endpoint=False),np.linspace(tip*1.25,1,nv-52)]
    for i in range(nu):
        u=i/(nu-1); x=X0+(X1-X0)*u; A=min(1,u/.22)**.6*min(1,(1-u)/.24)**.7; A*=1+.05*math.sin(u*17)+.03*math.sin(u*41+1); row=[]
        for w in W:
            y=np.interp(w*L_[-1],L_,prof[:,0]); z=np.interp(w*L_[-1],L_,prof[:,1]); near=math.exp(-((w-tip)/.10)**2); y=5.6-(5.6-y)*(.35+.65*A) if w>tip else 2.35-(2.35-y)*A if y<2.35 else 2.35+(y-2.35)*(.5+.5*A); z=-1.5+(z+1.5)*(.06+.94*A)
            rid=(math.sin(x*34+4*w)+.6*math.sin(x*61-7*w+1)+.4*math.sin(x*107+2))*(.004+.014*near); fr=near*(.05*math.sin(x*23+1)+.035*math.sin(x*47)+.02*math.sin(x*91+2))
            row.append((x+.03*math.sin(w*26+x*3),y-rid-fr*.7,z+rid*.6-fr*.5*(1 if w<tip else .4)+.022*math.sin(x*6.1+w*30)))
        rows.append(row)
    rows=np.array(rows); it=int(np.argmin(abs(W-tip)))
    with node('curl','D'):
        grid(rows,'wave',closeu=False,ang=62,flip=True); lip=rows[:,it]
        for i in range(12,140): # spray frozen along the lip, and the icicles under it
            for k in range(7):
                q=lip[i]+[r.gauss(0,.012),r.gauss(-.004,.012),r.gauss(.002,.013)]
                with at(*q): sphere(abs(r.gauss(.0035,.0028))+.0016,'foam',6,4)
            if r.random()<.80 and not .78<lip[i][0]<1.12: L=r.uniform(.05,.30); q=lip[i]+[0,.012,.0]; tube([q,q+[r.gauss(0,.006),.006,-L*.55],q+[r.gauss(0,.01),.004,-L]],[r.uniform(.010,.020),r.uniform(.006,.010),.0012],'icecl',7)
        for k in range(200):
            i=int(r.uniform(8,142)); s_=r.random(); q=lip[i]+[r.gauss(0,.10),-.03-.55*s_*r.random(),r.gauss(.10,.16)-.25*s_]; R=(.002+.007*r.random()**3)
            with at(*q): sphere(R,'drop',6,4)
    LM_=lip[int(np.argmin(abs(lip[:,0]-.95)))]
    for k,(dx,dy,dz) in enumerate(((-.052,-.006,-.012),(.004,-.022,-.020),(.055,-.004,-.010))): # three knuckles of clear ice on the lip, waiting for her chisel
        with at(LM_[0]+dx,LM_[1]+dy,LM_[2]+dz):
            with node(f'lump{k}','D'): lump(k)
    print('LIP',LM_)
    # bollards, lantern post, cargo
    for x in(-2.6,4.2): 
        with at(x,1.45,0): lathe(rprof([(.20,0),(.17,.05),(.15,.40),(.24,.46),(.25,.56),(.12,.64),(1e-5,.65)],.02),'iron',24,cap=False)
        with at(x,1.45,.22): [torus_at(0,0,.045*q,.18+.004*q,.022,'rope') for q in range(4)]
    with at(2.75,.95,0): lamppost(True,'heroflame',2.35)
    for x,y,s,z,a in((-3.9,-.7,.9,0,.1),(-3.2,-1.5,.7,0,-.3),(-3.85,-.75,.62,.9,.4),(-4.9,-.3,.8,0,.25),(3.9,-1.3,.85,0,.2),(4.8,-.6,.7,0,-.2)): 
        with at(x,y,z,rz=a): crate(s)
    for x,y in((3.1,-.9),(3.55,-.35),(-2.75,-.45)): 
        with at(x,y,0): barrel(.31,.86)
    with at(-1.7,.75,0): 
        for q in range(5): torus_at(0,0,.035+.055*q,.30-.012*q,.032,'rope')
    with at(-5.6,.3,0): # crane
        box(1.1,1.1,.5,'iron',.04,base=True); tube([(0,0,.5),(0,0,4.2)],.13,'iron',12); tube([(0,0,1.2),(1.4,3.2,5.6)],.10,'wood_dark',8); tube([(0,0,4.2),(1.4,3.2,5.6)],.025,'iron',6); tube([(1.4,3.2,5.6),(1.4,3.2,2.9)],.016,'rope',5)
        with at(1.4,3.2,2.75,rx=PI/2): torus(.12,.03,'iron',20,8,0,PI*1.5)
    # the ship
    with at(8.6,14.0,-1.3,rz=-.06): ship(r)
    with at(-15,30,-1.3,rz=.3,s=.9): ship(r,.6)
    # breakwater light
    with at(-9.5,38,-1.4): 
        lathe([(4,0),(3.2,1.2),(2.8,1.4)],'stone',14); 
        with at(z=1.3): lathe([(1.5,0),(1.0,8.5),(1.35,8.7),(1.35,9.0),(.8,9.0)],'gullw',22,cap=False); lathe([(.75,9.0),(.75,10.4)],'winlit',14,cap=False); lathe([(1.0,10.4),(.6,11),(1e-5,11.6)],'iron',14,cap=False)
    for k,(x,y,z,a,b) in enumerate(((-1.6,4.4,1.95,.9,.3),(-.4,6.2,2.7,.5,-.3),(1.4,7.5,2.2,-.6,.25),(-3.3,7,3.1,1.2,.1),(.7,10,3.6,.2,-.2),(3.6,8.6,3.2,-.9,.3),(-6,10,4.2,.6,.2),(2.2,14,4.6,.1,0),(-1.8,3.0,1.15,1.4,.5))):
        with at(x,y,z,rz=a+PI,ry=b):
            with node(f'gull{k}','D'): gull()
def cyl_at(x,y,z,r,h,m):
    with at(x,y,z): cyl(r,h,m,10)
def torus_at(x,y,z,R,r,m):
    with at(x,y,z): torus(R,r,m,28,7)
def lump(k,s=.034):
    """a chunk of ice as it breaks: flat faces, one shell-shaped scoop, softened edges"""
    r=random.Random(40+k); D=[np.array(d,float)/np.linalg.norm(d) for d in((1,.1,.15),(-1,.2,-.1),(.1,1,.1),(-.15,-1,.2),(.1,.1,1),(0,-.1,-1),(.8,.7,.6),(-.7,.6,.8),(.6,-.8,-.5),(-.6,-.6,.7))]; D=[d+np.array([r.gauss(0,.13) for _ in range(3)]) for d in D]; D=[d/np.linalg.norm(d) for d in D]; H=[s*(r.uniform(.72,.98) if i<6 else r.uniform(.98,1.16)) for i in range(len(D))]
    def ray(d): # soft minimum of the cutting planes
        q=[h/max(1e-4,d@n) for n,h in zip(D,H) if d@n>.05]; a=np.array(q); return -math.log(np.exp(-a/(s*.035)).sum())*(s*.035)
    n,m=30,18; rows=[]
    for j in range(m+1):
        t=PI*min(.999,max(.001,j/m)); rows.append([ray(np.array([math.sin(t)*math.cos(p),math.sin(t)*math.sin(p),-math.cos(t)]))*np.array([math.sin(t)*math.cos(p),math.sin(t)*math.sin(p),-math.cos(t)]) for p in np.linspace(0,TAU,n,endpoint=False)])
    grid(np.array(rows),'icecl',ang=34)
def icechunk(r,s):
    P=np.array([(r.uniform(.7,1)*math.cos(a)*q,r.uniform(.7,1)*math.sin(a)*q,z*r.uniform(.8,1.2)) for z,q in((-.5,.7),(.1,1.),(.62,.6)) for a in np.linspace(0,TAU,6,endpoint=False)])*s
    f=[[i,(i+1)%6,6+(i+1)%6,6+i] for i in range(6)]+[[6+i,6+(i+1)%6,12+(i+1)%6,12+i] for i in range(6)]+[list(range(12,18)),list(range(5,-1,-1))]; add(P,f,'ice',ang=10)
def ship(r,k=1):
    """length along y, bow toward -y"""
    with lod(.7 if k==1 else .4):
        S=[(-9.4,.10,3.5,.9),(-8.6,.75,3.2,.4),(-7,1.6,2.8,.05),(-4,2.2,2.45,0),(0,2.4,2.3,0),(4,2.35,2.45,0),(7,2.1,2.95,.1),(8.6,1.9,3.4,.5)]
        rows=[]
        for y,w,h,b in S: rows.append([(sx*w*q,y,z) for sx,q,z in((-1,1.0,h),(-1,1.04,h*.66),(-1,.98,h*.34),(-1,.6,b+.02),(0,.0,b-.05),(1,.6,b+.02),(1,.98,h*.34),(1,1.04,h*.66),(1,1.0,h))])
        a=np.array(rows); a=np.stack([catmull(a[:,j],4) for j in range(a.shape[1])],1); grid(a,'hull',closeu=False,ang=60); 
        for q in(0,-1): tube(a[:,q],.09,'wood',6)
        for q in(1,-2): tube(a[:,q],.06,'gilt',5)
        grid(np.array([a[:,0]-[0,0,.35],a[:,-1]-[0,0,.35]]).transpose(1,0,2),'plank',closeu=False,flip=True)
        for y in np.arange(-5.5,7,1.5): 
            for s in(-1,1):
                w=np.interp(y,[q[0] for q in S],[q[1] for q in S])*1.045; h=np.interp(y,[q[0] for q in S],[q[2] for q in S])*.70
                with along((s*w,y,h-.05),(s,0,0)): torus(.14,.03,'brass',14,5); lathe([(1e-5,.0),(.13,.0)][::-1],'winlit',12,cap=False)
        for i in range(5):
            with at(-1.3+.65*i,8.66,2.55): add([(-.24,0,-.3),(.24,0,-.3),(.24,0,.3),(-.24,0,.3)],[[1,0,3,2]],'winlit')
        for y,H in((-4.5,12),(1,14),(6,10.5)):
            tube([(0,y,2),(0,y+.3,H)],[.17,.07],'wood_dark',8)
            for z,w in((H*.45,3.0),(H*.68,2.3),(H*.86,1.5)):
                tube([(-w,y+.15,z),(w,y+.15,z)],.055,'wood_dark',6); rows=[[(-w*.95+2*w*.95*u,y+.12-.12*math.cos(v*TAU),z-.05-.13*abs(math.sin(u*9*PI))**.5-.05-.12*math.sin(v*TAU)) for u in np.linspace(0,1,28)] for v in np.linspace(0,1,7)]; grid(np.array(rows),'canvas',closeu=False,ang=80)
            for s in(-1,1): 
                for q in(-.7,0,.7): tube([(s*2.2,y+q,2.6),(0,y+.2,H*.86)],.012,'rope',3)
                tube([(s*3.0,y+.15,H*.45),(0,y+.2,H*.7)],.008,'rope',3)
        for a_,b_ in(((0,-9.4,3.6),(0,-4.3,10.5)),((0,-12.4,4.6),(0,-4.3,8)),((0,-4.3,11.5),(0,1.2,9)),((0,1.2,13),(0,6.2,7))): tube([a_,b_],.012,'rope',3)
        tube([(0,-8.6,3.2),(0,-12.6,4.7)],[.14,.06],'wood_dark',7)
# ============================================================ 4. The observatory
def observatory():
    r=random.Random(3); R=4.6; Hw=2.7
    A=np.linspace(0,TAU,73)
    # floor: boards with a brass compass let in
    lathe([(1e-5,0),(1.2,0),(2.4,0),(R+.1,0)][::-1],'parquet',64,cap=False,ang=20)
    for q,w in((2.05,.02),(1.95,.008),(.55,.012),(3.6,.015)): 
        with at(z=.004): lathe([(q-w,0),(q-w,.004),(q+w,.004),(q+w,0)][::-1],'brass',90,cap=False,ang=20)
    for i in range(16):
        a=TAU*i/16; L=1.9 if i%4==0 else 1.45 if i%2==0 else .95; w=.13 if i%4==0 else .085
        with at(z=.003,rz=a):
            add([(.0,0,0),(L*.32,-w,0),(L,0,0),(L*.32,w,0)],[[0,1,2],[0,2,3]],'brass'); 
            add([(.0,0,.0008),(L*.32,0,.0008),(L,0,.0008),(L*.32,w,.0008)],[[0,1,2,3]],'ebony')
    # drum wall with bookcases, windows, sconces
    grid(np.array([[(R*math.cos(a),R*math.sin(a),z) for a in A[:-1]] for z in(0,.95,1.9,Hw)]),'damask',flip=True,ang=60)
    for z,h,d in((.06,.13,.05),(.98,.07,.06),(Hw-.06,.16,.12)):
        with at(z=z): lathe(rprof([(R,-h/2),(R-d,-h/2),(R-d,h/2),(R,h/2)][::-1],.012),'wood',72,cap=False)
    for i in range(16):
        a=TAU*(i+.5)/16
        with at((R-.03)*math.cos(a),(R-.03)*math.sin(a),.52,rz=a-PI/2): panel(TAU*R/16-.14,.74,'wood')
    for a,k in((PI*.93,'b'),(PI*.74,'b'),(PI*.07,'b'),(PI*.26,'c'),(PI*1.16,'c'),(-PI*.16,'b'),(-PI*.36,'b'),(PI*1.36,'b')):
        with at((R-.22)*math.cos(a),(R-.22)*math.sin(a),0,rz=a-PI/2):
            if k=='b': bookcase(1.35,2.4,6)
            else: chartcase(r)
    for a in(PI*.16,PI*.84,PI*1.26,-PI*.26):
        with at((R-.03)*math.cos(a),(R-.03)*math.sin(a),1.95,rz=a-PI/2): sconce()
    # dome with an open slit toward +y
    def P(x,f): q=math.sqrt(max(0,R*R-x*x)); return (x,q*math.cos(f),Hw+q*math.sin(f))
    sl=.72; F=np.linspace(0,PI,45)
    for s in(-1,1): tube([P(s*sl,f) for f in np.linspace(0,PI*.60,30)],1,'brass',prof=[(-.05,-.07),(.05,-.07),(.05,.07),(-.05,.07)],up=(1,0,0),caps=True,ang=30)
    tube([P(x,PI*.60) for x in np.linspace(-sl,sl,9)],.05,'brass',8)
    for t in(.42,.86,1.22): # glazing bars
        a0=math.asin(min(1,(sl+.02)/(R*math.cos(t)))); A2=np.linspace(PI/2+a0,PI/2-a0+TAU,80); tube([((R-.02)*math.cos(t)*math.cos(a),(R-.02)*math.cos(t)*math.sin(a),Hw+(R-.02)*math.sin(t)) for a in A2],.022,'brass_dark',6)
    for a in np.linspace(0,TAU,17)[:-1]:
        if abs(math.cos(a)*R)<sl+.2 and math.sin(a)>0: continue
        tube([((R-.02)*math.cos(t)*math.cos(a),(R-.02)*math.cos(t)*math.sin(a),Hw+(R-.02)*math.sin(t)) for t in np.linspace(0,PI/2-.10,18)],1,'brass_dark',prof=[(-.03,-.035),(.045,-.035),(.045,.035),(-.03,.035)],up=(0,0,1),caps=False,ang=30)
    with at(z=Hw+R-.10): lathe(rprof([(1e-5,0),(.4,0),(.46,.05),(.4,.1)][::-1],.02),'brass',30,cap=False) if False else None
    # telescope
    el=.86; d=V3(0,math.cos(el),math.sin(el)); c=V3(0,.95,2.02)
    with along(c-d*1.45,d):
        lathe(rprof([(.055,-.16),(.065,-.12),(.065,0),(.10,.02),(.10,.32),(.13,.35),(.13,.42),(.165,.46),(.165,1.35),(.19,1.38),(.19,1.48),(.215,1.52),(.215,2.9),(.25,2.94),(.25,3.12),(.215,3.12)],.01),'brass',48,cap=False)
        for z,q in((.40,.137),(.95,.172),(1.43,.197),(2.2,.222),(2.8,.222)): 
            with at(z=z): torus(q,.014,'gilt',44,8); [sphere_at(q*math.cos(TAU*i/12),q*math.sin(TAU*i/12),0,.018,'brass_dark') for i in range(12)] if q>.16 else None
        with at(z=3.05): lathe([(1e-5,0),(.21,0)][::-1],'glassdark',30,cap=False)
        with at(0,-.27,0): lathe(rprof([(.02,.3),(.035,.32),(.035,1.5),(.05,1.55),(.05,1.7),(1e-5,1.7)],.004),'brass',18,cap=False); [tube([(0,.0,z),(0,.10,z)],.012,'brass',6) for z in(.6,1.3)]
        with along((0,-.11,.2),(0,-1,0)): lathe(rprof([(.012,0),(.012,.06),(.045,.065),(.045,.09),(1e-5,.09)],.003),'brass',18,cap=False)
    with at(0,.95,0):
        lathe(rprof([(1e-5,0),(.62,0),(.62,.10),(.50,.14),(.44,.20),(.20,.30),(.16,.42),(.14,1.25),(.22,1.32),(.22,1.42),(1e-5,1.42)],.02),'iron',40,cap=False)
        for i in range(4):
            with at(rz=TAU*i/4+.4): tube(catmull([(.16,0,.9),(.34,0,.55),(.56,0,.14)],8),.035,'iron',8)
        with at(.30,.0,1.95,ry=PI/2): gear(.62,60,.05,'brass',8); 
        with at(-.30,.0,1.95,ry=PI/2): gear(.40,40,.05,'brass',6)
        tube([(-.34,0,1.95),(.36,0,1.95)],.06,'iron',12); [box(.07,.34,.70,'iron',.02,c=(s*.24,0,1.66)) for s in(-1,1)]
        with at(.36,-.52,1.50,ry=PI/2): gear(.13,12,.06,'brass',4); torus_at(0,0,.10,.16,.014,'brass'); tube([(0,0,.0),(0,0,.12)],.015,'brass',7)
    # chart table (front right), stool, papers, globe, candle
    with at(1.55,-1.05,0,rz=-.35):
        box(1.35,.85,.05,'wood',.012,c=(0,0,.80)); [box(.07,.07,.78,'wood',.012,c=(sx*.6,sy*.35,.39)) for sx in(-1,1) for sy in(-1,1)]; box(1.2,.7,.10,'wood',.01,c=(0,0,.73))
        for k,(x,y,a,w,h) in enumerate(((-.12,.02,.1,.74,.52),(.30,.1,-.25,.5,.36))): 
            with at(x,y,.828+.003*k,rz=a): add([(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[[0,1,2,3]],'chart',uvs=[[(0,0),(1,0),(1,1),(0,1)]])
        with at(.48,-.22,.825): lathe(rprof([(1e-5,0),(.055,0),(.055,.01),(.015,.03),(.012,.09),(.03,.10),(.03,.115),(1e-5,.115)],.003),'brass',20,cap=False); cyl_at(0,0,.115,.012,.11,'paper')
        with at(-.50,.22,.825): 
            lathe(rprof([(1e-5,0),(.07,0),(.07,.012),(.015,.03),(.012,.09),(1e-5,.09)],.003),'brass',20,cap=False)
            with at(z=.20): sphere(.10,'globe',24,16); 
            with at(z=.20,rx=PI/2,ry=.0): torus(.115,.006,'brass',36,6)
        for k in range(4): 
            with at(.1+.06*k,.30,.845,ry=PI/2,rz=.1*k): cyl(.018,.36,'paper',10)
    with at(1.58,-1.05,0): pass
    with at(.42+1.20,-1.28,0): pass
    with at(-2.3,-1.4,0): globe_stand()
    with at(-3.0,.9,0,rz=.5): steps()
    # hanging planets
    for x,y,z,q,m in((-1.9,1.4,3.9,.22,'verdi'),(1.9,.6,4.2,.30,'copper'),(-1.0,-1.7,4.4,.16,'gilt'),(2.7,-1.4,3.7,.17,'paintb'),(.6,-2.8,3.9,.24,'brass'),(-2.9,-.6,3.6,.13,'terra')):
        with at(x,y,z): 
            sphere(q,m,26,16); tube([(0,0,q),(0,0,Hw+math.sqrt(max(.1,R*R-x*x-y*y))-z)],.004,'brass',4)
            if m in('copper','paintb'): 
                with at(rx=.45): torus(q*1.7,.012,'gilt',50,6,sq=.3)
def chartcase(r):
    """plan chest with a framed star chart above"""
    box(1.35,.42,.95,'wood',.015,c=(0,-.02,.475))
    for k in range(5): box(1.2,.03,.145,'wood',.01,c=(0,-.24,.14+.17*k)); [sphere_at(x,-.27,.14+.17*k,.016,'brass') for x in(-.35,.35)]
    with at(0,.14,1.75): sweep_rect(1.05,1.05,[(0,0),(0,.03),(.03,.05),(.07,.05),(.08,0)],'gilt'); add([(-.525,-.01,-.525),(.525,-.01,-.525),(.525,-.01,.525),(-.525,-.01,.525)],[[0,1,2,3]],'chart',uvs=[[(0,0),(1,0),(1,1),(0,1)]])
def globe_stand():
    for i in range(3): a=TAU*i/3; tube(catmull([(.34*math.cos(a),.34*math.sin(a),0),(.16*math.cos(a),.16*math.sin(a),.35),(.34*math.cos(a),.34*math.sin(a),.75)],8),.022,'wood',8)
    with at(z=.78): torus(.37,.025,'wood',44,8)
    with at(z=.82,ry=.4): sphere(.31,'globe',36,22); torus_at(0,0,0,.322,.006,'brass')
def steps():
    for k in range(5): box(.62,.26,.04,'wood',.008,c=(0,-.52+.24*k,.22+.24*k))
    for s in(-1,1): tube([(s*.31,-.72,.0),(s*.31,.56,1.30)],1,'wood',prof=[(-.02,-.07),(.02,-.07),(.02,.07),(-.02,.07)],up=(1,0,0)); tube([(s*.31,.52,1.26),(s*.31,.52,0)],.022,'wood',6); tube([(s*.31,-.4,1.15),(s*.31,.5,2.05)],.016,'brass',7); tube([(s*.31,-.4,.35),(s*.31,-.4,1.15)],.012,'brass',6); tube([(s*.31,.5,1.2),(s*.31,.5,2.05)],.012,'brass',6)
# ============================================================ 5. The workshop behind the cafe
def workshop():
    r=random.Random(9); W_,D0,D1,H=2.6,-2.6,2.2,3.2
    for i in range(18): box(.286,4.8,.05,'plank',.004,1,c=(-W_+.145+i*.29,-.2,-.025),grain=1)
    # brick back wall with an arched window onto the moon
    with at(0,D1,0): holes_wall([(-W_,0),(W_,0),(W_,H),(-W_,H)],[arch(1.35,1.25,1.1,2.25)],.35,'brick','brass','stone'); 
    with at(1.35,D1+.18,0): arch_window(1.1,1.25,2.25)
    for s in(-1,1):
        with at(s*W_,-.2,H/2,rz=-s*PI/2): add([(-2.4,0,-H/2),(2.4,0,-H/2),(2.4,0,H/2),(-2.4,0,H/2)],[[0,1,2,3]],'brick',grain=0)
    add([(-W_,D0,H),(W_,D0,H),(W_,D1,H),(-W_,D1,H)],[[3,2,1,0]],'plank',grain=0)
    for y in(-1.8,-.6,.6,1.7): box(2*W_,.16,.2,'wood_dark',.02,1,c=(0,y,H-.1),grain=0)
    # the bench he lies on
    box(2.35,.92,.09,'wood',.02,c=(-.1,.55,.80),grain=0); [box(.13,.13,.76,'wood_dark',.02,c=(-.1+sx*1.02,.55+sy*.33,.38)) for sx in(-1,1) for sy in(-1,1)]; box(2.1,.7,.05,'wood_dark',.01,c=(-.1,.55,.22),grain=0)
    # shelves of heads that were never used
    for z in(1.45,1.92,2.40): box(2.7,.30,.045,'wood',.01,c=(-1.0,D1-.16,z),grain=0); [scroll((x,D1-.05,z-.13),.13,'iron',.010) for x in(-2.1,-1.0,.1)]
    for z,L in((1.47,((-2.2,'gear'),(-1.75,'bell'),(-.55,'globe'),(.12,'box'))),(1.94,((-2.15,'lamp'),(-1.6,'dial'),(-1.1,'horn'),(-.1,'pot'))),(2.42,((-2.0,'bell'),(-1.45,'globe'),(-.8,'lamp'),(-.2,'gear')))):
        for x,k in L:
            with at(x,D1-.17,z):
                if k=='gear': 
                    with along((0,0,.16),(0,-1,0)): gear(.155,16,.03,'brass',5)
                elif k=='bell': lathe(rprof([(.13,0),(.12,.03),(.085,.12),(.05,.17),(1e-5,.19)],.01),'brass',28,cap=False); sphere_at(0,0,.21,.02,'brass')
                elif k=='globe': lathe(rprof([(1e-5,0),(.06,0),(.02,.03),(1e-5,.03)],.003),'wood',18,cap=False); sphere_at(0,0,.15,.12,'verdi')
                elif k=='box': crate(.24,'wood')
                elif k=='lamp': lantern(.10,.24,None)
                elif k=='dial': 
                    with along((0,.03,.14),(0,-1,0)): lathe(rprof([(1e-5,0),(.12,0),(.14,.02),(.14,.07),(.12,.075)],.004),'brass',34,cap=False); lathe([(1e-5,.06),(.122,.06)][::-1],'dialpaper',34,cap=False)
                elif k=='horn': 
                    with along((0,.06,.08),(0,-1,.35)): lathe([(.015,0),(.03,.06),(.07,.12),(.15,.17)],'brass',28,cap=False,ang=70); lathe([(.015,0),(.03,.06),(.07,.12),(.15,.17)][::-1],'gilt',28,cap=False,ang=70)
                else: lathe(rprof([(.06,0),(.11,.06),(.10,.16),(.05,.22),(1e-5,.26)],.008),'copper',30,cap=False,ang=60)
    # tools on the left wall, blueprint, lamp, stool, half-built arms
    with at(-W_+.02,.3,1.55,rz=PI/2):
        box(1.5,.03,1.0,'wood',.008,c=(0,0,0)); 
        for k in range(7): x=-.6+.2*k; tube([(x,-.03,.28),(x,-.03,-.05-.03*(k%3))],.012,'wood_dark',7); [box(.09,.03,.05,'steel',.006,c=(x,-.035,.30)),box(.03,.02,.12,'steel',.004,c=(x,-.035,.32)),torus_at(x,-.035,.33,.03,.009,'steel')][k%3]
        for k in range(5): 
            with along((-.55+.27*k,-.03,-.32),(0,-1,0)): gear(.06+.012*(k%3),12,.015,'brass',4,b=0)
    with at(W_-.02,.1,1.65,rz=-PI/2): add([(-.62,-.01,-.45),(.62,-.01,-.45),(.62,-.01,.45),(-.62,-.01,.45)],[[0,1,2,3]],'blueprint',uvs=[[(0,0),(1,0),(1,1),(0,1)]]); sweep_rect(1.24,.9,[(0,0),(0,.02),(.03,.025),(.035,0)],'wood')
    with at(-.1,.5,2.35): tube([(0,0,-.0),(0,0,.85)],.008,'iron',6); shade_lamp(.21)
    with at(1.75,-.2,0): lathe(rprof([(1e-5,.60),(.19,.60),(.19,.65),(1e-5,.66)],.01),'leather',24,cap=False); [tube([(.12*math.cos(a),.12*math.sin(a),.6),(.2*math.cos(a),.2*math.sin(a),0)],.016,'iron',6) for a in(0,2.1,4.2)]
    with at(1.55,1.65,0): box(1.0,.5,.8,'wood',.015,base=True); 
    with at(1.35,1.6,.8): tablelamp()
    with at(1.75,1.62,.8): pot(.10,.16,'copper'); fern(.2,14,3)
    for k in range(3): 
        with at(-2.2+.1*k,-1.9+.5*k,0,rz=.3*k): crate(.42)
# ============================================================ 6. Inside the Clocktower
DC=(0,6.2,3.7); DR=3.35
def tower_in():
    r=random.Random(4)
    # timber and iron floor over the drop
    for i in range(30): box(.315,7.4,.07,'plank',.006,1,c=(-4.75+i*.327,.1,-.035),grain=1)
    for y in(-3.4,-1,1.4,3.6): box(9.8,.14,.03,'iron',.004,1,c=(0,y,.010),grain=0); 
    for y in(-3.4,-1,1.4,3.6):
        for i in range(24): sphere_at(-4.7+i*.41,y,.025,.022,'iron')
    # walls
    for s in(-1,1):
        with at(s*5.0,1.5,4.2,rz=-s*PI/2): add([(-5.5,0,-6.5),(5.5,0,-6.5),(5.5,0,6.5),(-5.5,0,6.5)],[[0,1,2,3]],'stone',grain=0)
        for y in(-2.6,.6,3.8): box(.55,.55,12,'stone',.05,1,c=(s*4.8,y,4)); 
    c=[(DC[0]+DR*math.cos(TAU*i/80),DC[2]+DR*math.sin(TAU*i/80)) for i in range(80)]
    with at(0,DC[1],0): holes_wall([(-5,-2),(5,-2),(5,10.5),(-5,10.5)],[c],.9,'stone','brass','stone')
    with at(0,-4.2,0,rz=PI): add([(-5,0,-2),(5,0,-2),(5,0,10.5),(-5,0,10.5)],[[0,1,2,3]],'stone',grain=0)
    # great dial seen from behind
    with at(0,DC[1]+.55,DC[2]):
        with at(rx=PI/2):
            for q,t in((DR-.05,.09),(DR*.80,.045),(DR*.58,.05),(DR*.16,.07)): torus(q,t,'iron',110,8)
            for i in range(12):
                a=TAU*i/12; tube([(DR*.16*math.cos(a),DR*.16*math.sin(a),0),(DR*.58*math.cos(a),DR*.58*math.sin(a),0)],.035,'iron',8); tube([(DR*.80*math.cos(a),DR*.80*math.sin(a),0),(DR*.98*math.cos(a),DR*.98*math.sin(a),0)],.03,'iron',8)
            for i in range(60): a=TAU*i/60; tube([(DR*.86*math.cos(a),DR*.86*math.sin(a),0),(DR*.95*math.cos(a),DR*.95*math.sin(a),0)],.012,'iron',5)
            for i,s in enumerate(['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI']):
                a=PI/2+TAU*i/12
                with at(DR*.69*math.cos(a),DR*.69*math.sin(a),0,rz=a-PI/2):
                    with at(m=Matrix.Diagonal((-1,1,1,1))): text(s,.52,.05,'iron',b=.004)
        A=np.linspace(0,TAU,73); add([(0,.05,0)]+[(DR*math.cos(a),.05,DR*math.sin(a)) for a in A[:-1]],[[0,1+i,1+(i+1)%72] for i in range(72)],'dialglow')
    for nm,L,w,y in(('dhour',DR*.50,.17,.75),('dmin',DR*.80,.11,.80)):
        with at(0,DC[1]+y,DC[2]):
            with node(nm,'V'):
                with at(rx=PI/2): prism([(-w*.5,-L*.18),(w*.5,-L*.18),(w*.7,L*.3),(w*1.9,L*.62),(w*.5,L*.72),(0,L),(-w*.5,L*.72),(-w*1.9,L*.62),(-w*.7,L*.3)],.03,'ebony',center=True)
    tube([(0,4.3,DC[2]),(0,DC[1]+.7,DC[2])],.10,'iron',16)
    # the train: big wheels in depth. (x,y,z,R,teeth,mat,spokes)
    G=[(-2.55,4.6,4.9,1.55,48,'brass',7),(-3.55,4.05,2.25,1.15,36,'copper',6),(2.75,4.6,5.3,1.75,54,'brass',8),(3.75,4.0,2.55,1.25,40,'brass_dark',6),(-1.0,5.0,7.0,1.2,38,'brass_dark',6),(1.55,5.05,7.7,.95,30,'copper',5),(-3.4,3.4,6.9,.85,28,'brass',5),(3.6,3.3,7.4,.9,30,'copper',5),(0,4.45,3.7,.62,22,'brass',5)]
    for i,(x,y,z,R,n,m,sp) in enumerate(G):
        with at(x,y,z):
            with node(f'g{i}','D'):
                with at(rx=PI/2): gear(R,n,.12,m,sp,b=.004); 
                with at(0,-.10,0,rx=PI/2): gear(R*.32,max(10,int(n*.32)),.12,'steel',0,b=.003)
            tube([(0,-.35,0),(0,DC[1]-y+.1,0)],R*.05+.03,'iron',12)
    # the mainspring, in its iron drum, front and centre
    c=V3(0,2.55,2.05)
    with at(*c):
        with at(rx=PI/2): 
            torus(1.42,.09,'iron',80,10); 
            for z in(-.32,.32): 
                with at(z=z): torus(1.42,.055,'brass',80,8)
            for i in range(8):
                a=TAU*i/8+.2; tube([(1.42*math.cos(a),1.42*math.sin(a),-.34),(1.42*math.cos(a),1.42*math.sin(a),.34)],.05,'iron',8); sphere_at(1.42*math.cos(a),1.42*math.sin(a),.36,.075,'brass')
            lathe(rprof([(1e-5,-.45),(.16,-.45),(.16,.40),(.20,.42),(.20,.50),(.10,.56),(1e-5,.56)],.015),'steel',30,cap=False)
        a=np.linspace(0,TAU*5.6,420); rr=.19+1.12*(a/a[-1])**.92; Q=np.stack([rr*np.cos(a),0*a,rr*np.sin(a)],1)
        tube(Q,1,'spring',prof=[(-.20,-.026),(.20,-.026),(.20,.026),(-.20,.026)],up=(0,1,0),caps=True,ang=30)
        with node('crack','D'):
            for k,(t0,t1,s) in enumerate(((.93,.985,1),(.72,.80,-1),(.55,.60,1),(.86,.90,-1),(.40,.47,1))):
                i0,i1=int(t0*419),int(t1*419); P=[]
                for j,i in enumerate(np.linspace(i0,i1,11).astype(int)): P.append(Q[i]+[0,-.212+.0*j,0]+np.array([.03*math.cos(a[i]),0,.03*math.sin(a[i])])*(1 if j%2 else -1)*.8)
                tube(np.array(P),[.004,.013,.010,.014,.004],'crackglow',5)
                for j in(3,6): tube([P[j],P[j]+V3(.05*s,0,.07)],[.008,.002],'crackglow',4)
    for s in(-1,1): 
        tube([(s*1.15,2.55,.0),(s*.98,2.55,1.0)],.10,'iron',10); box(.6,.9,.14,'iron',.03,c=(s*1.15,2.55,.07))
    # brake lever he pulls every midnight
    with at(-1.95,1.05,0):
        box(.36,.8,.16,'iron',.03,base=True); 
        for s in(-1,1): 
            with at(s*.09,0,.16,ry=PI/2): lathe([(.34,-.012),(.40,-.012),(.40,.012),(.34,.012)],'brass',30,cap=False,a0=PI*.5,a1=PI*1.5,ang=20)
        with at(0,0,.16):
            with node('brake','D'): tube([(0,0,0),(0,0,1.15)],[.032,.022],'steel',10); tube([(0,0,1.10),(0,0,1.36)],.032,'leather',12); sphere_at(0,0,1.39,.045,'brass'); tube([(0,-.05,.4),(0,-.05,1.05)],.009,'brass',6)
    # rails, lanterns, weights, bells, stairs
    with at(0,-3.55,0): rail(9.4,1.0)
    for s in(-1,1):
        with at(s*3.1,.2,0): box(.5,.5,.6,'wood_dark',.02,base=True); 
        with at(s*3.1,.2,.60): lantern(.13,.32,True); 
        for k in range(3): 
            x=s*(4.15-.4*k); y=1.6+.5*k; tube([(x,y,10),(x,y,1.5+.7*k)],.012,'iron',4); 
            with at(x,y,1.0+.7*k): lathe(rprof([(1e-5,0),(.13,0),(.13,.52),(.05,.56),(.03,.62),(1e-5,.62)],.012),'brass_dark',20,cap=False)
    for x,z,q in((-1.6,8.9,.8),(0,9.3,1.0),(1.7,8.9,.72)):
        with at(x,2.6,z-q): lathe(rprof([(q*.62,0),(q*.58,.05),(q*.42,q*.35),(q*.33,q*.75),(q*.2,q*.92),(1e-5,q*.95)],.02),'brass_dark',40,cap=False); lathe([(q*.60,0),(q*.40,q*.35),(q*.30,q*.72)][::-1],'iron',40,cap=False); sphere_at(0,0,.0,.09*q+.03,'iron')
    box(9.8,.4,.4,'wood_dark',.03,1,c=(0,2.6,9.5),grain=0); box(9.8,.4,.4,'wood_dark',.03,1,c=(0,-.5,9.2),grain=0)
    for k in range(9):
        a=-.2+k*.32
        with at(4.0-.02*k,-2.5+.0*k,0): pass
    with at(3.2,-1.7,0,rz=-.6): crate(.7)
    with at(2.35,-.4,0): # small table where he takes his coffee
        table(.34)
    with at(-3.6,-1.4,0,rz=.4): barrel(.33,.9)
    # pipes and a pressure board on the right wall
    for z in(1.0,1.35,1.7): pipe([(4.7,-3.5,z),(4.7,1.0,z),(4.7,1.0,8)],.05,'copper',seg=10)
# ============================================================ props
def props():
    with node('bag','D'): # her carpet bag; origin at the handle
        with at(z=-.33):
            subdiv_loft([[(w*math.copysign(abs(math.cos(a))**.6,math.cos(a)),d*math.copysign(abs(math.sin(a))**.6,math.sin(a)),z) for a in np.linspace(0,TAU,16,endpoint=False)] for z,w,d in((0,.15,.07),(.03,.18,.09),(.12,.19,.085),(.19,.165,.045),(.215,.16,.018))],'cloth2',2,flip=True)
            tube([(-.165,0,.22),(.165,0,.22)],.013,'brass',8); sphere_at(0,-.0,.24,.015,'brass')
            for s in(-1,1): tube(catmull([(-.09,s*.018,.21),(-.07,s*.02,.30),(.07,s*.02,.30),(.09,s*.018,.21)],8),.008,'leather',8)
    with node('pole','D'): # Wick's lighting pole; origin at the grip, up +z
        tube([(0,0,-.55),(0,0,.95)],.011,'wood',9); lathe_at(0,0,.95,[(.013,0),(.022,.02),(.022,.06),(.010,.08)],'brass')
        with node('poleflame','D','pole'): lathe([(1e-5,1.02),(.014,1.035),(.020,1.06),(.012,1.09),(1e-5,1.13)],'glow',10,cap=False,ang=80)
    with node('chisel','D'): tube([(0,0,-.10),(0,0,.02)],.014,'wood',9); tube([(0,0,.02),(0,0,.14)],[.008,.006],'steel',7); box(.022,.006,.05,'steel',.001,1,c=(0,0,.155))
    with node('mallet','D'): tube([(0,0,-.10),(0,0,.17)],.012,'wood',9); box(.13,.07,.075,'wood_dark',.01,c=(0,0,.19))
    for k in range(3):
        with node(f'icelump{k}','D'): lump(k)
    with node('beans','D'):
        r=random.Random(6)
        for k in range(16):
            with at(r.gauss(0,.016),r.gauss(0,.014),.006+.006*(k%3),rz=r.uniform(0,6),rx=r.uniform(-.6,.6),sy=.72,sz=.6): sphere(.0085,'emberbean',9,6)
    with node('bottle','D'): lathe(rprof([(1e-5,0),(.030,0),(.032,.01),(.032,.075),(.013,.10),(.012,.125),(.016,.13),(1e-5,.132)],.004),'syr2',22,cap=False); lathe([(.0125,.128),(.010,.15),(1e-5,.152)],'cork',12,cap=False)
    with node('star3d','D'): prism([((.05 if j%2==0 else .021)*math.sin(j*PI/5),(.05 if j%2==0 else .021)*math.cos(j*PI/5)) for j in range(10)],.012,'starglow',b=.003,center=True)
    with node('brush','D'): tube([(0,0,-.05),(0,0,.09)],[.004,.0025],'steel',6)
def lathe_at(x,y,z,p,m):
    with at(x,y,z): lathe(rprof(p,.003),m,16,cap=False)
# ============================================================ lights for the bake: (group,type,loc,energy,size,target,...)
def lights(name,L):
    if name=='street':
        L('moon','SUN',(0,0,20),1.5,size=.02); scene_rot('moon',(-.30,.62,-.72))
        for x,y in((-1.74,5.9),(1.74,9.6),(-1.74,13.4),(1.74,17.4)): L('lamp','POINT',(x,y,3.05),170,size=.10)
        L('lamp','POINT',(0,22.6,3.2),260,size=.2)
        L('fire','POINT',(1.72,2.4,3.05),190,size=.08)
    if name=='theatre':
        for i in range(7): L('lamp','AREA',(-4.2+i*1.4,2.92,.10),26,size=.9,sy=.08,tgt=(-4.2+i*1.4,-3,2.6))
        for i in range(2,62,8):
            a=np.linspace(-PI*.02,PI*1.02,64)[i]; [L('lamp','POINT',(5.75*math.cos(a),5.6+7.85*math.sin(a),z+.52),9,size=.05) for z in(1.35,3.75)]
        L('lamp','POINT',(0,8.2,6.6),330,size=.7)
        L('moon','AREA',(0,-2.2,7.2),260,size=8,sy=3,tgt=(0,-2.0,0)); L('moon','AREA',(0,-1.0,.6),40,size=7,sy=.4,tgt=(0,-4.6,2.2))
        L('fire','SPOT',(0,10.5,6.4),52000,size=.06,tgt=(0,.55,.9),spot=.235)
    if name=='harbour':
        L('moon','SUN',(0,0,20),2.6,size=.012); scene_rot('moon',(-.10,-.86,-.50)) 
        L('fire','POINT',(2.75,.95,2.62),120,size=.08); L('lamp','POINT',(6.4,9.5,1.6),40,size=.3); L('lamp','AREA',(5.9,14,1.0),60,size=12,sy=.5,tgt=(0,14,-1.2))
        L('lamp','POINT',(-9.5,38,9.4),500,size=.5)
    if name=='observatory':
        L('moon','AREA',(0,5.4,5.6),260,size=1.35,sy=4.2,tgt=(0,-.6,.6)); L('moon','SUN',(0,0,20),2.2,size=.01); scene_rot('moon',(-.03,-.62,-.78))
        for a in(PI*.16,PI*.84,PI*1.26,-PI*.26): L('lamp','POINT',(4.32*math.cos(a),4.32*math.sin(a),2.12),36,size=.06)
        p=(1.55+.48*math.cos(-.35)-(-.22)*math.sin(-.35),-1.05+.48*math.sin(-.35)+(-.22)*math.cos(-.35),1.12); L('fire','POINT',p,16,size=.02)
    if name=='workshop':
        L('lamp','POINT',(-.1,.5,2.20),70,size=.05); L('lamp','POINT',(1.35,1.62,1.10),10,size=.03)
        L('moon','AREA',(1.35,2.7,2.1),60,size=1.0,sy=1.4,tgt=(0,-.6,.2)); L('fire','POINT',(-.1,.5,1.45),20,size=.1)
    if name=='tower':
        L('moon','AREA',(0,6.7,3.7),900,size=5.8,tgt=(0,-2,2.0)); L('moon','SUN',(0,0,20),1.2,size=.01); scene_rot('moon',(.0,-.90,-.42))
        for s in(-1,1): L('lamp','POINT',(s*3.1,.2,.80),44,size=.06); L('lamp','POINT',(s*3.3,-2.6,5.2),70,size=.2)
        L('fire','AREA',(0,2.1,2.05),70,size=1.5,tgt=(0,-2,1.4)); L('fire','POINT',(0,3.1,2.05),50,size=.3)
def scene_rot(g,d):
    import scene
    o=scene.GROUPS[g][-1]; o.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler()
# emissive surfaces that light their own group: mat -> (group, colour strength)
EMIT={'street':{'winlit':('lamp',3.4),'winlit2':('lamp',1.5)},'theatre':{},'harbour':{'winlit':('lamp',3.0)},'observatory':{},'workshop':{},'tower':{'dialglow':('moon',1.6)}}
SKY={'street':.16,'theatre':0,'harbour':.30,'observatory':.0,'workshop':0,'tower':0}
FOCUS={'street':(0,2),'theatre':(0,.5),'harbour':(.8,.6),'observatory':(.4,-.3),'workshop':(0,.4),'tower':(0,.8)}
BUILD={'street':street,'theatre':theatre,'harbour':harbour,'observatory':observatory,'workshop':workshop,'tower':tower_in}
# ============================================================ inside Captain Fathom's helmet
def aqua():
    r=random.Random(11); c=V3(0,0,.165)
    def floor(x,y): 
        d=math.hypot(x,y); return .066+.020*max(0,y/.12)+.006*math.sin(x*48+y*20)*math.sin(y*37)+.022*max(0,(d-.075)/.05)**2
    with node('aq.floor','D'):
        rows=[[(k*math.cos(a),k*math.sin(a)*.98,min(floor(k*math.cos(a),k*math.sin(a)),.13)) for a in np.linspace(0,TAU,40,endpoint=False)] for k in np.linspace(.128,.002,11)]; grid(np.array(rows),'aqsand',ang=80)
        for k in range(46): 
            a=r.uniform(0,TAU); q=.115*math.sqrt(r.random()); x,y=q*math.cos(a),q*math.sin(a); R=r.uniform(.0022,.0062)
            with at(x,y,floor(x,y)+R*.35,rz=r.uniform(0,6),sy=.8,sz=.62): sphere(R,r.choice(['aqpeb','aqpebb','aqpeb','aqsand']),8,5)
        # a ruined tower with a light left on
        with at(-.050,.036,.083,rz=.35):
            def tw(x,y,R,h,n=9):
                with at(x,y,0):
                    lathe([(R*1.12,-.01),(R*1.12,.004),(R,.007),(R*.94,h),(R*1.16,h+.004),(R*1.16,h+.012),(R*.92,h+.012),(R*.9,h+.002),(1e-5,h+.002)],'aqstone',18,cap=False,ang=45)
                    for i in range(n): 
                        if r.random()<.8:
                            with at(R*1.03*math.cos(TAU*i/n),R*1.03*math.sin(TAU*i/n),h+.015,rz=TAU*i/n): box(R*.3,R*.42,.008,'aqstone',.001,1)
                    for zz,a in((h*.62,-1.9),(h*.34,-1.2)):
                        with along((R*.99*math.cos(a),R*.99*math.sin(a),zz),(math.cos(a),math.sin(a),0)): lathe([(.0036,.0),(1e-5,.0008)],'aqlight',10,cap=False)
            tw(0,0,.0165,.076); tw(.038,.004,.0125,.044,7); box(.030,.009,.030,'aqstone',.0015,1,c=(.02,.002,.013))
            with along((.02,-.0032,.010),(0,-1,0)): lathe([(.0062,0),(1e-5,.0005)],'aqdark',14,cap=False)
        # corals
        def branch(p,d,L,R,k,m):
            q=p+d*L; tube([p,(p+q)/2+V3(r.gauss(0,.08),r.gauss(0,.08),0)*L,q],[R,R*.9,R*.72],m,7); sphere_at(*q,R*.80,m)
            if k: 
                for s in range(2 if k<3 else 3): e=d+V3(r.gauss(0,.62),r.gauss(0,.45),r.uniform(0,.3)); branch(q,e/np.linalg.norm(e),L*.74,R*.74,k-1,m)
        branch(V3(.062,.030,.078),V3(.1,0,1),.020,.0046,3,'aqcoral'); branch(V3(.083,-.012,.080),V3(.15,-.05,1),.012,.0034,3,'aqcorb'); branch(V3(-.092,-.004,.082),V3(-.2,-.05,1),.013,.0036,3,'aqcorb')
        with at(.034,.052,.082): # brain coral
            sphere(.019,'aqcory',18,10)
        for x,y,m,n,h in((-.022,-.062,'aqanem',26,.018),(.047,-.040,'aqanem',18,.013)):
            z=floor(x,y); 
            with at(x,y,z): lathe([(.0085*h/.018,-.002),(.007*h/.018,.006),(.0085*h/.018,.009),(1e-5,.0095)],'aqcoral',12,cap=False)
            for i in range(n): 
                a=i*2.4; q=.0085*h/.018*math.sqrt((i+.5)/n); tube(catmull([(x+q*math.cos(a),y+q*math.sin(a),z+.007),(x+q*1.5*math.cos(a),y+q*1.5*math.sin(a),z+h*.65),(x+q*2.1*math.cos(a+.3),y+q*2.1*math.sin(a+.3),z+h)],3),[.0011,.0012,.0009],m,5); sphere_at(x+q*2.1*math.cos(a+.3),y+q*2.1*math.sin(a+.3),z+h,.0015,'aqtip')
        x,y=.012,-.078; 
        with at(x,y,floor(x,y)+.002,rz=.4): # starfish
            for i in range(5): a=TAU*i/5; tube([(0,0,.0012),(.0065*math.cos(a),.0065*math.sin(a),.001),(.012*math.cos(a),.012*math.sin(a),-.0002)],[.0036,.0026,.0008],'aqcoral',7)
        with at(.040,-.066,floor(.04,-.066)+.001,rz=-.5): # a brass anchor, half sunk
            tube([(0,0,-.004),(.006,.006,.026)],.0015,'aqbrass',7); tube(catmull([(-.011,0,.007),(-.006,0,-.001),(.002,0,-.004),(.010,.002,-.0),(.014,.002,.008)],5),.0015,'aqbrass',7)
            with at(.0066,.0066,.0285,rx=PI/2): torus(.0032,.0009,'aqbrass',14,5)
    with at(-.004,-.012,floor(-.004,-.012)-.001,rz=-.32):
        with node('aq.chest','D'):
            box(.034,.021,.015,'aqwood',.0012,1,base=True); [box(.0024,.0218,.0158,'aqbrass',.0004,1,c=(sx*.0125,0,.0078)) for sx in(-1,0,1)]; box(.0345,.0214,.0018,'aqbrass',.0004,1,c=(0,0,.0146))
            for k in range(22): 
                with at(r.gauss(0,.008),r.gauss(0,.0045),.0160+r.random()*.0030,rx=r.uniform(-.8,.8),ry=r.uniform(-.8,.8)): lathe([(1e-5,0),(.0027,0),(.0027,.0006),(1e-5,.0006)],'aqgold',10,cap=False)
        with at(0,.0105,.0156):
            with node('aq.lid','D'):
                rows=[[(x,-.0105+.0105*math.cos(t),.0105*math.sin(t)*.9) for x in(-.0172,.0172)] for t in np.linspace(0,PI,11)]; a=np.array(rows); grid(a,'aqwood',closeu=False,ang=50); grid(a*[.97,.94,.94]+[0,-.0006,0],'aqwood',closeu=False,flip=True,ang=50)
                for x in(-.0125,0,.0125): tube([(x,-.0105+.0109*math.cos(t),.0109*math.sin(t)*.9) for t in np.linspace(0,PI,11)],.0012,'aqbrass',5)
    for k,(x,y,h,w) in enumerate(((-.082,.022,.115,.0072),(-.071,.052,.140,.0085),(.076,.052,.128,.0080),(.093,.018,.098,.0066),(-.016,.072,.105,.0070),(.018,.082,.132,.0076),(-.098,-.022,.066,.0050),(.098,-.020,.060,.0050))):
        with at(x,y,floor(x,y)-.002):
            with node(f'aq.weed{k}','D'):
                ph=r.uniform(0,6); C=[(.010*math.sin(t*5+ph)*t,.007*math.cos(t*4+ph)*t,h*t) for t in np.linspace(0,1,15)]; rows=[]
                for i,p in enumerate(C): t=i/14; ww=w*math.sin(PI*min(1,.10+t*.9))**.6*(1+.22*math.sin(t*34)); an=ph*.3+t*1.3; rows.append([(p[0]-ww*math.cos(an),p[1]-ww*math.sin(an),p[2]),(p[0],p[1]-.0016,p[2]),(p[0]+ww*math.cos(an),p[1]+ww*math.sin(an),p[2])])
                a=np.array(rows); grid(a,'aqweed' if k%3 else 'aqweedr',closeu=False,ang=80); grid(a+[0,.0003,0],'aqweed' if k%3 else 'aqweedr',closeu=False,flip=True,ang=80)
    def fin(P,m): add(P,[list(range(len(P)))],m); add(P,[list(range(len(P)))[::-1]],m)
    def body(R,m,sub=2): subdiv_loft(np.array([[(x,w*math.cos(a),h*math.sin(a)+dz) for a in np.linspace(0,TAU,14,endpoint=False)] for x,w,h,dz in R]),m,sub,flip=True)
    with node('aq.tet','D'): # neon, faces +x, 26 mm
        body(((-.0105,.0008,.0016,0),(-.006,.0018,.0034,0),(0,.0025,.0046,0),(.006,.0023,.0040,0),(.0105,.0012,.0020,0),(.0115,.0005,.0009,0)),'aqneon',1); tube([(-.0095,0,-.0014),(-.002,0,-.0028),(.004,0,-.0026)],[.0014,.0024,.0015],'aqred',8)
        for s in(-1,1): sphere_at(.0076,s*.0017,.0008,.0011,'ebony')
        fin([(-.0100,0,.001),(-.0165,.0008,.0050),(-.0140,0,0),(-.0165,-.0008,-.0050),(-.0100,0,-.001)],'aqred'); fin([(-.002,0,.0042),(.002,0,.0044),(-.003,0,.0080)],'aqred')
    with node('aq.angel','D'): # angelfish, striped, faces +x
        body(((-.013,.0010,.0030,0),(-.007,.0026,.0100,0),(.001,.0034,.0140,0),(.009,.0030,.0100,0),(.0150,.0016,.0040,-.001),(.0172,.0006,.0014,-.001)),'aqangel',2)
        for x,h in((-.0075,.0104),(.0005,.0146),(.0092,.0106)): tube([(x+.0006*math.sin(t),.0034*math.cos(t)*(h/.0140)**.5*1.04,h*math.sin(t)*1.0) for t in np.linspace(0,TAU,24)],.0009,'ebony',5)
        for s in(-1,1): fin([(-.004,0,s*.012),(.004,0,s*.013),(-.010,0,s*.036),(-.013,0,s*.034)],'aqangel'); sphere_at(.0120,s*.0021,.0020,.0014,'ebony')
        fin([(-.0125,0,.003),(-.0240,0,.0105),(-.0205,0,0),(-.0240,0,-.0105),(-.0125,0,-.003)],'aqangel')
    with node('aq.horse','D'): # seahorse, faces +x
        P=catmull([(.0085,0,.036),(.0018,0,.0405),(-.0018,0,.035),(.0010,0,.026),(.0030,0,.018),(.0008,0,.010),(-.0020,0,.004),(.0008,0,-.001),(.0046,0,.001),(.0036,0,.0045),(.0016,0,.0032)],6); n=len(P); tube(P,[float(np.interp(i/n,[0,.09,.16,.30,.46,.62,1],[.0010,.0018,.0036,.0030,.0048,.0030,.0007])) for i in range(n)],'aqhorse',9)
        for i in range(8,n-16,3): q=V3(*P[i]); torus_=None; sphere_at(q[0]-.0022,0,q[2],.0021,'aqhorse')
        for s in(-1,1): sphere_at(.0024,s*.0026,.0392,.0011,'ebony')
        fin([(-.0020,0,.024),(-.0085,0,.0225),(-.0078,0,.0165),(-.0022,0,.0170)],'aqtip')
    with node('aq.snail','D'): # clings to the inside of the glass, faces +x, up is -y
        a=np.linspace(0,TAU*2.2,46); tube([(-.001-.0052*(1-t/a[-1]*.92)*math.cos(t),.0022-.0010*t/a[-1],.0052*(1-t/a[-1]*.92)*math.sin(t)+.0030) for t in a],[.0030*(1-.8*i/45) for i in range(46)],'aqshell',8); tube([(-.0065,-.0010,-.0022),(0,-.0014,-.0026),(.0070,-.0010,-.0020)],[.0010,.0020,.0012],'aqtip',7)
        for s in(-1,1): tube([(.0066,-.0008,-.0016),(.0092,-.0006+s*.0004,.0008+s*.0008)],.00035,'aqtip',4)

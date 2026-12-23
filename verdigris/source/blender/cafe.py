from kit import *
import random
rnd=random.Random(7)
SERIF=None
# ------------------------------------------------ small vocab
def finial(r,h,mat):
    lathe(rprof([(1e-5,0),(r*.9,0),(r,h*.08),(r*.55,h*.16),(r*.35,h*.28),(r*.62,h*.42),(r*.72,h*.56),(r*.5,h*.72),(r*.2,h*.86),(r*.12,h*.95),(1e-5,h)],h*.02,2),mat,20,cap=False,ang=50)
def scroll(P0,s,mat,r=.012,turns=1.4,n=36,fl=1):
    n=LS(n,14)
    """iron volute in xz plane"""
    a=np.linspace(0,turns*TAU,n); rad=s*(1-a/(turns*TAU))**1.0*.5+s*.05
    P=np.stack([P0[0]+fl*(rad*np.cos(a)),np.zeros(n),P0[2]+rad*np.sin(a)],1); P[:,1]=P0[1]
    tube(P,np.linspace(r,r*.6,n),mat,6)
def shade_lamp(R=.16,glass='glassgreen'):
    """bell pendant: origin at the ceiling hook of the shade"""
    lathe(rprof([(.018,.10),(.03,.08),(.03,.0),(.05,-.015),(.05,-.03)],.004),'brass',20)
    p=[(R*.28,-.03),(R*.42,-.045),(R*.62,-.08),(R*.86,-.135),(R*1.0,-.20),(R*1.04,-.215)]
    lathe(p[::-1],glass,32,cap=False,ang=80)
    lathe([(a-.004,b) for a,b in p],'opal',32,cap=False,ang=80)
    with at(z=-.215): torus(R*1.04,.006,'brass',36,8)
    with at(z=-.12): sphere(.042,'glow',18,12)
    with at(z=-.075): cyl(.02,.05,'brass',12)
def sconce(*a,**k):
    with lod(1): _sconce(*a,**k)
def _sconce():
    """wall light facing -y, origin at wall"""
    with along((0,0,0),(0,-1,0)): lathe(rprof([(1e-5,0),(.075,0),(.075,.012),(.05,.022),(.022,.03),(1e-5,.034)],.004),'brass',24,cap=False)
    tube(catmull([(0,-.03,0),(0,-.12,-.05),(0,-.19,-.03),(0,-.2,.05)],8),.011,'brass',10)
    with at(0,-.2,.05):
        lathe(rprof([(1e-5,0),(.03,0),(.055,.025),(.058,.035),(.02,.035)],.003),'brass',20,cap=False)
        lathe([(.045,.035),(.075,.08),(.082,.13),(.06,.19),(.048,.22)],'opalglow',22,cap=False,ang=80)
def rail(L,h=.95,n=None):
    """iron balcony balustrade along x, centred"""
    box(L,.07,.045,'wood',.012,c=(0,0,h)); box(L,.03,.02,'iron',.003,c=(0,0,h-.05)); box(L,.03,.025,'iron',.003,c=(0,0,.08))
    n=n or max(2,round(L/.42)); s=L/n
    for i in range(n+1):
        with at(-L/2+i*s): 
            box(.022,.022,h-.03,'iron',.003,c=(0,0,(h-.03)/2))
    for i in range(n):
        with at(-L/2+(i+.5)*s,0,.08):
            with along((0,0,.42),(0,1,0)): torus(s*.36,.008,'iron',26,6); 
            with along((0,-.0,.42),(0,-1,0)): lathe([(1e-5,.012),(.03,.008),(.045,-.006)],'brass',14,cap=False)
            for q in (0,1,2,3):
                a=q*PI/2+PI/4; tube([(0.03*math.cos(a),0,.42+.03*math.sin(a)),(s*.36*math.cos(a),0,.42+s*.36*math.sin(a))],.006,'iron',6)
            scroll((-s*.18,0,.17),.13,'iron',.007); scroll((s*.18,0,.17),.13,'iron',.007,fl=-1)
            scroll((-s*.18,0,.68),.13,'iron',.007); scroll((s*.18,0,.68),.13,'iron',.007,fl=-1)
def panel(w,h,mat='wood',d=.02,fill=None):
    """raised frame-and-panel facing -y centred"""
    sweep_rect(w-.0,h,[(-.0,0),(-.0,.012),(-.012,.02),(-.022,.02),(-.03,.008),(-.036,.004)],mat)
    iw,ih=w-.072,h-.072
    sweep_rect(iw,ih,[(0,.004),(-.03,.016),(-.034,.018)],fill or mat)
    with at(0,-.018,0,rx=PI/2): prism([(-iw/2+.034,-ih/2+.034),(iw/2-.034,-ih/2+.034),(iw/2-.034,ih/2-.034),(-iw/2+.034,ih/2-.034)],.002,fill or mat,grain=1 if ih>iw else 0,center=True)
def column(h,r=.17):
    box(r*2.9,r*2.9,.1,'marble',.008,base=True)
    with at(z=.1): lathe(rprof([(r*1.35,0),(r*1.35,.05),(r*1.15,.08),(r*1.25,.12),(r*1.05,.16)],.01),'brass',32)
    with at(z=.26): lathe([(r*1.0,0),(r*1.0,.9)],'wood',64,flute=None)
    with at(z=1.16): lathe(rprof([(r*1.0,0),(r*1.14,.02),(r*1.14,.06),(r*1.0,.08)],.008),'brass',32)
    with at(z=1.24): lathe([(r*.96,0),(r*.84,h-1.24-.42)],'verdi',80,flute=(20,.035),ang=50)
    with at(z=h-.42):
        lathe(rprof([(r*.84,0),(r*1.0,.015),(r*1.0,.045),(r*.86,.06),(r*.9,.12),(r*1.05,.2),(r*1.4,.27),(r*1.45,.28)],.006),'brass',40)
        for i in range(10):
            with at(rz=TAU*i/10): 
                w=np.array([-1,-.5,0,.5,1])*.05
                rows=[]
                for t in np.linspace(0,1,9):
                    rr=r*(.9+.75*t**2.2)+.012; z=.06+.2*t-.05*max(0,t-.8)*5*.6; k=math.sin(PI*min(1,.18+t*.82))**.7
                    rows.append([(rr+.012*(1-abs(q/.05)),q*k,z) for q in w])
                grid(np.array(rows),'brass',closeu=False,flip=True,ang=70); grid(np.array(rows)-[.006,0,0],'brass',closeu=False,ang=70)
        with at(z=.28): box(r*3.1,r*3.1,.14,'wood',.012,base=True)
def book_row(L,h=.26,d=.17):
    x=-L/2
    while x<L/2-.03:
        w=rnd.uniform(.018,.05); hh=h*rnd.uniform(.72,.98); m=rnd.choice(['bookr','bookg','bookb','leather','bookt','bookr','bookg'])
        lean=0 if rnd.random()<.9 else rnd.uniform(-.12,.12)
        if rnd.random()<.05: x+=rnd.uniform(.05,.14); continue
        with at(x+w/2,rnd.uniform(-.012,.012),0,ry=lean): 
            box(w,d,hh,m,.004,1,base=True)
            if rnd.random()<.6:
                for z in (.15,.8): box(w+.002,d+.002,.006,'gilt',0,c=(0,0,hh*z))
        x+=w+.0015
def bookcase(w,h,shelves):
    box(w,.03,h,'wood_dark',.0,c=(0,.13,h/2)); 
    for s in(-1,1): box(.05,.27,h,'wood',.006,c=(s*w/2,0,h/2))
    box(w+.14,.33,.07,'wood',.015,c=(0,0,h+.02)); box(w+.08,.3,.04,'wood',.01,c=(0,0,h-.03)); box(w+.1,.3,.12,'wood',.01,c=(0,0,.06))
    sh=(h-.2)/shelves
    for i in range(shelves):
        z=.12+i*sh; box(w,.26,.022,'wood',.003,c=(0,0,z))
        with at(0,0,z+.011):
            if rnd.random()<.85: book_row(w-.08,sh-.05)
def table(*a,**k):
    with lod(1): _table(*a,**k)
def _table(r=.4,h=.74):
    with at(z=h-.03): lathe(rprof([(1e-5,0),(r-.02,0),(r,.008),(r,.026),(r-.008,.03),(1e-5,.03)],.004),'marble_w',44,cap=False); 
    with at(z=h-.018): torus(r+.002,.013,'brass',44,8)
    lathe(rprof([(.05,.12),(.035,.16),(.028,.3),(.045,.4),(.03,.5),(.028,.62),(.07,h-.03)],.02),'iron',20)
    for i in range(3):
        with at(rz=TAU*i/3+.3): tube(catmull([(.02,0,.2),(.12,0,.2),(.2,0,.09),(.27,0,.02),(.31,0,.035)],6),[.022,.018,.014,.018],'iron',10)
def chair(*a,**k):
    with lod(0.8): _chair(*a,**k)
def _chair():
    with at(z=.44): 
        lathe(rprof([(1e-5,0),(.19,0),(.205,.02),(.205,.03)],.006),'wood',32,cap=False); lathe(rprof([(.2,.03),(.198,.055),(.15,.075),(1e-5,.08)],.015),'leather',32,cap=False)
    for sx in(-1,1):
        tube(catmull([(sx*.14,-.13,.44),(sx*.17,-.16,.25),(sx*.18,-.18,0)],5),[.017,.013],'wood',10)
        tube(catmull([(sx*.14,.13,.44),(sx*.17,.17,.25),(sx*.18,.2,0)],5),[.017,.013],'wood',10)
    tube(catmull([(-.17,.14,.44),(-.19,.2,.7),(-.13,.24,.92),(0,.25,.97),(.13,.24,.92),(.19,.2,.7),(.17,.14,.44)],7),.015,'wood',10)
    tube(catmull([(-.1,.14,.46),(-.11,.19,.65),(0,.22,.78),(.11,.19,.65),(.1,.14,.46)],7),.011,'wood',10)
    with at(z=.22): torus(.165,.009,'wood',30,8)
def cupsaucer(*a,**k):
    with lod(0.8): _cupsaucer(*a,**k)
def _cupsaucer(s=1,m='china'):
    with at(s=s):
        lathe(rprof([(1e-5,0),(.03,0),(.05,.004),(.075,.014),(.076,.016),(.05,.008),(1e-5,.006)],.002),m,28,cap=False)
        with at(z=.008):
            lathe(rprof([(1e-5,0),(.022,0),(.022,.006),(.034,.022),(.042,.05),(.044,.058),(.0425,.058),(.04,.05),(.032,.024),(1e-5,.012)],.0015),m,28,cap=False)
            lathe([(1e-5,.046),(.0385,.046)],'coffee',20,cap=False)
def tablelamp(*a,**k):
    with lod(0.8): _tablelamp(*a,**k)
def _tablelamp():
    lathe(rprof([(1e-5,0),(.065,0),(.065,.012),(.03,.025),(.012,.05),(.012,.12),(.02,.14),(.01,.16),(.01,.24)],.005),'brass',24,cap=False)
    with at(z=.3): 
        p=[(.03,.05),(.055,.045),(.09,.0),(.105,-.05),(.107,-.055)]
        lathe(p[::-1],'glassamber',30,cap=False,ang=80); lathe([(a-.003,b) for a,b in p],'opal',30,cap=False,ang=80)
        with at(z=-.055): torus(.107,.004,'brass',30,6)
        with at(z=-.02): sphere(.024,'glow',14,8)
        with at(z=.05): finial(.014,.04,'brass')
def fern(R=.45,n=26,seed=1):
    r=random.Random(seed)
    for i in range(n):
        a=TAU*i*.618; el=r.uniform(.35,1.25); L=R*r.uniform(.7,1.15)
        P=[]; p=np.array([0,0,0.]); th=el
        m=11
        for k in range(m):
            P.append(p.copy()); p=p+L/m*np.array([math.cos(a)*math.cos(th),math.sin(a)*math.cos(th),math.sin(th)]); th-=.19*(1.5-el*.5)
        P=np.array(P); tube(P,[.004,.0015],'leaf',4,caps=False)
        side=np.array([-math.sin(a),math.cos(a),0])
        for k in range(1,m):
            w=L*.2*math.sin(PI*(k/(m))**.6)+.01; d=(P[k]-P[k-1])/np.linalg.norm(P[k]-P[k-1])
            for s in(-1,1):
                tip=P[k]+side*s*w+d*w*.45-np.array([0,0,w*.22]); b1=P[k]-d*L*.028; b2=P[k]+d*L*.028; mid=(P[k]+tip)/2+np.array([0,0,w*.08])
                v=[b1,b2,mid+d*L*.026,mid-d*L*.026,tip]
                add(v,[[0,1,2,3],[3,2,4]] if s>0 else [[3,2,1,0],[4,2,3]],'leaf',ang=80)
def pot(r=.2,h=.32,m='copper'):
    lathe(rprof([(r*.6,0),(r*.66,.02),(r*.6,.05),(r*.85,h*.4),(r*1.0,h*.75),(r*.92,h*.92),(r*1.08,h),(r*1.02,h),(r*.86,h*.9)],.01),m,36)
    with at(z=h*.9): lathe([(1e-5,0),(r*.9,-.005)][::-1],'soil',24,cap=False)
# ------------------------------------------------ the room
W=5.0; Y0=-3.6; Y1=9.2; HS=4.5
def holes_wall(outer,holes,depth,mat,trim,reveal='wood'):
    """polygon in (u,z) with holes; wall plane y=0 facing -y; reveals go to +y"""
    from mathutils.geometry import tessellate_polygon
    loops=[[Vector((u,z,0)) for u,z in outer]]+[[Vector((u,z,0)) for u,z in h] for h in holes]
    pts=[(v.x,0,v.y) for l in loops for v in l]; T=[]
    for t in tessellate_polygon(loops):
        a,b,c=[np.array(pts[i]) for i in t]; n=np.cross(b-a,c-a); T.append(list(t) if n[1]<0 else list(t)[::-1])
    add(pts,T,mat,grain=2)
    for h in holes:
        P=np.array([(u,0,z) for u,z in h]); 
        grid(np.array([P,P+[0,depth,0]]),reveal,ang=30,flip=True) if poly_area(h)>0 else grid(np.array([P,P+[0,depth,0]]),reveal,ang=30)
def poly_area(h): 
    a=np.array(h); x,y=a[:,0],a[:,1]; return .5*np.sum(x*np.roll(y,-1)-np.roll(x,-1)*y)
def arch(cx,z0,w,hs,n=20): 
    r=w/2; return [(cx-r,z0),(cx+r,z0)]+[(cx+r*math.cos(PI*i/n),hs+r*math.sin(PI*i/n)) for i in range(n+1)]
def arch_window(w,z0,hs):
    """iron mullions + glass in xz plane"""
    r=w/2; H=hs-z0
    for x in(-r/3,r/3): box(.03,.05,H,'iron',.004,c=(x,0,z0+H/2))
    for k in range(1,5): box(w,.045,.025,'iron',.003,c=(0,0,z0+H*k/4))
    for q in(r*.5,r): 
        with at(0,0,hs,rx=PI/2): torus(q-.01,.02,'iron',30,6,0,PI)
    for a in np.linspace(0,PI,7)[1:-1]: tube([(0,0,hs),(r*math.cos(a),0,hs+r*math.sin(a))],.014,'iron',6)
    P=arch(0,z0,w,hs); add([(u,.0,z) for u,z in P],[list(range(len(P)))],'winglass')
def room():
    # floor with uv in metres (tile texture)
    v=[(-W,Y0,0),(W,Y0,0),(W,Y1,0),(-W,Y1,0)]
    n=12; xs=np.linspace(-W,W,n); ys=np.linspace(Y0,Y1,n)
    add([(x,y,0) for y in ys for x in xs],[[j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i] for j in range(n-1) for i in range(n-1)],'tile',grain=0)
    # rug runner
    with at(0,5.2,.004): box(2.3,5.6,.012,'rug',.005,base=True,grain=1)
    # vault
    A=np.linspace(0,PI,25); RZ=1.55
    rows=[[( W*math.cos(a),y,HS+RZ*math.sin(a)) for a in A] for y in np.linspace(Y0,Y1,14)]
    for y in np.linspace(Y0+.1,Y1-.12,9):
        P=np.array([( (W-.03)*math.cos(a),y,HS+(RZ-.03)*math.sin(a)) for a in np.linspace(0,PI,33)])
        tube(P,1,'wood',prof=[(.09,-.08),(.09,.08),(-.02,.08),(-.05,.05),(-.05,-.05),(-.02,-.08)],up=(0,0,1) if False else (1,0,0),caps=False,ang=30)
    for a in np.linspace(0,PI,9)[1:-1]:
        with at(W*math.cos(a)*.985,(Y0+Y1)/2,HS+RZ*math.sin(a)*.985,ry=PI/2-a): box(.12,Y1-Y0,.1,'wood',.012,grain=1)
    # back wall with the rose
    C=(0,3.3); R=2.02
    top=[( W*math.cos(a),HS+RZ*math.sin(a)) for a in np.linspace(0,PI,25)]
    circ=[(C[0]+R*math.cos(TAU*i/72),C[1]+R*math.sin(TAU*i/72)) for i in range(72)]
    with at(0,Y1,0): 
        holes_wall([(-W,0),(W,0)]+top,[circ],.4,'damask','brass','plaster')
        with at(0,0,3.3,rx=PI/2): 
            lathe(rprof([(R-.02,-.02),(R-.02,.09),(R+.06,.12),(R+.16,.09),(R+.2,.03),(R+.3,.02),(R+.3,-.01)][::-1],.015),'brass',120,cap=False)
        rose(R)
    # side walls: three tall windows a side
    for s in(-1,1):
        # map u -> y ; plane faces inward
        ys=[1.0,4.2,7.4]
        m=Matrix(((0,s*1.0,0,0),(-s*-1.0 if False else 1.0*(1 if s<0 else -1)*(-1),0,0,0),(0,0,1,0),(0,0,0,1)))
        with at(m=Matrix.Translation((s*W,0,0))@Matrix.Rotation(-s*PI/2,4,'Z')):
            # local x = -s*... ; Rz(-90) for s=+1: local x-> -y, local -y -> -x
            f=-s
            outer=[(min(f*Y0,f*Y1),0),(max(f*Y0,f*Y1),0),(max(f*Y0,f*Y1),HS+.02),(min(f*Y0,f*Y1),HS+.02)]
            hs=[arch(f*y,3.35,1.15,4.0-.25) for y in ys]+([arch(f*y,1.05,.95,2.2) for y in ys[1:]])
            holes_wall(outer,hs,.3,'damask','brass','wood')
            for y in ys:
                with at(f*y,.16,0): arch_window(1.15,3.35,3.75)
            for y in ys[1:]:
                with at(f*y,.16,0): arch_window(.95,1.05,2.2)
                with at(f*y,0,0):
                    P=np.array([(u*1.0,-.0,z) for u,z in arch(0,1.05,.95,2.2)]); 
                    q=np.r_[P[1:],P[:0]]; tube(np.r_[[P[0]],P[1:2],P[2:],[P[0]]],1,'wood',prof=[(.0,-.03),(.07,-.03),(.07,.03),(0,.03)],up=(0,0,-1),caps=False,ang=30)
            # wainscot
            L=Y1-Y0; n=17
            for i in range(n):
                with at(min(f*Y0,f*Y1)+(i+.5)*L/n,-.005,.52): panel(L/n-.03,.86,'wood')
            box(L,.07,.07,'wood',.018,c=(f*(Y0+Y1)/2,-.03,.99)); box(L,.05,.14,'wood',.012,c=(f*(Y0+Y1)/2,-.022,.07))
    # wainscot on back wall
    with at(0,Y1,0):
        for i in range(13):
            with at(-W+(i+.5)*2*W/13,-.005,.52): panel(2*W/13-.03,.86,'wood')
        box(2*W,.07,.07,'wood',.018,c=(0,-.03,.99)); box(2*W,.05,.14,'wood',.012,c=(0,-.022,.07))
        for s in (-1,1):
            for x in(2.75,):
                with at(s*(x+.35),-.0,2.05): sconce()
def rose(R):
    """tracery + inverted clock dial seen from inside"""
    with at(0,.15,3.3):
        with at(rx=PI/2):
            for q,t in((R-.03,.045),(R*.80,.026),(R*.62,.03),(R*.2,.035)): torus(q,t,'iron',96,8)
            for i in range(12):
                a=TAU*i/12; 
                tube([(R*.2*math.cos(a),R*.2*math.sin(a),0),(R*.62*math.cos(a),R*.62*math.sin(a),0)],.018,'iron',8)
                a+=TAU/24
                P=[(R*.3*math.cos(a),R*.3*math.sin(a),0)]
                # petals
                pet=[]
                for t in np.linspace(0,TAU,28): 
                    rr=R*.41+R*.17*math.cos(t); w=R*.085*math.sin(t); pet.append((rr*math.cos(a)-w*math.sin(a),rr*math.sin(a)+w*math.cos(a),0))
                tube(pet,.012,'iron',6,caps=False)
                with at(R*.9*math.cos(a),R*.9*math.sin(a)): torus(R*.075,.012,'iron',22,6)
                for d in(0,): 
                    b=TAU*i/12; tube([(R*.8*math.cos(b),R*.8*math.sin(b),0),(R*.98*math.cos(b),R*.98*math.sin(b),0)],.018,'iron',8)
            # numerals reversed (we are inside the clock)
            N=['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI']
            for i,s in enumerate(N):
                a=PI/2+TAU*i/12   # mirrored: counterclockwise from inside
                with at(R*.71*math.cos(a),R*.71*math.sin(a),.0,rz=a-PI/2,m=None):
                    with at(m=Matrix.Diagonal((-1,1,1,1))): text(s,.27,.03,'iron',b=.003)
        # glass sectors
        def ringglass(r0,r1,n,mats,off=0):
            for i in range(n):
                a0=TAU*(i+off)/n; a1=TAU*(i+1+off)/n; m=6; A=np.linspace(a0,a1,m+1)
                o=[(r1*math.cos(a),0,r1*math.sin(a)) for a in A]; inn=[(r0*math.cos(a),0,r0*math.sin(a)) for a in A]
                f=[[k,k+1,m+1+k+1,m+1+k] for k in range(m)]
                add(o+inn,f,mats[i%len(mats)],ang=80)
        ringglass(R*.8,R,24,['stainA','stainB']); ringglass(R*.62,R*.8,12,['stainC']); ringglass(R*.2,R*.62,12,['winglass']); ringglass(0.01,R*.2,12,['stainB'])
    with node('clock_hour','V'):
        with at(0,.08,3.3): hand(R*.42,.05)
    with node('clock_min','V'):
        with at(0,.05,3.3): hand(R*.66,.035)
    with at(0,.02,3.3,rx=PI/2): lathe(rprof([(.13,-.08),(.13,.05),(.08,.09),(1e-5,.11)],.01),'brass',28,cap=False)
def hand(L,w):
    with at(rx=PI/2): prism([(-w*.5,-L*.2),(w*.5,-L*.2),(w*.7,L*.3),(w*1.9,L*.62),(w*.5,L*.72),(0,L),(-w*.5,L*.72),(-w*1.9,L*.62),(-w*.7,L*.3)],.02,'brass',b=.004,center=True)
def hall():
    for s in(-1,1):
        for y in(2.6,5.8,8.6):
            with at(s*3.55,y,0): column(3.05)
        # gallery
        with at(s*4.28,(1.2+Y1)/2,3.05): 
            L=Y1-1.2
            box(1.46,L,.14,'wood',.015,c=(0,0,.07),grain=1); box(1.5,L,.06,'brass_dark',.01,c=(0,0,.0),grain=1)
            with at(-s*.68,0,.14,rz=PI/2): rail(L-.1)
            with at(0,-L/2+.03,.14): rail(1.3)
        # brackets
        for y in(2.6,5.8,8.6):
            with at(s*3.55,y,3.05): pass
        # bookcases on the gallery between windows
        for y in(2.6,5.8):
            with at(s*4.82,y,3.19,rz=-s*PI/2): bookcase(1.7,1.55 if False else 1.35,3)
        # lower bookcase
        with at(s*4.8,2.6,0,rz=-s*PI/2): bookcase(1.6,2.5,6)
        for y in (5.8,):
            with at(s*4.97,y,1.75,rz=-s*PI/2): sconce()
        # booths by the lower windows
        for y in(4.2,7.4):
            with at(s*4.25,y,0,rz=0):
                for q in(-1,1):
                    with at(0,q*.86,0,rz=0 if q>0 else PI): bench(1.2)
                table(.36)
                with at(.0,.1,.74): tablelamp()
                with at(-s*.12,-.16,.74): cupsaucer()
                with at(s*.1,.2,.74): cupsaucer()
    # floor tables
    for i,(x,y) in enumerate([(-1.75,3.9),(1.85,3.5),(1.7,6.6),(-.2,7.6)]):
        with at(x,y,0): 
            table(.38); 
            with at(.05,.12,.74): tablelamp()
            with at(-.15,-.1,.74): cupsaucer()
            for k in range(2+(i%2)):
                a=[PI*.08,PI*1.02,PI*.55][k]+i*.4
                with at(.62*math.cos(a),.62*math.sin(a),0,rz=a-PI/2): chair()
    # the Lady's table
    with at(-1.75,6.9,0):
        table(.4); 
        with at(-.14,.16,.74): tablelamp()
        with at(.06,-.14,.74): cupsaucer(1.1)
        with at(.02,.66,0,rz=0): chair()
    # planters
    for k,(x,y) in enumerate([(-3.0,8.55),(3.0,8.55),(-3.2,1.75),(3.15,1.75)]):
        with at(x,y,0): 
            pot(.24,.42); 
            with at(z=.4): fern(.62,30,k+3)
    for k,(x,y) in enumerate([(-3.5,4.2),(3.5,4.2),(-3.5,7.3),(3.5,7.3)]):
        with at(x,y,2.72):
            lathe(rprof([(1e-5,-.12),(.06,-.1),(.14,-.02),(.16,.06),(.145,.06)],.01),'copper',26,cap=False)
            for q in range(3): 
                a=TAU*q/3; tube([(.15*math.cos(a),.15*math.sin(a),.05),(0,0,.33)],.004,'brass',5)
            with at(z=.03): fern(.4,20,k+11)
    fireplace()
    gearwall()
    chandelier()
    # ceiling pipes along the galleries
    for s in(-1,1):
        pipe([(s*3.4,1.0,2.93),(s*3.4,Y1-.05,2.93)],.035,'copper')
        pipe([(s*3.3,1.0,2.87),(s*3.3,Y1-.05,2.87)],.02,'brass')
def bench(L):
    box(L,.46,.36,'wood',.01,c=(0,-.02,.18)); 
    with at(0,-.03,.40): box(L-.02,.48,.13,'leather',.045,3)
    box(L,.08,1.25,'wood',.012,c=(0,.24,.62)); box(L+.05,.13,.05,'wood',.015,c=(0,.24,1.27))
    n=int(L/.2)
    for i in range(n):
        with at(-L/2+(i+.5)*L/n,.17,.80): 
            box(L/n-.004,.09,.62,'leather',.04,3)
            for z in(-.12,.14):
                with along((0,-.047,z),(0,-1,0)): sphere(.009,'brass',8,5)
def fireplace():
    with at(4.98,-1.2 if False else 1.0,0,rz=-PI/2): pass
def gearwall():
    """clockwork behind glass either side of the rose"""
    G=[]
    for s in(-1,1):
        for i,(x,z,R,n,d) in enumerate([(3.35,2.05,.62,36,1),(4.17,2.62,.36,21,-1),(4.05,1.55,.27,16,-1)] if s>0 else [(-3.35,2.05,.62,36,-1),(-4.17,2.62,.36,21,1),(-4.05,1.55,.27,16,1)]):
            with at(x,Y1-.13-.0*i,z):
                with node(f'spin_gw{s}_{i}','V'): 
                    with at(rx=PI/2): gear(R,n,.05,'brass' if i!=1 else 'copper',spokes=6 if i==0 else 5,b=.003)
                with at(0,.06,0,rx=PI/2): cyl(.05,.09,'iron',14,z=-.05)
def chandelier():
    with at(0,4.8,4.35):
        tube([(0,0,.35),(0,0,1.7)],.018,'brass',10); lathe(rprof([(1e-5,1.55),(.16,1.6),(.18,1.68),(1e-5,1.7)],.01),'brass',28,cap=False)
        with at(z=.25): finial(.07,.22,'brass')
        with at(z=0): sphere(.17,'opalglow',28,18)
        for i,(R,tx,ty,t) in enumerate([(.42,.5,.1,.014),(.68,-.35,.25,.016),(.98,.16,-.2,.018)]):
            with node(f'spin_ch{i}','V'):
                with at(rx=tx,ry=ty):
                    torus(R,t,'brass',72,8); torus(R*.955,t*.4,'gilt',72,5)
                    for k in range(2+i):
                        a=TAU*k/(2+i)+i
                        with at(R*math.cos(a),R*math.sin(a)): 
                            lathe(rprof([(1e-5,-.05),(.03,-.045),(.045,-.02),(.045,-.012)],.005),'brass',14,cap=False); sphere(.048,'glow',16,10)
        for k in range(6):
            a=TAU*k/6; tube([(.1*math.cos(a),.1*math.sin(a),.3),(.55*math.cos(a),.55*math.sin(a),.02)],.004,'brass',5)
# ------------------------------------------------ the bar
def counter():
    L=6.9
    # marble top
    box(L,.84,.05,'marble',.012,3,c=(0,-.13,1.025))
    with at(0,-.545,1.02): box(L,.012,.034,'brass',.004)
    # barista face
    box(L,.06,.98,'wood',.006,c=(0,-.47,.5))
    for i in range(11):
        with at(-L/2+(i+.5)*L/11,-.5,.5): panel(L/11-.02,.86)
    # customer side + raised ledge
    box(L,.07,1.12,'wood',.006,c=(0,.36,.57)); box(L+.1,.34,.045,'wood',.016,3,c=(0,.44,1.155),grain=0)
    with at(0,.612,1.155): box(L+.1,.012,.03,'brass',.004)
    with at(0,.283,1.09): box(L,.014,.085,'brass',.004)
    for i in range(15):
        with at(-L/2+.23+i*(L-.46)/14,.4,1.05): 
            lathe(rprof([(.03,0),(.03,.012),(.016,.03),(.022,.05),(.03,.083)],.004),'brass',14)
    with at(rz=PI):
        for i in range(9):
            with at(-L/2+(i+.5)*L/9,-.395,.52): panel(L/9-.05,.84,'wood','leather')
    # foot rail
    tube([(-L/2,.75,.2),(L/2,.75,.2)],.024,'brass',14)
    for i in range(6):
        x=-L/2+.4+i*(L-.8)/5; tube(bend([(x,.42,.12),(x,.75,.12),(x,.75,.2)],.05),.015,'brass',10)
    # pendant lamps
    for x in(-2.35,-.78,.78,2.35):
        tube([(x,.25,2.62),(x,.25,4.9)],.008,'brass_dark',8); 
        with at(x,.25,2.55,s=1.25): shade_lamp(.17)
def ignatius():
    """the machine. local: faces -y, origin on the counter"""
    # plinth
    for sx in(-1,1):
        for sy in(-1,1):
            with at(sx*.44,sy*.17,0): lathe(rprof([(1e-5,0),(.038,0),(.045,.012),(.03,.03),(.024,.055)],.004),'brass',18,cap=False)
    with at(z=.055): box(1.02,.46,.035,'brass',.01,3,base=True)
    with at(z=.09): 
        box(.98,.42,.03,'enamel',.006,base=True); 
        # drip tray grille
        with at(0,-.12,.03): 
            box(.92,.2,.012,'steel',.003,base=True)
            for i in range(30): box(.012,.18,.006,'brass',.002,1,c=(-.43+i*.0297,0,.016))
    # back body
    with at(0,.1,.12):
        box(.94,.2,.32,'enamel',.03,4,base=True)
        with at(0,-.101,.16): sweep_rect(.86,.24,[(0,0),(0,.006),(-.01,.009),(-.016,.004),(-.02,0)],'brass')
        with at(0,-.102,.16,rx=PI/2): text('IGNATIUS',.1,.006,'gilt',b=.0012)
        # little gauge & filigree each side
        for s in(-1,1): 
            scroll((s*.34,-.104,.2),.06,'gilt',.004,fl=s); scroll((s*.34,-.104,.12),.05,'gilt',.004,fl=s)
    # manifold
    with at(0,-.02,.5):
        with along((-.52,0,0),(1,0,0)):
            lathe(rprof([(1e-5,0),(.05,0),(.062,.02),(.062,.05),(.05,.06),(.05,.98),(.062,.99),(.062,1.02),(.05,1.04),(1e-5,1.04)],.008),'brass',32,cap=False)
        for s in(-1,1):
            with along((s*.52,0,0),(s,0,0)): finial(.045,.09,'copper')
        box(.6,.16,.05,'brass_dark',.012,c=(0,.07,0)); box(.88,.13,.06,'enamel',.015,c=(0,.1,-.04))
    # group heads
    for i,x in enumerate((-.32,0,.32)):
        with at(x,-.12,.5):
            tube([(0,.08,0),(0,0,0)],.042,'brass',20); 
            with at(z=-.075): lathe(rprof([(.0001,-.002),(.034,-.002),(.05,0),(.052,.03),(.045,.04),(.045,.09),(.052,.1),(.052,.115),(.03,.125),(1e-5,.128)],.004),'brass',32,cap=False)
            with at(z=-.045): 
                for p in ring_pts(.053,8): 
                    with along(p,p): lathe([(.0055,0),(.0055,.004),(1e-5,.006)],'steel',6,cap=False)
            with at(z=.05): lathe(rprof([(.03,0),(.03,.1),(.036,.105),(.036,.12),(.02,.14),(1e-5,.142)],.004),'copper',28,cap=False)
            for z in(.075,.1,.125): 
                with at(z=z): torus(.031,.004,'brass',28,6)
            # clevis for lever
            for s in(-1,1): box(.007,.03,.06,'steel',.002,c=(s*.016,-.008,.205))
            with node(f'lever{i}','D'):   # pivot at top of the piston
                pass
    # levers get their own pivot
    for i,x in enumerate((-.32,0,.32)):
        with at(x,-.128,.722):
            with node(f'lever{i}','D'):
                with along((-.026,0,0),(1,0,0)): cyl(.009,.052,'steel',12)
                tube(catmull([(0,.02,-.01),(0,0,0),(0,-.03,.07),(0,-.035,.15),(0,-.03,.2)],6),[.011,.008,.0075],'brass',12)
                with at(0,-.03,.195,rx=.05): lathe(rprof([(1e-5,0),(.012,0),(.017,.03),(.019,.07),(.014,.1),(1e-5,.108)],.005),'ebony',20,cap=False); lathe([(.0125,.0),(.0135,.008),(.0125,.016)],'brass',18,cap=False)
        with at(x,-.12,.5-.077):
            with node(f'porta{i}','D'):  # portafilter
                lathe(rprof([(1e-5,-.045),(.028,-.045),(.04,-.03),(.043,-.002),(.047,-.002),(.047,.006),(1e-5,.006)],.003),'steel',30,cap=False)
                with along((0,-.04,-.014),(0,-1,-.1)): lathe(rprof([(.009,0),(.009,.03),(.013,.035),(.016,.08),(.015,.13),(.009,.145),(1e-5,.147)],.004),'ebony',18,cap=False); lathe([(.0125,.028),(.0145,.033),(.0125,.038)],'brass',18,cap=False)
                for s in(-1,1): tube(catmull([(0,0,-.044),(s*.008,0,-.055),(s*.012,0,-.068)],4),.006,'steel',10)
    # boiler
    with at(0,.08,.56):
        lathe(rprof([(.18,0),(.285,.0),(.285,.03),(.262,.045),(.262,.10),(.262,.50),(.285,.515),(.285,.56),(.262,.575),(.255,.60)],.006),'copper',64)
        with at(z=.60): 
            lathe([(.255,0),(.25,.03),(.225,.085),(.18,.13),(.12,.163),(.06,.178),(.05,.18)],'brass',64,ang=80)
        for z in(.015,.537):
            with at(z=z): rivrad(.285,32,.008)
        for z in(.10,.495):
            with at(z=z): torus(.263,.007,'brass',64,8)
        # vertical straps
        for k in range(8):
            a=TAU*k/8+TAU/16
            with at(rz=a): box(.008,.032,.40,'brass',.002,c=(.264,0,.30)); rivets([(.268,0,z) for z in(.13,.30,.47)],.006,'brass',(1,0,0))
        # crown
        with at(z=.78):
            lathe(rprof([(.05,-.005),(.05,.02),(.075,.03),(.075,.045),(.045,.055),(.04,.09),(.06,.1),(.06,.11),(1e-5,.115)],.004),'brass',32,cap=False)
            with at(z=.11): finial(.05,.17,'brass')
            for k in range(10):
                a=TAU*k/10
                with at(rz=a): tube(catmull([(.065,0,.035),(.1,0,.06),(.115,0,.1),(.1,0,.135)],5),[.006,.004,.006],'gilt',8); 
                with at(.1*math.cos(a),.1*math.sin(a),.138): sphere(.009,'gilt',10,6)
    # face: gauge eyes + brow + furnace mouth
    for s in(-1,1):
        with at(s*.112,-.212,.985): 
            with along((0,.05,0),(0,-1,0)):
                lathe(rprof([(.06,-.08),(.085,.0),(.095,.02),(.095,.045),(.086,.055),(.078,.05),(.076,.04)],.004),'brass',48,cap=False)
            disc(.079,'gauge',.012,48)
            ringriv(.0905,16,.0035,.05-.053)
            with at(0,.006,0):
                with node('eyeL' if s<0 else 'eyeR','D'):
                    with at(rx=PI/2): prism([(-.004,-.018),(.004,-.018),(.0045,.0),(.001,.062),(-.001,.062),(-.0045,0)],.0018,'ebony',b=.0004,seg=1); lathe(rprof([(1e-5,-.001),(.011,-.001),(.011,.004),(1e-5,.006)],.0015),'brass',18,cap=False)
            with at(0,-.002,0,rx=PI/2): lathe([(.079,0),(.06,.006),(.03,.0095),(1e-5,.0105)],'lens',40,cap=False,ang=80)
        # brows (steam valves)
        with at(s*.112,-.232,1.1):
            with node('browL' if s<0 else 'browR','D'):
                tube(catmull([(-s*.075,0,-.012),(-s*.03,-.012,.018),(s*.03,-.012,.022),(s*.082,0,.0)],7),[.006,.013,.012,.005],'brass',12)
    # mouth: arched firebox grille
    with at(0,-.19,.80):
        M=arch(0,-.055,.3,-.01,14)
        P=np.array([(u*1.0,0,z) for u,z in M]); 
        # flatten arch
        M=[(-.15,-.045),(.15,-.045)]+[(.15*math.cos(PI*i/16),.02+.045*math.sin(PI*i/16)) for i in range(17)]
        tube(np.array([(u,-.012+.05*abs(u/.15)**2,z) for u,z in M+M[:2]]),.012,'brass',12,caps=False)
        add([(u,.028+.03*abs(u/.15)**2,z) for u,z in M],[list(range(len(M)))],'firebox')
        for i in range(9):
            u=-.12+i*.03; h=.02+.045*math.sqrt(max(0,1-(u/.15)**2)); tube([(u,-.008+.05*abs(u/.15)**2,-.045),(u,-.008+.05*abs(u/.15)**2,h)],.0052,'brass_dark',8)
    # steam wand left, water tap right
    for s in(-1,1):
        with at(s*.5,-.07,.5):
            with along((0,0,0),(s*.4,-1,0)): lathe(rprof([(.02,-.05),(.026,0),(.026,.03),(.016,.04)],.003),'brass',18)
            tube(catmull([(0,-.03,0),(s*.03,-.07,-.02),(s*.045,-.085,-.12),(s*.03,-.09,-.27)],7),[.009,.008,.007],'steel',12)
            with at(s*.0,-.0,.05): 
                cyl(.007,.05,'steel',10); 
                with at(z=.05): 
                    torus(.032,.005,'brass',24,8)
                    for k in range(5): a=TAU*k/5; tube([(0,0,0),(.03*math.cos(a),.03*math.sin(a),0)],.004,'brass',6)
                    sphere(.01,'brass',10,6)
    # chimney pipes
    with at(0,.08,.56):
        for s in(-1,1):
            pipe([(s*.26,.02,.3),(s*.4,.02,.3),(s*.4,.02,1.0),(s*.3,.05,1.2),(s*.3,.05,4.2)],.03,'copper' if s<0 else 'brass',rad=.08)
            with at(s*.4,-.03,.62):   # small gauges on the pipes
                with along((0,.03,0),(0,-1,0)): lathe(rprof([(.012,-.01),(.012,.01),(.036,.015),(.036,.035),(.031,.037),(.03,.03)],.002),'brass',24,cap=False)
                disc(.0305,'gauge',-.003,24)
        pipe([(.0,.2,.45),(.0,.3,.45),(0,.3,1.6),(0,.3,4.2)],.045,'copper',rad=.1)
        # safety whistle
        with at(.19,-.02,.66): 
            lathe(rprof([(.014,0),(.014,.05),(.022,.055),(.022,.075),(.01,.08),(.01,.1),(.024,.11),(.024,.19),(1e-5,.21)],.003),'brass',18)
        with at(-.19,-.02,.66): 
            lathe(rprof([(.012,0),(.012,.06),(.03,.07),(.03,.085),(.01,.09),(.01,.13)],.003),'brass',18); 
            with at(z=.13): sphere(.02,'copper',14,9)
        # flywheel w/ belt at the right shoulder
    with at(.36,.2,1.32):
        with node('spin_fly','D'):
            with at(rx=PI/2): gear(.115,24,.022,'brass',5,b=.0015)
        with at(-.165,-.005,.03):
            with node('spin_fly2','D'):
                with at(rx=PI/2): gear(.062,13,.02,'copper',4,b=.0012)
        box(.3,.03,.03,'iron',.005,c=(-.1,.03,0))
def rivrad(R,n,r):
    for i in range(n):
        a=TAU*i/n
        with along((R*math.cos(a),R*math.sin(a),0),(math.cos(a),math.sin(a),0)): lathe([(r,0),(r*.92,r*.35),(r*.6,r*.68),(1e-5,r*.8)],'brass',8,ang=80,cap=False)
def ringriv(R,n,r,y):
    for i in range(n):
        a=TAU*i/n
        with along((R*math.cos(a),y,R*math.sin(a)),(0,-1,0)): lathe([(r,0),(r*.6,r*.68),(1e-5,r*.8)],'steel',7,ang=80,cap=False)
def jar(i,label):
    """bean jar, origin at base"""
    lathe(rprof([(.03,-.05),(.06,-.03),(.082,0),(.088,.006),(.088,.022),(.078,.026)],.003),'brass',36)
    with mode('G'): lathe([(.077,.024),(.079,.03),(.079,.26),(.075,.28)],'glass',36,cap=False,ang=60)
    fill=.19
    lathe([(1e-5,.024),(.073,.024),(.073,fill),(.05,fill+.015),(1e-5,fill+.022)],f'bean{i}',28,cap=False)
    # loose beans on top
    r=random.Random(i)
    for k in range(70):
        a=r.uniform(0,TAU); q=.071*math.sqrt(r.random()); z=fill+.022*(1-(q/.073))+.002
        with at(q*math.cos(a),q*math.sin(a),z,rz=r.uniform(0,TAU),rx=r.uniform(-.6,.6),ry=r.uniform(-.5,.5)): bean(f'bean{i}')
    for k in range(120):
        a=r.uniform(0,TAU); 
        with at(.0725*math.cos(a),.0725*math.sin(a),r.uniform(.035,fill),rz=a+PI/2,rx=PI/2+r.uniform(-.3,.3),ry=r.uniform(0,TAU)): bean(f'bean{i}')
    with node(f'jarlid{i}','D'):
        with at(z=.275): 
            lathe(rprof([(.076,0),(.086,0),(.086,.018),(.07,.03),(.05,.05),(.02,.06),(1e-5,.062)],.004),'brass',36,cap=False); 
            with at(z=.058): finial(.014,.045,'brass')
    # enamel label facing -y
    with at(0,-.081,.125): 
        with at(rx=PI/2): prism([(.042*math.cos(t)*(1),.03*math.sin(t)) for t in np.linspace(0,TAU,28,endpoint=False)],.005,'brass',b=.0015,center=True)
        disc(0,f'label{i}',-.0036,pts=[(.037*math.cos(t),.0255*math.sin(t)) for t in np.linspace(0,TAU,28,endpoint=False)])
def bean(m):
    lathe([(.0045*math.sin(PI*i/5),-.0062*math.cos(PI*i/5)) for i in range(6)],m,6,cap=False,ang=80)
def mk_cup(kind,m='china'):
    """origin at base. returns nothing. S demitasse, M cup, L goblet"""
    if kind=='S':
        lathe(rprof([(1e-5,.002),(.017,.002),(.019,0),(.021,.004),(.021,.008),(.029,.022),(.034,.05),(.0345,.056),(.0325,.056),(.031,.05),(.026,.024),(1e-5,.012)],.0015),m,40,cap=False,ang=50)
        hnd(.033,.03,.018)
        with at(z=.05): torus(.0338,.0012,'gilt',40,6)
    if kind=='M':
        lathe(rprof([(1e-5,.003),(.024,.003),(.027,0),(.029,.005),(.028,.01),(.041,.026),(.049,.055),(.051,.08),(.0515,.086),(.049,.086),(.0475,.078),(.045,.055),(.036,.027),(1e-5,.015)],.002),m,48,cap=False,ang=50)
        hnd(.048,.048,.026)
        with at(z=.079): torus(.0505,.0014,'gilt',48,6)
        with at(z=.03): torus(.0435,.0012,'gilt',48,6)
    if kind=='L':
        lathe(rprof([(1e-5,.003),(.034,.003),(.036,0),(.037,.004),(.02,.012),(.0085,.022),(.0075,.034),(.013,.040),(.0085,.047),(.012,.054),(1e-5,.055)],.002),'brass',40,cap=False,ang=50)
        lathe([(.010,.053),(.026,.058),(.037,.072),(.0415,.095),(.0425,.13),(.0425,.155),(.0405,.155),(.0402,.13),(.039,.096),(.034,.075),(.02,.064),(1e-5,.062)],'cupglass',44,cap=False,ang=60)
        with at(z=.154): torus(.0415,.0014,'gilt',44,6)
        for k in range(6):
            with at(rz=TAU*k/6): tube(catmull([(.02,0,.056),(.034,0,.067),(.0415,0,.086),(.0435,0,.103)],5),[.0022,.0012],'brass',6)
def hnd(x,z,s):
    tube(catmull([(x-.004,0,z+s*.75),(x+s*.6,0,z+s*.85),(x+s*.95,0,z+s*.2),(x+s*.5,0,z-s*.5),(x-.008,0,z-s*.6)],7),[.0042,.0032,.0032,.004],'china',10)
def bartop():
    """stations right of the machine"""
    # bean stand
    with at(1.30,.12,1.05):
        for x in(-.40,.40):
            tube([(x,.03,0),(x,.03,.33)],.014,'brass',12); collar((x,.03,.02),(0,0,1),.014,'brass'); collar((x,.03,.31),(0,0,1),.014,'brass')
        box(.90,.2,.022,'wood',.007,c=(0,.0,.225)); box(.91,.012,.03,'brass',.003,c=(0,-.104,.225))
        for i in range(4):
            with at(-.324+i*.216,0,.287): jar(i,'')
        # chutes into the grinder
        for i in range(4):
            x=-.324+i*.216; tube(bend([(x,0,.22),(x,-.0,.17),(x*.25,-.03,.12)],.04),.017,'copper',12)
    grinder()
    # shelf for cups (front right)
    for k,(x,kind) in enumerate(((.72,'S'),(.9,'M'),(1.09,'L'))):
        with at(x,-.36,1.05):
            lathe(rprof([(1e-5,0),(.075,0),(.078,.004),(.078,.012),(.07,.016),(1e-5,.016)],.003),'brass',40,cap=False)
            with node('stack'+kind,'D'):
                if kind=='L':
                    for a in(.4,2.5,4.6):
                        with at(.034*math.cos(a)*1.0,.034*math.sin(a)*1.0,.016,s=.86): mk_cup('L')
                else:
                    n=4 if kind=='S' else 3
                    for j in range(n):
                        with at(0,0,.016+j*(.034 if kind=='S' else .047),rz=j*.35-.5): mk_cup(kind)
    # milk pitcher, kettle, ice bucket
    with at(-.52,.06,1.05):
        with node('milk','D'): pitcher()
    with at(-.27,.1,1.05): 
        with node('kettle','D'): kettle()
        lathe(rprof([(1e-5,0),(.07,0),(.075,.006),(.06,.012),(1e-5,.012)],.002),'iron',28,cap=False)
    with at(.27,.1,1.05): 
        with node('ice','D'): icebucket()
    for k,(x) in enumerate((.45,.59,.73)):
        with at(x,.1,1.05): 
            with node(f'syrup{k}','D'): syrup(k)
    # stencil press (night 4)
    with at(0,.10,1.05): 
        with node('press','D'): press()
    # clutter that sells the scale
    with at(.555,-.37,1.05):
        lathe(rprof([(1e-5,0),(.026,0),(.029,.004),(.031,.07),(.033,.074),(.029,.074),(.026,.006),(1e-5,.005)],.002),'copper',30,cap=False)
        for k in range(6):
            a=k*1.05; tube([(.008*math.cos(a),.008*math.sin(a),.01),(.027*math.cos(a),.027*math.sin(a),.115)],.0016,'steel',6)
            with at(.0285*math.cos(a),.0285*math.sin(a),.124,rz=a): 
                with at(sz=1.5,s=1,sy=1): sphere(.0085,'steel',12,8)
    with at(1.58,-.33,1.05): 
        pot(.062,.085,'copper'); 
        with at(z=.075,s=.30): fern(.45,26,21)
    with at(1.34,-.37,1.05,rz=.12):
        for i in range(3): box(.17-.006*i,.12-.004*i,.012,'rug' if i==1 else 'felt',.005,2,c=(.002*i,0,.006+i*.012))
    # service bell
    with at(0,.44,1.178):
        with node('bell','D'):
            lathe(rprof([(1e-5,0),(.04,0),(.04,.008),(.012,.012),(1e-5,.014)],.002),'wood',28,cap=False); 
            with at(z=.012): lathe([(.036,0),(.034,.012),(.026,.024),(.012,.032),(1e-5,.034)],'brass',32,cap=False,ang=80); 
            with at(z=.045): cyl(.004,.012,'steel',10); 
            with at(z=.056): sphere(.006,'brass',10,6)
    # build mat with three brass rings
    with at(0,-.33,1.05):
        box(.92,.2,.012,'leather',.004,base=True); 
        with at(z=.012): sweep_ring(.9,.18)
        for x in(-.3,0,.3):
            with at(x,0,.012): lathe(rprof([(.05,0),(.05,.004),(.056,.006),(.062,.004),(.062,0)],.001),'brass',44); lathe([(1e-5,.0012),(.05,.0012)][::-1],'felt',30,cap=False)
def sweep_ring(w,h):
    with at(rx=-PI/2): sweep_rect(w,h,[(0,0),(0,.003),(-.004,.003),(-.004,0)],'brass')
def grinder():
    with at(1.30,.03,1.05):
        box(.22,.18,.03,'enamel',.008,base=True); 
        with at(z=.03): lathe(rprof([(.07,0),(.07,.01),(.05,.02),(.05,.07),(.075,.085),(.075,.11),(.03,.13)],.005),'brass',32)
        box(.05,.05,.03,'brass_dark',.006,c=(0,-.085,.065))
        with at(-.135,0,.09):
            with node('spin_grind','D'):
                with at(ry=PI/2): gear(.075,20,.016,'brass',5,b=.0012)
        with at(.1,0,.09):
            with node('crank','D'):
                with along((0,0,0),(1,0,0)): cyl(.009,.035,'steel',12)
                tube([(.03,0,0),(.034,0,.07)],.007,'brass',10)
                with along((.034,0,.07),(1,0,0)): lathe(rprof([(1e-5,0),(.011,0),(.014,.02),(.011,.045),(1e-5,.047)],.004),'ebony',16,cap=False)
def pitcher():
    lathe(rprof([(1e-5,0),(.05,0),(.055,.006),(.056,.04),(.046,.1),(.043,.125),(.047,.14),(.045,.14),(.041,.125),(.044,.1),(.053,.04),(1e-5,.01)],.003),'steel',44,cap=False,ang=50)
    # spout
    add([(.044,-.016,.12),(.044,.016,.12),(.066,0,.146),(.045,-.02,.141),(.045,.02,.141)],[[0,2,3],[1,4,2],[0,1,2]],'steel',ang=80)
    tube(catmull([(-.044,0,.125),(-.085,0,.13),(-.095,0,.08),(-.07,0,.035),(-.054,0,.035)],7),.0055,'brass',10)
    with at(z=.018): torus(.0565,.003,'brass',40,6)
    lathe([(1e-5,.105),(.0435,.105)][::-1],'milk',30,cap=False)
def kettle():
    with at(z=.012):
        lathe(rprof([(1e-5,0),(.06,0),(.075,.012),(.08,.04),(.066,.085),(.04,.108),(.036,.112)],.006),'copper',44,cap=False,ang=50)
        lathe(rprof([(.036,.112),(.038,.118),(.02,.13),(1e-5,.133)],.003),'brass',30,cap=False)
        with at(z=.13): finial(.011,.03,'ebony')
        tube(catmull([(.07,0,.03),(.105,0,.05),(.115,0,.1),(.145,0,.128)],7),[.014,.009,.0065],'copper',14)
        tube(catmull([(-.05,0,.095),(-.055,0,.16),(0,0,.195),(.05,0,.16),(.045,0,.1)],7),.006,'brass',10)
def icebucket():
    lathe(rprof([(1e-5,0),(.05,0),(.052,.006),(.066,.095),(.07,.1),(.07,.105),(.064,.103),(.05,.01),(1e-5,.008)],.002),'steel',44,cap=False,ang=50)
    for z in(.02,.08):
        with at(z=z): torus(.0525+.0135*(z/.095),.0025,'brass',40,6)
    for s in(-1,1): 
        with along((s*.066,0,.08),(s,0,0)): torus(.014,.003,'brass',18,6)
    r=random.Random(3)
    for i in range(16):
        a=r.uniform(0,TAU); q=.045*math.sqrt(r.random())
        with at(q*math.cos(a),q*math.sin(a),.085+r.uniform(0,.025),rz=r.uniform(0,3),rx=r.uniform(-.7,.7),ry=r.uniform(-.7,.7)): box(.024,.024,.022,'icecube',.004,2)
def syrup(k):
    with mode('G'): lathe(rprof([(1e-5,.0),(.036,0),(.04,.006),(.04,.09),(.034,.108),(.016,.122),(.015,.135)],.004),'glass',36,cap=False,ang=50)
    lathe(rprof([(1e-5,.004),(.0355,.004),(.0365,.01),(.0365,.075),(1e-5,.0751)],.003),f'syr{k}',32,cap=False)
    with at(z=.133): lathe(rprof([(.017,0),(.019,.002),(.019,.016),(.008,.02),(.008,.026)],.002),'brass',22)
    with node(f'pump{k}','D',parent=f'syrup{k}'):
        with at(z=.155): 
            cyl(.0045,.04,'steel',10,z=-.005); 
            with at(z=.032): lathe(rprof([(1e-5,0),(.014,0),(.017,.006),(.012,.012),(1e-5,.014)],.002),'brass',20,cap=False); tube(catmull([(0,0,.004),(0,-.03,.007),(0,-.045,-.004)],5),.004,'brass',8)
    with at(0,-.0405,.045): 
        with at(rx=PI/2): prism([(-.02,-.018),(.02,-.018),(.02,.013),(0,.022),(-.02,.013)],.002,'brass',b=.0005,seg=1,center=True)
        disc(0,f'slabel{k}',-.0014,pts=[(-.0175,-.0155),(.0175,-.0155),(.0175,.0115),(0,.019),(-.0175,.0115)])
def press():
    lathe(rprof([(1e-5,0),(.06,0),(.062,.006),(.055,.012),(1e-5,.012)],.002),'enamel',32,cap=False)
    tube(bend([(0,.055,.0),(0,.055,.22),(0,0,.22)],.03),.009,'brass',12)
    lathe(rprof([(1e-5,.17),(.03,.17),(.034,.176),(.034,.186),(.01,.195),(.01,.235),(.018,.24),(1e-5,.25)],.002),'brass',28,cap=False)
    with at(0,0,.215,): 
        with along((.0,0,0),(1,0,0)): torus(.028,.004,'brass',20,6)
    with at(0,-.012,.150):
        with along((0,.004,0),(0,-1,0)): lathe(rprof([(1e-5,0),(.036,0),(.038,.003),(.036,.007),(1e-5,.007)],.0015),'enamel',36,cap=False); torus(.037,.003,'gilt',36,7)
        with at(0,-.0045,0,rx=PI/2): prism([((.027 if i%2==0 else .011)*math.cos(PI/2+i*PI/5),(.027 if i%2==0 else .011)*math.sin(PI/2+i*PI/5)) for i in range(10)],.004,'gilt',b=.0008,seg=1)
def backbar():
    """seen in title + ending"""
    with at(0,Y0,0):
        with at(rz=PI): 
            # facing +y. local -y -> world +y
            holes_wall([(-W,0),(W,0)]+[( W*math.cos(a),HS+1.55*math.sin(a)) for a in np.linspace(0,PI,25)],[],0,'damask','brass')
            box(6.4,.5,.95,'wood',.012,c=(0,-.25,.475)); box(6.5,.56,.05,'marble',.012,c=(0,-.27,.975))
            for i in range(8):
                with at(-2.8+i*.8,-.5,.48): panel(.76,.84)
            # central mirror arch
            M=arch(0,1.05,2.0,2.35,28); add([(u,-.05,z) for u,z in M],[list(range(len(M)))],'mirror')
            tube(np.array([(u,-.06,z) for u,z in M+M[:2]]),1,'wood',prof=[(-.02,-.07),(.12,-.07),(.12,.0),(.06,.05),(-.02,.05)],up=(0,0,-1),caps=False,ang=30)
            # sign
            with at(0,-.16,3.75):
                box(2.9,.07,.55,'enamel',.03,3); sweep_rect(2.9,.55,[(0,.03),(.02,.05),(.04,.05),(.05,.03)],'brass')
                with at(0,-.05,.04,rx=PI/2): text('VERDIGRIS',.40,.04,'signgold',b=.005)
                with at(0,-.045,-.19,rx=PI/2): text('OPEN AT THE THIRTEENTH HOUR',.085,.012,'gilt',b=.001)
                for i in range(23):
                    for z in(-.245,.245): 
                        with at(-1.375+i*.125,-.045,z): sphere(.014,'glow',10,6)
            for s in(-1,1):
                for z in(1.35,1.8,2.25,2.7):
                    with at(s*2.15,-.14,z):
                        box(1.7,.26,.03,'wood',.006); 
                        with at(z=.015): 
                            x=-.78
                            while x<.78:
                                k=rnd.random()
                                with at(x,rnd.uniform(-.03,.03),0): 
                                    if k<.45: bottle(rnd)
                                    elif k<.7: 
                                        for j in range(rnd.randint(2,4)): 
                                            with at(z=j*.047): mk_cup('M')
                                    elif k<.85: canister(rnd)
                                    else: mk_cup('L')
                                x+=rnd.uniform(.12,.17)
                with at(s*1.18,-.07,2.2): box(.09,.14,2.4,'wood',.012); 
                with at(s*3.08,-.07,2.2): box(.09,.14,2.4,'wood',.012)
                with at(s*2.15,-.14,3.42): box(2.0,.3,.1,'wood',.02)
                with at(s*1.18,-.14,2.55): sconce()
def bottle(r):
    h=r.uniform(.2,.3); q=r.uniform(.032,.045); m=r.choice(['botA','botB','botC'])
    lathe(rprof([(1e-5,0),(q,0),(q,h*.55),(q*.35,h*.72),(q*.33,h*.93),(q*.42,h*.94),(q*.42,h),(1e-5,h)],.006),m,18,cap=False,ang=50)
    with at(z=h*.3): lathe([(q+.001,-h*.12),(q+.001,h*.12)],'paper',18,cap=False)
    with at(z=h): cyl(q*.3,.02,'cork',10)
def canister(r):
    q=.05;h=r.uniform(.12,.18); lathe(rprof([(1e-5,0),(q,0),(q,h),(q*1.06,h),(q*1.06,h+.02),(q*.4,h+.035),(1e-5,h+.037)],.003),r.choice(['copper','brass','enamel']),24,cap=False); 
    with at(z=h+.035): finial(.01,.025,'brass')
def cups_library():
    """separate instanced models for gameplay"""
    for k in'SML':
        with at(0,0,0):
            with node('cup'+k,'I'): mk_cup(k)
    with node('saucer','I'): lathe(rprof([(1e-5,.0),(.035,.0),(.038,.002),(.06,.006),(.078,.014),(.079,.0155),(.06,.0095),(.03,.006),(1e-5,.006)],.0015),'china',44,cap=False,ang=50); 
    with node('iceone','I'): box(.02,.02,.018,'icecube',.0035,2)
def build():
    with lod(.6): room()
    with lod(.45): hall()
    with node('near','L'):
        counter()
        with at(-1.27,.0,1.05,rz=.40): ignatius()
        bartop()
    with lod(.35): backbar()
    cups_library()
if __name__=='__main__':
    build(); 
    out=finalize(); print('tris',sum(len(o['P']) for o in out))
    from collections import Counter
    c=Counter(); 
    for o in out: c[(o['node'] if o['mode']!='L' else 'L',)]+=len(o['P'])
    print(c.most_common(40))

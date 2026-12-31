"""Made-up hills as closed contour lines, for Ridgeline's map and top picture."""
import json, math, random
from pathlib import Path
here = Path(__file__).resolve().parent
W, H, S = 800, 500, 10
random.seed(11)
hills = [(610,150,120,1.0),(500,240,95,.62),(690,270,90,.7),(380,120,110,.55),(210,190,120,.66),(120,360,130,.5),(330,400,120,.52),(560,420,110,.45),(740,430,90,.5),(40,90,110,.45),(450,20,90,.3)]
def z(x, y):
    v = sum(h*math.exp(-((x-a)**2+(y-b)**2*1.25)/(2*(r*.75)**2)) for a,b,r,h in hills)
    return v + .035*math.sin(x/31+y/47) + .03*math.sin(y/23-x/59)
nx, ny = W//S+5, H//S+5
G = [[-1 if i in(0,nx-1) or j in(0,ny-1) else z((i-2)*S,(j-2)*S) for i in range(nx)] for j in range(ny)]
def loops(level):
    seg = {}
    def cut(p, q):
        a, b = G[p[1]][p[0]], G[q[1]][q[0]]; t = (level-a)/(b-a)
        return (round(((p[0]+(q[0]-p[0])*t)-2)*S,1), round(((p[1]+(q[1]-p[1])*t)-2)*S,1))
    for j in range(ny-1):
        for i in range(nx-1):
            c = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
            on = [G[y][x] >= level for x,y in c]
            # walk the edges keeping high ground on one side
            starts, ends = [], []
            for k in range(4):
                a, b = k, (k+1)%4
                if on[a] and not on[b]: starts.append(cut(*sorted((c[a],c[b]))))
                if not on[a] and on[b]: ends.append(cut(*sorted((c[a],c[b]))))
            for s, e in zip(starts, ends): seg.setdefault(s, []).append(e)
    out = []
    while seg:
        s = next(iter(seg)); path = [s]; p = s
        while p in seg:
            q = seg[p].pop()
            if not seg[p]: del seg[p]
            if q == s: break
            path.append(q); p = q
        if len(path) > 5: out.append(path[::2] if len(path) > 14 else path)
    return out
def smooth(p):
    n = len(p); m = lambda a,b: ((a[0]+b[0])/2,(a[1]+b[1])/2); f = lambda q: f"{q[0]:.0f} {q[1]:.0f}"
    d = "M"+f(m(p[-1],p[0]))
    for i in range(n): d += "Q"+f(p[i])+" "+f(m(p[i],p[(i+1)%n]))
    return d+"Z"
levels = [.12+.075*i for i in range(13)]
paths = ["".join(smooth(l) for l in loops(v)) for v in levels]
pts = [(60,420),(130,395),(190,330),(235,300),(300,300),(350,265),(395,215),(450,205),(505,225),(550,195),(590,165),(625,150),(668,185),(690,235),(715,300)]
def spline(p, k=14):
    out = []
    for i in range(len(p)-1):
        a,b,c,d = p[max(i-1,0)],p[i],p[i+1],p[min(i+2,len(p)-1)]
        for s in range(k):
            t = s/k
            out.append(tuple(.5*(2*b[n]+(c[n]-a[n])*t+(2*a[n]-5*b[n]+4*c[n]-d[n])*t*t+(3*b[n]-a[n]-3*c[n]+d[n])*t**3) for n in (0,1)))
    return out+[p[-1]]
route = [(round(x,1),round(y,1)) for x,y in spline(pts)]
climb = [round(180+z(x,y)*560) for x,y in route]
json.dump({"paths":paths,"route":route,"climb":climb}, open(here / "terrain.json","w"))
def art(ramp, line, pathc, dot, file, water):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 380" width="800" height="380"><rect width="800" height="380" fill="{water}"/><g transform="translate(-20 -35)">'
    for i, d in enumerate(paths): s += f'<path d="{d}" fill="{ramp[min(i,len(ramp)-1)]}" stroke="{line}" stroke-width="1" fill-rule="evenodd"/>'
    r = route[20:]
    s += f'<path d="M'+"L".join(f"{x:.0f} {y:.0f}" for x,y in r[::4])+f'" fill="none" stroke="{pathc}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
    for x, y in (route[70], route[154]): s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="11" fill="{dot}" stroke="{pathc}" stroke-width="6"/>'
    open(file,"w").write(s+"</g></svg>")
def mix(a,b,n):
    h=lambda c:[int(c[i:i+2],16) for i in(1,3,5)]; a,b=h(a),h(b)
    return ["#"+"".join(f"{round(x+(y-x)*i/(n-1)):02x}" for x,y in zip(a,b)) for i in range(n)]
L=str(here.parents[3] / "examples/ridgeline/.agenttales/look") + "/"
art(mix("#1d4d3e","#d9c98f",13),"#12352b","#ff7a33","#fff8e6",L+"hills.svg","#12352b")
open(L+"boot.svg","w").write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M4 40L18 14L26 27L31 19L44 40Z" fill="#fff8e6"/><path d="M18 14L23 22L18 26L13 23Z" fill="#ff7a33"/></svg>')

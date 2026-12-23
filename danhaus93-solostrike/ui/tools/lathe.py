#!/usr/bin/env python3
"""lathe-work for the Greenback look: rings, bands and medallions of interlaced waves, as SVG"""
import math, os
OUT='/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/note/'; os.makedirs(OUT, exist_ok=True)
INK='#123a2b'; PAPER='#dfe8d4'
def poly(pts, close=True): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ('Z' if close else '')
def smooth(pts, close=True):
    # through the middles of the segments with quadratic curves: a third of the points, and round
    n=len(pts); mid=lambda a,b:((a[0]+b[0])/2,(a[1]+b[1])/2); s=mid(pts[-1],pts[0]) if close else pts[0]; d=f'M{s[0]:.1f} {s[1]:.1f}'
    for i in range(n if close else n-1):
        m=mid(pts[i],pts[(i+1)%n]); d+=f'Q{pts[i][0]:.1f} {pts[i][1]:.1f} {m[0]:.1f} {m[1]:.1f}'
    return d+('Z' if close else '')
def ring(cx, cy, r1, r2, n, k, sx=1, sy=1, twist=0, harm=0, steps=None):
    """k waves with n petals between the radii r1 and r2, each turned a little further"""
    out=[]; steps=steps or max(96, n*8)
    for j in range(k):
        p=2*math.pi*j/k; pts=[]
        for i in range(steps):
            t=2*math.pi*i/steps; w=math.cos(n*t+p)+harm*math.cos(2*n*t+p*2); w/=1+abs(harm); r=(r1+r2)/2+(r2-r1)/2*w
            pts.append((cx+sx*r*math.cos(t+twist), cy+sy*r*math.sin(t+twist)))
        out.append(smooth(pts))
    return ''.join(out)
def scallop(cx, cy, r, d, n, sx=1, sy=1, steps=None):
    steps=steps or n*10; pts=[]
    for i in range(steps):
        t=2*math.pi*i/steps; q=r+d*abs(math.cos(n*t/2))**.7; pts.append((cx+sx*q*math.cos(t), cy+sy*q*math.sin(t)))
    return smooth(pts)
def band(x0, x1, y, h, period, k, vertical=False, steps=16):
    out=[]; n=int(round((x1-x0)/period*steps))
    for j in range(k):
        p=2*math.pi*j/k; pts=[]
        for i in range(n+1):
            u=x0+(x1-x0)*i/n; v=y+h*math.cos(2*math.pi*(u-x0)/period+p); pts.append((v,u) if vertical else (u,v))
        out.append(smooth(pts, False))
    return ''.join(out)
def svg(name, w, h, body, vb=None): open(OUT+name,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb or f"0 0 {w} {h}"}">{body}</svg>'); print(name, os.path.getsize(OUT+name)//1024,'KB')
L=lambda d,w,o=1,c=PAPER: f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-opacity="{o}"/>'
# ── the frame of a card: 9 tiles of 120, drawn at 3 to 1 (a corner shows 40 px wide, the band 13)
C=120; T=360; b=[]
b.append(f'<path fill-rule="evenodd" fill="{INK}" d="M9 9H{T-9}V{T-9}H9ZM51 51V{T-51}H{T-51}V51Z"/>')                                      # the band, dark
b.append(f'<path fill="none" stroke="{INK}" stroke-width="3" d="M2.5 2.5H{T-2.5}V{T-2.5}H2.5Z"/><path fill="none" stroke="{INK}" stroke-width="2.4" d="M57 57H{T-57}V{T-57}H57Z"/>')
for y in (30, T-30): b.append(L(band(C,T-C,y,15.5,40,5),1.5,.95)+L(f'M{C} {y}H{T-C}',1.1,.6))
for x in (30, T-30): b.append(L(band(C,T-C,x,15.5,40,5,True),1.5,.95)+L(f'M{x} {C}V{T-C}',1.1,.6))
for cx in (46, T-46):
    for cy in (46, T-46):
        # band run-in up to the corner's rosette
        sx=1 if cx<T/2 else -1; sy=1 if cy<T/2 else -1
        x0,x1=(C-40,C) if sx>0 else (T-C,T-C+40); y0,y1=(C-40,C) if sy>0 else (T-C,T-C+40); yy=30 if cy<T/2 else T-30; xx=30 if cx<T/2 else T-30
        b.append(L(band(x0,x1,yy,15.5,40,5),1.5,.95)+L(band(y0,y1,xx,15.5,40,5,True),1.5,.95))
        b.append(f'<path d="{scallop(cx,cy,42,4.5,20)}" fill="{INK}"/>')
        b.append(L(ring(cx,cy,24,41,20,4),1.3,.95)+L(ring(cx,cy,12,26,12,4),1.2,.9)+f'<circle cx="{cx}" cy="{cy}" r="9" fill="{PAPER}"/><circle cx="{cx}" cy="{cy}" r="6.4" fill="{INK}"/><circle cx="{cx}" cy="{cy}" r="2.6" fill="{PAPER}"/>')
svg('frame.svg', T, T, ''.join(b))
# ── the medallion behind the hashrate: 600 x 300
W,H=600,300; cx,cy=300,150; b=[]
b.append(f'<path d="{scallop(cx,cy,140,8,48,2.02,.98)}" fill="{INK}"/>')
b.append(L(ring(cx,cy,118,142,48,6,2.02,.98),1.05,.9)+L(ring(cx,cy,92,122,36,8,2.02,.98),.95,.72)+L(ring(cx,cy,58,96,24,10,2.02,.98,harm=.25),.9,.5)+L(ring(cx,cy,18,64,16,10,2.02,.98),.85,.36)+L(ring(cx,cy,4,26,8,8,2.02,.98),.8,.3))
svg('medal.svg', W, H, ''.join(b))
# ── the oval round a portrait: 300 x 360
W,H=300,360; cx,cy=150,180; b=[]
b.append(f'<path fill-rule="evenodd" fill="{INK}" d="{scallop(cx,cy,140,7,40,1,1.2)}{smooth([(cx+112*math.cos(2*math.pi*i/64),cy+136*math.sin(2*math.pi*i/64)) for i in range(64)])}"/>')
b.append(L(ring(cx,cy,117,141,40,6,1,1.205),1.3,.92)+f'<ellipse cx="{cx}" cy="{cy}" rx="108" ry="131.5" fill="none" stroke="{INK}" stroke-width="1.6"/>')
svg('oval.svg', W, H, ''.join(b))
# ── a seal: 400 x 400, for Closest Strike
W=H=400; cx=cy=200; b=[]
b.append(L(ring(cx,cy,176,196,60,4),1.3,.85,INK)+L(ring(cx,cy,120,150,36,6),1.0,.32,INK)+L(ring(cx,cy,60,122,24,8),.9,.2,INK))
svg('seal.svg', W, H, ''.join(b))
W=H=400; cx=cy=200
svg('wash.svg', W, H, L(ring(cx,cy,140,192,36,8),1.0,.20,INK)+L(ring(cx,cy,84,146,28,8),.9,.20,INK)+L(ring(cx,cy,22,90,18,8),.9,.18,INK)+L(ring(cx,cy,2,26,8,6),.8,.17,INK))
# ── the page behind: two great rosettes
W=H=1200; cx=cy=600; G='#7fc7a2'
svg('rosette-a.svg', W, H, L(ring(cx,cy,430,590,30,10),1.5,.55,G)+L(ring(cx,cy,300,445,24,10),1.4,.5,G)+L(ring(cx,cy,170,320,18,10,harm=.3),1.3,.45,G)+L(ring(cx,cy,40,190,12,10),1.2,.4,G))
svg('rosette-b.svg', W, H, L(ring(cx,cy,470,596,45,8),1.4,.5,G)+L(ring(cx,cy,340,490,30,8),1.3,.42,G)+L(ring(cx,cy,190,350,20,8),1.2,.36,G))
# ── a strip of band, for rules between parts: 40 x 12, repeats
svg('rule.svg', 120, 24, L(band(0,120,12,9,40,5),1.3,.75,INK))

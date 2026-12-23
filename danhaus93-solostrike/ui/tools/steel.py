import numpy as np, cv2, os
from PIL import Image
P='/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/vault/'; rng=np.random.default_rng(7)
def save(n,rgb,a=None,q=90):
    o=rgb if a is None else np.dstack([rgb,a]); Image.fromarray((np.clip(o,0,1)*255).round().astype(np.uint8),'RGB' if a is None else 'RGBA').save(P+n,'WEBP',quality=q,alpha_quality=95,method=6); print(n,o.shape[:2],os.path.getsize(P+n)//1024,'KB')
def brushed(h,w,amount=.10,length=90):
    n=rng.normal(0,1,(h,w*2)).astype(np.float32); n=cv2.blur(n,(length,1))[:, w//2:w//2+w]; n/=n.std(); m=rng.normal(0,1,(h,1)).astype(np.float32); return 1+amount*(.7*n+.35*m)
def sm(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
# ── the frame: four strips of brushed steel mitred at the corners, two etched lines, and a brass sunburst on each corner. 360, cut 120, shown 3 to 1
S=360; y,x=np.mgrid[0:S,0:S].astype(np.float32); d=np.minimum.reduce([x,y,S-1-x,S-1-y]); side=np.argmin(np.stack([y,x,S-1-x,S-1-y]),0)      # top, left, right, bottom
hb=brushed(S,S,.085,70); vb=brushed(S,S,.085,70).T; br=np.where((side==0)|(side==3),hb,vb); lum=np.choose(side,[.56,.46,.38,.33]).astype(np.float32)*br
B=42
prof=np.interp(d,[0,2,4,9,14,30,35,40,42],[.15,.25,1.55,1.18,1.0,.96,.80,.40,.12]); lum=lum*prof
for q in (15,21): lum=lum*(1-.62*np.exp(-((d-q)/.8)**2))+.16*np.exp(-((d-q-1.7)/.8)**2)
col=lum[...,None]*np.array([.93,1.0,.955],np.float32); a=(d<B).astype(np.float32)
sh=np.clip(1-(d-B)/14,0,1)*(d>=B); a=np.maximum(a,.62*sh**1.6); col=np.where((d>=B)[...,None],0,col)                                      # its shadow on the plate
for cx,fx in ((0,1),(S-1,-1)):
    for cy,fy in ((0,1),(S-1,-1)):
        u=(x-cx)*fx-5; v=(y-cy)*fy-5; r=np.hypot(u,v); t=np.degrees(np.arctan2(v,u)); m=(u>=0)&(v>=0)
        R=np.full((S,S),84,np.float32); inside=sm(R-r,0,1.4)*m
        ray=.5+.5*np.cos(np.radians(t*24)); step=np.interp(r,[0,24,25,27,50,51,53,74,75,77,90],[1.18,1.0,.35,1.25,.98,.35,1.2,.95,.35,1.2,.85])
        l=(.50+.18*ray*(r>27))*step*(1.12-.30*sm(u*fx+v*fy,-60,90))*(1+.05*rng.normal(0,1,(S,S))); g=np.stack([l*1.20,l*.97,l*.52],-1)
        shade=sm(r-R,0,9); near=m&(r>=R-1)&(r<R+9); col=np.where(near[...,None],col*(.35+.65*shade)[...,None],col); a=np.where(near,np.maximum(a,.7*(1-shade)),a)
        col=col*(1-inside[...,None])+g*inside[...,None]; a=np.maximum(a,inside)
        rim=np.exp(-((r-R+1.6)/1.1)**2)*m; col+= (rim*.28)[...,None]*np.array([1,.86,.5])
save('frame.webp',col,a,92)
# ── the plate inside it: dark gunmetal, brushed; and the lighter steel of the counter's housing
h=brushed(300,400,.20,160); base=np.array([.098,.128,.115]); save('plate.webp',np.clip(h[...,None]*base,0,1),q=80)
h=brushed(200,500,.085,170); g=np.interp(np.arange(200),[0,60,130,199],[.66,.56,.48,.40])[:,None]; save('steel.webp',np.clip((h*g)[...,None]*np.array([.93,1,.955]),0,1),q=86)
h=brushed(60,300,.07,120); g=np.interp(np.arange(60),[0,14,34,59],[.92,.80,.66,.52])[:,None]; save('brass.webp',np.clip((h*g)[...,None]*np.array([1.0,.80,.42]),0,1),q=88)

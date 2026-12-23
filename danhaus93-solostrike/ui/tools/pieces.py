import sys; sys.path.insert(0,'/home/claude/scan/pieces')
import numpy as np, cv2, os
from key import key
U='/mnt/user-data/uploads/'; P='/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/'
from PIL import Image
def save(path, rgb, a, w=None, q=88):
    im=Image.fromarray((np.clip(np.dstack([rgb,a]),0,1)*255).round().astype(np.uint8),'RGBA')
    if w and im.width>w: im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(path,'WEBP',quality=q,alpha_quality=95,method=6); print(os.path.basename(path),im.size,os.path.getsize(path)//1024,'KB')
g=[(288,0,576,288),(462,376,502,476),(740,428,804,524),(676,612,772,700),(1096,650,1152,740)]
f,a,s=key(U+'aea81e60-image.jpg',gold=g); H,W=a.shape; cw,ch=W//4,H//3
for i,n in enumerate('dial hand timelock box drawer lamp bell bills trolley truck keys counter'.split()):
    r,c=divmod(i,4); F=f[r*ch:(r+1)*ch,c*cw:(c+1)*cw]; A=a[r*ch:(r+1)*ch,c*cw:(c+1)*cw].copy()
    m=(A>.2).astype(np.uint8); k,lab,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); keep=np.zeros_like(m)
    for j in range(1,k):
        if st[j,4]>60: keep[lab==j]=1
    A*=cv2.dilate(keep,np.ones((5,5),np.uint8)); ys,xs=np.where(A>.04); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    F=F[y0:y1,x0:x1]; A=A[y0:y1,x0:x1]
    if n=='hand':                                   # brass all through: its lines are too thin to have kept their own colour
        y=F@np.array([.299,.587,.114]); ramp=np.stack([np.interp(y,[0,.25,.62,1],v) for v in ([.10,.42,.86,1.],[.05,.27,.64,.95],[.02,.08,.29,.74])],-1); F=ramp
    save(P+f'vault/{n}.webp',F,A)
hall=Image.open(U+'97e16c70-image.jpg').convert('RGB'); hall.save(P+'vault/hall.webp','WEBP',quality=86,method=6); print('hall',hall.size,os.path.getsize(P+'vault/hall.webp')//1024,'KB')
G=cv2.cvtColor(cv2.imread(U+'371e0220-image.jpg'),cv2.COLOR_BGR2GRAY).astype(np.float32)/255
G=cv2.resize(G,None,fx=3,fy=3,interpolation=cv2.INTER_CUBIC); G=np.clip(G+.9*(G-cv2.GaussianBlur(G,(0,0),1.6)),0,1); H,W=G.shape; cw,ch=W//4,H//3
ink=np.array([18,58,43])/255; paper=np.array([226,235,216])/255
for i,n in enumerate('miner mine globe bank door rack anvil wreath picks glass scale chain'.split()):
    r,c=divmod(i,4); A=np.clip((.965-G[r*ch:(r+1)*ch,c*cw:(c+1)*cw])/(.965-.30),0,1); A[A<.05]=0
    # what the lines enclose is paper: the ground's pattern must not show through a face
    big={'wreath':600,'chain':16000,'picks':9000,'scale':2500,'anvil':3000,'globe':10**9,'miner':10**9}.get(n,10**9)
    m=(cv2.GaussianBlur(A,(0,0),2)>.10).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15) if n!='wreath' else (7,7)))
    k,lab,st,_=cv2.connectedComponentsWithStats(1-m,connectivity=4); hole=np.zeros_like(m)
    for j in range(1,k):
        x,y,w,h,ar=st[j]
        if x>0 and y>0 and x+w<m.shape[1] and y+h<m.shape[0] and ar<big: hole[lab==j]=1
    body=cv2.erode(((m|hole)>0).astype(np.uint8),np.ones((5,5),np.uint8)); body=cv2.GaussianBlur(body.astype(np.float32),(0,0),1.5)
    if n in('miner','mine'): hh=body.shape[0]; ys=np.where(A.sum(1)>0)[0].max(); body*=np.clip((ys-np.arange(hh))/60,0,1)[:,None]     # they fade out at their foot
    al=np.maximum(A,body*.97); rgb=(ink*A[...,None]+paper*(al-A)[...,None])/np.maximum(al,1e-3)[...,None]
    ys,xs=np.where(cv2.blur(A,(9,9))>.05); y0,y1,x0,x1=max(ys.min()-4,0),ys.max()+5,max(xs.min()-4,0),xs.max()+5
    save(P+f'note/{n}.webp',rgb[y0:y1,x0:x1],al[y0:y1,x0:x1],w=520,q=84)

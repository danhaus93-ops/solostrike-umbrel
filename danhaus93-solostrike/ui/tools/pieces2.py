#!/usr/bin/env python3
"""Cuts Gavin's second pair of sheets (Dec 23, 14:57) for Greenback and The Vault: Pulse's pieces and The Hunt's."""
import sys; sys.path.insert(0,'/home/claude/scan/pieces')
import numpy as np, cv2, os
from key import key
from PIL import Image
U='/mnt/user-data/uploads/'; P='/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/'
def save(path, rgb, a, w=None, h=None, q=88):
    im=Image.fromarray((np.clip(np.dstack([rgb,a]),0,1)*255).round().astype(np.uint8),'RGBA')
    k=min((w or 1e9)/im.width,(h or 1e9)/im.height,1)
    if k<1: im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    im.save(path,'WEBP',quality=q,alpha_quality=95,method=6); print(os.path.relpath(path,P),im.size,os.path.getsize(path)//1024,'KB')
def trim(f,a,t=.04): ys,xs=np.where(a>t); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; return f[y0:y1,x0:x1],a[y0:y1,x0:x1]
def square(f,a,pad=.03):
    h,w=a.shape; s=int(max(h,w)*(1+2*pad)); F=np.zeros((s,s,3),np.float32); A=np.zeros((s,s),np.float32); y,x=(s-h)//2,(s-w)//2; F[y:y+h,x:x+w]=f; A[y:y+h,x:x+w]=a; return F,A
# ── The Vault: on magenta
f,a,s=key(U+'5eb4e2e2-image.jpg'); H,W=a.shape; c=W//3
def cell(i):
    r,k=divmod(i,3); F=f[r*c:(r+1)*c,k*c:(k+1)*c]; A=a[r*c:(r+1)*c,k*c:(k+1)*c].copy(); m=(A>.2).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); keep=np.zeros_like(m)
    for j in range(1,n):
        if st[j,4]>80: keep[lab==j]=1
    return F,A*cv2.dilate(keep,np.ones((5,5),np.uint8))
F,A=cell(4)                                    # the capsule lies at a slant: straight for the tube
M=cv2.getRotationMatrix2D((c/2,c/2),-14.5,1); pm=cv2.warpAffine(np.dstack([F*A[...,None],A]).astype(np.float32),M,(c,c),flags=cv2.INTER_CUBIC); A=np.clip(pm[...,3],0,1); F=np.clip(pm[...,:3]/np.maximum(A,.02)[...,None],0,1); F,A=trim(F,A); save(P+'vault/capsule.webp',F,A,w=300)
for i,n in ((6,'strong1'),(7,'strong2'),(8,'strong3')): F,A=square(*trim(*cell(i))); save(P+f'vault/{n}.webp',F,A,w=300)
# ── Greenback: ink on white
G=cv2.cvtColor(cv2.imread(U+'b8be8cfc-image.jpg'),cv2.COLOR_BGR2GRAY).astype(np.float32)/255
K=4; G=cv2.resize(G,None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC); G=np.clip(G+1.0*(G-cv2.GaussianBlur(G,(0,0),2.0)),0,1); H,W=G.shape; c=W//3
ink=np.array([18,58,43])/255; paper=np.array([233,241,224])/255
for i,(n,w,h) in [(0,('tower',620,None)),(1,('tower2',480,None)),(2,('lantern',None,320)),(4,('balloon',None,640)),(5,('pick',None,520)),(6,('rock1',360,None)),(7,('rock2',360,None)),(8,('rock3',360,None))]:
    r,k=divmod(i,3); g=G[r*c:(r+1)*c,k*c:(k+1)*c]; A=np.clip((.955-g)/(.955-.34),0,1); A[A<.06]=0
    m=(cv2.GaussianBlur(A,(0,0),2.4)>.10).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(19,19) if n not in('lantern','tower','tower2') else (9,9)))
    q,lab,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); big=1+np.argmax(st[1:,4]); keep=np.zeros_like(m)
    for j in range(1,q):
        if st[j,4]>1200: keep[lab==j]=1
    m=keep; A*=cv2.dilate(m,np.ones((7,7),np.uint8))
    # what the lines enclose is paper; the gaps in the lantern's wire and between the balloon's ropes stay open
    q,lab,st,_=cv2.connectedComponentsWithStats(1-m,connectivity=4); hole=np.zeros_like(m); most={'lantern':9000,'balloon':2600,'tower':1500,'tower2':1500}.get(n,10**9)
    for j in range(1,q):
        x,y,ww,hh,ar=st[j]
        if x>0 and y>0 and x+ww<m.shape[1] and y+hh<m.shape[0] and (ar<most or (n=='balloon' and y+hh<np.where(m.any(1))[0][0]+.60*np.ptp(np.where(m.any(1))[0]))): hole[lab==j]=1
    body=cv2.erode(((m|hole)>0).astype(np.uint8),np.ones((7,7),np.uint8)); body=cv2.GaussianBlur(body.astype(np.float32),(0,0),1.8)
    al=np.maximum(A,body*.98); rgb=(ink*A[...,None]+paper*(al-A)[...,None])/np.maximum(al,1e-3)[...,None]; rgb,al=trim(rgb,al)
    if n.startswith('rock'): rgb,al=square(rgb,al)
    save(P+f'note/{n}.webp',rgb,al,w=w,h=h,q=84)

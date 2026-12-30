import numpy as np,sys
from PIL import Image
from scipy import ndimage as nd
im=Image.open('/mnt/user-data/uploads/75936a17-image.jpg').convert('RGB');print(im.size)
a=np.asarray(im).astype(np.float32);H,W,_=a.shape
r,g,b=a[...,0],a[...,1],a[...,2]
ex=g-np.maximum(r,b)
# alpha from how much pure green is mixed in; colour is un-mixed
al=np.clip(1-(ex-28)/(215-28),0,1)
al[ex<28]=1
bg=np.array([0,255,0],np.float32)
col=a.copy();m=(al>0.02)&(al<1)
col[m]=(a[m]-(1-al[m])[:,None]*bg)/al[m][:,None]
col=np.clip(col,0,255)
lim=np.maximum(col[...,0],col[...,2])+6
col[...,1]=np.where(m|(ex>10),np.minimum(col[...,1],lim),col[...,1])
names=['bear','lamp','pillow','heart','vanity','dresser','rug','pouf','bed','wardrobe','wall','floor']
size={'bear':(30,None),'lamp':(None,54),'pillow':(32,None),'heart':(28,None),'vanity':(58,None),'dresser':(56,None),'rug':(94,None),'pouf':(36,None),'bed':(98,None),'wardrobe':(56,None)}
import os;os.makedirs('/tmp/art',exist_ok=True)
for i,n in enumerate(names):
    y0,y1=H*(i//4)//3,H*(i//4+1)//3;x0,x1=W*(i%4)//4,W*(i%4+1)//4
    A=al[y0:y1,x0:x1].copy();C=col[y0:y1,x0:x1]
    A[A<.12]=0
    l,k=nd.label(A>.3)
    if k: 
        s=nd.sum(A>0,l,range(1,k+1));keep=np.isin(l,[j+1 for j in range(k) if s[j]>60]);keep=nd.binary_dilation(keep,iterations=6);A[~keep]=0
    ys,xs=np.where(A>.3);print(n,xs.min()+x0,ys.min()+y0,xs.max()-xs.min()+1,ys.max()-ys.min()+1)
    if n in('wall','floor'):
        c=C[ys.min()+4:ys.max()-3,xs.min()+4:xs.max()-3]
        o=Image.fromarray(c.astype(np.uint8));o.save(f'/tmp/art/{n}_raw.png');continue
    s=slice(ys.min(),ys.max()+1),slice(xs.min(),xs.max()+1)
    P=np.dstack([C[s]*A[s][...,None],A[s]*255]).astype(np.float32)
    w,h=P.shape[1],P.shape[0];tw,th=size[n];tw=tw and tw*2;th=th and th*2;tw=tw or round(w*th/h);th=th or round(h*tw/w)
    import cv2
    Q=cv2.resize(P,(tw,th),interpolation=cv2.INTER_AREA)
    aa=Q[...,3:]/255;rgb=np.where(aa>0.01,Q[...,:3]/np.maximum(aa,.01),0)
    A2=Q[...,3];A2=np.where(A2<70,0,np.where(A2>150,255,A2))
    Image.fromarray(np.dstack([np.clip(rgb,0,255),A2]).astype(np.uint8),'RGBA').save(f'/tmp/art/{n}.png')
S=Image.new('RGBA',(900,420),(238,222,205,255));x=8
for n in names[:10]:
    o=Image.open(f'/tmp/art/{n}.png');print(n,o.size);pass
    y=8 if x+o.width<892 else 0
    if x+o.width>=892:x=8;row=260
    S.alpha_composite(o,(x,8 if 'row' not in globals() else 270 if o.height<140 else 420-o.height));x+=o.width+10
S.save('/tmp/art/sheet.png')

# Cuts the Gemini sheets into game art. Run: python3 art/themes.py  -> art/out/*.webp, art/pieces.json
import numpy as np,cv2,json,os
from PIL import Image
from scipy import ndimage as nd
U='/mnt/user-data/uploads/'
F,W,R='floor','wall','rug'
T={ # key,name,tiles w,h,kind,drawn width
'u2':('2ab596f0','Cottage Garden','m',4,3,[('vase','Flower Vase',1,1,F,30),('lavender','Lavender',1,1,F,29),('basket','Fruit Basket',1,1,F,31),('wreath','Flower Wreath',1,1,W,31),('tea','Tea Table',2,1,F,56),('chair','Wicker Chair',1,1,F,37),('rug','Daisy Rug',2,2,R,62),('plants','Plant Shelf',2,1,F,50),('fire','Fireplace',3,1,F,84),('swing','Garden Swing',3,1,F,92)]),
'u3':('8c5e54c8','Thai Journey','m',4,3,[('elephant','Wooden Elephant',1,1,F,37),('umbrella','Paper Umbrella',1,1,F,40),('suitcase','Suitcase',1,1,F,31),('map','Old Map',2,1,W,48),('table','Low Table',2,1,F,58),('cushion','Thai Cushion',1,1,F,38),('mat','Woven Mat',3,2,R,90),('cabinet','Souvenir Cabinet',2,1,F,52),('daybed','Bamboo Daybed',3,1,F,90),('stall','Floating Market',3,1,F,94)]),
'u4':('335ccc32','Dream Office','m',4,3,[('laptop','Laptop',1,1,F,31),('trophy','Trophy',1,1,F,27),('mug','Coffee Mug',1,1,F,24),('clock','Wall Clock',1,1,W,28),('chair','Office Chair',1,1,F,35),('files','Filing Cabinet',1,1,F,31),('rug','Pattern Rug',3,2,R,94),('shelf','Tall Bookshelf',2,1,F,54),('desk','Office Desk',3,1,F,92),('sofa','Sofa',3,1,F,88)]),
'u5':('35a3c3d6','Maker Workshop','m',4,3,[('toolbox','Toolbox',1,1,F,32),('robot','Tiny Robot',1,1,F,33),('paint','Paint Can',1,1,F,27),('tools','Tool Board',2,1,W,54),('stool','Stool',1,1,F,30),('barrel','Barrel',1,1,F,32),('rug','Leather Rug',2,2,R,64),('shelf','Parts Shelf',2,1,F,58),('bench','Workbench',3,1,F,92),('steam','Steam Engine',2,1,F,66)]),
'u6':('1aa87a5e','Forest Hideout','m',4,3,[('mushroom','Glow Mushroom',1,1,F,32),('books','Mossy Books',1,1,F,32),('jar','Firefly Jar',1,1,F,25),('vine','Leafy Vine',2,1,W,56),('chair','Stump Chair',1,1,F,39),('table','Stump Table',2,1,F,60),('rug','Leaf Rug',2,2,R,62),('pond','Mini Pond',2,1,F,62),('bed','Leaf Bed',3,2,F,98),('tree','Indoor Tree',2,1,F,70)]),
'u7':('dcb84de6','Creative Studio','m',4,3,[('guitar','Guitar',1,1,F,23),('camera','Camera',1,1,F,26),('paints','Paint Box',1,1,F,32),('art','Painting',2,1,W,50),('easel','Easel',1,1,F,34),('speaker','Speaker',1,1,F,31),('rug','Vinyl Rug',2,2,R,62),('records','Record Shelf',2,1,F,48),('piano','Piano',3,1,F,78),('drums','Drum Kit',3,1,F,92)]),
'u8':('63dd0fc3','Cozy Cafe','m',4,3,[('cake','Strawberry Cake',1,1,F,31),('boba','Bubble Tea',1,1,F,20),('succulent','Succulent',1,1,F,25),('menu','Menu Board',2,1,W,48),('table','Cafe Table',2,1,F,52),('chair','Cafe Chair',1,1,F,31),('rug','Check Rug',2,2,R,66),('pastry','Pastry Case',2,1,F,60),('counter','Coffee Counter',3,1,F,88),('sofa','Corner Sofa',3,2,F,94)]),
'star':('2753eb7f','Starlight Palace','g',3,2,[('throne','Star Throne',2,1,F,48),('telescope','Telescope',2,1,F,54),('lamp','Star Chandelier',2,1,W,36),('rug','Galaxy Rug',3,3,R,92)]),
}
def key(a,bg):
    r,g,b=a[...,0],a[...,1],a[...,2]
    ex=np.minimum(r,b)-g if bg=='m' else g-np.maximum(r,b)
    lab,_=nd.label(ex>95); seeds=np.unique(lab[ex>185]); B=np.isin(lab,seeds[seeds>0])      # background, grown through glow and steam
    near=cv2.dilate(B.astype(np.uint8),np.ones((9,9),np.uint8))>0
    al=np.where(B,0,1).astype(np.float32); m=near&~B
    al[m]=np.clip(1-(ex[m]-40)/190,0,1)
    BG=np.array([255,0,255] if bg=='m' else [0,255,0],np.float32); c=a.copy()
    c[m]=np.clip((a[m]-(1-al[m])[:,None]*BG)/np.maximum(al[m],.05)[:,None],0,255)
    if bg=='m':
        d=np.maximum(0,np.minimum(c[...,0],c[...,2])-c[...,1]-28)*m; c[...,0]-=d; c[...,2]-=d
    else: c[...,1]=np.where(m,np.minimum(c[...,1],np.maximum(c[...,0],c[...,2])+4),c[...,1])
    return al,np.clip(c,0,255)
def main():
    out=os.path.join(os.path.dirname(__file__),'out');os.makedirs(out,exist_ok=True);P={}
    for t,(f,title,bg,nc,nr,items) in T.items():
        a=np.asarray(Image.open(U+f+'-image.jpg').convert('RGB')).astype(np.float32).copy();H,Wd,_=a.shape
        if t=='u3':   # the cabinet's right door showed Buddha-like figures among souvenirs: use the vases from the left door instead
            k=Wd/2212; s=lambda v:round(v*k)
            for y0,y1 in((733,790),(820,872)):a[s(y0):s(y1),s(1952):s(1952)+s(96)]=a[s(y0):s(y1),s(1822):s(1822)+s(96)]
        al,c=key(a,bg)
        for i,it in enumerate(items+[('wall',),('floor',)]):
            y0,y1=H*(i//nc)//nr,H*(i//nc+1)//nr;x0,x1=Wd*(i%nc)//nc,Wd*(i%nc+1)//nc
            A=al[y0:y1,x0:x1].copy();C=c[y0:y1,x0:x1]
            l,n=nd.label(A>.4);sz=nd.sum(A>.4,l,range(1,n+1))
            keep=nd.binary_dilation(np.isin(l,[j+1 for j in range(n) if sz[j]>40]),iterations=3);A[~keep]=0
            ys,xs=np.where(A>.5);q=slice(ys.min(),ys.max()+1),slice(xs.min(),xs.max()+1);C=C[q];A=A[q]
            if len(it)==1:
                Image.fromarray(C[5:-5,5:-5].astype(np.uint8)).resize((192,192),Image.BOX).save(f'{out}/{t}_{it[0]}.webp',quality=82,method=6);continue
            k,n,w,h,kind,dw=it;dh=round(dw*A.shape[0]/A.shape[1])
            Q=cv2.resize(np.dstack([C*A[...,None],A*255]),(dw*2,dh*2),interpolation=cv2.INTER_AREA)
            aa=Q[...,3:]/255;rgb=np.clip(Q[...,:3]/np.maximum(aa,.02),0,255);al2=Q[...,3];al2=np.where(al2<80,0,np.where(al2>150,255,al2))
            Image.fromarray(np.dstack([rgb,al2]).astype(np.uint8),'RGBA').save(f'{out}/{t}_{k}.webp',quality=86,method=6,alpha_quality=100)
            price=0 if t=='star' else 20 if i<4 else 40 if i<8 else 70
            P[f'{t}_{k}']=dict(n=n,t=t,w=w,h=h,k=kind,p=price,dw=dw,dh=dh)
    json.dump(P,open(os.path.join(out,'../pieces.json'),'w'));return P
if __name__=='__main__':
    P=main()
    S=Image.new('RGBA',(1500,1330),(238,222,205,255));y=0
    for t in T:
        x=6;hm=0
        for k in P:
            if k.startswith(t+'_'):
                o=Image.open(f'art/out/{k}.webp').convert('RGBA');o=o.resize((int(o.width*.82),int(o.height*.82)));S.alpha_composite(o,(x,y+160-o.height));x+=o.width+8
        for n in('wall','floor'):
            o=Image.open(f'art/out/{t}_{n}.webp').convert('RGBA').resize((130,130));S.alpha_composite(o,(min(x,1365),y+30));x+=136
        y+=165
    S.save('/tmp/all.png');print(len(P),sum(os.path.getsize('art/out/'+f) for f in os.listdir('art/out'))//1024,'KB')

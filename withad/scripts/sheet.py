import sys,glob
from PIL import Image
d,o,cols,W=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);fs=sorted(glob.glob(d))
ims=[Image.open(f).convert('RGB') for f in fs];ims=[i.resize((W,int(W*i.height/i.width))) for i in ims];h=max(i.height for i in ims)
s=Image.new('RGB',(W*cols,h*((len(ims)+cols-1)//cols)),'#888')
for i,m in enumerate(ims): s.paste(m,((i%cols)*W,(i//cols)*h))
s.save(o,quality=86);print([f.split('/')[-1] for f in fs])

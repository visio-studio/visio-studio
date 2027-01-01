# Tabella colore del tour di Mario: lo stesso filtro AgX (contrasto medio alto) dei render, da usare nel browser.
# uso: blender -b --factory-startup --python lut-agx.py -- uscita.png      (32×32×32, entrata log2(c+2^-10) da -10 a 6)
import sys,bpy,numpy as np
N=32;sc=bpy.context.scene;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=0
v=2.0**(np.arange(N)/(N-1)*16-10)-2.0**-10;px=np.ones((N,N*N,4),np.float32)
for b in range(N):
    for g in range(N):px[N-1-g,b*N:(b+1)*N,0]=v;px[N-1-g,b*N:(b+1)*N,1]=v[g];px[N-1-g,b*N:(b+1)*N,2]=v[b]
im=bpy.data.images.new('lut',N*N,N,float_buffer=True,is_data=False);im.colorspace_settings.name='Linear Rec.709';im.pixels.foreach_set(px.ravel());im.update()
s=sc.render.image_settings;s.file_format='PNG';s.color_mode='RGB';s.color_depth='8';im.save_render(sys.argv[-1],scene=sc)

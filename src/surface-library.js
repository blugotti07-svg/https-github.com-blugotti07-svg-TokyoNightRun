/**
 * Lightweight procedural PBR surface library for Tokyo Night Run.
 * All maps are generated locally, tileable, deterministic and resolution-bounded.
 */
export function createSurfaceTextureLibrary(THREE,{anisotropy=8,mobile=false}={}){
 const size=mobile?512:1024;
 const makeRng=(seed)=>{let n=seed>>>0;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296}};
 const texture=(canvas,color=true,repeat=1)=>{const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=Math.max(1,anisotropy);t.repeat.set(repeat,repeat);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;return t};
 function colorAtlas(kind,seed){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),rand=makeRng(seed);
  const bases={concrete:'#666b72',brick:'#342c2c',metal:'#59636e',rubber:'#171a1f',asphalt:'#343a43'};
  x.fillStyle=bases[kind]||'#555b64';x.fillRect(0,0,size,size);
  if(kind==='brick'){
   const rows=12,cols=8,bw=size/cols,bh=size/rows;
   for(let r=0;r<rows;r++)for(let col=0;col<cols;col++){
    const xx=col*bw+(r%2)*bw*.5,yy=r*bh,w=bw-3,h=bh-3;
    const v=rand();x.fillStyle=v>.72?'#62504a':v>.38?'#493a38':'#302a2c';x.fillRect(xx,yy,w,h);
    x.fillStyle='rgba(220,190,165,.10)';x.fillRect(xx+3,yy+3,w-8,2);
    x.fillStyle='rgba(0,0,0,.22)';x.fillRect(xx,yy+h-4,w,4);
   }
  }else if(kind==='metal'){
   for(let i=0;i<size*5;i++){const y=rand()*size;x.fillStyle=rand()>.5?'rgba(225,237,248,.07)':'rgba(0,0,0,.08)';x.fillRect(0,y,size,.4+rand()*1.1)}
   for(let i=0;i<150;i++){const xx=rand()*size,yy=rand()*size;x.fillStyle='rgba(215,230,245,.10)';x.fillRect(xx,yy,1+rand()*3,1+rand()*3)}
  }else{
   const count=kind==='concrete'?size*34:kind==='rubber'?size*26:size*20;
   for(let i=0;i<count;i++){const v=rand(),a=.04+rand()*.17;x.fillStyle=kind==='concrete'?(v>.5?'rgba(225,230,235,'+a+')':'rgba(12,17,23,'+a+')'):(v>.5?'rgba(220,230,240,'+a+')':'rgba(0,0,0,'+a+')');const r=.35+rand()*(kind==='concrete'?2.4:1.5);x.fillRect(rand()*size,rand()*size,r,r)}
   if(kind==='concrete'){for(let y=0;y<size;y+=size/4){x.fillStyle='rgba(5,10,16,.18)';x.fillRect(0,y,size,2)}for(let i=0;i<20;i++){const xx=rand()*size,yy=rand()*size;x.strokeStyle='rgba(18,23,29,.24)';x.lineWidth=1;x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+(rand()-.5)*42,yy+12+rand()*48);x.stroke()}}
   if(kind==='asphalt'){
    // Aggregate glints, old tar repairs and rubber deposits create scale variation
    // beyond a uniform noise tile. Keep every patch away from tile borders.
    for(let i=0;i<size*1.8;i++){
     const xx=rand()*size,yy=rand()*size,v=rand();
     x.fillStyle=v>.55?'rgba(170,177,181,.13)':'rgba(8,12,17,.17)';
     const r=.35+rand()*1.15;x.fillRect(xx,yy,r,r);
    }
    for(let i=0;i<22;i++){
     const xx=24+rand()*(size-48),yy=24+rand()*(size-48),w=18+rand()*76,h=10+rand()*42;
     x.fillStyle=rand()>.5?'rgba(12,17,23,.23)':'rgba(116,121,124,.10)';
     x.beginPath();x.moveTo(xx-w*.5,yy-h*.25);x.lineTo(xx-w*.34,yy-h*.5);
     x.lineTo(xx+w*.36,yy-h*.42);x.lineTo(xx+w*.5,yy+h*.12);
     x.lineTo(xx+w*.24,yy+h*.5);x.lineTo(xx-w*.4,yy+h*.38);x.closePath();x.fill();
    }
    // Long, low-contrast tire polishing and intermittent rubber streaks.
    for(let i=0;i<34;i++){
     const xx=rand()*size,yy=rand()*size,len=16+rand()*92;
     x.strokeStyle=rand()>.42?'rgba(4,8,13,.19)':'rgba(150,158,164,.08)';
     x.lineWidth=.5+rand()*2.2;x.beginPath();x.moveTo(xx,yy);
     x.bezierCurveTo(xx+len*.28,yy-2,xx+len*.68,yy+2,xx+len,yy+(rand()-.5)*5);x.stroke();
    }
    for(let i=0;i<18;i++){const xx=rand()*size,yy=rand()*size;x.strokeStyle='rgba(7,10,14,.35)';x.lineWidth=.7+rand()*1.4;x.beginPath();x.moveTo(xx,yy);for(let j=0;j<5;j++){x.lineTo(xx+(rand()-.5)*18,yy+j*8)}x.stroke()}
   }
  }
  return c;
 }
 function heightAtlas(seed,kind){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),rand=makeRng(seed);
  x.fillStyle='rgb(128,128,128)';x.fillRect(0,0,size,size);
  const density=kind==='asphalt'?size*32:size*18;
  for(let i=0;i<density;i++){const v=kind==='asphalt'?75+rand()*105:95+rand()*70;x.fillStyle='rgba('+v+','+v+','+v+','+(.18+rand()*.42)+')';const r=.5+rand()*(kind==='asphalt'?2:3);x.fillRect(rand()*size,rand()*size,r,r)}
  if(kind==='concrete'){for(let y=0;y<size;y+=size/4){x.fillStyle='rgba(55,55,55,.5)';x.fillRect(0,y,size,2)}}
  if(kind==='brick'){
   const rows=12,cols=8,bw=size/cols,bh=size/rows;
   x.fillStyle='rgba(34,29,29,.82)';
   for(let row=0;row<=rows;row++)x.fillRect(0,row*bh-1,size,3);
   for(let row=0;row<rows;row++)for(let col=0;col<=cols;col++)x.fillRect((col+(row%2)*.5)*bw-1,row*bh,3,bh);
  }
  return c;
 }
 function brickRoughnessAtlas(){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),rand=makeRng(908);
  // Mortar is chalky and highly rough; fired brick faces are slightly less rough.
  x.fillStyle='rgb(244,244,244)';x.fillRect(0,0,size,size);
  const rows=12,cols=8,bw=size/cols,bh=size/rows;
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const xx=col*bw+(row%2)*bw*.5,yy=row*bh,w=bw-3,h=bh-3;
   const base=202+Math.floor(rand()*24);
   x.fillStyle='rgb('+base+','+base+','+base+')';x.fillRect(xx,yy,w,h);
   // Fine porous variation remains subtle so mipmaps do not shimmer at distance.
   for(let n=0;n<18;n++){
    const v=base+(rand()>.5?12:-12),a=.12+rand()*.16;
    x.fillStyle='rgba('+v+','+v+','+v+','+a+')';
    x.fillRect(xx+rand()*w,yy+rand()*h,.5+rand()*1.4,.5+rand()*1.4);
   }
  }
  return c;
 }
 function brushedMetalRoughnessAtlas(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),rand=makeRng(918);
  // Brushed stainless and painted aluminum have directional micro-scratches:
  // the roughness map varies along the grain instead of using a flat scalar.
  ctx.fillStyle='rgb(104,104,104)';ctx.fillRect(0,0,size,size);
  for(let i=0;i<size*2.2;i++){
   const y=rand()*size,x=rand()*size,length=8+rand()*size*.22;
   const value=Math.round(78+rand()*82);
   ctx.strokeStyle='rgba('+value+','+value+','+value+','+(.12+rand()*.28)+')';
   ctx.lineWidth=.35+rand()*.9;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(Math.min(size,x+length),y+(rand()-.5)*.8);ctx.stroke();
  }
  for(let i=0;i<size*1.2;i++){
   const x=rand()*size,y=rand()*size,v=Math.round(92+rand()*65);
   ctx.fillStyle='rgba('+v+','+v+','+v+','+(.08+rand()*.18)+')';
   ctx.fillRect(x,y,.5+rand()*1.2,.5+rand()*.7);
  }
  return canvas;
 }
 function normalFromHeight(height,scale=.65){
  const src=height.getContext('2d').getImageData(0,0,size,size),out=document.createElement('canvas');out.width=out.height=size;
  const ctx=out.getContext('2d'),img=ctx.createImageData(size,size);
  const h=src.data;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4,l=((y*size+((x+size-1)%size))*4),r=((y*size+((x+1)%size))*4),u=((((y+size-1)%size)*size+x)*4),d=((((y+1)%size)*size+x)*4);
   const nx=(h[l]-h[r])*scale,ny=(h[u]-h[d])*scale,nz=255,mag=Math.hypot(nx,ny,nz);
   img.data[i]=128+nx/mag*127;img.data[i+1]=128+ny/mag*127;img.data[i+2]=128+nz/mag*127;img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);return out;
 }
 const asphaltHeight=heightAtlas(901,'asphalt'),concreteHeight=heightAtlas(902,'concrete'),rubberHeight=heightAtlas(903,'rubber'),brickHeight=heightAtlas(907,'brick');
 const asphaltRoughness=texture(heightAtlas(904,'asphalt'),false,5);
 const concreteRoughness=texture(heightAtlas(905,'concrete'),false,4);
 const rubberRoughness=texture(heightAtlas(906,'rubber'),false,3);
 // Mortar is chalky and highly rough; fired brick faces are slightly less rough.
 const brickRoughness=texture(brickRoughnessAtlas(),false,2);brickRoughness.name='brick-roughness';
 const brickNormal=texture(normalFromHeight(brickHeight,.9),false,2);brickNormal.name='brick-mortar-normal';
 const brushedMetalRoughness=texture(brushedMetalRoughnessAtlas(),false,2);brushedMetalRoughness.name='brushed-metal-directional-roughness';
 return {
  asphaltColor:texture(colorAtlas('asphalt',909),true,5),
  asphaltNormal:texture(normalFromHeight(asphaltHeight,.85),false,5),
  concreteNormal:texture(normalFromHeight(concreteHeight,.62),false,4),
  rubberNormal:texture(normalFromHeight(rubberHeight,.42),false,3),
  brickNormal,
  asphaltRoughness,concreteRoughness,rubberRoughness,brickRoughness,
  concreteColor:texture(colorAtlas('concrete',910),true,4),
  brickColor:texture(colorAtlas('brick',911),true,2),
  brushedMetal:texture(colorAtlas('metal',912),true,2),
  brushedMetalRoughness,
  rubberColor:texture(colorAtlas('rubber',913),true,3)
 };
}

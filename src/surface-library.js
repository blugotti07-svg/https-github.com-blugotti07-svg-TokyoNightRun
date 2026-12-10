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
    for(let i=0;i<18;i++){const xx=rand()*size,yy=rand()*size;x.strokeStyle='rgba(7,10,14,.35)';x.lineWidth=.7+rand()*1.4;x.beginPath();x.moveTo(xx,yy);for(let j=0;j<5;j++){x.lineTo(xx+(rand()-.5)*18,yy+j*8)}x.stroke()}
    // Irregular tar-seal repairs have feathered edges rather than clean stamped circles.
    for(let i=0;i<28;i++){
     const xx=rand()*size,yy=rand()*size,rx=size*(.012+rand()*.042),ry=size*(.006+rand()*.018),angle=rand()*Math.PI;
     x.save();x.translate(xx,yy);x.rotate(angle);
     x.fillStyle='rgba(5,9,14,.22)';x.beginPath();x.ellipse(0,0,rx*1.16,ry*1.2,0,0,Math.PI*2);x.fill();
     x.fillStyle='rgba(9,13,18,.25)';x.beginPath();x.ellipse(0,0,rx,ry,0,0,Math.PI*2);x.fill();
     x.strokeStyle='rgba(133,143,150,.12)';x.lineWidth=Math.max(.7,size*.0012);x.stroke();x.restore();
    }
    // Longitudinal tire-polished bands and broken rubber scuffs catch wet highlights.
    for(const lane of [.34,.46,.54,.66]){
     const xx=size*lane,fade=x.createLinearGradient(xx-size*.018,0,xx+size*.018,0);
     fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.32,'rgba(3,7,12,.16)');fade.addColorStop(.5,'rgba(2,5,9,.24)');fade.addColorStop(.7,'rgba(3,7,12,.14)');fade.addColorStop(1,'rgba(0,0,0,0)');
     x.fillStyle=fade;x.fillRect(xx-size*.018,0,size*.036,size);
     for(let mark=0;mark<26;mark++){const y=rand()*size;x.strokeStyle='rgba(2,5,9,'+(.035+rand()*.065)+')';x.lineWidth=size*(.0005+rand()*.0017);x.beginPath();x.moveTo(xx-size*.006,y);x.lineTo(xx+size*(rand()-.5)*.014,y+size*(.008+rand()*.035));x.stroke()}
    }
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
   const rows=12,cols=8,rowHeight=size/rows,brickWidth=size/cols;
   for(let row=0;row<=rows;row++){const y=row*rowHeight;x.fillStyle='rgba(42,38,37,.72)';x.fillRect(0,y-2,size,4)}
   for(let row=0;row<rows;row++){
    const offset=(row%2)*brickWidth*.5;
    for(let col=-1;col<=cols;col++){const xx=col*brickWidth+offset;x.fillStyle='rgba(38,34,33,.68)';x.fillRect(xx-2,row*rowHeight,4,rowHeight)}
   }
   for(let i=0;i<size*3;i++){const xx=rand()*size,yy=rand()*size,v=90+rand()*85;x.fillStyle='rgba('+v+','+(v-5)+','+(v-8)+','+(.12+rand()*.24)+')';x.fillRect(xx,yy,.5+rand()*2,.5+rand()*2)}
  }
  if(kind==='asphalt'){
   // Sealant patches and crack shoulders contribute to the generated normal/roughness response.
   for(let i=0;i<24;i++){const xx=rand()*size,yy=rand()*size,rx=size*(.01+rand()*.035),ry=size*(.006+rand()*.014);x.fillStyle='rgba('+Math.floor(104+rand()*42)+','+Math.floor(104+rand()*42)+','+Math.floor(104+rand()*42)+',.32)';x.beginPath();x.ellipse(xx,yy,rx,ry,rand()*Math.PI,0,Math.PI*2);x.fill()}
   for(let i=0;i<36;i++){let xx=rand()*size,yy=rand()*size;x.strokeStyle='rgba(45,45,45,.48)';x.lineWidth=Math.max(1,size*.0015);x.beginPath();x.moveTo(xx,yy);for(let j=0;j<7;j++){xx+=(rand()-.5)*size*.025;yy+=size*(.006+rand()*.012);x.lineTo(xx,yy);if(j===3&&rand()>.5){x.moveTo(xx,yy);x.lineTo(xx+(rand()-.5)*size*.04,yy+size*.025);x.moveTo(xx,yy)}}x.stroke()}
  }
  return c;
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
 const rubberRoughness=texture(heightAtlas(906,'rubber'),false,3),brickRoughness=texture(heightAtlas(908,'brick'),false,2);
 return {
  asphaltColor:texture(colorAtlas('asphalt',909),true,5),
  asphaltNormal:texture(normalFromHeight(asphaltHeight,.85),false,5),
  concreteNormal:texture(normalFromHeight(concreteHeight,.62),false,4),
  rubberNormal:texture(normalFromHeight(rubberHeight,.42),false,3),
  brickNormal:texture(normalFromHeight(brickHeight,.72),false,2),
  asphaltRoughness,concreteRoughness,rubberRoughness,brickRoughness,
  concreteColor:texture(colorAtlas('concrete',910),true,4),
  brickColor:texture(colorAtlas('brick',911),true,2),
  brushedMetal:texture(colorAtlas('metal',912),true,2),
  rubberColor:texture(colorAtlas('rubber',913),true,3)
 };
}

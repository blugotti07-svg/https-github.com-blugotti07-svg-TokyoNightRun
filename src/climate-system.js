import * as THREE from 'three';

/** Date-driven Japanese seasonal atmosphere with bounded, pooled particle physics. */
export function createSeasonalClimate(THREERef, scene, { mobile = false } = {}) {
  const T = THREERef || THREE;
  const root = new T.Group();
  root.name = 'TNR four-season climate and windshield surface effects';
  scene.add(root);
  const capacity = mobile ? 150 : 420;
  const seasonColors = {
    spring: [0xffa9c9, 0xffd5e2, 0xfff0c8],
    summer: [0xf5e9a4, 0xc5f5ff, 0x9be8cf],
    autumn: [0xd66a32, 0xe6a33a, 0x9e3e34],
    winter: [0xdcecff, 0xffffff, 0x9bb8d7]
  };
  const geometry = new T.BufferGeometry();
  const positions = new Float32Array(capacity * 3);
  const sizes = new Float32Array(capacity);
  const velocities = Array.from({ length: capacity }, () => new T.Vector3());
  const phases = new Float32Array(capacity);
  const colorArray = new Float32Array(capacity * 3);
  const seasonParticles = new T.Points(geometry, new T.PointsMaterial({
    color: 0xffffff, size: mobile ? .18 : .24, transparent: true,
    opacity: .86, depthWrite: false, vertexColors: true, sizeAttenuation: true,
    blending: T.AdditiveBlending
  }));
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new T.BufferAttribute(sizes, 1));
  geometry.setAttribute('color', new T.BufferAttribute(colorArray, 3));
  seasonParticles.frustumCulled = false;
  root.add(seasonParticles);

  const mistGeo = new T.BufferGeometry();
  const mistCount = mobile ? 22 : 56;
  const mistPos = new Float32Array(mistCount * 3);
  const mistVel = Array.from({ length: mistCount }, () => new T.Vector3());
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = (Math.random() - .5) * 42;
    mistPos[i * 3 + 1] = .4 + Math.random() * 7;
    mistPos[i * 3 + 2] = -Math.random() * 70;
  }
  mistGeo.setAttribute('position', new T.BufferAttribute(mistPos, 3));
  const mist = new T.Points(mistGeo, new T.PointsMaterial({
    color: 0xb9d7e8, size: mobile ? 1.5 : 2.8, transparent: true,
    opacity: 0, depthWrite: false, blending: T.AdditiveBlending
  }));
  mist.frustumCulled = false;
  root.add(mist);

  function makeSurfaceTexture(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    if (kind === 'fog') {
      const g = x.createRadialGradient(256, 256, 25, 256, 256, 250);
      g.addColorStop(0, 'rgba(225,242,255,.30)');
      g.addColorStop(.48, 'rgba(220,238,250,.17)');
      g.addColorStop(1, 'rgba(220,238,250,0)');
      x.fillStyle = g; x.fillRect(0,0,512,512);
      for (let i=0;i<120;i++) {
        const px=Math.random()*512,py=Math.random()*512,r=3+Math.random()*24;
        x.fillStyle='rgba(240,248,255,'+(Math.random()*.045)+')';
        x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fill();
      }
    } else {
      const g=x.createRadialGradient(256,256,115,256,256,260);
      g.addColorStop(0,'rgba(225,244,255,0)');
      g.addColorStop(.58,'rgba(215,235,250,.04)');
      g.addColorStop(.82,'rgba(230,244,255,.44)');
      g.addColorStop(1,'rgba(245,250,255,.76)');
      x.fillStyle=g;x.fillRect(0,0,512,512);
      x.strokeStyle='rgba(255,255,255,.5)';x.lineWidth=2;
      for(let i=0;i<42;i++){
        const px=Math.random()*512,py=Math.random()*512;
        x.beginPath();x.moveTo(px,py);x.lineTo(px+(Math.random()-.5)*20,py+8+Math.random()*28);x.stroke();
      }
    }
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
  }
  const fogTexture=makeSurfaceTexture('fog'), frostTexture=makeSurfaceTexture('frost');
  const fogMaterial=new T.MeshBasicMaterial({map:fogTexture,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const frostMaterial=new T.MeshBasicMaterial({map:frostTexture,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const fogPane=new T.Mesh(new T.PlaneGeometry(1.28,.48),fogMaterial);
  const frostPane=new T.Mesh(new T.PlaneGeometry(1.34,.54),frostMaterial);
  fogPane.position.set(0,1.2,-.765);frostPane.position.set(0,1.2,-.77);
  fogPane.visible=false;frostPane.visible=false;root.add(fogPane,frostPane);

  const japanFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'numeric',day:'numeric'});
  let season='winter', seasonYear=0, seasonMonth=0, seasonDay=0, calendarClock=0;
  let wind=.3, gust=.2, gustClock=0, humidity=.5, temperature=12, wetness=0, currentWeather='clear';
  let fogAmount=0, frostAmount=0, initialized=false, activeCount=0, playerRef=null;
  const colorScratch=new T.Color();
  const particleTextures={};
  function particleTexture(kind){
    if(particleTextures[kind])return particleTextures[kind];
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');
    ctx.translate(32,32);
    if(kind==='spring'){
      ctx.fillStyle='#fff0f6';ctx.beginPath();for(let i=0;i<5;i++){ctx.ellipse(0,-13,7,13,i*Math.PI*2/5,0,Math.PI*2)}ctx.fill();
      ctx.fillStyle='#f38ab1';ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fill();
    }else if(kind==='autumn'){
      ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(0,-25);ctx.quadraticCurveTo(25,-8,0,25);ctx.quadraticCurveTo(-25,-8,0,-25);ctx.fill();
      ctx.strokeStyle='rgba(85,43,20,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-21);ctx.lineTo(0,22);ctx.stroke();
    }else if(kind==='winter'){
      ctx.strokeStyle='#ffffff';ctx.lineWidth=3;ctx.lineCap='round';
      for(let i=0;i<6;i++){ctx.save();ctx.rotate(i*Math.PI/3);ctx.beginPath();ctx.moveTo(0,-25);ctx.lineTo(0,25);ctx.moveTo(0,-15);ctx.lineTo(-7,-21);ctx.moveTo(0,-15);ctx.lineTo(7,-21);ctx.restore();ctx.stroke()}
    }else{
      const glow=ctx.createRadialGradient(0,0,1,0,0,24);glow.addColorStop(0,'rgba(255,255,220,1)');glow.addColorStop(.25,'rgba(255,238,130,.9)');glow.addColorStop(1,'rgba(255,238,130,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,24,0,Math.PI*2);ctx.fill();
    }
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;particleTextures[kind]=tex;return tex;
  }

  function japanDate(now=new Date()) {
    const parts=japanFormatter.formatToParts(now);
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    const month=Number(p.month),day=Number(p.day),year=Number(p.year);
    const current=month>=3&&month<=5?'spring':month>=6&&month<=8?'summer':month>=9&&month<=11?'autumn':'winter';
    return {season:current,year,month,day};
  }
  function defaultWeather(s) {
    if(s==='winter') return 'snow';
    if(s==='summer'||s==='spring') return 'rain';
    return 'clear';
  }
  function resetParticles(nextSeason) {
    const palette=seasonColors[nextSeason]||seasonColors.spring;
    activeCount=capacity;
    for(let i=0;i<capacity;i++){
      const type=i%3;positions[i*3]=(Math.random()-.5)*44;
      positions[i*3+1]=Math.random()*22+.3;positions[i*3+2]=-Math.random()*78-3;
      velocities[i].set((Math.random()-.5)*.5,-.15-Math.random()*.45,(Math.random()-.5)*.5);
      phases[i]=Math.random()*Math.PI*2;sizes[i]=.11+Math.random()*.22;
      colorScratch.setHex(palette[type]);
      colorArray[i*3]=colorScratch.r;colorArray[i*3+1]=colorScratch.g;colorArray[i*3+2]=colorScratch.b;
    }
    geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;
    seasonParticles.visible=true;
    const textureKind=nextSeason==='spring'?'spring':nextSeason==='autumn'?'autumn':nextSeason==='winter'?'winter':'summer';
    seasonParticles.material.map=particleTexture(textureKind);seasonParticles.material.alphaTest=.035;seasonParticles.material.needsUpdate=true;
    seasonParticles.material.opacity=nextSeason==='winter'?.58:nextSeason==='autumn'?.88:nextSeason==='summer'?.78:.9;
    seasonParticles.material.size=nextSeason==='summer'?(mobile?.12:.16):(mobile?.18:.24);
  }
  function updateCalendar(now=new Date()) {
    const d=japanDate(now);
    const changed=!initialized||d.season!==season||d.year!==seasonYear;
    if(changed){season=d.season;seasonYear=d.year;initialized=true;resetParticles(season)}
    seasonMonth=d.month;seasonDay=d.day;
    return {season,year:seasonYear,month:seasonMonth,day:seasonDay,defaultWeather:defaultWeather(season),timezone:'Asia/Tokyo',changed};
  }
  function update(dt,{player=null,weather='clear',wind:windInput=.3,wetness:wetInput=0,speed=0,windshield=true}={}) {
    if(player)playerRef=player;
    calendarClock+=dt;
    const calendar=(!initialized||calendarClock>=30)?(calendarClock=0,updateCalendar()):{season,year:seasonYear,month:seasonMonth,day:seasonDay,defaultWeather:defaultWeather(season),timezone:'Asia/Tokyo',changed:false};
    currentWeather=weather;
    seasonParticles.visible=calendar.season==='winter'?weather==='snow':weather!=='snow';
    if(!playerRef)return calendar;
    root.position.copy(playerRef.position);
    root.quaternion.copy(playerRef.quaternion);
    wind=T.MathUtils.damp(wind,windInput,1.8,dt);
    gustClock-=dt;
    if(gustClock<=0){gust=.45+Math.random()*1.15;gustClock=2.4+Math.random()*5.5;}
    gust=T.MathUtils.damp(gust,.12,.55,dt);
    wetness=T.MathUtils.damp(wetness,wetInput,1.5,dt);
    const cold=calendar.season==='winter';
    temperature=calendar.season==='winter'?2:calendar.season==='spring'?15:calendar.season==='summer'?28:17;
    humidity=T.MathUtils.clamp(.42+wetness*.48+(calendar.season==='summer'?.18:0),0,1);
    const isWet=weather==='rain'||wetness>.42;
    const isFoggy=(cold&&(isWet||humidity>.7))||(calendar.season==='autumn'&&humidity>.84);
    const targetFog=isFoggy?0.62:(weather==='rain'?0.2:0);
    const targetFrost=(cold&&weather!=='rain'&&temperature<4)?0.8:0;
    fogAmount=T.MathUtils.damp(fogAmount,targetFog,1.1,dt);
    frostAmount=T.MathUtils.damp(frostAmount,targetFrost,.6,dt);
    fogMaterial.opacity=windshield?fogAmount:0;frostMaterial.opacity=windshield?frostAmount:0;
    fogPane.visible=windshield&&fogAmount>.025;frostPane.visible=windshield&&frostAmount>.025;
    const palette=seasonColors[season],seasonWind=wind+gust*.48,nowMs=performance.now();
    // Hidden seasonal particles do not need per-frame integration. Preserve their
    // pooled state while hidden; resetParticles() initializes them on season change.
    if(seasonParticles.visible){
      for(let i=0;i<activeCount;i++){
        const ix=i*3,v=velocities[i],phase=phases[i];
        const spring=season==='spring',autumn=season==='autumn',summer=season==='summer',winter=season==='winter';
        const flutter=Math.sin(nowMs*.0015+phase)*.75;
        v.x+=(seasonWind*.9+flutter*.35-v.x*.35)*dt;
        v.z+=(Math.cos(phase+nowMs*.0007)*.12-v.z*.4)*dt;
        if(spring||autumn)v.y+=(Math.sin(phase+nowMs*.0012)*.5-v.y*.12)*dt;
        else if(summer)v.y+=(Math.sin(phase+nowMs*.0018)*.16-v.y*.2)*dt;
        else v.y-=.12*dt;
        positions[ix]+=v.x*dt;positions[ix+1]+=v.y*dt;positions[ix+2]+=v.z*dt+speed*dt*.015;
        positions[ix+2]+=Math.sin(nowMs*.0008+phase)*seasonWind*dt*.16;
        if(positions[ix+1]<.12||Math.abs(positions[ix])>27||(speed>=0&&positions[ix+2]>8)||(speed<0&&positions[ix+2]< -88)){
          positions[ix]=(Math.random()-.5)*44;positions[ix+1]=10+Math.random()*14;positions[ix+2]=speed<0?18+Math.random()*45:-42-Math.random()*45;
          v.set((Math.random()-.5)*.5,-.12-Math.random()*.4,(Math.random()-.5)*.5);
        }
        if(spring||autumn)v.x+=Math.sin(phase+nowMs*.001)*dt*.18;
        if(winter)v.y*=.999;
      }
      geometry.attributes.position.needsUpdate=true;
    }
    // Fog particles only integrate while visible or while opacity is fading in.
    mist.material.opacity=T.MathUtils.damp(mist.material.opacity,isFoggy?0.2:0,.6,dt);
    if(isFoggy||mist.material.opacity>.01){
      const m=mistGeo.attributes.position;
      for(let i=0;i<mistCount;i++){
        const ix=i*3,v=mistVel[i];
        v.x+=(seasonWind*.22-v.x*.4)*dt;v.y+=(Math.sin(nowMs*.0006+i)*.06-v.y*.3)*dt;
        mistPos[ix]+=v.x*dt;mistPos[ix+1]+=v.y*dt;mistPos[ix+2]+=speed*dt*.008;
        if((speed>=0&&mistPos[ix+2]>8)||(speed<0&&mistPos[ix+2]<-88)){mistPos[ix+2]=speed<0?18+Math.random()*45:-65-Math.random()*15;mistPos[ix]=(Math.random()-.5)*40;mistPos[ix+1]=.5+Math.random()*7;}
      }
      mistGeo.attributes.position.needsUpdate=true;
    }
    return {...calendar,temperature,humidity,wind:seasonWind,windGust:gust,condensation:fogAmount,frost:frostAmount,particles:activeCount};
  }
  function diagnostics(){return {season,seasonYear,seasonMonth,seasonDay,timezone:'Asia/Tokyo',weather:currentWeather,seasonalParticlesVisible:seasonParticles.visible,particles:activeCount,wind,humidity,temperature,condensation:fogAmount,frost:frostAmount};}
  return {update,updateCalendar,diagnostics,defaultWeather};
}

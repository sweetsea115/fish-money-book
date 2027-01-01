"use strict";
/* ============================================================
   assets/js/06-house3d.js（6/11）— 小屋 3D（Three.js）：現實時間光影、程序材質、家具 3D 造型（BUILD3）、芋圓 3D、鏡頭與拖曳。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ============================================================
   我的微縮世界 — 網頁 3D 小屋（Three.js）
   立體娃娃屋房間、芋圓走動互動、家具拖曳擺放。
   格子座標與存檔格式不變：8×8 地面、牆面 wall/slot。
   WebGL 不可用時自動退回原本的 2D 房間。
   ============================================================ */
var R3=null;
var savedRoomCams={}; /* 各房間上次的鏡頭位置，重建 3D 場景時還原，不跳回正面 */
var R3_SOFTWARE=false;
/* ---- 現實時間光影：依裝置當地時間在日光 / 黃昏 / 夜晚之間平滑過渡 ----
   清晨與黃昏共用暖橘色調；夜晚主光換成冷月光，燈串、吊燈與家具燈
   自動變亮，窗外天空、庭院太陽／月亮與舞台背景一起跟著換。
   過渡時段：04:48–06:24 夜→晨、06:24–07:48 晨→日光、
   15:48–17:36 日光→黃昏、17:36–19:12 黃昏→夜。 */
var DAYLIGHT_PALETTES={
  day:{hemiSky:"#fff4e0",hemiGround:"#b08968",sun:"#ffe3b8",fill:"#dcecfb",rim:"#ffd9ae",
    skyTop:"#7ec8f2",skyMid:"#c4e9fb",skyLow:"#eaf7dc",skyBot:"#d8efc4",
    hillFar:"#9fc7a8",hillNear:"#7fb489",pine:"#4c8a5a",pine2:"#5b9a68",cloud:"#ffffff",
    houseWall:"#fff3dd",houseRoof:"#c96a5a",patch:"#ffffff",celestial:"#f9d976",
    hemiI:0.42,sunI:2.35,fillI:0.42,rimI:0.55,exposure:0.99,env:1,lamp:0.5,glow:0.55,
    patchI:1,mote:0.55,skyGlow:1,celScale:1,celEmissive:1.7,
    sunPos:[8.5,11,2.5],celPos:[5.6,4.6,-6.5]},
  dusk:{hemiSky:"#ffc49a",hemiGround:"#7a5560",sun:"#ff9a5c",fill:"#93a8d8",rim:"#ff8f6b",
    skyTop:"#6b5b9e",skyMid:"#d9778f",skyLow:"#f7a56b",skyBot:"#ffd29a",
    hillFar:"#7d6a86",hillNear:"#5f5570",pine:"#4a4258",pine2:"#574b63",cloud:"#ffd9c2",
    houseWall:"#e8c9a8",houseRoof:"#8a4a52",patch:"#ffb37a",celestial:"#ff9a5c",
    hemiI:0.34,sunI:1.5,fillI:0.22,rimI:0.7,exposure:0.95,env:0.55,lamp:1.05,glow:1,
    patchI:0.9,mote:0.7,skyGlow:0.95,celScale:1.18,celEmissive:1.9,
    sunPos:[9.5,3.4,-1.5],celPos:[6.6,2.0,-6.5]},
  night:{hemiSky:"#7f95c9",hemiGround:"#2e3350",sun:"#a9c2ff",fill:"#5f74b8",rim:"#ffd9a0",
    skyTop:"#141c3f",skyMid:"#24315e",skyLow:"#33477a",skyBot:"#46598a",
    hillFar:"#2e4460",hillNear:"#22354e",pine:"#182a3e",pine2:"#1f3448",cloud:"#93a5cc",
    houseWall:"#8a7a68",houseRoof:"#4a3040",patch:"#9fb8ff",celestial:"#e8efff",
    hemiI:0.34,sunI:0.55,fillI:0.24,rimI:0.38,exposure:0.95,env:0.38,lamp:1.45,glow:1.3,
    patchI:0.14,mote:0.38,skyGlow:0.85,celScale:0.82,celEmissive:0.95,
    sunPos:[-6,10,-4],celPos:[-4.9,4.9,-6.5]}
};
var DAYLIGHT_BG={
  main:{day:["#fdf3e0","#f7e3c8","#eed3ae","#e6c69c"],
        dusk:["#f7cfa5","#eebd97","#d99a76","#b97a63"],
        night:["#3d4470","#2f3558","#232845","#191d33"]},
  attic:{day:["#f4ecfd","#e2d2f2","#cdb4e4","#bda0d8"],
         dusk:["#e8c4d8","#d8a8c4","#b483a8","#8f6488"],
         night:["#443a6e","#352c5a","#282146","#1d1836"]},
  garden:{day:["#eaf8ff","#cdeffd","#b7e2c9","#a3d6ae"],
          dusk:["#f9d3a3","#f2b98a","#d98f72","#a96a5e"],
          night:["#2c3a63","#22304f","#1a2742","#121c30"]}
};
function smoothstep3(a,b,x){
  var t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
function daylightWeights(h){
  if(h<4.8)return {day:0,dusk:0,night:1};
  if(h<6.4){var a=smoothstep3(4.8,6.4,h);return {day:0,dusk:a,night:1-a}}
  if(h<7.8){var b=smoothstep3(6.4,7.8,h);return {day:b,dusk:1-b,night:0}}
  if(h<15.8)return {day:1,dusk:0,night:0};
  if(h<17.6){var c=smoothstep3(15.8,17.6,h);return {day:1-c,dusk:c,night:0}}
  if(h<19.2){var d=smoothstep3(17.6,19.2,h);return {day:0,dusk:1-d,night:d}}
  return {day:0,dusk:0,night:1};
}
function mixHex3(parts){
  var r=0,g=0,b=0;
  parts.forEach(function(p){
    var n=parseInt(p[0].slice(1),16);
    r+=((n>>16)&255)*p[1];g+=((n>>8)&255)*p[1];b+=(n&255)*p[1];
  });
  function ch(v){var s=Math.round(Math.max(0,Math.min(255,v))).toString(16);
    return s.length<2?"0"+s:s}
  return "#"+ch(r)+ch(g)+ch(b);
}
function daylightInfo(now){
  now=now||new Date();
  var h=now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
  var w=daylightWeights(h),P=DAYLIGHT_PALETTES;
  function num(k){return P.day[k]*w.day+P.dusk[k]*w.dusk+P.night[k]*w.night}
  function col(k){return mixHex3([[P.day[k],w.day],[P.dusk[k],w.dusk],[P.night[k],w.night]])}
  /* 清晨的暖光從另一側來，日出與日落方向不同 */
  var side=h<12?-1:1;
  function pos(k){
    return [P.day[k][0]*w.day+P.dusk[k][0]*side*w.dusk+P.night[k][0]*w.night,
            P.day[k][1]*w.day+P.dusk[k][1]*w.dusk+P.night[k][1]*w.night,
            P.day[k][2]*w.day+P.dusk[k][2]*w.dusk+P.night[k][2]*w.night];
  }
  var phase=w.day>=w.dusk&&w.day>=w.night?"day":(w.dusk>=w.night?"dusk":"night");
  var label=phase==="day"?"日光":phase==="night"?"夜晚":(h<12?"清晨":"黃昏");
  var iconName=phase==="day"?"sun":phase==="night"?"moon":(h<12?"sunrise":"sunset");
  var hh=now.getHours(),mm=now.getMinutes();
  return {hour:h,weights:w,phase:phase,label:label,icon:iconName,
    time:(hh<10?"0":"")+hh+":"+(mm<10?"0":"")+mm,
    hemiSky:col("hemiSky"),hemiGround:col("hemiGround"),sun:col("sun"),
    fill:col("fill"),rim:col("rim"),skyTop:col("skyTop"),skyMid:col("skyMid"),
    skyLow:col("skyLow"),skyBot:col("skyBot"),hillFar:col("hillFar"),
    hillNear:col("hillNear"),pine:col("pine"),pine2:col("pine2"),cloud:col("cloud"),
    houseWall:col("houseWall"),houseRoof:col("houseRoof"),patch:col("patch"),
    celestial:col("celestial"),
    hemiI:num("hemiI"),sunI:num("sunI"),fillI:num("fillI"),rimI:num("rimI"),
    exposure:num("exposure"),env:num("env"),lamp:num("lamp"),glow:num("glow"),
    patchI:num("patchI"),mote:num("mote"),skyGlow:num("skyGlow"),
    celScale:num("celScale"),celEmissive:num("celEmissive"),
    sunPos:pos("sunPos"),celPos:pos("celPos")};
}
function daylightBg(roomId,info){
  info=info||daylightInfo();
  var stops=(DAYLIGHT_BG[roomId]||DAYLIGHT_BG.main),w=info.weights;
  var c=[0,1,2,3].map(function(i){
    return mixHex3([[stops.day[i],w.day],[stops.dusk[i],w.dusk],[stops.night[i],w.night]]);
  });
  var cy=roomId==="garden"?"14%":"18%";
  return "radial-gradient(120% 90% at 50% "+cy+","+c[0]+" 0%,"+c[1]+" 46%,"+
    c[2]+" 78%,"+c[3]+" 100%)";
}
/* 窗外天空：依時段畫太陽／晚霞／月亮星星，遠山與小房子跟著變色，
   夜晚小房子的窗戶會亮起來 */
function drawSkyTexture(g,info){
  var w=info.weights,h=info.hour;
  var grad=g.createLinearGradient(0,0,0,320);
  grad.addColorStop(0,info.skyTop);grad.addColorStop(0.55,info.skyMid);
  grad.addColorStop(0.8,info.skyLow);grad.addColorStop(1,info.skyBot);
  g.fillStyle=grad;g.fillRect(0,0,256,320);
  /* 星星（夜晚最亮，黃昏微微透出） */
  var starA=w.night+0.25*w.dusk;
  if(starA>0.03){
    for(var si=0;si<70;si++){
      var sx=(si*73+19)%256,sy=(si*41+7)%175;
      g.globalAlpha=starA*(0.3+((si*29)%10)/13);
      g.fillStyle="#ffffff";
      g.beginPath();g.arc(sx,sy,0.8+((si*17)%3)*0.55,0,7);g.fill();
    }
    g.globalAlpha=1;
  }
  /* 太陽：沿著天空移動，黃昏貼近地平線並轉橘 */
  var sunA=Math.min(1,w.day+w.dusk*0.95);
  if(sunA>0.03){
    var sp=Math.max(0,Math.min(1,(h-5.5)/13.5));
    var sunX=34+sp*188,sunY=210-Math.sin(sp*Math.PI)*132;
    var sunCol=mixHex3([["#f9d976",w.day],["#ff8f4d",w.dusk],["#ff8f4d",w.night]]);
    g.globalAlpha=0.4*sunA;g.fillStyle=sunCol;
    g.beginPath();g.arc(sunX,sunY,44,0,7);g.fill();
    g.globalAlpha=sunA;g.fillStyle=sunCol;
    g.beginPath();g.arc(sunX,sunY,26,0,7);g.fill();
    g.fillStyle=mixHex3([["#fff3cf",w.day],["#ffd9a0",w.dusk],["#ffd9a0",w.night]]);
    g.beginPath();g.arc(sunX,sunY,19,0,7);g.fill();
    g.globalAlpha=1;
  }
  /* 月亮 */
  if(w.night>0.03){
    var nh=h>=19?h-19:h+5,mp=Math.max(0,Math.min(1,nh/10));
    var moonX=42+mp*172,moonY=182-Math.sin(mp*Math.PI)*112;
    g.globalAlpha=0.32*w.night;g.fillStyle="#cdd9ff";
    g.beginPath();g.arc(moonX,moonY,40,0,7);g.fill();
    g.globalAlpha=w.night;g.fillStyle="#f4f0dc";
    g.beginPath();g.arc(moonX,moonY,23,0,7);g.fill();
    g.fillStyle="rgba(180,175,150,.5)";
    [[-7,-4,4.5],[6,5,3.6],[3,-10,2.8]].forEach(function(cr){
      g.beginPath();g.arc(moonX+cr[0],moonY+cr[1],cr[2],0,7);g.fill();
    });
    g.globalAlpha=1;
  }
  g.fillStyle=info.cloud;
  g.globalAlpha=0.95*w.day+0.85*w.dusk+0.45*w.night;
  [[66,70,38,15],[98,60,26,13],[172,128,29,11],[40,150,24,10]].forEach(function(c){
    g.beginPath();g.ellipse(c[0],c[1],c[2],c[3],0,0,7);g.fill();
  });
  g.globalAlpha=1;
  /* 遠山 */
  g.fillStyle=info.hillFar;g.beginPath();g.moveTo(0,320);g.lineTo(0,238);
  g.quadraticCurveTo(70,196,140,232);g.quadraticCurveTo(205,262,256,228);
  g.lineTo(256,320);g.closePath();g.fill();
  g.fillStyle=info.hillNear;g.beginPath();g.moveTo(0,320);g.lineTo(0,278);
  g.quadraticCurveTo(90,240,170,276);g.quadraticCurveTo(222,298,256,282);
  g.lineTo(256,320);g.closePath();g.fill();
  /* 松樹 */
  function pine(x,y,sc,col){
    g.fillStyle=col;
    for(var i=0;i<3;i++){
      var pw=(26-i*6)*sc,yy=y-i*17*sc;
      g.beginPath();g.moveTo(x-pw/2,yy);g.lineTo(x,yy-24*sc);
      g.lineTo(x+pw/2,yy);g.closePath();g.fill();
    }
    g.fillStyle=mixHex3([["#7a5a44",w.day+w.dusk],["#2c2438",w.night]]);
    g.fillRect(x-2.4*sc,y,4.8*sc,9*sc);
  }
  pine(28,292,1.15,info.pine);pine(58,306,0.9,info.pine2);
  pine(214,298,1.25,info.pine);pine(240,312,0.95,info.pine2);
  pine(120,300,0.75,info.pine2);
  /* 小房子（夜晚窗戶亮燈） */
  function house(x,y,sc){
    g.fillStyle=info.houseWall;g.fillRect(x-17*sc,y-20*sc,34*sc,22*sc);
    g.fillStyle=info.houseRoof;g.beginPath();
    g.moveTo(x-21*sc,y-19*sc);g.lineTo(x,y-36*sc);g.lineTo(x+21*sc,y-19*sc);
    g.closePath();g.fill();
    g.fillStyle=mixHex3([["#8a6a4a",w.day+w.dusk],["#33291f",w.night]]);
    g.fillRect(x-4*sc,y-12*sc,8*sc,14*sc);
    if(w.night>0.05){
      g.globalAlpha=0.35*w.night;g.fillStyle="#ffdc8c";
      g.fillRect(x-16*sc,y-18*sc,12*sc,12*sc);
      g.fillRect(x+4*sc,y-18*sc,12*sc,12*sc);
      g.globalAlpha=1;
    }
    g.globalAlpha=0.55+0.45*(w.dusk+w.night);g.fillStyle="#ffe9a8";
    g.fillRect(x-13*sc,y-15*sc,6*sc,6*sc);g.fillRect(x+7*sc,y-15*sc,6*sc,6*sc);
    g.globalAlpha=1;
  }
  house(92,296,1);
  house(168,308,0.8);
}
/* 把目前時段套到整個 3D 場景：主光、補光、背景、窗外天空、
   地板光斑、燈具亮度、庭院太陽／月亮與 HUD 時間標籤 */
function applyDaylight3D(){
  if(!R3||!R3.daylight)return;
  var info=daylightInfo(),D=R3.daylight,w=info.weights;
  R3.daylightInfo=info;
  R3.daylightAt=performance.now();
  R3.host.style.background=daylightBg(R3.roomId,info);
  R3.renderer.toneMappingExposure=info.exposure;
  D.hemi.color.set(info.hemiSky);D.hemi.groundColor.set(info.hemiGround);
  D.hemi.intensity=info.hemiI;
  D.sun.color.set(info.sun);D.sun.intensity=info.sunI;
  D.sun.position.set(info.sunPos[0],info.sunPos[1],info.sunPos[2]);
  D.fill.color.set(info.fill);D.fill.intensity=info.fillI;
  D.rim.color.set(info.rim);D.rim.intensity=info.rimI;
  if("environmentIntensity" in R3.scene)R3.scene.environmentIntensity=info.env;
  D.pointLights.forEach(function(p){p.light.intensity=p.base*info.lamp});
  D.glows.forEach(function(s){
    s.mat.opacity=Math.min(0.95,s.base*(s.tag==="sun"
      ?(w.day+0.75*w.dusk+0.08*w.night):info.glow));
  });
  D.patches.forEach(function(p){
    p.mat.opacity=p.base*info.patchI;
    p.mat.color.set(info.patch);
  });
  D.skyTexs.forEach(function(s){
    drawSkyTexture(s.canvas.getContext("2d"),info);
    s.tex.needsUpdate=true;
  });
  if(D.celestial){
    var cel=D.celestial;
    cel.mesh.position.set(info.celPos[0],info.celPos[1],info.celPos[2]);
    if(cel.glow)cel.glow.position.set(
      info.celPos[0],info.celPos[1],info.celPos[2]+0.1);
    cel.mesh.scale.setScalar(info.celScale);
    cel.mesh.material.color.set(info.celestial);
    cel.mesh.material.emissive.set(info.celestial);
    cel.mesh.material.emissiveIntensity=info.celEmissive;
    cel.cloudMats.forEach(function(m){m.color.set(info.cloud)});
  }
  if(R3.motes)R3.motes.material.opacity=info.mote;
  /* 環境反射強度與窗玻璃自發光（舊版 three 沒有 environmentIntensity
     時改逐材質縮放，基準值只記第一次，套用幾次都不會疊加） */
  var scaleEnv=!("environmentIntensity" in R3.scene);
  R3.scene.traverse(function(o){
    var ms=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);
    ms.forEach(function(m){
      if(scaleEnv&&(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial)){
        if(m.userData.__envBase==null)m.userData.__envBase=m.envMapIntensity;
        m.envMapIntensity=m.userData.__envBase*info.env;
      }
      if(m.map&&m.map.userData&&m.map.userData.isSky&&m.emissiveIntensity!=null)
        m.emissiveIntensity=0.42*info.skyGlow;
    });
  });
  var pill=document.getElementById("daylightPill");
  if(pill){
    pill.dataset.phase=info.phase;
    pill.setAttribute("aria-label","現實時間 "+info.label+" "+info.time);
    pill.innerHTML=icon(info.icon)+' <span class="daylight-label">'+info.label+'</span> <span class="num">'+info.time+"</span>";
  }
}
function room3dAvailable(){
  if(!window.THREE)return false;
  try{
    var c=document.createElement("canvas");
    var gl=window.WebGLRenderingContext&&(c.getContext("webgl2")||c.getContext("webgl"));
    if(!gl)return false;
    var ext=gl.getExtension("WEBGL_debug_renderer_info");
    var name=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):"";
    R3_SOFTWARE=/swiftshader|llvmpipe|software/i.test(name);
    var lose=gl.getExtension("WEBGL_lose_context");
    if(lose)lose.loseContext();
    return true;
  }catch(e){return false}
}
function disposeRoom3D(){
  /* 整段保護：拆 3D 出錯也不能擋住切頁（render 第一件事就是拆它），
     不管發生什麼事最後都把 R3 清掉，下一頁照常畫。 */
  try{disposeRoom3DInner()}catch(e){R3=null;GRAIN3={};GLOWTEX3=null;BLOB3=null}
}
function disposeRoom3DInner(){
  if(!R3)return;
  /* 先記住鏡頭：擺放／編輯完家具、切換分頁回來重繪時還原同一個視角，
     只有按 ⌂ 才回到正面全貌 */
  if(R3.camera&&R3.target&&R3.targetT){
    savedRoomCams[R3.roomId]={
      az:R3.az,azT:R3.azT,pol:R3.pol,polT:R3.polT,
      radius:R3.radius,radiusT:R3.radiusT,
      userZoom:!!R3.userZoom,userPan:!!R3.userPan,framed:!!R3.framed,
      target:{x:R3.target.x,y:R3.target.y,z:R3.target.z},
      targetT:{x:R3.targetT.x,y:R3.targetT.y,z:R3.targetT.z}
    };
  }
  if(R3.raf)cancelAnimationFrame(R3.raf);
  if(R3.ro)R3.ro.disconnect();
  try{
    R3.scene.traverse(function(o){
      if(o.geometry)o.geometry.dispose();
      var ms=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);
      ms.forEach(function(m){
        Object.keys(m).forEach(function(k){if(m[k]&&m[k].isTexture)m[k].dispose()});
        m.dispose();
      });
    });
    R3.renderer.dispose();
    if(R3.renderer.forceContextLoss)R3.renderer.forceContextLoss();
  }catch(e){}
  R3=null;
  GRAIN3={};GLOWTEX3=null;BLOB3=null;
}
function startRoom(){
  disposeRoom3D();
  if(ui.view!=="game"||ui.gameTab!=="room")return;
  var host=$("#room3d");
  if(!host)return;
  /* Three.js 非同步載入：等它就緒再初始化，不擋頁面載入 */
  var tries=0;
  (function attempt(){
    if(!host.isConnected||ui.view!=="game"||ui.gameTab!=="room"||R3)return;
    if(window.THREE){
      if(room3dAvailable()){
        try{host.innerHTML="";initRoom3D(host);return}
        catch(e){disposeRoom3D();if(window.console)console.warn("3D 小屋啟動失敗，改用 2D",e)}
      }
      try{host.innerHTML=roomSvg(ui.gameRoom);
      startCatLoop();positionRadialMenu()}catch(e){if(window.console)console.warn(e)}
      return;
    }
    if(++tries>50){
      try{host.innerHTML=roomSvg(ui.gameRoom);
      startCatLoop();positionRadialMenu()}catch(e){if(window.console)console.warn(e)}
      return;
    }
    setTimeout(attempt,100);
  })();
}
/* ---- 材質 / 造型小工具 ---- */
function m3(color,rough,extra){
  var col=new THREE.Color(color);col.offsetHSL(0,0.07,-0.035);
  var o={color:col,roughness:rough==null?0.72:rough,metalness:0};
  if(extra)Object.keys(extra).forEach(function(k){o[k]=extra[k]});
  var m=new THREE.MeshStandardMaterial(o);
  m.envMapIntensity=0.5;
  return m;
}
function mesh3(geo,mat,x,y,z){
  var ms=new THREE.Mesh(geo,mat);
  ms.position.set(x||0,y||0,z||0);
  ms.castShadow=true;ms.receiveShadow=true;
  return ms;
}
function rbox3(w,h,d,color,r,rough){
  var geo;
  if(THREE.RoundedBoxGeometry)geo=new THREE.RoundedBoxGeometry(w,h,d,3,Math.min(r==null?0.045:r,Math.min(w,h,d)/2.01));
  else geo=new THREE.BoxGeometry(w,h,d);
  return mesh3(geo,m3(color,rough));
}
function box3(w,h,d,color,rough){return mesh3(new THREE.BoxGeometry(w,h,d),m3(color,rough))}
function cyl3(rt,rb,h,color,seg,rough){
  return mesh3(new THREE.CylinderGeometry(rt,rb,h,seg||24),m3(color,rough));
}
function sph3(r,color,rough){return mesh3(new THREE.SphereGeometry(r,26,20),m3(color,rough==null?0.62:rough))}
function cone3(r,h,color,seg){return mesh3(new THREE.ConeGeometry(r,h,seg||22),m3(color,0.7))}
function put(parent,child,x,y,z,rx,ry,rz){
  child.position.set(x||0,y||0,z||0);
  if(rx)child.rotation.x=rx;if(ry)child.rotation.y=ry;if(rz)child.rotation.z=rz;
  parent.add(child);return child;
}
function glowMat(color,intensity){
  return m3(color,0.4,{emissive:new THREE.Color(color),emissiveIntensity:intensity||0.85});
}
function canvasTex(w,h,draw,repeatX,repeatY){
  var c=document.createElement("canvas");c.width=w;c.height=h;
  draw(c.getContext("2d"),w,h);
  var t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=R3_SOFTWARE?1:8;
  if(repeatX){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeatX,repeatY||repeatX)}
  return t;
}
/* ---- 程序材質：木紋 / 布紋 / 針織 / 藤編 / 絎縫 / 腰板 ----
   貼圖以近白灰階繪製，乘上家具原色，所以 1,000 件家具都能共用，
   不必逐件做圖；bump 同圖，讓光影在表面留下細微起伏。 */
var GRAIN3={},GLOWTEX3=null;
function grainTex(kind){
  if(GRAIN3[kind])return GRAIN3[kind];
  var t=canvasTex(256,256,function(g){
    g.fillStyle="#ffffff";g.fillRect(0,0,256,256);
    var i,j,x,y;
    if(kind==="wood"){
      for(i=0;i<46;i++){
        y=(i*37)%256;
        g.strokeStyle="rgba(122,86,52,"+(0.05+((i*13)%10)/90)+")";
        g.lineWidth=1+((i*7)%3);
        g.beginPath();g.moveTo(-6,y);
        g.bezierCurveTo(70,y+((i*29)%13)-6,180,y+((i*41)%13)-6,262,y+((i*17)%9)-4);
        g.stroke();
      }
      for(i=0;i<5;i++){ /* 木節 */
        x=30+((i*83)%196);y=26+((i*59)%204);
        for(j=4;j>0;j--){
          g.strokeStyle="rgba(110,76,44,"+(0.1+j*0.035)+")";g.lineWidth=1.6;
          g.beginPath();g.ellipse(x,y,j*5.2,j*3.4,0.3,0,7);g.stroke();
        }
      }
      for(i=0;i<300;i++){
        g.fillStyle="rgba(140,105,66,.05)";
        g.fillRect((i*67)%256,(i*113)%256,7,1.4);
      }
    }else if(kind==="fabric"){
      for(i=0;i<256;i+=3){
        g.fillStyle=i%6?"rgba(90,70,60,.055)":"rgba(255,255,255,.5)";
        g.fillRect(0,i,256,1.4);g.fillRect(i,0,1.4,256);
      }
      for(i=0;i<900;i++){
        g.fillStyle="rgba(100,80,70,"+(0.03+((i*7)%5)/100)+")";
        g.fillRect((i*53)%256,(i*97)%256,2.2,1.2);
      }
    }else if(kind==="knit"){
      g.lineWidth=5;g.lineCap="round";
      for(j=0;j<9;j++)for(i=0;i<8;i++){
        x=i*32+16;y=j*30+8;
        g.strokeStyle="rgba(105,80,70,.20)";
        g.beginPath();g.moveTo(x-11,y);g.lineTo(x,y+15);g.lineTo(x+11,y);g.stroke();
        g.strokeStyle="rgba(255,255,255,.55)";g.lineWidth=2.4;
        g.beginPath();g.moveTo(x-11,y-3);g.lineTo(x,y+12);g.lineTo(x+11,y-3);g.stroke();
        g.lineWidth=5;
      }
    }else if(kind==="weave"){
      for(j=0;j<8;j++)for(i=0;i<8;i++){
        var horiz=(i+j)%2===0;
        g.fillStyle=horiz?"rgba(150,110,64,.20)":"rgba(120,88,50,.12)";
        g.fillRect(i*32+1,j*32+1,30,30);
        g.strokeStyle="rgba(96,68,38,.28)";g.lineWidth=2;
        for(var k=1;k<4;k++){
          g.beginPath();
          if(horiz){g.moveTo(i*32+2,j*32+k*8);g.lineTo(i*32+30,j*32+k*8)}
          else{g.moveTo(i*32+k*8,j*32+2);g.lineTo(i*32+k*8,j*32+30)}
          g.stroke();
        }
      }
    }else if(kind==="quilt"){
      g.strokeStyle="rgba(120,95,85,.26)";g.lineWidth=2.4;
      for(i=-4;i<9;i++){
        g.beginPath();g.moveTo(i*42,0);g.lineTo(i*42+256,256);g.stroke();
        g.beginPath();g.moveTo(i*42+256,0);g.lineTo(i*42,256);g.stroke();
      }
      g.fillStyle="rgba(120,95,85,.35)";
      for(i=0;i<7;i++)for(j=0;j<7;j++){
        g.beginPath();g.arc(i*42+((j%2)?21:0),j*42,3,0,7);g.fill();
      }
      for(i=0;i<500;i++){
        g.fillStyle="rgba(130,105,95,.05)";
        g.fillRect((i*61)%256,(i*101)%256,2.4,1.4);
      }
    }else if(kind==="panel"){
      for(i=0;i<4;i++){
        x=i*64;
        g.fillStyle="rgba(80,70,55,.20)";g.fillRect(x,0,3,256);
        g.fillStyle="rgba(255,255,255,.55)";g.fillRect(x+3,0,2,256);
        g.strokeStyle="rgba(80,70,55,.16)";g.lineWidth=2.4;
        g.strokeRect(x+11,16,42,224);
        g.strokeStyle="rgba(255,255,255,.4)";g.lineWidth=1.4;
        g.strokeRect(x+14,19,36,218);
      }
      for(i=0;i<260;i++){
        g.fillStyle="rgba(100,90,70,.045)";
        g.fillRect((i*71)%256,(i*107)%256,6,1.3);
      }
    }else if(kind==="sisal"){
      for(i=0;i<256;i+=7){
        g.fillStyle="rgba(130,100,60,.22)";g.fillRect(0,i,256,3);
        g.fillStyle="rgba(255,255,255,.4)";g.fillRect(0,i+3,256,1.6);
      }
    }else if(kind==="brick"){
      for(j=0;j<8;j++)for(i=0;i<3;i++){
        x=((i+(j%2?0.5:0))*86)%256-43;y=j*32;
        g.fillStyle="rgba(90,60,45,"+(0.05+((i*3+j)%4)*0.035)+")";
        g.fillRect(x+2,y+2,82,28);
        g.strokeStyle="rgba(255,246,230,.75)";g.lineWidth=3;
        g.strokeRect(x+1.5,y+1.5,83,29);
      }
      for(i=0;i<700;i++){
        g.fillStyle="rgba(90,60,45,.07)";
        g.fillRect((i*47)%256,(i*89)%256,2.6,1.6);
      }
    }
  },2,2);
  GRAIN3[kind]=t;return t;
}
function texMat(color,kind,rough,extra){
  var col=new THREE.Color(color);col.offsetHSL(0,0.05,-0.02);
  var o={color:col,map:grainTex(kind),
    bumpMap:R3_SOFTWARE?null:grainTex(kind),
    bumpScale:kind==="knit"?0.5:(kind==="weave"?0.4:0.22),
    roughness:rough==null?0.8:rough,metalness:0};
  if(extra)Object.keys(extra).forEach(function(k){o[k]=extra[k]});
  var m=new THREE.MeshStandardMaterial(o);
  m.envMapIntensity=0.5;
  return m;
}
function tbox3(w,h,d,color,kind,r,rough){
  var geo;
  if(THREE.RoundedBoxGeometry)geo=new THREE.RoundedBoxGeometry(w,h,d,3,Math.min(r==null?0.045:r,Math.min(w,h,d)/2.01));
  else geo=new THREE.BoxGeometry(w,h,d);
  return mesh3(geo,texMat(color,kind,rough));
}
function wbox3(w,h,d,color,r){return tbox3(w,h,d,color,"wood",r,0.62)}
function fbox3(w,h,d,color,r){return tbox3(w,h,d,color,"fabric",r,0.94)}
function kbox3(w,h,d,color,r){return tbox3(w,h,d,color,"knit",r,0.96)}
/* 燈光暈：加色混合的柔光精靈，讓燈泡有「亮著」的感覺 */
function glowSprite(parent,x,y,z,scale,color,opacity,tag){
  if(R3_SOFTWARE){var dummy=new THREE.Group();parent.add(dummy);return dummy}
  if(!GLOWTEX3)GLOWTEX3=canvasTex(128,128,function(ctx){
    var gr=ctx.createRadialGradient(64,64,2,64,64,62);
    gr.addColorStop(0,"rgba(255,244,214,1)");
    gr.addColorStop(0.35,"rgba(255,226,170,.55)");
    gr.addColorStop(1,"rgba(255,214,150,0)");
    ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
  });
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:GLOWTEX3,
    color:new THREE.Color(color||"#ffd9a0"),transparent:true,
    opacity:opacity==null?0.5:opacity,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  sp.position.set(x,y,z);sp.scale.set(scale,scale,1);
  parent.add(sp);
  /* 登記給現實時間光影：燈暈夜晚變亮，太陽光暈夜晚淡出 */
  if(R3&&R3.daylight)R3.daylight.glows.push(
    {mat:sp.material,base:opacity==null?0.5:opacity,tag:tag||null});
  return sp;
}
/* 接觸影：家具腳下的柔和暗暈，補足即時陰影的環境遮蔽感 */
var BLOB3=null;
function contactShadow(parent,w,d,opacity){
  if(!BLOB3)BLOB3=canvasTex(128,128,function(ctx){
    var gr=ctx.createRadialGradient(64,64,6,64,64,62);
    gr.addColorStop(0,"rgba(74,50,30,.85)");
    gr.addColorStop(0.62,"rgba(74,50,30,.42)");
    gr.addColorStop(1,"rgba(74,50,30,0)");
    ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
  });
  var m=mesh3(new THREE.PlaneGeometry(w,d),
    new THREE.MeshBasicMaterial({map:BLOB3,transparent:true,
      opacity:opacity==null?0.34:opacity,depthWrite:false}),0,0.016,0);
  m.rotation.x=-Math.PI/2;m.castShadow=false;m.receiveShadow=false;
  m.renderOrder=2;
  parent.add(m);return m;
}
/* 波浪窗簾：平面頂點以正弦起伏、束帶處收攏，像垂墜的布 */
function curtainMesh(w,h,color,opacity){
  var geo=new THREE.PlaneGeometry(w,h,14,22);
  var pos=geo.attributes.position;
  for(var i=0;i<pos.count;i++){
    var px=pos.getX(i),py=pos.getY(i);
    var v=(py+h/2)/h; /* 0 下擺、1 上緣 */
    var gather=1-0.52*Math.exp(-Math.pow((v-0.34)/0.13,2));
    var wave=Math.sin(px/w*Math.PI*7)*0.045*(1.15-v*0.55);
    pos.setX(i,px*gather);
    pos.setZ(i,wave+Math.sin(v*Math.PI)*0.03);
  }
  geo.computeVertexNormals();
  var mat=texMat(color,"fabric",0.95,{side:THREE.DoubleSide,
    transparent:opacity!=null&&opacity<1,opacity:opacity==null?1:opacity});
  var m=mesh3(geo,mat);
  m.castShadow=false;
  return m;
}
/* 小道具：馬克杯 / 書堆 / 小盆栽 / 花瓶，讓桌面有生活感 */
function mug3(parent,x,y,z,color){
  var g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
  put(g,cyl3(0.075,0.062,0.13,color,18),0,0.065,0).material=texMat(color,"fabric",0.35);
  put(g,cyl3(0.064,0.064,0.018,"#8a5a3b",18),0,0.126,0).castShadow=false;
  var hd=mesh3(new THREE.TorusGeometry(0.045,0.013,8,18,Math.PI),m3(color,0.4));
  put(g,hd,0.082,0.068,0,0,0,-Math.PI/2);
  return g;
}
function bookStack3(parent,x,y,z,colors,n){
  var g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
  for(var i=0;i<(n||3);i++){
    var w=0.34-i*0.035;
    put(g,rbox3(w,0.055,0.25-i*0.02,colors[i%colors.length],0.012),
      (i%2?0.015:-0.015),0.028+i*0.057,0,0,(i-1)*0.22);
    put(g,box3(w-0.05,0.04,0.012,"#fff8ee"),
      (i%2?0.015:-0.015),0.028+i*0.057,0.125-i*0.01,0,(i-1)*0.22).castShadow=false;
  }
  return g;
}
function tinyPlant3(parent,x,y,z,potColor,scale){
  var g=new THREE.Group();g.position.set(x,y,z);
  g.scale.setScalar(scale||1);parent.add(g);
  put(g,cyl3(0.11,0.085,0.16,potColor,16),0,0.08,0);
  put(g,cyl3(0.12,0.12,0.04,shade(potColor,14),16),0,0.17,0);
  var top=new THREE.Group();top.position.y=0.18;g.add(top);
  plantTop(top,["#5b9a68","#7cb98a","#f6b8d0","#8a6a4a"],0,0.52);
  return g;
}
function flowerVase3(parent,x,y,z,c,scale){
  var g=new THREE.Group();g.position.set(x,y,z);
  g.scale.setScalar(scale||1);parent.add(g);
  var pts=[];
  [[0.001,0],[0.085,0],[0.11,0.1],[0.07,0.24],[0.055,0.32]].forEach(function(p){
    pts.push(new THREE.Vector2(p[0],p[1]));
  });
  put(g,mesh3(new THREE.LatheGeometry(pts,22),m3(c[1],0.28)));
  [[-0.09,0.52],[0.01,0.6],[0.1,0.5]].forEach(function(p,i){
    put(g,cyl3(0.011,0.013,0.3,"#5b9a68",6),p[0]*0.5,0.42,0,0,0,-p[0]*0.9).castShadow=false;
    for(var k=0;k<5;k++){
      var pet=put(g,sph3(0.042,i===1?"#ffffff":c[2]),p[0]+Math.cos(k*1.257)*0.045,
        p[1]+Math.sin(k*1.257)*0.045,0.02);
      pet.scale.z=0.55;pet.castShadow=false;
    }
    put(g,sph3(0.032,"#f9d976"),p[0],p[1],0.045).castShadow=false;
  });
  return g;
}
/* 牆紙 / 地板圖樣（沿用圖鑑的 motif 與配色） */
function surfaceTexture(it,kind){
  var base=it?it.base:(kind==="floor"?"#d9a86c":"#f6e8cf");
  var accent=it?it.accent:"#b9834e";
  var motif=it?it.motif:(kind==="floor"?"planks":"dots");
  return canvasTex(256,256,function(g){
    g.fillStyle=base;g.fillRect(0,0,256,256);
    var dark=shade(base,-18),light=shade(base,16),i,j;
    g.globalAlpha=0.85;
    if(motif==="planks"){
      for(j=0;j<4;j++){
        var tones=[base,light,shade(base,7),shade(base,-6)];
        g.fillStyle=tones[j%4];g.fillRect(0,j*64,256,64);
        /* 木紋：波浪細線 + 疏密不一 */
        g.globalAlpha=0.32;g.strokeStyle=dark;g.lineWidth=1.8;
        for(i=0;i<7;i++){
          var gy=j*64+7+i*9+((j*13+i*7)%5);
          g.beginPath();g.moveTo(0,gy);
          g.bezierCurveTo(70,gy+((i*29+j)%7)-3,180,gy+((i*41)%7)-3,256,gy);
          g.stroke();
        }
        g.globalAlpha=0.30;
        var kx=40+((j*97)%170),ky=j*64+18+((j*31)%28);
        for(i=3;i>0;i--){
          g.beginPath();g.ellipse(kx,ky,i*4.6,i*2.8,0.2,0,7);g.stroke();
        }
        g.globalAlpha=0.9;
        g.fillStyle=shade(base,26);g.fillRect(0,j*64,256,2.4); /* 板緣受光 */
        g.fillStyle=shade(base,-36);g.fillRect(0,j*64+61.5,256,2.8); /* 板縫 */
        g.fillRect((j%2?170:60),j*64,2.6,64);
        g.globalAlpha=0.85;
      }
    }else if(motif==="checker"){
      for(i=0;i<4;i++)for(j=0;j<4;j++){
        g.fillStyle=(i+j)%2===0?accent:light;
        g.globalAlpha=(i+j)%2===0?0.52:0.75;
        g.fillRect(i*64+2,j*64+2,60,60);
        g.globalAlpha=0.16;g.fillStyle="#ffffff";
        g.fillRect(i*64+2,j*64+2,60,5);
      }
      g.globalAlpha=0.85;
    }else if(motif==="bricks"){
      g.strokeStyle=dark;g.lineWidth=4;g.globalAlpha=0.55;
      for(j=0;j<=6;j++){g.beginPath();g.moveTo(0,j*43);g.lineTo(256,j*43);g.stroke();
        for(i=0;i<3;i++){var bx=((i+(j%2?0.5:0))*86)%256;
          g.beginPath();g.moveTo(bx,j*43);g.lineTo(bx,j*43+43);g.stroke()}}
    }else if(motif==="stripes"){
      g.fillStyle=accent;g.globalAlpha=0.4;
      for(i=0;i<6;i++)g.fillRect(i*43+8,0,16,256);
    }else if(motif==="waves"){
      g.strokeStyle=accent;g.lineWidth=6;g.globalAlpha=0.6;
      for(j=0;j<6;j++){g.beginPath();
        for(i=0;i<=256;i+=8)g.lineTo(i,j*44+24+Math.sin(i/32)*8);
        g.stroke()}
    }else if(motif==="diamond"||motif==="herring"){
      g.strokeStyle=accent;g.lineWidth=4;g.globalAlpha=0.65;
      for(i=0;i<4;i++)for(j=0;j<4;j++){
        var cx=i*64+32,cy=j*64+32;
        g.beginPath();g.moveTo(cx,cy-22);g.lineTo(cx+22,cy);g.lineTo(cx,cy+22);g.lineTo(cx-22,cy);
        g.closePath();g.stroke();
        g.fillStyle=accent;g.beginPath();g.arc(cx,cy,4,0,7);g.fill();
      }
    }else if(motif==="stars"){
      g.fillStyle=accent;g.globalAlpha=0.8;
      [[40,50],[150,30],[220,90],[80,140],[190,180],[40,220],[130,235]].forEach(function(p){
        g.beginPath();
        for(i=0;i<10;i++){var a=-Math.PI/2+i*Math.PI/5,r=i%2?7:16;
          g[i?"lineTo":"moveTo"](p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r)}
        g.closePath();g.fill();
      });
    }else if(motif==="grid"||motif==="tiles"||motif==="tatami"){
      g.strokeStyle=dark;g.lineWidth=4;g.globalAlpha=0.5;
      for(i=0;i<=2;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,256);g.stroke();
        g.beginPath();g.moveTo(0,i*128);g.lineTo(256,i*128);g.stroke()}
      if(motif==="tatami"){g.strokeStyle=accent;g.lineWidth=8;g.globalAlpha=0.8;
        g.strokeRect(10,10,236,236);g.strokeRect(138,10,108,236)}
    }else if(motif==="marble"){
      g.strokeStyle=accent;g.globalAlpha=0.5;g.lineWidth=3;
      for(j=0;j<5;j++){g.beginPath();g.moveTo(0,j*56+10);
        g.bezierCurveTo(80,j*56-16,170,j*56+44,256,j*56+6);g.stroke()}
    }else{ /* dots / floral / terrazzo / carpet */
      for(i=0;i<5;i++)for(j=0;j<5;j++){
        var px=i*52+26+(j%2?10:-6),py=j*52+26;
        if(motif==="floral"){
          g.fillStyle=accent;g.globalAlpha=0.75;
          for(var k=0;k<5;k++){g.beginPath();
            g.arc(px+Math.cos(k*1.257)*8,py+Math.sin(k*1.257)*8,6,0,7);g.fill()}
          g.fillStyle="#ffffff";g.beginPath();g.arc(px,py,4.5,0,7);g.fill();
        }else if(motif==="terrazzo"){
          g.fillStyle=(i+j)%2?accent:dark;g.globalAlpha=0.65;
          g.beginPath();g.arc(px,py,4+((i*3+j)%4)*2,0,7);g.fill();
          g.beginPath();g.arc(px+16,py+14,3,0,7);g.fill();
        }else{
          g.fillStyle=shade(accent,-14);g.globalAlpha=0.5;
          g.beginPath();g.arc(px,py,5.2,0,7);g.fill();
          g.globalAlpha=0.34;
          g.beginPath();g.arc(px+24,py+24,2.6,0,7);g.fill();
          g.beginPath();g.arc(px-24,py+24,2.6,0,7);g.fill();
        }
      }
    }
    g.globalAlpha=1;
  },kind==="floor"?4.6:4.4,kind==="floor"?4.6:2.1);
}
function paintingTexture(it){
  var c=it.colors;
  return canvasTex(192,240,function(g){
    g.fillStyle=c[1];g.fillRect(0,0,192,240);
    if(it.variant===1){ /* 貓咪 */
      g.fillStyle=c[0];g.beginPath();g.arc(96,128,58,0,7);g.fill();
      g.beginPath();g.moveTo(52,92);g.lineTo(44,44);g.lineTo(84,74);g.closePath();g.fill();
      g.beginPath();g.moveTo(140,92);g.lineTo(148,44);g.lineTo(108,74);g.closePath();g.fill();
      g.fillStyle="#33254d";
      g.beginPath();g.arc(74,122,7,0,7);g.fill();
      g.beginPath();g.arc(118,122,7,0,7);g.fill();
      g.fillStyle=c[2];g.beginPath();g.arc(56,146,11,0,7);g.fill();
      g.beginPath();g.arc(136,146,11,0,7);g.fill();
      g.strokeStyle="#33254d";g.lineWidth=4;g.beginPath();
      g.arc(96,140,12,0.15*Math.PI,0.85*Math.PI);g.stroke();
    }else if(it.variant===2){ /* 花束 */
      g.strokeStyle="#5b9a68";g.lineWidth=6;
      [[70,90],[96,70],[122,90]].forEach(function(p){
        g.beginPath();g.moveTo(96,220);g.lineTo(p[0],p[1]+16);g.stroke();
        g.fillStyle=c[2];
        for(var k=0;k<5;k++){g.beginPath();
          g.arc(p[0]+Math.cos(k*1.257)*15,p[1]+Math.sin(k*1.257)*15,13,0,7);g.fill()}
        g.fillStyle="#f9d976";g.beginPath();g.arc(p[0],p[1],10,0,7);g.fill();
      });
    }else if(it.variant===3){ /* 星空 */
      g.fillStyle=c[3];g.fillRect(0,0,192,240);
      g.fillStyle="#f9d976";g.beginPath();g.arc(140,62,26,0,7);g.fill();
      g.fillStyle=c[3];g.beginPath();g.arc(154,54,22,0,7);g.fill();
      g.fillStyle="#ffffff";
      for(var i=0;i<42;i++){g.beginPath();
        g.arc((i*53)%186+3,(i*89)%234+3,i%5===0?3.4:1.8,0,7);g.fill()}
      g.fillStyle=c[0];g.beginPath();g.moveTo(0,240);g.lineTo(60,168);
      g.lineTo(120,240);g.closePath();g.fill();
      g.fillStyle=c[2];g.beginPath();g.moveTo(80,240);g.lineTo(148,182);
      g.lineTo(192,240);g.closePath();g.fill();
    }else if(it.variant===4){ /* 夕陽山丘與小屋 */
      var sky4=g.createLinearGradient(0,0,0,240);
      sky4.addColorStop(0,"#fdeeda");sky4.addColorStop(1,"#f9dcc0");
      g.fillStyle=sky4;g.fillRect(0,0,192,240);
      g.fillStyle="rgba(232,131,79,.35)";g.beginPath();g.arc(122,92,52,0,7);g.fill();
      g.fillStyle=c[2];g.beginPath();g.arc(122,92,34,0,7);g.fill();
      g.strokeStyle="rgba(70,60,80,.6)";g.lineWidth=3;g.lineCap="round";
      [[36,54],[60,42]].forEach(function(p){
        g.beginPath();g.moveTo(p[0]-9,p[1]);g.quadraticCurveTo(p[0]-2,p[1]-7,p[0],p[1]);
        g.quadraticCurveTo(p[0]+2,p[1]-7,p[0]+9,p[1]);g.stroke();
      });
      g.fillStyle=shade(c[0],20);g.beginPath();g.moveTo(0,240);g.lineTo(0,150);
      g.quadraticCurveTo(64,108,128,146);g.lineTo(192,128);g.lineTo(192,240);
      g.closePath();g.fill();
      g.fillStyle=c[0];g.beginPath();g.moveTo(0,240);g.lineTo(0,196);
      g.quadraticCurveTo(84,162,192,202);g.lineTo(192,240);g.closePath();g.fill();
      /* 小屋 */
      g.fillStyle="#fff8ee";g.fillRect(38,168,34,28);
      g.fillStyle="#c94f4f";g.beginPath();g.moveTo(32,170);g.lineTo(55,150);
      g.lineTo(78,170);g.closePath();g.fill();
      g.fillStyle="#8a6a4a";g.fillRect(50,180,10,16);
      g.fillStyle="#f9d976";g.fillRect(42,176,7,7);g.fillRect(62,176,7,7);
      for(var fi4=0;fi4<24;fi4++){
        g.fillStyle=fi4%3?"#ffffff":"#f6b8d0";
        g.beginPath();g.arc((fi4*53)%186+3,214+(fi4*29)%22,2.8,0,7);g.fill();
      }
    }else if(it.variant===5){ /* 鬱金香花瓶 */
      g.fillStyle=c[1];g.fillRect(0,0,192,240);
      g.fillStyle=shade(c[0],38);g.beginPath();g.arc(96,104,66,0,7);g.fill();
      g.strokeStyle="#5b9a68";g.lineWidth=6;g.lineCap="round";
      [[58,78],[96,58],[134,78]].forEach(function(p){
        g.beginPath();g.moveTo(96,196);g.quadraticCurveTo(96,140,p[0],p[1]+18);g.stroke();
      });
      g.fillStyle="#7cb98a";
      g.beginPath();g.moveTo(94,168);g.quadraticCurveTo(52,156,44,116);
      g.quadraticCurveTo(80,124,94,168);g.fill();
      g.beginPath();g.moveTo(98,176);g.quadraticCurveTo(140,164,148,124);
      g.quadraticCurveTo(112,132,98,176);g.fill();
      [[58,78],[96,58],[134,78]].forEach(function(p,i){
        g.fillStyle=i===1?shade(c[2],16):c[2];
        g.beginPath();
        g.moveTo(p[0]-17,p[1]-16);
        g.quadraticCurveTo(p[0]-8,p[1]-2,p[0],p[1]-20);
        g.quadraticCurveTo(p[0]+8,p[1]-2,p[0]+17,p[1]-16);
        g.quadraticCurveTo(p[0]+15,p[1]+20,p[0],p[1]+22);
        g.quadraticCurveTo(p[0]-15,p[1]+20,p[0]-17,p[1]-16);
        g.fill();
        g.strokeStyle=shade(c[2],-18);g.lineWidth=3;
        g.beginPath();g.moveTo(p[0],p[1]-14);g.lineTo(p[0],p[1]+18);g.stroke();
      });
      g.fillStyle=c[0];g.beginPath();
      g.moveTo(74,196);g.lineTo(118,196);g.lineTo(110,238);g.lineTo(82,238);
      g.closePath();g.fill();
      g.fillStyle=shade(c[0],-14);g.fillRect(72,190,48,9);
    }else{ /* 風景：落日山丘（參考圖牆上掛畫的味道） */
      var sky=g.createLinearGradient(0,0,0,240);
      sky.addColorStop(0,shade(c[1],18));sky.addColorStop(1,"#fdf0dc");
      g.fillStyle=sky;g.fillRect(0,0,192,240);
      g.fillStyle="rgba(249,190,110,.45)";g.beginPath();g.arc(128,86,44,0,7);g.fill();
      g.fillStyle="#f2a65a";g.beginPath();g.arc(128,86,29,0,7);g.fill();
      g.fillStyle=shade(c[2],26);g.beginPath();g.moveTo(0,240);g.lineTo(0,158);
      g.quadraticCurveTo(58,116,118,152);g.lineTo(192,134);g.lineTo(192,240);
      g.closePath();g.fill();
      g.fillStyle=c[2];g.beginPath();g.moveTo(0,240);g.lineTo(0,196);
      g.quadraticCurveTo(76,160,192,200);g.lineTo(192,240);g.closePath();g.fill();
      g.fillStyle=shade(c[0],-6);g.beginPath();g.moveTo(0,240);g.lineTo(0,222);
      g.quadraticCurveTo(96,196,192,224);g.lineTo(192,240);g.closePath();g.fill();
      g.strokeStyle="rgba(70,60,80,.65)";g.lineWidth=2.6;g.lineCap="round";
      [[38,52],[62,40],[84,58]].forEach(function(p){
        g.beginPath();g.moveTo(p[0]-8,p[1]);g.quadraticCurveTo(p[0]-2,p[1]-6,p[0],p[1]);
        g.quadraticCurveTo(p[0]+2,p[1]-6,p[0]+8,p[1]);g.stroke();
      });
      for(var fi=0;fi<26;fi++){
        g.fillStyle=fi%3?"#ffffff":c[2];
        g.beginPath();g.arc((fi*53)%186+3,206+(fi*29)%30,2.6,0,7);g.fill();
      }
    }
    /* 畫布紋理 */
    g.globalAlpha=0.05;g.fillStyle="#7a6a55";
    for(var gi=0;gi<420;gi++)g.fillRect((gi*47)%192,(gi*83)%240,2.4,1.2);
    g.globalAlpha=1;
  });
}
function screenTexture(it,code){
  var c=it.colors;
  return canvasTex(256,160,function(g){
    var grad=g.createLinearGradient(0,0,0,160);
    grad.addColorStop(0,shade(c[2],26));grad.addColorStop(1,c[2]);
    g.fillStyle=grad;g.fillRect(0,0,256,160);
    if(code){
      g.fillStyle="rgba(20,22,40,.88)";g.fillRect(0,0,256,160);
      var cols=[c[2],c[0],"#ffffff","#f9d976"];
      for(var j=0;j<9;j++)for(var i=0;i<4;i++){
        g.fillStyle=cols[(i+j)%4];g.globalAlpha=0.9;
        g.fillRect(16+i*58+((j*37)%18),16+j*16,26+((i*29+j*13)%30),7);
      }
      g.globalAlpha=1;
    }else{
      g.fillStyle="#ffffff";g.globalAlpha=0.92;
      g.beginPath();g.arc(198,42,19,0,7);g.fill();g.globalAlpha=1;
      g.fillStyle=c[3];g.beginPath();g.moveTo(0,160);g.lineTo(62,82);
      g.lineTo(118,160);g.closePath();g.fill();
      g.fillStyle=shade(c[3],22);g.beginPath();g.moveTo(84,160);g.lineTo(162,66);
      g.lineTo(256,160);g.closePath();g.fill();
      g.fillStyle="#ffffff";g.globalAlpha=0.9;
      g.beginPath();g.ellipse(58,40,30,12,0,0,7);g.fill();g.globalAlpha=1;
    }
  });
}
function skyTexture(){
  var info=daylightInfo();
  var t=canvasTex(256,320,function(g){drawSkyTexture(g,info)});
  t.userData.isSky=true;
  if(R3&&R3.daylight)R3.daylight.skyTexs.push({tex:t,canvas:t.image});
  return t;
}

/* ---- 家具 3D 造型：c=[主色,副色,點綴,深色]，原點在佔地中心地面 ---- */
function legs4(g,w,d,h,color,inset){
  var ix=w/2-(inset||0.09),iz=d/2-(inset||0.09);
  [[-ix,-iz],[ix,-iz],[-ix,iz],[ix,iz]].forEach(function(p){
    var leg=put(g,cyl3(0.032,0.05,h,color,12),p[0],h/2,p[1]);
    leg.material=texMat(color,"wood",0.6);
    put(g,cyl3(0.052,0.056,0.028,shade(color,-16),12),p[0],0.014,p[1]).castShadow=false;
  });
}
function bookRow(g,n,w,y,z,colors){
  var x=-w/2;
  for(var i=0;i<n;i++){
    var bw=0.062+((i*37)%5)*0.016,bh=0.29+((i*53)%6)*0.038;
    if(x+bw>w/2)break;
    if(i>0&&i<n-1&&(i*29)%11===4){x+=0.055;continue} /* 書與書之間的呼吸感 */
    var col=colors[i%colors.length];
    var b=put(g,rbox3(bw,bh,0.2,col,0.012),x+bw/2,y+bh/2,z);
    b.material=texMat(col,"fabric",0.82);
    if(i%2===0){ /* 書脊燙金線 */
      put(g,box3(bw*0.82,0.016,0.012,"#e8cf9a"),
        x+bw/2,y+bh-0.055,z+0.104).castShadow=false;
      put(g,box3(bw*0.82,0.016,0.012,"#e8cf9a"),
        x+bw/2,y+0.05,z+0.104).castShadow=false;
    }
    if(i%3===1) /* 書頁側邊 */
      put(g,box3(0.012,bh*0.9,0.17,"#fff6e4"),
        x+bw-0.004,y+bh/2,z).castShadow=false;
    if(i===n-1)b.rotation.z=0.09;
    x+=bw+0.011;
  }
}
function plantTop(g,c,v,scale){
  var s=scale||1;
  if(v===1){ /* 仙人掌 */
    var cac=function(x,y,z,r,h,col){
      var m=put(g,cyl3(r*0.92,r,h,col,16),x,y,z);
      m.material=texMat(col,"fabric",0.85);
      put(g,sph3(r*0.92,col),x,y+h/2,z).scale.y=0.7;
      for(var i=0;i<6;i++){
        var a=i/6*Math.PI*2;
        put(g,sph3(0.014,"#eaf5dc"),x+Math.cos(a)*r,y+h*0.22,z+Math.sin(a)*r).castShadow=false;
      }
    };
    cac(0,0.27*s,0,0.125*s,0.54*s,"#5b9a68");
    cac(-0.2*s,0.19*s,0.04*s,0.085*s,0.34*s,"#6fae7c");
    cac(0.2*s,0.23*s,-0.03*s,0.09*s,0.42*s,"#4c8a5a");
    for(var k=0;k<5;k++){
      var pet=put(g,sph3(0.045*s,c[2]),Math.cos(k*1.257)*0.05*s,0.6*s,Math.sin(k*1.257)*0.05*s);
      pet.scale.y=0.6;pet.castShadow=false;
    }
    put(g,sph3(0.04*s,"#f9d976"),0,0.62*s,0).castShadow=false;
  }else{
    var leaf=v===2?c[2]:"#4f9259",leaf2=v===2?shade(c[2],26):"#79b984",
        leaf3=v===2?shade(c[2],-14):"#3f7d4a";
    var cols=[leaf,leaf2,leaf3,leaf2];
    for(var i=0;i<11;i++){
      var a=i/11*Math.PI*2+((i*37)%10)/22,
          tilt=0.42+((i*29)%4)*0.17,
          len=(0.3+((i*43)%5)*0.045)*s;
      var lf=sph3(0.16*s,cols[i%4]);
      lf.material=texMat(cols[i%4],"fabric",0.78);
      lf.scale.set(0.42,len/0.16*0.62,0.16); /* 葉片形：扁、尖、微彎 */
      put(g,lf,Math.cos(a)*0.15*s,(0.2+len*0.42)*s,Math.sin(a)*0.15*s,
        Math.sin(a)*tilt,0,-Math.cos(a)*tilt);
      put(g,cyl3(0.013*s,0.017*s,0.24*s,"#4c7d4e",6),
        Math.cos(a)*0.07*s,0.1*s,Math.sin(a)*0.07*s,
        Math.sin(a)*tilt*0.7,0,-Math.cos(a)*tilt*0.7).castShadow=false;
    }
    var heart=sph3(0.15*s,leaf2);
    heart.material=texMat(leaf2,"fabric",0.78);
    put(g,heart,0,0.46*s,0).scale.set(0.5,1.6,0.2);
    if(v===2)[[-0.17,0.54,0.1],[0.18,0.62,-0.06],[0.02,0.44,0.19],[-0.05,0.68,-0.12]].forEach(function(p){
      for(var k2=0;k2<5;k2++){
        var pt=put(g,sph3(0.05*s,"#ffffff"),
          (p[0]+Math.cos(k2*1.257)*0.05)*s,(p[1]+Math.sin(k2*1.257)*0.05)*s,p[2]*s);
        pt.scale.z=0.55;pt.castShadow=false;
      }
      put(g,sph3(0.036*s,"#f9d976"),p[0]*s,p[1]*s,(p[2]+0.03)*s).castShadow=false;
    });
  }
}
function sofaLike(c,w,v){
  var g=new THREE.Group();
  put(g,fbox3(w,0.42,0.88,c[0],0.1),0,0.32,0);
  put(g,fbox3(w,0.8,0.27,c[0],0.11),0,0.73,-0.345);
  put(g,fbox3(0.27,0.64,0.92,shade(c[0],5),0.11),-w/2+0.135,0.53,0);
  put(g,fbox3(0.27,0.64,0.92,shade(c[0],5),0.11),w/2-0.135,0.53,0);
  /* 扶手滾邊 */
  [-w/2+0.135,w/2-0.135].forEach(function(x){
    var pipe=mesh3(new THREE.TorusGeometry(0.3,0.028,8,26),texMat(shade(c[0],-10),"fabric",0.92));
    pipe.scale.set(0.42,1,1.42);
    put(g,pipe,x,0.85,0,Math.PI/2);
    pipe.castShadow=false;
  });
  var n=w>1.4?2:1;
  for(var i=0;i<n;i++){
    var cx=n===1?0:(i?1:-1)*w/4.4;
    put(g,fbox3(w/n-0.36,0.21,0.64,c[1],0.09),cx,0.565,0.09);
    var back=put(g,fbox3(w/n-0.38,0.46,0.17,shade(c[1],7),0.09),cx,0.84,-0.2,-0.15);
    /* 拉釦 */
    [-0.16,0.16].forEach(function(dx){
      var btn=put(g,sph3(0.032,shade(c[1],-26)),cx+dx*(w>1.4?1:1.4),0.88,-0.1);
      btn.scale.z=0.45;btn.castShadow=false;
    });
    void back;
  }
  /* 抱枕：一顆方、一顆圓 */
  var pil=put(g,fbox3(0.36,0.36,0.14,c[2],0.1),-w/2+0.44,0.76,-0.06,-0.18,0.14,0.32);
  put(g,sph3(0.04,shade(c[2],-22)),-w/2+0.44,0.76,0.03).scale.z=0.5;
  var bolster=put(g,cyl3(0.11,0.11,0.42,shade(c[2],16),18),w/2-0.42,0.72,0.12,0,0,Math.PI/2);
  bolster.material=texMat(shade(c[2],16),"fabric",0.94);
  [-0.22,0.22].forEach(function(dx){
    put(g,sph3(0.045,c[3]),w/2-0.42+dx,0.72,0.12).castShadow=false;
  });
  /* 針織毯披在右扶手，垂下流蘇 */
  if(w>1.4){
    put(g,kbox3(0.34,0.07,0.72,shade(c[1],-4),0.03),w/2-0.135,0.88,0.02);
    put(g,kbox3(0.05,0.44,0.66,shade(c[1],-4),0.02),w/2+0.015,0.66,0.02);
    put(g,kbox3(0.05,0.34,0.66,shade(c[1],2),0.02),w/2-0.29,0.71,0.02);
    for(var fi=0;fi<6;fi++)
      put(g,cyl3(0.011,0.011,0.09,c[2],6),w/2+0.015,0.4,-0.26+fi*0.11).castShadow=false;
  }
  if(v===3){ /* 雛菊抱枕 */
    var daisy=new THREE.Group();daisy.position.set(-w/2+0.46,0.8,-0.02);
    daisy.rotation.x=-0.16;daisy.rotation.z=0.1;g.add(daisy);
    for(var dk=0;dk<8;dk++){
      var da=dk/8*Math.PI*2;
      var pet=put(daisy,sph3(0.105,"#ffffff"),Math.cos(da)*0.13,Math.sin(da)*0.13,0);
      pet.material=texMat("#ffffff","fabric",0.96);
      pet.scale.set(1.25,0.72,0.42);pet.rotation.z=da;pet.castShadow=false;
    }
    var dc=put(daisy,sph3(0.085,"#f2d06b"),0,0,0.035);
    dc.material=texMat("#f2d06b","knit",0.96);dc.scale.z=0.55;
  }
  legs4(g,w-0.26,0.72,0.14,c[3]);
  void pil;
  return g;
}
var BUILD3={
  bed:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(1.94,0.3,0.96,c[3],0.05),0,0.24,0);
    /* 床頭板：圓角外框 + 直柵，像參考圖的木床頭 */
    put(g,wbox3(0.14,1.06,0.98,shade(c[3],8),0.06),-0.92,0.66,0);
    for(var si=0;si<5;si++)
      put(g,cyl3(0.032,0.032,0.72,shade(c[3],18),10),-0.84,0.72,-0.36+si*0.18).castShadow=false;
    put(g,wbox3(0.12,0.54,0.98,shade(c[3],8),0.05),0.92,0.4,0);
    put(g,sph3(0.065,shade(c[3],16)),-0.92,1.22,-0.44);
    put(g,sph3(0.065,shade(c[3],16)),-0.92,1.22,0.44);
    put(g,sph3(0.055,shade(c[3],16)),0.92,0.7,-0.44);
    put(g,sph3(0.055,shade(c[3],16)),0.92,0.7,0.44);
    /* 床墊 + 絎縫被 + 折邊 + 床尾針織毯 */
    put(g,fbox3(1.8,0.21,0.87,"#fffdf8",0.08),0.02,0.47,0);
    var quilt=put(g,tbox3(1.22,0.14,0.92,c[2],"quilt",0.07,0.94),0.32,0.56,0);
    put(g,tbox3(0.3,0.09,0.92,shade(c[2],30),"quilt",0.04,0.94),-0.24,0.6,0);
    put(g,kbox3(0.34,0.07,0.94,shade(c[1],-2),0.03),0.74,0.65,0);
    for(var fi=0;fi<7;fi++)
      put(g,cyl3(0.01,0.01,0.08,c[2],6),0.92,0.58,-0.39+fi*0.13).castShadow=false;
    /* 兩顆枕頭：一平一靠 */
    put(g,fbox3(0.44,0.15,0.6,"#ffffff",0.08),-0.58,0.62,-0.14,0,0.05,0.05);
    put(g,fbox3(0.4,0.14,0.54,shade(c[1],10),0.08),-0.66,0.72,0.2,-0.1,-0.12,0.42);
    put(g,cyl3(0.09,0.09,0.4,c[2],16),-0.3,0.66,0.28,Math.PI/2,0,0.2)
      .material=texMat(c[2],"fabric",0.94);
    if(v===3)[-0.25,0.25].forEach(function(z){
      put(g,fbox3(0.17,0.52,0.44,"#ffffff",0.09),-0.8,0.72,z,0,0,0.34);
    });
    if(v===1)put(g,sph3(0.3,c[1]),0.45,0.7,0).scale.set(1.5,0.55,1.3);
    if(v===2)[[-0.05,0.68,0.22],[0.35,0.68,-0.26],[0.7,0.7,0.16]].forEach(function(p){
      var st=put(g,sph3(0.055,"#f9d976"),p[0],p[1],p[2]);
      st.material=glowMat("#f9d976",0.7);st.castShadow=false;
    });
    legs4(g,1.8,0.84,0.12,c[3]);
    void quilt;
    return g;
  },
  sofa:function(c,v){return sofaLike(c,1.94,v)},
  armchair:function(c,v){return sofaLike(c,0.96,v)},
  table:function(c,v){
    var g=new THREE.Group();
    if(v===1){
      var top=put(g,cyl3(0.54,0.54,0.07,c[1],34),0,0.72,0);
      top.material=texMat(c[1],"wood",0.58);
      put(g,cyl3(0.56,0.56,0.025,shade(c[1],-12),34),0,0.685,0).castShadow=false;
      put(g,cyl3(0.065,0.085,0.66,c[3],14),0,0.36,0).material=texMat(c[3],"wood",0.6);
      put(g,cyl3(0.3,0.35,0.06,c[3],26),0,0.03,0).material=texMat(c[3],"wood",0.6);
      put(g,cyl3(0.34,0.34,0.018,c[2],30),0,0.765,0).material=texMat(c[2],"knit",0.96);
    }else{
      put(g,wbox3(1.88,0.09,0.94,v===2?c[1]:c[0],0.035),0,0.74,0);
      put(g,wbox3(1.66,0.13,0.74,shade(v===2?c[1]:c[0],-10),0.03),0,0.63,0);
      if(v===2){
        put(g,fbox3(1.94,0.05,1.0,c[1],0.02),0,0.8,0);
        put(g,fbox3(1.94,0.3,0.05,shade(c[1],-6),0.02),0,0.64,0.48);
        put(g,fbox3(1.94,0.3,0.05,shade(c[1],-6),0.02),0,0.64,-0.48);
      }else{
        put(g,kbox3(1.5,0.022,0.34,shade(c[1],4),0.01),0,0.8,0);
      }
      legs4(g,1.66,0.74,0.7,c[3]);
    }
    var ty=v===2?0.83:0.79;
    /* 桌面生活感：蛋糕盤、書、馬克杯、小花瓶 */
    put(g,cyl3(0.13,0.1,0.035,"#ffffff",22),-0.36,ty+0.02,0.1);
    put(g,cyl3(0.095,0.095,0.075,c[2],20),-0.36,ty+0.075,0.1)
      .material=texMat(c[2],"fabric",0.7);
    put(g,sph3(0.04,"#c94f7c"),-0.36,ty+0.13,0.1).castShadow=false;
    bookStack3(g,0.38,ty,-0.1,[c[3],c[2]],2);
    mug3(g,0.12,ty,0.22,"#ffffff");
    flowerVase3(g,-0.02,ty,-0.24,c,0.82);
    return g;
  },
  desk:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(1.9,0.09,0.92,c[0],0.035),0,0.76,0);
    if(v===1){
      put(g,wbox3(0.56,0.68,0.82,shade(c[0],-5),0.04),0.62,0.37,0);
      [0.58,0.38,0.18].forEach(function(y){
        put(g,wbox3(0.46,0.16,0.035,shade(c[0],7),0.015),0.62,y,0.42);
        put(g,sph3(0.032,c[2]),0.62,y,0.46).castShadow=false;
      });
      put(g,cyl3(0.04,0.05,0.72,c[3],12),-0.86,0.36,-0.36).material=texMat(c[3],"wood",0.6);
      put(g,cyl3(0.04,0.05,0.72,c[3],12),-0.86,0.36,0.36).material=texMat(c[3],"wood",0.6);
    }else legs4(g,1.7,0.74,0.72,c[3]);
    /* 螢幕 + 鍵盤（鍵帽貼圖）+ 滑鼠 */
    put(g,rbox3(0.74,0.48,0.05,"#2b2b36",0.02),-0.3,1.13,-0.2);
    var scr=mesh3(new THREE.PlaneGeometry(0.66,0.4),
      new THREE.MeshStandardMaterial({map:screenTexture({colors:c},true),
        emissive:0xffffff,emissiveIntensity:0.34,roughness:0.35}));
    scr.material.emissiveMap=scr.material.map;
    put(g,scr,-0.3,1.13,-0.17);
    put(g,sph3(0.016,c[2]),-0.3,1.345,-0.17).castShadow=false;
    put(g,box3(0.08,0.17,0.06,"#2b2b36"),-0.3,0.87,-0.2);
    put(g,rbox3(0.3,0.03,0.2,"#2b2b36",0.012),-0.3,0.815,-0.2);
    var kbTex=canvasTex(256,96,function(g2){
      g2.fillStyle="#f4efe6";g2.fillRect(0,0,256,96);
      for(var r=0;r<4;r++)for(var i=0;i<13;i++){
        g2.fillStyle=(i+r)%7===0?c[2]:"#ffffff";
        g2.fillRect(8+i*19,8+r*21,15,16);
      }
      g2.fillStyle="#ffffff";g2.fillRect(66,72,124,12);
    });
    var kb=put(g,rbox3(0.58,0.035,0.22,c[1],0.015),-0.3,0.825,0.16);
    kb.material=new THREE.MeshStandardMaterial({map:kbTex,roughness:0.7});
    kb.material.envMapIntensity=0.5;
    put(g,sph3(0.055,"#ffffff"),0.14,0.83,0.17).scale.set(0.85,0.55,1.25);
    /* 檯燈 + 筆筒 + 馬克杯 + 書 */
    put(g,cyl3(0.09,0.11,0.04,c[3],18),0.64,0.83,-0.26);
    put(g,cyl3(0.024,0.024,0.44,c[3],8),0.64,1.05,-0.26,0,0,0.34);
    var shadeM=mesh3(new THREE.ConeGeometry(0.145,0.19,22,1,true),
      texMat(c[2],"weave",0.85,{side:THREE.DoubleSide,
        emissive:new THREE.Color(c[2]),emissiveIntensity:0.4}));
    put(g,shadeM,0.53,1.28,-0.26,0,0,0.52);
    put(g,sph3(0.05,"#fff3cf"),0.5,1.23,-0.26).material=glowMat("#fff3cf",1.5);
    glowSprite(g,0.5,1.22,-0.2,0.62,"#ffd9a0",0.42);
    put(g,cyl3(0.065,0.055,0.14,c[2],16),0.34,0.88,-0.3);
    [["#ef6a8a",0.12],["#f5b84c",-0.1],["#4a7fc9",0.3]].forEach(function(pn){
      put(g,cyl3(0.011,0.011,0.24,pn[0],6),0.34,1.02,-0.3,0,0,pn[1]).castShadow=false;
    });
    mug3(g,0.44,0.81,0.18,c[2]);
    bookStack3(g,-0.74,0.81,-0.18,[c[3],c[0]],2);
    tinyPlant3(g,0.78,0.81,0.22,c[3],0.8);
    if(v===2){ /* 湖水綠桌墊 + 小相框 */
      var mat=put(g,fbox3(1.06,0.018,0.66,c[2],0.008),-0.28,0.812,0.06);
      mat.castShadow=false;
      put(g,rbox3(0.2,0.26,0.03,c[3],0.012),0.52,0.95,-0.3,-0.12,0.3)
        .material=texMat(c[3],"wood",0.6);
      put(g,box3(0.15,0.2,0.012,"#fdf0dc"),0.52,0.95,-0.282,-0.12,0.3).castShadow=false;
      put(g,sph3(0.045,c[2]),0.5,0.99,-0.27).scale.z=0.4;
    }
    return g;
  },
  chair:function(c,v){
    var g=new THREE.Group();
    if(v===2){ /* 藤編椅背 */
      put(g,fbox3(0.8,0.11,0.78,c[1],0.05),0,0.49,0);
      put(g,wbox3(0.82,0.08,0.8,c[0],0.03),0,0.42,0);
      var back=put(g,tbox3(0.72,0.72,0.06,c[2],"weave",0.05,0.9),0,0.95,-0.35,-0.08);
      put(g,wbox3(0.82,0.09,0.09,c[0],0.035),0,1.33,-0.38,-0.08);
      void back;
    }else{ /* 溫莎椅：扇形椅背 + 細柵（參考圖的木椅） */
      var seat=put(g,cyl3(0.43,0.4,0.09,(v===1||v===3)?c[2]:c[0],28),0,0.49,0);
      seat.material=texMat((v===1||v===3)?c[2]:c[0],(v===1||v===3)?"fabric":"wood",(v===1||v===3)?0.94:0.6);
      seat.scale.z=0.92;
      if(v===1||v===3)put(g,cyl3(0.4,0.42,0.07,c[0],28),0,0.42,0)
        .material=texMat(c[0],"wood",0.6);
      for(var i=0;i<7;i++){
        var a=(i/6-0.5)*1.5;
        var sx=Math.sin(a)*0.36,sz=-Math.cos(a)*0.34;
        var sp=put(g,cyl3(0.021,0.025,0.66,c[0],8),
          sx*0.92,0.86,sz+0.02,sz*0.34,0,-sx*0.34);
        sp.material=texMat(c[0],"wood",0.6);sp.castShadow=false;
      }
      var rail=mesh3(new THREE.TorusGeometry(0.37,0.035,10,30,Math.PI),
        texMat(c[0],"wood",0.6));
      put(g,rail,0,1.18,-0.06,0,0,0);
      rail.rotation.x=-0.12;
    }
    /* 外張椅腳 + 橫撐 */
    [[-0.3,-0.28],[0.3,-0.28],[-0.3,0.28],[0.3,0.28]].forEach(function(p){
      var leg=put(g,cyl3(0.03,0.042,0.48,c[3],10),p[0],0.24,p[1],
        p[1]>0?0.1:-0.1,0,p[0]>0?-0.1:0.1);
      leg.material=texMat(c[3],"wood",0.6);
    });
    put(g,cyl3(0.02,0.02,0.6,c[3],8),0,0.18,0.31,0,0,Math.PI/2).castShadow=false;
    put(g,cyl3(0.02,0.02,0.56,c[3],8),-0.33,0.18,0,Math.PI/2).castShadow=false;
    put(g,cyl3(0.02,0.02,0.56,c[3],8),0.33,0.18,0,Math.PI/2).castShadow=false;
    return g;
  },
  shelf:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(0.09,2.05,0.5,c[0],0.03),-0.88,1.03,0);
    put(g,wbox3(0.09,2.05,0.5,c[0],0.03),0.88,1.03,0);
    put(g,wbox3(1.94,0.1,0.56,shade(c[0],10),0.035),0,2.1,0);
    put(g,wbox3(1.9,0.14,0.54,shade(c[0],4),0.03),0,0.07,0);
    put(g,box3(1.7,2.0,0.05,shade(c[0],-15)),0,1.02,-0.22)
      .material=texMat(shade(c[0],-15),"wood",0.75);
    var cols=[c[2],c[3],c[1],shade(c[2],-20),shade(c[0],-24),"#c94f7c","#5b8a72"];
    [0.16,0.66,1.16,1.66].forEach(function(y,ri){
      put(g,wbox3(1.7,0.07,0.46,shade(c[0],5),0.02),0,y,0);
      var by=y+0.035;
      if(ri===3){ /* 頂層：收納盒 + 小花瓶 + 橫放書 */
        put(g,fbox3(0.52,0.34,0.38,c[1],0.03),-0.52,by+0.17,0);
        put(g,rbox3(0.2,0.11,0.02,"#fff8ee",0.008),-0.52,by+0.18,0.2).castShadow=false;
        put(g,cyl3(0.035,0.035,0.03,c[3],12),-0.52,by+0.3,0.2,Math.PI/2).castShadow=false;
        bookStack3(g,0.28,by,0,[c[2],c[3],c[0]],3);
        flowerVase3(g,0.68,by,0,c,0.9);
      }else if(v===1&&ri===2){
        bookRow(g,7,1.0,by,0,cols);
        tinyPlant3(g,0.6,by,0,c[3],1.15);
      }else if(v===2&&ri===1){
        bookRow(g,6,0.85,by,0,cols);
        put(g,sph3(0.16,c[2]),0.5,by+0.26,0).material=texMat(c[2],"fabric",0.5);
        put(g,cyl3(0.1,0.14,0.09,c[3],16),0.5,by+0.045,0);
        put(g,rbox3(0.3,0.38,0.04,c[3],0.015),0.72,by+0.2,-0.08,-0.08,0.2);
        put(g,box3(0.24,0.32,0.015,c[1]),0.72,by+0.2,-0.055).castShadow=false;
      }else if(ri===0){
        bookRow(g,9,1.15,by,0,cols.slice(2).concat(cols));
        put(g,tbox3(0.4,0.36,0.38,c[2],"weave",0.03,0.92),0.58,by+0.18,0);
        put(g,cyl3(0.09,0.09,0.04,c[3],14),0.58,by+0.38,0).castShadow=false;
      }else bookRow(g,13,1.58,by,0,cols.slice(ri).concat(cols));
    });
    /* 櫃頂小盆栽垂葉 */
    tinyPlant3(g,-0.66,2.15,0,c[3],1.0);
    bookStack3(g,0.55,2.15,0,[c[3],c[2]],2);
    if(v===3){ /* 櫃頂三只花瓶：陶土、湖水綠、奶油白 */
      [["#c47b4a",-0.18,0.3],["#7fb3a3",0.02,0.38],["#fdf3e0",0.2,0.26]].forEach(function(vs){
        var pts=[];
        [[0.001,0],[0.075,0],[0.095,vs[2]*0.45],[0.05,vs[2]*0.82],[0.042,vs[2]]]
          .forEach(function(p){pts.push(new THREE.Vector2(p[0],p[1]))});
        put(g,mesh3(new THREE.LatheGeometry(pts,20),m3(vs[0],0.32)),vs[1],2.15,0);
      });
    }
    return g;
  },
  wardrobe:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(1.86,2.2,0.66,c[0],0.05),0,1.12,0);
    put(g,wbox3(1.98,0.11,0.76,shade(c[0],13),0.04),0,2.28,0);
    put(g,wbox3(1.92,0.09,0.72,shade(c[0],6),0.03),0,0.06,0);
    if(v===0){
      [-0.44,0.44].forEach(function(x){
        put(g,wbox3(0.82,1.98,0.05,shade(c[0],7),0.02),x,1.12,0.34);
        /* 門板線板 */
        put(g,box3(0.6,0.78,0.02,shade(c[0],-7)),x,1.58,0.375).castShadow=false;
        put(g,box3(0.52,0.7,0.02,shade(c[0],10)),x,1.58,0.385).castShadow=false;
        put(g,box3(0.6,0.78,0.02,shade(c[0],-7)),x,0.66,0.375).castShadow=false;
        put(g,box3(0.52,0.7,0.02,shade(c[0],10)),x,0.66,0.385).castShadow=false;
      });
      [-0.09,0.09].forEach(function(x){
        var knob=put(g,sph3(0.045,c[2]),x,1.12,0.41);
        knob.material=m3(c[2],0.3,{metalness:0.65});
      });
    }else{
      put(g,box3(1.6,1.9,0.04,shade(c[3],-10)),0,1.14,0.3)
        .material=texMat(shade(c[3],-10),"wood",0.8);
      put(g,cyl3(0.025,0.025,1.5,c[2],10),0,1.8,0.37,0,0,Math.PI/2)
        .material=m3(c[2],0.3,{metalness:0.7});
      [c[2],c[1],shade(c[2],26),c[0],c[3]].forEach(function(col,i){
        var x=-0.58+i*0.29;
        put(g,fbox3(0.24,0.94,0.08,col,0.035),x,1.28,0.37);
        put(g,cyl3(0.012,0.012,0.12,"#d8d2c4",6),x,1.82,0.37).castShadow=false;
      });
      put(g,wbox3(1.6,0.34,0.09,shade(c[0],8),0.02),0,0.34,0.35);
      put(g,sph3(0.04,c[2]),0,0.34,0.42).material=m3(c[2],0.3,{metalness:0.65});
    }
    legs4(g,1.7,0.52,0.08,c[3]);
    return g;
  },
  dresser:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(0.94,1.05,0.6,c[0],0.045),0,0.58,0);
    put(g,wbox3(1.0,0.06,0.66,shade(c[0],12),0.025),0,1.13,0);
    [0.88,0.58,0.28].forEach(function(y){
      put(g,wbox3(0.8,0.24,0.04,shade(c[0],8),0.02),0,y,0.31);
      put(g,box3(0.66,0.15,0.015,shade(c[0],-5)),0,y,0.335).castShadow=false;
      var knob=put(g,sph3(0.04,c[2]),0,y,0.37);
      knob.material=m3(c[2],0.3,{metalness:0.65});
    });
    if(v===1){
      var mir=mesh3(new THREE.CylinderGeometry(0.3,0.3,0.045,32),
        m3("#d9eef8",0.08,{metalness:0.9}));
      put(g,mir,0,1.56,-0.14,Math.PI/2);
      var ring=mesh3(new THREE.TorusGeometry(0.31,0.038,12,40),
        texMat(c[3],"wood",0.55));
      put(g,ring,0,1.56,-0.12);
      put(g,wbox3(0.07,0.36,0.07,c[3],0.02),0,1.27,-0.16);
      /* 梳妝小物 */
      [[-0.3,c[2],0.16],[-0.18,"#f6b8d0",0.11],[0.3,c[1],0.13]].forEach(function(b){
        put(g,cyl3(0.045,0.05,b[2],b[1],14),b[0],1.16+b[2]/2,0.12)
          .material=m3(b[1],0.2,{transparent:true,opacity:0.9});
        put(g,sph3(0.032,"#f5b84c"),b[0],1.19+b[2],0.12)
          .material=m3("#f5b84c",0.3,{metalness:0.7});
      });
    }else{
      flowerVase3(g,-0.26,1.16,-0.05,c,0.95);
      bookStack3(g,0.24,1.16,0.05,[c[3],c[2]],2);
      put(g,cyl3(0.09,0.11,0.03,c[2],18),0.02,1.18,0.2).castShadow=false;
    }
    legs4(g,0.8,0.46,0.08,c[3]);
    return g;
  },
  lamp:function(c,v,it){
    var g=new THREE.Group();
    put(g,cyl3(0.2,0.25,0.06,c[3],24),0,0.03,0).material=texMat(c[3],"wood",0.55);
    if(v===1){
      var curve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(0,0.04,0),new THREE.Vector3(0,0.95,0),
        new THREE.Vector3(0.14,1.42,0),new THREE.Vector3(0.42,1.56,0)]);
      put(g,mesh3(new THREE.TubeGeometry(curve,24,0.032,10),
        m3(c[3],0.35,{metalness:0.55})));
      var sh=mesh3(new THREE.ConeGeometry(0.22,0.27,26,1,true),
        texMat(c[2],"weave",0.85,{side:THREE.DoubleSide,
          emissive:new THREE.Color(c[2]),emissiveIntensity:0.45}));
      put(g,sh,0.47,1.5,0,0,0,0.7);
      put(g,sph3(0.07,"#fff3cf"),0.53,1.43,0).material=glowMat("#fff3cf",1.6);
      glowSprite(g,0.53,1.42,0.05,0.95,"#ffd9a0",0.5);
    }else{
      put(g,cyl3(0.03,0.03,1.34,c[3],12),0,0.72,0)
        .material=m3(c[3],0.35,{metalness:0.55});
      if(v===3){ /* 藤編圓筒燈罩 */
        var drum=mesh3(new THREE.CylinderGeometry(0.27,0.27,0.52,28,1,true),
          texMat(c[1],"weave",0.9,{side:THREE.DoubleSide,
            emissive:new THREE.Color("#ffd9a0"),emissiveIntensity:0.38}));
        put(g,drum,0,1.6,0);
        [1.34,1.86].forEach(function(y){
          var rim3=mesh3(new THREE.TorusGeometry(0.27,0.02,8,34),
            texMat(shade(c[0],-16),"weave",0.9));
          put(g,rim3,0,y,0,Math.PI/2);rim3.castShadow=false;
        });
        for(var wi=0;wi<10;wi++){
          var wa=wi/10*Math.PI*2;
          put(g,cyl3(0.011,0.011,0.52,shade(c[0],-20),6),
            Math.cos(wa)*0.272,1.6,Math.sin(wa)*0.272).castShadow=false;
        }
        put(g,sph3(0.09,"#fff3cf"),0,1.56,0).material=glowMat("#fff3cf",1.6);
        glowSprite(g,0,1.56,0.08,1.2,"#ffd9a0",0.5);
      }else if(v===2){
        var paper=cyl3(0.25,0.25,0.64,c[1],26);
        paper.material=texMat(c[1],"fabric",0.9,
          {emissive:new THREE.Color(c[1]),emissiveIntensity:0.5});
        put(g,paper,0,1.62,0);
        put(g,sph3(0.25,c[1]),0,1.94,0).scale.y=0.42;
        [1.42,1.62,1.82].forEach(function(y){
          var rib=mesh3(new THREE.TorusGeometry(0.252,0.012,6,32),
            m3(shade(c[1],-18),0.8));
          put(g,rib,0,y,0,Math.PI/2);rib.castShadow=false;
        });
        glowSprite(g,0,1.62,0.08,1.25,"#ffe3b3",0.45);
      }else{
        var sh2=mesh3(new THREE.CylinderGeometry(0.21,0.31,0.46,28,1,true),
          texMat(c[1],"weave",0.88,{side:THREE.DoubleSide,
            emissive:new THREE.Color(c[1]),emissiveIntensity:0.42}));
        put(g,sh2,0,1.58,0);
        var rim=mesh3(new THREE.TorusGeometry(0.31,0.018,8,34),
          texMat(shade(c[1],-14),"weave",0.88));
        put(g,rim,0,1.35,0,Math.PI/2);rim.castShadow=false;
        put(g,sph3(0.09,"#fff3cf"),0,1.5,0).material=glowMat("#fff3cf",1.6);
        glowSprite(g,0,1.5,0.08,1.15,"#ffd9a0",0.5);
        for(var bi=0;bi<5;bi++)
          put(g,sph3(0.016,c[3]),0.3,1.3-bi*0.045,0).castShadow=false;
      }
    }
    addPointLight(g,0,1.5,0,"#ffd9a0",5.5,4.2);
    void it;
    return g;
  },
  plant:function(c,v){
    var g=new THREE.Group();
    put(g,cyl3(0.32,0.36,0.05,shade(c[3],-8),24),0,0.025,0).castShadow=false;
    var pot=put(g,cyl3(0.28,0.21,0.42,c[3],24),0,0.26,0);
    pot.material=texMat(c[3],"fabric",0.82);
    put(g,cyl3(0.31,0.31,0.1,shade(c[3],15),24),0,0.49,0)
      .material=texMat(shade(c[3],15),"fabric",0.82);
    put(g,cyl3(0.25,0.25,0.045,"#5b4632",24),0,0.53,0).castShadow=false;
    for(var i=0;i<9;i++)
      put(g,sph3(0.03,i%2?"#7a5f45":"#4a3828"),
        Math.cos(i*2.4)*0.16,0.56,Math.sin(i*2.4)*0.16).scale.y=0.55;
    var top=new THREE.Group();top.position.y=0.54;g.add(top);
    plantTop(top,c,v,1.22);
    if(R3)R3.anims.push({kind:"sway",obj:top,phase:Math.random()*6});
    return g;
  },
  rug:function(c,v){
    var g=new THREE.Group();
    if(v===3){ /* 雛菊圓地毯 */
      var disc=put(g,cyl3(0.97,0.97,0.04,c[0],44),0,0.02,0);
      disc.material=texMat(c[0],"knit",0.97);disc.castShadow=false;
      var pat3=canvasTex(448,448,function(g2){
        g2.clearRect(0,0,448,448);
        g2.fillStyle=c[0];g2.beginPath();g2.arc(224,224,222,0,7);g2.fill();
        g2.strokeStyle=shade(c[3],4);g2.lineWidth=5;g2.setLineDash([10,9]);
        g2.beginPath();g2.arc(224,224,196,0,7);g2.stroke();g2.setLineDash([]);
        g2.strokeStyle=shade(c[2],-6);g2.lineWidth=4;
        g2.beginPath();g2.arc(224,224,168,0,7);g2.stroke();
        for(var k=0;k<12;k++){
          var a=k/12*Math.PI*2;
          g2.fillStyle="#ffffff";g2.beginPath();
          g2.ellipse(224+Math.cos(a)*104,224+Math.sin(a)*104,58,30,a,0,7);
          g2.fill();
          g2.strokeStyle="rgba(190,170,140,.5)";g2.lineWidth=2.4;g2.stroke();
        }
        g2.fillStyle=c[2];g2.beginPath();g2.arc(224,224,52,0,7);g2.fill();
        g2.strokeStyle=shade(c[2],-18);g2.lineWidth=4;
        g2.beginPath();g2.arc(224,224,52,0,7);g2.stroke();
        g2.fillStyle="rgba(160,120,60,.55)";
        for(var di=0;di<26;di++){
          g2.beginPath();
          g2.arc(224+Math.cos(di*2.4)*(14+(di%4)*9),
                 224+Math.sin(di*2.4)*(14+(di%4)*9),3.4,0,7);g2.fill();
        }
        g2.globalAlpha=0.06;g2.fillStyle="#6b5a48";
        for(var gi=0;gi<1400;gi++)g2.fillRect((gi*53)%448,(gi*97)%448,2.6,1.6);
        g2.globalAlpha=1;
      });
      var top3=mesh3(new THREE.CircleGeometry(0.965,44),
        new THREE.MeshStandardMaterial({map:pat3,roughness:0.97,transparent:true,
          bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.3}));
      top3.material.envMapIntensity=0.42;
      top3.rotation.x=-Math.PI/2;top3.position.y=0.043;
      top3.castShadow=false;top3.receiveShadow=true;
      g.add(top3);
      return g;
    }
    var base=put(g,fbox3(1.94,0.045,1.94,c[0],0.02),0,0.023,0);
    base.castShadow=false;
    /* 圖案面：邊框 + 中央雛菊圓紋（參考圖的圓地毯味道） */
    var pat=canvasTex(384,384,function(g2){
      g2.fillStyle=shade(c[1],-5);g2.fillRect(0,0,384,384);
      g2.strokeStyle=shade(c[0],-16);g2.lineWidth=17;g2.strokeRect(14,14,356,356);
      g2.strokeStyle=c[2];g2.lineWidth=5;g2.strokeRect(38,38,308,308);
      g2.fillStyle=c[2];
      for(var i=0;i<12;i++){
        var t=i/12;
        g2.beginPath();g2.arc(38+t*308,38,4.5,0,7);g2.fill();
        g2.beginPath();g2.arc(38+t*308,346,4.5,0,7);g2.fill();
        g2.beginPath();g2.arc(38,38+t*308,4.5,0,7);g2.fill();
        g2.beginPath();g2.arc(346,38+t*308,4.5,0,7);g2.fill();
      }
      if(v===1){
        g2.save();g2.translate(192,192);g2.rotate(Math.PI/4);
        g2.strokeStyle=c[2];g2.lineWidth=9;g2.strokeRect(-92,-92,184,184);
        g2.strokeStyle=c[0];g2.lineWidth=4;g2.strokeRect(-70,-70,140,140);
        g2.restore();
        g2.fillStyle=c[2];g2.beginPath();g2.arc(192,192,17,0,7);g2.fill();
      }else if(v===2){
        [[110,110],[274,110],[110,274],[274,274],[192,192]].forEach(function(pn){
          for(var k=0;k<6;k++){
            g2.fillStyle=c[0];g2.beginPath();
            g2.ellipse(pn[0]+Math.cos(k*1.047)*24,pn[1]+Math.sin(k*1.047)*24,
              17,10,k*1.047,0,7);g2.fill();
          }
          g2.fillStyle=c[2];g2.beginPath();g2.arc(pn[0],pn[1],12,0,7);g2.fill();
        });
      }else{
        for(var k2=0;k2<12;k2++){
          var a=k2/12*Math.PI*2;
          g2.fillStyle=k2%2?c[0]:shade(c[0],22);
          g2.beginPath();
          g2.ellipse(192+Math.cos(a)*76,192+Math.sin(a)*76,44,21,a,0,7);
          g2.fill();
        }
        g2.fillStyle=shade(c[2],18);g2.beginPath();g2.arc(192,192,42,0,7);g2.fill();
        g2.strokeStyle=c[2];g2.lineWidth=5;
        g2.beginPath();g2.arc(192,192,52,0,7);g2.stroke();
      }
      g2.globalAlpha=0.06;g2.fillStyle="#6b5a48";
      for(var gi=0;gi<1600;gi++)g2.fillRect((gi*53)%384,(gi*97)%384,2.6,1.6);
      g2.globalAlpha=1;
    });
    var top=mesh3(new THREE.PlaneGeometry(1.9,1.9),
      new THREE.MeshStandardMaterial({map:pat,roughness:0.96,
        bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.3}));
    top.material.envMapIntensity=0.42;
    top.rotation.x=-Math.PI/2;top.position.y=0.049;
    top.castShadow=false;top.receiveShadow=true;
    g.add(top);
    /* 流蘇 */
    for(var fi=0;fi<13;fi++){
      var fx=-0.84+fi*0.14;
      put(g,box3(0.035,0.016,0.13,c[1]),fx,0.02,1.02).castShadow=false;
      put(g,box3(0.035,0.016,0.13,c[1]),fx,0.02,-1.02).castShadow=false;
    }
    return g;
  },
  tv:function(c,v,it){
    var g=new THREE.Group();
    put(g,wbox3(1.86,0.52,0.56,c[0],0.045),0,0.32,0);
    put(g,wbox3(1.92,0.06,0.62,shade(c[0],12),0.025),0,0.6,0);
    [-0.46,0.46].forEach(function(x){
      put(g,wbox3(0.8,0.36,0.04,shade(c[0],9),0.02),x,0.32,0.29);
      put(g,box3(0.64,0.24,0.015,shade(c[0],-4)),x,0.32,0.315).castShadow=false;
      var knob=put(g,sph3(0.035,c[3]),x+(x<0?0.3:-0.3),0.32,0.34);
      knob.material=m3(c[3],0.3,{metalness:0.6});
    });
    legs4(g,1.7,0.42,0.08,c[3]);
    if(v===1){
      put(g,wbox3(1.06,0.78,0.5,c[3],0.09),-0.16,1.02,-0.02);
      var scr=mesh3(new THREE.PlaneGeometry(0.66,0.54),
        new THREE.MeshStandardMaterial({map:screenTexture(it,false),
          emissive:0xffffff,emissiveIntensity:0.42,roughness:0.3}));
      scr.material.emissiveMap=scr.material.map;
      put(g,scr,-0.34,1.04,0.24);
      put(g,rbox3(0.74,0.62,0.03,shade(c[3],-14),0.03),-0.34,1.04,0.225);
      [1.18,0.94].forEach(function(y,i){
        var dial=put(g,cyl3(0.07,0.07,0.05,i?c[1]:c[2],18),0.22,y,0.24,Math.PI/2);
        dial.material=m3(i?c[1]:c[2],0.35,{metalness:0.4});
        put(g,box3(0.016,0.09,0.02,"#fff8ee"),0.22,y,0.27,0,0,i?0.8:-0.5).castShadow=false;
      });
      for(var gi=0;gi<4;gi++)
        put(g,box3(0.16,0.018,0.015,shade(c[3],-22)),0.22,0.76+gi*0.045,0.24).castShadow=false;
      put(g,cyl3(0.013,0.013,0.74,c[3],6),-0.42,1.72,-0.05,0,0,0.6)
        .material=m3(c[3],0.3,{metalness:0.7});
      put(g,cyl3(0.013,0.013,0.74,c[3],6),-0.02,1.72,-0.05,0,0,-0.6)
        .material=m3(c[3],0.3,{metalness:0.7});
      put(g,sph3(0.03,c[2]),-0.64,2.02,-0.05).castShadow=false;
      put(g,sph3(0.03,c[2]),0.2,2.02,-0.05).castShadow=false;
    }else{
      put(g,rbox3(1.62,0.94,0.07,"#23232e",0.025),0,1.16,-0.08);
      var scr2=mesh3(new THREE.PlaneGeometry(1.5,0.82),
        new THREE.MeshStandardMaterial({map:screenTexture(it,false),
          emissive:0xffffff,emissiveIntensity:0.45,roughness:0.28}));
      scr2.material.emissiveMap=scr2.material.map;
      put(g,scr2,0,1.16,-0.04);
      put(g,box3(0.1,0.14,0.08,"#23232e"),0,0.66,-0.08);
      put(g,rbox3(0.72,0.07,0.11,"#2b2b36",0.03),-0.3,0.67,0.14);
      for(var di=0;di<6;di++)
        put(g,sph3(0.016,c[2]),-0.58+di*0.11,0.67,0.2).castShadow=false;
      tinyPlant3(g,0.72,0.63,0.1,c[3],0.85);
      put(g,rbox3(0.16,0.03,0.06,"#23232e",0.012),0.34,0.65,0.18,0,0.4);
    }
    return g;
  },
  mirror:function(c,v){
    var g=new THREE.Group();
    var glassTex=canvasTex(192,256,function(g2){
      var gr=g2.createLinearGradient(0,0,192,256);
      gr.addColorStop(0,"#eaf6fb");gr.addColorStop(0.45,"#c8e4f0");
      gr.addColorStop(0.55,"#e2f2f8");gr.addColorStop(1,"#b9d9e8");
      g2.fillStyle=gr;g2.fillRect(0,0,192,256);
      g2.fillStyle="rgba(255,255,255,.5)";
      g2.beginPath();g2.moveTo(30,256);g2.lineTo(110,0);g2.lineTo(146,0);
      g2.lineTo(66,256);g2.closePath();g2.fill();
      g2.fillStyle="rgba(255,255,255,.28)";
      g2.beginPath();g2.moveTo(96,256);g2.lineTo(166,0);g2.lineTo(182,0);
      g2.lineTo(112,256);g2.closePath();g2.fill();
    });
    var mirMat=new THREE.MeshStandardMaterial({map:glassTex,roughness:0.12,metalness:0.55});
    mirMat.envMapIntensity=0.9;
    if(v===1){
      put(g,wbox3(0.8,1.08,0.06,c[3],0.05),0,0,0);
      var m1=mesh3(new THREE.PlaneGeometry(0.66,0.94),mirMat);
      put(g,m1,0,0,0.04);
      var arch=mesh3(new THREE.CylinderGeometry(0.4,0.4,0.06,28,1,false,0,Math.PI),
        texMat(c[3],"wood",0.55));
      put(g,arch,0,0.54,0,Math.PI/2,0,0);
      var archM=mesh3(new THREE.CircleGeometry(0.33,28,0,Math.PI),mirMat);
      put(g,archM,0,0.54,0.04);
      put(g,sph3(0.05,c[2]),0,0.98,0.05).material=m3(c[2],0.3,{metalness:0.65});
    }else{
      var m2=mesh3(new THREE.CircleGeometry(0.42,36),mirMat);
      put(g,m2,0,0,0.02);
      var ring=mesh3(new THREE.TorusGeometry(0.43,0.045,12,44),
        texMat(c[2],"wood",0.45));
      put(g,ring,0,0,0.02);
      var ring2=mesh3(new THREE.TorusGeometry(0.385,0.014,8,44),
        m3("#e8cf9a",0.3,{metalness:0.7}));
      put(g,ring2,0,0,0.035);ring2.castShadow=false;
      put(g,sph3(0.045,c[2]),0,0.5,0.03).material=m3(c[2],0.3,{metalness:0.65});
    }
    return g;
  },
  painting:function(c,v,it){
    var g=new THREE.Group();
    put(g,wbox3(0.84,1.04,0.07,c[3],0.025),0,0,0);
    put(g,box3(0.74,0.94,0.02,"#e8cf9a"),0,0,0.035)
      .material=m3("#e8cf9a",0.35,{metalness:0.55});
    put(g,box3(0.7,0.9,0.015,"#fffaf0"),0,0,0.045).castShadow=false;
    var art=mesh3(new THREE.PlaneGeometry(0.6,0.8),
      new THREE.MeshStandardMaterial({map:paintingTexture(it),roughness:0.85,
        bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.18}));
    art.material.envMapIntensity=0.42;
    art.castShadow=false;
    put(g,art,0,0,0.056);
    return g;
  },
  clock:function(c,v){
    var g=new THREE.Group();
    if(v===1){
      put(g,wbox3(0.56,0.74,0.16,c[3],0.04),0,0.08,0);
      var roof=cone3(0.48,0.36,c[0],4);
      roof.material=texMat(c[0],"wood",0.65);
      put(g,roof,0,0.62,0,0,Math.PI/4).scale.z=0.52;
      put(g,cyl3(0.185,0.185,0.05,c[2],28),0,0.2,0.09,Math.PI/2);
      put(g,cyl3(0.16,0.16,0.03,"#fff8ee",28),0,0.2,0.11,Math.PI/2);
      for(var i=0;i<12;i++){
        var a=i/12*Math.PI*2;
        put(g,sph3(i%3?0.011:0.017,c[3]),
          Math.sin(a)*0.125,0.2+Math.cos(a)*0.125,0.13).castShadow=false;
      }
      put(g,box3(0.03,0.11,0.02,"#33254d"),0.02,0.24,0.14,0,0,-0.6);
      put(g,box3(0.025,0.14,0.02,c[2]),-0.035,0.23,0.14,0,0,1.0);
      put(g,rbox3(0.16,0.2,0.04,c[0],0.02),0,-0.18,0.09);
      var pend=put(g,cyl3(0.07,0.07,0.04,c[2],20),0,-0.44,0.06,Math.PI/2);
      pend.material=m3(c[2],0.3,{metalness:0.65});
      if(R3)R3.anims.push({kind:"pendulum",obj:pend,base:0});
      put(g,box3(0.022,0.3,0.02,c[3]),0,-0.28,0.05);
      [-0.16,0.16].forEach(function(x){
        put(g,cyl3(0.035,0.045,0.2,c[2],12),x,-0.36,0.05)
          .material=m3(c[2],0.35,{metalness:0.55});
      });
    }else{
      var rim=put(g,cyl3(0.45,0.45,0.09,c[0],36),0,0,0,Math.PI/2);
      rim.material=texMat(c[0],"wood",0.55);
      put(g,cyl3(0.39,0.39,0.035,"#fff8ee",36),0,0,0.04,Math.PI/2);
      for(var i2=0;i2<12;i2++){
        var a2=i2/12*Math.PI*2;
        if(i2%3===0)
          put(g,box3(0.028,0.07,0.015,c[3]),
            Math.sin(a2)*0.315,Math.cos(a2)*0.315,0.065,0,0,-a2).castShadow=false;
        else
          put(g,sph3(0.017,shade(c[3],18)),
            Math.sin(a2)*0.315,Math.cos(a2)*0.315,0.065).castShadow=false;
      }
      put(g,box3(0.04,0.22,0.02,"#33254d"),0.045,0.085,0.075,0,0,-0.5);
      put(g,box3(0.03,0.31,0.02,c[2]),-0.075,0.05,0.08,0,0,1.05);
      if(v===2)put(g,box3(0.014,0.34,0.012,"#c94f4f"),0.09,-0.06,0.082,0,0,2.2)
        .castShadow=false;
      put(g,sph3(0.04,c[2]),0,0,0.09).material=m3(c[2],0.3,{metalness:0.6});
      var glass=mesh3(new THREE.CircleGeometry(0.38,36),
        new THREE.MeshStandardMaterial({color:new THREE.Color("#ffffff"),
          roughness:0.06,metalness:0,transparent:true,opacity:0.13}));
      glass.castShadow=false;
      put(g,glass,0,0,0.085);
    }
    return g;
  },
  window:function(c,v){
    var g=new THREE.Group();
    var glass=mesh3(new THREE.PlaneGeometry(0.98,1.3),
      new THREE.MeshStandardMaterial({map:skyTexture(),emissive:0xffffff,
        emissiveIntensity:0.38,roughness:0.3}));
    glass.material.emissiveMap=glass.material.map;
    glass.castShadow=false;
    put(g,glass,0,0,0.01);
    var fc=v===2?c[3]:"#fff8ee";
    put(g,wbox3(1.14,0.1,0.1,fc,0.03),0,0.7,0.03);
    put(g,wbox3(1.24,0.1,0.2,fc,0.03),0,-0.7,0.07);
    put(g,wbox3(0.1,1.44,0.1,fc,0.03),-0.55,0,0.03);
    put(g,wbox3(0.1,1.44,0.1,fc,0.03),0.55,0,0.03);
    put(g,box3(0.055,1.3,0.06,fc),0,0,0.04);
    put(g,box3(0.98,0.055,0.06,fc),0,0.12,0.04);
    if(v===2){ /* 落地窗格：再加兩支直櫺 */
      put(g,box3(0.04,1.3,0.05,fc),-0.27,0,0.035).castShadow=false;
      put(g,box3(0.04,1.3,0.05,fc),0.27,0,0.035).castShadow=false;
      put(g,box3(0.98,0.04,0.05,fc),0,-0.34,0.035).castShadow=false;
    }
    if(v===1){
      var arch=mesh3(new THREE.TorusGeometry(0.55,0.06,10,30,Math.PI),
        texMat("#fff8ee","wood",0.6));
      put(g,arch,0,0.7,0.03);
    }
    /* 波浪紗簾 + 束帶 + 窗台小盆栽 */
    [-0.66,0.66].forEach(function(x){
      var cur=curtainMesh(0.34,1.62,shade(c[2],34),0.94);
      put(g,cur,x,0.02,0.14);
      var tie=mesh3(new THREE.TorusGeometry(0.1,0.028,8,20),
        texMat(c[0],"fabric",0.9));
      put(g,tie,x,-0.24,0.16,Math.PI/2-0.35);
      tie.scale.set(1,1,1.5);tie.castShadow=false;
    });
    put(g,cyl3(0.028,0.028,1.72,c[3],10),0,0.88,0.15,0,0,Math.PI/2)
      .material=m3(c[3],0.35,{metalness:0.55});
    [-0.9,0.9].forEach(function(x){
      put(g,sph3(0.055,c[2]),x,0.88,0.15)
        .material=m3(c[2],0.3,{metalness:0.6});
    });
    tinyPlant3(g,-0.34,-0.65,0.1,c[3],0.78);
    bookStack3(g,0.36,-0.65,0.08,[c[0],c[2]],2);
    return g;
  },
  sign:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(0.96,0.96,0.06,shade(c[3],-4),0.08),0,0,0);
    put(g,box3(0.84,0.84,0.02,shade(c[3],-20)),0,0,0.035).castShadow=false;
    var shape=new THREE.Shape();
    if(v===0){
      shape.moveTo(0,-0.3);
      shape.bezierCurveTo(-0.52,0.02,-0.34,0.42,-0.14,0.42);
      shape.bezierCurveTo(-0.04,0.42,0,0.34,0,0.28);
      shape.bezierCurveTo(0,0.34,0.04,0.42,0.14,0.42);
      shape.bezierCurveTo(0.34,0.42,0.52,0.02,0,-0.3);
    }else{
      for(var i=0;i<10;i++){
        var a=-Math.PI/2+i*Math.PI/5,r=i%2?0.19:0.42;
        var px=Math.cos(a)*r,py=Math.sin(a)*r;
        if(i)shape.lineTo(px,py);else shape.moveTo(px,py);
      }
      shape.closePath();
    }
    var neon=mesh3(new THREE.ExtrudeGeometry(shape,{depth:0.05,bevelEnabled:true,
      bevelThickness:0.02,bevelSize:0.02,bevelSegments:2}),glowMat(c[2],1.6));
    neon.castShadow=false;
    put(g,neon,0,0,0.05);
    glowSprite(g,0,0.02,0.22,1.5,c[2],0.4);
    if(R3)R3.anims.push({kind:"neon",mat:neon.material});
    addPointLight(g,0,0,0.4,c[2],3.2,3.2);
    return g;
  },
  wallshelf:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(1.04,0.07,0.36,c[0],0.025),0,-0.24,0.15);
    [-0.4,0.4].forEach(function(x){
      put(g,wbox3(0.06,0.26,0.28,c[3],0.02),x,-0.39,0.11);
      var brace=put(g,cyl3(0.022,0.022,0.34,c[3],8),x,-0.38,0.16,0.85);
      brace.castShadow=false;
    });
    if(v===1){
      tinyPlant3(g,-0.32,-0.2,0.15,c[3],1.05);
      var br1=new THREE.Group();br1.position.x=0.08;g.add(br1);
      bookRow(br1,4,0.4,-0.2,0.15,[c[2],c[1],c[3]]);
      flowerVase3(g,0.42,-0.2,0.15,c,0.72);
    }else{
      var br2=new THREE.Group();br2.position.x=-0.14;g.add(br2);
      bookRow(br2,6,0.72,-0.2,0.15,[c[2],c[3],c[1],shade(c[2],-18)]);
      put(g,rbox3(0.24,0.3,0.035,c[3],0.015),0.38,-0.04,0.1,-0.06,0.15);
      put(g,box3(0.18,0.24,0.012,c[1]),0.38,-0.04,0.125).castShadow=false;
    }
    return g;
  },
  chandelier:function(c,v){
    var g=new THREE.Group();
    put(g,cyl3(0.025,0.025,0.85,c[3],8),0,0.62,0)
      .material=m3(c[3],0.35,{metalness:0.6});
    put(g,cyl3(0.09,0.13,0.09,c[2],18),0,1.02,0)
      .material=m3(c[2],0.3,{metalness:0.65});
    put(g,sph3(0.11,c[2]),0,0.16,0).material=glowMat(c[2],0.9);
    var ring=mesh3(new THREE.TorusGeometry(0.42,0.04,12,44),
      m3(c[2],0.3,{metalness:0.65}));
    put(g,ring,0,0,0,Math.PI/2);
    var ring2=mesh3(new THREE.TorusGeometry(0.27,0.028,10,36),
      m3(c[2],0.3,{metalness:0.65}));
    put(g,ring2,0,0.24,0,Math.PI/2);
    for(var i=0;i<8;i++){
      var a=i/8*Math.PI*2,x=Math.cos(a)*0.42,z=Math.sin(a)*0.42;
      put(g,cyl3(0.028,0.034,0.13,"#fff6e8",12),x,0.08,z).castShadow=false;
      var bulb=put(g,sph3(0.05,"#fff3cf"),x,0.19,z);
      bulb.material=glowMat("#fff3cf",1.7);bulb.castShadow=false;
      glowSprite(g,x,0.2,z,0.42,"#ffe3b3",0.42);
      var cry=put(g,cone3(0.045,0.17,"#e8f4ff",6),x,-0.17,z,Math.PI);
      cry.material=m3("#e8f4ff",0.12,{metalness:0.25,transparent:true,opacity:0.88});
      cry.castShadow=false;
    }
    for(var j=0;j<6;j++){
      var a2=j/6*Math.PI*2+0.4;
      var cry2=put(g,cone3(0.036,0.13,"#e8f4ff",6),
        Math.cos(a2)*0.27,0.08,Math.sin(a2)*0.27,Math.PI);
      cry2.material=m3("#e8f4ff",0.12,{metalness:0.25,transparent:true,opacity:0.88});
      cry2.castShadow=false;
    }
    glowSprite(g,0,0.08,0,1.5,"#ffe3b3",0.32);
    addPointLight(g,0,0.05,0,"#ffe3b3",7,5.5);
    void v;
    return g;
  },
  plush:function(c,v){
    var g=new THREE.Group();
    var body=put(g,sph3(0.34,c[0]),0,0.36,0);
    body.material=texMat(c[0],"fabric",0.97);body.scale.set(1,0.95,0.9);
    var belly=put(g,sph3(0.2,c[1]),0,0.3,0.24);
    belly.material=texMat(c[1],"fabric",0.97);belly.scale.set(1,1.05,0.55);
    if(v===0){
      [-0.22,0.22].forEach(function(x){
        var ear=put(g,cone3(0.13,0.27,c[0],16),x,0.72,0,0,0,x>0?-0.25:0.25);
        ear.material=texMat(c[0],"fabric",0.97);
        put(g,cone3(0.07,0.16,c[2],12),x,0.7,0.05,0,0,x>0?-0.25:0.25)
          .material=texMat(c[2],"fabric",0.97);
      });
    }else if(v===1){
      [-0.26,0.26].forEach(function(x){
        put(g,sph3(0.13,c[0]),x,0.66,0).material=texMat(c[0],"fabric",0.97);
        put(g,sph3(0.07,c[2]),x,0.66,0.08).material=texMat(c[2],"fabric",0.97);
      });
    }else{
      [-0.15,0.15].forEach(function(x){
        var ear2=put(g,sph3(0.11,c[0]),x,0.88,0);
        ear2.material=texMat(c[0],"fabric",0.97);ear2.scale.set(0.65,2.1,0.65);
        var inner=put(g,sph3(0.06,c[2]),x,0.88,0.05);
        inner.material=texMat(c[2],"fabric",0.97);inner.scale.set(0.6,1.9,0.5);
      });
    }
    [-0.12,0.12].forEach(function(x){
      put(g,sph3(0.045,"#33254d"),x,0.46,0.3).material=m3("#33254d",0.25);
      put(g,sph3(0.016,"#ffffff"),x-0.015,0.485,0.335).castShadow=false;
    });
    put(g,sph3(0.05,shade(c[2],-12)),0,0.38,0.32).scale.set(1.2,0.8,0.7);
    [-0.22,0.22].forEach(function(x){
      var cheek=put(g,sph3(0.075,c[2]),x,0.36,0.26);
      cheek.material=texMat(c[2],"fabric",0.97);cheek.scale.set(1,0.65,0.5);
      var arm=put(g,sph3(0.13,c[0]),x*1.55,0.3,0.08);
      arm.material=texMat(c[0],"fabric",0.97);arm.scale.set(0.7,1.25,0.7);
      var foot=put(g,sph3(0.14,c[0]),x*0.82,0.08,0.24);
      foot.material=texMat(c[0],"fabric",0.97);foot.scale.set(1,0.55,1.25);
      put(g,sph3(0.05,c[2]),x*0.82,0.1,0.37).scale.set(1,0.7,0.4);
    });
    /* 蝴蝶結 */
    [-0.07,0.07].forEach(function(x){
      var wing=put(g,cone3(0.07,0.13,c[2],10),0.2+x,0.64,0.2,0,0,x>0?-1.25:1.25);
      wing.material=texMat(c[2],"fabric",0.95);wing.castShadow=false;
    });
    put(g,sph3(0.04,shade(c[2],-18)),0.2,0.64,0.22).castShadow=false;
    return g;
  },
  vase:function(c,v,it){
    var g=new THREE.Group();
    if(it&&it.theme===9&&v===0){
      put(g,wbox3(0.44,0.1,0.44,c[3],0.03),0,0.05,0);
      put(g,cyl3(0.2,0.27,0.16,c[3],22),0,0.17,0)
        .material=m3(c[3],0.35,{metalness:0.5});
      var ball=mesh3(new THREE.SphereGeometry(0.3,32,24),
        new THREE.MeshPhysicalMaterial({color:new THREE.Color(shade(c[2],30)),
          roughness:0.06,metalness:0,transparent:true,opacity:0.6,
          emissive:new THREE.Color(c[2]),emissiveIntensity:0.35}));
      ball.material.envMapIntensity=0.9;
      put(g,ball,0,0.54,0);
      put(g,sph3(0.07,"#ffffff"),-0.1,0.66,0.22).material=glowMat("#ffffff",0.9);
      glowSprite(g,0,0.54,0.1,0.95,c[2],0.35);
      if(R3)R3.anims.push({kind:"crystal",mat:ball.material});
      return g;
    }
    var pts=[];
    [[0.001,0],[0.19,0],[0.245,0.14],[0.17,0.34],[0.105,0.44],[0.125,0.55]].forEach(function(p){
      pts.push(new THREE.Vector2(p[0],p[1]));
    });
    var vaseMesh=put(g,mesh3(new THREE.LatheGeometry(pts,28),m3(c[0],0.24)));
    vaseMesh.material.envMapIntensity=0.85;
    var band=mesh3(new THREE.TorusGeometry(0.125,0.016,8,28),
      m3("#e8cf9a",0.3,{metalness:0.65}));
    put(g,band,0,0.52,0,Math.PI/2);band.castShadow=false;
    var cols=v===1?[shade(c[2],30),c[1],"#e8dcc8"]:[c[2],"#ffffff",shade(c[2],-14)];
    [[-0.17,0.9,0.02],[0.02,1.02,-0.05],[0.19,0.88,0.06],[0.1,0.78,0.14]].forEach(function(p,i){
      put(g,cyl3(0.016,0.02,0.46,"#5b9a68",8),p[0]*0.45,0.68,p[2]*0.5,0,0,-p[0]*0.85)
        .castShadow=false;
      for(var k=0;k<6;k++){
        var pet=put(g,sph3(0.062,cols[i%3]),
          p[0]+Math.cos(k*1.047)*0.07,p[1]+Math.sin(k*1.047)*0.07,p[2]+0.03);
        pet.material=texMat(cols[i%3],"fabric",0.85);
        pet.scale.z=0.55;pet.castShadow=false;
      }
      put(g,sph3(0.05,"#f9d976"),p[0],p[1],p[2]+0.065).castShadow=false;
      var leaf=put(g,sph3(0.09,"#6fae7c"),p[0]*0.6,0.66,p[2]+0.06,0.4,0,p[0]>0?-0.9:0.9);
      leaf.scale.set(0.45,1.3,0.18);leaf.castShadow=false;
    });
    return g;
  },
  books:function(c,v){
    var g=new THREE.Group();
    var cols=[c[0],c[2],c[3],c[1]];
    for(var i=0;i<4;i++){
      var w=0.62-i*0.05,d=0.46-i*0.03,ry=(i-1.5)*0.16;
      var bk=put(g,rbox3(w,0.11,d,cols[i],0.02),
        (i%2?0.03:-0.03),0.06+i*0.115,0,0,ry);
      bk.material=texMat(cols[i],"fabric",0.82);
      var pages=put(g,box3(w-0.06,0.082,0.016,"#fff6e4"),
        (i%2?0.03:-0.03),0.06+i*0.115,d/2+0.002,0,ry);
      pages.castShadow=false;
      put(g,box3(0.02,0.07,d-0.08,"#e8cf9a"),
        (i%2?0.03:-0.03)-w/2+0.035,0.06+i*0.115,0,0,ry).castShadow=false;
    }
    put(g,box3(0.045,0.3,0.012,c[2]),0.12,0.42,0.2,0.25,0.2).castShadow=false;
    if(v===1){
      put(g,sph3(0.09,c[2]),0.1,0.56,0).material=texMat(c[2],"fabric",0.5);
      put(g,cyl3(0.05,0.07,0.04,c[3],14),0.1,0.5,0).castShadow=false;
    }else{
      var open=put(g,rbox3(0.34,0.04,0.26,"#fff8ee",0.012),0,0.55,0,0,0.3);
      open.castShadow=false;
      for(var li=0;li<4;li++)
        put(g,box3(0.12,0.006,0.016,"#b9a88e"),-0.08,0.575,-0.07+li*0.045,0,0.3)
          .castShadow=false;
    }
    return g;
  },
  candle:function(c,v){
    var g=new THREE.Group();
    if(v===1){
      put(g,cyl3(0.2,0.24,0.06,c[3],22),0,0.03,0)
        .material=m3(c[3],0.35,{metalness:0.55});
      put(g,cyl3(0.035,0.055,0.34,c[3],14),0,0.22,0)
        .material=m3(c[3],0.35,{metalness:0.55});
      put(g,cyl3(0.11,0.14,0.05,c[3],20),0,0.42,0)
        .material=m3(c[3],0.35,{metalness:0.55});
      var wax=put(g,cyl3(0.085,0.095,0.34,"#fff6e8",20),0,0.62,0);
      wax.material=texMat("#fff6e8","fabric",0.55);
      put(g,sph3(0.04,"#fff6e8"),0.07,0.72,0.03).scale.set(0.6,1.5,0.6);
    }else{
      var jar=put(g,cyl3(0.175,0.19,0.5,c[0],24),0,0.25,0);
      jar.material=new THREE.MeshPhysicalMaterial({
        color:new THREE.Color(c[0]),roughness:0.12,metalness:0,
        transparent:true,opacity:0.55});
      jar.material.envMapIntensity=0.85;
      put(g,cyl3(0.15,0.16,0.4,"#fff6e8",22),0,0.22,0)
        .material=texMat("#fff6e8","fabric",0.55);
      put(g,cyl3(0.15,0.15,0.035,"#fffdf4",22),0,0.44,0).castShadow=false;
      var label=put(g,rbox3(0.2,0.16,0.015,"#fff8ee",0.008),0,0.26,0.185);
      label.castShadow=false;
      put(g,sph3(0.045,c[2]),0,0.29,0.2).scale.z=0.35;
    }
    var fy=v===1?0.88:0.58;
    put(g,cyl3(0.008,0.008,0.06,"#4a3527",6),0,fy-0.05,0).castShadow=false;
    var flame=put(g,sph3(0.055,"#ffb84c"),0,fy,0);
    flame.scale.set(0.75,1.7,0.75);
    flame.material=glowMat("#ffb84c",2.2);
    flame.castShadow=false;
    var core=put(g,sph3(0.028,"#fff3cf"),0,fy-0.02,0.01);
    core.scale.set(0.7,1.6,0.7);core.material=glowMat("#fff3cf",2.4);
    core.castShadow=false;
    glowSprite(g,0,fy,0.04,0.62,"#ffb84c",0.55);
    if(R3)R3.anims.push({kind:"flame",obj:flame,base:1});
    addPointLight(g,0,fy+0.08,0,"#ffb84c",2.2,2.6);
    return g;
  },
  cushion:function(c,v){
    var g=new THREE.Group();
    if(v===2){ /* 黃色圓坐墊 + 一本書 */
      var pouf2=put(g,cyl3(0.46,0.5,0.2,c[0],34),0,0.12,0);
      pouf2.material=texMat(c[0],"knit",0.97);
      var rim2=mesh3(new THREE.TorusGeometry(0.46,0.026,8,40),
        texMat(shade(c[0],-16),"knit",0.97));
      put(g,rim2,0,0.22,0,Math.PI/2);rim2.castShadow=false;
      put(g,sph3(0.06,c[2]),0,0.235,0).scale.y=0.5;
      bookStack3(g,0.16,0.22,0.14,["#e8834f","#fff8ee"],1);
    }else if(v===1){
      var pouf=put(g,cyl3(0.42,0.46,0.26,c[0],30),0,0.15,0);
      pouf.material=texMat(c[0],"knit",0.96);
      var rim=mesh3(new THREE.TorusGeometry(0.42,0.028,8,36),
        texMat(shade(c[0],-14),"knit",0.96));
      put(g,rim,0,0.28,0,Math.PI/2);rim.castShadow=false;
      put(g,sph3(0.07,c[2]),0,0.3,0).scale.y=0.5;
    }else{
      var cu=put(g,fbox3(0.78,0.27,0.78,c[0],0.12),0,0.16,0,0,0.4);
      put(g,fbox3(0.52,0.1,0.52,c[1],0.05),0,0.32,0,0,0.4);
      put(g,sph3(0.055,c[2]),0,0.38,0).scale.y=0.55;
      [[-0.34,-0.34],[0.34,-0.34],[-0.34,0.34],[0.34,0.34]].forEach(function(pn){
        var tx=pn[0]*Math.cos(0.4)-pn[1]*Math.sin(0.4),
            tz=pn[0]*Math.sin(0.4)+pn[1]*Math.cos(0.4);
        put(g,cone3(0.045,0.12,c[2],10),tx,0.12,tz,Math.PI).castShadow=false;
      });
      void cu;
    }
    return g;
  },
  stool:function(c,v){
    var g=new THREE.Group();
    if(v===0){
      var top=put(g,cyl3(0.41,0.41,0.1,c[0],30),0,0.5,0);
      top.material=texMat(c[0],"wood",0.58);
      var pad=put(g,cyl3(0.36,0.38,0.07,c[2],30),0,0.585,0);
      pad.material=texMat(c[2],"fabric",0.94);
      put(g,sph3(0.05,shade(c[2],-20)),0,0.63,0).scale.y=0.5;
    }else{
      put(g,wbox3(0.76,0.1,0.76,c[0],0.04),0,0.5,0);
      put(g,fbox3(0.66,0.08,0.66,c[2],0.04),0,0.58,0);
    }
    legs4(g,0.56,0.56,0.46,c[3]);
    put(g,cyl3(0.018,0.018,0.56,c[3],8),0,0.16,0.28,0,0,Math.PI/2).castShadow=false;
    put(g,cyl3(0.018,0.018,0.56,c[3],8),0,0.16,-0.28,0,0,Math.PI/2).castShadow=false;
    return g;
  },
  bench:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(1.86,0.13,0.72,c[0],0.05),0,0.47,0);
    if(v===1){
      put(g,fbox3(1.72,0.14,0.62,c[1],0.06),0,0.6,0);
      [-0.55,0,0.55].forEach(function(x){
        put(g,sph3(0.035,shade(c[1],-24)),x,0.68,0).scale.y=0.5;
      });
    }else{
      [-0.22,0,0.22].forEach(function(z){
        put(g,box3(1.8,0.02,0.03,shade(c[0],-16)),0,0.54,z).castShadow=false;
      });
    }
    [-0.78,0.78].forEach(function(x){
      put(g,wbox3(0.15,0.44,0.62,c[3],0.03),x,0.22,0);
      put(g,box3(0.03,0.3,0.44,shade(c[3],-12)),x+(x<0?-0.08:0.08),0.22,0)
        .castShadow=false;
    });
    put(g,wbox3(1.44,0.09,0.09,c[3],0.03),0,0.14,0);
    put(g,fbox3(0.42,0.34,0.13,c[2],0.09),-0.58,0.74,-0.14,-0.22,0.1,0.18);
    bookStack3(g,0.58,v===1?0.67:0.54,0.05,[c[3],c[2]],2);
    return g;
  },
  screen:function(c,v){
    var g=new THREE.Group();
    var paperTex=canvasTex(192,512,function(g2){
      g2.fillStyle=c[1];g2.fillRect(0,0,192,512);
      g2.strokeStyle="rgba(120,100,80,.35)";g2.lineWidth=3;
      for(var i=1;i<4;i++){
        g2.beginPath();g2.moveTo(0,i*128);g2.lineTo(192,i*128);g2.stroke();
      }
      if(v===1){
        g2.strokeStyle="#5b7a52";g2.lineWidth=5;g2.lineCap="round";
        g2.beginPath();g2.moveTo(30,470);
        g2.bezierCurveTo(70,380,60,300,110,220);g2.stroke();
        g2.beginPath();g2.moveTo(110,220);
        g2.bezierCurveTo(140,170,130,120,160,70);g2.stroke();
        for(var k=0;k<9;k++){
          var fx=52+((k*47)%110),fy=430-k*42;
          g2.fillStyle=c[2];
          for(var q=0;q<5;q++){
            g2.beginPath();
            g2.arc(fx+Math.cos(q*1.257)*11,fy+Math.sin(q*1.257)*11,9,0,7);
            g2.fill();
          }
          g2.fillStyle="#f9d976";g2.beginPath();g2.arc(fx,fy,7,0,7);g2.fill();
        }
      }else{
        g2.fillStyle=c[2];g2.globalAlpha=0.55;
        g2.beginPath();g2.arc(138,110,34,0,7);g2.fill();
        g2.globalAlpha=0.8;g2.fillStyle=shade(c[2],-18);
        g2.beginPath();g2.moveTo(0,512);g2.lineTo(0,420);
        g2.quadraticCurveTo(70,370,130,420);g2.lineTo(192,396);
        g2.lineTo(192,512);g2.closePath();g2.fill();
        g2.globalAlpha=1;
      }
      g2.globalAlpha=0.05;g2.fillStyle="#7a6a55";
      for(var gi=0;gi<500;gi++)g2.fillRect((gi*43)%192,(gi*89)%512,2.4,1.4);
      g2.globalAlpha=1;
    });
    [-0.62,0,0.62].forEach(function(x,i){
      var panel=new THREE.Group();
      panel.position.set(x,0,i===1?-0.08:0.1);
      panel.rotation.y=(i-1)*0.5;
      g.add(panel);
      var paper=mesh3(new THREE.PlaneGeometry(0.56,1.62),
        new THREE.MeshStandardMaterial({map:paperTex,roughness:0.92,
          side:THREE.DoubleSide,transparent:true,opacity:0.97,
          emissive:new THREE.Color(c[1]),emissiveIntensity:0.12,
          emissiveMap:paperTex}));
      paper.material.envMapIntensity=0.42;
      paper.castShadow=false;
      put(panel,paper,0,0.95,0);
      put(panel,wbox3(0.64,0.07,0.06,c[3],0.02),0,1.79,0);
      put(panel,wbox3(0.64,0.07,0.06,c[3],0.02),0,0.12,0);
      put(panel,wbox3(0.07,1.74,0.06,c[3],0.02),-0.3,0.95,0);
      put(panel,wbox3(0.07,1.74,0.06,c[3],0.02),0.3,0.95,0);
      put(panel,box3(0.56,0.035,0.03,c[3]),0,0.95,0.01).castShadow=false;
    });
    return g;
  },
  toybox:function(c,v){
    var g=new THREE.Group();
    if(v===2){ /* 藤編籃與毯子 */
      var basket=mesh3(new THREE.CylinderGeometry(0.42,0.34,0.52,26,1,true),
        texMat(c[0],"weave",0.92,{side:THREE.DoubleSide}));
      put(g,basket,0,0.28,0);
      put(g,cyl3(0.34,0.34,0.05,shade(c[0],-12),26),0,0.03,0)
        .material=texMat(shade(c[0],-12),"weave",0.92);
      var brim=mesh3(new THREE.TorusGeometry(0.42,0.035,10,36),
        texMat(shade(c[0],10),"weave",0.92));
      put(g,brim,0,0.54,0,Math.PI/2);
      [-0.44,0.44].forEach(function(x){
        var hd=mesh3(new THREE.TorusGeometry(0.11,0.024,8,22,Math.PI),
          texMat(c[3],"weave",0.9));
        put(g,hd,x,0.52,0,0,Math.PI/2);
      });
      var roll=put(g,cyl3(0.15,0.15,0.44,"#ffffff",20),-0.13,0.6,-0.05,0,0,1.15);
      roll.material=texMat("#ffffff","knit",0.97);
      var roll2=put(g,cyl3(0.12,0.12,0.4,shade(c[1],-6),20),0.14,0.58,-0.12,0.2,0,1.3);
      roll2.material=texMat(shade(c[1],-6),"knit",0.97);
      /* 湖水綠毯子垂在籃邊，帶流蘇 */
      put(g,kbox3(0.4,0.06,0.34,c[2],0.025),0.22,0.56,0.24,0.24,0.2);
      put(g,kbox3(0.38,0.42,0.05,c[2],0.02),0.3,0.36,0.4,0.1,0.2);
      for(var fi=0;fi<5;fi++)
        put(g,cyl3(0.01,0.01,0.08,shade(c[2],-14),6),
          0.16+fi*0.08,0.12,0.44-fi*0.015).castShadow=false;
      return g;
    }
    var kind=v===1?"weave":"wood";
    put(g,tbox3(0.94,0.08,0.72,c[0],kind,0.03,0.85),0,0.05,0);
    put(g,tbox3(0.94,0.5,0.08,c[0],kind,0.03,0.85),0,0.32,0.33);
    put(g,tbox3(0.94,0.5,0.08,shade(c[0],-8),kind,0.03,0.85),0,0.32,-0.33);
    put(g,tbox3(0.08,0.5,0.72,c[0],kind,0.03,0.85),-0.44,0.32,0);
    put(g,tbox3(0.08,0.5,0.72,c[0],kind,0.03,0.85),0.44,0.32,0);
    put(g,tbox3(1.0,0.07,0.78,shade(c[0],10),kind,0.03,0.85),0,0.59,0);
    if(v===1){
      var lid=put(g,tbox3(1.0,0.08,0.78,c[2],"weave",0.03,0.9),0,0.72,-0.3,-0.7);
      void lid;
    }
    /* 玩具：條紋球、積木、毛線、鼓棒 */
    var ball=put(g,sph3(0.17,c[2]),-0.22,0.66,0.05);
    ball.material=texMat(c[2],"fabric",0.6);
    var stripe=mesh3(new THREE.TorusGeometry(0.168,0.028,8,30),
      texMat("#ffffff","fabric",0.6));
    put(g,stripe,-0.22,0.66,0.05,0.7,0.4);stripe.castShadow=false;
    put(g,rbox3(0.2,0.2,0.2,c[1],0.03),0.16,0.66,-0.1,0.2,0.5,0.15)
      .material=texMat(c[1],"wood",0.7);
    put(g,sph3(0.055,"#ffffff"),0.16,0.7,0.0).scale.z=0.4;
    put(g,rbox3(0.17,0.17,0.17,"#f9d976",0.025),0.32,0.62,0.16,-0.15,0.3,0.3)
      .material=texMat("#f9d976","wood",0.7);
    put(g,sph3(0.11,c[1]),-0.02,0.64,0.18).material=texMat(c[1],"knit",0.96);
    [0.5,1.3].forEach(function(a){
      var wrap=mesh3(new THREE.TorusGeometry(0.108,0.013,8,26),
        texMat(shade(c[1],-20),"knit",0.96));
      put(g,wrap,-0.02,0.64,0.18,a,a*1.3);wrap.castShadow=false;
    });
    put(g,cyl3(0.032,0.032,0.5,c[3],8),-0.08,0.8,0.12,0,0,0.7)
      .material=texMat(c[3],"wood",0.65);
    return g;
  },
  fireplace:function(c,v){
    var g=new THREE.Group();
    put(g,tbox3(1.86,1.5,0.62,c[0],"brick",0.06,0.9),0,0.75,-0.08);
    put(g,wbox3(2.02,0.14,0.8,shade(c[0],16),0.04),0,1.56,-0.04);
    put(g,wbox3(1.92,0.1,0.92,c[3],0.03),0,0.05,0.06);
    put(g,box3(0.96,0.86,0.1,"#2a1c14"),0,0.56,0.2);
    var arch=mesh3(new THREE.CylinderGeometry(0.48,0.48,0.1,26,1,false,0,Math.PI),
      m3("#2a1c14",0.95));
    put(g,arch,0,0.99,0.2,Math.PI/2,0,0);
    var archTrim=mesh3(new THREE.TorusGeometry(0.52,0.045,10,30,Math.PI),
      texMat(shade(c[0],22),"brick",0.9));
    put(g,archTrim,0,0.99,0.26);
    /* 餘燼 + 木柴 + 火焰 */
    for(var ei=0;ei<8;ei++){
      var ember=put(g,sph3(0.045+((ei*13)%3)*0.014,"#ff8a3c"),
        -0.3+ei*0.085,0.17,0.3);
      ember.material=glowMat(ei%2?"#ff8a3c":"#ffc46b",1.8);
      ember.scale.y=0.6;ember.castShadow=false;
    }
    [[-0.18,0.26,0.5],[0.16,0.26,-0.4],[0,0.36,0.15]].forEach(function(pn){
      var log=put(g,cyl3(0.07,0.075,0.62,"#6b4632",12),pn[0],pn[1],0.3,Math.PI/2,0,pn[2]);
      log.material=texMat("#6b4632","wood",0.9);
      put(g,cyl3(0.062,0.062,0.02,"#d9b48f",14),
        pn[0]+Math.sin(pn[2])*0.3,pn[1],0.3+Math.cos(pn[2])*0.3,Math.PI/2,0,pn[2])
        .castShadow=false;
    });
    [-0.2,0,0.2].forEach(function(x,i){
      var fl=put(g,cone3(0.13-i*0.02,0.46,"#ff9a3c",14),x,0.54,0.32);
      fl.material=glowMat(i===1?"#ffc46b":"#ff8a3c",2.1);
      fl.castShadow=false;
      if(R3)R3.anims.push({kind:"flame",obj:fl,base:1,phase:i*1.7});
    });
    glowSprite(g,0,0.55,0.45,1.35,"#ff9a4c",0.5);
    /* 壁爐台：花環、蠟燭、相框、襪子 */
    for(var gi=0;gi<11;gi++){
      var gx=-0.85+gi*0.17,gy=1.5-Math.sin(gi/10*Math.PI)*0.09;
      put(g,sph3(0.062,gi%2?"#5b9a68":"#6fae7c"),gx,gy,0.34).castShadow=false;
      if(gi%3===1)put(g,sph3(0.032,"#c94f7c"),gx,gy+0.03,0.39).castShadow=false;
    }
    put(g,rbox3(0.34,0.42,0.05,c[2],0.02),-0.62,1.86,-0.14,-0.1)
      .material=texMat(c[2],"wood",0.6);
    put(g,box3(0.27,0.35,0.015,c[1]),-0.62,1.86,-0.105).castShadow=false;
    [-0.18,0.02].forEach(function(x,i){
      put(g,cyl3(0.045,0.05,0.2+i*0.07,"#fff6e8",14),x,1.73+i*0.035,0.08);
      var fl2=put(g,sph3(0.032,"#ffb84c"),x,1.87+i*0.07,0.08);
      fl2.scale.set(0.7,1.7,0.7);fl2.material=glowMat("#ffb84c",2);
      fl2.castShadow=false;
      if(R3)R3.anims.push({kind:"flame",obj:fl2,base:0.8,phase:i*2.4});
    });
    flowerVase3(g,0.58,1.63,0.02,c,0.9);
    [-0.42,0.42].forEach(function(x,i){
      put(g,fbox3(0.13,0.3,0.05,i?c[2]:c[1],0.04),x,1.28,0.34,0,0,i?0.12:-0.12);
      put(g,fbox3(0.13,0.07,0.055,"#ffffff",0.02),x,1.42,0.34,0,0,i?0.12:-0.12);
      put(g,sph3(0.065,i?c[2]:c[1]),x+(i?0.05:-0.05),1.15,0.34).scale.set(1.2,0.8,0.5);
    });
    var light=addPointLight(g,0,0.65,0.6,"#ff9a4c",6.5,4.6);
    if(light&&R3)R3.anims.push({kind:"firelight",light:light,base:6.5});
    void v;
    return g;
  },
  piano:function(c,v){
    var g=new THREE.Group();
    var bodyMat=m3(c[3],0.26);bodyMat.envMapIntensity=0.85;
    var body=put(g,rbox3(1.7,0.32,0.92,c[3],0.07),-0.05,0.78,-0.05);
    body.material=bodyMat;
    var curve=put(g,cyl3(0.46,0.46,0.32,c[3],30),0.72,0.78,-0.05);
    curve.material=bodyMat;
    var lid=put(g,rbox3(1.55,0.06,0.86,shade(c[3],14),0.03),-0.12,1.26,-0.3,-0.62);
    lid.material=m3(shade(c[3],14),0.26);lid.material.envMapIntensity=0.85;
    put(g,cyl3(0.025,0.025,0.74,c[2],8),0.44,1.15,0.05,0,0,0.5)
      .material=texMat(c[2],"wood",0.55);
    /* 琴鍵貼圖 */
    var keyTex=canvasTex(384,96,function(g2){
      g2.fillStyle="#fffdf6";g2.fillRect(0,0,384,96);
      g2.strokeStyle="rgba(120,105,85,.5)";g2.lineWidth=1.6;
      for(var i=0;i<=28;i++){
        g2.beginPath();g2.moveTo(i*13.7,0);g2.lineTo(i*13.7,96);g2.stroke();
      }
      g2.fillStyle="#23232e";
      for(var j=0;j<28;j++){
        if([0,1,3,4,5].indexOf(j%7)>=0)g2.fillRect(j*13.7+8.5,0,8,58);
      }
    });
    var keys=put(g,rbox3(1.36,0.07,0.3,"#fffdf8",0.015),-0.08,0.72,0.5);
    keys.material=new THREE.MeshStandardMaterial({map:keyTex,roughness:0.4});
    keys.material.envMapIntensity=0.6;
    put(g,rbox3(1.4,0.05,0.06,shade(c[3],10),0.015),-0.08,0.68,0.66)
      .material=bodyMat;
    /* 樂譜 */
    var sheetTex=canvasTex(192,160,function(g2){
      g2.fillStyle="#fffaf0";g2.fillRect(0,0,192,160);
      g2.strokeStyle="rgba(70,60,70,.75)";g2.lineWidth=1.6;
      for(var r=0;r<4;r++)for(var li=0;li<5;li++){
        g2.beginPath();g2.moveTo(14,22+r*36+li*4.4);
        g2.lineTo(178,22+r*36+li*4.4);g2.stroke();
      }
      g2.fillStyle="#3a3244";
      for(var n=0;n<42;n++){
        var nx=20+((n*37)%156),ny=20+((n*23)%128);
        g2.beginPath();g2.ellipse(nx,ny,3.6,2.6,-0.4,0,7);g2.fill();
        g2.fillRect(nx+3,ny-13,1.6,13);
      }
    });
    var sheet=mesh3(new THREE.PlaneGeometry(0.46,0.36),
      new THREE.MeshStandardMaterial({map:sheetTex,roughness:0.9,
        side:THREE.DoubleSide}));
    sheet.castShadow=false;
    put(g,sheet,-0.2,1.08,0.32,-0.42);
    [[-0.72,0.32],[0.62,0.32],[-0.72,-0.4]].forEach(function(pn){
      var leg=put(g,cyl3(0.055,0.07,0.62,c[3],14),pn[0],0.31,pn[1]);
      leg.material=bodyMat;
      var caster=put(g,sph3(0.045,"#c9a86a"),pn[0],0.04,pn[1]);
      caster.material=m3("#c9a86a",0.3,{metalness:0.7});
    });
    [-0.09,0,0.09].forEach(function(x){
      put(g,box3(0.05,0.025,0.14,"#c9a86a"),x-0.05,0.07,0.42)
        .material=m3("#c9a86a",0.3,{metalness:0.7});
    });
    put(g,fbox3(0.74,0.11,0.36,c[0],0.045),-0.08,0.44,0.74);
    var benchLegs=new THREE.Group();benchLegs.position.set(-0.08,0,0.74);g.add(benchLegs);
    legs4(benchLegs,0.62,0.26,0.39,c[3]);
    flowerVase3(g,0.52,0.95,-0.28,c,0.8);
    void v;
    return g;
  },
  aquarium:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(0.92,0.62,0.62,c[3],0.04),0,0.31,0);
    put(g,wbox3(0.76,0.44,0.04,shade(c[3],10),0.02),0,0.32,0.32);
    put(g,sph3(0.04,c[2]),0.28,0.32,0.36).material=m3(c[2],0.3,{metalness:0.6});
    put(g,wbox3(0.98,0.06,0.68,shade(c[3],8),0.02),0,0.65,0);
    var water=mesh3(new THREE.BoxGeometry(0.86,0.6,0.56),
      new THREE.MeshPhysicalMaterial({color:new THREE.Color("#6fcbe8"),
        roughness:0.12,transparent:true,opacity:0.4}));
    water.castShadow=false;
    put(g,water,0,1.0,0);
    var glass=mesh3(new THREE.BoxGeometry(0.92,0.68,0.62),
      new THREE.MeshPhysicalMaterial({color:new THREE.Color("#e8f7ff"),
        roughness:0.05,metalness:0,transparent:true,opacity:0.16}));
    glass.material.envMapIntensity=0.9;
    glass.castShadow=false;
    put(g,glass,0,1.0,0);
    /* 玻璃邊框 */
    [[-0.46,-0.31],[0.46,-0.31],[-0.46,0.31],[0.46,0.31]].forEach(function(pn){
      put(g,box3(0.035,0.68,0.035,"#3a4a52"),pn[0],1.0,pn[1]).castShadow=false;
    });
    put(g,rbox3(0.97,0.07,0.67,c[0],0.025),0,1.37,0).material=texMat(c[0],"wood",0.6);
    var lampStrip=put(g,box3(0.7,0.025,0.08,"#dff4ff"),0,1.33,0);
    lampStrip.material=glowMat("#dff4ff",1.1);lampStrip.castShadow=false;
    glowSprite(g,0,1.28,0.1,0.9,"#bfe9fa",0.32);
    /* 底砂 + 水草 + 城堡 + 石頭 */
    var gravel=put(g,cyl3(0.42,0.44,0.08,"#e8d9b0",26),0,0.71,0);
    gravel.scale.z=0.68;gravel.material=texMat("#e8d9b0","fabric",0.95);
    for(var gi=0;gi<14;gi++)
      put(g,sph3(0.028,["#f6b8d0","#a8d8f0","#f9d976","#ffffff"][gi%4]),
        -0.36+((gi*61)%72)/100,0.76,-0.2+((gi*37)%40)/100).scale.y=0.6;
    var plant=new THREE.Group();plant.position.set(-0.3,0.74,-0.12);g.add(plant);
    plantTop(plant,c,0,0.78);
    var plant2=new THREE.Group();plant2.position.set(0.34,0.74,-0.16);g.add(plant2);
    plantTop(plant2,c,0,0.55);
    put(g,rbox3(0.2,0.24,0.18,"#d9c3a5",0.02),0.08,0.86,-0.14)
      .material=texMat("#d9c3a5","brick",0.9);
    put(g,cone3(0.11,0.16,c[2],12),0.08,1.06,-0.14);
    put(g,box3(0.07,0.11,0.02,"#4a3527"),0.08,0.81,-0.04).castShadow=false;
    put(g,sph3(0.11,"#9aa3ad"),0.3,0.78,0.12).scale.y=0.7;
    put(g,sph3(0.08,"#b6bec7"),-0.14,0.76,0.16).scale.y=0.65;
    [[c[2],0.12,1.1,0.06,1],["#f9d976",-0.14,0.94,-0.05,-1],
     ["#ef6a8a",0.02,1.2,-0.1,1],["#7fc4e8",-0.26,1.16,0.1,-1]].forEach(function(f,i){
      var fish=new THREE.Group();
      var bd=put(fish,sph3(0.085,f[0]),0,0,0);
      bd.material=texMat(f[0],"fabric",0.45);bd.scale.set(1.7,0.95,0.55);
      var tail=put(fish,cone3(0.07,0.13,f[0],10),-0.17,0,0,0,0,Math.PI/2);
      tail.scale.z=0.4;tail.castShadow=false;
      put(fish,sph3(0.02,"#23232e"),0.1,0.03,0.045).castShadow=false;
      var fin=put(fish,cone3(0.04,0.08,shade(f[0],24),8),-0.02,0.08,0);
      fin.scale.z=0.4;fin.castShadow=false;
      fish.position.set(f[1],f[2],f[3]);
      fish.traverse(function(o){o.castShadow=false});
      g.add(fish);
      if(R3)R3.anims.push({kind:"fish",obj:fish,baseX:f[1],baseY:f[2],dir:f[4],phase:i*2.1});
    });
    for(var bi=0;bi<7;bi++){
      var bub=put(g,sph3(0.02+((bi*7)%3)*0.008,"#ffffff"),
        -0.3+((bi*29)%50)/100,0.85+((bi*41)%40)/100,0.12);
      bub.material=m3("#ffffff",0.1,{transparent:true,opacity:0.65});
      bub.castShadow=false;
      if(R3)R3.anims.push({kind:"bubble",obj:bub,baseY:bub.position.y,phase:bi*0.9});
    }
    void v;
    return g;
  },
  cattree:function(c,v){
    var g=new THREE.Group();
    put(g,fbox3(0.86,0.1,0.82,c[0],0.045),0,0.05,0);
    var post1=put(g,cyl3(0.09,0.09,1.52,"#d9c3a5",18),-0.22,0.84,-0.14);
    post1.material=texMat("#d9c3a5","sisal",0.95);
    var post2=put(g,cyl3(0.09,0.09,1.08,"#d9c3a5",18),0.26,0.62,0.16);
    post2.material=texMat("#d9c3a5","sisal",0.95);
    var top1=put(g,cyl3(0.35,0.35,0.11,c[1],28),-0.22,1.64,-0.14);
    top1.material=texMat(c[1],"fabric",0.96);
    var rim1=mesh3(new THREE.TorusGeometry(0.33,0.045,10,32),
      texMat(shade(c[1],-8),"fabric",0.96));
    put(g,rim1,-0.22,1.7,-0.14,Math.PI/2);
    var top2=put(g,cyl3(0.31,0.31,0.11,c[2],28),0.26,1.2,0.16);
    top2.material=texMat(c[2],"fabric",0.96);
    var rim2=mesh3(new THREE.TorusGeometry(0.29,0.042,10,32),
      texMat(shade(c[2],-8),"fabric",0.96));
    put(g,rim2,0.26,1.26,0.16,Math.PI/2);
    /* 肉球印 */
    put(g,sph3(0.055,c[2]),-0.22,1.71,-0.14).scale.set(1,0.35,1.15);
    [-0.09,0,0.09].forEach(function(dx){
      put(g,sph3(0.032,c[2]),-0.22+dx,1.71,-0.02).scale.set(1,0.35,1.2);
    });
    if(v===1){
      put(g,fbox3(0.62,0.52,0.58,c[0],0.07),0.05,0.36,-0.02);
      var hole=put(g,cyl3(0.17,0.17,0.05,"#4a3527",26),0.05,0.38,0.28,Math.PI/2);
      hole.castShadow=false;
      var holeRim=mesh3(new THREE.TorusGeometry(0.17,0.03,8,28),
        texMat(shade(c[0],-16),"fabric",0.96));
      put(g,holeRim,0.05,0.38,0.3);
      put(g,sph3(0.07,c[2]),0.05,0.72,-0.02).scale.set(1,0.4,1);
    }else{
      put(g,fbox3(0.58,0.09,0.52,c[2],0.045),0.08,0.68,-0.02);
      put(g,sph3(0.09,c[1]),-0.08,0.76,-0.1).scale.set(1,0.45,1);
    }
    var ball=put(g,sph3(0.09,c[2]),0.36,1.3,0.36);
    ball.material=texMat(c[2],"knit",0.96);
    put(g,cyl3(0.012,0.012,0.32,c[3],6),0.36,1.48,0.36).castShadow=false;
    var feather=put(g,cone3(0.05,0.16,"#ffffff",10),0.36,1.16,0.36,Math.PI);
    feather.scale.z=0.4;feather.castShadow=false;
    if(R3)R3.anims.push({kind:"dangle",obj:ball,baseX:0.36});
    return g;
  },
  kitchen:function(c,v){
    var g=new THREE.Group();
    /* 防濺背板磁磚 */
    var tileTex=canvasTex(256,128,function(g2){
      g2.fillStyle=shade(c[1],14);g2.fillRect(0,0,256,128);
      for(var r=0;r<4;r++)for(var i=0;i<6;i++){
        g2.fillStyle=(i+r)%2?shade(c[1],6):shade(c[1],22);
        g2.fillRect(i*43+2+(r%2)*21-21,r*32+2,39,28);
      }
      g2.fillStyle="rgba(255,255,255,.35)";
      for(var k=0;k<24;k++)g2.fillRect((k*53)%256,(k*37)%128,18,3);
    });
    var backsplash=mesh3(new THREE.PlaneGeometry(1.86,0.62),
      new THREE.MeshStandardMaterial({map:tileTex,roughness:0.35}));
    backsplash.material.envMapIntensity=0.6;
    backsplash.castShadow=false;
    put(g,backsplash,0,1.32,-0.42);
    put(g,wbox3(1.86,0.92,0.78,c[0],0.05),0,0.46,-0.05);
    var counter=put(g,rbox3(1.94,0.09,0.86,c[1],0.03),0,0.97,-0.05);
    counter.material=texMat(c[1],"wood",0.45);
    put(g,wbox3(0.78,0.66,0.04,shade(c[0],9),0.02),-0.48,0.44,0.35);
    put(g,rbox3(0.62,0.44,0.04,"#2b2b36",0.02),-0.48,0.42,0.38)
      .material=m3("#2b2b36",0.18,{metalness:0.3});
    put(g,box3(0.5,0.3,0.015,"#4a3a30"),-0.48,0.42,0.405).castShadow=false;
    put(g,cyl3(0.028,0.028,0.7,c[2],12),-0.48,0.74,0.42,0,0,Math.PI/2)
      .material=m3(c[2],0.3,{metalness:0.65});
    [-0.72,-0.56,-0.4,-0.24].forEach(function(x){
      put(g,cyl3(0.035,0.04,0.04,c[3],14),x,0.84,0.36,Math.PI/2)
        .material=m3(c[3],0.35,{metalness:0.55});
    });
    put(g,wbox3(0.78,0.66,0.04,shade(c[0],9),0.02),0.48,0.44,0.35);
    put(g,box3(0.62,0.5,0.015,shade(c[0],-4)),0.48,0.44,0.375).castShadow=false;
    put(g,sph3(0.04,c[2]),0.16,0.62,0.4).material=m3(c[2],0.3,{metalness:0.65});
    [[-0.68,-0.26],[-0.34,-0.26],[-0.68,0.06],[-0.34,0.06]].forEach(function(pn){
      put(g,cyl3(0.11,0.11,0.025,"#3a3a44",20),pn[0],1.03,pn[1]);
      put(g,cyl3(0.07,0.07,0.028,"#55555f",16),pn[0],1.035,pn[1]).castShadow=false;
    });
    /* 湯鍋 + 蒸氣 */
    var pot=put(g,cyl3(0.17,0.15,0.18,c[3],24),-0.51,1.13,-0.1);
    pot.material=m3(c[3],0.28,{metalness:0.6});
    put(g,cyl3(0.175,0.175,0.04,c[2],24),-0.51,1.24,-0.1)
      .material=m3(c[2],0.3,{metalness:0.55});
    put(g,sph3(0.04,c[3]),-0.51,1.29,-0.1);
    [-0.06,0.05].forEach(function(dx,i){
      var steam=put(g,sph3(0.05,"#ffffff"),-0.51+dx,1.42,-0.1);
      steam.material=m3("#ffffff",0.9,{transparent:true,opacity:0.5});
      steam.scale.set(0.8,1.5,0.8);steam.castShadow=false;
      if(R3)R3.anims.push({kind:"steam",obj:steam,baseY:1.42,phase:i*2.2});
    });
    /* 水槽 + 水龍頭 */
    put(g,rbox3(0.58,0.05,0.44,"#b9c9cb",0.02),0.48,1.02,-0.05)
      .material=m3("#b9c9cb",0.25,{metalness:0.7});
    put(g,rbox3(0.48,0.04,0.34,"#93a8ab",0.015),0.48,1.03,-0.05)
      .material=m3("#93a8ab",0.3,{metalness:0.65});
    var faucet=mesh3(new THREE.TorusGeometry(0.15,0.028,10,24,Math.PI),
      m3("#d7dee2",0.2,{metalness:0.8}));
    put(g,faucet,0.48,1.14,-0.3,0,Math.PI/2);
    put(g,cyl3(0.035,0.045,0.14,"#d7dee2",12),0.48,1.08,-0.3)
      .material=m3("#d7dee2",0.2,{metalness:0.8});
    /* 吊桿廚具 + 調味罐 + 水果 */
    put(g,cyl3(0.018,0.018,1.2,c[3],8),-0.2,1.52,-0.38,0,0,Math.PI/2)
      .material=m3(c[3],0.35,{metalness:0.6});
    [[-0.62,"#c94f7c"],[-0.36,"#f5b84c"],[-0.1,"#5b9a68"]].forEach(function(u){
      put(g,cyl3(0.014,0.014,0.2,"#8a6a4a",6),u[0],1.4,-0.38).castShadow=false;
      put(g,cyl3(0.055,0.04,0.1,u[1],14),u[0],1.25,-0.38).castShadow=false;
    });
    [[0.68,c[2]],[0.82,c[1]]].forEach(function(jar){
      put(g,cyl3(0.06,0.06,0.16,jar[1],16),jar[0],1.1,-0.3)
        .material=m3(jar[1],0.2,{transparent:true,opacity:0.9});
      put(g,cyl3(0.065,0.065,0.035,c[3],16),jar[0],1.2,-0.3)
        .material=texMat(c[3],"wood",0.6);
    });
    if(v===1){
      put(g,cyl3(0.16,0.1,0.07,"#ffffff",22),0.08,1.05,0.2);
      [["#c94f7c",0.02,1.13,0.16],["#f5b84c",0.14,1.13,0.22],
       ["#ef6a8a",0.08,1.2,0.2]].forEach(function(fr){
        put(g,sph3(0.062,fr[0]),fr[1],fr[2],fr[3])
          .material=texMat(fr[0],"fabric",0.45);
        put(g,cyl3(0.01,0.013,0.05,"#5b7a52",6),fr[1],fr[2]+0.07,fr[3])
          .castShadow=false;
      });
    }else{
      mug3(g,0.08,1.02,0.2,c[2]);
      bookStack3(g,-0.05,1.02,-0.28,[c[2]],1);
    }
    return g;
  },
  bathtub:function(c,v){
    var g=new THREE.Group();
    var outer=put(g,rbox3(1.9,0.62,0.94,c[0],0.17),0,0.44,0);
    outer.material=m3(c[0],0.3);outer.material.envMapIntensity=0.8;
    var rim=mesh3(new THREE.TorusGeometry(0.82,0.055,12,44),
      m3(shade(c[0],14),0.3));
    rim.material.envMapIntensity=0.8;
    rim.scale.set(1.12,0.55,1);
    put(g,rim,0,0.75,0,Math.PI/2);
    var water=put(g,cyl3(0.8,0.8,0.06,"#a8dff2",34),0,0.72,0);
    water.scale.z=0.52;water.castShadow=false;
    water.material=m3("#a8dff2",0.12,{transparent:true,opacity:0.92});
    water.material.envMapIntensity=0.85;
    for(var i=0;i<11;i++){
      var bx=-0.68+(i*37%132)/100,bz=-0.27+(i*53%54)/100;
      var bub=put(g,sph3(0.065+(i%3)*0.028,"#ffffff"),bx,0.78+(i%2)*0.045,bz);
      bub.material=texMat("#ffffff","fabric",0.5);
      bub.castShadow=false;
      if(R3)R3.anims.push({kind:"bubble",obj:bub,baseY:bub.position.y,phase:i*0.9});
    }
    [[-0.78,-0.32],[0.78,-0.32],[-0.78,0.32],[0.78,0.32]].forEach(function(pn){
      var foot=put(g,sph3(0.09,c[3]),pn[0],0.09,pn[1]);
      foot.material=m3(c[3],0.3,{metalness:0.6});foot.scale.y=1.15;
    });
    put(g,cyl3(0.035,0.035,0.54,c[3],12),-0.85,0.95,0)
      .material=m3("#d7dee2",0.2,{metalness:0.8});
    var spout=mesh3(new THREE.TorusGeometry(0.14,0.03,10,22,Math.PI),
      m3("#d7dee2",0.2,{metalness:0.8}));
    put(g,spout,-0.72,1.22,0,0,0,Math.PI);
    put(g,sph3(0.06,c[2]),-0.85,1.24,0.13).material=m3(c[2],0.3,{metalness:0.5});
    put(g,sph3(0.06,c[1]),-0.85,1.24,-0.13).material=m3(c[1],0.3,{metalness:0.5});
    /* 浴巾垂掛 + 瓶罐 + 小鴨 */
    put(g,kbox3(0.42,0.05,0.3,c[1],0.02),0.52,0.78,0.42);
    put(g,kbox3(0.42,0.4,0.045,c[1],0.02),0.52,0.56,0.53);
    put(g,box3(0.42,0.06,0.05,c[2]),0.52,0.42,0.53).castShadow=false;
    [[-0.2,c[2],0.2],[-0.05,"#f6b8d0",0.15]].forEach(function(b){
      put(g,cyl3(0.05,0.055,b[2],b[1],14),b[0],0.78+b[2]/2,-0.4)
        .material=m3(b[1],0.25,{transparent:true,opacity:0.92});
      put(g,cyl3(0.02,0.02,0.06,"#ffffff",8),b[0],0.81+b[2],-0.4).castShadow=false;
    });
    var duck=new THREE.Group();duck.position.set(0.4,0.8,0.12);g.add(duck);
    put(duck,sph3(0.11,"#f9d976"),0,0,0).scale.set(1.25,0.85,0.9);
    put(duck,sph3(0.075,"#f9d976"),0.1,0.09,0);
    put(duck,cone3(0.045,0.09,"#f29a3c",12),0.19,0.08,0,0,0,-Math.PI/2);
    put(duck,sph3(0.018,"#33254d"),0.13,0.12,0.055).castShadow=false;
    put(duck,sph3(0.018,"#33254d"),0.13,0.12,-0.055).castShadow=false;
    if(R3)R3.anims.push({kind:"bubble",obj:duck,baseY:0.8,phase:1.4});
    void v;
    return g;
  },
  computer:function(c,v,it){
    var g=new THREE.Group();
    put(g,wbox3(0.98,0.08,0.74,c[3],0.03),0,0.74,0);
    legs4(g,0.84,0.6,0.7,c[3]);
    var screens=v===1?[-0.27,0.27]:[0];
    screens.forEach(function(x,i){
      var mon=new THREE.Group();
      mon.position.set(x,0,-0.15);mon.rotation.y=(i-(screens.length-1)/2)*-0.3;
      g.add(mon);
      put(mon,rbox3(0.53,0.37,0.045,"#1d1d28",0.02),0,1.07,0);
      var scr=mesh3(new THREE.PlaneGeometry(0.47,0.31),
        new THREE.MeshStandardMaterial({map:screenTexture(it,true),
          emissive:0xffffff,emissiveIntensity:0.6,roughness:0.3}));
      scr.material.emissiveMap=scr.material.map;
      put(mon,scr,0,1.07,0.028);
      put(mon,box3(0.06,0.15,0.05,"#1d1d28"),0,0.85,0);
      put(mon,rbox3(0.24,0.03,0.16,"#1d1d28",0.012),0,0.79,0);
      glowSprite(mon,0,1.07,0.14,0.72,c[2],0.26);
    });
    put(g,rbox3(0.6,0.04,0.21,"#2b2b36",0.014),0,0.8,0.19);
    for(var r=0;r<3;r++)for(var i=0;i<9;i++){
      var key=put(g,box3(0.05,0.016,0.045,(i+r)%5===0?c[2]:"#4a4a58"),
        -0.24+i*0.06,0.828,0.13+r*0.06);
      if((i+r)%5===0)key.material=glowMat(c[2],0.9);
      key.castShadow=false;
    }
    put(g,sph3(0.055,"#2b2b36"),0.42,0.8,0.19).scale.set(0.85,0.55,1.25);
    put(g,sph3(0.02,c[2]),0.42,0.83,0.19).material=glowMat(c[2],1.1);
    mug3(g,-0.42,0.78,0.16,c[2]);
    /* 主機：風扇光圈 */
    put(g,rbox3(0.22,0.54,0.52,"#23232e",0.03),0.6,0.29,-0.05);
    [0.42,0.2].forEach(function(y){
      var fan=mesh3(new THREE.TorusGeometry(0.075,0.02,8,28),glowMat(c[2],1.3));
      put(g,fan,0.485,y,-0.05,0,Math.PI/2);fan.castShadow=false;
      if(R3)R3.anims.push({kind:"neon",mat:fan.material});
    });
    var strip=put(g,box3(0.03,0.44,0.04,c[2]),0.485,0.3,0.17);
    strip.material=glowMat(c[2],1.3);
    if(R3)R3.anims.push({kind:"neon",mat:strip.material});
    glowSprite(g,0.45,0.32,0.05,0.7,c[2],0.3);
    return g;
  },
  guitar:function(c,v){
    var g=new THREE.Group();
    var stand=put(g,cyl3(0.03,0.03,0.72,c[3],10),0,0.36,-0.12,0.3);
    stand.material=m3(c[3],0.35,{metalness:0.55});
    put(g,cyl3(0.2,0.24,0.05,c[3],20),0,0.025,-0.2)
      .material=m3(c[3],0.35,{metalness:0.55});
    [-0.14,0.14].forEach(function(x){
      put(g,cyl3(0.02,0.02,0.22,c[3],8),x,0.1,0.08,0.7).castShadow=false;
    });
    var body=new THREE.Group();body.position.set(0,0.54,0);body.rotation.x=-0.16;g.add(body);
    var lower=put(body,sph3(0.35,c[0]),0,-0.17,0);
    lower.material=texMat(c[0],"wood",0.42);lower.scale.set(1,1.05,0.42);
    var upper=put(body,sph3(0.27,c[0]),0,0.2,0);
    upper.material=texMat(c[0],"wood",0.42);upper.scale.set(1,1,0.42);
    put(body,cyl3(0.11,0.11,0.04,"#3a281c",24),0,0.12,0.12,Math.PI/2);
    var rosette=mesh3(new THREE.TorusGeometry(0.135,0.02,8,30),
      texMat(c[2],"wood",0.55));
    put(body,rosette,0,0.12,0.14);rosette.castShadow=false;
    put(body,rbox3(0.2,0.05,0.03,c[3],0.01),0,-0.16,0.15);
    put(body,wbox3(0.13,0.74,0.06,c[3],0.02),0,0.74,0.02);
    for(var fi=0;fi<6;fi++)
      put(body,box3(0.13,0.012,0.012,"#d8cdb8"),0,0.46+fi*0.11,0.055).castShadow=false;
    put(body,wbox3(0.17,0.25,0.07,shade(c[3],-8),0.02),0,1.19,0.02);
    [-0.1,0.1].forEach(function(x){
      for(var ti=0;ti<3;ti++)
        put(body,sph3(0.028,"#e8e2d4"),x,1.1+ti*0.09,0.02)
          .material=m3("#e8e2d4",0.3,{metalness:0.6});
    });
    for(var i=0;i<4;i++)
      put(body,box3(0.009,1.0,0.009,"#f0e8d8"),-0.045+i*0.03,0.56,0.1)
        .castShadow=false;
    void v;
    return g;
  },
  fountain:function(c,v){
    var g=new THREE.Group();
    var basin=put(g,cyl3(0.47,0.39,0.36,c[0],30),0,0.18,0);
    basin.material=texMat(c[0],"brick",0.85);
    var rim=mesh3(new THREE.TorusGeometry(0.46,0.045,10,38),
      texMat(shade(c[0],14),"brick",0.85));
    put(g,rim,0,0.37,0,Math.PI/2);
    var water=put(g,cyl3(0.42,0.42,0.05,"#8fd4f2",30),0,0.36,0);
    water.castShadow=false;
    water.material=m3("#8fd4f2",0.12,{transparent:true,opacity:0.94});
    water.material.envMapIntensity=0.85;
    var column=put(g,cyl3(0.09,0.14,0.64,c[0],18),0,0.64,0);
    column.material=texMat(c[0],"brick",0.85);
    put(g,cyl3(0.29,0.16,0.15,shade(c[0],8),28),0,1.0,0)
      .material=texMat(shade(c[0],8),"brick",0.85);
    var water2=put(g,cyl3(0.24,0.24,0.04,"#a8dff2",26),0,1.07,0);
    water2.castShadow=false;
    water2.material=m3("#a8dff2",0.12,{transparent:true,opacity:0.94});
    put(g,sph3(0.1,c[2]),0,1.18,0).material=m3(c[2],0.3,{metalness:0.45});
    for(var i=0;i<8;i++){
      var a=i/8*Math.PI*2;
      var drop=put(g,sph3(0.034,"#cdeffd"),Math.cos(a)*0.31,0.84,Math.sin(a)*0.31);
      drop.scale.y=1.9;drop.castShadow=false;
      drop.material=m3("#cdeffd",0.1,{transparent:true,opacity:0.9});
      if(R3)R3.anims.push({kind:"drop",obj:drop,baseY:0.84,phase:i*0.55});
    }
    var ripple=mesh3(new THREE.TorusGeometry(0.24,0.016,8,36),
      m3("#ffffff",0.3,{transparent:true,opacity:0.75}));
    ripple.castShadow=false;
    put(g,ripple,0,0.4,0,Math.PI/2);
    if(R3)R3.anims.push({kind:"ripple",obj:ripple});
    for(var fi=0;fi<6;fi++){
      var fa=fi/6*Math.PI*2+0.5;
      put(g,sph3(0.045,["#f6b8d0","#ffffff","#f9d976"][fi%3]),
        Math.cos(fa)*0.52,0.1,Math.sin(fa)*0.52).castShadow=false;
      put(g,cyl3(0.014,0.018,0.1,"#5b9a68",6),
        Math.cos(fa)*0.52,0.04,Math.sin(fa)*0.52).castShadow=false;
    }
    void v;
    return g;
  },
  hammock:function(c,v){
    var g=new THREE.Group();
    [[-0.42,-0.3,0.24,0.3],[0.42,-0.3,0.24,-0.3],
     [-0.42,0.32,-0.24,0.3],[0.42,0.32,-0.24,-0.3]].forEach(function(pn){
      var leg=put(g,cyl3(0.042,0.055,1.52,c[3],12),pn[0],0.76,pn[1],pn[2],0,pn[3]);
      leg.material=texMat(c[3],"wood",0.62);
    });
    put(g,cyl3(0.04,0.04,0.98,c[3],12),0,1.46,0,0,0,Math.PI/2)
      .material=texMat(c[3],"wood",0.62);
    [-0.46,0.46].forEach(function(x){
      put(g,sph3(0.055,c[2]),x,1.46,0).material=texMat(c[2],"wood",0.6);
    });
    var fabricGeo=new THREE.CylinderGeometry(0.47,0.47,0.88,26,1,true,Math.PI*0.06,Math.PI*0.88);
    var fabric=mesh3(fabricGeo,texMat(c[1],"weave",0.92,{side:THREE.DoubleSide}));
    put(g,fabric,0,1.04,0,0,0,Math.PI/2);
    fabric.rotation.y=Math.PI/2;
    [-0.44,0.44].forEach(function(x){
      for(var ri=0;ri<5;ri++){
        var rz=-0.32+ri*0.16;
        put(g,cyl3(0.011,0.011,0.34,"#e8dcc4",6),x,1.3,rz*0.7,rz*0.9,0,x>0?-0.35:0.35)
          .castShadow=false;
      }
    });
    put(g,fbox3(0.52,0.14,0.46,c[2],0.06),-0.15,0.72,0,0,0.1,0.13);
    put(g,kbox3(0.44,0.06,0.5,shade(c[1],-6),0.025),0.22,0.66,0.02,0,-0.15,-0.08);
    void v;
    return g;
  },
  sidetable:function(c,v){
    var g=new THREE.Group();
    if(v===2){ /* 三腳圓邊桌 */
      var top2=put(g,cyl3(0.46,0.46,0.06,c[0],34),0,0.66,0);
      top2.material=texMat(c[0],"wood",0.58);
      put(g,cyl3(0.47,0.47,0.022,shade(c[0],-12),34),0,0.625,0).castShadow=false;
      for(var li=0;li<3;li++){
        var la=li/3*Math.PI*2+0.5;
        var leg=put(g,cyl3(0.028,0.04,0.68,c[3],12),
          Math.cos(la)*0.3,0.32,Math.sin(la)*0.3,
          Math.sin(la)*0.24,0,-Math.cos(la)*0.24);
        leg.material=texMat(c[3],"wood",0.6);
      }
    }else if(v===1){
      put(g,wbox3(0.82,0.62,0.66,c[0],0.04),0,0.38,0);
      put(g,wbox3(0.66,0.2,0.04,shade(c[0],9),0.02),0,0.53,0.34);
      put(g,box3(0.54,0.12,0.015,shade(c[0],-4)),0,0.53,0.365).castShadow=false;
      put(g,sph3(0.04,c[2]),0,0.53,0.4).material=m3(c[2],0.3,{metalness:0.65});
      put(g,wbox3(0.66,0.24,0.04,shade(c[0],5),0.02),0,0.24,0.34);
      put(g,wbox3(0.9,0.07,0.72,shade(c[0],13),0.03),0,0.73,0);
      legs4(g,0.7,0.54,0.08,c[3]);
    }else{
      var top=put(g,cyl3(0.45,0.45,0.07,c[0],32),0,0.72,0);
      top.material=texMat(c[0],"wood",0.58);
      put(g,cyl3(0.47,0.47,0.025,shade(c[0],-12),32),0,0.685,0).castShadow=false;
      put(g,cyl3(0.05,0.07,0.68,c[3],14),0,0.36,0).material=texMat(c[3],"wood",0.6);
      put(g,cyl3(0.28,0.33,0.06,c[3],26),0,0.03,0).material=texMat(c[3],"wood",0.6);
      put(g,cyl3(0.3,0.3,0.02,c[2],28),0,0.765,0).material=texMat(c[2],"knit",0.96);
    }
    var ty=v===1?0.77:(v===2?0.69:0.78);
    if(v===2){ /* 下午茶：草莓蛋糕 + 書 + 馬克杯 */
      put(g,cyl3(0.14,0.11,0.035,"#ffffff",24),-0.16,ty+0.02,0.08);
      put(g,cyl3(0.105,0.105,0.085,c[2],22),-0.16,ty+0.08,0.08)
        .material=texMat(c[2],"fabric",0.7);
      put(g,cyl3(0.108,0.108,0.028,"#ffffff",22),-0.16,ty+0.128,0.08).castShadow=false;
      put(g,sph3(0.042,"#c94f7c"),-0.16,ty+0.165,0.08).castShadow=false;
      bookStack3(g,0.2,ty,-0.12,["#e8834f","#7fb3a3"],2);
      mug3(g,0.22,ty,0.18,"#ffffff");
    }else{
      bookStack3(g,-0.14,ty,0.05,[c[2],c[3]],2);
      mug3(g,0.24,ty,-0.1,"#ffffff");
      tinyPlant3(g,0.05,ty,-0.22,c[3],0.72);
    }
    return g;
  },
  petbed:function(c,v){
    var g=new THREE.Group();
    var ring=mesh3(new THREE.TorusGeometry(0.35,0.14,16,36),
      texMat(c[0],"fabric",0.97));
    put(g,ring,0,0.15,0,Math.PI/2);
    var inner=put(g,cyl3(0.37,0.39,0.14,c[1],30),0,0.11,0);
    inner.material=texMat(c[1],"knit",0.97);
    put(g,sph3(0.06,c[2]),0,0.19,0).scale.set(1,0.4,1.15);
    [-0.1,0,0.1].forEach(function(dx){
      put(g,sph3(0.038,c[2]),dx,0.19,0.13).scale.set(1,0.4,1.2);
    });
    var mouse=new THREE.Group();mouse.position.set(0.32,0.2,0.24);
    mouse.rotation.y=-0.6;g.add(mouse);
    put(mouse,sph3(0.085,c[2]),0,0,0).scale.set(1.25,0.8,0.9);
    put(mouse,sph3(0.04,c[2]),-0.05,0.06,0.05);
    put(mouse,sph3(0.04,c[2]),-0.05,0.06,-0.05);
    put(mouse,cone3(0.035,0.08,shade(c[2],-14),10),0.12,0,0,0,0,-Math.PI/2);
    var tailCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1,0,0),new THREE.Vector3(-0.2,0.02,0.08),
      new THREE.Vector3(-0.26,0.08,0.02)]);
    put(mouse,mesh3(new THREE.TubeGeometry(tailCurve,12,0.014,8),
      texMat(shade(c[2],-20),"knit",0.96)));
    void v;
    return g;
  },
  /* ---- 夢幻小屋隱藏系列專屬造型 ---- */
  xmastree:function(c,v){
    var g=new THREE.Group();
    put(g,cyl3(0.09,0.12,0.3,c[3],14),0,0.15,0).material=texMat(c[3],"wood",0.8);
    put(g,cyl3(0.3,0.36,0.07,"#c94f4f",24),0,0.035,0)
      .material=texMat("#c94f4f","fabric",0.8);
    var tiers=[[0.52,0.78,0.62],[0.42,0.68,1.08],[0.31,0.58,1.5],[0.2,0.48,1.88]];
    tiers.forEach(function(t,i){
      var cone=put(g,cone3(t[0],t[1],shade(c[0],i*5-6),26),0,t[2],0);
      cone.material=texMat(shade(c[0],i*5-6),"fabric",0.9);
      /* 每層下緣一圈蓬鬆葉球 */
      for(var k=0;k<9;k++){
        var a=k/9*Math.PI*2+i*0.35;
        var blob=put(g,sph3(t[0]*0.24,shade(c[0],i*5-2)),
          Math.cos(a)*t[0]*0.86,t[2]-t[1]/2+0.06,Math.sin(a)*t[0]*0.86);
        blob.material=texMat(shade(c[0],i*5-2),"fabric",0.92);
        blob.scale.y=0.72;blob.castShadow=false;
      }
      /* 金色燈串 */
      var gar=mesh3(new THREE.TorusGeometry(t[0]*0.92,0.016,6,40),
        glowMat("#f9d976",0.85));
      put(g,gar,0,t[2]-t[1]*0.18,0,Math.PI/2);gar.castShadow=false;
    });
    /* 彩球 */
    var ornCols=["#c94f4f","#f9d976","#ffffff","#7fb3c9","#f6b8d0"];
    for(var oi=0;oi<22;oi++){
      var ot=tiers[oi%4],oa=oi*2.4;
      var orad=ot[0]*(0.55+(oi%3)*0.16);
      var oy=ot[2]-ot[1]/2+0.14+(oi%3)*0.13;
      var orn=put(g,sph3(0.045,ornCols[oi%5]),
        Math.cos(oa)*orad,oy,Math.sin(oa)*orad);
      orn.material=m3(ornCols[oi%5],0.25,{metalness:0.35});
      orn.castShadow=false;
    }
    /* 樹頂星星 */
    var starShape=new THREE.Shape();
    for(var si=0;si<10;si++){
      var sa=-Math.PI/2+si*Math.PI/5,sr=si%2?0.075:0.17;
      var sx=Math.cos(sa)*sr,sy=Math.sin(sa)*sr;
      if(si)starShape.lineTo(sx,sy);else starShape.moveTo(sx,sy);
    }
    starShape.closePath();
    var star=mesh3(new THREE.ExtrudeGeometry(starShape,
      {depth:0.045,bevelEnabled:true,bevelThickness:0.015,bevelSize:0.015,bevelSegments:2}),
      glowMat("#f9d976",1.15));
    put(g,star,0,2.24,-0.02);star.castShadow=false;
    glowSprite(g,0,2.24,0.1,0.85,"#ffe3b3",0.5);
    glowSprite(g,0,1.15,0.25,1.5,"#ffd9a0",0.34);
    /* 禮物盒 */
    [["#7fb3c9","#ffffff",-0.42,0.3,0.3,0.24],["#c94f4f","#f9d976",0.4,0.34,0.34,0.2],
     ["#7fb3a3","#ffffff",0.44,-0.18,0.26,0.18],["#f6b8d0","#c94f4f",-0.4,-0.22,0.24,0.16]
    ].forEach(function(gf){
      var gift=new THREE.Group();gift.position.set(gf[2],0,gf[3]);
      gift.rotation.y=gf[2]*0.7;g.add(gift);
      put(gift,rbox3(gf[4],gf[5],gf[4]*0.85,gf[0],0.02),0,gf[5]/2,0)
        .material=texMat(gf[0],"fabric",0.75);
      put(gift,box3(gf[4]+0.012,gf[5]+0.012,0.055,gf[1]),0,gf[5]/2,0).castShadow=false;
      put(gift,box3(0.055,gf[5]+0.012,gf[4]*0.85+0.012,gf[1]),0,gf[5]/2,0).castShadow=false;
      put(gift,sph3(0.045,gf[1]),0,gf[5]+0.03,0).scale.set(1.4,0.55,0.8);
    });
    addPointLight(g,0,1.4,0.35,"#ffd9a0",4.5,3.6);
    void v;
    return g;
  },
  nightstand:function(c,v){
    var g=new THREE.Group();
    put(g,wbox3(0.82,0.66,0.66,c[0],0.04),0,0.42,0);
    put(g,wbox3(0.9,0.06,0.72,shade(c[0],13),0.025),0,0.78,0);
    [0.6,0.3].forEach(function(y){
      put(g,wbox3(0.68,0.24,0.04,shade(c[0],8),0.02),0,y,0.34);
      put(g,box3(0.54,0.14,0.015,shade(c[0],-4)),0,y,0.365).castShadow=false;
      var knob=put(g,sph3(0.038,c[3]),0,y,0.4);
      knob.material=m3(c[3],0.3,{metalness:0.65});
    });
    legs4(g,0.68,0.52,0.1,c[3]);
    /* 小檯燈：陶土底座 + 奶油燈罩 */
    var lampBase=new THREE.Group();lampBase.position.set(-0.12,0.81,-0.08);g.add(lampBase);
    var pts=[];
    [[0.001,0],[0.11,0],[0.13,0.07],[0.07,0.2],[0.045,0.3]]
      .forEach(function(p){pts.push(new THREE.Vector2(p[0],p[1]))});
    put(lampBase,mesh3(new THREE.LatheGeometry(pts,22),m3(c[2],0.35)));
    var shadeM=mesh3(new THREE.CylinderGeometry(0.15,0.21,0.26,26,1,true),
      texMat(c[1],"weave",0.88,{side:THREE.DoubleSide,
        emissive:new THREE.Color("#ffd9a0"),emissiveIntensity:0.45}));
    put(lampBase,shadeM,0,0.42,0);
    put(lampBase,sph3(0.06,"#fff3cf"),0,0.38,0).material=glowMat("#fff3cf",1.6);
    glowSprite(lampBase,0,0.4,0.06,0.85,"#ffd9a0",0.5);
    bookStack3(g,0.24,0.81,0.14,[c[2],"#7fb3a3"],2);
    mug3(g,0.28,0.81,-0.18,"#ffffff");
    addPointLight(g,-0.12,1.25,0.1,"#ffd9a0",3.6,3.2);
    void v;
    return g;
  },
  plantcluster:function(c,v){
    var g=new THREE.Group();
    var pots=[
      {x:-0.62,z:0.05,r:0.27,h:0.44,col:"#fdf3e0",top:0,scale:1.05},
      {x:-0.08,z:-0.12,r:0.33,h:0.52,col:c[2],top:0,scale:1.35},
      {x:0.48,z:0.02,r:0.26,h:0.42,col:c[3],top:2,scale:0.95},
      {x:0.82,z:0.22,r:0.17,h:0.28,col:"#fdf3e0",top:0,scale:0.62},
      {x:-0.78,z:0.34,r:0.15,h:0.24,col:"#ffffff",top:2,scale:0.55}
    ];
    pots.forEach(function(pn){
      var pot=put(g,cyl3(pn.r,pn.r*0.78,pn.h,pn.col,24),pn.x,pn.h/2,pn.z);
      pot.material=texMat(pn.col,"fabric",0.82);
      put(g,cyl3(pn.r*1.06,pn.r*1.06,pn.h*0.2,shade(pn.col,12),24),
        pn.x,pn.h*0.94,pn.z).material=texMat(shade(pn.col,12),"fabric",0.82);
      put(g,cyl3(pn.r*0.88,pn.r*0.88,0.04,"#5b4632",24),pn.x,pn.h+0.01,pn.z)
        .castShadow=false;
      var top=new THREE.Group();top.position.set(pn.x,pn.h+0.02,pn.z);g.add(top);
      plantTop(top,["#5b9a68","#7cb98a","#f6b8d0",c[3]],pn.top,pn.scale);
      if(R3)R3.anims.push({kind:"sway",obj:top,phase:Math.random()*6});
    });
    /* 澆水壺 */
    var can=new THREE.Group();can.position.set(0.62,0,0.42);can.rotation.y=-0.5;g.add(can);
    var body=put(can,cyl3(0.17,0.19,0.3,c[2],24),0,0.15,0);
    body.material=m3(c[2],0.35,{metalness:0.45});
    put(can,cyl3(0.1,0.13,0.07,shade(c[2],14),20),0,0.33,0)
      .material=m3(shade(c[2],14),0.35,{metalness:0.45});
    var spout=put(can,cyl3(0.035,0.055,0.42,shade(c[2],-8),14),-0.26,0.22,0,0,0,0.85);
    spout.material=m3(shade(c[2],-8),0.35,{metalness:0.45});
    put(can,cone3(0.085,0.1,shade(c[2],6),18),-0.43,0.36,0,0,0,0.85)
      .material=m3(shade(c[2],6),0.35,{metalness:0.45});
    var handle=mesh3(new THREE.TorusGeometry(0.15,0.026,8,24,Math.PI),
      m3(shade(c[2],-14),0.35,{metalness:0.45}));
    put(can,handle,0.05,0.3,0,0,0,-0.5);
    var grip=mesh3(new THREE.TorusGeometry(0.12,0.024,8,22,Math.PI),
      m3(shade(c[2],-14),0.35,{metalness:0.45}));
    put(can,grip,0.19,0.17,0,0,0,-Math.PI/2);
    void v;
    return g;
  },
  wreath:function(c,v){
    var g=new THREE.Group();
    var ring=mesh3(new THREE.TorusGeometry(0.4,0.13,14,40),
      texMat(c[0],"fabric",0.92));
    put(g,ring,0,0,0);
    for(var i=0;i<18;i++){
      var a=i/18*Math.PI*2;
      var leaf=put(g,sph3(0.095,i%2?shade(c[0],14):shade(c[0],-10)),
        Math.cos(a)*0.4,Math.sin(a)*0.4,0.05);
      leaf.material=texMat(i%2?shade(c[0],14):shade(c[0],-10),"fabric",0.92);
      leaf.scale.set(1.25,0.8,0.7);leaf.rotation.z=a;leaf.castShadow=false;
      if(i%3===0){
        var berry=put(g,sph3(0.042,c[2]),Math.cos(a)*0.47,Math.sin(a)*0.47,0.1);
        berry.material=m3(c[2],0.3);berry.castShadow=false;
      }
      if(i%4===2)put(g,sph3(0.034,"#f9d976"),
        Math.cos(a)*0.33,Math.sin(a)*0.33,0.11)
        .material=m3("#f9d976",0.3,{metalness:0.55});
    }
    /* 中央雛菊 */
    for(var k=0;k<8;k++){
      var pa=k/8*Math.PI*2;
      var pet=put(g,sph3(0.085,"#ffffff"),Math.cos(pa)*0.13,Math.sin(pa)*0.13,0.06);
      pet.material=texMat("#ffffff","fabric",0.95);
      pet.scale.set(1.3,0.68,0.4);pet.rotation.z=pa;pet.castShadow=false;
    }
    var center=put(g,sph3(0.075,"#f2d06b"),0,0,0.09);
    center.material=texMat("#f2d06b","knit",0.95);center.scale.z=0.6;
    /* 紅蝴蝶結 */
    [-1,1].forEach(function(dir){
      var loop=put(g,cone3(0.11,0.24,c[2],16),dir*0.13,-0.52,0.08,0,0,dir*1.9);
      loop.material=texMat(c[2],"fabric",0.85);loop.scale.z=0.55;
      put(g,fbox3(0.09,0.24,0.035,shade(c[2],-8),0.015),
        dir*0.07,-0.68,0.06,0,0,dir*0.28);
    });
    put(g,sph3(0.055,shade(c[2],-16)),0,-0.52,0.1).scale.z=0.7;
    glowSprite(g,0,0,0.2,0.9,"#ffe3b3",0.26);
    void v;
    return g;
  },
  stringlights:function(c,v){
    var g=new THREE.Group();
    [[0.34,0.3],[0.02,0.34]].forEach(function(row,ri){
      var pts=[];
      for(var i=0;i<=20;i++){
        var t=i/20;
        pts.push(new THREE.Vector3(-0.85+t*1.7,
          row[0]-Math.sin(t*Math.PI)*row[1],0.02+ri*0.03));
      }
      var wire=mesh3(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts),40,0.012,6),m3(c[3],0.8));
      wire.castShadow=false;g.add(wire);
      for(var bi=0;bi<7;bi++){
        var bt=(bi+0.5)/7;
        var bx=-0.85+bt*1.7,by=row[0]-Math.sin(bt*Math.PI)*row[1];
        put(g,cyl3(0.014,0.014,0.07,c[3],6),bx,by-0.035,0.02+ri*0.03)
          .castShadow=false;
        var bulbCol=(bi+ri)%3===1?"#f6b8d0":c[0];
        var bulb=put(g,sph3(0.05,bulbCol),bx,by-0.12,0.02+ri*0.03);
        bulb.material=glowMat(bulbCol,1.5);bulb.castShadow=false;
        bulb.scale.y=1.25;
        glowSprite(g,bx,by-0.12,0.1+ri*0.03,0.34,"#ffe3b3",0.42);
      }
    });
    addPointLight(g,0,0,0.35,"#ffd9a0",3.4,3.4);
    void v;
    return g;
  }
};
function addPointLight(parent,x,y,z,color,intensity,dist){
  if(!R3||R3.lightCount>=3)return null;
  R3.lightCount++;
  var l=new THREE.PointLight(new THREE.Color(color),intensity,dist,1.8);
  l.position.set(x,y,z);
  parent.add(l);
  if(R3.daylight)R3.daylight.pointLights.push({light:l,base:intensity});
  return l;
}
function buildFurniture3D(it){
  var fn=BUILD3[it.arch];
  var g=fn?fn(it.colors,it.variant,it):rbox3(0.8,0.8,0.8,it.colors[0],0.08);
  if(it.cat!=="wall"&&it.arch!=="rug")
    contactShadow(g,(it.fw||1)+0.42,(it.fd||1)+0.42,0.32);
  /* 細小零件不投陰影：畫面更乾淨、手機也更省力 */
  g.traverse(function(o){
    if(o.isMesh&&o.geometry){
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
      var bs=o.geometry.boundingSphere;
      if(bs&&bs.radius<0.085)o.castShadow=false;
    }
  });
  if(it.rarity>=3&&it.arch!=="rug"){
    var sp=put(g,sph3(0.045,"#f9d976"),0.34,1.05,0.2);
    sp.material=glowMat("#f9d976",1.2);sp.castShadow=false;
    var sp2=put(g,sph3(0.032,"#f9d976"),-0.36,0.86,-0.1);
    sp2.material=glowMat("#f9d976",1.2);sp2.castShadow=false;
    if(R3)R3.anims.push({kind:"sparkle",obj:sp,baseY:1.05,phase:Math.random()*6});
  }
  return g;
}

/* ---- 房間本體：主房間 / 閣樓 / 庭院 ---- */
function wallSlotWorld(wall,slot){
  /* 掛點靠後左牆角錨定（格子座標 1.3+slot*1.8），主房間擴建後不跑位 */
  var half=roomGridSize(ui.gameRoom)/2,along=1.3+slot*1.8-half;
  if(wall===0)return {x:along,y:2.32,z:-(half-0.1),ry:0};
  return {x:-(half-0.1),y:2.32,z:along,ry:Math.PI/2};
}
/* 門上掛飾 3D：掛在門的正面（door group 本地座標，中心在掛點） */
function buildDoorDecor3D(it){
  var c=it.colors,v=it.variant,g=new THREE.Group();
  if(v===0||v===1){ /* 花圈 */
    var ring=mesh3(new THREE.TorusGeometry(0.24,0.075,12,30),
      texMat(c[0],"fabric",0.95));
    g.add(ring);
    for(var i=0;i<10;i++){
      var a=i/10*Math.PI*2;
      put(g,sph3(0.045,i%2?c[2]:"#f9d976"),
        Math.cos(a)*0.24,Math.sin(a)*0.24,0.07).castShadow=false;
    }
    [-0.06,0.06].forEach(function(x){
      var bow=put(g,cone3(0.055,0.11,c[2],10),x,-0.27,0.05,0,0,x>0?-1.2:1.2);
      bow.castShadow=false;
    });
  }else if(v===2){ /* 鈴鐺 */
    put(g,cyl3(0.012,0.012,0.18,c[3],8),0,0.3,0);
    var bell=put(g,sph3(0.17,c[0]),0,0.02,0.02);
    bell.material=m3(c[0],0.28,{metalness:0.75});bell.scale.y=1.08;
    put(g,cyl3(0.19,0.21,0.05,shade(c[0],-16),24),0,-0.14,0.02)
      .material=m3(shade(c[0],-16),0.3,{metalness:0.7});
    put(g,sph3(0.05,shade(c[0],-28)),0,-0.22,0.02);
    [-0.07,0.07].forEach(function(x){
      put(g,cone3(0.05,0.1,c[2],10),x,0.24,0.04,0,0,x>0?-1.2:1.2).castShadow=false;
    });
  }else if(v===3){ /* 木牌 */
    put(g,cyl3(0.01,0.01,0.34,c[3],8),-0.16,0.32,0,0,0,0.5);
    put(g,cyl3(0.01,0.01,0.34,c[3],8),0.16,0.32,0,0,0,-0.5);
    put(g,tbox3(0.52,0.44,0.05,c[0],"wood",0.03,0.75),0,0,0.02);
    var heart=mesh3(new THREE.SphereGeometry(0.09,18,14),m3(c[2],0.6));
    put(g,heart,0,0.03,0.07);heart.scale.set(1.15,1.05,0.45);
    put(g,cone3(0.085,0.14,c[2],18),0,-0.09,0.07,Math.PI).scale.z=0.45;
  }else if(v===4){ /* 星星燈串 */
    [-0.05,0.14].forEach(function(y0,row){
      for(var i=0;i<7;i++){
        var x=-0.36+i*0.12,y=y0-Math.sin(i/6*Math.PI)*0.07;
        var st=put(g,sph3(0.042,i%3===1?c[2]:c[0]),x,y,0.05);
        st.material=glowMat(i%3===1?c[2]:c[0],1.5);st.castShadow=false;
        if(R3)R3.anims.push({kind:"bulb",mat:st.material,phase:i*0.7+row*2});
      }
    });
  }else if(v===5){ /* 星星 */
    put(g,cyl3(0.01,0.01,0.2,c[3],8),0,0.34,0);
    var shape=new THREE.Shape();
    for(var i2=0;i2<10;i2++){
      var a2=-Math.PI/2+i2*Math.PI/5,r2=i2%2?0.13:0.3;
      var px=Math.cos(a2)*r2,py=Math.sin(a2)*r2;
      if(i2)shape.lineTo(px,py);else shape.moveTo(px,py);
    }
    shape.closePath();
    var star=mesh3(new THREE.ExtrudeGeometry(shape,{depth:0.06,bevelEnabled:true,
      bevelThickness:0.02,bevelSize:0.02,bevelSegments:2}),texMat(c[0],"fabric",0.85));
    put(g,star,0,0,0);
    put(g,sph3(0.028,"#33254d"),-0.07,0.03,0.1).castShadow=false;
    put(g,sph3(0.028,"#33254d"),0.07,0.03,0.1).castShadow=false;
    put(g,sph3(0.04,"#ffd9e4"),-0.14,-0.04,0.1).scale.z=0.4;
    put(g,sph3(0.04,"#ffd9e4"),0.14,-0.04,0.1).scale.z=0.4;
  }else if(v===6){ /* 蝴蝶結 */
    [-1,1].forEach(function(sd){
      var loop=put(g,sph3(0.17,sd<0?c[0]:shade(c[0],10)),sd*0.19,0.06,0.03);
      loop.scale.set(1.25,0.72,0.42);loop.rotation.z=sd*0.35;
      var tail=put(g,tbox3(0.13,0.3,0.04,shade(c[0],-8),"fabric",0.03,0.9),
        sd*0.11,-0.24,0.02);
      tail.rotation.z=sd*0.22;
    });
    put(g,sph3(0.085,c[2]),0,0.02,0.08).scale.z=0.7;
  }else{ /* 燈籠 */
    put(g,cyl3(0.01,0.01,0.2,c[3],8),0,0.36,0);
    var body=put(g,sph3(0.21,c[0]),0,0.02,0.05);
    body.material=texMat(c[0],"weave",0.9,{emissive:new THREE.Color(c[0]),
      emissiveIntensity:0.35});
    body.scale.y=1.12;
    put(g,cyl3(0.1,0.1,0.05,c[3],18),0,0.27,0.05);
    put(g,cyl3(0.1,0.1,0.05,c[3],18),0,-0.23,0.05);
    put(g,cyl3(0.012,0.012,0.16,c[2],8),0,-0.33,0.05);
    glowSprite(g,0,0.02,0.2,0.85,"#ffd9a0",0.45);
    addPointLight(g,0,0.02,0.35,"#ffd9a0",2.4,3);
  }
  return g;
}
/* 窗光光斑：依目前房間擺了幾扇窗戶家具生成（沒有窗就沒有陽光/月光斑）。
   白天是陽光、黃昏暖橘、夜晚是淡淡月光，顏色與強度由 applyDaylight3D 控制。
   窗戶移動/換牆時 refreshPlacedVisual 會呼叫這裡重排光斑。 */
function updateWindowLight3D(){
  if(!R3||!R3.scene)return;
  if(R3.windowPatchGroup){
    R3.scene.remove(R3.windowPatchGroup);
    R3.windowPatchGroup=null;
  }
  if(R3.daylight)R3.daylight.patches=
    R3.daylight.patches.filter(function(p){return !p.window});
  if(R3.roomId==="garden")return; /* 庭院本來就在戶外 */
  var wins=placedInRoom(R3.roomId).filter(function(p){
    var it=gameItem(p.id);return it&&it.arch==="window";
  });
  if(!wins.length)return;
  var grp=new THREE.Group();R3.scene.add(grp);
  R3.windowPatchGroup=grp;
  var sunTex=canvasTex(256,256,function(ctx){
    var gr=ctx.createLinearGradient(0,0,0,256);
    gr.addColorStop(0,"rgba(255,255,255,.95)");
    gr.addColorStop(0.7,"rgba(255,255,255,.45)");
    gr.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=gr;ctx.fillRect(0,0,256,256);
    ctx.globalCompositeOperation="destination-out";
    ctx.fillStyle="rgba(0,0,0,.55)";
    ctx.fillRect(122,0,12,256);
    ctx.fillRect(0,84,256,10);
    ctx.fillRect(0,168,256,10);
    var side=ctx.createLinearGradient(0,0,256,0);
    side.addColorStop(0,"rgba(0,0,0,1)");side.addColorStop(0.18,"rgba(0,0,0,0)");
    side.addColorStop(0.82,"rgba(0,0,0,0)");side.addColorStop(1,"rgba(0,0,0,1)");
    ctx.fillStyle=side;ctx.fillRect(0,0,256,256);
  });
  wins.forEach(function(p){
    var s=wallSlotWorld(p.wall||0,p.slot||0);
    var patch=mesh3(new THREE.PlaneGeometry(2.3,3.4),
      new THREE.MeshBasicMaterial({map:sunTex,transparent:true,opacity:0.33,
        depthWrite:false,blending:THREE.AdditiveBlending}));
    patch.rotation.x=-Math.PI/2;
    var half=roomGridSize(R3.roomId)/2;
    if(p.wall){
      patch.position.set(-(half-1.95),0.032,(s.z+half)*0.88-half+0.48);
      patch.rotation.z=Math.PI/2+0.16;
    }else{
      patch.position.set((s.x+half)*0.88-half+0.48,0.032,-(half-1.95));
      patch.rotation.z=0.16;
    }
    patch.castShadow=false;patch.receiveShadow=false;patch.renderOrder=1;
    grp.add(patch);
    if(R3.daylight)R3.daylight.patches.push(
      {mat:patch.material,base:0.33,window:true});
  });
  if(R3.daylightInfo)applyDaylight3D();
}
function buildRoomShell(roomId){
  var g=new THREE.Group();
  var garden=roomId==="garden",attic=roomId==="attic";
  /* 主房間擴建後地板格數變多（閣樓/庭院固定 8）：外殼跟著長大，
     門、吊燈、牆面掛點靠後左牆角錨定，舊佈置不跑位 */
  var N=roomGridSize(roomId),half=N/2;
  var wallIt=surfaceItem(roomId,"wall"),floorIt=surfaceItem(roomId,"floor");
  /* 底座下的柔和影子：整間房縮小入鏡、四周留白時，娃娃屋像放在桌面上 */
  var blobTex=canvasTex(256,256,function(ctx){
    var gr=ctx.createRadialGradient(128,128,10,128,128,126);
    gr.addColorStop(0,"rgba(96,66,38,.36)");
    gr.addColorStop(0.62,"rgba(96,66,38,.19)");
    gr.addColorStop(1,"rgba(96,66,38,0)");
    ctx.fillStyle=gr;ctx.fillRect(0,0,256,256);
  });
  var blob=mesh3(new THREE.PlaneGeometry(N+7,N+7),
    new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false}),0,-0.62,0);
  blob.rotation.x=-Math.PI/2;blob.castShadow=false;blob.receiveShadow=false;
  g.add(blob);
  /* 娃娃屋底座：木紋台座 + 深色收邊線（參考圖底座的味道） */
  var plinth=put(g,tbox3(N+0.9,0.55,N+0.9,garden?"#8a6a4a":"#c99a68","wood",0.14,0.72),0,-0.3,0);
  plinth.castShadow=false;
  put(g,tbox3(N+0.98,0.09,N+0.98,garden?"#6f5238":"#a87c4e","wood",0.03,0.7),0,-0.5,0)
    .castShadow=false;
  put(g,tbox3(N+0.55,0.16,N+0.55,garden?"#7ab35e":"#e3c298","wood",0.06,0.8),0,-0.06,0)
    .castShadow=false;
  /* 地板 */
  var floorMat;
  if(floorIt){
    floorMat=new THREE.MeshStandardMaterial({map:surfaceTexture(floorIt,"floor"),
      roughness:0.62,bumpMap:R3_SOFTWARE?null:grainTex("wood"),bumpScale:0.12});
  }else if(garden){
    floorMat=new THREE.MeshStandardMaterial({map:canvasTex(256,256,function(ctx){
      ctx.fillStyle="#8fbf6a";ctx.fillRect(0,0,256,256);
      for(var i=0;i<46;i++){
        ctx.fillStyle=i%2?"rgba(111,174,94,.5)":"rgba(165,212,135,.45)";
        ctx.beginPath();
        ctx.ellipse((i*67)%256,(i*113)%256,26+(i%4)*9,15+(i%3)*7,i,0,7);
        ctx.fill();
      }
      for(var j=0;j<1500;j++){
        ctx.strokeStyle=j%3?"rgba(76,138,90,.55)":"rgba(178,222,150,.6)";
        ctx.lineWidth=1.6;
        var gx=(j*53)%256,gy=(j*97)%256;
        ctx.beginPath();ctx.moveTo(gx,gy);
        ctx.quadraticCurveTo(gx+2,gy-6,gx+((j%5)-2),gy-10);ctx.stroke();
      }
    },4,4),roughness:0.95,bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.2});
  }else{
    floorMat=new THREE.MeshStandardMaterial({map:surfaceTexture(null,"floor"),
      roughness:0.62,bumpMap:R3_SOFTWARE?null:grainTex("wood"),bumpScale:0.12});
  }
  floorMat.envMapIntensity=0.55;
  /* 擴建後地板紋路密度不變：貼圖重複次數跟著格數放大，不被拉長 */
  if(N>8&&floorMat.map){
    floorMat.map.wrapS=floorMat.map.wrapT=THREE.RepeatWrapping;
    floorMat.map.repeat.set(N/8,N/8);floorMat.map.needsUpdate=true;
  }
  var floor=mesh3(new THREE.PlaneGeometry(N+0.3,N+0.3),floorMat,0,0.021,0);
  floor.rotation.x=-Math.PI/2;floor.castShadow=false;
  g.add(floor);
  /* 牆角環境遮蔽：沿牆腳的漸層暗暈，讓房間有「角落」的深度 */
  function aoStrip(w,h,x,y,z,ry,floorStrip,opacity){
    var tex=canvasTex(128,128,function(ctx){
      /* 地板條：暗邊朝牆（貼圖上方）；牆面條：暗邊朝下（貼圖下方） */
      var gr=floorStrip?ctx.createLinearGradient(0,0,0,128)
                       :ctx.createLinearGradient(0,128,0,0);
      gr.addColorStop(0,"rgba(84,58,36,.9)");
      gr.addColorStop(0.55,"rgba(84,58,36,.38)");
      gr.addColorStop(1,"rgba(84,58,36,0)");
      ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
    });
    var geo=new THREE.PlaneGeometry(w,h);
    if(floorStrip)geo.rotateX(-Math.PI/2);
    var m=mesh3(geo,new THREE.MeshBasicMaterial({map:tex,transparent:true,
        opacity:opacity||0.4,depthWrite:false}),x,y,z);
    if(ry)m.rotation.y=ry;
    m.castShadow=false;m.receiveShadow=false;m.renderOrder=1;
    g.add(m);return m;
  }
  if(garden){
    /* 石板小徑 + 花叢 */
    for(var si=0;si<5;si++){
      var stone=put(g,cyl3(0.42,0.47,0.06,"#f2dfba",22),((si%2)?0.24:-0.24),0.05,3.4-si*1.35);
      stone.material=texMat("#f2dfba","fabric",0.9);
      stone.scale.z=0.72;stone.castShadow=false;
      put(g,cyl3(0.3,0.33,0.065,"#e6cf9f",20),((si%2)?0.24:-0.24),0.052,3.4-si*1.35)
        .scale.z=0.7;
    }
    var fcols=["#f6b8d0","#f9d976","#ffffff","#ef6a8a","#b79ced"];
    for(var fi=0;fi<40;fi++){
      var fx=-3.8+((fi*137)%760)/100,fz=-3.7+((fi*211)%740)/100;
      if(Math.abs(fx)<0.85&&fz>-2.4)continue;
      put(g,cyl3(0.016,0.02,0.17,"#5b9a68",6),fx,0.1,fz).castShadow=false;
      for(var pk=0;pk<5;pk++){
        var pet=put(g,sph3(0.04,fcols[fi%5]),
          fx+Math.cos(pk*1.257)*0.045,0.21,fz+Math.sin(pk*1.257)*0.045);
        pet.scale.y=0.55;pet.castShadow=false;
      }
      put(g,sph3(0.032,"#f9d976"),fx,0.23,fz).castShadow=false;
    }
    /* 柵欄（後 + 左）木紋 */
    var fenceMat="#e6c491";
    for(var pi=0;pi<=16;pi++){
      var px=-4.1+pi*0.5125;
      put(g,tbox3(0.3,1.05,0.09,fenceMat,"wood",0.05,0.82),px,0.55,-4.12);
      put(g,cone3(0.21,0.24,fenceMat,4),px,1.19,-4.12,0,Math.PI/4).scale.z=0.32;
      put(g,tbox3(0.09,1.05,0.3,fenceMat,"wood",0.05,0.82),-4.12,0.55,px);
      put(g,cone3(0.21,0.24,fenceMat,4),-4.12,1.19,px,0,Math.PI/4).scale.x=0.32;
    }
    put(g,tbox3(8.5,0.13,0.06,"#d9b57e","wood",0.02,0.82),0,0.82,-4.18);
    put(g,tbox3(8.5,0.13,0.06,"#d9b57e","wood",0.02,0.82),0,0.38,-4.18);
    put(g,tbox3(0.06,0.13,8.5,"#d9b57e","wood",0.02,0.82),-4.18,0.82,0);
    put(g,tbox3(0.06,0.13,8.5,"#d9b57e","wood",0.02,0.82),-4.18,0.38,0);
    /* 燈串掛在柵欄上 */
    for(var li=0;li<13;li++){
      var lx=-3.9+li*0.65,ly=1.28-Math.sin(li/12*Math.PI)*0.16;
      var lb=put(g,sph3(0.05,["#f9d976","#f6b8d0","#a8d8f0"][li%3]),lx,ly,-4.0);
      lb.material=glowMat(["#f9d976","#f6b8d0","#a8d8f0"][li%3],1.4);
      lb.castShadow=false;
      if(R3)R3.anims.push({kind:"bulb",mat:lb.material,phase:li*0.8});
    }
    /* 大樹 + 灌木 + 雲 + 太陽 */
    [[-3.55,-3.45,1.15],[3.6,-3.55,0.95]].forEach(function(tr){
      var tree=new THREE.Group();tree.position.set(tr[0],0,tr[1]);tree.scale.setScalar(tr[2]);
      g.add(tree);
      var trunk=put(tree,cyl3(0.16,0.27,1.55,"#8a6a4a",16),0,0.77,0);
      trunk.material=texMat("#8a6a4a","wood",0.9);
      put(tree,cyl3(0.07,0.1,0.8,"#8a6a4a",10),-0.3,1.5,0.05,0,0,0.65)
        .material=texMat("#8a6a4a","wood",0.9);
      put(tree,cyl3(0.06,0.09,0.7,"#8a6a4a",10),0.3,1.55,-0.05,0,0,-0.6)
        .material=texMat("#8a6a4a","wood",0.9);
      [[0,2.05,0,0.95,"#639e52"],[-0.62,1.7,0.14,0.66,"#74b45f"],
       [0.6,1.76,-0.1,0.6,"#578f47"],[-0.25,2.42,-0.15,0.58,"#7fbc6a"],
       [0.38,2.36,0.2,0.5,"#6fae5e"],[0,1.62,0.42,0.52,"#86c473"]].forEach(function(cp){
        var blob2=put(tree,sph3(cp[3],cp[4]),cp[0],cp[1],cp[2]);
        blob2.material=texMat(cp[4],"fabric",0.95);
        blob2.scale.y=0.88;
      });
      [[-0.4,2.25,0.72],[0.45,1.95,0.74],[0.05,2.55,0.52],[-0.7,1.85,0.5]].forEach(function(pn){
        put(tree,sph3(0.085,"#ef6a8a"),pn[0],pn[1],pn[2]).castShadow=false;
        put(tree,sph3(0.04,"#ffffff"),pn[0],pn[1]+0.05,pn[2]+0.05).castShadow=false;
      });
      contactShadow(tree,2.3,2.3,0.3);
      if(R3)R3.anims.push({kind:"tree",obj:tree,phase:tr[0]});
    });
    [[-3.7,1.8],[3.75,0.6],[-2.2,-3.75],[2.4,-3.8]].forEach(function(pn){
      var bush=put(g,sph3(0.42,"#74b45f"),pn[0],0.34,pn[1]);
      bush.material=texMat("#74b45f","fabric",0.95);bush.scale.y=0.78;
      var bush2=put(g,sph3(0.3,"#8fca7d"),pn[0]+0.34,0.28,pn[1]+0.12);
      bush2.material=texMat("#8fca7d","fabric",0.95);bush2.scale.y=0.78;
      for(var bi=0;bi<5;bi++)
        put(g,sph3(0.04,fcols[bi%5]),pn[0]-0.25+bi*0.14,0.55,pn[1]+0.28)
          .castShadow=false;
    });
    var sun=put(g,sph3(0.55,"#f9d976"),5.6,4.6,-6.5);
    sun.material=glowMat("#f9d976",1.7);sun.castShadow=false;
    var sunGlow=glowSprite(g,5.6,4.6,-6.4,3.4,"#ffe3a3",0.55,"sun");
    var cloudMats=[];
    [[-4.6,4.3,-6.8,1],[0.6,5.0,-7.4,0.8],[4.2,3.9,-6.2,0.66]].forEach(function(cl,i){
      var cloud=new THREE.Group();cloud.position.set(cl[0],cl[1],cl[2]);
      cloud.scale.setScalar(cl[3]);g.add(cloud);
      [[0,0,0,0.62],[0.55,-0.06,0,0.44],[-0.55,-0.08,0,0.4],[0.18,0.2,0,0.42]].forEach(function(pn){
        var cs=put(cloud,sph3(pn[3],"#ffffff",0.95),pn[0],pn[1],pn[2]);
        cs.material=texMat("#ffffff","fabric",0.98);
        cloudMats.push(cs.material);
        cs.scale.y=0.62;cs.castShadow=false;cs.receiveShadow=false;
      });
      if(R3)R3.anims.push({kind:"cloud",obj:cloud,baseX:cl[0],phase:i*2.3});
    });
    /* 太陽／月亮與雲交給現實時間光影控制位置與顏色 */
    if(R3&&R3.daylight)R3.daylight.celestial=
      {mesh:sun,glow:sunGlow,cloudMats:cloudMats};
    return g;
  }
  /* 牆面（後牆 + 左牆） */
  var wallTex=surfaceTexture(wallIt,"wall");
  var wallMat=new THREE.MeshStandardMaterial({map:wallTex,roughness:0.92,
    bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.1});
  wallMat.envMapIntensity=0.45;
  var wallH=attic?3.1:3.55;
  /* 擴建後壁紙圖案密度不變（重複次數跟著牆長放大） */
  if(N>8){wallTex.wrapS=wallTex.wrapT=THREE.RepeatWrapping;
    wallTex.repeat.set((N+0.55)/8.55,1);wallTex.needsUpdate=true}
  var back=mesh3(new THREE.BoxGeometry(N+0.55,wallH,0.24),wallMat,0,wallH/2,-(half+0.27));
  back.castShadow=false;g.add(back);
  var leftTex=wallTex.clone();leftTex.needsUpdate=true;
  var leftMat=new THREE.MeshStandardMaterial({map:leftTex,roughness:0.92,
    color:new THREE.Color("#e6ded2"),bumpMap:R3_SOFTWARE?null:grainTex("fabric"),bumpScale:0.1});
  leftMat.envMapIntensity=0.45;
  if(N>8){leftTex.wrapS=leftTex.wrapT=THREE.RepeatWrapping;
    leftTex.repeat.set((N+0.55)/8.55,1);leftTex.needsUpdate=true}
  var left=mesh3(new THREE.BoxGeometry(0.24,wallH,N+0.55),leftMat,-(half+0.27),wallH/2,0);
  left.castShadow=false;g.add(left);
  /* 腰板（護牆板）：壁紙貼滿整面牆，腰板只是蓋在下半部，
     可在牆紙選擇器拿掉（整面壁紙）或換顏色。木質椅軌跟著腰板一起顯示。 */
  var wainscot=wainscotColor(roomId);
  if(wainscot){
    var wainsBack=put(g,tbox3(N+0.55,0.78,0.07,wainscot,"panel",0.02,0.85),0,0.39,-(half+0.12));
    wainsBack.castShadow=false;
    var wainsLeft=put(g,tbox3(0.07,0.78,N+0.55,wainscot,"panel",0.02,0.85),-(half+0.12),0.39,0);
    wainsLeft.castShadow=false;
    put(g,tbox3(N+0.55,0.09,0.12,"#c99a68","wood",0.02,0.7),0,0.82,-(half+0.1)).castShadow=false;
    put(g,tbox3(0.12,0.09,N+0.55,"#c99a68","wood",0.02,0.7),-(half+0.1),0.82,0).castShadow=false;
  }
  put(g,tbox3(N+0.55,0.14,0.09,"#fff3dd","wood",0.02,0.8),0,0.07,-(half+0.11)).castShadow=false;
  put(g,tbox3(0.09,0.14,N+0.55,"#fff3dd","wood",0.02,0.8),-(half+0.11),0.07,0).castShadow=false;
  put(g,tbox3(N+0.62,0.17,0.36,"#d9b57e","wood",0.03,0.72),0,wallH+0.02,-(half+0.27)).castShadow=false;
  put(g,tbox3(0.36,0.17,N+0.62,"#d9b57e","wood",0.03,0.72),-(half+0.27),wallH+0.02,0).castShadow=false;
  put(g,tbox3(N+0.58,0.07,0.3,"#c99a68","wood",0.02,0.72),0,wallH-0.12,-(half+0.24)).castShadow=false;
  put(g,tbox3(0.3,0.07,N+0.58,"#c99a68","wood",0.02,0.72),-(half+0.24),wallH-0.12,0).castShadow=false;
  /* 牆角 AO：地板沿牆 + 牆面底部 + 內角 */
  aoStrip(N+0.3,1.05,0,0.028,-(half-0.34),0,true,0.42);
  aoStrip(N+0.3,1.05,-(half-0.34),0.028,0,Math.PI/2,true,0.42);
  aoStrip(N+0.3,0.85,0,0.42,-(half+0.07),0,false,0.3);
  aoStrip(N+0.3,0.85,-(half+0.07),0.42,0,Math.PI/2,false,0.3);
  /* 燈串：垂墜電線 + 暖色小燈泡（參考圖牆上的那串） */
  function stringLights(y0,z0,alongX){
    var pts=[],span=N-0.1,swags=Math.PI*4*N/8;
    for(var i=0;i<=40;i++){
      var t=i/40,along=-span/2+t*span;
      var sag=Math.sin(t*swags)*0.5+0.5;
      var y=y0-sag*0.17;
      pts.push(alongX?new THREE.Vector3(along,y,z0)
                      :new THREE.Vector3(z0,y,along));
    }
    var wire=mesh3(new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts),64,0.012,6),m3("#8a6a4a",0.8));
    wire.castShadow=false;g.add(wire);
    var bulbN=Math.round(17*N/8);
    for(var bi=0;bi<bulbN;bi++){
      var t2=bi/(bulbN-1),along2=-(half-0.15)+t2*(N-0.3);
      var sag2=Math.sin(t2*swags)*0.5+0.5;
      var by=y0-sag2*0.17-0.075;
      var bx=alongX?along2:z0,bz=alongX?z0:along2;
      put(g,cyl3(0.02,0.024,0.05,"#6b4f2a",8),bx,by+0.055,bz).castShadow=false;
      var bulb=put(g,sph3(0.048,"#ffe9b8"),bx,by,bz);
      bulb.material=glowMat("#ffd98f",1.55);bulb.castShadow=false;
      glowSprite(g,bx,by,bz+(alongX?0.06:0),0.34,"#ffd9a0",0.4);
      if(R3)R3.anims.push({kind:"bulb",mat:bulb.material,phase:bi*0.75});
    }
  }
  if(attic){
    /* 斜屋頂 + 樑 + 圓窗 + 燈串 */
    var roofMat=texMat("#8a6a8c","weave",0.92);
    var roofL=mesh3(new THREE.BoxGeometry(3.4,0.16,8.7),roofMat,-3.6,4.05,0);
    roofL.rotation.z=0.62;roofL.castShadow=false;g.add(roofL);
    var roofB=mesh3(new THREE.BoxGeometry(8.7,0.16,2.6),roofMat,0,4.0,-3.85);
    roofB.rotation.x=-0.55;roofB.castShadow=false;g.add(roofB);
    [-2.6,0,2.6].forEach(function(z){
      put(g,tbox3(0.18,0.22,0.18,"#7a5a44","wood",0.03,0.85),-4.05,3.2,z);
      var beam=put(g,tbox3(3.1,0.16,0.16,"#7a5a44","wood",0.03,0.85),-2.9,3.85,z);
      beam.rotation.z=0.62;
    });
    /* 圓窗已改成窗戶家具（舊存檔自動轉成已擺放的拱窗），
       陽光/月光光斑由 updateWindowLight3D 依窗戶家具生成 */
    stringLights(2.98,-3.96,true);
  }else{
    /* 窗戶已改成家具（可收回/移動/換牆），陽光/月光光斑依窗戶生成；
       木門（左牆）+ 藤編吊燈維持場景的一部分 */
    stringLights(3.32,-(half-0.02),true);
    stringLights(3.32,-(half-0.02),false);
    /* 木門（靠後左牆角錨定，擴建後位置不變） */
    var door=new THREE.Group();door.position.set(-(half+0.12),0,6.55-half);door.rotation.y=Math.PI/2;g.add(door);
    put(door,tbox3(1.14,2.38,0.09,"#fff3dd","wood",0.04,0.7),0,1.19,-0.03);
    put(door,tbox3(1.02,2.28,0.1,"#b98a5a","wood",0.05,0.72),0,1.15,0.02);
    [1.68,0.6].forEach(function(y){
      put(door,box3(0.72,0.84,0.03,shade("#b98a5a",-13)),0,y,0.075).castShadow=false;
      put(door,tbox3(0.62,0.74,0.03,shade("#b98a5a",9),"wood",0.02,0.72),0,y,0.085)
        .castShadow=false;
    });
    put(door,rbox3(0.09,0.3,0.03,"#c9a86a",0.015),0.4,1.12,0.09)
      .material=m3("#c9a86a",0.3,{metalness:0.7});
    put(door,sph3(0.062,"#f5b84c"),0.4,1.16,0.14)
      .material=m3("#f5b84c",0.28,{metalness:0.75});
    /* 門上掛飾：商店買、隨時更換/收回（牆紙選擇器或物品彈窗操作） */
    var ddIt=doorDecorItem();
    if(ddIt){
      var ddObj=buildDoorDecor3D(ddIt);
      ddObj.position.set(0,1.82,0.14);
      door.add(ddObj);
    }
    /* 門口地墊 */
    var mat=put(g,cyl3(0.52,0.52,0.03,"#c9a86a",28),-(half-0.38),0.035,6.55-half);
    mat.material=texMat("#c9a86a","weave",0.95);
    mat.scale.z=1.25;mat.castShadow=false;
    /* 藤編吊燈 */
    var pendant=new THREE.Group();pendant.position.set(2.3-half,0,1.7-half);g.add(pendant);
    put(pendant,cyl3(0.02,0.02,0.74,"#8a6a4a",8),0,3.2,0);
    put(pendant,cyl3(0.07,0.1,0.08,"#b98a5a",16),0,3.56,0)
      .material=m3("#b98a5a",0.35,{metalness:0.5});
    var pShade=mesh3(new THREE.CylinderGeometry(0.16,0.34,0.42,28,1,true),
      texMat("#e8c491","weave",0.9,{side:THREE.DoubleSide,
        emissive:new THREE.Color("#f6c98a"),emissiveIntensity:0.38}));
    put(pendant,pShade,0,2.72,0);
    var pRim=mesh3(new THREE.TorusGeometry(0.34,0.02,8,36),
      texMat("#c99a68","weave",0.9));
    put(pendant,pRim,0,2.51,0,Math.PI/2);pRim.castShadow=false;
    var pBulb=put(pendant,sph3(0.1,"#fff3cf"),0,2.6,0);
    pBulb.material=glowMat("#fff3cf",1.7);pBulb.castShadow=false;
    glowSprite(pendant,0,2.6,0.06,1.25,"#ffd9a0",0.5);
    addPointLight(pendant,0,2.55,0,"#ffd9a0",6,6);
  }
  return g;
}
/* ---- 芋圓 3D：大頭小身體、芋圓紫斑紋、藍眼睛 ----
   斑紋直接畫在毛皮貼圖上、貼齊身體表面，不再用凸起的球體拼，
   所以不會看起來像腫塊，也不會在斑紋邊緣投下陰影。 */
/* 沿曲線的漸細管：半徑由 radiusFn(t) 決定，尾巴這種
   根粗尖細又要圓收的形狀用它，不必再貼球收口 */
function taperedTubeGeo(curve,segs,radial,radiusFn){
  var frames=curve.computeFrenetFrames(segs,false);
  var pos=[],nor=[],uv=[],idx=[],i,j;
  for(i=0;i<=segs;i++){
    var t=i/segs,p=curve.getPointAt(t),r=radiusFn(t);
    var N=frames.normals[i],B=frames.binormals[i];
    for(j=0;j<=radial;j++){
      var a=j/radial*Math.PI*2,sin=Math.sin(a),cos=-Math.cos(a);
      var nx=cos*N.x+sin*B.x,ny=cos*N.y+sin*B.y,nz=cos*N.z+sin*B.z;
      pos.push(p.x+r*nx,p.y+r*ny,p.z+r*nz);
      nor.push(nx,ny,nz);uv.push(t,j/radial);
    }
  }
  for(i=0;i<segs;i++)for(j=0;j<radial;j++){
    var a0=i*(radial+1)+j,b0=a0+radial+1;
    idx.push(a0,b0,a0+1,b0,b0+1,a0+1);
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(nor,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  return geo;
}
function furBlob(g,cx,cy,rx,ry,color,alpha,seed){
  var wob=[1,.88,1.06,.92,1.1,.9,1.04,.94,1.08,.9,1,.95];
  [-512,0,512].forEach(function(off){ /* 跨貼圖接縫時兩邊都畫，不會斷掉 */
    g.save();g.globalAlpha=alpha;g.fillStyle=color;g.beginPath();
    for(var i=0;i<wob.length;i++){
      var a=i/wob.length*Math.PI*2,w=wob[(i+seed)%wob.length];
      var x=cx+off+Math.cos(a)*rx*w,y=cy+Math.sin(a)*ry*w;
      if(i===0)g.moveTo(x,y);
      else{
        var pa=(i-0.5)/wob.length*Math.PI*2;
        g.quadraticCurveTo(cx+off+Math.cos(pa)*rx*1.08,cy+Math.sin(pa)*ry*1.08,x,y);
      }
    }
    g.closePath();g.fill();g.restore();
  });
}
function furTexture(kind){
  /* 球體 UV：x=0 左、0.25 正面、0.5 右、0.75 背面；y=0 頭頂、1 底部 */
  return canvasTex(512,256,function(g,w,h){
    var grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,"#ffffff");grad.addColorStop(1,"#fdf1e4");
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    if(kind==="head"){
      furBlob(g,244,52,96,64,"#c9b6f0",0.95,2);   /* 右上大斑，連到紫耳朵 */
      furBlob(g,268,38,58,42,"#b79ced",0.75,5);
      furBlob(g,398,66,58,44,"#c9b6f0",0.7,7);    /* 後腦勺 */
      furBlob(g,84,34,34,24,"#d9cdf6",0.55,3);    /* 左耳邊小斑 */
    }else{
      furBlob(g,128,158,72,74,"#fdf6ff",0.95,1);  /* 肚肚 */
      furBlob(g,282,92,88,68,"#c9b6f0",0.95,4);   /* 右側大斑 */
      furBlob(g,300,74,50,42,"#b79ced",0.7,8);
      furBlob(g,404,80,72,58,"#c9b6f0",0.75,6);   /* 背部 */
      furBlob(g,36,120,40,34,"#d9cdf6",0.6,9);    /* 左側小斑 */
    }
    /* 細細的毛流，讓斑紋邊緣像毛而不是色塊貼紙 */
    g.strokeStyle="rgba(150,130,190,.10)";g.lineWidth=1.4;
    for(var i=0;i<90;i++){
      var x=(i*67)%w,y=(i*41)%h;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+5,y+7,x+2,y+14);g.stroke();
    }
  });
}
function furMat(kind){
  var m=new THREE.MeshStandardMaterial({map:furTexture(kind),roughness:0.88,metalness:0});
  m.envMapIntensity=0.45;return m;
}
function buildCat3D(){
  var cat=new THREE.Group();
  var bob=new THREE.Group();cat.add(bob);
  var fur="#ffffff",patch="#cdbcf2",patchD="#b79ced";
  /* 尾巴：放在背後正中間，根部埋在身體裡面，搖動的樞紐就在尾根，
     不管怎麼搖尾根都不會離開身體；曲線沿著背部中央往上長，
     粗細由尾根往尾尖漸細、尾尖圓收，不另外貼一顆球收口。
     粗細是上一版的兩倍，長度維持上一版。
     白色漸層到芋圓紫尾尖，畫在尾巴貼圖上 */
  var tail=new THREE.Group();tail.position.set(0,0.38,-0.18);bob.add(tail);
  var tailCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,0,0),new THREE.Vector3(0,-0.025,-0.09),
    new THREE.Vector3(0,0.01,-0.155),new THREE.Vector3(0,0.095,-0.19),
    new THREE.Vector3(0,0.19,-0.175),new THREE.Vector3(0,0.26,-0.14)]);
  var tailTex=canvasTex(256,64,function(g,w,h){
    var grad=g.createLinearGradient(0,0,w,0);
    grad.addColorStop(0,"#ffffff");grad.addColorStop(0.68,"#ffffff");
    grad.addColorStop(0.86,"#cdbcf2");grad.addColorStop(1,"#b79ced");
    g.fillStyle=grad;g.fillRect(0,0,w,h);
  });
  var tailMat=new THREE.MeshStandardMaterial({map:tailTex,roughness:0.85,metalness:0});
  tailMat.envMapIntensity=0.45;
  tail.add(mesh3(taperedTubeGeo(tailCurve,26,14,function(t){
    var r=0.0528-0.012*t;
    if(t>0.84)r*=Math.max(0.08,Math.cos((t-0.84)/0.16*Math.PI/2));
    return r;
  }),tailMat));
  /* 身體（斑紋與肚肚都在貼圖裡）：一整顆蛋形往上接到頭裡，
     不再另外疊一顆胸前毛領球，免得身體看起來斷成兩截 */
  var body=mesh3(new THREE.SphereGeometry(0.37,36,26),furMat("body"));
  put(bob,body,0,0.45,0);body.scale.set(1.02,1.06,0.92);
  /* 腳（走路擺動的樞紐） */
  function leg(x){
    var hip=new THREE.Group();hip.position.set(x,0.2,0.05);bob.add(hip);
    var foot=put(hip,sph3(0.14,fur,0.88),0,-0.13,0.1);
    foot.scale.set(0.95,0.55,1.45);
    put(hip,sph3(0.045,"#f6c9d8",0.8),-0.05,-0.17,0.27).scale.set(1,0.5,0.6);
    put(hip,sph3(0.045,"#f6c9d8",0.8),0.05,-0.17,0.27).scale.set(1,0.5,0.6);
    return hip;
  }
  var legL=leg(-0.18),legR=leg(0.18);
  /* 手 */
  function arm(x){
    var sh=new THREE.Group();sh.position.set(x,0.58,0.06);bob.add(sh);
    var a=put(sh,sph3(0.13,fur,0.88),x>0?0.07:-0.07,-0.17,0.03);
    a.scale.set(0.72,1.5,0.72);
    return sh;
  }
  var armL=arm(-0.33),armR=arm(0.33);
  armL.rotation.z=0.32;armR.rotation.z=-0.32;
  /* 頭：下半部逐漸加寬、微微下沉，臉頰和下巴圓一點，
     不再是上下一樣寬的球；頭也坐低一點，和身體接成一體 */
  var head=new THREE.Group();head.position.set(0,0.95,0.02);bob.add(head);
  var skullGeo=new THREE.SphereGeometry(0.46,40,30);
  var sp=skullGeo.attributes.position;
  for(var si=0;si<sp.count;si++){
    var sx=sp.getX(si),sy=sp.getY(si),sz=sp.getZ(si);
    var low=Math.max(0,Math.min(1,-sy/0.46));
    sp.setXYZ(si,sx*(1+0.17*Math.pow(low,1.4)),
      sy-0.035*low*low,sz*(1+0.05*low));
  }
  skullGeo.computeVertexNormals();
  var skull=mesh3(skullGeo,furMat("head"));
  put(head,skull,0,0,0);skull.scale.set(1.04,0.96,0.94);
  /* 耳朵：一整片圓尖耳形（Lathe 剖面），下半截深埋進頭裡，
     耳朵直接從頭頂長出來——耳根不另外墊球、耳尖不加毛簇，
     所以臉和耳朵之間不會多一團，耳尖上面也不會再長小耳朵。
     內耳是貼齊外耳前表面的粉色小水滴，只微微浮出 */
  function earGeo(profile){
    var pts=profile.map(function(p){return new THREE.Vector2(p[0],p[1])});
    return new THREE.LatheGeometry(pts,26);
  }
  function ear(x,color){
    var e=new THREE.Group();e.position.set(x,0.3,-0.02);
    e.rotation.z=x>0?-0.16:0.16;e.rotation.x=-0.04;head.add(e);
    var outer=put(e,mesh3(earGeo([
      [0.001,-0.26],[0.13,-0.25],[0.165,-0.16],[0.17,-0.05],
      [0.15,0.06],[0.115,0.16],[0.07,0.24],[0.028,0.3],[0.001,0.325]
    ]),m3(color,0.9)),0,0,0);
    outer.scale.z=0.58;
    var inner=put(e,mesh3(earGeo([
      [0.001,-0.14],[0.07,-0.13],[0.09,-0.05],[0.075,0.05],
      [0.045,0.13],[0.001,0.18]
    ]),m3("#f6c9d8",0.9)),0,0.02,0.072);
    inner.scale.z=0.3;inner.castShadow=false;
    return e;
  }
  var earL=ear(-0.27,fur),earR=ear(0.27,patch);
  /* 眼睛（藍色圓眼睛） */
  function eye(x){
    var e=new THREE.Group();e.position.set(x,0.02,0.4);head.add(e);
    var iris=put(e,sph3(0.085,"#4a7fc9",0.25),0,0,0);iris.scale.set(0.82,1.25,0.5);
    var pupil=put(e,sph3(0.048,"#2b2118",0.2),0,0,0.035);pupil.scale.set(0.8,1.3,0.5);
    var hl=put(e,sph3(0.02,"#ffffff",0.15),-0.02,0.05,0.042);
    hl.scale.z=0.4;hl.castShadow=false;
    var hl2=put(e,sph3(0.012,"#bfe0ff",0.15),0.025,-0.045,0.042);
    hl2.scale.z=0.4;hl2.castShadow=false;
    return e;
  }
  var eyeL=eye(-0.19),eyeR=eye(0.19);
  /* 鼻子 / 嘴 / 腮紅 / 鬍鬚 */
  put(head,sph3(0.045,"#ef6a8a",0.5),0,-0.13,0.425).scale.set(1.25,0.8,0.62);
  var mouthL=mesh3(new THREE.TorusGeometry(0.055,0.013,8,16,Math.PI),m3("#8a6d5a",0.7));
  put(head,mouthL,-0.055,-0.17,0.418,0,0,Math.PI);
  var mouthR=mesh3(new THREE.TorusGeometry(0.055,0.013,8,16,Math.PI),m3("#8a6d5a",0.7));
  put(head,mouthR,0.055,-0.17,0.418,0,0,Math.PI);
  /* 腮紅貼齊臉頰表面、不超出臉的輪廓，免得像兩片粉色小牌子 */
  put(head,sph3(0.075,"#ffd9e4",0.9),-0.29,-0.15,0.32).scale.set(1,0.6,0.18);
  put(head,sph3(0.075,"#ffd9e4",0.9),0.29,-0.15,0.32).scale.set(1,0.6,0.18);
  [-1,1].forEach(function(s){
    for(var i=0;i<3;i++){
      var w=put(head,cyl3(0.0035,0.0035,0.26,"#e2d2c2",5),
        s*0.42,-0.08-i*0.05,0.32,0,0,Math.PI/2+s*(0.12-i*0.14));
      w.castShadow=false;
    }
  });
  /* 頸圈鈴鐺：收細、貼著脖子藏在下巴底下，
     只露出一圈和鈴鐺，不再把身體切成兩段 */
  var collar=mesh3(new THREE.TorusGeometry(0.25,0.034,12,30),m3("#9b7ede",0.6));
  put(bob,collar,0,0.64,0.05,Math.PI/2-0.3);
  var bell=put(bob,sph3(0.075,"#f5b84c",0.3),0,0.53,0.31);
  bell.material=m3("#f5b84c",0.28,{metalness:0.75});
  var shadow=contactShadow(cat,1.05,0.95,0.34);
  /* 毛線球（玩耍時出現） */
  var yarn=new THREE.Group();yarn.position.set(0.52,0.14,0.42);cat.add(yarn);
  put(yarn,sph3(0.15,patchD,0.9),0,0,0);
  [0.4,1.2,2.2].forEach(function(a){
    var wrap=mesh3(new THREE.TorusGeometry(0.148,0.014,8,28),m3("#8a6fd6",0.9));
    put(yarn,wrap,0,0,0,a,a*1.4,0);
  });
  yarn.visible=false;
  cat.traverse(function(o){if(o.isMesh&&!(o.material&&o.material.transparent&&o.material.isMeshBasicMaterial))o.castShadow=true});
  return {group:cat,bob:bob,head:head,tail:tail,legL:legL,legR:legR,
    armL:armL,armR:armR,eyeL:eyeL,eyeR:eyeR,earL:earL,earR:earR,yarn:yarn,body:body,
    shadow:shadow};
}
function bowl3D(x,z,body,rim,isFood){
  var g=new THREE.Group();g.position.set(x,0,z);
  put(g,cyl3(0.3,0.19,0.17,body,24),0,0.09,0);
  put(g,cyl3(0.31,0.31,0.05,rim,24),0,0.18,0);
  if(isFood){
    [[-0.11,0.23,0.03],[0.03,0.26,-0.06],[0.13,0.23,0.07],[0,0.23,0.12]].forEach(function(p,i){
      put(g,sph3(0.075,i%2?"#a9713f":"#c98a5b",0.85),p[0],p[1],p[2]);
    });
  }else{
    var w=put(g,cyl3(0.26,0.26,0.03,"#8fd4f2",24),0,0.2,0);
    w.castShadow=false;
    w.material=m3("#8fd4f2",0.15,{transparent:true,opacity:0.92});
  }
  return g;
}

/* ---- 3D 場景啟動 / 互動 / 動畫迴圈 ---- */
function gridToWorld(gx,gy){
  var half=roomGridSize(ui.gameRoom)/2;
  return {x:gx-half,z:gy-half};
}
/* 取景距離：依舞台比例算出能看見房間全貌的鏡頭距離，
   底座四角與牆頂都入鏡，四周各留約 7% 空白，不再被畫面裁切 */
function roomFrameRadius(aspect,roomId,az,pol,target){
  var pts=[],i,j,half=roomGridSize(roomId)/2,edge=half+0.45,wallTop=half+0.39;
  for(i=0;i<2;i++)for(j=0;j<2;j++){
    var cx=i?edge:-edge,cz=j?edge:-edge;
    pts.push([cx,-0.58,cz],[cx,0,cz]);
  }
  pts.push([-wallTop,3.65,-wallTop],[wallTop,3.65,-wallTop],
           [-wallTop,3.65,wallTop],[-wallTop,0,wallTop],[wallTop,0,-wallTop]);
  if(roomId==="attic") /* 斜屋頂比牆更高、更外擴 */
    pts.push([-5.0,5.0,-4.35],[-5.0,5.0,4.35],
             [-4.35,4.65,-4.95],[4.35,4.65,-4.95]);
  if(roomId==="garden") /* 大樹樹冠 */
    pts.push([-3.55,3.55,-3.45],[3.6,3.25,-3.55]);
  var cam=new THREE.PerspectiveCamera(38,aspect,0.1,160);
  var v=new THREE.Vector3();
  function fits(r){
    cam.position.set(
      target.x+r*Math.sin(pol)*Math.sin(az),
      target.y+r*Math.cos(pol),
      target.z+r*Math.sin(pol)*Math.cos(az));
    cam.lookAt(target);
    cam.updateMatrixWorld();cam.updateProjectionMatrix();
    for(var k=0;k<pts.length;k++){
      v.set(pts[k][0],pts[k][1],pts[k][2]).project(cam);
      if(Math.abs(v.x)>0.86||Math.abs(v.y)>0.88)return false;
    }
    return true;
  }
  var lo=8,hi=64;
  if(fits(lo))return lo;
  for(var n=0;n<28;n++){
    var mid=(lo+hi)/2;
    if(fits(mid))hi=mid;else lo=mid;
  }
  return hi;
}
/* 程序環境光：用一間虛擬小房間（暖窗光 + 奶油牆 + 木地板反彈）
   烘焙 PMREM，讓每個材質都有柔和的環境反射與色偏，
   這是參考圖那種「空氣感」光影的關鍵，取代原本的純色平光。 */
function makeEnvTexture(renderer,roomId){
  try{
    var es=new THREE.Scene();
    var geo=new THREE.BoxGeometry(30,18,30);
    var cols={
      main:{top:"#fff6e2",mid:"#f7e3c8",bot:"#c99a68",win:"#fff1d0"},
      attic:{top:"#efe6fb",mid:"#d9c8ec",bot:"#8a6a8c",win:"#ffe9c4"},
      garden:{top:"#dff4ff",mid:"#bfe6f7",bot:"#7ab35e",win:"#fff6d8"}
    }[roomId]||{top:"#fff6e2",mid:"#f7e3c8",bot:"#c99a68",win:"#fff1d0"};
    var gradTex=canvasTex(64,256,function(ctx){
      var gr=ctx.createLinearGradient(0,0,0,256);
      gr.addColorStop(0,cols.top);gr.addColorStop(0.52,cols.mid);
      gr.addColorStop(1,cols.bot);
      ctx.fillStyle=gr;ctx.fillRect(0,0,64,256);
    });
    var room=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
      map:gradTex,side:THREE.BackSide}));
    room.position.y=4;es.add(room);
    function panel(x,y,z,w,h,color,mult,ry,rx){
      var m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
        new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
      m.material.color=new THREE.Color(color).multiplyScalar(mult);
      m.position.set(x,y,z);
      if(ry)m.rotation.y=ry;
      if(rx)m.rotation.x=rx;
      es.add(m);
    }
    panel(9,7,-13,13,10,cols.win,2.6,0);          /* 窗光（後右） */
    panel(-13,6,4,12,9,"#ffe8cc",1.15,Math.PI/2); /* 左牆反彈 */
    panel(0,12.8,0,20,20,"#fffaf0",1.5,0,Math.PI/2);/* 天花柔光 */
    panel(0,-4.8,0,24,24,cols.bot,0.85,0,-Math.PI/2);/* 地板暖反彈 */
    panel(4,5,13,14,8,"#ffffff",0.75,Math.PI);    /* 鏡頭側補光 */
    var pmrem=new THREE.PMREMGenerator(renderer);
    var tex=pmrem.fromScene(es,0.06).texture;
    pmrem.dispose();
    return tex;
  }catch(e){return null}
}
function initRoom3D(host){
  var roomId=ui.gameRoom;
  var renderer=new THREE.WebGLRenderer({antialias:!R3_SOFTWARE,alpha:true});
  renderer.setPixelRatio(R3_SOFTWARE?1:Math.min(window.devicePixelRatio||1,1.75));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  /* Neutral 色調映射保留奶油粉彩、不像 ACES 把顏色洗灰 */
  renderer.toneMapping=THREE.NeutralToneMapping||THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=0.99;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.className="room3d-canvas";
  renderer.domElement.setAttribute("aria-label",roomDef(roomId).name+" 3D 房間，長按家具移動，點芋圓摸摸她，拖曳空白轉動視角，雙指拖曳平移、雙指或滾輪縮放，右鍵或 Shift 拖曳平移");
  host.appendChild(renderer.domElement);
  var scene=new THREE.Scene();
  /* 背景是 CSS 漸層（參考圖的桌面氛圍），畫布透明疊上去；
     顏色依現實時間在日光奶油 / 黃昏暖橘 / 夜晚深藍之間過渡 */
  host.style.background=daylightBg(roomId);
  renderer.setClearColor(0x000000,0);
  var envTex=R3_SOFTWARE?null:makeEnvTexture(renderer,roomId);
  if(envTex)scene.environment=envTex;
  var camera=new THREE.PerspectiveCamera(38,1,0.1,160);
  /* 燈光：環境光打底 + 窗邊暖陽主光（柔陰影）+ 冷色補光 + 背後輪廓光；
     顏色與強度稍後由 applyDaylight3D 依現實時間調整 */
  var hemi=new THREE.HemisphereLight(0xfff4e0,0xb08968,0.42);
  scene.add(hemi);
  var sun=new THREE.DirectionalLight(0xffe3b8,2.35);
  sun.position.set(8.5,11,2.5);
  sun.castShadow=true;
  sun.shadow.mapSize.set(R3_SOFTWARE?1024:1536,R3_SOFTWARE?1024:1536);
  var shadowHalf=roomGridSize(roomId)/2+4;
  sun.shadow.camera.left=-shadowHalf;sun.shadow.camera.right=shadowHalf;
  sun.shadow.camera.top=shadowHalf;sun.shadow.camera.bottom=-shadowHalf;
  sun.shadow.camera.near=2;sun.shadow.camera.far=34+roomGridSize(roomId)-8;
  sun.shadow.bias=-0.0003;sun.shadow.normalBias=0.025;
  scene.add(sun);
  var fill=new THREE.DirectionalLight(0xdcecfb,0.42);
  fill.position.set(-6,5.5,8);
  scene.add(fill);
  var rim=new THREE.DirectionalLight(0xffd9ae,0.55);
  rim.position.set(-5,7.5,-7);
  scene.add(rim);
  var startAz=(host.clientWidth||390)/Math.max(1,host.clientHeight||600)<0.8?0.4:0.57;
  R3={renderer:renderer,scene:scene,camera:camera,host:host,roomId:roomId,
    anims:[],lightCount:0,raf:0,ro:null,items:{},cat:null,framed:false,
    az:startAz,azT:startAz,pol:1.05,polT:1.05,radius:32,radiusT:32,
    /* 目標略偏左前，抵銷透視讓前角放大的不對稱，房間在畫面裡置中留白 */
    target:new THREE.Vector3(-0.35,0.95,0.1),
    targetT:new THREE.Vector3(-0.35,0.95,0.1),
    homeTarget:new THREE.Vector3(-0.35,0.95,0.1),
    userPan:false,pinchDist:null,pinchMid:null,drag:null,pointers:{},
    daylight:{hemi:hemi,sun:sun,fill:fill,rim:rim,pointLights:[],glows:[],
      skyTexs:[],patches:[],celestial:null},
    daylightInfo:null,daylightAt:0,
    reduced:!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches),
    lastTs:performance.now(),catYaw:0.5,catBaseY:0,catLie:0,blinkAt:0};
  var savedCam=savedRoomCams[roomId];
  if(savedCam){
    R3.az=savedCam.az;R3.azT=savedCam.azT;
    R3.pol=savedCam.pol;R3.polT=savedCam.polT;
    R3.radius=savedCam.radius;R3.radiusT=savedCam.radiusT;
    R3.userZoom=savedCam.userZoom;R3.userPan=savedCam.userPan;
    R3.framed=savedCam.framed;
    R3.target.set(savedCam.target.x,savedCam.target.y,savedCam.target.z);
    R3.targetT.set(savedCam.targetT.x,savedCam.targetT.y,savedCam.targetT.z);
  }
  scene.add(buildRoomShell(roomId));
  /* 食物 / 水碗 */
  var foodBowl=bowlPos("food"),waterBowl=bowlPos("water");
  var fb=gridToWorld(foodBowl[0],foodBowl[1]);
  var wb=gridToWorld(waterBowl[0],waterBowl[1]);
  var fbObj=bowl3D(fb.x,fb.z,"#ef6a8a","#ffd9e4",true);fbObj.scale.setScalar(0.88);scene.add(fbObj);
  var wbObj=bowl3D(wb.x,wb.z,"#7fc4e8","#bfe6f7",false);wbObj.scale.setScalar(0.88);scene.add(wbObj);
  contactShadow(fbObj,0.85,0.85,0.3);
  contactShadow(wbObj,0.85,0.85,0.3);
  /* 水盆/飼料盆不常駐：按餵飯/喝水才出現（syncCat3D 依 catState.bowl 切換） */
  fbObj.visible=false;wbObj.visible=false;
  R3.bowls={food:fbObj,water:wbObj};
  /* 家具 */
  placedInRoom(roomId).forEach(function(p){
    var it=gameItem(p.id);if(!it)return;
    var obj=buildFurniture3D(it);
    obj.userData.uid=p.uid;
    syncPlacedObj3D(obj,it,p);
    scene.add(obj);
    R3.items[p.uid]=obj;
    obj.traverse(function(o){o.userData.uid=p.uid});
  });
  /* 選取圈 */
  var ringGeo=new THREE.RingGeometry(0.52,0.62,40);
  var selRing=mesh3(ringGeo,new THREE.MeshBasicMaterial({color:0xef6a8a,
    transparent:true,opacity:0.9,side:THREE.DoubleSide,depthWrite:false}));
  selRing.rotation.x=-Math.PI/2;selRing.position.y=0.035;
  selRing.castShadow=false;selRing.receiveShadow=false;selRing.visible=false;
  scene.add(selRing);
  R3.selRing=selRing;
  updateSelRing();
  /* 漂浮微塵 */
  var moteCount=90,motePos=new Float32Array(moteCount*3);
  var moteHalf=roomGridSize(roomId)/2-0.2;
  for(var mi=0;mi<moteCount;mi++){
    motePos[mi*3]=-moteHalf+Math.random()*moteHalf*2;
    motePos[mi*3+1]=0.4+Math.random()*2.8;
    motePos[mi*3+2]=-moteHalf+Math.random()*moteHalf*2;
  }
  var moteGeo=new THREE.BufferGeometry();
  moteGeo.setAttribute("position",new THREE.BufferAttribute(motePos,3));
  var moteTex=canvasTex(64,64,function(ctx){
    var gr=ctx.createRadialGradient(32,32,2,32,32,30);
    gr.addColorStop(0,"rgba(255,246,220,1)");gr.addColorStop(1,"rgba(255,246,220,0)");
    ctx.fillStyle=gr;ctx.fillRect(0,0,64,64);
  });
  var motes=new THREE.Points(moteGeo,new THREE.PointsMaterial({size:0.09,map:moteTex,
    transparent:true,opacity:0.55,depthWrite:false}));
  scene.add(motes);
  R3.motes=motes;
  /* 芋圓 */
  R3.cat=buildCat3D();
  scene.add(R3.cat.group);
  if(catState.room!==roomId){
    catState.room=roomId;
    catState.x=5.4;catState.y=6.2;catState.mode="sit";catState.after=null;
    catState.until=performance.now()+1600;
  }
  syncCat3D(0,performance.now());
  /* 統一環境反射強度：金屬/玻璃亮一點、其餘柔和 */
  scene.traverse(function(o){
    var ms=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);
    ms.forEach(function(m){
      if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial){
        if(m.metalness>0.4)m.envMapIntensity=Math.max(m.envMapIntensity,0.85);
        else if(m.envMapIntensity>0.62)m.envMapIntensity=0.55;
      }
    });
  });
  /* 依現實時間套上日光 / 黃昏 / 夜晚光影（之後每 20 秒檢查一次，
     跨時段時會慢慢過渡，不用重新整理） */
  updateWindowLight3D();
  applyDaylight3D();
  /* 尺寸 */
  function resize(){
    if(!R3||R3.renderer!==renderer)return;
    var w=host.clientWidth||320,h=host.clientHeight||420;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    var base=roomFrameRadius(camera.aspect,roomId,R3.azT,R3.polT,R3.targetT||R3.target);
    if(!R3.userZoom&&!R3.userPan){
      R3.radiusT=base;
      if(!R3.framed){R3.radius=base;R3.framed=true}
    }
    camera.updateProjectionMatrix();
  }
  R3.resize=resize;
  resize();
  if(window.ResizeObserver){
    R3.ro=new ResizeObserver(resize);
    R3.ro.observe(host);
  }
  bindRoom3DPointer(renderer.domElement);
  var tick=function(ts){
    if(!R3||R3.renderer!==renderer)return;
    try{stepRoom3D(ts)}catch(e){if(window.console)console.warn(e)}
    R3.raf=requestAnimationFrame(tick);
  };
  R3.raf=requestAnimationFrame(tick);
}
/* 把一件家具的 3D 物件放到存檔位置（編輯中微微浮起） */
function syncPlacedObj3D(obj,it,entry){
  if(it.cat==="wall"){
    var s=wallSlotWorld(entry.wall||0,entry.slot||0);
    obj.position.set(s.x,it.arch==="chandelier"?2.45:s.y,s.z);
    var chandOff=-(roomGridSize(ui.gameRoom)/2-2.4);
    if(it.arch==="chandelier")obj.position.z=(entry.wall||0)?s.z:chandOff;
    if(it.arch==="chandelier"&&(entry.wall||0))obj.position.x=chandOff;
    obj.rotation.y=it.arch==="chandelier"?0:s.ry;
  }else{
    var sz=effSize(it,entry);
    var w=gridToWorld(entry.x+sz.fw/2,entry.y+sz.fd/2);
    var lift=ui.gameEdit&&ui.gameSel===entry.uid?0.055:0;
    obj.position.set(w.x,lift,w.z);
    obj.rotation.y=-entryRot(entry,it)*Math.PI/2;
  }
}
/* 移動 / 旋轉後就地更新 3D 物件，不重建整個房間，圓形選單不會閃爍消失 */
function refreshPlacedVisual(entry){
  if(!R3||!entry||!R3.items[entry.uid])return false;
  var it=gameItem(entry.id);if(!it)return false;
  syncPlacedObj3D(R3.items[entry.uid],it,entry);
  if(it.arch==="window")updateWindowLight3D(); /* 窗戶移動/換牆，光斑跟著走 */
  updateSelRing();
  positionRadialMenu();
  return true;
}
function commitPlaced(entry){
  if(refreshPlacedVisual(entry))commit({render:false});
  else commit();
}
function updateSelRing(){
  if(!R3||!R3.selRing)return;
  var found=ui.gameSel&&ui.gameEdit?findPlaced(ui.gameSel):null;
  if(!found||found.room!==R3.roomId){R3.selRing.visible=false;return}
  var it=gameItem(found.entry.id);
  if(!it||it.cat==="wall"){R3.selRing.visible=false;return}
  var sz=effSize(it,found.entry);
  var w=gridToWorld(found.entry.x+sz.fw/2,found.entry.y+sz.fd/2);
  R3.selRing.position.x=w.x;R3.selRing.position.z=w.z;
  var s=Math.max(sz.fw,sz.fd)*0.92;
  R3.selRing.scale.set(s,s,1);
  R3.selRing.material.color.set(0xef6a8a);
  R3.selRing.visible=true;
}
function rotateCam3D(dir){
  if(!R3)return;
  R3.azT=Math.max(0.02,Math.min(1.18,R3.azT+dir*0.42));
  /* 沒手動縮放／平移時，轉角度也重新取景，房間全貌保持入鏡留白 */
  if(!R3.userZoom&&!R3.userPan)R3.resize();
}
function resetCam3D(){
  if(!R3)return;
  R3.azT=R3.host.clientWidth/Math.max(1,R3.host.clientHeight)<0.8?0.4:0.57;
  R3.polT=1.05;R3.userZoom=false;R3.userPan=false;
  /* 平移目標滑回全貌取景中心（stepRoom3D 緩動 target） */
  if(R3.homeTarget)R3.targetT.copy(R3.homeTarget);
  R3.resize();
}
/* 鏡頭平移：手指／滑鼠往哪拖，房間就往哪跟（抓著畫面移動）。
   dx、dy 為螢幕像素位移；換算成目前鏡頭距離下的世界單位，
   沿鏡頭右向與上向移動目標點，並限制範圍免得把房間拖丟。 */
function panCamBy(dx,dy){
  if(!R3||(!dx&&!dy))return;
  var h=Math.max(1,R3.host.clientHeight||420);
  var wpp=2*R3.radius*Math.tan(R3.camera.fov*Math.PI/360)/h;
  var az=R3.az,pol=R3.pol;
  var fwd=new THREE.Vector3(
    -Math.sin(pol)*Math.sin(az),-Math.cos(pol),-Math.sin(pol)*Math.cos(az));
  var right=new THREE.Vector3(Math.cos(az),0,-Math.sin(az));
  var up=new THREE.Vector3().crossVectors(right,fwd);
  R3.targetT.addScaledVector(right,-dx*wpp);
  R3.targetT.addScaledVector(up,dy*wpp);
  var panLim=roomGridSize(R3.roomId)/2+0.2;
  R3.targetT.x=Math.max(-panLim,Math.min(panLim,R3.targetT.x));
  R3.targetT.y=Math.max(0.1,Math.min(3.4,R3.targetT.y));
  R3.targetT.z=Math.max(-panLim,Math.min(panLim,R3.targetT.z));
  /* 平移要跟手：直接到位，不等緩動（緩動只用在按 ⌂ 回正時） */
  R3.target.copy(R3.targetT);
  R3.userPan=true;
}
function raycastAt(ev){
  var rect=R3.renderer.domElement.getBoundingClientRect();
  var ndc=new THREE.Vector2(
    ((ev.clientX-rect.left)/rect.width)*2-1,
    -((ev.clientY-rect.top)/rect.height)*2+1);
  var ray=new THREE.Raycaster();
  ray.setFromCamera(ndc,R3.camera);
  return ray;
}
function bindRoom3DPointer(canvas){
  function clearPending(drag){
    if(drag&&drag.timer){clearTimeout(drag.timer);drag.timer=null}
    hideLongPressRing();
  }
  function showRadial(show){
    var menu=$("#radialMenu");
    if(menu)menu.style.visibility=show?"":"hidden";
  }
  canvas.addEventListener("contextmenu",function(ev){ev.preventDefault()});
  canvas.addEventListener("pointerdown",function(ev){
    if(!R3)return;
    canvas.setPointerCapture&&ev.pointerId!==undefined&&
      canvas.setPointerCapture(ev.pointerId);
    R3.pointers[ev.pointerId]={x:ev.clientX,y:ev.clientY};
    if(Object.keys(R3.pointers).length>=2){
      /* 雙指：同時縮放（指距）與平移（兩指中點移動）；第三指落下就先停手勢 */
      clearPending(R3.drag);
      if(R3.drag&&R3.drag.kind==="item")refreshPlacedVisual(R3.drag.entry);
      showRadial(true);
      R3.drag=null;
      if(Object.keys(R3.pointers).length===2){
        var ps=Object.keys(R3.pointers).map(function(k){return R3.pointers[k]});
        R3.pinchDist=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);
        R3.pinchMid={x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2};
      }else{
        R3.pinchDist=null;R3.pinchMid=null;
      }
      return;
    }
    var start={x:ev.clientX,y:ev.clientY,moved:false};
    if(ev.button===1||ev.button===2||ev.shiftKey){
      /* 電腦：右鍵／中鍵／Shift+拖曳平移鏡頭（左鍵拖曳維持轉視角） */
      ev.preventDefault();
      R3.drag={kind:"pan",start:start,target:R3.targetT.clone()};
      return;
    }
    var ray=raycastAt(ev);
    var catHits=ray.intersectObject(R3.cat.group,true);
    var itemObjs=Object.keys(R3.items).map(function(k){return R3.items[k]});
    var hits=ray.intersectObjects(itemObjs,true);
    if(catHits.length&&(!hits.length||catHits[0].distance<hits[0].distance+0.15)){
      R3.drag={kind:"cat",start:start};
    }else if(hits.length){
      var uid=hits[0].object.userData.uid;
      var found=findPlaced(uid);
      if(found){
        var it=gameItem(found.entry.id);
        var drag={kind:"pending",start:start,uid:uid,entry:found.entry,item:it,
          obj:R3.items[uid],cand:null,valid:true,timer:null,
          orig:{x:found.entry.x,y:found.entry.y,wall:found.entry.wall,slot:found.entry.slot}};
        R3.drag=drag;
        if(ui.gameEdit&&ui.gameSel===uid){
          /* 已在編輯這件：直接拖曳移動，不必再長按 */
          drag.kind="item";
        }else{
          /* 長按 0.45 秒才進入移動模式，出現圓形選單；按著不放可直接拖 */
          showLongPressRing(ev.clientX,ev.clientY);
          drag.timer=setTimeout(function(){
            if(!R3||R3.drag!==drag)return;
            drag.timer=null;hideLongPressRing();
            drag.kind="item";
            enterFurnitureEdit(uid);
          },450);
        }
        return;
      }
      R3.drag={kind:"orbit",start:start,az:R3.azT,pol:R3.polT};
    }else{
      R3.drag={kind:"orbit",start:start,az:R3.azT,pol:R3.polT};
    }
  });
  canvas.addEventListener("pointermove",function(ev){
    if(!R3)return;
    if(R3.pointers[ev.pointerId])R3.pointers[ev.pointerId]={x:ev.clientX,y:ev.clientY};
    if(Object.keys(R3.pointers).length===2&&R3.pinchDist){
      var ps=Object.keys(R3.pointers).map(function(k){return R3.pointers[k]});
      var d=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);
      var mid={x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2};
      /* 兩指中點移動多少，畫面就平移多少（跟縮放同時發生） */
      if(R3.pinchMid)panCamBy(mid.x-R3.pinchMid.x,mid.y-R3.pinchMid.y);
      R3.pinchMid=mid;
      if(d>10){
        R3.userZoom=true;
        R3.radiusT=Math.max(8,Math.min(52,R3.radiusT*R3.pinchDist/d));
        R3.pinchDist=d;
      }
      return;
    }
    var drag=R3.drag;if(!drag)return;
    var dx=ev.clientX-drag.start.x,dy=ev.clientY-drag.start.y;
    if(drag.kind==="pending"){
      /* 還沒長按成立就滑動：取消長按，改成轉視角 */
      if(Math.hypot(dx,dy)>11){
        clearPending(drag);
        R3.drag={kind:"orbit",start:{x:ev.clientX,y:ev.clientY,moved:true},
          az:R3.azT,pol:R3.polT};
      }
      return;
    }
    if(Math.abs(dx)+Math.abs(dy)>7&&!drag.start.moved){
      drag.start.moved=true;
      if(drag.kind==="item")showRadial(false);
    }
    if(!drag.start.moved)return;
    if(drag.kind==="pan"){
      /* 從按下時的目標點算總位移，避免逐幀累積誤差 */
      R3.targetT.copy(drag.target);
      panCamBy(dx,dy);
    }else if(drag.kind==="orbit"){
      R3.azT=Math.max(0.02,Math.min(1.18,drag.az-dx*0.005));
      R3.polT=Math.max(0.72,Math.min(1.28,drag.pol-dy*0.0035));
    }else if(drag.kind==="item"){
      var it=drag.item;
      if(it.cat==="wall"){
        var best=null,bestD=1e18;
        for(var wall=0;wall<2;wall++)for(var slot=0;slot<4;slot++){
          var s=wallSlotWorld(wall,slot);
          var v=new THREE.Vector3(s.x,it.arch==="chandelier"?2.45:s.y,s.z)
            .project(R3.camera);
          var rect=canvas.getBoundingClientRect();
          var sx=(v.x*0.5+0.5)*rect.width+rect.left;
          var sy=(-v.y*0.5+0.5)*rect.height+rect.top;
          var dd=(sx-ev.clientX)*(sx-ev.clientX)+(sy-ev.clientY)*(sy-ev.clientY);
          if(dd<bestD){bestD=dd;best={wall:wall,slot:slot,pos:s}}
        }
        drag.cand={wall:best.wall,slot:best.slot};
        drag.valid=!placedInRoom(R3.roomId).some(function(p){
          if(p.uid===drag.uid)return false;
          var pit=gameItem(p.id);
          return pit&&pit.cat==="wall"&&(p.wall||0)===best.wall&&(p.slot||0)===best.slot;
        });
        var chandOff2=-(roomGridSize(R3.roomId)/2-2.4);
        drag.obj.position.set(best.pos.x,it.arch==="chandelier"?2.45:best.pos.y,
          it.arch==="chandelier"?(best.wall?best.pos.z:chandOff2):best.pos.z);
        if(it.arch==="chandelier"&&best.wall)drag.obj.position.x=chandOff2;
        drag.obj.rotation.y=it.arch==="chandelier"?0:best.pos.ry;
      }else{
        var sz=effSize(it,drag.entry);
        var ray=raycastAt(ev);
        var plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
        var hit=new THREE.Vector3();
        if(ray.ray.intersectPlane(plane,hit)){
          var roomN=roomGridSize(R3.roomId),halfN=roomN/2;
          var gx=Math.round(hit.x+halfN-sz.fw/2),gy=Math.round(hit.z+halfN-sz.fd/2);
          gx=Math.max(0,Math.min(roomN-sz.fw,gx));
          gy=Math.max(0,Math.min(roomN-sz.fd,gy));
          drag.cand={x:gx,y:gy};
          drag.valid=canPlaceAt(R3.roomId,it,gx,gy,drag.uid,sz);
          var w=gridToWorld(gx+sz.fw/2,gy+sz.fd/2);
          drag.obj.position.set(w.x,0.09,w.z);
          R3.selRing.position.x=w.x;R3.selRing.position.z=w.z;
          var sc=Math.max(sz.fw,sz.fd)*0.92;
          R3.selRing.scale.set(sc,sc,1);
          R3.selRing.material.color.set(drag.valid?0x57a83e:0xef4c4c);
          R3.selRing.visible=true;
        }
      }
    }
  });
  function endPointer(ev,cancelled){
    if(!R3)return;
    delete R3.pointers[ev.pointerId];
    /* 手指數變化後重算雙指基準，剩下的手指不會讓畫面跳一下；
       雙指放開一指後，另一指繼續滑也不會突然轉視角（drag 已清空） */
    if(Object.keys(R3.pointers).length===2){
      var ps=Object.keys(R3.pointers).map(function(k){return R3.pointers[k]});
      R3.pinchDist=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);
      R3.pinchMid={x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2};
    }else{
      R3.pinchDist=null;R3.pinchMid=null;
    }
    var drag=R3.drag;R3.drag=null;
    clearPending(drag);
    showRadial(true);
    if(!drag)return;
    if(cancelled){
      if(drag.kind==="item")refreshPlacedVisual(drag.entry);
      return;
    }
    if(drag.kind==="pending"){
      /* 短按家具不移動，提醒長按 */
      longPressHint();
      return;
    }
    if(drag.kind==="cat"){
      if(!drag.start.moved)petCat();
      return;
    }
    if(drag.kind==="orbit"){
      if(!drag.start.moved&&ui.gameEdit)exitFurnitureEdit();
      return;
    }
    if(drag.kind==="item"){
      if(!drag.start.moved){
        refreshPlacedVisual(drag.entry);
        return;
      }
      if(!drag.cand||!drag.valid){
        toast(drag.item.cat==="wall"?"那個位置已經掛了東西囉":"那裡已經有家具囉，換個位置吧");
        refreshPlacedVisual(drag.entry);
        return;
      }
      if(drag.item.cat==="wall"){
        drag.entry.wall=drag.cand.wall;drag.entry.slot=drag.cand.slot;
      }else{
        drag.entry.x=drag.cand.x;drag.entry.y=drag.cand.y;
      }
      game().lastPlaceDate=todayStr();
      commitPlaced(drag.entry);
    }
  }
  canvas.addEventListener("pointerup",function(ev){endPointer(ev,false)});
  canvas.addEventListener("pointercancel",function(ev){endPointer(ev,true)});
  canvas.addEventListener("wheel",function(ev){
    if(!R3)return;
    ev.preventDefault();
    R3.userZoom=true;
    R3.radiusT=Math.max(8,Math.min(52,R3.radiusT*(ev.deltaY>0?1.09:0.92)));
  },{passive:false});
}
function syncCat3D(dt,ts){
  if(!R3||!R3.cat)return;
  var cat=R3.cat,mode=catState.mode;
  var w=gridToWorld(catState.x,catState.y);
  var wantBase=catState.baseY||0;
  R3.catBaseY+=(wantBase-R3.catBaseY)*Math.min(1,dt*5+0.02);
  cat.group.position.set(w.x,R3.catBaseY,w.z);
  /* 朝向 */
  var wantYaw=R3.catYaw;
  if(mode==="walk"){
    var dx=catState.tx-catState.x,dz=catState.ty-catState.y;
    if(Math.hypot(dx,dz)>0.05)wantYaw=Math.atan2(dx,dz);
  }else if(mode==="eat"){
    var eatBowl=bowlPos("food");
    wantYaw=Math.atan2(eatBowl[0]-catState.x,eatBowl[1]-catState.y);
  }else if(mode==="drink"){
    var drinkBowl=bowlPos("water");
    wantYaw=Math.atan2(drinkBowl[0]-catState.x,drinkBowl[1]-catState.y);
  }else if(mode==="sleep"){
    /* 睡著就不跟著鏡頭轉：在床上沿床的長邊躺，地板上朝躺下當下的方向 */
    if(catState.sleepYaw!=null)wantYaw=catState.sleepYaw;
  }else if(mode==="pet"||mode==="play"||mode==="sit"){
    wantYaw=R3.az+0.12;
  }
  var diff=wantYaw-R3.catYaw;
  while(diff>Math.PI)diff-=Math.PI*2;
  while(diff<-Math.PI)diff+=Math.PI*2;
  R3.catYaw+=diff*Math.min(1,dt*7+0.03);
  cat.group.rotation.y=R3.catYaw;
  /* 動作 */
  var t=ts/1000;
  /* 躺下程度：睡覺時慢慢側躺蜷起來，醒來再慢慢坐起（0=站/坐，1=躺平） */
  if(R3.catLie===undefined)R3.catLie=0;
  var lieTarget=mode==="sleep"?1:0;
  R3.catLie+=(lieTarget-R3.catLie)*Math.min(1,dt*(R3.reduced?30:2.4)+0.008);
  if(Math.abs(R3.catLie-lieTarget)<0.002)R3.catLie=lieTarget;
  var lie=R3.catLie*R3.catLie*(3-2*R3.catLie); /* smoothstep，躺下/起身兩頭都緩 */
  var bobY=0,headRx=0,headRz=0,legSwing=0,armSwing=0;
  cat.yarn.visible=mode==="play";
  if(R3.bowls){
    var bowlOn=catState.bowl&&ts<(catState.bowlUntil||0);
    R3.bowls.food.visible=!!(bowlOn&&catState.bowl==="food");
    R3.bowls.water.visible=!!(bowlOn&&catState.bowl==="water");
  }
  if(mode==="walk"){
    bobY=Math.abs(Math.sin(t*11))*0.055;
    legSwing=Math.sin(t*11)*0.75;
    armSwing=Math.sin(t*11)*0.55;
    headRz=Math.sin(t*11)*0.045;
  }else if(mode==="sleep"){
    bobY=Math.sin(t*1.7)*0.012;
    headRx=0.34-0.52*lie; /* 躺平後臉微微朝上，睡顏看得見 */
    headRz=0.12-0.3*lie;  /* 頭枕在側邊，不跟著身體完全側過去 */
  }else if(mode==="eat"||mode==="drink"){
    var dip=Math.max(0,Math.sin(t*3.4));
    headRx=0.18+dip*0.42;
    bobY=-dip*0.03;
  }else if(mode==="play"){
    bobY=Math.abs(Math.sin(t*7))*0.06;
    headRz=Math.sin(t*7)*0.08;
  }else if(mode==="pet"){
    bobY=Math.sin(t*5.2)*0.028;
    headRz=Math.sin(t*2.6)*0.1;
    headRx=-0.08;
  }else{
    bobY=Math.sin(t*2.1)*0.014;
    headRz=Math.sin(t*0.9)*0.05;
  }
  /* 側躺：整隻往右邊倒下，身體往反方向挪一點，躺平後還在原地中央；
     抬高一點讓身體貼著床面而不是陷進去，再壓扁一點像陷進軟床裡 */
  cat.bob.position.x=lie*0.48;
  cat.bob.position.y=bobY*(1-lie)+lie*(0.32+Math.sin(t*1.7)*0.01);
  cat.bob.rotation.z=(mode==="walk"?Math.sin(t*11)*0.035:0)*(1-lie)+lie*1.3;
  cat.bob.scale.set(1-0.06*lie,1,1);
  if(cat.shadow){
    cat.shadow.scale.set(1+0.55*lie,1-0.08*lie,1);
    cat.shadow.position.x=-0.14*lie;
  }
  /* 睡著時肚肚跟著呼吸輕輕起伏 */
  var breathe=mode==="sleep"?1+Math.sin(t*1.7)*0.028*lie:1;
  cat.body.scale.set(1.02*breathe,1.06,0.92*breathe);
  cat.head.rotation.x+=(headRx-cat.head.rotation.x)*Math.min(1,dt*8+0.05);
  cat.head.rotation.z=headRz;
  cat.legL.rotation.x=legSwing*(1-lie)-0.5*lie;  /* 腳腳蜷起來 */
  cat.legR.rotation.x=-legSwing*(1-lie)-0.72*lie;
  if(mode==="play"){
    cat.armR.rotation.x=-2.1+Math.sin(t*13)*0.65;
    cat.armR.rotation.z=-0.4;
    cat.armL.rotation.x=armSwing;
    cat.yarn.position.y=0.14+Math.abs(Math.sin(t*6.5))*0.1;
    cat.yarn.rotation.x=t*2.4;
  }else{
    cat.armL.rotation.x=-armSwing*(1-lie)-0.85*lie; /* 手手收在胸前 */
    cat.armR.rotation.x=armSwing*(1-lie)-1.2*lie;   /* 上面的手手搭過來 */
    cat.armL.rotation.z=0.32;
    cat.armR.rotation.z=-0.32;
  }
  cat.tail.rotation.y=Math.sin(t*(mode==="walk"?5.5:2.2))*0.24*(1-0.75*lie);
  cat.tail.rotation.x=mode==="sleep"?0.22:Math.sin(t*1.8)*0.06;
  cat.tail.rotation.z=-0.55*lie; /* 尾巴捲回身邊 */
  cat.earL.rotation.x=0.35*lie;
  cat.earR.rotation.x=0.35*lie;
  /* 眨眼 / 閉眼 */
  var eyeScale=1;
  if(mode==="sleep")eyeScale=0.1;
  else if(mode==="pet")eyeScale=0.32;
  else{
    if(ts>R3.blinkAt)R3.blinkAt=ts+2600+Math.random()*2200;
    if(R3.blinkAt-ts>2400)eyeScale=0.1;
  }
  cat.eyeL.scale.y=eyeScale;
  cat.eyeR.scale.y=eyeScale;
  /* 對話泡泡（HTML 投影） */
  var bubble=$("#catBubble3d");
  if(bubble){
    var show=catState.bubble&&ts<catState.bubbleUntil;
    bubble.style.display=show?"flex":"none";
    if(show){
      if(bubble.textContent!==catState.bubble)bubble.textContent=catState.bubble;
      var headPos=new THREE.Vector3(
        w.x-Math.cos(R3.catYaw)*0.44*lie,
        R3.catBaseY+1.78-1.02*lie,
        w.z+Math.sin(R3.catYaw)*0.44*lie).project(R3.camera);
      var host=R3.host;
      bubble.style.left=((headPos.x*0.5+0.5)*host.clientWidth)+"px";
      bubble.style.top=((-headPos.y*0.5+0.5)*host.clientHeight)+"px";
    }
  }
}
function stepRoom3D(ts){
  var dt=Math.min(0.05,(ts-R3.lastTs)/1000||0.016);
  R3.lastTs=ts;
  /* 現實時間光影：每 20 秒重新套用，黃昏到夜晚會自己慢慢變 */
  if(ts-(R3.daylightAt||0)>20000)applyDaylight3D();
  /* 芋圓行為（沿用原本的走動 / 互動邏輯） */
  if(catState.mode==="walk"){
    var dx=catState.tx-catState.x,dy=catState.ty-catState.y;
    var dist=Math.hypot(dx,dy),step=1.05*dt;
    if(dist<=Math.max(step,0.03)){
      catState.x=catState.tx;catState.y=catState.ty;catArrive();
    }else{
      var nx=catState.x+dx/dist*step,ny=catState.y+dy/dist*step;
      var allowSit=catState.after&&!catBlocked(catState.tx,catState.ty,true);
      if(!catBlocked(nx,ny,allowSit)){catState.x=nx;catState.y=ny}
      else if(!catBlocked(nx,catState.y,allowSit))catState.x=nx;
      else if(!catBlocked(catState.x,ny,allowSit))catState.y=ny;
      if(Math.abs(dx)>0.08)catState.facing=dx>0?1:-1;
      if(Math.hypot(catState.x-catState.lastX,catState.y-catState.lastY)<0.002){
        if(!catState.stuckSince)catState.stuckSince=ts;
        else if(ts-catState.stuckSince>1400){catState.stuckSince=0;catArrive()}
      }else catState.stuckSince=0;
    }
    catState.lastX=catState.x;catState.lastY=catState.y;
  }else if(ts>=catState.until&&!R3.drag&&!R3.reduced){
    pickCatTarget();
  }
  /* 鏡頭緩動 + 微幅呼吸感 */
  var k=Math.min(1,dt*6+0.02);
  R3.az+=(R3.azT-R3.az)*k;
  R3.pol+=(R3.polT-R3.pol)*k;
  R3.radius+=(R3.radiusT-R3.radius)*k;
  /* 平移拖曳時 target 已直接到位；這裡只讓按 ⌂ 回正時平滑滑回 */
  if(R3.targetT)R3.target.lerp(R3.targetT,k);
  var sway=R3.reduced||R3.drag||ui.gameEdit?0:Math.sin(ts/4200)*0.022;
  var az=R3.az+sway,pol=R3.pol+Math.sin(ts/5600)*0.008*(R3.reduced?0:1);
  R3.camera.position.set(
    R3.target.x+R3.radius*Math.sin(pol)*Math.sin(az),
    R3.target.y+R3.radius*Math.cos(pol),
    R3.target.z+R3.radius*Math.sin(pol)*Math.cos(az));
  R3.camera.lookAt(R3.target);
  /* 環境動畫 */
  var t=ts/1000;
  R3.anims.forEach(function(a){
    if(a.kind==="flame"){
      var s=a.base*(1+Math.sin(t*11+(a.phase||0))*0.16+Math.sin(t*23+(a.phase||0))*0.07);
      a.obj.scale.set(0.85+Math.sin(t*17+(a.phase||0))*0.1,s,0.85);
    }else if(a.kind==="firelight"){
      a.light.intensity=a.base*(R3.daylightInfo?R3.daylightInfo.lamp:1)*
        (0.9+Math.sin(t*9)*0.1+Math.sin(t*23)*0.06);
    }else if(a.kind==="fish"){
      a.obj.position.x=a.baseX+Math.sin(t*0.9+a.phase)*0.2*a.dir;
      a.obj.position.y=a.baseY+Math.sin(t*2.2+a.phase)*0.045;
      a.obj.rotation.y=Math.cos(t*0.9+a.phase)*a.dir>0?0:Math.PI;
      a.obj.rotation.z=Math.sin(t*6+a.phase)*0.08;
    }else if(a.kind==="bubble"){
      a.obj.position.y=a.baseY+Math.sin(t*2.4+a.phase)*0.022;
    }else if(a.kind==="drop"){
      a.obj.position.y=a.baseY-((t*0.55+a.phase)%0.42);
      a.obj.material.opacity=1;
    }else if(a.kind==="ripple"){
      var rs=1+((t*0.7)%0.55);
      a.obj.scale.set(rs,rs,1);
      a.obj.material.opacity=0.75-((t*0.7)%0.55);
    }else if(a.kind==="neon"){
      a.mat.emissiveIntensity=(1.25+Math.sin(t*3.2)*0.3)*
        (R3.daylightInfo?R3.daylightInfo.glow:1);
    }else if(a.kind==="crystal"){
      a.mat.emissiveIntensity=(0.32+Math.sin(t*2.1)*0.16)*
        (R3.daylightInfo?R3.daylightInfo.glow:1);
    }else if(a.kind==="bulb"){
      a.mat.emissiveIntensity=(1.35+Math.sin(t*2.6+a.phase)*0.45)*
        (R3.daylightInfo?R3.daylightInfo.glow:1);
    }else if(a.kind==="pendulum"){
      a.obj.position.x=Math.sin(t*2.4)*0.09;
    }else if(a.kind==="dangle"){
      a.obj.position.x=a.baseX+Math.sin(t*2.8)*0.05;
    }else if(a.kind==="sparkle"){
      a.obj.position.y=a.baseY+Math.sin(t*2.6+a.phase)*0.07;
      var ss=1+Math.sin(t*4+a.phase)*0.3;
      a.obj.scale.set(ss,ss,ss);
    }else if(a.kind==="cloud"){
      a.obj.position.x=a.baseX+Math.sin(t*0.11+a.phase)*0.55;
    }else if(a.kind==="tree"){
      a.obj.rotation.z=Math.sin(t*0.9+a.phase)*0.012;
    }else if(a.kind==="sway"){
      a.obj.rotation.z=Math.sin(t*1.3+a.phase)*0.02;
      a.obj.rotation.x=Math.cos(t*1.1+a.phase)*0.014;
    }else if(a.kind==="steam"){
      var ph=((t*0.45+a.phase)%1);
      a.obj.position.y=a.baseY+ph*0.22;
      a.obj.material.opacity=0.5*(1-ph);
      var sc=1+ph*0.7;a.obj.scale.set(0.8*sc,1.5*sc,0.8*sc);
    }
  });
  if(R3.motes&&!R3.reduced){
    R3.motes.rotation.y=t*0.014;
    R3.motes.position.y=Math.sin(t*0.5)*0.08;
  }
  if(R3.selRing.visible&&!(R3.drag&&R3.drag.kind==="item")){
    var pulse=1+Math.sin(t*4.4)*0.025;
    R3.selRing.material.opacity=0.72+Math.sin(t*4.4)*0.22;
    R3.selRing.rotation.z=t*0.35;
    void pulse;
  }
  syncCat3D(dt,ts);
  if(ui.gameEdit)positionRadialMenu();
  R3.renderer.render(R3.scene,R3.camera);
}


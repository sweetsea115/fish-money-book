/* ============================================================
   assets/js/01-core.js（1/11）— 常數、工具函式、預設分類、存檔載入/儲存（本機雙份）、分類與帳戶 helpers。
   ⚠️ 高風險區：loadState 在這裡執行，後面檔案的常數還沒定義，不要依賴它們。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
"use strict";
/* ============================================================
   Fish Money Book — 記帳程式（多檔案版，GitHub Pages 可直接部署）
   資料：本機雙份儲存（localStorage＋IndexedDB 備份鏡像）＋ Google Drive 自動同步。
   若已申請好 Google OAuth Client ID，可直接填在下一行，
   之後每個裝置打開就能連雲端，不必再手動貼上。
   ============================================================ */
var DEFAULT_GOOGLE_CLIENT_ID = "";
var DRIVE_FILE_NAME = "fish-money-book-data.json";
var LS_KEY = "fish-money-book-v1";

var CURRENCIES = [
  {code:"TWD",name:"新台幣",symbol:"NT$",rate:1,dec:0},
  {code:"JPY",name:"日圓",symbol:"¥",rate:0.21,dec:0},
  {code:"USD",name:"美元",symbol:"$",rate:32.5,dec:2},
  {code:"EUR",name:"歐元",symbol:"€",rate:35,dec:2},
  {code:"KRW",name:"韓元",symbol:"₩",rate:0.023,dec:0},
  {code:"HKD",name:"港幣",symbol:"HK$",rate:4.2,dec:2},
  {code:"CNY",name:"人民幣",symbol:"¥",rate:4.5,dec:2},
  {code:"GBP",name:"英鎊",symbol:"£",rate:41,dec:2},
  {code:"AUD",name:"澳幣",symbol:"A$",rate:21,dec:2},
  {code:"SGD",name:"新加坡幣",symbol:"S$",rate:24,dec:2},
  {code:"THB",name:"泰銖",symbol:"฿",rate:0.95,dec:2},
  {code:"VND",name:"越南盾",symbol:"₫",rate:0.0013,dec:0},
  {code:"MYR",name:"馬來西亞令吉",symbol:"RM",rate:7.5,dec:2},
  {code:"PHP",name:"菲律賓披索",symbol:"₱",rate:0.56,dec:2},
  {code:"IDR",name:"印尼盾",symbol:"Rp",rate:0.002,dec:0}
];
var PALETTE = ["#f2604c","#0e7c86","#e8930c","#1d9e75","#7c6bd9","#e5639e","#4a90d9","#8a6d3b","#5b8c5a","#c94f7c","#3aa6b9","#f2a03d"];

/* 帳戶類型與圖示：圖示一律跟隨類型（現金💵 銀行🏦 信用卡💳 電子錢包👛
   旅遊🧳 投資📈 理財🐷 信用🧾 其他🧺），不再讓每個帳戶自訂圖示，避免類型改了圖示沒跟上。
   信用帳戶一個就夠：裡面依對象分人，欠誰、借誰一眼看得出來（見下方信用 helpers）。
   旅遊帳戶是外幣錢包：換好的外幣轉進去，現金收支直接扣外幣餘額；
   刷卡待結算／退稅待入帳／代墊的邏輯在 02-loans.js 旅遊 helpers。 */
var ACCOUNT_TYPES={cash:"現金",bank:"銀行",credit:"信用卡",ewallet:"電子錢包",travel:"旅遊",investment:"投資",finance:"理財",loan:"信用",other:"其他"};
var ACCOUNT_TYPE_ORDER=["cash","bank","credit","ewallet","travel","investment","finance","loan","other"];
var ACCOUNT_TYPE_ICONS={cash:"💵",bank:"🏦",credit:"💳",ewallet:"👛",travel:"🧳",investment:"📈",finance:"🐷",loan:"🧾",other:"🧺"};
function accountTypeKey(a){return a&&ACCOUNT_TYPES[a.type]?a.type:"other"}
function accountIcon(a){return ACCOUNT_TYPE_ICONS[accountTypeKey(a)]}

/* ---------------- 主題顏色（設定 → 主題顏色） ----------------
   設定存在 state.settings.appTheme / appThemeMode / appThemeColor，
   跟著本機雙份儲存與 Google Drive 同步，換裝置也會帶著。
   每個預設主題有淺色／深色兩套色票；「夜晚深色」兩套都是深色。
   自訂主色只挑一個顏色，背景、卡片、文字、漸層由程式依色相推導，
   並自動調整明暗確保白字按鈕與內文看得清楚。
   套用方式：把色票寫成 :root 的 CSS 變數（assets/css/app.css 全部用變數），
   小屋 3D 本體不吃這些變數，不受主題影響。 */
var THEME_SEMANTIC_LIGHT={coral:"#d64570",coralSoft:"#ffe6ee",green:"#17875a",
  greenSoft:"#dcf3e8",amber:"#b96a00",amberSoft:"#fdf0d7"};
var THEME_SEMANTIC_DARK={coral:"#ff9db4",coralSoft:"#4a2c3a",green:"#4ade9e",
  greenSoft:"#173d30",amber:"#f5b84c",amberSoft:"#453619"};
function themePalette(core,dark){
  var out={},sem=dark?THEME_SEMANTIC_DARK:THEME_SEMANTIC_LIGHT,k;
  for(k in sem)out[k]=sem[k];
  for(k in core)out[k]=core[k];
  return out;
}
var APP_THEMES=[
  {id:"taro",name:"芋圓紫",desc:"經典招牌",
   light:themePalette({bg:"#f4f0fb",bg2:"#e9e1f8",surface:"#fffdfd",surface2:"#f6f1fd",
     ink:"#33254d",muted:"#75638f",line:"#e2d7f2",teal:"#7c5cbf",tealDark:"#5d3fa3",
     tealSoft:"#ece3fb",violet:"#9b7ede",accent:"#ef6a8a",grad1:"#8a68d4",grad2:"#6a4bb5",
     shadow:"0 10px 30px rgba(93,63,163,.13)",shadowSm:"0 3px 12px rgba(93,63,163,.09)"},false),
   dark:themePalette({bg:"#1d1533",bg2:"#251b42",surface:"#2b2049",surface2:"#342859",
     ink:"#f2ecfd",muted:"#bcaed8",line:"#46356e",teal:"#8f6fd8",tealDark:"#cdb8f5",
     tealSoft:"#3a2a63",violet:"#b3a6f2",accent:"#f2789f",grad1:"#4a3482",grad2:"#37255f",
     shadow:"0 10px 30px rgba(0,0,0,.35)",shadowSm:"0 3px 12px rgba(0,0,0,.3)"},true)},
  {id:"mint",name:"薄荷綠",desc:"清爽透氣",
   light:themePalette({bg:"#eef8f2",bg2:"#d8efe1",surface:"#fdfffe",surface2:"#ecf6ef",
     ink:"#173d31",muted:"#4c7263",line:"#c9e4d6",teal:"#0d8563",tealDark:"#09664c",
     tealSoft:"#d7f1e4",violet:"#35b48c",accent:"#f2997a",grad1:"#239a76",grad2:"#0b6e52",
     shadow:"0 10px 30px rgba(9,102,76,.13)",shadowSm:"0 3px 12px rgba(9,102,76,.09)"},false),
   dark:themePalette({bg:"#0e2420",bg2:"#12302a",surface:"#173a33",surface2:"#1d463d",
     ink:"#e6f5ee",muted:"#a7c9bb",line:"#2a5548",teal:"#1c9a76",tealDark:"#7fe3c0",
     tealSoft:"#17483a",violet:"#4cc9a2",accent:"#ffb08a",grad1:"#17634e",grad2:"#0f4a3a",
     shadow:"0 10px 30px rgba(0,0,0,.38)",shadowSm:"0 3px 12px rgba(0,0,0,.3)"},true)},
  {id:"milk",name:"奶茶棕",desc:"溫暖柔和",
   light:themePalette({bg:"#faf3ea",bg2:"#f0dfca",surface:"#fffdf9",surface2:"#f7ecdd",
     ink:"#43301f",muted:"#84644a",line:"#e8d5bd",teal:"#96602c",tealDark:"#774a1f",
     tealSoft:"#f3e3cb",violet:"#c08b4e",accent:"#d97757",grad1:"#a9763c",grad2:"#8a5a28",
     shadow:"0 10px 30px rgba(119,74,31,.14)",shadowSm:"0 3px 12px rgba(119,74,31,.1)"},false),
   dark:themePalette({bg:"#241a12",bg2:"#2e2117",surface:"#38291c",surface2:"#423222",
     ink:"#f7ead9",muted:"#cdb096",line:"#58422c",teal:"#b57a38",tealDark:"#eec27f",
     tealSoft:"#4a3520",violet:"#d9a05b",accent:"#eda07c",grad1:"#7a5226",grad2:"#5c3d1c",
     shadow:"0 10px 30px rgba(0,0,0,.4)",shadowSm:"0 3px 12px rgba(0,0,0,.32)"},true)},
  {id:"sakura",name:"櫻花粉",desc:"甜甜粉嫩",
   light:themePalette({bg:"#fdf0f4",bg2:"#fbdfe9",surface:"#fffdfd",surface2:"#fdf0f4",
     ink:"#4a2436",muted:"#8f5c72",line:"#f3cfdd",teal:"#cf4573",tealDark:"#a8325c",
     tealSoft:"#fce3ec",violet:"#ec7ba3",accent:"#9b7ede",grad1:"#d9578a",grad2:"#b03a68",
     shadow:"0 10px 30px rgba(168,50,92,.13)",shadowSm:"0 3px 12px rgba(168,50,92,.09)"},false),
   dark:themePalette({bg:"#2b1620",bg2:"#371c29",surface:"#402231",surface2:"#4b2a3a",
     ink:"#fcebf1",muted:"#d8a9bc",line:"#5f3749",teal:"#d95782",tealDark:"#f6aec6",
     tealSoft:"#552f42",violet:"#f08bb0",accent:"#b3a6f2",grad1:"#8a3a5c",grad2:"#662a45",
     shadow:"0 10px 30px rgba(0,0,0,.4)",shadowSm:"0 3px 12px rgba(0,0,0,.32)"},true)},
  {id:"ocean",name:"深海藍",desc:"沉穩清澈",
   light:themePalette({bg:"#edf4fb",bg2:"#d6e7f6",surface:"#fdfeff",surface2:"#eef5fc",
     ink:"#17324d",muted:"#4e6e8a",line:"#c6dcf0",teal:"#1f6fb8",tealDark:"#175a94",
     tealSoft:"#dcecf9",violet:"#4a90d9",accent:"#1fae9d",grad1:"#357fc4",grad2:"#1c5f9e",
     shadow:"0 10px 30px rgba(23,90,148,.13)",shadowSm:"0 3px 12px rgba(23,90,148,.09)"},false),
   dark:themePalette({bg:"#0d1d2e",bg2:"#122740",surface:"#17324e",surface2:"#1d3d5c",
     ink:"#e8f2fc",muted:"#a9c2da",line:"#2c4f73",teal:"#3485c9",tealDark:"#9fd0f5",
     tealSoft:"#1d4066",violet:"#6db3e8",accent:"#3fd0bd",grad1:"#245a8a",grad2:"#183f63",
     shadow:"0 10px 30px rgba(0,0,0,.4)",shadowSm:"0 3px 12px rgba(0,0,0,.32)"},true)},
  {id:"night",name:"夜晚深色",desc:"護眼夜讀",forceDark:true,
   light:themePalette({bg:"#12101f",bg2:"#191631",surface:"#1f1c38",surface2:"#272244",
     ink:"#f0edff",muted:"#aaa3cf",line:"#37315e",teal:"#7c63d8",tealDark:"#c9bfff",
     tealSoft:"#2e2960",violet:"#9d8cff",accent:"#f2789f",grad1:"#453a8a",grad2:"#2e2766",
     shadow:"0 10px 30px rgba(0,0,0,.45)",shadowSm:"0 3px 12px rgba(0,0,0,.35)"},true),
   dark:themePalette({bg:"#12101f",bg2:"#191631",surface:"#1f1c38",surface2:"#272244",
     ink:"#f0edff",muted:"#aaa3cf",line:"#37315e",teal:"#7c63d8",tealDark:"#c9bfff",
     tealSoft:"#2e2960",violet:"#9d8cff",accent:"#f2789f",grad1:"#453a8a",grad2:"#2e2766",
     shadow:"0 10px 30px rgba(0,0,0,.45)",shadowSm:"0 3px 12px rgba(0,0,0,.35)"},true)}
];
var THEME_CSS_VARS={bg:"--bg",bg2:"--bg2",surface:"--surface",surface2:"--surface2",
  ink:"--ink",muted:"--muted",line:"--line",teal:"--teal",tealDark:"--teal-dark",
  tealSoft:"--teal-soft",coral:"--coral",coralSoft:"--coral-soft",green:"--green",
  greenSoft:"--green-soft",amber:"--amber",amberSoft:"--amber-soft",violet:"--violet",
  accent:"--accent",grad1:"--grad1",grad2:"--grad2",shadow:"--shadow",shadowSm:"--shadow-sm"};
function normalizeThemeColor(v){
  v=String(v||"").trim().toLowerCase();
  var m=v.match(/^#([0-9a-f]{3})$/);
  if(m)return "#"+m[1].split("").map(function(c){return c+c}).join("");
  return /^#[0-9a-f]{6}$/.test(v)?v:"#7c5cbf";
}
/* 舊存檔沒有主題欄位、或欄位被改壞時，補回預設，不讓畫面變色怪怪的 */
function normalizeAppThemeSettings(s){
  if(!s||typeof s!=="object")s={};
  var ids=APP_THEMES.map(function(t){return t.id}).concat(["custom"]);
  if(ids.indexOf(s.appTheme)<0)s.appTheme="taro";
  if(["system","light","dark"].indexOf(s.appThemeMode)<0)s.appThemeMode="system";
  s.appThemeColor=normalizeThemeColor(s.appThemeColor);
  return s;
}
function appThemeSettings(){
  var st=(typeof state!=="undefined"&&state&&state.settings)||{};
  return normalizeAppThemeSettings(st);
}
function clampNum(v,a,b){return Math.max(a,Math.min(b,v))}
function hexToRgb(hex){
  hex=normalizeThemeColor(hex);
  return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
}
function hexToHsl(hex){
  var rgb=hexToRgb(hex).map(function(v){return v/255});
  var max=Math.max.apply(null,rgb),min=Math.min.apply(null,rgb),d=max-min;
  var l=(max+min)/2,h=0,s=0;
  if(d>0){
    s=l>0.5?d/(2-max-min):d/(max+min);
    if(max===rgb[0])h=((rgb[1]-rgb[2])/d+(rgb[1]<rgb[2]?6:0))*60;
    else if(max===rgb[1])h=((rgb[2]-rgb[0])/d+2)*60;
    else h=((rgb[0]-rgb[1])/d+4)*60;
  }
  return [h,s*100,l*100];
}
function hslToHex(h,s,l){
  h=((h%360)+360)%360;s=clampNum(s,0,100)/100;l=clampNum(l,0,100)/100;
  var c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2,rgb;
  if(h<60)rgb=[c,x,0];else if(h<120)rgb=[x,c,0];else if(h<180)rgb=[0,c,x];
  else if(h<240)rgb=[0,x,c];else if(h<300)rgb=[x,0,c];else rgb=[c,0,x];
  return "#"+rgb.map(function(v){
    var n=Math.round((v+m)*255).toString(16);
    return n.length<2?"0"+n:n;
  }).join("");
}
function relativeLuminance(hex){
  var rgb=hexToRgb(hex).map(function(v){
    v=v/255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);
  });
  return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
}
function contrastRatio(a,b){
  var la=relativeLuminance(a),lb=relativeLuminance(b);
  return (Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05);
}
/* 白字要壓在主色上（按鈕）：太亮的顏色自動壓暗到看得清楚為止 */
function darkenForWhiteText(h,s,l,target,minL){
  while(l>minL&&contrastRatio(hslToHex(h,s,l),"#ffffff")<target)l-=2;
  return l;
}
/* 自訂主色 → 整套色票：背景/卡片/文字都帶一點主色的色相 */
function customThemePalette(hex,dark){
  var hsl=hexToHsl(hex),h=hsl[0],s=hsl[1],l=hsl[2];
  var sat=s<10?s:clampNum(s,38,82);
  var accentSat=s<10?18:clampNum(s,45,85);
  if(!dark){
    var pl=darkenForWhiteText(h,sat,clampNum(l,36,48),3.6,24);
    var deep=hslToHex(h,sat,27),deepRgb=hexToRgb(deep);
    return themePalette({
      bg:hslToHex(h,clampNum(s*0.55,8,42),96),bg2:hslToHex(h,clampNum(s*0.6,10,46),90.5),
      surface:hslToHex(h,clampNum(s*0.4,5,30),99),surface2:hslToHex(h,clampNum(s*0.5,8,38),94.5),
      ink:hslToHex(h,clampNum(s,12,42),19),muted:hslToHex(h,clampNum(s,10,28),37),
      line:hslToHex(h,clampNum(s*0.6,12,44),86.5),
      teal:hslToHex(h,sat,pl),tealDark:deep,
      tealSoft:hslToHex(h,clampNum(s,32,72),92),
      violet:hslToHex(h,sat,darkenForWhiteText(h,sat,58,2.8,30)),
      accent:hslToHex(h+38,accentSat,darkenForWhiteText(h+38,accentSat,54,2.8,32)),
      grad1:hslToHex(h,sat,darkenForWhiteText(h,sat,54,3.1,28)),grad2:hslToHex(h,sat,darkenForWhiteText(h,sat,40,3.8,24)),
      shadow:"0 10px 30px rgba("+deepRgb.join(",")+",.14)",
      shadowSm:"0 3px 12px rgba("+deepRgb.join(",")+",.1)"},false);
  }
  var dl=darkenForWhiteText(h,sat,clampNum(l,50,62),3.1,30);
  return themePalette({
    bg:hslToHex(h,clampNum(s,14,38),10.5),bg2:hslToHex(h,clampNum(s,16,42),13.5),
    surface:hslToHex(h,clampNum(s,16,42),16.5),surface2:hslToHex(h,clampNum(s,18,44),20.5),
    ink:hslToHex(h,clampNum(s,16,40),93),muted:hslToHex(h,clampNum(s,12,32),74),
    line:hslToHex(h,clampNum(s,16,42),29),
    teal:hslToHex(h,sat,dl),tealDark:hslToHex(h,clampNum(s,40,75),80),
    tealSoft:hslToHex(h,clampNum(s,28,55),24),
    violet:hslToHex(h,sat,68),accent:hslToHex(h+38,accentSat,64),
    grad1:hslToHex(h,sat,darkenForWhiteText(h,sat,42,3.4,24)),
    grad2:hslToHex(h,sat,darkenForWhiteText(h,sat,30,4.5,20)),
    shadow:"0 10px 30px rgba(0,0,0,.4)",shadowSm:"0 3px 12px rgba(0,0,0,.32)"},true);
}
function systemPrefersDark(){
  try{return !!(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)}
  catch(e){return false}
}
/* 目前主題的完整資訊：選了哪個、實際淺/深、要套用的色票 */
function currentAppTheme(){
  var st=appThemeSettings();
  var preset=APP_THEMES.filter(function(t){return t.id===st.appTheme})[0]||null;
  var dark=st.appThemeMode==="dark"||(st.appThemeMode==="system"&&systemPrefersDark());
  if(preset&&preset.forceDark)dark=true;
  var palette=preset?(dark?preset.dark:preset.light)
    :customThemePalette(st.appThemeColor,dark);
  return {id:st.appTheme,mode:st.appThemeMode,color:st.appThemeColor,
    dark:dark,preset:preset,palette:palette};
}
function applyAppTheme(){
  var info=currentAppTheme();
  if(typeof document==="undefined"||!document.documentElement)return info;
  var root=document.documentElement;
  root.setAttribute("data-app-theme",info.id);
  root.setAttribute("data-app-mode",info.dark?"dark":"light");
  Object.keys(THEME_CSS_VARS).forEach(function(k){
    root.style.setProperty(THEME_CSS_VARS[k],info.palette[k]);
  });
  root.style.colorScheme=info.dark?"dark":"light";
  /* 手機瀏覽器/主畫面 App 的外框顏色跟下方導覽列同色（surface），
     不要用主色 teal、也不要用頁面底色 bg：三星瀏覽器會拿 theme-color
     染下方工具列/系統導覽列，用招牌紫或帶紫的 bg 都會在畫面底下
     多出一條紫色；跟貼著底邊的導覽列同色就看不出接縫。
     （空間版沒有瀏覽器外框所以看不到；主畫面舊捷徑記住的是加入
     當時的顏色，要刪掉重新加入才會換新色。） */
  var metas=document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach(function(m){
    m.setAttribute("content",info.palette.surface);
  });
  return info;
}

/* ---------------- utils ---------------- */
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function uid(p){return (p||"id")+"_"+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function pad(n){return (n<10?"0":"")+n}
function todayStr(){var d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function parseDate(s){var p=String(s).split("-");return new Date(+p[0],(+p[1]||1)-1,+p[2]||1)}
function fmtDate(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function monthKey(s){return String(s).slice(0,7)}
function addMonths(ym,n){var p=ym.split("-");var d=new Date(+p[0],(+p[1]-1)+n,1);return d.getFullYear()+"-"+pad(d.getMonth()+1)}
function daysInMonth(ym){var p=ym.split("-");return new Date(+p[0],+p[1],0).getDate()}
function weekdayName(s){return "日一二三四五六"[parseDate(s).getDay()]}
function round2(n){return Math.round((+n||0)*100)/100}
function curInfo(code){for(var i=0;i<CURRENCIES.length;i++)if(CURRENCIES[i].code===code)return CURRENCIES[i];return CURRENCIES[0]}
function fmtMoney(amount,code){
  var c=curInfo(code);var v=+amount||0;
  var s=Math.abs(v).toLocaleString("zh-TW",{minimumFractionDigits:0,maximumFractionDigits:c.dec});
  return (v<0?"-":"")+c.symbol+s;
}
function fmtNum(amount,code){
  var c=curInfo(code);var v=+amount||0;
  return (v<0?"-":"")+Math.abs(v).toLocaleString("zh-TW",{minimumFractionDigits:0,maximumFractionDigits:c.dec});
}
function fmtCompact(amount){
  var v=Math.abs(+amount||0);
  if(v>=100000000)return (v/100000000).toFixed(1).replace(/\.0$/,"")+"億";
  if(v>=10000)return (v/10000).toFixed(1).replace(/\.0$/,"")+"萬";
  return Math.round(v).toLocaleString("zh-TW");
}
function fmtTime(ts){
  if(!ts)return "";
  var d=new Date(ts);
  return pad(d.getMonth()+1)+"/"+pad(d.getDate())+" "+pad(d.getHours())+":"+pad(d.getMinutes());
}
var toastTimer=null;
function toast(msg){
  var root=$("#toastRoot");
  root.innerHTML='<div class="toast" role="status">'+esc(msg)+"</div>";
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){root.innerHTML=""},3400);
}
function downloadFile(name,content,type){
  var blob=new Blob([content],{type:type||"application/octet-stream"});
  var a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},400);
}

/* ---------------- 大類別 / 小類別（預設兩層分類） ----------------
   每個分類有 parentId：null = 大類別，指向某個大類別 = 它的小類別。
   記帳時選小類別，圖表可以依大類別彙總（像天天記帳）。
   沒有大類別的類別一律放到「未分類」底下，不會自己變成大類別；
   明確建立的大類別帶 explicitParent 標記，載入修復時不會被搬走。 */
var UNGROUPED_CATEGORY_NAME="未分類";
var DEFAULT_CATEGORIES=[
  {name:"飲食",icon:"🍜",type:"expense",subs:[["早餐","🥐"],["午餐","🍱"],["晚餐","🍲"],["飲料","🧋"],["咖啡","☕"],["零食","🍪"],["餐飲","🍜"]]},
  {name:"交通出行",icon:"🚇",type:"expense",subs:[["捷運公車","🚇"],["計程車","🚕"],["加油","⛽"],["停車","🅿️"],["高鐵台鐵","🚄"],["交通","🚌"]]},
  {name:"購物消費",icon:"🛍️",type:"expense",subs:[["服飾","👕"],["日用品","🧴"],["網購","📦"],["3C產品","💻"],["購物","🛍️"]]},
  {name:"娛樂休閒",icon:"🎮",type:"expense",subs:[["遊戲","🎮"],["電影","🎬"],["音樂","🎵"],["運動","🏃"],["娛樂","🎲"]]},
  {name:"居住生活",icon:"🏠",type:"expense",subs:[["房租","🏠"],["水電瓦斯","💡"],["家具家電","🛋️"],["修繕","🔧"],["居住","🛏️"]]},
  {name:"醫療健康",icon:"💊",type:"expense",subs:[["看診","🏥"],["藥品","💊"],["保險","🛡️"],["醫療","🩺"]]},
  {name:"教育學習",icon:"📚",type:"expense",subs:[["書籍","📖"],["課程","🎓"],["文具","✏️"],["教育","🎒"]]},
  {name:"旅行出遊",icon:"✈️",type:"expense",subs:[["機票","✈️"],["住宿","🏨"],["景點門票","🎟️"],["旅行","🧳"]]},
  {name:"通訊訂閱",icon:"📱",type:"expense",subs:[["電話網路","📱"],["訂閱服務","🔁"],["會員","👑"],["訂閱","📺"]]},
  {name:"人情往來",icon:"🎁",type:"expense",subs:[["禮物","🎁"],["紅包","🧧"],["聚餐請客","🍻"],["人情","💌"]]},
  {name:"寵物照護",icon:"🐾",type:"expense",subs:[["飼料","🦴"],["用品","🧸"],["美容","✂️"],["寵物","🐾"]]},
  {name:"其他",icon:"🧺",type:"expense",subs:[["其他支出","🧺"]]},
  {name:"工作收入",icon:"💼",type:"income",subs:[["薪水","💼"],["獎金","🧧"],["加班費","⏰"]]},
  {name:"理財收入",icon:"📈",type:"income",subs:[["投資","📈"],["利息","🏦"],["股息","💹"]]},
  {name:"其他收入",icon:"💰",type:"income",subs:[["退款","↩️"],["其他收入","💰"]]}
];
function seedCategories(){
  var cats=[],i=0;
  DEFAULT_CATEGORIES.forEach(function(g){
    var parent={id:uid("cat"),name:g.name,icon:g.icon,type:g.type,
      color:PALETTE[i++%PALETTE.length],archived:false,parentId:null,explicitParent:true};
    cats.push(parent);
    g.subs.forEach(function(s){
      cats.push({id:uid("cat"),name:s[0],icon:s[1],type:g.type,
        color:PALETTE[i++%PALETTE.length],archived:false,parentId:parent.id});
    });
  });
  return cats;
}

/* ---------------- state ---------------- */
/* ---- 載入存檔時就要用的函式（拆檔後集中放這裡） ----
   單檔時代函式宣告會整檔提升，01-core 載入存檔時呼叫得到後段的函式；
   拆成多檔後不行，所以 seedState/parseStoredState 會用到的
   freshGame/ensureGame（小屋存檔格式）與手續費預設值搬到這裡，
   不要再搬回 03/05，否則開啟時會丟例外、存檔被誤判損毀。 */
/* ---------------- 投資 / 股票 ----------------
   持股由交易紀錄（state.investments）重播計算：買進加成本（含手續費）、
   賣出以平均成本沖減並計已實現損益、現金股利實收淨額（股利－股息手續費）
   從總成本扣除（平均成本降低）、股票股利加股數、
   分割／合併調整股數但總成本不變。現價來源：GitHub 排程每個交易日收盤後
   抓全市場收盤價寫入 assets/prices.json，開啟時自動套用；也可以手動更新
   （買賣時自動帶入成交價），手動／成交價比收盤價新時不會被舊收盤價覆蓋。
   市值 = 股數 × 現價；還沒更新過現價時先以平均成本估計。
   買賣會同步一筆交割轉帳（交割帳戶 ↔ 投資帳戶，日期為交割日），
   現金股利同步一筆收入；投資帳戶餘額 = 股票市值 + 未投資現金，
   所以淨資產會反映持股市值。 */
function defaultFeeConfig(){
  return {
    buy:{ratePct:0.1425,discount:1,minFee:20,rounding:"floor"},
    sell:{ratePct:0.1425,discount:1,minFee:20,rounding:"floor",taxRatePct:0.3}
  };
}
/* defaultFeeConfig() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function normalizeFeeSide(side,def,isSell){
  side=(side&&typeof side==="object")?side:{};
  function num(v,d){v=parseFloat(v);return (isFinite(v)&&v>=0)?v:d}
  var out={
    ratePct:num(side.ratePct,def.ratePct),
    discount:num(side.discount,def.discount),
    minFee:num(side.minFee,def.minFee),
    rounding:["floor","round","ceil"].indexOf(side.rounding)>=0?side.rounding:def.rounding
  };
  if(isSell)out.taxRatePct=num(side.taxRatePct,def.taxRatePct);
  return out;
}
/* normalizeFeeSide() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function normalizeFeeConfig(cfg){
  var def=defaultFeeConfig();
  cfg=(cfg&&typeof cfg==="object")?cfg:{};
  return {buy:normalizeFeeSide(cfg.buy,def.buy,false),
          sell:normalizeFeeSide(cfg.sell,def.sell,true)};
}
/* ---- 遊戲狀態（存在 state.game，跟著雲端同步與備份） ---- */
function freshGame(welcomeTxCount){
  var n=welcomeTxCount||0;
  return {
    coins:250+Math.min(n,200)*3,
    tickets:5+Math.floor(Math.min(n,100)/10),
    hearts:0,
    owned:{"t0_wallpaper_0":1,"t0_floor_0":1,"t0_bed_0":1,"t0_rug_0":1,"t0_table_0":1,
           "t0_chair_0":1,"t0_plant_0":1,"t0_lamp_0":1,"t0_cattree_0":1,
           "t0_window_1":2,"dx_wreath_green":1},
    placed:{
      main:[
        {uid:"st_rug",id:"t0_rug_0",x:3,y:3,flip:false},
        {uid:"st_bed",id:"t0_bed_0",x:0,y:0,flip:false},
        {uid:"st_table",id:"t0_table_0",x:3,y:4,flip:false},
        {uid:"st_chair",id:"t0_chair_0",x:5,y:4,flip:false},
        {uid:"st_plant",id:"t0_plant_0",x:7,y:0,flip:false},
        {uid:"st_lamp",id:"t0_lamp_0",x:2,y:0,flip:false},
        {uid:"st_cat",id:"t0_cattree_0",x:6,y:1,flip:false},
        {uid:"st_window",id:"t0_window_1",wall:0,slot:3,flip:false,rot:0}
      ],
      attic:[{uid:"st_window_attic",id:"t0_window_1",wall:0,slot:3,flip:false,rot:0}],
      garden:[]
    },
    surfaces:{
      main:{wall:"t0_wallpaper_0",floor:"t0_floor_0",wainscot:"default"},
      attic:{wall:"t0_wallpaper_0",floor:"t0_floor_0",wainscot:"default"},
      garden:{wall:null,floor:null}
    },
    roomsUnlocked:["main"],roomSizeLv:0,
    tasksDate:"",tasksClaimed:[],
    rewardDate:"",rewardCount:0,
    lastPetDate:"",lastPlaceDate:"",
    wishClaimedMonth:"",savingsTierClaimed:0,themeBonus:{},gachaPity:0,
    care:{date:"",feed:0,water:0,play:0},
    doorDecor:{main:"dx_wreath_green"},decorV:1
  };
}
/* freshGame() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function ensureGame(s){
  if(!s.game||typeof s.game!=="object"){
    s.game=freshGame((s.transactions||[]).length);
    return s.game;
  }
  var d=freshGame(0),g=s.game;
  var needDecorMigrate=g.decorV===undefined; /* 舊存檔還沒有 decorV，先記下來再補預設值 */
  Object.keys(d).forEach(function(k){if(g[k]===undefined)g[k]=d[k]});
  if(!g.placed||typeof g.placed!=="object")g.placed={main:[],attic:[],garden:[]};
  if(!g.surfaces||typeof g.surfaces!=="object")g.surfaces={};
  if(!g.themeBonus||typeof g.themeBonus!=="object")g.themeBonus={};
  if(!Array.isArray(g.tasksClaimed))g.tasksClaimed=[];
  /* 注意：載入存檔時 GAME_ROOMS 可能還沒定義（定義在檔案後段），
     不能直接用它，否則丟例外會讓整份存檔被當成損毀而清掉。 */
  var roomIds=(typeof GAME_ROOMS!=="undefined"&&GAME_ROOMS)
    ?GAME_ROOMS.map(function(r){return r.id}):["main","attic","garden"];
  roomIds.forEach(function(roomId){
    if(!Array.isArray(g.placed[roomId]))g.placed[roomId]=[];
    if(!g.surfaces[roomId])g.surfaces[roomId]={wall:null,floor:null};
  });
  if(!g.owned||typeof g.owned!=="object")g.owned={};
  if(!g.doorDecor||typeof g.doorDecor!=="object")g.doorDecor={};
  roomIds.forEach(function(roomId){
    if(g.surfaces[roomId]&&g.surfaces[roomId].wainscot===undefined)
      g.surfaces[roomId].wainscot="default";
  });
  /* 舊存檔遷移：原本寫死在場景裡的預設窗（主房間拱窗＋閣樓圓窗）與門上花圈，
     轉成真的家具——窗戶變成已擺放的拱窗家具（可收回/移動/換牆，陽光跟著窗走），
     花圈變成已擁有並掛在門上的門掛飾。牆面格滿了就只進背包，不會消失。 */
  if(needDecorMigrate){
    ["main","attic"].forEach(function(roomId){
      g.owned["t0_window_1"]=(g.owned["t0_window_1"]||0)+1;
      var taken={};
      g.placed[roomId].forEach(function(p){
        if(p.wall!==undefined)taken[(p.wall||0)+":"+((p.slot||0))]=true;
      });
      var spot=null;
      [[0,3],[0,2],[0,1],[0,0],[1,3],[1,2],[1,1],[1,0]].forEach(function(ws){
        if(!spot&&!taken[ws[0]+":"+ws[1]])spot=ws;
      });
      if(spot)g.placed[roomId].push({uid:"mig_window_"+roomId,id:"t0_window_1",
        wall:spot[0],slot:spot[1],flip:false,rot:0});
    });
    if(!g.owned["dx_wreath_green"])g.owned["dx_wreath_green"]=1;
    if(g.doorDecor.main===undefined)g.doorDecor.main="dx_wreath_green";
    g.decorV=1;
  }
  if(!g.care||typeof g.care!=="object")g.care={date:"",feed:0,water:0,play:0};
  if(typeof g.gachaPity!=="number"||g.gachaPity<0)g.gachaPity=0;
  if(!Array.isArray(g.roomsUnlocked)||!g.roomsUnlocked.length)g.roomsUnlocked=["main"];
  /* 主房間擴建等級 0..4（價格表在 05-house.js 的 ROOM_EXPAND_COSTS），
     舊存檔沒有這個欄位時上面的預設補齊已給 0，這裡只夾範圍防壞值 */
  if(typeof g.roomSizeLv!=="number"||!(g.roomSizeLv>=0))g.roomSizeLv=0;
  if(g.roomSizeLv>4)g.roomSizeLv=4;
  g.roomSizeLv=Math.floor(g.roomSizeLv);
  return g;
}

function seedState(){
  var ledgerId=uid("ledger");
  var cats=seedCategories();
  var rates={};CURRENCIES.forEach(function(c){rates[c.code]=c.rate});
  return {
    version:3,updatedAt:0,
    ledgers:[{id:ledgerId,name:"日常生活",baseCurrency:"TWD",icon:"🐾",color:"#7c5cbf",createdAt:Date.now()}],
    accounts:[
      {id:uid("acc"),ledgerId:ledgerId,name:"現金",type:"cash",currency:"TWD",opening:0,icon:"💵",color:"#1d9e75",archived:false,includeInAssets:true},
      {id:uid("acc"),ledgerId:ledgerId,name:"銀行帳戶",type:"bank",currency:"TWD",opening:0,icon:"🏦",color:"#4a90d9",archived:false,includeInAssets:true},
      {id:uid("acc"),ledgerId:ledgerId,name:"信用卡",type:"credit",currency:"TWD",opening:0,icon:"💳",color:"#7c6bd9",archived:false,includeInAssets:true},
      {id:uid("acc"),ledgerId:ledgerId,name:"電子錢包",type:"ewallet",currency:"TWD",opening:0,icon:"👛",color:"#e8930c",archived:false,includeInAssets:true},
      {id:uid("acc"),ledgerId:ledgerId,name:"信用",type:"loan",currency:"TWD",opening:0,icon:"🧾",color:"#e8930c",archived:false,includeInAssets:true}
    ],
    categories:cats,transactions:[],budgets:[],recurring:[],rates:rates,game:freshGame(0),
    investments:[],loans:[],loanPlans:[],travel:[],stockPrices:{},
    settings:{
      activeLedgerId:ledgerId,syncMode:"auto",intervalMin:5,
      travelMode:false,travelAccountId:"",autoFullscreen:false,
      appTheme:"taro",appThemeMode:"system",appThemeColor:"#7c5cbf",
      monthStartDay:1,weekStartDay:0,monthStartAdjust:"none",
      investmentFees:defaultFeeConfig(),settlementHolidays:[],autoStockPrices:true,
      clientId:DEFAULT_GOOGLE_CLIENT_ID||"",driveFileId:"",
      lastSyncAt:0,lastDriveModifiedTime:"",lastSyncedUpdatedAt:0,dirty:false
    }
  };
}
/* ---- 帳戶歸屬帳本遷移 ----
   每個帳戶只屬於一個帳本（account.ledgerId），切換帳本只顯示該帳本的帳戶。
   舊版帳戶沒有 ledgerId：依紀錄／週期收支／股票交易實際用在哪個帳本，
   歸到最常使用的那個（沒用過的歸第一個帳本）；紀錄本身不搬動、不刪除。
   之後想調整歸屬，可在編輯帳戶改「所屬帳本」。同時把圖示同步成類型圖示。 */
function migrateAccountLedgers(s){
  if(!s||!Array.isArray(s.accounts)||!Array.isArray(s.ledgers)||!s.ledgers.length)
    return false;
  var valid={};
  s.ledgers.forEach(function(l){valid[l.id]=true});
  var usage={};
  function bump(accId,ledgerId){
    if(!accId||!valid[ledgerId])return;
    usage[accId]=usage[accId]||{};
    usage[accId][ledgerId]=(usage[accId][ledgerId]||0)+1;
  }
  (s.transactions||[]).forEach(function(t){
    bump(t.accountId,t.ledgerId);bump(t.toAccountId,t.ledgerId);
    (Array.isArray(t.splits)?t.splits:[]).forEach(function(r){
      bump(r.accountId,t.ledgerId)});});
  (s.recurring||[]).forEach(function(r){
    bump(r.accountId,r.ledgerId);bump(r.toAccountId,r.ledgerId)});
  (s.investments||[]).forEach(function(t){
    bump(t.accountId,t.ledgerId);bump(t.settlementAccountId,t.ledgerId)});
  (s.travel||[]).forEach(function(e){
    bump(e.travelAccountId,e.ledgerId);bump(e.cardAccountId,e.ledgerId);
    bump(e.expectedAccountId,e.ledgerId)});
  var changed=false;
  s.accounts.forEach(function(a){
    /* 類型改名：舊版預設名稱「借貸」的信用帳戶跟著改名（自己取的名字不動） */
    if(a.type==="loan"&&a.name==="借貸"){a.name="信用";changed=true}
    var icon=accountIcon(a);
    if(a.icon!==icon){a.icon=icon;changed=true}
    if(valid[a.ledgerId])return;
    var counts=usage[a.id]||{},best=s.ledgers[0].id,bestN=-1;
    s.ledgers.forEach(function(l){
      var n=counts[l.id]||0;
      if(n>bestN){bestN=n;best=l.id}
    });
    a.ledgerId=best;changed=true;
  });
  /* 交割銀行若從沒被紀錄用過，跟著投資帳戶走，免得交割選單找不到它 */
  s.accounts.forEach(function(a){
    if(accountTypeKey(a)!=="investment"||!a.settlementAccountId)return;
    var bank=s.accounts.filter(function(x){return x.id===a.settlementAccountId})[0];
    if(bank&&bank.ledgerId!==a.ledgerId&&!usage[bank.id]){
      bank.ledgerId=a.ledgerId;changed=true;
    }
  });
  return changed;
}
/* ---- 本機持久化 ----
   資料同時存兩份在本機：localStorage（同步、開啟立刻讀到）＋
   IndexedDB 備份鏡像（容量大得多）。localStorage 塞不下（例如匯入
   多年紀錄）或被瀏覽器清掉時，開啟時會自動從 IndexedDB 還原較新的
   那份。載入失敗時絕不拿空白資料覆寫舊資料。 */
var storageProtect=false;   /* 舊資料讀不出來時，保護它不被空白種子覆寫 */
var storageWritable=null;   /* localStorage 是否真的寫得進去 */
var localSaveError="";      /* 最近一次本機儲存失敗原因（顯示在狀態列與橫幅） */
var userEditedSinceLoad=false;
var state=loadState();
/* 一載入存檔就套用主題，第一次繪製前顏色就對了；
   系統切換深/淺色時，若模式是「跟隨系統」立刻跟著換。 */
applyAppTheme();
try{
  var darkMq=window.matchMedia("(prefers-color-scheme: dark)");
  if(darkMq.addEventListener)darkMq.addEventListener("change",function(){applyAppTheme()});
  else if(darkMq.addListener)darkMq.addListener(function(){applyAppTheme()});
}catch(e){}
function parseStoredState(raw){
  /* 整段保護：存檔形狀再怪也不能在載入時丟例外，
     否則 state 沒建立、後面每個按鈕都點不動。失敗回 null，
     走 loadState 的保護路徑（保留原資料、畫面先用種子開始）。 */
  try{return parseStoredStateInner(raw)}catch(e){return null}
}
function parseStoredStateInner(raw){
  var s;
  try{s=JSON.parse(raw)}catch(e){return null}
  if(!s||!Array.isArray(s.ledgers))return null;
  s.ledgers=s.ledgers.filter(function(x){return x&&typeof x==="object"&&x.id});
  if(!s.ledgers.length)return null;
  var base=seedState();
  s.settings=Object.assign({},base.settings,
    (s.settings&&typeof s.settings==="object"&&!Array.isArray(s.settings))?s.settings:{});
  s.rates=Object.assign({},base.rates,
    (s.rates&&typeof s.rates==="object")?s.rates:{});
  ["accounts","categories","transactions","budgets","recurring","investments","loans","loanPlans","travel"].forEach(function(k){
    s[k]=Array.isArray(s[k])?s[k].filter(function(x){return x&&typeof x==="object"}):[];
  });
  if(!s.stockPrices||typeof s.stockPrices!=="object"||Array.isArray(s.stockPrices))s.stockPrices={};
  s.settings.investmentFees=normalizeFeeConfig(s.settings.investmentFees);
  if(!Array.isArray(s.settings.settlementHolidays))s.settings.settlementHolidays=[];
  normalizeAppThemeSettings(s.settings);
  if(!s.settings.clientId&&DEFAULT_GOOGLE_CLIENT_ID)s.settings.clientId=DEFAULT_GOOGLE_CLIENT_ID;
  /* 修復步驟各自保護：任何一步出錯都不能讓整份資料被丟掉 */
  try{normalizeTravelModeSettings(s)}catch(e){}
  try{normalizeTxSplits(s)}catch(e){}
  try{normalizeTxAdvances(s)}catch(e){}
  try{normalizeTravelEntries(s)}catch(e){}
  try{migrateCategories(s)}catch(e){}
  try{migrateAccountLedgers(s)}catch(e){}
  try{ensureGame(s)}catch(e){try{s.game=freshGame(s.transactions.length)}catch(e2){}}
  return s;
}
function loadState(){
  var raw=null;
  try{raw=localStorage.getItem(LS_KEY);storageWritable=true}
  catch(e){storageWritable=false}
  if(raw){
    var s=parseStoredState(raw);
    if(s)return s;
    /* 舊資料還在但讀不出來：保留原封不動（另存一份備份鍵），
       畫面先用空白開始，但絕不覆寫；IndexedDB 有好副本會自動還原。 */
    storageProtect=true;
    try{
      if(!localStorage.getItem(LS_KEY+"-corrupt-backup"))
        localStorage.setItem(LS_KEY+"-corrupt-backup",raw);
    }catch(e){}
  }
  return seedState();
}
/* ---- IndexedDB 備份鏡像 ---- */
var idbPromise=null,idbSaveTimer=null,idbPendingJson=null;
function openIDB(){
  if(idbPromise)return idbPromise;
  idbPromise=new Promise(function(resolve){
    try{
      if(!window.indexedDB)return resolve(null);
      var req=indexedDB.open("fish-money-book-db",1);
      req.onupgradeneeded=function(){req.result.createObjectStore("kv")};
      req.onsuccess=function(){resolve(req.result)};
      req.onerror=function(){resolve(null)};
      req.onblocked=function(){resolve(null)};
    }catch(e){resolve(null)}
  });
  return idbPromise;
}
function flushIDB(){
  var json=idbPendingJson;
  if(!json)return;
  idbPendingJson=null;
  openIDB().then(function(db){
    if(!db)return;
    try{db.transaction("kv","readwrite").objectStore("kv").put(json,"state")}catch(e){}
  });
}
function mirrorToIDB(json,immediate){
  idbPendingJson=json;
  clearTimeout(idbSaveTimer);
  if(immediate)flushIDB();
  else idbSaveTimer=setTimeout(flushIDB,150);
}
function readIDB(){
  return openIDB().then(function(db){
    if(!db)return null;
    return new Promise(function(resolve){
      try{
        var rq=db.transaction("kv","readonly").objectStore("kv").get("state");
        rq.onsuccess=function(){resolve(rq.result||null)};
        rq.onerror=function(){resolve(null)};
      }catch(e){resolve(null)}
    });
  });
}
/* 開啟時檢查備份鏡像：比目前這份新（或目前是空白種子）就還原。
   使用者已經開始操作就不打擾，避免蓋掉剛輸入的內容。 */
function restoreFromIDB(){
  readIDB().then(function(json){
    if(!json||userEditedSinceLoad)return;
    var s=parseStoredState(json);
    if(!s)return;
    if((s.updatedAt||0)>(state.updatedAt||0)){
      state=s;storageProtect=false;applyAppTheme();
      var made=0;
      try{made=generateAutoEntries().total}catch(e){}
      if(made>0){state.settings.dirty=true;state.updatedAt=Date.now()}
      applyAutoStockPrices();
      saveLocal();render();
      toast("已從本機備份還原你的資料 🐾");
    }else if(!storageProtect&&(state.updatedAt||0)>0){
      mirrorToIDB(JSON.stringify(state));
    }
  }).catch(function(){});
}
function isEmbedded(){
  try{return window.self!==window.top}catch(e){return true}
}
function updateStorageBanner(){
  var el=document.getElementById("storageBanner");
  if(!el)return;
  var msg="",msgIcon="alert";
  if(localSaveError)msg=localSaveError;
  else if(storageWritable===false)
    msg="這個環境不允許保存資料，重新整理後就會消失。請改用 GitHub Pages 網址開啟，或先匯出 JSON 備份。";
  else if(storageProtect)
    msg="本機舊資料讀取失敗，已保留原始資料不覆寫。若畫面是空白的，請連接 Google Drive 或匯入 JSON 備份還原。";
  else if(isEmbedded()&&!accessToken){
    msgIcon="info";
    msg="你正在預覽／內嵌環境使用，這裡的本機資料重新整理後可能消失。正式記帳請用 GitHub Pages 網址開啟，並連接 Google Drive 自動備份。";
  }
  el.hidden=!msg;
  el.innerHTML=msg?icon(msgIcon,msgIcon==="alert"?"ic-alert":"ic-info")+" "+esc(msg)+
    ' <button data-action="goto" data-view="sync">前往雲端同步</button>':"";
}
function saveLocal(){
  if(storageProtect)return false; /* 不拿空白資料覆寫讀不出來的舊資料 */
  var json;
  try{json=JSON.stringify(state)}
  catch(e){localSaveError="資料序列化失敗，請先匯出 JSON 備份。";updateStorageBanner();return false}
  var ok=false,quota=false;
  try{
    localStorage.setItem(LS_KEY,json);
    ok=localStorage.getItem(LS_KEY)===json; /* 寫完讀回驗證，真的存進去才算數 */
    storageWritable=true;
  }catch(e){
    try{localStorage.getItem(LS_KEY);quota=true}catch(e2){storageWritable=false}
  }
  if(ok){
    if(localSaveError){localSaveError="";updateStorageBanner()}
  }else{
    var msg=quota
      ?"資料太大，本機快取存不下，已改存備份資料庫。建議連接 Google Drive 或匯出 JSON，雙重保險。"
      :"這個環境不允許保存資料，重新整理後就會消失。請改用 GitHub Pages 網址開啟，或先匯出 JSON 備份。";
    if(localSaveError!==msg){
      localSaveError=msg;
      /* 延後提示，避免被操作成功的 toast 蓋掉而沒看到 */
      setTimeout(function(){if(localSaveError===msg)toast(msg)},700);
    }
    updateStorageBanner();
  }
  mirrorToIDB(json,!ok);
  if(typeof updateSyncPill==="function")updateSyncPill();
  return ok;
}
function commit(opts){
  storageProtect=false;userEditedSinceLoad=true;
  state.updatedAt=Date.now();
  state.settings.dirty=true;
  saveLocal();
  updateSyncPill();
  scheduleSync();
  if(!opts||opts.render!==false)render(opts);
}
function activeLedger(){
  var l=state.ledgers.filter(function(x){return x.id===state.settings.activeLedgerId})[0];
  return l||state.ledgers[0];
}
function ledgerById(id){return state.ledgers.filter(function(x){return x.id===id})[0]||activeLedger()}
/* ---- 旅遊模式 ----
   設定裡選一個「主要帳戶（旅遊帳戶）」並開啟：不切換目前帳本，
   之後按右下角＋（或側欄記一筆）預設帳戶就是該旅遊帳戶，
   幣別跟隨帳戶。帳本仍由畫面上方自行切換；若主要帳戶屬於
   別的帳本，記一筆會開在該帳戶所屬帳本，但畫面上方帳本不動。
   結束旅遊只關閉這個預設，＋恢復原本的預設帳戶。
   欄位存在 settings，跟著存檔／雲端同步走，舊存檔沒有也沒關係。 */
function isTravelModeAccount(a){
  return !!(a&&a.type==="travel"&&!a.archived);
}
function normalizeTravelModeSettings(s){
  var st=s.settings;
  st.travelMode=!!st.travelMode;
  var picked=(s.accounts||[]).filter(function(a){
    return a.id===st.travelAccountId&&isTravelModeAccount(a)})[0];
  if(!picked){
    /* 舊版選的是旅遊帳本：換成該帳本第一個旅遊帳戶，模式狀態保留 */
    var legacy=(s.accounts||[]).filter(function(a){
      return a.ledgerId===st.travelLedgerId&&isTravelModeAccount(a)})[0];
    st.travelAccountId=legacy?legacy.id:"";
    if(!legacy)st.travelMode=false;
  }
  delete st.travelLedgerId;
  delete st.travelPrevLedgerId;
}
function travelModeAccounts(){
  var curId=activeLedger().id;
  return state.accounts.filter(isTravelModeAccount).slice().sort(function(a,b){
    var ac=a.ledgerId===curId?0:1,bc=b.ledgerId===curId?0:1;
    return ac-bc;
  });
}
function travelModeAccount(){
  var id=state.settings.travelAccountId;
  return state.accounts.filter(function(a){
    return a.id===id&&isTravelModeAccount(a)})[0]||null;
}
function travelModeOn(){return !!(state.settings.travelMode&&travelModeAccount())}
/* 設定頁下拉預選：選過的主要帳戶 → 目前帳本的旅遊帳戶 → 第一個旅遊帳戶 */
function travelModeDefaultAccountId(){
  var picked=travelModeAccount();
  if(picked)return picked.id;
  var list=travelModeAccounts();
  return list.length?list[0].id:"";
}
function enableTravelMode(accountId){
  var target=state.accounts.filter(function(a){
    return a.id===accountId&&isTravelModeAccount(a)})[0];
  if(!target)return null;
  state.settings.travelAccountId=target.id;
  state.settings.travelMode=true;
  return target;
}
/* 開啟中改選主要帳戶：只換＋的預設帳戶，不切換目前帳本 */
function setTravelModeAccount(accountId){
  var target=state.accounts.filter(function(a){
    return a.id===accountId&&isTravelModeAccount(a)})[0];
  if(!target)return null;
  state.settings.travelAccountId=target.id;
  return target;
}
function disableTravelMode(){
  var acc=travelModeAccount();
  state.settings.travelMode=false;
  return acc;
}
/* 主要帳戶被刪／封存／改成其他類型時清掉選擇並關閉模式 */
function clearTravelModeIfAccountGone(){
  if(state.settings.travelAccountId&&!travelModeAccount()){
    state.settings.travelAccountId="";
    state.settings.travelMode=false;
    return true;
  }
  return false;
}
function accountById(id){return state.accounts.filter(function(x){return x.id===id})[0]}
/* 某帳本自己的帳戶（切換帳本只看得到這些） */
function ledgerAccounts(ledgerId){
  return state.accounts.filter(function(a){return a.ledgerId===ledgerId});
}
function categoryById(id){return state.categories.filter(function(x){return x.id===id})[0]}
/* ---- 大類別 / 小類別 helpers ---- */
function parentCategories(type){
  return state.categories.filter(function(c){return !c.parentId&&(!type||c.type===type)});
}
function childCategories(parentId){
  return state.categories.filter(function(c){return c.parentId===parentId});
}
function categoryParent(cat){
  return (cat&&cat.parentId)?categoryById(cat.parentId):null;
}
function topCategoryOf(catId){
  var c=categoryById(catId);
  if(!c)return null;
  return categoryParent(c)||c;
}
function categoryPathLabel(cat){
  if(!cat)return "未分類";
  var p=categoryParent(cat);
  return p?(p.name+" › "+cat.name):cat.name;
}
/* 預算範圍判斷：大類別涵蓋它全部的小類別 */
function categoryInScope(catId,scopeId){
  if(!scopeId)return true;
  if(catId===scopeId)return true;
  var c=categoryById(catId);
  return !!(c&&c.parentId===scopeId);
}
/* 記帳可選的分類：小類別，加上還沒有小類別的大類別本身 */
function pickableCategories(type,includeId){
  var out=[];
  parentCategories(type).forEach(function(p){
    var kids=childCategories(p.id).filter(function(c){return !c.archived||c.id===includeId});
    if(kids.length)out=out.concat(kids);
    else if(!p.archived||p.id===includeId)out.push(p);
    else if(includeId===p.id)out.push(p);
  });
  if(includeId&&!out.some(function(c){return c.id===includeId})){
    var cur=categoryById(includeId);
    if(cur&&cur.type===type)out.push(cur);
  }
  return out;
}
/* 舊版單層分類 → 兩層：先依天天記帳匯入留下的大類別名稱歸類，
   再依預設對照表把舊預設分類（餐飲、交通…）掛到對應大類別下。
   沒有大類別的分類一律放到「未分類」底下，不會自己變成大類別；
   舊版已經誤建成大類別的，載入時也會搬回未分類（明確建立的
   大類別有 explicitParent 標記、有小類別的、預設大類別不受影響）。
   回傳是否有改動，讓載入時可以把修復結果存回本機。 */
function migrateCategories(s){
  if(!s||!Array.isArray(s.categories))return false;
  var changed=false;
  var byId={};
  s.categories.forEach(function(c){byId[c.id]=c});
  s.categories.forEach(function(c){
    if(c.parentId&&(!byId[c.parentId]||byId[c.parentId]===c)){c.parentId=null;changed=true}
    if(c.parentId===undefined){c.parentId=null;changed=true}
  });
  s.categories.forEach(function(c){
    var p=c.parentId?byId[c.parentId]:null,guard=0;
    while(p&&p.parentId&&byId[p.parentId]&&guard++<10)p=byId[p.parentId];
    if(p&&p!==c){
      if(c.parentId!==p.id||c.type!==p.type)changed=true;
      c.parentId=p.id;c.type=p.type;
    }
    else if(p===c){c.parentId=null;changed=true}
  });
  var hasKids=function(cat){
    return s.categories.some(function(c){return c.parentId===cat.id});
  };
  var findOrCreateParent=function(name,type,icon){
    var p=s.categories.filter(function(c){
      return c.type===type&&c.name===name&&!c.parentId})[0];
    if(!p){
      p={id:uid("cat"),name:name,icon:icon||guessCategoryIcon(name,type),type:type,
        color:PALETTE[s.categories.length%PALETTE.length],archived:false,
        parentId:null,explicitParent:true};
      s.categories.push(p);byId[p.id]=p;changed=true;
    }else if(!p.explicitParent){p.explicitParent=true;changed=true}
    return p;
  };
  if(!s.categories.some(function(c){return c.parentId})){
    /* 還是單層結構：先依紀錄留下的大類別名稱與預設對照表歸類 */
    /* 1) 天天記帳匯入的紀錄帶有 parentCategory（例如「必要」） */
    var votes={};
    (s.transactions||[]).forEach(function(t){
      if(!t.categoryId||!t.parentCategory)return;
      var name=String(t.parentCategory).trim();
      if(!name||name===UNGROUPED_CATEGORY_NAME)return;
      votes[t.categoryId]=votes[t.categoryId]||{};
      votes[t.categoryId][name]=(votes[t.categoryId][name]||0)+1;
    });
    Object.keys(votes).forEach(function(catId){
      var cat=byId[catId];
      if(!cat||cat.parentId||hasKids(cat))return;
      var best=Object.keys(votes[catId]).sort(function(a,b){
        return votes[catId][b]-votes[catId][a]})[0];
      if(!best||best===cat.name)return;
      cat.parentId=findOrCreateParent(best,cat.type).id;changed=true;
    });
    /* 2) 舊預設分類掛到對應大類別，並補上該大類別的預設小類別 */
    DEFAULT_CATEGORIES.forEach(function(g){
      g.subs.forEach(function(sub){
        var cat=s.categories.filter(function(c){
          return c.type===g.type&&c.name===sub[0]&&!c.parentId&&!hasKids(c)})[0];
        if(!cat)return;
        if(g.name===cat.name)return; /* 本身就是大類別（例如其他收入） */
        var parent=findOrCreateParent(g.name,g.type,g.icon);
        if(parent===cat)return;
        cat.parentId=parent.id;changed=true;
      });
      var parent=s.categories.filter(function(c){
        return c.type===g.type&&c.name===g.name&&!c.parentId})[0];
      if(parent&&hasKids(parent)){
        g.subs.forEach(function(sub){
          var exists=s.categories.some(function(c){
            return c.type===g.type&&c.name===sub[0]});
          if(!exists){
            s.categories.push({id:uid("cat"),name:sub[0],icon:sub[1],type:g.type,
              color:PALETTE[s.categories.length%PALETTE.length],archived:false,parentId:parent.id});
            changed=true;
          }
        });
      }
    });
  }
  /* 3) 沒有大類別、卻被當成大類別的分類，搬到「未分類」底下。
        有小類別的、預設大類別、未分類本身先標記為明確的大類別。 */
  s.categories.forEach(function(c){
    if(c.parentId||c.explicitParent)return;
    if(c.name===UNGROUPED_CATEGORY_NAME||hasKids(c)||
       DEFAULT_CATEGORIES.some(function(g){return g.type===c.type&&g.name===c.name})){
      c.explicitParent=true;changed=true;
    }
  });
  /* 紀錄裡有留原本大類別名稱的，搬回那個大類別；真的沒有的才進未分類 */
  var parentVotes={};
  (s.transactions||[]).forEach(function(t){
    if(!t.categoryId||!t.parentCategory)return;
    var name=String(t.parentCategory).trim();
    if(!name)return;
    parentVotes[t.categoryId]=parentVotes[t.categoryId]||{};
    parentVotes[t.categoryId][name]=(parentVotes[t.categoryId][name]||0)+1;
  });
  s.categories.filter(function(c){return !c.parentId&&!c.explicitParent})
    .forEach(function(c){
      var voted=parentVotes[c.id]
        ?Object.keys(parentVotes[c.id]).sort(function(a,b){
            return parentVotes[c.id][b]-parentVotes[c.id][a]})[0]:"";
      var targetName=(voted&&voted!==c.name)?voted:UNGROUPED_CATEGORY_NAME;
      var parent=findOrCreateParent(targetName,c.type,
        targetName===UNGROUPED_CATEGORY_NAME?"🧺":null);
      if(parent===c)return;
      if(parent.archived){parent.archived=false;changed=true}
      var dup=s.categories.filter(function(x){
        return x.id!==c.id&&x.type===c.type&&x.name===c.name&&x.parentId===parent.id})[0];
      if(dup){
        /* 目標大類別底下已有同名小類別：紀錄改指過去，誤建的大類別移除 */
        (s.transactions||[]).forEach(function(t){
          if(t.categoryId===c.id)t.categoryId=dup.id;
          (Array.isArray(t.splits)?t.splits:[]).forEach(function(r){
            if(r.categoryId===c.id)r.categoryId=dup.id});
        });
        (s.budgets||[]).forEach(function(b){if(b.categoryId===c.id)b.categoryId=dup.id});
        (s.recurring||[]).forEach(function(r){if(r.categoryId===c.id)r.categoryId=dup.id});
        var seenBud={},keptBud=[];
        (s.budgets||[]).forEach(function(b){
          var k=b.ledgerId+"|"+(b.categoryId||"");
          if(seenBud[k])return;
          seenBud[k]=true;keptBud.push(b);
        });
        s.budgets=keptBud;
        s.categories=s.categories.filter(function(x){return x.id!==c.id});
        delete byId[c.id];
      }else{
        c.parentId=parent.id;c.explicitParent=false;
      }
      changed=true;
    });
  if(s.version!==3){s.version=3;changed=true}
  return changed;
}
function rateToTWD(code){var r=state.rates[code];return (r&&r>0)?r:curInfo(code).rate}
function convert(amount,from,to){
  if(from===to)return +amount||0;
  return (+amount||0)*rateToTWD(from)/rateToTWD(to);
}
function ledgerTx(ledgerId){
  return state.transactions.filter(function(t){return t.ledgerId===ledgerId});
}
/* ---- 拆帳（多類別＋多帳戶）----
   一筆支出／收入可以帶 splits 陣列，每列 {id,categoryId,accountId,
   amount,baseAmount,accountAmount,note}：amount 是整筆幣別的拆分金額，
   baseAmount 是換算帳本基準幣別、accountAmount 是該列帳戶幣別的金額。
   整筆的 amount／baseAmount 是總額，categoryId／accountId 留第一列
   （舊版程式與匯出看不懂 splits 時至少看得到第一列）。
   圖表／預算依每列 categoryId＋baseAmount 算，帳戶餘額依每列
   accountId＋accountAmount 算；轉帳不拆。舊存檔沒有 splits，
   txSplitRows 會把整筆當成一列，行為跟以前完全一樣。 */
function txSplits(t){
  if(!t||t.type==="transfer"||!Array.isArray(t.splits))return [];
  return t.splits.filter(function(s){
    return s&&typeof s==="object"&&isFinite(+s.amount);
  });
}
function isSplitTx(t){return txSplits(t).length>=2}
function txSplitRows(t){
  var rows=txSplits(t);
  if(rows.length)return rows;
  return [{categoryId:t.categoryId||null,accountId:t.accountId||null,
    amount:+t.amount||0,baseAmount:t.baseAmount,
    accountAmount:t.accountAmount,note:t.note||""}];
}
function txRowBaseAmount(t,row){
  if(row.baseAmount!=null&&isFinite(+row.baseAmount))return +row.baseAmount;
  return convert(row.amount,t.currency,ledgerById(t.ledgerId).baseCurrency);
}
function txRowAccountAmount(t,row,acc){
  if(row.accountAmount!=null&&isFinite(+row.accountAmount))return +row.accountAmount;
  return convert(row.amount,t.currency,acc?acc.currency:t.currency);
}
function txBaseTotal(t){
  if(isSplitTx(t)){
    var sum=0;
    txSplits(t).forEach(function(r){sum+=txRowBaseAmount(t,r)});
    return round2(sum);
  }
  return t.baseAmount!=null?t.baseAmount
    :convert(t.amount,t.currency,ledgerById(t.ledgerId).baseCurrency);
}
function txUsesAccount(t,accountId){
  if(t.accountId===accountId||t.toAccountId===accountId)return true;
  return txSplits(t).some(function(r){return r.accountId===accountId});
}
function txUsesCategory(t,categoryId){
  if(t.categoryId===categoryId)return true;
  return txSplits(t).some(function(r){return r.categoryId===categoryId});
}
/* 這筆紀錄對某帳戶造成的增減（帳戶幣別）；拆帳依各列帳戶分別扣／入 */
function txAccountDelta(t,acc){
  var d=0;
  if(t.type==="transfer"){
    if(t.accountId===acc.id)d-=(t.accountAmount!=null?t.accountAmount:t.amount);
    if(t.toAccountId===acc.id)d+=(t.toAmount!=null?t.toAmount:convert(t.amount,t.currency,acc.currency));
  }else if(t.type==="expense"||t.type==="income"){
    var sign=t.type==="expense"?-1:1;
    txSplitRows(t).forEach(function(r){
      if(r.accountId===acc.id)d+=sign*txRowAccountAmount(t,r,acc);
    });
  }
  return round2(d);
}
function accountTxBalance(acc){
  var bal=+acc.opening||0;
  state.transactions.forEach(function(t){bal+=txAccountDelta(t,acc)});
  return round2(bal);
}
/* 載入存檔時整理 splits：形狀壞掉的列丟掉、只剩一列就併回整筆、
   總額與第一列同步回整筆欄位。舊存檔沒有 splits 不受影響。 */
function normalizeTxSplits(s){
  (s.transactions||[]).forEach(function(t){
    if(!t||!Array.isArray(t.splits))return;
    if(t.type==="transfer"){delete t.splits;return}
    var rows=t.splits.filter(function(r){
      return r&&typeof r==="object"&&isFinite(+r.amount)&&+r.amount>=0;
    }).map(function(r){
      return {id:r.id||uid("split"),categoryId:r.categoryId||null,
        accountId:r.accountId||null,amount:round2(+r.amount),
        baseAmount:(r.baseAmount!=null&&isFinite(+r.baseAmount))?round2(+r.baseAmount):null,
        accountAmount:(r.accountAmount!=null&&isFinite(+r.accountAmount))?round2(+r.accountAmount):null,
        note:String(r.note||"")};
    });
    if(rows.length>=2){
      t.splits=rows;
      t.categoryId=rows[0].categoryId;
      t.accountId=rows[0].accountId;
      t.amount=round2(rows.reduce(function(sum,r){return sum+r.amount},0));
      if(rows.every(function(r){return r.baseAmount!=null}))
        t.baseAmount=round2(rows.reduce(function(sum,r){return sum+r.baseAmount},0));
      if(rows[0].accountAmount!=null)t.accountAmount=rows[0].accountAmount;
    }else{
      if(rows.length===1){
        t.categoryId=rows[0].categoryId;
        t.accountId=rows[0].accountId;
        t.amount=rows[0].amount;
        if(rows[0].baseAmount!=null)t.baseAmount=rows[0].baseAmount;
        if(rows[0].accountAmount!=null)t.accountAmount=rows[0].accountAmount;
      }
      delete t.splits;
    }
  });
}
/* ---- 代墊／借款（多筆）----
   一筆支出可以帶 advances 陣列，每列 {id,person,amount,currency,
   loanEntryId,settledAmount}：person 是代墊對象、amount 是整筆幣別的
   代墊金額、loanEntryId 指向信用帳戶裡該人的應收紀錄；刷卡結算後
   settledAmount 另記該列實際扣款幣別的金額。自己部分＝總額－各列加總，
   只算自己部分支出，各列各自進信用應收、不算支出，付款帳戶則透過
   每列的信用同步轉帳把錢扣掉，餘額對得上。
   舊版單筆代墊只有 advanceInfo／advanceLoanEntryId（一般交易）或
   advancePerson／advanceForeign／loanEntryId（刷卡待結算）：讀取時
   自動轉成一列 advances，摘要欄位也繼續同步，舊存檔完全相容。 */
function cleanAdvanceRows(rows,currency){
  if(!Array.isArray(rows))return [];
  return rows.filter(function(r){
    return r&&typeof r==="object"&&String(r.person||"").trim()&&
      isFinite(+r.amount)&&+r.amount>0;
  }).map(function(r){
    return {id:r.id||uid("advance"),person:String(r.person).trim(),
      amount:round2(+r.amount),currency:r.currency||currency||"TWD",
      loanEntryId:r.loanEntryId||null,
      settledAmount:(r.settledAmount!=null&&isFinite(+r.settledAmount))
        ?round2(+r.settledAmount):null};
  });
}
function advanceRowsTotal(rows){
  return round2((rows||[]).reduce(function(s,r){return s+(+r.amount||0)},0));
}
function advanceRowsLabel(rows,currency){
  rows=rows||[];
  if(!rows.length)return "";
  if(rows.length===1)
    return rows[0].person+" "+fmtMoney(rows[0].amount,currency||rows[0].currency);
  return rows.length+" 人 "+
    fmtMoney(advanceRowsTotal(rows),currency||rows[0].currency);
}
function advanceRowsDetailLabel(rows,currency){
  return (rows||[]).map(function(r){
    return r.person+" "+fmtMoney(r.amount,currency||r.currency);
  }).join("、");
}
function txAdvances(t){
  if(!t)return [];
  if(Array.isArray(t.advances))return cleanAdvanceRows(t.advances,t.currency);
  if(t.advanceInfo&&+t.advanceInfo.amount>0)
    return cleanAdvanceRows([{person:t.advanceInfo.person,
      amount:t.advanceInfo.amount,
      currency:t.advanceInfo.currency||t.currency,
      loanEntryId:t.advanceLoanEntryId||null}],t.currency);
  return [];
}
function travelAdvances(e){
  if(!e)return [];
  if(Array.isArray(e.advances))return cleanAdvanceRows(e.advances,e.currency);
  if(+e.advanceForeign>0)
    return cleanAdvanceRows([{person:e.advancePerson,
      amount:e.advanceForeign,currency:e.currency,
      loanEntryId:e.loanEntryId||null}],e.currency);
  return [];
}
/* 載入存檔時整理一般交易的代墊列：舊單筆轉成 advances，
   並把 advanceInfo／advanceLoanEntryId 摘要同步回第一列／合計，
   讓只認得舊欄位的地方（匯出、舊版程式）也看得懂。 */
function normalizeTxAdvances(s){
  (s.transactions||[]).forEach(function(t){
    if(!t||t.type!=="expense"){
      if(t){delete t.advances;delete t.advanceInfo;delete t.advanceLoanEntryId}
      return;
    }
    var rows=txAdvances(t);
    if(!rows.length){
      delete t.advances;delete t.advanceInfo;delete t.advanceLoanEntryId;
      return;
    }
    t.advances=rows;
    t.advanceLoanEntryId=rows[0].loanEntryId||null;
    t.advanceInfo={person:rows.length===1?rows[0].person
        :rows.map(function(r){return r.person}).join("、"),
      amount:advanceRowsTotal(rows),currency:t.currency,
      total:round2((+t.amount||0)+advanceRowsTotal(rows))};
  });
}
/* ---- 旅遊紀錄（state.travel）載入整理 ----
   兩種紀錄：card 刷卡待結算、refund 退稅待入帳。
   待結算／待退稅還沒有產生一般交易，所以不進圖表、預算與帳戶餘額；
   結算／入帳時才生成交易（邏輯在 02-loans.js 旅遊 helpers）。
   舊存檔沒有 travel 欄位不受影響；形狀壞掉的列丟掉，不讓整份存檔出事。 */
function normalizeTravelEntries(s){
  if(!Array.isArray(s.travel)){s.travel=[];return}
  s.travel=s.travel.filter(function(e){
    return e&&typeof e==="object"&&e.id&&(e.kind==="card"||e.kind==="refund");
  }).map(function(e){
    e.status=(e.kind==="card"
      ?(e.status==="settled"?"settled":"pending")
      :(e.status==="received"?"received":"pending"));
    e.foreignAmount=round2(+e.foreignAmount||0);
    /* 代墊多列：舊單筆（advancePerson／advanceForeign）轉成 advances；
       各列加總超過刷卡總額時由最後一列往前削到剛好，不讓自己部分變負數。
       摘要欄位 advanceForeign／advancePerson／loanEntryId 繼續同步。 */
    var rows=e.kind==="card"?travelAdvances(e):[];
    var remain=e.foreignAmount;
    rows=rows.map(function(r){
      r.amount=round2(Math.min(r.amount,Math.max(0,remain)));
      remain=round2(remain-r.amount);
      return r;
    }).filter(function(r){return r.amount>0});
    e.advances=rows;
    e.advanceForeign=advanceRowsTotal(rows);
    e.advancePerson=rows.length===1?rows[0].person
      :rows.map(function(r){return r.person}).join("、");
    e.loanEntryId=rows.length?(rows[0].loanEntryId||null):null;
    e.note=String(e.note||"");
    if(!Array.isArray(e.tags))e.tags=[];
    return e;
  });
}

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
   投資📈 理財🐷 借貸🧾 其他🧺），不再讓每個帳戶自訂圖示，避免類型改了圖示沒跟上。
   借貸帳戶一個就夠：裡面依對象分人，欠誰、借誰一眼看得出來（見下方借貸 helpers）。 */
var ACCOUNT_TYPES={cash:"現金",bank:"銀行",credit:"信用卡",ewallet:"電子錢包",investment:"投資",finance:"理財",loan:"借貸",other:"其他"};
var ACCOUNT_TYPE_ORDER=["cash","bank","credit","ewallet","investment","finance","loan","other"];
var ACCOUNT_TYPE_ICONS={cash:"💵",bank:"🏦",credit:"💳",ewallet:"👛",investment:"📈",finance:"🐷",loan:"🧾",other:"🧺"};
function accountTypeKey(a){return a&&ACCOUNT_TYPES[a.type]?a.type:"other"}
function accountIcon(a){return ACCOUNT_TYPE_ICONS[accountTypeKey(a)]}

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
           "t0_chair_0":1,"t0_plant_0":1,"t0_lamp_0":1,"t0_cattree_0":1},
    placed:{
      main:[
        {uid:"st_rug",id:"t0_rug_0",x:3,y:3,flip:false},
        {uid:"st_bed",id:"t0_bed_0",x:0,y:0,flip:false},
        {uid:"st_table",id:"t0_table_0",x:3,y:4,flip:false},
        {uid:"st_chair",id:"t0_chair_0",x:5,y:4,flip:false},
        {uid:"st_plant",id:"t0_plant_0",x:7,y:0,flip:false},
        {uid:"st_lamp",id:"t0_lamp_0",x:2,y:0,flip:false},
        {uid:"st_cat",id:"t0_cattree_0",x:6,y:1,flip:false}
      ],
      attic:[],garden:[]
    },
    surfaces:{
      main:{wall:"t0_wallpaper_0",floor:"t0_floor_0"},
      attic:{wall:"t0_wallpaper_0",floor:"t0_floor_0"},
      garden:{wall:null,floor:null}
    },
    roomsUnlocked:["main"],
    tasksDate:"",tasksClaimed:[],
    rewardDate:"",rewardCount:0,
    lastPetDate:"",lastPlaceDate:"",
    wishClaimedMonth:"",savingsTierClaimed:0,themeBonus:{},gachaPity:0,
    care:{date:"",feed:0,water:0,play:0}
  };
}
/* freshGame() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function ensureGame(s){
  if(!s.game||typeof s.game!=="object"){
    s.game=freshGame((s.transactions||[]).length);
    return s.game;
  }
  var d=freshGame(0),g=s.game;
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
  if(!g.care||typeof g.care!=="object")g.care={date:"",feed:0,water:0,play:0};
  if(typeof g.gachaPity!=="number"||g.gachaPity<0)g.gachaPity=0;
  if(!Array.isArray(g.roomsUnlocked)||!g.roomsUnlocked.length)g.roomsUnlocked=["main"];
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
      {id:uid("acc"),ledgerId:ledgerId,name:"借貸",type:"loan",currency:"TWD",opening:0,icon:"🧾",color:"#e8930c",archived:false,includeInAssets:true}
    ],
    categories:cats,transactions:[],budgets:[],recurring:[],rates:rates,game:freshGame(0),
    investments:[],loans:[],loanPlans:[],stockPrices:{},
    settings:{
      activeLedgerId:ledgerId,syncMode:"auto",intervalMin:5,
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
    bump(t.accountId,t.ledgerId);bump(t.toAccountId,t.ledgerId)});
  (s.recurring||[]).forEach(function(r){
    bump(r.accountId,r.ledgerId);bump(r.toAccountId,r.ledgerId)});
  (s.investments||[]).forEach(function(t){
    bump(t.accountId,t.ledgerId);bump(t.settlementAccountId,t.ledgerId)});
  var changed=false;
  s.accounts.forEach(function(a){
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
function parseStoredState(raw){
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
  ["accounts","categories","transactions","budgets","recurring","investments","loans","loanPlans"].forEach(function(k){
    s[k]=Array.isArray(s[k])?s[k].filter(function(x){return x&&typeof x==="object"}):[];
  });
  if(!s.stockPrices||typeof s.stockPrices!=="object"||Array.isArray(s.stockPrices))s.stockPrices={};
  s.settings.investmentFees=normalizeFeeConfig(s.settings.investmentFees);
  if(!Array.isArray(s.settings.settlementHolidays))s.settings.settlementHolidays=[];
  if(!s.settings.clientId&&DEFAULT_GOOGLE_CLIENT_ID)s.settings.clientId=DEFAULT_GOOGLE_CLIENT_ID;
  /* 修復步驟各自保護：任何一步出錯都不能讓整份資料被丟掉 */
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
      state=s;storageProtect=false;
      var made=0;
      try{made=generateRecurring()}catch(e){}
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
  var msg="";
  if(localSaveError)msg="⚠️ "+localSaveError;
  else if(storageWritable===false)
    msg="⚠️ 這個環境不允許保存資料，重新整理後就會消失。請改用 GitHub Pages 網址開啟，或先匯出 JSON 備份。";
  else if(storageProtect)
    msg="⚠️ 本機舊資料讀取失敗，已保留原始資料不覆寫。若畫面是空白的，請連接 Google Drive 或匯入 JSON 備份還原。";
  else if(isEmbedded()&&!accessToken)
    msg="ℹ️ 你正在預覽／內嵌環境使用，這裡的本機資料重新整理後可能消失。正式記帳請用 GitHub Pages 網址開啟，並連接 Google Drive 自動備份。";
  el.hidden=!msg;
  el.innerHTML=msg?esc(msg)+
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
        (s.transactions||[]).forEach(function(t){if(t.categoryId===c.id)t.categoryId=dup.id});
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
function accountTxBalance(acc){
  var bal=+acc.opening||0;
  state.transactions.forEach(function(t){
    if(t.type==="expense"&&t.accountId===acc.id)bal-=(t.accountAmount!=null?t.accountAmount:convert(t.amount,t.currency,acc.currency));
    else if(t.type==="income"&&t.accountId===acc.id)bal+=(t.accountAmount!=null?t.accountAmount:convert(t.amount,t.currency,acc.currency));
    else if(t.type==="transfer"){
      if(t.accountId===acc.id)bal-=(t.accountAmount!=null?t.accountAmount:t.amount);
      if(t.toAccountId===acc.id)bal+=(t.toAmount!=null?t.toAmount:convert(t.amount,t.currency,acc.currency));
    }
  });
  return round2(bal);
}

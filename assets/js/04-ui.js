"use strict";
/* ============================================================
   assets/js/04-ui.js（4/11）— 月份期別、UI 狀態、導覽列、明細列（含左滑按鈕 HTML）。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---- 月份期別：月開始日（1–28）＋假日調整 ----
   期別以 ym（例如 2026-08）標示，實際範圍是該月開始日到下一個
   期別開始日前一天。開始日遇週六日可提前到前一個週五、或往後
   到下一個週一。預設每月 1 日不調整 = 一般曆月。 */
function dateSettings(){
  var st=(typeof state!=="undefined"&&state&&state.settings)||{};
  var d=parseInt(st.monthStartDay,10);if(!(d>=1&&d<=28))d=1;
  var w=parseInt(st.weekStartDay,10);if(!(w>=0&&w<=6))w=0;
  var adj=["none","early","late"].indexOf(st.monthStartAdjust)>=0?st.monthStartAdjust:"none";
  return {monthStartDay:d,weekStartDay:w,monthStartAdjust:adj};
}
function addDays(dateStr,n){var d=parseDate(dateStr);d.setDate(d.getDate()+n);return fmtDate(d)}
function periodStartDate(ym){
  var st=dateSettings(),p=ym.split("-");
  var d=new Date(+p[0],(+p[1])-1,st.monthStartDay),dow=d.getDay();
  if(st.monthStartAdjust==="early"&&(dow===0||dow===6))d.setDate(d.getDate()-(dow===0?2:1));
  else if(st.monthStartAdjust==="late"&&(dow===0||dow===6))d.setDate(d.getDate()+(dow===0?1:2));
  return fmtDate(d);
}
function periodRange(ym){
  var start=periodStartDate(ym),next=periodStartDate(addMonths(ym,1));
  return {start:start,end:addDays(next,-1),nextStart:next};
}
function periodLength(ym){
  var r=periodRange(ym);
  return Math.round((parseDate(r.end)-parseDate(r.start))/86400000)+1;
}
function isCalendarMonthPeriod(){
  var st=dateSettings();return st.monthStartDay===1&&st.monthStartAdjust==="none";
}
function periodKeyOfDate(dateStr){
  if(isCalendarMonthPeriod())return monthKey(dateStr);
  var ym=monthKey(dateStr);
  /* 假日調整可能把起始日推到上／下個月（例如 28 日往後推到下月 2 日），
     期別可能和曆月差兩個月，所以用迴圈找真正包含這天的期別 */
  while(dateStr<periodStartDate(ym))ym=addMonths(ym,-1);
  while(dateStr>=periodStartDate(addMonths(ym,1)))ym=addMonths(ym,1);
  return ym;
}
function currentPeriodKey(){return periodKeyOfDate(todayStr())}
function shortDate(dateStr){var p=dateStr.split("-");return (+p[1])+"/"+(+p[2])}
function periodRangeLabel(ym){var r=periodRange(ym);return shortDate(r.start)+"–"+shortDate(r.end)}
function periodLabel(ym){
  var p=ym.split("-"),base=(+p[0])+" 年 "+(+p[1])+" 月";
  return isCalendarMonthPeriod()?base:base+"（"+periodRangeLabel(ym)+"）";
}
function monthTotals(ledgerId,ym){
  var inc=0,exp=0,r=periodRange(ym);
  ledgerTx(ledgerId).forEach(function(t){
    if(t.date<r.start||t.date>r.end)return;
    if(t.type==="income")inc+=t.baseAmount;
    else if(t.type==="expense")exp+=t.baseAmount;
  });
  return {income:round2(inc),expense:round2(exp),balance:round2(inc-exp)};
}
function dayTotals(ledgerId,date){
  var inc=0,exp=0;
  ledgerTx(ledgerId).forEach(function(t){
    if(t.date!==date)return;
    if(t.type==="income")inc+=t.baseAmount;
    else if(t.type==="expense")exp+=t.baseAmount;
  });
  return {income:inc,expense:exp};
}

/* ---------------- 欄位說明「？」hint ----------------
   設定／編輯表單的說明與範例不佔版面：收進標題後面的「？」，
   點按以約 0.3 秒淡入顯示浮層，再點一次、點外面、捲動或 Esc 關閉。
   浮層 pointer-events:none，不會擋住欄位操作，點到它等於點外面。
   用法：hintBtn("說明文字","欄位名")，或 fieldHead("inputId","標題","說明")。 */
function hintBtn(text,label){
  if(!text)return "";
  return '<button type="button" class="hint-btn" data-hint="'+esc(text)+
    '" aria-label="說明'+(label?"："+esc(label):"")+'" aria-expanded="false">？</button>';
}
function fieldHead(forId,label,hint){
  return '<div class="field-head"><label'+(forId?' for="'+forId+'"':"")+">"+label+"</label>"+
    hintBtn(hint,label.replace(/<[^>]*>/g,""))+"</div>";
}
var hintPopEl=null,hintBtnEl=null;
function closeHint(){
  if(hintPopEl&&hintPopEl.parentNode)hintPopEl.parentNode.removeChild(hintPopEl);
  hintPopEl=null;
  if(hintBtnEl){
    hintBtnEl.classList.remove("on");
    hintBtnEl.setAttribute("aria-expanded","false");
    hintBtnEl.removeAttribute("aria-describedby");
    hintBtnEl=null;
  }
}
function openHint(btn){
  closeHint();
  var text=btn.getAttribute("data-hint");
  if(!text)return;
  var pop=document.createElement("div");
  pop.className="hint-pop";pop.id="hintPop";pop.setAttribute("role","tooltip");
  pop.textContent=text;
  document.body.appendChild(pop);
  hintPopEl=pop;hintBtnEl=btn;
  btn.classList.add("on");
  btn.setAttribute("aria-expanded","true");
  btn.setAttribute("aria-describedby","hintPop");
  /* 先量大小再定位：下方放得下就放下方，太靠底就翻到上方；
     左右夾在畫面內，箭頭對準「？」 */
  var r=btn.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  var below=r.bottom+h+14<=window.innerHeight||r.top<h+14;
  var left=Math.max(12,Math.min(r.left+r.width/2-w/2,window.innerWidth-w-12));
  pop.style.left=left+"px";
  pop.style.top=(below?r.bottom+9:r.top-h-9)+"px";
  pop.style.setProperty("--hint-arrow",
    Math.max(16,Math.min(r.left+r.width/2-left,w-16))+"px");
  pop.classList.add(below?"below":"above");
  void pop.offsetWidth; /* 強制 reflow，淡入動畫才會跑 */
  pop.classList.add("show");
}
document.addEventListener("click",function(ev){
  var btn=ev.target.closest?ev.target.closest(".hint-btn"):null;
  if(btn){
    ev.preventDefault();ev.stopPropagation();
    if(hintBtnEl===btn)closeHint();else openHint(btn);
  }else if(hintPopEl)closeHint();
});
document.addEventListener("scroll",function(){if(hintPopEl)closeHint()},true);
window.addEventListener("resize",function(){if(hintPopEl)closeHint()});
document.addEventListener("keydown",function(ev){
  if(ev.key==="Escape"&&hintPopEl){
    ev.preventDefault();ev.stopImmediatePropagation();closeHint();
  }
});

/* ---------------- UI state ---------------- */
var ui={
  view:"game",
  month:currentPeriodKey(),
  selectedDate:todayStr(),
  search:"",listType:"all",listMonth:"all",
  chartMonth:currentPeriodKey(),chartKind:"expense",chartMode:"month",chartYear:+currentPeriodKey().slice(0,4),
  chartLevel:"parent",chartDrills:{},
  gameTab:"room",gameRoom:"main",gameTheme:-1,gameCat:"all",gameSearch:"",
  gameShopPage:"menu",gameShopFilter:"theme",
  gameShopLimit:60,gameCatalogTheme:0,gameSel:null,gameEdit:false,radialPos:null,gameSpeech:null,
  accountEdit:false,accountDetail:null,accountMonth:null,loanPerson:null,loanPlanId:null,
  investAccountId:null,investSymbol:null
};
var ICONS={
  calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  wallet:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/></svg>',
  target:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
  repeat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4"/><path d="M21 7H8a4 4 0 0 0-4 4M7 21l-4-4 4-4"/><path d="M3 17h13a4 4 0 0 0 4-4"/></svg>',
  book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
  cloud:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 0 0 .4-8.97A7 7 0 0 0 4.2 12 4 4 0 0 0 5 19h12.5z"/></svg>',
  grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>'
};
var NAV=[
  {view:"game",label:"小屋・我的微縮世界",icon:"home"},
  {view:"tasks",label:"任務",icon:"target"},
  {view:"calendar",label:"行事曆",icon:"calendar"},
  {view:"list",label:"明細",icon:"list"},
  {view:"accounts",label:"帳戶",icon:"wallet"},
  {view:"investment",label:"投資",icon:"chart"},
  {view:"charts",label:"圖表",icon:"chart"},
  {view:"budgets",label:"預算",icon:"target"},
  {view:"recurring",label:"週期收支",icon:"repeat"},
  {view:"manage",label:"帳本與分類",icon:"book"},
  {view:"sync",label:"雲端同步",icon:"cloud"},
  {view:"more",label:"設定",icon:"grid"}
];
/* 下方主要快捷列：1 小屋 2 任務 3 記帳（行事曆／明細／帳戶／投資，次列切換）4 圖表 5 更多 */
var BOTTOM_NAV=[
  {view:"game",label:"小屋",icon:"home"},
  {view:"tasks",label:"任務",icon:"target"},
  {view:"calendar",label:"記帳",icon:"calendar"},
  {view:"charts",label:"圖表",icon:"chart"},
  {view:"more",label:"設定",icon:"grid"}
];
function subNavItems(){
  if(ui.view==="game")return [
    {label:"🛋️ 房間",tab:"room",on:ui.gameTab==="room"},
    {label:"🛍️ 商店",tab:"shop",on:ui.gameTab==="shop"},
    {label:"📖 圖鑑",tab:"catalog",on:ui.gameTab==="catalog"}
  ];
  if(["calendar","list","accounts","investment"].indexOf(ui.view)>=0)return [
    {label:"📅 行事曆",view:"calendar",on:ui.view==="calendar"},
    {label:"🧾 明細",view:"list",on:ui.view==="list"},
    {label:"👛 帳戶",view:"accounts",on:ui.view==="accounts"},
    {label:"📈 投資",view:"investment",on:ui.view==="investment"}
  ];
  return [];
}
function renderChrome(){
  var sel=$("#ledgerSelect");
  sel.innerHTML=state.ledgers.map(function(l){
    return '<option value="'+esc(l.id)+'"'+(l.id===activeLedger().id?" selected":"")+">"+esc(l.icon||"🐟")+" "+esc(l.name)+"</option>";
  }).join("");
  $("#ledgerDot").style.background=activeLedger().color||"#0e7c86";
  $("#sideNav").innerHTML=NAV.map(function(n){
    return '<button class="navitem'+(ui.view===n.view?" on":"")+'" data-action="goto" data-view="'+n.view+'">'+ICONS[n.icon]+esc(n.label)+"</button>";
  }).join("");
  var claimable=0;
  try{claimable=claimableCount()}catch(e){}
  $("#bottomNav").innerHTML=BOTTOM_NAV.map(function(n){
    var on=ui.view===n.view
      ||(n.view==="calendar"&&["list","accounts","investment"].indexOf(ui.view)>=0)
      ||(n.view==="more"&&["more","budgets","theme","","investmentFee","recurring","manage","sync"].indexOf(ui.view)>=0);
    return '<button class="bnav'+(on?" on":"")+'" data-action="goto" data-view="'+n.view+'">'+ICONS[n.icon]+"<span>"+esc(n.label)+"</span>"+
      (n.view==="tasks"&&claimable?'<span class="dotbadge" aria-label="有獎勵可領"></span>':"")+"</button>";
  }).join("");
  var subs=subNavItems();
  var subEl=$("#subNav");
  subEl.innerHTML=subs.map(function(x){
    return '<button class="'+(x.on?"on":"")+'" aria-pressed="'+!!x.on+'" '+
      (x.tab?'data-action="game-tab" data-tab="'+x.tab+'"':'data-action="goto" data-view="'+x.view+'"')+
      ">"+esc(x.label)+"</button>";
  }).join("");
  subEl.style.gridTemplateColumns="repeat("+Math.max(1,subs.length)+",1fr)";
  document.body.className="view-"+ui.view+(subs.length?" has-sub":"")+
    (ui.view==="game"&&ui.gameTab==="room"?" game-room":"");
  var fab=document.querySelector(".fab");
  if(fab)fab.style.display=(["game","investment","more","theme","sealAccount","investmentFee","budgets","recurring","manage","sync"].indexOf(ui.view)>=0)?"none":"";
  updateSyncPill();
  updateStorageBanner();
}
function render(opts){
  /* 每一層都保護：任何一頁或 3D 出錯都不能讓整頁停在舊畫面、
     點什麼都沒反應。出錯的頁面換成可離開的提示卡，
     下方導覽列照常能切去其他頁，資料不動。 */
  closeHint();
  var keepY=(opts&&typeof opts.scrollY==="number")?opts.scrollY
    :(opts&&opts.keepScroll)?window.scrollY:0;
  try{disposeRoom3D()}catch(e){}
  try{renderChrome()}catch(e){if(window.console)console.warn(e)}
  var app=$("#app");
  var views={calendar:viewCalendar,list:viewList,charts:viewCharts,accounts:viewAccounts,investment:viewInvestment,
    budgets:viewBudgets,theme:viewTheme,sealAccount:viewSealAccount,investmentFee:viewInvestmentFee,recurring:viewRecurring,manage:viewManage,sync:viewSync,more:viewMore,
    game:viewGame,tasks:viewTasks};
  try{
    app.innerHTML=(views[ui.view]||viewGame)();
  }catch(e){
    if(window.console)console.warn(e);
    app.innerHTML='<div class="card"><h2>😿 這一頁剛才載入失敗</h2>'+
      '<p class="muted">你的資料沒有被動到。先切去其他頁面照常記帳，'+
      '或重新整理一次；如果一直出現，把下面這行截圖給 Muse 看。</p>'+
      '<p class="small muted">'+esc(String(e&&e.message||e))+'</p>'+
      '<div class="row wrap"><button class="btn" data-action="goto" data-view="calendar">去行事曆記帳</button>'+
      '<button class="btn ghost" data-action="goto" data-view="more">去設定</button></div></div>';
  }
  window.scrollTo(0,keepY);
  try{startRoom()}catch(e){if(window.console)console.warn(e)}
}
function goto(view){ui.view=view;ui.settingItem=null;ui.gameSel=null;ui.gameEdit=false;ui.accountEdit=false;ui.accountDetail=null;ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;
  if(view==="investment"){ui.investAccountId=null;ui.investSymbol=null}
  if(view==="game")ui.gameTab="room";render();
  if(view==="investment"&&(autoPriceState.status==="idle"||
      autoPriceState.status==="error"))fetchAutoStockPrices()}

/* ---------------- transaction row ---------------- */
function txTitle(t){
  if(t.loanEntryId){
    var le=loanEntryById(t.loanEntryId);
    if(t.type==="expense"||t.type==="income"){
      var lc=categoryById(t.categoryId);
      return (lc?lc.name:"利息")+(le?"・"+le.person:"");
    }
    return loanTxTitle(le);
  }
  if(t.type==="transfer"){
    var a=accountById(t.accountId),b=accountById(t.toAccountId);
    return (a?a.name:"帳戶")+" → "+(b?b.name:"帳戶");
  }
  var c=categoryById(t.categoryId);
  return c?c.name:(t.type==="income"?"收入":"支出");
}
/* 明細列左滑露出複製／刪除；按鈕預設不可聚焦，滑開時才啟用（見 setTxWrapOpen） */
function txSwipeWrap(t,inner){
  return '<div class="txwrap"><div class="tx-actions" aria-hidden="true">'+
    '<button class="tx-act copy" data-action="tx-copy" data-id="'+esc(t.id)+
      '" tabindex="-1" aria-label="複製這筆紀錄"><span aria-hidden="true">⧉</span>複製</button>'+
    '<button class="tx-act del" data-action="tx-delete-row" data-id="'+esc(t.id)+
      '" tabindex="-1" aria-label="刪除這筆紀錄"><span aria-hidden="true">🗑</span>刪除</button>'+
    "</div>"+inner+"</div>";
}
function txRow(t){
  var ledger=ledgerById(t.ledgerId);
  var cat=categoryById(t.categoryId);
  var acc=accountById(t.accountId);
  var icon=t.loanEntryId?"🧾":(t.type==="transfer"?"🔁":(cat?cat.icon:"🧺"));
  var bg=t.loanEntryId?"var(--amber-soft)":(t.type==="transfer"?"var(--teal-soft)":(cat?cat.color+"26":"var(--surface2)"));
  var sign=t.type==="expense"?"-":(t.type==="income"?"+":"");
  var cls=t.type==="expense"?"neg":(t.type==="income"?"pos":"");
  var sub=[];
  var parentCat=categoryParent(cat);
  if(parentCat)sub.push(parentCat.name);
  if(acc)sub.push(acc.name);
  if(t.note)sub.push(t.note);
  if(t.recurringId)sub.push("週期");
  var tags=(t.tags||[]).map(function(x){return '<span class="tag">#'+esc(x)+"</span>"}).join("");
  var baseNote=(t.currency!==ledger.baseCurrency&&t.type!=="transfer")
    ?"<span>≈ "+esc(fmtMoney(t.baseAmount,ledger.baseCurrency))+"</span>":"";
  return txSwipeWrap(t,'<button class="tx" data-action="edit-tx" data-id="'+esc(t.id)+
    '" aria-label="編輯 '+esc(txTitle(t))+'，左滑可複製或刪除">'+
    '<span class="ic" style="background:'+esc(bg)+'">'+esc(icon)+"</span>"+
    '<span class="grow"><span class="tt">'+esc(txTitle(t))+"</span>"+
    '<span class="ts" style="display:block">'+esc(sub.join(" · "))+(tags?" "+tags:"")+"</span></span>"+
    '<span class="ta"><b class="num '+cls+'">'+sign+esc(fmtMoney(t.amount,t.currency))+"</b>"+baseNote+"</span></button>");
}
function sortedTx(list){
  return list.slice().sort(function(a,b){
    if(a.date!==b.date)return a.date<b.date?1:-1;
    return (b.createdAt||0)-(a.createdAt||0);
  });
}



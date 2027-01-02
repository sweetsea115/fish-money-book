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
/* 行事曆固定自然月（1–31 日），不跟月開始日走：月開始日只影響
   帳戶每月結餘、圖表、預算、明細月份等統計期別。行事曆上方的
   結餘／收入／支出也跟著顯示的自然月算，預算條仍看統計期別。 */
function naturalMonthRange(ym){
  var p=ym.split("-"),last=new Date(+p[0],+p[1],0).getDate();
  return {start:ym+"-01",end:ym+"-"+pad(last),days:last};
}
function naturalMonthTotals(ledgerId,ym){
  var inc=0,exp=0;
  ledgerTx(ledgerId).forEach(function(t){
    if(monthKey(t.date)!==ym)return;
    if(t.type==="income")inc+=txBaseTotal(t);
    else if(t.type==="expense")exp+=txBaseTotal(t);
  });
  return {income:round2(inc),expense:round2(exp),balance:round2(inc-exp)};
}
function monthTotals(ledgerId,ym){
  var inc=0,exp=0,r=periodRange(ym);
  ledgerTx(ledgerId).forEach(function(t){
    if(t.date<r.start||t.date>r.end)return;
    if(t.type==="income")inc+=txBaseTotal(t);
    else if(t.type==="expense")exp+=txBaseTotal(t);
  });
  return {income:round2(inc),expense:round2(exp),balance:round2(inc-exp)};
}
function dayTotals(ledgerId,date){
  var inc=0,exp=0;
  ledgerTx(ledgerId).forEach(function(t){
    if(t.date!==date)return;
    if(t.type==="income")inc+=txBaseTotal(t);
    else if(t.type==="expense")exp+=txBaseTotal(t);
  });
  return {income:round2(inc),expense:round2(exp)};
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
  month:monthKey(todayStr()), /* 行事曆自然月，與統計期別分開 */
  navStack:[], /* 跨頁跳轉的返回堆疊（旅遊→信用、待處理→信用等） */
  calSlideDir:0,
  selectedDate:todayStr(),
  search:"",listType:"all",listMonth:"all",
  chartMonth:currentPeriodKey(),chartKind:"expense",chartMode:"month",chartYear:+currentPeriodKey().slice(0,4),
  chartLevel:"parent",chartDrills:{},
  gameTab:"room",gameRoom:"main",gameTheme:-1,gameCat:"all",gameSearch:"",
  gameShopPage:"menu",
  gameShopLimit:60,gameCatalogTheme:0,gameSel:null,gameEdit:false,radialPos:null,gameSpeech:null,
  accountEdit:false,accountDetail:null,accountMonth:null,loanPerson:null,loanPlanId:null,
  investAccountId:null,investSymbol:null
};
/* ---------------- 返回路徑（導覽堆疊） ----------------
   從 A 頁點進 B 頁（例如旅遊帳戶點代墊進信用某人、待處理點進
   信用／週期）時，先把目前位置壓進堆疊，B 頁的返回鍵就回到 A，
   不會被丟回帳戶列表。同一帳戶內的上下層（信用名單↔某人↔分期、
   帳戶每月↔某月）不壓堆疊，照原本的層級返回。
   用下方主要導覽切頁（goto）會清空堆疊，重新開始。 */
function navSnapshot(){
  return {view:ui.view,accountDetail:ui.accountDetail,
    accountMonth:ui.accountMonth,loanPerson:ui.loanPerson,
    loanPlanId:ui.loanPlanId,investAccountId:ui.investAccountId,
    investSymbol:ui.investSymbol,scrollY:window.scrollY};
}
function pushNav(){ui.navStack.push(navSnapshot())}
function peekNav(){return ui.navStack[ui.navStack.length-1]||null}
function popNav(){
  var s=ui.navStack.pop();
  if(!s)return false;
  ui.view=s.view;ui.accountDetail=s.accountDetail;
  ui.accountMonth=s.accountMonth;ui.loanPerson=s.loanPerson;
  ui.loanPlanId=s.loanPlanId;ui.investAccountId=s.investAccountId;
  ui.investSymbol=s.investSymbol;
  render({scrollY:s.scrollY||0});
  return true;
}
/* 返回鍵要寫回到哪裡：堆疊頂是帳戶就寫帳戶名，是頁面就寫頁名 */
function navBackLabel(fallback){
  var s=peekNav();
  if(!s)return fallback;
  if(s.accountDetail){
    var acc=accountById(s.accountDetail);
    if(acc)return acc.name;
  }
  var names={calendar:"行事曆",list:"明細",accounts:"帳戶",
    investment:"投資",inbox:"待處理",charts:"圖表",more:"設定",
    recurring:"週期收支",budgets:"預算",manage:"帳本與分類",
    sync:"雲端同步",game:"小屋",tasks:"任務"};
  return names[s.view]||fallback;
}
/* 行事曆換月（按鈕與左右滑共用）：選取日跟著換到新月份的同一天
   （月底自動夾到最後一天），下方當日明細不會停在舊月份 */
function moveCalendarMonth(n){
  ui.month=addMonths(ui.month,n);
  ui.calSlideDir=n>0?1:-1;
  var day=Math.min(+ui.selectedDate.slice(8),
    naturalMonthRange(ui.month).days);
  ui.selectedDate=ui.month+"-"+pad(day);
  render({keepScroll:true});
}
/* 介面圖示：全部手寫 inline SVG（24 viewBox、stroke currentColor、線寬 2、圓角線端），
   跟主要 nav 同一套風格，離線也顯示。用 icon("名稱") 取用，可帶第二個參數加 class 變色。
   分類／帳戶／帳本圖示是使用者自選的 emoji，不在這裡；芋圓對話與 toast 文案的表情符號也保留。 */
var ICONS={
  calendar:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  list:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  chart:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  trend:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 17l6-6 4 4 7-8"/><path d="M15 7h5v5"/></svg>',
  pie:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5z"/></svg>',
  wallet:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/></svg>',
  target:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
  repeat:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M17 3l4 4-4 4"/><path d="M21 7H8a4 4 0 0 0-4 4M7 21l-4-4 4-4"/><path d="M3 17h13a4 4 0 0 0 4-4"/></svg>',
  book:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
  books:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><path d="M16.6 5.2l3.7 1-3.5 14.6-3.7-1z"/></svg>',
  cloud:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M17.5 19a4.5 4.5 0 0 0 .4-8.97A7 7 0 0 0 4.2 12 4 4 0 0 0 5 19h12.5z"/></svg>',
  grid:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
  settings:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/></svg>',
  home:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>',
  sofa:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 11V6.5A2.5 2.5 0 0 1 9.5 4h5A2.5 2.5 0 0 1 17 6.5V11"/><path d="M4 13a2 2 0 0 1 4 0v1h8v-1a2 2 0 0 1 4 0v3.5A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z"/><path d="M6.5 19v1.5M17.5 19v1.5"/></svg>',
  bag:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 8h14l-1.1 11.2a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8z"/><path d="M9 11V6a3 3 0 0 1 6 0v5"/></svg>',
  receipt:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/></svg>',
  archive:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9M10 13.5h4"/></svg>',
  palette:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><circle cx="8.2" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="7.4" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.8" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="15.8" r="1.7"/></svg>',
  phone:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  inbox:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v8M8.5 7.5L12 11l3.5-3.5"/><path d="M3 13h5l2 3h4l2-3h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  tag:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12.6 3.6l7.8 7.8a2 2 0 0 1 0 2.8l-6.2 6.2a2 2 0 0 1-2.8 0L3.6 12.6A2 2 0 0 1 3 11.2V5a2 2 0 0 1 2-2h6.2a2 2 0 0 1 1.4.6z"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/></svg>',
  exchange:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h13M13.5 3.5L17 7l-3.5 3.5M20 17H7M10.5 13.5L7 17l3.5 3.5"/></svg>',
  split:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 21v-6M12 15c0-3-5-2.6-5-6.5V5M12 15c0-3 5-2.6 5-6.5V5"/><path d="M4.6 7.4L7 5l2.4 2.4M14.6 7.4L17 5l2.4 2.4"/></svg>',
  globe:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/></svg>',
  robot:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 9V5.5"/><circle cx="12" cy="4" r="1.4"/><rect x="5" y="9" width="14" height="10" rx="2.5"/><circle cx="9.5" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="14" r="1.1" fill="currentColor" stroke="none"/><path d="M9.5 17h5M5 13.5H3.5M20.5 13.5H19"/></svg>',
  hammer:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M13.5 3.5l7 7-3 3-7-7z"/><path d="M11.5 9.5L4.6 16.4a2.1 2.1 0 1 0 3 3l6.9-6.9"/></svg>',
  gacha:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 14a7 7 0 0 1 14 0z"/><circle cx="9.5" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.3" cy="7.8" r="1.2" fill="currentColor" stroke="none"/><circle cx="12.2" cy="11.4" r="1.2" fill="currentColor" stroke="none"/><rect x="5" y="14" width="14" height="7" rx="2"/><circle cx="12" cy="17.5" r="1.7"/></svg>',
  chair:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 3.5V11h10V3.5M5 14.5h14M7 14.5V21M17 14.5V21M7 18h10"/></svg>',
  sparkles:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 4l1.7 4.8 4.8 1.7-4.8 1.7L11 17l-1.7-4.8L4.5 10.5l4.8-1.7z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
  lock:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none"/></svg>',
  search:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/></svg>',
  pin:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  coin:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.3"/></svg>',
  coins:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="9" cy="15" r="5.5"/><path d="M14.6 10.6a5.5 5.5 0 1 0-4-6.7"/></svg>',
  ticket:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 7.5v1.6M14.5 11.2v1.6M14.5 14.9v1.6"/></svg>',
  heart:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19.8 5.1a5 5 0 0 0-7.1 0L12 5.8l-.7-.7a5 5 0 1 0-7.1 7.1l7.8 7.8 7.8-7.8a5 5 0 0 0 0-7.1z"/></svg>',
  moon:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>',
  sun:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19"/></svg>',
  sunrise:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 18a6 6 0 0 1 12 0M3 21h18M12 9V4M9 6.5L12 3.5l3 3M4.6 13.2L3 11.6M19.4 13.2L21 11.6"/></svg>',
  sunset:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 18a6 6 0 0 1 12 0M3 21h18M12 3.5V9M9 6.5l3 3 3-3M4.6 13.2L3 11.6M19.4 13.2L21 11.6"/></svg>',
  window:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 21V10a6 6 0 0 1 12 0v11z"/><path d="M6 13.5h12M12 4.6V21"/></svg>',
  tree:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/></svg>',
  door:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M4 21h16"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>',
  frame:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9.5" cy="9.5" r="1.6"/><path d="M5 18.5l5-5 3 3 2.5-2.5 3.5 3.5"/></svg>',
  layers:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3.5 13L12 17.7 20.5 13"/></svg>',
  basket:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 9h14l-1.5 10a2 2 0 0 1-2 1.7h-7A2 2 0 0 1 6.5 19z"/><path d="M8.5 9a3.5 3.5 0 0 1 7 0M9.5 13v3.5M12 13v3.5M14.5 13v3.5"/></svg>',
  bowl:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12.5h16a8 8 0 0 1-16 0z"/><path d="M9 9c0-1.6 1.6-1.6 1.6-3.2M14 9c0-1.6 1.6-1.6 1.6-3.2M9.5 20.5h5"/></svg>',
  droplet:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/></svg>',
  yarn:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="12" r="8"/><path d="M4.2 8.8c4.2 3 9.4 3 13.6 0M4.6 15.4c4-2.8 8.8-2.8 12.8 0M8.2 4.8c-1.9 4.8-1.9 9.6 0 14.4M17.5 17.5c2.2.8 3.4 2.2 3 4.5"/></svg>',
  paw:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><ellipse cx="12" cy="15.6" rx="4.6" ry="3.9"/><circle cx="5.4" cy="11" r="1.9"/><circle cx="9" cy="7.4" r="2"/><circle cx="15" cy="7.4" r="2"/><circle cx="18.6" cy="11" r="1.9"/></svg>',
  fish:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6.5 12c2.4-3.8 5.8-6 9.3-6 2.8 0 5 2.2 5.7 6-.7 3.8-2.9 6-5.7 6-3.5 0-6.9-2.2-9.3-6z"/><path d="M6.5 12L3 7.6v8.8z"/><circle cx="16.8" cy="10.4" r="1.1" fill="currentColor" stroke="none"/></svg>',
  check:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 12.5l5 5L19.5 6.5"/></svg>',
  checkCircle:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg>',
  x:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chevronRight:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>',
  chevronLeft:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>',
  chevronDown:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 9l7 7 7-7"/></svg>',
  chevronUp:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 15l7-7 7 7"/></svg>',
  plus:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>',
  edit:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M16.5 4.5l3 3L8 19l-4.2 1.2L5 16z"/><path d="M14.5 6.5l3 3"/></svg>',
  trash:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16M9.5 7V4h5v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>',
  copy:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  upload:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 15.5V4M6.5 9.5L12 4l5.5 5.5M4 20h16"/></svg>',
  download:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 4v11.5M6.5 10.5L12 16l5.5-5.5M4 20h16"/></svg>',
  refresh:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 3.5V8h-4.5"/></svg>',
  alert:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 4.2L21 20H3z"/><path d="M12 10v4.4"/><circle cx="12" cy="17.3" r="1.1" fill="currentColor" stroke="none"/></svg>',
  info:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="1.1" fill="currentColor" stroke="none"/></svg>',
  clock:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  expand:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  rotateCcw:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.6 12a8.4 8.4 0 1 0 2.5-6L3.6 8.5"/><path d="M3.6 3.6v4.9h4.9"/></svg>',
  rotateCw:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.4 12a8.4 8.4 0 1 1-2.5-6l2.5 2.5"/><path d="M20.4 3.6v4.9h-4.9"/></svg>',
  undo:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
  redo:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 14l5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
  arrowUp:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
  arrowDown:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5.5 12.5L12 19l6.5-6.5"/></svg>',
  arrowLeft:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5M11.5 5.5L5 12l6.5 6.5"/></svg>',
  arrowRight:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M12.5 5.5L19 12l-6.5 6.5"/></svg>',
  crown:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 18.5h16M4.5 18.5L3 8.5l6 4 3-7 3 7 6-4-1.5 10z"/></svg>',
  star:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  gift:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12v9h14v-9M3.5 8h17v4h-17zM12 8v13"/><path d="M12 8c-4 0-5-1.2-5-2.8C7 3.6 8.2 3 9.3 3.6 11 4.5 12 8 12 8zM12 8c4 0 5-1.2 5-2.8 0-1.6-1.2-2.2-2.3-1.6C13 4.5 12 8 12 8z"/></svg>',
  cup:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 8.5h12l-1.2 11a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8z"/><path d="M5 8.5h14M13.2 8.5L15 3.5"/><circle cx="9.6" cy="16.8" r="1" fill="currentColor" stroke="none"/><circle cx="13.2" cy="18.2" r="1" fill="currentColor" stroke="none"/><circle cx="14.6" cy="14.8" r="1" fill="currentColor" stroke="none"/></svg>',
  notebook:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="6" y="3" width="13" height="18" rx="2"/><path d="M9.5 3v18M6 7H4.2M6 12H4.2M6 17H4.2"/></svg>',
  calculator:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 7h6"/><circle cx="9" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1" fill="currentColor" stroke="none"/></svg>',
  note:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/></svg>',
  percent:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18.5 5.5L5.5 18.5"/><circle cx="7.5" cy="7.5" r="2.6"/><circle cx="16.5" cy="16.5" r="2.6"/></svg>',
  flag:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 21.5v-18"/><path d="M6 4.5h11.5L15 8l2.5 3.5H6"/></svg>',
  share:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 14V3.5M7.5 7L12 2.8 16.5 7"/><path d="M5 11.5H4a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 4 21.5h16a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 20 11.5h-1"/></svg>',
  play:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 5l11 7-11 7z"/></svg>',
  plane:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10.5 13.5L3 11l1.5-1.5L11 11l3.7-6.2c.5-.8 1.6-1 2.4-.5.8.5 1 1.6.5 2.4L13.5 13l1.5 6.5L13.5 21l-2.5-5.5L7.5 18l-1.8.3L7 15.5z"/></svg>',
  /* 實心小飛機：跟右下角＋圓圈內的旅遊徽章同一款，設定「旅遊模式」標題用 */
  planeSolid:'<svg class="ic-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path transform="rotate(45 12 12)" d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
  card:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/></svg>',
  luggage:'<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="8" width="14" height="12" rx="2.5"/><path d="M9 8V6a3 3 0 0 1 6 0v2M9.5 12v4M14.5 12v4"/></svg>'
};
function icon(name,cls){
  var s=ICONS[name];if(!s)return "";
  return cls?s.replace('class="ic-svg"','class="ic-svg '+cls+'"'):s;
}
/* 信用紅綠狀態點（我欠別人紅、別人欠我綠），跟圖示同尺寸對齊 */
function statusDot(color){
  return '<span class="status-dot '+color+'" aria-hidden="true"></span>';
}
function loanKindIcon(k){
  if(!k)return icon("receipt");
  if(k.icon==="statusRed")return statusDot("red");
  if(k.icon==="statusGreen")return statusDot("green");
  return icon(k.icon||"receipt");
}
var NAV=[
  {view:"game",label:"小屋・我的微縮世界",icon:"home"},
  {view:"tasks",label:"任務",icon:"target"},
  {view:"calendar",label:"行事曆",icon:"calendar"},
  {view:"inbox",label:"待處理",icon:"inbox"},
  {view:"list",label:"明細",icon:"list"},
  {view:"accounts",label:"帳戶",icon:"wallet"},
  {view:"investment",label:"投資",icon:"trend"},
  {view:"charts",label:"圖表",icon:"chart"},
  {view:"budgets",label:"預算",icon:"pie"},
  {view:"recurring",label:"週期收支",icon:"repeat"},
  {view:"manage",label:"帳本與分類",icon:"book"},
  {view:"sync",label:"雲端同步",icon:"cloud"},
  {view:"more",label:"設定",icon:"settings"}
];
/* 下方主要快捷列：1 小屋 2 任務 3 記帳（行事曆／明細／帳戶／投資，次列切換）4 圖表 5 設定 */
var BOTTOM_NAV=[
  {view:"game",label:"小屋",icon:"home"},
  {view:"tasks",label:"任務",icon:"target"},
  {view:"calendar",label:"記帳",icon:"calendar"},
  {view:"charts",label:"圖表",icon:"chart"},
  {view:"more",label:"設定",icon:"settings"}
];
function subNavItems(){
  if(ui.view==="game")return [
    {label:"房間",icon:"sofa",tab:"room",on:ui.gameTab==="room"},
    {label:"商店",icon:"bag",tab:"shop",on:ui.gameTab==="shop"},
    {label:"圖鑑",icon:"book",tab:"catalog",on:ui.gameTab==="catalog"}
  ];
  if(["calendar","list","accounts","investment","inbox"].indexOf(ui.view)>=0)return [
    {label:"行事曆",icon:"calendar",view:"calendar",on:ui.view==="calendar"},
    {label:"明細",icon:"receipt",view:"list",on:ui.view==="list"},
    {label:"帳戶",icon:"wallet",view:"accounts",on:ui.view==="accounts"},
    {label:"投資",icon:"trend",view:"investment",on:ui.view==="investment"}
  ];
  return [];
}
function renderChrome(){
  var sel=$("#ledgerSelect");
  sel.innerHTML=state.ledgers.map(function(l){
    return '<option value="'+esc(l.id)+'"'+(l.id===activeLedger().id?" selected":"")+">"+esc(l.icon||"🐟")+" "+esc(l.name)+"</option>";
  }).join("");
  $("#ledgerDot").style.background=activeLedger().color||"#0e7c86";
  var inboxCount=0;
  try{inboxCount=pendingInbox().total}catch(e){}
  $("#sideNav").innerHTML=NAV.map(function(n){
    return '<button class="navitem'+(ui.view===n.view?" on":"")+'" data-action="goto" data-view="'+n.view+'">'+icon(n.icon)+esc(n.label)+
      (n.view==="inbox"&&inboxCount?'<span class="navcount" aria-label="待處理 '+inboxCount+' 件">'+inboxCount+"</span>":"")+"</button>";
  }).join("");
  var claimable=0;
  try{claimable=claimableCount()}catch(e){}
  $("#bottomNav").innerHTML=BOTTOM_NAV.map(function(n){
    var on=ui.view===n.view
      ||(n.view==="calendar"&&["list","accounts","investment","inbox"].indexOf(ui.view)>=0)
      ||(n.view==="more"&&["more","budgets","theme","","investmentFee","recurring","manage","sync"].indexOf(ui.view)>=0);
    return '<button class="bnav'+(on?" on":"")+'" data-action="goto" data-view="'+n.view+'">'+icon(n.icon)+"<span>"+esc(n.label)+"</span>"+
      (n.view==="tasks"&&claimable?'<span class="dotbadge" aria-label="有獎勵可領"></span>':"")+
      (n.view==="calendar"&&inboxCount?'<span class="countbadge" aria-label="待處理 '+inboxCount+' 件">'+inboxCount+"</span>":"")+"</button>";
  }).join("");
  var subs=subNavItems();
  var subEl=$("#subNav");
  subEl.innerHTML=subs.map(function(x){
    return '<button class="'+(x.on?"on":"")+'" aria-pressed="'+!!x.on+'" '+
      (x.tab?'data-action="game-tab" data-tab="'+x.tab+'"':'data-action="goto" data-view="'+x.view+'"')+
      ">"+icon(x.icon)+esc(x.label)+"</button>";
  }).join("");
  subEl.style.gridTemplateColumns="repeat("+Math.max(1,subs.length)+",1fr)";
  document.body.className="view-"+ui.view+(subs.length?" has-sub":"")+
    (ui.view==="game"&&ui.gameTab==="room"?" game-room":"");
  var fab=document.querySelector(".fab");
  if(fab)fab.style.display=(["game","investment","more","theme","sealAccount","investmentFee","budgets","recurring","manage","sync"].indexOf(ui.view)>=0)?"none":"";
  /* 旅遊模式標示：只留加號飛機徽章（開關在設定裡，畫面上方不放橫幅） */
  var tmOn=false,tmAcc=null;
  try{tmOn=travelModeOn();tmAcc=travelModeAccount()}catch(e){}
  if(fab){
    fab.classList.toggle("travel-on",tmOn);
    fab.setAttribute("aria-label",tmOn&&tmAcc
      ?"旅遊模式記一筆（"+tmAcc.name+"）":"記一筆");
    var fabBadge=$("#fabTravelBadge");
    if(fabBadge)fabBadge.hidden=!tmOn;
  }
  var sideBtn=$("#addBtnSide"),sideLabel=$("#addBtnSideLabel");
  if(sideBtn)sideBtn.classList.toggle("travel-on",tmOn);
  if(sideLabel)sideLabel.textContent=tmOn?"旅遊記一筆":"記一筆";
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
  var views={calendar:viewCalendar,inbox:viewInbox,list:viewList,charts:viewCharts,accounts:viewAccounts,investment:viewInvestment,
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
function goto(view){ui.view=view;ui.navStack=[];ui.settingItem=null;ui.gameSel=null;ui.gameEdit=false;ui.accountEdit=false;ui.accountDetail=null;ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;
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
  if(isSplitTx(t)){
    var names=splitCategoryNames(t);
    return names.length===1?names[0]:"拆帳";
  }
  var c=categoryById(t.categoryId);
  return c?c.name:(t.type==="income"?"收入":"支出");
}
/* 拆帳各列出現過的分類名／帳戶名（去重、保持順序） */
function splitCategoryNames(t){
  var seen={},out=[];
  txSplits(t).forEach(function(r){
    var c=categoryById(r.categoryId),name=c?c.name:"未分類";
    if(!seen[name]){seen[name]=true;out.push(name)}
  });
  return out;
}
function splitAccountNames(t){
  var seen={},out=[];
  txSplits(t).forEach(function(r){
    var a=accountById(r.accountId),name=a?a.name:"帳戶";
    if(!seen[name]){seen[name]=true;out.push(name)}
  });
  return out;
}
/* 明細列左滑露出複製／刪除；按鈕預設不可聚焦，滑開時才啟用（見 setTxWrapOpen） */
function txSwipeWrap(t,inner){
  return '<div class="txwrap"><div class="tx-actions" aria-hidden="true">'+
    '<button class="tx-act copy" data-action="tx-copy" data-id="'+esc(t.id)+
      '" tabindex="-1" aria-label="複製這筆紀錄">'+icon("copy")+'複製</button>'+
    '<button class="tx-act del" data-action="tx-delete-row" data-id="'+esc(t.id)+
      '" tabindex="-1" aria-label="刪除這筆紀錄">'+icon("trash")+'刪除</button>'+
    "</div>"+inner+"</div>";
}
/* focusCategoryId：圖表小類別明細裡，拆帳只顯示該分類的拆分金額
   （整筆總額寫在副標），合計才對得起來；一般明細顯示整筆總額。 */
function txRow(t,focusCategoryId){
  var ledger=ledgerById(t.ledgerId);
  var cat=categoryById(t.categoryId);
  var acc=accountById(t.accountId);
  var split=isSplitTx(t);
  var iconHtml=t.loanEntryId?icon("receipt")
    :(t.type==="transfer"?icon("repeat"):split?icon("split"):esc(cat?cat.icon:"🧺"));
  var bg=t.loanEntryId?"var(--amber-soft)"
    :(t.type==="transfer"||split?"var(--teal-soft)":(cat?cat.color+"26":"var(--surface2)"));
  var sign=t.type==="expense"?"-":(t.type==="income"?"+":"");
  var cls=t.type==="expense"?"neg":(t.type==="income"?"pos":"");
  var sub=[];
  var showAmount=t.amount,showBase=txBaseTotal(t);
  if(split){
    var catNames=splitCategoryNames(t),accNames=splitAccountNames(t);
    if(catNames.length>1)sub.push(catNames.join("＋"));
    else{
      var pc=categoryParent(cat);
      if(pc)sub.push(pc.name);
    }
    sub.push(accNames.join("＋"));
    /* 注意 map(txRow) 會把 index 當第二參數傳進來，只認字串 id 或 null */
    if(focusCategoryId===null||typeof focusCategoryId==="string"){
      var part=0,partBase=0;
      txSplits(t).forEach(function(r){
        var match=focusCategoryId?r.categoryId===focusCategoryId
          :!categoryById(r.categoryId);
        if(match){part+=+r.amount||0;partBase+=txRowBaseAmount(t,r)}
      });
      showAmount=round2(part);showBase=round2(partBase);
      sub.push("整筆 "+fmtMoney(t.amount,t.currency));
    }
  }else{
    var parentCat=categoryParent(cat);
    if(parentCat)sub.push(parentCat.name);
    if(acc)sub.push(acc.name);
  }
  if(t.note)sub.push(t.note);
  if(t.recurringId)sub.push("週期");
  var tags=(t.tags||[]).map(function(x){return '<span class="tag">#'+esc(x)+"</span>"}).join("");
  var splitBadge=split?'<span class="split-badge">'+icon("split")+"拆帳 "+
    txSplits(t).length+" 列</span>":"";
  /* 代墊徽章（多列顯示合計與人數）＋旅遊相關徽章 */
  var advRows=txAdvances(t);
  if(advRows.length)
    splitBadge+='<span class="split-badge travel-badge">'+icon("receipt")+"代墊 "+
      esc(advanceRowsLabel(advRows,t.currency))+"</span>";
  if(t.travelKind==="card")
    splitBadge+='<span class="split-badge travel-badge">'+icon("card")+"刷卡結算</span>";
  if(t.travelKind==="fee")
    splitBadge+='<span class="split-badge travel-badge">'+icon("percent")+"海外手續費</span>";
  if(t.travelKind==="refund")
    splitBadge+='<span class="split-badge travel-badge">'+icon("undo")+"退稅入帳</span>";
  var baseNote=(t.currency!==ledger.baseCurrency&&t.type!=="transfer")
    ?"<span>≈ "+esc(fmtMoney(showBase,ledger.baseCurrency))+"</span>":"";
  return txSwipeWrap(t,'<button class="tx" data-action="edit-tx" data-id="'+esc(t.id)+
    '" aria-label="'+(split?"查看拆帳明細並編輯 ":"編輯 ")+esc(txTitle(t))+'，左滑可複製或刪除整筆">'+
    '<span class="ic" style="background:'+esc(bg)+'">'+iconHtml+"</span>"+
    '<span class="grow"><span class="tt">'+esc(txTitle(t))+splitBadge+"</span>"+
    '<span class="ts" style="display:block">'+esc(sub.join(" · "))+(tags?" "+tags:"")+"</span></span>"+
    '<span class="ta"><b class="num '+cls+'">'+sign+esc(fmtMoney(showAmount,t.currency))+"</b>"+baseNote+"</span></button>");
}
function sortedTx(list){
  return list.slice().sort(function(a,b){
    if(a.date!==b.date)return a.date<b.date?1:-1;
    return (b.createdAt||0)-(a.createdAt||0);
  });
}



"use strict";
/* ============================================================
   assets/js/11-events.js（11/11）— 明細左滑手勢、全部 data-action 事件處理、init 啟動（最後載入）。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- 明細左滑（複製／刪除） ---------------- */
var TX_ACT_W=136; /* 與 CSS .tx-actions 寬度一致 */
var txWrapOpenedAt=0;
function setTxWrapOpen(wrap,open){
  if(!wrap)return;
  if(open)txWrapOpenedAt=Date.now();
  wrap.classList.toggle("open",!!open);
  var acts=wrap.querySelector(".tx-actions");
  if(acts){
    acts.setAttribute("aria-hidden",open?"false":"true");
    acts.querySelectorAll(".tx-act").forEach(function(b){
      b.tabIndex=open?0:-1;
    });
  }
}
function closeAllTxWraps(except){
  document.querySelectorAll(".txwrap.open").forEach(function(w){
    if(w!==except)setTxWrapOpen(w,false);
  });
}
var txSwipe=null,txSwipeSuppressUntil=0;
/* 複製／刪除改在 pointerup 直接觸發，不等 click：
   真機上第一下 click 常被吃掉——按下時按鈕取得焦點引發頁面捲動，
   捲動處理把滑開的列收合、那一列滑回來蓋住按鈕，click 就落在
   列上（或共同祖先）而不是按鈕上；滑開動畫還沒結束就點下去，
   也會打到還在移動的那一列。兩種都是「第一下沒反應、第二下才行」。
   pointerup 觸發後記下時間，緊接著的 click 視為同一下、不要重複執行；
   鍵盤 Enter 沒有 pointer 事件，仍走 click 路徑。 */
var txActPress=null,txActFiredAt=0,txActFiredKey="",txActSwallowClick=false;
/* pointerup 先開了彈窗，同一一下接著來的 click 會以新彈窗為落點：
   落在遮罩上會把確認窗關掉（看起來像沒按到），落在「刪除／儲存」
   按鈕上更會直接執行。所以觸發後的第一個 click 整個吞掉（capture
   階段攔，連其他 click 處理器都收不到）；400ms 後的 click 是新的
   一下，照常放行。 */
document.addEventListener("click",function(ev){
  if(!txActSwallowClick)return;
  txActSwallowClick=false;
  if(Date.now()-txActFiredAt<400){
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
  }
},true);
function doTxCopy(id){
  var copyTx=state.transactions.filter(function(x){return x.id===id})[0];
  closeAllTxWraps();
  if(!copyTx)return;
  if(copyTx.investmentTradeId){
    toast("股票交割紀錄不能直接複製，請到「記帳 → 投資」新增交易");return}
  if(copyTx.loanEntryId){
    toast("信用同步紀錄不能直接複製，請到信用帳戶新增紀錄");return}
  if(copyTx.travelEntryId||copyTx.travelRefundId){
    toast("刷卡結算／退稅入帳紀錄不能直接複製，請到旅遊帳戶頁新增");return}
  openTxEditor(null,{copyFrom:copyTx.id});
}
function doTxDeleteRow(id){
  var delTx=state.transactions.filter(function(x){return x.id===id})[0];
  closeAllTxWraps();
  if(!delTx)return;
  if(delTx.investmentTradeId){
    toast("股票交割紀錄請到「記帳 → 投資」刪除那筆股票交易");return}
  if(delTx.loanEntryId){
    toast("信用同步紀錄請到信用帳戶刪除那筆信用紀錄");return}
  if(delTx.travelEntryId||delTx.travelRefundId){
    toast("刷卡結算／退稅入帳紀錄請到旅遊帳戶頁取消結算／入帳");return}
  var delId=delTx.id;
  var delSign=delTx.type==="expense"?"-":delTx.type==="income"?"+":"";
  var delAdvRows=txAdvances(delTx);
  confirmModal("刪除這筆紀錄？",
    "「"+txTitle(delTx)+(isSplitTx(delTx)?"（拆帳 "+txSplits(delTx).length+" 列）":"")+
    " "+delSign+fmtMoney(delTx.amount,delTx.currency)+
    "」（"+delTx.date+"）整筆一起刪除"+
    (delAdvRows.length?"，含代墊 "+advanceRowsDetailLabel(delAdvRows,delTx.currency)+
      " 的信用應收也會一起刪除":"")+
    "，刪除後會同步到雲端，無法復原。",
    "刪除",function(){
      cleanupTxTravelLinks(delTx);
      state.transactions=state.transactions.filter(function(t){return t.id!==delId});
      commit({keepScroll:true});toast("已刪除");
    },true);
}
function fireTxAct(action,id){
  txActFiredAt=Date.now();txActFiredKey=action+":"+id;txActSwallowClick=true;
  /* 動畫中點下去時 pointerdown 打到的是列，後續 click 也會落在列上，
     不擋的話會在複製／刪除彈窗上再開編輯；這段時間列的 click 不算點按 */
  txSwipeSuppressUntil=Date.now()+500;
  try{
    if(action==="tx-copy")doTxCopy(id);
    else if(action==="tx-delete-row")doTxDeleteRow(id);
  }catch(e){
    if(window.console)console.warn(e);
    try{toast("剛才那個操作失敗了 😿 "+String(e&&e.message||e))}catch(e2){}
  }
}
document.addEventListener("pointerdown",function(ev){
  if(ev.button>0)return;
  /* 點已滑開的複製／刪除鈕時不要先收合，也不要讓按鈕取得焦點：
     焦點引發的捲動會觸發下方 scroll 收合，把按鈕滑走吃掉這一下。
     preventDefault 只擋焦點與相容滑鼠事件，click 照常（會被去重）。
     按下當下先給明顯回饋（變暗＋輕震動），不用等放開才知道有按到 */
  var actBtn=ev.target.closest?ev.target.closest(".tx-act"):null;
  if(!actBtn&&ev.target.closest){
    /* 滑開動畫還沒結束就點：那一列還蓋著複製鈕左半邊，hit test 打到列。
       已滑開的列，右側按鈕區內的點按依位置認成對應按鈕，不算點列 */
    var openRow=ev.target.closest(".txwrap.open>.tx");
    if(openRow){
      var wrapRect=openRow.parentElement.getBoundingClientRect();
      var relX=ev.clientX-wrapRect.left;
      if(relX>=wrapRect.width-TX_ACT_W){
        var btns=openRow.parentElement.querySelectorAll(".tx-act");
        actBtn=btns[relX>=wrapRect.width-TX_ACT_W/2?1:0]||null;
      }
    }
  }
  if(actBtn){
    ev.preventDefault();
    actBtn.classList.add("pressed");
    txActPress={pointerId:ev.pointerId,btn:actBtn,
      action:actBtn.getAttribute("data-action"),
      id:actBtn.getAttribute("data-id"),
      startX:ev.clientX,startY:ev.clientY};
    if(navigator.vibrate)try{navigator.vibrate(10)}catch(e){}
    return;
  }
  if(ev.target.closest&&ev.target.closest(".tx-actions"))return;
  var row=ev.target.closest?ev.target.closest(".txwrap>.tx"):null;
  if(!row){closeAllTxWraps();return}
  var wrap=row.parentElement;
  closeAllTxWraps(wrap);
  txSwipe={wrap:wrap,row:row,pointerId:ev.pointerId,
    startX:ev.clientX,startY:ev.clientY,startT:Date.now(),
    baseX:wrap.classList.contains("open")?-TX_ACT_W:0,
    curX:wrap.classList.contains("open")?-TX_ACT_W:0,
    decided:false};
});
document.addEventListener("pointermove",function(ev){
  /* 按著複製／刪除鈕滑開一段距離＝取消這一下，放開不觸發 */
  if(txActPress&&ev.pointerId===txActPress.pointerId&&
     Math.hypot(ev.clientX-txActPress.startX,ev.clientY-txActPress.startY)>24){
    txActPress.btn.classList.remove("pressed");txActPress=null;
  }
  var s=txSwipe;
  if(!s||ev.pointerId!==s.pointerId)return;
  var dx=ev.clientX-s.startX,dy=ev.clientY-s.startY;
  if(!s.decided){
    if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
    /* 手指左滑常帶一點斜度：明顯垂直（dy 大很多）才放棄給頁面捲，
       斜滑先等一下、橫向夠了就接手，不要一開始就取消手勢 */
    if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)*1.5){txSwipe=null;return}
    if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy)*0.7)return;
    s.decided=true;
    s.wrap.classList.add("swiping");
    try{s.row.setPointerCapture(ev.pointerId)}catch(e){}
  }
  ev.preventDefault();
  var x=s.baseX+dx;
  if(x<-TX_ACT_W)x=-TX_ACT_W+(x+TX_ACT_W)*0.25; /* 滑過頭橡皮筋感 */
  if(x>0)x=x*0.25;
  s.curX=x;
  s.row.style.transform="translateX("+x+"px)";
},{passive:false});
function endTxSwipe(ev,cancelled){
  var s=txSwipe;
  if(!s||(ev.pointerId!=null&&ev.pointerId!==s.pointerId))return;
  txSwipe=null;
  if(!s.decided)return;
  s.wrap.classList.remove("swiping");
  s.row.style.transform="";
  /* 滑完放開的那一下 click 不要觸發編輯 */
  txSwipeSuppressUntil=Date.now()+350;
  if(cancelled){setTxWrapOpen(s.wrap,s.baseX<0);return}
  var dx=ev.clientX-s.startX,dt=Date.now()-s.startT;
  var open;
  if(dx<-28&&dt<280)open=true;        /* 快速左 flick */
  else if(dx>28&&dt<280)open=false;   /* 快速右 flick 收合 */
  else open=s.curX<-TX_ACT_W/2;       /* 滑過一半就吸附打開 */
  setTxWrapOpen(s.wrap,open);
}
function clearTxActPressed(){
  document.querySelectorAll(".tx-act.pressed").forEach(function(b){
    b.classList.remove("pressed")});
}
document.addEventListener("pointerup",function(ev){
  clearTxActPressed();
  /* 放開手指當下就執行複製／刪除，不等可能被吃掉的 click；
     就算按下期間列被捲動收合，這一下的意圖也已經確定了 */
  if(txActPress&&ev.pointerId===txActPress.pointerId){
    var press=txActPress;txActPress=null;
    if(Math.hypot(ev.clientX-press.startX,ev.clientY-press.startY)<=24)
      fireTxAct(press.action,press.id);
  }
  endTxSwipe(ev,false);
});
document.addEventListener("pointercancel",function(ev){
  clearTxActPressed();txActPress=null;endTxSwipe(ev,true)});
/* 手指按著滑出按鈕範圍就取消按下狀態（放開也不會觸發 click） */
document.addEventListener("pointerout",function(ev){
  var b=ev.target.closest?ev.target.closest(".tx-act.pressed"):null;
  if(b&&!(ev.relatedTarget&&b.contains(ev.relatedTarget)))b.classList.remove("pressed");
});
/* 捲動明細時把滑開的那筆收起來（capture 才收得到整頁與彈窗的捲動）。
   剛滑開的 450ms 內不收：手指放開時清單常有一點殘餘捲動，
   立刻收合會讓人以為左滑沒反應。 */
document.addEventListener("scroll",function(){
  /* 手指正按著複製／刪除鈕時不要收合，否則按鈕被滑走、這一下就沒了 */
  if(!txSwipe&&!txActPress&&Date.now()-txWrapOpenedAt>450)closeAllTxWraps();
},true);
/* 鍵盤：明細列聚焦時 ← 滑開、→／Esc 收合 */
document.addEventListener("keydown",function(ev){
  var row=ev.target.closest?ev.target.closest(".txwrap>.tx"):null;
  if(!row)return;
  if(ev.key==="ArrowLeft"){ev.preventDefault();closeAllTxWraps(row.parentElement);
    setTxWrapOpen(row.parentElement,true)}
  else if(ev.key==="ArrowRight")setTxWrapOpen(row.parentElement,false);
  else if(ev.key==="Escape"&&row.parentElement.classList.contains("open")){
    setTxWrapOpen(row.parentElement,false);ev.stopImmediatePropagation()}
});

/* ---------------- 行事曆左右滑切換上下月 ----------------
   在月曆格子／月份列上左右滑：左滑下個月、右滑上個月。
   明顯垂直就放給頁面捲動；滑完放開的那一下 click 不算點選日期。 */
var calSwipe=null,calSwipeSuppressUntil=0;
document.addEventListener("touchstart",function(ev){
  if(ui.view!=="calendar"||ev.touches.length!==1){calSwipe=null;return}
  if(!ev.target.closest||!ev.target.closest(".cal-card .cal,.cal-card .monthbar")){
    calSwipe=null;return}
  var t=ev.touches[0];
  calSwipe={x:t.clientX,y:t.clientY};
},{passive:true});
document.addEventListener("touchend",function(ev){
  if(!calSwipe||ui.view!=="calendar")return;
  var t=ev.changedTouches[0],dx=t.clientX-calSwipe.x,dy=t.clientY-calSwipe.y;
  calSwipe=null;
  if(Math.abs(dx)<56||Math.abs(dx)<Math.abs(dy)*1.6)return;
  calSwipeSuppressUntil=Date.now()+400;
  moveCalendarMonth(dx<0?1:-1);
},{passive:true});
document.addEventListener("touchcancel",function(){calSwipe=null},{passive:true});

/* ---------------- 帳戶拖曳排序（編輯模式） ----------------
   按住帳戶列右邊的把手上下拖：被拖的列跟著手指走，同群組其他列
   讓位滑開，放開才把新順序寫回 state.accounts 並存檔；中途取消
   （pointercancel）不動順序。只在同一類型群組內排，旅遊模式置頂
   的主要帳戶沒有把手、不參與。鍵盤聚焦把手後上下方向鍵也能移。
   寫回時只換這組帳戶在 state.accounts 裡原本占的位置，封存／
   置頂／其他群組的帳戶位置不被動到。 */
var accDrag=null;
function applyAccountOrder(ids){
  var slots=[],byId={};
  state.accounts.forEach(function(a,i){
    if(ids.indexOf(a.id)>=0){slots.push(i);byId[a.id]=a}
  });
  if(slots.length!==ids.length)return false;
  var changed=false;
  slots.forEach(function(slot,k){
    if(state.accounts[slot].id!==ids[k])changed=true;
    state.accounts[slot]=byId[ids[k]];
  });
  return changed;
}
function moveAccountBy(id,dir){
  var acc=accountById(id);if(!acc)return;
  var peers=state.accounts.filter(function(a){
    return !a.archived&&a.ledgerId===acc.ledgerId&&
      accountTypeKey(a)===accountTypeKey(acc)});
  var i=peers.indexOf(acc),j=i+dir;
  if(i<0||j<0||j>=peers.length)return;
  var ids=peers.map(function(a){return a.id});
  var tmp=ids[i];ids[i]=ids[j];ids[j]=tmp;
  if(applyAccountOrder(ids))commit({keepScroll:true});
}
document.addEventListener("keydown",function(ev){
  var h=ev.target.closest?ev.target.closest(".acc-drag-handle"):null;
  if(!h)return;
  if(ev.key==="ArrowUp"||ev.key==="ArrowDown"){
    ev.preventDefault();
    moveAccountBy(h.getAttribute("data-id"),ev.key==="ArrowUp"?-1:1);
    /* 重繪後把焦點還給同一個把手，連續按方向鍵不用重新 Tab */
    var nh=document.querySelector(
      '.acc-drag-handle[data-id="'+h.getAttribute("data-id")+'"]');
    if(nh)nh.focus();
  }
});
document.addEventListener("pointerdown",function(ev){
  if(ev.button>0||accDrag)return;
  var handle=ev.target.closest?ev.target.closest(".acc-drag-handle"):null;
  if(!handle)return;
  var row=handle.closest(".accrow");
  var card=row?row.closest("section.card"):null;
  if(!row||!card)return;
  var rows=Array.prototype.slice.call(card.querySelectorAll(".accrow"));
  if(rows.length<2||rows.indexOf(row)<0)return;
  ev.preventDefault(); /* 不讓把手取得焦點引發捲動，拖曳意圖明確 */
  var rects=rows.map(function(r){return r.getBoundingClientRect()});
  accDrag={pointerId:ev.pointerId,handle:handle,row:row,rows:rows,
    startY:ev.clientY,startScrollY:window.scrollY,
    from:rows.indexOf(row),to:rows.indexOf(row),
    height:rects[rows.indexOf(row)].height,
    mids:rects.map(function(r){return r.top+r.height/2}),
    moved:false};
  row.classList.add("acc-dragging");
  document.body.classList.add("acc-dragging");
  rows.forEach(function(r){
    if(r!==row)r.style.transition="transform .18s ease";
  });
  try{handle.setPointerCapture(ev.pointerId)}catch(e){}
  if(navigator.vibrate)try{navigator.vibrate(8)}catch(e){}
});
document.addEventListener("pointermove",function(ev){
  var d=accDrag;
  if(!d||ev.pointerId!==d.pointerId)return;
  ev.preventDefault();
  /* 靠近畫面上下緣自動捲動，長清單不用放開重拖 */
  if(ev.clientY<84)window.scrollBy(0,-14);
  else if(ev.clientY>window.innerHeight-84)window.scrollBy(0,14);
  var dy=ev.clientY-d.startY+(window.scrollY-d.startScrollY);
  if(Math.abs(dy)>3)d.moved=true;
  /* 夾在群組範圍內：不拖出第一列上方／最後一列下方太多 */
  var minDy=d.mids[0]-d.mids[d.from]-d.height/2;
  var maxDy=d.mids[d.rows.length-1]-d.mids[d.from]+d.height/2;
  dy=Math.max(minDy,Math.min(maxDy,dy));
  d.row.style.transform="translateY("+dy+"px)";
  var center=d.mids[d.from]+dy,to=d.from;
  d.mids.forEach(function(mid,i){
    if(i<d.from&&center<mid&&i<to)to=i;
    if(i>d.from&&center>mid&&i>to)to=i;
  });
  if(to!==d.to){
    d.to=to;
    if(navigator.vibrate)try{navigator.vibrate(4)}catch(e){}
  }
  d.rows.forEach(function(r,i){
    if(r===d.row)return;
    var shift=0;
    if(d.from<d.to&&i>d.from&&i<=d.to)shift=-d.height;
    else if(d.from>d.to&&i<d.from&&i>=d.to)shift=d.height;
    r.style.transform=shift?"translateY("+shift+"px)":"";
  });
},{passive:false});
function endAccDrag(cancelled){
  var d=accDrag;if(!d)return;
  accDrag=null;
  document.body.classList.remove("acc-dragging");
  d.rows.forEach(function(r){
    r.style.transform="";r.style.transition="";
    r.classList.remove("acc-dragging");
  });
  if(cancelled||!d.moved||d.to===d.from)return;
  var ids=d.rows.map(function(r){return r.getAttribute("data-acc-id")});
  var movedId=ids.splice(d.from,1)[0];
  ids.splice(d.to,0,movedId);
  if(applyAccountOrder(ids))commit({keepScroll:true});
}
document.addEventListener("pointerup",function(ev){
  if(accDrag&&ev.pointerId===accDrag.pointerId)endAccDrag(false);
});
document.addEventListener("pointercancel",function(ev){
  if(accDrag&&ev.pointerId===accDrag.pointerId)endAccDrag(true);
});

/* ---------------- events ---------------- */
function handleClick(ev){
  /* 左滑放開觸發的 click 不算點按，不要跳進編輯 */
  if(Date.now()<txSwipeSuppressUntil&&ev.target.closest&&ev.target.closest(".txwrap>.tx"))return;
  var el=ev.target.closest("[data-action]");
  if(!el)return;
  var action=el.getAttribute("data-action");
  if(action==="overlay"){
    if(ev.target===el)closeModal();
    return;
  }
  switch(action){
    case "goto":goto(el.getAttribute("data-view"));break;
    case "add-tx":{
      var addPreset={date:el.getAttribute("data-date")||ui.selectedDate,
        type:el.getAttribute("data-type")||"expense"};
      /* 旅遊模式：＋ 預設帳戶帶主要帳戶（幣別跟隨帳戶），
         不切換畫面上方的目前帳本；帳戶屬於別的帳本時，
         這一筆開在該帳戶所屬帳本 */
      if(travelModeOn()){
        var tmAcc=travelModeAccount();
        addPreset.ledgerId=tmAcc.ledgerId;
        addPreset.accountId=tmAcc.id;
      }
      openTxEditor(null,addPreset);
      break}
    case "edit-tx":{
      var txWrapEl=el.closest(".txwrap");
      /* 已滑開時點該列先收合，不進編輯（鍵盤 Enter 仍可編輯） */
      if(txWrapEl&&txWrapEl.classList.contains("open")&&ev.detail>0){
        setTxWrapOpen(txWrapEl,false);break}
      openTxEditor(el.getAttribute("data-id"));break}
    /* 觸控／滑鼠已在 pointerup 執行過（見 fireTxAct），緊接著的 click
       是同一下，不要重複；鍵盤 Enter 沒有 pointer 事件，靠這裡執行 */
    case "tx-copy":
      if(Date.now()-txActFiredAt<700&&
         txActFiredKey==="tx-copy:"+el.getAttribute("data-id"))break;
      doTxCopy(el.getAttribute("data-id"));break;
    case "tx-delete-row":
      if(Date.now()-txActFiredAt<700&&
         txActFiredKey==="tx-delete-row:"+el.getAttribute("data-id"))break;
      doTxDeleteRow(el.getAttribute("data-id"));break;
    case "pick-day":{
      if(Date.now()<calSwipeSuppressUntil)break; /* 左右滑換月放開的那一下不算點選日期 */
      var d=el.getAttribute("data-date");
      ui.selectedDate=d;ui.month=monthKey(d);render({keepScroll:true});break}
    case "month-move":moveCalendarMonth(+el.getAttribute("data-n"));break;
    case "month-today":ui.month=monthKey(todayStr());ui.selectedDate=todayStr();render({keepScroll:true});break;
    case "report-credit":
      pushNav();ui.view="accounts";ui.accountDetail=el.getAttribute("data-id");
      ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;render();
      break;
    case "list-type":ui.listType=el.getAttribute("data-type");render({keepScroll:true});break;
    case "chart-month":ui.chartMonth=addMonths(ui.chartMonth,+el.getAttribute("data-n"));ui.chartDrills={};render({keepScroll:true});break;
    case "chart-kind":ui.chartKind=el.getAttribute("data-kind");ui.chartDrills={};render({keepScroll:true});break;
    case "chart-level":ui.chartLevel=el.getAttribute("data-level");ui.chartDrills={};render({keepScroll:true});break;
    case "chart-drill":{
      var did=el.getAttribute("data-id");
      if(ui.chartLevel!=="parent"){ui.chartLevel="parent";ui.chartDrills[did]=true}
      else if(ui.chartDrills[did])delete ui.chartDrills[did];
      else ui.chartDrills[did]=true;
      render({keepScroll:true});break}
    case "chart-cat-detail":openCategoryDetail(el.getAttribute("data-id"));break;
    case "chart-mode":ui.chartMode=el.getAttribute("data-mode");render();break;
    case "chart-year":ui.chartYear+=+el.getAttribute("data-n");render({keepScroll:true});break;
    case "chart-goto-month":ui.chartMonth=el.getAttribute("data-v");ui.chartMode="month";render();break;
    case "chart-goto-year":ui.chartYear=+el.getAttribute("data-v");ui.chartMode="year";render();break;
    case "close-modal":closeModal();break;
    case "confirm-ok":{
      var cb=confirmCallback;confirmCallback=null;closeModal();
      if(cb)cb();break}
    case "tx-type":setTxType(el.getAttribute("data-type"));break;
    case "tx-cat-open":collectDraft();draft.showCats=true;renderTxEditor();scrollTxSheetTop();break;
    case "tx-cat-back":draft.showCats=false;renderTxEditor();scrollTxSheetTop();break;
    case "tx-more":collectDraft();draft.showMore=!draft.showMore;renderTxEditor();break;
    case "tx-cat":
      draft.categoryId=el.getAttribute("data-id");draft.showCats=false;renderTxEditor();scrollTxSheetTop();
      break;
    case "tx-split-toggle":{
      collectDraft();
      draft.split=!draft.split;
      if(draft.split){
        if(!draft.splits||draft.splits.length<2){
          var totalAmt=evalAmountExpr(draft.amount);
          draft.splits=[
            {id:uid("split"),categoryId:draft.categoryId,accountId:draft.accountId,
              amount:isFinite(totalAmt)&&totalAmt>0?String(round2(totalAmt)):"",note:""},
            {id:uid("split"),categoryId:draft.categoryId,accountId:draft.accountId,
              amount:"",note:""}
          ];
        }
      }else if((draft.splits||[]).length){
        /* 關掉拆帳：整筆分類／帳戶用第一列，拆分列先留著，再打開還在 */
        draft.categoryId=draft.splits[0].categoryId;
        draft.accountId=draft.splits[0].accountId;
      }
      renderTxEditor();break}
    case "tx-split-add":{
      collectDraft();
      var stAdd=splitDraftTotals();
      var lastRow=(draft.splits||[])[(draft.splits||[]).length-1]||{};
      draft.splits.push({id:uid("split"),
        categoryId:lastRow.categoryId||draft.categoryId,
        accountId:lastRow.accountId||draft.accountId,
        amount:(isFinite(stAdd.diffCents)&&stAdd.diffCents>0)
          ?String(stAdd.diffCents/100):"",note:""});
      renderTxEditor();
      /* 捲到清單最下面，讓新增的那一列看得到（計算機關掉後也停在這裡）。
         同步先捲一次，版面定下來後下一幀再捲一次，手機上才不會
         因為高度還沒算完而停在上面；計算機保存的位置也一起更新。 */
      scrollSplitListToBottom();
      var amtInputs=$$(".split-row .split-amt");
      var newAmt=amtInputs[amtInputs.length-1];
      /* 新增一列直接跳計算機輸入這一列金額，不叫手機鍵盤 */
      if(newAmt)openCalculator(newAmt,true);
      if(window.requestAnimationFrame)
        requestAnimationFrame(scrollSplitListToBottom);
      setTimeout(scrollSplitListToBottom,80);
      break}
    case "tx-split-del":{
      collectDraft();
      var delIdx=+el.getAttribute("data-idx");
      if(draft.splits&&draft.splits.length>2)draft.splits.splice(delIdx,1);
      renderTxEditor();break}
    case "tx-split-fill":{
      collectDraft();
      var stFill=splitDraftTotals();
      var rowsFill=draft.splits||[];
      if(rowsFill.length&&isFinite(stFill.diffCents)&&stFill.diffCents!==0){
        var lastFill=rowsFill[rowsFill.length-1];
        var curFill=parseFloat(lastFill.amount);
        var targetFill=(isFinite(curFill)?curFill:0)+stFill.diffCents/100;
        if(targetFill>=0){
          lastFill.amount=String(round2(targetFill));
          var fillInputs=$$(".split-row .split-amt");
          var lastInput=fillInputs[fillInputs.length-1];
          if(lastInput)lastInput.value=lastFill.amount;
          updateSplitSummary();
        }
      }
      break}
    case "tx-save":saveTx();break;
    case "tx-paymethod":
      collectDraft();draft.payMethod=el.getAttribute("data-v");renderTxEditor();break;
    case "tx-advance-toggle":
      collectDraft();draft.advanceOn=!draft.advanceOn;
      if(draft.advanceOn){
        draft.split=false;
        if(!draft.advances||!draft.advances.length)
          draft.advances=[{id:uid("advance"),person:"",amount:"",
            loanEntryId:null}];
      }
      renderTxEditor();break;
    case "tx-advance-add":{
      collectDraft();
      if(!draft.advances)draft.advances=[];
      draft.advances.push({id:uid("advance"),person:"",amount:"",
        loanEntryId:null});
      renderTxEditor();
      /* 新增列直接聚焦對象欄位（捲動位置由彈窗保存機制維持，
         再把新列捲進可視範圍，不跳回最上面） */
      var personInputs=$$(".advance-row .advance-person");
      var newPerson=personInputs[personInputs.length-1];
      if(newPerson){
        newPerson.focus({preventScroll:true});
        if(newPerson.scrollIntoView)
          newPerson.scrollIntoView({block:"nearest"});
      }
      break}
    case "tx-advance-del":{
      collectDraft();
      var advDelIdx=+el.getAttribute("data-idx");
      if(draft.advances&&draft.advances.length>1)
        draft.advances.splice(advDelIdx,1);
      renderTxEditor();break}
    case "tx-refund-toggle":
      collectDraft();draft.refundOn=!draft.refundOn;renderTxEditor();break;
    case "travel-add-tx":
      openTxEditor(null,{accountId:el.getAttribute("data-id"),type:"expense"});break;
    case "travel-add-card":
      openTxEditor(null,{accountId:el.getAttribute("data-id"),type:"expense",
        payMethod:"card"});break;
    case "travel-transfer-in":{
      var travelAcc=accountById(el.getAttribute("data-id"));
      var srcAcc=travelAcc?ledgerAccounts(travelAcc.ledgerId).filter(function(a){
        return !a.archived&&a.type!=="loan"&&a.id!==travelAcc.id})[0]:null;
      openTxEditor(null,{type:"transfer",
        accountId:srcAcc?srcAcc.id:null,toAccountId:el.getAttribute("data-id")});
      break}
    case "travel-add-refund":
      openTravelRefundEditor(null,el.getAttribute("data-id"));break;
    case "travel-card-edit":openTravelCardEditor(el.getAttribute("data-id"));break;
    case "travel-card-settle":openTravelSettleEditor(el.getAttribute("data-id"));break;
    case "travel-settle-save":saveTravelSettle();break;
    case "travel-card-unsettle":{
      var unsettleEntry=travelEntryById(el.getAttribute("data-id"));
      if(unsettleEntry)confirmModal("取消這筆結算？",
        "結算生成的本金與手續費紀錄會刪除，信用卡扣款還原，這筆回到待結算清單。代墊應收也會回到估算金額。",
        "取消結算",function(){
          unsettleTravelCard(unsettleEntry);
          commit({keepScroll:true});toast("已取消結算，回到待結算清單");
        });
      break}
    case "travel-refund-edit":openTravelRefundEditor(el.getAttribute("data-id"));break;
    case "travel-refund-save":saveTravelRefund();break;
    case "travel-refund-receive":openTravelReceiveEditor(el.getAttribute("data-id"));break;
    case "travel-receive-save":saveTravelReceive();break;
    case "travel-refund-unreceive":{
      var unrecvEntry=travelEntryById(el.getAttribute("data-id"));
      if(unrecvEntry)confirmModal("取消退稅入帳？",
        "入帳生成的收入紀錄會刪除，這筆回到待退稅清單。",
        "取消入帳",function(){
          unreceiveTravelRefund(unrecvEntry);
          commit({keepScroll:true});toast("已取消入帳，回到待退稅清單");
        });
      break}
    case "travel-entry-delete":{
      var delEntry=travelEntryById(el.getAttribute("data-id"));
      if(delEntry)confirmModal("刪除這筆旅遊紀錄？",
        (delEntry.kind==="card"
          ?"刷卡 "+fmtMoney(delEntry.foreignAmount,delEntry.currency)+
           (delEntry.status==="settled"?"（已結算，本金與手續費紀錄會一起刪除）":"（待結算）")+
           (travelAdvances(delEntry).length
             ?"，代墊 "+advanceRowsDetailLabel(travelAdvances(delEntry),
                 delEntry.currency)+" 的信用應收也會一起刪除":"")
          :"退稅 "+fmtMoney(delEntry.foreignAmount,delEntry.currency)+
           (delEntry.status==="received"?"（已入帳，收入紀錄會一起刪除）":"（待退稅）"))+
        "。刪除後無法復原。",
        "刪除",function(){
          deleteTravelEntry(delEntry);
          closeModal();
          commit({keepScroll:true});toast("已刪除");
        },true);
      break}
    case "travel-goto":
      closeModal();pushNav();ui.view="accounts";
      ui.accountDetail=el.getAttribute("data-id")||null;
      ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;render();
      break;
    case "travel-advance-person":
      pushNav();ui.view="accounts";ui.accountDetail=el.getAttribute("data-id");
      ui.loanPerson=el.getAttribute("data-v");ui.loanPlanId=null;render();
      break;
    case "travel-new-account":
      openAccountEditor(null,{type:"travel",name:"旅遊",currency:"JPY"});break;
    case "tx-delete":{
      var txId=draft.id;
      var delTxAdv=txAdvances(state.transactions.filter(function(t){
        return t.id===txId})[0]);
      confirmModal("刪除這筆紀錄？",
        (draft.split?"這是拆帳紀錄，整組拆分列會一起刪除。":"")+
        (delTxAdv.length?"含代墊 "+
          advanceRowsDetailLabel(delTxAdv,draft.currency)+
          " 的信用應收也會一起刪除。":"")+
        "刪除後會同步到雲端，無法復原。","刪除",function(){
        cleanupTxTravelLinks(state.transactions.filter(function(t){
          return t.id===txId})[0]);
        state.transactions=state.transactions.filter(function(t){return t.id!==txId});
        commit({scrollY:modalReturnScrollY||0});toast("已刪除");
      },true);break}
    case "edit-account":openAccountEditor(el.getAttribute("data-id"));break;
    case "account-edit-toggle":ui.accountEdit=!ui.accountEdit;render({keepScroll:true});break;
    case "account-detail":ui.accountDetail=el.getAttribute("data-id");ui.accountMonth=null;render();break;
    case "account-back":
      if(!popNav()){ui.accountDetail=null;ui.accountMonth=null;render()}
      break;
    case "account-month":ui.accountMonth=el.getAttribute("data-v");render();break;
    case "account-month-shift":
      ui.accountMonth=addMonths(ui.accountMonth||currentPeriodKey(),+el.getAttribute("data-n"));
      render({keepScroll:true});break;
    case "account-month-back":ui.accountMonth=null;render();break;
    case "loan-new-account":
      openAccountEditor(null,{type:"loan",name:"信用"});break;
    case "loan-person":
      pushNav();ui.loanPerson=el.getAttribute("data-v");ui.loanPlanId=null;render();break;
    case "loan-person-back":
      if(!popNav()){ui.loanPerson=null;ui.loanPlanId=null;render()}
      break;
    case "loan-person-rename":{
      var renameAcc=accountById(ui.accountDetail);
      if(renameAcc&&ui.loanPerson)openLoanRename(renameAcc,ui.loanPerson);
      break}
    case "loan-rename-save":{
      if(!loanDraft||!loanDraft.renameFrom)break;
      var newName=(formVal("loanRename")||"").trim();
      if(!newName){toast("請輸入新名字");break}
      var fromName=loanDraft.renameFrom,renameAccId=loanDraft.accountId;
      (state.loans||[]).forEach(function(e){
        if(e.accountId===renameAccId&&e.person===fromName){
          e.person=newName;e.updatedAt=Date.now();
          var acc2=accountById(e.accountId);
          if(acc2)syncLoanTx(e,acc2);
        }
      });
      (state.loanPlans||[]).forEach(function(pl){
        if(pl.accountId===renameAccId&&pl.person===fromName)pl.person=newName;
      });
      ui.loanPerson=newName;loanDraft=null;closeModal();
      commit({scrollY:modalReturnScrollY||0});
      toast("已改名為「"+newName+"」");
      break}
    case "loan-new":
      openLoanEditor(ui.accountDetail,{kind:el.getAttribute("data-kind"),
        person:el.getAttribute("data-v")||ui.loanPerson||""});
      break;
    case "loan-kind":
      collectLoanDraft();loanDraft.kind=el.getAttribute("data-kind");
      if(loanDraft.kind==="borrow"&&!loanDraft.entryId)loanDraft.cashAccountId="";
      if(loanDraft.kind!=="borrow"&&!loanDraft.cashAccountId){
        var loanAcc2=accountById(loanDraft.accountId);
        if(loanAcc2)loanDraft.cashAccountId=(loanCashAccounts(loanAcc2)[0]||{}).id||"";
      }
      renderLoanEditor();break;
    case "loan-fill-full":{
      collectLoanDraft();
      loanDraft.amount=el.getAttribute("data-v")||"";
      if(el.getAttribute("data-settle"))
        loanDraft.settleAmount=el.getAttribute("data-settle");
      if(el.getAttribute("data-settle-cur"))
        loanDraft.settleCurrency=el.getAttribute("data-settle-cur");
      renderLoanEditor();
      break}
    case "loan-save":saveLoanEntry();break;
    case "loan-entry-edit":
      openLoanEditor(ui.accountDetail,{entryId:el.getAttribute("data-id")});break;
    case "loan-entry-delete":deleteLoanEntry();break;
    case "loan-goto":
      closeModal();pushNav();ui.view="accounts";
      ui.accountDetail=el.getAttribute("data-id")||null;
      ui.loanPerson=null;ui.loanPlanId=null;render();
      break;
    case "loan-plan-new":
      openLoanPlanEditor(ui.accountDetail,null,
        {person:el.getAttribute("data-v")||ui.loanPerson||""});
      break;
    case "loan-plan":
      pushNav();ui.loanPlanId=el.getAttribute("data-id");render();break;
    case "loan-plan-back":
      if(!popNav()){ui.loanPlanId=null;render()}
      break;
    case "loan-plan-edit":
      openLoanPlanEditor(ui.accountDetail,el.getAttribute("data-id"));break;
    case "loan-plan-direction":
      collectPlanDraft();planDraft.direction=el.getAttribute("data-v");
      renderLoanPlanEditor();break;
    case "loan-plan-save":saveLoanPlan();break;
    case "loan-plan-delete":deleteLoanPlan();break;
    case "loan-plan-pay":{
      var payPlan=loanPlanById(el.getAttribute("data-id"));
      if(payPlan){
        var paySt=loanPlanStatus(payPlan);
        if(paySt.next)openLoanEditor(payPlan.accountId,{
          kind:payPlan.direction==="owed"?"collect":"repay",
          person:payPlan.person,amount:paySt.next.payment,
          date:todayStr(),planId:payPlan.id,
          installmentNo:paySt.next.no,
          principalPart:paySt.next.principal,
          interestPart:paySt.next.interest,
          cashAccountId:payPlan.cashAccountId||undefined
        });
      }
      break}
    case "unarchive-account":{
      var unAcc=accountById(el.getAttribute("data-id"));
      if(unAcc){
        unAcc.archived=false;
        commit({keepScroll:true});
        toast("「"+unAcc.name+"」已移出封存，回到帳戶列表囉");
      }
      break}
    case "setting-goto":goto(el.getAttribute("data-view"));break;
    case "setting-back":
      if(!popNav()){ui.view="more";ui.settingSel=null;render()}
      break;
    case "inv-account":
      ui.investAccountId=el.getAttribute("data-id");ui.investSymbol=null;render();break;
    case "inv-back":ui.investAccountId=null;ui.investSymbol=null;render();break;
    case "inv-holding":
      ui.investSymbol=el.getAttribute("data-symbol");render();break;
    case "inv-back-holdings":ui.investSymbol=null;render();break;
    case "inv-new-account":openAccountEditor(null,{type:"investment"});break;
    case "inv-trade-new":
      openStockTradeEditor(el.getAttribute("data-kind"),ui.investAccountId,ui.investSymbol,null);
      break;
    case "inv-trade-edit":{
      var editTrade=(state.investments||[]).filter(function(x){
        return x.id===el.getAttribute("data-id")})[0];
      if(editTrade)openStockTradeEditor(editTrade.kind,editTrade.accountId,
        editTrade.symbol,editTrade.id);
      break}
    case "inv-trade-delete":deleteStockTrade(el.getAttribute("data-id"));break;
    case "inv-trade-save":saveStockTrade();break;
    case "inv-recalc-fee":
      if(invCtx){invCtx.feeEdited=false;invCtx.taxEdited=false;updateInvForm()}
      break;
    case "inv-price-save":{
      var priceAcc=accountById(ui.investAccountId);
      var newPrice=parseFloat((document.getElementById("invCurrentPrice")||{}).value);
      if(priceAcc&&ui.investSymbol&&newPrice>0){
        setStoredStockPrice(ui.investSymbol,priceAcc.currency,newPrice,{source:"manual"});
        commit({keepScroll:true});
        toast(ui.investSymbol+" 現價已更新，市值重新計算 📈");
      }else toast("請輸入大於 0 的現價");
      break}
    case "inv-goto-trade":
      closeModal();pushNav();ui.view="investment";
      ui.investAccountId=el.getAttribute("data-id")||null;ui.investSymbol=null;render();
      break;
    case "inv-settings-save":{
      var feeCfg=readFeeFields("invSet");
      if(!feeCfg){toast("手續費設定有欄位不正確，請檢查費率、折扣與最低手續費");break}
      var holidayText=(document.getElementById("invHolidays")||{}).value||"";
      var holidays=holidayText.split(/[\s,，;；]+/).map(function(x){return x.trim()})
        .filter(Boolean);
      var badHoliday=holidays.filter(function(d){
        return !/^\d{4}-\d{2}-\d{2}$/.test(d)||fmtDate(parseDate(d))!==d});
      if(badHoliday.length){
        toast("假日清單有日期格式不正確："+badHoliday[0]+"（要用 YYYY-MM-DD）");break}
      state.settings.investmentFees=feeCfg;
      state.settings.settlementHolidays=Array.from(new Set(holidays)).sort();
      commit({keepScroll:true});
      toast("投資設定已儲存，之後買賣會依新的方式計算手續費 📈");
      break}
    case "inv-prices-refresh":fetchAutoStockPrices({manual:true});break;
    case "inv-download-workflow":downloadWorkflowFile();break;
    case "inv-download-symbols":downloadSymbolsFile();break;
    case "edit-ledger":openLedgerEditor(el.getAttribute("data-id"));break;
    case "edit-category":openCategoryEditor(el.getAttribute("data-id"),
        {parentId:el.getAttribute("data-parent"),type:el.getAttribute("data-type")});break;
    case "edit-budget":openBudgetEditor(el.getAttribute("data-id"),el.getAttribute("data-cat"));break;
    case "edit-recurring":openRecurringEditor(el.getAttribute("data-id"));break;
    case "form-save":saveForm();break;
    case "form-delete":deleteForm();break;
    case "rec-check":{
      var auto=generateAutoEntries();
      if(auto.total>0){commit();toast("已自動補齊 "+auto.total+" 筆"+
        (auto.loan?"（含信用計畫 "+auto.loan+" 期）":""))}
      else toast("沒有到期項目");
      break}
    case "export-csv":exportCSV();break;
    case "export-json":exportJSON();break;
    case "import-json":{var fi=$("#importFile");if(fi)fi.click();break}
    case "import-csv":{var cf=$("#csvImportFile");if(cf)cf.click();break}
    case "csv-import-confirm":confirmCsvImport();break;
    case "rates-online":updateRatesOnline();break;
    case "rates-save":{
      var bad=false;
      $$("[data-rate]").forEach(function(inp){
        var v=parseFloat(inp.value);
        if(v>0)state.rates[inp.getAttribute("data-rate")]=v;else bad=true;
      });
      commit({keepScroll:true});toast(bad?"部分匯率不正確，已略過":"匯率已儲存");break}
    case "sync-connect":connectDrive();break;
    case "sync-disconnect":disconnectDrive();break;
    case "sync-now":uploadToDrive({manual:true,force:false});break;
    case "sync-download":downloadFromDrive();break;
    case "clientid-save":{
      var cid=($("#clientIdInput")||{}).value||"";
      state.settings.clientId=cid.trim();userEditedSinceLoad=true;saveLocal();render({keepScroll:true});
      toast(cid.trim()?"Client ID 已儲存，按「連接 Google Drive」開始":"Client ID 已清除");
      break}
    case "sync-mode-save":{
      var mode=(document.querySelector('input[name="syncMode"]:checked')||{}).value||"auto";
      var mins=parseInt(($("#intervalMin")||{}).value,10);
      state.settings.syncMode=mode;
      if(mins>=1&&mins<=60)state.settings.intervalMin=mins;
      userEditedSinceLoad=true;saveLocal();restartIntervalTimer();render({keepScroll:true});
      toast(mode==="auto"?"已改為每次動作自動儲存":mode==="interval"?"已改為每 "+state.settings.intervalMin+" 分鐘定時儲存":"已改為手動儲存");
      scheduleSync();break}
    case "conflict-local":
      pendingRemote=null;closeModal();uploadToDrive({manual:true,force:true});break;
    case "conflict-remote":{
      var remote=pendingRemote;pendingRemote=null;closeModal();
      if(remote)applyRemote(remote,state.settings.lastDriveModifiedTime);
      break}
    case "conflict-backup":exportJSON();break;
    case "game-tab":closeModal();ui.view="game";ui.gameTab=el.getAttribute("data-tab");
      if(ui.gameTab==="shop")ui.gameShopPage="menu";
      ui.gameSpeech=null;ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;render();break;
    case "game-shop-page":
      closeModal();ui.view="game";ui.gameTab="shop";
      ui.gameShopPage=el.getAttribute("data-page")||"menu";
      ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;render();break;
    case "game-shop-cycle":{
      var skind=el.getAttribute("data-kind"),sdir=+el.getAttribute("data-dir")||1;
      if(skind==="cat"){
        var catKeys=SHOP_CATS.map(function(c){return c[0]});
        var ci=Math.max(0,catKeys.indexOf(ui.gameCat));
        ui.gameCat=catKeys[(ci+sdir+catKeys.length)%catKeys.length];
      }else{
        var themeKeys=[-1];
        for(var ti2=0;ti2<HIDDEN_THEME;ti2++)themeKeys.push(ti2);
        var thi=themeKeys.indexOf(ui.gameTheme);if(thi<0)thi=0;
        ui.gameTheme=themeKeys[(thi+sdir+themeKeys.length)%themeKeys.length];
      }
      ui.gameShopLimit=60;render({keepScroll:true});break}
    case "game-shop-picker":openShopFilterModal(el.getAttribute("data-kind"));break;
    case "game-room":{
      var gr=el.getAttribute("data-room");
      closeModal();
      if(roomUnlocked(gr)){ui.view="game";ui.gameRoom=gr;ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;ui.gameTab="room";render()}
      else{ui.view="game";ui.gameTab="shop";ui.gameShopPage="carpenter";render();toast("增建在木工店用金幣購買 🏡")}
      break}
    case "game-location":openLocationModal();break;
    case "game-room-cycle":{
      var rdir=+el.getAttribute("data-dir")||1;
      var unlocked=GAME_ROOMS.filter(function(r){return roomUnlocked(r.id)});
      if(unlocked.length<2){openLocationModal();break}
      var ri=0;
      unlocked.forEach(function(r,i){if(r.id===ui.gameRoom)ri=i});
      ui.view="game";ui.gameTab="room";
      ui.gameRoom=unlocked[(ri+rdir+unlocked.length)%unlocked.length].id;
      ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;ui.gameSpeech=null;
      render();break}
    case "game-cam":rotateCam3D(+el.getAttribute("data-dir")||1);break;
    case "game-cam-reset":resetCam3D();break;
    case "game-tray":openTrayModal();break;
    case "game-care":careCat(el.getAttribute("data-kind"));break;
    case "game-deselect":exitFurnitureEdit();break;
    case "game-cancel-move":cancelFurnitureEdit();break;
    case "game-pet":petCat();break;
    case "game-place":{
      var pit=gameItem(el.getAttribute("data-id"));
      if(pit&&ownedCount(pit.id)-totalPlacedOf(pit.id)>0&&placeItem(ui.gameRoom,pit)){
        closeModal();ui.view="game";ui.gameTab="room";
        commit();toast("擺好了，圓形選單可以移動和旋轉 🐾");
      }
      break}
    case "game-place-modal":{
      var mit=gameItem(el.getAttribute("data-id"));
      closeModal();ui.view="game";ui.gameTab="room";
      if(mit&&placeItem(ui.gameRoom,mit)){commit();toast("擺好了，圓形選單可以移動和旋轉 🐾")}
      else render();
      break}
    case "game-apply-surface":{
      var sit=gameItem(el.getAttribute("data-id"));
      if(sit&&sit.surface){
        var targetRoom=ui.gameRoom,note="換好了，房間煥然一新 ✨";
        if(targetRoom==="garden"&&sit.surface==="wall"){
          targetRoom="main";note="庭院沒有牆，牆紙先套到主房間囉";
        }
        game().surfaces[targetRoom][sit.surface]=sit.id;
        closeModal();ui.view="game";ui.gameTab="room";ui.gameRoom=targetRoom;
        commit();toast(note);
      }
      break}
    case "game-surface":openSurfacePicker(el.getAttribute("data-kind"));break;
    case "game-wainscot":{
      var wv=el.getAttribute("data-value");
      if(wv==="default"||wv==="none"||/^#[0-9a-f]{6}$/i.test(wv||"")){
        game().surfaces[ui.gameRoom].wainscot=wv;
        commit();openSurfacePicker("wall");
        toast(wv==="none"?"腰板拿掉了，壁紙貼滿整面牆 ✨":"腰板換好了 ✨");
      }
      break}
    case "game-door-decor":{
      var ddId=el.getAttribute("data-id")||null;
      if(ddId&&!ownedCount(ddId))break;
      game().doorDecor.main=ddId;
      closeModal();ui.view="game";ui.gameTab="room";ui.gameRoom="main";
      commit();
      toast(ddId?"門上掛飾換好了 🚪":"門掛飾收回背包了");
      break}
    case "game-shop-surface":
      closeModal();ui.view="game";ui.gameTab="shop";ui.gameShopPage="furniture";
      ui.gameTheme=-1;ui.gameCat="surface";ui.gameSearch="";ui.gameShopLimit=60;render();break;
    case "game-item":openItemModal(el.getAttribute("data-id"));break;
    case "game-buy":buyItem(el.getAttribute("data-id"));break;
    case "game-gacha":gacha();break;
    case "toggle-fullscreen":toggleFullscreen();break;
    case "install-app":installApp();break;
    case "app-theme":{
      var themeId=el.getAttribute("data-theme");
      if(APP_THEMES.some(function(t){return t.id===themeId})){
        state.settings.appTheme=themeId;
        /* 夜晚深色直接切到深色模式，模式按鈕也一起更新 */
        if(themeId==="night")state.settings.appThemeMode="dark";
        applyAppTheme();
        commit({keepScroll:true});
      }
      break}
    case "app-theme-mode":{
      var themeMode=el.getAttribute("data-mode");
      if(["system","light","dark"].indexOf(themeMode)>=0){
        state.settings.appThemeMode=themeMode;
        applyAppTheme();
        commit({keepScroll:true});
      }
      break}
    case "game-shop-theme":{
      var resetTheme=el.getAttribute("data-reset")==="1";
      closeModal();
      ui.gameTheme=+el.getAttribute("data-theme");ui.gameShopLimit=60;ui.view="game";ui.gameTab="shop";
      ui.gameShopPage="furniture";
      if(resetTheme){ui.gameCat="all";ui.gameSearch=""}
      render(resetTheme?undefined:{keepScroll:true});break}
    case "game-shop-cat":
      closeModal();
      ui.gameCat=el.getAttribute("data-cat");ui.gameShopLimit=60;render({keepScroll:true});break;
    case "game-shop-more":{
      var sy=window.scrollY;ui.gameShopLimit+=60;render();window.scrollTo(0,sy);break}
    case "game-catalog-theme":
      ui.gameCatalogTheme=+el.getAttribute("data-theme");render();break;
    case "game-claim-task":{
      var tid=el.getAttribute("data-id");
      var task=dailyTasks().filter(function(t){return t.id===tid})[0];
      if(task&&task.done&&!task.claimed){
        var g1=game();g1.coins+=task.coins;g1.tickets+=task.tickets;
        g1.tasksClaimed.push(tid);
        var y1=window.scrollY;commit();window.scrollTo(0,y1);
        toast("任務完成！+"+task.coins+"🪙"+(task.tickets?" +"+task.tickets+"🎟️":"")+" 🐾");
      }
      break}
    case "game-claim-wish":{
      var wish=wishInfo();
      if(wish.done){
        var g2=game();g2.coins+=200;g2.tickets+=5;g2.hearts+=3;
        g2.wishClaimedMonth=wish.month;
        ui.gameSpeech="願望實現了！謝謝你幫我把房間變成喜歡的樣子 💗";
        var y2=window.scrollY;commit();window.scrollTo(0,y2);
        toast("芋圓的願望達成！+200🪙 +5🎟️ 💗+3");
      }
      break}
    case "game-claim-savings":{
      var g3=game(),tier=savingsTier(),unclaimed=tier-g3.savingsTierClaimed;
      if(unclaimed>0){
        g3.coins+=unclaimed*30;g3.savingsTierClaimed=tier;
        var y3=window.scrollY;commit();window.scrollTo(0,y3);
        toast("存錢里程碑達成！+"+(unclaimed*30)+"🪙，有感存錢 💰");
      }
      break}
    case "game-unlock":{
      var roomId=el.getAttribute("data-room"),pay=el.getAttribute("data-pay");
      var rdef=roomDef(roomId),g4=game();
      if(pay==="coins"){
        if(g4.coins<rdef.coinCost){toast("金幣不夠擴建");break}
        g4.coins-=rdef.coinCost;
      }else{
        toast("增建要用金幣購買喔");break;
      }
      if(!roomUnlocked(roomId))g4.roomsUnlocked.push(roomId);
      ui.view="game";ui.gameRoom=roomId;ui.gameTab="room";ui.gameSel=null;ui.gameEdit=false;
      ui.gameSpeech="新空間解鎖了！快來幫我佈置"+rdef.name+"喵 🎉";
      closeModal();commit();
      toast("🎉 解鎖【"+rdef.name+"】！可以擺 "+rdef.cap+" 件家具");
      break}
    case "game-expand-main":{
      var g5=game(),lv5=mainRoomLv();
      if(lv5>=ROOM_EXPAND_COSTS.length){toast("主房間已經擴到最大囉");break}
      var cost5=ROOM_EXPAND_COSTS[lv5];
      if(g5.coins<cost5){toast("金幣不夠擴建主房間");break}
      g5.coins-=cost5;
      g5.roomSizeLv=lv5+1;
      /* 鏡頭重新取景涵蓋新大小，不沿用擴建前的距離/平移 */
      if(typeof savedRoomCams!=="undefined")delete savedRoomCams.main;
      ui.view="game";ui.gameRoom="main";ui.gameTab="room";ui.gameSel=null;ui.gameEdit=false;
      ui.gameSpeech="房間變大了！新空間在右邊和前方，舊家具都還在原位喵 🎉";
      closeModal();commit();
      toast("🎉 主房間擴大到 "+roomGridSize("main")+"×"+roomGridSize("main")+
        " 格！可以擺 "+roomCap("main")+" 件家具");
      break}
    case "game-rotate":
    case "game-flip":{
      var f1=findPlaced(ui.gameSel);
      if(!f1)break;
      var rit=gameItem(f1.entry.id);
      if(rit.cat==="wall"){
        /* 牆面家具旋轉 90 度 = 換到另一面牆 */
        var twall=(f1.entry.wall||0)?0:1,tslot=f1.entry.slot||0,slotOrder=[tslot,0,1,2,3],placedOk=false;
        for(var si=0;si<slotOrder.length;si++){
          var candSlot=slotOrder[si];
          var occupied=placedInRoom(f1.room).some(function(p){
            if(p.uid===ui.gameSel)return false;
            var pit3=gameItem(p.id);
            return pit3&&pit3.cat==="wall"&&(p.wall||0)===twall&&(p.slot||0)===candSlot;
          });
          if(!occupied){f1.entry.wall=twall;f1.entry.slot=candSlot;placedOk=true;break}
        }
        if(!placedOk){toast("另一面牆掛滿了，先收回一件吧");break}
        game().lastPlaceDate=todayStr();commitPlaced(f1.entry);
      }else{
        var newRot=(entryRot(f1.entry,rit)+1)%4;
        var newSize=newRot%2?{fw:rit.fd,fd:rit.fw}:{fw:rit.fw,fd:rit.fd};
        var oldSize=effSize(rit,f1.entry);
        var ccx=f1.entry.x+oldSize.fw/2,ccy=f1.entry.y+oldSize.fd/2;
        var baseX=Math.round(ccx-newSize.fw/2),baseY=Math.round(ccy-newSize.fd/2);
        var offsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1],[-2,0],[2,0],[0,-2],[0,2]];
        var spot=null;
        for(var oi=0;oi<offsets.length;oi++){
          var ox2=Math.max(0,Math.min(8-newSize.fw,baseX+offsets[oi][0]));
          var oy2=Math.max(0,Math.min(8-newSize.fd,baseY+offsets[oi][1]));
          if(canPlaceAt(f1.room,rit,ox2,oy2,ui.gameSel,newSize)){spot={x:ox2,y:oy2};break}
        }
        if(!spot){toast("旁邊太擠了，轉不過去，先移開一點吧");break}
        f1.entry.x=spot.x;f1.entry.y=spot.y;f1.entry.rot=newRot;
        f1.entry.flip=rit.arch==="rug"?newRot%2===1:newRot===2;
        game().lastPlaceDate=todayStr();commitPlaced(f1.entry);
      }
      break}
    case "game-unplace":{
      var f2=findPlaced(ui.gameSel);
      if(f2){
        var arr=game().placed[f2.room];
        game().placed[f2.room]=arr.filter(function(p){return p.uid!==ui.gameSel});
        ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;commit();toast("已收回背包");
      }
      break}
    case "game-nudge":{
      var f3=findPlaced(ui.gameSel);
      if(!f3)break;
      var nit=gameItem(f3.entry.id);
      var ndx=+el.getAttribute("data-dx"),ndy=+el.getAttribute("data-dy");
      if(nit.cat==="wall"){
        var nwall=f3.entry.wall||0,nslot=f3.entry.slot||0;
        if(ndx)nslot=Math.max(0,Math.min(3,nslot+ndx));
        if(ndy)nwall=ndy>0?1:0;
        var taken=placedInRoom(f3.room).some(function(p){
          if(p.uid===ui.gameSel)return false;
          var pit2=gameItem(p.id);
          return pit2&&pit2.cat==="wall"&&(p.wall||0)===nwall&&(p.slot||0)===nslot;
        });
        if(taken){toast("那個位置已經掛了東西囉");break}
        f3.entry.wall=nwall;f3.entry.slot=nslot;
        game().lastPlaceDate=todayStr();commitPlaced(f3.entry);
      }else{
        var nsz=effSize(nit,f3.entry);
        var nx=Math.max(0,Math.min(8-nsz.fw,f3.entry.x+ndx));
        var ny=Math.max(0,Math.min(8-nsz.fd,f3.entry.y+ndy));
        if(nx===f3.entry.x&&ny===f3.entry.y)break;
        if(!canPlaceAt(f3.room,nit,nx,ny,ui.gameSel,nsz)){toast("那裡已經有家具囉");break}
        f3.entry.x=nx;f3.entry.y=ny;
        game().lastPlaceDate=todayStr();commitPlaced(f3.entry);
      }
      break}
    case "reset-all":
      confirmModal("清除全部資料？","所有帳本、紀錄、帳戶、預算與小屋進度都會被清除，雲端那份也會在下次同步時被覆蓋。建議先匯出 JSON 備份。","我了解，繼續",function(){
        confirmModal("真的要清除嗎？","這是最後確認，清除後無法復原。","清除全部",function(){
          var cid=state.settings.clientId;
          var keepTheme={appTheme:state.settings.appTheme,
            appThemeMode:state.settings.appThemeMode,
            appThemeColor:state.settings.appThemeColor};
          state=seedState();state.settings.clientId=cid;
          Object.assign(state.settings,keepTheme);applyAppTheme();
          ui.view="game";ui.gameTab="room";ui.navStack=[];ui.month=monthKey(todayStr());ui.chartMonth=currentPeriodKey();
          ui.selectedDate=todayStr();ui.accountDetail=null;ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;ui.chartDrills={};
          ui.investAccountId=null;ui.investSymbol=null;
          commit();toast("已清除，重新開始");
        },true);
      },true);break;
  }
}
document.addEventListener("click",function(ev){
  /* 單一動作出錯只跳提示並重繪，不讓整頁變成點什麼都沒反應 */
  try{handleClick(ev)}
  catch(e){
    if(window.console)console.warn(e);
    try{toast("剛才那個操作失敗了 😿 "+String(e&&e.message||e))}catch(e2){}
    try{render({keepScroll:true})}catch(e3){}
  }
});
document.addEventListener("change",function(ev){
  var el=ev.target;
  if((el.id==="loanCash"||el.id==="loanCurrency"||
      el.id==="loanSettleCurrency"||el.id==="loanPerson")&&loanDraft){
    /* 信用編輯器：換帳戶／對象／幣別就重繪，金額幣別與
       未結清欠款、全部收回金額跟著更新 */
    collectLoanDraft();
    if(el.id==="loanCash")loanDraft.settleAmount="";
    if(el.id==="loanPerson"){
      /* 延後重繪：使用者可能是打完名字直接點金額開計算機，
         立刻重繪會吃掉那一下點擊；計算機開著就先不重繪 */
      setTimeout(function(){
        if(loanDraft&&!document.getElementById("calcRoot"))
          renderLoanEditor();
      },300);
    }else renderLoanEditor();
  }else if(el.id==="ledgerSelect"){
    state.settings.activeLedgerId=el.value;
    ui.navStack=[];ui.accountDetail=null;ui.accountMonth=null;ui.accountEdit=false;ui.loanPerson=null;ui.loanPlanId=null;
    ui.investAccountId=null;ui.investSymbol=null;
    commit();
    toast("已切換到「"+activeLedger().name+"」，帳戶只顯示這個帳本的");
  }else if(el.getAttribute&&el.getAttribute("data-change")==="travel-mode-toggle"){
    if(el.checked){
      var tmSel=document.querySelector('[data-change="travel-account-select"]');
      var tmTarget=enableTravelMode(tmSel?tmSel.value:travelModeDefaultAccountId());
      commit({keepScroll:true});
      if(tmTarget)toast("旅遊模式開啟 ✈️ 按 ＋ 預設用「"+tmTarget.name+
        "」（"+tmTarget.currency+"）記一筆");
      else toast("先新增旅遊帳戶，才能開啟旅遊模式");
    }else{
      disableTravelMode();
      commit({keepScroll:true});
      toast("已結束旅遊模式，＋恢復原本的預設帳戶 🐾");
    }
  }else if(el.getAttribute&&el.getAttribute("data-change")==="travel-account-select"){
    var tmPicked=setTravelModeAccount(el.value);
    commit({keepScroll:true});
    if(tmPicked&&travelModeOn())
      toast("主要帳戶改成「"+tmPicked.name+"」（"+tmPicked.currency+
        "），按 ＋ 預設用它記一筆 ✈️");
  }else if(el.id==="listMonth"){
    ui.listMonth=el.value;render({keepScroll:true});
  }else if(el.getAttribute&&el.getAttribute("data-change")==="date-setting"){
    var dkey=el.getAttribute("data-key");
    if(dkey==="monthStartDay")
      state.settings.monthStartDay=Math.min(28,Math.max(1,parseInt(el.value,10)||1));
    else if(dkey==="weekStartDay"){
      var wv=parseInt(el.value,10);
      state.settings.weekStartDay=(wv>=0&&wv<=6)?wv:0;
    }else if(dkey==="monthStartAdjust")
      state.settings.monthStartAdjust=["none","early","late"].indexOf(el.value)>=0?el.value:"none";
    ui.chartMonth=currentPeriodKey();ui.listMonth="all";
    ui.accountMonth=null;ui.chartDrills={};
    commit({keepScroll:true});
    toast("日期設定已儲存，目前這一期是 "+periodLabel(ui.chartMonth)+
      (dkey==="weekStartDay"?"":"（行事曆維持自然月）"));
  }else if(el.getAttribute&&el.getAttribute("data-change")==="rec-toggle"){
    var r=state.recurring.filter(function(x){return x.id===el.getAttribute("data-id")})[0];
    if(r){r.active=el.checked;commit();toast(r.active?"週期收支已啟用":"週期收支已暫停")}
  }else if(el.getAttribute&&el.getAttribute("data-change")==="auto-fullscreen-toggle"){
    state.settings.autoFullscreen=!!el.checked;
    commit({keepScroll:true});
    if(el.checked){
      if(!fullscreenSupported()&&!isFullscreenNow())
        toast("這個瀏覽器不支援全螢幕（iPhone Safari 就是這樣），請改用加入主畫面 📲");
      else{
        /* 這次開啟也算：下一次點按就進全螢幕，先讓使用者試到效果 */
        autoFullscreenDone=false;
        armAutoFullscreen();
        toast("已開啟自動全螢幕：點按畫面任何處就會進入全螢幕 ✨");
      }
    }else{
      disarmAutoFullscreen();
      toast("已關閉自動全螢幕");
    }
  }else if(el.getAttribute&&el.getAttribute("data-change")==="auto-prices-toggle"){
    state.settings.autoStockPrices=!!el.checked;
    if(el.checked&&autoPriceDataReady()){
      applyAutoStockPrices();commit({keepScroll:true});
      toast("股價自動更新已開啟，收盤價涵蓋 "+autoPriceState.covered+" 檔持股 📈");
    }else{
      commit({keepScroll:true});
      if(el.checked)fetchAutoStockPrices({manual:true});
      else toast("股價自動更新已關閉，現價維持目前數值");
    }
  }else if(el.id==="wainscotColor"){
    if(/^#[0-9a-f]{6}$/i.test(el.value||"")){
      game().surfaces[ui.gameRoom].wainscot=el.value;
      commit();openSurfacePicker("wall");
      toast("腰板換成自訂顏色 ✨");
    }
  }else if(el.id==="appThemeColor"){
    state.settings.appTheme="custom";
    state.settings.appThemeColor=normalizeThemeColor(el.value);
    applyAppTheme();
    commit({keepScroll:true});
    toast("已換成自訂主色 "+state.settings.appThemeColor.toUpperCase()+" 🎨");
  }else if(el.id==="importFile"&&el.files&&el.files[0]){
    var file=el.files[0],reader=new FileReader();
    reader.onload=function(){
      try{
        var obj=JSON.parse(reader.result);
        confirmModal("匯入備份？","匯入會覆蓋目前全部資料（"+(obj.transactions||[]).length+" 筆紀錄）。","匯入並覆蓋",function(){
          try{applyImportedState(obj,"匯入")}catch(e){toast("匯入失敗："+e.message)}
        });
      }catch(e){toast("檔案讀取失敗，請確認是 Fish Money Book 的 JSON 備份")}
    };
    reader.readAsText(file);
    el.value="";
  }else if(el.id==="csvImportFile"&&el.files&&el.files[0]){
    handleCsvImportFile(el.files[0]);
    el.value="";
  }else if(el.classList&&el.classList.contains("csv-acc-map")&&csvImportCtx){
    /* 選建立新帳戶才顯示類型選擇；選擇先存回 ctx，切帳本重繪不遺失 */
    var accIdx=el.getAttribute("data-idx");
    var accSrc=csvImportCtx.accounts[+accIdx];
    if(accSrc)accSrc.defaultTarget=el.value;
    var typeWrap=document.querySelector(
      '.imp-acc-type-wrap[data-idx="'+accIdx+'"]');
    if(typeWrap){
      typeWrap.style.display=el.value==="new"?"":"none";
      var controls=typeWrap.parentNode;
      if(controls&&controls.classList)
        controls.classList.toggle("no-type",el.value!=="new");
    }
  }else if(el.classList&&el.classList.contains("csv-acc-type")&&csvImportCtx){
    var typeSrc=csvImportCtx.accounts[+el.getAttribute("data-idx")];
    if(typeSrc&&ACCOUNT_TYPES[el.value])typeSrc.newType=el.value;
  }else if(el.classList&&el.classList.contains("csv-cat-map")&&csvImportCtx){
    var catItem=(csvImportCtx.catMaps||[])[+el.getAttribute("data-idx")];
    if(catItem)catItem.choice=el.value;
  }else if(el.id==="csvLedger"&&csvImportCtx){
    syncCsvImportChoices();
    csvImportCtx.skipDup=!!($("#csvSkipDup")||{}).checked;
    csvImportCtx.parentTag=!!($("#csvParentTag")||{}).checked;
    csvImportCtx.ledgerId=el.value;
    openCsvImportPreview(csvImportCtx);
  }else if(el.id==="csvSkipDup"){
    refreshCsvImportPreview();
  }else if(el.id==="fType"&&formCtx&&formCtx.kind==="recurring"){
    /* 選轉帳才出現轉入帳戶，分類欄位同時收起來 */
    var toWrap=document.getElementById("fToAccountWrap");
    if(toWrap)toWrap.style.display=el.value==="transfer"?"":"none";
    var catWrap=document.getElementById("fCategoryWrap");
    if(catWrap)catWrap.style.display=el.value==="transfer"?"none":"";
    var accLabel=document.querySelector('label[for="fAccount"]');
    if(accLabel)accLabel.textContent=el.value==="transfer"?"轉出帳戶":"帳戶";
    var typeWrap=document.getElementById("fTypeWrap");
    if(typeWrap)typeWrap.style.gridColumn=el.value==="transfer"?"span 2":"";
    var accWrap=document.getElementById("fAccountWrap");
    if(accWrap)accWrap.style.gridColumn=el.value==="transfer"?"":"span 2";
  }else if(el.id==="fByPeriods"&&formCtx&&formCtx.kind==="recurring"){
    var endWrap=document.getElementById("fEndWrap");
    if(endWrap)endWrap.style.display=el.checked?"none":"";
    var perWrap=document.getElementById("fPeriodsWrap");
    if(perWrap)perWrap.style.display=el.checked?"":"none";
  }else if(el.id==="fType"&&formCtx&&formCtx.kind==="category"){
    var fp=document.getElementById("fParent");
    if(fp)fp.innerHTML=categoryParentOptions(el.value,null,formCtx.id);
  }else if(el.id==="fType"&&formCtx&&formCtx.kind==="account"){
    var invFieldsEl=document.getElementById("invAccountFields");
    if(invFieldsEl)invFieldsEl.style.display=el.value==="investment"?"":"none";
    var loanFieldsEl=document.getElementById("loanAccountFields");
    if(loanFieldsEl)loanFieldsEl.style.display=el.value==="loan"?"":"none";
    var typeIconEl=document.getElementById("fTypeIcon");
    if(typeIconEl)typeIconEl.textContent=ACCOUNT_TYPE_ICONS[el.value]||"🧺";
  }else if(el.id==="fLedger"&&formCtx&&formCtx.kind==="account"){
    var settleSel=document.getElementById("fSettlementAccount");
    if(settleSel)settleSel.innerHTML=
      '<option value="">未設定（買賣不自動扣款）</option>'+
      settlementBankOptions(el.value,formCtx.id,null);
  }else if(el.id==="fFeeMode"){
    var feeCustomEl=document.getElementById("fFeeCustom");
    if(feeCustomEl)feeCustomEl.style.display=el.value==="custom"?"":"none";
  }else if(planDraft&&(el.id==="lpMethod"||el.id==="lpCash")){
    updateLoanPlanPreview();
  }else if(invCtx&&/^inv(TradeDate|SettleDate|SplitMode|Symbol)$/.test(el.id||"")){
    updateInvForm(el.id);
  }
});
var searchDebounce=null;
function applySearchInput(el){
  var isGame=el.id==="gameSearch";
  if(isGame){ui.gameSearch=el.value;ui.gameShopLimit=60;refreshShopResults()}
  else{ui.search=el.value;refreshListResults()}
}
document.addEventListener("input",function(ev){
  /* 自訂主色：選色器拖動時即時預覽整體配色，先不存檔、不重繪
     （重繪會把選色器關掉）；放開/關閉選色器觸發 change 才 commit。 */
  if(ev.target.id==="appThemeColor"){
    state.settings.appTheme="custom";
    state.settings.appThemeColor=normalizeThemeColor(ev.target.value);
    applyAppTheme();
    var hexEl=document.getElementById("appThemeColorHex");
    if(hexEl)hexEl.textContent=state.settings.appThemeColor;
    var customRow=document.getElementById("themeCustomRow");
    if(customRow)customRow.classList.add("on");
    $$(".theme-opt.on").forEach(function(b){
      b.classList.remove("on");b.setAttribute("aria-pressed","false");
    });
    return;
  }
  if(planDraft&&/^lp(Person|Name|Principal|Rate|Periods|Grace|Start|FirstDue|Note)$/.test(ev.target.id||"")){
    if(!ev.isComposing)updateLoanPlanPreview();
    return;
  }
  if(invCtx&&/^inv(Symbol|Shares|Price|Fee|Tax|SplitRatio|TradeDate|SettleDate|CashDividend|DividendFee|StockDividend)$/
      .test(ev.target.id||"")){
    updateInvForm(ev.target.id);
    return;
  }
  if(ev.target.id!=="searchInput"&&ev.target.id!=="gameSearch")return;
  /* 中文輸入法組字中先不更新，等組字完成（compositionend）再套用，
     才不會打到一半被重繪打斷、沒辦法完整打完 */
  if(ev.isComposing)return;
  var el=ev.target;
  clearTimeout(searchDebounce);
  searchDebounce=setTimeout(function(){applySearchInput(el)},160);
});
document.addEventListener("compositionend",function(ev){
  if(ev.target.id!=="searchInput"&&ev.target.id!=="gameSearch")return;
  clearTimeout(searchDebounce);
  applySearchInput(ev.target);
});
document.addEventListener("keydown",function(ev){
  if(ev.key==="Escape")closeModal();
});
var wasOffline=!navigator.onLine;
window.addEventListener("offline",function(){
  wasOffline=true;
  toast("目前離線 📴 記帳照常，先存本機，連上網路自動同步");
});
window.addEventListener("online",function(){
  if(wasOffline){wasOffline=false;toast("已恢復連線 📶")}
  if(accessToken&&state.settings.dirty)uploadToDrive({});
});

/* ---- 離線可用：註冊 service worker ----
   sw.js 必須在網站根目錄（與 index.html 同層），控制範圍才涵蓋整個記帳本；
   策略是網路優先、離線用快取（見 sw.js 開頭說明），有網路永遠是新版。
   只在正式部署網域（GitHub Pages）與本機測試（localhost）註冊：
   其他預覽環境沒有 sw.js 可載，硬註冊只會跳錯誤。換自訂網域時把新網域加進來。 */
function registerOfflineCache(){
  if(!("serviceWorker" in navigator)||
     (location.protocol!=="http:"&&location.protocol!=="https:")){
    setOfflineCacheState("unsupported");
    return;
  }
  var host=location.hostname;
  if(host!=="localhost"&&host!=="127.0.0.1"&&!/\.github\.io$/.test(host)){
    setOfflineCacheState("preview");
    return;
  }
  var hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange",function(){
    if(hadController)toast("記帳本程式已更新，重新整理一次套用新版 🔄");
    hadController=true;
  });
  /* updateViaCache:"none" 讓瀏覽器檢查 sw.js 新版時不吃 HTTP 快取，
     推上 GitHub 後比較快生效；舊瀏覽器不支援這個選項會自動忽略 */
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"})
    .then(function(reg){
      if(reg.update)reg.update().catch(function(){});
      return navigator.serviceWorker.ready;
    })
    .then(function(){setOfflineCacheState("ready")})
    .catch(function(){setOfflineCacheState("failed")});
}
if(document.readyState==="complete")registerOfflineCache();
else window.addEventListener("load",registerOfflineCache);
window.addEventListener("beforeunload",function(){saveLocal();flushIDB()});
document.addEventListener("visibilitychange",function(){
  if(document.hidden){
    saveLocal();flushIDB();
    if(accessToken&&state.settings.dirty&&state.settings.syncMode==="auto")uploadToDrive({});
  }
});

/* ---------------- init ---------------- */
(function init(){
  /* 每一步各自保護：週期收支／存檔／股價任何一步出錯，
     都不能擋住 render，否則一開頁就是空白、點什麼都沒反應 */
  var made=0,loanMade=0;
  try{var auto0=generateAutoEntries();made=auto0.total;loanMade=auto0.loan}
  catch(e){if(window.console)console.warn(e)}
  if(made>0){state.settings.dirty=true;state.updatedAt=Date.now()}
  try{saveLocal()}catch(e){}
  try{restartIntervalTimer()}catch(e){}
  render();
  /* 開啟時自動全螢幕：先掛好，第一次點按畫面才進（瀏覽器手勢限制） */
  try{armAutoFullscreen()}catch(e){}
  try{restoreFromIDB()}catch(e){}
  try{fetchAutoStockPrices()}catch(e){}
  if(navigator.storage&&navigator.storage.persist){
    try{navigator.storage.persist().catch(function(){})}catch(e){}
  }
  var autoNote=loanMade?"（含信用計畫 "+loanMade+" 期）":"";
  if(made>0&&!navigator.onLine)
    toast("已自動補齊 "+made+" 筆"+autoNote+" 🔁 目前離線，資料先存本機");
  else if(made>0)toast("已自動補齊 "+made+" 筆"+autoNote+" 🔁");
  else if(!navigator.onLine)
    toast("目前離線 📴 記帳照常，先存本機，連上網路自動同步");
})();

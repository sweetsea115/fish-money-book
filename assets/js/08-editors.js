"use strict";
/* ============================================================
   assets/js/08-editors.js（8/11）— 彈窗與編輯器：記一筆（含計算機）、帳戶/分類/預算、信用紀錄、分期計畫編輯器。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- modal helpers ---------------- */
var confirmCallback=null;
var modalReturnScrollY=null; /* 開啟編輯彈窗前的捲動位置，儲存後回到原處，不要跳到最上面 */
/* 彈窗內捲動容器保存／還原：重繪（拆帳新增／刪除列）、計算機開關、
   金額帶回都會換 DOM 或移動焦點，手機瀏覽器（尤其 iOS／三星）
   常忽略 focus 的 preventScroll 而把捲動拉回最上面，所以每次都
   明確保存 scrollTop，事後同步＋下一幀＋稍後再還原一次，
   蓋掉瀏覽器延遲的 focus scroll。 */
var MODAL_SCROLL_SELS=[".sheet",".split-list",".advance-list",".catpicker",".cat-detail-list"];
function captureModalScroll(){
  var keep={};
  MODAL_SCROLL_SELS.forEach(function(sel){
    var el=$("#modalRoot "+sel);
    if(el)keep[sel]=el.scrollTop;
  });
  return keep;
}
function restoreModalScroll(keep){
  if(!keep)return;
  MODAL_SCROLL_SELS.forEach(function(sel){
    if(keep[sel]==null)return;
    var el=$("#modalRoot "+sel);
    if(el&&el.scrollTop!==keep[sel])el.scrollTop=keep[sel];
  });
}
function restoreModalScrollSoon(keep){
  if(!keep||!Object.keys(keep).length)return;
  restoreModalScroll(keep);
  if(window.requestAnimationFrame)
    requestAnimationFrame(function(){restoreModalScroll(keep)});
  setTimeout(function(){restoreModalScroll(keep)},80);
}
/* 觸控裝置不要 autofocus：focus 唯讀金額欄或計算機 OK 鈕，
   手機瀏覽器會自己捲動畫面（preventScroll 不一定有效）；
   滑鼠／鍵盤裝置才把焦點還回去。 */
function isCoarsePointer(){
  return !!(window.matchMedia&&
    window.matchMedia("(pointer:coarse)").matches);
}
/* 拆帳新增一列後把記一筆整頁捲到最下面（拆帳列已全部展開、
   跟著整頁捲，不再有內層清單捲動）；計算機已開著時同步更新它
   保存的位置，關閉計算機還原時才不會被拉回舊位置。 */
function scrollSplitListToBottom(){
  var sheet=$("#modalRoot .sheet");
  if(!sheet)return;
  sheet.scrollTop=sheet.scrollHeight;
  if(typeof calcCtx!=="undefined"&&calcCtx&&calcCtx.scrollKeep)
    calcCtx.scrollKeep[".sheet"]=sheet.scrollTop;
}
/* 分類選擇頁與記一筆主頁互換時回到最上面：兩頁共用同一張 sheet
   捲動，不重置的話選完分類會停在分類頁捲到的半路。
   同步＋下一幀＋稍後各一次，蓋掉 openModal 的捲動還原。 */
function scrollTxSheetTop(){
  var apply=function(){
    var sheet=$("#modalRoot .sheet");
    if(sheet)sheet.scrollTop=0;
  };
  apply();
  if(window.requestAnimationFrame)requestAnimationFrame(apply);
  setTimeout(apply,80);
}
function openModal(html,cls){
  closeHint();
  if(!$("#modalRoot").innerHTML)modalReturnScrollY=window.scrollY;
  /* 同一彈窗重繪（例如拆帳新增／刪除一列）時保留捲動位置，
     不然換上新的捲動容器會跳回最上面 */
  var scrollKeep=captureModalScroll();
  document.documentElement.classList.add("modal-open"); /* 鎖定背景捲動 */
  $("#modalRoot").innerHTML='<div class="overlay" data-action="overlay"><div class="sheet '+(cls||"")+'" role="dialog" aria-modal="true">'+html+"</div></div>";
  restoreModalScrollSoon(scrollKeep);
  $$("#modalRoot .field label[for]").forEach(function(lab){
    var target=document.getElementById(lab.getAttribute("for"));
    if(target&&!target.getAttribute("aria-label"))target.setAttribute("aria-label",lab.textContent.trim());
  });
  var first=$(".sheet input,.sheet select,.sheet textarea,.sheet button");
  if(first&&window.innerWidth>=700)first.focus({preventScroll:true});
}
function closeModal(){
  closeCalculator(false);
  closeHint();
  $("#modalRoot").innerHTML="";draft=null;
  document.documentElement.classList.remove("modal-open");
}
function confirmModal(title,body,okLabel,cb,danger){
  confirmCallback=cb;
  openModal("<h2>"+esc(title)+'</h2><p style="line-height:1.7">'+esc(body)+"</p>"+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn '+(danger?"danger":"")+'" data-action="confirm-ok">'+esc(okLabel||"確定")+"</button></div>");
}
function currencyOptions(selected,short){
  return CURRENCIES.map(function(c){
    return '<option value="'+c.code+'"'+(c.code===selected?" selected":"")+">"+c.code+(short?"":" "+c.name)+"</option>";
  }).join("");
}
function accountOptions(selected,excludeId,ledgerId){
  var usable=state.accounts.filter(function(a){
    if(a.id===selected)return true; /* 舊紀錄的帳戶即使跨帳本也保留，避免編輯時被換掉 */
    if(a.type==="loan")return false; /* 信用帳戶只能從信用頁操作，一般記帳選不到 */
    if(ledgerId&&a.ledgerId!==ledgerId)return false;
    return !a.archived;
  });
  return groupedAccounts(usable).map(function(g){
    return '<optgroup label="'+esc(ACCOUNT_TYPE_ICONS[g.type]+" "+ACCOUNT_TYPES[g.type])+'">'+
      g.items.map(function(a){
        var otherLedger=ledgerId&&a.ledgerId!==ledgerId
          ?" · "+ledgerById(a.ledgerId).name:"";
        return '<option value="'+esc(a.id)+'"'+(a.id===selected?" selected":"")+(a.id===excludeId?" disabled":"")+">"+
          esc(accountIcon(a))+" "+esc(a.name)+"（"+esc(a.currency)+esc(otherLedger)+"）</option>";
      }).join("")+"</optgroup>";
  }).join("");
}

function ledgerOptions(selected){
  return state.ledgers.map(function(l){
    return '<option value="'+esc(l.id)+'"'+(l.id===selected?" selected":"")+">"+esc(l.icon||"🐟")+" "+esc(l.name)+"</option>";
  }).join("");
}

/* ---------------- transaction editor ---------------- */
var draft=null;
/* 記一筆加速：常用分類依使用次數（拆帳各列都算）排，同次數比最近
   使用；上次帳戶直接看最近一筆同類型紀錄用的帳戶，不另外存設定，
   舊存檔、雲端同步都不用改格式。信用／投資／旅遊同步紀錄不算，
   免得預設帳戶被同步轉帳帶偏。 */
function frequentCategories(type,ledgerId,limit){
  var counts={},last={};
  ledgerTx(ledgerId).forEach(function(t){
    if(t.type!==type||t.loanEntryId)return;
    txSplitRows(t).forEach(function(r){
      if(!r.categoryId)return;
      counts[r.categoryId]=(counts[r.categoryId]||0)+1;
      if((t.createdAt||0)>(last[r.categoryId]||0))
        last[r.categoryId]=t.createdAt||0;
    });
  });
  return Object.keys(counts).map(function(id){
      return {cat:categoryById(id),n:counts[id],last:last[id]||0};
    })
    .filter(function(x){return x.cat&&x.cat.type===type&&!x.cat.archived})
    .sort(function(a,b){return b.n-a.n||b.last-a.last})
    .slice(0,limit||8)
    .map(function(x){return x.cat});
}
function lastUsedAccountIds(ledgerId,type){
  var list=ledgerTx(ledgerId).filter(function(t){
    return t.type===type&&!t.loanEntryId&&!t.investmentTradeId&&
      !t.travelEntryId&&!t.travelRefundId;
  }).sort(function(a,b){return (b.createdAt||0)-(a.createdAt||0)});
  for(var i=0;i<list.length;i++){
    var t=list[i],acc=accountById(t.accountId);
    if(!acc||acc.archived||acc.type==="loan"||acc.ledgerId!==ledgerId)continue;
    var toAcc=t.toAccountId?accountById(t.toAccountId):null;
    return {accountId:acc.id,
      toAccountId:(toAcc&&!toAcc.archived&&toAcc.type!=="loan"&&
        toAcc.ledgerId===ledgerId&&toAcc.id!==acc.id)?toAcc.id:null};
  }
  return null;
}
function openTxEditor(txId,preset){
  preset=preset||{};
  /* preset.copyFrom：左滑複製，帶入原紀錄內容開新的一筆（id 不帶，存檔就是新紀錄） */
  var t=txId?state.transactions.filter(function(x){return x.id===txId})[0]
    :preset.copyFrom?state.transactions.filter(function(x){return x.id===preset.copyFrom})[0]:null;
  var isCopy=!!(t&&preset.copyFrom);
  if(t&&t.loanEntryId){
    var loanEntry=loanEntryById(t.loanEntryId);
    openModal("<h2>"+icon("receipt")+" 信用同步紀錄"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
      '<p style="line-height:1.8">信用'+(loanEntry?"「"+esc(loanTxTitle(loanEntry))+"」":"")+
      "的同步紀錄，請在信用帳戶裡修改或刪除。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">知道了</button>'+
      '<button class="btn" data-action="loan-goto" data-id="'+
        esc(loanEntry?loanEntry.accountId:"")+'">前往信用帳戶</button></div>');
    return;
  }
  if(t&&t.investmentTradeId){
    var trade=(state.investments||[]).filter(function(x){
      return x.id===t.investmentTradeId})[0];
    openModal("<h2>"+icon("trend")+" 股票交割紀錄"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
      '<p style="line-height:1.8">股票'+(trade?tradeKindLabel(trade):"交易")+
      "的同步紀錄，請在投資頁修改或刪除。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">知道了</button>'+
      '<button class="btn" data-action="inv-goto-trade" data-id="'+
        esc(trade?trade.accountId:"")+'">前往投資頁</button></div>');
    return;
  }
  if(t&&(t.travelEntryId||t.travelRefundId)){
    /* 刷卡結算／退稅入帳生成的交易：到旅遊帳戶頁取消結算／入帳再改，
       這裡直接改會讓待結算清單與信用卡餘額對不起來 */
    var tEntry=travelEntryById(t.travelEntryId||t.travelRefundId);
    var tAccId=tEntry?(tEntry.travelAccountId||tEntry.expectedAccountId):null;
    openModal("<h2>"+icon("plane")+" 旅遊同步紀錄"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
      '<p style="line-height:1.8">'+
      (t.travelKind==="fee"?"海外刷卡手續費":t.travelKind==="refund"?"退稅入帳":"刷卡結算")+
      "的同步紀錄，請到旅遊帳戶頁取消"+
      (t.travelKind==="refund"?"入帳":"結算")+"後再改。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">知道了</button>'+
      (tAccId?'<button class="btn" data-action="travel-goto" data-id="'+esc(tAccId)+
        '">前往旅遊帳戶</button>':"")+"</div>");
    return;
  }
  /* preset.ledgerId／accountId：旅遊模式按＋帶入主要帳戶與它所屬帳本，
     只決定這一筆記在哪裡，不切換畫面上方的目前帳本 */
  var ledger=t?ledgerById(t.ledgerId)
    :(preset.ledgerId?ledgerById(preset.ledgerId):activeLedger());
  var ledgerAccs=ledgerAccounts(ledger.id);
  var firstAcc=ledgerAccs.filter(function(a){return !a.archived&&a.type!=="loan"})[0]
    ||ledgerAccs.filter(function(a){return a.type!=="loan"})[0];
  if(preset.accountId&&accountById(preset.accountId)
      &&accountById(preset.accountId).ledgerId===ledger.id)
    firstAcc=accountById(preset.accountId);
  var type=t?t.type:(preset.type||"expense");
  var cats=pickableCategories(type==="income"?"income":"expense");
  /* 新的一筆預設最常用組合：最常用分類＋上次用的帳戶
     （旅遊模式／旅遊頁指定帳戶時以指定為準） */
  var freqCats=t?[]:frequentCategories(
    type==="income"?"income":"expense",ledger.id,8);
  var lastAccIds=(!t&&!preset.accountId)
    ?lastUsedAccountIds(ledger.id,type):null;
  if(lastAccIds&&accountById(lastAccIds.accountId))
    firstAcc=accountById(lastAccIds.accountId);
  /* 代墊紀錄的整筆金額＝自己部分（t.amount）＋各列代墊加總，
     編輯時還原總額與每一列（舊單筆資料自動轉成一列） */
  var advRows=t?txAdvances(t):[];
  var advTotal=advanceRowsTotal(advRows);
  var linkedRefund=t&&!isCopy?travelEntries().filter(function(e){
    return e.kind==="refund"&&e.status==="pending"&&e.relatedTxId===t.id})[0]:null;
  draft={
    id:t&&!isCopy?t.id:null,isCopy:isCopy,type:type,
    ledgerId:ledger.id,
    date:t?t.date:(preset.date||ui.selectedDate||todayStr()),
    amount:t?String(round2((+t.amount||0)+advTotal)):"",
    currency:t?t.currency:(firstAcc?firstAcc.currency:ledger.baseCurrency),
    rate:t&&t.amount?round2(t.baseAmount/t.amount*10000)/10000:null,
    categoryId:t?t.categoryId:((freqCats[0]||cats[0])?(freqCats[0]||cats[0]).id:null),
    accountId:t?t.accountId:(firstAcc?firstAcc.id:null),
    toAccountId:t?t.toAccountId:(preset.toAccountId||
      (lastAccIds?lastAccIds.toAccountId:null)),
    /* 旅遊：付款方式（現金／刷卡待結算）、代墊、退稅登記 */
    payMethod:preset.payMethod==="card"?"card":"cash",
    cardAccountId:preset.cardAccountId||
      ((creditAccountsOf(ledger.id)[0]||{}).id||null),
    travelEntryId:null,
    /* 代墊多列草稿：金額先留字串；複製時不帶舊應收 id（存檔建新的），
       編輯時保留每列對應的應收，刪掉的列靠 advanceOriginalLoanIds 清理 */
    advanceOn:advRows.length>0,
    advances:advRows.map(function(r){
      return {id:r.id,person:r.person,amount:String(r.amount),
        loanEntryId:isCopy?null:(r.loanEntryId||null)};
    }),
    advanceOriginalLoanIds:isCopy?[]:advRows.map(function(r){
      return r.loanEntryId}).filter(Boolean),
    refundOn:!!linkedRefund,
    refundAmount:linkedRefund?String(linkedRefund.foreignAmount):"",
    refundAccountId:linkedRefund?linkedRefund.expectedAccountId:null,
    refundEntryId:linkedRefund?linkedRefund.id:null,
    toAmount:t&&t.toAmount!=null?String(t.toAmount):"",
    toAmountEdited:!!t,
    note:t?t.note||"":"",tags:t?(t.tags||[]).join(", "):"",showCats:false,showMore:false,
    /* 拆帳：split 開關＋splits 草稿列（金額先留字串，儲存時才換算）。
       複製拆帳紀錄會整組帶入；轉帳不拆。 */
    split:!!(t&&isSplitTx(t)),
    splits:(t&&isSplitTx(t))?txSplits(t).map(function(r){
      return {id:r.id||uid("split"),categoryId:r.categoryId,
        accountId:r.accountId,amount:String(r.amount),note:r.note||""};
    }):[]
  };
  if(draft.type==="transfer"&&!draft.toAccountId){
    var other=ledgerAccounts(draft.ledgerId).filter(function(a){return !a.archived&&a.type!=="loan"&&a.id!==draft.accountId})[0];
    draft.toAccountId=other?other.id:null;
  }
  renderTxEditor();
}
function collectDraft(){
  if(!draft)return;
  var g=function(id){var el=document.getElementById(id);return el?el.value:null};
  var v;
  if((v=g("txAmount"))!==null)draft.amount=v;
  if((v=g("txCurrency"))!==null)draft.currency=v;
  if((v=g("txDate"))!==null)draft.date=v;
  if((v=g("txLedger"))!==null)draft.ledgerId=v;
  if((v=g("txAccount"))!==null)draft.accountId=v;
  if((v=g("txToAccount"))!==null)draft.toAccountId=v;
  if((v=g("txToAmount"))!==null)draft.toAmount=v;
  if((v=g("txNote"))!==null)draft.note=v;
  if((v=g("txTags"))!==null)draft.tags=v;
  if((v=g("txRate"))!==null&&v!=="")draft.rate=parseFloat(v);
  if((v=g("txCardAccount"))!==null)draft.cardAccountId=v;
  if((v=g("txRefundAmount"))!==null)draft.refundAmount=v;
  /* 代墊列：畫面上有列才收集（切去分類選擇頁時不覆蓋草稿） */
  var advEls=$$(".advance-row[data-advance-idx]");
  if(advEls.length){
    draft.advances=advEls.map(function(rowEl,i){
      var old=(draft.advances||[])[i]||{};
      var q=function(sel){var el=rowEl.querySelector(sel);return el?el.value:null};
      return {id:old.id||uid("advance"),
        person:q(".advance-person")!=null?q(".advance-person"):(old.person||""),
        amount:q(".advance-amt")!=null?q(".advance-amt"):(old.amount||""),
        loanEntryId:old.loanEntryId||null};
    });
  }
  if((v=g("txRefundAccount"))!==null)draft.refundAccountId=v;
  /* 拆帳列：畫面上有列才收集（切去分類選擇頁時不覆蓋草稿） */
  var splitEls=$$(".split-row[data-split-idx]");
  if(splitEls.length){
    draft.splits=splitEls.map(function(rowEl,i){
      var old=(draft.splits||[])[i]||{};
      var q=function(sel){var el=rowEl.querySelector(sel);return el?el.value:null};
      return {id:old.id||uid("split"),
        categoryId:q(".split-cat")||old.categoryId||null,
        accountId:q(".split-acc")||old.accountId||null,
        amount:q(".split-amt")!=null?q(".split-amt"):(old.amount||""),
        note:q(".split-note-input")!=null?q(".split-note-input"):(old.note||"")};
    });
  }
}
/* 拆帳金額加總與差額（以分計算，避免浮點誤差） */
function splitDraftTotals(){
  var total=evalAmountExpr(draft.amount);
  var totalCents=isFinite(total)?Math.round(total*100):NaN;
  var sumCents=0,valid=true;
  (draft.splits||[]).forEach(function(r){
    var a=parseFloat(r.amount);
    if(r.amount===""||r.amount==null||!isFinite(a))valid=false;
    else sumCents+=Math.round(a*100);
  });
  return {total:total,totalCents:totalCents,sumCents:sumCents,
    diffCents:isFinite(totalCents)?totalCents-sumCents:NaN,valid:valid};
}
function splitSummaryHtml(){
  var st=splitDraftTotals();
  var cur=draft.currency;
  var diffText,ok=false;
  if(!isFinite(st.totalCents))diffText="先輸入總金額";
  else if(st.diffCents===0){diffText="金額剛好對齊";ok=true}
  else if(st.diffCents>0)diffText="還差 "+fmtMoney(st.diffCents/100,cur);
  else diffText="超出 "+fmtMoney(-st.diffCents/100,cur);
  var last=(draft.splits||[])[(draft.splits||[]).length-1];
  var lastAmt=last?parseFloat(last.amount):NaN;
  var fillTarget=(isFinite(st.diffCents)&&st.diffCents!==0)
    ?(isFinite(lastAmt)?lastAmt:0)+st.diffCents/100:NaN;
  var canFill=isFinite(fillTarget)&&fillTarget>=0&&st.diffCents!==0;
  return '<span>已拆 <b class="num">'+esc(fmtNum(st.sumCents/100,cur))+"</b>"+
    (isFinite(st.totalCents)?" / <b class=\"num\">"+esc(fmtNum(st.totalCents/100,cur))+"</b> "+esc(cur):"")+
    '</span><span class="ss-diff">'+esc(diffText)+"</span>"+
    '<button class="btn ghost sm split-fill" data-action="tx-split-fill"'+
    (canFill?"":" disabled")+' aria-label="把剩餘金額自動填入最後一列">填入最後一列</button>';
}
function updateSplitSummary(){
  var el=$("#splitSummary");
  if(!el||!draft)return;
  collectDraft();
  el.innerHTML=splitSummaryHtml();
  el.className="split-summary"+(splitDraftTotals().diffCents===0?" ok":"");
}
function evalAmountExpr(expr){
  /* 安全的四則運算（不用 eval）：支援 + - × ÷ 與小數 */
  var s=String(expr||"").replace(/×/g,"*").replace(/÷/g,"/").replace(/,/g,"").trim();
  if(!s)return NaN;
  var tokens=s.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g);
  if(!tokens||tokens.join("")!==s.replace(/\s/g,""))return NaN;
  var nums=[],ops=[],expectNum=true,i,tok;
  for(i=0;i<tokens.length;i++){
    tok=tokens[i];
    if(expectNum){
      if(tok==="-"){nums.push(0);ops.push("-");expectNum=true;continue}
      if(tok==="+"||tok==="*"||tok==="/")return NaN;
      nums.push(parseFloat(tok));expectNum=false;
    }else{
      if("+-*/".indexOf(tok)<0)return NaN;
      ops.push(tok);expectNum=true;
    }
  }
  if(expectNum&&ops.length)return NaN;
  for(i=0;i<ops.length;i++){
    if(ops[i]==="*"||ops[i]==="/"){
      var r=ops[i]==="*"?nums[i]*nums[i+1]:nums[i]/nums[i+1];
      nums.splice(i,2,r);ops.splice(i,1);i--;
    }
  }
  var result=nums[0]||0;
  for(i=0;i<ops.length;i++)result=ops[i]==="+"?result+nums[i+1]:result-nums[i+1];
  return result;
}
/* ---------------- 計算機上層小視窗 ----------------
   所有金額欄位都是 readonly + inputmode="none" + data-calc：
   點欄位（或計算機圖示）跳出這個浮在最上層的小視窗輸入，
   永遠不叫出手機內建鍵盤。按 OK 把算好的結果帶回原欄位，
   並派發 input/change，讓各編輯器原本的即時更新照常運作；
   取消／×／點外面則不改原值。 */
var calcCtx=null;
function calcFormatResult(res){
  return String(Math.round(res*10000)/10000);
}
function calcPreviewText(){
  if(!calcCtx)return "";
  var expr=calcCtx.value.replace(/[÷×\-+]$/,"");
  if(!expr||expr==="-")return "輸入後按 OK 帶回金額";
  if(!/[÷×+]/.test(expr)&&!/\d-/.test(expr))return "";
  var res=evalAmountExpr(expr);
  if(!isFinite(res))return /÷0(?![\d.])/.test(expr)?"不能除以 0 喔":"算式還沒完成";
  return "= "+calcFormatResult(res).replace(/\B(?=(\d{3})+(?!\d))/g,",");
}
function updateCalculatorDisplay(){
  if(!calcCtx)return;
  var valEl=document.getElementById("calcValue");
  var prevEl=document.getElementById("calcPreview");
  if(valEl){
    valEl.textContent=calcCtx.value||"0";
    valEl.className="calc-value"+(calcCtx.value?"":" is-empty");
    var len=calcCtx.value.length;
    valEl.style.fontSize=len>26?"1.05rem":len>18?"1.35rem":len>12?"1.7rem":"";
  }
  if(prevEl)prevEl.textContent=calcPreviewText();
}
function openCalculator(target,selectValue){
  if(!target)return;
  closeHint();
  closeCalculator(false);
  /* 開計算機前先記下彈窗捲動位置：開啟／關閉／OK 帶回金額後
     都還原到這裡，拆帳清單不會跳回最上面 */
  var scrollKeep=captureModalScroll();
  var title=target.getAttribute("data-calc-title")||
    (target.getAttribute("aria-label")||"金額").replace(/（.*）$/,"");
  calcCtx={target:target,title:title,scrollKeep:scrollKeep,
    value:String(target.value==null?"":target.value),
    allowNegative:target.getAttribute("data-calc-negative")==="1",
    /* selectValue：像全選一樣，接著打數字直接換新金額（拆帳新增列用） */
    justEvaluated:!!(selectValue&&target.value)};
  /* 0 與 . 互換（. 在左、0 在右），C 清除、= 快速算出結果 */
  var keys=["7","8","9","÷","4","5","6","×","1","2","3","-",".","0","⌫","+","C","="];
  var root=document.createElement("div");
  root.id="calcRoot";
  root.innerHTML='<div class="calc-overlay"><div class="calc-sheet" role="dialog" aria-modal="true" aria-label="計算機：'+esc(title)+'">'+
    '<div class="calc-head"><h2>'+icon("calculator")+esc(title)+'</h2>'+
    '<button type="button" class="iconbtn x" data-calc-close aria-label="取消並關閉計算機">'+icon("x")+"</button></div>"+
    '<div class="calc-display" aria-live="polite"><div class="calc-value" id="calcValue">0</div>'+
    '<div class="calc-preview" id="calcPreview"></div></div>'+
    '<div class="keypad" aria-label="計算鍵盤">'+keys.map(function(k){
      var op="÷×-+⌫".indexOf(k)>=0;
      var lab=k==="="?"等於，計算結果":k==="⌫"?"刪除一字":k==="C"?"清除全部":
        k==="."?"小數點":"鍵盤 "+k;
      return '<button type="button" class="'+(k==="="?"eq":k==="C"?"clear":op?"op":"")+
        '" data-calc-key="'+k+'" aria-label="'+lab+'">'+k+"</button>";
    }).join("")+"</div>"+
    '<div class="calc-actions"><button type="button" class="btn ghost" data-calc-close>取消</button>'+
    '<button type="button" class="btn" data-calc-ok>OK</button></div>'+
    "</div></div>";
  document.body.appendChild(root);
  updateCalculatorDisplay();
  /* 觸控裝置不 autofocus OK 鈕，避免手機瀏覽器為焦點捲動畫面 */
  var okBtn=root.querySelector("[data-calc-ok]");
  if(okBtn&&!isCoarsePointer())okBtn.focus({preventScroll:true});
  restoreModalScrollSoon(scrollKeep);
}
function closeCalculator(restoreFocus){
  var root=document.getElementById("calcRoot");
  if(root&&root.parentNode)root.parentNode.removeChild(root);
  var target=calcCtx?calcCtx.target:null;
  var scrollKeep=calcCtx?calcCtx.scrollKeep:null;
  calcCtx=null;
  if(restoreFocus&&target&&document.contains(target)&&!isCoarsePointer())
    target.focus({preventScroll:true});
  restoreModalScrollSoon(scrollKeep);
}
function commitCalculator(){
  if(!calcCtx)return;
  var expr=calcCtx.value.replace(/[÷×\-+]$/,"");
  var value="";
  if(expr){
    if(expr==="-"){toast("算式還沒完成，先輸入完整的金額再按 OK");return}
    var res=evalAmountExpr(expr);
    if(isNaN(res)){toast("算式還沒完成，先輸入完整的金額再按 OK");return}
    if(!isFinite(res)){toast("不能除以 0 喔");return}
    if(res<0&&!calcCtx.allowNegative){toast("金額不能小於 0");return}
    /* 純數字原樣帶回（保留自己打的小數位數），算式則帶回計算結果 */
    value=(/[÷×+]/.test(expr)||/\d-/.test(expr))
      ?calcFormatResult(res):expr.replace(/\.$/,"");
    if(value==="-0")value="0";
  }
  var target=calcCtx.target;
  var scrollKeep=calcCtx.scrollKeep;
  closeCalculator(false);
  if(!document.contains(target))return;
  target.value=value;
  target.dispatchEvent(new Event("input",{bubbles:true}));
  target.dispatchEvent(new Event("change",{bubbles:true}));
  /* 金額帶回可能觸發編輯器更新（拆帳差額等）；觸控裝置不把焦點
     放回唯讀金額欄，免得手機瀏覽器捲動／跳頂，最後再還原捲動 */
  if(document.contains(target)&&!isCoarsePointer())
    target.focus({preventScroll:true});
  restoreModalScrollSoon(scrollKeep);
}
function pressCalculatorKey(k){
  if(!calcCtx)return;
  var v=calcCtx.value;
  if(k==="C"){
    v="";calcCtx.justEvaluated=false;
  }else if(k==="="){
    /* 快速計算：把算式換成結果（結尾多打的運算子先拿掉） */
    var expr=v.replace(/[÷×\-+]$/,"");
    var res=evalAmountExpr(expr);
    if(!expr||expr==="-"||isNaN(res)){
      toast("算式還沒完成，先輸入完整的金額再按 =");return}
    if(!isFinite(res)){toast("不能除以 0 喔");return}
    v=calcFormatResult(res);
    calcCtx.justEvaluated=true;
  }else if(k==="⌫"){
    v=v.slice(0,-1);calcCtx.justEvaluated=false;
  }else if("÷×-+".indexOf(k)>=0){
    if(!v&&k!=="-")return;
    if(/[÷×\-+]$/.test(v))v=v.slice(0,-1)+k;else v+=k;
    calcCtx.justEvaluated=false; /* 結果後接運算子：拿結果接著算 */
  }else if(k==="."){
    if(calcCtx.justEvaluated)v="0.";
    else{
      var seg=v.split(/[÷×\-+]/).pop();
      if(seg.indexOf(".")>=0)return;
      v+=seg===""?"0.":".";
    }
    calcCtx.justEvaluated=false;
  }else{
    /* 結果後直接打數字：視為新金額，不接在結果後面 */
    v=calcCtx.justEvaluated?k:v+k;
    calcCtx.justEvaluated=false;
  }
  calcCtx.value=v;
  updateCalculatorDisplay();
}
document.addEventListener("click",function(ev){
  var t=ev.target;
  if(!t||!t.closest)return;
  if(calcCtx){
    if(t.closest("[data-calc-ok]"))commitCalculator();
    else if(t.closest("[data-calc-close]"))closeCalculator(true);
    else{
      var keyBtn=t.closest("[data-calc-key]");
      if(keyBtn)pressCalculatorKey(keyBtn.getAttribute("data-calc-key"));
      else if(t.classList&&t.classList.contains("calc-overlay"))closeCalculator(true);
    }
    return;
  }
  var openBtn=t.closest("[data-calc-target]");
  if(openBtn){
    var target=document.getElementById(openBtn.getAttribute("data-calc-target"));
    if(target)openCalculator(target);
    return;
  }
  var input=t.closest("input[data-calc]");
  if(input)openCalculator(input);
});
document.addEventListener("keydown",function(ev){
  if(calcCtx){
    var k=ev.key;
    if(k==="Escape"){
      ev.preventDefault();ev.stopImmediatePropagation();
      closeCalculator(true);return;
    }
    if(k==="Enter"){
      /* 焦點在取消／按鍵上時讓按鈕自己觸發，不要攔成 OK */
      var ae=document.activeElement;
      if(ae&&ae.closest&&ae.closest(".calc-sheet button")&&
         !ae.closest("[data-calc-ok]"))return;
      ev.preventDefault();commitCalculator();return;
    }
    if(k==="Tab"){
      var focusables=$$(".calc-sheet button");
      if(focusables.length){
        var idx=focusables.indexOf(document.activeElement);
        var next=ev.shiftKey
          ?focusables[idx<=0?focusables.length-1:idx-1]
          :focusables[idx===focusables.length-1?0:idx+1];
        ev.preventDefault();next.focus({preventScroll:true});
      }
      return;
    }
    var map={"*":"×","/":"÷","x":"×","X":"×"};
    if(/^[0-9.]$/.test(k)||k==="+"||k==="-"||k==="="||map[k]||
       k==="Backspace"||k==="Delete"){
      ev.preventDefault();
      pressCalculatorKey(k==="Backspace"||k==="Delete"?"⌫":(map[k]||k));
    }else if(k==="c"||k==="C"){
      ev.preventDefault();pressCalculatorKey("C");
    }
    return;
  }
  if((ev.key==="Enter"||ev.key===" "||ev.key==="Spacebar")&&
     ev.target&&ev.target.closest){
    var input=ev.target.closest("input[data-calc]");
    if(input){ev.preventDefault();openCalculator(input)}
  }
});
function draftRate(){
  var ledger=ledgerById(draft.ledgerId);
  if(draft.currency===ledger.baseCurrency)return 1;
  if(draft.rate&&draft.rate>0)return draft.rate;
  return rateToTWD(draft.currency)/rateToTWD(ledger.baseCurrency);
}
/* 金額框下方小字：算式進行中先預覽 = 結果，按 = 則把算式換成結果本身 */
function convertNoteText(){
  var ledger=ledgerById(draft.ledgerId),base=ledger.baseCurrency;
  var amt=evalAmountExpr(draft.amount);
  var fromAcc=accountById(draft.accountId),toAcc=accountById(draft.toAccountId);
  var parts=[];
  if(/[÷×+]/.test(draft.amount)||/\d-/.test(draft.amount)){
    if(isFinite(amt))parts.push("= "+fmtNum(round2(amt),draft.currency)+" "+draft.currency);
  }
  if(!isNaN(amt)&&amt>0){
    if(draftCardMode())
      parts.push("待結算：先不扣信用卡，實際扣款知道後再結算（約 "+
        fmtMoney(convert(amt,draft.currency,base),base)+"）");
    else if(draft.type==="transfer"&&toAcc)
      parts.push("約 "+fmtMoney(convert(amt,draft.currency,toAcc.currency),toAcc.currency)+" 入帳（可在更多選項改金額）");
    else if(draft.currency!==base)
      parts.push("≈ "+fmtMoney(amt*draftRate(),base)+"（帳本基準幣別）");
    if(draft.split&&draft.type!=="transfer")
      parts.push("拆帳各列依自己的帳戶"+(draft.type==="expense"?"扣款":"入帳"));
    else if(draft.type!=="transfer"&&fromAcc&&fromAcc.currency!==draft.currency)
      parts.push("帳戶"+(draft.type==="expense"?"扣款":"入帳")+"約 "+
        fmtMoney(convert(amt,draft.currency,fromAcc.currency),fromAcc.currency));
  }
  return parts.join(" · ");
}
/* 記一筆的旅遊／代墊區塊：旅遊帳戶支出可選現金／刷卡待結算；
   代墊任何帳戶的支出都能勾、可多列（自己部分算支出、各列代墊
   進信用應收）；退稅登記只在旅遊情境出現。拆帳時不顯示
   （兩種拆法不要混在一起）。 */
function draftCardMode(){
  var acc=accountById(draft.accountId);
  return draft.type==="expense"&&draft.payMethod==="card"&&
    acc&&acc.type==="travel";
}
/* 代墊草稿加總（以分計算）：自己部分＝總額－各列加總，必須 >= 0 */
function advanceDraftTotals(){
  var total=evalAmountExpr(draft.amount);
  var totalCents=isFinite(total)?Math.round(total*100):NaN;
  var sumCents=0,valid=true;
  (draft.advances||[]).forEach(function(r){
    var a=parseFloat(r.amount);
    if(r.amount===""||r.amount==null||!isFinite(a))valid=false;
    else sumCents+=Math.round(a*100);
  });
  return {total:total,totalCents:totalCents,sumCents:sumCents,
    ownCents:isFinite(totalCents)?totalCents-sumCents:NaN,valid:valid};
}
function advanceSummaryHtml(){
  var st=advanceDraftTotals(),cur=draft.currency;
  var rows=draft.advances||[];
  if(!isFinite(st.totalCents))
    return '<span>先輸入總金額，再填各列代墊</span>';
  if(st.ownCents<0)
    return '<span>代墊合計 <b class="num">'+esc(fmtNum(st.sumCents/100,cur))+
      "</b> "+esc(cur)+'</span><span class="ss-diff">超出總金額 '+
      esc(fmtMoney(-st.ownCents/100,cur))+"</span>";
  var own=st.ownCents/100,adv=st.sumCents/100;
  return '<span>自己 <b class="num">'+esc(fmtNum(own,cur))+"</b> ＋ 代墊 "+
    '<b class="num">'+esc(fmtNum(adv,cur))+"</b>（"+rows.length+" 人）＝ "+
    '<b class="num">'+esc(fmtNum(st.totalCents/100,cur))+"</b> "+esc(cur)+"</span>"+
    '<span class="ss-diff">'+(own>0
      ?"自己部分算支出，代墊進信用應收（不算支出）"
      :"整筆代墊，自己不算支出，全部進信用應收")+"</span>";
}
function updateAdvanceNote(){
  var el=$("#advanceSummary");
  if(el&&draft){
    collectDraft();
    el.innerHTML=advanceSummaryHtml();
    var st=advanceDraftTotals();
    el.className="split-summary advance-summary"+
      (isFinite(st.ownCents)&&st.ownCents>=0&&st.valid?" ok":"");
  }
}
function travelToggleHtml(action,on,label,sub,hint){
  return '<div class="split-toggle"><span><span class="st-lab">'+label+
    hintBtn(hint,label.replace(/<[^>]*>/g,""))+
    '</span><span class="st-sub">'+sub+"</span></span>"+
    '<button class="split-switch'+(on?" on":"")+'" data-action="'+action+
    '" role="switch" aria-checked="'+!!on+'" aria-label="'+
    esc(label.replace(/<[^>]*>/g,""))+'開關"><i></i></button></div>';
}
function travelDraftHtml(){
  if(!draft||draft.type!=="expense"||draft.split)return "";
  var acc=accountById(draft.accountId);
  var isTravel=acc&&acc.type==="travel";
  var cardMode=draftCardMode();
  var html="";
  if(isTravel){
    html+='<div class="field-head"><span style="font-size:.82rem;font-weight:700;color:var(--muted)">'+
      icon("plane")+" 付款方式</span>"+
      hintBtn("現金：直接扣旅遊帳戶的外幣餘額。刷卡：只填外幣金額、選哪張卡，先掛待結算不扣信用卡；幾天後知道實際台幣扣款，再到旅遊帳戶頁結算，海外手續費（1.5%）會自動生成。","付款方式")+
      "</div>"+
      '<div class="seg seg2" role="group" aria-label="付款方式">'+
      '<button data-action="tx-paymethod" data-v="cash" aria-pressed="'+(!cardMode)+
        '" class="'+(!cardMode?"on-tr":"")+'">'+icon("luggage")+" 現金（旅遊帳戶）</button>"+
      '<button data-action="tx-paymethod" data-v="card" aria-pressed="'+cardMode+
        '" class="'+(cardMode?"on-tr":"")+'">'+icon("card")+" 刷卡待結算</button></div>";
    if(cardMode){
      var cards=creditAccountsOf(draft.ledgerId);
      html+=cards.length
        ?'<div class="compact-grid" style="grid-template-columns:1fr">'+
          '<div class="compact-field"><label for="txCardAccount">刷哪張信用卡</label>'+
          '<select id="txCardAccount" aria-label="刷哪張信用卡">'+
          cards.map(function(a){
            return '<option value="'+esc(a.id)+'"'+
              (a.id===draft.cardAccountId?" selected":"")+">"+
              esc(accountIcon(a))+" "+esc(a.name)+"（"+esc(a.currency)+"）</option>";
          }).join("")+"</select></div></div>"
        :'<p class="small" style="margin:0 2px 10px;background:var(--amber-soft);border-radius:12px;padding:10px 12px">'+
          icon("alert","ic-alert")+" 尚無信用卡帳戶，先到「記帳 → 帳戶」新增。</p>";
    }
  }
  html+=travelToggleHtml("tx-advance-toggle",draft.advanceOn,
    icon("receipt")+"含代墊／借款","可多筆",
    "任何帳戶的支出都能勾。例如一餐 3,000，自己的 1,000、幫小明墊 1,200、幫阿華墊 800：自己部分算支出，每列代墊自動進信用帳戶變成該人的「他欠我」，不算你的支出，但錢確實從付款帳戶扣掉、餘額對得上。整筆幫別人付也可以，代墊加總填總金額就好。朋友還錢時到信用頁收回。現金與刷卡都支援。");
  if(draft.advanceOn){
    if(!draft.advances||!draft.advances.length)
      draft.advances=[{id:uid("advance"),person:"",amount:"",loanEntryId:null}];
    var people=advancePersonNames(draft.ledgerId);
    var advRowsHtml=draft.advances.map(function(r,i){
      return '<div class="split-row advance-row" data-advance-idx="'+i+'">'+
        '<div class="split-row-head"><b>代墊 '+(i+1)+"</b>"+
        (draft.advances.length>1
          ?'<button class="split-del" data-action="tx-advance-del" data-idx="'+i+
            '" aria-label="刪除第 '+(i+1)+' 列代墊">'+icon("trash")+"刪除</button>":"")+
        "</div>"+
        '<div class="split-grid">'+
        '<div class="compact-field"><label for="advancePerson'+i+'">代墊對象</label>'+
        '<input class="advance-person" id="advancePerson'+i+'" type="text" '+
        'placeholder="例如：小明" list="advancePersons" autocomplete="off" '+
        'aria-label="第 '+(i+1)+' 列代墊對象" value="'+esc(r.person||"")+'"></div>'+
        '<div class="compact-field split-amount"><label for="advanceAmt'+i+
        '">代墊金額（'+esc(draft.currency)+'）</label>'+
        '<input class="advance-amt" id="advanceAmt'+i+'" type="text" '+
        'inputmode="none" readonly data-calc '+
        'data-calc-title="第 '+(i+1)+' 列代墊金額" placeholder="0" '+
        'aria-label="第 '+(i+1)+' 列代墊金額（點按用計算機輸入）" value="'+
        esc(r.amount||"")+'"></div>'+
        "</div></div>";
    }).join("");
    var advSt=advanceDraftTotals();
    html+='<div class="split-list advance-list" aria-label="代墊各列">'+
      advRowsHtml+
      '<datalist id="advancePersons">'+
      people.map(function(n){return '<option value="'+esc(n)+'">'}).join("")+
      "</datalist>"+
      '<button class="split-add" data-action="tx-advance-add">'+icon("plus")+
      " 新增一列代墊</button></div>"+
      '<div class="split-summary advance-summary'+
      (isFinite(advSt.ownCents)&&advSt.ownCents>=0&&advSt.valid?" ok":"")+
      '" id="advanceSummary" aria-live="polite">'+advanceSummaryHtml()+"</div>";
  }
  if(isTravel){
    html+=travelToggleHtml("tx-refund-toggle",draft.refundOn,
      icon("undo")+"登記退稅","先掛待退稅",
      "部分國家要自己事後退稅：先登記退稅的外幣金額與預計退入哪個帳戶或信用卡，掛在旅遊帳戶頁的待退稅清單。實際退下來再填台幣金額入帳，退到信用卡會沖減該卡餘額。");
    if(draft.refundOn){
      if(!draft.refundAccountId||!accountById(draft.refundAccountId)){
        var defRefund=accountById(draft.cardAccountId)||
          creditAccountsOf(draft.ledgerId)[0]||
          ledgerAccounts(draft.ledgerId).filter(function(a){
            return !a.archived&&a.type!=="loan"&&a.id!==draft.accountId})[0];
        draft.refundAccountId=defRefund?defRefund.id:null;
      }
      html+='<div class="compact-grid">'+
        '<div class="compact-field"><label for="txRefundAmount">退稅金額（'+
        esc(draft.currency)+'）</label>'+
        '<input id="txRefundAmount" type="text" inputmode="none" readonly data-calc '+
        'data-calc-title="退稅金額" placeholder="0" '+
        'aria-label="退稅金額（點按用計算機輸入）" value="'+
        esc(draft.refundAmount||"")+'"></div>'+
        '<div class="compact-field"><label for="txRefundAccount">預計退入</label>'+
        '<select id="txRefundAccount" aria-label="退稅預計退入帳戶">'+
        accountOptions(draft.refundAccountId,null,draft.ledgerId)+
        "</select></div></div>";
    }
  }
  return html?'<div class="travel-draft">'+html+"</div>":"";
}
/* 退稅登記的建立／更新／移除（記一筆勾選或旅遊頁登記共用） */
function saveRefundRegistration(opts){
  var existing=opts.existingId?travelEntryById(opts.existingId):null;
  if(existing&&existing.status!=="pending")existing=null;
  if(!opts.on){
    if(existing)deleteTravelEntry(existing);
    return null;
  }
  var e=existing;
  if(!e){
    e={id:uid("travel"),kind:"refund",status:"pending",createdAt:Date.now()};
    travelEntries().push(e);
  }
  Object.assign(e,{
    ledgerId:opts.ledgerId,travelAccountId:opts.travelAccountId||null,
    date:opts.date,foreignAmount:round2(+opts.foreignAmount||0),
    currency:opts.currency,expectedAccountId:opts.expectedAccountId||null,
    note:opts.note||"",tags:opts.tags||[],
    relatedTxId:opts.relatedTxId||null,
    relatedTravelId:opts.relatedTravelId||null,
    advances:[],advanceForeign:0,advancePerson:"",loanEntryId:null,
    updatedAt:Date.now()
  });
  return e;
}
function renderTxEditor(){
  var ledger=ledgerById(draft.ledgerId),base=ledger.baseCurrency;
  var isTr=draft.type==="transfer";
  var splitOn=!!draft.split&&!isTr;
  var cats=pickableCategories(draft.type==="income"?"income":"expense",draft.categoryId);
  if(!isTr&&!cats.some(function(c){return c.id===draft.categoryId}))draft.categoryId=cats[0]?cats[0].id:null;
  if(splitOn){
    /* 拆帳列的分類要跟支出／收入對應、帳戶要在這個帳本裡；
       切換類型或帳本後不合的列自動換成第一個可選的。 */
    var firstAcc=ledgerAccounts(draft.ledgerId)
      .filter(function(a){return !a.archived&&a.type!=="loan"})[0];
    (draft.splits||[]).forEach(function(r){
      var rc=categoryById(r.categoryId);
      if(!rc||rc.type!==draft.type)r.categoryId=draft.categoryId;
      var ra=accountById(r.accountId);
      if(!ra||ra.type==="loan"||ra.ledgerId!==draft.ledgerId)
        r.accountId=(accountById(draft.accountId)&&
          accountById(draft.accountId).ledgerId===draft.ledgerId)
          ?draft.accountId:(firstAcc?firstAcc.id:null);
    });
  }
  var fromAcc=accountById(draft.accountId),toAcc=accountById(draft.toAccountId);
  if(isTr&&fromAcc)draft.currency=fromAcc.currency;
  var cardMode=draftCardMode();
  if(cardMode&&fromAcc)draft.currency=fromAcc.currency; /* 刷卡金額就是旅遊帳戶的外幣 */
  var selCat=categoryById(draft.categoryId);
  var segBtn=function(type,label,cls){
    return '<button class="'+(draft.type===type?cls:"")+'" data-action="tx-type" data-type="'+type+'" aria-pressed="'+(draft.type===type)+'">'+label+"</button>";
  };
  var head="<h2>"+yuyuanSVG("mini-cat")+
    (draft.travelEntryId?"編輯待結算刷卡":cardMode?"刷卡登記":
     draft.id?"編輯紀錄":draft.isCopy?"複製紀錄":"記一筆")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    (draft.travelEntryId?""
      :'<div class="seg" id="txSeg" role="tablist" aria-label="支出、收入、轉帳（可左右滑動切換）">'+
       segBtn("expense","支出","on-exp")+segBtn("income","收入","on-inc")+segBtn("transfer","轉帳","on-tr")+"</div>"+
       "");

  /* 分類選擇頁：依大類別分組，點小類別選完自動回去 */
  if(draft.showCats&&!isTr){
    var catBtn=function(c,label){
      return '<button class="catbtn'+(c.id===draft.categoryId?" on":"")+'" data-action="tx-cat" data-id="'+esc(c.id)+
        '" aria-label="'+esc(categoryPathLabel(c))+'">'+
        '<span class="ci">'+esc(c.icon)+"</span>"+esc(label||c.name)+"</button>";
    };
    /* 常用分類置頂：最常用的先出現，不用每次捲到大類別裡找 */
    var freqHtml=frequentCategories(
      draft.type==="income"?"income":"expense",draft.ledgerId,8)
      .filter(function(c){return cats.some(function(x){return x.id===c.id})})
      .map(function(c){return catBtn(c)}).join("");
    if(freqHtml)
      freqHtml='<div class="catgroup freq-cats"><div class="catgroup-head">'+
        icon("star")+'<span class="gname">常用分類</span>'+
        '<span class="gcount">依使用次數</span></div>'+
        '<div class="catgrid" role="listbox" aria-label="常用分類">'+
        freqHtml+"</div></div>";
    var groupsHtml=parentCategories(draft.type==="income"?"income":"expense").map(function(p){
      var kids=childCategories(p.id).filter(function(c){return !c.archived||c.id===draft.categoryId});
      var btns=kids.map(function(c){return catBtn(c)}).join("");
      if(!kids.length&&(!p.archived||p.id===draft.categoryId))btns=catBtn(p);
      else if(p.id===draft.categoryId)btns=catBtn(p,p.name+"（大類別）")+btns;
      if(!btns)return "";
      return '<div class="catgroup"><div class="catgroup-head"><span aria-hidden="true">'+esc(p.icon)+
        '</span><span class="gname">'+esc(p.name)+'</span><span class="gcount">大類別</span></div>'+
        '<div class="catgrid" role="listbox" aria-label="'+esc(p.name)+'的小類別">'+btns+"</div></div>";
    }).join("");
    openModal(head+
      '<button class="pickrow" data-action="tx-cat-back"><span class="pic" style="background:var(--teal-soft)">'+icon("chevronLeft")+'</span>'+
      '<span><span class="plab">選擇'+(draft.type==="income"?"收入":"支出")+'分類（大類別 › 小類別）</span>'+
      '<span class="pval">目前：'+esc(selCat?selCat.icon+" "+categoryPathLabel(selCat):"未選")+'</span></span></button>'+
      '<div class="catpicker">'+freqHtml+(groupsHtml||'<div class="empty">還沒有分類，請先到「帳本與分類」新增</div>')+"</div>","txsheet");
    bindTxEditorEvents();
    return;
  }

  var convertNote=convertNoteText();
  var dateField='<div class="compact-field"><label for="txDate">日期</label>'+
    '<input id="txDate" type="date" aria-label="日期" value="'+esc(draft.date)+'"></div>';
  /* 拆帳開關＋拆分列（支出／收入才有，轉帳不拆） */
  var splitHtml="";
  if(!isTr&&!cardMode&&!draft.advanceOn){
    var splitToggleHtml='<div class="split-toggle"><span><span class="st-lab">'+icon("split")+"拆帳"+
      hintBtn("一筆錢拆成多列：每列可以選不同分類、不同帳戶，例如超市一筆拆飲食＋日用品，或現金付一部分、信用卡付一部分。各列金額加總要等於總金額，圖表與預算依分類拆分計算，帳戶餘額依各列帳戶扣款。","拆帳")+
      "</span></span>"+
      '<button class="split-switch'+(splitOn?" on":"")+'" data-action="tx-split-toggle" '+
      'role="switch" aria-checked="'+splitOn+'" aria-label="拆帳開關"><i></i></button></div>';
    /* 拆帳時日期與開關同一排，把高度留給拆分列 */
    splitHtml=splitOn?'<div class="split-top">'+dateField+splitToggleHtml+"</div>"
      :splitToggleHtml;
    if(splitOn){
      var rowsHtml=(draft.splits||[]).map(function(r,i){
        return '<div class="split-row" data-split-idx="'+i+'">'+
          '<div class="split-row-head"><b>第 '+(i+1)+' 列</b>'+
          ((draft.splits||[]).length>2
            ?'<button class="split-del" data-action="tx-split-del" data-idx="'+i+
              '" aria-label="刪除第 '+(i+1)+' 列拆帳">'+icon("trash")+"刪除</button>":"")+
          "</div>"+
          '<div class="split-grid">'+
          '<div class="compact-field"><label>分類</label>'+
          '<select class="split-cat" aria-label="第 '+(i+1)+' 列分類">'+
          groupedCategoryOptions(draft.type,r.categoryId,false)+"</select></div>"+
          '<div class="compact-field"><label>'+(draft.type==="expense"?"付款帳戶":"入帳帳戶")+"</label>"+
          '<select class="split-acc" aria-label="第 '+(i+1)+' 列帳戶">'+
          accountOptions(r.accountId,null,draft.ledgerId)+"</select></div>"+
          '<div class="compact-field split-amount"><label for="splitAmt'+i+'">金額（'+esc(draft.currency)+'）</label>'+
          '<input class="split-amt" id="splitAmt'+i+'" type="text" inputmode="none" readonly data-calc '+
          'data-calc-title="第 '+(i+1)+' 列金額" placeholder="0" '+
          'aria-label="第 '+(i+1)+' 列金額（點按用計算機輸入）" value="'+esc(r.amount)+'"></div>'+
          '<div class="compact-field"><label>備註（選填）</label>'+
          '<input class="split-note-input" type="text" placeholder="例如：食材" '+
          'aria-label="第 '+(i+1)+' 列備註" value="'+esc(r.note||"")+'"></div>'+
          "</div></div>";
      }).join("");
      splitHtml+='<div class="split-list" aria-label="拆帳各列">'+rowsHtml+
        '<button class="split-add" data-action="tx-split-add">'+icon("plus")+" 新增一列</button></div>"+
        '<div class="split-summary'+(splitDraftTotals().diffCents===0?" ok":"")+
        '" id="splitSummary" aria-live="polite">'+splitSummaryHtml()+"</div>";
    }
  }
  openModal(head+
    '<div class="amountbox"><span class="muted small">'+(isTr?"轉出":cardMode?"刷卡金額":splitOn?"總金額":"金額")+'</span>'+
      '<input id="txAmount" type="text" inputmode="none" readonly data-calc '+
        'data-calc-title="'+(isTr?"轉出金額":cardMode?"刷卡金額（外幣）":splitOn?"總金額":"金額")+'" placeholder="0" value="'+esc(draft.amount)+
        '" aria-label="'+(isTr?"轉出金額":cardMode?"刷卡金額（外幣）":splitOn?"總金額":"金額")+'（點按用計算機輸入）">'+
      (isTr||cardMode
        ?'<span class="chip" style="cursor:default;min-height:36px;padding:5px 12px">'+esc(draft.currency)+"</span>"
        :'<select id="txCurrency" aria-label="幣別">'+currencyOptions(draft.currency,true)+"</select>")+
      '<button type="button" class="iconbtn" data-calc-target="txAmount" aria-label="開啟計算機輸入'+(isTr?"轉出金額":cardMode?"刷卡金額":splitOn?"總金額":"金額")+'">'+icon("calculator")+'</button>'+
    "</div>"+
    '<p class="convert-note" id="convertNote">'+esc(convertNote)+"</p>"+
    (!isTr&&!splitOn
      ?'<button class="pickrow" data-action="tx-cat-open" aria-label="分類，點按切換">'+
        '<span class="pic" style="background:'+esc(selCat?selCat.color+"26":"var(--surface2)")+'">'+esc(selCat?selCat.icon:"🧺")+"</span>"+
        '<span><span class="plab">分類（點進去切換）</span><span class="pval">'+esc(selCat?categoryPathLabel(selCat):"選擇分類")+"</span></span>"+
        '<span class="chev">'+icon("chevronRight")+'</span></button>'
      :"")+
    (isTr
      ?'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txAccount">轉出帳戶</label><select id="txAccount" aria-label="轉出帳戶">'+accountOptions(draft.accountId,null,draft.ledgerId)+"</select></div>"+
        '<div class="compact-field"><label for="txToAccount">轉入帳戶</label><select id="txToAccount" aria-label="轉入帳戶">'+accountOptions(draft.toAccountId,draft.accountId,draft.ledgerId)+"</select></div></div>"+
        '<div class="compact-grid">'+dateField+
        '<div class="compact-field"><div class="compact-head"><label for="txToAmount">收到金額（'+esc(toAcc?toAcc.currency:"")+'）</label>'+
        hintBtn("轉入帳戶實際收到的金額。空白會依匯率自動換算；跨幣別轉帳有實際入帳金額時填這裡。","收到金額")+"</div>"+
        '<input id="txToAmount" type="text" inputmode="none" readonly data-calc data-calc-title="收到金額" '+
        'aria-label="轉入帳戶收到金額（點按用計算機輸入）" placeholder="自動換算" value="'+esc(draft.toAmount)+'"></div></div>'
      :splitOn
        ?""
        :'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txAccount">'+(cardMode?"旅遊帳戶":draft.type==="expense"?"付款帳戶":"入帳帳戶")+'</label>'+
        '<select id="txAccount" aria-label="'+(cardMode?"旅遊帳戶":"帳戶")+'">'+accountOptions(draft.accountId,null,draft.ledgerId)+"</select></div>"+dateField+"</div>")+
    splitHtml+travelDraftHtml()+
    (splitOn?'<div class="split-note-more">':"")+
    '<div class="note-row"><span aria-hidden="true">'+icon("note")+'</span>'+
      '<input id="txNote" type="text" aria-label="備註" placeholder="備註（例如：一蘭拉麵）" value="'+esc(draft.note)+'">'+
      hintBtn("例如：一蘭拉麵、福岡旅費。備註可以在明細搜尋。","備註")+"</div>"+
    '<button class="more-toggle" data-action="tx-more" aria-expanded="'+draft.showMore+'">'+
      (draft.showMore?"收起更多選項 "+icon("chevronUp"):"帳本・標籤"+(!isTr&&!cardMode&&draft.currency!==base?"・匯率":"")+" "+icon("chevronDown"))+"</button>"+
    (splitOn?"</div>":"")+
    (draft.showMore
      ?'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txLedger">帳本</label><select id="txLedger" aria-label="帳本">'+ledgerOptions(draft.ledgerId)+"</select></div>"+
        '<div class="compact-field"><div class="compact-head"><label for="txTags">標籤</label>'+
        hintBtn("用逗號分隔，可以一次加多個。例如：日本行, 必吃。明細搜尋找得到標籤。","標籤")+
        '</div><input id="txTags" type="text" aria-label="標籤" placeholder="日本行, 必吃" value="'+esc(draft.tags)+'"></div></div>'+
        (!isTr&&!cardMode&&draft.currency!==base
          ?'<div class="compact-grid" style="grid-template-columns:1fr"><div class="compact-field"><div class="compact-head"><label for="txRate">匯率：1 '+esc(draft.currency)+" = ? "+esc(base)+"</label>"+
           hintBtn("這筆錢換算成帳本基準幣別用的匯率。預設用「帳本與分類」的匯率表，可以改成實際換匯匯率。","匯率")+"</div>"+
           '<input id="txRate" type="number" step="any" min="0" value="'+esc(Math.round(draftRate()*10000)/10000)+'"></div></div>'
          :"")
      :"")+
    '<div class="tx-spacer"></div>'+
    '<div class="actions">'+
      (draft.travelEntryId
        ?'<button class="btn danger" data-action="travel-entry-delete" data-id="'+esc(draft.travelEntryId)+'" style="flex:0 0 auto">刪除</button>'
        :draft.id?'<button class="btn danger" data-action="tx-delete" style="flex:0 0 auto">刪除</button>':"")+
      '<button class="btn ghost" data-action="close-modal" style="flex:0 0 92px">取消</button>'+
      '<button class="btn '+(draft.type==="expense"?"coral":"")+'" data-action="tx-save">'+
      (cardMode?"掛待結算 ":"儲存 ")+icon("paw")+'</button>'+
    "</div>","txsheet");
  bindTxEditorEvents();
}
function setTxType(type){
  if(!draft||draft.type===type)return;
  collectDraft();
  /* 拆帳中切換類型：整筆欄位先同步第一列，轉帳／關拆帳時才有帳戶可用 */
  if(draft.split&&(draft.splits||[]).length){
    draft.categoryId=draft.splits[0].categoryId;
    draft.accountId=draft.splits[0].accountId;
  }
  draft.type=type;draft.showCats=false;
  if(type!=="expense"){draft.payMethod="cash";draft.advanceOn=false;draft.refundOn=false}
  /* 新的一筆切換類型：分類與帳戶換成該類型最常用／上次用的組合
     （編輯舊紀錄、拆帳中不動，避免蓋掉已選的） */
  if(!draft.id&&!draft.isCopy&&!draft.travelEntryId&&!draft.split){
    if(type!=="transfer"){
      var freq=frequentCategories(type,draft.ledgerId,1)[0];
      if(freq)draft.categoryId=freq.id;
    }
    var lastIds=lastUsedAccountIds(draft.ledgerId,type);
    if(lastIds&&accountById(lastIds.accountId)){
      draft.accountId=lastIds.accountId;
      draft.currency=accountById(lastIds.accountId).currency;
      draft.rate=null;
      if(type==="transfer"&&lastIds.toAccountId)
        draft.toAccountId=lastIds.toAccountId;
    }
  }
  if(type==="transfer"){
    var a=accountById(draft.accountId);
    if(a)draft.currency=a.currency;
    if(!draft.toAccountId||draft.toAccountId===draft.accountId){
      var o=ledgerAccounts(draft.ledgerId).filter(function(x){return !x.archived&&x.type!=="loan"&&x.id!==draft.accountId})[0];
      draft.toAccountId=o?o.id:null;
    }
  }
  renderTxEditor();
}
function bindTxEditorEvents(){
  var sheet=$(".sheet.txsheet");
  if(sheet&&!sheet.dataset.swipeBound){
    sheet.dataset.swipeBound="1";
    var sx=0,sy=0,skip=false;
    sheet.addEventListener("touchstart",function(ev){
      var t=ev.touches[0];sx=t.clientX;sy=t.clientY;
      skip=!!ev.target.closest("input,select,textarea,.catpicker,.split-list,.advance-list,.split-toggle");
    },{passive:true});
    sheet.addEventListener("touchend",function(ev){
      if(skip||!draft)return;
      var t=ev.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
      if(Math.abs(dx)<56||Math.abs(dx)<Math.abs(dy)*1.6)return;
      var order=["expense","income","transfer"],i=order.indexOf(draft.type);
      var next=dx<0?Math.min(2,i+1):Math.max(0,i-1);
      if(next!==i)setTxType(order[next]);
    },{passive:true});
  }
  var amt=$("#txAmount");
  if(amt)amt.addEventListener("input",function(){
    draft.amount=amt.value;updateConvertNote();
    if(draft.split)updateSplitSummary();
    if(draft.advanceOn)updateAdvanceNote();});
  /* 代墊列輸入即時更新摘要（不重繪，游標與捲動不跳） */
  $$(".advance-row .advance-amt").forEach(function(el){
    el.addEventListener("input",function(){updateAdvanceNote()});
  });
  $$(".advance-row .advance-person").forEach(function(el){
    el.addEventListener("input",function(){collectDraft()});
  });
  var cardSel=$("#txCardAccount");
  if(cardSel)cardSel.addEventListener("change",function(){
    draft.cardAccountId=cardSel.value});
  var refundAmt=$("#txRefundAmount");
  if(refundAmt)refundAmt.addEventListener("input",function(){
    draft.refundAmount=refundAmt.value});
  var refundSel=$("#txRefundAccount");
  if(refundSel)refundSel.addEventListener("change",function(){
    draft.refundAccountId=refundSel.value});
  /* 拆帳列輸入即時更新差額（不重繪，游標與捲動不跳） */
  $$(".split-row .split-amt,.split-row .split-note-input").forEach(function(el){
    el.addEventListener("input",function(){updateSplitSummary()});
  });
  $$(".split-row .split-cat,.split-row .split-acc").forEach(function(el){
    el.addEventListener("change",function(){collectDraft()});
  });
  var cur=$("#txCurrency");
  if(cur)cur.addEventListener("change",function(){collectDraft();draft.currency=cur.value;draft.rate=null;renderTxEditor()});
  var rate=$("#txRate");
  if(rate)rate.addEventListener("input",function(){draft.rate=parseFloat(rate.value)||null;updateConvertNote()});
  var acc=$("#txAccount");
  if(acc)acc.addEventListener("change",function(){
    collectDraft();draft.accountId=acc.value;
    var a=accountById(acc.value);
    if(!a||a.type!=="travel"){draft.payMethod="cash";draft.refundOn=false}
    if(draft.type!=="transfer"&&a&&!draft.id){draft.currency=a.currency;draft.rate=null}
    if(draft.type==="transfer"&&draft.toAccountId===draft.accountId){
      var other=ledgerAccounts(draft.ledgerId).filter(function(x){return !x.archived&&x.type!=="loan"&&x.id!==draft.accountId})[0];
      draft.toAccountId=other?other.id:null;draft.toAmountEdited=false;draft.toAmount="";
    }
    renderTxEditor();
  });
  var toAcc=$("#txToAccount");
  if(toAcc)toAcc.addEventListener("change",function(){
    collectDraft();draft.toAccountId=toAcc.value;
    if(!draft.toAmountEdited)draft.toAmount="";
    renderTxEditor();
  });
  var toAmt=$("#txToAmount");
  if(toAmt)toAmt.addEventListener("input",function(){draft.toAmount=toAmt.value;draft.toAmountEdited=true});
  var led=$("#txLedger");
  if(led)led.addEventListener("change",function(){
    collectDraft();draft.ledgerId=led.value;draft.rate=null;
    /* 帳戶是帳本獨立的：換帳本就換成新帳本的帳戶 */
    var accs=ledgerAccounts(draft.ledgerId).filter(function(a){return !a.archived&&a.type!=="loan"});
    var cur=accountById(draft.accountId);
    if(!cur||cur.ledgerId!==draft.ledgerId){
      draft.accountId=accs[0]?accs[0].id:null;
      if(!draft.id&&accs[0])draft.currency=accs[0].currency;
    }
    draft.cardAccountId=(creditAccountsOf(draft.ledgerId)[0]||{}).id||null;
    draft.refundAccountId=null;
    var toCur=accountById(draft.toAccountId);
    if(!toCur||toCur.ledgerId!==draft.ledgerId||draft.toAccountId===draft.accountId){
      var other=accs.filter(function(a){return a.id!==draft.accountId})[0];
      draft.toAccountId=other?other.id:null;draft.toAmountEdited=false;draft.toAmount="";
    }
    renderTxEditor();
  });
}
function updateConvertNote(){
  var el=$("#convertNote");if(!el||!draft)return;
  el.textContent=convertNoteText();
}
function saveTx(){
  collectDraft();
  var amount=evalAmountExpr(draft.amount);
  if(isNaN(amount)||amount<0){toast("請輸入 0 或大於 0 的金額");return}
  amount=round2(amount);
  var splitOn=!!draft.split&&draft.type!=="transfer";
  var splitRows=null;
  if(splitOn){
    var rows=draft.splits||[];
    if(rows.length<2){toast("拆帳至少要有兩列");return}
    for(var i=0;i<rows.length;i++){
      var r=rows[i],rc=categoryById(r.categoryId),ra=accountById(r.accountId);
      var raAmt=parseFloat(r.amount);
      if(!rc||rc.type!==draft.type){toast("第 "+(i+1)+" 列還沒選分類");return}
      if(!ra||ra.type==="loan"){toast("第 "+(i+1)+" 列還沒選帳戶");return}
      if(r.amount===""||!isFinite(raAmt)||raAmt<0||(amount>0&&raAmt===0)){
        toast("第 "+(i+1)+" 列金額要大於 0");return}
    }
    var st=splitDraftTotals();
    if(st.diffCents!==0){
      toast(st.diffCents>0
        ?"拆帳金額還差 "+fmtMoney(st.diffCents/100,draft.currency)+"，加總要等於總金額才能儲存"
        :"拆帳金額超出 "+fmtMoney(-st.diffCents/100,draft.currency)+"，加總要等於總金額才能儲存");
      updateSplitSummary();
      return;
    }
    splitRows=rows;
    draft.categoryId=rows[0].categoryId;
    draft.accountId=rows[0].accountId;
  }
  if(!draft.accountId){toast("這個帳本還沒有帳戶，請先到「記帳 → 帳戶」新增");return}
  if(!draft.date){toast("請選擇日期");return}
  if(draft.type==="transfer"&&
      (!draft.toAccountId||draft.toAccountId===draft.accountId)){
    toast("轉出與轉入帳戶不能相同");return}
  /* 代墊驗證（任何帳戶、現金／刷卡共用）：每列對象必填、金額大於 0，
     自己部分＋各列加總等於總額（自己部分由總額減代墊合計得出，
     所以合計不能超過總額） */
  var advRows=[],advAmt=0;
  if(draft.type==="expense"&&draft.advanceOn&&!splitOn){
    var draftAdvRows=draft.advances||[];
    if(!draftAdvRows.length){toast("請新增至少一列代墊");return}
    for(var ai=0;ai<draftAdvRows.length;ai++){
      var ar=draftAdvRows[ai];
      var aPerson=String(ar.person||"").trim();
      var aAmt=round2(parseFloat(ar.amount)||0);
      if(!aPerson){toast("第 "+(ai+1)+" 列代墊請填對象名字");return}
      if(!(aAmt>0)){toast("第 "+(ai+1)+" 列代墊請填大於 0 的金額");return}
      advRows.push({id:ar.id||uid("advance"),person:aPerson,amount:aAmt,
        loanEntryId:ar.loanEntryId||null});
    }
    advAmt=advanceRowsTotal(advRows);
    if(Math.round(advAmt*100)>Math.round(amount*100)){
      toast("代墊合計 "+fmtMoney(advAmt,draft.currency)+
        " 超過總金額 "+fmtMoney(amount,draft.currency));
      updateAdvanceNote();
      return;
    }
  }
  var refundAmt=0;
  if(draft.type==="expense"&&draft.refundOn&&!splitOn){
    refundAmt=round2(parseFloat(draft.refundAmount)||0);
    if(!(refundAmt>0)){toast("請填退稅金額");return}
    if(!draft.refundAccountId||!accountById(draft.refundAccountId)){
      toast("請選退稅預計退入的帳戶");return}
  }
  /* 刷卡待結算：不生成一般交易，先掛清單；結算時才扣卡與進圖表 */
  if(draftCardMode()){
    if(!(amount>0)){toast("請輸入刷卡金額");return}
    var cardAcc=accountById(draft.cardAccountId);
    if(!cardAcc||cardAcc.type!=="credit"){
      toast("請先選刷哪張信用卡（帳本裡還沒有信用卡就先新增）");return}
    var entry=draft.travelEntryId?travelEntryById(draft.travelEntryId):null;
    var isNewEntry=!entry;
    if(!entry){
      entry={id:uid("travel"),kind:"card",status:"pending",createdAt:Date.now()};
      travelEntries().push(entry);
    }
    Object.assign(entry,{
      ledgerId:draft.ledgerId,travelAccountId:draft.accountId,
      cardAccountId:cardAcc.id,date:draft.date,
      categoryId:draft.categoryId,foreignAmount:amount,
      currency:draft.currency,note:draft.note.trim(),
      tags:draft.tags.split(/[,，]/).map(function(x){return x.trim()}).filter(Boolean),
      updatedAt:Date.now()
    });
    entry.advances=syncAdvanceLoans({
      rows:advRows,previousLoanIds:draft.advanceOriginalLoanIds||[],
      ledgerId:draft.ledgerId,currency:draft.currency,
      date:draft.date,note:draft.note.trim(),cashAccountId:null,
      travelAccountId:draft.accountId,travelEntryId:entry.id});
    var cardAdvSum=advanceSummaryFields(entry.advances,draft.currency,amount);
    entry.advancePerson=cardAdvSum.person;
    entry.advanceForeign=cardAdvSum.amount;
    entry.loanEntryId=cardAdvSum.firstLoanId;
    saveRefundRegistration({
      existingId:draft.refundEntryId,on:!!draft.refundOn,
      ledgerId:draft.ledgerId,travelAccountId:draft.accountId,
      date:draft.date,foreignAmount:refundAmt,currency:draft.currency,
      expectedAccountId:draft.refundAccountId,note:draft.note.trim(),
      tags:entry.tags,relatedTravelId:entry.id});
    /* 編輯一般支出時改成刷卡待結算：原交易移除，代墊應收已改掛這筆待結算 */
    if(draft.id)
      state.transactions=state.transactions.filter(function(x){
        return x.id!==draft.id});
    ui.selectedDate=draft.date;ui.month=monthKey(draft.date);
    var cardReward=isNewEntry?gameRewardForTx({type:"expense"}):null;
    closeModal();commit({scrollY:modalReturnScrollY||0});
    toast(cardReward||("已掛待結算 "+fmtMoney(amount,draft.currency)+
      "，知道實際扣款後到旅遊帳戶頁結算 🧳"));
    return;
  }
  var ledger=ledgerById(draft.ledgerId),base=ledger.baseCurrency;
  var fromAcc=accountById(draft.accountId);
  var tags=draft.tags.split(/[,，]/).map(function(s){return s.trim()}).filter(Boolean);
  /* 現金代墊：交易只記自己部分（算支出），代墊部分走信用應收＋同步轉帳扣款 */
  var ownAmount=round2(amount-advAmt);
  var tx={
    id:draft.id||uid("tx"),ledgerId:draft.ledgerId,type:draft.type,date:draft.date,
    amount:round2(advAmt>0?ownAmount:amount),currency:draft.currency,
    categoryId:draft.type==="transfer"?null:draft.categoryId,
    accountId:draft.accountId,toAccountId:null,toAmount:null,
    note:draft.note.trim(),tags:tags,
    createdAt:draft.id?(state.transactions.filter(function(x){return x.id===draft.id})[0]||{}).createdAt||Date.now():Date.now(),
    updatedAt:Date.now()
  };
  if(draft.type==="transfer"){
    if(!draft.toAccountId||draft.toAccountId===draft.accountId){toast("轉出與轉入帳戶不能相同");return}
    var toAcc=accountById(draft.toAccountId);
    tx.currency=fromAcc.currency;
    tx.toAccountId=draft.toAccountId;
    var toAmt=parseFloat(draft.toAmount);
    tx.toAmount=round2((toAmt>0)?toAmt:convert(amount,tx.currency,toAcc.currency));
    tx.baseAmount=round2(convert(amount,tx.currency,base));
    tx.accountAmount=round2(amount);
  }else if(splitRows){
    /* 每列各自換算基準幣別與帳戶幣別；基準金額尾差併入最後一列，
       各列加總才會跟整筆 baseAmount 完全一致。 */
    var rate=draftRate(),baseTotal=round2(amount*rate),baseSum=0;
    tx.splits=splitRows.map(function(r,i){
      var rAmt=round2(parseFloat(r.amount));
      var rAcc=accountById(r.accountId);
      var rBase=i===splitRows.length-1?round2(baseTotal-baseSum)
        :round2(rAmt*rate);
      baseSum=round2(baseSum+rBase);
      return {id:r.id||uid("split"),categoryId:r.categoryId,
        accountId:r.accountId,amount:rAmt,baseAmount:rBase,
        accountAmount:round2(convert(rAmt,draft.currency,rAcc.currency)),
        note:(r.note||"").trim()};
    });
    tx.baseAmount=baseTotal;
    tx.accountAmount=tx.splits[0].accountAmount;
  }else{
    var effAmount=advAmt>0?ownAmount:amount;
    tx.baseAmount=round2(effAmount*draftRate());
    tx.accountAmount=round2(convert(effAmount,draft.currency,fromAcc.currency));
  }
  if(draft.id){
    var idx=state.transactions.findIndex(function(x){return x.id===draft.id});
    if(idx>=0){tx.recurringId=state.transactions[idx].recurringId;state.transactions[idx]=tx}
  }else state.transactions.push(tx);
  if(draft.type==="expense"&&!splitOn){
    /* 代墊各列應收同步：新增的列建應收、改過的列更新、
       刪掉的列與關掉代墊時的舊應收一併刪除；付款帳戶不分種類，
       每列都透過信用同步轉帳從付款帳戶扣款 */
    tx.advances=syncAdvanceLoans({
      rows:advRows,previousLoanIds:draft.advanceOriginalLoanIds||[],
      ledgerId:draft.ledgerId,currency:draft.currency,
      date:draft.date,note:draft.note.trim(),
      cashAccountId:draft.accountId,
      travelAccountId:fromAcc&&fromAcc.type==="travel"?fromAcc.id:null,
      sourceTxId:tx.id});
    if(tx.advances.length){
      var advSum=advanceSummaryFields(tx.advances,draft.currency,amount);
      tx.advanceLoanEntryId=advSum.firstLoanId;
      tx.advanceInfo={person:advSum.person,amount:advSum.amount,
        currency:draft.currency,total:amount};
    }else delete tx.advances;
    saveRefundRegistration({
      existingId:draft.refundEntryId,
      on:!!draft.refundOn&&fromAcc&&fromAcc.type==="travel",
      ledgerId:draft.ledgerId,
      travelAccountId:fromAcc&&fromAcc.type==="travel"?fromAcc.id:null,
      date:draft.date,foreignAmount:refundAmt,currency:draft.currency,
      expectedAccountId:draft.refundAccountId,note:draft.note.trim(),
      tags:tags,relatedTxId:tx.id});
  }else{
    /* 改成收入／轉帳／拆帳：原本連著的代墊應收與退稅登記清掉 */
    (draft.advanceOriginalLoanIds||[]).forEach(function(id){
      deleteAdvanceLoan(id)});
    if(draft.refundEntryId)saveRefundRegistration({
      existingId:draft.refundEntryId,on:false});
  }
  /* 編輯待結算刷卡時改成現金／其他類型：待結算紀錄移除，
     代墊應收已改掛新交易（或已在上面清掉），不留孤兒清單 */
  if(draft.travelEntryId)
    state.travel=travelEntries().filter(function(e){
      return e.id!==draft.travelEntryId});
  ui.selectedDate=draft.date;ui.month=monthKey(draft.date);
  var rewardMsg=draft.id?null:gameRewardForTx(tx);
  var wasCopy=!!draft.isCopy;
  closeModal();commit({scrollY:modalReturnScrollY||0});
  toast(rewardMsg||(advAmt>0
    ?"已儲存，自己 "+fmtMoney(ownAmount,draft.currency)+" 算支出，代墊 "+
      fmtMoney(advAmt,draft.currency)+" 已進信用應收（"+
      advRows.map(function(r){return r.person}).join("、")+"）"
    :(wasCopy?"已複製並儲存":"已儲存")+(accessToken?"，雲端同步中":"")));
}


/* ---------------- 旅遊編輯器（待結算編輯／結算／退稅） ---------------- */
/* 編輯待結算刷卡：借用記一筆編輯器（刷卡模式），儲存走 saveTx 的待結算分支 */
function openTravelCardEditor(entryId){
  var e=travelEntryById(entryId);
  if(!e||e.kind!=="card")return;
  if(e.status==="settled"){toast("這筆已結算，先取消結算才能編輯");return}
  var linkedRefund=travelEntries().filter(function(x){
    return x.kind==="refund"&&x.status==="pending"&&x.relatedTravelId===e.id})[0];
  var advRows=travelAdvances(e);
  draft={
    id:null,isCopy:false,type:"expense",ledgerId:e.ledgerId,date:e.date,
    amount:String(e.foreignAmount),currency:e.currency,rate:null,
    categoryId:e.categoryId,accountId:e.travelAccountId,toAccountId:null,
    toAmount:"",toAmountEdited:false,note:e.note||"",
    tags:(e.tags||[]).join(", "),showCats:false,showMore:false,
    split:false,splits:[],
    payMethod:"card",cardAccountId:e.cardAccountId,travelEntryId:e.id,
    advanceOn:advRows.length>0,
    advances:advRows.map(function(r){
      return {id:r.id,person:r.person,amount:String(r.amount),
        loanEntryId:r.loanEntryId||null};
    }),
    advanceOriginalLoanIds:advRows.map(function(r){
      return r.loanEntryId}).filter(Boolean),
    refundOn:!!linkedRefund,
    refundAmount:linkedRefund?String(linkedRefund.foreignAmount):"",
    refundAccountId:linkedRefund?linkedRefund.expectedAccountId:null,
    refundEntryId:linkedRefund?linkedRefund.id:null
  };
  renderTxEditor();
}
var travelDraft=null;
function openTravelSettleEditor(entryId){
  var e=travelEntryById(entryId);
  if(!e||e.kind!=="card"||e.status!=="pending")return;
  var card=accountById(e.cardAccountId);
  if(!card){toast("找不到這張信用卡帳戶");return}
  travelDraft={kind:"settle",entryId:e.id,feeEdited:false};
  var advRows=travelAdvances(e);
  var adv=advanceRowsTotal(advRows);
  openModal("<h2>"+icon("card")+" 刷卡結算"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<p class="small" style="margin:0 0 12px;background:var(--amber-soft);border-radius:12px;padding:10px 12px;line-height:1.7">'+
    esc(e.date)+" 刷卡 "+esc(fmtMoney(e.foreignAmount,e.currency))+
    (e.note?"・"+esc(e.note):"")+
    (adv>0?"<br>含代墊 "+esc(advanceRowsDetailLabel(advRows,e.currency)):"")+
    "<br>扣「"+esc(card.name)+"」（本金＋1.5% 手續費）</p>"+
    '<div class="grid2"><div class="field">'+
    fieldHead("travelTwd","實際扣款（"+esc(card.currency)+"）",
      "信用卡帳單上這筆的實際扣款金額。例如：刷 10,000 日幣，帳單扣 NT$2,150 就填 2150。")+
    '<input id="travelTwd" type="text" inputmode="none" readonly data-calc '+
    'data-calc-title="實際扣款" aria-label="實際扣款金額（點按用計算機輸入）" '+
    'placeholder="例如：2150" value=""></div>'+
    '<div class="field">'+
    fieldHead("travelFee","海外手續費（"+esc(card.currency)+"）",
      "自動以實際扣款×1.5% 四捨五入計算，會另外生成一筆手續費支出。帳單金額不同可以直接改。")+
    '<input id="travelFee" type="text" inputmode="none" readonly data-calc '+
    'data-calc-title="海外手續費" aria-label="海外手續費（點按用計算機輸入）" '+
    'placeholder="自動計算" value=""></div></div>'+
    '<div class="grid2"><div class="field"><label for="travelCat">本金分類</label>'+
    '<select id="travelCat" aria-label="本金分類">'+
    groupedCategoryOptions("expense",e.categoryId,false)+"</select></div>"+
    '<div class="field"><label for="travelFeeCat">手續費分類</label>'+
    '<select id="travelFeeCat" aria-label="手續費分類">'+
    groupedCategoryOptions("expense",
      e.feeCategoryId||overseasFeeCategory().id,false)+"</select></div></div>"+
    '<div class="field"><label for="travelSettleDate">結算日</label>'+
    '<input id="travelSettleDate" type="date" value="'+esc(todayStr())+'"></div>'+
    '<p class="small muted" id="travelSettleNote" aria-live="polite"></p>'+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn" data-action="travel-settle-save">結算 '+icon("paw")+"</button></div>");
  var twdEl=$("#travelTwd"),feeEl=$("#travelFee"),noteEl=$("#travelSettleNote");
  function refresh(){
    var twd=parseFloat(twdEl.value);
    if(isFinite(twd)&&twd>0){
      if(!travelDraft.feeEdited)feeEl.value=String(Math.round(twd*OVERSEAS_FEE_RATE));
      var fee=parseFloat(feeEl.value)||0;
      noteEl.textContent="信用卡共扣 "+fmtMoney(round2(twd+fee),card.currency)+
        "（本金 "+fmtMoney(twd,card.currency)+"＋手續費 "+
        fmtMoney(fee,card.currency)+"）";
    }else noteEl.textContent="填實際扣款後，手續費會自動算好";
  }
  twdEl.addEventListener("input",refresh);
  feeEl.addEventListener("input",function(){
    travelDraft.feeEdited=true;refresh()});
  refresh();
}
function saveTravelSettle(){
  if(!travelDraft||travelDraft.kind!=="settle")return;
  var e=travelEntryById(travelDraft.entryId);
  if(!e)return;
  var twd=parseFloat(formVal("travelTwd"));
  if(!(twd>0)){toast("請填信用卡實際扣款金額");return}
  var fee=parseFloat(formVal("travelFee"));
  settleTravelCard(e,{
    twdAmount:twd,
    feeAmount:isFinite(fee)?fee:null,
    categoryId:formVal("travelCat")||e.categoryId,
    feeCategoryId:formVal("travelFeeCat")||null,
    settledDate:formVal("travelSettleDate")||todayStr()
  });
  var card=accountById(e.cardAccountId);
  travelDraft=null;closeModal();
  commit({scrollY:modalReturnScrollY||0});
  toast("已結算，本金＋手續費共扣 "+
    fmtMoney(round2((+e.twdAmount||0)+(+e.feeAmount||0)),
      card?card.currency:"TWD")+" 🧳");
}
/* 登記／編輯退稅（旅遊頁直接登記，或編輯待退稅） */
function openTravelRefundEditor(entryId,travelAccountId){
  var e=entryId?travelEntryById(entryId):null;
  if(e&&e.status!=="pending"){toast("這筆已入帳，先取消入帳才能編輯");return}
  var tAcc=accountById(e?e.travelAccountId:travelAccountId);
  var ledgerId=e?e.ledgerId:(tAcc?tAcc.ledgerId:activeLedger().id);
  travelDraft={kind:"refund",entryId:e?e.id:null,
    travelAccountId:tAcc?tAcc.id:null,ledgerId:ledgerId};
  var defExpected=e?e.expectedAccountId:
    ((creditAccountsOf(ledgerId)[0]||{}).id||null);
  var relatedVal=e?(e.relatedTxId?"tx:"+e.relatedTxId
    :e.relatedTravelId?"card:"+e.relatedTravelId:""):"";
  var recentTx=sortedTx(ledgerTx(ledgerId).filter(function(t){
    return t.type==="expense"})).slice(0,30);
  var pendingCards=travelPendingCards(tAcc?tAcc.id:null);
  var relatedOpts='<option value="">不關聯</option>'+
    pendingCards.map(function(c){
      var v="card:"+c.id;
      return '<option value="'+esc(v)+'"'+(v===relatedVal?" selected":"")+">"+
        esc(c.date)+" 刷卡 "+esc(fmtMoney(c.foreignAmount,c.currency))+
        (c.note?"・"+esc(c.note):"")+"</option>";
    }).join("")+
    recentTx.map(function(t){
      var v="tx:"+t.id;
      return '<option value="'+esc(v)+'"'+(v===relatedVal?" selected":"")+">"+
        esc(t.date)+" "+esc(txTitle(t))+" "+esc(fmtMoney(t.amount,t.currency))+
        (t.note?"・"+esc(t.note):"")+"</option>";
    }).join("");
  openModal("<h2>"+icon("undo")+" "+(e?"編輯退稅登記":"登記退稅")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+

    '<div class="grid2"><div class="field">'+
    fieldHead("travelRefundAmt","退稅金額（外幣）","單據上寫的退稅外幣金額。例如：800 日幣。")+
    '<input id="travelRefundAmt" type="text" inputmode="none" readonly data-calc '+
    'data-calc-title="退稅金額" aria-label="退稅金額（點按用計算機輸入）" '+
    'placeholder="例如：800" value="'+esc(e?e.foreignAmount:"")+'"></div>'+
    '<div class="field"><label for="travelRefundCur">幣別</label>'+
    '<select id="travelRefundCur" aria-label="退稅幣別">'+
    currencyOptions(e?e.currency:(tAcc?tAcc.currency:"JPY"),true)+"</select></div></div>"+
    '<div class="field"><label for="travelRefundAcc">預計退入帳戶／信用卡</label>'+
    '<select id="travelRefundAcc" aria-label="預計退入帳戶">'+
    accountOptions(defExpected,null,ledgerId)+"</select></div>"+
    '<div class="grid2"><div class="field"><label for="travelRefundDate">登記日期</label>'+
    '<input id="travelRefundDate" type="date" value="'+
    esc(e?e.date:todayStr())+'"></div>'+
    '<div class="field"><label for="travelRefundRelated">關聯消費（選填）</label>'+
    '<select id="travelRefundRelated" aria-label="關聯消費">'+relatedOpts+
    "</select></div></div>"+
    '<div class="field"><label for="travelRefundNote">備註（選填）</label>'+
    '<input id="travelRefundNote" value="'+esc(e?e.note||"":"")+
    '" placeholder="例如：藥妝店退稅"></div>'+
    '<div class="actions">'+
    (e?'<button class="btn danger" data-action="travel-entry-delete" data-id="'+
      esc(e.id)+'">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn" data-action="travel-refund-save">儲存</button></div>');
}
function saveTravelRefund(){
  if(!travelDraft||travelDraft.kind!=="refund")return;
  var amt=parseFloat(formVal("travelRefundAmt"));
  if(!(amt>0)){toast("請填退稅金額");return}
  var accId=formVal("travelRefundAcc");
  if(!accId||!accountById(accId)){toast("請選預計退入的帳戶");return}
  var related=formVal("travelRefundRelated")||"";
  saveRefundRegistration({
    existingId:travelDraft.entryId,on:true,
    ledgerId:travelDraft.ledgerId,
    travelAccountId:travelDraft.travelAccountId,
    date:formVal("travelRefundDate")||todayStr(),
    foreignAmount:amt,currency:formVal("travelRefundCur"),
    expectedAccountId:accId,
    note:formVal("travelRefundNote").trim(),tags:[],
    relatedTxId:related.indexOf("tx:")===0?related.slice(3):null,
    relatedTravelId:related.indexOf("card:")===0?related.slice(5):null
  });
  travelDraft=null;closeModal();
  commit({scrollY:modalReturnScrollY||0});
  toast("已登記退稅，掛在待退稅清單 🧳");
}
/* 退稅實際入帳 */
function openTravelReceiveEditor(entryId){
  var e=travelEntryById(entryId);
  if(!e||e.kind!=="refund"||e.status!=="pending")return;
  var exp=accountById(e.expectedAccountId);
  travelDraft={kind:"receive",entryId:e.id};
  var defCur=exp?exp.currency:e.currency;
  var defAmt=round2(convert(e.foreignAmount,e.currency,defCur));
  openModal("<h2>"+icon("undo")+" 退稅入帳"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<p class="small" style="margin:0 0 12px;background:var(--green-soft);border-radius:12px;padding:10px 12px;line-height:1.7">'+
    esc(e.date)+" 登記退稅 "+esc(fmtMoney(e.foreignAmount,e.currency))+
    (e.note?"・"+esc(e.note):"")+"</p>"+
    '<div class="grid2"><div class="field">'+
    fieldHead("travelRecvAmt","實際退稅金額","實際入帳的金額。預設用目前匯率估算，照帳單改成實際數字。")+
    '<input id="travelRecvAmt" type="text" inputmode="none" readonly data-calc '+
    'data-calc-title="實際退稅金額" aria-label="實際退稅金額（點按用計算機輸入）" '+
    'value="'+esc(defAmt)+'"></div>'+
    '<div class="field"><label for="travelRecvCur">幣別</label>'+
    '<select id="travelRecvCur" aria-label="退稅入帳幣別">'+
    currencyOptions(defCur,true)+"</select></div></div>"+
    '<div class="field"><label for="travelRecvAcc">退入帳戶／信用卡</label>'+
    '<select id="travelRecvAcc" aria-label="退入帳戶">'+
    accountOptions(e.expectedAccountId,null,e.ledgerId)+"</select></div>"+
    '<div class="grid2"><div class="field"><label for="travelRecvCat">分類</label>'+
    '<select id="travelRecvCat" aria-label="退稅分類">'+
    groupedCategoryOptions("income",refundIncomeCategory().id,false)+
    "</select></div>"+
    '<div class="field"><label for="travelRecvDate">入帳日期</label>'+
    '<input id="travelRecvDate" type="date" value="'+esc(todayStr())+'"></div></div>'+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn" data-action="travel-receive-save">入帳 '+icon("paw")+"</button></div>");
}
function saveTravelReceive(){
  if(!travelDraft||travelDraft.kind!=="receive")return;
  var e=travelEntryById(travelDraft.entryId);
  if(!e)return;
  var amt=parseFloat(formVal("travelRecvAmt"));
  if(!(amt>0)){toast("請填實際退稅金額");return}
  var accId=formVal("travelRecvAcc");
  if(!accId||!accountById(accId)){toast("請選退入的帳戶");return}
  receiveTravelRefund(e,{
    amount:amt,currency:formVal("travelRecvCur"),accountId:accId,
    categoryId:formVal("travelRecvCat")||null,
    date:formVal("travelRecvDate")||todayStr()
  });
  travelDraft=null;closeModal();
  commit({scrollY:modalReturnScrollY||0});
  toast("退稅已入帳 "+fmtMoney(amt,e.receivedCurrency)+" 🧳");
}

/* ---------------- other editors ---------------- */
var formCtx=null;
function openAccountEditor(id,preset){
  var a=id?accountById(id):null;
  preset=preset||{};
  var presetType=a?a.type:(preset.type||"cash");
  formCtx={kind:"account",id:id||null};
  var feeCfg=a?normalizeFeeConfig(a.feeConfig||state.settings.investmentFees)
              :normalizeFeeConfig(state.settings.investmentFees);
  var feeMode=a&&a.feeMode==="custom"?"custom":"global";
  var accLedgerId=a?a.ledgerId:activeLedger().id;
  var settleOpts='<option value="">未設定（買賣不自動扣款）</option>'+
    settlementBankOptions(accLedgerId,id,a?a.settlementAccountId:null);
  var invFields='<div id="invAccountFields"'+(presetType==="investment"?"":' style="display:none"')+">"+
    '<h3 class="muted" style="margin:16px 0 8px">'+icon("trend")+' 投資帳戶設定</h3>'+
    '<div class="field">'+fieldHead("fSettlementAccount","交割帳戶",
      "買賣股票自動扣款／入帳的帳戶，只能選同帳本的銀行帳戶。未設定時用投資帳戶裡的現金，不自動扣款。")+
      '<select id="fSettlementAccount">'+settleOpts+"</select></div>"+
    '<div class="field">'+fieldHead("fSettlementNo","交割帳號（選填）",
      "銀行帳號，選填，只作紀錄用。例如：01234567890123。")+
      '<input id="fSettlementNo" value="'+esc(a?a.settlementAccountNo||"":"")+
      '" placeholder="例如：01234567890123" autocomplete="off" inputmode="numeric"></div>'+
    '<div class="field">'+fieldHead("fFeeMode","手續費運算方式",
      "跟隨全域設定，或這個帳戶自訂。手續費＝成交金額 × 費率 × 折扣倍率，依小數處理取整，不低於最低手續費；賣出另外加證交稅。")+
      '<select id="fFeeMode">'+
      '<option value="global"'+(feeMode==="global"?" selected":"")+
        ">跟隨「設定 → 投資手續費設定」</option>"+
      '<option value="custom"'+(feeMode==="custom"?" selected":"")+
        ">這個帳戶自訂</option></select></div>"+
    '<div id="fFeeCustom"'+(feeMode==="custom"?"":' style="display:none"')+">"+
      feeFieldsHtml("fFee",feeCfg)+"</div>"+
    (a?settlementWarningHtml(a,a.settlementAccountId):"")+
    "</div>";
  openModal("<h2>"+(a?"編輯帳戶":"新增帳戶")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="grid2"><div class="field">'+fieldHead("fName","名稱","例如：玉山銀行、現金錢包。")+
    '<input id="fName" value="'+esc(a?a.name:(preset.name||""))+'" placeholder="例如：玉山銀行"></div>'+
    '<div class="field">'+fieldHead("fLedger","所屬帳本",
      "帳戶是帳本獨立的：切換帳本只會看到該帳本的帳戶與淨資產。")+
    '<select id="fLedger">'+ledgerOptions(accLedgerId)+"</select></div></div>"+
    '<div class="grid2"><div class="field"><div class="field-head"><label for="fType">類型 <span id="fTypeIcon">'+esc(ACCOUNT_TYPE_ICONS[presetType]||"🧺")+'</span></label>'+
      hintBtn("圖示跟著類型走。信用帳戶一個就夠，裡面依對象分人：欠款先登記不扣錢、還了才扣；借出不算支出、拿回不算收入；房貸／信貸可設分期計畫拆本金利息。投資帳戶可以記持股買賣。旅遊帳戶是外幣錢包：換好的外幣轉進去，現金扣外幣、刷卡先掛待結算、退稅與代墊都在旅遊帳戶頁集中管理。","類型")+
      '</div><select id="fType">'+
      Object.keys(ACCOUNT_TYPES).map(function(k){return '<option value="'+k+'"'+(presetType===k?" selected":"")+">"+ACCOUNT_TYPE_ICONS[k]+" "+ACCOUNT_TYPES[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field"><label for="fCurrency">幣別</label><select id="fCurrency">'+currencyOptions(a?a.currency:(preset.currency||"TWD"))+"</select></div></div>"+
    '<div class="field">'+fieldHead("fOpening","期初餘額",
      "開始記帳前帳戶裡已有的錢，目前餘額＝期初餘額＋所有紀錄自動計算。投資帳戶的期初餘額視為還沒買股票的現金，買進後餘額以股票市值＋未投資現金計算。信用帳戶的期初餘額是還沒分人的淨額（應收為正、應付為負），通常填 0，之後在帳戶裡分人登記。")+
    '<input id="fOpening" type="text" inputmode="none" readonly data-calc data-calc-negative="1" '+
    'data-calc-title="期初餘額" aria-label="期初餘額（點按用計算機輸入）" value="'+esc(a?a.opening:0)+'"></div>'+
    invFields+
    (a?'<p class="small muted">目前餘額 '+esc(fmtMoney(accountBalance(a),a.currency))+"</p>":"")+
    '<div class="radio-card"><label class="rc-main"><input type="checkbox" id="fInclude" aria-label="計入總資產"'+(!a||a.includeInAssets!==false?" checked":"")+'><b>計入總資產</b></label>'+
    hintBtn("關閉後這個帳戶不算進淨資產，紀錄與餘額照常保留。","計入總資產")+"</div>"+
    (a?'<div class="radio-card"><label class="rc-main"><input type="checkbox" id="fArchived" aria-label="封存"'+(a.archived?" checked":"")+'><b>封存帳戶</b></label>'+
    hintBtn("封存後不再出現在記帳選單與帳戶列表，舊紀錄保留；要恢復使用，到「設定 → 已封存帳戶」移出封存。","封存帳戶")+"</div>":"")+
    '<div class="actions">'+(a?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
/* ---------------- 信用紀錄編輯器 ---------------- */
var loanDraft=null;
function loanCashAccounts(acc){
  return sortedAccounts(state.accounts.filter(function(a){
    return a.ledgerId===acc.ledgerId&&!a.archived&&
      a.type!=="loan"&&a.type!=="investment";
  }));
}
function loanCashOptions(acc,kind,selected){
  var noneLabel=kind==="borrow"?"不入帳，只登記欠款（代墊／先欠著）"
    :kind==="lend"?"不扣款，只登記（代墊已記過支出）"
    :"不動現金，只登記（抵銷／其他方式結清）";
  return '<option value=""'+(!selected?" selected":"")+">"+noneLabel+"</option>"+
    loanCashAccounts(acc).map(function(a){
      return '<option value="'+esc(a.id)+'"'+(a.id===selected?" selected":"")+">"+
        esc(accountIcon(a))+" "+esc(a.name)+"（"+esc(a.currency)+"）</option>";
    }).join("");
}
var LOAN_KIND_HELP={
  borrow:"登記我欠對方多少（原始幣別）。有拿到現金選入帳帳戶，餘額會增加、明細是轉帳，不算收入；只登記就先不動錢，確定還了記「還款」才扣款。",
  lend:"借出去的錢從選的帳戶確實扣掉、餘額減少，明細看得到轉帳，但不算支出；信用這邊記他欠你的原始幣別金額，之後收回也不算收入。",
  repay:"從選的帳戶扣款還給對方，餘額減少、明細是轉帳，不算支出。金額填實際付出的錢（帳戶幣別），可以部分還款。",
  collect:"對方還的錢回到選的帳戶，餘額增加、明細是轉帳，不算收入。金額填實際收到的錢（帳戶幣別），可以部分收回，與原始欠款的差額會顯示。"
};
var LOAN_CASH_LABEL={
  borrow:"現金入帳帳戶（有拿到現金才選）",
  lend:"從哪個帳戶借出",
  repay:"從哪個帳戶還款",
  collect:"收回到哪個帳戶"
};
function openLoanEditor(accountId,preset){
  preset=preset||{};
  var acc=accountById(accountId);
  if(!acc)return;
  var e=preset.entryId?loanEntryById(preset.entryId):null;
  if(e&&e.planId&&!e.installmentNo&&(e.kind==="borrow"||e.kind==="lend")){
    toast("這是分期計畫的本金紀錄，請在計畫裡編輯金額");
    openLoanPlanEditor(accountId,e.planId);
    return;
  }
  var kind=e?e.kind:(preset.kind||"borrow");
  var cashDefault=e?e.cashAccountId
    :preset.cashAccountId!==undefined?preset.cashAccountId
    :kind==="borrow"?"":((loanCashAccounts(acc)[0]||{}).id||"");
  var orig=e?loanOrig(e,acc):null;
  /* 金額欄填的是「實際收／付的現金」：有現金紀錄就帶實際金額，
     只登記的帶原始欠款金額。分期帶本金＋利息的實際總額。 */
  var amountInit="";
  if(e){
    if(e.cashAmount!=null)
      amountInit=String(round2(+e.cashAmount+
        (+e.interestPart?convert(+e.interestPart,acc.currency,
          e.cashCurrency||acc.currency):0)));
    else if(e.paymentAmount!=null)amountInit=String(e.paymentAmount);
    else amountInit=String(orig.amount);
  }else if(preset.amount!=null)amountInit=String(preset.amount);
  loanDraft={
    accountId:accountId,entryId:e?e.id:null,kind:kind,
    person:e?e.person:(preset.person||""),
    amount:amountInit,
    currency:orig?orig.currency:acc.currency,
    settleAmount:(e&&(kind==="collect"||kind==="repay"))
      ?String(orig.amount):"",
    settleCurrency:orig?orig.currency:"",
    date:e?e.date:(preset.date||todayStr()),
    dueDate:e?(e.dueDate||""):"",
    cashAccountId:cashDefault||"",
    note:e?(e.note||""):"",
    planId:e?(e.planId||null):(preset.planId||null),
    installmentNo:e?(e.installmentNo||null):(preset.installmentNo||null),
    principalPart:preset.principalPart!=null?preset.principalPart
      :(e?+e.amount||0:null),
    interestPart:preset.interestPart!=null?preset.interestPart
      :(e?+e.interestPart||0:0)
  };
  renderLoanEditor();
}
function collectLoanDraft(){
  if(!loanDraft)return;
  var g=function(id){var el=document.getElementById(id);return el?el.value:null};
  var v;
  if((v=g("loanPerson"))!==null)loanDraft.person=v;
  if((v=g("loanAmount"))!==null)loanDraft.amount=v;
  if((v=g("loanCurrency"))!==null)loanDraft.currency=v;
  if((v=g("loanSettleAmount"))!==null)loanDraft.settleAmount=v;
  if((v=g("loanSettleCurrency"))!==null)loanDraft.settleCurrency=v;
  if((v=g("loanDate"))!==null)loanDraft.date=v;
  if((v=g("loanDueDate"))!==null)loanDraft.dueDate=v;
  if((v=g("loanCash"))!==null)loanDraft.cashAccountId=v;
  if((v=g("loanNote"))!==null)loanDraft.note=v;
}
/* 金額欄的幣別：選了現金帳戶就跟帳戶幣別走（收回／還款填實際
   收到／付出的錢），只登記時用自己選的欠款幣別。 */
function loanInputCurrency(d,acc){
  var cash=d.cashAccountId?accountById(d.cashAccountId):null;
  return cash?cash.currency:(d.currency||acc.currency);
}
function renderLoanEditor(){
  var d=loanDraft,acc=accountById(d.accountId);
  if(!acc)return;
  var people=loanSummary(acc).people.map(function(p){return p.person});
  var person=(d.person||"").trim();
  var cashAcc=d.cashAccountId?accountById(d.cashAccountId):null;
  var inputCur=loanInputCurrency(d,acc);
  var plan=d.planId?loanPlanById(d.planId):null;
  /* 未結清欠款依原始幣別分開（編輯時先扣掉自己這筆） */
  var curs=person?loanPersonCurrencies(acc.id,person,acc,d.entryId):[];
  var bal=person?loanPersonBalance(acc.id,person,d.entryId):0;
  var isSettle=(d.kind==="collect"||d.kind==="repay")&&!plan;
  var wantSign=d.kind==="collect"?1:-1;
  var targets=curs.filter(function(x){
    return isSettle&&x.balance*wantSign>0});
  var settleCur=d.settleCurrency||"";
  if(!targets.some(function(x){return x.currency===settleCur}))
    settleCur=targets.length?targets.slice().sort(function(a,b){
      return Math.abs(convert(b.balance,b.currency,acc.currency))-
             Math.abs(convert(a.balance,a.currency,acc.currency))})[0].currency
      :inputCur;
  d.settleCurrency=settleCur;
  var target=targets.filter(function(x){
    return x.currency===settleCur})[0]||null;
  var showSettle=isSettle&&(settleCur!==inputCur||targets.length>1);
  /* 全部收回／還清只放一顆：金額欄帶實際收／付的估算值
     （依目前匯率換算，可改成實際拿到的錢），沖銷欄帶原始欠款全額 */
  var fullBtn="";
  if(isSettle&&target){
    var fullOrig=Math.abs(target.balance);
    var fullCash=round2(convert(fullOrig,settleCur,inputCur));
    fullBtn='<button class="chip" data-action="loan-fill-full" data-v="'+
      fullCash+'" data-settle="'+fullOrig+'" data-settle-cur="'+
      esc(settleCur)+'">'+(d.kind==="collect"?"全部收回 ":"全部還清 ")+
      esc(fmtMoney(fullOrig,settleCur))+" "+esc(settleCur)+
      (settleCur!==inputCur
        ?"（約 "+esc(fmtMoney(fullCash,inputCur))+" "+esc(inputCur)+
         "，實際金額可改）":"")+"</button>";
  }
  var amountLabel=plan?"本期實際"+(d.kind==="collect"?"收到":"繳款")+
      "總額（"+inputCur+"）"
    :d.kind==="collect"?"實際收到金額（"+inputCur+"）"
    :d.kind==="repay"?"實際還款金額（"+inputCur+"）"
    :d.kind==="lend"?"借出金額（"+inputCur+"）"
    :"借入金額（"+inputCur+"）";
  var splitHtml=plan
    ?'<p class="small" style="margin:0 0 12px;background:var(--amber-soft);border-radius:12px;padding:10px 12px">'+
      icon("home")+" "+esc(plan.name||"分期計畫")+" 第 "+esc(d.installmentNo||"")+" 期：本金 "+
      esc(fmtMoney(d.principalPart||0,acc.currency))+"＋利息 "+
      esc(fmtMoney(d.interestPart||0,acc.currency))+"（"+esc(acc.currency)+"）。"+
      "</p>"
    :"";
  var outstandingHtml=person&&(curs.length||bal)
    ?'<p class="small muted" style="margin:-4px 2px 12px">目前'+
      esc(loanCurrenciesLabel(curs))+
      (curs.some(function(x){return x.currency!==acc.currency})
        ?"（≈ "+esc(fmtMoney(Math.abs(bal),acc.currency))+" "+esc(acc.currency)+"）"
        :"")+"</p>"
    :"";
  openModal("<h2>"+icon("receipt")+" "+(d.entryId?"編輯信用紀錄":"新增信用紀錄")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="field-head"><span style="font-size:.82rem;font-weight:700;color:var(--muted)">類型</span>'+
    hintBtn(LOAN_KIND_HELP[d.kind],"類型")+"</div>"+
    '<div class="seg seg4" role="group" aria-label="信用類型">'+
    ["borrow","lend","repay","collect"].map(function(k){
      return '<button data-action="loan-kind" data-kind="'+k+'" aria-pressed="'+
        (d.kind===k)+'" class="'+(d.kind===k?"on-loan":"")+'">'+
        loanKindIcon(LOAN_KINDS[k])+" "+LOAN_KINDS[k].label+"</button>";
    }).join("")+"</div>"+
    splitHtml+
    '<div class="field">'+fieldHead("loanPerson","對象",
      "打名字就好，第一次會自動建立這個人。例如：小明、媽媽、銀行。")+
      '<input id="loanPerson" value="'+esc(d.person)+'" placeholder="例如：小明、媽媽、銀行" '+
      'list="loanPersons" autocomplete="off"><datalist id="loanPersons">'+
      people.map(function(n){return '<option value="'+esc(n)+'">'}).join("")+
      "</datalist></div>"+
    outstandingHtml+
    '<div class="field">'+fieldHead("loanCash",esc(LOAN_CASH_LABEL[d.kind]),
      "金額幣別跟著這個帳戶走：選旅遊帳戶就是外幣、選銀行就是台幣。選「不入帳／不扣款」就只登記欠款，不動現金。借還錢都不算收入支出，但帳戶餘額會確實增減，明細看得到轉帳。")+
      '<select id="loanCash">'+loanCashOptions(acc,d.kind,d.cashAccountId)+"</select></div>"+
    '<div class="grid2"><div class="field">'+fieldHead("loanAmount",esc(amountLabel),
      plan?"本期應繳總額（本金＋利息），幣別跟著帳戶走。"
          :"幣別跟著上面選的帳戶走，填實際收／付的錢。例如：3000。"+LOAN_KIND_HELP[d.kind])+
      '<input id="loanAmount" type="text" inputmode="none" readonly data-calc data-calc-title="'+
      esc(amountLabel)+'" aria-label="'+esc(amountLabel)+'（點按用計算機輸入）" value="'+
      esc(d.amount)+'" placeholder="例如：3000"></div>'+
    (cashAcc
      ?(showSettle
        ?'<div class="field">'+fieldHead("loanSettleAmount",
            "沖銷欠款（"+esc(settleCur)+"）",
            "這次收回／還款要沖掉多少原始幣別的欠款。全部結清就填欠款全額；部分收回可依比例填，實際收到與欠款的差額會顯示。")+
          '<input id="loanSettleAmount" type="text" inputmode="none" readonly data-calc '+
          'data-calc-title="沖銷欠款（'+esc(settleCur)+'）" aria-label="沖銷欠款（'+
          esc(settleCur)+'，點按用計算機輸入）" value="'+esc(d.settleAmount)+
          '" placeholder="例如：'+(target?Math.abs(target.balance):"5000")+'">'+
          (targets.length>1
            ?'<select id="loanSettleCurrency" aria-label="沖銷欠款幣別" style="margin-top:8px">'+
              targets.map(function(x){
                return '<option value="'+esc(x.currency)+'"'+
                  (x.currency===settleCur?" selected":"")+">欠款 "+
                  esc(fmtMoney(Math.abs(x.balance),x.currency))+" "+
                  esc(x.currency)+"</option>"}).join("")+"</select>"
            :"")+"</div>"
        :'<div class="field"><label>幣別</label><p class="small muted" '+
          'style="margin:10px 2px 0">'+esc(inputCur)+"（跟著「"+
          esc(cashAcc.name)+"」帳戶）</p></div>")
      :'<div class="field">'+fieldHead("loanCurrency","欠款幣別",
          "只登記、不動現金時，欠款用哪個幣別記。例如旅遊代墊先登記 JPY，之後收台幣再填實際收到金額。")+
        '<select id="loanCurrency">'+CURRENCIES.map(function(c){
          return '<option value="'+c.code+'"'+
            (c.code===inputCur?" selected":"")+">"+c.code+" "+esc(c.name)+
            "</option>"}).join("")+"</select></div>")+
    "</div>"+
    (fullBtn?'<div style="margin:-2px 0 12px">'+fullBtn+"</div>":"")+

    '<div class="grid2"><div class="field"><label for="loanDate">日期</label>'+
      '<input id="loanDate" type="date" value="'+esc(d.date)+'"></div>'+
    '<div class="field">'+fieldHead("loanDueDate","到期日（選填）","約定要還清的日期，選填，只作提醒與紀錄。")+
      '<input id="loanDueDate" type="date" value="'+esc(d.dueDate)+'"></div></div>'+
    '<div class="field">'+fieldHead("loanNote","備註（選填）","例如：福岡旅費代墊。")+
      '<input id="loanNote" value="'+esc(d.note)+'" placeholder="例如：福岡旅費代墊"></div>'+
    '<div class="actions">'+
      (d.entryId?'<button class="btn danger" data-action="loan-entry-delete">刪除</button>':"")+
      '<button class="btn ghost" data-action="close-modal">取消</button>'+
      '<button class="btn" data-action="loan-save">儲存</button></div>');
}
function saveLoanEntry(){
  collectLoanDraft();
  var d=loanDraft,acc=accountById(d.accountId);
  if(!acc)return;
  var person=(d.person||"").trim();
  if(!person){toast("請輸入對象名字");return}
  var total=parseFloat(d.amount);
  if(!(total>0)){toast("請輸入大於 0 的金額");return}
  if(!d.date){toast("請選擇日期");return}
  var cashAcc=d.cashAccountId?accountById(d.cashAccountId):null;
  var inputCur=loanInputCurrency(d,acc);
  var interest=d.planId?round2(+d.interestPart||0):0;
  var principal,origAmount,origCurrency,cashAmount=null,cashCurrency=null;
  if(d.planId){
    /* 分期：金額欄是實際收／付總額（帳戶幣別），換回信用幣別拆本息 */
    var totalAcc=round2(convert(total,inputCur,acc.currency));
    principal=round2(totalAcc-interest);
    if(principal<0){
      toast("金額比本期利息 "+fmtMoney(interest,acc.currency)+" 還少，請確認");
      return;
    }
    origAmount=principal;origCurrency=acc.currency;
    if(cashAcc){
      cashCurrency=inputCur;
      cashAmount=round2(total-convert(interest,acc.currency,inputCur));
    }
  }else if(d.kind==="lend"||d.kind==="borrow"){
    /* 借出／借入：金額就是原始欠款，幣別跟著付款／入帳帳戶 */
    origAmount=round2(total);origCurrency=inputCur;
    principal=round2(convert(total,inputCur,acc.currency));
    if(cashAcc){cashAmount=round2(total);cashCurrency=inputCur}
  }else{
    /* 收回／還款：金額是實際收／付的錢（帳戶幣別），
       沖銷的是原始幣別欠款，兩者可以不同幣別、不同金額 */
    origCurrency=d.settleCurrency||inputCur;
    var settle=origCurrency===inputCur?total:parseFloat(d.settleAmount);
    if(!(settle>0))
      settle=round2(convert(total,inputCur,origCurrency));
    origAmount=round2(settle);
    var curs=loanPersonCurrencies(acc.id,person,acc,d.entryId);
    var out=curs.filter(function(x){
      return x.currency===origCurrency})[0];
    var outOrig=out?Math.abs(out.balance):0;
    var outAcc=Math.abs(loanPersonBalance(acc.id,person,d.entryId));
    if(outOrig>0&&origAmount>=outOrig-0.005)
      principal=round2(outAcc);            /* 全部結清：帳面值一次沖完 */
    else if(outOrig>0)
      principal=round2(outAcc*origAmount/outOrig); /* 部分：依比例分攤 */
    else
      principal=round2(convert(origAmount,origCurrency,acc.currency));
    if(cashAcc){cashAmount=round2(total);cashCurrency=inputCur}
  }
  if(!Array.isArray(state.loans))state.loans=[];
  var e=d.entryId?loanEntryById(d.entryId):null;
  if(!e){
    e={id:uid("loan"),createdAt:Date.now()};
    state.loans.push(e);
  }
  Object.assign(e,{
    accountId:acc.id,ledgerId:acc.ledgerId,person:person,kind:d.kind,
    amount:principal,
    paymentAmount:d.planId?round2(convert(total,inputCur,acc.currency)):null,
    interestPart:d.planId?interest:null,
    origAmount:origAmount,origCurrency:origCurrency,
    cashAmount:cashAmount,cashCurrency:cashCurrency,
    planId:d.planId||null,installmentNo:d.installmentNo||null,
    date:d.date,dueDate:d.dueDate||null,
    cashAccountId:d.cashAccountId||null,note:(d.note||"").trim(),
    advanceDays:Math.min(31,Math.max(0,parseInt(d.advanceDays,10)||0)),
    updatedAt:Date.now()
  });
  if(e.advanceForeign!=null&&d.kind==="lend"){
    e.advanceForeign=origAmount;e.advanceCurrency=origCurrency;
  }
  syncLoanTx(e,acc);
  ui.accountDetail=acc.id;ui.loanPerson=person;
  if(d.planId)ui.loanPlanId=d.planId;
  loanDraft=null;closeModal();
  commit({scrollY:modalReturnScrollY||0});
  toast("已儲存 🧾 "+person+"："+
    loanCurrenciesLabel(loanPersonCurrencies(acc.id,person,acc)));
}
function deleteLoanEntry(){
  var e=loanDraft&&loanDraft.entryId?loanEntryById(loanDraft.entryId):null;
  if(!e)return;
  confirmModal("刪除這筆信用紀錄？",
    "「"+LOAN_KINDS[e.kind].label+" "+fmtMoney(
      e.paymentAmount!=null?e.paymentAmount:e.amount,
      (accountById(e.accountId)||{}).currency||"TWD")+"」（"+e.person+"，"+e.date+
    "）刪除後同步的現金紀錄也會一起刪除，無法復原。",
    "刪除",function(){
      /* 刪掉計畫某一期：記下來不要再自動補回來，想補再手按繳期 */
      if(e.planId&&e.installmentNo){
        var delPlan=loanPlanById(e.planId);
        if(delPlan){
          if(!delPlan.skipAutoNos)delPlan.skipAutoNos={};
          delPlan.skipAutoNos[e.installmentNo]=true;
        }
      }
      state.transactions=state.transactions.filter(function(t){
        return t.id!==e.txId&&t.id!==e.interestTxId});
      state.loans=state.loans.filter(function(x){return x.id!==e.id});
      loanDraft=null;closeModal();
      commit({scrollY:modalReturnScrollY||0});toast("已刪除");
    },true);
}
function openLoanRename(acc,person){
  loanDraft={accountId:acc.id,renameFrom:person};
  openModal("<h2>"+icon("edit")+" 對象改名"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="field">'+fieldHead("loanRename","新名字",
      "「"+person+"」的全部借還紀錄與還款計畫會一起改名；改成已存在的對象會合併成同一個人。")+
    '<input id="loanRename" value="'+esc(person)+'" autocomplete="off"></div>'+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn" data-action="loan-rename-save">儲存</button></div>');
}

/* ---------------- 分期／貸款計畫編輯器 ---------------- */
var planDraft=null;
function openLoanPlanEditor(accountId,planId,preset){
  preset=preset||{};
  var acc=accountById(accountId);
  if(!acc)return;
  var p=planId?loanPlanById(planId):null;
  planDraft={
    accountId:accountId,planId:p?p.id:null,
    direction:p?p.direction:(preset.direction||"owe"),
    person:p?p.person:(preset.person||""),
    name:p?(p.name||""):(preset.name||""),
    principal:p?String(p.principal):"",
    annualRatePct:p?String(p.annualRatePct):"2",
    periods:p?String(p.periods):"240",
    method:p?p.method:"annuity",
    gracePeriods:p?String(p.gracePeriods||0):"0",
    startDate:p?(p.startDate||todayStr()):todayStr(),
    firstDueDate:p?p.firstDueDate:addMonthsToDate(todayStr(),1),
    cashAccountId:p?(p.cashAccountId||"")
      :((loanCashAccounts(acc)[0]||{}).id||""),
    advanceDays:p?String(loanPlanAdvanceDays(p)):"0",
    note:p?(p.note||""):""
  };
  renderLoanPlanEditor();
}
function collectPlanDraft(){
  if(!planDraft)return;
  var g=function(id){var el=document.getElementById(id);return el?el.value:null};
  var v;
  if((v=g("lpPerson"))!==null)planDraft.person=v;
  if((v=g("lpName"))!==null)planDraft.name=v;
  if((v=g("lpPrincipal"))!==null)planDraft.principal=v;
  if((v=g("lpRate"))!==null)planDraft.annualRatePct=v;
  if((v=g("lpPeriods"))!==null)planDraft.periods=v;
  if((v=g("lpMethod"))!==null)planDraft.method=v;
  if((v=g("lpGrace"))!==null)planDraft.gracePeriods=v;
  if((v=g("lpStart"))!==null)planDraft.startDate=v;
  if((v=g("lpFirstDue"))!==null)planDraft.firstDueDate=v;
  if((v=g("lpCash"))!==null)planDraft.cashAccountId=v;
  if((v=g("lpAdvance"))!==null)planDraft.advanceDays=v;
  if((v=g("lpNote"))!==null)planDraft.note=v;
}
function planPreviewHtml(){
  var acc=accountById(planDraft.accountId);
  var principal=parseFloat(planDraft.principal);
  var periods=parseInt(planDraft.periods,10);
  if(!acc||!(principal>0)||!(periods>0)||!planDraft.firstDueDate)
    return "填入金額、期數與首期繳款日即時試算。";
  var temp={principal:principal,periods:periods,method:planDraft.method,
    annualRatePct:parseFloat(planDraft.annualRatePct)||0,
    gracePeriods:parseInt(planDraft.gracePeriods,10)||0,
    firstDueDate:planDraft.firstDueDate};
  var rows=loanSchedule(temp);
  var totalInterest=round2(rows.reduce(function(s,r){return s+r.interest},0));
  var first=rows[0],last=rows[rows.length-1];
  var perText;
  if(temp.method==="annuity")
    perText="每期繳 "+fmtMoney(first.payment,acc.currency)+
      ((+temp.gracePeriods>0)?"（寬限期每期只繳息 "+fmtMoney(first.interest,acc.currency)+"）":"");
  else if(temp.method==="equalPrincipal")
    perText="首期繳 "+fmtMoney(first.payment,acc.currency)+"，之後逐期遞減，末期 "+
      fmtMoney(last.payment,acc.currency);
  else if(temp.method==="interestOnly")
    perText="每期只繳息 "+fmtMoney(first.interest,acc.currency)+"，到期一次還本 "+
      fmtMoney(principal,acc.currency);
  else perText="每期繳 "+fmtMoney(first.payment,acc.currency)+"（無息）";
  return icon("percent")+" "+esc(perText+" · 總利息 "+fmtMoney(totalInterest,acc.currency)+
    " · 總還款 "+fmtMoney(round2(principal+totalInterest),acc.currency)+
    " · 末期 "+last.date);
}
function updateLoanPlanPreview(){
  collectPlanDraft();
  var el=document.getElementById("lpPreview");
  if(el)el.innerHTML=planPreviewHtml();
}
function renderLoanPlanEditor(){
  var d=planDraft,acc=accountById(d.accountId);
  if(!acc)return;
  var owe=d.direction!=="owed";
  var people=loanSummary(acc).people.map(function(p){return p.person});
  var cashLabel=owe?"撥款入帳／之後扣款帳戶":"借出扣款／之後收回入帳帳戶";
  var cashNone=owe?"不入帳，只登記（已有貸款）":"不扣款，只登記";
  var cashOpts='<option value=""'+(!d.cashAccountId?" selected":"")+">"+cashNone+"</option>"+
    loanCashAccounts(acc).map(function(a){
      return '<option value="'+esc(a.id)+'"'+(a.id===d.cashAccountId?" selected":"")+">"+
        esc(accountIcon(a))+" "+esc(a.name)+"（"+esc(a.currency)+"）</option>";
    }).join("");
  openModal("<h2>"+icon("home")+" "+(d.planId?"編輯還款計畫":"新增分期／貸款計畫")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="field-head"><span style="font-size:.82rem;font-weight:700;color:var(--muted)">計畫方向</span>'+
    hintBtn("我欠他：房貸、信貸這類要分期還的錢，利息記成支出。他欠我：借出去分期收回，利息記成收入。每期本金與利息會自動拆好。","計畫方向")+"</div>"+
    '<div class="seg" style="grid-template-columns:1fr 1fr" role="group" aria-label="計畫方向">'+
      '<button data-action="loan-plan-direction" data-v="owe" aria-pressed="'+owe+
        '" class="'+(owe?"on-loan":"")+'"">'+statusDot("red")+' 我欠他（房貸／信貸）</button>'+
      '<button data-action="loan-plan-direction" data-v="owed" aria-pressed="'+(!owe)+
        '" class="'+(!owe?"on-loan":"")+'"">'+statusDot("green")+' 他欠我（借出分期）</button></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("lpPerson","對象",
      owe?"例如：銀行。打名字就好，第一次會自動建立。":"例如：小華。打名字就好，第一次會自動建立。")+
      '<input id="lpPerson" value="'+esc(d.person)+'" placeholder="'+
      (owe?"例如：銀行":"例如：小華")+'" list="lpPersons" autocomplete="off">'+
      '<datalist id="lpPersons">'+people.map(function(n){
        return '<option value="'+esc(n)+'">'}).join("")+"</datalist></div>"+
    '<div class="field">'+fieldHead("lpName","計畫名稱",
      owe?"例如：房貸、信貸。":"例如：借出分期。")+
      '<input id="lpName" value="'+esc(d.name)+'" placeholder="'+
      (owe?"例如：房貸、信貸":"例如：借出分期")+'"></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("lpPrincipal","本金（"+esc(acc.currency)+"）",
      "借的總金額，不含利息。例如房貸 6000000。")+
      '<input id="lpPrincipal" type="text" inputmode="none" readonly data-calc data-calc-title="本金" '+
      'aria-label="本金（點按用計算機輸入）" value="'+
      esc(d.principal)+'" placeholder="例如：6000000"></div>'+
    '<div class="field">'+fieldHead("lpRate","年利率 %",
      "例如房貸 2.1 就填 2.1。無息分期填 0，算法選「無息」。")+
      '<input id="lpRate" type="number" step="any" min="0" inputmode="decimal" value="'+
      esc(d.annualRatePct)+'" placeholder="例如：2.1"></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("lpMethod","算法",
      "本息平均：每期繳一樣多（房貸最常見）。本金平均：每期本金一樣、總額逐期遞減。只繳息：每期只繳利息，到期一次還本。無息：平均分攤本金。下方會即時試算。")+
      '<select id="lpMethod">'+Object.keys(LOAN_METHODS).map(function(k){
        return '<option value="'+k+'"'+(d.method===k?" selected":"")+">"+
          LOAN_METHODS[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field">'+fieldHead("lpPeriods","期數（月）",
      "總共分幾個月還。例如房貸 20 年 = 240 期，信貸 5 年 = 60 期。")+
      '<input id="lpPeriods" type="number" min="1" max="600" inputmode="numeric" value="'+
      esc(d.periods)+'" placeholder="房貸 20 年 = 240"></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("lpGrace","寬限期（期）",
      "寬限期內每期只繳息、不還本金。沒有寬限期填 0。")+
      '<input id="lpGrace" type="number" min="0" max="599" inputmode="numeric" value="'+
      esc(d.gracePeriods)+'"></div>'+
    '<div class="field">'+fieldHead("lpCash",esc(cashLabel),
      owe?"撥款進來的帳戶，之後每期也從這裡扣款。選「不入帳」就只登記已有貸款，不動現金。"
         :"借出時扣款的帳戶，之後每期收回也入帳到這裡。選「不扣款」就只登記。")+
      '<select id="lpCash">'+cashOpts+"</select></div></div>"+
    '<div class="grid2"><div class="field">'+fieldHead("lpStart",
      owe?"撥款／開始日期":"借出日期",
      owe?"貸款撥款、開始計算的那天，本金紀錄會記在這天。":"錢借出去的那天，本金紀錄會記在這天。")+
      '<input id="lpStart" type="date" value="'+esc(d.startDate)+'"></div>'+
    '<div class="field">'+fieldHead("lpFirstDue","首期繳款日",
      "第一期要繳的那天，之後每月同一天繳一期（月底會自動夾到該月最後一天）。")+
      '<input id="lpFirstDue" type="date" value="'+esc(d.firstDueDate)+'"></div></div>'+
    '<p class="small" id="lpPreview" style="margin:0 0 12px;background:var(--surface2);'+
      'border-radius:12px;padding:10px 12px;line-height:1.7">'+planPreviewHtml()+"</p>"+
    '<div class="field">'+fieldHead("lpAdvance","提前幾天自動補齊",
      "0 = 到期當天。到期前這麼多天開啟程式，就自動記該期本金與利息（日期記到期日），不用手按繳期；已手動繳過的不會重複，刪掉自動產生的那期也不會再補回來。")+
      '<input id="lpAdvance" type="number" min="0" max="31" inputmode="numeric" value="'+
      esc(d.advanceDays)+'"></div>'+
    '<div class="field">'+fieldHead("lpNote","備註（選填）","例如：玉山房貸、每月 5 號扣款。")+
      '<input id="lpNote" value="'+esc(d.note)+'" placeholder="例如：玉山房貸、每月 5 號扣款"></div>'+
    '<div class="actions">'+
      (d.planId?'<button class="btn danger" data-action="loan-plan-delete">刪除計畫</button>':"")+
      '<button class="btn ghost" data-action="close-modal">取消</button>'+
      '<button class="btn" data-action="loan-plan-save">儲存計畫</button></div>');
}
function saveLoanPlan(){
  collectPlanDraft();
  var d=planDraft,acc=accountById(d.accountId);
  if(!acc)return;
  var person=(d.person||"").trim();
  if(!person){toast("請輸入對象（例如：銀行）");return}
  var principal=round2(parseFloat(d.principal));
  if(!(principal>0)){toast("請輸入大於 0 的本金");return}
  var periods=parseInt(d.periods,10);
  if(!(periods>=1&&periods<=600)){toast("期數請填 1 到 600（月）");return}
  var rate=parseFloat(d.annualRatePct);
  if(isNaN(rate)||rate<0){toast("年利率請填 0 或大於 0 的數字");return}
  var grace=parseInt(d.gracePeriods,10)||0;
  if(grace<0||grace>=periods){toast("寬限期要小於總期數");return}
  if(!d.startDate||!d.firstDueDate){toast("請選擇開始日期與首期繳款日");return}
  if(!Array.isArray(state.loanPlans))state.loanPlans=[];
  if(!Array.isArray(state.loans))state.loans=[];
  var plan=d.planId?loanPlanById(d.planId):null;
  var isNew=!plan;
  if(plan&&plan.direction!==d.direction&&loanPlanPayments(plan.id).length){
    toast("已有繳款紀錄，不能改計畫方向；請刪除計畫重新建立");
    return;
  }
  if(!plan){
    plan={id:uid("plan"),createdAt:Date.now()};
    state.loanPlans.push(plan);
  }
  var oldPerson=plan.person;
  Object.assign(plan,{
    accountId:acc.id,ledgerId:acc.ledgerId,direction:d.direction,person:person,
    name:(d.name||"").trim()||(d.direction==="owe"?"貸款":"借出分期"),
    principal:principal,annualRatePct:rate,periods:periods,method:d.method,
    gracePeriods:d.method==="interestOnly"?0:grace,
    startDate:d.startDate,firstDueDate:d.firstDueDate,
    cashAccountId:d.cashAccountId||null,note:(d.note||"").trim(),
    updatedAt:Date.now()
  });
  /* 本金紀錄：owe 是欠款登記（先不扣，撥款有選帳戶才入帳），owed 是借出 */
  var initial=state.loans.filter(function(e){
    return e.planId===plan.id&&!e.installmentNo&&
      (e.kind==="borrow"||e.kind==="lend")})[0];
  if(!initial){
    initial={id:uid("loan"),createdAt:Date.now()};
    state.loans.push(initial);
  }
  Object.assign(initial,{
    accountId:acc.id,ledgerId:acc.ledgerId,person:person,
    kind:d.direction==="owe"?"borrow":"lend",
    amount:principal,paymentAmount:null,interestPart:null,
    planId:plan.id,installmentNo:null,
    date:d.startDate,dueDate:null,
    cashAccountId:d.cashAccountId||null,
    note:plan.name,updatedAt:Date.now()
  });
  syncLoanTx(initial,acc);
  if(oldPerson&&oldPerson!==person){
    loanPlanPayments(plan.id).forEach(function(e){e.person=person});
  }
  ui.accountDetail=acc.id;ui.loanPerson=person;ui.loanPlanId=plan.id;
  planDraft=null;closeModal();
  var autoMade=0;
  try{autoMade=generateLoanPlanPayments()}catch(e){}
  commit({scrollY:modalReturnScrollY||0});
  var st=loanPlanStatus(plan);
  toast((isNew?"還款計畫已建立 🏠 ":"計畫已更新 🏠 ")+
    (autoMade?"已自動補齊 "+autoMade+" 期，":"")+
    (st.next?"下一期 "+st.next.date+" 繳 "+fmtMoney(st.next.payment,acc.currency):"已全部繳完"));
}
function deleteLoanPlan(){
  var plan=planDraft&&planDraft.planId?loanPlanById(planDraft.planId):null;
  if(!plan)return;
  var acc=accountById(plan.accountId);
  confirmModal("刪除這個還款計畫？",
    "「"+(plan.name||"分期計畫")+" · "+plan.person+"」與它的本金、繳款紀錄和同步的現金／利息紀錄會一起刪除，無法復原。",
    "刪除計畫",function(){
      var entryIds={};
      state.loans.forEach(function(e){if(e.planId===plan.id)entryIds[e.id]=true});
      state.transactions=state.transactions.filter(function(t){
        return !entryIds[t.loanEntryId]});
      state.loans=state.loans.filter(function(e){return e.planId!==plan.id});
      state.loanPlans=state.loanPlans.filter(function(p){return p.id!==plan.id});
      planDraft=null;ui.loanPlanId=null;closeModal();
      commit({scrollY:modalReturnScrollY||0});toast("計畫已刪除");
    },true);
}
function openLedgerEditor(id){
  var l=id?ledgerById(id):null;
  formCtx={kind:"ledger",id:id||null};
  openModal("<h2>"+(l?"編輯帳本":"新增帳本")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="grid2"><div class="field">'+fieldHead("fName","名稱",
      "例如：日常、日本行。日常一本、出國旅行一本，各自有基準幣別與獨立帳戶。")+
    '<input id="fName" value="'+esc(l?l.name:"")+'" placeholder="例如：日本行"></div>'+
    '<div class="field">'+fieldHead("fIcon","圖示（emoji）","帳本選單裡顯示的圖示，例如 🐟、✈️。")+
    '<input id="fIcon" value="'+esc(l?l.icon:"🐟")+'" maxlength="4"></div></div>'+
    '<div class="field">'+fieldHead("fCurrency","基準幣別",
      "行事曆與圖表用這個幣別顯示總額，外幣紀錄會換算過來。例如日本行用 JPY。"+
      (l?"改基準幣別後，舊紀錄會用目前匯率重新換算顯示。":"新增帳本會先建立現金／銀行／信用卡／電子錢包／信用，幣別跟基準幣別，之後可自行增刪。"))+
    '<select id="fCurrency">'+currencyOptions(l?l.baseCurrency:"TWD")+"</select></div>"+
    '<div class="actions">'+(l&&state.ledgers.length>1?'<button class="btn danger" data-action="form-delete">刪除帳本</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
function categoryParentOptions(type,selectedParentId,excludeId){
  return '<option value=""'+(!selectedParentId?" selected":"")+">（本身就是大類別）</option>"+
    parentCategories(type).filter(function(p){return p.id!==excludeId}).map(function(p){
      return '<option value="'+esc(p.id)+'"'+(p.id===selectedParentId?" selected":"")+">"+
        esc(p.icon)+" "+esc(p.name)+"</option>";
    }).join("");
}
function openCategoryEditor(id,preset){
  preset=preset||{};
  var c=id?categoryById(id):null;
  var type=c?c.type:(preset.type||"expense");
  var parentId=c?(c.parentId||null):(preset.parentId||null);
  var parent=parentId?categoryById(parentId):null;
  if(parent)type=parent.type;
  var kidCount=c?childCategories(c.id).length:0;
  formCtx={kind:"category",id:id||null};
  openModal("<h2>"+(c?(c.parentId?"編輯小類別":"編輯大類別"):(parentId?"新增小類別":"新增大類別"))+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="grid2"><div class="field">'+fieldHead("fName","名稱",
      parentId?"小類別名稱，例如：咖啡、午餐。記帳時選小類別。":"大類別名稱，例如：飲食、必要。圖表依大類別彙總花費。")+
    '<input id="fName" value="'+esc(c?c.name:"")+'" placeholder="例如：'+(parentId?"咖啡":"飲食")+'"></div>'+
    '<div class="field">'+fieldHead("fIcon","圖示（emoji）","記帳選單與明細裡顯示的圖示，例如 ☕、🍱。")+
    '<input id="fIcon" value="'+esc(c?c.icon:(parent?"🏷️":"🗂️"))+'" maxlength="4"></div></div>'+
    '<div class="grid2"><div class="field"><label for="fType">類型</label><select id="fType">'+
      '<option value="expense"'+(type==="expense"?" selected":"")+">支出</option>"+
      '<option value="income"'+(type==="income"?" selected":"")+">收入</option></select></div>"+
    '<div class="field">'+fieldHead("fParent","所屬大類別",
      kidCount?("這個大類別底下有 "+kidCount+" 個小類別；改類型時小類別會一起改。想把它變成別人的小類別，請先把底下的小類別搬走。")
        :"選「本身就是大類別」會成為圖表彙總的單位；選一個大類別則成為它的小類別，記帳時選這個。沒有大類別的分類會放在「未分類」底下。")+
    '<select id="fParent">'+
      categoryParentOptions(type,parentId,id)+"</select></div></div>"+
    (c?'<div class="radio-card"><label class="rc-main"><input type="checkbox" id="fArchived" aria-label="封存"'+(c.archived?" checked":"")+'><b>封存分類</b></label>'+
    hintBtn("封存後不再出現在記帳選單，舊紀錄與圖表保留。","封存分類")+"</div>":"")+
    '<div class="actions">'+(c?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
/* 分類下拉選單：依大類別分組，大類別本身也可選（預算涵蓋全部小類別） */
function groupedCategoryOptions(type,selectedId,includeParent){
  return parentCategories(type).filter(function(p){return !p.archived||p.id===selectedId}).map(function(p){
    var kids=childCategories(p.id).filter(function(c){return !c.archived||c.id===selectedId});
    var opts="";
    if(includeParent||!kids.length)
      opts+='<option value="'+esc(p.id)+'"'+(p.id===selectedId?" selected":"")+">"+
        esc(p.icon)+" "+esc(p.name)+(kids.length?"（大類別，含全部小類別）":"")+"</option>";
    opts+=kids.map(function(c){
      return '<option value="'+esc(c.id)+'"'+(c.id===selectedId?" selected":"")+">　"+
        esc(c.icon)+" "+esc(c.name)+"</option>";
    }).join("");
    return '<optgroup label="'+esc(p.icon+" "+p.name)+'">'+opts+"</optgroup>";
  }).join("");
}
function openBudgetEditor(id,presetCategoryId){
  var b=id?state.budgets.filter(function(x){return x.id===id})[0]:null;
  var ledger=activeLedger();
  formCtx={kind:"budget",id:id||null};
  var selCat=b?b.categoryId:(presetCategoryId||null);
  var catOpts='<option value=""'+(!selCat?" selected":"")+'>🎯 每月總預算</option>'+
    groupedCategoryOptions("expense",selCat,true);
  openModal("<h2>"+(b?"編輯預算":"設定預算")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="field">'+fieldHead("fCategory","預算範圍（"+esc(ledger.name)+"）",
      "每月總預算管全部支出；選大類別涵蓋它全部的小類別；也可以只幫單一小類別設上限。預算每月自動套用。")+
    '<select id="fCategory">'+catOpts+"</select></div>"+
    '<div class="field">'+fieldHead("fAmount","每月上限（"+esc(ledger.baseCurrency)+"）",
      "每個月這個範圍最多花多少。例如：30000。")+
    '<input id="fAmount" type="text" inputmode="none" readonly data-calc data-calc-title="每月上限" '+
    'aria-label="每月上限（點按用計算機輸入）" value="'+esc(b?b.amount:"")+'" placeholder="例如：30000"></div>'+
    '<div class="actions">'+(b?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
function openRecurringEditor(id){
  var r=id?state.recurring.filter(function(x){return x.id===id})[0]:null;
  var ledger=activeLedger();
  formCtx={kind:"recurring",id:id||null};
  var type=r?r.type:"expense";
  var byPeriods=!!(r&&r.byPeriods);
  var doneCount=r?Math.max(+r.donePeriods||0,
    state.transactions.filter(function(x){return x.recurringId===r.id}).length):0;
  var holidayAdjust=(r&&HOLIDAY_ADJUST_LABEL[r.holidayAdjust])?r.holidayAdjust:"none";
  var catOpts='<optgroup label="— 支出 —"></optgroup>'+groupedCategoryOptions("expense",r?r.categoryId:null,false)+
    '<optgroup label="— 收入 —"></optgroup>'+groupedCategoryOptions("income",r?r.categoryId:null,false);
  openModal("<h2>"+(r?"編輯週期收支":"新增週期收支")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="grid2"><div class="field" id="fTypeWrap"'+(type==="transfer"?' style="grid-column:span 2"':"")+">"+fieldHead("fType","類型",
      "薪水選收入、房租選支出、每月自動存錢選轉帳。選轉帳才會出現轉入帳戶欄位。")+
    '<select id="fType">'+
      '<option value="expense"'+(type==="expense"?" selected":"")+">支出</option>"+
      '<option value="income"'+(type==="income"?" selected":"")+">收入</option>"+
      '<option value="transfer"'+(type==="transfer"?" selected":"")+">轉帳</option></select></div>"+
    '<div class="field" id="fCategoryWrap"'+(type==="transfer"?' style="display:none"':"")+'><label for="fCategory">分類</label><select id="fCategory">'+catOpts+"</select></div></div>"+
    '<div class="grid2"><div class="field">'+fieldHead("fAmount","金額",
      "每次自動記多少錢。之後漲價直接編輯改金額，之後的紀錄用新金額，已記過的不受影響。")+
    '<input id="fAmount" type="text" inputmode="none" readonly data-calc data-calc-title="金額" '+
    'aria-label="金額（點按用計算機輸入）" value="'+esc(r?r.amount:"")+'" placeholder="點按用計算機輸入"></div>'+
    '<div class="field"><label for="fCurrency">幣別</label><select id="fCurrency">'+currencyOptions(r?r.currency:ledger.baseCurrency)+"</select></div></div>"+
    '<div class="grid2"><div class="field" id="fAccountWrap"'+(type==="transfer"?"":' style="grid-column:span 2"')+'><label for="fAccount">'+(type==="transfer"?"轉出帳戶":"帳戶")+'</label><select id="fAccount">'+accountOptions(r?r.accountId:((ledgerAccounts(ledger.id).filter(function(a){return !a.archived&&a.type!=="loan"})[0]||{}).id),null,ledger.id)+"</select></div>"+
    '<div class="field" id="fToAccountWrap"'+(type==="transfer"?"":' style="display:none"')+">"+
    fieldHead("fToAccount","轉入帳戶","轉帳的錢進到哪個帳戶，例如每月自動存進儲蓄帳戶。")+
    '<select id="fToAccount">'+accountOptions(r?r.toAccountId:null,null,ledger.id)+"</select></div></div>"+
    '<div class="grid3"><div class="field">'+fieldHead("fFreq","頻率",
      "每天／每週／每月／每年，搭配「每幾次」：頻率選每月、每幾次填 2，就是每 2 個月一次。")+
    '<select id="fFreq">'+
      Object.keys(FREQ_LABEL).map(function(k){return '<option value="'+k+'"'+((r?r.frequency:"monthly")===k?" selected":"")+">"+FREQ_LABEL[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field">'+fieldHead("fInterval","每幾次",
      "搭配頻率用。例如頻率選每月、這裡填 2，就是每 2 個月一次；填 1 就是每個月。")+
    '<input id="fInterval" type="number" min="1" max="12" value="'+esc(r?r.interval:1)+'"></div>'+
    '<div class="field span2m">'+fieldHead("fNext","下次日期",
      "下一次要記帳的日期，也是起算點。例如每月 5 號發薪水，就填下個 5 號，之後自動每月 5 號記。月底日期會自動夾住：設每月 31 號，2 月記在最後一天。")+
    '<input id="fNext" type="date" value="'+esc(r?r.nextDate:todayStr())+'"></div></div>'+
    '<div class="radio-card"><label class="rc-main"><input type="checkbox" id="fByPeriods" aria-label="按期數結束"'+(byPeriods?" checked":"")+'><b>按期數結束</b></label>'+
    hintBtn("例如分 12 期：記滿期數自動停用，不用填結束日期。"+(r&&doneCount?"目前已記 "+doneCount+" 期。":""),"按期數結束")+"</div>"+
    '<div class="grid2"><div class="field" id="fEndWrap"'+(byPeriods?' style="display:none"':"")+">"+
    fieldHead("fEnd","結束日期（可空白）","空白就是一直記下去；填了的話，過了這天就自動停用。適合分期、一年份訂閱。")+
    '<input id="fEnd" type="date" value="'+esc(r&&r.endDate?r.endDate:"")+'"></div>'+
    '<div class="field" id="fPeriodsWrap"'+(byPeriods?"":' style="display:none"')+">"+
    fieldHead("fPeriods","總期數","總共要記幾期，記滿自動停用。例如分 12 期填 12。")+
    '<input id="fPeriods" type="number" min="1" max="600" inputmode="numeric" value="'+esc(r&&r.totalPeriods?r.totalPeriods:"")+'" placeholder="例如：12"></div>'+
    '<div class="field">'+fieldHead("fHolidayAdjust","假日調整",
      "到期日落在週六日或假日清單（設定 → 投資設定）時，紀錄日期改到調整後那天：提前到前一營業日，或順延到下一營業日。")+
    '<select id="fHolidayAdjust">'+
      '<option value="none"'+(holidayAdjust==="none"?" selected":"")+">不調整</option>"+
      '<option value="early"'+(holidayAdjust==="early"?" selected":"")+">提前到前一營業日</option>"+
      '<option value="late"'+(holidayAdjust==="late"?" selected":"")+'>順延到下一營業日</option></select></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("fAdvanceDays","提前幾天自動記帳",
      "0 = 到期當天。到期前這麼多天開啟程式，就先把這筆記好（日期記到期日）。自動記帳是在打開記帳本時補記，幾天沒開也會一次補齊、不會重複。")+
    '<input id="fAdvanceDays" type="number" min="0" max="31" inputmode="numeric" value="'+esc(r?recurringAdvanceDays(r):0)+'"></div>'+
    '<div class="field">'+fieldHead("fNote","備註","例如：Netflix 訂閱。會跟著每筆自動紀錄一起出現。")+
    '<input id="fNote" value="'+esc(r?r.note||"":"")+'" placeholder="例如：Netflix 訂閱"></div></div>'+
    '<div class="actions">'+(r?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
function formVal(id){var el=document.getElementById(id);return el?el.value:""}
function formChecked(id){var el=document.getElementById(id);return !!(el&&el.checked)}
function saveForm(){
  if(!formCtx)return;
  var kind=formCtx.kind,id=formCtx.id;
  if(kind==="account"){
    var name=formVal("fName").trim();if(!name){toast("請輸入帳戶名稱");return}
    var accType=formVal("fType");
    if(id&&accType!=="investment"&&(state.investments||[]).some(function(t){
      return t.accountId===id})){
      toast("這個帳戶已有股票交易紀錄，不能改成其他類型；先到投資頁刪除紀錄");return}
    if(id&&accType!=="loan"&&loanEntries(id).length){
      toast("這個信用帳戶已有分人紀錄，不能改成其他類型；先刪除信用紀錄");return}
    if(id&&accType==="loan"&&accountById(id).type!=="loan"&&
       state.transactions.some(function(t){return txUsesAccount(t,id)})){
      toast("這個帳戶已有一般紀錄，不能改成信用；請另外新增一個信用帳戶");return}
    if(id&&accType!=="travel"&&travelEntries().some(function(e){
      return e.travelAccountId===id})){
      toast("這個旅遊帳戶還有刷卡／退稅紀錄，不能改成其他類型；先到旅遊帳戶頁刪掉那些紀錄");return}
    if(id&&accType!=="credit"&&travelEntries().some(function(e){
      return e.cardAccountId===id&&e.status==="pending"})){
      toast("這張信用卡還有待結算刷卡，不能改成其他類型；先結算或刪掉待結算紀錄");return}
    var accLedgerId=formVal("fLedger")||activeLedger().id;
    if(!state.ledgers.some(function(l){return l.id===accLedgerId}))
      accLedgerId=activeLedger().id;
    var data={name:name,icon:ACCOUNT_TYPE_ICONS[accType]||"🧺",type:accType,
      ledgerId:accLedgerId,
      currency:formVal("fCurrency"),opening:parseFloat(formVal("fOpening"))||0,
      includeInAssets:formChecked("fInclude"),archived:id?formChecked("fArchived"):false};
    if(accType==="investment"){
      data.settlementAccountId=formVal("fSettlementAccount")||null;
      var settleAcc=data.settlementAccountId?accountById(data.settlementAccountId):null;
      if(!settleAcc||settleAcc.id===id||accountTypeKey(settleAcc)!=="bank"||
         settleAcc.ledgerId!==accLedgerId)
        data.settlementAccountId=null;
      data.settlementAccountNo=formVal("fSettlementNo").trim();
      data.feeMode=formVal("fFeeMode")==="custom"?"custom":"global";
      if(data.feeMode==="custom"){
        var customFee=readFeeFields("fFee");
        if(!customFee){toast("手續費設定有欄位不正確，請檢查費率、折扣與最低手續費");return}
        data.feeConfig=customFee;
      }
    }
    if(id)Object.assign(accountById(id),data);
    else state.accounts.push(Object.assign({id:uid("acc"),color:PALETTE[state.accounts.length%PALETTE.length]},data));
    /* 主要帳戶被封存或改成其他類型：旅遊模式跟著關閉 */
    clearTravelModeIfAccountGone();
  }else if(kind==="ledger"){
    var lname=formVal("fName").trim();if(!lname){toast("請輸入帳本名稱");return}
    var base=formVal("fCurrency");
    if(id){
      var l=ledgerById(id),oldBase=l.baseCurrency;
      l.name=lname;l.icon=formVal("fIcon").trim()||"🐟";l.baseCurrency=base;
      if(oldBase!==base)state.transactions.forEach(function(t){
        if(t.ledgerId!==id)return;
        t.baseAmount=round2(convert(t.amount,t.currency,base));
        if(isSplitTx(t)){
          var rows=txSplits(t),sum=0;
          rows.forEach(function(r,i){
            r.baseAmount=i===rows.length-1?round2(t.baseAmount-sum)
              :round2(convert(r.amount,t.currency,base));
            sum=round2(sum+r.baseAmount);
          });
        }
      });
    }else{
      var nl={id:uid("ledger"),name:lname,baseCurrency:base,icon:formVal("fIcon").trim()||"🐟",
        color:PALETTE[state.ledgers.length%PALETTE.length],createdAt:Date.now()};
      state.ledgers.push(nl);state.settings.activeLedgerId=nl.id;
      /* 每個帳本有自己的帳戶：新帳本先給現金／銀行／信用卡／電子錢包／信用，
         幣別跟帳本基準幣別，之後可自行增刪改名 */
      [["現金","cash","#1d9e75"],["銀行帳戶","bank","#4a90d9"],
       ["信用卡","credit","#7c6bd9"],["電子錢包","ewallet","#e8930c"],
       ["信用","loan","#e8930c"]]
      .forEach(function(d){
        state.accounts.push({id:uid("acc"),ledgerId:nl.id,name:d[0],type:d[1],
          currency:base,opening:0,icon:ACCOUNT_TYPE_ICONS[d[1]],color:d[2],
          archived:false,includeInAssets:true});
      });
    }
  }else if(kind==="category"){
    var cname=formVal("fName").trim();if(!cname){toast("請輸入分類名稱");return}
    var ctype=formVal("fType"),cparentId=formVal("fParent")||null;
    var existing=id?categoryById(id):null;
    if(cparentId){
      var par=categoryById(cparentId);
      if(!par||par.parentId){toast("所屬大類別不正確，請重新選擇");return}
      if(par.type!==ctype){toast("小類別的類型要和大類別相同");return}
      if(existing&&childCategories(existing.id).length){
        toast("這個大類別底下還有小類別，請先把小類別搬走");return}
    }
    var dupCat=state.categories.some(function(c){
      return c.id!==id&&c.type===ctype&&c.name===cname&&(c.parentId||null)===cparentId});
    if(dupCat){toast(cparentId?"這個大類別底下已經有同名小類別":"已經有同名大類別");return}
    var cdata={name:cname,icon:formVal("fIcon").trim()||"🏷️",type:ctype,parentId:cparentId,
      explicitParent:!cparentId,
      archived:id?formChecked("fArchived"):false};
    if(existing){
      Object.assign(existing,cdata);
      if(!cparentId)childCategories(existing.id).forEach(function(k){k.type=ctype});
    }
    else state.categories.push(Object.assign({id:uid("cat"),color:PALETTE[state.categories.length%PALETTE.length]},cdata));
  }else if(kind==="budget"){
    var amount=parseFloat(formVal("fAmount"));
    if(!(amount>0)){toast("請輸入大於 0 的預算金額");return}
    var catId=formVal("fCategory")||null,ledger=activeLedger();
    var dup=state.budgets.filter(function(b){
      return b.ledgerId===ledger.id&&(b.categoryId||null)===catId&&b.id!==id})[0];
    if(dup){toast("這個範圍已經有預算了，請直接編輯那一筆");return}
    if(id){var b=state.budgets.filter(function(x){return x.id===id})[0];b.categoryId=catId;b.amount=amount}
    else state.budgets.push({id:uid("bud"),ledgerId:ledger.id,categoryId:catId,amount:amount});
  }else if(kind==="recurring"){
    var ramount=parseFloat(formVal("fAmount"));
    if(!(ramount>0)){toast("請輸入大於 0 的金額");return}
    if(!formVal("fNext")){toast("請選擇下次日期");return}
    var rtype=formVal("fType");
    var oldRec=id?state.recurring.filter(function(x){return x.id===id})[0]:null;
    var rByPeriods=formChecked("fByPeriods");
    var rTotalPeriods=parseInt(formVal("fPeriods"),10);
    if(rByPeriods&&!(rTotalPeriods>=1&&rTotalPeriods<=600)){
      toast("請輸入總期數（1 到 600）");return}
    /* 已記期數：沿用存檔計數，舊版沒有計數就用已產生的紀錄筆數 */
    var rDone=oldRec?Math.max(+oldRec.donePeriods||0,
      state.transactions.filter(function(x){return x.recurringId===oldRec.id}).length):0;
    var rdata={ledgerId:activeLedger().id,type:rtype,amount:round2(ramount),currency:formVal("fCurrency"),
      categoryId:rtype==="transfer"?null:formVal("fCategory"),
      accountId:formVal("fAccount"),toAccountId:rtype==="transfer"?formVal("fToAccount"):null,
      frequency:formVal("fFreq"),interval:Math.max(1,parseInt(formVal("fInterval"),10)||1),
      nextDate:formVal("fNext"),
      endDate:rByPeriods?null:(formVal("fEnd")||null),
      byPeriods:rByPeriods,totalPeriods:rByPeriods?rTotalPeriods:null,donePeriods:rDone,
      holidayAdjust:HOLIDAY_ADJUST_LABEL[formVal("fHolidayAdjust")]?formVal("fHolidayAdjust"):"none",
      advanceDays:Math.min(31,Math.max(0,parseInt(formVal("fAdvanceDays"),10)||0)),
      note:formVal("fNote").trim(),
      active:oldRec?oldRec.active!==false:true};
    if(rByPeriods&&rDone>=rTotalPeriods)rdata.active=false;
    if(rtype==="transfer"&&rdata.accountId===rdata.toAccountId){toast("轉出與轉入帳戶不能相同");return}
    if(id)Object.assign(state.recurring.filter(function(x){return x.id===id})[0],rdata);
    else state.recurring.push(Object.assign({id:uid("rec")},rdata));
  }
  formCtx=null;closeModal();commit({scrollY:modalReturnScrollY||0});
  var auto=generateAutoEntries();
  if(auto.total>0){commit({scrollY:modalReturnScrollY||0});
    toast("已儲存，並自動補齊 "+auto.total+" 筆"+
      (auto.loan?"（含信用計畫 "+auto.loan+" 期）":""))}
  else toast("已儲存");
}
function deleteForm(){
  if(!formCtx)return;
  var kind=formCtx.kind,id=formCtx.id;
  var doDelete=function(){
    if(kind==="account"){
      if((state.investments||[]).some(function(t){return t.accountId===id})){
        toast("這個投資帳戶已有股票交易紀錄，請改用封存，或先到投資頁刪除紀錄");return;
      }
      if(loanEntries(id).length||loanPlansOf(id).length){
        toast("這個信用帳戶已有分人紀錄或還款計畫，請改用封存，或先刪除紀錄");return;
      }
      if(travelEntries().some(function(e){
        return e.travelAccountId===id||e.cardAccountId===id||
          e.expectedAccountId===id})){
        toast("這個帳戶還有旅遊刷卡／退稅紀錄，請改用封存，或先到旅遊帳戶頁刪掉那些紀錄");return;
      }
      if(state.transactions.some(function(t){return txUsesAccount(t,id)})){
        toast("這個帳戶已有紀錄，請改用封存");return;
      }
      state.accounts.forEach(function(a){
        if(a.settlementAccountId===id)a.settlementAccountId=null});
      state.accounts=state.accounts.filter(function(a){return a.id!==id});
      clearTravelModeIfAccountGone();
    }else if(kind==="ledger"){
      /* 股票交割紀錄不跟著帳本刪除，改掛到剩下的帳本，持股與餘額才不會對不起來 */
      var otherLedger=state.ledgers.filter(function(l){return l.id!==id})[0];
      state.transactions=state.transactions.filter(function(t){
        if(t.ledgerId!==id)return true;
        if(t.investmentTradeId&&otherLedger){t.ledgerId=otherLedger.id;return true}
        return false;
      });
      state.budgets=state.budgets.filter(function(b){return b.ledgerId!==id});
      state.recurring=state.recurring.filter(function(r){return r.ledgerId!==id});
      state.accounts=state.accounts.filter(function(a){
        if(a.ledgerId!==id)return true;
        var usedElsewhere=state.transactions.some(function(t){
              return txUsesAccount(t,a.id)})||
          state.recurring.some(function(r){
              return r.accountId===a.id||r.toAccountId===a.id})||
          (state.investments||[]).some(function(t){
              return t.accountId===a.id||t.settlementAccountId===a.id});
        if(usedElsewhere&&otherLedger){a.ledgerId=otherLedger.id;return true}
        return false;
      });
      state.accounts.forEach(function(a){
        if(a.settlementAccountId&&!accountById(a.settlementAccountId))
          a.settlementAccountId=null;
      });
      /* 信用紀錄／計畫跟著帳戶走：帳戶被刪就一起刪，改掛帳本的同步更新 */
      state.loans=(state.loans||[]).filter(function(e){
        var a=accountById(e.accountId);
        if(!a)return false;
        e.ledgerId=a.ledgerId;return true;
      });
      state.loanPlans=(state.loanPlans||[]).filter(function(pl){
        var a=accountById(pl.accountId);
        if(!a)return false;
        pl.ledgerId=a.ledgerId;return true;
      });
      /* 旅遊紀錄跟著帳戶走：旅遊帳戶被刪就一起刪，改掛帳本的同步更新 */
      state.travel=travelEntries().filter(function(e){
        var a=accountById(e.travelAccountId);
        if(e.travelAccountId&&!a)return false;
        if(a)e.ledgerId=a.ledgerId;
        return e.ledgerId!==id||!!a;
      });
      state.ledgers=state.ledgers.filter(function(l){return l.id!==id});
      if(state.settings.activeLedgerId===id)state.settings.activeLedgerId=state.ledgers[0].id;
      /* 主要帳戶跟著帳本被刪：模式關掉，不要留著指不到的設定；
         若帳戶改掛到剩下的帳本，旅遊模式維持開啟 */
      clearTravelModeIfAccountGone();
    }else if(kind==="category"){
      if(childCategories(id).length){
        toast("這個大類別底下還有小類別，請先搬走或刪除小類別");return;
      }
      if(state.transactions.some(function(t){return txUsesCategory(t,id)})){
        toast("這個分類已有紀錄，請改用封存");return;
      }
      state.categories=state.categories.filter(function(c){return c.id!==id});
      state.budgets=state.budgets.filter(function(b){return b.categoryId!==id});
    }else if(kind==="budget"){
      state.budgets=state.budgets.filter(function(b){return b.id!==id});
    }else if(kind==="recurring"){
      state.recurring=state.recurring.filter(function(r){return r.id!==id});
    }
    formCtx=null;closeModal();commit({scrollY:modalReturnScrollY||0});toast("已刪除");
  };
  var names={account:"帳戶",ledger:"帳本（裡面的紀錄、帳戶、預算、週期收支會一起刪除；投資帳戶會改掛到剩下的帳本）",category:"分類",budget:"預算",recurring:"週期收支"};
  confirmModal("確定刪除？","要刪除這個"+names[kind]+"嗎？刪除後會同步到雲端，無法復原。","刪除",doDelete,true);
}


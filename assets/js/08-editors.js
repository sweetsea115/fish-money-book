"use strict";
/* ============================================================
   assets/js/08-editors.js（8/11）— 彈窗與編輯器：記一筆（含計算機）、帳戶/分類/預算、借貸紀錄、分期計畫編輯器。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- modal helpers ---------------- */
var confirmCallback=null;
var modalReturnScrollY=null; /* 開啟編輯彈窗前的捲動位置，儲存後回到原處，不要跳到最上面 */
function openModal(html,cls){
  if(!$("#modalRoot").innerHTML)modalReturnScrollY=window.scrollY;
  document.documentElement.classList.add("modal-open"); /* 鎖定背景捲動 */
  $("#modalRoot").innerHTML='<div class="overlay" data-action="overlay"><div class="sheet '+(cls||"")+'" role="dialog" aria-modal="true">'+html+"</div></div>";
  $$("#modalRoot .field label[for]").forEach(function(lab){
    var target=document.getElementById(lab.getAttribute("for"));
    if(target&&!target.getAttribute("aria-label"))target.setAttribute("aria-label",lab.textContent.trim());
  });
  var first=$(".sheet input,.sheet select,.sheet textarea,.sheet button");
  if(first&&window.innerWidth>=700)first.focus();
}
function closeModal(){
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
    if(a.type==="loan")return false; /* 借貸帳戶只能從借貸頁操作，一般記帳選不到 */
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
var keypadJustEvaluated=false; /* 剛按 = 算出結果：接著打數字是新金額，按運算子則接著算 */
function openTxEditor(txId,preset){
  preset=preset||{};
  keypadJustEvaluated=false;
  /* preset.copyFrom：左滑複製，帶入原紀錄內容開新的一筆（id 不帶，存檔就是新紀錄） */
  var t=txId?state.transactions.filter(function(x){return x.id===txId})[0]
    :preset.copyFrom?state.transactions.filter(function(x){return x.id===preset.copyFrom})[0]:null;
  var isCopy=!!(t&&preset.copyFrom);
  if(t&&t.loanEntryId){
    var loanEntry=loanEntryById(t.loanEntryId);
    openModal("<h2>🧾 借貸同步紀錄"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
      '<p style="line-height:1.8">這筆是借貸'+(loanEntry?"「"+esc(loanTxTitle(loanEntry))+"」":"")+
      "自動同步的現金／利息紀錄，為了讓分人餘額對得起來，"+
      "請到「記帳 → 帳戶 → 借貸」裡修改或刪除那筆借貸紀錄，這裡會跟著更新。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">知道了</button>'+
      '<button class="btn" data-action="loan-goto" data-id="'+
        esc(loanEntry?loanEntry.accountId:"")+'">前往借貸帳戶</button></div>');
    return;
  }
  if(t&&t.investmentTradeId){
    var trade=(state.investments||[]).filter(function(x){
      return x.id===t.investmentTradeId})[0];
    openModal("<h2>📈 股票交割紀錄"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
      '<p style="line-height:1.8">這筆是股票'+(trade?tradeKindLabel(trade):"交易")+
      "自動同步的交割／股息紀錄，為了讓持股與帳戶餘額對得起來，"+
      "請到「記帳 → 投資」頁面修改或刪除那筆股票交易，這裡會跟著更新。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">知道了</button>'+
      '<button class="btn" data-action="inv-goto-trade" data-id="'+
        esc(trade?trade.accountId:"")+'">前往投資頁</button></div>');
    return;
  }
  var ledger=t?ledgerById(t.ledgerId):activeLedger();
  var ledgerAccs=ledgerAccounts(ledger.id);
  var firstAcc=ledgerAccs.filter(function(a){return !a.archived&&a.type!=="loan"})[0]
    ||ledgerAccs.filter(function(a){return a.type!=="loan"})[0];
  var type=t?t.type:(preset.type||"expense");
  var cats=pickableCategories(type==="income"?"income":"expense");
  draft={
    id:t&&!isCopy?t.id:null,isCopy:isCopy,type:type,
    ledgerId:ledger.id,
    date:t?t.date:(preset.date||ui.selectedDate||todayStr()),
    amount:t?String(t.amount):"",
    currency:t?t.currency:(firstAcc?firstAcc.currency:ledger.baseCurrency),
    rate:t&&t.amount?round2(t.baseAmount/t.amount*10000)/10000:null,
    categoryId:t?t.categoryId:(cats[0]?cats[0].id:null),
    accountId:t?t.accountId:(firstAcc?firstAcc.id:null),
    toAccountId:t?t.toAccountId:null,
    toAmount:t&&t.toAmount!=null?String(t.toAmount):"",
    toAmountEdited:!!t,
    note:t?t.note||"":"",tags:t?(t.tags||[]).join(", "):"",showCats:false,showMore:false,showKeypad:true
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
    if(draft.type==="transfer"&&toAcc)
      parts.push("約 "+fmtMoney(convert(amt,draft.currency,toAcc.currency),toAcc.currency)+" 入帳（可在更多選項改金額）");
    else if(draft.currency!==base)
      parts.push("≈ "+fmtMoney(amt*draftRate(),base)+"（帳本基準幣別）");
    if(draft.type!=="transfer"&&fromAcc&&fromAcc.currency!==draft.currency)
      parts.push("帳戶"+(draft.type==="expense"?"扣款":"入帳")+"約 "+
        fmtMoney(convert(amt,draft.currency,fromAcc.currency),fromAcc.currency));
  }
  return parts.join(" · ");
}
function renderTxEditor(){
  var ledger=ledgerById(draft.ledgerId),base=ledger.baseCurrency;
  var isTr=draft.type==="transfer";
  var cats=pickableCategories(draft.type==="income"?"income":"expense",draft.categoryId);
  if(!isTr&&!cats.some(function(c){return c.id===draft.categoryId}))draft.categoryId=cats[0]?cats[0].id:null;
  var fromAcc=accountById(draft.accountId),toAcc=accountById(draft.toAccountId);
  if(isTr&&fromAcc)draft.currency=fromAcc.currency;
  var selCat=categoryById(draft.categoryId);
  var segBtn=function(type,label,cls){
    return '<button class="'+(draft.type===type?cls:"")+'" data-action="tx-type" data-type="'+type+'" aria-pressed="'+(draft.type===type)+'">'+label+"</button>";
  };
  var head="<h2>"+yuyuanSVG("mini-cat")+(draft.id?"編輯紀錄":draft.isCopy?"複製紀錄":"記一筆")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="seg" id="txSeg" role="tablist" aria-label="支出、收入、轉帳（可左右滑動切換）">'+
    segBtn("expense","支出","on-exp")+segBtn("income","收入","on-inc")+segBtn("transfer","轉帳","on-tr")+"</div>"+
    '<p class="swipe-hint">← 左右滑動切換 →　<span class="dots">'+
    ["expense","income","transfer"].map(function(t){return draft.type===t?"●":"○"}).join("")+"</span></p>";

  /* 分類選擇頁：依大類別分組，點小類別選完自動回去 */
  if(draft.showCats&&!isTr){
    var catBtn=function(c,label){
      return '<button class="catbtn'+(c.id===draft.categoryId?" on":"")+'" data-action="tx-cat" data-id="'+esc(c.id)+
        '" aria-label="'+esc(categoryPathLabel(c))+'">'+
        '<span class="ci">'+esc(c.icon)+"</span>"+esc(label||c.name)+"</button>";
    };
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
      '<button class="pickrow" data-action="tx-cat-back"><span class="pic" style="background:var(--teal-soft)">‹</span>'+
      '<span><span class="plab">選擇'+(draft.type==="income"?"收入":"支出")+'分類（大類別 › 小類別）</span>'+
      '<span class="pval">目前：'+esc(selCat?selCat.icon+" "+categoryPathLabel(selCat):"未選")+'</span></span></button>'+
      '<div class="catpicker">'+(groupsHtml||'<div class="empty">還沒有分類，請先到「帳本與分類」新增</div>')+"</div>","txsheet");
    bindTxEditorEvents();
    return;
  }

  var convertNote=convertNoteText();
  /* 0 與 . 互換（. 在左、0 在右），最下方整排 = 快速算出結果 */
  var keys=["7","8","9","÷","4","5","6","×","1","2","3","-",".","0","⌫","+","="];
  var dateField='<div class="compact-field"><label for="txDate">日期</label>'+
    '<input id="txDate" type="date" aria-label="日期" value="'+esc(draft.date)+'"></div>';
  openModal(head+
    '<div class="amountbox"><span class="muted small">'+(isTr?"轉出":"金額")+'</span>'+
      '<input id="txAmount" type="text" inputmode="none" placeholder="0" value="'+esc(draft.amount)+'" aria-label="金額（點按顯示計算機）">'+
      (isTr
        ?'<span class="chip" style="cursor:default;min-height:36px;padding:5px 12px">'+esc(draft.currency)+"</span>"
        :'<select id="txCurrency" aria-label="幣別">'+currencyOptions(draft.currency,true)+"</select>")+
      '<button class="iconbtn" data-action="keypad-toggle" aria-label="顯示或隱藏計算機" aria-pressed="'+draft.showKeypad+'">🧮</button>'+
    "</div>"+
    '<p class="convert-note" id="convertNote">'+esc(convertNote)+"</p>"+
    (!isTr
      ?'<button class="pickrow" data-action="tx-cat-open" aria-label="分類，點按切換">'+
        '<span class="pic" style="background:'+esc(selCat?selCat.color+"26":"var(--surface2)")+'">'+esc(selCat?selCat.icon:"🧺")+"</span>"+
        '<span><span class="plab">分類（點進去切換）</span><span class="pval">'+esc(selCat?categoryPathLabel(selCat):"選擇分類")+"</span></span>"+
        '<span class="chev">›</span></button>'
      :"")+
    (isTr
      ?'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txAccount">轉出帳戶</label><select id="txAccount" aria-label="轉出帳戶">'+accountOptions(draft.accountId,null,draft.ledgerId)+"</select></div>"+
        '<div class="compact-field"><label for="txToAccount">轉入帳戶</label><select id="txToAccount" aria-label="轉入帳戶">'+accountOptions(draft.toAccountId,draft.accountId,draft.ledgerId)+"</select></div></div>"+
        '<div class="compact-grid">'+dateField+
        '<div class="compact-field"><label for="txToAmount">收到金額（'+esc(toAcc?toAcc.currency:"")+'，空白自動換算）</label>'+
        '<input id="txToAmount" type="number" aria-label="轉入帳戶收到金額" step="any" min="0" placeholder="自動換算" value="'+esc(draft.toAmount)+'"></div></div>'
      :'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txAccount">'+(draft.type==="expense"?"付款帳戶":"入帳帳戶")+'</label>'+
        '<select id="txAccount" aria-label="帳戶">'+accountOptions(draft.accountId,null,draft.ledgerId)+"</select></div>"+dateField+"</div>")+
    '<div class="note-row"><span aria-hidden="true">📝</span>'+
      '<input id="txNote" type="text" aria-label="備註" placeholder="備註（例如：一蘭拉麵）" value="'+esc(draft.note)+'"></div>'+
    '<button class="more-toggle" data-action="tx-more" aria-expanded="'+draft.showMore+'">'+
      (draft.showMore?"收起更多選項 ▴":"帳本・標籤"+(!isTr&&draft.currency!==base?"・匯率":"")+" ▾")+"</button>"+
    (draft.showMore
      ?'<div class="compact-grid">'+
        '<div class="compact-field"><label for="txLedger">帳本</label><select id="txLedger" aria-label="帳本">'+ledgerOptions(draft.ledgerId)+"</select></div>"+
        '<div class="compact-field"><label for="txTags">標籤（逗號分隔）</label><input id="txTags" type="text" aria-label="標籤" placeholder="日本行, 必吃" value="'+esc(draft.tags)+'"></div></div>'+
        (!isTr&&draft.currency!==base
          ?'<div class="compact-grid" style="grid-template-columns:1fr"><div class="compact-field"><label for="txRate">匯率：1 '+esc(draft.currency)+" = ? "+esc(base)+'（可改成實際換匯匯率）</label>'+
           '<input id="txRate" type="number" step="any" min="0" value="'+esc(Math.round(draftRate()*10000)/10000)+'"></div></div>'
          :"")
      :"")+
    (draft.showKeypad
      ?'<div class="keypad" aria-label="計算鍵盤">'+keys.map(function(k){
          var op="÷×-+⌫".indexOf(k)>=0;
          var lab=k==="="?"等於，計算結果":k==="⌫"?"刪除一字":k==="."?"小數點":"鍵盤 "+k;
          return '<button class="'+(k==="="?"eq":op?"op":"")+'" data-action="key" data-key="'+k+
            '" aria-label="'+lab+'">'+k+"</button>";
        }).join("")+"</div>"
      :'<div style="flex:1"></div>')+
    '<div class="actions">'+
      (draft.id?'<button class="btn danger" data-action="tx-delete" style="flex:0 0 auto">刪除</button>':"")+
      '<button class="btn ghost" data-action="close-modal" style="flex:0 0 92px">取消</button>'+
      '<button class="btn '+(draft.type==="expense"?"coral":"")+'" data-action="tx-save">儲存 🐾</button>'+
    "</div>","txsheet");
  bindTxEditorEvents();
}
function setTxType(type){
  if(!draft||draft.type===type)return;
  collectDraft();draft.type=type;draft.showCats=false;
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
      skip=!!ev.target.closest("input,select,textarea,.keypad,.catpicker");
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
  if(amt)amt.addEventListener("focus",function(){
    if(draft&&!draft.showKeypad){collectDraft();draft.showKeypad=true;renderTxEditor();
      var a2=$("#txAmount");if(a2)a2.focus();}
  });
  if(amt)amt.addEventListener("input",function(){
    keypadJustEvaluated=false;draft.amount=amt.value;updateConvertNote()});
  var cur=$("#txCurrency");
  if(cur)cur.addEventListener("change",function(){collectDraft();draft.currency=cur.value;draft.rate=null;renderTxEditor()});
  var rate=$("#txRate");
  if(rate)rate.addEventListener("input",function(){draft.rate=parseFloat(rate.value)||null;updateConvertNote()});
  var acc=$("#txAccount");
  if(acc)acc.addEventListener("change",function(){
    collectDraft();draft.accountId=acc.value;
    var a=accountById(acc.value);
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
  if(!draft.accountId){toast("這個帳本還沒有帳戶，請先到「記帳 → 帳戶」新增");return}
  if(!draft.date){toast("請選擇日期");return}
  var ledger=ledgerById(draft.ledgerId),base=ledger.baseCurrency;
  var fromAcc=accountById(draft.accountId);
  var tags=draft.tags.split(/[,，]/).map(function(s){return s.trim()}).filter(Boolean);
  var tx={
    id:draft.id||uid("tx"),ledgerId:draft.ledgerId,type:draft.type,date:draft.date,
    amount:round2(amount),currency:draft.currency,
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
  }else{
    tx.baseAmount=round2(amount*draftRate());
    tx.accountAmount=round2(convert(amount,draft.currency,fromAcc.currency));
  }
  if(draft.id){
    var idx=state.transactions.findIndex(function(x){return x.id===draft.id});
    if(idx>=0){tx.recurringId=state.transactions[idx].recurringId;state.transactions[idx]=tx}
  }else state.transactions.push(tx);
  ui.selectedDate=draft.date;ui.month=periodKeyOfDate(draft.date);
  var rewardMsg=draft.id?null:gameRewardForTx(tx);
  var wasCopy=!!draft.isCopy;
  closeModal();commit({scrollY:modalReturnScrollY||0});
  toast(rewardMsg||((wasCopy?"已複製並儲存":"已儲存")+(accessToken?"，雲端同步中":"")));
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
    '<h3 class="muted" style="margin:16px 0 8px">📈 投資帳戶設定</h3>'+
    '<div class="field"><label for="fSettlementAccount">交割帳戶（同帳本的銀行帳戶）</label>'+
      '<select id="fSettlementAccount">'+settleOpts+"</select></div>"+
    '<div class="field"><label for="fSettlementNo">交割帳號（選填，銀行帳號）</label>'+
      '<input id="fSettlementNo" value="'+esc(a?a.settlementAccountNo||"":"")+
      '" placeholder="例如：01234567890123" autocomplete="off" inputmode="numeric"></div>'+
    '<div class="field"><label for="fFeeMode">手續費運算方式</label>'+
      '<select id="fFeeMode">'+
      '<option value="global"'+(feeMode==="global"?" selected":"")+
        ">跟隨「更多 → 投資設定」的買入／賣出計算方式</option>"+
      '<option value="custom"'+(feeMode==="custom"?" selected":"")+
        ">這個帳戶自訂</option></select></div>"+
    '<div id="fFeeCustom"'+(feeMode==="custom"?"":' style="display:none"')+">"+
      '<p class="small muted" style="margin:0">手續費＝成交金額 × 費率 × 折扣倍率，'+
        "依小數處理取整，不低於最低手續費；賣出另外加證交稅。</p>"+
      feeFieldsHtml("fFee",feeCfg)+"</div>"+
    (a?settlementWarningHtml(a,a.settlementAccountId):"")+
    '<p class="small muted">期初餘額視為還沒買股票的現金；買進後投資帳戶餘額會以股票市值＋未投資現金計算。</p>'+
    "</div>";
  openModal("<h2>"+(a?"編輯帳戶":"新增帳戶")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="grid2"><div class="field"><label for="fName">名稱</label><input id="fName" value="'+esc(a?a.name:(preset.name||""))+'" placeholder="例如：玉山銀行"></div>'+
    '<div class="field"><label for="fLedger">所屬帳本</label><select id="fLedger">'+ledgerOptions(accLedgerId)+"</select></div></div>"+
    '<div class="grid2"><div class="field"><label for="fType">類型（圖示跟著類型 <span id="fTypeIcon">'+esc(ACCOUNT_TYPE_ICONS[presetType]||"🧺")+'</span>）</label><select id="fType">'+
      Object.keys(ACCOUNT_TYPES).map(function(k){return '<option value="'+k+'"'+(presetType===k?" selected":"")+">"+ACCOUNT_TYPE_ICONS[k]+" "+ACCOUNT_TYPES[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field"><label for="fCurrency">幣別</label><select id="fCurrency">'+currencyOptions(a?a.currency:"TWD")+"</select></div></div>"+
    '<div class="field"><label for="fOpening">期初餘額（開始記帳前帳戶裡已有的錢）</label>'+
    '<input id="fOpening" type="number" step="any" value="'+esc(a?a.opening:0)+'"></div>'+
    invFields+
    '<div id="loanAccountFields"'+(presetType==="loan"?"":' style="display:none"')+">"+
    '<p class="small muted" style="margin:0 0 10px">🧾 借貸帳戶一個就夠，裡面依對象分人：'+
    "欠款先登記不扣錢、還了才扣；借出不算支出、拿回不算收入；房貸／信貸可設分期計畫拆本金利息。"+
    "期初餘額是還沒分人的淨額（應收為正、應付為負），通常填 0，之後在帳戶裡分人登記。</p></div>"+
    (a?'<p class="small muted">目前餘額 '+esc(fmtMoney(accountBalance(a),a.currency))+"（期初餘額＋所有紀錄自動計算）</p>":"")+
    '<label class="radio-card"><input type="checkbox" id="fInclude"'+(!a||a.includeInAssets!==false?" checked":"")+'><span><b>計入總資產</b><span>關閉後這個帳戶不算進淨資產</span></span></label>'+
    (a?'<label class="radio-card"><input type="checkbox" id="fArchived"'+(a.archived?" checked":"")+'><span><b>封存帳戶</b><span>不再出現在記帳選單與帳戶列表，舊紀錄保留；要恢復到「更多」移出封存</span></span></label>':"")+
    '<div class="actions">'+(a?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
/* ---------------- 借貸紀錄編輯器 ---------------- */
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
  borrow:"只登記我欠對方多少，先不扣你的錢；確定還了再記「還款」，那時才扣款。不算支出。",
  lend:"借出去的錢從選的帳戶扣款，不算支出；對方還回來記「收回」，也不算收入。",
  repay:"從選的帳戶扣款還給對方，不算支出。可以部分還款，剩下的繼續欠著。",
  collect:"對方還的錢回到選的帳戶，不算收入。可以部分收回。"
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
  loanDraft={
    accountId:accountId,entryId:e?e.id:null,kind:kind,
    person:e?e.person:(preset.person||""),
    amount:e?String(e.paymentAmount!=null?e.paymentAmount:e.amount)
      :(preset.amount!=null?String(preset.amount):""),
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
  if((v=g("loanDate"))!==null)loanDraft.date=v;
  if((v=g("loanDueDate"))!==null)loanDraft.dueDate=v;
  if((v=g("loanCash"))!==null)loanDraft.cashAccountId=v;
  if((v=g("loanNote"))!==null)loanDraft.note=v;
}
function renderLoanEditor(){
  var d=loanDraft,acc=accountById(d.accountId);
  if(!acc)return;
  var people=loanSummary(acc).people.map(function(p){return p.person});
  var bal=d.person?loanPersonBalance(acc.id,d.person.trim()):0;
  var fullBtn="";
  if(d.person&&d.kind==="repay"&&bal<0)
    fullBtn='<button class="chip" data-action="loan-fill-full" data-v="'+Math.abs(bal)+
      '">全部還清 '+esc(fmtMoney(Math.abs(bal),acc.currency))+"</button>";
  if(d.person&&d.kind==="collect"&&bal>0)
    fullBtn='<button class="chip" data-action="loan-fill-full" data-v="'+bal+
      '">全部收回 '+esc(fmtMoney(bal,acc.currency))+"</button>";
  var plan=d.planId?loanPlanById(d.planId):null;
  var splitHtml=plan
    ?'<p class="small" style="margin:0 0 12px;background:var(--amber-soft);border-radius:12px;padding:10px 12px">'+
      "🏠 "+esc(plan.name||"分期計畫")+" 第 "+esc(d.installmentNo||"")+" 期：本金 "+
      esc(fmtMoney(d.principalPart||0,acc.currency))+"＋利息 "+
      esc(fmtMoney(d.interestPart||0,acc.currency))+
      "。多繳的部分算進本金（提前還本）；利息會記成"+
      (d.kind==="repay"?"支出（貸款利息）":"收入（利息）")+"。</p>"
    :"";
  openModal("<h2>🧾 "+(d.entryId?"編輯借貸紀錄":"新增借貸紀錄")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="seg seg4" role="group" aria-label="借貸類型">'+
    ["borrow","lend","repay","collect"].map(function(k){
      return '<button data-action="loan-kind" data-kind="'+k+'" aria-pressed="'+
        (d.kind===k)+'" class="'+(d.kind===k?"on-loan":"")+'">'+
        LOAN_KINDS[k].icon+" "+LOAN_KINDS[k].label+"</button>";
    }).join("")+"</div>"+
    '<p class="small muted" style="margin:-4px 2px 12px">'+esc(LOAN_KIND_HELP[d.kind])+"</p>"+
    splitHtml+
    '<div class="grid2"><div class="field"><label for="loanPerson">對象（打名字，第一次會自動建立）</label>'+
      '<input id="loanPerson" value="'+esc(d.person)+'" placeholder="例如：小明、媽媽、銀行" '+
      'list="loanPersons" autocomplete="off"><datalist id="loanPersons">'+
      people.map(function(n){return '<option value="'+esc(n)+'">'}).join("")+
      "</datalist></div>"+
    '<div class="field"><label for="loanAmount">金額（'+esc(acc.currency)+
      (plan?"，本期應繳總額":"")+"）</label>"+
      '<input id="loanAmount" type="number" step="any" min="0" inputmode="decimal" value="'+
      esc(d.amount)+'" placeholder="例如：3000"></div></div>'+
    (fullBtn||(d.person&&bal?'<p class="small muted" style="margin:-4px 2px 12px">目前'+
      esc(loanBalanceLabel(bal,acc.currency))+"</p>":""))+
    (fullBtn?'<div style="margin:-2px 0 12px">'+fullBtn+"</div>":"")+
    '<div class="field"><label for="loanCash">'+esc(LOAN_CASH_LABEL[d.kind])+"</label>"+
      '<select id="loanCash">'+loanCashOptions(acc,d.kind,d.cashAccountId)+"</select></div>"+
    '<div class="grid2"><div class="field"><label for="loanDate">日期</label>'+
      '<input id="loanDate" type="date" value="'+esc(d.date)+'"></div>'+
    '<div class="field"><label for="loanDueDate">到期日（選填）</label>'+
      '<input id="loanDueDate" type="date" value="'+esc(d.dueDate)+'"></div></div>'+
    '<div class="field"><label for="loanNote">備註（選填）</label>'+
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
  var interest=d.planId?round2(+d.interestPart||0):0;
  var principal=round2(total-interest);
  if(principal<0){
    toast("金額比本期利息 "+fmtMoney(interest,acc.currency)+" 還少，請確認");
    return;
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
    paymentAmount:d.planId?round2(total):null,
    interestPart:d.planId?interest:null,
    planId:d.planId||null,installmentNo:d.installmentNo||null,
    date:d.date,dueDate:d.dueDate||null,
    cashAccountId:d.cashAccountId||null,note:(d.note||"").trim(),
    updatedAt:Date.now()
  });
  syncLoanTx(e,acc);
  ui.accountDetail=acc.id;ui.loanPerson=person;
  if(d.planId)ui.loanPlanId=d.planId;
  loanDraft=null;closeModal();
  commit({scrollY:modalReturnScrollY||0});
  toast("已儲存 🧾 "+person+"："+loanBalanceLabel(loanPersonBalance(acc.id,person),acc.currency));
}
function deleteLoanEntry(){
  var e=loanDraft&&loanDraft.entryId?loanEntryById(loanDraft.entryId):null;
  if(!e)return;
  confirmModal("刪除這筆借貸紀錄？",
    "「"+LOAN_KINDS[e.kind].label+" "+fmtMoney(
      e.paymentAmount!=null?e.paymentAmount:e.amount,
      (accountById(e.accountId)||{}).currency||"TWD")+"」（"+e.person+"，"+e.date+
    "）刪除後同步的現金紀錄也會一起刪除，無法復原。",
    "刪除",function(){
      state.transactions=state.transactions.filter(function(t){
        return t.id!==e.txId&&t.id!==e.interestTxId});
      state.loans=state.loans.filter(function(x){return x.id!==e.id});
      loanDraft=null;closeModal();
      commit({scrollY:modalReturnScrollY||0});toast("已刪除");
    },true);
}
function openLoanRename(acc,person){
  loanDraft={accountId:acc.id,renameFrom:person};
  openModal("<h2>✏️ 對象改名"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<p class="small muted" style="margin-top:0">「'+esc(person)+
    "」的全部借還紀錄與還款計畫會一起改名；改成已存在的對象會合併。</p>"+
    '<div class="field"><label for="loanRename">新名字</label>'+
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
  if((v=g("lpNote"))!==null)planDraft.note=v;
}
function planPreviewHtml(){
  var acc=accountById(planDraft.accountId);
  var principal=parseFloat(planDraft.principal);
  var periods=parseInt(planDraft.periods,10);
  if(!acc||!(principal>0)||!(periods>0)||!planDraft.firstDueDate)
    return "填入金額、期數與首期繳款日，這裡會即時試算每期金額與總利息。";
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
  return "📐 "+perText+" · 總利息 "+fmtMoney(totalInterest,acc.currency)+
    " · 總還款 "+fmtMoney(round2(principal+totalInterest),acc.currency)+
    " · 末期 "+last.date;
}
function updateLoanPlanPreview(){
  collectPlanDraft();
  var el=document.getElementById("lpPreview");
  if(el)el.textContent=planPreviewHtml();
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
  openModal("<h2>🏠 "+(d.planId?"編輯還款計畫":"新增分期／貸款計畫")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="seg" style="grid-template-columns:1fr 1fr" role="group" aria-label="計畫方向">'+
      '<button data-action="loan-plan-direction" data-v="owe" aria-pressed="'+owe+
        '" class="'+(owe?"on-loan":"")+'">🔴 我欠他（房貸／信貸）</button>'+
      '<button data-action="loan-plan-direction" data-v="owed" aria-pressed="'+(!owe)+
        '" class="'+(!owe?"on-loan":"")+'">🟢 他欠我（借出分期）</button></div>'+
    '<div class="grid2"><div class="field"><label for="lpPerson">對象</label>'+
      '<input id="lpPerson" value="'+esc(d.person)+'" placeholder="'+
      (owe?"例如：銀行":"例如：小華")+'" list="lpPersons" autocomplete="off">'+
      '<datalist id="lpPersons">'+people.map(function(n){
        return '<option value="'+esc(n)+'">'}).join("")+"</datalist></div>"+
    '<div class="field"><label for="lpName">計畫名稱</label>'+
      '<input id="lpName" value="'+esc(d.name)+'" placeholder="'+
      (owe?"例如：房貸、信貸":"例如：借出分期")+'"></div></div>'+
    '<div class="grid2"><div class="field"><label for="lpPrincipal">本金（'+esc(acc.currency)+'）</label>'+
      '<input id="lpPrincipal" type="number" step="any" min="0" inputmode="decimal" value="'+
      esc(d.principal)+'" placeholder="例如：6000000"></div>'+
    '<div class="field"><label for="lpRate">年利率 %</label>'+
      '<input id="lpRate" type="number" step="any" min="0" inputmode="decimal" value="'+
      esc(d.annualRatePct)+'" placeholder="例如：2.1"></div></div>'+
    '<div class="grid2"><div class="field"><label for="lpMethod">算法</label>'+
      '<select id="lpMethod">'+Object.keys(LOAN_METHODS).map(function(k){
        return '<option value="'+k+'"'+(d.method===k?" selected":"")+">"+
          LOAN_METHODS[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field"><label for="lpPeriods">期數（月）</label>'+
      '<input id="lpPeriods" type="number" min="1" max="600" inputmode="numeric" value="'+
      esc(d.periods)+'" placeholder="房貸 20 年 = 240"></div></div>'+
    '<div class="grid2"><div class="field"><label for="lpGrace">寬限期（期，只繳息）</label>'+
      '<input id="lpGrace" type="number" min="0" max="599" inputmode="numeric" value="'+
      esc(d.gracePeriods)+'"></div>'+
    '<div class="field"><label for="lpCash">'+esc(cashLabel)+"</label>"+
      '<select id="lpCash">'+cashOpts+"</select></div></div>"+
    '<div class="grid2"><div class="field"><label for="lpStart">'+
      (owe?"撥款／開始日期":"借出日期")+'</label>'+
      '<input id="lpStart" type="date" value="'+esc(d.startDate)+'"></div>'+
    '<div class="field"><label for="lpFirstDue">首期繳款日</label>'+
      '<input id="lpFirstDue" type="date" value="'+esc(d.firstDueDate)+'"></div></div>'+
    '<p class="small" id="lpPreview" style="margin:0 0 12px;background:var(--surface2);'+
      'border-radius:12px;padding:10px 12px;line-height:1.7">'+esc(planPreviewHtml())+"</p>"+
    '<div class="field"><label for="lpNote">備註（選填）</label>'+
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
  commit({scrollY:modalReturnScrollY||0});
  var st=loanPlanStatus(plan);
  toast((isNew?"還款計畫已建立 🏠 ":"計畫已更新 🏠 ")+
    (st.next?"下一期 "+st.next.date+" 繳 "+fmtMoney(st.next.payment,acc.currency):""));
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
  openModal("<h2>"+(l?"編輯帳本":"新增帳本")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="grid2"><div class="field"><label for="fName">名稱</label><input id="fName" value="'+esc(l?l.name:"")+'" placeholder="例如：日本行"></div>'+
    '<div class="field"><label for="fIcon">圖示（emoji）</label><input id="fIcon" value="'+esc(l?l.icon:"🐟")+'" maxlength="4"></div></div>'+
    '<div class="field"><label for="fCurrency">基準幣別（行事曆與圖表用這個幣別顯示）</label><select id="fCurrency">'+currencyOptions(l?l.baseCurrency:"TWD")+"</select></div>"+
    (l?'<p class="small muted">改基準幣別後，舊紀錄會用目前匯率重新換算顯示。</p>':"")+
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
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    (parent?'<p class="small muted" style="margin-top:0">所屬大類別：'+esc(parent.icon)+" "+esc(parent.name)+"</p>":"")+
    '<div class="grid2"><div class="field"><label for="fName">名稱</label><input id="fName" value="'+esc(c?c.name:"")+'" placeholder="例如：'+(parentId?"咖啡":"飲食")+'"></div>'+
    '<div class="field"><label for="fIcon">圖示（emoji）</label><input id="fIcon" value="'+esc(c?c.icon:(parent?"🏷️":"🗂️"))+'" maxlength="4"></div></div>'+
    '<div class="grid2"><div class="field"><label for="fType">類型</label><select id="fType">'+
      '<option value="expense"'+(type==="expense"?" selected":"")+">支出</option>"+
      '<option value="income"'+(type==="income"?" selected":"")+">收入</option></select></div>"+
    '<div class="field"><label for="fParent">所屬大類別</label><select id="fParent">'+
      categoryParentOptions(type,parentId,id)+"</select></div></div>"+
    '<p class="small muted" style="margin-top:0">'+
      (kidCount?("這個大類別底下有 "+kidCount+" 個小類別；改類型時小類別會一起改。想把它變成別人的小類別，請先把底下的小類別搬走。")
        :"選「本身就是大類別」會成為圖表彙總的單位；選一個大類別則成為它的小類別，記帳時選這個。")+"</p>"+
    (c?'<label class="radio-card"><input type="checkbox" id="fArchived"'+(c.archived?" checked":"")+'><span><b>封存分類</b><span>不再出現在記帳選單，舊紀錄與圖表保留</span></span></label>':"")+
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
function openBudgetEditor(id){
  var b=id?state.budgets.filter(function(x){return x.id===id})[0]:null;
  var ledger=activeLedger();
  formCtx={kind:"budget",id:id||null};
  var catOpts='<option value="">🎯 每月總預算</option>'+
    groupedCategoryOptions("expense",b?b.categoryId:null,true);
  openModal("<h2>"+(b?"編輯預算":"新增預算")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="field"><label for="fCategory">預算範圍（'+esc(ledger.name)+"）</label><select id=\"fCategory\">"+catOpts+"</select></div>"+
    '<div class="field"><label for="fAmount">每月上限（'+esc(ledger.baseCurrency)+'）</label>'+
    '<input id="fAmount" type="number" step="any" min="0" value="'+esc(b?b.amount:"")+'" placeholder="例如：30000"></div>'+
    '<div class="actions">'+(b?'<button class="btn danger" data-action="form-delete">刪除</button>':"")+
    '<button class="btn ghost" data-action="close-modal">取消</button><button class="btn" data-action="form-save">儲存</button></div>');
}
function openRecurringEditor(id){
  var r=id?state.recurring.filter(function(x){return x.id===id})[0]:null;
  var ledger=activeLedger();
  formCtx={kind:"recurring",id:id||null};
  var type=r?r.type:"expense";
  var catOpts='<optgroup label="— 支出 —"></optgroup>'+groupedCategoryOptions("expense",r?r.categoryId:null,false)+
    '<optgroup label="— 收入 —"></optgroup>'+groupedCategoryOptions("income",r?r.categoryId:null,false);
  openModal("<h2>"+(r?"編輯週期收支":"新增週期收支")+'<button class="iconbtn x" data-action="close-modal" aria-label="關閉">✕</button></h2>'+
    '<div class="grid2"><div class="field"><label for="fType">類型</label><select id="fType">'+
      '<option value="expense"'+(type==="expense"?" selected":"")+">支出</option>"+
      '<option value="income"'+(type==="income"?" selected":"")+">收入</option>"+
      '<option value="transfer"'+(type==="transfer"?" selected":"")+">轉帳</option></select></div>"+
    '<div class="field"><label for="fCategory">分類</label><select id="fCategory">'+catOpts+"</select></div></div>"+
    '<div class="grid2"><div class="field"><label for="fAmount">金額</label><input id="fAmount" type="number" step="any" min="0" value="'+esc(r?r.amount:"")+'"></div>'+
    '<div class="field"><label for="fCurrency">幣別</label><select id="fCurrency">'+currencyOptions(r?r.currency:ledger.baseCurrency)+"</select></div></div>"+
    '<div class="grid2"><div class="field"><label for="fAccount">帳戶</label><select id="fAccount">'+accountOptions(r?r.accountId:((ledgerAccounts(ledger.id).filter(function(a){return !a.archived&&a.type!=="loan"})[0]||{}).id),null,ledger.id)+"</select></div>"+
    '<div class="field"><label for="fToAccount">轉入帳戶（轉帳時）</label><select id="fToAccount">'+accountOptions(r?r.toAccountId:null,null,ledger.id)+"</select></div></div>"+
    '<div class="grid3"><div class="field"><label for="fFreq">頻率</label><select id="fFreq">'+
      Object.keys(FREQ_LABEL).map(function(k){return '<option value="'+k+'"'+((r?r.frequency:"monthly")===k?" selected":"")+">"+FREQ_LABEL[k]+"</option>"}).join("")+"</select></div>"+
    '<div class="field"><label for="fInterval">每幾次</label><input id="fInterval" type="number" min="1" max="12" value="'+esc(r?r.interval:1)+'"></div>'+
    '<div class="field"><label for="fNext">下次日期</label><input id="fNext" type="date" value="'+esc(r?r.nextDate:todayStr())+'"></div></div>'+
    '<div class="grid2"><div class="field"><label for="fEnd">結束日期（可空白）</label><input id="fEnd" type="date" value="'+esc(r&&r.endDate?r.endDate:"")+'"></div>'+
    '<div class="field"><label for="fNote">備註</label><input id="fNote" value="'+esc(r?r.note||"":"")+'" placeholder="例如：Netflix 訂閱"></div></div>'+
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
      toast("這個借貸帳戶已有分人紀錄，不能改成其他類型；先刪除借貸紀錄");return}
    if(id&&accType==="loan"&&accountById(id).type!=="loan"&&
       state.transactions.some(function(t){return t.accountId===id||t.toAccountId===id})){
      toast("這個帳戶已有一般紀錄，不能改成借貸；請另外新增一個借貸帳戶");return}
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
  }else if(kind==="ledger"){
    var lname=formVal("fName").trim();if(!lname){toast("請輸入帳本名稱");return}
    var base=formVal("fCurrency");
    if(id){
      var l=ledgerById(id),oldBase=l.baseCurrency;
      l.name=lname;l.icon=formVal("fIcon").trim()||"🐟";l.baseCurrency=base;
      if(oldBase!==base)state.transactions.forEach(function(t){
        if(t.ledgerId===id)t.baseAmount=round2(convert(t.amount,t.currency,base));
      });
    }else{
      var nl={id:uid("ledger"),name:lname,baseCurrency:base,icon:formVal("fIcon").trim()||"🐟",
        color:PALETTE[state.ledgers.length%PALETTE.length],createdAt:Date.now()};
      state.ledgers.push(nl);state.settings.activeLedgerId=nl.id;
      /* 每個帳本有自己的帳戶：新帳本先給現金／銀行／信用卡／電子錢包／借貸，
         幣別跟帳本基準幣別，之後可自行增刪改名 */
      [["現金","cash","#1d9e75"],["銀行帳戶","bank","#4a90d9"],
       ["信用卡","credit","#7c6bd9"],["電子錢包","ewallet","#e8930c"],
       ["借貸","loan","#e8930c"]]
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
    var rdata={ledgerId:activeLedger().id,type:rtype,amount:round2(ramount),currency:formVal("fCurrency"),
      categoryId:rtype==="transfer"?null:formVal("fCategory"),
      accountId:formVal("fAccount"),toAccountId:rtype==="transfer"?formVal("fToAccount"):null,
      frequency:formVal("fFreq"),interval:Math.max(1,parseInt(formVal("fInterval"),10)||1),
      nextDate:formVal("fNext"),endDate:formVal("fEnd")||null,note:formVal("fNote").trim(),
      active:id?(state.recurring.filter(function(x){return x.id===id})[0]||{}).active!==false:true};
    if(rtype==="transfer"&&rdata.accountId===rdata.toAccountId){toast("轉出與轉入帳戶不能相同");return}
    if(id)Object.assign(state.recurring.filter(function(x){return x.id===id})[0],rdata);
    else state.recurring.push(Object.assign({id:uid("rec")},rdata));
  }
  formCtx=null;closeModal();commit({scrollY:modalReturnScrollY||0});
  var made=generateRecurring();
  if(made>0){commit({scrollY:modalReturnScrollY||0});toast("已儲存，並自動記了 "+made+" 筆到期項目")}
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
        toast("這個借貸帳戶已有分人紀錄或還款計畫，請改用封存，或先刪除紀錄");return;
      }
      if(state.transactions.some(function(t){return t.accountId===id||t.toAccountId===id})){
        toast("這個帳戶已有紀錄，請改用封存");return;
      }
      state.accounts.forEach(function(a){
        if(a.settlementAccountId===id)a.settlementAccountId=null});
      state.accounts=state.accounts.filter(function(a){return a.id!==id});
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
              return t.accountId===a.id||t.toAccountId===a.id})||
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
      /* 借貸紀錄／計畫跟著帳戶走：帳戶被刪就一起刪，改掛帳本的同步更新 */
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
      state.ledgers=state.ledgers.filter(function(l){return l.id!==id});
      if(state.settings.activeLedgerId===id)state.settings.activeLedgerId=state.ledgers[0].id;
    }else if(kind==="category"){
      if(childCategories(id).length){
        toast("這個大類別底下還有小類別，請先搬走或刪除小類別");return;
      }
      if(state.transactions.some(function(t){return t.categoryId===id})){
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


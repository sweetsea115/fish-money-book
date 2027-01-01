"use strict";
/* ============================================================
   assets/js/02-loans.js（2/11）— 信用帳戶（一個帳戶裡分人）、分期/房貸信貸還款計畫、accountBalance/totalAssets。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- 信用帳戶（一個帳戶裡分人） ----------------
   信用紀錄存在 state.loans，每筆掛在信用帳戶底下並標對象（person），
   不用為了不同人開一堆帳戶。對象餘額：正 = 他欠我（應收），負 = 我欠他（應付）。
   四種紀錄：
   - borrow 欠款登記：只登記我欠他多少，先不扣我的錢（有拿到現金可選入帳帳戶）；
     確定還了再記 repay，還款時才從選的帳戶扣款。不算支出。
   - lend   借出：從選的帳戶扣款（可選不扣款、只登記，例如代墊已記過支出），不算支出。
   - repay  還款：從選的帳戶扣款還給對方，不算支出；可部分還款。
   - collect 收回：對方還錢回到選的帳戶，不算收入；可部分收回。
   現金進出同步一筆轉帳（帶 loanEntryId 標記），所以行事曆／明細看得到錢的流向，
   但轉帳不進收支圖表與預算；信用帳戶本身的餘額只看分人淨額，不看轉帳，
   避免重複計算。信用帳戶不出現在一般記帳的帳戶選單裡，只能從信用頁操作。
   多幣別：每筆另記 origAmount／origCurrency（欠款的原始幣別與金額，
   例如旅遊帳戶借出的 JPY）與 cashAmount／cashCurrency（實際付／收到的
   現金幣別與金額，例如收回時實際拿到的 TWD）；amount 仍是信用帳戶
   幣別的等值（借出當下換算、刷卡代墊用實際扣款、收回／還款依沖銷
   比例分攤帳面值），淨資產就用這個等值換算。舊資料沒有新欄位時，
   原始幣別退回 advanceCurrency（舊代墊）或信用帳戶幣別，完全相容。 */
var LOAN_KINDS={
  borrow:{label:"欠款登記",icon:"statusRed"},
  lend:{label:"借出",icon:"statusGreen"},
  repay:{label:"還款",icon:"undo"},
  collect:{label:"收回",icon:"redo"}
};
function loanEntries(accountId){
  return (state.loans||[]).filter(function(e){return e.accountId===accountId});
}
function loanEntryById(id){
  return (state.loans||[]).filter(function(e){return e.id===id})[0]||null;
}
/* 這筆對「他欠我」餘額的影響：借出／還款往正走，收回／欠款登記往負走 */
function loanEffect(e){
  var amt=+e.amount||0;
  return (e.kind==="lend"||e.kind==="repay")?amt:-amt;
}
function loanPersonBalance(accountId,person,excludeId){
  var bal=0;
  loanEntries(accountId).forEach(function(e){
    if(e.person===person&&e.id!==excludeId)bal+=loanEffect(e);
  });
  return round2(bal);
}
/* 這筆欠款的原始幣別與金額（收回／還款時是沖銷掉的原始欠款）。
   舊代墊紀錄已有 advanceForeign／advanceCurrency，直接沿用。 */
function loanOrig(e,acc){
  var cur=e.origCurrency||e.advanceCurrency||(acc?acc.currency:"TWD");
  var amt=e.origAmount!=null?+e.origAmount
    :(e.advanceCurrency&&e.advanceForeign!=null?+e.advanceForeign:+e.amount||0);
  return {amount:round2(amt),currency:cur};
}
/* 某人依原始幣別分開的未結清餘額：[{currency,balance}]，
   正 = 他欠我、負 = 我欠他。excludeId 用於編輯時先扣掉自己這筆。 */
function loanPersonCurrencies(accountId,person,acc,excludeId){
  var map={},order=[];
  loanEntries(accountId).forEach(function(e){
    if(e.person!==person||e.id===excludeId)return;
    var o=loanOrig(e,acc);
    if(!(o.currency in map)){map[o.currency]=0;order.push(o.currency)}
    map[o.currency]=round2(map[o.currency]+
      ((e.kind==="lend"||e.kind==="repay")?o.amount:-o.amount));
  });
  return order.map(function(cur){
    return {currency:cur,balance:round2(map[cur])};
  }).filter(function(x){return Math.abs(x.balance)>=0.005});
}
/* 分幣別餘額的人話標籤：「他欠我 ¥5,000 JPY · 我欠他 NT$300 TWD」 */
function loanCurrenciesLabel(list){
  if(!list||!list.length)return "已結清";
  return list.map(function(x){
    return (x.balance>0?"他欠我 ":"我欠他 ")+
      fmtMoney(Math.abs(x.balance),x.currency)+" "+x.currency;
  }).join(" · ");
}
/* 收回／還款的差額（信用帳戶幣別）：實際收／付的錢換算後，
   與沖銷掉的帳面欠款 amount 的差。正 = 收回多收／還款多付。
   沒有實際現金（只登記）回傳 null。 */
function loanFxDiff(e,acc){
  if(!acc||(e.kind!=="collect"&&e.kind!=="repay"))return null;
  if(e.cashAmount==null||!e.cashCurrency)return null;
  return round2(convert(+e.cashAmount||0,e.cashCurrency,acc.currency)
    -(+e.amount||0));
}
/* 信用帳戶彙總：應收（別人欠我總和）、應付（我欠別人總和）、淨額、分人清單 */
function loanSummary(acc){
  var byPerson={},order=[];
  loanEntries(acc.id).forEach(function(e){
    if(!byPerson[e.person]){
      byPerson[e.person]={person:e.person,balance:0,count:0,lastDate:"",overdue:false};
      order.push(e.person);
    }
    var p=byPerson[e.person];
    p.balance=round2(p.balance+loanEffect(e));
    p.count++;
    if(e.date>p.lastDate)p.lastDate=e.date;
    if((e.kind==="borrow"||e.kind==="lend")&&e.dueDate&&e.dueDate<todayStr())
      p.overdue=true;
  });
  var people=order.map(function(name){return byPerson[name]});
  people.forEach(function(p){
    p.currencies=loanPersonCurrencies(acc.id,p.person,acc);
    if(!p.balance&&!p.currencies.length)p.overdue=false;
  });
  people.sort(function(a,b){
    var az=(!a.balance&&!a.currencies.length)?1:0,
        bz=(!b.balance&&!b.currencies.length)?1:0;
    if(az!==bz)return az-bz;               /* 已結清排最後 */
    if(Math.abs(a.balance)!==Math.abs(b.balance))
      return Math.abs(b.balance)-Math.abs(a.balance);
    return a.lastDate<b.lastDate?1:-1;
  });
  var receivable=0,payable=0;
  people.forEach(function(p){
    if(p.balance>0)receivable+=p.balance;else payable-=p.balance;
  });
  return {people:people,receivable:round2(receivable),payable:round2(payable),
    net:round2((+acc.opening||0)+receivable-payable)};
}
function loanBalanceLabel(balance,currency){
  if(balance>0)return "他欠我 "+fmtMoney(balance,currency);
  if(balance<0)return "我欠他 "+fmtMoney(-balance,currency);
  return "已結清";
}
/* 現金同步轉帳的標題（明細／行事曆顯示） */
function loanTxTitle(e){
  if(!e)return "信用";
  if(e.kind==="borrow")return "向"+e.person+"借入";
  if(e.kind==="lend")return "借給"+e.person;
  if(e.kind==="repay")return "還款給"+e.person;
  return e.person+"還款收回";
}
/* 依信用紀錄重建現金同步轉帳；沒選現金帳戶（只登記）就不產生轉帳。
   金額以信用帳戶幣別為準，現金帳戶不同幣別時用目前匯率換算。 */
/* 利息的收支分類：還款利息是支出（貸款利息，沒有就建在居住生活底下），
   收回利息是收入（利息）。本金部分永遠是轉帳，不進收支圖表。 */
function loanInterestCategory(kind){
  var isIncome=kind==="collect";
  var type=isIncome?"income":"expense";
  var names=isIncome?["利息"]:["貸款利息","利息支出"];
  var cat=state.categories.filter(function(c){
    return c.type===type&&names.indexOf(c.name)>=0&&c.parentId})[0]
    ||state.categories.filter(function(c){
      return c.type===type&&names.indexOf(c.name)>=0})[0];
  if(cat)return cat;
  var parentName=isIncome?"理財收入":"居住生活";
  var parent=state.categories.filter(function(c){
    return c.type===type&&c.name===parentName&&!c.parentId})[0];
  cat={id:uid("cat"),name:isIncome?"利息":"貸款利息",icon:"🏦",type:type,
    color:PALETTE[state.categories.length%PALETTE.length],archived:false,
    parentId:parent?parent.id:null,explicitParent:!parent};
  state.categories.push(cat);
  return cat;
}
function syncLoanTx(entry,acc){
  ["txId","interestTxId"].forEach(function(k){
    if(entry[k]){
      state.transactions=state.transactions.filter(function(t){return t.id!==entry[k]});
      entry[k]=null;
    }
  });
  var cash=entry.cashAccountId?accountById(entry.cashAccountId):null;
  if(!cash||cash.id===acc.id)return;
  var ledger=ledgerById(acc.ledgerId),base=ledger.baseCurrency;
  /* entry.amount 是本金（影響分人餘額）；分期繳款的現金總額是 paymentAmount，
     其中利息部分另外同步一筆支出／收入，本金部分同步轉帳。 */
  var amt=round2(+entry.amount||0);
  var interest=round2(+entry.interestPart||0);
  /* 實際收／付的現金金額優先（例如借出 ¥5,000 就從旅遊帳戶扣 ¥5,000、
     收回實際拿到 NT$1,100 就入帳 NT$1,100），沒有才用匯率估算 */
  var cashAmt=(entry.cashAmount!=null&&entry.cashCurrency===cash.currency)
    ?round2(+entry.cashAmount||0)
    :round2(convert(amt,acc.currency,cash.currency));
  /* 錢離開我：借出、還款（現金 → 信用）；錢回到我：借入入帳、收回（信用 → 現金） */
  var out=(entry.kind==="lend"||entry.kind==="repay");
  if(amt>0){
    var tx={
      id:uid("tx"),ledgerId:acc.ledgerId,type:"transfer",date:entry.date,
      amount:out?cashAmt:amt,currency:out?cash.currency:acc.currency,
      categoryId:null,
      accountId:out?cash.id:acc.id,toAccountId:out?acc.id:cash.id,
      toAmount:out?amt:cashAmt,
      accountAmount:out?cashAmt:amt,
      baseAmount:round2(convert(amt,acc.currency,base)),
      note:loanTxTitle(entry)+(entry.planId&&entry.installmentNo
        ?"・第 "+entry.installmentNo+" 期本金":"")+
        (function(){
          var o=loanOrig(entry,acc),parts=[];
          if(o.currency!==cash.currency)
            parts.push("原始 "+fmtMoney(o.amount,o.currency)+" "+o.currency);
          if(entry.cashAmount!=null&&entry.cashCurrency&&
             (entry.kind==="collect"||entry.kind==="repay"))
            parts.push((entry.kind==="collect"?"實際收到":"實際付出")+" "+
              fmtMoney(entry.cashAmount,entry.cashCurrency)+" "+entry.cashCurrency);
          var diff=loanFxDiff(entry,acc);
          if(diff!=null&&Math.abs(diff)>=0.5)
            parts.push("差額 "+(diff>0?"+":"−")+
              fmtMoney(Math.abs(diff),acc.currency)+" "+acc.currency);
          return parts.length?"・"+parts.join("・"):"";
        })()+(entry.note?"・"+entry.note:""),
      tags:["信用"],loanEntryId:entry.id,
      createdAt:entry.createdAt||Date.now(),updatedAt:Date.now()
    };
    state.transactions.push(tx);
    entry.txId=tx.id;
  }
  if(interest>0&&(entry.kind==="repay"||entry.kind==="collect")){
    var cat=loanInterestCategory(entry.kind);
    var intCashAmt=round2(convert(interest,acc.currency,cash.currency));
    var itx={
      id:uid("tx"),ledgerId:acc.ledgerId,
      type:entry.kind==="repay"?"expense":"income",date:entry.date,
      amount:intCashAmt,currency:cash.currency,categoryId:cat.id,
      accountId:cash.id,toAccountId:null,toAmount:null,
      accountAmount:intCashAmt,
      baseAmount:round2(convert(interest,acc.currency,base)),
      note:entry.person+"利息"+(entry.installmentNo
        ?"・第 "+entry.installmentNo+" 期":"")+(entry.note?"・"+entry.note:""),
      tags:["信用","利息"],loanEntryId:entry.id,
      createdAt:entry.createdAt||Date.now(),updatedAt:Date.now()
    };
    state.transactions.push(itx);
    entry.interestTxId=itx.id;
  }
}
/* ---------------- 分期／貸款還款計畫（房貸・信貸算法） ----------------
   計畫掛在信用帳戶底下、依對象分人（例如「銀行」房貸、「小華」借出分期）。
   direction：owe = 我欠他（房貸／信貸，我繳款），owed = 他欠我（借出分期，他還我）。
   建立計畫時同步一筆本金紀錄（owe→borrow 欠款登記、owed→lend 借出），
   所以分人餘額就是剩餘本金；每期繳款是一筆 repay／collect，
   amount 只算本金部分、interestPart 是利息，現金總額 paymentAmount。
   算法：annuity 本息平均攤還、equalPrincipal 本金平均攤還、
   interestOnly 只繳息到期還本、zero 無息分期。寬限期（gracePeriods）
   前幾期只繳息，之後再攤還剩餘期數。月利率 = 年利率 ÷ 12。 */
var LOAN_METHODS={
  annuity:"本息平均攤還",
  equalPrincipal:"本金平均攤還",
  interestOnly:"只繳息、到期還本",
  zero:"無息分期"
};
function loanPlansOf(accountId){
  return (state.loanPlans||[]).filter(function(p){return p.accountId===accountId});
}
function loanPlanById(id){
  return (state.loanPlans||[]).filter(function(p){return p.id===id})[0]||null;
}
function addMonthsToDate(dateStr,n){
  var d=parseDate(dateStr),day=d.getDate();
  d.setDate(1);d.setMonth(d.getMonth()+n);
  var dim=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  d.setDate(Math.min(day,dim));
  return fmtDate(d);
}
/* 產生還款計畫表：每期 {no,date,payment,interest,principal,balanceAfter} */
function loanSchedule(plan){
  var principal=round2(+plan.principal||0);
  var periods=Math.max(1,parseInt(plan.periods,10)||1);
  var method=LOAN_METHODS[plan.method]?plan.method:"annuity";
  var rate=method==="zero"?0:Math.max(0,+plan.annualRatePct||0)/100/12;
  var grace=method==="interestOnly"?0
    :Math.min(Math.max(0,parseInt(plan.gracePeriods,10)||0),periods-1);
  var amort=periods-grace;
  var annuityPay=0;
  if(method==="annuity"){
    annuityPay=rate>0
      ?round2(principal*rate/(1-Math.pow(1+rate,-amort)))
      :round2(principal/amort);
  }
  var rows=[],bal=principal;
  for(var i=1;i<=periods;i++){
    var interest=round2(bal*rate),prin=0;
    if(i<=grace)prin=0;
    else if(method==="interestOnly")prin=(i===periods)?bal:0;
    else if(i===periods)prin=bal;
    else if(method==="annuity")prin=round2(annuityPay-interest);
    else prin=round2(principal/amort); /* equalPrincipal / zero */
    if(prin>bal)prin=bal;
    if(prin<0)prin=0;
    bal=round2(bal-prin);
    rows.push({no:i,date:addMonthsToDate(plan.firstDueDate,i-1),
      payment:round2(prin+interest),interest:interest,
      principal:round2(prin),balanceAfter:bal});
  }
  return rows;
}
function loanPlanPayments(planId){
  return (state.loans||[]).filter(function(e){
    return e.planId===planId&&(e.kind==="repay"||e.kind==="collect")});
}
function loanPlanStatus(plan){
  var rows=loanSchedule(plan);
  var payments=loanPlanPayments(plan.id);
  var paidNos={},paidPrincipal=0,paidInterest=0;
  payments.forEach(function(e){
    if(e.installmentNo)paidNos[e.installmentNo]=e;
    paidPrincipal+=+e.amount||0;
    paidInterest+=+e.interestPart||0;
  });
  var next=rows.filter(function(r){return !paidNos[r.no]})[0]||null;
  var totalInterest=rows.reduce(function(s,r){return s+r.interest},0);
  return {rows:rows,paidNos:paidNos,paidCount:Object.keys(paidNos).length,
    paidPrincipal:round2(paidPrincipal),paidInterest:round2(paidInterest),
    remaining:round2(Math.max(0,(+plan.principal||0)-paidPrincipal)),
    next:next,totalInterest:round2(totalInterest),
    totalPayment:round2((+plan.principal||0)+totalInterest),
    done:!next};
}
/* 分期／貸款計畫自動補齊：advanceDays = 提前幾天自動記該期（0 = 到期當天，
   舊存檔沒有這個欄位就是 0）。開啟程式／儲存計畫／匯入後檢查，
   到期前 advanceDays 天內、還沒繳的期別自動建立 repay／collect 紀錄
   （日期記到期日、本金利息照計畫表拆、現金帳戶用計畫設定的），不用手按繳期。
   防重複：已繳期別（paidNos）跳過；手動刪掉自動產生的那期會記進
   plan.skipAutoNos，之後不會再自動補回來（想補就手按繳期）。 */
function loanPlanAdvanceDays(plan){
  var n=parseInt(plan&&plan.advanceDays,10);
  return (n>=0&&n<=31)?n:0;
}
function generateLoanPlanPayments(){
  var today=todayStr(),made=0;
  if(!Array.isArray(state.loans))state.loans=[];
  (state.loanPlans||[]).forEach(function(plan){
    var acc=accountById(plan.accountId);
    if(!acc)return;
    var st=loanPlanStatus(plan);
    var skip=plan.skipAutoNos||{};
    var adv=loanPlanAdvanceDays(plan);
    st.rows.forEach(function(row){
      if(st.paidNos[row.no]||skip[row.no])return;
      if(addDays(row.date,-adv)>today)return;
      var e={
        id:uid("loan"),createdAt:Date.now(),
        accountId:acc.id,ledgerId:acc.ledgerId,person:plan.person,
        kind:plan.direction==="owed"?"collect":"repay",
        amount:row.principal,paymentAmount:row.payment,
        interestPart:row.interest,
        origAmount:row.principal,origCurrency:acc.currency,
        cashAmount:null,cashCurrency:null,
        planId:plan.id,installmentNo:row.no,
        date:row.date,dueDate:null,
        cashAccountId:plan.cashAccountId||null,
        note:"",auto:true,updatedAt:Date.now()
      };
      state.loans.push(e);
      syncLoanTx(e,acc);
      made++;
    });
  });
  return made;
}
/* 投資帳戶餘額 = 股票市值 + 未投資現金（期初／手動轉入扣掉買進、加上賣出回收）；
   信用帳戶餘額 = 應收－應付淨額（期初淨額＋分人餘額）；
   其他帳戶沒有股票交易時就等於一般帳戶餘額，舊資料不受影響。 */
function accountBalance(acc){
  if(acc&&acc.type==="loan")return loanSummary(acc).net;
  var bal=accountTxBalance(acc);
  if(acc&&acc.type==="investment"&&(state.investments||[]).some(function(t){
    return t.accountId===acc.id})){
    var s=computeHoldings(acc);
    bal=round2(bal+s.marketValue-s.buyTotal+s.sellProceeds);
  }
  return bal;
}
/* ledgerId 有給就只算該帳本的帳戶（行事曆總資產、帳戶頁淨資產）；
   不給（null）算全部帳戶（小屋存錢里程碑不因切換帳本跳動）。 */
function totalAssets(baseCurrency,ledgerId){
  var sum=0;
  state.accounts.forEach(function(a){
    if(ledgerId&&a.ledgerId!==ledgerId)return;
    if(a.archived||a.includeInAssets===false)return;
    sum+=convert(accountBalance(a),a.currency,baseCurrency);
  });
  return round2(sum);
}


/* ---------------- 旅遊帳戶（外幣錢包＋刷卡待結算＋代墊＋退稅） ----------------
   旅遊帳戶（type:"travel"）是外幣錢包：換好的外幣用轉帳轉進來，
   現金收支直接扣外幣餘額（跟一般帳戶同一套餘額算法）。
   state.travel 放兩種「還沒結清」的紀錄：
   - card 刷卡待結算：刷卡當下只記外幣金額與選哪張信用卡，先掛待結算，
     不扣信用卡、不進圖表；幾天後知道實際台幣扣款再結算，結算時生成
     本金支出（自己的部分）＋海外手續費支出（台幣×1.5% 四捨五入），
     一起扣信用卡，圖表從結算後才計入。
   - refund 退稅待入帳：先登記外幣金額與預計退入帳戶／信用卡，
     實際退下來填金額入帳（退到信用卡就沖減該卡餘額）。
   代墊／借款（所有帳戶的支出都能勾，不只旅遊帳戶；可多筆，像拆帳
   一樣加列）：自己的部分算支出，每列代墊自動進信用帳戶該人的應收
   （lend 紀錄），不算支出；現金代墊的錢透過信用同步轉帳從付款帳戶
   扣掉，餘額對得上；刷卡代墊先只登記、結算時依實際台幣金額按比例
   分配到各列調整應收並從信用卡扣。朋友還錢在信用頁收回即可。 */
var OVERSEAS_FEE_RATE=0.015; /* 海外刷卡手續費 1.5% */
function travelEntries(){
  if(!Array.isArray(state.travel))state.travel=[];
  return state.travel;
}
function travelEntryById(id){
  return travelEntries().filter(function(e){return e.id===id})[0]||null;
}
function travelPendingCards(travelAccountId){
  return travelEntries().filter(function(e){
    return e.kind==="card"&&e.status==="pending"&&
      (!travelAccountId||e.travelAccountId===travelAccountId)});
}
function travelPendingRefunds(travelAccountId){
  return travelEntries().filter(function(e){
    return e.kind==="refund"&&e.status==="pending"&&
      (!travelAccountId||e.travelAccountId===travelAccountId)});
}
function creditAccountsOf(ledgerId){
  return sortedAccounts(state.accounts.filter(function(a){
    return a.ledgerId===ledgerId&&a.type==="credit"&&!a.archived}));
}
function travelAccountsOf(ledgerId){
  return sortedAccounts(state.accounts.filter(function(a){
    return a.ledgerId===ledgerId&&a.type==="travel"&&!a.archived}));
}
/* 代墊要進的信用帳戶：同帳本第一個（未封存優先）；還沒有就自動建一個，
   使用者不用為了代墊先去開帳戶。回傳 {acc,created}。 */
function findOrCreateLoanAccount(ledgerId){
  var list=state.accounts.filter(function(a){
    return a.ledgerId===ledgerId&&a.type==="loan"});
  var acc=list.filter(function(a){return !a.archived})[0]||list[0];
  if(acc)return {acc:acc,created:false};
  var ledger=ledgerById(ledgerId);
  acc={id:uid("acc"),ledgerId:ledgerId,name:"信用",type:"loan",
    currency:ledger.baseCurrency,opening:0,icon:ACCOUNT_TYPE_ICONS.loan,
    color:"#e8930c",archived:false,includeInAssets:true};
  state.accounts.push(acc);
  return {acc:acc,created:true};
}
/* 已有代墊對象名字（記帳時代墊對象的自動完成清單） */
function advancePersonNames(ledgerId){
  var seen={},out=[];
  (state.loans||[]).forEach(function(e){
    if(e.ledgerId!==ledgerId||!e.person||seen[e.person])return;
    seen[e.person]=true;out.push(e.person);
  });
  return out;
}
/* 建立／更新／刪除代墊的信用應收紀錄。
   opts: {existingId,ledgerId,person,advanceForeign,currency,date,note,
          cashAccountId（現金代墊＝付款帳戶；刷卡待結算＝null 只登記；
          結算後＝信用卡）,travelAccountId,sourceTxId,travelEntryId,
          amountOverride（結算時實際台幣代墊金額，信用幣別）}
   金額以信用帳戶幣別登記：現金代墊用目前匯率換算，現金同步轉帳會把
   外幣從付款帳戶扣掉；刷卡結算時用 amountOverride 對齊實際扣款。
   代墊金額歸零或沒填對象時，舊紀錄一併刪掉。回傳信用紀錄或 null。 */
function syncAdvanceLoan(opts){
  var person=String(opts.person||"").trim();
  var adv=round2(+opts.advanceForeign||0);
  var existing=opts.existingId?loanEntryById(opts.existingId):null;
  if(!person||!(adv>0)){
    if(existing)deleteAdvanceLoan(existing.id);
    return null;
  }
  var found=findOrCreateLoanAccount(opts.ledgerId);
  var loanAcc=found.acc;
  if(existing&&existing.accountId!==loanAcc.id){
    deleteAdvanceLoan(existing.id);existing=null;
  }
  if(!Array.isArray(state.loans))state.loans=[];
  var e=existing;
  if(!e){e={id:uid("loan"),createdAt:Date.now()};state.loans.push(e)}
  var amt=opts.amountOverride!=null?round2(+opts.amountOverride||0)
    :round2(convert(adv,opts.currency,loanAcc.currency));
  /* 原始幣別 = 代墊當下的外幣；實際現金：現金代墊從付款帳戶扣的
     就是外幣本身，刷卡結算後是信用卡實際扣的台幣 */
  var cashAcc=opts.cashAccountId?accountById(opts.cashAccountId):null;
  var cashAmt=null,cashCur=null;
  if(cashAcc){
    cashCur=cashAcc.currency;
    cashAmt=cashCur===opts.currency?adv
      :round2(convert(amt,loanAcc.currency,cashCur));
  }
  Object.assign(e,{
    accountId:loanAcc.id,ledgerId:opts.ledgerId,person:person,kind:"lend",
    amount:amt,paymentAmount:null,interestPart:null,
    origAmount:adv,origCurrency:opts.currency,
    cashAmount:cashAmt,cashCurrency:cashCur,
    planId:null,installmentNo:null,
    date:opts.date||todayStr(),dueDate:null,
    cashAccountId:opts.cashAccountId||null,
    note:"代墊"+(opts.note?"・"+opts.note:""),
    travelAccountId:opts.travelAccountId||null,
    advanceForeign:adv,advanceCurrency:opts.currency,
    advanceSourceTxId:opts.sourceTxId||null,
    advanceTravelEntryId:opts.travelEntryId||null,
    updatedAt:Date.now()
  });
  syncLoanTx(e,loanAcc);
  return e;
}
/* 多筆代墊一次同步：opts.rows 每列 {id,person,amount,loanEntryId,
   amountOverride（刷卡結算時該列實際扣款換算成信用幣別的金額）,
   settledAmount（該列實際扣款金額，刷卡幣別）}，各自進信用帳戶
   對應人的應收；opts.previousLoanIds 是編輯前已有的應收 id，
   這次沒出現的（刪掉的列、關掉代墊）一併刪除，不留孤兒應收。
   回傳整理好的列（loanEntryId 已更新），呼叫端存回交易／旅遊紀錄。 */
function syncAdvanceLoans(opts){
  var inputRows=(opts.rows||[]).map(function(r){
    return Object.assign({},r,{id:(r&&r.id)||uid("advance")})});
  var rows=cleanAdvanceRows(inputRows,opts.currency);
  var keepIds={};
  var out=rows.map(function(r){
    var src=inputRows.filter(function(x){return x.id===r.id})[0]||r;
    var loan=syncAdvanceLoan({
      existingId:r.loanEntryId,ledgerId:opts.ledgerId,
      person:r.person,advanceForeign:r.amount,currency:opts.currency,
      date:opts.date,note:opts.note,
      cashAccountId:opts.cashAccountId||null,
      travelAccountId:opts.travelAccountId||null,
      sourceTxId:opts.sourceTxId||null,
      travelEntryId:opts.travelEntryId||null,
      amountOverride:src.amountOverride!=null?src.amountOverride:null});
    if(loan)keepIds[loan.id]=true;
    return {id:r.id,person:r.person,amount:r.amount,
      currency:opts.currency,loanEntryId:loan?loan.id:null,
      settledAmount:(src.settledAmount!=null&&isFinite(+src.settledAmount))
        ?round2(+src.settledAmount):null};
  });
  (opts.previousLoanIds||[]).forEach(function(id){
    if(id&&!keepIds[id])deleteAdvanceLoan(id);
  });
  return out;
}
/* 把代墊列同步回摘要欄位（舊單筆欄位），呼叫端不用各自拼 */
function advanceSummaryFields(rows,currency,total){
  rows=rows||[];
  return {
    person:rows.length===1?rows[0].person
      :rows.map(function(r){return r.person}).join("、"),
    amount:advanceRowsTotal(rows),currency:currency,total:round2(total||0),
    firstLoanId:rows.length?(rows[0].loanEntryId||null):null
  };
}
function deleteAdvanceLoan(id){
  var e=loanEntryById(id);
  if(!e)return;
  state.transactions=state.transactions.filter(function(t){
    return t.id!==e.txId&&t.id!==e.interestTxId});
  state.loans=(state.loans||[]).filter(function(x){return x.id!==id});
}
/* 海外手續費分類：找現成的「海外手續費／手續費」，沒有就在「其他」底下建一個 */
function overseasFeeCategory(){
  var cat=state.categories.filter(function(c){
    return c.type==="expense"&&(c.name==="海外手續費"||c.name==="手續費")&&c.parentId})[0]
    ||state.categories.filter(function(c){
      return c.type==="expense"&&(c.name==="海外手續費"||c.name==="手續費")})[0];
  if(cat)return cat;
  var parent=state.categories.filter(function(c){
    return c.type==="expense"&&c.name==="其他"&&!c.parentId})[0];
  cat={id:uid("cat"),name:"海外手續費",icon:"💳",type:"expense",
    color:PALETTE[state.categories.length%PALETTE.length],archived:false,
    parentId:parent?parent.id:null,explicitParent:!parent};
  state.categories.push(cat);
  return cat;
}
/* 退稅入帳分類：預設「退款」（其他收入底下），沒有就建 */
function refundIncomeCategory(){
  var cat=state.categories.filter(function(c){
    return c.type==="income"&&c.name==="退款"&&c.parentId})[0]
    ||state.categories.filter(function(c){
      return c.type==="income"&&c.name==="退款"})[0];
  if(cat)return cat;
  var parent=state.categories.filter(function(c){
    return c.type==="income"&&c.name==="其他收入"&&!c.parentId})[0];
  cat={id:uid("cat"),name:"退款",icon:"↩️",type:"income",
    color:PALETTE[state.categories.length%PALETTE.length],archived:false,
    parentId:parent?parent.id:null,explicitParent:!parent};
  state.categories.push(cat);
  return cat;
}
/* 刷卡結算：填實際扣款金額（信用卡幣別，通常台幣）後生成
   自己部分的本金支出＋海外手續費支出，一起扣信用卡；
   代墊部分依外幣比例拆出台幣金額，調整信用應收並從信用卡扣。
   交易日期用刷卡當天（這筆消費屬於那天），備註標結算日。 */
function settleTravelCard(entry,opts){
  var card=accountById(entry.cardAccountId);
  if(!card)return null;
  var ledger=ledgerById(entry.ledgerId),base=ledger.baseCurrency;
  var twd=round2(+opts.twdAmount||0);
  var fee=opts.feeAmount!=null?round2(+opts.feeAmount||0)
    :Math.round(twd*OVERSEAS_FEE_RATE);
  var foreign=round2(+entry.foreignAmount||0);
  var advRows=travelAdvances(entry);
  var advForeign=Math.min(advanceRowsTotal(advRows),foreign);
  var ownForeign=round2(foreign-advForeign);
  var ownTwd=foreign>0?Math.round(twd*ownForeign/foreign):twd;
  if(ownForeign<=0)ownTwd=0;
  if(advForeign<=0)ownTwd=twd;
  var advTwd=round2(twd-ownTwd);
  var settledDate=opts.settledDate||todayStr();
  var catId=opts.categoryId||entry.categoryId;
  var feeCatId=opts.feeCategoryId||overseasFeeCategory().id;
  /* 先清掉舊的結算交易（重新結算時不會重複） */
  [entry.txId,entry.feeTxId].forEach(function(id){
    if(id)state.transactions=state.transactions.filter(function(t){return t.id!==id});
  });
  entry.txId=null;entry.feeTxId=null;
  var foreignNote=fmtMoney(foreign,entry.currency)+" 刷卡"+
    (advForeign>0?"（自己 "+fmtMoney(ownForeign,entry.currency)+
      "＋代墊 "+advanceRowsDetailLabel(advRows,entry.currency)+"）":"")+
    "・"+settledDate+" 結算";
  if(ownTwd>0||ownForeign>0){
    var tx={
      id:uid("tx"),ledgerId:entry.ledgerId,type:"expense",date:entry.date,
      amount:ownTwd,currency:card.currency,categoryId:catId,
      accountId:card.id,toAccountId:null,toAmount:null,
      accountAmount:ownTwd,
      baseAmount:round2(convert(ownTwd,card.currency,base)),
      note:(entry.note?entry.note+"・":"")+foreignNote,
      tags:(entry.tags||[]).slice(),
      travelEntryId:entry.id,travelKind:"card",
      createdAt:Date.now(),updatedAt:Date.now()
    };
    state.transactions.push(tx);
    entry.txId=tx.id;
  }
  if(fee>0){
    var ftx={
      id:uid("tx"),ledgerId:entry.ledgerId,type:"expense",date:entry.date,
      amount:fee,currency:card.currency,categoryId:feeCatId,
      accountId:card.id,toAccountId:null,toAmount:null,
      accountAmount:fee,
      baseAmount:round2(convert(fee,card.currency,base)),
      note:"海外刷卡手續費 1.5%・"+(entry.note?entry.note+"・":"")+
        fmtMoney(foreign,entry.currency)+"・"+settledDate+" 結算",
      tags:(entry.tags||[]).slice(),
      travelEntryId:entry.id,travelKind:"fee",
      createdAt:Date.now(),updatedAt:Date.now()
    };
    state.transactions.push(ftx);
    entry.feeTxId=ftx.id;
  }
  /* 代墊各列應收改成實際扣款金額：依各列外幣比例分配代墊台幣總額，
     尾差併入最後一列，各列加總剛好等於 advTwd；並從信用卡扣款 */
  var loanCurrency=(findOrCreateLoanAccount(entry.ledgerId).acc).currency;
  var allocated=0;
  var settleRows=advRows.map(function(r,i){
    var share=i===advRows.length-1?round2(advTwd-allocated)
      :round2(advForeign>0?advTwd*r.amount/advForeign:0);
    allocated=round2(allocated+share);
    return Object.assign({},r,{settledAmount:share,
      amountOverride:round2(convert(share,card.currency,loanCurrency))});
  });
  entry.advances=syncAdvanceLoans({
    rows:settleRows,
    previousLoanIds:advRows.map(function(r){return r.loanEntryId}),
    ledgerId:entry.ledgerId,currency:entry.currency,
    date:entry.date,note:entry.note,
    cashAccountId:card.id,travelAccountId:entry.travelAccountId,
    travelEntryId:entry.id});
  var advSum=advanceSummaryFields(entry.advances,entry.currency,foreign);
  entry.advanceForeign=advSum.amount;
  entry.advancePerson=advSum.person;
  entry.loanEntryId=advSum.firstLoanId;
  entry.status="settled";
  entry.settledDate=settledDate;
  entry.twdAmount=twd;
  entry.feeAmount=fee;
  entry.feeCategoryId=feeCatId;
  entry.categoryId=catId;
  entry.ownTwd=ownTwd;
  entry.advanceTwd=advTwd;
  entry.updatedAt=Date.now();
  return entry;
}
/* 取消結算：刪掉結算生成的交易，代墊應收回到只登記（估算金額、不扣卡） */
function unsettleTravelCard(entry){
  [entry.txId,entry.feeTxId].forEach(function(id){
    if(id)state.transactions=state.transactions.filter(function(t){return t.id!==id});
  });
  entry.txId=null;entry.feeTxId=null;
  var advRows=travelAdvances(entry).map(function(r){
    return Object.assign({},r,{settledAmount:null})});
  entry.advances=syncAdvanceLoans({
    rows:advRows,
    previousLoanIds:advRows.map(function(r){return r.loanEntryId}),
    ledgerId:entry.ledgerId,currency:entry.currency,
    date:entry.date,note:entry.note,
    cashAccountId:null,travelAccountId:entry.travelAccountId,
    travelEntryId:entry.id});
  var advSum=advanceSummaryFields(entry.advances,entry.currency,
    entry.foreignAmount);
  entry.advanceForeign=advSum.amount;
  entry.advancePerson=advSum.person;
  entry.loanEntryId=advSum.firstLoanId;
  entry.status="pending";
  entry.settledDate=null;entry.twdAmount=null;entry.feeAmount=null;
  entry.ownTwd=null;entry.advanceTwd=null;
  entry.updatedAt=Date.now();
  return entry;
}
/* 退稅入帳：生成一筆收入到退入帳戶（退到信用卡就沖減該卡餘額） */
function receiveTravelRefund(entry,opts){
  var acc=accountById(opts.accountId);
  if(!acc)return null;
  var ledger=ledgerById(entry.ledgerId),base=ledger.baseCurrency;
  var amt=round2(+opts.amount||0);
  var cur=opts.currency||acc.currency;
  if(entry.txId)
    state.transactions=state.transactions.filter(function(t){return t.id!==entry.txId});
  var tx={
    id:uid("tx"),ledgerId:entry.ledgerId,type:"income",
    date:opts.date||todayStr(),
    amount:amt,currency:cur,
    categoryId:opts.categoryId||refundIncomeCategory().id,
    accountId:acc.id,toAccountId:null,toAmount:null,
    accountAmount:round2(convert(amt,cur,acc.currency)),
    baseAmount:round2(convert(amt,cur,base)),
    note:"退稅入帳"+(entry.note?"・"+entry.note:"")+
      "（登記 "+fmtMoney(entry.foreignAmount,entry.currency)+"）",
    tags:(entry.tags||[]).slice(),
    travelRefundId:entry.id,travelKind:"refund",
    createdAt:Date.now(),updatedAt:Date.now()
  };
  state.transactions.push(tx);
  entry.txId=tx.id;
  entry.status="received";
  entry.receivedDate=tx.date;
  entry.receivedAmount=amt;
  entry.receivedCurrency=cur;
  entry.receivedAccountId=acc.id;
  entry.updatedAt=Date.now();
  return entry;
}
function unreceiveTravelRefund(entry){
  if(entry.txId)
    state.transactions=state.transactions.filter(function(t){return t.id!==entry.txId});
  entry.txId=null;entry.status="pending";
  entry.receivedDate=null;entry.receivedAmount=null;
  entry.receivedCurrency=null;entry.receivedAccountId=null;
  entry.updatedAt=Date.now();
  return entry;
}
/* 刪除旅遊紀錄：結算／入帳生成的交易、代墊應收一起刪；
   關聯到這筆的退稅登記保留、只解除關聯 */
function deleteTravelEntry(entry){
  if(entry.kind==="card"){
    [entry.txId,entry.feeTxId].forEach(function(id){
      if(id)state.transactions=state.transactions.filter(function(t){return t.id!==id});
    });
    travelAdvances(entry).forEach(function(r){
      if(r.loanEntryId)deleteAdvanceLoan(r.loanEntryId)});
    if(entry.loanEntryId)deleteAdvanceLoan(entry.loanEntryId);
  }else if(entry.txId){
    state.transactions=state.transactions.filter(function(t){return t.id!==entry.txId});
  }
  travelEntries().forEach(function(e){
    if(e.relatedTravelId===entry.id)e.relatedTravelId=null;
  });
  state.travel=travelEntries().filter(function(e){return e.id!==entry.id});
}
/* 手動刪除一般交易前，清理它連著的代墊應收／退稅登記，
   不要留下對不起來的應收或已入帳退稅 */
function cleanupTxTravelLinks(tx){
  if(!tx)return;
  txAdvances(tx).forEach(function(r){
    if(r.loanEntryId)deleteAdvanceLoan(r.loanEntryId)});
  if(tx.advanceLoanEntryId)deleteAdvanceLoan(tx.advanceLoanEntryId);
  if(tx.travelRefundId){
    var rf=travelEntryById(tx.travelRefundId);
    if(rf&&rf.txId===tx.id){
      rf.txId=null;rf.status="pending";
      rf.receivedDate=null;rf.receivedAmount=null;
      rf.receivedCurrency=null;rf.receivedAccountId=null;
    }
  }
  travelEntries().forEach(function(e){
    if(e.relatedTxId===tx.id)e.relatedTxId=null;
  });
}
/* 這個旅遊帳戶代墊出去、還沒收回的人（依信用帳戶分人餘額） */
function travelAdvanceOutstanding(acc){
  var persons={},out=[];
  (state.loans||[]).forEach(function(e){
    if(e.travelAccountId===acc.id&&e.person)persons[e.person]=e.accountId;
  });
  Object.keys(persons).forEach(function(person){
    var loanAcc=accountById(persons[person]);
    if(!loanAcc)return;
    var bal=loanPersonBalance(loanAcc.id,person);
    var curs=loanPersonCurrencies(loanAcc.id,person,loanAcc)
      .filter(function(x){return x.balance>0});
    if(bal>0||curs.length)out.push({person:person,balance:bal,
      currency:loanAcc.currency,loanAccountId:loanAcc.id,currencies:curs});
  });
  out.sort(function(a,b){return b.balance-a.balance});
  return out;
}
function travelSummary(acc){
  var cards=travelPendingCards(acc.id);
  var refunds=travelPendingRefunds(acc.id);
  return {
    balance:accountBalance(acc),
    pendingCards:cards,
    pendingCardForeign:round2(cards.reduce(function(s,e){
      return s+(+e.foreignAmount||0)},0)),
    pendingRefunds:refunds,
    pendingRefundForeign:round2(refunds.reduce(function(s,e){
      return s+(+e.foreignAmount||0)},0)),
    advances:travelAdvanceOutstanding(acc)
  };
}

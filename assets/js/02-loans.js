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
   避免重複計算。信用帳戶不出現在一般記帳的帳戶選單裡，只能從信用頁操作。 */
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
function loanPersonBalance(accountId,person){
  var bal=0;
  loanEntries(accountId).forEach(function(e){
    if(e.person===person)bal+=loanEffect(e);
  });
  return round2(bal);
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
  people.forEach(function(p){if(!p.balance)p.overdue=false});
  people.sort(function(a,b){
    var az=a.balance===0?1:0,bz=b.balance===0?1:0;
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
  var cashAmt=round2(convert(amt,acc.currency,cash.currency));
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
        ?"・第 "+entry.installmentNo+" 期本金":"")+(entry.note?"・"+entry.note:""),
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


"use strict";
/* ============================================================
   assets/js/07-views.js（7/11）— 各頁面畫面：行事曆、明細、圖表、帳戶、信用頁、投資頁、預算、週期、管理、設定、同步頁。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- 待處理收件匣 ----------------
   待結算刷卡、待退稅、代墊／應收未收回、7 天內到期的週期收支與
   分期，集中在一個入口（行事曆上方一列＋下方「記帳」數字徽章），
   不用各頁翻找有沒有漏結的。只看目前帳本，點進去就能處理，
   返回會回到待處理（導覽堆疊）。 */
function pendingInbox(){
  var ledger=activeLedger(),today=todayStr(),soon=addDays(today,7);
  var cards=travelEntries().filter(function(e){
    return e.kind==="card"&&e.status==="pending"&&e.ledgerId===ledger.id})
    .sort(function(a,b){return a.date<b.date?-1:1});
  var refunds=travelEntries().filter(function(e){
    return e.kind==="refund"&&e.status==="pending"&&e.ledgerId===ledger.id})
    .sort(function(a,b){return a.date<b.date?-1:1});
  var advances=[];
  ledgerAccounts(ledger.id).filter(function(a){return a.type==="loan"})
    .forEach(function(acc){
      loanSummary(acc).people.forEach(function(p){
        var owed=(p.currencies||[]).filter(function(x){return x.balance>0});
        if(p.balance>0||owed.length)
          advances.push({acc:acc,person:p.person,balance:p.balance,
            currencies:owed,overdue:p.overdue,lastDate:p.lastDate});
      });
    });
  advances.sort(function(a,b){return b.balance-a.balance});
  var dueRecurring=(state.recurring||[]).filter(function(r){
    if(!r.active||r.ledgerId!==ledger.id||!r.nextDate)return false;
    if(r.byPeriods&&(+r.donePeriods||0)>=(+r.totalPeriods||0))return false;
    if(!r.byPeriods&&r.endDate&&r.nextDate>r.endDate)return false;
    return adjustHolidayDate(r.nextDate,r.holidayAdjust)<=soon;
  }).map(function(r){
    return {rec:r,dueDate:adjustHolidayDate(r.nextDate,r.holidayAdjust)};
  }).sort(function(a,b){return a.dueDate<b.dueDate?-1:1});
  var duePlans=[];
  ledgerAccounts(ledger.id).filter(function(a){return a.type==="loan"})
    .forEach(function(acc){
      loanPlansOf(acc.id).forEach(function(plan){
        var st=loanPlanStatus(plan);
        if(st.next&&st.next.date<=soon)
          duePlans.push({acc:acc,plan:plan,next:st.next});
      });
    });
  duePlans.sort(function(a,b){return a.next.date<b.next.date?-1:1});
  return {ledger:ledger,cards:cards,refunds:refunds,advances:advances,
    dueRecurring:dueRecurring,duePlans:duePlans,
    total:cards.length+refunds.length+advances.length+
      dueRecurring.length+duePlans.length};
}
function inboxEntryHtml(inbox){
  var parts=[];
  if(inbox.cards.length)parts.push("待結算 "+inbox.cards.length);
  if(inbox.refunds.length)parts.push("待退稅 "+inbox.refunds.length);
  if(inbox.advances.length)parts.push("未收回 "+inbox.advances.length+" 人");
  var due=inbox.dueRecurring.length+inbox.duePlans.length;
  if(due)parts.push("7 天內到期 "+due);
  return '<button class="inbox-entry" data-action="goto-inbox" '+
    'aria-label="待處理'+(inbox.total?"，共 "+inbox.total+" 件":"，目前沒有")+'，點按查看">'+
    '<span class="ic">'+icon("inbox")+"</span>"+
    '<span class="grow"><b>待處理</b>'+
    '<span class="small muted" style="display:block">'+
    (parts.length?esc(parts.join(" · ")):"都處理完了")+"</span></span>"+
    (inbox.total?'<span class="countbadge static">'+inbox.total+"</span>":"")+
    '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+
    icon("chevronRight")+"</span></button>";
}
function viewInbox(){
  var inbox=pendingInbox(),ledger=inbox.ledger;
  var sections="";
  if(inbox.cards.length)
    sections+='<section class="card"><h2>'+icon("card")+" 待結算刷卡（"+
      inbox.cards.length+"）</h2>"+
      inbox.cards.map(travelCardRow).join("")+"</section>";
  if(inbox.refunds.length)
    sections+='<section class="card"><h2>'+icon("undo")+" 待退稅（"+
      inbox.refunds.length+"）</h2>"+
      inbox.refunds.map(travelRefundRow).join("")+"</section>";
  if(inbox.advances.length)
    sections+='<section class="card"><h2>'+icon("receipt")+
      " 代墊／應收未收回（"+inbox.advances.length+" 人）</h2>"+
      inbox.advances.map(function(a){
        return '<button class="listrow" data-action="inbox-advance-person" '+
          'data-id="'+esc(a.acc.id)+'" data-v="'+esc(a.person)+
          '" aria-label="查看 '+esc(a.person)+' 的信用紀錄，可收回借款">'+
          '<span class="person-ic owed" aria-hidden="true">'+
            esc(a.person.slice(0,1))+"</span>"+
          '<span class="grow"><b>'+esc(a.person)+"</b>"+
          '<span class="small muted" style="display:block">'+
            esc(a.acc.name)+(a.lastDate?" · 最近 "+esc(a.lastDate):"")+
            (a.overdue?" · 有到期未結清":"")+"</span></span>"+
          '<span style="text-align:right">'+
          (a.currencies.length
            ?a.currencies.map(function(x){
                return '<b class="num pos" style="display:block">'+
                  esc(fmtMoney(x.balance,x.currency))+" "+esc(x.currency)+
                  "</b>"}).join("")
            :'<b class="num pos">'+esc(fmtMoney(a.balance,a.acc.currency))+
              "</b>")+
          "</span>"+
          '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+
          icon("chevronRight")+"</span></button>";
      }).join("")+"</section>";
  var dueRows=inbox.dueRecurring.map(function(d){
    var r=d.rec,cat=categoryById(r.categoryId),acc=accountById(r.accountId);
    var title=r.type==="transfer"?"轉帳":(cat?categoryPathLabel(cat):"週期收支");
    return '<button class="listrow" data-action="inbox-recurring" data-id="'+
      esc(r.id)+'" aria-label="查看週期收支「'+esc(title)+'」">'+
      '<span class="ic" style="background:var(--teal-soft)">'+icon("repeat")+"</span>"+
      '<span class="grow"><b>'+esc(title)+"</b>"+
      '<span class="small muted" style="display:block">'+
        (d.dueDate<todayStr()?"已到期 ":d.dueDate===todayStr()?"今天到期 ":"")+
        esc(d.dueDate)+(acc?" · "+esc(acc.name):"")+
        (r.note?" · "+esc(r.note):"")+"</span></span>"+
      '<b class="num '+(r.type==="expense"?"neg":r.type==="income"?"pos":"")+'">'+
        (r.type==="expense"?"-":r.type==="income"?"+":"")+
        esc(fmtMoney(r.amount,r.currency))+"</b>"+
      '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+
      icon("chevronRight")+"</span></button>";
  }).join("")+inbox.duePlans.map(function(d){
    var owe=d.plan.direction!=="owed";
    return '<button class="listrow" data-action="inbox-plan" data-id="'+
      esc(d.acc.id)+'" data-v="'+esc(d.plan.id)+
      '" aria-label="查看還款計畫「'+esc(d.plan.name||"分期")+'」">'+
      '<span class="ic" style="background:var(--amber-soft)">'+icon("home")+"</span>"+
      '<span class="grow"><b>'+esc(d.plan.name||"分期計畫")+" · "+
        esc(d.plan.person)+"</b>"+
      '<span class="small muted" style="display:block">第 '+d.next.no+" 期 · "+
        (d.next.date<todayStr()?"已到期 ":d.next.date===todayStr()?"今天到期 ":"")+
        esc(d.next.date)+"</span></span>"+
      '<b class="num '+(owe?"neg":"pos")+'">'+
        esc(fmtMoney(d.next.payment,d.acc.currency))+"</b>"+
      '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+
      icon("chevronRight")+"</span></button>";
  }).join("");
  if(dueRows)
    sections+='<section class="card"><h2>'+icon("clock")+
      " 7 天內到期（"+(inbox.dueRecurring.length+inbox.duePlans.length)+
      "）</h2>"+dueRows+"</section>";
  return '<h1 class="viewtitle">'+
    '<button class="btn ghost sm" data-action="inbox-back" style="margin-left:0" '+
      'aria-label="回到行事曆">'+icon("chevronLeft")+" 行事曆</button>"+
    icon("inbox")+" 待處理"+
    (inbox.total?'<span class="countbadge static">'+inbox.total+"</span>":"")+
    "</h1>"+
    (sections||'<section class="card"><div class="empty"><span class="big">'+
      icon("checkCircle")+"</span>都處理完了，沒有待結算、待退稅、"+
      "未收回或快到期的項目</div></section>");
}

/* ---------------- calendar view ---------------- */
function viewCalendar(){
  var ledger=activeLedger(),base=ledger.baseCurrency;
  /* 行事曆固定自然月 1–31，不跟月開始日變；上方結餘／收入／支出
     跟著顯示的自然月，預算條仍依統計期別（月開始日）計算 */
  var ym=ui.month,tot=naturalMonthTotals(ledger.id,ym);
  var assets=totalAssets(base,ledger.id);
  var p=ym.split("-"),year=+p[0],mon=+p[1];
  var range=naturalMonthRange(ym),weekStart=dateSettings().weekStartDay;
  var lead=(parseDate(range.start).getDay()-weekStart+7)%7;
  var periodDays=range.days;
  /* 每日收支類型（綠點收入、紅點支出、灰點轉帳；0 元也算一筆紀錄） */
  var flags={};
  ledgerTx(ledger.id).forEach(function(t){
    var f=flags[t.date]||(flags[t.date]={});
    f[t.type]=true;
  });
  var cells="";
  for(var k=0;k<7;k++){
    var dow=(weekStart+k)%7;
    cells+='<div class="dow'+(dow===0?" sun":dow===6?" sat":"")+'">'+"日一二三四五六"[dow]+"</div>";
  }
  var totalCells=Math.ceil((lead+periodDays)/7)*7;
  var firstCell=addDays(range.start,-lead);
  for(var i=0;i<totalCells;i++){
    var dateStr=addDays(firstCell,i);
    var dayNum=+dateStr.slice(8);
    var other=dateStr<range.start||dateStr>range.end;
    var f=flags[dateStr]||{};
    var dots=(f.income?'<i class="d-inc"></i>':"")+(f.expense?'<i class="d-exp"></i>':"")+(f.transfer?'<i class="d-tr"></i>':"");
    var label=dateStr+(f.income?"，有收入":"")+(f.expense?"，有支出":"")+(f.transfer?"，有轉帳":"");
    cells+='<button class="day'+(other?" other":"")+(dateStr===todayStr()?" today":"")+(dateStr===ui.selectedDate?" sel":"")+
      '" data-action="pick-day" data-date="'+dateStr+'" aria-label="'+label+'" aria-pressed="'+(dateStr===ui.selectedDate)+'">'+
      '<span class="dn num">'+dayNum+"</span>"+
      '<span class="dots" aria-hidden="true">'+dots+"</span></button>";
  }
  var selTx=sortedTx(ledgerTx(ledger.id).filter(function(t){return t.date===ui.selectedDate}));
  var selTot={income:0,expense:0};
  selTx.forEach(function(t){
    if(t.type==="income")selTot.income+=txBaseTotal(t);
    else if(t.type==="expense")selTot.expense+=txBaseTotal(t);
  });
  selTot.income=round2(selTot.income);selTot.expense=round2(selTot.expense);
  var budget=state.budgets.filter(function(b){return b.ledgerId===ledger.id&&!b.categoryId})[0];
  var budgetHtml="";
  if(budget&&budget.amount>0){
    /* 預算看統計期別：取顯示月份中旬所在的那一期 */
    var budgetPk=periodKeyOfDate(ym+"-15");
    var budgetSpent=monthTotals(ledger.id,budgetPk).expense;
    var pct=Math.min(100,budgetSpent/budget.amount*100);
    budgetHtml='<div class="budget-strip"><div class="row"><span class="small" style="font-weight:900">'+icon("target")+
      (isCalendarMonthPeriod()?" 本月預算":" 本期預算 "+esc(periodRangeLabel(budgetPk)))+'</span>'+
      '<span class="small num" style="margin-left:auto"><b>'+esc(fmtMoney(budgetSpent,base))+"</b> / "+esc(fmtMoney(budget.amount,base))+
      "（"+(budgetSpent>budget.amount?"超支 "+esc(fmtMoney(budgetSpent-budget.amount,base))
        :"還剩 "+esc(fmtMoney(budget.amount-budgetSpent,base)))+"）</span></div>"+
      '<div class="progress'+(budgetSpent>budget.amount?" over":pct>=80?" warn":"")+'"><i style="width:'+pct+'%"></i></div></div>';
  }
  var slideCls=ui.calSlideDir>0?" cal-slide-next":ui.calSlideDir<0?" cal-slide-prev":"";
  ui.calSlideDir=0;
  return '<div class="cal-page">'+
  inboxEntryHtml(pendingInbox())+
  '<div class="summary cal-summary">'+
    '<div class="sumcard hero"><div class="lab">'+icon("fish")+' '+mon+' 月結餘（'+esc(base)+'）</div><div class="val num">'+esc(fmtMoney(tot.balance,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">收入</div><div class="val num pos">+'+esc(fmtNum(tot.income,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">支出</div><div class="val num neg">-'+esc(fmtNum(tot.expense,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">總資產</div><div class="val num">'+esc(fmtMoney(assets,base))+"</div></div>"+
  "</div>"+
  '<section class="card cal-card" aria-label="行事曆，左右滑動切換上下個月">'+
    '<div class="monthbar"><button class="iconbtn" data-action="month-move" data-n="-1" aria-label="上個月">'+icon("chevronLeft")+'</button>'+
    '<div class="mtitle num">'+year+" 年 "+mon+" 月</div>"+
    '<button class="chip" data-action="month-today">今天</button>'+
    '<button class="iconbtn" data-action="month-move" data-n="1" aria-label="下個月">'+icon("chevronRight")+'</button></div>'+
    '<div class="cal'+slideCls+'">'+cells+"</div>"+
    '<div class="cal-legend" aria-hidden="true"><span><i style="background:#2ea87c"></i>收入</span>'+
    '<span><i style="background:#ef6a8a"></i>支出</span><span><i style="background:#9aa3ad"></i>轉帳</span></div>'+
    budgetHtml+
  "</section>"+
  '<section class="card day-card" aria-label="當日明細">'+
    '<div class="row"><h2 class="grow">'+esc(ui.selectedDate)+"（週"+weekdayName(ui.selectedDate)+"）</h2>"+
    '<span class="small num"><span class="pos">+'+esc(fmtNum(selTot.income,base))+'</span> · <span class="neg">-'+esc(fmtNum(selTot.expense,base))+"</span></span>"+
    '<button class="btn coral sm" data-action="add-tx" data-date="'+ui.selectedDate+'" aria-label="在這天記一筆">'+icon("plus")+' 記一筆</button></div>'+
    '<div class="day-list">'+
    (selTx.length?selTx.map(function(t){return txRow(t)}).join("")
      :'<div class="empty"><span class="big">'+icon("fish")+'</span>這天還沒有紀錄，點上方「記一筆」新增</div>')+
    "</div></section></div>";
}

/* ---------------- list view ---------------- */
function filteredListTx(ledger){
  var q=ui.search.trim().toLowerCase();
  var listRange=ui.listMonth!=="all"?periodRange(ui.listMonth):null;
  var list=ledgerTx(ledger.id).filter(function(t){
    if(ui.listType!=="all"&&t.type!==ui.listType)return false;
    if(listRange&&(t.date<listRange.start||t.date>listRange.end))return false;
    if(!q)return true;
    var hay=[txTitle(t),categoryPathLabel(categoryById(t.categoryId)),t.note||"",String(t.amount),
      (t.tags||[]).join(" "),t.parentCategory||"",t.member||"",
      (accountById(t.accountId)||{}).name||""];
    if(isSplitTx(t)){
      hay.push("拆帳");
      txSplits(t).forEach(function(r){
        hay.push(categoryPathLabel(categoryById(r.categoryId)));
        hay.push((accountById(r.accountId)||{}).name||"");
        hay.push(r.note||"");hay.push(String(r.amount));
      });
    }
    return hay.join(" ").toLowerCase().indexOf(q)>=0;
  });
  return sortedTx(list);
}
function listResultsHtml(ledger,base,list){
  var groups={},order=[];
  list.forEach(function(t){
    if(!groups[t.date]){groups[t.date]=[];order.push(t.date)}
    groups[t.date].push(t);
  });
  var body=order.map(function(date){
    var dt=dayTotals(ledger.id,date);
    return '<div class="daygroup"><div class="dg-head"><span>'+esc(date)+" 週"+weekdayName(date)+"</span>"+
      '<span class="sums num"><span class="pos">+'+esc(fmtNum(dt.income,base))+'</span> <span class="neg">-'+esc(fmtNum(dt.expense,base))+"</span></span></div>"+
      groups[date].map(function(t){return txRow(t)}).join("")+"</div>";
  }).join("");
  return '<section class="card">'+(body||'<div class="empty"><span class="big">'+icon("search")+'</span>找不到符合的紀錄</div>')+"</section>";
}
/* 搜尋打字時只換結果區與筆數，搜尋框本身不重建，輸入法組字與游標都不受影響 */
function refreshListResults(){
  var host=$("#listResults");
  if(!host)return;
  var ledger=activeLedger(),list=filteredListTx(ledger);
  host.innerHTML=listResultsHtml(ledger,ledger.baseCurrency,list);
  var count=$("#listCount");
  if(count)count.textContent="共 "+list.length+" 筆";
}
function viewList(){
  var ledger=activeLedger(),base=ledger.baseCurrency;
  var list=filteredListTx(ledger);
  var months={};
  ledgerTx(ledger.id).forEach(function(t){months[periodKeyOfDate(t.date)]=true});
  var monthOpts='<option value="all">全部月份</option>'+Object.keys(months).sort().reverse().map(function(m){
    return '<option value="'+m+'"'+(ui.listMonth===m?" selected":"")+">"+esc(periodLabel(m))+"</option>";
  }).join("");
  var typeChips=[["all","全部"],["expense","支出"],["income","收入"],["transfer","轉帳"]].map(function(c){
    return '<button class="chip'+(ui.listType===c[0]?" on":"")+'" data-action="list-type" data-type="'+c[0]+'">'+c[1]+"</button>";
  }).join("");
  return '<div class="list-page"><h1 class="viewtitle">明細<span style="margin-left:auto;display:flex;gap:8px">'+
    '<button class="btn ghost sm" data-action="import-csv" aria-label="匯入天天記帳 CSV">'+icon("upload")+' 匯入</button>'+
    '<button class="btn ghost sm" data-action="export-csv" aria-label="匯出 CSV">'+icon("download")+' CSV</button></span></h1>'+
    '<div class="searchbar"><input id="searchInput" type="search" placeholder="搜尋備註、分類、標籤、帳戶…" value="'+esc(ui.search)+'" aria-label="搜尋明細">'+
    '<select id="listMonth" class="list-month-select" aria-label="月份篩選">'+monthOpts+"</select></div>"+
    '<div class="row wrap" style="margin-bottom:12px">'+typeChips+
    '<span class="swipe-tip small muted" id="listCount" style="margin-left:auto">共 '+list.length+" 筆</span></div>"+
    '<div id="listResults">'+listResultsHtml(ledger,base,list)+"</div></div>";
}


/* ---------------- 年度 / 歷年統計 ---------------- */
function yearMonths(ledgerId,year){
  /* 一次掃描依期別分桶（periodKeyOfDate 與 monthTotals 的期別範圍一致），
     不再逐月重掃全部紀錄 */
  var buckets={};
  ledgerTx(ledgerId).forEach(function(t){
    if(t.type!=="income"&&t.type!=="expense")return;
    var ym=periodKeyOfDate(t.date);
    if(+ym.slice(0,4)!==year)return;
    var b=buckets[ym]||(buckets[ym]={income:0,expense:0});
    if(t.type==="income")b.income+=txBaseTotal(t);
    else b.expense+=txBaseTotal(t);
  });
  var out=[];
  for(var m=1;m<=12;m++){
    var ym=year+"-"+pad(m),b=buckets[ym]||{income:0,expense:0};
    var inc=round2(b.income),exp=round2(b.expense);
    out.push({month:m,ym:ym,income:inc,expense:exp,net:round2(inc-exp)});
  }
  return out;
}
function sumMonths(rows){
  var inc=0,exp=0;
  rows.forEach(function(r){inc+=r.income;exp+=r.expense});
  return {income:round2(inc),expense:round2(exp),net:round2(inc-exp)};
}
function groupedBarsSVG(items,base){
  /* items: {label,income,expense,net} — 收入/支出雙柱 + 淨額折線 */
  var W=720,H=250,padL=8,padR=8,top=26,bottom=30;
  var maxV=0,minV=0;
  items.forEach(function(x){maxV=Math.max(maxV,x.income,x.expense,x.net);minV=Math.min(minV,x.net)});
  if(maxV<=0)maxV=1;
  var plotH=H-top-bottom,zeroY=top+plotH*(maxV/(maxV-minV||1));
  var scale=plotH/((maxV-minV)||1);
  var slot=(W-padL-padR)/items.length,bw=Math.min(20,slot*0.32);
  var parts=['<line x1="'+padL+'" y1="'+zeroY+'" x2="'+(W-padR)+'" y2="'+zeroY+'" stroke="var(--line)" stroke-width="2"/>'];
  var pts=[];
  items.forEach(function(x,i){
    var cx=padL+slot*i+slot/2;
    var hi=x.income*scale,he=x.expense*scale;
    parts.push('<rect x="'+(cx-bw-1.5)+'" y="'+(zeroY-hi)+'" width="'+bw+'" height="'+Math.max(hi,x.income>0?2:0)+'" rx="3" fill="#2ea87c"><title>'+esc(x.label)+' 收入 '+esc(fmtMoney(x.income,base))+'</title></rect>');
    parts.push('<rect x="'+(cx+1.5)+'" y="'+(zeroY-he)+'" width="'+bw+'" height="'+Math.max(he,x.expense>0?2:0)+'" rx="3" fill="#ef6a8a"><title>'+esc(x.label)+' 支出 '+esc(fmtMoney(x.expense,base))+'</title></rect>');
    pts.push(cx+","+(zeroY-x.net*scale));
    parts.push('<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle" font-size="14" fill="var(--muted)" font-weight="700">'+esc(x.label)+'</text>');
  });
  parts.push('<polyline points="'+pts.join(" ")+'" fill="none" stroke="var(--teal)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>');
  items.forEach(function(x,i){
    var cx=padL+slot*i+slot/2;
    parts.push('<circle cx="'+cx+'" cy="'+(zeroY-x.net*scale)+'" r="4.5" fill="var(--surface)" stroke="var(--teal)" stroke-width="3"><title>'+esc(x.label)+' 淨額 '+esc(fmtMoney(x.net,base))+'</title></circle>');
  });
  return '<svg class="yearsvg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="收入支出淨額圖">'+parts.join("")+'</svg>'+
    '<p class="small muted" style="margin:2px 0 0"><span class="legend-swatch" style="background:#2ea87c"></span> 收入　<span class="legend-swatch" style="background:#ef6a8a"></span> 支出　<span class="legend-line"></span> 淨額（'+esc(base)+'）</p>';
}
function yearTableRows(rows,base,clickable){
  var head='<div class="yt-row head"><span class="ym"></span><span>收入</span><span>支出</span><span>淨額</span></div>';
  var body=rows.map(function(r){
    var inner='<span class="ym">'+esc(r.label)+'</span>'+
      '<span class="num pos">'+(r.income?"+":"")+esc(fmtNum(r.income,base))+'</span>'+
      '<span class="num neg">'+(r.expense?"-":"")+esc(fmtNum(r.expense,base))+'</span>'+
      '<b class="num '+(r.net>=0?"pos":"neg")+'">'+esc(fmtMoney(r.net,base))+'</b>';
    return clickable
      ?'<button class="yt-row" data-action="'+clickable.action+'" data-v="'+esc(clickable.value(r))+'" aria-label="查看 '+esc(r.label)+'">'+inner+'</button>'
      :'<div class="yt-row">'+inner+'</div>';
  }).join("");
  return '<div class="yeartable">'+head+body+'</div>';
}
function viewChartsYear(ledger,base){
  var year=ui.chartYear,rows=yearMonths(ledger.id,year),tot=sumMonths(rows);
  var items=rows.map(function(r){return {label:r.month+"月",income:r.income,expense:r.expense,net:r.net}});
  var table=rows.map(function(r){return {label:r.month+" 月",ym:r.ym,income:r.income,expense:r.expense,net:r.net}});
  return '<div class="monthbar card" style="padding:10px 14px"><button class="iconbtn" data-action="chart-year" data-n="-1" aria-label="上一年">'+icon("chevronLeft")+'</button>'+
    '<div class="mtitle num">'+year+' 年</div>'+
    '<button class="iconbtn" data-action="chart-year" data-n="1" aria-label="下一年">'+icon("chevronRight")+'</button></div>'+
  '<div class="summary sum3">'+
    '<div class="sumcard"><div class="lab">全年收入</div><div class="val num pos">+'+esc(fmtNum(tot.income,base))+'</div></div>'+
    '<div class="sumcard"><div class="lab">全年支出</div><div class="val num neg">-'+esc(fmtNum(tot.expense,base))+'</div></div>'+
    '<div class="sumcard hero"><div class="lab">全年淨額</div><div class="val num">'+esc(fmtMoney(tot.net,base))+'</div></div></div>'+
  '<section class="card"><h2>'+year+' 年每月收支</h2>'+groupedBarsSVG(items,base)+'</section>'+
  '<section class="card"><h2>每月明細</h2>'+
    yearTableRows(table,base,{action:"chart-goto-month",value:function(r){return r.ym}})+
    '<div class="yt-row total"><span class="ym">'+year+' 年</span><span class="num pos">+'+esc(fmtNum(tot.income,base))+'</span>'+
    '<span class="num neg">-'+esc(fmtNum(tot.expense,base))+'</span><span class="num">'+esc(fmtMoney(tot.net,base))+'</span></div></section>'+
  parentRankingCard(ledger,base,year+" 年大類別排行",function(t){
    return +periodKeyOfDate(t.date).slice(0,4)===year});
}
function viewChartsYears(ledger,base){
  var years={};years[+currentPeriodKey().slice(0,4)]=true;
  ledgerTx(ledger.id).forEach(function(t){years[+periodKeyOfDate(t.date).slice(0,4)]=true});
  var list=Object.keys(years).map(Number).sort(function(a,b){return a-b});
  var rows=list.map(function(y){
    var tot=sumMonths(yearMonths(ledger.id,y));
    return {label:y+" 年",year:y,income:tot.income,expense:tot.expense,net:tot.net};
  });
  var items=rows.map(function(r){return {label:String(r.year),income:r.income,expense:r.expense,net:r.net}});
  var grand=sumMonths(rows);
  /* 每年明細倒序：最新一年在最上面（柱狀圖維持時間順序） */
  var tableRows=rows.slice().reverse();
  return '<section class="card"><h2>歷年收支</h2>'+groupedBarsSVG(items,base)+"</section>"+
  '<section class="card"><h2>每年明細</h2>'+
    yearTableRows(tableRows,base,{action:"chart-goto-year",value:function(r){return r.year}})+
    '<div class="yt-row total"><span class="ym">全部</span><span class="num pos">+'+esc(fmtNum(grand.income,base))+"</span>"+
    '<span class="num neg">-'+esc(fmtNum(grand.expense,base))+'</span><span class="num">'+esc(fmtMoney(grand.net,base))+"</span></div></section>";
}

/* 依大類別或小類別彙總分類金額；children 是每個大類別底下的小類別明細 */
function categorySlices(ledgerId,kind,filterFn,level){
  var byKey={},children={},total=0;
  ledgerTx(ledgerId).forEach(function(t){
    if(t.type!==kind||!filterFn(t))return;
    /* 拆帳依每列分類與拆分金額彙總，一般紀錄就是一列 */
    txSplitRows(t).forEach(function(row){
      var amt=txRowBaseAmount(t,row);
      var cat=categoryById(row.categoryId),top=topCategoryOf(row.categoryId);
      var topKey=top?top.id:"none",childKey=cat?cat.id:"none";
      var key=level==="parent"?topKey:childKey;
      if(!byKey[key]){
        var src=level==="parent"?top:cat;
        byKey[key]={id:key,name:src?src.name:"未分類",icon:src?src.icon:"🧺",
          color:src?src.color:"#999999",amount:0,parentId:topKey,
          parentName:(level!=="parent"&&cat&&top&&top!==cat)?top.name:""};
      }
      byKey[key].amount+=amt;total+=amt;
      children[topKey]=children[topKey]||{};
      if(!children[topKey][childKey]){
        children[topKey][childKey]={id:childKey,parentId:topKey,
          name:cat?(cat===top?cat.name+"（大類別本身）":cat.name):"未分類",
          icon:cat?cat.icon:"🧺",color:cat?cat.color:"#999999",amount:0};
      }
      children[topKey][childKey].amount+=amt;
    });
  });
  var slices=Object.keys(byKey).map(function(k){return byKey[k]})
    .sort(function(a,b){return b.amount-a.amount});
  /* 大類別依排名配色；小類別用所屬大類別的同色系，只差深淺 */
  var parentTotals={};
  Object.keys(children).forEach(function(k){
    parentTotals[k]=0;
    Object.keys(children[k]).forEach(function(ck){parentTotals[k]+=children[k][ck].amount});
  });
  var parentColor={};
  Object.keys(parentTotals).sort(function(a,b){return parentTotals[b]-parentTotals[a]})
    .forEach(function(k,i){parentColor[k]=PALETTE[i%PALETTE.length]});
  var shadeSteps=[-14,16,-28,30,-40,44,-52,56,-62,66];
  Object.keys(children).forEach(function(k){
    children[k]=Object.keys(children[k]).map(function(ck){return children[k][ck]})
      .sort(function(a,b){return b.amount-a.amount});
    children[k].forEach(function(c,i){
      c.color=shade(parentColor[k]||"#999999",shadeSteps[Math.min(i,shadeSteps.length-1)]);
    });
  });
  slices.forEach(function(s){
    if(level==="parent"){s.color=parentColor[s.id]||s.color;return}
    var found=(children[s.parentId]||[]).filter(function(c){return c.id===s.id})[0];
    s.color=found?found.color:(parentColor[s.parentId]||s.color);
  });
  return {slices:slices,total:total,children:children};
}

function parentRankingCard(ledger,base,title,filterFn){
  var kind=ui.chartKind;
  var agg=categorySlices(ledger.id,kind,filterFn,"parent");
  var max=agg.slices.length?agg.slices[0].amount:0;
  var rows=agg.slices.map(function(s){
    var pct=agg.total>0?s.amount/agg.total*100:0;
    return '<div class="rankrow"><span class="rname">'+esc(s.icon)+" "+esc(s.name)+'</span>'+
      '<span class="rankbar"><i style="width:'+(max>0?Math.max(2,s.amount/max*100):0)+'%;background:'+esc(s.color)+'"></i></span>'+
      '<span class="ramt"><b class="num">'+esc(fmtMoney(s.amount,base))+'</b><span class="pct num">'+Math.round(pct)+'%</span></span></div>';
  }).join("")||'<p class="muted">這段期間還沒有'+(kind==="expense"?"支出":"收入")+"紀錄。</p>";
  return '<section class="card"><div class="row" style="margin-bottom:8px"><h2 class="grow">'+esc(title)+'</h2>'+
    '<button class="chip'+(kind==="expense"?" on":"")+'" data-action="chart-kind" data-kind="expense">支出</button>'+
    '<button class="chip'+(kind==="income"?" on":"")+'" data-action="chart-kind" data-kind="income">收入</button></div>'+
    rows+"</section>";
}

/* ---------------- 月結小報告 ----------------
   圖表月頁最上面一張卡：本期收支與結餘、跟上期差多少、最大支出
   大類別、信用還欠／被欠多少，月底一眼看完不用翻圖表。
   期別跟圖表一樣依月開始日（統計期別），行事曆才是自然月。 */
function monthReportCard(ledger,base,ym){
  var tot=monthTotals(ledger.id,ym);
  var prev=monthTotals(ledger.id,addMonths(ym,-1));
  var range=periodRange(ym);
  var agg=categorySlices(ledger.id,"expense",function(t){
    return t.date>=range.start&&t.date<=range.end},"parent");
  var top=agg.slices[0]||null;
  var rec=0,pay=0,loanAcc=null;
  ledgerAccounts(ledger.id).filter(function(a){return a.type==="loan"})
    .forEach(function(acc){
      var ls=loanSummary(acc);
      rec+=convert(ls.receivable,acc.currency,base);
      pay+=convert(ls.payable,acc.currency,base);
      if(!loanAcc)loanAcc=acc;
    });
  rec=round2(rec);pay=round2(pay);
  function diffHtml(cur,old,goodWhenUp){
    var d=round2(cur-old);
    if(!d)return '<span class="mr-diff muted">與上期相同</span>';
    var good=goodWhenUp?d>0:d<0;
    return '<span class="mr-diff '+(good?"pos":"neg")+'">比上期'+
      (d>0?"多 ":"少 ")+esc(fmtNum(Math.abs(d),base))+"</span>";
  }
  return '<section class="card month-report" aria-label="月結小報告">'+
    '<div class="row" style="margin-bottom:8px"><h2 class="grow">'+
      icon("receipt")+" 月結小報告</h2>"+
      '<span class="small muted num">'+esc(periodLabel(ym))+"</span></div>"+
    '<div class="mr-grid">'+
      '<div class="mr-cell hero"><span class="lab">本期結餘</span>'+
        '<b class="num">'+esc(fmtMoney(tot.balance,base))+"</b>"+
        diffHtml(tot.balance,prev.balance,true)+"</div>"+
      '<div class="mr-cell"><span class="lab">最大支出</span>'+
        (top?'<b>'+esc(top.icon)+" "+esc(top.name)+"</b>"+
          '<span class="mr-diff num neg">'+esc(fmtMoney(top.amount,base))+
          (agg.total>0?" · "+Math.round(top.amount/agg.total*100)+"%":"")+"</span>"
          :'<b class="muted">尚無支出</b>')+"</div>"+
      '<div class="mr-cell"><span class="lab">收入</span>'+
        '<b class="num pos">+'+esc(fmtNum(tot.income,base))+"</b>"+
        diffHtml(tot.income,prev.income,true)+"</div>"+
      '<div class="mr-cell"><span class="lab">支出</span>'+
        '<b class="num neg">-'+esc(fmtNum(tot.expense,base))+"</b>"+
        diffHtml(tot.expense,prev.expense,false)+"</div>"+
    "</div>"+
    (loanAcc
      ?'<button class="mr-credit" data-action="report-credit" data-id="'+
        esc(loanAcc.id)+'" aria-label="查看信用帳戶，別人欠我與我欠別人">'+
        '<span>'+statusDot("green")+" 別人欠我 <b class=\"num pos\">"+
          esc(fmtMoney(rec,base))+"</b></span>"+
        '<span>'+statusDot("red")+" 我欠別人 <b class=\"num neg\">"+
          esc(fmtMoney(pay,base))+"</b></span>"+
        '<span aria-hidden="true" style="color:var(--muted)">'+
          icon("chevronRight")+"</span></button>"
      :"")+
    "</section>";
}

/* ---------------- charts view ---------------- */
function viewCharts(){
  var ledger=activeLedger(),base=ledger.baseCurrency,ym=ui.chartMonth;
  var modeSeg='<div class="seg" role="tablist" aria-label="圖表範圍">'+
    [["month","月圖表"],["year","年度總覽"],["years","歷年比較"]].map(function(m){
      return '<button class="'+(ui.chartMode===m[0]?"on-tr":"")+'" data-action="chart-mode" data-mode="'+m[0]+'">'+m[1]+"</button>";
    }).join("")+"</div>";
  if(ui.chartMode==="year")return modeSeg+viewChartsYear(ledger,base);
  if(ui.chartMode==="years")return modeSeg+viewChartsYears(ledger,base);
  var kind=ui.chartKind,level=ui.chartLevel;
  var range=periodRange(ym);
  var inPeriod=function(t){return t.date>=range.start&&t.date<=range.end};
  var agg=categorySlices(ledger.id,kind,inPeriod,level);
  var parentAgg=level==="parent"?agg:categorySlices(ledger.id,kind,inPeriod,"parent");
  var slices=agg.slices,total=agg.total;
  /* 兩層圓環：內圈大類別、外圈小類別（同色系深淺），角度對齊 */
  function ring(items,r,width,action){
    var C=2*Math.PI*r,acc=0;
    return items.map(function(it){
      var frac=total>0?it.amount/total:0;
      var dash=frac>0?Math.max(0.8,frac*C-1.2):0;
      var el='<circle cx="98" cy="98" r="'+r+'" fill="none" stroke="'+esc(it.color)+'" stroke-width="'+width+'" '+
        'stroke-dasharray="'+dash.toFixed(1)+" "+C.toFixed(1)+'" stroke-dashoffset="'+(-acc*C).toFixed(1)+'"'+
        (action?' data-action="'+action+'" data-id="'+esc(it.id)+'" style="cursor:pointer" role="button" aria-label="'+
          esc(it.name+(action==="chart-cat-detail"?"，點按看這個小類別的明細":"，點按展開或收起小類別"))+'"':"")+">"+
        "<title>"+esc(it.icon+" "+it.name+" "+fmtMoney(it.amount,base))+"</title></circle>";
      acc+=frac;return el;
    }).join("");
  }
  var outerItems=[];
  parentAgg.slices.forEach(function(ps){
    (parentAgg.children[ps.id]||[]).forEach(function(c){outerItems.push(c)});
  });
  var circles=ring(parentAgg.slices,66,22,"chart-drill")+ring(outerItems,88,16,"chart-cat-detail");
  if(!slices.length)circles='<circle cx="98" cy="98" r="66" fill="none" stroke="var(--line)" stroke-width="22"/>'+
    '<circle cx="98" cy="98" r="88" fill="none" stroke="var(--line)" stroke-width="16" opacity=".55"/>';
  /* 內圈大類別佔比超過 10% 時，把名字沿圓環切線直接標在內圈上；
     字級依弧長縮放塞進扇形，文字明暗依扇形顏色選，確保看得清 */
  function ringLabels(items){
    var acc=0;
    return items.map(function(it){
      var frac=total>0?it.amount/total:0,mid=acc+frac/2;acc+=frac;
      if(frac<=0.10)return "";
      var ang=(mid*360-90)*Math.PI/180;
      var x=98+66*Math.cos(ang),y=98+66*Math.sin(ang);
      var rot=mid*360;
      if(rot>180)rot-=360;if(rot>90)rot-=180;if(rot<-90)rot+=180;
      var units=0;
      for(var i=0;i<it.name.length;i++)units+=it.name.charCodeAt(i)<128?0.55:1;
      var fs=Math.max(8,Math.min(11.5,(frac*2*Math.PI*66-6)/Math.max(units,1)));
      var m=/^#([0-9a-f]{6})$/i.exec(it.color||""),lum=0.3;
      if(m){
        var n=parseInt(m[1],16);
        var ch=[(n>>16)&255,(n>>8)&255,n&255].map(function(v){
          v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);
        });
        lum=0.2126*ch[0]+0.7152*ch[1]+0.0722*ch[2];
      }
      var light=lum>0.36;
      return '<text class="ringlabel" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+
        '" font-size="'+fs.toFixed(1)+'" fill="'+(light?"#43300f":"#ffffff")+
        '" stroke="'+(light?"rgba(255,255,255,.55)":"rgba(0,0,0,.30)")+
        '" stroke-width="2.6" text-anchor="middle" dominant-baseline="central" transform="rotate('+
        rot.toFixed(1)+" "+x.toFixed(1)+" "+y.toFixed(1)+')">'+esc(it.name)+"</text>";
    }).join("");
  }
  var ringLabelSvg=slices.length?ringLabels(parentAgg.slices):"";
  var legend=slices.map(function(sl){
    var inner='<span class="sw" style="background:'+esc(sl.color)+'"></span>'+
      '<span class="grow">'+esc(sl.icon)+" "+esc(sl.name)+
      (sl.parentName?'<span class="parentlab">'+esc(sl.parentName)+"</span>":"")+"</span>"+
      '<span class="muted small num">'+(total>0?Math.round(sl.amount/total*100):0)+'%</span>'+
      '<b class="num">'+esc(fmtMoney(sl.amount,base))+"</b>";
    if(level!=="parent")return '<button class="li" data-action="chart-cat-detail" data-id="'+
      esc(sl.id)+'" aria-label="'+esc(sl.name)+'，點按看這個小類別的明細">'+inner+
      '<span class="chev" aria-hidden="true">'+icon("chevronRight")+'</span></button>';
    var open=!!ui.chartDrills[sl.id];
    var subs=open?(agg.children[sl.id]||[]).map(function(c){
      return '<button class="li" data-action="chart-cat-detail" data-id="'+esc(c.id)+
        '" aria-label="'+esc(c.name)+'，點按看這個小類別的明細">'+
        '<span class="sw" style="background:'+esc(c.color)+'"></span>'+
        '<span class="grow">'+esc(c.icon)+" "+esc(c.name)+'</span>'+
        '<span class="muted small num">'+(sl.amount>0?Math.round(c.amount/sl.amount*100):0)+'%</span>'+
        '<b class="num">'+esc(fmtMoney(c.amount,base))+"</b>"+
        '<span class="chev" aria-hidden="true">'+icon("chevronRight")+'</span></button>';
    }).join(""):"";
    return '<button class="li" data-action="chart-drill" data-id="'+esc(sl.id)+'" aria-expanded="'+open+
      '" aria-label="'+esc(sl.name)+'，點按'+(open?"收起":"展開")+'小類別明細">'+inner+
      '<span class="chev" aria-hidden="true">'+(open?icon("chevronDown"):icon("chevronRight"))+"</span></button>"+
      (open?'<div class="subrows">'+subs+"</div>":"");
  }).join("")||'<p class="muted">這個月還沒有'+(kind==="expense"?"支出":"收入")+"紀錄。</p>";
  /* daily bars（依期別日期） */
  var dates=[];
  for(var dstr=range.start;dstr<=range.end;dstr=addDays(dstr,1))dates.push(dstr);
  var dailyByDate={};
  ledgerTx(ledger.id).forEach(function(t){
    if(t.type==="expense"&&t.date>=range.start&&t.date<=range.end)
      dailyByDate[t.date]=(dailyByDate[t.date]||0)+txBaseTotal(t);
  });
  var daily=[],maxD=0;
  dates.forEach(function(ds){
    var v=round2(dailyByDate[ds]||0);
    daily.push(v);if(v>maxD)maxD=v;
  });
  var bars=daily.map(function(v,i){
    var h=maxD>0?Math.max(2,v/maxD*100):2;
    return '<div class="col" title="'+dates[i]+' 支出 '+esc(fmtMoney(v,base))+'"><div class="bar" style="height:'+h+'%"></div></div>';
  }).join("");
  var barLabels=daily.map(function(v,i){
    return "<span>"+(i===0||(i+1)%10===0||i===dates.length-1?(+dates[i].slice(8)):"")+"</span>";
  }).join("");
  /* last 6 months */
  var months6=[],maxM=0,buckets6={};
  ledgerTx(ledger.id).forEach(function(t){
    if(t.type!=="income"&&t.type!=="expense")return;
    var pk=periodKeyOfDate(t.date);
    if(pk<addMonths(ym,-5)||pk>ym)return;
    var b=buckets6[pk]||(buckets6[pk]={income:0,expense:0});
    if(t.type==="income")b.income+=txBaseTotal(t);
    else b.expense+=txBaseTotal(t);
  });
  for(var k=5;k>=0;k--){
    var m=addMonths(ym,-k),b6=buckets6[m]||{income:0,expense:0};
    var inc6=round2(b6.income),exp6=round2(b6.expense);
    months6.push({m:m,inc:inc6,exp:exp6});
    maxM=Math.max(maxM,inc6,exp6);
  }
  var bars6=months6.map(function(x){
    var hi=maxM>0?Math.max(2,x.inc/maxM*100):2;
    var he=maxM>0?Math.max(2,x.exp/maxM*100):2;
    return '<div class="col"><div class="pair"><div class="bar inc" style="height:'+hi+'%" title="收入 '+esc(fmtMoney(x.inc,base))+'"></div>'+
      '<div class="bar" style="height:'+he+'%" title="支出 '+esc(fmtMoney(x.exp,base))+'"></div></div></div>';
  }).join("");
  var labels6=months6.map(function(x){return "<span>"+(+x.m.slice(5))+" 月</span>"}).join("");
  var rows6=months6.slice().reverse().map(function(x){
    return '<div class="m6row"><span class="num">'+x.m+'</span><span class="num pos">+'+esc(fmtNum(x.inc,base))+
      '</span><span class="num neg">-'+esc(fmtNum(x.exp,base))+'</span><b class="num '+(x.inc-x.exp>=0?"pos":"neg")+'">'+
      esc(fmtMoney(x.inc-x.exp,base))+"</b></div>";
  }).join("");
  /* 切月份標題：年月一行，統計期別區間換到下一行、字級約主標題的 60% */
  var chartMonthTitle=esc((+ym.slice(0,4))+" 年 "+(+ym.slice(5))+" 月")+
    (isCalendarMonthPeriod()?"":'<span class="mtitle-range num">（'+esc(periodRangeLabel(ym))+"）</span>");
  return modeSeg+
  '<div class="monthbar card" style="padding:10px 14px"><button class="iconbtn" data-action="chart-month" data-n="-1" aria-label="上個月">'+icon("chevronLeft")+'</button>'+
    '<div class="mtitle num">'+chartMonthTitle+"</div>"+
    '<button class="iconbtn" data-action="chart-month" data-n="1" aria-label="下個月">'+icon("chevronRight")+'</button></div>'+
  monthReportCard(ledger,base,ym)+
  '<section class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow">分類佔比'+
    hintBtn("圓環內圈是大類別、外圈是小類別（同色系深淺），佔比超過 10% 的大類別直接標在內圈。點大類別展開小類別，點小類別（圖例或外圈）看明細。","分類佔比")+'</h2>'+
    '<button class="chip'+(kind==="expense"?" on":"")+'" data-action="chart-kind" data-kind="expense">支出</button>'+
    '<button class="chip'+(kind==="income"?" on":"")+'" data-action="chart-kind" data-kind="income">收入</button></div>'+
    '<div class="seg seg2" role="tablist" aria-label="分類層級" style="margin-bottom:12px">'+
    '<button class="'+(level==="parent"?"on-tr":"")+'" data-action="chart-level" data-level="parent">大類別</button>'+
    '<button class="'+(level==="child"?"on-tr":"")+'" data-action="chart-level" data-level="child">小類別</button></div>'+

    '<div class="donut-wrap"><div class="donut"><svg width="196" height="196" viewBox="0 0 196 196" role="img" aria-label="分類佔比兩層圓環圖，內圈大類別、外圈小類別">'+circles+"</svg>"+
    (ringLabelSvg?'<svg class="ringlabels" width="196" height="196" viewBox="0 0 196 196" aria-hidden="true">'+ringLabelSvg+"</svg>":"")+
    '<div class="center"><span class="small muted">'+(kind==="expense"?"總支出":"總收入")+'</span><b class="num">'+esc(fmtMoney(total,base))+"</b></div></div>"+
    '<div class="legend">'+legend+"</div></div></section>"+
  '<section class="card"><h2>每日支出</h2><p class="small muted" style="margin:0">最高單日 '+esc(fmtMoney(maxD,base))+"</p>"+
    '<div class="bars">'+bars+'</div><div class="barlabels">'+barLabels+"</div></section>"+
  '<section class="card"><h2>近六個月收支</h2><p class="small muted" style="margin:0"><span class="legend-swatch" style="background:#2ea87c"></span> 收入　<span class="legend-swatch" style="background:#ef6a8a"></span> 支出（'+esc(base)+"）</p>"+
    '<div class="bars">'+bars6+'</div><div class="barlabels">'+labels6+"</div>"+
    '<div style="margin-top:12px">'+rows6+"</div></section>";
}

/* 圖表點小類別：列出該類別在圖表月份的每一筆紀錄，點任一筆可編輯 */
function openCategoryDetail(catId){
  var ledger=activeLedger(),base=ledger.baseCurrency;
  var kind=ui.chartKind,range=periodRange(ui.chartMonth);
  var cat=catId&&catId!=="none"?categoryById(catId):null;
  /* 拆帳只要有任一列是這個分類就列出來，合計只算該分類的拆分金額 */
  var partOf=function(t){
    var sum=0;
    txSplitRows(t).forEach(function(r){
      var match=cat?r.categoryId===cat.id:!categoryById(r.categoryId);
      if(match)sum+=txRowBaseAmount(t,r);
    });
    return sum;
  };
  var list=sortedTx(ledgerTx(ledger.id).filter(function(t){
    if(t.type!==kind||t.date<range.start||t.date>range.end)return false;
    return txSplitRows(t).some(function(r){
      return cat?r.categoryId===cat.id:!categoryById(r.categoryId);
    });
  }));
  var total=0,hasSplit=false;
  list.forEach(function(t){total+=partOf(t);if(isSplitTx(t))hasSplit=true});
  var title=cat?categoryPathLabel(cat):"未分類";
  var groups={},order=[];
  list.forEach(function(t){
    if(!groups[t.date]){groups[t.date]=[];order.push(t.date)}
    groups[t.date].push(t);
  });
  var body=order.map(function(date){
    var daySum=0;
    groups[date].forEach(function(t){daySum+=partOf(t)});
    return '<div class="daygroup"><div class="dg-head"><span>'+esc(date)+" 週"+weekdayName(date)+"</span>"+
      '<span class="sums num">'+esc(fmtMoney(round2(daySum),base))+"</span></div>"+
      groups[date].map(function(t){return txRow(t,cat?cat.id:null)}).join("")+"</div>";
  }).join("");
  openModal("<h2>"+esc(cat?cat.icon:"🧺")+" "+esc(title)+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<p class="small muted" style="margin-top:0">'+esc(periodLabel(ui.chartMonth))+" · "+
    (kind==="expense"?"支出":"收入")+"共 "+list.length+" 筆，合計 <b class=\"num\">"+
    esc(fmtMoney(round2(total),base))+"</b>。"+
    (hasSplit?"（拆帳只算拆分金額）":"")+"</p>"+
    '<div class="cat-detail-list">'+
    (body||'<div class="empty"><span class="big">'+icon("search")+'</span>這個類別在這段期間沒有紀錄</div>')+"</div>"+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">關閉</button></div>',"catsheet");
}

/* ---------------- accounts view ---------------- */
/* ACCOUNT_TYPES / ACCOUNT_TYPE_ORDER / ACCOUNT_TYPE_ICONS / accountTypeKey /
   accountIcon 定義在檔案前段（載入遷移時就要用） */
/* 依類型群組排序；群組內維持使用者排的順序（state.accounts 的先後） */
function sortedAccounts(list){
  return list.slice().sort(function(a,b){
    return ACCOUNT_TYPE_ORDER.indexOf(accountTypeKey(a))-ACCOUNT_TYPE_ORDER.indexOf(accountTypeKey(b));
  });
}
function groupedAccounts(list){
  var sorted=sortedAccounts(list),groups=[];
  ACCOUNT_TYPE_ORDER.forEach(function(type){
    var items=sorted.filter(function(a){return accountTypeKey(a)===type});
    if(items.length)groups.push({type:type,items:items});
  });
  return groups;
}
/* 這筆紀錄對某帳戶造成的增減（帳戶幣別），與 accountBalance 同一套算法；
   拆帳只算用這個帳戶的列（同帳戶多列加總） */
function accountTxDelta(t,acc){return txAccountDelta(t,acc)}
function accountTxRow(t,acc,balAfter){
  var cat=categoryById(t.categoryId);
  var split=isSplitTx(t);
  var iconHtml=t.loanEntryId?icon("receipt")
    :(t.type==="transfer"?icon("repeat"):split?icon("split"):esc(cat?cat.icon:"🧺"));
  var bg=t.loanEntryId?"var(--amber-soft)"
    :(t.type==="transfer"||split?"var(--teal-soft)":(cat?cat.color+"26":"var(--surface2)"));
  var d=accountTxDelta(t,acc);
  var sub=[];
  if(split){
    var myCats=[],seenCat={};
    txSplits(t).forEach(function(r){
      if(r.accountId!==acc.id)return;
      var c=categoryById(r.categoryId),name=c?c.name:"未分類";
      if(!seenCat[name]){seenCat[name]=true;myCats.push(name)}
    });
    if(myCats.length)sub.push(myCats.join("＋"));
    sub.push("整筆 "+fmtMoney(t.amount,t.currency));
  }else{
    var parentCat=categoryParent(cat);
    if(parentCat)sub.push(parentCat.name);
  }
  if(t.type==="transfer")sub.push(t.toAccountId===acc.id&&t.accountId!==acc.id?"轉入":"轉出");
  if(state.ledgers.length>1){var lg=ledgerById(t.ledgerId);if(lg)sub.push(lg.name)}
  if(t.note)sub.push(t.note);
  if(t.recurringId)sub.push("週期");
  var tags=(t.tags||[]).map(function(x){return '<span class="tag">#'+esc(x)+"</span>"}).join("");
  var splitBadge=split?'<span class="split-badge">'+icon("split")+"拆帳 "+
    txSplits(t).length+" 列</span>":"";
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
  var orig=(!split&&t.currency!==acc.currency)?"<span>"+esc(fmtMoney(t.amount,t.currency))+"</span>":"";
  var balNote=balAfter!=null?'<span class="bal num">餘額 '+esc(fmtMoney(balAfter,acc.currency))+"</span>":"";
  return txSwipeWrap(t,'<button class="tx" data-action="edit-tx" data-id="'+esc(t.id)+'" aria-label="'+
    (split?"查看拆帳明細並編輯 ":"編輯 ")+esc(txTitle(t))+
    (balAfter!=null?"，此筆後餘額 "+esc(fmtMoney(balAfter,acc.currency)):"")+'，左滑可複製或刪除整筆">'+
    '<span class="ic" style="background:'+esc(bg)+'">'+iconHtml+"</span>"+
    '<span class="grow"><span class="tt">'+esc(txTitle(t))+splitBadge+"</span>"+
    '<span class="ts" style="display:block">'+esc(sub.join(" · "))+(tags?" "+tags:"")+"</span></span>"+
    '<span class="ta"><b class="num '+(d>0?"pos":d<0?"neg":"")+'">'+(d>0?"+":d<0?"-":"")+
    esc(fmtMoney(Math.abs(d),acc.currency))+"</b>"+balNote+orig+"</span></button>");
}
/* 非編輯模式點帳戶：先看每月收支與月底結餘，點月份再看明細 */
function viewAccountDetail(acc){
  var bal=accountBalance(acc);
  var list=sortedTx(state.transactions.filter(function(t){
    return txUsesAccount(t,acc.id);
  }));
  /* 每筆交易後的帳戶餘額：清單由新到舊，最新一筆就是目前餘額，往下逐筆扣回該筆增減 */
  var balAfter={},running=bal;
  list.forEach(function(t){
    balAfter[t.id]=running;
    running=round2(running-accountTxDelta(t,acc));
  });
  var opening=+acc.opening||0;
  var openingRow=opening?'<div class="tx"><span class="ic" style="background:var(--surface2)">'+icon("flag")+'</span>'+
    '<span class="grow"><span class="tt">期初餘額</span>'+
    "</span>"+
    '<span class="ta"><b class="num '+(opening>0?"pos":"neg")+'">'+(opening>0?"+":"-")+
    esc(fmtMoney(Math.abs(opening),acc.currency))+'</b><span class="bal num">餘額 '+
    esc(fmtMoney(opening,acc.currency))+"</span></span></div>":"";
  /* 依期別（月開始日）彙總每月收入／支出（含轉帳進出）與月底結餘 */
  var byPeriod={};
  list.forEach(function(t){
    var pk=periodKeyOfDate(t.date);
    var b=byPeriod[pk]||(byPeriod[pk]={ym:pk,inc:0,exp:0,count:0});
    var d=accountTxDelta(t,acc);
    if(d>0)b.inc+=d;else b.exp-=d;
    b.count++;
  });
  var curPk=currentPeriodKey();
  if(list.length&&!byPeriod[curPk])byPeriod[curPk]={ym:curPk,inc:0,exp:0,count:0};
  /* 月底結餘由舊到新累加各期淨額（byPeriod 含全部有紀錄的期別），
     不再每個月重掃全部紀錄 */
  var runningBal=opening;
  var monthsAsc=Object.keys(byPeriod).sort().map(function(pk){
    var b=byPeriod[pk];
    runningBal=round2(runningBal+b.inc-b.exp);
    b.inc=round2(b.inc);b.exp=round2(b.exp);b.endBal=runningBal;
    return b;
  });
  var months=monthsAsc.slice().reverse();
  var selMonth=ui.accountMonth?months.filter(function(m){return m.ym===ui.accountMonth})[0]:null;
  var title='<h1 class="viewtitle">'+
    (selMonth
      ?'<button class="btn ghost sm" data-action="account-month-back" style="margin-left:0" aria-label="回到每月結餘">'+icon("chevronLeft")+' 每月</button>'
      :'<button class="btn ghost sm" data-action="account-back" style="margin-left:0" aria-label="回到'+esc(navBackLabel("帳戶列表"))+'">'+icon("chevronLeft")+" "+esc(navBackLabel("帳戶"))+"</button>")+
    '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
    esc(accountIcon(acc))+" "+esc(acc.name)+"</span></h1>";
  if(selMonth){
    var r=periodRange(selMonth.ym);
    var mTx=list.filter(function(t){return t.date>=r.start&&t.date<=r.end});
    var groups={},order=[];
    mTx.forEach(function(t){
      if(!groups[t.date]){groups[t.date]=[];order.push(t.date)}
      groups[t.date].push(t);
    });
    var body=order.map(function(date){
      var inc=0,exp=0;
      groups[date].forEach(function(t){
        var d=accountTxDelta(t,acc);
        if(d>0)inc+=d;else exp-=d;
      });
      return '<div class="daygroup"><div class="dg-head"><span>'+esc(date)+" 週"+weekdayName(date)+"</span>"+
        '<span class="sums num"><span class="pos">+'+esc(fmtNum(round2(inc),acc.currency))+
        '</span> <span class="neg">-'+esc(fmtNum(round2(exp),acc.currency))+"</span></span></div>"+
        groups[date].map(function(t){return accountTxRow(t,acc,balAfter[t.id])}).join("")+"</div>";
    }).join("");
    var earliest=months.length?months[months.length-1].ym:null;
    return title+
    '<div class="sumcard hero acc-net"><div class="lab">'+esc(periodLabel(selMonth.ym))+' · 月底結餘</div>'+
      '<div class="val num">'+esc(fmtMoney(selMonth.endBal,acc.currency))+"</div></div>"+
    '<div class="acc-sub">'+
      '<div class="sumcard"><div class="lab">收入（含轉入）</div><div class="val num pos">+'+esc(fmtNum(selMonth.inc,acc.currency))+"</div></div>"+
      '<div class="sumcard"><div class="lab">支出（含轉出）</div><div class="val num neg">-'+esc(fmtNum(selMonth.exp,acc.currency))+"</div></div></div>"+

    '<section class="card">'+(body||'<div class="empty"><span class="big">'+icon("fish")+'</span>這個月還沒有紀錄</div>')+
      (selMonth.ym===earliest?openingRow:"")+"</section>";
  }
  var monthRows=months.map(function(m){
    return '<button class="monthrow" data-action="account-month" data-v="'+esc(m.ym)+
      '" aria-label="查看 '+esc(periodLabel(m.ym))+' 明細">'+
      '<span class="grow"><span class="mt'+(m.ym>curPk?" mf":"")+'">'+esc(periodLabel(m.ym))+(m.ym===curPk?"（本期）":"")+"</span>"+
      '<span class="ms"><span class="pos">收入 +'+esc(fmtNum(m.inc,acc.currency))+'</span> · '+
      '<span class="neg">支出 -'+esc(fmtNum(m.exp,acc.currency))+"</span> · "+m.count+" 筆</span></span>"+
      '<span class="mend"><span class="lab">月底結餘</span><b class="num '+(m.endBal<0?"neg":"")+'">'+
      esc(fmtMoney(m.endBal,acc.currency))+"</b></span>"+
      '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+icon("chevronRight")+'</span></button>';
  }).join("");
  return title+
  '<div class="sumcard hero acc-net"><div class="lab">目前餘額'+
    (acc.type==="investment"?"（含股票市值）":"")+' · '+
    esc(ACCOUNT_TYPES[acc.type]||acc.type)+" · "+esc(acc.currency)+
    (acc.archived?" · 已封存":"")+(acc.includeInAssets===false?" · 不計入資產":"")+"</div>"+
    '<div class="val num">'+esc(fmtMoney(bal,acc.currency))+"</div></div>"+

  '<section class="card">'+(monthRows||'<div class="empty"><span class="big">'+icon("fish")+'</span>這個帳戶還沒有紀錄</div>')+
    openingRow+"</section>";
}
/* ---------------- 旅遊帳戶頁面 ----------------
   外幣餘額、待結算刷卡、待退稅、代墊未收回集中在這一頁；
   下面接這個帳戶的交易紀錄（現金收支、轉入外幣、代墊扣款都在這裡）。 */
function travelCardRow(e){
  var card=accountById(e.cardAccountId);
  var cat=categoryById(e.categoryId);
  var settled=e.status==="settled";
  var sub=[e.date];
  if(card)sub.push(card.name);
  if(cat)sub.push(cat.name);
  var advRows=travelAdvances(e);
  if(advRows.length)sub.push("含代墊 "+
    advanceRowsDetailLabel(advRows,e.currency));
  if(e.note)sub.push(e.note);
  if(settled)sub.push(e.settledDate+" 結算 "+fmtMoney(e.twdAmount,card?card.currency:"TWD")+
    (e.feeAmount>0?"＋手續費 "+fmtNum(e.feeAmount,card?card.currency:"TWD"):""));
  return '<div class="travel-row">'+
    '<span class="ic" style="background:var(--amber-soft)">'+icon("card")+"</span>"+
    '<span class="grow"><b>'+esc(cat?cat.name:"刷卡")+
    (settled?' <span class="split-badge travel-badge">'+icon("check")+"已結算</span>"
      :' <span class="split-badge travel-badge pending">'+icon("clock")+"待結算</span>")+
    '</b><span class="small muted" style="display:block">'+esc(sub.join(" · "))+"</span></span>"+
    '<span style="text-align:right"><b class="num neg">-'+esc(fmtMoney(e.foreignAmount,e.currency))+"</b>"+
    (settled&&card?'<span class="small muted" style="display:block">扣 '+
      esc(fmtMoney((+e.twdAmount||0)+(+e.feeAmount||0),card.currency))+"</span>":"")+
    "</span>"+
    '<span class="travel-row-btns">'+
    (settled
      ?'<button class="btn ghost sm" data-action="travel-card-unsettle" data-id="'+esc(e.id)+
        '" aria-label="取消這筆刷卡結算">取消結算</button>'
      :'<button class="btn sm" data-action="travel-card-settle" data-id="'+esc(e.id)+
        '" aria-label="結算這筆刷卡">結算</button>'+
       '<button class="iconbtn" data-action="travel-card-edit" data-id="'+esc(e.id)+
        '" aria-label="編輯這筆待結算刷卡">'+icon("edit")+"</button>")+
    '<button class="iconbtn" data-action="travel-entry-delete" data-id="'+esc(e.id)+
      '" aria-label="刪除這筆刷卡紀錄">'+icon("trash")+"</button>"+
    "</span></div>";
}
function travelRefundRow(e){
  var exp=accountById(e.expectedAccountId);
  var received=e.status==="received";
  var sub=[e.date];
  if(exp)sub.push("預計退入 "+exp.name);
  if(e.relatedTxId){
    var rt=state.transactions.filter(function(t){return t.id===e.relatedTxId})[0];
    if(rt)sub.push("關聯消費："+txTitle(rt)+" "+fmtMoney(rt.amount,rt.currency));
  }
  if(e.note)sub.push(e.note);
  if(received)sub.push(e.receivedDate+" 已入帳 "+
    fmtMoney(e.receivedAmount,e.receivedCurrency));
  return '<div class="travel-row">'+
    '<span class="ic" style="background:var(--green-soft)">'+icon("undo")+"</span>"+
    '<span class="grow"><b>退稅'+
    (received?' <span class="split-badge travel-badge">'+icon("check")+"已入帳</span>"
      :' <span class="split-badge travel-badge pending">'+icon("clock")+"待退稅</span>")+
    '</b><span class="small muted" style="display:block">'+esc(sub.join(" · "))+"</span></span>"+
    '<span style="text-align:right"><b class="num pos">+'+esc(fmtMoney(e.foreignAmount,e.currency))+"</b>"+
    (received?'<span class="small muted" style="display:block">實退 '+
      esc(fmtMoney(e.receivedAmount,e.receivedCurrency))+"</span>":"")+
    "</span>"+
    '<span class="travel-row-btns">'+
    (received
      ?'<button class="btn ghost sm" data-action="travel-refund-unreceive" data-id="'+esc(e.id)+
        '" aria-label="取消這筆退稅入帳">取消入帳</button>'
      :'<button class="btn sm" data-action="travel-refund-receive" data-id="'+esc(e.id)+
        '" aria-label="登記這筆退稅入帳">入帳</button>'+
       '<button class="iconbtn" data-action="travel-refund-edit" data-id="'+esc(e.id)+
        '" aria-label="編輯這筆待退稅">'+icon("edit")+"</button>")+
    '<button class="iconbtn" data-action="travel-entry-delete" data-id="'+esc(e.id)+
      '" aria-label="刪除這筆退稅紀錄">'+icon("trash")+"</button>"+
    "</span></div>";
}
function viewTravelDetail(acc){
  var ledger=ledgerById(acc.ledgerId),base=ledger.baseCurrency;
  var sum=travelSummary(acc);
  var bal=sum.balance;
  var entries=travelEntries().filter(function(e){return e.travelAccountId===acc.id});
  var settledCards=entries.filter(function(e){
    return e.kind==="card"&&e.status==="settled"})
    .sort(function(a,b){return a.date<b.date?1:-1});
  var receivedRefunds=entries.filter(function(e){
    return e.kind==="refund"&&e.status==="received"})
    .sort(function(a,b){return a.date<b.date?1:-1});
  var doneRows=settledCards.map(travelCardRow).join("")+
    receivedRefunds.map(travelRefundRow).join("");
  var list=sortedTx(state.transactions.filter(function(t){
    return txUsesAccount(t,acc.id)}));
  var balAfter={},running=bal;
  list.forEach(function(t){
    balAfter[t.id]=running;
    running=round2(running-accountTxDelta(t,acc));
  });
  var groups={},order=[];
  list.forEach(function(t){
    if(!groups[t.date]){groups[t.date]=[];order.push(t.date)}
    groups[t.date].push(t);
  });
  var txBody=order.map(function(date){
    return '<div class="daygroup"><div class="dg-head"><span>'+esc(date)+
      " 週"+weekdayName(date)+"</span></div>"+
      groups[date].map(function(t){return accountTxRow(t,acc,balAfter[t.id])}).join("")+
      "</div>";
  }).join("");
  var opening=+acc.opening||0;
  var openingRow=opening?'<div class="tx"><span class="ic" style="background:var(--surface2)">'+
    icon("flag")+'</span><span class="grow"><span class="tt">期初餘額</span>'+
    "</span>"+
    '<span class="ta"><b class="num '+(opening>0?"pos":"neg")+'">'+
    (opening>0?"+":"-")+esc(fmtMoney(Math.abs(opening),acc.currency))+
    '<span class="bal num">餘額 '+esc(fmtMoney(opening,acc.currency))+"</span></span></div>":"";
  var hasCard=creditAccountsOf(acc.ledgerId).length>0;
  return '<h1 class="viewtitle">'+
    '<button class="btn ghost sm" data-action="account-back" style="margin-left:0" aria-label="回到'+esc(navBackLabel("帳戶列表"))+'">'+
    icon("chevronLeft")+" "+esc(navBackLabel("帳戶"))+"</button>"+
    '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
    icon("plane")+" "+esc(acc.name)+"</span></h1>"+
  '<div class="sumcard hero acc-net"><div class="lab">外幣餘額 · 旅遊 · '+esc(acc.currency)+
    (acc.archived?" · 已封存":"")+(acc.includeInAssets===false?" · 不計入資產":"")+"</div>"+
    '<div class="val num">'+esc(fmtMoney(bal,acc.currency))+"</div>"+
    (acc.currency!==base?'<div class="lab">≈ '+esc(fmtMoney(convert(bal,acc.currency,base),base))+
      "（依目前匯率）</div>":"")+"</div>"+
  '<div class="acc-sub">'+
    '<div class="sumcard"><div class="lab">'+icon("card")+" 待結算刷卡</div>"+
      '<div class="val num">'+sum.pendingCards.length+" 筆"+
      (sum.pendingCards.length?' <span class="small muted">'+
        esc(fmtMoney(sum.pendingCardForeign,acc.currency))+"</span>":"")+"</div></div>"+
    '<div class="sumcard"><div class="lab">'+icon("undo")+" 待退稅</div>"+
      '<div class="val num">'+sum.pendingRefunds.length+" 筆"+
      (sum.pendingRefunds.length?' <span class="small muted">'+
        esc(fmtMoney(sum.pendingRefundForeign,acc.currency))+"</span>":"")+"</div></div>"+
  "</div>"+
  '<div class="row wrap" style="margin-bottom:14px">'+
    '<button class="btn sm" data-action="travel-add-tx" data-id="'+esc(acc.id)+'">'+
      icon("plus")+" 記現金支出</button>"+
    '<button class="btn ghost sm" data-action="travel-add-card" data-id="'+esc(acc.id)+'">'+
      icon("card")+" 刷卡登記</button>"+
    '<button class="btn ghost sm" data-action="travel-add-refund" data-id="'+esc(acc.id)+'">'+
      icon("undo")+" 登記退稅</button>"+
    '<button class="btn ghost sm" data-action="travel-transfer-in" data-id="'+esc(acc.id)+'">'+
      icon("repeat")+" 轉入外幣</button>"+
  "</div>"+
  (hasCard?"":'<p class="small muted" style="margin:0 2px 10px">'+icon("info")+
    " 尚無信用卡帳戶，刷卡登記前先新增一張。</p>")+
  (sum.advances.length
    ?'<section class="card"><h2>'+icon("receipt")+" 代墊未收回"+
      hintBtn("幫別人代墊的錢會進信用帳戶變成應收，不算你的支出。朋友還錢時點進去在信用頁收回，這裡就會消失。","代墊未收回")+"</h2>"+
      sum.advances.map(function(a){
        return '<button class="listrow" data-action="travel-advance-person" data-id="'+
          esc(a.loanAccountId)+'" data-v="'+esc(a.person)+
          '" aria-label="查看 '+esc(a.person)+' 的信用紀錄">'+
          '<span class="person-ic owed" aria-hidden="true">'+esc(a.person.slice(0,1))+"</span>"+
          '<span class="grow"><b>'+esc(a.person)+'</b>'+
          "</span>"+
          '<span style="text-align:right">'+
          ((a.currencies&&a.currencies.length)
            ?a.currencies.map(function(x){
                return '<b class="num pos" style="display:block">'+
                  esc(fmtMoney(x.balance,x.currency))+" "+esc(x.currency)+
                  "</b>"}).join("")+
              (a.currencies.some(function(x){return x.currency!==a.currency})
                ?'<span class="small muted" style="display:block">≈ '+
                  esc(fmtMoney(a.balance,a.currency))+" "+esc(a.currency)+
                  "</span>":"")
            :'<b class="num pos">'+esc(fmtMoney(a.balance,a.currency))+"</b>")+
          "</span>"+
          '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+
          icon("chevronRight")+"</span></button>";
      }).join("")+"</section>"
    :"")+
  '<section class="card"><h2>'+icon("card")+" 待結算刷卡"+
    hintBtn("刷卡當下只記外幣金額，先掛在這裡，不扣信用卡也不進圖表。幾天後知道實際台幣扣款，點「結算」填金額，程式會自動生成海外手續費（台幣×1.5% 四捨五入），本金＋手續費一起扣信用卡。","待結算刷卡")+"</h2>"+
    (sum.pendingCards.length
      ?sum.pendingCards.slice().sort(function(a,b){return a.date<b.date?1:-1})
          .map(travelCardRow).join("")
      :'<div class="empty"><span class="big">'+icon("card")+
        "</span>沒有待結算的刷卡</div>")+
  "</section>"+
  '<section class="card"><h2>'+icon("undo")+" 待退稅"+
    hintBtn("買東西時先登記退稅的外幣金額與預計退入帳戶／信用卡，掛在這裡不會忘記。實際退下來點「入帳」填台幣金額，退到信用卡會沖減該卡餘額。","待退稅")+"</h2>"+
    (sum.pendingRefunds.length
      ?sum.pendingRefunds.slice().sort(function(a,b){return a.date<b.date?1:-1})
          .map(travelRefundRow).join("")
      :'<div class="empty"><span class="big">'+icon("undo")+
        "</span>沒有待退稅</div>")+
  "</section>"+
  (doneRows
    ?'<section class="card"><h2>'+icon("checkCircle")+" 已結算／已入帳</h2>"+
      doneRows+"</section>"
    :"")+
  '<section class="card"><h2>'+icon("luggage")+" 交易紀錄</h2>"+
    (txBody||'<div class="empty"><span class="big">'+icon("plane")+
      "</span>還沒有紀錄</div>")+
    openingRow+"</section>";
}
/* ---------------- 信用帳戶頁面（分人） ----------------
   分人列表是證券明細式的滑動表格：左邊名字欄固定（sticky left），
   點名字進該人細項；右邊應收／應付／淨額／原始幣別／最近紀錄／狀態
   左右滑動看，表頭與合計列固定（sticky top/bottom）。
   應收／應付／淨額只約換算台幣顯示（≈NT$，依目前匯率、取整數），
   原始欠款幣別另外一欄逐幣別列出（旅遊借出的 JPY 就看得到 JPY）。 */
function loanPersonTwd(acc,p){
  var rec=0,pay=0;
  (p.currencies||[]).forEach(function(x){
    var twd=convert(Math.abs(x.balance),x.currency,"TWD");
    if(x.balance>0)rec+=twd;else pay+=twd;
  });
  /* 分幣別餘額已歸零、但帳面還剩匯差時，退回信用帳戶幣別換算 */
  if(!rec&&!pay&&p.balance){
    var twd=convert(p.balance,acc.currency,"TWD");
    if(twd>0)rec=twd;else pay=-twd;
  }
  return {receivable:Math.round(rec),payable:Math.round(pay),
    net:Math.round(rec-pay),recRaw:rec,payRaw:pay,netRaw:rec-pay};
}
function loanTwdCell(v,cls,signed,raw){
  /* 小額外幣換算不到 NT$1 時顯示一位小數，不要變成 — 或誤判結清 */
  if(!v&&raw&&Math.abs(raw)>=0.05)
    return '<span class="num '+cls+'">'+(signed?(raw>0?"+":"−"):"")+
      "≈NT$"+Math.abs(raw).toFixed(1)+"</span>";
  if(!v)return '<span class="num muted">—</span>';
  return '<span class="num '+cls+'">'+(signed?(v>0?"+":"−"):"")+
    "≈"+esc(fmtMoney(Math.abs(v),"TWD"))+"</span>";
}
function loanNetCell(twd,settled){
  if(settled)return '<span class="num muted">—</span>';
  if(!twd.net&&Math.abs(twd.netRaw)<0.05)
    return '<span class="num muted">≈NT$0</span>';
  return loanTwdCell(twd.net,twd.netRaw>0?"pos":"neg",true,twd.netRaw);
}
function loanPersonRow(acc,p){
  var curs=p.currencies||[];
  var twd=loanPersonTwd(acc,p);
  /* 結清看原始幣別餘額，不看約換算台幣（小額外幣可能不到 NT$1） */
  var settled=!curs.length&&!p.balance;
  var hasRec=curs.some(function(x){return x.balance>0})||
    (!curs.length&&p.balance>0);
  var hasPay=curs.some(function(x){return x.balance<0})||
    (!curs.length&&p.balance<0);
  var cls=settled?"":twd.netRaw>0?"owed":twd.netRaw<0?"owe":
    (hasRec?"owed":"owe");
  var dir=settled?["已結清","muted"]
    :hasRec&&hasPay?["互有欠款","lt-amber"]
    :hasRec?["他欠我","pos"]:["我欠他","neg"];
  var cursHtml=settled?'<span class="muted">已結清</span>'
    :curs.length?curs.map(function(x){
        return '<span class="lt-cur num '+(x.balance>0?"pos":"neg")+'">'+
          esc(fmtMoney(Math.abs(x.balance),x.currency))+
          " <small>"+esc(x.currency)+" · "+
          (x.balance>0?"他欠我":"我欠他")+"</small></span>";
      }).join("")
    :'<span class="lt-cur num '+(p.balance>0?"pos":"neg")+'">'+
      esc(fmtMoney(Math.abs(p.balance),acc.currency))+
      " <small>"+esc(acc.currency)+" · "+
      (p.balance>0?"他欠我":"我欠他")+"</small></span>";
  var status=p.overdue&&!settled
    ?'<span class="lt-badge over">'+icon("alert")+"有到期未結清</span>"
    :settled?'<span class="lt-badge ok">'+icon("check")+"已結清</span>"
    :'<span class="lt-badge">未結清</span>';
  return '<tr'+(settled?' class="lt-settled"':"")+'>'+
    '<td class="lt-name"><button class="lt-person" data-action="loan-person" data-v="'+
      esc(p.person)+'" aria-label="查看與 '+esc(p.person)+' 的信用紀錄，'+
      esc(loanCurrenciesLabel(curs))+'">'+
      '<span class="person-ic '+cls+'" aria-hidden="true">'+
        esc(p.person.slice(0,1))+"</span>"+
      '<span class="lt-pname"><b>'+esc(p.person)+"</b>"+
      '<small class="'+dir[1]+'">'+dir[0]+"</small></span>"+
      '<span class="lt-chev" aria-hidden="true">'+icon("chevronRight")+
      "</span></button></td>"+
    '<td class="lt-num">'+loanTwdCell(twd.receivable,"pos",false,twd.recRaw)+"</td>"+
    '<td class="lt-num">'+loanTwdCell(twd.payable,"neg",false,twd.payRaw)+"</td>"+
    '<td class="lt-num lt-net">'+loanNetCell(twd,settled)+"</td>"+
    '<td class="lt-curs">'+cursHtml+"</td>"+
    '<td class="lt-recent"><span class="num">'+esc(p.lastDate||"—")+"</span>"+
      "<small>"+p.count+" 筆紀錄</small></td>"+
    '<td class="lt-status">'+status+"</td></tr>";
}
function loanPeopleTable(acc,sum){
  var tot={receivable:0,payable:0,net:0,recRaw:0,payRaw:0,netRaw:0};
  sum.people.forEach(function(p){
    var t=loanPersonTwd(acc,p);
    tot.receivable+=t.receivable;tot.payable+=t.payable;tot.net+=t.net;
    tot.recRaw+=t.recRaw;tot.payRaw+=t.payRaw;tot.netRaw+=t.netRaw;
  });
  return '<div class="loan-table-wrap" tabindex="0" role="region" '+
    'aria-label="信用分人表格，左右滑動看應收、應付、淨額與原始幣別">'+
    '<table class="loan-table"><thead><tr>'+
    '<th class="lt-name" scope="col">對象</th>'+
    '<th class="lt-num" scope="col">應收<small>≈NT$</small></th>'+
    '<th class="lt-num" scope="col">應付<small>≈NT$</small></th>'+
    '<th class="lt-num lt-net" scope="col">淨額<small>≈NT$</small></th>'+
    '<th class="lt-curs" scope="col">原始幣別</th>'+
    '<th class="lt-recent" scope="col">最近紀錄</th>'+
    '<th class="lt-status" scope="col">狀態</th>'+
    "</tr></thead><tbody>"+
    sum.people.map(function(p){return loanPersonRow(acc,p)}).join("")+
    '</tbody><tfoot><tr><td class="lt-name">合計</td>'+
    '<td class="lt-num">'+loanTwdCell(tot.receivable,"pos",false,tot.recRaw)+"</td>"+
    '<td class="lt-num">'+loanTwdCell(tot.payable,"neg",false,tot.payRaw)+"</td>"+
    '<td class="lt-num lt-net">'+loanNetCell(tot,false)+"</td>"+
    '<td class="lt-curs muted">依目前匯率約換算</td>'+
    '<td class="lt-recent muted">'+sum.people.length+" 人</td>"+
    '<td class="lt-status"></td></tr></tfoot></table></div>';
}
function loanPlanRow(acc,plan){
  var st=loanPlanStatus(plan);
  var owe=plan.direction!=="owed";
  var nextText=st.done?icon("checkCircle","ic-ok")+" 已全部繳完"
    :"下一期 "+st.next.date+" · "+fmtMoney(st.next.payment,acc.currency)+
     (st.next.date<todayStr()?' · '+icon("alert","ic-alert")+" 已到期":"");
  return '<button class="listrow" data-action="loan-plan" data-id="'+esc(plan.id)+
    '" aria-label="查看還款計畫 '+esc(plan.name||"分期")+'">'+
    '<span class="ic" style="background:var(--amber-soft)">'+icon(owe?"home":"receipt")+"</span>"+
    '<span class="grow"><b>'+esc(plan.name||"分期計畫")+" · "+esc(plan.person)+"</b>"+
    '<span class="small muted" style="display:block">'+
      esc(LOAN_METHODS[plan.method]||"")+" · 年利率 "+esc(plan.annualRatePct||0)+"% · "+
      st.paidCount+"/"+plan.periods+" 期</span>"+
    '<span class="small muted" style="display:block">'+nextText+"</span></span>"+
    '<span style="text-align:right"><b class="num '+(owe?"neg":"pos")+'">'+
      esc(fmtMoney(st.remaining,acc.currency))+"</b>"+
      '<span class="small muted" style="display:block">剩餘本金</span></span>'+
    '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+icon("chevronRight")+'</span></button>';
}
function viewLoanDetail(acc){
  if(ui.loanPlanId){
    var plan=loanPlanById(ui.loanPlanId);
    if(plan&&plan.accountId===acc.id)return viewLoanPlanDetail(acc,plan);
    ui.loanPlanId=null;
  }
  if(ui.loanPerson)return viewLoanPerson(acc,ui.loanPerson);
  var sum=loanSummary(acc);
  var plans=loanPlansOf(acc.id);
  var title='<h1 class="viewtitle">'+
    '<button class="btn ghost sm" data-action="account-back" style="margin-left:0" '+
      'aria-label="回到'+esc(navBackLabel("帳戶列表"))+'">'+icon("chevronLeft")+" "+esc(navBackLabel("帳戶"))+"</button>"+
    '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
      esc(accountIcon(acc))+" "+esc(acc.name)+"</span>"+
    '<span class="title-actions"><button class="btn ghost sm" data-action="edit-account" '+
      'data-id="'+esc(acc.id)+'">編輯帳戶</button></span></h1>';
  return title+
  '<div class="sumcard hero acc-net"><div class="lab">信用淨額（應收－應付）· '+
    esc(acc.currency)+(acc.archived?" · 已封存":"")+
    (acc.includeInAssets===false?" · 不計入資產":"")+"</div>"+
    '<div class="val num">'+esc(fmtMoney(sum.net,acc.currency))+"</div></div>"+
  '<div class="acc-sub">'+
    '<div class="sumcard"><div class="lab">'+statusDot("green")+' 別人欠我（應收）</div>'+
      '<div class="val num pos">'+esc(fmtMoney(sum.receivable,acc.currency))+"</div></div>"+
    '<div class="sumcard"><div class="lab">'+statusDot("red")+' 我欠別人（應付）</div>'+
      '<div class="val num neg">'+esc(fmtMoney(sum.payable,acc.currency))+"</div></div></div>"+
  '<div class="loan-actions">'+
    '<button class="btn coral" data-action="loan-new" data-kind="borrow">'+statusDot("red")+' 我欠別人</button>'+
    '<button class="btn" data-action="loan-new" data-kind="lend">'+statusDot("green")+' 借給別人</button>'+
    '<button class="btn ghost" data-action="loan-plan-new">'+icon("home")+' 新增分期／貸款計畫</button>'+
    '<button class="btn ghost" data-action="loan-new" data-kind="repay">'+icon("undo")+' 還款／收回</button>'+
  "</div>"+

  (plans.length?'<section class="card"><h2>還款計畫</h2>'+
    plans.map(function(p){return loanPlanRow(acc,p)}).join("")+"</section>":"")+
  (sum.people.length
    ?'<section class="card loan-table-card"><div class="lt-head">'+
      "<h2>分人看（"+sum.people.length+" 人）"+
      hintBtn("借出不算支出、拿回不算收入，但錢確實從付款帳戶扣掉／回到收款帳戶，明細是轉帳、餘額對得上。表格左右滑動看應收／應付／淨額（約換算台幣 ≈NT$），名字固定、點名字看細項，原始幣別另列一欄；收回填實際拿到的錢，差額會顯示。淨額以 "+acc.currency+" 計入淨資產。房貸／信貸／分期用還款計畫自動拆本金與利息。","信用")+"</h2></div>"+
      loanPeopleTable(acc,sum)+"</section>"
    :'<section class="card"><h2>分人看（0 人）</h2>'+
      '<div class="empty"><span class="big">'+icon("receipt")+'</span>還沒有登記對象</div></section>');
}
function loanEntryRow(acc,e,balAfter){
  var k=LOAN_KINDS[e.kind]||{label:e.kind,icon:"receipt"};
  var cash=e.cashAccountId?accountById(e.cashAccountId):null;
  var plan=e.planId?loanPlanById(e.planId):null;
  var orig=loanOrig(e,acc);
  var sub=[];
  if(plan)sub.push((plan.name||"分期")+(e.installmentNo?" 第 "+e.installmentNo+" 期":""));
  /* 實際現金流向：借出從哪扣、收回實際拿到多少（帳戶幣別） */
  if(cash&&e.cashAmount!=null&&e.cashCurrency){
    var cashTotal=round2(+e.cashAmount+
      (+e.interestPart?convert(+e.interestPart,acc.currency,e.cashCurrency):0));
    sub.push((e.kind==="lend"?"從「"+cash.name+"」扣 "
      :e.kind==="repay"?"實際付出 "
      :e.kind==="collect"?"實際收到 ":"進「"+cash.name+"」 ")+
      fmtMoney(cashTotal,e.cashCurrency)+" "+e.cashCurrency+
      ((e.kind==="repay"||e.kind==="collect")?"（"+cash.name+"）":""));
  }else sub.push(cash?cash.name:"只登記、不動現金");
  var diff=loanFxDiff(e,acc);
  if(diff!=null&&Math.abs(diff)>=0.5)
    sub.push("差額 "+(diff>0?"+":"−")+fmtMoney(Math.abs(diff),acc.currency)+
      " "+acc.currency+(e.kind==="collect"
        ?(diff>0?"（多收）":"（少收）")
        :(diff>0?"（多付）":"（少付）")));
  if(e.dueDate)sub.push("到期 "+e.dueDate);
  if(e.note)sub.push(e.note);
  var interest=+e.interestPart||0;
  /* 主金額顯示原始幣別欠款（分期顯示本期總額，信用幣別） */
  var mainAmt=plan&&e.paymentAmount!=null
    ?fmtMoney(e.paymentAmount,acc.currency)
    :fmtMoney(orig.amount,orig.currency)+" "+orig.currency;
  var split=interest>0
    ?'<span class="bal num">本金 '+esc(fmtNum(e.amount,acc.currency))+" · 利息 "+
      esc(fmtNum(interest,acc.currency))+"</span>"
    :(orig.currency!==acc.currency
      ?'<span class="bal num">≈ '+esc(fmtMoney(e.amount,acc.currency))+
        " "+esc(acc.currency)+"</span>":"");
  return '<button class="tx" data-action="loan-entry-edit" data-id="'+esc(e.id)+
    '" aria-label="編輯 '+esc(k.label)+" "+esc(mainAmt)+'">'+
    '<span class="ic" style="background:var(--amber-soft)">'+loanKindIcon(k)+"</span>"+
    '<span class="grow"><span class="tt">'+esc(k.label)+
      (e.kind==="borrow"&&!cash?"（只登記）":"")+"</span>"+
    '<span class="ts" style="display:block">'+esc(sub.join(" · "))+"</span></span>"+
    '<span class="ta"><b class="num '+(loanEffect(e)>0?"pos":loanEffect(e)<0?"neg":"")+'">'+
      esc(mainAmt)+"</b>"+split+
      '<span class="bal num">'+esc(loanBalanceLabel(balAfter,acc.currency))+
      "</span></span></button>";
}
function viewLoanPerson(acc,person){
  var bal=loanPersonBalance(acc.id,person);
  var list=loanEntries(acc.id).filter(function(e){return e.person===person})
    .sort(function(a,b){
      if(a.date!==b.date)return a.date<b.date?1:-1;
      return (b.createdAt||0)-(a.createdAt||0);
    });
  var balAfter={},running=bal;
  list.forEach(function(e){
    balAfter[e.id]=running;
    running=round2(running-loanEffect(e));
  });
  var groups={},order=[];
  list.forEach(function(e){
    if(!groups[e.date]){groups[e.date]=[];order.push(e.date)}
    groups[e.date].push(e);
  });
  var body=order.map(function(date){
    return '<div class="daygroup"><div class="dg-head"><span>'+esc(date)+" 週"+
      weekdayName(date)+"</span></div>"+
      groups[date].map(function(e){return loanEntryRow(acc,e,balAfter[e.id])}).join("")+
      "</div>";
  }).join("");
  var plans=loanPlansOf(acc.id).filter(function(p){return p.person===person});
  var curs=loanPersonCurrencies(acc.id,person,acc);
  var heroVal=curs.length
    ?curs.map(function(x){
        return (x.balance>0?esc(person)+"欠我 ":"我欠"+esc(person)+" ")+
          esc(fmtMoney(Math.abs(x.balance),x.currency))+" "+esc(x.currency);
      }).join("<br>")
    :esc(fmtMoney(Math.abs(bal),acc.currency));
  return '<h1 class="viewtitle">'+
    '<button class="btn ghost sm" data-action="loan-person-back" style="margin-left:0" '+
      'aria-label="回到'+esc(navBackLabel("信用分人名單"))+'">'+icon("chevronLeft")+" "+esc(navBackLabel("信用"))+"</button>"+
    '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
      esc(person)+"</span>"+
    '<span class="title-actions"><button class="btn ghost sm" data-action="loan-person-rename">改名</button></span></h1>'+
  '<div class="sumcard hero acc-net"><div class="lab">'+
    (bal<0?statusDot("red")+" 我欠"+esc(person):bal>0?statusDot("green")+" "+esc(person)+"欠我":"已結清")+
    (curs.some(function(x){return x.currency!==acc.currency})
      ?" · ≈ "+esc(fmtMoney(Math.abs(bal),acc.currency))+" "+esc(acc.currency)
      :" · "+esc(acc.currency))+"</div>"+
    '<div class="val num">'+heroVal+"</div></div>"+
  '<div class="loan-actions">'+
    (bal<0
      ?'<button class="btn" data-action="loan-new" data-kind="repay" data-v="'+esc(person)+'">'+icon("undo")+' 還款給他</button>'+
       '<button class="btn ghost" data-action="loan-new" data-kind="borrow" data-v="'+esc(person)+'">'+statusDot("red")+' 再欠一筆</button>'
      :bal>0
      ?'<button class="btn" data-action="loan-new" data-kind="collect" data-v="'+esc(person)+'">'+icon("redo")+' 收回借款</button>'+
       '<button class="btn ghost" data-action="loan-new" data-kind="lend" data-v="'+esc(person)+'">'+statusDot("green")+' 再借一筆</button>'
      :'<button class="btn coral" data-action="loan-new" data-kind="borrow" data-v="'+esc(person)+'">'+statusDot("red")+' 我欠他</button>'+
       '<button class="btn" data-action="loan-new" data-kind="lend" data-v="'+esc(person)+'">'+statusDot("green")+' 借給他</button>')+
    '<button class="btn ghost" data-action="loan-plan-new" data-v="'+esc(person)+'">'+icon("home")+' 新增分期／貸款計畫</button>'+
    '<button class="btn ghost" data-action="loan-new" data-kind="'+(bal<0?"collect":"repay")+
      '" data-v="'+esc(person)+'">'+(bal<0?icon("redo")+" 收回":icon("undo")+" 還款")+"</button>"+
  "</div>"+
  (plans.length?'<section class="card"><h2>還款計畫</h2>'+
    plans.map(function(p){return loanPlanRow(acc,p)}).join("")+"</section>":"")+
  '<section class="card"><h2>借還紀錄（'+list.length+" 筆）</h2>"+
    (body||'<div class="empty"><span class="big">'+icon("receipt")+'</span>還沒有紀錄</div>')+
    "</section>";
}
function viewLoanPlanDetail(acc,plan){
  var st=loanPlanStatus(plan);
  var owe=plan.direction!=="owed";
  var cash=plan.cashAccountId?accountById(plan.cashAccountId):null;
  var pct=plan.periods?Math.round(st.paidCount/plan.periods*100):0;
  var rowsHtml=st.rows.map(function(r){
    var paid=st.paidNos[r.no];
    var overdue=!paid&&r.date<todayStr();
    return '<div class="listrow" style="'+(paid?"opacity:.62":"")+'">'+
      '<span class="ic" style="background:'+(paid?"var(--green-soft)":overdue?"var(--coral-soft)":"var(--surface2)")+'">'+
        (paid?icon("check","ic-ok"):r.no)+"</span>"+
      '<span class="grow"><b>第 '+r.no+" 期 · "+esc(r.date)+
        (overdue?' <span class="neg">'+icon("alert")+' 已到期</span>':"")+"</b>"+
      '<span class="small muted" style="display:block">本金 '+
        esc(fmtNum(r.principal,acc.currency))+" · 利息 "+
        esc(fmtNum(r.interest,acc.currency))+" · 繳後剩 "+
        esc(fmtNum(r.balanceAfter,acc.currency))+
        (paid?" · 已繳 "+esc(paid.date):"")+"</span></span>"+
      '<span style="text-align:right"><b class="num">'+
        esc(fmtMoney(r.payment,acc.currency))+"</b>"+
        '<span class="small muted" style="display:block">應繳</span></span></div>';
  }).join("");
  return '<h1 class="viewtitle">'+
    '<button class="btn ghost sm" data-action="loan-plan-back" style="margin-left:0" '+
      'aria-label="回到信用">'+icon("chevronLeft")+' 信用</button>'+
    '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
      esc(plan.name||"分期計畫")+" · "+esc(plan.person)+"</span>"+
    '<span class="title-actions"><button class="btn ghost sm" data-action="loan-plan-edit" '+
      'data-id="'+esc(plan.id)+'">編輯計畫</button></span></h1>'+
  '<div class="sumcard hero acc-net"><div class="lab">'+
    (owe?statusDot("red")+" 我欠":statusDot("green")+" 他欠我")+" · 剩餘本金 · "+esc(acc.currency)+"</div>"+
    '<div class="val num">'+esc(fmtMoney(st.remaining,acc.currency))+"</div></div>"+
  '<div class="acc-sub">'+
    '<div class="sumcard"><div class="lab">已繳 '+st.paidCount+"/"+plan.periods+" 期</div>"+
      '<div class="val num">'+esc(fmtMoney(round2(st.paidPrincipal+st.paidInterest),acc.currency))+"</div></div>"+
    '<div class="sumcard"><div class="lab">總利息（預估）</div>'+
      '<div class="val num">'+esc(fmtMoney(st.totalInterest,acc.currency))+"</div></div></div>"+
  '<div class="progress" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100" '+
    'aria-label="繳款進度"><i style="width:'+pct+'%"></i></div>'+
  '<p class="small muted" style="margin:8px 2px 10px">'+
    esc(LOAN_METHODS[plan.method]||"")+" · 年利率 "+esc(plan.annualRatePct||0)+"% · 本金 "+
    esc(fmtMoney(plan.principal,acc.currency))+" · 共 "+plan.periods+" 期"+
    ((+plan.gracePeriods>0)?" · 寬限期 "+plan.gracePeriods+" 期只繳息":"")+
    " · 首期 "+esc(plan.firstDueDate)+
    (cash?" · "+(owe?"扣款":"入帳")+"帳戶 "+esc(cash.name):"")+
    " · "+(loanPlanAdvanceDays(plan)>0
      ?"提前 "+loanPlanAdvanceDays(plan)+" 天自動補齊":"到期當天自動補齊")+
    (plan.note?" · "+esc(plan.note):"")+"</p>"+
  (st.done
    ?'<section class="card"><div class="empty"><span class="big">'+icon("checkCircle")+'</span>這個計畫已全部繳完，剩餘本金歸零。</div></section>'
    :'<div class="loan-actions" style="grid-template-columns:1fr">'+
      '<button class="btn" data-action="loan-plan-pay" data-id="'+esc(plan.id)+'">'+
        (owe?icon("undo")+" 繳第 ":icon("redo")+" 收第 ")+st.next.no+" 期 · "+
        esc(fmtMoney(st.next.payment,acc.currency))+
        "（本金 "+esc(fmtNum(st.next.principal,acc.currency))+"＋利息 "+
        esc(fmtNum(st.next.interest,acc.currency))+"）</button></div>")+
  '<section class="card"><h2>還款計畫表'+
    hintBtn("每期利息依剩餘本金計算；繳款時本金是轉帳（不算收支），利息記成"+(owe?"支出（貸款利息）":"收入（利息）")+"。提前多繳的部分算進本金。","還款計畫表")+"</h2>"+rowsHtml+"</section>";
}
function viewAccounts(){
  if(ui.accountDetail){
    var detailAcc=accountById(ui.accountDetail);
    if(detailAcc&&detailAcc.type==="loan")return viewLoanDetail(detailAcc);
    if(detailAcc&&detailAcc.type==="travel")return viewTravelDetail(detailAcc);
    if(detailAcc)return viewAccountDetail(detailAcc);
    ui.accountDetail=null;ui.accountMonth=null;ui.loanPerson=null;ui.loanPlanId=null;
  }
  var ledger=activeLedger(),base=ledger.baseCurrency;
  var assets=totalAssets(base,ledger.id);
  var pos=0,negSum=0;
  var myAccounts=ledgerAccounts(ledger.id);
  /* 餘額快取：同一帳戶在資產彙總、群組小計、列表列各用一次，
     投資帳戶每次重算持股很貴，這頁只算一次 */
  var balCache={};
  function balOf(a){
    if(!(a.id in balCache))balCache[a.id]=accountBalance(a);
    return balCache[a.id];
  }
  myAccounts.forEach(function(a){
    if(a.archived||a.includeInAssets===false)return;
    if(a.type==="loan"){
      /* 信用拆開看：應收算資產、應付算負債，淨資產仍是兩者相抵 */
      var ls=loanSummary(a);
      pos+=convert(ls.receivable,a.currency,base);
      negSum-=convert(ls.payable,a.currency,base);
      return;
    }
    var v=convert(balOf(a),a.currency,base);
    if(v>=0)pos+=v;else negSum+=v;
  });
  var edit=!!ui.accountEdit;
  var visible=myAccounts.filter(function(a){return !a.archived});
  /* 旅遊模式開啟：主要帳戶在帳戶頁置頂顯示（只改顯示順序，
     不動 state.accounts 的原本排序，關閉旅遊模式就恢復原序）。
     主要帳戶屬於別的帳本時不在這本置頂，帳戶仍依帳本分開。 */
  var pinnedAcc=travelModeOn()?travelModeAccount():null;
  if(pinnedAcc&&pinnedAcc.ledgerId!==ledger.id)pinnedAcc=null;
  var groupVisible=pinnedAcc
    ?visible.filter(function(a){return a.id!==pinnedAcc.id}):visible;
  function accRow(a,idx,groupLen,pinned){
    var bal=balOf(a);
    var conv=a.currency!==base?'<span class="tiny muted" style="display:block">≈ '+esc(fmtMoney(convert(bal,a.currency,base),base))+"</span>":"";
    var main='<button class="listrow" data-action="'+(edit?"edit-account":"account-detail")+'" data-id="'+esc(a.id)+'" '+
      'aria-label="'+(edit?"編輯帳戶 ":a.type==="loan"?"查看信用分人 ":"查看帳戶每月結餘 ")+esc(a.name)+'">'+
      '<span class="ic" style="background:'+esc(a.color||"#0e7c86")+'26">'+esc(accountIcon(a))+"</span>"+
      '<span class="grow"><b>'+esc(a.name)+'</b><span class="small muted" style="display:block">'+
        esc(a.currency)+(a.includeInAssets===false?" · 不計入資產":"")+
        (a.type==="investment"
          ?" · 交割："+(a.settlementAccountId&&accountById(a.settlementAccountId)
              ?esc(accountById(a.settlementAccountId).name):"未設定")
          :a.type==="loan"
          ?(function(){var ls=loanSummary(a);
              return " · "+statusDot("green")+" 應收 "+esc(fmtNum(ls.receivable,a.currency))+
                " · "+statusDot("red")+" 應付 "+esc(fmtNum(ls.payable,a.currency))})()
          :a.type==="travel"
          ?(function(){var ts=travelSummary(a),parts=[];
              if(ts.pendingCards.length)parts.push("待結算 "+ts.pendingCards.length+" 筆");
              if(ts.pendingRefunds.length)parts.push("待退稅 "+ts.pendingRefunds.length+" 筆");
              if(ts.advances.length)parts.push("代墊未收回 "+ts.advances.length+" 人");
              return parts.length?" · "+esc(parts.join(" · ")):""})()
          :"")+"</span></span>"+
      '<span style="text-align:right"><b class="num '+(bal<0?"neg":"")+'">'+esc(fmtMoney(bal,a.currency))+"</b>"+conv+"</span>"+
      '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+(edit?icon("edit"):icon("chevronRight"))+"</span></button>";
    /* 置頂列不給排序箭頭：它只是顯示置頂，原本排序不被動到 */
    if(!edit||pinned)return main;
    return '<div class="accrow">'+main+
      '<span class="move-btns">'+
      '<button data-action="account-move" data-id="'+esc(a.id)+'" data-dir="-1" '+(idx===0?"disabled":"")+
        ' aria-label="把 '+esc(a.name)+' 往上移">'+icon("arrowUp")+'</button>'+
      '<button data-action="account-move" data-id="'+esc(a.id)+'" data-dir="1" '+(idx===groupLen-1?"disabled":"")+
        ' aria-label="把 '+esc(a.name)+' 往下移">'+icon("arrowDown")+'</button>'+
      "</span></div>";
  }
  var pinnedCard=pinnedAcc
    ?'<section class="card travel-pin-card" aria-label="旅遊模式主要帳戶（置頂）">'+
      '<div class="acc-group-head"><span class="gname">'+icon("plane")+
      ' 旅遊模式主要帳戶</span><span class="gcount">置頂</span></div>'+
      accRow(pinnedAcc,0,1,true)+"</section>"
    :"";
  var groupCards=groupedAccounts(groupVisible).map(function(g){
    var subtotal=0,approx=false;
    g.items.forEach(function(a){
      subtotal+=convert(balOf(a),a.currency,base);
      if(a.currency!==base)approx=true;
    });
    subtotal=round2(subtotal);
    return '<section class="card" aria-label="'+esc(ACCOUNT_TYPES[g.type])+'帳戶">'+
      '<div class="acc-group-head">'+
      '<span class="gname">'+esc(ACCOUNT_TYPES[g.type])+'</span>'+
      '<span class="gcount">'+g.items.length+' 個帳戶</span>'+
      '<span class="gsum num '+(subtotal<0?"neg":"")+'">'+(approx?"≈ ":"")+esc(fmtMoney(subtotal,base))+"</span></div>"+
      g.items.map(function(a,idx){return accRow(a,idx,g.items.length)}).join("")+
      "</section>";
  }).join("");
  return '<h1 class="viewtitle">帳戶'+
    hintBtn("編輯模式：點帳戶進設定，上下箭頭調整同群組排序（旅遊模式置頂的主要帳戶不參與排序）。已封存帳戶在「設定 → 已封存帳戶」管理。","帳戶")+
    '<span class="title-actions">'+
    '<button class="btn sm" data-action="edit-account">'+icon("plus")+' 新增帳戶</button>'+
    '<button class="btn '+(edit?"":"ghost ")+'sm" data-action="account-edit-toggle" aria-pressed="'+edit+'">'+
    (edit?"完成":"編輯帳戶")+"</button></span></h1>"+
  '<div class="sumcard hero acc-net"><div class="lab">淨資產（'+esc(base)+'）</div><div class="val num">'+esc(fmtMoney(assets,base))+"</div></div>"+
  '<div class="acc-sub">'+
    '<div class="sumcard"><div class="lab">資產</div><div class="val num pos">'+esc(fmtMoney(pos,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">負債／應繳</div><div class="val num neg">'+esc(fmtMoney(negSum,base))+"</div></div></div>"+

  pinnedCard+
  (groupCards||(pinnedCard?""
    :'<section class="card"><div class="empty"><span class="big">'+icon("wallet")+'</span>這個帳本還沒有帳戶</div></section>'))+
  (!edit&&!myAccounts.some(function(a){return a.type==="travel"})
    ?'<section class="card"><div class="row" style="align-items:flex-start">'+
      '<span class="ic" style="background:var(--amber-soft)">'+icon("plane")+"</span>"+
      '<span class="grow"><b>出國旅遊錢包</b>'+
      '<span class="small muted" style="display:block;line-height:1.6">'+
      "外幣現金、刷卡待結算、退稅、代墊集中管理</span></span>"+
      '<button class="btn ghost sm" data-action="travel-new-account">新增旅遊帳戶</button>'+
      "</div></section>"
    :"");
}


/* ---------------- investment view ---------------- */
function invSummaryCards(mv,cost,unrealized,pct,currency){
  var cls=unrealized>0?"pos":unrealized<0?"neg":"";
  return '<div class="summary sum3">'+
    '<div class="sumcard"><div class="lab">股票總市值</div><div class="val num">'+
      esc(fmtMoney(mv,currency))+"</div></div>"+
    '<div class="sumcard"><div class="lab">總成本</div><div class="val num">'+
      esc(fmtMoney(cost,currency))+"</div></div>"+
    '<div class="sumcard"><div class="lab">未實現損益</div><div class="val num '+cls+'">'+
      (unrealized>0?"+":"")+esc(fmtMoney(unrealized,currency))+
      '<span class="inv-pct">'+esc(fmtPct(pct))+"</span></div></div></div>";
}
function holdingRow(acc,h){
  var cls=h.unrealized>0?"pos":h.unrealized<0?"neg":"";
  return '<button class="listrow" data-action="inv-holding" data-symbol="'+esc(h.symbol)+
    '" aria-label="查看 '+esc(h.symbol+(h.name?" "+h.name:""))+' 持股">'+
    '<span class="ic inv-ic">'+esc(h.symbol.slice(0,4))+"</span>"+
    '<span class="grow"><b>'+esc(h.symbol)+(h.name?" "+esc(h.name):"")+"</b>"+
    '<span class="small muted" style="display:block">'+fmtShares(h.shares)+" 股 · 均價 "+
      esc(fmtPrice(h.avgCost,acc.currency))+" · 現價 "+esc(fmtPrice(h.currentPrice,acc.currency))+
      "（"+esc(priceSourceLabel(h))+"）</span>"+
    '<span class="small muted" style="display:block">成本 '+esc(fmtMoney(h.cost,acc.currency))+
      "</span></span>"+
    '<span style="text-align:right"><b class="num">'+esc(fmtMoney(h.marketValue,acc.currency))+"</b>"+
    '<span class="small num '+cls+'" style="display:block">'+
      (h.unrealized>0?"+":"")+esc(fmtMoney(h.unrealized,acc.currency))+"（"+esc(fmtPct(h.unrealizedPct))+"）</span></span>"+
    '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+icon("chevronRight")+'</span></button>';
}
function tradeHistoryRow(acc,t){
  var detail="";
  if(t.kind==="buy"||t.kind==="sell"){
    detail=fmtShares(t.shares)+" 股 @ "+fmtPrice(t.price,acc.currency)+
      " · 手續費 "+fmtMoney(t.fee,acc.currency)+
      (t.kind==="sell"?" · 證交稅 "+fmtMoney(t.tax,acc.currency):"")+
      " · 交割 "+(t.settleDate||"")+" "+fmtMoney(tradeCashTotal(t),acc.currency);
  }else if(t.kind==="dividend"){
    var parts=[];
    if(+t.cashAmount>0)parts.push("現金股利 "+fmtMoney(t.cashAmount,acc.currency)+
      ((+t.fee||0)>0?" · 手續費 "+fmtMoney(t.fee,acc.currency)+
        " · 實收 "+fmtMoney(tradeCashTotal(t),acc.currency):""));
    if(+t.stockShares>0)parts.push("股票股利 "+fmtShares(t.stockShares)+" 股");
    detail=parts.join(" · ");
  }else if(t.kind==="split"){
    detail=(+t.splitFactor>=1)
      ?"每 1 股變 "+fmtShares(t.splitFactor)+" 股"
      :"每 "+fmtShares(1/(+t.splitFactor||1))+" 股合併為 1 股";
  }
  if(t.note)detail+=(detail?" · ":"")+t.note;
  return '<div class="listrow inv-trade-row">'+
    '<span class="grow"><b>'+esc(tradeKindLabel(t))+" "+esc(t.symbol)+
      (t.name?" "+esc(t.name):"")+'</b>'+
    '<span class="small muted" style="display:block">'+esc(t.tradeDate)+" · "+esc(detail)+"</span></span>"+
    '<button class="iconbtn" data-action="inv-trade-edit" data-id="'+esc(t.id)+
      '" aria-label="編輯這筆'+esc(tradeKindLabel(t))+'紀錄">'+icon("edit")+'</button>'+
    '<button class="iconbtn" data-action="inv-trade-delete" data-id="'+esc(t.id)+
      '" aria-label="刪除這筆'+esc(tradeKindLabel(t))+'紀錄">'+icon("trash")+'</button></div>';
}
function viewInvestment(){
  var base=activeLedger().baseCurrency;
  var accs=investmentAccounts(activeLedger().id);
  /* 第三層：單一持股 */
  if(ui.investAccountId&&ui.investSymbol){
    var acc3=accountById(ui.investAccountId);
    if(acc3){
      var sum3=computeHoldings(acc3);
      var h=sum3.holdings.filter(function(x){return x.symbol===ui.investSymbol})[0];
      if(h){
        var cls3=h.unrealized>0?"pos":h.unrealized<0?"neg":"";
        var history=h.trades.slice().reverse().map(function(t){
          return tradeHistoryRow(acc3,t)}).join("");
        return '<h1 class="viewtitle">'+
          '<button class="btn ghost sm" data-action="inv-back-holdings" style="margin-left:0" '+
            'aria-label="回到持股列表">'+icon("chevronLeft")+' 持股</button>'+
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
            esc(h.symbol)+(h.name?" "+esc(h.name):"")+"</span></h1>"+
        '<p class="small muted" style="margin:0 2px 10px">'+esc(accountIcon(acc3))+" "+
          esc(acc3.name)+" · "+esc(acc3.currency)+"</p>"+
        '<div class="summary sum3">'+
          '<div class="sumcard"><div class="lab">持有股數</div><div class="val num">'+
            fmtShares(h.shares)+" 股</div></div>"+
          '<div class="sumcard"><div class="lab">市值</div><div class="val num">'+
            esc(fmtMoney(h.marketValue,acc3.currency))+"</div></div>"+
          '<div class="sumcard"><div class="lab">總成本</div><div class="val num">'+
            esc(fmtMoney(h.cost,acc3.currency))+"</div></div></div>"+
        '<section class="card"><div class="inv-stats">'+
          "<span>平均成本<b class=\"num\">"+esc(fmtPrice(h.avgCost,acc3.currency))+"</b></span>"+
          "<span>目前現價<b class=\"num\">"+esc(fmtPrice(h.currentPrice,acc3.currency))+"</b></span>"+
          '<span>未實現損益<b class="num '+cls3+'">'+
            (h.unrealized>0?"+":"")+esc(fmtMoney(h.unrealized,acc3.currency))+
            "（"+esc(fmtPct(h.unrealizedPct))+"）</b></span>"+
          '<span>已實現損益<b class="num '+(h.realized>0?"pos":h.realized<0?"neg":"")+'">'+
            (h.realized>0?"+":"")+esc(fmtMoney(h.realized,acc3.currency))+"</b></span>"+
          "<span>累計股息（實收）<b class=\"num\">"+esc(fmtMoney(h.dividends,acc3.currency))+
            (h.dividendFees?"<small class=\"muted\"> 已扣手續費 "+
              esc(fmtMoney(h.dividendFees,acc3.currency))+"</small>":"")+"</b></span>"+
          "</div>"+
          '<div class="inv-price-row"><div class="field" style="flex:1;margin:0">'+
            fieldHead("invCurrentPrice","更新現價（"+esc(acc3.currency)+"）",
              "目前是"+priceSourceLabel(h)+"價。"+
              (h.priceSource==="auto"?"排程自動更新，手動改也可以，下一個收盤價會再覆蓋。":"手動填的現價會用來計算市值與未實現損益。"))+
            '<input id="invCurrentPrice" type="text" inputmode="none" readonly data-calc '+
              'data-calc-title="更新現價" value="'+
              esc(h.currentPrice||"")+'" aria-label="更新現價（點按用計算機輸入）"></div>'+
            '<button class="btn" data-action="inv-price-save">更新市值</button></div>'+
          "</section>"+
        '<div class="inv-actions">'+
          '<button class="btn" data-action="inv-trade-new" data-kind="buy">買進</button>'+
          '<button class="btn coral" data-action="inv-trade-new" data-kind="sell">賣出</button>'+
          '<button class="btn ghost" data-action="inv-trade-new" data-kind="dividend">股息</button>'+
          '<button class="btn ghost" data-action="inv-trade-new" data-kind="split">分割股票</button>'+
          "</div>"+
        '<section class="card"><h2>交易紀錄</h2>'+
          (history||'<div class="empty">還沒有紀錄</div>')+"</section>";
      }
    }
    ui.investSymbol=null;
  }
  /* 第二層：某投資帳戶的持股列表（右下懸浮加號買股票） */
  if(ui.investAccountId){
    var acc2=accountById(ui.investAccountId);
    if(acc2&&accountTypeKey(acc2)==="investment"&&!acc2.archived){
      var sum2=computeHoldings(acc2);
      var settle2=acc2.settlementAccountId?accountById(acc2.settlementAccountId):null;
      var openRows=sum2.open.map(function(h){return holdingRow(acc2,h)}).join("");
      var closedRows=sum2.closed.map(function(h){
        return '<button class="listrow" data-action="inv-holding" data-symbol="'+esc(h.symbol)+
          '" aria-label="查看已出清 '+esc(h.symbol)+' 紀錄">'+
          '<span class="ic inv-ic" style="opacity:.55">'+esc(h.symbol.slice(0,4))+"</span>"+
          '<span class="grow"><b>'+esc(h.symbol)+(h.name?" "+esc(h.name):"")+"</b>"+
          '<span class="small muted" style="display:block">已出清 · 已實現 '+
            (h.realized>0?"+":"")+esc(fmtMoney(h.realized,acc2.currency))+
            (h.dividends?" · 股息 "+esc(fmtMoney(h.dividends,acc2.currency)):"")+"</span></span>"+
          '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+icon("chevronRight")+'</span></button>';
      }).join("");
      return '<h1 class="viewtitle">'+
        '<button class="btn ghost sm" data-action="inv-back" style="margin-left:0" '+
          'aria-label="回到投資帳戶列表">'+icon("chevronLeft")+' 投資</button>'+
        '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
          esc(accountIcon(acc2))+" "+esc(acc2.name)+"</span>"+
        '<span class="title-actions"><button class="btn ghost sm" data-action="edit-account" '+
          'data-id="'+esc(acc2.id)+'">編輯帳戶</button></span></h1>'+
      invSummaryCards(sum2.marketValue,sum2.cost,sum2.unrealized,sum2.unrealizedPct,acc2.currency)+
      '<p class="small muted" style="margin:0 2px 10px">交割帳戶：'+
        (settle2?esc(accountIcon(settle2))+" "+esc(settle2.name):"未設定")+
        (acc2.settlementAccountNo?" · 交割帳號末四碼 "+esc(String(acc2.settlementAccountNo).slice(-4)):"")+
        " · 已實現 "+(sum2.realized>0?"+":"")+esc(fmtMoney(sum2.realized,acc2.currency))+
        " · 累計股息 "+esc(fmtMoney(sum2.dividends,acc2.currency))+"</p>"+
      '<section class="card"><h2>目前持股（'+sum2.open.length+" 檔）</h2>"+
        (openRows||'<div class="empty"><span class="big">'+icon("trend")+'</span>還沒有持股</div>')+
        "</section>"+
      (closedRows?'<section class="card"><h2>已出清</h2>'+closedRows+"</section>":"")+
      '<button class="inv-fab" data-action="inv-trade-new" data-kind="buy" '+
        'aria-label="買股票">'+icon("plus")+'</button>';
    }
    ui.investAccountId=null;
  }
  /* 第一層：總市值／總成本＋所有投資帳戶 */
  var totalMv=0,totalCost=0;
  var rows=accs.map(function(a){
    var s=computeHoldings(a);
    totalMv+=convert(s.marketValue,a.currency,base);
    totalCost+=convert(s.cost,a.currency,base);
    var settle=a.settlementAccountId?accountById(a.settlementAccountId):null;
    var cls=s.unrealized>0?"pos":s.unrealized<0?"neg":"";
    return '<button class="listrow" data-action="inv-account" data-id="'+esc(a.id)+
      '" aria-label="查看投資帳戶 '+esc(a.name)+' 持股">'+
      '<span class="ic" style="background:'+esc(a.color||"#0e7c86")+'26">'+esc(accountIcon(a))+"</span>"+
      '<span class="grow"><b>'+esc(a.name)+"</b>"+
      '<span class="small muted" style="display:block">'+esc(a.currency)+" · 持股 "+
        s.open.length+" 檔 · 交割："+(settle?esc(settle.name):"未設定")+"</span>"+
      '<span class="small muted" style="display:block">成本 '+
        esc(fmtMoney(s.cost,a.currency))+"</span></span>"+
      '<span style="text-align:right"><b class="num">'+esc(fmtMoney(s.marketValue,a.currency))+"</b>"+
      '<span class="small num '+cls+'" style="display:block">'+
        (s.unrealized>0?"+":"")+esc(fmtMoney(s.unrealized,a.currency))+
        "（"+esc(fmtPct(s.unrealizedPct))+"）</span></span>"+
      '<span aria-hidden="true" style="flex:none;color:var(--muted)">'+icon("chevronRight")+'</span></button>';
  }).join("");
  totalMv=round2(totalMv);totalCost=round2(totalCost);
  var totalUnreal=round2(totalMv-totalCost);
  return '<h1 class="viewtitle">投資</h1>'+
    invSummaryCards(totalMv,totalCost,totalUnreal,
      totalCost>0?totalUnreal/totalCost*100:null,base)+
    '<div class="row wrap" style="margin:0 2px 10px"><span class="small muted grow">'+esc(autoPriceStatusText())+'</span>'+
    '<button class="btn ghost sm" data-action="inv-prices-refresh">'+icon("refresh")+' 更新股價</button></div>'+
    '<section class="card"><div class="row"><h2 class="grow">投資帳戶</h2>'+
      '<button class="btn sm" data-action="inv-new-account">'+icon("plus")+' 新增投資帳戶</button></div>'+
      (rows||'<div class="empty"><span class="big">'+icon("trend")+'</span>還沒有投資帳戶</div>')+
      "</section>";
}

/* ---------------- 股票交易編輯器 ---------------- */
var invCtx=null;
/* 交割帳戶只出現銀行：同帳本、類型是銀行的帳戶（已封存的除非正是目前選的，
   否則不出現）。帳戶編輯與股票交易共用。 */
function settlementBankOptions(ledgerId,excludeId,selectedId){
  return sortedAccounts(state.accounts.filter(function(a){
    return a.ledgerId===ledgerId&&accountTypeKey(a)==="bank"&&
      a.id!==excludeId&&(!a.archived||a.id===selectedId);
  })).map(function(a){
    return '<option value="'+esc(a.id)+'"'+(a.id===selectedId?" selected":"")+">"+
      esc(accountIcon(a))+" "+esc(a.name)+"（銀行 · "+esc(a.currency)+"）</option>";
  }).join("");
}
function settlementOptions(acc,selectedId){
  var opts='<option value=""'+(!selectedId?" selected":"")+
    ">未設定（用投資帳戶現金，不自動扣款）</option>";
  opts+=settlementBankOptions(acc.ledgerId,acc.id,selectedId);
  return opts;
}
/* 目前設定的交割帳戶若不是同帳本銀行（舊資料），提醒儲存後會清除 */
function settlementWarningHtml(acc,selectedId){
  var cur=selectedId?accountById(selectedId):null;
  if(!cur)return "";
  if(accountTypeKey(cur)==="bank"&&cur.ledgerId===acc.ledgerId)return "";
  return '<p class="small" style="margin:0 0 10px;color:var(--coral)">'+icon("alert")+' 目前交割帳戶「'+
    esc(cur.name)+'」不是這個帳本的銀行帳戶，交割帳戶現在只選銀行；'+
    "儲存後會改成未設定，請改選一個銀行帳戶。</p>";
}
function openStockTradeEditor(kind,accountId,symbol,tradeId){
  var acc=accountById(accountId);
  if(!acc)return;
  var t=tradeId?(state.investments||[]).filter(function(x){return x.id===tradeId})[0]:null;
  if(t){kind=t.kind;symbol=t.symbol}
  invCtx={kind:kind,accountId:accountId,symbol:symbol||null,tradeId:tradeId||null,
    feeEdited:!!t,taxEdited:!!t,settleEdited:!!t,fromDetail:!!ui.investSymbol};
  var today=todayStr();
  var title=(t?"編輯":"")+(kind==="buy"?"買進股票":kind==="sell"?"賣出股票":
    kind==="dividend"?"股息":"分割股票");
  var head="<h2>"+esc(title)+" · "+esc(acc.name)+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>';
  var symField='<div class="grid2"><div class="field">'+fieldHead("invSymbol","股票代號",
      "例如台股 2330、美股 AAPL。台股代號會自動對到收盤價排程。")+
    '<input id="invSymbol" value="'+esc(t?t.symbol:(symbol||""))+
    '" placeholder="例如：2330" autocomplete="off" style="text-transform:uppercase"></div>'+
    '<div class="field">'+fieldHead("invName","股票名稱（選填）","例如：台積電。")+
    '<input id="invName" value="'+esc(t?t.name||"":holdingNameOf(acc,symbol))+
    '" placeholder="例如：台積電"></div></div>';
  var noteField='<div class="field"><label for="invNote">備註（選填）</label>'+
    '<input id="invNote" value="'+esc(t?t.note||"":"")+'"></div>';
  var actions='<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn" data-action="inv-trade-save">儲存</button></div>';
  var html=head+settlementWarningHtml(acc,t?t.settlementAccountId:acc.settlementAccountId);
  if(kind==="buy"||kind==="sell"){
    var tradeDate=t?t.tradeDate:today;
    html+=symField+
    '<div class="grid2"><div class="field"><label for="invTradeDate">成交日</label>'+
      '<input id="invTradeDate" type="date" value="'+esc(tradeDate)+'"></div>'+
      '<div class="field">'+fieldHead("invSettleDate","交割日",
        "成交日 +2 個營業日，自動跳過週六日與「設定 → 投資設定」的假日清單；遇到國定假日也可以直接改交割日。交割那天才從交割帳戶扣款／入帳。")+
      '<input id="invSettleDate" type="date" value="'+
        esc(t?t.settleDate:settlementDateOf(tradeDate))+'"></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("invShares","股數","例如：1000 股。零股也可以填小數。")+
      '<input id="invShares" type="number" step="any" min="0" inputmode="decimal" value="'+
        esc(t?t.shares:"")+'" placeholder="例如：1000"></div>'+
      '<div class="field">'+fieldHead("invPrice","價格（"+esc(acc.currency)+"）","每股成交價。")+
      '<input id="invPrice" type="text" inputmode="none" readonly data-calc data-calc-title="價格" '+
        'aria-label="價格（點按用計算機輸入）" value="'+
        esc(t?t.price:"")+'" placeholder="每股成交價"></div></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("invFee","手續費",
        "依帳戶設定自動計算（成交金額 × 費率 × 折扣倍率），也可以手動改成實際金額。")+
      '<input id="invFee" type="text" inputmode="none" readonly data-calc data-calc-title="手續費" '+
        'aria-label="手續費（點按用計算機輸入）" value="'+
        esc(t?t.fee:"")+'"></div>'+
      (kind==="sell"
        ?'<div class="field">'+fieldHead("invTax","證交稅","賣出才有，依設定自動計算，也可以手動改。")+
          '<input id="invTax" type="text" inputmode="none" readonly data-calc data-calc-title="證交稅" '+
            'aria-label="證交稅（點按用計算機輸入）" value="'+
            esc(t?t.tax:"")+'"></div>'
        :'<div class="field"><label>手續費運算</label>'+
          '<button class="btn ghost" style="width:100%;height:46px" data-action="inv-recalc-fee">依設定重新計算</button></div>')+
      "</div>"+
    (kind==="sell"
      ?'<p style="margin:-4px 0 10px"><button class="btn ghost sm" '+
        'data-action="inv-recalc-fee">依設定重新計算手續費與證交稅</button></p>':"")+
    '<div class="field">'+fieldHead("invSettlement","交割帳戶（銀行）",
      "交割日扣款／入帳的銀行帳戶。未設定就用投資帳戶裡的現金，不自動扣款。")+
      '<select id="invSettlement">'+
        settlementOptions(acc,t?t.settlementAccountId:acc.settlementAccountId)+"</select></div>"+
    '<p class="small" id="invSummary" style="margin:0 0 10px;line-height:1.7"></p>'+
    noteField+actions;
  }else if(kind==="dividend"){
    html+=symField+
    '<div class="field"><label for="invTradeDate">股息發放日</label>'+
      '<input id="invTradeDate" type="date" value="'+esc(t?t.tradeDate:today)+'"></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("invCashDividend",
        "現金股利總額（"+esc(acc.currency)+"）",
        "沒有就留空。實收淨額（股利－手續費）會記一筆股息收入到入帳帳戶，並從這檔股票的總成本扣除，平均成本跟著降低。")+
      '<input id="invCashDividend" type="text" inputmode="none" readonly data-calc '+
        'data-calc-title="現金股利總額" aria-label="現金股利總額（點按用計算機輸入）" value="'+
        esc(t?t.cashAmount||"":"")+'" placeholder="沒有就留空"></div>'+
      '<div class="field">'+fieldHead("invStockDividend","股票股利股數",
        "沒有就留空。股票股利只增加股數，總成本不變、平均成本降低。")+
      '<input id="invStockDividend" type="number" step="any" min="0" inputmode="decimal" value="'+
        esc(t?t.stockShares||"":"")+'" placeholder="沒有就留空"></div></div>'+
    '<div class="field">'+fieldHead("invDividendFee","股息手續費（"+esc(acc.currency)+"）",
        "匯費等，從現金股利扣除。沒有就留空，例如：10。")+
      '<input id="invDividendFee" type="text" inputmode="none" readonly data-calc '+
        'data-calc-title="股息手續費" aria-label="股息手續費（點按用計算機輸入）" value="'+
        esc(t&&+t.fee?+t.fee:"")+'" placeholder="沒有就留空，例如：10"></div>'+
    '<div class="field">'+fieldHead("invSettlement","現金股利入帳帳戶（銀行）",
      "現金股利實收淨額入帳到這個銀行帳戶，並記一筆股息收入。")+
      '<select id="invSettlement">'+
        settlementOptions(acc,t?t.settlementAccountId:acc.settlementAccountId)+"</select></div>"+
    '<p class="small" id="invSummary" style="margin:0 0 10px;line-height:1.7"></p>'+
    noteField+actions;
  }else if(kind==="split"){
    var mode=t?(+t.splitFactor>=1?"split":"merge"):"split";
    var ratio=t?(mode==="split"?+t.splitFactor:1/(+t.splitFactor||1)):"";
    html+=symField+
    '<div class="field"><label for="invTradeDate">生效日</label>'+
      '<input id="invTradeDate" type="date" value="'+esc(t?t.tradeDate:today)+'"></div>'+
    '<div class="grid2"><div class="field">'+fieldHead("invSplitMode","方式",
      "分割：1 股變多股。合併：多股變 1 股。分割／合併只調整股數，總成本不變。")+
      '<select id="invSplitMode">'+
      '<option value="split"'+(mode==="split"?" selected":"")+">股票分割（1 股變多股）</option>"+
      '<option value="merge"'+(mode==="merge"?" selected":"")+">股票合併（多股變 1 股）</option>"+
      "</select></div>"+
      '<div class="field"><div class="field-head"><label for="invSplitRatio" id="invSplitRatioLabel">'+
        (mode==="split"?"每 1 股變幾股":"每幾股合併為 1 股")+"</label>"+
        hintBtn("例如 1 股分割成 2 股就填 2；10 股合併成 1 股就填 10。","比例")+"</div>"+
      '<input id="invSplitRatio" type="number" step="any" min="0" inputmode="decimal" value="'+
        esc(ratio)+'" placeholder="例如：2"></div></div>'+
    '<p class="small" id="invSummary" style="margin:0 0 10px;line-height:1.7"></p>'+
    noteField+actions;
  }
  openModal(html);
  updateInvForm();
}
function holdingNameOf(acc,symbol){
  if(!acc||!symbol)return "";
  var h=computeHoldings(acc).holdings.filter(function(x){return x.symbol===symbol})[0];
  return h?h.name||"":"";
}
function invFormVal(id){var el=document.getElementById(id);return el?el.value:""}
function updateInvForm(changedId){
  if(!invCtx)return;
  var acc=accountById(invCtx.accountId);
  if(!acc)return;
  if(changedId==="invFee")invCtx.feeEdited=true;
  if(changedId==="invTax")invCtx.taxEdited=true;
  if(changedId==="invSettleDate")invCtx.settleEdited=true;
  if(changedId==="invTradeDate"&&!invCtx.settleEdited){
    var sd=document.getElementById("invSettleDate");
    if(sd)sd.value=settlementDateOf(invFormVal("invTradeDate"));
  }
  var summary=document.getElementById("invSummary");
  if(invCtx.kind==="buy"||invCtx.kind==="sell"){
    var shares=parseFloat(invFormVal("invShares"))||0;
    var price=parseFloat(invFormVal("invPrice"))||0;
    var amount=shares*price;
    var cfg=feeConfigForAccount(acc);
    var side=invCtx.kind==="buy"?cfg.buy:cfg.sell;
    var feeEl=document.getElementById("invFee");
    if(feeEl&&!invCtx.feeEdited)
      feeEl.value=amount>0?calcStockFee(amount,side,acc.currency):"";
    var taxEl=document.getElementById("invTax");
    if(taxEl&&!invCtx.taxEdited)
      taxEl.value=amount>0?calcStockTax(amount,cfg.sell,acc.currency):"";
    if(summary){
      var fee=parseFloat(invFormVal("invFee"))||0;
      var tax=parseFloat(invFormVal("invTax"))||0;
      var total=invCtx.kind==="buy"?amount+fee:amount-fee-tax;
      summary.innerHTML=amount>0
        ?"成交金額 <b class=\"num\">"+esc(fmtMoney(amount,acc.currency))+"</b>"+
          " · 手續費 <b class=\"num\">"+esc(fmtMoney(fee,acc.currency))+"</b>"+
          (invCtx.kind==="sell"?" · 證交稅 <b class=\"num\">"+esc(fmtMoney(tax,acc.currency))+"</b>":"")+
          "<br>"+(invCtx.kind==="buy"?"交割應付":"交割應收")+
          " <b class=\"num\">"+esc(fmtMoney(total,acc.currency))+"</b>"+
          (invFormVal("invSettleDate")?"（"+esc(invFormVal("invSettleDate"))+" 交割）":"")
        :"填入股數與價格後，手續費會依這個帳戶的設定自動計算。";
    }
  }else if(invCtx.kind==="dividend"){
    if(summary){
      var cash=parseFloat(invFormVal("invCashDividend"))||0;
      var dfee=parseFloat(invFormVal("invDividendFee"))||0;
      var stockSh=parseFloat(invFormVal("invStockDividend"))||0;
      if(cash>0){
        summary.innerHTML="現金股利 <b class=\"num\">"+esc(fmtMoney(cash,acc.currency))+"</b>"+
          (dfee>0?" －手續費 <b class=\"num\">"+esc(fmtMoney(dfee,acc.currency))+"</b>":"")+
          "<br>實收 <b class=\"num\">"+esc(fmtMoney(cash-dfee,acc.currency))+"</b>"+
          "，將從總成本扣除這筆實收金額"+
          (stockSh>0?"；股票股利 "+fmtShares(stockSh)+" 股只增加股數":"")+"。";
      }else if(stockSh>0){
        summary.textContent="股票股利 "+fmtShares(stockSh)+" 股：只增加股數，總成本不變、平均成本降低。";
      }else summary.textContent="填入現金股利後，會預覽扣除手續費後的實收與成本影響。";
    }
  }else if(invCtx.kind==="split"){
    var mode=invFormVal("invSplitMode")||"split";
    var label=document.getElementById("invSplitRatioLabel");
    if(label)label.textContent=mode==="split"?"每 1 股變幾股":"每幾股合併為 1 股";
    var ratio=parseFloat(invFormVal("invSplitRatio"))||0;
    var symbol=invFormVal("invSymbol").trim().toUpperCase();
    var h=computeHoldings(acc).holdings.filter(function(x){return x.symbol===symbol})[0];
    if(summary){
      if(h&&ratio>0){
        var factor=mode==="split"?ratio:1/ratio;
        summary.innerHTML="目前持有 <b class=\"num\">"+fmtShares(h.shares)+
          " 股</b>，調整後約 <b class=\"num\">"+fmtShares(h.shares*factor)+" 股</b>"+
          "，總成本維持 "+esc(fmtMoney(h.cost,acc.currency))+"。";
      }else summary.textContent="填入比例後會預覽調整後的股數。";
    }
  }
}
function saveStockTrade(){
  if(!invCtx)return;
  var acc=accountById(invCtx.accountId);
  if(!acc){toast("找不到投資帳戶");return}
  var kind=invCtx.kind;
  var symbol=invFormVal("invSymbol").trim().toUpperCase();
  if(!symbol){toast("請輸入股票代號");return}
  var tradeDate=invFormVal("invTradeDate");
  if(!tradeDate){toast("請選擇日期");return}
  var existing=invCtx.tradeId
    ?(state.investments||[]).filter(function(x){return x.id===invCtx.tradeId})[0]:null;
  var trade={
    id:existing?existing.id:uid("stk"),
    accountId:acc.id,kind:kind,symbol:symbol,
    name:invFormVal("invName").trim(),
    tradeDate:tradeDate,note:invFormVal("invNote").trim(),
    ledgerId:existing?existing.ledgerId:(acc.ledgerId||activeLedger().id),
    createdAt:existing?existing.createdAt:Date.now(),
    updatedAt:Date.now()
  };
  if(kind==="buy"||kind==="sell"){
    trade.shares=parseFloat(invFormVal("invShares"));
    trade.price=parseFloat(invFormVal("invPrice"));
    trade.fee=parseFloat(invFormVal("invFee"))||0;
    trade.tax=kind==="sell"?(parseFloat(invFormVal("invTax"))||0):0;
    trade.settleDate=invFormVal("invSettleDate")||settlementDateOf(tradeDate);
    trade.settlementAccountId=invFormVal("invSettlement")||null;
    if(!(trade.shares>0)){toast("請輸入大於 0 的股數");return}
    if(!(trade.price>0)){toast("請輸入大於 0 的價格");return}
    if(trade.fee<0||trade.tax<0){toast("手續費與證交稅不能是負數");return}
    if(trade.settleDate<tradeDate){toast("交割日不能早於成交日");return}
  }else if(kind==="dividend"){
    trade.cashAmount=parseFloat(invFormVal("invCashDividend"))||0;
    trade.stockShares=parseFloat(invFormVal("invStockDividend"))||0;
    trade.fee=parseFloat(invFormVal("invDividendFee"))||0;
    trade.settlementAccountId=invFormVal("invSettlement")||null;
    if(trade.cashAmount<0||trade.stockShares<0||trade.fee<0){
      toast("股利與手續費不能是負數");return}
    if(!(trade.cashAmount>0)&&!(trade.stockShares>0)){
      toast("請填現金股利或股票股利股數");return}
    if(trade.fee>0&&!(trade.cashAmount>0)){
      toast("股息手續費是從現金股利扣除的，請連同現金股利一起填");return}
    if(trade.fee>trade.cashAmount){
      toast("股息手續費不能大於現金股利");return}
  }else if(kind==="split"){
    var mode=invFormVal("invSplitMode")||"split";
    var ratio=parseFloat(invFormVal("invSplitRatio"));
    if(!(ratio>0)||ratio===1){toast("請輸入正確的分割／合併比例");return}
    trade.splitFactor=mode==="split"?ratio:1/ratio;
  }
  var others=(state.investments||[]).filter(function(x){
    return x.accountId===acc.id&&x.id!==trade.id});
  var err=validateTradeList(others.concat([trade]));
  if(err){toast(err);return}
  if(!Array.isArray(state.investments))state.investments=[];
  if(existing&&existing.kind==="split")
    adjustStoredPriceForSplit(existing.symbol,acc.currency,1/(+existing.splitFactor||1));
  if(existing){
    var idx=state.investments.indexOf(existing);
    state.investments[idx]=trade;
  }else state.investments.push(trade);
  syncTradeTx(trade);
  if(kind==="buy"||kind==="sell"){
    /* 成交價帶入現價，但編輯舊交易時不要蓋掉比較新的收盤價／手動價 */
    var tradeAsOf=Date.parse(trade.tradeDate+"T13:30:00+08:00")||Date.now();
    var prevPrice=storedStockPrice(symbol,acc.currency);
    if(!prevPrice||tradeAsOf>=(+prevPrice.asOf||+prevPrice.updatedAt||0))
      setStoredStockPrice(symbol,acc.currency,trade.price,
        {source:"trade",priceDate:trade.tradeDate,asOf:tradeAsOf});
  }
  if(kind==="split")adjustStoredPriceForSplit(symbol,acc.currency,trade.splitFactor);
  var fromDetail=invCtx.fromDetail;
  invCtx=null;
  ui.view="investment";
  ui.investAccountId=acc.id;
  ui.investSymbol=fromDetail?symbol:null;
  closeModal();commit({scrollY:modalReturnScrollY||0});
  toast(tradeKindLabel(trade)+" "+symbol+" 已儲存"+
    ((kind==="buy"||kind==="sell")
      ?"，"+trade.settleDate+" 交割 "+fmtMoney(tradeCashTotal(trade),acc.currency)
      :kind==="dividend"&&tradeCashTotal(trade)>0
        ?"，實收 "+fmtMoney(tradeCashTotal(trade),acc.currency)+" 已從總成本扣除":""));
}
function deleteStockTrade(tradeId){
  var trade=(state.investments||[]).filter(function(x){return x.id===tradeId})[0];
  if(!trade)return;
  confirmModal("刪除這筆紀錄？",
    "要刪除「"+tradeKindLabel(trade)+" "+trade.symbol+"」（"+trade.tradeDate+
    "）嗎？同步的交割／股息記帳紀錄也會一起刪除，無法復原。",
    "刪除",function(){
      var others=(state.investments||[]).filter(function(x){
        return x.accountId===trade.accountId&&x.id!==trade.id});
      var err=validateTradeList(others);
      if(err){toast("不能刪除："+err);return}
      if(trade.kind==="split"){
        var tradeAcc=accountById(trade.accountId);
        if(tradeAcc)adjustStoredPriceForSplit(trade.symbol,tradeAcc.currency,
          1/(+trade.splitFactor||1));
      }
      state.investments=state.investments.filter(function(x){return x.id!==trade.id});
      state.transactions=state.transactions.filter(function(t){
        return t.investmentTradeId!==trade.id});
      commit({keepScroll:true});toast("已刪除");
    },true);
}
/* 手續費欄位組（設定/投資設定與帳戶自訂共用） */
function feeFieldsHtml(prefix,cfg){
  function sideHtml(sideKey,title,side,withTax){
    var p=prefix+sideKey;
    return '<h3 class="muted muted-title" style="margin:14px 0 8px">'+title+
      hintBtn(title+"：手續費＝成交金額 × 費率 × 折扣倍率，再依小數處理取整數，不低於最低手續費。"+
        (withTax?"賣出另外加證交稅（成交金額 × 證交稅率）。":""),title)+"</h3>"+
    '<div class="grid2">'+
    '<div class="field">'+fieldHead(p+"Rate","手續費率（%）",
      "台股一般手續費率 0.1425%，就填 0.1425。")+
      '<input id="'+p+'Rate" type="number" step="any" min="0" inputmode="decimal" aria-label="'+title+'手續費率百分比" value="'+
        esc(side.ratePct)+'"></div>'+
    '<div class="field">'+fieldHead(p+"Discount","折扣倍率",
      "券商折扣，例如六折填 0.6、28 折填 0.28、沒有折扣填 1。")+
      '<input id="'+p+'Discount" type="number" step="any" min="0" inputmode="decimal" aria-label="'+title+'折扣倍率" value="'+
        esc(side.discount)+'"></div>'+
    '<div class="field">'+fieldHead(p+"MinFee","最低手續費",
      "算出來比這個低就收這個金額。例如台股常見最低 20 元、零股 1 元。")+
      '<input id="'+p+'MinFee" type="text" inputmode="none" readonly data-calc '+
        'data-calc-title="'+title+'最低手續費" aria-label="'+title+'最低手續費（點按用計算機輸入）" value="'+
        esc(side.minFee)+'"></div>'+
    '<div class="field">'+fieldHead(p+"Rounding","小數處理",
      "手續費算出小數時怎麼取整數：無條件捨去、四捨五入或無條件進位，照你的券商規則選。")+
      '<select id="'+p+'Rounding" aria-label="'+title+'小數處理">'+
      [["floor","無條件捨去"],["round","四捨五入"],["ceil","無條件進位"]].map(function(o){
        return '<option value="'+o[0]+'"'+(side.rounding===o[0]?" selected":"")+">"+o[1]+"</option>";
      }).join("")+"</select></div>"+
    (withTax
      ?'<div class="field">'+fieldHead(p+"TaxRate","證交稅率（%）",
          "台股一般 0.3% 就填 0.3，ETF 是 0.1%。")+
        '<input id="'+p+'TaxRate" type="number" step="any" min="0" inputmode="decimal" aria-label="賣出證交稅率百分比" value="'+
          esc(side.taxRatePct)+'"></div>'
      :"")+
    "</div>";
  }
  return sideHtml("Buy","買入計算方式",cfg.buy,false)+
         sideHtml("Sell","賣出計算方式",cfg.sell,true);
}
function readFeeFields(prefix){
  function side(sideKey,withTax){
    var p=prefix+sideKey;
    var out={
      ratePct:parseFloat(invFormVal(p+"Rate")),
      discount:parseFloat(invFormVal(p+"Discount")),
      minFee:parseFloat(invFormVal(p+"MinFee")),
      rounding:invFormVal(p+"Rounding")
    };
    if(withTax)out.taxRatePct=parseFloat(invFormVal(p+"TaxRate"));
    var bad=Object.keys(out).some(function(k){
      return k!=="rounding"&&(!(out[k]>=0)||!isFinite(out[k]))});
    return bad?null:out;
  }
  var buy=side("Buy",false),sell=side("Sell",true);
  if(!buy||!sell)return null;
  return normalizeFeeConfig({buy:buy,sell:sell});
}

/* ---------------- budgets view ---------------- */
function viewBudgets(){
  var ledger=activeLedger(),base=ledger.baseCurrency,ym=currentPeriodKey();
  var tot=monthTotals(ledger.id,ym);
  var dim=periodLength(ym);
  var elapsed=Math.max(1,Math.min(dim,
    Math.round((parseDate(todayStr())-parseDate(periodRange(ym).start))/86400000)+1));
  var dailyAvg=tot.expense/elapsed;
  var projected=dailyAvg*dim;
  var list=state.budgets.filter(function(b){return b.ledgerId===ledger.id});
  var bRange=periodRange(ym);
  var periodTx=ledgerTx(ledger.id).filter(function(tx){
    return tx.type==="expense"&&tx.date>=bRange.start&&tx.date<=bRange.end});
  /* 一次掃描彙總：每列同時計入自己的分類與大類別（大類別預算涵蓋小類別），
     之後每列預算直接查表，不再逐列重掃 */
  var spentByCat={},spentTotal=0;
  periodTx.forEach(function(tx){
    txSplitRows(tx).forEach(function(row){
      var amt=txRowBaseAmount(tx,row);
      spentTotal+=amt;
      if(row.categoryId){
        spentByCat[row.categoryId]=(spentByCat[row.categoryId]||0)+amt;
        var rowCat=categoryById(row.categoryId);
        if(rowCat&&rowCat.parentId)
          spentByCat[rowCat.parentId]=(spentByCat[rowCat.parentId]||0)+amt;
      }
    });
  });
  function spentOf(catId){
    return round2(catId?(spentByCat[catId]||0):spentTotal);
  }
  function budgetFor(catId){
    return list.filter(function(b){return (b.categoryId||null)===(catId||null)})[0]||null;
  }
  /* level：total 每月總預算／parent 大類別／child 小類別（縮排在大類別底下）／
     extra 不在上面清單裡的舊預算（標題顯示完整路徑） */
  function budgetRow(cat,budget,level){
    var catId=cat?cat.id:null;
    var spent=spentOf(catId);
    var titleHtml=!cat?icon("target")+" 每月總預算"
      :esc(cat.icon+" "+(level==="extra"?categoryPathLabel(cat):cat.name));
    var head='<span class="budget-row-head"><b class="grow">'+titleHtml+"</b>"+
      (budget
        ?'<span class="num small"><b>'+esc(fmtMoney(spent,base))+"</b> / "+esc(fmtMoney(budget.amount,base))+"</span>"
        :'<span class="budget-unset">未設定</span>')+
      '<span aria-hidden="true" style="color:var(--muted)">'+icon("edit")+'</span></span>';
    var body;
    if(budget){
      var pct=budget.amount>0?spent/budget.amount*100:0;
      body='<span class="progress'+(pct>100?" over":pct>=80?" warn":"")+'" style="margin-top:9px;display:block"><i style="width:'+Math.min(100,pct)+'%"></i></span>'+
        '<span class="small '+(pct>100?"neg":"muted")+'" style="margin:7px 0 0;display:block">'+
        (pct>100?"已超支 "+esc(fmtMoney(spent-budget.amount,base)):"還剩 "+esc(fmtMoney(budget.amount-spent,base)))+
        " · 已用 "+Math.round(pct)+"%</span>";
    }else{
      body='<span class="small muted" style="margin:7px 0 0;display:block">本期已花 '+
        esc(fmtMoney(spent,base))+"</span>";
    }
    return '<button class="budget-row'+(level==="child"?" budget-row-child"
        :level==="parent"?" budget-row-parent":"")+'" data-action="edit-budget"'+
      (budget?' data-id="'+esc(budget.id)+'"':' data-cat="'+esc(catId||"")+'"')+
      ' aria-label="'+(budget?"編輯":"設定")+"預算："+
        esc(cat?categoryPathLabel(cat):"每月總預算")+'">'+
      head+body+"</button>";
  }
  /* 每月總預算＋全部支出大類別、以及每個大類別底下的小類別都列出來，
     沒設定的顯示「未設定」，點任一列直接設定／編輯該範圍的預算，
     不需要另外的「新增預算」按鈕。
     已封存但還留著預算的分類也照列，舊預算不會不見。 */
  var shownCatIds={};
  var rows=budgetRow(null,budgetFor(null),"total");
  parentCategories("expense").forEach(function(cat){
    var kids=childCategories(cat.id).filter(function(c){
      return c.type==="expense"&&(!c.archived||budgetFor(c.id))});
    if(cat.archived&&!budgetFor(cat.id)&&!kids.length)return;
    shownCatIds[cat.id]=true;
    rows+=budgetRow(cat,budgetFor(cat.id),"parent");
    kids.forEach(function(kid){
      shownCatIds[kid.id]=true;
      rows+=budgetRow(kid,budgetFor(kid.id),"child");
    });
  });
  list.forEach(function(b){
    if(!b.categoryId||shownCatIds[b.categoryId])return;
    var cat=categoryById(b.categoryId);
    if(cat)rows+=budgetRow(cat,b,"extra");
  });
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>預算</h1>'+
  '<div class="summary sum3">'+
    '<div class="sumcard"><div class="lab">本月已支出</div><div class="val num neg">'+esc(fmtMoney(tot.expense,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">每日平均</div><div class="val num">'+esc(fmtMoney(dailyAvg,base))+"</div></div>"+
    '<div class="sumcard"><div class="lab">月底預估</div><div class="val num">'+esc(fmtMoney(projected,base))+"</div></div></div>"+
  '<section class="card"><h2>'+esc(ledger.name)+" · 每月預算"+
  hintBtn("預算每月自動套用，本期是 "+periodLabel(ym)+"。每月總預算、全部大類別與小類別都列在下面，還沒設定的顯示「未設定」，點任一列就能設定或編輯；大類別預算涵蓋它全部的小類別，小類別也可以另外設自己的上限。","每月預算")+"</h2>"+
  rows+"</section>";
}

/* ---------------- recurring view ---------------- */
var FREQ_LABEL={daily:"每天",weekly:"每週",monthly:"每月",yearly:"每年"};
function viewRecurring(){
  var ledger=activeLedger();
  var list=state.recurring.filter(function(r){return r.ledgerId===ledger.id});
  var rows=list.map(function(r){
    var cat=categoryById(r.categoryId),acc=accountById(r.accountId),
        toAcc=accountById(r.toAccountId);
    var title=r.type==="transfer"?"轉帳":(cat?categoryPathLabel(cat):"週期收支");
    var dueDate=adjustHolidayDate(r.nextDate,r.holidayAdjust);
    var meta=[];
    meta.push(esc(FREQ_LABEL[r.frequency]||r.frequency)+
      (r.interval>1?"（每 "+r.interval+" 次）":""));
    meta.push("下次 "+esc(dueDate.slice(5))+
      (dueDate!==r.nextDate?"（原定 "+esc(r.nextDate.slice(5))+"）":""));
    if(acc)meta.push(esc(acc.name)+(r.type==="transfer"&&toAcc?" → "+esc(toAcc.name):""));
    var meta2=[];
    if(r.byPeriods){
      var done=Math.max(+r.donePeriods||0,
        state.transactions.filter(function(x){return x.recurringId===r.id}).length);
      var remain=Math.max(0,(+r.totalPeriods||0)-done);
      meta2.push(done>=(+r.totalPeriods||0)
        ?"已記滿 "+esc(r.totalPeriods)+" 期"
        :"第 "+(done+1)+" / "+esc(r.totalPeriods)+" 期 · 還剩 "+remain+" 期");
    }else if(r.endDate)meta2.push("至 "+esc(r.endDate));
    if(r.holidayAdjust&&r.holidayAdjust!=="none")
      meta2.push(esc(HOLIDAY_ADJUST_LABEL[r.holidayAdjust]||""));
    if(recurringAdvanceDays(r)>0)
      meta2.push("提前 "+recurringAdvanceDays(r)+" 天自動記");
    if(!r.active&&!(r.byPeriods&&(+r.donePeriods||0)>=(+r.totalPeriods||0)))
      meta2.push("已暫停");
    if(r.note)meta2.push(esc(r.note));
    return '<div class="rec-row'+(r.active?"":" off")+'">'+
      '<div class="rec-top">'+
        '<span class="ic">'+(r.type==="transfer"?icon("repeat"):esc(cat?cat.icon:"🧺"))+"</span>"+
        '<b class="rec-title">'+esc(title)+"</b>"+
        '<b class="num rec-amt '+(r.type==="expense"?"neg":r.type==="income"?"pos":"")+'">'+
          (r.type==="expense"?"-":r.type==="income"?"+":"")+esc(fmtMoney(r.amount,r.currency))+"</b>"+
      "</div>"+
      '<div class="rec-bottom">'+
        '<span class="rec-meta"><span>'+meta.join(" · ")+"</span>"+
        (meta2.length?'<span>'+meta2.join(" · ")+"</span>":"")+"</span>"+
        '<label class="switch" aria-label="啟用週期收支「'+esc(title)+'」"><input type="checkbox" data-change="rec-toggle" data-id="'+esc(r.id)+'"'+(r.active?" checked":"")+'><i></i></label>'+
        '<button class="iconbtn" data-action="edit-recurring" data-id="'+esc(r.id)+'" aria-label="編輯週期收支「'+esc(title)+'」">'+icon("edit")+'</button>'+
      "</div></div>";
  }).join("");
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到'+esc(navBackLabel("設定"))+'">'+icon("chevronLeft")+" "+esc(navBackLabel("設定"))+"</button>週期收支"+
  hintBtn("薪水、房租、訂閱費這類固定收支設好後，到期打開程式就會自動記帳（離線幾天也會補齊，紀錄日期是原本到期那天）；可以設定按期數結束、假日提前／順延、提前幾天自動記。列表右邊開關可以先暫停某個週期，不用刪除。","週期收支")+
  '<button class="btn sm" data-action="edit-recurring">'+icon("plus")+' 新增</button></h1>'+
  '<section class="card">'+
  (rows||'<div class="empty"><span class="big">'+icon("repeat")+'</span>還沒有週期收支</div>')+"</section>"+
  '<button class="btn ghost" data-action="rec-check">立即檢查到期項目</button>';
}

/* ---------------- manage view ---------------- */
function viewManage(){
  var ledgerRows=state.ledgers.map(function(l){
    var n=ledgerTx(l.id).length;
    return '<button class="listrow" data-action="edit-ledger" data-id="'+esc(l.id)+'">'+
      '<span class="ic" style="background:'+esc(l.color||"#0e7c86")+'26">'+esc(l.icon||"🐟")+"</span>"+
      '<span class="grow"><b>'+esc(l.name)+'</b><span class="small muted" style="display:block">基準幣別 '+esc(l.baseCurrency)+" · "+n+" 筆紀錄 · "+ledgerAccounts(l.id).length+" 個帳戶"+
      (l.id===activeLedger().id?" · 使用中":"")+"</span></span><span aria-hidden=\"true\">"+icon("chevronRight")+"</span></button>";
  }).join("");
  function catChip(c){
    return '<button class="chip" data-action="edit-category" data-id="'+esc(c.id)+'" '+(c.archived?'style="opacity:.45"':"")+">"+
      esc(c.icon)+" "+esc(c.name)+(c.archived?"（封存）":"")+"</button>";
  }
  function catGroups(type){
    var groups=parentCategories(type).map(function(p){
      var kids=childCategories(p.id);
      return '<div class="catgroup"><div class="catgroup-head">'+
        '<span aria-hidden="true">'+esc(p.icon)+'</span><span class="gname"'+(p.archived?' style="opacity:.45"':"")+">"+esc(p.name)+"</span>"+
        '<span class="gcount">'+kids.length+' 個小類別</span>'+
        '<button class="gadd" data-action="edit-category" data-parent="'+esc(p.id)+'" data-type="'+type+
          '" aria-label="在「'+esc(p.name)+'」底下新增小類別">'+icon("plus")+' 小類別</button>'+
        '<button class="gedit" data-action="edit-category" data-id="'+esc(p.id)+
          '" aria-label="編輯大類別「'+esc(p.name)+'」">編輯</button></div>'+
        (kids.length?'<div class="row wrap">'+kids.map(catChip).join("")+"</div>"
          :"")+
        "</div>";
    }).join("");
    return groups||'<p class="small muted">還沒有大類別</p>';
  }
  var rateRows=CURRENCIES.filter(function(c){return c.code!=="TWD"}).map(function(c){
    return '<div class="rate-row"><span>'+esc(c.symbol)+" "+esc(c.code)+" "+esc(c.name)+
      '</span><input type="number" step="any" min="0" data-rate="'+esc(c.code)+'" value="'+esc(state.rates[c.code])+
      '" aria-label="1 '+esc(c.code)+' 兌新台幣匯率"></div>';
  }).join("");
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>帳本與分類</h1>'+
  '<section class="card"><div class="row"><h2 class="grow">'+icon("books")+' 帳本'+
    hintBtn("日常一本、出國旅行一本，各自有基準幣別（例如日本行用 JPY），帳戶也是各自獨立的：切換帳本只會看到該帳本的帳戶與淨資產。新增帳本會先建立現金／銀行／信用卡／電子錢包／信用，之後可自行增刪；舊帳戶已依使用紀錄歸到最常使用的帳本，想調整到編輯帳戶改「所屬帳本」。","帳本")+
    '</h2><button class="btn sm" data-action="edit-ledger">'+icon("plus")+' 新增帳本</button></div>'+ledgerRows+"</section>"+
  '<section class="card"><div class="row"><h2 class="grow">'+icon("tag")+' 分類'+
    hintBtn("分兩層：大類別（例如「必要」「飲食」）底下放小類別（例如「電話網路」「午餐」）。記帳選小類別，圖表可以依大類別看花費；點小類別可以編輯或搬到別的大類別。沒有大類別的分類會放在「未分類」底下，不會自己變成大類別。","分類")+
    '</h2><button class="btn sm" data-action="edit-category">'+icon("plus")+' 新增大類別</button></div>'+
    '<h3 class="muted">支出大類別</h3>'+catGroups("expense")+
    '<h3 class="muted" style="margin-top:18px">收入大類別</h3>'+catGroups("income")+"</section>"+
  '<section class="card"><div class="row"><h2 class="grow">'+icon("exchange")+' 匯率（1 單位 = ? 新台幣）'+
    hintBtn("記外幣時用這裡的匯率換算成帳本基準幣別；也可以在記帳畫面單筆改成實際換匯匯率。改完按下方「儲存匯率」。","匯率")+
    '</h2><button class="btn ghost sm" data-action="rates-online">'+icon("globe")+' 線上更新</button></div>'+
    rateRows+'<button class="btn" style="margin-top:14px" data-action="rates-save">儲存匯率</button></section>';
}

/* ---------------- more view ---------------- */
/* ---- 全螢幕與加入主畫面 ---- */
var deferredInstallPrompt=null;
window.addEventListener("beforeinstallprompt",function(ev){
  ev.preventDefault();
  deferredInstallPrompt=ev;
});
window.addEventListener("appinstalled",function(){
  deferredInstallPrompt=null;
  toast("已加入主畫面，從桌面圖示開啟就是 App 模式囉 📲");
});
function isStandaloneApp(){
  return (window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)
    ||window.navigator.standalone===true;
}
/* ---- 離線可用狀態（service worker 在 11-events 註冊，sw.js 在網站根目錄） ---- */
var offlineCacheState="checking";
function offlineCacheStatusText(){
  if(offlineCacheState==="ready")return "離線可用已啟用";
  if(offlineCacheState==="unsupported")return "這個瀏覽器不支援離線快取";
  if(offlineCacheState==="failed")return "離線快取啟用失敗，請重新整理一次";
  if(offlineCacheState==="preview")return "離線快取會在正式網址開啟時自動啟用";
  return "離線快取準備中…";
}
function offlineCacheStatusHtml(){
  var name=offlineCacheState==="ready"?"checkCircle"
    :offlineCacheState==="failed"?"alert"
    :offlineCacheState==="unsupported"||offlineCacheState==="preview"?"info":"clock";
  var cls=name==="checkCircle"?"ic-ok":name==="alert"?"ic-alert":"ic-info";
  return icon(name,cls)+" "+esc(offlineCacheStatusText());
}
function setOfflineCacheState(s){
  offlineCacheState=s;
  var el=document.getElementById("offlineCacheStatus");
  if(el)el.innerHTML=offlineCacheStatusHtml();
}
function syncFullscreenButtons(){
  var on=!!document.fullscreenElement;
  document.querySelectorAll("[data-fs-label]").forEach(function(el){
    el.innerHTML=icon(on?"x":"expand")+(on?"離開全螢幕":"全螢幕");
  });
  document.querySelectorAll("[data-fs-btn]").forEach(function(el){
    el.innerHTML=icon(on?"x":"expand");
    el.setAttribute("aria-label",on?"離開全螢幕":"全螢幕切換");
  });
}
document.addEventListener("fullscreenchange",syncFullscreenButtons);
function fullscreenSupported(){
  var el=document.documentElement;
  return !!(el&&(el.requestFullscreen||el.webkitRequestFullscreen));
}
function isFullscreenNow(){
  return !!document.fullscreenElement||
    !!(window.matchMedia&&
      window.matchMedia("(display-mode: fullscreen)").matches);
}
/* 進全螢幕。silent=true 時失敗不跳提示（自動全螢幕用，
   不要在使用者第一次點按時跳錯誤訊息干擾操作）。 */
function enterFullscreen(silent){
  if(isFullscreenNow())return true;
  var el=document.documentElement;
  var req=el.requestFullscreen||el.webkitRequestFullscreen;
  if(!req){
    if(!silent)toast(isStandaloneApp()
      ?"目前已經是 App 模式，沒有瀏覽器工具列囉"
      :"這個瀏覽器不支援全螢幕按鈕（iPhone Safari 就是這樣），可以先「加入主畫面」再從圖示開啟，畫面會大很多 📲");
    return false;
  }
  try{
    var r=req.call(el);
    if(r&&r.catch)r.catch(function(){
      if(!silent)toast("全螢幕被瀏覽器擋下來了，加入主畫面後開啟效果一樣好 📲");
    });
    return true;
  }catch(e){
    if(!silent)toast("全螢幕被瀏覽器擋下來了，加入主畫面後開啟效果一樣好 📲");
    return false;
  }
}
function toggleFullscreen(){
  if(document.fullscreenElement){
    if(document.exitFullscreen)document.exitFullscreen();
    return;
  }
  enterFullscreen(false);
}
/* ---- 開啟時自動全螢幕（設定 → 顯示與主畫面）----
   瀏覽器規定 requestFullscreen 必須來自使用者手勢，沒辦法一打開
   就全螢幕；開啟這個設定後，第一次點按畫面任何處就自動進全螢幕。
   只觸發一次（手動離開後這次開啟不再自動進）、不 preventDefault
   不擋操作：click 先讓 App 自己的處理器跑完（本監聽器後註冊），
   再進全螢幕，點按的動作照常完成。 */
var autoFullscreenArmed=false,autoFullscreenDone=false;
function autoFullscreenEnabled(){
  return !!(state.settings&&state.settings.autoFullscreen);
}
function onAutoFullscreenClick(){
  disarmAutoFullscreen();
  autoFullscreenDone=true;
  if(autoFullscreenEnabled())enterFullscreen(true);
}
function armAutoFullscreen(){
  if(autoFullscreenArmed||autoFullscreenDone||!autoFullscreenEnabled())
    return;
  if(isFullscreenNow()||!fullscreenSupported())return;
  autoFullscreenArmed=true;
  document.addEventListener("click",onAutoFullscreenClick);
}
function disarmAutoFullscreen(){
  if(!autoFullscreenArmed)return;
  autoFullscreenArmed=false;
  document.removeEventListener("click",onAutoFullscreenClick);
}
function installApp(){
  if(isStandaloneApp()){
    toast("已經在主畫面 App 模式裡囉 📲");
    return;
  }
  if(deferredInstallPrompt){
    var p=deferredInstallPrompt;
    deferredInstallPrompt=null;
    var showInstall=p.prompt; /* BeforeInstallPromptEvent 的安裝提示 */
    showInstall.call(p);
    if(p.userChoice)p.userChoice.then(function(choice){
      if(choice&&choice.outcome!=="accepted")
        toast("沒關係，之後想加再按一次就好");
    });
    return;
  }
  var ua=navigator.userAgent||"";
  var ios=/iPhone|iPad|iPod/.test(ua)
    ||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  var android=/Android/.test(ua);
  var steps=ios
    ?"1. 用 Safari 開啟這個頁面<br>2. 點下方（或上方）的「分享」按鈕 "+icon("share")+"<br>"+
     "3. 往下滑，點「加入主畫面」<br>4. 按右上角「加入」，桌面就會出現 Fish Money 圖示"
    :android
    ?"1. 用 Chrome 開啟這個頁面<br>2. 點右上角「⋮」選單<br>"+
     "3. 點「加入主畫面」或「安裝應用程式」<br>4. 按「加入／安裝」，桌面就會出現 Fish Money 圖示"
    :"1. 用 Chrome 或 Edge 開啟這個頁面<br>2. 點網址列右邊的「安裝」圖示，"+
     "或選單裡的「儲存並分享 → 建立捷徑」<br>3. 勾選「在視窗中開啟」後建立";
  openModal("<h2>"+icon("phone")+" 加入主畫面"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<p class="small" style="line-height:2;margin:0">'+steps+"</p>"+

    '<div class="actions"><button class="btn" data-action="close-modal">知道了</button></div>');
}

function viewMore(){
  var items=[
    ["budgets","pie","預算"],
    ["recurring","repeat","週期收支"],
    ["manage","books","帳本與分類"],
    ["sync","cloud","雲端同步"],
    ["theme","palette","主題顏色"],
    ["investmentFee","trend","投資手續費設定"],
    ["sealAccount","archive","已封存帳戶"],
  ];
  var ds=dateSettings();
  var monthStartOpts="";
  for(var d=1;d<=28;d++)
    monthStartOpts+='<option value="'+d+'"'+(ds.monthStartDay===d?" selected":"")+">每月 "+d+" 日</option>";
  var weekStartOpts=[[1,"週一"],[2,"週二"],[3,"週三"],[4,"週四"],[5,"週五"],[6,"週六"],[0,"週日"]]
    .map(function(w){
      return '<option value="'+w[0]+'"'+(ds.weekStartDay===w[0]?" selected":"")+">"+w[1]+"</option>";
    }).join("");
  var adjustOpts=[["none","不調整"],["early","提前"],["late","往後"]].map(function(o){
    return '<option value="'+o[0]+'"'+(ds.monthStartAdjust===o[0]?" selected":"")+">"+o[1]+"</option>";
  }).join("");
  var curPk=currentPeriodKey();
  /* 旅遊模式：選主要帳戶（旅遊帳戶）＋開關，開啟後按＋預設用該帳戶 */
  var tmOn=travelModeOn(),tmAccId=travelModeDefaultAccountId();
  var tmAcc=tmAccId?accountById(tmAccId):null;
  var tmAccounts=travelModeAccounts();
  var tmOpts=tmAccounts.length?tmAccounts.map(function(a){
    return '<option value="'+esc(a.id)+'"'+(a.id===tmAccId?" selected":"")+">"+
      esc(accountIcon(a))+" "+esc(a.name)+"（"+esc(a.currency)+" · "+
      esc(ledgerById(a.ledgerId).name)+"）</option>";
  }).join(""):'<option value="">尚無旅遊帳戶</option>';
  var tmStatus=!tmAcc
    ?"尚無旅遊帳戶，先到「記帳 → 帳戶」新增。"
    :(tmAcc.ledgerId===activeLedger().id?""
      :"主要帳戶在「"+ledgerById(tmAcc.ledgerId).name+"」帳本，記一筆會開在那本。");
  /* 設定頁不放「匯入天天記帳」：匯入統一到雲端同步的「備份與搬移」。
     選單共 7 項，最後一項跨滿整列，格子才不會空一格。 */
  return '<h1 class="viewtitle">設定</h1><div class="menu-grid">'+
    items.map(function(i,idx){
      return '<button class="menu-item"'+(idx===items.length-1?' style="grid-column:1/-1"':"")+
        ' data-action="setting-goto" data-view="'+i[0]+'"><span class="mi">'+icon(i[1])+"</span>"+i[2]+"</button>";
    }).join("")+
    "</div>"+
    '<section class="card theme-card" style="margin-top:14px;" aria-label="旅遊模式"><h2>'+icon("planeSolid")+' 旅遊模式'+
    hintBtn("出國期間開啟：先選主要帳戶（旅遊帳戶），開啟後不切換帳本，右下角 ＋ 的預設帳戶就是該旅遊帳戶，幣別跟著帳戶走，帳戶頁也會把它置頂顯示（不改原本排序）。帳本照常在畫面上方切換。回國後回這裡關閉，＋ 就恢復原本的預設帳戶。設定會存起來，重新開啟程式還在。","旅遊模式")+"</h2>"+
    '<div class="date-setting-row"><span class="dsl"><b>開啟旅遊模式</b>'+
      hintBtn("開啟後只改 ＋ 的預設帳戶，不會切換目前帳本；關閉後恢復原本的預設帳戶。","開啟旅遊模式")+"</span>"+
      '<label class="switch" style="justify-self:end" aria-label="開啟旅遊模式">'+
      '<input type="checkbox" data-change="travel-mode-toggle"'+
      (tmOn?' checked':'')+(tmAcc?'':' disabled')+'><i></i></label></div>'+
    '<div class="date-setting-row"><span class="dsl"><b>主要帳戶（旅遊帳戶）</b>'+
      hintBtn("旅遊模式開啟時，按 ＋ 預設用這個帳戶記一筆。開啟中改選，只換預設帳戶，不切換目前帳本。","主要帳戶")+"</span>"+
      '<select data-change="travel-account-select" aria-label="旅遊模式主要帳戶"'+
      (tmAcc?'':' disabled')+'>'+tmOpts+"</select></div>"+
    (tmStatus?'<p class="small muted" style="margin:10px 2px 0">'+esc(tmStatus)+"</p>":"")+"</section>"+

    '<section class="card theme-card" style="margin-top:14px;" aria-label="日期設定"><h2>'+icon("calendar")+' 日期設定</h2>'+
    '<div class="date-setting-row"><span class="dsl"><b>月開始日</b>'+
      hintBtn("每月的統計期別從這天開始，影響帳戶每月結餘、圖表、預算與明細月份；行事曆固定自然月 1–31 日，不跟著變。選 1–28 日，每個月都有這一天。例如發薪日是 5 號，可以設每月 5 日為一期。","月開始日")+"</span>"+
      '<select data-change="date-setting" data-key="monthStartDay" aria-label="月開始日">'+monthStartOpts+"</select></div>"+
    '<div class="date-setting-row"><span class="dsl"><b>週開始日</b>'+
      hintBtn("行事曆每週第一欄是星期幾。","週開始日")+"</span>"+
      '<select data-change="date-setting" data-key="weekStartDay" aria-label="週開始日">'+weekStartOpts+"</select></div>"+
    '<div class="date-setting-row"><span class="dsl"><b>月開始日遇週末</b>'+
      hintBtn("不調整：照原日期。提前：起始日遇週六日，改到前面最後一個週五。往後：改到後面第一個週一。","月開始日遇週末")+"</span>"+
      '<select data-change="date-setting" data-key="monthStartAdjust" aria-label="月開始日遇週末調整">'+adjustOpts+"</select></div>"+
    '<p class="small muted" style="margin:8px 2px 0">目前這一期：<b>'+esc(periodLabel(curPk))+"</b></p></section>"+

    '<section class="card" aria-label="股價自動更新"><h2>'+icon("robot")+' 股價自動更新（GitHub 排程）'+
    hintBtn("排程檔要放在倉庫的 .github/workflows/update-stock-prices.yml；放好後到倉庫 Actions 頁可以手動 Run workflow 先跑一次確認。美股等非台股，把代號加進倉庫 assets/stock-symbols.json 的 symbols 清單，排程會另外抓。","股價自動更新")+"</h2>"+
    '<div class="date-setting-row"><span class="dsl"><b>開啟時自動套用收盤價</b>'+
      hintBtn("每個交易日台北時間 15:10、17:10，倉庫排程抓證交所＋櫃買中心全市場收盤價寫入 assets/prices.json，記帳本開啟時自動套用到持股。抓的是全市場，持股代號不會出現在倉庫裡，新買的台股也自動涵蓋。手動更新的現價比收盤價新時，不會被舊收盤價覆蓋。","開啟時自動套用收盤價")+"</span>"+
      '<label class="switch" aria-label="開啟時自動套用收盤價">'+
      '<input type="checkbox" data-change="auto-prices-toggle"'+
      (autoPricesEnabled()?' checked':'')+'><i></i></label></div>'+
    '<p class="small muted" style="margin:10px 2px">'+esc(autoPriceStatusText())+'</p>'+
    '<div class="row wrap">'+
    '<button class="btn ghost sm" data-action="inv-prices-refresh">'+icon("refresh")+' 立即讀取最新股價</button>'+
    '<button class="btn ghost sm" data-action="inv-download-workflow">'+icon("download")+' 下載排程檔</button>'+
    '<button class="btn ghost sm" data-action="inv-download-symbols">'+icon("download")+' 下載 stock-symbols.json</button>'+
    '</div></section>'+
    '<section class="card" aria-label="顯示與主畫面"><h2>'+icon("phone")+' 顯示與主畫面'+
    hintBtn((isStandaloneApp()
      ?"目前是從主畫面開啟的 App 模式，已經沒有瀏覽器工具列囉。"
      :"加入主畫面後，可以像 App 一樣從桌面圖示開啟，沒有瀏覽器工具列，小屋畫面更大。第一次開啟會把程式快取到裝置，之後沒網路也能打開記帳。")+
      "如果下方還是有一條舊顏色的邊，多半是舊捷徑記住了加入當時的顏色：刪掉主畫面上的舊捷徑、重新加入一次就會換新。","顯示與主畫面")+"</h2>"+
    '<p class="small muted" id="offlineCacheStatus" style="margin:0 2px 10px">'+
    offlineCacheStatusHtml()+"</p>"+
    '<div class="date-setting-row"><span class="dsl"><b>開啟時自動全螢幕</b>'+
      hintBtn("瀏覽器規定全螢幕一定要使用者點一下才能進，沒辦法一打開就全螢幕。開啟後，每次打開記帳本第一次點按畫面任何處就會自動進入全螢幕，只觸發一次、不擋操作；手動離開全螢幕後，這次開啟不會再自動進。iPhone Safari 不支援全螢幕，請改用加入主畫面。","開啟時自動全螢幕")+"</span>"+
      '<label class="switch" style="justify-self:end" aria-label="開啟時自動全螢幕">'+
      '<input type="checkbox" data-change="auto-fullscreen-toggle"'+
      (autoFullscreenEnabled()?' checked':'')+'><i></i></label></div>'+
    '<div class="row wrap">'+
    '<button class="btn" data-action="toggle-fullscreen"><span data-fs-label>'+
    (document.fullscreenElement?icon("x")+"離開全螢幕":icon("expand")+"全螢幕")+"</span></button>"+
    '<button class="btn coral" data-action="install-app">'+icon("phone")+' 加入主畫面</button>'+
    "</div></section>";
}
/* ---------------- theme view --------------- */
/** 主題顏色設定卡：預設主題用迷你畫面預覽（色票跟目前淺/深模式），
  * 自訂主色用系統選色器，挑的時候即時預覽（見 11-events 的 input 處理）。
  * */
function viewTheme(){
  var info=currentAppTheme();
  var opts=APP_THEMES.map(function(t){
    var pal=(t.forceDark||info.dark)?t.dark:t.light;
    var on=info.id===t.id;
    return '<button class="theme-opt'+(on?" on":"")+'" data-action="app-theme" data-theme="'+t.id+
      '" aria-pressed="'+on+'" aria-label="主題 '+esc(t.name)+'">'+
      '<span class="theme-preview" aria-hidden="true" style="--tp-bg:'+pal.bg+';--tp-bg2:'+pal.bg2+
        ';--tp-surface:'+pal.surface+';--tp-line:'+pal.line+';--tp-ink:'+pal.ink+
        ';--tp-primary:'+pal.teal+';--tp-accent:'+pal.accent+'">'+
        '<i class="tp-card"></i><i class="tp-line"></i><i class="tp-line2"></i>'+
        '<i class="tp-btn"></i><i class="tp-dot"></i></span>'+
      '<span class="theme-check" aria-hidden="true">'+icon("check")+'</span>'+
      "<b>"+esc(t.name)+"</b></button>";
  }).join("");
  var modes=[["system","跟隨系統"],["light","淺色"],["dark","深色"]].map(function(m){
    var on=info.mode===m[0];
    return '<button class="'+(on?"on-theme":"")+'" data-action="app-theme-mode" data-mode="'+m[0]+
      '" aria-pressed="'+on+'">'+m[1]+"</button>";
  }).join("");
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>'+icon("palette")+' 主題顏色'+
  hintBtn("設定並套用記帳畫面的顏色，設定會跟著雲端同步到其他裝置。小屋 3D 不受主題影響。","主題顏色")+"</h1>"+
  '<div class="card theme-card" aria-label="主題顏色" style="margin-top:14px">'+
    '<div class="theme-grid" role="group" aria-label="預設主題">'+opts+"</div>"+
    '<div class="theme-custom'+(info.id==="custom"?" on":"")+'" id="themeCustomRow">'+
      '<input type="color" id="appThemeColor" value="'+esc(info.color)+
        '" aria-label="自訂主色，點按開啟選色器">'+
      '<span class="grow"><span class="tc-title"><b>自訂主色</b>'+
      hintBtn("挑一個喜歡的顏色，整體自動配成一套；太亮會自動壓暗，確保文字看得清楚。","自訂主色")+"</span></span>"+
      '<span class="hex" id="appThemeColorHex">'+esc(info.color)+"</span></div>"+
    '<p class="theme-mode-label">深淺模式'+
    hintBtn("跟隨系統：依手機的淺色／深色設定。也可以固定淺色或深色。"+
      (info.id==="night"?"「夜晚深色」本身就是深色主題，切換深淺模式不會變亮；想用淺色請先選其他主題。":""),"深淺模式")+"</p>"+
    '<div class="seg" role="group" aria-label="深淺模式">'+modes+"</div>"+
    "</div>";
}

/* --------- investment fee view ------------- */
function viewInvestmentFee(){
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>'+icon("trend")+' 投資手續費設定'+
    hintBtn("買入／賣出手續費的基本計算方式：手續費＝成交金額 × 費率 × 折扣倍率，再依小數處理取整數，不低於最低手續費；賣出需再加上證交稅（成交金額 × 證交稅率）。台股一般手續費率 0.1425%、證交稅 0.3%（ETF 0.1%）。每個投資帳戶也可以在編輯帳戶時改成自訂運算方式。","投資手續費設定")+"</h1>"+
    '<div class="card theme-card" aria-label="投資手續費設定" style="margin-top:14px">'+
    feeFieldsHtml("invSet",normalizeFeeConfig(state.settings.investmentFees))+
    '<div class="field" style="margin-top:14px">'+fieldHead("invHolidays","交割假日清單（選填）",
      "一行一個日期，例如：2027-01-01、2027-02-16。交割日＝成交日＋2 個營業日，會自動跳過週六日與這份清單裡的國定假日往後順延。週期收支的假日調整也用這份清單。")+
      '<textarea id="invHolidays" placeholder="一行一個日期，例如：&#10;2027-01-01&#10;2027-02-16" '+
      'aria-label="交割假日清單，一行一個日期">'+
      esc((state.settings.settlementHolidays||[]).join("\n"))+"</textarea></div>"+
    '<button class="btn" data-action="inv-settings-save">儲存投資設定</button></div>';
}

/* --------- sealAccount view ---------------- */
function viewSealAccount(){
  var archived=sortedAccounts(ledgerAccounts(activeLedger().id).filter(function(a){return a.archived}));
  var archivedRows=archived.map(function(a){
    var bal=accountBalance(a);
    return '<div class="listrow">'+
      '<span class="ic" style="background:'+esc(a.color||"#0e7c86")+'26">'+esc(accountIcon(a))+"</span>"+
      '<span class="grow"><b>'+esc(a.name)+'</b><span class="small muted" style="display:block">'+
        esc(ACCOUNT_TYPES[accountTypeKey(a)])+" · "+esc(a.currency)+"</span></span>"+
      '<b class="num '+(bal<0?"neg":"")+'">'+esc(fmtMoney(bal,a.currency))+"</b>"+
      '<button class="btn ghost sm" data-action="unarchive-account" data-id="'+esc(a.id)+
        '" aria-label="把 '+esc(a.name)+' 移出封存">移出封存</button></div>';
  }).join("");
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>'+icon("archive")+' 已封存帳戶'+
    hintBtn("這裡是目前帳本「"+activeLedger().name+"」的封存帳戶（切換帳本可管理其他帳本的）。封存的帳戶不會出現在記帳／帳戶頁面，舊紀錄保留；要恢復使用就移出封存。","已封存帳戶")+"</h1>"+
    '<div class="card" aria-label="已封存帳戶清單" style="margin-top:14px">'+
    (archivedRows||'<p class="small muted" style="margin:0 2px">這個帳本目前沒有已封存帳戶。</p>')+
    '</div>';
}

/* ---------------- sync view ---------------- */
function syncStatusInfo(){
  if(localSaveError)return {cls:"err",text:"本機儲存失敗"};
  if(storageWritable===false)return {cls:"err",text:"無法保存資料"};
  if(syncBusy)return {cls:"busy",text:"儲存中…"};
  if(syncError)return {cls:"err",text:"同步失敗，點此查看"};
  if(accessToken){
    if(state.settings.dirty)return {cls:"dirty",text:"有未儲存變更"};
    return {cls:"ok",text:"已儲存"+(state.settings.lastSyncAt?" "+fmtTime(state.settings.lastSyncAt):"")};
  }
  if(state.settings.clientId)return {cls:"",text:"未連接雲端"};
  return {cls:"",text:"本機儲存"};
}
function updateSyncPill(){
  var pill=$("#syncPill");if(!pill)return;
  var info=syncStatusInfo();
  pill.className="syncpill "+info.cls;
  $("#syncPillText").innerHTML=icon("cloud")+esc(info.text);
}
function viewSync(){
  var s=state.settings;
  var status=accessToken
    ?(s.dirty?"已連接 Google Drive，有變更等待儲存":"已連接 Google Drive"+(s.lastSyncAt?"，上次儲存 "+fmtTime(s.lastSyncAt):""))
:"尚未連接 Google Drive（資料在本機）";
  var modeCard=function(val,title,desc,extra){
    return '<div class="radio-card"><label class="rc-main"><input type="radio" name="syncMode" value="'+val+'" aria-label="'+title+'"'+(s.syncMode===val?" checked":"")+'>'+
      "<b>"+title+"</b></label>"+(extra||"")+hintBtn(desc,title)+"</div>";
  };
  return '<h1 class="viewtitle"><button class="btn ghost sm" data-action="setting-back" style="margin-left:0" aria-label="回到設定">'+icon("chevronLeft")+' 設定</button>'+icon("cloud")+' Google 雲端同步</h1>'+
  '<section class="card"><h2>同步狀態'+
    hintBtn("帳本資料會存成你 Google Drive 裡的一個檔案（"+DRIVE_FILE_NAME+"），權限只限這個程式自己建立的檔案，看不到你雲端裡的其他內容。程式放在公開 GitHub 也沒關係，別人打開只會連到他自己的雲端。","同步狀態")+"</h2>"+
    '<p style="margin:6px 0 4px"><b>'+esc(status)+"</b></p>"+
    (syncError?'<p class="neg small">'+icon("alert")+' '+esc(syncError)+"</p>":"")+
    '<p class="small '+(localSaveError||storageWritable===false?"neg":"muted")+'">本機儲存：'+
    esc(localSaveError?localSaveError
      :storageWritable===false?"這個環境不允許保存，重新整理後資料會消失，請用 GitHub Pages 網址開啟。"
      :storageProtect?"舊資料讀取失敗，已保留不覆寫；連接 Drive 或匯入備份可還原。"
      :"正常")+"</p>"+
        '<div class="row wrap" style="margin-top:10px">'+
    (accessToken
      ?'<button class="btn" data-action="sync-now">'+icon("upload")+' 立即儲存到雲端</button>'+
       '<button class="btn ghost" data-action="sync-download">'+icon("download")+' 從雲端下載</button>'+
       '<button class="btn danger" data-action="sync-disconnect">中斷連接</button>'
      :'<button class="btn coral" data-action="sync-connect">連接 Google Drive</button>')+
    "</div></section>"+
  '<section class="card"><h2>儲存方式'+
    hintBtn("不論哪種方式，每次動作都會先存一份在本機，離線記帳不會遺失，連上網路後自動補傳。若雲端檔案被其他裝置改過，會先停下來讓你選保留哪一份，不會默默覆蓋。選好後按「套用儲存方式」。","儲存方式")+"</h2>"+
    modeCard("auto","每次動作自動儲存（建議）","新增／修改／刪除後約 1.5 秒自動上傳，連續操作會合併成一次。")+
    modeCard("interval","定時儲存","每隔一段時間檢查，有變更才上傳。例如每 5 分鐘。",
      '<span class="rc-extra">每 <input id="intervalMin" type="number" min="1" max="60" value="'+esc(s.intervalMin)+
      '" style="width:70px;height:42px;border:1.5px solid var(--line);background:var(--surface);border-radius:10px;padding:7px 9px;text-align:center" aria-label="定時儲存分鐘數"> 分鐘</span>')+
    modeCard("manual","手動儲存","只在按「立即儲存到雲端」時上傳。")+
    '<button class="btn" data-action="sync-mode-save">套用儲存方式</button></section>'+
  '<section class="card"><h2>第一次設定：Google OAuth Client ID'+
    hintBtn("Google 要求每個程式有自己的 Client ID 才能連 Drive，免費申請一次約 5 分鐘。Client ID 不是密碼，放在公開倉庫沒關係。","Google OAuth Client ID")+"</h2>"+
    '<details class="setup-details"><summary>申請步驟（第一次設定才需要）</summary><ol class="steps">'+
    '<li>到 <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Console</a> 建立一個專案（例如 fish-money-book）。</li>'+
    "<li>「API 和服務 → 程式庫」搜尋並啟用 <b>Google Drive API</b>。</li>"+
    "<li>「API 和服務 → OAuth 同意畫面」選 External，填應用程式名稱與你的信箱，測試使用者加入你自己的 Google 帳號。</li>"+
    "<li>「憑證 → 建立憑證 → OAuth 用戶端 ID」，類型選<b>網頁應用程式</b>。</li>"+
    "<li>「已授權的 JavaScript 來源」填你的網站來源（只要網域、不要路徑）。放在 GitHub Pages 的話填 <code>https://sweetsea115.github.io</code>；在本機測試可再加 <code>http://localhost</code>。</li>"+
    "<li>把產生的 Client ID 貼到下方儲存，再按「連接 Google Drive」。</li></ol></details>"+
    '<div class="field">'+fieldHead("clientIdInput","OAuth Client ID",
      "格式像 xxxxxxxx.apps.googleusercontent.com，照上面步驟在 Google Cloud Console 產生後貼到這裡。小技巧：把 Client ID 填進 index.html 最上方 DEFAULT_GOOGLE_CLIENT_ID 那一行並推上 GitHub，之後換手機打開就能直接連，不必再貼一次。")+
    '<input id="clientIdInput" type="text" placeholder="xxxxxxxx.apps.googleusercontent.com" value="'+esc(s.clientId)+'" autocomplete="off"></div>'+
    '<button class="btn" data-action="clientid-save">儲存 Client ID</button></section>'+
  '<section class="card"><h2>備份與搬移'+
    hintBtn("天天記帳有兩種匯出檔，都可以直接匯入：收支檔（日期、類別、大類別、金額、貨幣、帳戶、成員、標籤、備註、收支區分…）和轉帳檔（日期、轉出帳戶、轉出金額、轉出幣別、轉入帳戶、轉入金額、轉入幣別、標籤、備註…），程式會自動辨識。先預覽筆數與帳戶對應，確認才寫入；同一個 UUID 重複匯入會自動略過，不會變成兩筆。轉帳的房貸這類紀錄匯入後會正確扣轉出帳戶、加轉入帳戶，不會被算成支出。部署到 GitHub Pages：把 index.html、sw.js（離線快取，必須在根目錄）和整個 assets 資料夾放到倉庫根目錄，倉庫 Settings → Pages 選 main 分支根目錄，網址會是 https://sweetsea115.github.io/fish-money-book/。","備份與搬移")+"</h2>"+
    '<div class="row wrap">'+
    '<button class="btn ghost" data-action="export-json">'+icon("download")+' 匯出 JSON 備份</button>'+
    '<button class="btn ghost" data-action="import-json">'+icon("upload")+' 匯入 JSON</button>'+
    '<input id="importFile" type="file" accept="application/json,.json" hidden aria-label="選擇 JSON 備份檔">'+
    '<button class="btn ghost" data-action="export-csv">'+icon("download")+' 匯出 CSV</button>'+
    '<button class="btn ghost" data-action="import-csv">'+icon("upload")+' 匯入天天記帳 CSV</button>'+
    '<button class="btn danger" data-action="reset-all">清除全部資料</button></div>'+
    '</section>';
}


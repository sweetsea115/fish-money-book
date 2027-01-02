"use strict";
/* ============================================================
   assets/js/09-import-export.js（9/11）— 週期收支產生、JSON/CSV 匯出匯入、天天記帳 CSV 解析、匯率更新。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- recurring generation ---------------- */
function advanceDate(dateStr,freq,interval){
  var d=parseDate(dateStr);
  if(freq==="daily")d.setDate(d.getDate()+interval);
  else if(freq==="weekly")d.setDate(d.getDate()+7*interval);
  else if(freq==="monthly"){
    var day=d.getDate();
    d.setDate(1);d.setMonth(d.getMonth()+interval);
    var dim=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
    d.setDate(Math.min(day,dim));
  }
  else if(freq==="yearly")d.setFullYear(d.getFullYear()+interval);
  return fmtDate(d);
}
/* 假日調整：到期日落在週六日或假日清單（設定 → 投資設定的交割假日清單）時，
   early 提前到前一營業日、late 順延到下一營業日、none 不調整。
   紀錄日期用調整後的日期；nextDate 仍存原定日期，之後的期別才不會跟著漂移。 */
var HOLIDAY_ADJUST_LABEL={none:"不調整",early:"假日提前",late:"假日順延"};
function adjustHolidayDate(dateStr,mode){
  if(mode!=="early"&&mode!=="late")return dateStr;
  var holidays=(typeof settlementHolidays==="function")?settlementHolidays():{};
  var d=parseDate(dateStr),step=mode==="early"?-1:1,guard=0;
  while(guard++<31){
    var dow=d.getDay();
    if(dow!==0&&dow!==6&&!holidays[fmtDate(d)])break;
    d.setDate(d.getDate()+step);
  }
  return fmtDate(d);
}
function recurringAdvanceDays(r){
  var n=parseInt(r&&r.advanceDays,10);
  return (n>=0&&n<=31)?n:0;
}
/* 週期收支欄位（新欄位舊存檔沒有，全部給預設值）：
   byPeriods 按期數（true 時看 totalPeriods 總期數、記滿自動停用，不看 endDate）、
   donePeriods 已記期數、holidayAdjust 假日調整、advanceDays 提前幾天自動產生
   （紀錄日期仍是到期日，只是提早出現；0 = 到期當天）。 */
function generateRecurring(){
  var today=todayStr(),made=0;
  state.recurring.forEach(function(r){
    if(!r.active)return;
    var guard=0;
    while(guard<2000){
      guard++;
      if(r.byPeriods){
        if((+r.donePeriods||0)>=(+r.totalPeriods||0)){r.active=false;break}
      }else if(r.endDate&&r.nextDate>r.endDate){r.active=false;break}
      var dueDate=adjustHolidayDate(r.nextDate,r.holidayAdjust);
      /* 還沒到「到期日－提前天數」就先不產生 */
      if(addDays(dueDate,-recurringAdvanceDays(r))>today)break;
      var txId="tx_"+r.id+"_"+r.nextDate;
      if(!state.transactions.some(function(t){return t.id===txId})){
        var ledger=ledgerById(r.ledgerId),acc=accountById(r.accountId),toAcc=accountById(r.toAccountId);
        if(acc){
          var tx={id:txId,ledgerId:r.ledgerId,type:r.type,date:dueDate,
            amount:r.amount,currency:r.currency,categoryId:r.categoryId,
            accountId:r.accountId,toAccountId:r.toAccountId||null,
            toAmount:(r.type==="transfer"&&toAcc)?round2(convert(r.amount,r.currency,toAcc.currency)):null,
            baseAmount:round2(convert(r.amount,r.currency,ledger.baseCurrency)),
            accountAmount:round2(convert(r.amount,r.currency,acc.currency)),
            note:r.note||"",tags:[],recurringId:r.id,createdAt:Date.now(),updatedAt:Date.now()};
          tx.imported=true;state.transactions.push(tx);made++;
        }
      }
      r.donePeriods=(+r.donePeriods||0)+1;
      r.nextDate=advanceDate(r.nextDate,r.frequency,r.interval||1);
      if(r.byPeriods&&r.donePeriods>=(+r.totalPeriods||0))r.active=false;
    }
  });
  return made;
}
/* 一次檢查全部自動補齊：週期收支＋信用分期／貸款計畫（02-loans.js）。
   回傳 {recurring,loan,total}，各呼叫端自己組提示文字。 */
function generateAutoEntries(){
  var rec=0,loan=0;
  try{rec=generateRecurring()}catch(e){if(window.console)console.warn(e)}
  try{loan=generateLoanPlanPayments()}catch(e){if(window.console)console.warn(e)}
  return {recurring:rec,loan:loan,total:rec+loan};
}

/* ---------------- export / import / rates ---------------- */
/* 明細頁有搜尋／月份／類型篩選時，只匯出畫面上顯示的那批；
   從其他頁（設定備份）匯出或明細沒篩選時，維持匯出整個帳本。 */
function exportCSV(){
  var ledger=activeLedger();
  var filtered=ui.view==="list"&&(ui.search.trim()||ui.listMonth!=="all"||ui.listType!=="all");
  var list=filtered?filteredListTx(ledger):sortedTx(ledgerTx(ledger.id));
  var head=["日期","類型","大類別","分類","金額","幣別","基準金額("+ledger.baseCurrency+")","帳戶","轉入帳戶","備註","標籤","拆帳","拆帳群組ID","旅遊/代墊"];
  var lines=[head.join(",")];
  var rowCount=0;
  list.forEach(function(t){
    /* 拆帳展開成多列：每列自己的分類／帳戶／金額，並標記拆帳群組，
       加總各列就是整筆總額。 */
    if(isSplitTx(t)){
      txSplits(t).forEach(function(r,i){
        var topCat=topCategoryOf(r.categoryId);
        var cat=categoryById(r.categoryId);
        var row=[t.date,{expense:"支出",income:"收入"}[t.type],
          topCat?topCat.name:"",cat?cat.name:"未分類",r.amount,t.currency,
          txRowBaseAmount(t,r),
          (accountById(r.accountId)||{}).name||"","",
          r.note||t.note||"",(t.tags||[]).join(" "),
          "拆帳 "+(i+1)+"/"+txSplits(t).length+"（整筆 "+t.amount+" "+t.currency+"）",t.id,""];
        lines.push(row.map(function(v){return '"'+String(v).replace(/"/g,'""')+'"'}).join(","));
        rowCount++;
      });
      return;
    }
    var topCat=t.type==="transfer"?null:topCategoryOf(t.categoryId);
    var advRows=txAdvances(t);
    var travelNote=advRows.length
      ?"代墊 "+advRows.map(function(r){
          return r.person+" "+r.amount+" "+t.currency}).join("、")+
       "（整筆 "+round2((+t.amount||0)+advanceRowsTotal(advRows))+" "+
       t.currency+"，本列為自己部分）"
      :t.travelKind==="card"?"刷卡結算"
      :t.travelKind==="fee"?"海外刷卡手續費"
      :t.travelKind==="refund"?"退稅入帳":"";
    var row=[t.date,{expense:"支出",income:"收入",transfer:"轉帳"}[t.type],
      topCat?topCat.name:"",t.type==="transfer"?"":txTitle(t),t.amount,t.currency,txBaseTotal(t),
      (accountById(t.accountId)||{}).name||"",(accountById(t.toAccountId)||{}).name||"",
      t.note||"",(t.tags||[]).join(" "),"","",travelNote];
    lines.push(row.map(function(v){return '"'+String(v).replace(/"/g,'""')+'"'}).join(","));
    rowCount++;
  });
  /* 待結算刷卡／待退稅還沒有交易，匯出整個帳本時另外附上，
     備份才完整（篩選匯出只匯畫面上的紀錄，不附） */
  var travelPending=0;
  if(!filtered){
    travelEntries().filter(function(e){
      return e.ledgerId===ledger.id&&e.status==="pending"
    }).forEach(function(e){
      var cat=e.categoryId?categoryById(e.categoryId):null;
      var row=[e.date,e.kind==="card"?"待結算刷卡":"待退稅","",
        e.kind==="card"?(cat?cat.name:"刷卡"):"退稅",
        e.foreignAmount,e.currency,
        round2(convert(e.foreignAmount,e.currency,ledger.baseCurrency)),
        (accountById(e.kind==="card"?e.cardAccountId:e.expectedAccountId)||{}).name||"",
        (accountById(e.travelAccountId)||{}).name||"",
        e.note||"",(e.tags||[]).join(" "),"","",
        travelAdvances(e).length?"含代墊 "+travelAdvances(e).map(function(r){
          return r.person+" "+r.amount+" "+e.currency}).join("、"):""];
      lines.push(row.map(function(v){return '"'+String(v).replace(/"/g,'""')+'"'}).join(","));
      travelPending++;rowCount++;
    });
  }
  downloadFile("fish-money-book-"+ledger.name+(filtered?"-篩選":"")+"-"+todayStr()+".csv","﻿"+lines.join("\r\n"),"text/csv;charset=utf-8");
  var splitNote=rowCount!==list.length?"（拆帳展開為 "+rowCount+" 列）":"";
  toast(filtered?"已匯出目前顯示的 "+list.length+" 筆 CSV"+splitNote
    :"CSV 已匯出（共 "+list.length+" 筆）"+splitNote+
     (travelPending?"，含待結算／待退稅 "+travelPending+" 筆":""));
}
function exportJSON(){
  downloadFile("fish-money-book-backup-"+todayStr()+".json",JSON.stringify(state,null,2),"application/json");
  toast("JSON 備份已匯出");
}

/* ---------------- 天天記帳 CSV 匯入 ----------------
   天天記帳分兩種檔案匯出，依第一列欄位自動辨識：
   收支格式：日期,類別,大類別,金額,貨幣,帳戶,成員,標籤,備註,收支區分,上次更新,UUID
   轉帳格式：日期,轉出帳戶,轉出金額,轉出幣別,轉入帳戶,轉入金額,轉入幣別,標籤,備註,上次更新,UUID
   也接受 Tab 分隔（從試算表複製貼上的 TSV）與 Big5 編碼。 */
var csvImportCtx=null;
function parseDelimited(text){
  text=String(text||"").replace(/^\uFEFF/,"");
  var firstLine=text.split(/\r\n|\r|\n/)[0]||"";
  var counts={"\t":0,",":0,";":0},inQ=false,i,ch;
  for(i=0;i<firstLine.length;i++){
    ch=firstLine[i];
    if(ch==='"')inQ=!inQ;
    else if(!inQ&&counts.hasOwnProperty(ch))counts[ch]++;
  }
  var delim="\t";
  if(counts[","]>=counts["\t"]&&counts[","]>=counts[";"])delim=",";
  else if(counts[";"]>counts["\t"])delim=";";
  var rows=[],row=[],field="",quoted=false;
  for(i=0;i<text.length;i++){
    ch=text[i];
    if(quoted){
      if(ch==='"'){
        if(text[i+1]==='"'){field+='"';i++}
        else quoted=false;
      }else field+=ch;
    }else if(ch==='"'&&field===""){
      quoted=true;
    }else if(ch===delim){
      row.push(field);field="";
    }else if(ch==="\r"||ch==="\n"){
      if(ch==="\r"&&text[i+1]==="\n")i++;
      row.push(field);field="";
      rows.push(row);row=[];
    }else field+=ch;
  }
  if(field!==""||row.length){row.push(field);rows.push(row)}
  return rows.filter(function(r){return r.some(function(c){return String(c).trim()!==""})});
}
var CSV_CURRENCY_ALIAS={
  "TWD":"TWD","NTD":"TWD","NT$":"TWD","台幣":"TWD","新台幣":"TWD",
  "JPY":"JPY","日圓":"JPY","日幣":"JPY","円":"JPY",
  "USD":"USD","美元":"USD","美金":"USD","EUR":"EUR","歐元":"EUR",
  "KRW":"KRW","韓元":"KRW","韓幣":"KRW","HKD":"HKD","港幣":"HKD",
  "CNY":"CNY","RMB":"CNY","人民幣":"CNY","GBP":"GBP","英鎊":"GBP",
  "AUD":"AUD","澳幣":"AUD","SGD":"SGD","新加坡幣":"SGD","THB":"THB","泰銖":"THB",
  "VND":"VND","越南盾":"VND","MYR":"MYR","馬幣":"MYR","令吉":"MYR",
  "PHP":"PHP","披索":"PHP","IDR":"IDR","印尼盾":"IDR"
};
function normalizeCsvDate(s){
  var m=String(s||"").trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if(!m)return null;
  var y=+m[1],mo=+m[2],d=+m[3];
  var dt=new Date(y,mo-1,d);
  if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d)return null;
  return y+"-"+pad(mo)+"-"+pad(d);
}
function resolveCsvCurrency(raw){
  raw=String(raw||"").trim();
  if(!raw)return "TWD";
  return CSV_CURRENCY_ALIAS[raw.toUpperCase()]||CSV_CURRENCY_ALIAS[raw]||null;
}
function parseCsvTags(raw){
  return String(raw||"").split(/[,，;；、|]/).map(function(s){
    return s.trim().replace(/^#+/,"");
  }).filter(Boolean);
}
function parseCsvAmount(raw){
  var n=parseFloat(String(raw||"").replace(/[^0-9.\-]/g,""));
  return isNaN(n)?null:round2(Math.abs(n));
}
function parseCsvUpdated(raw){
  /* 天天記帳的上次更新像「2026-12-02 0:28:55」，小時一位數要補零才解析得了 */
  var s=String(raw||"").trim().replace(" ","T").replace(/T(\d):/,"T0$1:");
  var ts=Date.parse(s);
  return isNaN(ts)?0:ts;
}
/* 天天記帳的轉帳匯出檔：轉出與轉入各有帳戶、金額、幣別，
   跨幣別轉帳（例如台幣換日圓）兩邊金額不同，要各自保留。 */
function parseTiantianTransferCSV(table,headers){
  var alias={
    date:["日期"],fromAccount:["轉出帳戶"],fromAmount:["轉出金額"],
    fromCurrency:["轉出幣別","轉出貨幣"],toAccount:["轉入帳戶"],
    toAmount:["轉入金額"],toCurrency:["轉入幣別","轉入貨幣"],
    tags:["標籤"],note:["備註"],updated:["上次更新","更新時間"],
    uuid:["UUID","uuid","Uuid"]
  };
  var col={};
  Object.keys(alias).forEach(function(k){
    col[k]=-1;
    alias[k].forEach(function(name){
      if(col[k]<0)col[k]=headers.indexOf(name);
    });
  });
  var missing=[];
  if(col.date<0)missing.push("日期");
  if(col.fromAmount<0)missing.push("轉出金額");
  if(missing.length)return {error:"找不到欄位："+missing.join("、"),headers:headers};
  var get=function(r,k){return col[k]>=0?String(r[col[k]]==null?"":r[col[k]]).trim():""};
  var rows=[],issues=[];
  for(var i=1;i<table.length;i++){
    var r=table[i],line=i+1;
    var date=normalizeCsvDate(get(r,"date"));
    if(!date){issues.push({line:line,reason:"日期無法辨識"});continue}
    var fromAccount=get(r,"fromAccount"),toAccount=get(r,"toAccount");
    if(!fromAccount||!toAccount){issues.push({line:line,reason:"轉出或轉入帳戶空白"});continue}
    if(fromAccount===toAccount){issues.push({line:line,reason:"轉出與轉入帳戶相同"});continue}
    var amount=parseCsvAmount(get(r,"fromAmount"));
    if(amount==null){issues.push({line:line,reason:"轉出金額不是數字"});continue}
    var currencyRaw=get(r,"fromCurrency");
    var currency=resolveCsvCurrency(currencyRaw);
    if(!currency){issues.push({line:line,reason:"不支援的轉出幣別「"+currencyRaw+"」"});continue}
    var toCurrencyRaw=get(r,"toCurrency");
    var toCurrency=toCurrencyRaw?resolveCsvCurrency(toCurrencyRaw):currency;
    if(!toCurrency){issues.push({line:line,reason:"不支援的轉入幣別「"+toCurrencyRaw+"」"});continue}
    var toAmountRaw=get(r,"toAmount");
    var toAmount=toAmountRaw?parseCsvAmount(toAmountRaw)
      :(toCurrency===currency?amount:null);
    if(toAmount==null){issues.push({line:line,reason:"轉入金額不是數字"});continue}
    var updatedTs=parseCsvUpdated(get(r,"updated"));
    rows.push({
      line:line,date:date,type:"transfer",amount:amount,currency:currency,
      toAmount:toAmount,toCurrency:toCurrency,
      category:"",parent:"",categoryIsParent:false,
      account:fromAccount,toAccount:toAccount,member:"",
      tags:parseCsvTags(get(r,"tags")),note:get(r,"note"),uuid:get(r,"uuid"),
      updatedTs:updatedTs,duplicate:false
    });
  }
  return {rows:rows,issues:issues,headers:headers,totalRows:table.length-1,kind:"transfer"};
}
function parseTiantianCSV(text){
  var table=parseDelimited(text);
  if(!table.length)return {error:"檔案是空的",headers:[]};
  var headers=table[0].map(function(h){return String(h).trim().replace(/\s+/g,"")});
  if(headers.indexOf("轉出帳戶")>=0&&headers.indexOf("轉入帳戶")>=0)
    return parseTiantianTransferCSV(table,headers);
  var alias={
    date:["日期"],category:["類別","分類"],parent:["大類別"],
    amount:["金額"],currency:["貨幣","幣別"],account:["帳戶"],
    member:["成員"],tags:["標籤"],note:["備註"],
    kind:["收支區分","收支","類型"],updated:["上次更新","更新時間"],uuid:["UUID","uuid","Uuid"]
  };
  var col={};
  Object.keys(alias).forEach(function(k){
    col[k]=-1;
    alias[k].forEach(function(name){
      if(col[k]<0)col[k]=headers.indexOf(name);
    });
  });
  var missing=[];
  if(col.date<0)missing.push("日期");
  if(col.amount<0)missing.push("金額");
  if(col.kind<0)missing.push("收支區分");
  if(missing.length)return {error:"找不到欄位："+missing.join("、"),headers:headers};
  var get=function(r,k){return col[k]>=0?String(r[col[k]]==null?"":r[col[k]]).trim():""};
  var rows=[],issues=[];
  for(var i=1;i<table.length;i++){
    var r=table[i],line=i+1;
    var date=normalizeCsvDate(get(r,"date"));
    if(!date){issues.push({line:line,reason:"日期無法辨識"});continue}
    var kindRaw=get(r,"kind");
    var type=null;
    if(kindRaw==="支"||kindRaw==="支出"||/^expense$/i.test(kindRaw))type="expense";
    else if(kindRaw==="收"||kindRaw==="收入"||/^income$/i.test(kindRaw))type="income";
    else if(kindRaw.indexOf("轉")>=0){issues.push({line:line,reason:"收支檔裡的轉帳列（請另外匯入天天記帳的轉帳 CSV）"});continue}
    else{issues.push({line:line,reason:"收支區分無法辨識（"+(kindRaw||"空白")+"）"});continue}
    var amountRaw=get(r,"amount").replace(/[^0-9.\-]/g,"");
    var amount=Math.abs(parseFloat(amountRaw));
    if(!(amount>=0)){issues.push({line:line,reason:"金額不是數字"});continue}
    var currencyRaw=get(r,"currency")||"TWD";
    var currency=CSV_CURRENCY_ALIAS[currencyRaw.toUpperCase()]||CSV_CURRENCY_ALIAS[currencyRaw];
    if(!currency){issues.push({line:line,reason:"不支援的貨幣「"+currencyRaw+"」"});continue}
    var category=get(r,"category")||get(r,"parent")||(type==="income"?"其他收入":"其他支出");
    /* 類別欄空白、只給了大類別：這個名稱本身就是大類別，不要再塞進未分類 */
    var categoryIsParent=!get(r,"category")&&!!get(r,"parent");
    var tags=get(r,"tags").split(/[,，;；、|]/).map(function(s){
      return s.trim().replace(/^#+/,"");
    }).filter(Boolean);
    var updatedTs=parseCsvUpdated(get(r,"updated"));
    rows.push({
      line:line,date:date,type:type,amount:round2(amount),currency:currency,
      category:category,parent:get(r,"parent"),categoryIsParent:categoryIsParent,
      account:get(r,"account")||"現金",member:get(r,"member"),
      tags:tags,note:get(r,"note"),uuid:get(r,"uuid"),
      updatedTs:updatedTs,duplicate:false
    });
  }
  return {rows:rows,issues:issues,headers:headers,totalRows:table.length-1,kind:"records"};
}
function guessCategoryIcon(name,type){
  var rules=[
    [/^未分類$/,"🧺"],
    [/餐|食|飲|咖啡|早餐|午餐|晚餐|宵夜|小吃|便當|麵|飯/,"🍜"],
    [/交通|車|油|停車|捷運|公車|計程|高鐵|台鐵|機票/,"🚇"],
    [/電話|網路|手機|通訊|寬頻/,"📱"],
    [/保險/,"🛡️"],[/醫|藥|健康|牙|眼/,"💊"],
    [/購物|衣|鞋|包|服飾|百貨|網購/,"🛍️"],
    [/娛樂|遊戲|電影|音樂|旅遊|旅行|住宿|飯店/,"🎮"],
    [/房|租|水電|瓦斯|居住|家具|修繕/,"🏠"],
    [/教育|書|學|課程|文具/,"📚"],
    [/薪|工資|薪水/,"💼"],[/獎金|紅包|年終/,"🧧"],
    [/投資|股票|股息|基金|利息/,"📈"],
    [/寵物|貓|狗/,"🐾"],[/美容|髮|美妝|保養/,"💇"],
    [/禮|人情|喜|喪/,"🎁"],[/稅|規費|手續費/,"🧾"],
    [/捐|慈善/,"❤️"],[/訂閱|會員/,"📱"],[/運動|健身/,"🏃"]
  ];
  for(var i=0;i<rules.length;i++)if(rules[i][0].test(name))return rules[i][1];
  return type==="income"?"💰":"🏷️";
}
function guessAccountMeta(name){
  if(/信用卡|卡$/.test(name))return {type:"credit",icon:"💳"};
  if(/現金/.test(name))return {type:"cash",icon:"💵"};
  if(/悠遊|一卡通|錢包|支付|pay/i.test(name))return {type:"ewallet",icon:"👛"};
  return {type:"bank",icon:"🏦"};
}
function prepareCsvImport(parsed,fileName){
  var existingUuid={},existingComposite={};
  state.transactions.forEach(function(t){
    if(t.sourceUuid)existingUuid[String(t.sourceUuid).toLowerCase()]=true;
    var acc=accountById(t.accountId),cat=categoryById(t.categoryId),
      toAcc=accountById(t.toAccountId);
    existingComposite[[t.date,t.type,t.amount,t.currency,acc?acc.name:"",
      cat?cat.name:"",toAcc?toAcc.name:"",t.note||""].join("|")]=true;
  });
  var seenUuid={},dupCount=0;
  parsed.rows.forEach(function(r){
    if(r.uuid){
      var key=r.uuid.toLowerCase();
      if(existingUuid[key]||seenUuid[key])r.duplicate=true;
      seenUuid[key]=true;
    }else if(existingComposite[[r.date,r.type,r.amount,r.currency,r.account,
      r.category||"",r.toAccount||"",r.note].join("|")]){
      r.duplicate=true;
    }
    if(r.duplicate)dupCount++;
  });
  var accMap={},accList=[];
  var noteAccount=function(name,currency){
    if(!accMap[name]){
      var exact=ledgerAccounts(activeLedger().id).filter(function(a){return a.name===name})[0];
      accMap[name]={name:name,count:0,currencies:{},
        defaultTarget:exact?exact.id:"new",exact:!!exact,
        /* 新建帳戶的類型：預設照名稱猜（現行行為），預覽畫面可逐項改 */
        newType:guessAccountMeta(name).type};
      accList.push(accMap[name]);
    }
    accMap[name].count++;
    accMap[name].currencies[currency]=(accMap[name].currencies[currency]||0)+1;
  };
  parsed.rows.forEach(function(r){
    noteAccount(r.account,r.currency);
    if(r.type==="transfer")noteAccount(r.toAccount,r.toCurrency);
  });
  accList.forEach(function(a){
    a.mainCurrency=Object.keys(a.currencies).sort(function(x,y){
      return a.currencies[y]-a.currencies[x];
    })[0]||"TWD";
  });
  /* 每列實際歸屬的大類別（effParent）：
     有大類別就用它；沒有大類別（空白，或跟類別同名）的類別放到
     「未分類」底下，不自己變成大類別。例外：類別本身就是大類別
     （只給大類別欄、同檔案裡被當大類別用、或已存在的大類別），
     就直接用那個大類別本身，避免出現同名的大小類別各一個。 */
  var parentNamesUsed={};
  parsed.rows.forEach(function(r){
    if(r.type==="transfer")return; /* 轉帳沒有分類 */
    if(r.parent&&r.parent!==r.category)parentNamesUsed[r.type+"|"+r.parent]=true;
    if(r.categoryIsParent)parentNamesUsed[r.type+"|"+r.category]=true;
  });
  var reusableTop=function(name,type){
    return state.categories.filter(function(c){
      return c.type===type&&c.name===name&&!c.parentId&&
        (c.explicitParent||name===UNGROUPED_CATEGORY_NAME||
         state.categories.some(function(k){return k.parentId===c.id})||
         DEFAULT_CATEGORIES.some(function(g){return g.type===type&&g.name===name}));
    })[0];
  };
  parsed.rows.forEach(function(r){
    if(r.type==="transfer")return;
    if(r.parent&&r.parent!==r.category)r.effParent=r.parent;
    else if(r.categoryIsParent||r.category===UNGROUPED_CATEGORY_NAME||
      parentNamesUsed[r.type+"|"+r.category]||reusableTop(r.category,r.type))r.effParent="";
    else r.effParent=UNGROUPED_CATEGORY_NAME;
  });
  var catSeen={},newCats=[],parentSeen={},newParents=[];
  var noteParent=function(name,type){
    var pkey=type+"|"+name;
    if(!parentSeen[pkey]){
      var pExists=state.categories.some(function(c){
        return c.type===type&&c.name===name&&!c.parentId});
      var willPromote=false;
      if(!pExists&&name!==UNGROUPED_CATEGORY_NAME){
        /* 未分類底下的同名小類別會被升為大類別，不算新建 */
        var ung=state.categories.filter(function(c){
          return c.type===type&&c.name===UNGROUPED_CATEGORY_NAME&&!c.parentId})[0];
        if(ung&&state.categories.some(function(c){
          return c.type===type&&c.name===name&&c.parentId===ung.id})){
          pExists=true;willPromote=true;
        }
      }
      parentSeen[pkey]={name:name,type:type,count:0,exists:pExists,
        willPromote:willPromote};
      if(!pExists)newParents.push(parentSeen[pkey]);
    }
    parentSeen[pkey].count++;
    return parentSeen[pkey];
  };
  /* 分類對應項目（逐項可改歸屬）：每個「類型＋CSV 大類別＋類別」一項，
     choice 預設 "csv" = 現行行為（依 CSV 大類別新建／使用大類別，
     類別建成它底下的小類別）。預覽只列 needsChoice 的項目：
     會新建大／小類別、或會收編／升格既有分類的；已存在且歸屬相同的
     不列、照舊匯入。choice 其他值：
     "parent:<大類別id>" 放到現有大類別下當小類別、
     "cat:<小類別id>" 對應到現有小類別、
     "selfparent" 類別本身新建（或使用）為大類別。 */
  var catMapSeen={},catMaps=[];
  var noteCatMap=function(r,parentEntry,subExists){
    var key=r.type+"|"+(r.effParent||"")+"|"+r.category;
    if(catMapSeen[key]){catMapSeen[key].count++;return}
    var item={key:key,name:r.category,parent:r.effParent||"",type:r.type,
      count:1,choice:"csv",
      parentExists:!!(parentEntry&&parentEntry.exists),
      willPromote:!!(parentEntry&&parentEntry.willPromote),
      needsChoice:!parentEntry||!parentEntry.exists||
        !!parentEntry.willPromote||!subExists};
    catMapSeen[key]=item;
    catMaps.push(item);
  };
  parsed.rows.forEach(function(r){
    if(r.type==="transfer")return;
    if(!r.effParent){
      var selfEntry=noteParent(r.category,r.type); /* 類別本身就是大類別 */
      noteCatMap(r,selfEntry,true);
      return;
    }
    var parentEntry=noteParent(r.effParent,r.type);
    var key=r.type+"|"+r.effParent+"|"+r.category;
    if(catSeen[key]){
      catSeen[key].count++;
      noteCatMap(r,parentEntry,catSeen[key].subExists);
      return;
    }
    var subExists=false;
    var exists=state.categories.some(function(c){
      if(c.type!==r.type||c.name!==r.category)return false;
      if(c.parentId){
        var par=categoryById(c.parentId);
        if(par&&par.name===r.effParent&&par.type===r.type)subExists=true;
        return subExists;
      }
      /* 已有同名單層分類會被收編到這個大類別底下，不算新建 */
      return !state.categories.some(function(k){return k.parentId===c.id});
    });
    catSeen[key]={name:r.category,parent:r.effParent,type:r.type,count:1,
      exists:exists,subExists:subExists};
    if(!exists)newCats.push(catSeen[key]);
    noteCatMap(r,parentEntry,subExists);
  });
  return {
    fileName:fileName,rows:parsed.rows,issues:parsed.issues,
    kind:parsed.kind||"records",
    totalRows:parsed.totalRows,dupCount:dupCount,
    accounts:accList,newCats:newCats,newParents:newParents,catMaps:catMaps,
    otherMemberCount:parsed.rows.filter(function(r){return r.member&&r.member!=="自己"}).length
  };
}
function csvImportStats(ctx,skipDup){
  var list=ctx.rows.filter(function(r){return !(skipDup&&r.duplicate)});
  var inc={},exp={},tr={},min="",max="";
  var counts={income:0,expense:0,transfer:0};
  list.forEach(function(r){
    var bucket=r.type==="income"?inc:(r.type==="expense"?exp:tr);
    counts[r.type]=(counts[r.type]||0)+1;
    bucket[r.currency]=round2((bucket[r.currency]||0)+r.amount);
    if(!min||r.date<min)min=r.date;
    if(!max||r.date>max)max=r.date;
  });
  var fmtBucket=function(b){
    var keys=Object.keys(b);
    return keys.length?keys.map(function(k){return fmtMoney(b[k],k)}).join("、"):"—";
  };
  return {count:list.length,counts:counts,incomeText:fmtBucket(inc),
    expenseText:fmtBucket(exp),transferText:fmtBucket(tr),
    range:min?(min===max?min:min+" ～ "+max):"—"};
}
function csvStatsHtml(stats){
  var lines=["日期範圍："+esc(stats.range)];
  if(stats.counts.expense)lines.push("支出合計："+esc(stats.expenseText));
  if(stats.counts.income)lines.push("收入合計："+esc(stats.incomeText));
  if(stats.counts.transfer)lines.push("轉帳合計（轉出）："+esc(stats.transferText));
  return lines.join("<br>");
}
/* 新建帳戶的類型選項（全部九種，順序跟帳戶頁分組一致） */
function csvAccountTypeOptions(selected){
  return ACCOUNT_TYPE_ORDER.map(function(k){
    return '<option value="'+k+'"'+(selected===k?" selected":"")+">"+
      ACCOUNT_TYPE_ICONS[k]+" "+ACCOUNT_TYPES[k]+"</option>";
  }).join("");
}
/* 單一分類對應項目的歸屬選項：第一項是預設（依 CSV，現行行為），
   之後可改成放到現有大類別下、對應到現有小類別，或本身新建大類別。
   已封存的大／小類別不列（除非目前選的就是它，避免重繪時遺失選擇）。 */
function csvCategoryOptions(item){
  var choice=item.choice||"csv";
  var csvLabel;
  if(!item.parent){
    csvLabel=item.willPromote
      ?"預設：依 CSV 把「"+item.name+"」升為大類別"
      :item.parentExists
        ?"預設：使用現有大類別「"+item.name+"」"
        :"預設：依 CSV 新建大類別「"+item.name+"」";
  }else if(item.parent===UNGROUPED_CATEGORY_NAME){
    csvLabel="預設：放到「未分類」下「"+item.name+"」";
  }else if(item.parentExists&&!item.willPromote){
    csvLabel="預設：依 CSV 在「"+item.parent+"」下「"+item.name+"」";
  }else{
    csvLabel="預設：依 CSV 新建大類別「"+item.parent+"」›「"+item.name+"」";
  }
  var opts='<option value="csv"'+(choice==="csv"?" selected":"")+">"+
    esc(csvLabel)+"</option>";
  if(item.parent){
    var selfExists=state.categories.some(function(c){
      return c.type===item.type&&c.name===item.name&&!c.parentId});
    opts+='<option value="selfparent"'+(choice==="selfparent"?" selected":"")+">"+
      esc(selfExists
        ?"使用現有大類別「"+item.name+"」本身"
        :"新建大類別「"+item.name+"」（本身就是大類別）")+"</option>";
  }
  var parentOpts=parentCategories(item.type).filter(function(p){
    return p.name!==item.parent&&p.name!==item.name&&
      (!p.archived||choice==="parent:"+p.id);
  }).map(function(p){
    return '<option value="parent:'+esc(p.id)+'"'+
      (choice==="parent:"+p.id?" selected":"")+">"+
      esc(p.icon)+" "+esc(p.name)+" › "+esc(item.name)+"</option>";
  }).join("");
  if(parentOpts)
    opts+='<optgroup label="放到現有大類別下（新增小類別）">'+parentOpts+"</optgroup>";
  var subGroups=parentCategories(item.type).map(function(p){
    var kids=childCategories(p.id).filter(function(c){
      return !c.archived||choice==="cat:"+c.id});
    if(!kids.length)return "";
    return '<optgroup label="對應到現有小類別 · '+esc(p.name)+'">'+
      kids.map(function(c){
        return '<option value="cat:'+esc(c.id)+'"'+
          (choice==="cat:"+c.id?" selected":"")+">"+
          esc(c.icon)+" "+esc(p.name)+" › "+esc(c.name)+"</option>";
      }).join("")+"</optgroup>";
  }).join("");
  return opts+subGroups;
}
/* 把預覽畫面上的帳戶對應／新帳戶類型／分類歸屬選擇收回 ctx，
   切換帳本重繪與確認匯入前都先呼叫，選擇才不會遺失。 */
function syncCsvImportChoices(){
  if(!csvImportCtx)return;
  $$(".csv-acc-map").forEach(function(sel){
    var src=csvImportCtx.accounts[+sel.getAttribute("data-idx")];
    if(src)src.defaultTarget=sel.value;
  });
  $$(".csv-acc-type").forEach(function(sel){
    var src=csvImportCtx.accounts[+sel.getAttribute("data-idx")];
    if(src&&ACCOUNT_TYPES[sel.value])src.newType=sel.value;
  });
  $$(".csv-cat-map").forEach(function(sel){
    var item=(csvImportCtx.catMaps||[])[+sel.getAttribute("data-idx")];
    if(item)item.choice=sel.value;
  });
}
function openCsvImportPreview(ctx){
  csvImportCtx=ctx;
  if(!ctx.ledgerId)ctx.ledgerId=activeLedger().id;
  var importLedger=ledgerById(ctx.ledgerId);
  var stats=csvImportStats(ctx,ctx.skipDup!==false);
  var issueCounts={};
  ctx.issues.forEach(function(x){issueCounts[x.reason]=(issueCounts[x.reason]||0)+1});
  var issueHtml=ctx.issues.length
    ?'<div class="imp-warn">'+icon("alert","ic-alert")+' 有 '+ctx.issues.length+" 列無法匯入，將略過："+
      Object.keys(issueCounts).map(function(k){return esc(k)+" × "+issueCounts[k]}).join("；")+
      '<br><span class="muted">第 '+ctx.issues.slice(0,5).map(function(x){return x.line}).join("、")+" 列</span></div>"
    :"";
  var accHtml=ctx.accounts.map(function(a,idx){
    /* 對應選項只列匯入目標帳本的帳戶；預設同名對應、沒有就建立新帳戶 */
    var ledgerAccs=ledgerAccounts(importLedger.id);
    var exact=ledgerAccs.filter(function(x){return x.name===a.name})[0];
    var target=a.defaultTarget;
    if(target!=="new"&&!ledgerAccs.some(function(x){return x.id===target}))
      target=exact?exact.id:"new";
    a.defaultTarget=target;
    var opts='<option value="new"'+(target==="new"?" selected":"")+">➕ 在「"+esc(importLedger.name)+"」建立新帳戶「"+esc(a.name)+"」（"+esc(a.mainCurrency)+"）</option>"+
      ledgerAccs.map(function(acc){
        return '<option value="'+esc(acc.id)+'"'+(target===acc.id?" selected":"")+">"+
          esc(accountIcon(acc))+" "+esc(acc.name)+"（"+esc(acc.currency)+"）</option>";
      }).join("");
    if(!ACCOUNT_TYPES[a.newType])a.newType=guessAccountMeta(a.name).type;
    return '<div class="imp-acc"><div><b>'+esc(a.name)+'</b> <span class="small muted">'+a.count+" 筆"+
      (exact?" · 這個帳本已有同名帳戶":"")+'</span></div>'+
      '<div class="imp-acc-controls'+(target==="new"?"":" no-type")+'">'+
      '<select class="csv-acc-map" data-idx="'+idx+'" aria-label="帳戶 '+esc(a.name)+' 的對應">'+opts+"</select>"+
      '<div class="imp-acc-type-wrap" data-idx="'+idx+'"'+
        (target==="new"?"":' style="display:none"')+'>'+
        '<label class="small muted" for="csvAccType'+idx+'">新帳戶類型</label>'+
        '<select class="csv-acc-type" id="csvAccType'+idx+'" data-idx="'+idx+
        '" aria-label="新帳戶 '+esc(a.name)+' 的類型">'+
        csvAccountTypeOptions(a.newType)+"</select></div></div></div>";
  }).join("");
  /* 需新建／收編的分類逐項列出歸屬選擇；已存在且歸屬相同的照舊不列 */
  var catItems=(ctx.catMaps||[]).filter(function(c){return c.needsChoice});
  var catHtml=catItems.length
    ?catItems.map(function(c){
        var idx=ctx.catMaps.indexOf(c);
        var label=c.parent?c.parent+" › "+c.name:c.name+"（大類別）";
        return '<div class="imp-acc imp-cat"><div><b>'+
          esc(guessCategoryIcon(c.name,c.type))+" "+esc(label)+
          '</b> <span class="small muted">'+(c.type==="income"?"收入":"支出")+
          " ×"+c.count+'</span></div>'+
          '<select class="csv-cat-map" data-idx="'+idx+
          '" aria-label="分類 '+esc(label)+' 的歸屬">'+
          csvCategoryOptions(c)+"</select></div>";
      }).join("")
    :'<p class="small muted" style="margin:0">分類都已存在，不需新建。</p>';
  var sample=ctx.rows.slice(0,5).map(function(r){
    if(r.type==="transfer"){
      var diff=(r.toCurrency!==r.currency||r.toAmount!==r.amount)
        ?' <span class="muted">→ '+esc(fmtMoney(r.toAmount,r.toCurrency))+"</span>":"";
      return '<div class="row"><span class="muted num">'+esc(r.date)+'</span>'+
        '<span class="grow" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
        icon("repeat")+" "+esc(r.account)+" → "+esc(r.toAccount)+diff+
        (r.note?' <span class="muted">'+esc(r.note)+"</span>":"")+"</span>"+
        '<b class="num">'+esc(fmtMoney(r.amount,r.currency))+"</b></div>";
    }
    return '<div class="row"><span class="muted num">'+esc(r.date)+'</span>'+
      '<span class="grow" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+
      esc(guessCategoryIcon(r.category,r.type))+" "+
      esc(r.effParent?r.effParent+" › "+r.category:r.category)+
      (r.note?' <span class="muted">'+esc(r.note)+"</span>":"")+"</span>"+
      '<b class="num '+(r.type==="expense"?"neg":"pos")+'">'+(r.type==="expense"?"-":"+")+
      esc(fmtMoney(r.amount,r.currency))+"</b></div>";
  }).join("");
  var catSection=ctx.kind==="transfer"
    ?'<h3 style="margin-top:16px">轉帳分類'+
      hintBtn("轉帳紀錄不需要分類，會直接建立「轉出帳戶 → 轉入帳戶」的轉帳；跨幣別時轉出、轉入金額會照 CSV 的數字各自保留。房貸這類轉帳匯入後會正確扣轉出帳戶、加轉入帳戶，不會被算成支出。","轉帳分類")+"</h3>"
    :"<h3 style=\"margin-top:16px\">分類對應"+(catItems.length?"（"+catItems.length+" 項可調整）":"")+
      hintBtn("預設依 CSV：「大類別」建成大類別、「類別」建成它底下的小類別，沒有大類別的放到「未分類」底下。每一項也可以改成放到現有大類別下當小類別、對應到現有小類別，或本身新建大類別；同一個 CSV 大類別底下的小類別全部改走時，那個大類別就不會建立。已經存在且歸屬相同的分類不列出，照舊匯入。","分類對應")+"</h3>"+catHtml;
  openModal("<h2>"+icon("inbox")+" 匯入天天記帳"+(ctx.kind==="transfer"?"轉帳":"")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<p class="small muted" style="margin:0">'+esc(ctx.fileName)+" · 共 "+ctx.totalRows+" 列</p>"+
    '<div class="imp-stats">'+
      '<div class="imp-stat"><div class="lab">將匯入</div><div class="val num" id="csvImpCount">'+stats.count+" 筆</div></div>"+
      '<div class="imp-stat"><div class="lab">重複（將略過）</div><div class="val num">'+ctx.dupCount+" 筆</div></div>"+
      '<div class="imp-stat"><div class="lab">無法匯入</div><div class="val num">'+ctx.issues.length+" 列</div></div>"+
    "</div>"+
    '<p class="small" id="csvImpStats" style="margin:0 0 4px;line-height:1.7">'+
      csvStatsHtml(stats)+"</p>"+
    issueHtml+
    '<div class="field" style="margin-top:12px">'+fieldHead("csvLedger","匯入到哪個帳本",
      "匯入的紀錄與新建帳戶都會進這個帳本。先預覽筆數與帳戶對應，確認才寫入，不會直接覆蓋任何資料。")+
      '<select id="csvLedger" aria-label="匯入到哪個帳本">'+ledgerOptions(importLedger.id)+"</select></div>"+
    "<h3>帳戶對應"+
    hintBtn("CSV 裡的每個帳戶對應到記帳本的哪個帳戶；選建立新帳戶的話，可以再選新帳戶的類型（現金／銀行／信用卡／電子錢包／旅遊／投資／理財／信用／其他，預設依名稱猜）。期初餘額為 0，餘額依匯入的歷史紀錄計算，若和實際餘額有差，匯入後到「帳戶」調整期初餘額即可。","帳戶對應")+
    "</h3>"+(accHtml||'<p class="small muted">沒有可匯入的紀錄。</p>')+
    catSection+
    '<div class="radio-card" style="margin-top:14px"><label class="rc-main"><input type="checkbox" id="csvSkipDup" aria-label="略過重複紀錄"'+(ctx.skipDup!==false?" checked":"")+'>'+
      "<b>略過重複紀錄</b></label>"+
      hintBtn("用 UUID 判斷（沒有 UUID 時用日期＋金額＋帳戶＋分類／轉入帳戶＋備註比對），同一份檔案重複匯入不會變兩筆；已匯入的紀錄不會被更新。匯入的紀錄不算每日任務、不送金幣，但餘額與圖表照常計算。","略過重複紀錄")+"</div>"+
    (ctx.kind==="transfer"?""
      :'<div class="radio-card"><label class="rc-main"><input type="checkbox" id="csvParentTag" aria-label="另外把大類別加為標籤"'+(ctx.parentTag?" checked":"")+'>'+
        "<b>另外把大類別加為標籤</b></label>"+
        hintBtn("大類別已經會建成真正的分類層級；勾選會再加上 #必要 這類標籤。","另外把大類別加為標籤")+"</div>")+
    (ctx.otherMemberCount?'<p class="small muted">成員非「自己」 '+ctx.otherMemberCount+" 筆（加「成員:名字」標籤）</p>":"")+
    (sample?'<h3 style="margin-top:16px">前幾筆預覽</h3><div class="imp-sample">'+sample+"</div>":"")+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">取消</button>'+
    '<button class="btn coral" id="csvImpBtn" data-action="csv-import-confirm"'+(stats.count?"":" disabled")+">匯入 "+stats.count+" 筆 "+icon("paw")+"</button></div>");
}
function refreshCsvImportPreview(){
  if(!csvImportCtx)return;
  var skip=!!($("#csvSkipDup")||{}).checked;
  var stats=csvImportStats(csvImportCtx,skip);
  var countEl=$("#csvImpCount"),statsEl=$("#csvImpStats"),btn=$("#csvImpBtn");
  if(countEl)countEl.textContent=stats.count+" 筆";
  if(statsEl)statsEl.innerHTML=csvStatsHtml(stats);
  if(btn){btn.innerHTML="匯入 "+stats.count+" 筆 "+icon("paw");btn.disabled=!stats.count}
}
function confirmCsvImport(){
  var ctx=csvImportCtx;
  if(!ctx)return;
  var ledger=ledgerById(($("#csvLedger")||{}).value||activeLedger().id);
  var skipDup=!!($("#csvSkipDup")||{}).checked;
  var parentTag=!!($("#csvParentTag")||{}).checked;
  syncCsvImportChoices();
  var accBySourceName={};
  ctx.accounts.forEach(function(src){
    if(src.defaultTarget==="new"){
      var accType=ACCOUNT_TYPES[src.newType]?src.newType
        :guessAccountMeta(src.name).type;
      var acc={id:uid("acc"),ledgerId:ledger.id,name:src.name,type:accType,currency:src.mainCurrency,
        opening:0,icon:ACCOUNT_TYPE_ICONS[accType],color:PALETTE[state.accounts.length%PALETTE.length],
        archived:false,includeInAssets:true};
      if(accType==="investment"){
        /* 跟新增帳戶編輯器一致的預設：交割未設定、手續費跟隨全域 */
        acc.settlementAccountId=null;acc.settlementAccountNo="";
        acc.feeMode="global";
      }
      state.accounts.push(acc);
      accBySourceName[src.name]=acc;
    }else{
      accBySourceName[src.name]=accountById(src.defaultTarget);
    }
  });
  var catCache={};
  var findOrCreateParent=function(name,type){
    var key="P|"+type+"|"+name;
    if(catCache[key])return catCache[key];
    var par=state.categories.filter(function(c){
      return c.type===type&&c.name===name&&!c.parentId})[0];
    if(!par&&name!==UNGROUPED_CATEGORY_NAME){
      /* 之前被放在未分類底下的同名小類別，現在確定是大類別就升上去 */
      var ung=state.categories.filter(function(c){
        return c.type===type&&c.name===UNGROUPED_CATEGORY_NAME&&!c.parentId})[0];
      var placeholder=ung?state.categories.filter(function(c){
        return c.type===type&&c.name===name&&c.parentId===ung.id})[0]:null;
      if(placeholder){placeholder.parentId=null;par=placeholder}
    }
    if(!par){
      par={id:uid("cat"),name:name,icon:guessCategoryIcon(name,type),type:type,
        color:PALETTE[state.categories.length%PALETTE.length],archived:false,
        parentId:null,explicitParent:true};
      state.categories.push(par);
    }
    par.explicitParent=true;
    if(par.archived)par.archived=false;
    catCache[key]=par;
    return par;
  };
  /* 在指定大類別底下找／建同名小類別。已有同名單層分類就收編進來
     （本身已有小類別的除外，收編會變三層；adoptExplicit=false 時，
     明確建立的大類別也不收編——CSV 預設放到未分類時保護它，
     使用者親自選歸屬時才允許收編）。 */
  var findOrCreateSub=function(parent,name,type,adoptExplicit){
    var key=type+"|"+parent.id+"|"+name;
    if(catCache[key])return catCache[key];
    var cat=state.categories.filter(function(c){
      return c.type===type&&c.name===name&&c.parentId===parent.id})[0];
    if(!cat){
      var flat=state.categories.filter(function(c){
        return c.type===type&&c.name===name&&!c.parentId&&c.id!==parent.id&&
          (adoptExplicit||!c.explicitParent)&&
          !state.categories.some(function(k){return k.parentId===c.id})})[0];
      if(flat){flat.parentId=parent.id;flat.explicitParent=false;cat=flat}
    }
    if(!cat){
      cat={id:uid("cat"),name:name,icon:guessCategoryIcon(name,type),type:type,
        color:PALETTE[state.categories.length%PALETTE.length],archived:false,
        parentId:parent.id,explicitParent:false};
      state.categories.push(cat);
    }else if(cat.archived)cat.archived=false;
    if(parent.archived)parent.archived=false;
    catCache[key]=cat;
    return cat;
  };
  /* effParent 是預覽時算好的歸屬大類別：空字串表示類別本身就是大類別，
     「未分類」表示 CSV 沒有給大類別，放到未分類底下而不是變大類別。 */
  var findOrCreateCat=function(name,type,effParent){
    if(!effParent)return findOrCreateParent(name,type);
    var parent=findOrCreateParent(effParent,type);
    return findOrCreateSub(parent,name,type,
      effParent!==UNGROUPED_CATEGORY_NAME);
  };
  /* 依預覽逐項選的歸屬解析分類；選項失效（分類已被刪／類型不符）
     就退回 CSV 預設，不讓整批匯入失敗。 */
  var catMapByKey={};
  (ctx.catMaps||[]).forEach(function(c){catMapByKey[c.key]=c});
  var resolveCsvCategory=function(r){
    var effParent=r.effParent!=null?r.effParent:
      ((r.parent&&r.parent!==r.category)?r.parent:UNGROUPED_CATEGORY_NAME);
    var item=catMapByKey[r.type+"|"+(r.effParent||"")+"|"+r.category];
    var choice=item?item.choice:"csv";
    if(choice&&choice.indexOf("parent:")===0){
      var parent=categoryById(choice.slice(7));
      if(parent&&!parent.parentId&&parent.type===r.type)
        return findOrCreateSub(parent,r.category,r.type,true);
    }else if(choice&&choice.indexOf("cat:")===0){
      var target=categoryById(choice.slice(4));
      if(target&&target.parentId&&target.type===r.type){
        if(target.archived)target.archived=false;
        var targetParent=categoryById(target.parentId);
        if(targetParent&&targetParent.archived)targetParent.archived=false;
        return target;
      }
    }else if(choice==="selfparent"){
      return findOrCreateParent(r.category,r.type);
    }
    return findOrCreateCat(r.category,r.type,effParent);
  };
  var made=0,skippedSame=0,now=Date.now();
  ctx.rows.forEach(function(r,idx){
    if(skipDup&&r.duplicate)return;
    var acc=accBySourceName[r.account];
    if(!acc)return;
    if(r.type==="transfer"){
      var toAcc=accBySourceName[r.toAccount];
      if(!toAcc)return;
      if(toAcc.id===acc.id){skippedSame++;return}
      /* 金額以轉出帳戶的幣別為準（編輯器也是這樣假設）；
         帳戶幣別和 CSV 不同時換算，餘額才不會跑掉。
         轉入金額同理換算到轉入帳戶幣別，同幣別時就是 CSV 的數字。 */
      var accountAmount=round2(convert(r.amount,r.currency,acc.currency));
      var amount=acc.currency===r.currency?r.amount:accountAmount;
      state.transactions.push({imported:true,
        id:uid("tx"),ledgerId:ledger.id,type:"transfer",date:r.date,
        amount:amount,currency:acc.currency,
        baseAmount:round2(convert(amount,acc.currency,ledger.baseCurrency)),
        accountAmount:accountAmount,
        categoryId:null,accountId:acc.id,toAccountId:toAcc.id,
        toAmount:round2(convert(r.toAmount,r.toCurrency,toAcc.currency)),
        note:r.note,tags:r.tags.slice(),
        parentCategory:"",member:"",
        source:"tiantian",sourceUuid:r.uuid||"",
        createdAt:r.updatedTs||(now-idx),updatedAt:r.updatedTs||now
      });
      made++;
      return;
    }
    var cat=resolveCsvCategory(r);
    var tags=r.tags.slice();
    if(parentTag&&r.parent&&tags.indexOf(r.parent)<0)tags.push(r.parent);
    if(r.member&&r.member!=="自己"&&tags.indexOf("成員:"+r.member)<0)tags.push("成員:"+r.member);
    state.transactions.push({imported:true,
      id:uid("tx"),ledgerId:ledger.id,type:r.type,date:r.date,
      amount:r.amount,currency:r.currency,
      baseAmount:round2(convert(r.amount,r.currency,ledger.baseCurrency)),
      accountAmount:round2(convert(r.amount,r.currency,acc.currency)),
      categoryId:cat.id,accountId:acc.id,toAccountId:null,toAmount:null,
      note:r.note,tags:tags,
      parentCategory:r.parent||"",member:r.member||"",
      source:"tiantian",sourceUuid:r.uuid||"",
      createdAt:r.updatedTs||(now-idx),updatedAt:r.updatedTs||now
    });
    made++;
  });
  csvImportCtx=null;
  closeModal();
  ui.view="list";ui.listMonth="all";ui.listType="all";ui.search="";
  var impCoins=Math.min(made*2,100),impTickets=Math.min(Math.floor(made/20),5);
  if(made>0){var gg=game();gg.coins+=impCoins;gg.tickets+=impTickets}
  commit();
  toast("匯入完成 "+made+" 筆到「"+ledger.name+"」"+
    (skippedSame?"（"+skippedSame+" 筆因轉出、轉入對應到同一帳戶而略過）":"")+
    (made>0?"🐾 小屋獎勵 +"+impCoins+"🪙"+(impTickets?" +"+impTickets+"🎟️":""):""));
}
function decodeCsvBuffer(buf){
  var decoders=["utf-8","big5"],texts={};
  decoders.forEach(function(enc){
    try{texts[enc]=new TextDecoder(enc).decode(buf)}catch(e){texts[enc]=""}
  });
  for(var i=0;i<decoders.length;i++){
    var t=texts[decoders[i]];
    if(t&&t.indexOf("日期")>=0&&t.indexOf("金額")>=0)return t;
  }
  return texts["utf-8"]||texts["big5"]||"";
}
function handleCsvImportFile(file){
  var reader=new FileReader();
  reader.onload=function(){
    try{
      var parsed=parseTiantianCSV(decodeCsvBuffer(reader.result));
      if(parsed.error){
        openModal("<h2>"+icon("inbox")+" 匯入天天記帳</h2>"+
          '<p style="line-height:1.7">這個檔案看起來不是天天記帳匯出的 CSV（'+esc(parsed.error)+"）。</p>"+
          '<p class="small muted">天天記帳有兩種匯出檔，預期的第一列欄位是：</p>'+
          '<p class="small muted" style="margin-bottom:2px">收支檔</p>'+
          "<p style=\"margin-top:0\"><code>日期,類別,大類別,金額,貨幣,帳戶,成員,標籤,備註,收支區分,上次更新,UUID</code></p>"+
          '<p class="small muted" style="margin-bottom:2px">轉帳檔</p>'+
          "<p style=\"margin-top:0\"><code>日期,轉出帳戶,轉出金額,轉出幣別,轉入帳戶,轉入金額,轉入幣別,標籤,備註,上次更新,UUID</code></p>"+
          (parsed.headers&&parsed.headers.length
            ?'<p class="small muted">檔案的第一列是：'+esc(parsed.headers.join("、"))+"</p>":"")+
          '<div class="actions"><button class="btn" data-action="close-modal">知道了</button></div>');
        return;
      }
      openCsvImportPreview(prepareCsvImport(parsed,file.name));
    }catch(e){
      toast("CSV 讀取失敗："+e.message);
    }
  };
  reader.onerror=function(){toast("檔案讀取失敗，請再試一次")};
  reader.readAsArrayBuffer(file);
}
function applyImportedState(obj,sourceLabel){
  if(!obj||!Array.isArray(obj.ledgers)||!obj.ledgers.length)throw new Error("檔案格式不正確");
  var keepClientId=state.settings.clientId;
  var keepMode=state.settings.syncMode,keepInterval=state.settings.intervalMin;
  var base=seedState();
  obj.settings=Object.assign({},base.settings,obj.settings||{});
  obj.rates=Object.assign({},base.rates,obj.rates||{});
  ["accounts","categories","transactions","sealAccount","budgets","recurring","investments","loans","loanPlans","travel"].forEach(function(k){
    if(!Array.isArray(obj[k]))obj[k]=[];
  });
  if(!obj.stockPrices||typeof obj.stockPrices!=="object"||Array.isArray(obj.stockPrices))
    obj.stockPrices={};
  obj.settings.investmentFees=normalizeFeeConfig(obj.settings.investmentFees);
  if(!Array.isArray(obj.settings.settlementHolidays))obj.settings.settlementHolidays=[];
  normalizeAppThemeSettings(obj.settings);
  migrateCategories(obj);
  normalizeTravelEntries(obj);
  migrateAccountLedgers(obj);
  ensureGame(obj);
  obj.settings.clientId=keepClientId||obj.settings.clientId||DEFAULT_GOOGLE_CLIENT_ID;
  obj.settings.syncMode=keepMode;obj.settings.intervalMin=keepInterval;
  obj.settings.driveFileId=state.settings.driveFileId;
  obj.settings.lastDriveModifiedTime=state.settings.lastDriveModifiedTime;
  state=obj;
  applyAppTheme(); /* 主題跟著備份/雲端資料一起過來 */
  try{armAutoFullscreen()}catch(e){} /* 自動全螢幕設定也跟著過來 */
  if(!state.ledgers.some(function(l){return l.id===state.settings.activeLedgerId}))
    state.settings.activeLedgerId=state.ledgers[0].id;
  ui.month=monthKey(todayStr());ui.selectedDate=todayStr();ui.chartMonth=currentPeriodKey();ui.navStack=[];ui.accountMonth=null;ui.accountDetail=null;ui.loanPerson=null;ui.loanPlanId=null;ui.chartDrills={};
  var auto=generateAutoEntries();
  commit();
  if(applyAutoStockPrices())render({keepScroll:true});
  toast(sourceLabel+"完成"+(auto.total?"，自動補齊 "+auto.total+" 筆"+
    (auto.loan?"（含信用計畫 "+auto.loan+" 期）":""):""));
}
function updateRatesOnline(){
  toast("正在取得最新匯率…");
  fetch("https://open.er-api.com/v6/latest/TWD")
    .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json()})
    .then(function(data){
      if(!data||!data.rates)throw new Error("匯率資料格式錯誤");
      var n=0;
      CURRENCIES.forEach(function(c){
        if(c.code==="TWD")return;
        var perTWD=data.rates[c.code];
        if(perTWD>0){state.rates[c.code]=Math.round((1/perTWD)*100000)/100000;n++}
      });
      commit();toast("已更新 "+n+" 種幣別匯率");
    })
    .catch(function(){toast("線上匯率取得失敗（可能離線），維持目前匯率，可手動修改")});
}


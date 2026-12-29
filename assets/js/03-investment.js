"use strict";
/* ============================================================
   assets/js/03-investment.js（3/11）— 投資/股票：持股重播、手續費、交割日、股價自動更新（assets/prices.json）。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* normalizeFeeConfig() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function feeConfigForAccount(acc){
  if(acc&&acc.feeMode==="custom"&&acc.feeConfig)return normalizeFeeConfig(acc.feeConfig);
  return normalizeFeeConfig(state.settings&&state.settings.investmentFees);
}
function applyFeeRounding(v,rounding,currency){
  var dec=curInfo(currency||"TWD").dec,pow=Math.pow(10,dec);
  /* 加微小 epsilon，避免 854.9999999 這種浮點誤差被捨去成 854 */
  if(rounding==="ceil")return Math.ceil(v*pow-1e-9)/pow;
  if(rounding==="round")return Math.round(v*pow+1e-9)/pow;
  return Math.floor(v*pow+1e-9)/pow;
}
/* 手續費 = 成交金額 × 費率 × 折扣倍率，依小數處理取整，不低於最低手續費 */
function calcStockFee(amount,side,currency){
  amount=+amount||0;
  if(amount<=0)return 0;
  var raw=amount*(+side.ratePct||0)/100*(+side.discount||0);
  if(raw<=0)return 0;
  var fee=applyFeeRounding(raw,side.rounding,currency);
  if(fee<(+side.minFee||0))fee=+side.minFee||0;
  return round2(fee);
}
function calcStockTax(amount,side,currency){
  amount=+amount||0;
  if(amount<=0)return 0;
  return round2(applyFeeRounding(amount*(+side.taxRatePct||0)/100,side.rounding,currency));
}
function settlementHolidays(){
  var list=(state.settings&&state.settings.settlementHolidays)||[];
  var set={};
  (Array.isArray(list)?list:[]).forEach(function(d){if(/^\d{4}-\d{2}-\d{2}$/.test(d))set[d]=true});
  return set;
}
/* 交割日 = 成交日 + 2 個營業日（跳過週六日與「更多」裡設定的假日清單） */
function settlementDateOf(tradeDate){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(tradeDate||""))return tradeDate||"";
  var holidays=settlementHolidays(),d=parseDate(tradeDate),added=0,guard=0;
  while(added<2&&guard++<60){
    d.setDate(d.getDate()+1);
    var dow=d.getDay();
    if(dow===0||dow===6)continue;
    if(holidays[fmtDate(d)])continue;
    added++;
  }
  return fmtDate(d);
}
function stockTradesOf(accountId){
  return (state.investments||[]).filter(function(t){return t.accountId===accountId})
    .slice().sort(function(a,b){
      var da=a.tradeDate||a.date||"",db=b.tradeDate||b.date||"";
      if(da!==db)return da<db?-1:1;
      return (a.createdAt||0)-(b.createdAt||0);
    });
}
function stockPriceKey(symbol,currency){return String(symbol||"").toUpperCase()+"|"+(currency||"TWD")}
function storedStockPrice(symbol,currency){
  var p=(state.stockPrices||{})[stockPriceKey(symbol,currency)];
  return (p&&+p.price>0)?p:null;
}
/* 分割／合併時現價同步調整（分割 1 變 2，現價除以 2），市值才不會跳一倍；
   調整後的價格視同手動更新，避免分割前的舊收盤價又被排程套回來 */
function adjustStoredPriceForSplit(symbol,currency,factor){
  var stored=storedStockPrice(symbol,currency);
  if(stored&&factor>0)setStoredStockPrice(symbol,currency,+stored.price/factor,
    {source:"manual"});
}
/* 現價紀錄帶來源與「價格所屬時間」asOf：auto＝排程收盤價（asOf 為收盤日
   13:30），manual＝手動更新，trade＝買賣成交價。排程套用時只覆蓋比收盤價
   舊的紀錄，使用者手動更新的新價格不會被舊收盤價蓋掉。 */
function setStoredStockPrice(symbol,currency,price,opts){
  if(!(price>0))return;
  opts=opts||{};
  if(!state.stockPrices||typeof state.stockPrices!=="object")state.stockPrices={};
  state.stockPrices[stockPriceKey(symbol,currency)]={
    price:+price,updatedAt:Date.now(),
    source:opts.source||"manual",
    priceDate:opts.priceDate||null,
    asOf:opts.asOf||Date.now()
  };
}
/* 重播某投資帳戶全部交易，算出每檔持股與帳戶彙總 */
function computeHoldings(acc){
  var map={},order=[],buyTotal=0,sellProceeds=0;
  stockTradesOf(acc.id).forEach(function(t){
    var sym=String(t.symbol||"").toUpperCase();
    if(!sym)return;
    var h=map[sym];
    if(!h){
      h=map[sym]={symbol:sym,name:"",shares:0,cost:0,realized:0,dividends:0,dividendFees:0,trades:[]};
      order.push(sym);
    }
    if(t.name)h.name=t.name;
    h.trades.push(t);
    var shares=+t.shares||0,price=+t.price||0,fee=+t.fee||0,tax=+t.tax||0;
    if(t.kind==="buy"){
      var total=shares*price+fee;
      h.shares+=shares;h.cost+=total;buyTotal+=total;
    }else if(t.kind==="sell"){
      var avg=h.shares>0?h.cost/h.shares:0;
      var proceeds=shares*price-fee-tax;
      var soldCost=avg*Math.min(shares,h.shares);
      h.realized+=proceeds-soldCost;
      h.shares-=shares;h.cost-=soldCost;sellProceeds+=proceeds;
      if(h.shares<=0.0000001){h.shares=Math.max(0,h.shares);if(h.shares===0)h.cost=0}
    }else if(t.kind==="dividend"){
      /* 股息也有手續費（匯費等）：實收淨額＝現金股利－手續費，
         淨額從總成本扣除，平均成本跟著降低；手續費等於把成本加回來。 */
      var divNet=(+t.cashAmount||0)-(+t.fee||0);
      h.dividends+=divNet;
      h.dividendFees+=+t.fee||0;
      h.cost-=divNet;
      h.shares+=+t.stockShares||0;
    }else if(t.kind==="split"){
      var factor=+t.splitFactor||1;
      if(factor>0)h.shares*=factor;
    }
  });
  var holdings=order.map(function(sym){
    var h=map[sym];
    h.shares=Math.round(h.shares*1000000)/1000000;
    h.cost=round2(h.cost);
    h.realized=round2(h.realized);h.dividends=round2(h.dividends);
    h.dividendFees=round2(h.dividendFees);
    h.avgCost=h.shares>0?h.cost/h.shares:0;
    var stored=storedStockPrice(sym,acc.currency);
    h.currentPrice=stored?+stored.price:Math.max(0,h.avgCost);
    h.priceUpdatedAt=stored?stored.updatedAt:null;
    h.priceSource=stored?(stored.source||"manual"):null;
    h.priceDate=stored?(stored.priceDate||null):null;
    h.marketValue=round2(h.shares*h.currentPrice);
    h.unrealized=round2(h.marketValue-h.cost);
    h.unrealizedPct=h.cost>0?h.unrealized/h.cost*100:null;
    return h;
  });
  var open=holdings.filter(function(h){return h.shares>0});
  var mv=0,cost=0,realized=0,dividends=0,dividendFees=0;
  holdings.forEach(function(h){realized+=h.realized;dividends+=h.dividends;
    dividendFees+=h.dividendFees});
  open.forEach(function(h){mv+=h.marketValue;cost+=h.cost});
  return {
    holdings:holdings,open:open,
    closed:holdings.filter(function(h){return h.shares<=0}),
    marketValue:round2(mv),cost:round2(cost),
    unrealized:round2(mv-cost),
    unrealizedPct:cost>0?(mv-cost)/cost*100:null,
    realized:round2(realized),dividends:round2(dividends),dividendFees:round2(dividendFees),
    buyTotal:round2(buyTotal),sellProceeds:round2(sellProceeds)
  };
}
function investmentAccounts(ledgerId){
  return sortedAccounts(state.accounts.filter(function(a){
    return !a.archived&&accountTypeKey(a)==="investment"&&
      (!ledgerId||a.ledgerId===ledgerId);
  }));
}

/* ---------------- 股價自動更新（GitHub 排程） ----------------
   倉庫裡的排程（.github/workflows/update-stock-prices.yml）每個交易日
   收盤後抓證交所＋櫃買中心全市場收盤價，寫入 assets/prices.json；
   這裡開啟時讀那個檔，把收盤價套用到持股。抓全市場所以不用維護
   持股清單、代號也不會出現在倉庫裡；非台股另外列在
   assets/stock-symbols.json，排程會抓進 prices.json 的 extra 區。 */
var autoPriceState={status:"idle",data:null,covered:0,missing:[]};
function autoPricesEnabled(){
  return !state.settings||state.settings.autoStockPrices!==false;
}
function autoQuoteFor(symbol){
  var d=autoPriceState.data;
  if(!d)return null;
  var sym=String(symbol||"").toUpperCase();
  var ex=(d.extra||{})[sym];
  if(ex&&+ex.price>0)return {price:+ex.price,date:ex.date||null,
    currency:ex.currency||"USD",asOf:+ex.asOf||0,market:"extra"};
  var tw=(d.twse||{})[sym],tp=(d.tpex||{})[sym],hit=tw||tp;
  if(hit&&+hit[0]>0)return {price:+hit[0],date:hit[1]||null,currency:"TWD",
    asOf:hit[1]?Date.parse(hit[1]+"T13:30:00+08:00"):0,
    market:tw?"twse":"tpex"};
  return null;
}
function autoPriceDataReady(){
  var d=autoPriceState.data;
  return !!(d&&(Object.keys(d.twse||{}).length||Object.keys(d.tpex||{}).length||
    Object.keys(d.extra||{}).length));
}
/* 把排程收盤價套用到所有投資帳戶的持股；只覆蓋比收盤價舊的現價紀錄。
   回傳實際變更檔數；不標記 dirty（每台裝置開啟時都會自己讀股價檔）。 */
function applyAutoStockPrices(){
  autoPriceState.covered=0;autoPriceState.missing=[];
  if(!autoPricesEnabled()||!autoPriceDataReady())return 0;
  var changed=0,missingSeen={};
  investmentAccounts().forEach(function(acc){
    computeHoldings(acc).open.forEach(function(h){
      var q=autoQuoteFor(h.symbol);
      if(!q||q.currency!==acc.currency){
        if(!missingSeen[h.symbol]){
          missingSeen[h.symbol]=true;autoPriceState.missing.push(h.symbol);
        }
        return;
      }
      autoPriceState.covered++;
      var stored=storedStockPrice(h.symbol,acc.currency);
      var storedAsOf=stored?(+stored.asOf||+stored.updatedAt||0):0;
      var shouldApply=!stored||q.asOf>storedAsOf||
        (q.asOf===storedAsOf&&stored.source!=="auto");
      if(shouldApply&&(!stored||+stored.price!==q.price||
          stored.source!=="auto"||stored.priceDate!==q.date)){
        setStoredStockPrice(h.symbol,acc.currency,q.price,
          {source:"auto",priceDate:q.date,asOf:q.asOf});
        changed++;
      }
    });
  });
  if(changed)saveLocal();
  return changed;
}
function fetchAutoStockPrices(opts){
  opts=opts||{};
  if(autoPriceState.status==="loading")return;
  if(!autoPricesEnabled()&&!opts.manual)return;
  autoPriceState.status="loading";
  if(opts.manual)toast("正在讀取排程股價…");
  fetch("assets/prices.json"+(opts.manual?"?t="+Date.now():""),
      {cache:opts.manual?"no-store":"default"})
    .then(function(r){
      if(!r.ok)throw new Error("HTTP "+r.status);
      return r.json();
    })
    .then(function(data){
      if(!data||typeof data!=="object")throw new Error("股價檔格式錯誤");
      autoPriceState.data=data;
      autoPriceState.status=autoPriceDataReady()?"ok":"empty";
      var changed=applyAutoStockPrices();
      if(opts.manual){
        if(autoPriceState.status==="empty")
          toast("股價檔還是空的，排程還沒跑過（設定方式在「更多 → 股價自動更新」）");
        else toast("已讀取最新收盤價，更新 "+changed+" 檔持股 📈");
      }
      if(ui.view==="investment"||ui.view==="more")render({keepScroll:true});
    })
    .catch(function(){
      autoPriceState.status="error";
      if(opts.manual)
        toast("讀不到 assets/prices.json，排程可能還沒設定好（見「更多 → 股價自動更新」）");
      if(ui.view==="investment"||ui.view==="more")render({keepScroll:true});
    });
}
function fmtShortDate(dateStr){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateStr||""))return dateStr||"";
  return (+dateStr.slice(5,7))+"/"+(+dateStr.slice(8,10));
}
/* 持股現價來源標籤：12/28 收盤／手動更新 12/29 10:00／成交價／以成本估計 */
function priceSourceLabel(h){
  if(!h.priceUpdatedAt)return "以成本估計";
  if(h.priceSource==="auto")
    return (h.priceDate?fmtShortDate(h.priceDate)+" ":"")+"收盤";
  if(h.priceSource==="trade")return "成交價";
  return "手動更新 "+fmtTime(h.priceUpdatedAt);
}
/* 自動更新狀態一句話（投資頁與「更多」共用） */
function autoPriceStatusText(){
  if(!autoPricesEnabled())
    return "股價自動更新已關閉，現價維持目前數值，可在持股頁手動更新。";
  var d=autoPriceState.data,dates=(d&&d.dates)||{};
  if(autoPriceState.status==="ok"){
    var parts=[];
    if(dates.twse)parts.push("上市 "+fmtShortDate(dates.twse));
    if(dates.tpex)parts.push("上櫃 "+fmtShortDate(dates.tpex));
    var text="股價自動更新中："+(parts.length?parts.join("、")+" 收盤價":"收盤價")+
      "（每個交易日收盤後由 GitHub 排程更新，開啟記帳本自動套用）";
    if(autoPriceState.covered)
      text+="，涵蓋 "+autoPriceState.covered+" 檔持股";
    text+="。";
    if(autoPriceState.missing.length)
      text+="以下持股不在股價檔裡："+autoPriceState.missing.join("、")+
        "（非台股要加進 assets/stock-symbols.json，見「更多 → 股價自動更新」）。";
    return text;
  }
  if(autoPriceState.status==="loading")return "正在讀取排程股價…";
  if(autoPriceState.status==="empty")
    return "排程股價檔還是空的，GitHub 排程還沒跑過。設定方式在「更多 → 股價自動更新」；"+
      "在那之前現價先用手動更新的數值。";
  if(autoPriceState.status==="error")
    return "讀不到排程股價檔 assets/prices.json，現價先用手動更新的數值。"+
      "設定方式在「更多 → 股價自動更新」。";
  return "股價會在每個交易日收盤後由 GitHub 排程自動更新。";
}
/* 目前持股裡需要另外抓的非台股代號（產生 stock-symbols.json 用） */
function extraSymbolsNeeded(){
  var seen={},out=[];
  investmentAccounts().forEach(function(acc){
    computeHoldings(acc).open.forEach(function(h){
      var q=autoQuoteFor(h.symbol);
      if((!q||q.currency!==acc.currency)&&!seen[h.symbol]){
        seen[h.symbol]=true;out.push(h.symbol);
      }
    });
  });
  return out;
}
function downloadWorkflowFile(){
  fetch("assets/update-stock-prices.yml",{cache:"no-store"})
    .then(function(r){
      if(!r.ok)throw new Error("HTTP "+r.status);
      return r.text();
    })
    .then(function(text){
      downloadFile("update-stock-prices.yml",text,"text/yaml;charset=utf-8");
      toast("排程檔已下載，放到倉庫的 .github/workflows/ 資料夾裡");
    })
    .catch(function(){toast("排程檔下載失敗，請確認 assets/update-stock-prices.yml 有一起推上倉庫")});
}
function downloadSymbolsFile(){
  var symbols=extraSymbolsNeeded();
  var payload={
    "_說明":"非台股（美股等）才需要填在這裡：把代號加進 symbols 清單，"+
      "GitHub 排程會另外抓這些代號的收盤價。台股上市／上櫃不用填，"+
      "排程抓的是全市場，自動涵蓋。",
    symbols:symbols
  };
  downloadFile("stock-symbols.json",JSON.stringify(payload,null,2)+"\n",
    "application/json;charset=utf-8");
  toast(symbols.length
    ?"已依目前持股產生 stock-symbols.json（"+symbols.join("、")+"），放到倉庫 assets/ 覆蓋"
    :"目前持股都是台股，不用填清單；範本已下載備用");
}
function fmtShares(n){
  return (+n||0).toLocaleString("zh-TW",{minimumFractionDigits:0,maximumFractionDigits:4});
}
function fmtPrice(n,currency){
  var c=curInfo(currency);
  return c.symbol+(+n||0).toLocaleString("zh-TW",{minimumFractionDigits:0,maximumFractionDigits:4});
}
function fmtPct(p){
  if(p==null||!isFinite(p))return "—";
  return (p>0?"+":"")+p.toFixed(2)+"%";
}
function tradeKindLabel(t){
  if(t.kind==="buy")return "買進";
  if(t.kind==="sell")return "賣出";
  if(t.kind==="dividend")return "股息";
  if(t.kind==="split")return (+t.splitFactor>=1)?"股票分割":"股票合併";
  return t.kind;
}
function tradeCashTotal(t){
  var shares=+t.shares||0,price=+t.price||0,fee=+t.fee||0,tax=+t.tax||0;
  if(t.kind==="buy")return round2(shares*price+fee);
  if(t.kind==="sell")return round2(shares*price-fee-tax);
  if(t.kind==="dividend")return round2((+t.cashAmount||0)-(+t.fee||0));
  return 0;
}
/* 檢查一組交易（依日期重播）賣出股數不會超過當時持股 */
function validateTradeList(list){
  var shares={};
  var sorted=list.slice().sort(function(a,b){
    var da=a.tradeDate||a.date||"",db=b.tradeDate||b.date||"";
    if(da!==db)return da<db?-1:1;
    return (a.createdAt||0)-(b.createdAt||0);
  });
  for(var i=0;i<sorted.length;i++){
    var t=sorted[i],sym=String(t.symbol||"").toUpperCase();
    shares[sym]=shares[sym]||0;
    if(t.kind==="buy")shares[sym]+=+t.shares||0;
    else if(t.kind==="sell"){
      if((+t.shares||0)>shares[sym]+0.000001)
        return "「"+sym+"」在 "+(t.tradeDate||t.date)+" 賣出 "+fmtShares(t.shares)+
          " 股，超過當時持股 "+fmtShares(shares[sym])+" 股，請檢查日期與股數";
      shares[sym]-=+t.shares||0;
    }
    else if(t.kind==="dividend")shares[sym]+=+t.stockShares||0;
    else if(t.kind==="split")shares[sym]*=(+t.splitFactor||1);
  }
  return "";
}
/* 買賣／現金股利同步交割紀錄到記帳明細（轉帳或股息收入），
   帶 investmentTradeId 標記，只能從投資頁修改，避免兩邊對不起來。 */
function syncTradeTx(trade){
  state.transactions=state.transactions.filter(function(t){
    return t.investmentTradeId!==trade.id;
  });
  var acc=accountById(trade.accountId);
  if(!acc)return;
  var settleAcc=trade.settlementAccountId?accountById(trade.settlementAccountId):null;
  if(settleAcc&&settleAcc.id===acc.id)settleAcc=null;
  var ledger=ledgerById(trade.ledgerId||acc.ledgerId||activeLedger().id);
  var base=ledger.baseCurrency;
  var label=tradeKindLabel(trade)+" "+trade.symbol+(trade.name?" "+trade.name:"");
  var tx=null;
  if((trade.kind==="buy"||trade.kind==="sell")&&settleAcc){
    var total=tradeCashTotal(trade);
    var fromAcc=trade.kind==="buy"?settleAcc:acc;
    var toAcc=trade.kind==="buy"?acc:settleAcc;
    tx={
      id:uid("tx"),ledgerId:ledger.id,type:"transfer",
      date:trade.settleDate||trade.tradeDate,
      amount:round2(convert(total,acc.currency,fromAcc.currency)),
      currency:fromAcc.currency,categoryId:null,
      accountId:fromAcc.id,toAccountId:toAcc.id,
      toAmount:round2(convert(total,acc.currency,toAcc.currency)),
      baseAmount:round2(convert(total,acc.currency,base)),
      accountAmount:round2(convert(total,acc.currency,fromAcc.currency)),
      note:label+" "+fmtShares(trade.shares)+" 股 @ "+fmtPrice(trade.price,acc.currency)+
        "（交割）"+(trade.note?" · "+trade.note:""),
      tags:["投資"],investmentTradeId:trade.id,
      createdAt:trade.createdAt||Date.now(),updatedAt:Date.now()
    };
  }else if(trade.kind==="dividend"&&tradeCashTotal(trade)>0){
    var divNet=tradeCashTotal(trade);
    var target=settleAcc||acc;
    var cat=state.categories.filter(function(c){
      return c.type==="income"&&c.name==="股息"})[0]
      ||state.categories.filter(function(c){
        return c.type==="income"&&c.name==="投資"})[0]||null;
    tx={
      id:uid("tx"),ledgerId:ledger.id,type:"income",
      date:trade.tradeDate,
      amount:divNet,currency:acc.currency,
      categoryId:cat?cat.id:null,
      accountId:target.id,toAccountId:null,toAmount:null,
      baseAmount:round2(convert(divNet,acc.currency,base)),
      accountAmount:round2(convert(divNet,acc.currency,target.currency)),
      note:label+" 現金股利 "+fmtMoney(+trade.cashAmount||0,acc.currency)+
        ((+trade.fee||0)>0?" －手續費 "+fmtMoney(+trade.fee,acc.currency)+
          " ＝實收 "+fmtMoney(divNet,acc.currency):"")+
        (trade.note?" · "+trade.note:""),
      tags:["投資"],investmentTradeId:trade.id,
      createdAt:trade.createdAt||Date.now(),updatedAt:Date.now()
    };
  }
  if(tx)state.transactions.push(tx);
}


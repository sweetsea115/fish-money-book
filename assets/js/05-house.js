"use strict";
/* ============================================================
   assets/js/05-house.js（5/11）— 小屋遊戲：主題/家具目錄、2D 繪圖（PAINT）、遊戲狀態、任務獎勵、擺放、圓形選單。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- 芋圓 & 我的微縮世界 ---------------- */
function yuyuanSVG(cls){
  return '<svg class="'+(cls||"")+'" viewBox="0 0 120 112" role="img" aria-label="芋圓，白色長毛布偶貓" xmlns="http://www.w3.org/2000/svg">'+
  '<path d="M92 94 Q112 88 108 64 Q105 50 94 54 Q103 68 94 80Z" fill="#fff" stroke="#e3d5c8" stroke-width="2.5"/>'+
  '<path d="M108 64 Q105 50 94 54 Q100 62 101 70 Q107 70 108 64Z" fill="#b79ced"/>'+
  '<ellipse cx="58" cy="96" rx="27" ry="13" fill="#fff" stroke="#e3d5c8" stroke-width="2.5"/>'+
  '<path d="M24 38 L18 8 Q18 3 23 6 L46 22Z" fill="#fff" stroke="#e3d5c8" stroke-width="2.5" stroke-linejoin="round"/>'+
  '<path d="M92 38 L98 8 Q98 3 93 6 L70 22Z" fill="#cdbcf2" stroke="#b79ced" stroke-width="2.5" stroke-linejoin="round"/>'+
  '<path d="M27 32 L24 17 L39 26Z" fill="#f6c9d8"/><path d="M89 32 L92 17 L77 26Z" fill="#f6c9d8"/>'+
  '<ellipse cx="58" cy="54" rx="42" ry="38" fill="#fff" stroke="#e3d5c8" stroke-width="2.5"/>'+
  '<path d="M76 20 Q98 28 99 54 Q90 40 75 38 Q69 28 76 20Z" fill="#cdbcf2" opacity=".9"/>'+
  '<ellipse cx="42" cy="54" rx="5.4" ry="8.4" fill="#4a3527"/><ellipse cx="74" cy="54" rx="5.4" ry="8.4" fill="#4a3527"/>'+
  '<circle cx="40.4" cy="50.6" r="2.2" fill="#fff"/><circle cx="72.4" cy="50.6" r="2.2" fill="#fff"/>'+
  '<ellipse cx="58" cy="66" rx="4" ry="3" fill="#ef6a8a"/>'+
  '<path d="M58 69 Q58 74 52 74 M58 69 Q58 74 64 74" fill="none" stroke="#8a6d5a" stroke-width="2" stroke-linecap="round"/>'+
  '<ellipse cx="30" cy="66" rx="7.5" ry="4.6" fill="#ffd9e4"/><ellipse cx="86" cy="66" rx="7.5" ry="4.6" fill="#ffd9e4"/>'+
  '<path d="M12 58 L27 61 M14 71 L27 68 M104 58 L89 61 M102 71 L89 68" stroke="#d8c6b8" stroke-width="2" stroke-linecap="round"/>'+
  '<circle cx="58" cy="92" r="6" fill="#f5b84c"/><path d="M55 92 h6" stroke="#c9851d" stroke-width="2"/>'+
  '</svg>';
}

/* ============================================================
   我的微縮世界 — 等角小房間收集遊戲（原創設計）
   10 大主題 × 100 件 = 1,000 件家具，造型與配色由程式生成，
   記帳賺金幣與裝潢券，用金幣增建閣樓與庭院。
   另有「夢幻小屋」隱藏系列（theme=10）：商店買不到，
   只能從裝潢券扭蛋機抽到，連續沒抽中會累積保底。
   ============================================================ */
var GAME_ROOMS=[
  {id:"main",name:"主房間",short:"小屋",icon:"sofa",cap:26,assetsGoal:0,coinCost:0},
  {id:"attic",name:"二樓閣樓",short:"閣樓",icon:"window",cap:30,assetsGoal:0,coinCost:6000},
  {id:"garden",name:"戶外庭院",short:"庭院",icon:"tree",cap:34,assetsGoal:0,coinCost:15000}
];
/* 主房間擴建（木工店）：分 4 級，地板 8×8 → 9×9 → 10×10 → 11×11 → 12×12，
   每級多擺 6 件家具，價格逐級漲。閣樓／庭院維持 8×8。
   新空間長在右邊與前方（格子座標原點在後左牆角不動），
   所以舊家具、牆面掛飾、門的位置全部不用搬，存檔只多記一個等級。 */
var ROOM_EXPAND_COSTS=[5000,9000,14000,20000];
var ROOM_EXPAND_CAP_BONUS=6;
function mainRoomLv(){
  var lv=(typeof state!=="undefined"&&state&&state.game)?state.game.roomSizeLv:0;
  return Math.max(0,Math.min(ROOM_EXPAND_COSTS.length,Math.floor(lv)||0));
}
function roomGridSize(roomId){return roomId==="main"?8+mainRoomLv():8}
function roomCap(roomId){
  return roomDef(roomId).cap+(roomId==="main"?mainRoomLv()*ROOM_EXPAND_CAP_BONUS:0);
}
var GAME_THEMES=[
  {name:"北歐暖木",short:"北歐",desc:"奶油白與原木色，打造雜誌感陽光客廳。",wish:"我想要暖暖的陽光感，木頭色的那種喵～",
   pal:["#d9b48f","#f3e7d7","#a8c3a0","#8a6a4a","#fff8ee"]},
  {name:"日式侘寂",short:"侘寂",desc:"榻榻米、紙拉門與枯山水，享受寧靜時光。",wish:"我想要安安靜靜、可以發呆的角落喵。",
   pal:["#cbb99a","#efe6d4","#8a9a7b","#6b5d4f","#f7f1e3"]},
  {name:"復古昭和",short:"昭和",desc:"磨石子地板、布丁聖代燈與老式收音機，重返懷舊喫茶店。",wish:"我想要喫茶店的味道，布丁那種喵！",
   pal:["#e0a458","#f6e3c5","#7fb3a3","#8a5a3b","#fdf3e0"]},
  {name:"森林小木屋",short:"森林",desc:"壁爐、編織地毯與滿滿植栽，把森林搬進家裡。",wish:"我想要很多很多植物，像住在森林裡喵。",
   pal:["#7a9a5b","#e8ddc4","#c47b4a","#4a5d3a","#f2ecd8"]},
  {name:"夢幻甜點屋",short:"甜點",desc:"馬卡龍色系、草莓蛋糕床，滿足少女心。",wish:"我想要甜甜的房間，草莓蛋糕那種喵～",
   pal:["#f6b8d0","#fff0f5","#a8d8f0","#c96a92","#fff7fa"]},
  {name:"賽博電競房",short:"賽博",desc:"霓虹燈管、雙螢幕與升降桌，打造專屬秘密基地。",wish:"我想要會發光的房間，秘密基地喵！",
   pal:["#4a4f7d","#2a2e4a","#37e0d8","#ff5da2","#3a3f6b"]},
  {name:"海洋渡假風",short:"海洋",desc:"藤編吊椅、貝殼燈與藍色浪花地毯，天天都像在海島。",wish:"我想要海邊的感覺，涼涼的喵～",
   pal:["#7fc4c9","#fdf6e9","#f2c879","#3a7d8c","#eefaf8"]},
  {name:"法式優雅",short:"法式",desc:"雕花壁爐、絲絨沙發與水晶吊燈，質感滿分。",wish:"我想要優雅一點，像貴婦貓那樣喵。",
   pal:["#d8c2e0","#f7f0ea","#c9a86a","#7a5d8c","#fbf6f2"]},
  {name:"美式工業",short:"工業",desc:"紅磚牆、鐵件書架與黑膠唱片機，帥氣有個性的閣樓。",wish:"我想要帥帥的閣樓風喵。",
   pal:["#9a6a52","#e8ddd2","#b5543c","#4a4a52","#f2ece4"]},
  {name:"神秘魔法屋",short:"魔法",desc:"漂浮書本、水晶球與魔藥架，屬於夜貓子的奇幻空間。",wish:"我想要有魔法的房間，夜貓子專屬喵✨",
   pal:["#6b5b9e","#3a3260","#f2c879","#2e2a4a","#8a7cc0"]},
  /* 隱藏系列：不進商店與每月願望（wishInfo 只輪替前 10 個主題），
     buildCatalog 也不會幫它生成 100 件，家具清單見 HIDDEN_ITEMS。 */
  {name:"夢幻小屋・隱藏系列",short:"隱藏",desc:"薄荷綠沙發、雛菊地毯、聖誕樹……扭蛋機限定的夢幻家具，商店買不到，只能用抽的喵！",wish:"",
   pal:["#a8d8c0","#fdf3e0","#f6b8d0","#8a6a4a","#fff8ee"]},
  /* 門掛飾：掛在主房間門上，不佔牆面格，商店可買、隨時更換/收回 */
  {name:"門上掛飾",short:"門飾",desc:"掛在主房間門上的小裝飾，花圈、鈴鐺、迎賓牌……換一個心情換一個喵！",wish:"",
   pal:["#a8c3a0","#fdf3e0","#ef6a8a","#8a6a4a","#fff8ee"]}
];
var HIDDEN_THEME=10;
var DOOR_THEME=11;
/* 門掛飾：[id, 名稱, variant, 價格, 稀有度, 配色]，arch=doordecor、cat=door */
var DOOR_ITEMS=[
  ["dx_wreath_green","迎賓花圈・綠",0,180,1,["#639e52","#fdf3e0","#ef6a8a","#8a6a4a"]],
  ["dx_wreath_pink","櫻花花圈・粉",1,260,2,["#f2a7c3","#fff0f5","#ef6a8a","#a87f57"]],
  ["dx_bell","金色門鈴鐺",2,220,1,["#f5b84c","#fff3cf","#c94f7c","#8a6a4a"]],
  ["dx_sign","迎賓小木牌",3,200,1,["#d9b48f","#fff8ee","#7fb3a3","#6b5d4f"]],
  ["dx_garland","星星燈串門簾",4,320,2,["#f9d976","#fff3cf","#b79ced","#8a6a4a"]],
  ["dx_star","芋圓紫星星掛飾",5,280,2,["#b79ced","#f3efff","#f9d976","#7a5dc0"]],
  ["dx_ribbon","蝴蝶結門飾",6,240,1,["#ef6a8a","#ffd9e4","#c94f7c","#8a4a5e"]],
  ["dx_lantern","小燈籠門飾",7,300,2,["#f2c879","#fff3cf","#c96a5a","#8a6a4a"]]
];
/* 隱藏家具：[id 後綴, 名稱, arch, variant, 分類, 寬, 深, 配色]
   arch/variant 對應 PAINT（2D 縮圖）與 BUILD3（3D 造型）的款式分支。 */
var HIDDEN_ITEMS=[
  ["xmastree","聖誕樹與禮物盒","xmastree",0,"med",1,1,["#3f7d4a","#fdf3e0","#c94f4f","#8a6a4a"]],
  ["sofa","薄荷綠雙人沙發","sofa",3,"big",2,1,["#a8d8c0","#e8f5ec","#f6d8a8","#b08968"]],
  ["bed","粉紅絎縫床","bed",3,"big",2,1,["#f3d9cf","#fff5f0","#f6c9d4","#c9a37e"]],
  ["shelf","原木書櫃與花瓶","shelf",3,"big",2,1,["#d9b48f","#fff8ee","#7fb3a3","#8a6a4a"]],
  ["desk","小書桌與螢幕","desk",2,"big",2,1,["#e3c39a","#fff8ee","#7fb3a3","#a87f57"]],
  ["chair","溫莎木椅・湖水綠椅墊","chair",3,"med",1,1,["#d9b48f","#fff8ee","#8fc1b5","#a87f57"]],
  ["lamp","藤編落地燈","lamp",3,"med",1,1,["#e8dcc4","#f3e7d7","#f5b84c","#b08968"]],
  ["sidetable","圓邊桌・下午茶","sidetable",2,"med",1,1,["#e3c39a","#fff8ee","#f6b8d0","#a87f57"]],
  ["nightstand","床頭櫃與小檯燈","nightstand",0,"med",1,1,["#e3c39a","#fff3e0","#e8a2a2","#a87f57"]],
  ["plants","盆栽小花園與澆水壺","plantcluster",0,"med",2,1,["#7cb98a","#fdf3e0","#7fb3c9","#c47b4a"]],
  ["basket","藤編籃與毯子","toybox",2,"med",1,1,["#d9b48f","#fff8ee","#6fa8a0","#a87f57"]],
  ["cushion","黃色圓坐墊","cushion",2,"small",1,1,["#f2d06b","#fff3cf","#e8a13c","#c9a37e"]],
  ["rug","雛菊圓地毯","rug",3,"med",2,2,["#fdf6e9","#ffffff","#f2d06b","#d9c8a8"]],
  ["wreath","聖誕花圈","wreath",0,"wall",0,0,["#4c8a5a","#fdf3e0","#c94f4f","#8a6a4a"]],
  ["clock","原木圓掛鐘","clock",2,"wall",0,0,["#c9a37e","#fff8ee","#e8a13c","#6b5d4f"]],
  ["painting_sun","夕陽山丘掛畫","painting",4,"wall",0,0,["#a8c3a0","#fdf0dc","#e8834f","#b08968"]],
  ["painting_tulip","鬱金香掛畫","painting",5,"wall",0,0,["#7fb3a3","#fdf6ec","#e88ca0","#b08968"]],
  ["window","落地窗與波浪紗簾","window",2,"wall",0,0,["#a8c3a0","#eaf4f8","#ffffff","#b08968"]],
  ["lights","垂墜燈串","stringlights",0,"wall",0,0,["#f9d976","#fff3cf","#e8a13c","#8a6a4a"]]
];
var GACHA_PITY_MAX=15; /* 連續這麼多抽沒出隱藏家具，下一抽必出 */
/* [key, 名稱, 分類, 每主題件數, 寬, 深, 基礎價, 款式名] */
var GAME_ARCH=[
  ["bed","床","big",3,2,1,620,["原木","雲朵","星空"]],
  ["sofa","沙發","big",3,2,1,560,["布面","奶油","格紋"]],
  ["armchair","單人椅","med",2,1,1,300,["圓背","方格"]],
  ["table","桌子","big",3,2,1,380,["原木","圓桌","桌巾"]],
  ["desk","書桌","big",2,2,1,420,["簡約","抽屜"]],
  ["chair","椅子","med",3,1,1,170,["木椅","軟墊","藤編"]],
  ["shelf","書架","big",3,2,1,460,["滿書","植栽","展示"]],
  ["wardrobe","衣櫃","big",2,2,1,540,["雙門","開放"]],
  ["dresser","斗櫃","med",2,1,1,320,["三抽","鏡面"]],
  ["lamp","落地燈","med",3,1,1,220,["布罩","弧形","紙燈"]],
  ["plant","盆栽","med",3,1,1,150,["綠葉","仙人掌","開花"]],
  ["rug","地毯","med",3,2,2,260,["素色","圖騰","圓點"]],
  ["tv","電視櫃","big",2,2,1,520,["大螢幕","復古"]],
  ["mirror","鏡子","wall",2,0,0,200,["圓鏡","拱門"]],
  ["painting","掛畫","wall",4,0,0,180,["風景","貓咪","花束","星空"]],
  ["clock","掛鐘","wall",2,0,0,160,["圓鐘","布穀"]],
  ["window","窗戶","wall",2,0,0,300,["方窗","拱窗"]],
  ["sign","裝飾燈牌","wall",2,0,0,240,["愛心","星星"]],
  ["wallshelf","壁架","wall",2,0,0,170,["小書","小植栽"]],
  ["chandelier","吊燈","wall",1,0,0,420,["水晶"]],
  ["plush","絨毛玩偶","small",3,1,1,90,["貓咪","小熊","兔兔"]],
  ["vase","花瓶","small",2,1,1,110,["鮮花","乾燥花"]],
  ["books","書本堆","small",2,1,1,70,["精裝","漫畫"]],
  ["candle","蠟燭","small",2,1,1,60,["香氛","燭台"]],
  ["cushion","抱枕","small",2,1,1,80,["方枕","圓枕"]],
  ["stool","小凳子","small",2,1,1,120,["圓凳","方凳"]],
  ["bench","長椅","med",2,2,1,280,["木 bench","軟墊"]],
  ["screen","屏風","med",2,2,1,340,["紙拉門","花紋"]],
  ["toybox","玩具箱","med",2,1,1,190,["木箱","藤籃"]],
  ["fireplace","壁爐","big",1,2,1,780,["經典"]],
  ["piano","鋼琴","big",1,2,1,880,["平台"]],
  ["aquarium","水族箱","med",1,1,1,460,["熱帶魚"]],
  ["cattree","貓跳台","med",2,1,1,310,["三層","貓窩"]],
  ["kitchen","小廚房","big",2,2,1,640,["爐台","烘焙"]],
  ["bathtub","浴缸","big",1,2,1,700,["泡泡"]],
  ["computer","電腦組","med",2,1,1,480,["單螢幕","雙螢幕"]],
  ["guitar","吉他","small",1,1,1,260,["木吉他"]],
  ["fountain","小噴泉","med",1,1,1,520,["石造"]],
  ["hammock","吊椅","med",1,1,1,390,["藤編"]],
  ["sidetable","邊桌","med",2,1,1,190,["圓邊桌","抽屜邊桌"]],
  ["petbed","寵物窩","small",1,1,1,140,["雲朵窩"]]
];
var GAME_NAME_OVERRIDE={
  "4_bed_0":"草莓蛋糕床","9_bed_0":"月亮吊床","2_lamp_0":"布丁聖代燈","2_tv_1":"老式收音機櫃",
  "5_desk_0":"升降電競桌","5_computer_1":"雙螢幕電競組","5_sign_0":"霓虹愛心燈管","5_sign_1":"霓虹星星燈管",
  "6_hammock_0":"藤編吊椅","6_lamp_0":"貝殼燈","6_rug_0":"藍色浪花地毯",
  "7_sofa_0":"絲絨沙發","7_chandelier_0":"水晶吊燈","7_fireplace_0":"雕花壁爐",
  "8_shelf_0":"鐵件書架","8_wallpaper_7":"紅磚牆紙","1_rug_0":"榻榻米地墊","1_screen_0":"紙拉門屏風",
  "0_sofa_1":"奶油布沙發","9_books_0":"漂浮書本","9_vase_0":"水晶球","9_shelf_0":"魔藥架",
  "3_fireplace_0":"石造壁爐","3_rug_1":"編織地毯","4_table_1":"馬卡龍圓桌","4_chair_1":"杯子蛋糕椅"
};
var WALL_MOTIFS=["dots","stripes","diamond","stars","waves","grid","floral","bricks"];
var WALL_NAMES=["奶油","霧色","晨光","花園","夜幕","雲朵","暖陽","夢境"];
var FLOOR_MOTIFS=["planks","checker","tatami","terrazzo","tiles","carpet","marble","herring"];
var FLOOR_NAMES=["原木","花磚","榻榻米","磨石子","方磚","絨毯","大理石","人字拼"];
function shade(hex,p){
  var n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;
  var t=p<0?0:255,a=Math.abs(p)/100;
  r=Math.round(r+(t-r)*a);g=Math.round(g+(t-g)*a);b=Math.round(b+(t-b)*a);
  return "#"+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
}
var CATALOG=null,ITEM_BY_ID={};
function buildCatalog(){
  if(CATALOG)return CATALOG;
  CATALOG=[];ITEM_BY_ID={};
  GAME_THEMES.forEach(function(th,ti){
    if(ti>=HIDDEN_THEME)return; /* 隱藏系列與門掛飾不生成主題家具（清單另外加） */
    var pal=th.pal;
    WALL_MOTIFS.forEach(function(motif,vi){
      var bases=[pal[4],pal[1],shade(pal[0],45),shade(pal[2],35),pal[3],shade(pal[1],12),shade(pal[0],18),shade(pal[2],55)];
      var accents=[pal[0],pal[2],pal[3],pal[0],pal[2],pal[0],pal[3],pal[0]];
      var item={id:"t"+ti+"_wallpaper_"+vi,theme:ti,arch:"wallpaper",variant:vi,
        name:GAME_NAME_OVERRIDE[ti+"_wallpaper_"+vi]||(th.short+WALL_NAMES[vi]+"牆紙"),
        cat:"surface",surface:"wall",motif:motif,base:bases[vi],accent:accents[vi],
        colors:[bases[vi],accents[vi],pal[0],pal[3]],fw:0,fd:0,
        rarity:vi===4?3:(vi%3===0?2:1),price:0};
      item.price=Math.round((170+vi*22)*(item.rarity===3?1.9:item.rarity===2?1.3:1)/5)*5;
      CATALOG.push(item);ITEM_BY_ID[item.id]=item;
    });
    FLOOR_MOTIFS.forEach(function(motif,vi){
      var bases=[pal[0],pal[1],shade(pal[2],20),shade(pal[1],-6),shade(pal[0],25),pal[2],shade(pal[4],-4),shade(pal[3],15)];
      var accents=[pal[3],pal[0],pal[3],pal[2],pal[3],pal[4],pal[0],pal[1]];
      var item={id:"t"+ti+"_floor_"+vi,theme:ti,arch:"floor",variant:vi,
        name:th.short+FLOOR_NAMES[vi]+"地板",
        cat:"surface",surface:"floor",motif:motif,base:bases[vi],accent:accents[vi],
        colors:[bases[vi],accents[vi],pal[0],pal[3]],fw:0,fd:0,
        rarity:vi===6?3:(vi%3===1?2:1),price:0};
      item.price=Math.round((210+vi*24)*(item.rarity===3?1.9:item.rarity===2?1.3:1)/5)*5;
      CATALOG.push(item);ITEM_BY_ID[item.id]=item;
    });
    GAME_ARCH.forEach(function(a,ai){
      var key=a[0],aname=a[1],cat=a[2],count=a[3],fw=a[4],fd=a[5],basePrice=a[6],labels=a[7];
      for(var vi=0;vi<count;vi++){
        var rot=[[pal[0],pal[1],pal[2],pal[3]],[pal[1],pal[2],pal[0],pal[3]],
                 [pal[2],pal[0],pal[1],pal[3]],[pal[3],pal[2],pal[1],pal[0]]][vi%4];
        var h=(ti*131+ai*37+vi*53)%100;
        var rarity=h<55?1:(h<86?2:3);
        var price=basePrice*[1,1.3,1.65,2.1][vi]*(rarity===3?1.7:rarity===2?1.25:1);
        var nm=GAME_NAME_OVERRIDE[ti+"_"+key+"_"+vi]||
          (th.short+aname+(count>1?"・"+labels[vi]:""));
        if(key==="bench")nm=th.short+"長椅"+(vi?"・軟墊":"・原木");
        var item={id:"t"+ti+"_"+key+"_"+vi,theme:ti,arch:key,variant:vi,name:nm,
          cat:cat,surface:null,motif:null,colors:rot,fw:fw,fd:fd,rarity:rarity,
          price:Math.max(30,Math.round(price/5)*5)};
        CATALOG.push(item);ITEM_BY_ID[item.id]=item;
      }
    });
  });
  DOOR_ITEMS.forEach(function(d){
    var item={id:d[0],theme:DOOR_THEME,arch:"doordecor",variant:d[2],name:d[1],
      cat:"door",surface:null,motif:null,colors:d[5],fw:0,fd:0,
      rarity:d[4],price:d[3]};
    CATALOG.push(item);ITEM_BY_ID[item.id]=item;
  });
  HIDDEN_ITEMS.forEach(function(h){
    var item={id:"hx_"+h[0],theme:HIDDEN_THEME,arch:h[2],variant:h[3],name:h[1],
      cat:h[4],surface:null,motif:null,colors:h[7],fw:h[5],fd:h[6],
      rarity:4,price:0,hidden:true};
    CATALOG.push(item);ITEM_BY_ID[item.id]=item;
  });
  return CATALOG;
}
function themeTotal(ti){
  return ti===HIDDEN_THEME?HIDDEN_ITEMS.length:ti===DOOR_THEME?DOOR_ITEMS.length:100;
}
function gameItem(id){buildCatalog();return ITEM_BY_ID[id]||null}
function starsHtml(r){return '<span class="stars" aria-label="'+r+' 星">'+icon("star").repeat(r)+"</span>"}

/* ---- 等角繪圖小工具：原點在家具佔地中心地面 ---- */
function pts(arr){return arr.map(function(p){return Math.round(p[0]*10)/10+","+Math.round(p[1]*10)/10}).join(" ")}
function isoBox(w,d,h,cTop,cLeft,cRight){
  var A=[(-w+d)/2*42,(-w-d)/2*21],B=[(w+d)/2*42,(w-d)/2*21],
      C=[(w-d)/2*42,(w+d)/2*21],D=[(-w-d)/2*42,(-w+d)/2*21];
  var up=function(p){return [p[0],p[1]-h]};
  return '<polygon points="'+pts([D,C,up(C),up(D)])+'" fill="'+cLeft+'"/>'+
    '<polygon points="'+pts([C,B,up(B),up(C)])+'" fill="'+cRight+'"/>'+
    '<polygon points="'+pts([A,B,C,D].map(up))+'" fill="'+cTop+'"/>';
}
function isoOff(x,y){return "translate("+Math.round((x-y)*42)+","+Math.round((x+y)*21)+")"}
function frontPanel(w,h,yBase,fill,extra){
  return '<g transform="translate(0,'+yBase+') matrix(1,0.5,0,1,0,0)"><rect x="'+(-w/2)+'" y="'+(-h)+
    '" width="'+w+'" height="'+h+'" fill="'+fill+'"/>'+(extra||"")+"</g>";
}
function sparkles(color){
  return '<path d="M-34 -78 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5Z" fill="'+color+'"/>'+
    '<path d="M30 -58 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2Z" fill="'+color+'"/>';
}

/* ---- 家具繪圖器：c=[主色,副色,點綴,深色]，v=款式 ---- */
function sofaPaint(c,w,backH){
  var s='<g transform="'+isoOff(0,-0.34)+'">'+isoBox(w,0.34,backH,shade(c[0],12),c[0],shade(c[0],-14))+"</g>";
  s+='<g transform="'+isoOff(-w/2+0.14,0)+'">'+isoBox(0.28,0.95,44,shade(c[0],16),shade(c[0],2),shade(c[0],-16))+"</g>";
  s+='<g transform="'+isoOff(w/2-0.14,0)+'">'+isoBox(0.28,0.95,44,shade(c[0],16),shade(c[0],2),shade(c[0],-16))+"</g>";
  s+=isoBox(w-0.2,0.92,30,shade(c[0],22),c[0],shade(c[0],-12));
  s+='<g transform="'+isoOff(-w/4,0.08)+' translate(0,-30)">'+isoBox(w/2-0.24,0.72,9,c[1],shade(c[1],-8),shade(c[1],-18))+"</g>";
  s+='<g transform="'+isoOff(w/4,0.08)+' translate(0,-30)">'+isoBox(w/2-0.24,0.72,9,shade(c[1],6),c[1],shade(c[1],-14))+"</g>";
  s+='<rect x="-8" y="-62" width="17" height="17" rx="4" transform="rotate(8)" fill="'+c[2]+'"/>';
  return s;
}
var PAINT={
  bed:function(c,v){
    var s='<g transform="'+isoOff(-0.88,0)+'">'+isoBox(0.24,1.05,72,shade(c[3],14),c[3],shade(c[3],-16))+"</g>";
    s+=isoBox(1.95,1.05,26,shade(c[0],8),c[0],shade(c[0],-16));
    s+='<g transform="translate(0,-26)">'+isoBox(1.86,0.96,12,"#fffdf8","#f3ead9","#e6dbc4")+"</g>";
    s+='<g transform="'+isoOff(0.34,0)+' translate(0,-36)">'+isoBox(1.2,0.98,10,shade(c[2],14),c[2],shade(c[2],-16))+"</g>";
    s+='<g transform="'+isoOff(-0.62,0)+' translate(0,-38)">'+isoBox(0.42,0.62,11,"#ffffff","#f6efe2","#e9dfca")+"</g>";
    if(v===2)s+=sparkles(c[2]);
    return s;
  },
  sofa:function(c,v){return sofaPaint(c,1.95,64)},
  armchair:function(c,v){return sofaPaint(c,1.05,60)},
  table:function(c,v){
    var s="";
    if(v===1){
      s+='<path d="M-6 -6 L-14 2 M6 -6 L14 2 M0 -4 L0 4" stroke="'+shade(c[3],-6)+'" stroke-width="5" stroke-linecap="round"/>';
      s+='<ellipse cx="0" cy="-40" rx="46" ry="23" fill="'+shade(c[0],14)+'"/>';
      s+='<ellipse cx="0" cy="-44" rx="46" ry="23" fill="'+c[1]+'"/>';
      s+='<circle cx="-10" cy="-48" r="6" fill="'+c[2]+'"/><circle cx="12" cy="-44" r="5" fill="'+shade(c[2],24)+'"/>';
      return s;
    }
    s+='<path d="M-38 -34 L-38 0 M38 -16 L38 4 M-14 -8 L-14 8 M52 -26 L52 2" stroke="'+shade(c[3],-4)+'" stroke-width="5" stroke-linecap="round"/>';
    if(v===2)s+='<polygon points="'+pts([[-52,-30],[0,-56],[52,-30],[0,-4]])+'" fill="'+c[1]+'"/>'+
      '<polygon points="'+pts([[-52,-30],[0,-4],[0,8],[-52,-18]])+'" fill="'+shade(c[1],-10)+'"/>'+
      '<polygon points="'+pts([[0,-4],[52,-30],[52,-18],[0,8]])+'" fill="'+shade(c[1],-20)+'"/>';
    else s+='<g transform="translate(0,-38)">'+isoBox(1.85,0.95,8,shade(c[0],18),c[0],shade(c[0],-16))+"</g>";
    s+='<circle cx="-16" cy="-50" r="6" fill="'+c[2]+'"/><rect x="8" y="-56" width="14" height="9" rx="2" fill="'+c[3]+'"/>';
    return s;
  },
  desk:function(c,v){
    var s='<path d="M-40 -34 L-40 0 M40 -14 L40 4" stroke="'+shade(c[3],-4)+'" stroke-width="5" stroke-linecap="round"/>';
    if(v===1)s+='<g transform="'+isoOff(0.62,0)+'">'+isoBox(0.62,0.85,40,shade(c[0],6),c[0],shade(c[0],-16))+"</g>"+
      frontPanel(34,0,0,"none") ;
    s+='<g transform="translate(0,-42)">'+isoBox(1.9,0.95,8,shade(c[0],18),c[0],shade(c[0],-16))+"</g>";
    s+='<rect x="-34" y="-72" width="30" height="21" rx="3" transform="skewY(0)" fill="'+c[3]+'"/>';
    s+='<rect x="-31" y="-69" width="24" height="15" rx="2" fill="'+shade(c[2],30)+'"/>';
    s+='<path d="M28 -50 L36 -66" stroke="'+c[3]+'" stroke-width="4" stroke-linecap="round"/><circle cx="38" cy="-68" r="6" fill="'+c[2]+'"/>';
    return s;
  },
  chair:function(c,v){
    var s='<path d="M-18 -26 L-18 2 M18 -14 L18 4 M-6 -6 L-6 8 M26 -20 L26 0" stroke="'+shade(c[3],-2)+'" stroke-width="4.5" stroke-linecap="round"/>';
    s+='<g transform="'+isoOff(0,-0.32)+'">'+isoBox(0.78,0.2,52,shade(c[0],14),c[0],shade(c[0],-14))+"</g>";
    s+='<g transform="translate(0,-28)">'+isoBox(0.85,0.8,8,(v===1||v===3)?c[2]:shade(c[0],20),(v===1||v===3)?shade(c[2],-10):c[0],shade(c[0],-16))+"</g>";
    return s;
  },
  shelf:function(c,v){
    var s=isoBox(1.8,0.5,104,shade(c[0],10),c[0],shade(c[0],-18));
    var rows=[-88,-60,-32];
    rows.forEach(function(y,ri){
      s+='<path d="M-52 '+(y+26)+' L28 '+(y-14)+'" stroke="'+shade(c[3],6)+'" stroke-width="4"/>';
      for(var i=0;i<5;i++){
        var bx=-46+i*15,by=y+23-i*7.5;
        if(v===1&&i===3){s+='<circle cx="'+(bx+4)+'" cy="'+(by-12)+'" r="8" fill="'+c[2]+'"/><rect x="'+bx+'" y="'+(by-8)+'" width="9" height="8" fill="'+c[3]+'"/>';continue}
        if(v===2&&i===2){s+='<circle cx="'+(bx+5)+'" cy="'+(by-10)+'" r="7" fill="'+c[2]+'"/>';continue}
        var bc=[c[2],c[3],c[1],shade(c[2],-18),shade(c[0],-24)][(i+ri)%5];
        s+='<polygon points="'+pts([[bx,by],[bx+9,by-4.5],[bx+9,by-24],[bx,by-19.5]])+'" fill="'+bc+'"/>';
      }
    });
    return s;
  },
  wardrobe:function(c,v){
    var s=isoBox(1.8,0.62,112,shade(c[0],10),c[0],shade(c[0],-18));
    if(v===0){
      s+='<path d="M-14 14 L-14 -92 M-52 -8 L28 -48" stroke="'+shade(c[3],4)+'" stroke-width="3" fill="none" opacity=".65"/>';
      s+='<circle cx="-20" cy="-42" r="3.5" fill="'+c[2]+'"/><circle cx="-7" cy="-48" r="3.5" fill="'+c[2]+'"/>';
    }else{
      s+='<polygon points="'+pts([[-48,-6],[24,-42],[24,-96],[-48,-60]])+'" fill="'+shade(c[3],-14)+'"/>';
      [-38,-24,-10,4].forEach(function(x,i){
        s+='<polygon points="'+pts([[x,-16-i*0],[x+10,-21],[x+10,-58],[x,-53]])+'" fill="'+[c[2],c[1],shade(c[2],26),c[0]][i]+'" transform="translate(0,'+(-i*5)+')"/>';
      });
    }
    return s;
  },
  dresser:function(c,v){
    var s=isoBox(0.95,0.62,62,shade(c[0],12),c[0],shade(c[0],-16));
    [-48,-30,-12].forEach(function(y){
      s+='<path d="M-30 '+(y+15)+' L18 '+(y-9)+'" stroke="'+shade(c[3],6)+'" stroke-width="3" opacity=".7"/>';
      s+='<circle cx="-6" cy="'+(y+1)+'" r="3" fill="'+c[2]+'"/>';
    });
    if(v===1)s+='<ellipse cx="-4" cy="-88" rx="17" ry="24" fill="'+shade(c[2],42)+'" stroke="'+c[3]+'" stroke-width="4"/>';
    else s+='<circle cx="-14" cy="-72" r="7" fill="'+c[2]+'"/><rect x="2" y="-76" width="13" height="10" rx="2" fill="'+c[3]+'"/>';
    return s;
  },
  lamp:function(c,v){
    var s='<ellipse cx="0" cy="2" rx="17" ry="7" fill="'+c[3]+'"/>';
    if(v===1){
      s+='<path d="M0 0 Q2 -70 34 -84" fill="none" stroke="'+c[3]+'" stroke-width="5" stroke-linecap="round"/>';
      s+='<path d="M20 -84 L48 -84 L42 -64 L26 -64Z" fill="'+c[2]+'"/><circle cx="34" cy="-60" r="13" fill="'+c[2]+'" opacity=".28"/>';
    }else{
      s+='<path d="M0 0 L0 -66" stroke="'+c[3]+'" stroke-width="5" stroke-linecap="round"/>';
      if(v===2)s+='<rect x="-17" y="-98" width="34" height="40" rx="9" fill="'+c[1]+'"/><path d="M-17 -84 H17 M-17 -70 H17" stroke="'+shade(c[0],-6)+'" stroke-width="3"/>';
      else if(v===3)s+='<rect x="-16" y="-102" width="32" height="42" rx="7" fill="'+c[1]+'"/><path d="M-16 -92 H16 M-16 -82 H16 M-16 -72 H16 M-8 -102 V-60 M0 -102 V-60 M8 -102 V-60" stroke="'+shade(c[0],-14)+'" stroke-width="2.4" opacity=".75"/>';
      else s+='<path d="M-13 -100 L13 -100 L21 -64 L-21 -64Z" fill="'+c[1]+'"/><path d="M-13 -100 L13 -100 L15 -88 L-15 -88Z" fill="'+c[2]+'"/>';
      s+='<circle cx="0" cy="-80" r="24" fill="'+c[2]+'" opacity=".22"/>';
    }
    return s;
  },
  plant:function(c,v){
    var s='<path d="M-17 -22 L17 -22 L12 4 L-12 4Z" fill="'+c[3]+'"/><rect x="-18" y="-27" width="36" height="8" rx="3" fill="'+shade(c[3],16)+'"/>';
    if(v===1){
      s+='<rect x="-8" y="-72" width="16" height="48" rx="8" fill="#5b9a68"/><rect x="-24" y="-56" width="11" height="26" rx="5.5" fill="#6fae7c"/><rect x="13" y="-62" width="11" height="30" rx="5.5" fill="#4c8a5a"/>';
      s+='<circle cx="0" cy="-76" r="6" fill="'+c[2]+'"/>';
    }else{
      var leaf=v===2?c[2]:"#5b9a68",leaf2=v===2?shade(c[2],22):"#7cb98a";
      [[-20,-58,-38],[0,-76,0],[20,-58,38],[-11,-68,-18],[12,-70,18]].forEach(function(L,i){
        s+='<ellipse cx="'+L[0]+'" cy="'+L[1]+'" rx="10" ry="24" transform="rotate('+L[2]+" "+L[0]+" "+L[1]+')" fill="'+(i%2?leaf2:leaf)+'"/>';
      });
      if(v===2)s+='<circle cx="-14" cy="-66" r="6" fill="#fff"/><circle cx="14" cy="-72" r="6" fill="#fff"/><circle cx="0" cy="-56" r="6" fill="'+shade(c[2],30)+'"/>';
    }
    return s;
  },
  rug:function(c,v){
    if(v===3){ /* 雛菊圓地毯 */
      var r='<ellipse cx="0" cy="0" rx="72" ry="40" fill="'+shade(c[0],-7)+'"/>';
      r+='<ellipse cx="0" cy="-3" rx="72" ry="40" fill="'+c[0]+'"/>';
      r+='<ellipse cx="0" cy="-3" rx="62" ry="33" fill="none" stroke="'+shade(c[3],6)+'" stroke-width="3" stroke-dasharray="5 5"/>';
      for(var k=0;k<12;k++){
        var a=k/12*Math.PI*2,px=Math.cos(a)*34,py=-3+Math.sin(a)*19;
        r+='<ellipse cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" rx="15" ry="8" transform="rotate('+(a*57.3).toFixed(0)+" "+px.toFixed(1)+" "+py.toFixed(1)+')" fill="#ffffff"/>';
      }
      r+='<ellipse cx="0" cy="-3" rx="17" ry="10" fill="'+c[2]+'"/>';
      return r;
    }
    var s='<polygon points="'+pts([[0,-80],[80,0],[0,80],[-80,0]])+'" fill="'+c[0]+'"/>';
    s+='<polygon points="'+pts([[0,-64],[64,0],[0,64],[-64,0]])+'" fill="none" stroke="'+c[1]+'" stroke-width="5"/>';
    if(v===1)s+='<polygon points="'+pts([[0,-38],[38,0],[0,38],[-38,0]])+'" fill="'+c[2]+'" opacity=".75"/>';
    else if(v===2){[[-30,0],[0,-30],[30,0],[0,30],[0,0]].forEach(function(p){
      s+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="7" fill="'+c[2]+'"/>';});}
    else s+='<polygon points="'+pts([[0,-30],[30,0],[0,30],[-30,0]])+'" fill="none" stroke="'+c[2]+'" stroke-width="4"/>';
    return s;
  },
  tv:function(c,v){
    var s=isoBox(1.85,0.55,34,shade(c[0],10),c[0],shade(c[0],-16));
    s+='<path d="M-48 -6 L24 -42" stroke="'+shade(c[3],6)+'" stroke-width="3" opacity=".6"/>';
    if(v===1){
      s+='<g transform="translate(-6,-34) matrix(1,0.5,0,1,0,0)"><rect x="-34" y="-40" width="68" height="40" rx="7" fill="'+c[3]+'"/>'+
        '<rect x="-28" y="-34" width="38" height="28" rx="4" fill="'+shade(c[2],36)+'"/>'+
        '<circle cx="20" cy="-26" r="5" fill="'+c[2]+'"/><circle cx="20" cy="-13" r="5" fill="'+c[1]+'"/></g>';
      s+='<path d="M-30 -78 L-52 -104 M-16 -72 L6 -100" stroke="'+c[3]+'" stroke-width="3" stroke-linecap="round"/>';
    }else{
      s+='<g transform="translate(-4,-34) matrix(1,0.5,0,1,0,0)"><rect x="-44" y="-52" width="88" height="52" rx="5" fill="#23232e"/>'+
        '<rect x="-39" y="-47" width="78" height="42" rx="3" fill="'+shade(c[2],18)+'"/>'+
        '<circle cx="16" cy="-36" r="8" fill="#fff" opacity=".85"/><path d="M-39 -12 L-12 -30 L6 -18 L24 -32 L39 -20 L39 -5 L-39 -5Z" fill="'+c[3]+'" opacity=".8"/></g>';
    }
    return s;
  },
  plush:function(c,v){
    var s='<ellipse cx="0" cy="-24" rx="27" ry="26" fill="'+c[0]+'"/>';
    if(v===0)s+='<path d="M-22 -42 L-26 -62 L-6 -50Z M22 -42 L26 -62 L6 -50Z" fill="'+c[0]+'"/><path d="M-20 -46 L-22 -56 L-11 -49Z M20 -46 L22 -56 L11 -49Z" fill="'+c[2]+'"/>';
    else if(v===1)s+='<circle cx="-20" cy="-46" r="11" fill="'+c[0]+'"/><circle cx="20" cy="-46" r="11" fill="'+c[0]+'"/><circle cx="-20" cy="-46" r="5.5" fill="'+c[2]+'"/><circle cx="20" cy="-46" r="5.5" fill="'+c[2]+'"/>';
    else s+='<ellipse cx="-13" cy="-66" rx="7" ry="22" fill="'+c[0]+'"/><ellipse cx="13" cy="-66" rx="7" ry="22" fill="'+c[0]+'"/><ellipse cx="-13" cy="-66" rx="3.5" ry="15" fill="'+c[2]+'"/><ellipse cx="13" cy="-66" rx="3.5" ry="15" fill="'+c[2]+'"/>';
    s+='<ellipse cx="0" cy="-14" rx="14" ry="11" fill="'+c[1]+'"/>';
    s+='<circle cx="-10" cy="-32" r="3.6" fill="#33254d"/><circle cx="10" cy="-32" r="3.6" fill="#33254d"/>';
    s+='<ellipse cx="0" cy="-25" rx="4" ry="3" fill="'+shade(c[2],-14)+'"/>';
    s+='<ellipse cx="-19" cy="-23" rx="6" ry="3.6" fill="'+c[2]+'" opacity=".65"/><ellipse cx="19" cy="-23" rx="6" ry="3.6" fill="'+c[2]+'" opacity=".65"/>';
    return s;
  },
  vase:function(c,v,it){
    if(it&&it.theme===9&&v===0){
      return '<path d="M-16 0 L16 0 L10 -14 L-10 -14Z" fill="'+c[3]+'"/>'+
        '<circle cx="0" cy="-42" r="27" fill="'+shade(c[2],38)+'" opacity=".92"/>'+
        '<circle cx="-9" cy="-52" r="8" fill="#fff" opacity=".8"/>'+sparkles(c[2]);
    }
    var s='<path d="M-10 -34 Q-22 -16 -15 0 L15 0 Q22 -16 10 -34 L7 -44 L-7 -44Z" fill="'+c[0]+'"/>';
    s+='<path d="M0 -44 L-14 -66 M0 -44 L0 -72 M0 -44 L14 -66" stroke="#5b9a68" stroke-width="3.5" stroke-linecap="round"/>';
    [[-16,-70],[0,-78],[16,-70]].forEach(function(p,i){
      s+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="9" fill="'+(v===1?shade(c[2],24):c[2])+'"/><circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.6" fill="'+c[1]+'"/>';
    });
    return s;
  },
  books:function(c,v,it){
    var floaty=it&&it.theme===9&&v===0;
    var s=floaty?'<g transform="translate(0,-26)">':"";
    [[-26,-12,52,c[3]],[-22,-24,46,c[2]],[-18,-35,38,c[0]]].forEach(function(b,i){
      s+='<polygon points="'+pts([[b[0],b[1]],[b[0]+b[2],b[1]-b[2]/2*0.5],[b[0]+b[2],b[1]-b[2]/4-9],[b[0],b[1]-9]])+'" fill="'+b[3]+'"/>';
      s+='<polygon points="'+pts([[b[0],b[1]-9],[b[0]+b[2],b[1]-b[2]/4-9],[b[0]+b[2]-7,b[1]-b[2]/4-14],[b[0]+7,b[1]-14]])+'" fill="'+shade(b[3],22)+'"/>';
    });
    if(floaty)s+="</g>"+sparkles(c[2]);
    return s;
  },
  candle:function(c,v){
    var s="";
    if(v===1)s+='<path d="M0 0 L0 -34 M-20 0 Q-20 -22 -12 -26 M20 0 Q20 -22 12 -26" stroke="'+c[3]+'" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
    var candles=v===1?[[-12,-26],[0,-34],[12,-26]]:[[0,-6]];
    candles.forEach(function(p){
      s+='<rect x="'+(p[0]-7)+'" y="'+(p[1]-26)+'" width="14" height="26" rx="3" fill="'+c[1]+'"/>';
      s+='<ellipse cx="'+p[0]+'" cy="'+(p[1]-33)+'" rx="4.5" ry="8" fill="#f5b84c"/><ellipse cx="'+p[0]+'" cy="'+(p[1]-31)+'" rx="2" ry="4" fill="#fff3c4"/>';
      s+='<circle cx="'+p[0]+'" cy="'+(p[1]-32)+'" r="13" fill="#f5b84c" opacity=".22"/>';
    });
    if(v===0)s+='<ellipse cx="0" cy="2" rx="16" ry="6" fill="'+c[0]+'"/>';
    return s;
  },
  cushion:function(c,v){
    if(v===2)return '<ellipse cx="0" cy="-9" rx="38" ry="20" fill="'+shade(c[0],-10)+'"/><ellipse cx="0" cy="-15" rx="38" ry="20" fill="'+shade(c[0],12)+'"/><ellipse cx="0" cy="-15" rx="27" ry="13" fill="none" stroke="'+shade(c[0],-16)+'" stroke-width="3"/><rect x="-4" y="-26" width="24" height="15" rx="2" transform="rotate(-8)" fill="#fff8ee"/><rect x="-4" y="-26" width="24" height="5" transform="rotate(-8)" fill="'+c[2]+'"/>';
    if(v===1)return '<ellipse cx="0" cy="-12" rx="30" ry="17" fill="'+c[0]+'"/><ellipse cx="0" cy="-17" rx="30" ry="17" fill="'+shade(c[0],14)+'"/><circle cx="0" cy="-17" r="4" fill="'+c[2]+'"/>';
    return '<g transform="rotate(-4)">'+isoBox(0.85,0.85,20,shade(c[0],16),c[0],shade(c[0],-14))+
      '<circle cx="0" cy="-20" r="4" fill="'+c[2]+'"/></g>';
  },
  stool:function(c,v){
    if(v===0)return '<path d="M-16 -26 L-20 2 M16 -26 L20 2 M0 -24 L0 4" stroke="'+c[3]+'" stroke-width="4.5" stroke-linecap="round"/>'+
      '<ellipse cx="0" cy="-30" rx="27" ry="14" fill="'+shade(c[0],10)+'"/><ellipse cx="0" cy="-34" rx="27" ry="14" fill="'+c[1]+'"/>';
    return isoBox(0.8,0.8,34,shade(c[0],16),c[0],shade(c[0],-14));
  },
  bench:function(c,v){
    var s='<path d="M-44 -24 L-44 0 M44 -6 L44 4 M-20 -12 L-20 6 M62 -18 L62 2" stroke="'+c[3]+'" stroke-width="5" stroke-linecap="round"/>';
    s+='<g transform="translate(0,-28)">'+isoBox(1.9,0.7,9,v===1?c[2]:shade(c[0],16),v===1?shade(c[2],-10):c[0],shade(c[0],-16))+"</g>";
    if(v===1)s+='<rect x="-30" y="-52" width="16" height="16" rx="4" transform="rotate(-7)" fill="'+c[1]+'"/>';
    return s;
  },
  screen:function(c,v){
    var s='<g transform="translate(-30,0) matrix(1,-0.5,0,1,0,0)"><rect x="-26" y="-96" width="52" height="96" fill="'+shade(c[1],-4)+'" stroke="'+c[3]+'" stroke-width="4"/></g>';
    s+='<g transform="translate(24,0) matrix(1,0.5,0,1,0,0)"><rect x="-26" y="-96" width="52" height="96" fill="'+c[1]+'" stroke="'+c[3]+'" stroke-width="4"/>';
    if(v===1)s+='<circle cx="-8" cy="-66" r="9" fill="'+c[2]+'" opacity=".8"/><circle cx="10" cy="-40" r="7" fill="'+c[0]+'" opacity=".8"/><path d="M-16 -20 Q0 -34 16 -20" stroke="'+c[2]+'" stroke-width="4" fill="none"/>';
    else s+='<path d="M-26 -64 H26 M-26 -32 H26 M0 -96 V0" stroke="'+shade(c[0],-8)+'" stroke-width="3"/>';
    s+="</g>";
    return s;
  },
  toybox:function(c,v){
    if(v===2){ /* 藤編籃與毯子 */
      var b='<path d="M-30 -34 L30 -34 L24 4 L-24 4Z" fill="'+c[0]+'"/>';
      b+='<path d="M-28 -24 H28 M-26 -14 H26 M-25 -4 H25" stroke="'+shade(c[0],-18)+'" stroke-width="3"/>';
      b+='<ellipse cx="0" cy="-34" rx="30" ry="10" fill="'+shade(c[0],16)+'"/>';
      b+='<ellipse cx="-8" cy="-40" rx="17" ry="9" fill="#ffffff"/><ellipse cx="12" cy="-38" rx="13" ry="8" fill="'+shade(c[1],-4)+'"/>';
      b+='<path d="M14 -42 L30 -40 L27 -8 L16 -12Z" fill="'+c[2]+'"/><path d="M17 -14 l1 8 M22 -12 l1 8 M27 -10 l0 8" stroke="'+shade(c[2],-16)+'" stroke-width="2.6"/>';
      b+='<path d="M-30 -34 Q-40 -48 -28 -52 M30 -34 Q40 -48 28 -52" stroke="'+shade(c[3],4)+'" stroke-width="4" fill="none"/>';
      return b;
    }
    var s=isoBox(0.95,0.8,36,shade(c[0],12),c[0],shade(c[0],-16));
    s+='<circle cx="-12" cy="-44" r="11" fill="'+c[2]+'"/><circle cx="12" cy="-42" r="9" fill="'+c[1]+'"/>';
    s+='<path d="M-24 -52 L-30 -66 L-14 -58Z M2 -50 L0 -64 L14 -54Z" fill="'+shade(c[2],-8)+'"/>';
    s+='<g transform="'+isoOff(0,-0.42)+' translate(0,-36) rotate(-16)">'+isoBox(0.95,0.5,7,shade(c[0],20),c[0],shade(c[0],-14))+"</g>";
    return s;
  },
  fireplace:function(c,v){
    var s=isoBox(1.85,0.55,88,shade(c[0],8),c[0],shade(c[0],-18));
    s+='<g transform="translate(0,-6) matrix(1,0.5,0,1,0,0)"><path d="M-30 0 L-30 -34 Q0 -52 30 -34 L30 0Z" fill="#3a2a2a"/>'+
      '<path d="M-13 0 Q-16 -22 0 -34 Q16 -22 13 0Z" fill="#f2762e"/><path d="M-7 0 Q-8 -14 0 -22 Q8 -14 7 0Z" fill="#f5b84c"/></g>';
    s+='<g transform="translate(0,-90)">'+isoBox(2.0,0.68,8,shade(c[3],20),c[3],shade(c[3],-14))+"</g>";
    s+='<circle cx="-34" cy="-104" r="6" fill="'+c[2]+'"/><rect x="20" y="-112" width="12" height="16" rx="2" fill="'+c[1]+'"/>';
    return s;
  },
  piano:function(c,v){
    var s='<path d="M-46 -34 L-46 0 M40 -16 L40 2 M8 -8 L8 6" stroke="'+c[3]+'" stroke-width="5" stroke-linecap="round"/>';
    s+='<polygon points="'+pts([[-58,-40],[10,-74],[58,-50],[58,-34],[10,-58],[-58,-24]])+'" fill="'+shade(c[3],-8)+'"/>';
    s+='<polygon points="'+pts([[-58,-40],[10,-74],[58,-50],[10,-16]])+'" fill="'+c[3]+'"/>';
    s+='<polygon points="'+pts([[-58,-40],[10,-16],[10,-6],[-58,-30]])+'" fill="#fffdf8"/>';
    for(var i=0;i<7;i++)s+='<path d="M'+(-50+i*9)+' '+(-36+i*4.5)+' l0 8" stroke="#33254d" stroke-width="3"/>';
    s+='<path d="M10 -74 L34 -104 L58 -92 L58 -50" fill="'+shade(c[3],18)+'" opacity=".92"/>';
    return s;
  },
  aquarium:function(c,v){
    var s=isoBox(0.95,0.7,30,shade(c[3],14),c[3],shade(c[3],-14));
    s+='<g transform="translate(0,-30)">'+isoBox(0.92,0.66,52,shade(c[2],46),"#bfe6f2","#93cfe4")+"</g>";
    s+='<path d="M-18 -58 q10 -8 20 0 q-10 8 -20 0Z" fill="#f2762e"/><path d="M2 -58 l10 -6 l0 12Z" fill="#f2762e"/>';
    s+='<path d="M6 -42 q8 -6 16 0 q-8 6 -16 0Z" fill="'+c[2]+'"/><circle cx="-22" cy="-44" r="3" fill="#fff" opacity=".8"/><circle cx="-16" cy="-66" r="2.4" fill="#fff" opacity=".8"/>';
    s+='<path d="M-26 -32 q4 -16 0 -26 M24 -32 q-4 -14 2 -24" stroke="#5b9a68" stroke-width="4" fill="none" stroke-linecap="round"/>';
    return s;
  },
  cattree:function(c,v){
    var s='<ellipse cx="0" cy="0" rx="30" ry="13" fill="'+c[0]+'"/>';
    s+='<rect x="-6" y="-58" width="12" height="58" fill="'+shade(c[1],-16)+'"/>';
    s+='<path d="M-6 -46 H6 M-6 -32 H6 M-6 -18 H6" stroke="'+shade(c[1],-34)+'" stroke-width="3"/>';
    if(v===1){
      s+='<g transform="translate(0,-58)">'+isoBox(0.9,0.9,36,shade(c[0],14),c[0],shade(c[0],-14))+"</g>";
      s+='<circle cx="-6" cy="-76" r="12" fill="'+c[3]+'"/>';
      s+='<polygon points="'+pts([[0,-118],[40,-96],[0,-74],[-40,-96]])+'" fill="'+c[2]+'"/>';
    }else{
      s+='<ellipse cx="-18" cy="-58" rx="24" ry="11" fill="'+shade(c[0],12)+'"/>';
      s+='<rect x="8" y="-92" width="10" height="36" fill="'+shade(c[1],-16)+'"/>';
      s+='<ellipse cx="14" cy="-94" rx="25" ry="12" fill="'+c[2]+'"/><ellipse cx="14" cy="-98" rx="25" ry="12" fill="'+shade(c[2],18)+'"/>';
    }
    s+='<path d="M26 -88 Q34 -70 28 -58" stroke="'+c[3]+'" stroke-width="3" fill="none"/><circle cx="28" cy="-54" r="6" fill="'+c[2]+'"/>';
    return s;
  },
  kitchen:function(c,v){
    var s=isoBox(1.85,0.7,52,shade(c[1],4),c[0],shade(c[0],-16));
    s+='<path d="M-52 -20 L28 -60 M-14 8 L-14 -34" stroke="'+shade(c[3],6)+'" stroke-width="3" opacity=".65"/>';
    s+='<ellipse cx="-30" cy="-62" rx="15" ry="8" fill="'+c[3]+'"/><ellipse cx="6" cy="-72" rx="12" ry="6.5" fill="'+c[3]+'"/>';
    if(v===1){
      s+='<circle cx="-30" cy="-74" r="11" fill="'+c[2]+'"/><path d="M-41 -74 a11 11 0 0 1 22 0Z" fill="'+shade(c[2],26)+'"/><circle cx="-30" cy="-86" r="3.4" fill="#c94f7c"/>';
    }else{
      s+='<path d="M-40 -66 h20 l-3 -13 h-14Z" fill="'+shade(c[2],10)+'"/><path d="M-20 -74 q10 -4 8 4" stroke="'+c[3]+'" stroke-width="3.5" fill="none"/>';
      s+='<path d="M-30 -84 q3 -6 0 -11 M-24 -84 q3 -6 0 -11" stroke="#b9c9cb" stroke-width="3" fill="none" stroke-linecap="round"/>';
    }
    s+='<rect x="30" y="-86" width="13" height="17" rx="2" fill="'+c[2]+'"/>';
    return s;
  },
  bathtub:function(c,v){
    var s='<path d="M-52 -34 Q-52 2 -18 6 L26 6 Q54 2 54 -30 L54 -38 L-52 -38Z" fill="'+c[1]+'"/>';
    s+='<ellipse cx="1" cy="-38" rx="54" ry="17" fill="'+shade(c[1],-8)+'"/>';
    s+='<ellipse cx="1" cy="-39" rx="45" ry="13" fill="#bfe6f2"/>';
    [[-24,-46,9],[-6,-50,11],[14,-47,8],[28,-43,7]].forEach(function(b){
      s+='<circle cx="'+b[0]+'" cy="'+b[1]+'" r="'+b[2]+'" fill="#ffffff" opacity=".95"/>';
    });
    s+='<path d="M-46 -40 L-46 -62 Q-46 -70 -36 -68" stroke="'+c[3]+'" stroke-width="5" fill="none" stroke-linecap="round"/>';
    s+='<circle cx="20" cy="-52" r="6" fill="'+c[2]+'"/><path d="M26 -54 l7 -3 l-2 7Z" fill="#f5b84c"/>';
    return s;
  },
  computer:function(c,v){
    var s=isoBox(0.95,0.7,36,shade(c[3],16),c[3],shade(c[3],-12));
    var screens=v===1?[[-22,-36],[20,-48]]:[[0,-40]];
    screens.forEach(function(p,i){
      s+='<g transform="translate('+p[0]+","+p[1]+') matrix(1,0.5,0,1,0,0)"><rect x="-27" y="-40" width="54" height="40" rx="4" fill="#23232e"/>'+
        '<rect x="-23" y="-36" width="46" height="32" rx="2" fill="'+(i?shade(c[2],34):shade(c[2],8))+'"/>'+
        '<path d="M-18 -28 H8 M-18 -20 H14 M-18 -12 H2" stroke="#ffffff" stroke-width="3.4" opacity=".75"/></g>';
    });
    s+='<polygon points="'+pts([[-24,-30],[16,-50],[30,-42],[-10,-22]])+'" fill="'+shade(c[1],-6)+'"/>';
    if(v===1)s+=sparkles(c[2]);
    return s;
  },
  guitar:function(c,v){
    return '<g transform="rotate(14)"><circle cx="-4" cy="-26" r="25" fill="'+c[0]+'"/><circle cx="4" cy="-46" r="18" fill="'+shade(c[0],10)+'"/>'+
      '<circle cx="2" cy="-38" r="8" fill="'+c[3]+'"/>'+
      '<rect x="10" y="-104" width="10" height="62" rx="3" transform="rotate(16 15 -72)" fill="'+c[3]+'"/>'+
      '<path d="M-8 -20 L30 -98 M-2 -16 L36 -94" stroke="#fff" stroke-width="1.6" opacity=".7"/></g>';
  },
  fountain:function(c,v){
    var s='<ellipse cx="0" cy="-6" rx="44" ry="19" fill="'+shade(c[0],-6)+'"/>';
    s+='<ellipse cx="0" cy="-12" rx="44" ry="19" fill="'+c[0]+'"/><ellipse cx="0" cy="-13" rx="35" ry="14" fill="#a8d8f0"/>';
    s+='<rect x="-6" y="-52" width="12" height="40" fill="'+shade(c[0],8)+'"/>';
    s+='<ellipse cx="0" cy="-54" rx="22" ry="10" fill="'+c[0]+'"/><ellipse cx="0" cy="-55" rx="16" ry="7" fill="#a8d8f0"/>';
    s+='<path d="M0 -62 Q-20 -52 -24 -30 M0 -62 Q20 -52 24 -30 M0 -64 L0 -84" stroke="#7fc4e8" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
    s+='<circle cx="0" cy="-88" r="5" fill="'+c[2]+'"/>';
    return s;
  },
  hammock:function(c,v){
    var s='<path d="M-34 0 L-34 -78 M34 0 L34 -78" stroke="'+c[3]+'" stroke-width="6" stroke-linecap="round"/>';
    s+='<path d="M-34 -78 Q0 -34 34 -78 L34 -62 Q0 -20 -34 -62Z" fill="'+c[0]+'"/>';
    s+='<path d="M-34 -70 Q0 -28 34 -70" stroke="'+c[1]+'" stroke-width="5" fill="none"/>';
    s+='<rect x="-16" y="-58" width="20" height="15" rx="5" transform="rotate(-8)" fill="'+c[2]+'"/>';
    return s;
  },
  sidetable:function(c,v){
    if(v===2){
      return '<path d="M-18 -36 L-24 2 M18 -36 L24 2 M0 -34 L0 4" stroke="'+shade(c[3],-2)+'" stroke-width="4.5" stroke-linecap="round"/>'+
      '<ellipse cx="0" cy="-38" rx="32" ry="16" fill="'+shade(c[0],-6)+'"/>'+
      '<ellipse cx="0" cy="-42" rx="32" ry="16" fill="'+shade(c[0],14)+'"/>'+
      '<ellipse cx="-11" cy="-50" rx="11" ry="5" fill="#ffffff"/><path d="M-19 -52 a8 6 0 0 1 16 0Z" fill="'+c[2]+'"/><circle cx="-11" cy="-59" r="3.4" fill="#c94f7c"/>'+
      '<rect x="7" y="-56" width="15" height="10" rx="2" fill="#e8834f"/><rect x="7" y="-56" width="15" height="4" fill="#fff8ee"/>';
    }
    if(v===1){
      var s=isoBox(0.78,0.68,44,shade(c[0],12),c[0],shade(c[0],-16));
      s+='<path d="M-24 -22 L14 -41" stroke="'+shade(c[3],6)+'" stroke-width="3" opacity=".7"/>';
      s+='<circle cx="-5" cy="-30" r="3.2" fill="'+c[2]+'"/>';
      s+='<circle cx="-8" cy="-54" r="7" fill="'+c[2]+'"/><rect x="4" y="-60" width="13" height="10" rx="2" fill="'+c[3]+'"/>';
      return s;
    }
    return '<path d="M0 -34 L0 -2 M-16 0 Q0 -8 16 0" stroke="'+c[3]+'" stroke-width="5" fill="none" stroke-linecap="round"/>'+
      '<ellipse cx="0" cy="-38" rx="30" ry="15" fill="'+shade(c[0],8)+'"/>'+
      '<ellipse cx="0" cy="-42" rx="30" ry="15" fill="'+c[1]+'"/>'+
      '<circle cx="-8" cy="-50" r="6" fill="'+c[2]+'"/><rect x="6" y="-54" width="12" height="8" rx="2" fill="'+c[3]+'"/>';
  },
  petbed:function(c,v){
    return '<ellipse cx="0" cy="-8" rx="38" ry="19" fill="'+shade(c[0],-8)+'"/>'+
      '<ellipse cx="0" cy="-13" rx="38" ry="19" fill="'+c[0]+'"/>'+
      '<ellipse cx="0" cy="-14" rx="26" ry="12" fill="'+c[1]+'"/>'+
      '<circle cx="-24" cy="-22" r="8" fill="'+shade(c[0],14)+'"/><circle cx="24" cy="-22" r="8" fill="'+shade(c[0],14)+'"/>'+
      '<path d="M-6 -16 q6 -6 12 0 q-6 6 -12 0Z" fill="'+c[2]+'"/>';
  },
  xmastree:function(c,v){
    var s='<rect x="-5" y="-16" width="10" height="16" fill="'+c[3]+'"/>';
    s+='<path d="M0 -108 L30 -58 L-30 -58Z" fill="'+shade(c[0],6)+'"/>';
    s+='<path d="M0 -88 L38 -32 L-38 -32Z" fill="'+c[0]+'"/>';
    s+='<path d="M0 -64 L44 -8 L-44 -8Z" fill="'+shade(c[0],-8)+'"/>';
    s+='<path d="M-26 -66 Q0 -54 26 -66 M-34 -40 Q0 -26 34 -40 M-40 -16 Q0 -4 40 -16" stroke="#f5b84c" stroke-width="3" fill="none"/>';
    [[-14,-70],[12,-76],[0,-52],[-22,-38],[20,-44],[-8,-24],[26,-20],[6,-88]].forEach(function(p,i){
      s+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4.6" fill="'+["#c94f4f","#f9d976","#ffffff","#7fb3c9"][i%4]+'"/>';
    });
    s+='<path d="M0 -124 L4 -113 L15 -113 L6 -106 L9 -95 L0 -102 L-9 -95 L-6 -106 L-15 -113 L-4 -113Z" fill="#f9d976"/>';
    s+='<rect x="-40" y="-14" width="20" height="15" rx="2" fill="#7fb3c9"/><path d="M-30 -14 V1 M-40 -7 H-20" stroke="#fff8ee" stroke-width="3"/>';
    s+='<rect x="18" y="-12" width="22" height="13" rx="2" fill="#c94f4f"/><path d="M29 -12 V1 M18 -6 H40" stroke="#f9d976" stroke-width="3"/>';
    return s;
  },
  nightstand:function(c,v){
    var s=isoBox(0.78,0.66,42,shade(c[0],14),c[0],shade(c[0],-16));
    s+='<path d="M-22 -26 L16 -45 M-22 -12 L16 -31" stroke="'+shade(c[3],10)+'" stroke-width="3" opacity=".8"/>';
    s+='<circle cx="-3" cy="-34" r="3.4" fill="'+c[3]+'"/><circle cx="-3" cy="-20" r="3.4" fill="'+c[3]+'"/>';
    s+='<path d="M2 -52 L2 -66" stroke="'+c[3]+'" stroke-width="4"/><path d="M-12 -86 L16 -86 L21 -66 L-17 -66Z" fill="'+c[1]+'"/>';
    s+='<circle cx="2" cy="-74" r="19" fill="#f5b84c" opacity=".24"/>';
    s+='<ellipse cx="2" cy="-52" rx="11" ry="4.5" fill="'+c[2]+'"/>';
    return s;
  },
  plantcluster:function(c,v){
    var s="";
    [[-34,0,15,26,"#fdf3e0"],[-6,4,20,34,"#7fb3c9"],[26,2,16,28,"#c47b4a"],[48,6,11,20,"#fdf3e0"]].forEach(function(p,i){
      s+='<path d="M'+(p[0]-p[2])+" "+(-p[3])+" L"+(p[0]+p[2])+" "+(-p[3])+" L"+(p[0]+p[2]*0.78)+" "+p[1]+" L"+(p[0]-p[2]*0.78)+" "+p[1]+'Z" fill="'+p[4]+'"/>';
      var topY=-p[3];
      [[-0.7,-30],[0,-42],[0.7,-30],[-0.35,-38],[0.35,-38]].forEach(function(L,j){
        s+='<ellipse cx="'+(p[0]+L[0]*p[2])+'" cy="'+(topY+L[1]*(0.7+i*0.12))+'" rx="'+(p[2]*0.42)+'" ry="'+(p[2]*0.95)+'" transform="rotate('+(L[0]*42)+" "+(p[0]+L[0]*p[2])+" "+(topY+L[1]*(0.7+i*0.12))+')" fill="'+(j%2?"#7cb98a":"#4f9259")+'"/>';
      });
    });
    s+='<path d="M30 6 L52 6 L48 -12 L34 -12Z" fill="'+c[2]+'"/><path d="M34 -10 L18 -22 L14 -17 L31 -4Z" fill="'+shade(c[2],-12)+'"/><path d="M50 -10 Q62 -16 56 -2" stroke="'+shade(c[2],-16)+'" stroke-width="4" fill="none"/>';
    return s;
  },
  /* ---- 牆面家具：原點在中心 ---- */
  mirror:function(c,v){
    if(v===1)return '<path d="M-26 40 L-26 -14 Q0 -48 26 -14 L26 40Z" fill="'+shade(c[2],44)+'" stroke="'+c[3]+'" stroke-width="6"/>'+
      '<path d="M-14 26 L8 -26 M-4 34 L18 -16" stroke="#ffffff" stroke-width="6" opacity=".65" stroke-linecap="round"/>';
    return '<circle cx="0" cy="0" r="36" fill="'+shade(c[2],44)+'" stroke="'+c[3]+'" stroke-width="6"/>'+
      '<path d="M-18 20 L10 -24 M-6 28 L20 -14" stroke="#ffffff" stroke-width="6" opacity=".65" stroke-linecap="round"/>';
  },
  painting:function(c,v){
    var s='<rect x="-34" y="-42" width="68" height="84" rx="4" fill="'+c[3]+'"/><rect x="-28" y="-36" width="56" height="72" fill="'+c[1]+'"/>';
    if(v===0)s+='<circle cx="13" cy="-20" r="9" fill="'+c[2]+'"/><path d="M-28 36 L-8 -6 L6 14 L16 -2 L28 36Z" fill="'+c[0]+'"/>';
    else if(v===1)s+='<ellipse cx="0" cy="8" rx="17" ry="15" fill="#fff" stroke="'+shade(c[0],-8)+'" stroke-width="2.5"/>'+
      '<path d="M-15 -2 L-18 -18 L-4 -9Z M15 -2 L18 -18 L4 -9Z" fill="#fff" stroke="'+shade(c[0],-8)+'" stroke-width="2.5"/>'+
      '<circle cx="-6" cy="6" r="3" fill="#4a90d9"/><circle cx="6" cy="6" r="3" fill="#4a90d9"/><ellipse cx="0" cy="12" rx="3" ry="2.2" fill="#ef6a8a"/>';
    else if(v===2)s+='<path d="M0 36 L0 2 M0 14 Q-14 8 -16 -4 M0 10 Q14 4 16 -8" stroke="#5b9a68" stroke-width="4" fill="none"/>'+
      '<circle cx="-16" cy="-12" r="9" fill="'+c[2]+'"/><circle cx="16" cy="-16" r="9" fill="'+c[0]+'"/><circle cx="0" cy="-8" r="10" fill="'+shade(c[2],26)+'"/>';
    else if(v===4){ /* 夕陽山丘與小屋 */
      s+='<circle cx="10" cy="-14" r="13" fill="'+c[2]+'"/><circle cx="10" cy="-14" r="19" fill="'+c[2]+'" opacity=".3"/>';
      s+='<path d="M-28 36 L-28 8 Q-6 -8 12 4 L28 -2 L28 36Z" fill="'+shade(c[0],18)+'"/>';
      s+='<path d="M-28 36 L-28 22 Q4 8 28 20 L28 36Z" fill="'+c[0]+'"/>';
      s+='<rect x="-16" y="12" width="13" height="11" fill="#fff8ee"/><path d="M-18 12 L-9 4 L0 12Z" fill="#c94f4f"/><rect x="-12" y="16" width="5" height="7" fill="'+c[3]+'"/>';
    }
    else if(v===5){ /* 鬱金香花瓶 */
      s+='<path d="M-9 36 L9 36 L6 12 L-6 12Z" fill="'+c[0]+'"/>';
      s+='<path d="M0 12 L-13 -14 M0 12 L0 -20 M0 12 L13 -14" stroke="#5b9a68" stroke-width="3.4" fill="none"/>';
      [[-14,-22],[0,-30],[14,-22]].forEach(function(p){
        s+='<path d="M'+(p[0]-7)+" "+p[1]+" Q"+p[0]+" "+(p[1]-14)+" "+(p[0]+7)+" "+p[1]+" Q"+(p[0]+6)+" "+(p[1]+11)+" "+p[0]+" "+(p[1]+12)+" Q"+(p[0]-6)+" "+(p[1]+11)+" "+(p[0]-7)+" "+p[1]+'Z" fill="'+c[2]+'"/>';
      });
      s+='<path d="M-2 4 Q-16 -2 -18 -14 Q-6 -12 -2 4 M2 6 Q16 0 18 -12 Q6 -10 2 6" fill="#7cb98a"/>';
    }
    else s+='<rect x="-28" y="-36" width="56" height="72" fill="'+c[3]+'"/><circle cx="12" cy="-18" r="10" fill="'+c[2]+'"/>'+
      '<circle cx="-16" cy="-22" r="2.6" fill="#fff"/><circle cx="-4" cy="-6" r="2.2" fill="#fff"/><circle cx="18" cy="8" r="2.4" fill="#fff"/><circle cx="-18" cy="18" r="2.2" fill="#fff"/>';
    return s;
  },
  clock:function(c,v){
    var s="";
    if(v===1)s+='<path d="M-26 -30 L0 -52 L26 -30Z" fill="'+c[3]+'"/><rect x="-24" y="-32" width="48" height="58" rx="5" fill="'+c[0]+'"/>'+
      '<circle cx="0" cy="-8" r="15" fill="'+c[1]+'"/><path d="M0 -8 L0 -19 M0 -8 L8 -4" stroke="'+c[3]+'" stroke-width="3.4" stroke-linecap="round"/>'+
      '<path d="M0 26 L0 40" stroke="'+c[3]+'" stroke-width="3"/><circle cx="0" cy="44" r="6" fill="'+c[2]+'"/>';
    else{
      s+='<circle cx="0" cy="0" r="36" fill="'+c[1]+'" stroke="'+(v===2?c[0]:c[3])+'" stroke-width="7"/>';
      if(v===2)for(var i=0;i<12;i++){
        var a=i/12*Math.PI*2;
        s+='<circle cx="'+(Math.sin(a)*27).toFixed(1)+'" cy="'+(-Math.cos(a)*27).toFixed(1)+'" r="'+(i%3?1.8:3)+'" fill="'+c[3]+'"/>';
      }
      s+='<path d="M0 0 L0 -24 M0 0 L15 7" stroke="'+c[3]+'" stroke-width="4.5" stroke-linecap="round"/>';
      if(v===2)s+='<path d="M0 6 L-13 -20" stroke="#c94f4f" stroke-width="2.4" stroke-linecap="round"/>';
      s+='<circle cx="0" cy="0" r="4.5" fill="'+c[2]+'"/>';
    }
    return s;
  },
  window:function(c,v){
    var s=v===1?'<path d="M-30 44 L-30 -16 Q0 -52 30 -16 L30 44Z" fill="#cfeaf7" stroke="'+c[3]+'" stroke-width="6"/>'
      :'<rect x="-32" y="-44" width="64" height="88" rx="4" fill="#cfeaf7" stroke="'+c[3]+'" stroke-width="6"/>';
    s+='<circle cx="14" cy="-22" r="9" fill="#f5b84c"/><ellipse cx="-12" cy="-26" rx="13" ry="7" fill="#fff"/><ellipse cx="8" cy="2" rx="15" ry="8" fill="#fff" opacity=".9"/>';
    s+='<path d="M0 -44 V44 M-32 0 H32" stroke="'+c[3]+'" stroke-width="4"/>';
    if(v===2)s+='<path d="M-16 -44 V44 M16 -44 V44" stroke="'+c[3]+'" stroke-width="2.6" opacity=".75"/>'+
      '<path d="M-32 30 Q-16 18 0 30 Q16 18 32 30 L32 44 L-32 44Z" fill="'+c[0]+'" opacity=".8"/>';
    s+='<path d="M-32 -44 h13 v88 h-13Z M32 -44 h-13 v88 h13Z" fill="'+c[2]+'" opacity=".82"/>';
    return s;
  },
  sign:function(c,v){
    var shape=v===0
      ?'<path d="M0 30 Q-38 2 -30 -20 Q-24 -36 -8 -32 Q0 -30 0 -20 Q0 -30 8 -32 Q24 -36 30 -20 Q38 2 0 30Z" fill="none" stroke="'+c[2]+'" stroke-width="6" stroke-linejoin="round"/>'
      :'<path d="M0 -36 L9 -12 L34 -11 L14 4 L21 29 L0 14 L-21 29 L-14 4 L-34 -11 L-9 -12Z" fill="none" stroke="'+c[2]+'" stroke-width="6" stroke-linejoin="round"/>';
    return '<rect x="-42" y="-46" width="84" height="92" rx="10" fill="'+shade(c[3],-18)+'" opacity=".88"/>'+
      shape.replace('stroke-width="6"','stroke-width="11" opacity=".3"')+shape;
  },
  wallshelf:function(c,v){
    var s='<rect x="-40" y="14" width="80" height="8" rx="3" fill="'+c[3]+'"/>';
    s+='<path d="M-30 22 L-30 36 L-18 22 M30 22 L30 36 L18 22" fill="'+shade(c[3],14)+'"/>';
    if(v===0){[-30,-16,-2,12].forEach(function(x,i){
      s+='<rect x="'+x+'" y="'+(-16-(i%2)*5)+'" width="11" height="'+(30+(i%2)*5)+'" rx="2" fill="'+[c[2],c[0],c[1],shade(c[2],-16)][i]+'"/>';});}
    else s+='<path d="M-26 14 L-8 14 L-11 -2 L-23 -2Z" fill="'+c[0]+'"/><circle cx="-17" cy="-14" r="12" fill="#5b9a68"/>'+
      '<circle cx="16" cy="-4" r="13" fill="'+c[2]+'"/><circle cx="11" cy="-9" r="2.6" fill="#33254d"/><circle cx="21" cy="-9" r="2.6" fill="#33254d"/>';
    return s;
  },
  chandelier:function(c,v){
    var s='<path d="M0 -52 L0 -22" stroke="'+c[3]+'" stroke-width="4"/>';
    s+='<path d="M-34 -6 Q0 16 34 -6 M-24 -16 Q0 2 24 -16" stroke="'+c[2]+'" stroke-width="4.5" fill="none"/>';
    [-34,-17,0,17,34].forEach(function(x,i){
      var y=i===2?-24:(i===1||i===3?-18:-12);
      s+='<ellipse cx="'+x+'" cy="'+y+'" rx="4" ry="7" fill="#f5b84c"/><circle cx="'+x+'" cy="'+y+'" r="11" fill="#f5b84c" opacity=".22"/>';
      s+='<path d="M'+x+' '+(y+8)+' l4 9 l-8 0Z" fill="'+shade(c[2],36)+'"/>';
    });
    return s;
  },
  wreath:function(c,v){
    var s='<circle cx="0" cy="0" r="34" fill="none" stroke="'+c[0]+'" stroke-width="17"/>';
    for(var i=0;i<14;i++){
      var a=i/14*Math.PI*2;
      s+='<circle cx="'+(Math.cos(a)*34).toFixed(1)+'" cy="'+(Math.sin(a)*34).toFixed(1)+'" r="8.5" fill="'+(i%2?shade(c[0],14):shade(c[0],-10))+'"/>';
      if(i%3===0)s+='<circle cx="'+(Math.cos(a)*40).toFixed(1)+'" cy="'+(Math.sin(a)*40).toFixed(1)+'" r="3.6" fill="'+c[2]+'"/>';
      if(i%4===2)s+='<circle cx="'+(Math.cos(a)*28).toFixed(1)+'" cy="'+(Math.sin(a)*28).toFixed(1)+'" r="3" fill="#f9d976"/>';
    }
    for(var k=0;k<8;k++){
      var pa=k/8*Math.PI*2;
      s+='<ellipse cx="'+(Math.cos(pa)*11).toFixed(1)+'" cy="'+(Math.sin(pa)*11).toFixed(1)+'" rx="9" ry="5.5" transform="rotate('+(pa*57.3).toFixed(0)+" "+(Math.cos(pa)*11).toFixed(1)+" "+(Math.sin(pa)*11).toFixed(1)+')" fill="#ffffff"/>';
    }
    s+='<circle cx="0" cy="0" r="7" fill="#f2d06b"/>';
    s+='<path d="M0 40 L-15 30 Q-20 44 -8 48 L0 44 L8 48 Q20 44 15 30Z" fill="'+c[2]+'"/><circle cx="0" cy="41" r="4.6" fill="'+shade(c[2],-16)+'"/>';
    return s;
  },
  doordecor:function(c,v){
    var s="";
    if(v===0||v===1){ /* 花圈 */
      s+='<circle cx="0" cy="0" r="32" fill="none" stroke="'+c[0]+'" stroke-width="16"/>';
      for(var i=0;i<12;i++){
        var a=i/12*Math.PI*2;
        s+='<circle cx="'+(Math.cos(a)*32).toFixed(1)+'" cy="'+(Math.sin(a)*32).toFixed(1)+'" r="8" fill="'+(i%2?shade(c[0],16):shade(c[0],-8))+'"/>';
        if(i%3===0)s+='<circle cx="'+(Math.cos(a)*38).toFixed(1)+'" cy="'+(Math.sin(a)*38).toFixed(1)+'" r="3.6" fill="'+c[2]+'"/>';
      }
      s+='<path d="M0 38 L-14 28 Q-19 42 -7 46 L0 42 L7 46 Q19 42 14 28Z" fill="'+c[2]+'"/><circle cx="0" cy="39" r="4.4" fill="'+shade(c[2],-16)+'"/>';
    }else if(v===2){ /* 鈴鐺 */
      s+='<path d="M0 -46 V-30" stroke="'+c[3]+'" stroke-width="4"/>';
      s+='<path d="M-24 18 Q-24 -22 0 -30 Q24 -22 24 18 L30 30 L-30 30Z" fill="'+c[0]+'"/>';
      s+='<rect x="-30" y="30" width="60" height="8" rx="4" fill="'+shade(c[0],-18)+'"/>';
      s+='<circle cx="0" cy="46" r="7" fill="'+shade(c[0],-26)+'"/>';
      s+='<path d="M0 -30 L-13 -44 Q0 -52 13 -44Z" fill="'+c[2]+'"/>';
      s+='<ellipse cx="-9" cy="-8" rx="6" ry="13" fill="#ffffff" opacity=".55"/>';
    }else if(v===3){ /* 木牌 */
      s+='<path d="M-26 -46 L0 -30 L26 -46" stroke="'+c[3]+'" stroke-width="3.4" fill="none"/>';
      s+='<rect x="-38" y="-30" width="76" height="62" rx="9" fill="'+c[0]+'" stroke="'+c[3]+'" stroke-width="4"/>';
      s+='<path d="M-38 -9 H38 M-38 12 H38" stroke="'+shade(c[0],-16)+'" stroke-width="3"/>';
      s+='<path d="M0 20 Q-20 2 -13 -12 Q-6 -20 0 -13 Q6 -20 13 -12 Q20 2 0 20Z" fill="'+c[2]+'"/>';
    }else if(v===4){ /* 星星燈串 */
      s+='<path d="M-44 -38 Q0 -6 44 -38" stroke="'+c[3]+'" stroke-width="3" fill="none"/>';
      s+='<path d="M-44 -12 Q0 20 44 -12" stroke="'+c[3]+'" stroke-width="3" fill="none" opacity=".85"/>';
      [[-34,-28],[-17,-19],[0,-16],[17,-19],[34,-28],[-26,-1],[-8,7],[10,7],[27,-1]].forEach(function(p,i){
        s+='<path d="M'+p[0]+' '+(p[1]-8)+' L'+(p[0]+2.6)+' '+(p[1]-2.6)+' L'+(p[0]+8)+' '+p[1]+' L'+(p[0]+2.6)+' '+(p[1]+2.6)+' L'+p[0]+' '+(p[1]+8)+' L'+(p[0]-2.6)+' '+(p[1]+2.6)+' L'+(p[0]-8)+' '+p[1]+' L'+(p[0]-2.6)+' '+(p[1]-2.6)+'Z" fill="'+(i%3===1?c[2]:c[0])+'"/>';
      });
    }else if(v===5){ /* 星星 */
      s+='<path d="M0 -48 V-34" stroke="'+c[3]+'" stroke-width="4"/>';
      s+='<path d="M0 -36 L10 -12 L36 -11 L16 5 L23 31 L0 16 L-23 31 L-16 5 L-36 -11 L-10 -12Z" fill="'+c[0]+'" stroke="'+c[3]+'" stroke-width="3.4" stroke-linejoin="round"/>';
      s+='<circle cx="-7" cy="-4" r="3" fill="#33254d"/><circle cx="7" cy="-4" r="3" fill="#33254d"/>';
      s+='<path d="M-6 5 Q0 10 6 5" stroke="#33254d" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
      s+='<ellipse cx="-14" cy="2" rx="5" ry="3" fill="#ffd9e4"/><ellipse cx="14" cy="2" rx="5" ry="3" fill="#ffd9e4"/>';
    }else if(v===6){ /* 蝴蝶結 */
      s+='<path d="M0 -6 L-38 -30 Q-48 0 -38 22 L0 4Z" fill="'+c[0]+'"/>';
      s+='<path d="M0 -6 L38 -30 Q48 0 38 22 L0 4Z" fill="'+shade(c[0],10)+'"/>';
      s+='<path d="M-6 8 L-16 44 L-4 38 L2 48 L6 10Z" fill="'+shade(c[0],-10)+'"/>';
      s+='<path d="M8 8 L18 42 L7 36 L1 46 L-2 10Z" fill="'+c[0]+'"/>';
      s+='<circle cx="0" cy="-2" r="10" fill="'+c[2]+'"/>';
    }else{ /* 燈籠 */
      s+='<path d="M0 -48 V-34" stroke="'+c[3]+'" stroke-width="4"/>';
      s+='<ellipse cx="0" cy="2" rx="30" ry="36" fill="'+c[0]+'"/>';
      s+='<path d="M-30 2 Q0 -12 30 2 M-28 -16 Q0 -28 28 -16 M-28 20 Q0 8 28 20" stroke="'+shade(c[0],-20)+'" stroke-width="3" fill="none"/>';
      s+='<rect x="-13" y="-38" width="26" height="8" rx="3" fill="'+c[3]+'"/>';
      s+='<rect x="-13" y="34" width="26" height="8" rx="3" fill="'+c[3]+'"/>';
      s+='<path d="M0 42 V54" stroke="'+c[2]+'" stroke-width="4"/>';
      s+='<circle cx="0" cy="2" r="9" fill="'+c[2]+'" opacity=".85"/>';
    }
    return s;
  },
  stringlights:function(c,v){
    var s='<path d="M-46 -34 Q0 6 46 -34" stroke="'+c[3]+'" stroke-width="3" fill="none"/>';
    s+='<path d="M-46 -6 Q0 34 46 -6" stroke="'+c[3]+'" stroke-width="3" fill="none" opacity=".85"/>';
    [[-38,-24],[-24,-15],[-8,-11],[8,-11],[24,-15],[38,-24],[-30,6],[-12,15],[6,16],[24,9]].forEach(function(p,i){
      s+='<path d="M'+p[0]+" "+p[1]+" V"+(p[1]+7)+'" stroke="'+c[3]+'" stroke-width="2.4"/>';
      s+='<circle cx="'+p[0]+'" cy="'+(p[1]+13)+'" r="6" fill="'+(i%3===1?"#f6b8d0":c[0])+'"/>';
      s+='<circle cx="'+p[0]+'" cy="'+(p[1]+13)+'" r="11" fill="'+c[0]+'" opacity=".22"/>';
    });
    return s;
  }
};
function itemArt(item,scale){
  var c=item.colors;
  var inner="";
  if(item.surface){
    inner='<rect x="-46" y="-52" width="92" height="104" rx="8" fill="'+item.base+'"/>'+
      motifSvg(item.motif,item.base,item.accent,-46,-52,92,104);
  }else if(item.cat==="wall"||item.cat==="door"){
    inner=PAINT[item.arch](c,item.variant,item);
  }else{
    if(item.arch!=="rug")inner='<ellipse cx="0" cy="4" rx="'+(item.fw>1?58:34)+'" ry="12" fill="rgba(101,67,33,.18)"/>';
    inner+=PAINT[item.arch](c,item.variant,item);
    if(item.rarity>=3&&item.arch!=="rug")inner+=sparkles("#f5b84c");
  }
  return '<g transform="scale('+(scale||1)+')">'+inner+"</g>";
}
function motifSvg(motif,base,accent,x,y,w,h){
  var s="",i,j;
  var dark=shade(base,-16),light=shade(base,16);
  if(motif==="dots"||motif==="floral"||motif==="terrazzo"||motif==="carpet"){
    for(i=0;i<6;i++)for(j=0;j<7;j++){
      var cx=x+10+i*(w-20)/5+(j%2?5:-3),cy=y+10+j*(h-20)/6;
      if(motif==="floral")s+='<circle cx="'+cx+'" cy="'+cy+'" r="4.4" fill="'+accent+'" opacity=".8"/><circle cx="'+cx+'" cy="'+cy+'" r="1.8" fill="#fff"/>';
      else if(motif==="terrazzo")s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+(2+(i+j)%3)+'" fill="'+(i%2?accent:dark)+'" opacity=".75"/>';
      else s+='<circle cx="'+cx+'" cy="'+cy+'" r="3.4" fill="'+accent+'" opacity=".65"/>';
    }
  }else if(motif==="stripes"||motif==="planks"){
    for(i=1;i<6;i++)s+='<path d="M'+(x+i*w/6)+" "+y+" V"+(y+h)+'" stroke="'+(motif==="planks"?dark:accent)+'" stroke-width="'+(motif==="planks"?3:7)+'" opacity=".55"/>';
    if(motif==="planks")for(j=1;j<4;j++)s+='<path d="M'+x+" "+(y+j*h/4)+" H"+(x+w)+'" stroke="'+dark+'" stroke-width="2" opacity=".4"/>';
  }else if(motif==="diamond"||motif==="herring"){
    for(i=0;i<5;i++)for(j=0;j<6;j++){
      var dx=x+12+i*(w-24)/4,dy=y+12+j*(h-24)/5;
      s+='<polygon points="'+pts([[dx,dy-8],[dx+8,dy],[dx,dy+8],[dx-8,dy]])+'" fill="none" stroke="'+accent+'" stroke-width="2.6" opacity=".7"/>';
    }
  }else if(motif==="stars"){
    [[.2,.18],[.72,.3],[.4,.55],[.85,.72],[.18,.82],[.6,.88]].forEach(function(p){
      var sx=x+p[0]*w,sy=y+p[1]*h;
      s+='<path d="M'+sx+" "+(sy-8)+" l2.4 5.6 5.6 2.4 -5.6 2.4 -2.4 5.6 -2.4 -5.6 -5.6 -2.4 5.6 -2.4Z\" fill=\""+accent+'"/>';
    });
  }else if(motif==="waves"){
    for(j=0;j<6;j++){
      var wy=y+12+j*(h-24)/5;
      s+='<path d="M'+x+" "+wy+" q"+(w/8)+" -9 "+(w/4)+" 0 t"+(w/4)+" 0 t"+(w/4)+" 0 t"+(w/4)+' 0" fill="none" stroke="'+accent+'" stroke-width="3.4" opacity=".7"/>';
    }
  }else if(motif==="grid"||motif==="tiles"||motif==="tatami"){
    for(i=1;i<4;i++)s+='<path d="M'+(x+i*w/4)+" "+y+" V"+(y+h)+'" stroke="'+dark+'" stroke-width="3" opacity=".55"/>';
    for(j=1;j<5;j++)s+='<path d="M'+x+" "+(y+j*h/5)+" H"+(x+w)+'" stroke="'+dark+'" stroke-width="3" opacity=".55"/>';
    if(motif==="tatami")s+='<rect x="'+(x+3)+'" y="'+(y+3)+'" width="'+(w-6)+'" height="'+(h-6)+'" fill="none" stroke="'+accent+'" stroke-width="4" opacity=".7"/>';
  }else if(motif==="checker"){
    var cw=w/4,ch=h/5;
    for(i=0;i<4;i++)for(j=0;j<5;j++)if((i+j)%2===0)
      s+='<rect x="'+(x+i*cw)+'" y="'+(y+j*ch)+'" width="'+cw+'" height="'+ch+'" fill="'+accent+'" opacity=".55"/>';
  }else if(motif==="bricks"){
    for(j=0;j<7;j++){
      var by=y+j*h/7;
      s+='<path d="M'+x+" "+by+" H"+(x+w)+'" stroke="'+dark+'" stroke-width="3" opacity=".6"/>';
      for(i=0;i<3;i++){var bx=x+((i+(j%2?0.5:0))*w/3);
        s+='<path d="M'+bx+" "+by+" V"+(by+h/7)+'" stroke="'+dark+'" stroke-width="3" opacity=".6"/>';}
    }
  }else if(motif==="marble"){
    s+='<path d="M'+x+" "+(y+h*.25)+" Q"+(x+w*.4)+" "+(y+h*.1)+" "+(x+w*.7)+" "+(y+h*.4)+" T"+(x+w)+" "+(y+h*.35)+'" fill="none" stroke="'+accent+'" stroke-width="3" opacity=".6"/>';
    s+='<path d="M'+x+" "+(y+h*.7)+" Q"+(x+w*.3)+" "+(y+h*.55)+" "+(x+w*.6)+" "+(y+h*.8)+" T"+(x+w)+" "+(y+h*.75)+'" fill="none" stroke="'+dark+'" stroke-width="2.4" opacity=".45"/>';
  }
  return s;
}

/* ensureGame() 已移到 01-core.js（載入存檔時就要用，見該檔說明） */
function game(){return ensureGame(state)}
function careState(){
  var g=game(),today=todayStr();
  if(!g.care||g.care.date!==today)g.care={date:today,feed:0,water:0,play:0};
  return g.care;
}
function gameDayReset(g){
  var today=todayStr();
  if(g.tasksDate!==today){g.tasksDate=today;g.tasksClaimed=[]}
  if(g.rewardDate!==today){g.rewardDate=today;g.rewardCount=0}
}
function ownedCount(id){return game().owned[id]||0}
function uniqueOwned(){
  var g=game(),n=0;
  Object.keys(g.owned).forEach(function(id){if(g.owned[id]>0&&gameItem(id))n++});
  return n;
}
function themeUnique(ti){
  var g=game(),n=0;
  buildCatalog().forEach(function(it){if(it.theme===ti&&g.owned[it.id]>0)n++});
  return n;
}
function roomDef(id){return GAME_ROOMS.filter(function(r){return r.id===id})[0]||GAME_ROOMS[0]}
function roomUnlocked(id){return game().roomsUnlocked.indexOf(id)>=0}
function placedInRoom(roomId){return game().placed[roomId]||[]}
function totalPlacedOf(itemId){
  var n=0,g=game();
  GAME_ROOMS.forEach(function(r){
    (g.placed[r.id]||[]).forEach(function(p){if(p.id===itemId)n++});
  });
  return n;
}
function assetsInBase(){return totalAssets(activeLedger().baseCurrency,null)}
function goalInBase(twdAmount){
  return convert(twdAmount,"TWD",activeLedger().baseCurrency);
}
function savingsTier(){
  var unit=goalInBase(1000);
  if(unit<=0)return 0;
  return Math.floor(Math.max(0,assetsInBase())/unit);
}
function checkThemeBonus(ti){
  var g=game(),uniq=themeUnique(ti),claimed=g.themeBonus[ti]||0,msg="";
  var miles=[[25,150,2],[50,300,4],[75,600,6],[100,1500,12]];
  miles.forEach(function(m){
    if(uniq>=m[0]&&claimed<m[0]){
      g.coins+=m[1];g.tickets+=m[2];claimed=m[0];
      msg="🎉「"+GAME_THEMES[ti].name+"」套裝收集達 "+m[0]+" 件！獎勵 +"+m[1]+"🪙 +"+m[2]+"🎟️";
      if(m[0]===100)msg="👑「"+GAME_THEMES[ti].name+"」100 件全收集完成！獎勵 +"+m[1]+"🪙 +"+m[2]+"🎟️";
    }
  });
  g.themeBonus[ti]=claimed;
  return msg;
}
function checkHiddenBonus(){
  var g=game(),n=themeUnique(HIDDEN_THEME),claimed=g.themeBonus[HIDDEN_THEME]||0;
  var miles=[[5,200,3],[10,400,5],[HIDDEN_ITEMS.length,1000,10]];
  var msg="";
  miles.forEach(function(m){
    if(n>=m[0]&&claimed<m[0]){
      g.coins+=m[1];g.tickets+=m[2];claimed=m[0];
      msg=m[0]>=HIDDEN_ITEMS.length
        ?"👑「夢幻小屋」隱藏系列全收集完成！獎勵 +"+m[1]+"🪙 +"+m[2]+"🎟️"
        :"✨ 隱藏家具收集達 "+m[0]+" 件！獎勵 +"+m[1]+"🪙 +"+m[2]+"🎟️";
    }
  });
  g.themeBonus[HIDDEN_THEME]=claimed;
  return msg;
}
function addOwned(item){
  var g=game();
  var isNew=!g.owned[item.id];
  g.owned[item.id]=(g.owned[item.id]||0)+1;
  if(!isNew)return "";
  if(item.cat==="door")return ""; /* 門掛飾不算主題套裝 */
  return item.hidden?checkHiddenBonus():checkThemeBonus(item.theme);
}
/* 記帳獎勵：新紀錄才給，每天上限 8 筆，避免刷獎勵 */
function gameRewardForTx(tx){
  var g=game();gameDayReset(g);
  if(g.rewardCount>=8)return null;
  g.rewardCount++;
  if(tx.type==="expense"){
    g.coins+=12;g.tickets+=1;
    return "誠實面對荷包的你最棒了！獲得金幣與裝潢券+1（+12🪙 +1🎟️）";
  }
  if(tx.type==="income"){
    g.coins+=18;g.tickets+=1;
    return "收入入袋！芋圓的房間又亮了一點（+18🪙 +1🎟️）";
  }
  g.coins+=6;
  return "轉帳完成，芋圓幫你把錢搬好家了（+6🪙）";
}
function dailyTasks(){
  var g=game();gameDayReset(g);
  var today=todayStr(),ym=currentPeriodKey();
  var ledger=activeLedger(),base=ledger.baseCurrency;
  var todayTx=state.transactions.filter(function(t){return t.date===today&&!t.imported});
  var todayExp=todayTx.filter(function(t){return t.type==="expense"});
  var drank=todayExp.some(function(t){
    var parts=[t.note||""];
    txSplitRows(t).forEach(function(r){
      var c=categoryById(r.categoryId);
      parts.push(c?c.name:"");parts.push(r.note||"");
    });
    return /飲料|咖啡|手搖|奶茶|珍珠/.test(parts.join(" "));
  });
  var budget=state.budgets.filter(function(b){return b.ledgerId===ledger.id&&!b.categoryId})[0];
  var dayTarget=budget&&budget.amount>0?budget.amount/periodLength(ym):goalInBase(500);
  var todaySpend=dayTotals(ledger.id,today).expense;
  var monthNet=state.transactions.filter(function(t){return t.ledgerId===ledger.id&&!t.imported&&periodKeyOfDate(t.date)===ym}).reduce(function(s,t){var a=convert(t.amount,t.currency,base);return s+(t.type==="income"?a:t.type==="expense"?-a:0)},0);
  var defs=[
    {id:"record-exp",icon:"receipt",name:"誠實記一筆支出",desc:"今天記下至少 1 筆支出",
     coins:20,tickets:0,done:todayExp.length>=1,
     progress:todayExp.length>=1?"已完成":"還沒記支出"},
    {id:"record-3",icon:"notebook",name:"記滿 3 筆",desc:"今天累計記帳 3 筆（任何類型）",
     coins:30,tickets:1,done:todayTx.length>=3,
     progress:"今天已記 "+todayTx.length+" / 3 筆"},
    {id:"no-drink",icon:"cup",name:"忍住沒買飲料",desc:"成功抵擋一杯手搖飲的誘惑！距離那張夢想沙發又近了一步！",
     coins:40,tickets:0,done:todayTx.length>=1&&!drank,
     progress:drank?"今天已經買飲料了，明天再挑戰":(todayTx.length?"目前守住了！":"先記一筆再來領")},
    {id:"day-budget",icon:"target",name:"今日支出達標",desc:"今天支出控制在 "+fmtMoney(Math.round(dayTarget),base)+" 以內",
     coins:40,tickets:0,done:todayTx.length>=1&&todaySpend<=dayTarget,
     progress:"今天已花 "+fmtMoney(Math.round(todaySpend),base)+" / "+fmtMoney(Math.round(dayTarget),base)},
    {id:"pet-cat",icon:"paw",name:"摸摸芋圓",desc:"到小屋點一下芋圓，或按「摸摸」陪她玩",
     coins:15,tickets:0,done:g.lastPetDate===today,
     progress:g.lastPetDate===today?"芋圓很開心":"還沒摸摸她"},
    {id:"month-plus",icon:"coins",name:"本月結餘為正",desc:"這個月收入大於支出，存錢有感！",
     coins:50,tickets:1,done:monthNet>0,
     progress:"本月結餘 "+fmtMoney(Math.round(monthNet),base)}
  ];
  defs.forEach(function(t){t.claimed=g.tasksClaimed.indexOf(t.id)>=0});
  return defs;
}
function wishInfo(){
  var g=game();
  var now=new Date(),ym=now.getFullYear()+"-"+pad(now.getMonth()+1);
  var ti=(now.getFullYear()*12+now.getMonth())%10;
  var seen={},placed=0;
  GAME_ROOMS.forEach(function(r){
    (g.placed[r.id]||[]).forEach(function(p){
      var it=gameItem(p.id);
      if(it&&it.theme===ti&&!seen[it.id]){seen[it.id]=true;placed++}
    });
  });
  return {month:ym,theme:ti,target:8,placed:placed,
    claimed:g.wishClaimedMonth===ym,
    done:placed>=8&&g.wishClaimedMonth!==ym};
}
function claimableCount(){
  var g=game();gameDayReset(g);
  var n=dailyTasks().filter(function(t){return t.done&&!t.claimed}).length;
  if(wishInfo().done)n++;
  return n;
}

/* ---- 動森式正面房間渲染（格子座標不變，只換投影） ---- */
var ROOM_LAYOUT=null;
/* 2D 備援房間四周留白：viewBox 向外擴一圈，整間房完整入鏡不裁切 */
var ROOM_PAD_X=64,ROOM_PAD_Y=36;
function roomSvgFit(sw,sh,L){
  var vw=L.W+ROOM_PAD_X*2,vh=L.H+ROOM_PAD_Y*2;
  var scale=Math.min(sw/vw,sh/vh);
  return {scale:scale,
    ox:(sw-vw*scale)/2+ROOM_PAD_X*scale,
    oy:(sh-vh*scale)/2+ROOM_PAD_Y*scale};
}
function computeRoomLayout(roomId,commit){
  var vw=window.innerWidth||390,vh=window.innerHeight||700,cw,ch;
  if(vw<900){cw=Math.min(vw,860)-28;ch=vh-64-52-22-94}
  else{cw=Math.min(860,vw-228)-52;ch=Math.min(vh*0.66,720)}
  var aspect=Math.max(0.58,Math.min(1.6,cw/Math.max(240,ch)));
  var W=800,H=Math.round(W/aspect);
  var L={roomId:roomId,W:W,H:H,aspect:aspect,frontL:-W*0.05,frontR:W*1.05};
  if(roomId==="garden"){L.backL=W*0.04;L.backR=W*0.96;L.wallTop=H*0.04;L.floorY=H*0.50;L.sideY=H*0.56}
  else if(roomId==="attic"){L.backL=W*0.16;L.backR=W*0.84;L.wallTop=H*0.10;L.floorY=H*0.56;L.sideY=H*0.71}
  else{L.backL=W*0.16;L.backR=W*0.84;L.wallTop=H*0.045;L.floorY=H*0.56;L.sideY=H*0.71}
  if(commit!==false)ROOM_LAYOUT=L;
  return L;
}
function gridToScreen(gx,gy){
  var L=ROOM_LAYOUT||computeRoomLayout(ui.gameRoom);
  var n=roomGridSize(L.roomId);
  var t=Math.max(0,Math.min(1,gy/n));
  var y=L.floorY+(L.H-L.floorY)*Math.pow(t,1.22);
  var tt=Math.pow(t,1.08);
  var left=L.backL+(L.frontL-L.backL)*tt,right=L.backR+(L.frontR-L.backR)*tt;
  /* 房間擴大後同一畫面塞更多格，家具/芋圓等比例縮小，格子比例才對 */
  return [left+(gx/n)*(right-left),y,(0.72+0.50*t)*8/n];
}
function screenToGrid(sx,sy){
  var L=ROOM_LAYOUT;if(!L)return [4,4];
  var n=roomGridSize(L.roomId);
  var t=Math.pow(Math.max(0,Math.min(1,(sy-L.floorY)/(L.H-L.floorY))),1/1.22);
  var tt=Math.pow(t,1.08);
  var left=L.backL+(L.frontL-L.backL)*tt,right=L.backR+(L.frontR-L.backR)*tt;
  return [(sx-left)/(right-left)*n,t*n];
}
function wallSlotPos(side,slot){
  var L=ROOM_LAYOUT||computeRoomLayout(ui.gameRoom);
  var rows=L.roomId==="garden"?[0.335,0.45]:L.roomId==="attic"?[0.29,0.44]:[0.25,0.42];
  var n=roomGridSize(L.roomId);
  if(n>8){
    /* 擴建後牆變長，掛點靠後左牆角不動（格子座標 1.3+slot*1.8），不跟著攤開 */
    var gx=1.3+slot*1.8;
    return [L.backL+(gx/n)*(L.backR-L.backL),L.H*rows[side?1:0]];
  }
  return [L.W*(0.27+slot*0.155),L.H*rows[side?1:0]];
}
function wallItemScale(){
  var L=ROOM_LAYOUT||computeRoomLayout(ui.gameRoom);
  return Math.max(0.95,Math.min(1.3,L.H/820))*8/roomGridSize(L.roomId);
}
function surfaceItem(roomId,kind){
  var g=game(),id=g.surfaces[roomId]&&g.surfaces[roomId][kind];
  return id?gameItem(id):null;
}
/* 腰板設定：surfaces[room].wainscot = "default"（預設綠/閣樓棕）|"none"（拿掉，壁紙貼滿整面牆）|"#rrggbb"（自訂色） */
function wainscotColor(roomId){
  var g=game(),v=g.surfaces[roomId]&&g.surfaces[roomId].wainscot;
  if(v==="none")return null;
  if(v&&/^#[0-9a-f]{6}$/i.test(v))return v;
  return roomId==="attic"?"#b39a7d":"#a9c0a0";
}
function doorDecorItem(){
  var g=game(),id=g.doorDecor&&g.doorDecor.main;
  return id?gameItem(id):null;
}
function roomSvg(roomId){
  var g=game(),room=roomDef(roomId),L=computeRoomLayout(roomId),W=L.W,H=L.H;
  var wallIt=surfaceItem(roomId,"wall"),floorIt=surfaceItem(roomId,"floor");
  var garden=roomId==="garden",attic=roomId==="attic";
  var floorBase=floorIt?floorIt.base:(garden?"#93c572":"#d9a86c"),
      floorAccent=floorIt?floorIt.accent:(garden?"#7ab35e":"#b9834e"),
      floorMotif=floorIt?floorIt.motif:(garden?"carpet":"planks");
  var k=L.wallTop/Math.max(1,L.backL);
  var defs='<defs>';
  if(wallIt&&!garden){
    defs+='<pattern id="wp" width="96" height="96" patternUnits="userSpaceOnUse">'+
      '<rect width="96" height="96" fill="'+wallIt.base+'"/><g opacity=".3">'+motifSvg(wallIt.motif,wallIt.base,wallIt.accent,0,0,96,96)+"</g></pattern>";
    defs+='<pattern id="wpL" width="96" height="96" patternUnits="userSpaceOnUse" patternTransform="matrix(1 '+k.toFixed(3)+' 0 1 0 0)">'+
      '<rect width="96" height="96" fill="'+shade(wallIt.base,-9)+'"/><g opacity=".26">'+motifSvg(wallIt.motif,shade(wallIt.base,-9),wallIt.accent,0,0,96,96)+"</g></pattern>";
    defs+='<pattern id="wpR" width="96" height="96" patternUnits="userSpaceOnUse" patternTransform="matrix(1 '+(-k).toFixed(3)+' 0 1 0 0)">'+
      '<rect width="96" height="96" fill="'+shade(wallIt.base,-9)+'"/><g opacity=".26">'+motifSvg(wallIt.motif,shade(wallIt.base,-9),wallIt.accent,0,0,96,96)+"</g></pattern>";
  }
  if(floorMotif==="planks"){
    var pd=shade(floorBase,-18);
    defs+='<pattern id="fp" width="160" height="64" patternUnits="userSpaceOnUse">'+
      '<rect width="160" height="64" fill="'+floorBase+'"/>'+
      '<rect y="32" width="160" height="32" fill="'+shade(floorBase,5)+'"/>'+
      '<path d="M0 1 H160 M0 33 H160" stroke="'+pd+'" stroke-width="3" opacity=".55"/>'+
      '<path d="M44 0 V32 M124 32 V64" stroke="'+pd+'" stroke-width="3" opacity=".45"/></pattern>';
  }else{
    defs+='<pattern id="fp" width="84" height="84" patternUnits="userSpaceOnUse">'+
      '<rect width="84" height="84" fill="'+floorBase+'"/><g opacity=".55">'+motifSvg(floorMotif,floorBase,floorAccent,0,0,84,84)+"</g></pattern>";
  }
  defs+='<linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">'+
    '<stop offset="0" stop-color="#9fdcf7"/><stop offset=".7" stop-color="#d9f4e3"/><stop offset="1" stop-color="#eaf9dc"/></linearGradient>';
  defs+='<radialGradient id="vig" cx=".5" cy=".42" r=".85">'+
    '<stop offset=".72" stop-color="rgba(122,84,40,0)"/><stop offset="1" stop-color="rgba(122,84,40,.13)"/></radialGradient>';
  defs+="</defs>";
  var s='<svg id="roomSvg" viewBox="'+(-ROOM_PAD_X)+" "+(-ROOM_PAD_Y)+" "+(W+ROOM_PAD_X*2)+" "+(H+ROOM_PAD_Y*2)+'" preserveAspectRatio="xMidYMid meet" role="img" aria-label="'+esc(room.name)+'，芋圓的房間">'+defs;
  var floorPoly=pts([[0,L.sideY],[L.backL,L.floorY],[L.backR,L.floorY],[W,L.sideY],[W,H],[0,H]]);
  if(garden){
    s+='<rect width="'+W+'" height="'+H+'" fill="url(#skyG)"/>';
    s+='<circle cx="'+(W*0.84)+'" cy="'+(H*0.09)+'" r="34" fill="#f9d976"/><circle cx="'+(W*0.84)+'" cy="'+(H*0.09)+'" r="48" fill="#f9d976" opacity=".3"/>';
    s+='<ellipse cx="'+(W*0.2)+'" cy="'+(H*0.09)+'" rx="62" ry="20" fill="#fff" opacity=".95"/><ellipse cx="'+(W*0.27)+'" cy="'+(H*0.075)+'" rx="42" ry="17" fill="#fff" opacity=".95"/>';
    s+='<ellipse cx="'+(W*0.58)+'" cy="'+(H*0.06)+'" rx="48" ry="15" fill="#fff" opacity=".85"/>';
    /* 遠山丘 + 柵欄 */
    s+='<ellipse cx="'+(W*0.16)+'" cy="'+(L.floorY+6)+'" rx="'+(W*0.34)+'" ry="'+(H*0.075)+'" fill="#a8d68f"/>';
    s+='<ellipse cx="'+(W*0.85)+'" cy="'+(L.floorY+6)+'" rx="'+(W*0.36)+'" ry="'+(H*0.085)+'" fill="#97cc7d"/>';
    var fenceY=L.floorY-H*0.085;
    s+='<rect x="0" y="'+(fenceY+H*0.028)+'" width="'+W+'" height="9" fill="#c9a06a"/>';
    s+='<rect x="0" y="'+(fenceY+H*0.058)+'" width="'+W+'" height="9" fill="#bd9459"/>';
    for(var fi=0;fi<=16;fi++){
      var fx=fi*W/16;
      s+='<path d="M'+(fx-9)+" "+L.floorY+" L"+(fx-9)+" "+(fenceY+10)+" Q"+fx+" "+(fenceY-6)+" "+(fx+9)+" "+(fenceY+10)+" L"+(fx+9)+" "+L.floorY+'Z" fill="#dcb57e" stroke="#c9a06a" stroke-width="2"/>';
    }
    /* 草地 */
    s+='<polygon points="'+floorPoly+'" fill="url(#fp)"/>';
    if(!floorIt){
      for(var mi=0;mi<8;mi+=2){
        var a1=gridToScreen(mi,0),a2=gridToScreen(mi+1,0),b2=gridToScreen(mi+1,8),b1=gridToScreen(mi,8);
        s+='<polygon points="'+pts([a1,a2,b2,b1])+'" fill="#ffffff" opacity=".07"/>';
      }
      s+='<polygon points="'+pts([[W*0.445,L.floorY],[W*0.555,L.floorY],[W*0.65,H],[W*0.35,H]])+'" fill="#f2dfba" opacity=".75"/>';
      var fcols=["#f6b8d0","#f9d976","#ffffff","#ef6a8a"];
      for(var fl=0;fl<26;fl++){
        var fgx=((fl*37)%76)/10+0.2,fgy=((fl*53)%70)/10+0.6,fp2=gridToScreen(fgx,fgy);
        s+='<circle cx="'+fp2[0].toFixed(0)+'" cy="'+fp2[1].toFixed(0)+'" r="'+(3.4*fp2[2]).toFixed(1)+'" fill="'+fcols[fl%4]+'"/>';
      }
    }
    /* 兩側大樹 */
    [[W*0.045,1],[W*0.955,-1]].forEach(function(tr){
      var tx=tr[0];
      s+='<path d="M'+(tx-11)+" "+(H*0.62)+" L"+(tx-6)+" "+(H*0.34)+" L"+(tx+6)+" "+(H*0.34)+" L"+(tx+11)+" "+(H*0.62)+'Z" fill="#a87f55"/>';
      s+='<circle cx="'+tx+'" cy="'+(H*0.27)+'" r="'+(W*0.085)+'" fill="#6fa85c"/>';
      s+='<circle cx="'+(tx+tr[1]*W*0.05)+'" cy="'+(H*0.325)+'" r="'+(W*0.062)+'" fill="#7fbc6a"/>';
      s+='<circle cx="'+(tx-tr[1]*W*0.045)+'" cy="'+(H*0.21)+'" r="'+(W*0.055)+'" fill="#86c473"/>';
      s+='<circle cx="'+(tx+tr[1]*22)+'" cy="'+(H*0.25)+'" r="6" fill="#f6b8d0"/><circle cx="'+(tx-tr[1]*26)+'" cy="'+(H*0.31)+'" r="5" fill="#f9d976"/>';
    });
  }else{
    var wallFill=wallIt?"url(#wp)":"#f7ecd2",
        sideFillL=wallIt?"url(#wpL)":(attic?"#c49a6b":"#efdcba"),
        sideFillR=wallIt?"url(#wpR)":(attic?"#b98a5e":"#e9d2ac");
    /* 側牆 / 閣樓斜屋頂 */
    s+='<polygon points="'+pts([[0,0],[L.backL,L.wallTop],[L.backL,L.floorY],[0,L.sideY]])+'" fill="'+sideFillL+'"/>';
    s+='<polygon points="'+pts([[W,0],[L.backR,L.wallTop],[L.backR,L.floorY],[W,L.sideY]])+'" fill="'+sideFillR+'"/>';
    if(attic){
      for(var bi=1;bi<4;bi++){
        var bt=bi/4;
        s+='<path d="M'+(L.backL*bt)+" "+(L.wallTop*bt)+" L"+(L.backL*bt)+" "+(L.sideY+(L.floorY-L.sideY)*bt)+
           '" stroke="rgba(90,58,30,.35)" stroke-width="7"/>';
        s+='<path d="M'+(W-(W-L.backR)*bt)+" "+(L.wallTop*bt)+" L"+(W-(W-L.backR)*bt)+" "+(L.sideY+(L.floorY-L.sideY)*bt)+
           '" stroke="rgba(90,58,30,.35)" stroke-width="7"/>';
      }
    }
    /* 後牆 */
    s+='<rect x="'+L.backL+'" y="0" width="'+(L.backR-L.backL)+'" height="'+L.floorY+'" fill="'+wallFill+'"/>';
    s+='<polygon points="'+pts([[0,0],[W,0],[L.backR,L.wallTop],[L.backL,L.wallTop]])+'" fill="'+(attic?"#b98a5e":"#fbf3df")+'"/>';
    s+='<rect x="'+L.backL+'" y="'+L.wallTop+'" width="'+(L.backR-L.backL)+'" height="11" fill="#e8d5ae"/>';
    /* 腰板（wainscot）：可拿掉讓壁紙貼滿整面牆，或換顏色（牆紙選擇器裡設定） */
    var wainsCol=wainscotColor(roomId);
    if(wainsCol){
      var wainsY=L.floorY-H*0.055;
      s+='<rect x="'+L.backL+'" y="'+wainsY+'" width="'+(L.backR-L.backL)+'" height="'+(L.floorY-wainsY)+'" fill="'+wainsCol+'"/>';
      s+='<rect x="'+L.backL+'" y="'+wainsY+'" width="'+(L.backR-L.backL)+'" height="7" fill="'+shade(wainsCol,-14)+'"/>';
      for(var wi=1;wi<6;wi++){var wxp=L.backL+(L.backR-L.backL)*wi/6;
        s+='<path d="M'+wxp.toFixed(0)+" "+(wainsY+8)+" V"+(L.floorY-4)+'" stroke="rgba(90,70,40,.25)" stroke-width="3"/>';}
      s+='<polygon points="'+pts([[0,L.sideY-H*0.075],[L.backL,wainsY],[L.backL,L.floorY],[0,L.sideY]])+'" fill="'+shade(wainsCol,-7)+'"/>';
      s+='<polygon points="'+pts([[W,L.sideY-H*0.075],[L.backR,wainsY],[L.backR,L.floorY],[W,L.sideY]])+'" fill="'+shade(wainsCol,-12)+'"/>';
    }
    if(attic){
      /* 燈串（圓窗已改成窗戶家具，擺了才會出現） */
      var lcols=["#f9d976","#f6b8d0","#a8d8f0","#b7e3a8"];
      for(var li=0;li<=12;li++){
        var lx=L.backL+18+(L.backR-L.backL-36)*li/12;
        var ly=L.wallTop+16+Math.sin(li/12*Math.PI)*H*0.028;
        s+='<circle cx="'+lx.toFixed(0)+'" cy="'+ly.toFixed(0)+'" r="6" fill="'+lcols[li%4]+'"/>';
      }
    }else{
      /* 窗戶已改成家具（長按可移動/收回），場景不再寫死 */
      /* 右牆木門 */
      var dx0=L.backR+14,dx1=W-16;
      var dtop=function(x){return L.wallTop*(1-(x-L.backR)/(W-L.backR))+H*0.30};
      var dbot=function(x){return L.floorY+(L.sideY-L.floorY)*((x-L.backR)/(W-L.backR))};
      s+='<path d="M'+dx0+" "+dbot(dx0)+" L"+dx0+" "+(dtop(dx0)+16)+" Q"+((dx0+dx1)/2)+" "+(dtop((dx0+dx1)/2)-20)+" "+dx1+" "+(dtop(dx1)+16)+
         " L"+dx1+" "+dbot(dx1)+'Z" fill="#c98f5f" stroke="#a87f55" stroke-width="5"/>';
      s+='<circle cx="'+((dx0+dx1)/2)+'" cy="'+(dtop((dx0+dx1)/2)+H*0.055)+'" r="15" fill="#cfeaf7" stroke="#a87f55" stroke-width="4"/>';
      var ddIt=doorDecorItem();
      if(ddIt)s+='<g transform="translate('+((dx0+dx1)/2).toFixed(0)+","+(dtop((dx0+dx1)/2)+H*0.13).toFixed(0)+') scale(0.62)">'+itemArt(ddIt,1)+"</g>";
      s+='<circle cx="'+(dx0+17)+'" cy="'+((dtop(dx0)+dbot(dx0))/2+H*0.03)+'" r="6" fill="#f5b84c"/>';
      /* 吊燈 */
      s+='<path d="M'+(W/2)+" 0 V"+(H*0.13)+'" stroke="#a87f55" stroke-width="4"/>';
      s+='<circle cx="'+(W/2)+'" cy="'+(H*0.16)+'" r="'+(H*0.045)+'" fill="#f9d976" opacity=".25"/>';
      s+='<path d="M'+(W/2-17)+" "+(H*0.13)+" L"+(W/2+17)+" "+(H*0.13)+" L"+(W/2+27)+" "+(H*0.17)+" L"+(W/2-27)+" "+(H*0.17)+'Z" fill="#f2c879"/>';
      s+='<circle cx="'+(W/2)+'" cy="'+(H*0.175)+'" r="8" fill="#fff3c9"/>';
    }
    /* 地板 */
    s+='<polygon points="'+floorPoly+'" fill="url(#fp)"/>';
  }
  /* 地板透視格線（淡淡的，方便擺放對位） */
  var seam=garden?"rgba(70,110,50,.10)":"rgba(122,84,40,.07)";
  var gridN=roomGridSize(roomId);
  for(var gi=0;gi<=gridN;gi++){
    var ga=gridToScreen(gi,0),gb=gridToScreen(gi,gridN);
    s+='<path d="M'+ga[0].toFixed(0)+" "+ga[1].toFixed(0)+" L"+gb[0].toFixed(0)+" "+gb[1].toFixed(0)+'" stroke="'+seam+'" stroke-width="2"/>';
  }
  for(var gj=1;gj<gridN;gj++){
    var row="";
    for(var gx2=0;gx2<=gridN;gx2++){
      var gp=gridToScreen(gx2,gj);
      row+=(gx2?"L":"M")+gp[0].toFixed(0)+" "+gp[1].toFixed(0);
    }
    s+='<path d="'+row+'" fill="none" stroke="'+seam+'" stroke-width="2"/>';
  }
  /* 家具（地毯最底、牆面次之、地面依深度排序，芋圓混排） */
  var placed=placedInRoom(roomId);
  var rugs=[],walls=[],floors=[];
  placed.forEach(function(p){
    var it=gameItem(p.id);if(!it)return;
    if(it.cat==="wall")walls.push(p);
    else if(it.arch==="rug")rugs.push(p);
    else floors.push(p);
  });
  var depth=function(p){var it=gameItem(p.id);return p.y+effSize(it,p).fd};
  floors.sort(function(a,b){return depth(a)-depth(b)});
  var renderPlaced=function(p){
    var it=gameItem(p.id),sel=ui.gameSel===p.uid;
    if(it.cat==="wall"){
      var pos=wallSlotPos(p.wall||0,p.slot||0),ws=wallItemScale();
      return '<g class="placed" data-uid="'+esc(p.uid)+'" transform="translate('+pos[0].toFixed(0)+","+pos[1].toFixed(0)+
        ") scale("+ws.toFixed(3)+')">'+
        (sel?'<rect x="-50" y="-56" width="100" height="112" rx="10" fill="none" stroke="#ef6a8a" stroke-width="3.4" stroke-dasharray="7 6"/>':"")+
        '<rect x="-48" y="-54" width="96" height="108" fill="transparent"/>'+
        itemArt(it,1)+"</g>";
    }
    if(it.arch==="rug"){
      var rp=gridToScreen(p.x+1,p.y+1),rs=rp[2];
      return '<g class="placed" data-uid="'+esc(p.uid)+'" transform="translate('+rp[0].toFixed(0)+","+rp[1].toFixed(0)+
        ") scale("+((entryRot(p,it)%2?-1:1)*rs).toFixed(3)+","+(rs*0.45).toFixed(3)+')">'+
        (sel?'<ellipse cx="0" cy="0" rx="86" ry="86" fill="none" stroke="#ef6a8a" stroke-width="5" stroke-dasharray="10 8"/>':"")+
        '<rect x="-82" y="-82" width="164" height="164" fill="transparent"/>'+
        itemArt(it,1)+"</g>";
    }
    var psz2=effSize(it,p);
    var anchor=gridToScreen(p.x+psz2.fw/2,p.y+psz2.fd-0.10),sc=anchor[2];
    var hitW=psz2.fw>1?152:102;
    return '<g class="placed" data-depth="'+depth(p)+'" data-uid="'+esc(p.uid)+'" transform="translate('+anchor[0].toFixed(0)+","+anchor[1].toFixed(0)+
      ") scale("+((entryRot(p,it)%2?-1:1)*sc).toFixed(3)+","+sc.toFixed(3)+')">'+
      (sel?'<ellipse cx="0" cy="5" rx="'+(hitW/2)+'" ry="15" fill="none" stroke="#ef6a8a" stroke-width="3.4" stroke-dasharray="7 6"/>':"")+
      '<rect x="'+(-hitW/2)+'" y="-120" width="'+hitW+'" height="128" fill="transparent"/>'+
      itemArt(it,1)+"</g>";
  };
  s+=rugs.map(renderPlaced).join("");
  s+=walls.map(renderPlaced).join("");
  s+=bowlsSvg();
  floors.forEach(function(p){s+=renderPlaced(p)});
  s+=catActorSvg();
  s+='<rect width="'+W+'" height="'+H+'" fill="url(#vig)" pointer-events="none"/>';
  s+="</svg>";
  return s;
}

/* ---- 芋圓本體：動森村民式比例（大頭小身體、芋圓紫斑紋） ---- */
/* 餵食/水碗在房間右前角，擴建後跟著角落走 */
function bowlPos(kind){
  var n=roomGridSize(ui.gameRoom);
  return kind==="food"?[n-0.85,n-1.85]:[n-1.85,n-0.85];
}
function bowlsSvg(){
  /* 水盆/飼料盆不常駐：按餵飯/喝水才出現，互動完收起（跟毛線球一樣） */
  var fb=bowlPos("food"),wb=bowlPos("water");
  var f=gridToScreen(fb[0],fb[1]),w=gridToScreen(wb[0],wb[1]);
  var bowl=function(id,p,body,rim,food){
    return '<g id="'+id+'" style="display:none" transform="translate('+p[0].toFixed(0)+","+p[1].toFixed(0)+") scale("+p[2].toFixed(3)+')">'+
      '<ellipse cx="0" cy="5" rx="27" ry="8" fill="rgba(101,67,33,.18)"/>'+
      '<path d="M-25 -6 Q0 15 25 -6Z" fill="'+body+'"/>'+
      '<ellipse cx="0" cy="-6" rx="25" ry="9" fill="'+rim+'"/>'+food+"</g>";
  };
  return '<g aria-hidden="true">'+
    bowl("bowlWater",w,"#7fc4e8","#bfe6f7",'<ellipse cx="-7" cy="-8" rx="9" ry="3.4" fill="#ffffff" opacity=".85"/>')+
    bowl("bowlFood",f,"#ef6a8a","#ffd9e4",
      '<circle cx="-10" cy="-9" r="6" fill="#c98a5b"/><circle cx="2" cy="-12" r="6.5" fill="#a9713f"/>'+
      '<circle cx="12" cy="-8" r="5.5" fill="#c98a5b"/>')+"</g>";
}
function catArt(mode){
  var sleep=mode==="sleep",happy=mode==="pet";
  var eyes;
  if(sleep)eyes='<path d="M-30 -84 Q-21 -78 -12 -84 M12 -84 Q21 -78 30 -84" fill="none" stroke="#5b4632" stroke-width="3.6" stroke-linecap="round"/>';
  else if(happy)eyes='<path d="M-30 -80 Q-21 -89 -12 -80 M12 -80 Q21 -89 30 -80" fill="none" stroke="#5b4632" stroke-width="3.6" stroke-linecap="round"/>';
  else eyes='<g class="cat-eyes">'+
    '<ellipse cx="-21" cy="-84" rx="6.4" ry="9.5" fill="#4a3527"/><ellipse cx="21" cy="-84" rx="6.4" ry="9.5" fill="#4a3527"/>'+
    '<circle cx="-23" cy="-88" r="2.6" fill="#fff"/><circle cx="19" cy="-88" r="2.6" fill="#fff"/>'+
    '<circle cx="-19" cy="-79" r="1.5" fill="#8ec9ee"/><circle cx="23" cy="-79" r="1.5" fill="#8ec9ee"/></g>';
  return '<g class="cat-bob">'+
    /* 尾巴（芋圓紫尾尖） */
    '<g class="cat-tail"><path d="M26 -20 Q58 -24 56 -58 Q55 -74 42 -72 Q50 -56 42 -40 Q36 -26 22 -26Z" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.6"/>'+
    '<path d="M56 -58 Q55 -74 42 -72 Q48 -63 47 -52 Q54 -51 56 -58Z" fill="#b79ced"/></g>'+
    /* 小小胖身體 */
    '<ellipse cx="0" cy="-30" rx="31" ry="27" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.6"/>'+
    '<path d="M14 -54 Q31 -48 30 -28 Q22 -38 12 -40 Q8 -48 14 -54Z" fill="#cdbcf2" opacity=".9"/>'+
    '<ellipse cx="0" cy="-20" rx="17" ry="14" fill="#fdf6ff"/>'+
    /* 腳腳 */
    '<g class="cat-leg-a"><ellipse cx="-16" cy="-3" rx="12" ry="7" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/></g>'+
    '<g class="cat-leg-b"><ellipse cx="16" cy="-3" rx="12" ry="7" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/></g>'+
    /* 手手 */
    (mode==="play"
      ?'<ellipse cx="-28" cy="-26" rx="9" ry="13" transform="rotate(18 -28 -26)" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/>'+
       '<g class="cat-paw-up"><ellipse cx="30" cy="-40" rx="9" ry="14" transform="rotate(-28 30 -40)" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/></g>'+
       '<circle cx="50" cy="-8" r="13" fill="#b79ced"/><path d="M40 -16 Q50 -6 60 -14 M39 -6 Q50 2 61 -5 M45 -20 Q48 -8 56 -1" fill="none" stroke="#8a6fd6" stroke-width="2.6"/>'+
       '<path d="M60 -2 Q74 4 82 -3" fill="none" stroke="#8a6fd6" stroke-width="2.6" stroke-linecap="round"/>'
      :'<ellipse cx="-28" cy="-26" rx="9" ry="13" transform="rotate(18 -28 -26)" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/>'+
       '<ellipse cx="28" cy="-26" rx="9" ry="13" transform="rotate(-18 28 -26)" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.4"/>')+
    /* 大頭 */
    '<g class="cat-head">'+
    '<path d="M-38 -112 L-44 -142 Q-43 -149 -36 -145 L-13 -126Z" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.6" stroke-linejoin="round"/>'+
    '<path d="M38 -112 L44 -142 Q43 -149 36 -145 L13 -126Z" fill="#cdbcf2" stroke="#b79ced" stroke-width="2.6" stroke-linejoin="round"/>'+
    '<path d="M-36 -120 L-39 -136 L-21 -125Z" fill="#f6c9d8"/><path d="M36 -120 L39 -136 L21 -125Z" fill="#f6c9d8"/>'+
    '<ellipse cx="0" cy="-92" rx="47" ry="43" fill="#ffffff" stroke="#e3d5c8" stroke-width="2.6"/>'+
    '<path d="M18 -132 Q45 -124 47 -94 Q37 -110 19 -112 Q11 -123 18 -132Z" fill="#cdbcf2" opacity=".9"/>'+
    '<circle cx="-40" cy="-70" r="11" fill="#ffffff"/><circle cx="40" cy="-70" r="11" fill="#ffffff"/>'+
    eyes+
    '<ellipse cx="0" cy="-72" rx="4.4" ry="3.2" fill="#ef6a8a"/>'+
    (mode==="eat"||mode==="drink"
      ?'<ellipse cx="0" cy="-62" rx="5" ry="6.4" fill="#c94f7c"/>'
      :'<path d="M0 -69 Q0 -63 -7 -63 M0 -69 Q0 -63 7 -63" fill="none" stroke="#8a6d5a" stroke-width="2.6" stroke-linecap="round"/>')+
    '<ellipse cx="-33" cy="-70" rx="9" ry="5.4" fill="#ffd9e4"/><ellipse cx="33" cy="-70" rx="9" ry="5.4" fill="#ffd9e4"/>'+
    '<path d="M-54 -80 L-39 -77 M-52 -67 L-39 -69 M54 -80 L39 -77 M52 -67 L39 -69" stroke="#d8c6b8" stroke-width="2.4" stroke-linecap="round"/>'+
    '</g>'+
    /* 頸圈鈴鐺 */
    '<path d="M-17 -52 Q0 -43 17 -52 L17 -46 Q0 -38 -17 -46Z" fill="#9b7ede"/>'+
    '<circle cx="0" cy="-41" r="6.5" fill="#f5b84c"/><path d="M-4 -39 h8" stroke="#c9851d" stroke-width="2"/>'+
    /* Zzz 反向轉正：整隻躺下後字還是直的，飄在頭旁邊 */
    (sleep?'<g transform="rotate(-79 44 -128)"><text class="cat-zzz" x="36" y="-128" font-size="24" font-weight="900" fill="#9b7ede">Z</text>'+
           '<text class="cat-zzz" style="animation-delay:.8s" x="52" y="-144" font-size="17" font-weight="900" fill="#b79ced">z</text></g>':"")+
    "</g>";
}
var catState={x:5.4,y:6.2,tx:5.4,ty:6.2,mode:"sit",until:0,facing:1,after:null,
  bubble:"",bubbleUntil:0,room:null,stuckSince:0,lastX:5.4,lastY:6.2};
var catRaf=null,catLastTs=0;
function catActorSvg(){
  var pos=gridToScreen(catState.x,catState.y);
  return '<g id="catActor" class="cat-actor mode-'+catState.mode+'" data-action="game-pet" role="button" aria-label="芋圓，點按摸摸她" '+
    'transform="translate('+pos[0].toFixed(0)+","+pos[1].toFixed(0)+") scale("+pos[2].toFixed(3)+')">'+
    '<ellipse cx="0" cy="4" rx="40" ry="11" fill="rgba(101,67,33,.18)"/>'+
    '<g id="catFlip" transform="scale('+catState.facing+',1)"><g id="catArt">'+catArt(catState.mode)+"</g></g>"+
    '<g id="catBubble" style="display:none"><rect x="-34" y="-198" width="68" height="36" rx="17" fill="#fff8e7" stroke="#ecd9ac" stroke-width="2.4"/>'+
    '<path d="M-7 -163 L0 -152 L9 -163Z" fill="#fff8e7"/>'+
    '<text id="catBubbleText" x="0" y="-173" text-anchor="middle" font-size="19"></text></g></g>';
}
function setCatMode(mode){
  if(catState.mode===mode)return;
  catState.mode=mode;
  if(R3)return;
  var art=$("#catArt"),actor=$("#catActor");
  if(art)art.innerHTML=catArt(mode);
  if(actor)actor.setAttribute("class","cat-actor mode-"+mode);
}
function catSay(text,bubble){
  var sp=$("#roomSpeechText");
  if(sp&&text)sp.textContent=text;
  if(bubble!==undefined){
    catState.bubble=bubble||"";
    catState.bubbleUntil=bubble?performance.now()+2600:0;
  }
}
var lastFurnitureHintAt=0;
function maybeCatFurnitureHint(chance){
  var now=Date.now();
  if(now-lastFurnitureHintAt<120000||Math.random()>=chance)return;
  lastFurnitureHintAt=now;
  catSay("長按家具就能拖曳移動它，拖曳空白處可以轉視角喵 🐾","🐾");
}
function catBlocked(x,y,allowSitOn){
  var roomId=ui.gameRoom;
  return placedInRoom(roomId).some(function(p){
    var it=gameItem(p.id);
    if(!it||it.cat==="wall"||it.arch==="rug")return false;
    if(allowSitOn&&["bed","sofa","armchair","cushion","petbed","hammock","cattree","bench"].indexOf(it.arch)>=0)return false;
    var csz=effSize(it,p);
    return x>p.x-0.28&&x<p.x+csz.fw+0.28&&y>p.y-0.28&&y<p.y+csz.fd+0.28;
  });
}
function catGoTo(x,y,after){
  if(catState.afterBaseY===undefined)catState.afterBaseY=0;
  catState.baseY=0;
  var n=roomGridSize(ui.gameRoom);
  catState.tx=Math.max(0.5,Math.min(n-0.5,x));
  catState.ty=Math.max(0.5,Math.min(n-0.5,y));
  catState.after=after||null;
  catState.stuckSince=0;
  var dist=Math.hypot(catState.tx-catState.x,catState.ty-catState.y);
  if(dist<0.12){catArrive()}
  else setCatMode("walk");
}
function catArrive(){
  catState.baseY=catState.afterBaseY||0;catState.afterBaseY=0;
  var after=catState.after;catState.after=null;
  if(after)after();
  else{setCatMode("sit");catState.until=performance.now()+2600+Math.random()*2200}
}
function catInteractLine(arch,name){
  var lines={
    bed:["床好軟，睡一下下喵……","💤"],petbed:["這是我的專屬小床喵～","💤"],
    sofa:["沙發借我躺一下喵","💗"],armchair:["這張椅子剛剛好喵","💗"],
    cushion:["抱枕軟軟的，踩踩踩","🐾"],hammock:["搖啊搖，好舒服喵～","♪"],
    cattree:["這裡最高，看得最遠喵！","✨"],plant:["聞聞看，長得很好喵","🌿"],
    tv:["今天播什麼呢喵？","📺"],computer:["我也在幫你記帳喔喵","💻"],
    kitchen:["好香喔，是不是要開飯了？","🍚"],table:["在桌邊等開飯喵","🍽️"],
    bathtub:["泡泡好多，想玩水喵","🫧"],fountain:["喝一口，涼涼的喵","💧"],
    aquarium:["小魚小魚，不要跑喵","🐟"],plush:["這是我的好朋友喵","💗"],
    toybox:["玩具都在這裡喵！","🧶"],fireplace:["暖暖的，最喜歡這裡了","🔥"],
    piano:["我彈給你聽喵～","♪"],guitar:["刷一下弦喵～","♪"],
    shelf:["今天讀哪一本好呢","📖"],books:["書堆也是好座位喵","📖"],
    lamp:["這裡亮亮的，好安心","💡"],rug:["地毯上打滾最棒了喵","🐾"],
    chair:["坐好等你記帳喵","🐾"],bench:["一起坐著發呆吧","💗"]
  };
  return lines[arch]||["在「"+name+"」旁邊待著，好安心喵","🐾"];
}
function pickCatTarget(){
  var roomId=ui.gameRoom;
  var floors=placedInRoom(roomId).filter(function(p){
    var it=gameItem(p.id);return it&&it.cat!=="wall";
  });
  if(floors.length&&Math.random()<0.72){
    var p=floors[Math.floor(Math.random()*floors.length)],it=gameItem(p.id),psz=effSize(it,p);
    var cx=p.x+psz.fw/2,cy=p.y+psz.fd/2;
    var sitOn=["bed","sofa","armchair","cushion","petbed","hammock","cattree","rug","bench"].indexOf(it.arch)>=0;
    var tx=cx,ty=cy;
    if(!sitOn){
      var spots=[[cx,psz.fd+p.y+0.55],[cx,p.y-0.55],[p.x-0.55,cy],[p.x+psz.fw+0.55,cy]];
      var roomN=roomGridSize(roomId);
      spots=spots.filter(function(sp){
        return sp[0]>=0.5&&sp[0]<=roomN-0.5&&sp[1]>=0.5&&sp[1]<=roomN-0.5&&!catBlocked(sp[0],sp[1],false);
      });
      if(!spots.length){catState.until=performance.now()+1800;return}
      var sp=spots[Math.floor(Math.random()*spots.length)];tx=sp[0];ty=sp[1];
    }
    var sitH={bed:0.58,sofa:0.62,armchair:0.62,cushion:0.3,petbed:0.16,
      hammock:0.62,cattree:1.66,rug:0.05,bench:0.6};
    catState.afterBaseY=sitOn?(sitH[it.arch]||0):0;
    catGoTo(tx,ty,function(){
      var line=catInteractLine(it.arch,it.name);
      var mode=(it.arch==="bed"||it.arch==="petbed")?"sleep"
        :(it.arch==="plush"||it.arch==="toybox")?"play"
        :(it.arch==="fountain")?"drink":"sit";
      /* 在床上睡要沿著床的長邊躺下，臉朝房間前方 */
      catState.sleepYaw=mode==="sleep"?(psz.fw>=psz.fd?0:Math.PI/2):null;
      setCatMode(mode);
      catSay(line[0],line[1]);
      maybeCatFurnitureHint(0.07);
      catState.until=performance.now()+(mode==="sleep"?6500:3400+Math.random()*2600);
    });
  }else{
    var floorN=roomGridSize(roomId);
    for(var i=0;i<12;i++){
      var x=0.7+Math.random()*(floorN-1.4),y=0.7+Math.random()*(floorN-1.4);
      if(!catBlocked(x,y,false)){
        catGoTo(x,y,function(){
          var floorMode=Math.random()<0.25?"sleep":"sit";
          /* 地板上睡就朝著躺下當下的鏡頭方向側躺，睡著後不再跟著鏡頭轉 */
          catState.sleepYaw=floorMode==="sleep"&&R3?R3.az+0.12:null;
          setCatMode(floorMode);
          if(floorMode==="sleep")catSay(null,"💤");
          else if(Math.random()<0.4)catSay(null,["🐾","♪","💗"][Math.floor(Math.random()*3)]);
          maybeCatFurnitureHint(0.16);
          catState.until=performance.now()+2800+Math.random()*2600;
        });
        return;
      }
    }
    catState.until=performance.now()+2000;
  }
}
function updateCatDom(){
  var bf=$("#bowlFood"),bw=$("#bowlWater");
  if(bf||bw){
    var bowlOn=catState.bowl&&performance.now()<(catState.bowlUntil||0);
    if(bf)bf.style.display=bowlOn&&catState.bowl==="food"?"":"none";
    if(bw)bw.style.display=bowlOn&&catState.bowl==="water"?"":"none";
  }
  var actor=$("#catActor");if(!actor)return;
  var pos=gridToScreen(catState.x,catState.y);
  actor.setAttribute("transform","translate("+pos[0].toFixed(1)+","+pos[1].toFixed(1)+") scale("+pos[2].toFixed(3)+")");
  var flip=$("#catFlip");
  if(flip)flip.setAttribute("transform","scale("+catState.facing+",1)");
  var bubble=$("#catBubble"),btext=$("#catBubbleText");
  if(bubble&&btext){
    var show=catState.bubble&&performance.now()<catState.bubbleUntil;
    bubble.style.display=show?"":"none";
    if(show&&btext.textContent!==catState.bubble)btext.textContent=catState.bubble;
  }
  /* 依深度把芋圓插回家具之間，走到家具後面會被擋住 */
  var svg=$("#roomSvg");
  if(svg){
    var depth=catState.y+0.55,next=null;
    var items=svg.querySelectorAll(".placed[data-depth]");
    for(var i=0;i<items.length;i++){
      if(parseFloat(items[i].getAttribute("data-depth"))>depth){next=items[i];break}
    }
    if(next&&actor.nextSibling!==next)svg.insertBefore(actor,next);
    else if(!next&&svg.lastChild!==actor)svg.appendChild(actor);
  }
}
function startCatLoop(){
  if(catRaf)cancelAnimationFrame(catRaf);
  catRaf=null;
  if(ui.view!=="game"||ui.gameTab!=="room"||!$("#catActor"))return;
  if(catState.room!==ui.gameRoom){
    catState.room=ui.gameRoom;
    catState.x=5.4;catState.y=6.2;catState.mode="sit";catState.after=null;
    catState.until=performance.now()+1600;
    var art=$("#catArt");if(art)art.innerHTML=catArt("sit");
  }
  updateCatDom();
  if(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  catLastTs=performance.now();
  var tick=function(ts){
    if(ui.view!=="game"||ui.gameTab!=="room"||!$("#catActor")){catRaf=null;return}
    var dt=Math.min(0.05,(ts-catLastTs)/1000);catLastTs=ts;
    if(catState.mode==="walk"){
      var dx=catState.tx-catState.x,dy=catState.ty-catState.y;
      var dist=Math.hypot(dx,dy),step=1.05*dt;
      if(dist<=Math.max(step,0.03)){
        catState.x=catState.tx;catState.y=catState.ty;catArrive();
      }else{
        var nx=catState.x+dx/dist*step,ny=catState.y+dy/dist*step;
        var allowSit=catState.after&&!catBlocked(catState.tx,catState.ty,true);
        if(!catBlocked(nx,ny,allowSit)){catState.x=nx;catState.y=ny}
        else if(!catBlocked(nx,catState.y,allowSit))catState.x=nx;
        else if(!catBlocked(catState.x,ny,allowSit))catState.y=ny;
        var screenDx=dx;
        if(Math.abs(screenDx)>0.08)catState.facing=screenDx>0?1:-1;
        if(Math.hypot(catState.x-catState.lastX,catState.y-catState.lastY)<0.002){
          if(!catState.stuckSince)catState.stuckSince=ts;
          else if(ts-catState.stuckSince>1400){catState.stuckSince=0;catArrive()}
        }else catState.stuckSince=0;
      }
      catState.lastX=catState.x;catState.lastY=catState.y;
    }else if(ts>=catState.until&&!dragState){
      pickCatTarget();
    }
    updateCatDom();
    catRaf=requestAnimationFrame(tick);
  };
  catRaf=requestAnimationFrame(tick);
}
function careReward(kind,label){
  var care=careState(),g=game();
  var first=!care[kind];
  care[kind]=(care[kind]||0)+1;
  if(first)g.hearts+=1;
  commit({render:false});
  renderChrome();
  var btn=document.querySelector('[data-action="game-care"][data-kind="'+kind+'"]');
  if(btn)btn.classList.add("done");
  var pill=$("#heartsPill");
  if(pill)pill.innerHTML=''+icon("heart","ic-heart")+' <span class="num">'+g.hearts+"</span>";
  if(first)toast(label+"，好感 +1 💗");
}
function careCat(kind){
  ui.gameSpeech=null;
  if(kind==="feed"){
    catState.bowl="food";catState.bowlUntil=performance.now()+14000;
    var foodBowl=bowlPos("food");
    catGoTo(foodBowl[0]-0.42,foodBowl[1]-0.42,function(){
      catState.bowlUntil=performance.now()+4600;
      catState.facing=1;setCatMode("eat");
      catSay("開飯了！謝謝你餵我，好吃好吃喵 🍚","🍚");
      catState.until=performance.now()+4200;
      careReward("feed","餵芋圓吃飯");
      spawnHearts();
    });
    catSay("飯飯來了嗎？我來了喵～",null);
  }else if(kind==="water"){
    catState.bowl="water";catState.bowlUntil=performance.now()+14000;
    var waterBowl=bowlPos("water");
    catGoTo(waterBowl[0]-0.42,waterBowl[1]-0.42,function(){
      catState.bowlUntil=performance.now()+4200;
      catState.facing=-1;setCatMode("drink");
      catSay("咕嚕咕嚕，喝水好舒服喵 💧","💧");
      catState.until=performance.now()+3800;
      careReward("water","給芋圓喝水");
      spawnHearts();
    });
    catSay("口渴了，我去喝水喵～",null);
  }else if(kind==="play"){
    var toy=placedInRoom(ui.gameRoom).filter(function(p){
      var it=gameItem(p.id);return it&&(it.arch==="toybox"||it.arch==="plush"||it.arch==="rug");
    })[0];
    var tx=4,ty=5.6;
    if(toy){var tit=gameItem(toy.id),tsz=effSize(tit,toy);tx=toy.x+tsz.fw/2;ty=Math.min(roomGridSize(ui.gameRoom)-0.6,toy.y+tsz.fd+0.5)}
    catGoTo(tx,ty,function(){
      setCatMode("play");
      catSay("毛線球！看我的喵 🧶","🧶");
      catState.until=performance.now()+4600;
      careReward("play","陪芋圓玩耍");
      spawnHearts();
    });
    catSay("要玩嗎？我要玩喵！",null);
  }
}

/* ---- 擺放邏輯 ---- */
/* 家具 90 度旋轉：entry.rot=0..3（舊存檔的 flip 自動換算），
   奇數次旋轉時佔地長寬互換 */
function entryRot(entry,item){
  if(entry&&entry.rot!=null)return ((entry.rot%4)+4)%4;
  if(entry&&entry.flip)return item&&item.arch==="rug"?1:2;
  return 0;
}
function effSize(item,entry){
  return entryRot(entry,item)%2?{fw:item.fd,fd:item.fw}:{fw:item.fw,fd:item.fd};
}
function overlaps(a,b){
  return a.x<b.x+b.fw&&b.x<a.x+a.fw&&a.y<b.y+b.fd&&b.y<a.y+a.fd;
}
function canPlaceAt(roomId,item,x,y,ignoreUid,size){
  var sz=size||item,n=roomGridSize(roomId);
  if(x<0||y<0||x+sz.fw>n||y+sz.fd>n)return false;
  if(item.arch==="rug")return true;
  var rect={x:x,y:y,fw:sz.fw,fd:sz.fd};
  return !placedInRoom(roomId).some(function(p){
    if(p.uid===ignoreUid)return false;
    var it=gameItem(p.id);
    if(!it||it.cat==="wall"||it.arch==="rug")return false;
    var psz=effSize(it,p);
    return overlaps(rect,{x:p.x,y:p.y,fw:psz.fw,fd:psz.fd});
  });
}
function findSpot(roomId,item){
  if(item.cat==="wall"){
    for(var side=0;side<2;side++)for(var slot=0;slot<4;slot++){
      var taken=placedInRoom(roomId).some(function(p){
        var it=gameItem(p.id);
        return it&&it.cat==="wall"&&(p.wall||0)===side&&(p.slot||0)===slot;
      });
      if(!taken)return {wall:side,slot:slot};
    }
    return null;
  }
  var best=null,bestScore=1e9,n=roomGridSize(roomId);
  for(var y=0;y+item.fd<=n;y++)for(var x=0;x+item.fw<=n;x++){
    if(canPlaceAt(roomId,item,x,y,null)){
      var score=(x+y)*10+Math.abs(x-y);
      if(score<bestScore){bestScore=score;best={x:x,y:y}}
    }
  }
  return best;
}
function placeItem(roomId,item){
  var g=game(),room=roomDef(roomId);
  if(placedInRoom(roomId).length>=roomCap(roomId)){
    toast(roomId==="main"&&mainRoomLv()<ROOM_EXPAND_COSTS.length
      ?"主房間塞滿囉！到商店的木工店擴大房間，就能再多擺家具"
      :"房間快被你塞滿囉！先收回一件家具，或到木工店看看擴建");
    return false;
  }
  var spot=findSpot(roomId,item);
  if(!spot){
    toast(item.cat==="wall"?"牆面已經掛滿囉，先收回一件吧":"地板沒有空位了，先收回一件家具吧");
    return false;
  }
  var entry={uid:uid("fp"),id:item.id,flip:false,rot:0};
  if(item.cat==="wall"){entry.wall=spot.wall;entry.slot=spot.slot}
  else{entry.x=spot.x;entry.y=spot.y}
  g.placed[roomId].push(entry);
  g.lastPlaceDate=todayStr();
  ui.gameSel=entry.uid;ui.gameEdit=true;
  snapshotMove(entry.uid,true); /* 剛擺的家具按取消＝收回背包 */
  return true;
}
function findPlaced(uidWanted){
  var g=game(),found=null;
  GAME_ROOMS.forEach(function(r){
    (g.placed[r.id]||[]).forEach(function(p){
      if(p.uid===uidWanted)found={room:r.id,entry:p};
    });
  });
  return found;
}

/* ---- 小屋畫面 ---- */
function gameSpeech(){
  if(ui.gameSpeech)return ui.gameSpeech;
  var g=game(),wish=wishInfo(),th=GAME_THEMES[wish.theme];
  var claimable=claimableCount();
  if(wish.done)return "願望達成了喵！快去下方「任務」領獎勵 🐾";
  if(claimable>0)return "有 "+claimable+" 份獎勵可以領，記得去下方「任務」看看喵～";
  var lines=[
    "喵～這個月我想要「"+th.name+"」風格，幫我擺滿 8 件好不好？",
    "記一筆支出就有金幣和裝潢券，誠實的你最棒了！",
    "存到的錢越多，就能擴大主房間，還能增建閣樓和庭院喔。",
    "商店裡的扭蛋機 5 張裝潢券抽一次，聽說還能抽到夢幻小屋的隱藏家具喵 ✨",
    "我會自己在房間走來走去，餵我吃飯、喝水我會很開心喵 🐾"
  ];
  var d=new Date();
  return lines[(d.getDate()+uniqueOwned())%lines.length];
}
function viewGame(){
  var g=game();gameDayReset(g);
  if(!roomUnlocked(ui.gameRoom))ui.gameRoom="main";
  if(ui.gameTab==="tasks")ui.gameTab="room";
  var tabs=[["room","sofa","房間"],["shop","bag","商店"],["catalog","book","圖鑑"]];
  var head=ui.gameTab==="room"?"":'<div class="game-head"><h1>'+icon("home")+' 我的微縮世界</h1>'+
    '<span class="curpill" aria-label="金幣">'+icon("coin","ic-coin")+' <span class="num">'+g.coins.toLocaleString("zh-TW")+"</span></span>"+
    '<span class="curpill" aria-label="裝潢券">'+icon("ticket","ic-ticket")+' <span class="num">'+g.tickets+"</span></span>"+
    (g.hearts?'<span class="curpill" id="heartsPill" aria-label="芋圓好感">'+icon("heart","ic-heart")+' <span class="num">'+g.hearts+"</span></span>":"")+
    "</div>";
  head+='<div class="game-tabs" role="tablist" aria-label="小屋分頁" style="grid-template-columns:repeat(3,1fr)">'+
    tabs.map(function(t){
      return '<button role="tab" aria-selected="'+(ui.gameTab===t[0])+'" class="'+(ui.gameTab===t[0]?"on":"")+
        '" data-action="game-tab" data-tab="'+t[0]+'">'+icon(t[1])+t[2]+"</button>";
    }).join("")+"</div>";
  var body=ui.gameTab==="shop"?gameShopTab()
    :ui.gameTab==="catalog"?gameCatalogTab()
    :gameRoomTab();
  /* 房間一頁式：標題列併進 room-page，手機不捲動 */
  if(ui.gameTab==="room")return '<div class="room-page">'+head+body+"</div>";
  return head+body;
}
/* ---- 家具圓形選單（長按家具出現）：上下左右移動、90 度旋轉、取消、收回、完成 ---- */
function radialMenuHtml(it){
  var pos=ui.radialPos||{x:50,y:46};
  var wall=it.cat==="wall";
  return '<div class="radial-menu" id="radialMenu" role="menu" aria-label="'+esc(it.name)+' 圓形選單" '+
    'style="left:'+pos.x+'%;top:'+pos.y+'%">'+
    '<button class="rbtn r-done" data-action="game-deselect" aria-label="完成編輯">'+icon("check")+'<small>完成</small></button>'+
    '<button class="rbtn r-up" data-action="game-nudge" data-dx="0" data-dy="-1" aria-label="'+(wall?"移到後牆":"往後移")+'">'+icon("arrowUp")+'</button>'+
    '<button class="rbtn r-rotate" data-action="game-rotate" aria-label="'+(wall?"旋轉 90 度，換到另一面牆":"旋轉 90 度")+'">'+icon("rotateCw")+'<small>90°</small></button>'+
    '<button class="rbtn r-left" data-action="game-nudge" data-dx="-1" data-dy="0" aria-label="往左移">'+icon("arrowLeft")+'</button>'+
    '<button class="rbtn r-right" data-action="game-nudge" data-dx="1" data-dy="0" aria-label="往右移">'+icon("arrowRight")+'</button>'+
    '<button class="rbtn r-down" data-action="game-nudge" data-dx="0" data-dy="1" aria-label="'+(wall?"移到左牆":"往前移")+'">'+icon("arrowDown")+'</button>'+
    '<button class="rbtn r-cancel" data-action="game-cancel-move" aria-label="取消移動，回到原來的位置">'+icon("undo")+'<small>取消</small></button>'+
    '<button class="rbtn r-unplace" data-action="game-unplace" aria-label="收回背包">'+icon("basket")+'<small>收回</small></button>'+
    "</div>";
}
function editBarHtml(){
  return '<div class="editbar">'+
    '<button class="btn sm ghost" data-action="game-cancel-move">'+icon("undo")+' 取消</button>'+
    '<button class="btn sm" data-action="game-deselect">'+icon("check")+' 完成</button></div>';
}
var lastLongPressHintAt=0;
function longPressHint(){
  var now=Date.now();
  if(now-lastLongPressHintAt<4000)return;
  lastLongPressHintAt=now;
  toast("長按家具就能移動它 🐾");
}
function showLongPressRing(clientX,clientY){
  hideLongPressRing();
  var stage=$("#roomWrap");if(!stage)return;
  var r=stage.getBoundingClientRect();
  var el=document.createElement("div");
  el.className="longpress-ring";el.id="longPressRing";el.setAttribute("aria-hidden","true");
  el.style.left=(clientX-r.left)+"px";el.style.top=(clientY-r.top)+"px";
  stage.appendChild(el);
}
function hideLongPressRing(){
  var el=$("#longPressRing");if(el)el.remove();
}
/* 進入編輯前先拍照：把家具目前的位置／角度／牆面整包深複製存起來，
   按「取消」時寫回去。一定要用 JSON 深複製，直接 =found.entry 只是
   指向同一件家具，移動時快照會跟著變，取消就沒有效果。
   isNew＝剛從背包擺出來的家具，取消＝收回背包（沒有「原位置」）。 */
function snapshotMove(uidWanted,isNew){
  var found=findPlaced(uidWanted);
  ui.moveSnapshot=found?{uid:uidWanted,room:found.room,isNew:!!isNew,
    entry:isNew?null:JSON.parse(JSON.stringify(found.entry))}:null;
}
/* 長按成立：不整頁重繪（手指還按著，要能直接拖曳），只換上圓形選單與下方完成列 */
function enterFurnitureEdit(uidWanted){
  var found=findPlaced(uidWanted);if(!found)return false;
  var prevUid=ui.gameEdit?ui.gameSel:null;
  /* 已經在編輯同一件時不要重拍，否則快照會被移動後的位置覆蓋，取消只退回這裡 */
  if(!(prevUid===uidWanted&&ui.moveSnapshot&&ui.moveSnapshot.uid===uidWanted))
    snapshotMove(uidWanted,false);
  ui.gameSel=uidWanted;ui.gameEdit=true;
  var it=gameItem(found.entry.id),stage=$("#roomWrap");
  if(stage&&it){
    var old=$("#radialMenu");if(old)old.remove();
    stage.insertAdjacentHTML("beforeend",radialMenuHtml(it));
    var dock=$(".room-dock")||$(".editbar");
    if(dock)dock.outerHTML=editBarHtml();
  }
  if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}
  if(prevUid&&prevUid!==uidWanted){
    var prev=findPlaced(prevUid);
    if(prev)refreshPlacedVisual(prev.entry); /* 前一件放回地面 */
  }
  if(typeof updateSelRing==="function")updateSelRing();
  if(typeof refreshPlacedVisual==="function")refreshPlacedVisual(found.entry);
  positionRadialMenu();
  return true;
}
function exitFurnitureEdit(){
  ui.gameSel=null;ui.gameEdit=false;ui.moveSnapshot=null;hideLongPressRing();render();
}
/* 取消移動：把進入編輯時的快照整包換回去（位置／角度／牆面一起還原），
   存檔並讓 3D 物件回到原位。剛擺的家具沒有原位置，取消＝收回背包。 */
function cancelFurnitureEdit(){
  var snap=ui.moveSnapshot,found=ui.gameSel?findPlaced(ui.gameSel):null;
  ui.moveSnapshot=null;
  if(!found||!snap||snap.uid!==ui.gameSel){exitFurnitureEdit();return}
  if(snap.isNew){
    game().placed[found.room]=game().placed[found.room].filter(function(p){
      return p.uid!==found.entry.uid;
    });
    ui.gameSel=null;ui.gameEdit=false;hideLongPressRing();commit();
    toast("已取消擺放，家具收回背包");
    return;
  }
  var arr=game().placed[found.room],idx=arr.indexOf(found.entry);
  var restored=JSON.parse(JSON.stringify(snap.entry));
  if(idx>=0)arr[idx]=restored;else arr.push(restored);
  ui.gameSel=null;ui.gameEdit=false;hideLongPressRing();
  /* 先把 3D 物件搬回原位（此時已離開編輯，浮起效果一併放下），再存檔重畫 */
  if(typeof refreshPlacedVisual==="function")refreshPlacedVisual(restored);
  commit();
  toast("已回到移動前的位置 ↩");
}
/* 圓形選單跟著家具在畫面上的位置走（3D 投影 / 2D 換算），並夾在舞台內 */
function positionRadialMenu(){
  var menu=$("#radialMenu"),stage=$("#roomWrap");
  if(!menu||!stage||!ui.gameEdit||!ui.gameSel)return;
  var found=findPlaced(ui.gameSel);if(!found)return;
  var it=gameItem(found.entry.id);if(!it)return;
  var sw=stage.clientWidth,sh=stage.clientHeight;
  if(!sw||!sh)return;
  var x=null,y=null;
  if(typeof R3!=="undefined"&&R3&&R3.camera&&window.THREE){
    var wp;
    if(it.cat==="wall"){
      var ws=wallSlotWorld(found.entry.wall||0,found.entry.slot||0);
      wp=new THREE.Vector3(ws.x,it.arch==="chandelier"?2.45:ws.y,ws.z);
    }else{
      var sz=effSize(it,found.entry),w=gridToWorld(found.entry.x+sz.fw/2,found.entry.y+sz.fd/2);
      wp=new THREE.Vector3(w.x,it.arch==="rug"?0.3:0.85,w.z);
    }
    var v=wp.project(R3.camera);
    x=(v.x*0.5+0.5)*sw;y=(-v.y*0.5+0.5)*sh;
  }else if(typeof ROOM_LAYOUT!=="undefined"&&ROOM_LAYOUT){
    var L=ROOM_LAYOUT,fit=roomSvgFit(sw,sh,L),scale=fit.scale;
    var ox=fit.ox,oy=fit.oy,pt;
    if(it.cat==="wall")pt=wallSlotPos(found.entry.wall||0,found.entry.slot||0);
    else{
      var sz2=effSize(it,found.entry);
      var a=gridToScreen(found.entry.x+sz2.fw/2,found.entry.y+sz2.fd-0.10);
      pt=[a[0],a[1]-64*a[2]];
    }
    x=ox+pt[0]*scale;y=oy+pt[1]*scale;
  }
  if(x==null)return;
  x=Math.max(84,Math.min(sw-84,x));
  y=Math.max(86,Math.min(sh-86,y));
  if(menu.__rx!=null&&Math.abs(menu.__rx-x)<0.6&&Math.abs(menu.__ry-y)<0.6)return;
  menu.__rx=x;menu.__ry=y;
  menu.style.left=x+"px";menu.style.top=y+"px";
  ui.radialPos={x:Math.round(x/sw*1000)/10,y:Math.round(y/sh*1000)/10};
}
function gameRoomTab(){
  var g=game(),roomId=ui.gameRoom,room=roomDef(roomId),care=careState();
  var sel=ui.gameSel?findPlaced(ui.gameSel):null;
  var trayCount=buildCatalog().filter(function(it){
    return !it.surface&&it.cat!=="door"&&ownedCount(it.id)-totalPlacedOf(it.id)>0;
  }).length;
  var editing=!!(sel&&ui.gameEdit&&sel.room===roomId&&gameItem(sel.entry.id));
  var bottom="";
  if(editing){
    bottom=editBarHtml();
  }else{
    bottom='<div class="room-dock" aria-label="照顧芋圓與房間工具">'+
      '<button class="dockbtn c-feed'+(care.feed?" done":"")+'" data-action="game-care" data-kind="feed"><span class="ci">'+icon("bowl")+'</span>餵飯</button>'+
      '<button class="dockbtn c-water'+(care.water?" done":"")+'" data-action="game-care" data-kind="water"><span class="ci">'+icon("droplet")+'</span>喝水</button>'+
      '<button class="dockbtn c-pet" data-action="game-pet"><span class="ci">'+icon("heart")+'</span>摸摸</button>'+
      '<button class="dockbtn c-play'+(care.play?" done":"")+'" data-action="game-care" data-kind="play"><span class="ci">'+icon("yarn")+'</span>玩耍</button>'+
      '<button class="dockbtn c-tray sep" data-action="game-tray"><span class="ci">'+icon("basket")+'</span>家具'+
        (trayCount?'<span class="cntbadge">'+trayCount+"</span>":"")+"</button>"+
      (roomId!=="garden"
        ?'<button class="dockbtn c-wall" data-action="game-surface" data-kind="wall"><span class="ci">'+icon("frame")+'</span>牆紙</button>'
        :'<button class="dockbtn c-wall" data-action="game-tab" data-tab="shop"><span class="ci">'+icon("bag")+'</span>商店</button>')+
      '<button class="dockbtn c-floor" data-action="game-surface" data-kind="floor"><span class="ci">'+icon("layers")+'</span>'+
        (roomId==="garden"?"地面":"地板")+"</button></div>";
  }
  var dl=daylightInfo();
  return '<section class="room-stage" id="roomWrap" aria-label="'+esc(room.name)+'">'+
    '<div id="room3d"><div class="room-loading">'+icon("paw")+' 芋圓的房間載入中…</div></div><div id="catBubble3d" class="cat-bubble3d" aria-hidden="true"></div>'+
    '<div class="room-hud" aria-label="所在位置與貨幣">'+
      '<div class="hud-pill hud-location cycle-switch" role="group" aria-label="所在位置，目前在'+esc(room.name)+'">'+
        '<button class="cycle-arrow" data-action="game-room-cycle" data-dir="-1" aria-label="切換到上一個地點">'+icon("chevronLeft")+'</button>'+
        '<button class="cycle-main" data-action="game-location" aria-label="目前在'+esc(room.name)+'，點按選擇地點">'+
          icon(room.icon)+'<span>'+esc(room.short||room.name)+'</span></button>'+
        '<button class="cycle-arrow" data-action="game-room-cycle" data-dir="1" aria-label="切換到下一個地點">'+icon("chevronRight")+'</button></div>'+
      '<span class="hud-pill" aria-label="金幣">'+icon("coin","ic-coin")+' <span class="num">'+g.coins.toLocaleString("zh-TW")+"</span></span>"+
      '<span class="hud-pill" aria-label="裝潢券">'+icon("ticket","ic-ticket")+' <span class="num">'+g.tickets+"</span></span>"+
      '<span class="hud-pill" id="heartsPill" aria-label="芋圓好感">'+icon("heart","ic-heart")+' <span class="num">'+g.hearts+"</span></span>"+
      '<span class="hud-pill hud-daylight" id="daylightPill" data-phase="'+dl.phase+'" aria-label="現實時間 '+dl.label+" "+dl.time+'">'+
        icon(dl.icon)+' <span class="daylight-label">'+dl.label+'</span> <span class="num">'+dl.time+"</span></span>"+
    "</div>"+
    '<div class="room-dialogue"><span class="dlg-name">芋圓</span>'+
      '<p id="roomSpeechText">'+esc(gameSpeech())+"</p></div>"+
    '<div class="cam-btns" aria-label="3D 視角">'+
      '<button data-action="game-cam" data-dir="-1" aria-label="視角往左轉">'+icon("rotateCcw")+'</button>'+
      '<button data-action="game-cam-reset" aria-label="視角回到正面">'+icon("home")+'</button>'+
      '<button data-action="game-cam" data-dir="1" aria-label="視角往右轉">'+icon("rotateCw")+'</button>'+
      '<button data-action="toggle-fullscreen" data-fs-btn aria-label="全螢幕切換">'+icon("expand")+'</button></div>'+
    (editing?radialMenuHtml(gameItem(sel.entry.id)):"")+
    "</section>"+bottom;
}

function openTrayModal(){
  var roomId=ui.gameRoom,room=roomDef(roomId);
  var trayItems=buildCatalog().filter(function(it){
    return !it.surface&&it.cat!=="door"&&ownedCount(it.id)-totalPlacedOf(it.id)>0;
  });
  openModal("<h2>"+icon("basket")+" 我的家具"+
    hintBtn("點一下就擺進"+room.name+"（已擺 "+placedInRoom(roomId).length+" / "+roomCap(roomId)+
      " 件），擺好會出現圓形選單調整位置。牆紙與地板在房間下方按鈕更換。","我的家具")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    (trayItems.length
      ?'<div class="tray">'+trayItems.map(function(it){
          var avail=ownedCount(it.id)-totalPlacedOf(it.id);
          return '<button class="tray-item" data-action="game-place" data-id="'+it.id+'" aria-label="擺放 '+esc(it.name)+'">'+
            '<svg viewBox="-52 -108 104 118" aria-hidden="true">'+itemArt(it,0.92)+"</svg>"+
            "<span>"+esc(it.name)+'</span><span class="cnt">可擺 ×'+avail+"</span></button>";
        }).join("")+"</div>"
      :'<div class="empty" style="padding:18px"><span class="big">'+icon("sofa")+'</span>背包裡沒有可擺的家具了<br>'+
        '<button class="btn coral sm" style="margin-top:10px" data-action="game-tab" data-tab="shop">去商店逛逛</button></div>'));
}
function openLocationModal(){
  var rows=GAME_ROOMS.map(function(r){
    var un=roomUnlocked(r.id),on=ui.gameRoom===r.id;
    return '<button class="loc-row'+(on?" on":"")+'" data-action="game-room" data-room="'+r.id+'"'+
      ' aria-label="'+(un?"切換到":"尚未增建，前往木工店購買")+esc(r.name)+'">'+
      '<span class="lic" aria-hidden="true">'+icon(r.icon)+"</span>"+
      '<span class="grow"><b>'+esc(r.name)+"</b>"+
      '<span class="small muted" style="display:block">'+
      (un?"可擺 "+roomCap(r.id)+" 件家具"+(r.id==="main"?"・"+roomGridSize("main")+"×"+roomGridSize("main")+" 格":"")+(on?"・目前在這裡":"")
         :"尚未增建・到木工店用金幣購買")+"</span></span>"+
      "<span>"+(on?icon("check","ic-ok"):un?icon("chevronRight"):icon("lock"))+"</span></button>";
  }).join("");
  openModal("<h2>"+icon("pin")+" 切換地點"+
    hintBtn("增建新地點請到「商店 → 木工店」用金幣購買。","切換地點")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+rows);
}
function shopExpansionSection(){
  var g=game();
  var locked=GAME_ROOMS.filter(function(r){return !roomUnlocked(r.id)});
  /* 擴大主房間：分級擴地板格數，舊家具不跑位；閣樓／庭院維持原大小 */
  var lv=mainRoomLv(),maxLv=ROOM_EXPAND_COSTS.length,curN=roomGridSize("main");
  var expandCard;
  if(lv>=maxLv){
    expandCard='<div style="padding:10px 0;border-top:1px dashed var(--line)">'+
      '<div class="row"><b class="grow" style="font-size:1.02rem">'+icon("hammer")+" "+icon("expand")+
      ' 擴大主房間（小屋）</b><span class="small muted">Lv.'+lv+" / "+maxLv+"</span></div>"+
      '<p class="small" style="margin:8px 2px;font-weight:700">已擴到最大 '+curN+"×"+curN+
      " 格，可擺 "+roomCap("main")+" 件家具，芋圓住得超開心 🐾</p></div>";
  }else{
    var cost=ROOM_EXPAND_COSTS[lv],pct=Math.min(100,g.coins/cost*100);
    expandCard='<div style="padding:10px 0;border-top:1px dashed var(--line)">'+
      '<div class="row"><b class="grow" style="font-size:1.02rem">'+icon("hammer")+" "+icon("expand")+
      ' 擴大主房間（小屋）</b><span class="small muted">Lv.'+lv+" / "+maxLv+"</span></div>"+
      '<p class="small muted" style="margin:4px 2px 0">地板 '+curN+"×"+curN+" 格 → "+(curN+1)+"×"+(curN+1)+
      " 格，可擺家具 "+roomCap("main")+" → "+(roomCap("main")+ROOM_EXPAND_CAP_BONUS)+
      " 件。新空間長在右邊和前方，舊家具位置不變；閣樓與庭院維持原大小。</p>"+
      '<div class="pawbar" role="progressbar" aria-valuenow="'+Math.round(pct)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
      '<p class="small" style="margin:8px 2px;font-weight:700">金幣 '+g.coins.toLocaleString("zh-TW")+
      " / "+cost.toLocaleString("zh-TW")+
      (g.coins>=cost?"，金幣夠了，可以擴建！":"，再賺 "+(cost-g.coins).toLocaleString("zh-TW")+" "+icon("coin","ic-coin")+" 就能擴建")+"</p>"+
      '<button class="btn coral" data-action="game-expand-main"'+
      (g.coins>=cost?"":" disabled")+">"+icon("coin","ic-coin")+" "+cost.toLocaleString("zh-TW")+
      " 擴大到 "+(curN+1)+"×"+(curN+1)+"</button></div>";
  }
  var cards=locked.map(function(next){
    var pct=Math.min(100,g.coins/next.coinCost*100);
    return '<div style="padding:10px 0;border-top:1px dashed var(--line)">'+
      '<div class="row"><b class="grow" style="font-size:1.02rem">'+icon("hammer")+" "+icon(next.icon)+" "+esc(next.name)+"</b>"+
      '<span class="small muted">可擺 '+next.cap+" 件家具</span></div>"+
      '<div class="pawbar" role="progressbar" aria-valuenow="'+Math.round(pct)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
      '<p class="small" style="margin:8px 2px;font-weight:700">金幣 '+g.coins.toLocaleString("zh-TW")+
      " / "+next.coinCost.toLocaleString("zh-TW")+
      (g.coins>=next.coinCost?"，金幣夠了，可以增建！":"，再賺 "+(next.coinCost-g.coins).toLocaleString("zh-TW")+" "+icon("coin","ic-coin")+" 就能增建")+"</p>"+
      '<button class="btn coral" data-action="game-unlock" data-room="'+next.id+'" data-pay="coins"'+
      (g.coins>=next.coinCost?"":" disabled")+">"+icon("coin","ic-coin")+" "+next.coinCost.toLocaleString("zh-TW")+" 購買增建</button></div>";
  }).join("");
  var doneNote=!locked.length&&lv>=maxLv
    ?'<p class="small muted" style="margin:4px 0 0">主房間、二樓閣樓、戶外庭院全部增建完成，芋圓住得超開心 🐾</p>'
    :'<p class="small muted" style="margin:4px 0 0">房間快被你塞滿囉！用記帳、任務賺來的金幣增建新空間，或把主房間擴大。</p>';
  return '<section class="card expand-card" aria-label="增建與擴建"><h2>'+icon("home")+' 增建與擴建</h2>'+
    doneNote+expandCard+cards+"</section>";
}
function itemCardHtml(it){
  var owned=ownedCount(it.id);
  var locked=it.rarity===3&&themeUnique(it.theme)<10&&!owned;
  var bg="linear-gradient(160deg,"+shade(it.colors[1],14)+","+shade(it.colors[0],34)+")";
  return '<button class="item-card" data-action="game-item" data-id="'+it.id+'" aria-label="'+esc(it.name)+'">'+
    '<span class="thumb" style="background:'+bg+'">'+
    '<svg viewBox="-52 -108 104 118" aria-hidden="true">'+itemArt(it,0.95)+"</svg>"+
    (owned?'<span class="ownbadge">已擁有 ×'+owned+"</span>":"")+
    (it.hidden?'<span class="hiddenbadge">'+icon("sparkles")+' 隱藏</span>'
      :locked?'<span class="lockbadge">'+icon("lock")+' 收集 10 件解鎖</span>':"")+"</span>"+
    '<span class="iname">'+esc(it.name)+"</span>"+
    '<span class="imeta">'+esc(GAME_THEMES[it.theme].name)+" "+starsHtml(it.rarity)+"</span>"+
    (it.hidden?'<span class="iprice">'+icon("gacha")+' 扭蛋限定</span>'
      :'<span class="iprice num">'+icon("coin","ic-coin")+' '+it.price.toLocaleString("zh-TW")+"</span>")+"</button>";
}
var SHOP_CATS=[["all","全部"],["big","大件家具"],["med","中件"],["small","小擺飾"],["wall","牆面"],["door","門掛飾"],["surface","牆紙地板"]];
function shopCatLabel(cat){
  var found=SHOP_CATS.filter(function(c){return c[0]===cat})[0];
  return found?found[1]:"全部";
}
function shopThemeLabel(){
  return ui.gameTheme>=0?GAME_THEMES[ui.gameTheme].name:"全部主題";
}
function cycleSwitchHtml(kind,iconName,label,value){
  return '<div class="cycle-switch shop-switch" role="group" aria-label="'+label+'篩選，目前'+esc(value)+'">'+
    '<button class="cycle-arrow" data-action="game-shop-cycle" data-kind="'+kind+'" data-dir="-1" aria-label="上一個'+label+'">'+icon("chevronLeft")+'</button>'+
    '<button class="cycle-main" data-action="game-shop-picker" data-kind="'+kind+'" aria-label="'+label+'：'+esc(value)+'，點按選擇">'+
      icon(iconName)+'<span class="switch-label">'+label+'</span><b>'+esc(value)+'</b></button>'+
    '<button class="cycle-arrow" data-action="game-shop-cycle" data-kind="'+kind+'" data-dir="1" aria-label="下一個'+label+'">'+icon("chevronRight")+'</button></div>';
}
function openShopFilterModal(kind){
  var isTheme=kind!=="cat",rows;
  if(isTheme){
    var opts=[{value:-1,name:"全部主題",desc:"不限制主題，會和分類一起篩選"}].concat(
      GAME_THEMES.slice(0,HIDDEN_THEME).map(function(th,ti){
        return {value:ti,name:th.name,desc:th.desc+"　已收集 "+themeUnique(ti)+" / 100 件"};
      }));
    rows=opts.map(function(o){
      var on=ui.gameTheme===o.value;
      return '<button class="loc-row'+(on?" on":"")+'" data-action="game-shop-theme" data-theme="'+o.value+'" aria-label="選擇主題 '+esc(o.name)+'">'+
        '<span class="lic" aria-hidden="true">'+icon("palette")+'</span>'+
        '<span class="grow"><b>'+esc(o.name)+'</b><span class="small muted" style="display:block">'+esc(o.desc)+'</span></span>'+
        '<span>'+(on?icon("check","ic-ok"):icon("chevronRight"))+'</span></button>';
    }).join("");
  }else{
    rows=SHOP_CATS.map(function(c){
      var on=ui.gameCat===c[0];
      var count=buildCatalog().filter(function(it){
        return !it.hidden&&(c[0]==="all"||it.cat===c[0]);
      }).length;
      return '<button class="loc-row'+(on?" on":"")+'" data-action="game-shop-cat" data-cat="'+c[0]+'" aria-label="選擇分類 '+esc(c[1])+'">'+
        '<span class="lic" aria-hidden="true">'+icon("chair")+'</span>'+
        '<span class="grow"><b>'+esc(c[1])+'</b><span class="small muted" style="display:block">共 '+count+' 件，會和主題一起篩選</span></span>'+
        '<span>'+(on?icon("check","ic-ok"):icon("chevronRight"))+'</span></button>';
    }).join("");
  }
  openModal("<h2>"+icon(isTheme?"palette":"chair")+" 選擇"+(isTheme?"主題":"家具分類")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+"</button></h2>"+rows+
    '<p class="small muted">主題與分類會同時套用，搜尋也會在這兩個條件裡找。</p>');
}
function shopFilteredItems(){
  var q=ui.gameSearch.trim();
  return buildCatalog().filter(function(it){
    if(it.hidden)return false; /* 隱藏家具不在商店販售 */
    if(ui.gameTheme>=0&&it.theme!==ui.gameTheme)return false;
    if(ui.gameCat!=="all"&&it.cat!==ui.gameCat)return false;
    if(q&&it.name.indexOf(q)<0&&GAME_THEMES[it.theme].name.indexOf(q)<0&&
       GAME_THEMES[it.theme].short.indexOf(q)<0&&shopCatLabel(it.cat).indexOf(q)<0)return false;
    return true;
  });
}
function shopResultsHtml(list){
  var shown=list.slice(0,ui.gameShopLimit);
  return (shown.length
      ?'<div class="shop-grid">'+shown.map(itemCardHtml).join("")+"</div>"
      :'<section class="card"><div class="empty"><span class="big">'+icon("search")+'</span>找不到符合的家具</div></section>')+
    (list.length>shown.length
      ?'<div style="text-align:center;margin-top:16px"><button class="btn ghost" data-action="game-shop-more">載入更多（還有 '+
        (list.length-shown.length)+" 件）</button></div>":"");
}
function refreshShopResults(){
  var host=$("#shopResults");
  if(!host)return;
  var list=shopFilteredItems();
  host.innerHTML=shopResultsHtml(list);
  var count=$("#shopCount");
  if(count)count.textContent="共 "+list.length+" 件";
}
/* 商店入口：三大膠囊按鈕，各進自己的頁面（木工店擴建／扭蛋機／家具商店），
   子頁左上「‹ 商店」回入口。ui.gameShopPage 記目前在哪一頁，
   買完家具重繪會停在家具商店原位置。 */
function shopMenuHtml(){
  var g=game();
  var locked=GAME_ROOMS.filter(function(r){return !roomUnlocked(r.id)});
  var expandLeft=mainRoomLv()<ROOM_EXPAND_COSTS.length;
  var carpDesc=(locked.length||expandLeft)
    ?"用金幣"+(expandLeft?"擴大主房間（目前 "+roomGridSize("main")+"×"+roomGridSize("main")+" 格）":"")+
      (locked.length?(expandLeft?"、":"")+"增建"+locked.map(function(r){return r.name}).join("、"):"")
    :"主房間、閣樓、庭院全部增建完成";
  return '<div class="shop-menu" role="navigation" aria-label="商店入口">'+
    '<button class="shop-bigbtn carpenter" data-action="game-shop-page" data-page="carpenter">'+
      '<span class="sb-ic" aria-hidden="true">'+icon("hammer")+'</span>'+
      '<span class="sb-text"><b>木工店</b><span>'+esc(carpDesc)+"</span></span>"+
      '<span class="sb-arrow" aria-hidden="true">'+icon("chevronRight")+'</span></button>'+
    '<button class="shop-bigbtn gacha-btn" data-action="game-shop-page" data-page="gacha">'+
      '<span class="sb-ic" aria-hidden="true">'+icon("gacha")+'</span>'+
      '<span class="sb-text"><b>扭蛋機</b><span>5 張裝潢券抽 1 件家具，還有夢幻小屋隱藏系列（目前 '+icon("ticket","ic-ticket")+'×'+g.tickets+"）</span></span>"+
      '<span class="sb-arrow" aria-hidden="true">'+icon("chevronRight")+'</span></button>'+
    '<button class="shop-bigbtn furniture" data-action="game-shop-page" data-page="furniture">'+
      '<span class="sb-ic" aria-hidden="true">'+icon("sofa")+'</span>'+
      '<span class="sb-text"><b>家具商店</b><span>用金幣買家具、牆紙地板與門掛飾，佈置芋圓的家</span></span>'+
      '<span class="sb-arrow" aria-hidden="true">'+icon("chevronRight")+'</span></button>'+
    "</div>";
}
function shopSubHead(iconName,title){
  return '<div class="shop-subhead">'+
    '<button class="btn ghost sm" data-action="game-shop-page" data-page="menu" aria-label="回到商店入口">'+icon("chevronLeft")+' 商店</button>'+
    "<h2>"+icon(iconName)+" "+esc(title)+"</h2></div>";
}
function gachaSectionHtml(){
  var g=game();
  return '<section class="card gacha" aria-label="裝潢券扭蛋機"><div class="grow">'+
    "<h2>"+icon("gacha")+" 裝潢券扭蛋機</h2>"+
    '<p class="small" style="margin:4px 0 0;opacity:.94">5 張裝潢券抽 1 件還沒收集的家具，稀有款機率加倍。'+
    "還有機會抽到商店買不到的「夢幻小屋」隱藏家具，連續 "+GACHA_PITY_MAX+
    " 抽沒出現必出 1 件。記帳就能賺裝潢券！</p>"+
    '<span class="hiddenprog">'+icon("sparkles")+' 隱藏系列 '+themeUnique(HIDDEN_THEME)+" / "+HIDDEN_ITEMS.length+
    " 件・保底累積 "+Math.min(g.gachaPity||0,GACHA_PITY_MAX)+" / "+GACHA_PITY_MAX+" 抽</span></div>"+
    '<button class="btn" data-action="game-gacha">抽一次 '+icon("ticket","ic-ticket")+'×5</button></section>'+
    '<p class="small muted">目前有 '+icon("ticket","ic-ticket")+'×'+g.tickets+" 張裝潢券；抽到的家具會進背包，回房間點「家具」就能擺出來。</p>";
}
function furnitureShopHtml(){
  var list=shopFilteredItems();
  var themeDesc=ui.gameTheme>=0
    ?'<p class="small muted" style="margin:0 0 12px">'+esc(GAME_THEMES[ui.gameTheme].desc)+
      "　已收集 "+themeUnique(ui.gameTheme)+" / 100 件</p>":"";
  return '<div class="searchbar"><input id="gameSearch" type="search" placeholder="在目前主題與分類中搜尋家具…" value="'+esc(ui.gameSearch)+'" aria-label="搜尋家具"></div>'+
    '<div class="shop-switchers" aria-label="家具篩選">'+
      cycleSwitchHtml("theme","palette","主題",shopThemeLabel())+
      cycleSwitchHtml("cat","chair","分類",shopCatLabel(ui.gameCat))+
    "</div>"+themeDesc+
    '<p class="small muted" style="margin:0 2px 10px"><span id="shopCount">共 '+list.length+" 件</span>"+
    " · 主題："+esc(shopThemeLabel())+" · 分類："+esc(shopCatLabel(ui.gameCat))+"</p>"+
    '<div id="shopResults">'+shopResultsHtml(list)+"</div>";
}
function gameShopTab(){
  if(ui.gameShopPage==="carpenter")
    return shopSubHead("hammer","木工店")+shopExpansionSection();
  if(ui.gameShopPage==="gacha")
    return shopSubHead("gacha","扭蛋機")+gachaSectionHtml();
  if(ui.gameShopPage==="furniture")
    return shopSubHead("sofa","家具商店")+furnitureShopHtml();
  return shopMenuHtml();
}
function gameCatalogTab(){
  var total=uniqueOwned(),catalogTotal=buildCatalog().length;
  var pct=Math.round(total/catalogTotal*100);
  var ti=ui.gameCatalogTheme,th=GAME_THEMES[ti];
  var rows=GAME_THEMES.map(function(t,i){
    var n=themeUnique(i),bonus=game().themeBonus[i]||0;
    return '<button class="theme-prog" data-action="game-catalog-theme" data-theme="'+i+'" aria-label="查看'+esc(t.name)+'圖鑑">'+
      '<span class="rname">'+(i===ti?icon("play")+" ":"")+esc(t.name)+(n>=themeTotal(i)?" "+icon("crown","ic-crown"):"")+"</span>"+
      '<span class="rankbar"><i style="width:'+(n/themeTotal(i)*100)+"%;background:"+t.pal[0]+'"></i></span>'+
      '<span class="num"><b>'+n+"</b> / "+themeTotal(i)+"</span></button>";
  }).join("");
  var items=buildCatalog().filter(function(it){return it.theme===ti});
  var grid=items.map(function(it){
    var owned=ownedCount(it.id);
    if(owned)return itemCardHtml(it);
    var bg="linear-gradient(160deg,var(--surface2),var(--surface2))";
    return '<button class="item-card silhouette" data-action="game-item" data-id="'+it.id+'" aria-label="尚未收集的家具">'+
      '<span class="thumb" style="background:'+bg+'">'+
      '<svg viewBox="-52 -108 104 118" aria-hidden="true">'+itemArt(it,0.95)+"</svg></span>"+
      '<span class="iname muted">？？？</span>'+
      '<span class="imeta">'+esc(th.name)+" "+starsHtml(it.rarity)+"</span>"+
      (it.hidden?'<span class="iprice muted">'+icon("gacha")+' 扭蛋限定</span>'
        :'<span class="iprice num muted">'+icon("coin","ic-coin")+' '+it.price.toLocaleString("zh-TW")+"</span>")+"</button>";
  }).join("");
  return '<section class="card" aria-label="收集進度"><div class="row"><h2 class="grow">'+icon("book")+' 家具圖鑑</h2>'+
    '<span class="lvpill">'+total.toLocaleString("zh-TW")+" / "+catalogTotal.toLocaleString("zh-TW")+"</span></div>"+
    '<div class="pawbar" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
    '<p class="small muted" style="margin:8px 2px 0">10 大主題各 100 件，另有「夢幻小屋」隱藏系列 '+HIDDEN_ITEMS.length+
    " 件只能從扭蛋機抽到，另有門上掛飾 '+DOOR_ITEMS.length+' 件可在商店購買。單一主題收集達 25／50／75／100 件有套裝獎勵；'+starsHtml(3)+' 稀有款要先收集同主題 10 件才能購買（扭蛋不受限）。</p>"+
    '<div style="margin-top:8px">'+rows+"</div></section>"+
    '<h2 style="font-size:1.05rem;margin:4px 2px 10px">'+esc(th.name)+"　"+themeUnique(ti)+" / "+themeTotal(ti)+"</h2>"+
    '<p class="small muted" style="margin:0 2px 12px">'+esc(th.desc)+"</p>"+
    '<div class="shop-grid">'+grid+"</div>";
}
function gameTasksTab(){
  var g=game(),base=activeLedger().baseCurrency;
  var tasks=dailyTasks();
  var taskRows=tasks.map(function(t){
    var btn=t.claimed
      ?'<span class="chip" aria-label="已領取">'+icon("checkCircle","ic-ok")+' 已領</span>'
      :t.done
      ?'<button class="btn coral sm" data-action="game-claim-task" data-id="'+t.id+'">領獎勵</button>'
      :'<span class="chip muted">未完成</span>';
    return '<div class="task-row"><span class="tic" aria-hidden="true">'+icon(t.icon)+"</span>"+
      '<span class="grow"><span class="tname">'+esc(t.name)+'</span><br><span class="tdesc">'+esc(t.desc)+"</span><br>"+
      '<span class="tdesc">'+esc(t.progress)+'</span> <span class="treward">'+icon("coin","ic-coin")+"+"+t.coins+
      (t.tickets?" "+icon("ticket","ic-ticket")+"+"+t.tickets:"")+"</span></span>"+btn+"</div>";
  }).join("");
  var wish=wishInfo(),wth=GAME_THEMES[wish.theme];
  var wishPct=Math.min(100,wish.placed/wish.target*100);
  var wishBtn=wish.claimed
    ?'<span class="chip">'+icon("checkCircle","ic-ok")+' 本月已達成</span>'
    :wish.done
    ?'<button class="btn coral" data-action="game-claim-wish">領取願望獎勵 '+icon("gift")+'</button>'
    :'<button class="btn ghost" data-action="game-shop-theme" data-theme="'+wish.theme+'" data-reset="1">去買'+esc(wth.name)+"家具</button>";
  return '<section class="card" aria-label="每日任務"><div class="row"><h2 class="grow">'+icon("target")+' 每日任務</h2>'+
    '<span class="small muted">每天午夜重置</span></div>'+taskRows+"</section>"+
    '<section class="card" aria-label="芋圓每月願望"><div style="display:flex;gap:9px;align-items:flex-start;margin-bottom:4px">'+
    yuyuanSVG("mini-cat")+'<div class="speech" style="flex:1">🐾 '+esc(wth.wish)+"</div></div>"+
    "<h2>"+icon("moon")+" 芋圓的每月願望："+esc(wth.name)+"</h2>"+
    '<p class="small muted" style="margin:4px 0 0">'+esc(wth.desc)+
    "　把「"+esc(wth.name)+"」家具擺進房間 "+wish.target+" 件（不同款式），就能領 "+icon("coin","ic-coin")+"+200 "+icon("ticket","ic-ticket")+"+5 "+icon("heart","ic-heart")+"+3。</p>"+
    '<div class="pawbar" role="progressbar" aria-valuenow="'+Math.round(wishPct)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+wishPct+'%"></i></div>'+
    '<div class="row" style="margin-top:10px"><span class="small" style="font-weight:700">已擺 '+wish.placed+" / "+wish.target+" 件</span>"+
    '<span style="margin-left:auto">'+wishBtn+"</span></div></section>"+
    '<section class="card" aria-label="獎勵規則"><h2>'+icon("coin","ic-coin")+' 怎麼賺金幣與裝潢券</h2>'+
    '<p class="small" style="line-height:1.9;margin:6px 0 0">'+
    "・記一筆支出：+12"+icon("coin","ic-coin")+" +1"+icon("ticket","ic-ticket")+"（誠實面對荷包的你最棒了！）<br>"+
    "・記一筆收入：+18"+icon("coin","ic-coin")+" +1"+icon("ticket","ic-ticket")+"；轉帳 +6"+icon("coin","ic-coin")+"（每天最多領 8 筆）<br>"+
    "・每日任務、芋圓每月願望、存錢里程碑都有額外獎勵<br>"+
    "・匯入天天記帳 CSV 也會依筆數給一點金幣<br>"+
    "・裝潢券可以在商店的扭蛋機抽還沒收集的家具，還有機會抽到「夢幻小屋」隱藏家具（連續 "+
    GACHA_PITY_MAX+" 抽沒出現必出 1 件）</p></section>";
}

function viewTasks(){
  var g=game();gameDayReset(g);
  return '<div class="game-head"><h1>'+icon("target")+' 任務</h1>'+
    '<span class="curpill" aria-label="金幣">'+icon("coin","ic-coin")+' <span class="num">'+g.coins.toLocaleString("zh-TW")+"</span></span>"+
    '<span class="curpill" aria-label="裝潢券">'+icon("ticket","ic-ticket")+' <span class="num">'+g.tickets+"</span></span>"+
    (g.hearts?'<span class="curpill" aria-label="芋圓好感">'+icon("heart","ic-heart")+' <span class="num">'+g.hearts+"</span></span>":"")+
    "</div>"+gameTasksTab();
}

/* ---- 物品彈窗與遊戲動作 ---- */
function openItemModal(id){
  var it=gameItem(id);if(!it)return;
  var g=game(),owned=ownedCount(id);
  if(it.hidden&&!owned){ /* 未抽到的隱藏家具保持神秘 */
    openModal("<h2>？？？ <span class=\"small muted\">"+esc(GAME_THEMES[it.theme].name)+"</span>"+
      '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
      '<div class="item-modal-thumb silhouette" style="background:linear-gradient(160deg,var(--surface2),var(--surface2))">'+
      '<svg viewBox="-58 -114 116 126" aria-hidden="true">'+itemArt(it,1.06)+"</svg></div>"+
      '<div class="row wrap"><span class="tag">'+icon("sparkles")+' 隱藏家具</span>'+
      '<span class="tag">'+starsHtml(it.rarity)+"</span>"+
      '<span class="tag">系列收集 '+themeUnique(HIDDEN_THEME)+" / "+HIDDEN_ITEMS.length+"</span></div>"+
      '<p class="small muted">這件家具商店買不到，只能從裝潢券扭蛋機抽到。連續 '+
      GACHA_PITY_MAX+" 抽沒出現隱藏家具，下一抽必出 1 件（目前保底累積 "+
      Math.min(g.gachaPity||0,GACHA_PITY_MAX)+" 抽）。</p>"+
      '<div class="actions"><button class="btn ghost" data-action="close-modal">先這樣</button>'+
      '<button class="btn coral" data-action="game-shop-page" data-page="gacha">去扭蛋機</button></div>');
    return;
  }
  var locked=it.rarity===3&&themeUnique(it.theme)<10&&!owned;
  var bg="linear-gradient(160deg,"+shade(it.colors[1],14)+","+shade(it.colors[0],34)+")";
  var kindLabel=it.surface?(it.surface==="wall"?"牆紙":"地板")
    :it.cat==="door"?"門上掛飾":it.cat==="wall"?"牆面裝飾":it.cat==="big"?"大件家具":it.cat==="med"?"中件家具":"小擺飾";
  var actions="";
  if(it.hidden){
    actions='<button class="btn" disabled>'+icon("gacha")+' 扭蛋限定・已收集</button>';
  }else if(locked){
    actions='<button class="btn" disabled>'+icon("lock")+' 先收集「'+esc(GAME_THEMES[it.theme].name)+"」10 件解鎖</button>";
  }else{
    actions='<button class="btn" data-action="game-buy" data-id="'+it.id+'"'+
      (g.coins<it.price?" disabled":"")+">購買 "+icon("coin","ic-coin")+" "+it.price.toLocaleString("zh-TW")+"</button>";
  }
  if(owned&&it.cat==="door"){
    var equipped=g.doorDecor&&g.doorDecor.main===it.id;
    actions+=equipped
      ?'<button class="btn coral" data-action="game-door-decor" data-id="">收回門掛飾</button>'
      :'<button class="btn coral" data-action="game-door-decor" data-id="'+it.id+'">掛到門上</button>';
  }else if(owned&&it.surface){
    actions+='<button class="btn coral" data-action="game-apply-surface" data-id="'+it.id+'">套用到'+
      esc(roomDef(ui.gameRoom).name)+"</button>";
  }else if(owned&&owned-totalPlacedOf(it.id)>0){
    actions+='<button class="btn coral" data-action="game-place-modal" data-id="'+it.id+'">擺進'+
      esc(roomDef(ui.gameRoom).name)+"</button>";
  }
  openModal("<h2>"+esc(it.name)+' <span class="small muted">'+esc(GAME_THEMES[it.theme].name)+"</span>"+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    '<div class="item-modal-thumb" style="background:'+bg+'">'+
    '<svg viewBox="-58 -114 116 126" aria-hidden="true">'+itemArt(it,1.06)+"</svg></div>"+
    '<div class="row wrap"><span class="tag">'+kindLabel+"</span>"+
    '<span class="tag">'+starsHtml(it.rarity)+"</span>"+
    '<span class="tag">已擁有 ×'+owned+"</span>"+
    '<span class="tag">'+(it.hidden?"系列收集 ":"主題收集 ")+themeUnique(it.theme)+" / "+themeTotal(it.theme)+"</span>"+
    '<span class="curpill" style="margin-left:auto">'+icon("coin","ic-coin")+' <span class="num">'+g.coins.toLocaleString("zh-TW")+"</span></span></div>"+
    (locked?'<p class="small muted">'+starsHtml(3)+' 稀有款：先收集同主題任意 10 件就能購買，扭蛋機抽到不受限制。</p>':"")+
    (g.coins<it.price&&!locked&&!it.hidden?'<p class="small muted">金幣還差 '+(it.price-g.coins).toLocaleString("zh-TW")+"，記帳或解每日任務就能賺到喵。</p>":"")+
    '<div class="actions">'+actions+"</div>");
}
function buyItem(id){
  var it=gameItem(id),g=game();if(!it)return;
  if(it.hidden){toast("隱藏家具商店買不到，只能用扭蛋抽喵 ✨");return}
  if(it.rarity===3&&themeUnique(it.theme)<10&&!ownedCount(id)){
    toast("先收集「"+GAME_THEMES[it.theme].name+"」10 件，才能買 ★★★ 稀有款");
    return;
  }
  if(g.coins<it.price){toast("金幣不夠，還差 "+(it.price-g.coins).toLocaleString("zh-TW")+"🪙");return}
  g.coins-=it.price;
  var bonus=addOwned(it);
  commit({keepScroll:true}); /* 買完停在原來捲到的位置，不跳回商店最上面 */
  openItemModal(id);
  toast("叮咚！您的包裹已送達，快點開來擺進房間吧！"+(bonus?" "+bonus:""));
}
function gacha(){
  var g=game();
  if(g.tickets<5){toast("裝潢券不夠，記帳就能賺（目前 "+g.tickets+" 張）");return}
  var pool=buildCatalog().filter(function(it){return !ownedCount(it.id)});
  if(!pool.length){
    toast(buildCatalog().length.toLocaleString("zh-TW")+" 件全部收集完成了，太厲害了！👑");
    return;
  }
  g.tickets-=5;
  var hiddenPool=pool.filter(function(it){return it.hidden});
  var pity=g.gachaPity||0,pick=null;
  if(hiddenPool.length&&pity>=GACHA_PITY_MAX-1){
    /* 保底：連續沒出隱藏家具，這一抽必出 */
    pick=hiddenPool[Math.floor(Math.random()*hiddenPool.length)];
  }else{
    var weights=pool.map(function(it){
      return it.hidden?5:it.rarity===3?3:it.rarity===2?2:1;
    });
    var total=weights.reduce(function(a,b){return a+b},0),roll=Math.random()*total;
    pick=pool[0];
    for(var i=0;i<pool.length;i++){roll-=weights[i];if(roll<=0){pick=pool[i];break}}
  }
  g.gachaPity=pick.hidden||!hiddenPool.length?0:pity+1;
  var bonus=addOwned(pick);
  commit({keepScroll:true}); /* 扭蛋完也停在原位置 */
  var bg="linear-gradient(160deg,"+shade(pick.colors[1],14)+","+shade(pick.colors[0],34)+")";
  openModal(pick.hidden?"<h2>"+icon("sparkles")+" 隱藏家具出現了！</h2>":"<h2>"+icon("gacha")+" 扭蛋開獎！</h2>"+
    '<div class="item-modal-thumb" style="background:'+bg+'">'+
    '<svg viewBox="-58 -114 116 126" aria-hidden="true">'+itemArt(pick,1.06)+"</svg></div>"+
    '<p style="text-align:center;line-height:1.8;margin:0"><b style="font-size:1.12rem">'+esc(pick.name)+"</b> "+
    starsHtml(pick.rarity)+'<br><span class="muted small">'+esc(GAME_THEMES[pick.theme].name)+
    (pick.hidden?"　系列 "+themeUnique(HIDDEN_THEME)+" / "+HIDDEN_ITEMS.length:"")+
    "　圖鑑 "+uniqueOwned()+" / "+buildCatalog().length.toLocaleString("zh-TW")+"</span><br>"+
    (pick.hidden?"商店買不到的夢幻家具被你抽到了喵！<br>":"")+
    "叮咚！您的包裹已送達，快點開來擺進房間吧！"+(bonus?"<br>"+esc(bonus):"")+"</p>"+
    '<div class="actions"><button class="btn ghost" data-action="close-modal">先收好</button>'+
    (pick.surface
      ?'<button class="btn coral" data-action="game-apply-surface" data-id="'+pick.id+'">馬上套用</button>'
      :'<button class="btn coral" data-action="game-place-modal" data-id="'+pick.id+'">擺進房間</button>')+
    "</div>");
}
function openSurfacePicker(kind){
  var roomId=ui.gameRoom;
  var owned=buildCatalog().filter(function(it){
    return it.surface===kind&&ownedCount(it.id)>0;
  });
  var current=surfaceItem(roomId,kind);
  var extra="";
  if(kind==="wall"&&roomId!=="garden"){
    var g=game(),wv=(g.surfaces[roomId]&&g.surfaces[roomId].wainscot)||"default";
    var wopts=[["default","預設腰板"],["none","拿掉腰板（壁紙貼滿）"],
      ["#a9c0a0","鼠尾草綠"],["#f3e2c2","奶油"],["#d8c2e0","芋圓紫"],
      ["#a8d8f0","天空藍"],["#f6b8d0","櫻花粉"],["#8a6a4a","原木棕"]];
    extra+='<h3 style="margin:16px 0 6px">'+icon("layers")+' 牆下腰板'+
      hintBtn("壁紙本來就貼滿整面牆，腰板是蓋在下半部的護牆板；拿掉就整面都是壁紙，也可以換顏色或自訂顏色。","牆下腰板")+"</h3>"+
      '<div class="filter-row">'+wopts.map(function(o){
        return '<button class="chip'+(wv===o[0]?" on":"")+'" data-action="game-wainscot" data-value="'+o[0]+'">'+o[1]+"</button>";
      }).join("")+
      '<label class="chip" style="cursor:pointer">自訂顏色 <input type="color" id="wainscotColor" value="'+
        (/^#[0-9a-f]{6}$/i.test(wv)?wv:"#a9c0a0")+'" aria-label="腰板自訂顏色" style="width:26px;height:20px;border:0;padding:0;background:none;vertical-align:middle"></label></div>';
    if(roomId==="main"){
      var ddOwned=buildCatalog().filter(function(it){
        return it.cat==="door"&&ownedCount(it.id)>0;
      });
      var ddCur=doorDecorItem();
      extra+='<h3 style="margin:16px 0 6px">'+icon("door")+' 門上掛飾'+
        hintBtn("目前："+(ddCur?ddCur.name:"沒有掛飾")+"。點選已擁有的款式直接換上，家具商店的「門掛飾」類型可以買更多；選「不掛」就收回背包。","門上掛飾")+"</h3>"+
        '<div class="filter-row">'+
        '<button class="chip'+(!ddCur?" on":"")+'" data-action="game-door-decor" data-id="">不掛</button>'+
        ddOwned.map(function(it){
          return '<button class="chip'+(ddCur&&ddCur.id===it.id?" on":"")+'" data-action="game-door-decor" data-id="'+it.id+'">'+esc(it.name)+"</button>";
        }).join("")+"</div>";
    }
  }
  openModal("<h2>"+icon(kind==="wall"?"frame":"layers")+" "+(kind==="wall"?"換牆紙":"換"+(roomId==="garden"?"地面":"地板"))+
    hintBtn("目前："+(current?current.name:(roomId==="garden"?"草地":"無"))+
      "。點選已擁有的款式直接套用，不用另外花錢。",kind==="wall"?"換牆紙":"換地板")+
    '<button class="iconbtn x" data-action="close-modal" aria-label="關閉">'+icon("x")+'</button></h2>'+
    (owned.length
      ?'<div class="shop-grid">'+owned.map(function(it){
          return '<button class="item-card" data-action="game-apply-surface" data-id="'+it.id+'" aria-label="套用 '+esc(it.name)+'">'+
            '<span class="thumb" style="background:linear-gradient(160deg,'+shade(it.colors[1],14)+","+shade(it.colors[0],34)+')">'+
            '<svg viewBox="-52 -108 104 118" aria-hidden="true">'+itemArt(it,0.95)+"</svg>"+
            (current&&current.id===it.id?'<span class="ownbadge">使用中</span>':"")+"</span>"+
            '<span class="iname">'+esc(it.name)+"</span>"+
            '<span class="imeta">'+esc(GAME_THEMES[it.theme].name)+" "+starsHtml(it.rarity)+"</span></button>";
        }).join("")+"</div>"
      :'<div class="empty"><span class="big">'+icon("frame")+'</span>還沒有擁有任何'+(kind==="wall"?"牆紙":"地板")+"</div>")+extra+
    '<div class="actions"><button class="btn ghost" data-action="game-shop-surface">去商店買更多</button>'+
    '<button class="btn" data-action="close-modal">完成</button></div>');
}
function petCat(){
  var g=game(),today=todayStr();
  var firstToday=g.lastPetDate!==today;
  g.lastPetDate=today;
  if(firstToday)g.hearts+=1;
  var lines=["呼嚕呼嚕……最喜歡你了喵 💗","喵嗚～再摸一下嘛","今天也要好好記帳喔，我陪你！","芋圓的房間越來越漂亮了喵～"];
  var line=lines[Math.floor(Math.random()*lines.length)];
  ui.gameSpeech=line;
  commit({render:false});
  renderChrome();
  if(ui.view==="game"&&ui.gameTab==="room"){
    catState.after=null;
    setCatMode("pet");
    catSay(line,"💗");
    catState.until=performance.now()+3000;
    spawnHearts();
    var pill=$("#heartsPill");
    if(pill)pill.innerHTML=''+icon("heart","ic-heart")+' <span class="num">'+g.hearts+"</span>";
  }
  if(firstToday)toast("摸摸芋圓，好感 +1 💗（每日任務完成）");
}
function spawnHearts(){
  var wrap=$("#roomWrap");if(!wrap)return;
  var leftPct,topPct;
  if(R3){
    var w3=gridToWorld(catState.x,catState.y);
    var v3=new THREE.Vector3(w3.x,(catState.baseY||0)+1.55,w3.z).project(R3.camera);
    leftPct=(v3.x*0.5+0.5)*100;topPct=(-v3.y*0.5+0.5)*100;
  }else{
    if(!ROOM_LAYOUT)return;
    var pos=gridToScreen(catState.x,catState.y);
    var fit2=roomSvgFit(wrap.clientWidth||1,wrap.clientHeight||1,ROOM_LAYOUT);
    leftPct=(fit2.ox+pos[0]*fit2.scale)/(wrap.clientWidth||1)*100;
    topPct=(fit2.oy+(pos[1]-130*pos[2])*fit2.scale)/(wrap.clientHeight||1)*100;
  }
  for(var i=0;i<5;i++){
    var h=document.createElement("span");
    h.className="heart-pop";h.innerHTML=[icon("heart","ic-heart"),icon("heart","ic-purple"),icon("paw","ic-purple")][i%3];
    h.style.left=(leftPct-4+Math.random()*9)+"%";
    h.style.top=(topPct+Math.random()*7)+"%";
    h.style.animationDelay=(i*0.12)+"s";
    wrap.appendChild(h);
    (function(el){setTimeout(function(){el.remove()},1700)})(h);
  }
}
/* ---- 房間拖曳（2D 備援）：長按家具進入移動模式，圓形選單操作 ---- */
var dragState=null;
function svgPoint(ev){
  var svg=$("#roomSvg");if(!svg||!ROOM_LAYOUT)return null;
  var r=svg.getBoundingClientRect();
  var fit=roomSvgFit(r.width,r.height,ROOM_LAYOUT);
  return {x:(ev.clientX-r.left-fit.ox)/fit.scale,
          y:(ev.clientY-r.top-fit.oy)/fit.scale};
}
document.addEventListener("contextmenu",function(ev){
  if(ev.target.closest&&ev.target.closest("#roomWrap"))ev.preventDefault();
});
document.addEventListener("pointerdown",function(ev){
  if(ui.view!=="game"||ui.gameTab!=="room")return;
  var gEl=ev.target.closest?ev.target.closest(".placed"):null;
  if(!gEl)return;
  var found=findPlaced(gEl.getAttribute("data-uid"));
  if(!found)return;
  var pt=svgPoint(ev);if(!pt)return;
  var ds={uid:found.entry.uid,room:found.room,el:gEl,startX:pt.x,startY:pt.y,
    clientX:ev.clientX,clientY:ev.clientY,
    origTransform:gEl.getAttribute("transform"),moved:false,pending:true,timer:null};
  dragState=ds;
  if(ui.gameEdit&&ui.gameSel===ds.uid){
    ds.pending=false;
  }else{
    showLongPressRing(ev.clientX,ev.clientY);
    ds.timer=setTimeout(function(){
      if(dragState!==ds)return;
      ds.timer=null;ds.pending=false;hideLongPressRing();
      enterFurnitureEdit(ds.uid);
    },450);
  }
});
document.addEventListener("pointermove",function(ev){
  if(!dragState)return;
  if(dragState.pending){
    if(Math.hypot(ev.clientX-dragState.clientX,ev.clientY-dragState.clientY)>11){
      if(dragState.timer)clearTimeout(dragState.timer);
      hideLongPressRing();dragState=null;
    }
    return;
  }
  var pt=svgPoint(ev);if(!pt)return;
  var dx=pt.x-dragState.startX,dy=pt.y-dragState.startY;
  if(Math.abs(dx)+Math.abs(dy)>7&&!dragState.moved){
    dragState.moved=true;
    var menu=$("#radialMenu");if(menu)menu.style.visibility="hidden";
  }
  if(dragState.moved){
    dragState.el.setAttribute("transform","translate("+dx+","+dy+") "+dragState.origTransform);
    dragState.el.style.opacity=".88";
  }
});
document.addEventListener("pointerup",function(ev){
  if(!dragState)return;
  var ds=dragState;dragState=null;
  if(ds.timer)clearTimeout(ds.timer);
  hideLongPressRing();
  var menu=$("#radialMenu");if(menu)menu.style.visibility="";
  if(ds.pending){longPressHint();return}
  var found=findPlaced(ds.uid);
  if(!found)return;
  if(!ds.moved){positionRadialMenu();return}
  var pt=svgPoint(ev);
  var dx=pt?pt.x-ds.startX:0,dy=pt?pt.y-ds.startY:0;
  var entry=found.entry,it=gameItem(entry.id),g=game();
  if(it.cat==="wall"){
    var cur=wallSlotPos(entry.wall||0,entry.slot||0);
    var target={x:cur[0]+dx,y:cur[1]+dy},best=null,bestDist=1e18;
    for(var side=0;side<2;side++)for(var slot=0;slot<4;slot++){
      var pos=wallSlotPos(side,slot);
      var dist=(pos[0]-target.x)*(pos[0]-target.x)+(pos[1]-target.y)*(pos[1]-target.y);
      if(dist<bestDist){bestDist=dist;best={wall:side,slot:slot}}
    }
    var taken=placedInRoom(ds.room).some(function(p){
      if(p.uid===ds.uid)return false;
      var pit=gameItem(p.id);
      return pit&&pit.cat==="wall"&&(p.wall||0)===best.wall&&(p.slot||0)===best.slot;
    });
    if(taken){toast("那個位置已經掛了東西囉");render();return}
    entry.wall=best.wall;entry.slot=best.slot;
  }else{
    var sz=effSize(it,entry);
    var anchorGy=it.arch==="rug"?entry.y+1:entry.y+sz.fd-0.10;
    var anchor=gridToScreen(entry.x+sz.fw/2,anchorGy);
    var grid=screenToGrid(anchor[0]+dx,anchor[1]+dy);
    var gx=Math.round(grid[0]-sz.fw/2),gy=Math.round(grid[1]-(anchorGy-entry.y));
    var dragN=roomGridSize(ds.room);
    gx=Math.max(0,Math.min(dragN-sz.fw,gx));
    gy=Math.max(0,Math.min(dragN-sz.fd,gy));
    if(!canPlaceAt(ds.room,it,gx,gy,ds.uid,sz)){
      toast("那裡已經有家具囉，換個位置吧");
      render();return;
    }
    entry.x=gx;entry.y=gy;
  }
  g.lastPlaceDate=todayStr();
  commit();
});
document.addEventListener("pointercancel",function(){
  if(!dragState)return;
  if(dragState.timer)clearTimeout(dragState.timer);
  hideLongPressRing();
  var wasMoved=dragState.moved&&!dragState.pending;
  dragState=null;
  if(wasMoved)render();
});
/* 視窗比例明顯改變（旋轉/縮放）時，房間重新取景填滿舞台 */
var roomResizeTimer=null;
window.addEventListener("resize",function(){
  if(R3){R3.resize();return}
  if(ui.view!=="game"||ui.gameTab!=="room")return;
  clearTimeout(roomResizeTimer);
  roomResizeTimer=setTimeout(function(){
    if(ui.view!=="game"||ui.gameTab!=="room"||!ROOM_LAYOUT||dragState)return;
    var probe=computeRoomLayout(ui.gameRoom,false);
    if(Math.abs(probe.aspect-ROOM_LAYOUT.aspect)>0.05)render();
  },220);
});


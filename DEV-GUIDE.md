# Fish Money Book 打磨指南（多檔案版）

2026-12-30 起程式拆成多檔案，功能與存檔格式不變：

- `index.html`：約 70 行骨架，載入順序不能調換（01-core 先載入存檔，11-events 最後啟動）
- `assets/css/app.css`：全部樣式
- `assets/js/01-core.js`：工具、存檔載入保存、分類、帳戶餘額（最危險，改前先備份；freshGame/ensureGame 等函式在這裡不要搬走，拆檔後靠它先定義）
- `assets/js/02-loans.js`：借貸、分期利息
- `assets/js/03-investment.js`：股票、股價更新
- `assets/js/04-ui.js`：共用 UI
- `assets/js/05-house.js`：小屋資料、家具目錄、2D
- `assets/js/06-house3d.js`：小屋 3D、芋圓模型、鏡頭
- `assets/js/07-views.js`：各頁畫面
- `assets/js/08-editors.js`：記一筆與各種編輯器、計算機
- `assets/js/09-import-export.js`：CSV 匯入匯出
- `assets/js/10-drive.js`：Google Drive 同步
- `assets/js/11-events.js`：事件綁定與啟動
- `assets/three.min.js`、`assets/prices.json`、`assets/stock-symbols.json`、`assets/manifest.webmanifest`、圖示

改哪個功能就開哪個檔；本機預覽要用 http server（例如 `python3 -m http.server`），不要用 file:// 直接開（多檔案與 Drive 登入會出問題）。發佈時所有檔案一起推上 GitHub。

---

# Fish Money Book 自己打磨指南

給想自己調整 Fish Money Book 的 Chen：知道想改什麼時去哪裡找、改哪個數字，
以及改完怎麼確認沒弄壞資料。

> 行號以 2026-12-28 的 `index.html` 為準，只供大概定位；之後一定會變。
> 請優先用 VS Code 的 `Ctrl+F` / `Cmd+F` 搜尋函式名。

## 1. 專案概覽

### 1.1 檔案組成
- 主要程式只有一個 `index.html`，約 9,484 行、1.6 MB；HTML、CSS、JavaScript 同檔。
- 不需要 npm、不需要 build，GitHub Pages 直接提供這個檔案。
- Three.js 已用 base64 內嵌在約第 624 行的超長 `<script>`。
  那一整行不要手改，也不要用格式化工具展開；搜尋跳到超長行通常是 Three.js 本體。
- Google 登入元件在第 13 行載入 Google 官方 script；它不是資料儲存位置。
- `README.md` 是專案說明，本檔是自己打磨指南。

### 1.2 資料存在哪裡
全域資料叫 `state`，主要欄位：
- `ledgers` 帳本、`accounts` 帳戶、`categories` 大／小類別
- `transactions` 交易、`budgets` 預算、`recurring` 週期收支
- `rates` 匯率、`game` 小屋進度、`settings` 目前帳本與同步設定

本機保存兩份：
1. `localStorage`：key 為 `fish-money-book-v1`，開啟時立刻讀取。
2. IndexedDB：資料庫 `fish-money-book-db` 的備份鏡像；開啟時若較新會自動還原。

Google Drive 同步把同一份 `state` 存成 Drive 裡的
`fish-money-book-data.json`。預設變更後約 1.5 秒自動上傳，也可改定時或手動；
雲端與本機都有變更時會跳出衝突選擇，不會默默覆蓋。

### 1.3 部署
正式網址：<https://sweetsea115.github.io/fish-money-book/>
把新版 `index.html` 推到 `main` 後，Pages 需要等一小段時間更新，沒有編譯步驟。

## 2. 改之前的安全守則

### 2.1 先備份
1. 在正式程式「更多／雲端同步」按「匯出 JSON 備份」，另外存好。
2. 已連 Drive 時，確認不是「有變更等待儲存」。
3. 改前複製一份 `index.html`，或確認 Git 有可還原的上一版。
4. JSON 含帳本與小屋進度；CSV 只有交易，不等於完整備份。

### 2.2 用測試資料
- `localhost` 與 GitHub Pages 儲存彼此分開，適合當測試環境。
- 先記幾筆假資料、重整確認還在；測匯入先用小份 CSV。
- 不要在本機測試版登入正式 Drive 後隨意上傳／下載，避免測試資料覆蓋正式資料。

### 2.3 不要隨意改名稱
這些是舊存檔與新程式之間的契約，改名可能讀不到舊資料：
- `LS_KEY = "fish-money-book-v1"`、IndexedDB 名稱 `fish-money-book-db`
- `DRIVE_FILE_NAME = "fish-money-book-data.json"`
- `state` 欄位名：`transactions`、`categories`、`game` 等
- 交易、帳戶、分類、家具的 `id`；家具 id 格式如 `t0_bed_0`
- 房間 id：`main`、`attic`、`garden`
- 分類欄位 `parentId`、`explicitParent`
- 小屋欄位 `owned`、`placed`、`surfaces`、`roomsUnlocked`

新增欄位可以，但舊存檔沒有它時也要能開啟；通常在
`parseStoredState()` 或 `ensureGame()` 補預設值。

### 2.4 歷史陷阱：載入順序曾造成重整清資料
- `var state = loadState();` 約在第 774 行執行。
- 它經 `parseStoredState()` 呼叫 `ensureGame(s)`，但 `GAME_ROOMS`
  定義在約第 1330 行，晚於載入存檔。
- 舊版 `ensureGame()` 直接讀 `GAME_ROOMS` 而丟例外，存檔被誤判損毀，
  再被空白資料覆寫，所以一重整就清掉。
- 現在已有 `typeof GAME_ROOMS !== "undefined"` 保護與
  `["main", "attic", "garden"]` 備援，不要移除。
- `loadState()`、`parseStoredState()`、`migrateCategories()`、`ensureGame()`
  不要依賴檔案後段才定義的常數。
- 載入修復失敗時應保留原始資料並警告，不要自動存空白資料；
  `storageProtect` 就是防止空白覆寫舊資料的旗標，不要隨手拿掉。

### 2.5 一次只改一件事
顏色、價格、模型、存檔邏輯不要同一批全改。改一小處 → 重新整理 →
看畫面與主控台 → 記一筆並重整確認資料還在 → 再改下一個。
用 Git 時，每完成一個可運作的小改動就 commit 一次，比較好退回。

## 3. 本機預覽

### 3.1 VS Code + Live Server
1. 用 VS Code 開啟 `fish-money-book` 資料夾。
2. 安裝 Live Server，對 `index.html` 按右鍵選「Open with Live Server」。
3. 開啟類似 `http://127.0.0.1:5500/index.html` 的網址。

### 3.2 Python 伺服器
在專案資料夾執行：
```bash
python3 -m http.server 8000
```
開啟 <http://localhost:8000/>，停止按 `Ctrl+C`。
Windows 若 `python3` 不能用，可試 `py -m http.server 8000`。

### 3.3 不要直接用 `file://` 驗證
雙擊 HTML 可能看得到畫面，但 Google OAuth 通常只接受已登記來源，
且瀏覽器對本機檔案的儲存、IndexedDB、外部 script 限制與正式網站不同，
容易誤判資料消失或登入失敗。請用 Live Server 或 Python 伺服器。

### 3.4 看主控台錯誤
Windows 按 `F12` 或 `Ctrl+Shift+J`；macOS 按 `Cmd+Option+J`。
畫面空白時先看 Console 第一個紅色錯誤，通常會指出函式名與行號。

## 4. 程式地圖

搜尋關鍵字可直接貼到 VS Code；行號會變，函式名比較可靠。

| 區塊 | 搜尋關鍵字 | 約略行號 | 用途 |
| --- | --- | ---: | --- |
| CSS 版面 | `layout ----------` | 52 | 版面、卡片、導覽、行事曆、圖表、小屋 UI |
| 工具函式 | `function esc` | 659 | 跳脫文字、id、日期、金額、toast |
| 預設分類 | `DEFAULT_CATEGORIES` | 712 | 新使用者分類；改它不自動改舊使用者 |
| 初始資料 | `function seedState` | 744 | 新帳本、帳戶、設定、空白小屋 |
| 解析／修復存檔 | `function parseStoredState` | 775 | 補欄位、分類遷移、小屋修復 |
| 載入存檔 | `function loadState` | 795 | 讀 localStorage，高風險區 |
| 本機儲存 | `function saveLocal` | 892 | 寫入、讀回驗證、IndexedDB 鏡像 |
| 統一提交 | `function commit` | 922 | 更新時間、存檔、排程同步、重繪 |
| 分類遷移 | `function migrateCategories` | 986 | 兩層分類與未分類歸位，高風險區 |
| 帳戶餘額 | `function accountBalance` | 1123 | 期初加減交易與轉帳 |
| 總資產 | `function totalAssets` | 1135 | 帳戶換算基準幣別後加總 |
| 房間定義 | `GAME_ROOMS` | 1330 | 容量、資產門檻、擴建價 |
| 主題定義 | `GAME_THEMES` | 1335 | 名稱、說明、願望、五色配色 |
| 家具原型 | `GAME_ARCH` | 1358 | 種類、件數、佔地、基礎價、款式 |
| 家具目錄 | `function buildCatalog` | 1421 | 展開成 1,000 件家具 |
| 2D 家具繪圖 | `var PAINT` | 1502 | SVG 造型與縮圖 |
| 2D 家具入口 | `function itemArt` | 1895 | 依 arch 找 PAINT |
| 小屋初始狀態 | `function freshGame` | 1961 | 起始金幣、券、家具、擺放 |
| 小屋修復 | `function ensureGame` | 1994 | 補舊存檔欄位，注意載入順序 |
| 記帳獎勵 | `function gameRewardForTx` | 2079 | 金幣與裝潢券獎勵 |
| 每日任務 | `function dailyTasks` | 2094 | 任務條件、獎勵、進度 |
| 每月願望 | `function wishInfo` | 2132 | 本月主題與目標件數 |
| 2D 房間／芋圓 | `function roomSvg`、`function catArt` | 2207、2431 | WebGL 備援畫面 |
| 擺放規則 | `function canPlaceAt` | 2732 | 8×8 格、碰撞、地毯例外 |
| 圓形選單 | `function radialMenuHtml` | 2834 | 移動、旋轉、收回、完成 |
| 選單定位 | `function positionRadialMenu` | 2897 | 投影到家具旁並限制範圍 |
| 程序材質 | `function grainTex` | 3562 | 木紋、布紋、針織等 |
| 牆紙／地板 | `function surfaceTexture` | 3790 | 依 motif 畫表面 |
| 3D 家具造型 | `var BUILD3` | 4157 | 每種家具的 Three.js 模型 |
| 3D 家具入口 | `function buildFurniture3D` | 5701 | 找 builder、接觸影、稀有閃光 |
| 3D 房間本體 | `function buildRoomShell` | 5729 | 底座、地板、牆、腰板、窗、庭院 |
| 芋圓 3D | `function buildCat3D` | 6172 | 頭、耳、臉、身體、尾巴、斑紋 |
| 格子換座標 | `function gridToWorld` | 6324 | 8×8 格轉 x/z |
| 全貌取景 | `function roomFrameRadius` | 6327 | 房間完整入鏡與留白 |
| 3D 場景／燈光 | `function initRoom3D` | 6404 | renderer、camera、燈光、背景 |
| 鏡頭平移 | `function panCamBy` | 6608 | 平移換算與範圍限制 |
| 3D 指標操作 | `function bindRoom3DPointer` | 6635 | 長按、拖家具、轉視角、縮放 |
| 行事曆／明細 | `function viewCalendar`、`function viewList` | 7056、7128 | 色點、當日明細、交易列表 |
| 年度／歷年圖表 | `function viewChartsYear`、`function viewChartsYears` | 7225、7244 | 月與年收入、支出、淨額 |
| 分類彙總 | `function categorySlices` | 7262 | 大／小類別圖表資料 |
| 圖表頁 | `function viewCharts` | 7313 | 月、年度、歷年切換 |
| 帳戶明細／帳戶頁 | `function viewAccountDetail`、`function viewAccounts` | 7442、7487 | 每筆後餘額、淨資產 |
| 記一筆／儲存 | `function openTxEditor`、`function saveTx` | 7769、8029 | 編輯、驗證、換算、獎勵 |
| JSON 匯出 | `function exportJSON` | 8358 | 完整備份 |
| 天天記帳解析 | `function parseTiantianCSV` | 8418 | 欄位、日期、金額、UUID |
| CSV 確認匯入 | `function confirmCsvImport` | 8698 | 建帳戶／分類、判重、寫入 |
| Drive 上傳／連接 | `function uploadToDrive`、`function connectDrive` | 8948、9051 | 衝突檢查、OAuth |
| 事件總入口 | `events ----------------` | 9115 | `data-action` 集中處理 |
| 啟動 | `init ----------------` | 9469 | 週期收支、首次繪製、IDB 還原 |

### 4.1 改資料後要呼叫 `commit()`
`commit()` 會更新 `updatedAt`、標記 dirty、呼叫 `saveLocal()`、
排程 Drive 同步並重繪。新增按鈕若修改 `state` 卻忘了它，
畫面可能暫時變了、重整卻消失。只改暫時 UI 狀態 `ui` 時通常用 `render()`。

## 5. 常見打磨範例
以下都是目前實際值；每次只改一點，存檔後重新整理確認。

### 5.1 尾巴粗細與長度
搜尋 `function buildCat3D`，找 `tailCurve`、`taperedTubeGeo`。
- 尾根位置 `tail.position.set(0, 0.38, -0.18)`：x=0 是背後正中間，
  y 是高度，負 z 是往後。
- 粗細公式 `var r = 0.0528 - 0.012 * t;`：`0.0528` 是尾根半徑，
  改大變粗、改小變細；`0.012` 控制往尾尖變細程度。
- 長度由 `tailCurve` 控制點決定，最後一點目前
  `new THREE.Vector3(0, 0.26, -0.14)`。縮短時把各點等比例靠近尾根，
  不要只改最後一點，免得曲線突然折起來。

### 5.2 耳朵與臉型
搜尋 `function ear(x,color)`：
- 耳朵位置 `e.position.set(x, 0.3, -0.02)`，左右 x 為 `-0.27`、`0.27`。
- 外形由 `earGeo([...])` 剖面決定；`outer.scale.z = 0.58` 控制前後厚度。
- 耳根要埋進頭裡，不要把 y 拉太高，否則會浮貼。

搜尋 `skullGeo`：
- 頭半徑 `0.46`；`0.17` 控制下半臉加寬，越大臉頰越圓。
- `skull.scale.set(1.04, 0.96, 0.94)` 控制寬、高、深。
- 頭位置 `head.position.set(0, 0.95, 0.02)`；太高與身體分開，
  太低會壓扁脖子。改臉寬時一起檢查眼睛、腮紅是否浮出或埋進臉。

### 5.3 斑紋顏色
搜尋 `function furTexture`。斑紋畫在毛皮貼圖上，不是凸起球體。
- 大斑 `#c9b6f0`、深斑 `#b79ced`、小斑 `#d9cdf6`
- 肚肚 `#fdf6ff`、毛底漸層 `#ffffff` 到 `#fdf1e4`
- `furBlob(g,x,y,rx,ry,color,alpha,seed)`：x/y 是貼圖位置，
  rx/ry 是斑紋寬高，alpha 是不透明度；球體 UV 約 x=128 正面、384 背面。
- 尾巴漸層搜尋 `tailTex`：0.86 處轉 `#cdbcf2`，尾尖 `#b79ced`。
- 右耳顏色變數 `patch` 目前 `#cdbcf2`。

### 5.4 牆面、地板、腰板顏色
牆紙／地板由收集到的表面家具決定，不是固定單色：
- 搜尋 `GAME_THEMES` 改主題 `pal`；`buildCatalog()` 產生 `base`、`accent`。
- 搜尋 `surfaceTexture` 改木板、花磚、圓點等圖案。
- 未選牆紙預設 `#f6e8cf`；未選地板預設 `#d9a86c`。

固定裝修搜尋 `buildRoomShell`：主房間腰板 `#a9c0a0`、閣樓腰板 `#b39a7d`、
木質收邊 `#c99a68`、踢腳板 `#fff3dd`、頂線 `#d9b57e`、
主房間底座 `#c99a68`、左牆色調 `#e6ded2`。
背景漸層搜尋 `bgGrad`，主房間由 `#fdf3e0` 到 `#e6c69c`。

### 5.5 光線強度
搜尋 `initRoom3D`，目前：
```js
scene.add(new THREE.HemisphereLight(0xfff4e0, 0xb08968, 0.42));
var sun = new THREE.DirectionalLight(0xffe3b8, 2.35);
var fill = new THREE.DirectionalLight(0xdcecfb, 0.42);
var rim = new THREE.DirectionalLight(0xffd9ae, 0.55);
renderer.toneMappingExposure = 0.99;
```
- 整體太暗：曝光 `0.99` 小幅提高到 `1.05`。
- 陽光不足：提高 sun 的 `2.35`；陰影太黑：提高 Hemisphere 或 fill 的 `0.42`。
- 太黃：sun 顏色 `0xffe3b8` 往白色調。
- 吊燈等局部光搜尋 `addPointLight`，最後兩數是強度與距離。
不要所有燈一起拉高，粉彩很容易洗白。

### 5.6 家具價格
搜尋 `GAME_ARCH`，格式：
```js
["bed", "床", "big", 3, 2, 1, 620, ["原木", "雲朵", "星空"]]
```
依序是 key、名稱、分類、每主題件數、寬、深、基礎價、款式名。
目前床 620、沙發 560、盆栽 150、蠟燭 60。
實際售價在 `buildCatalog()` 再乘款式倍率 `[1,1.3,1.65,2.1]` 與
稀有度倍率（三星 1.7、二星 1.25）。牆紙基礎 `170 + vi*22`、
地板基礎 `210 + vi*24`，也乘稀有度。改價不影響已擁有家具。

### 5.7 記帳獎勵與每日任務
搜尋 `gameRewardForTx`，目前支出 +12 金幣 +1 券、收入 +18 +1、
轉帳 +6；每天最多前 8 筆新紀錄有獎勵。
搜尋 `dailyTasks`，目前獎勵：記支出 20、記滿 3 筆 30+1 券、
忍住飲料 40、今日達標 40、摸摸芋圓 15、本月結餘為正 50+1 券。
不要隨意改任務 `id`，`tasksClaimed` 用它記錄是否領過；
新增任務要給唯一新 id。

### 5.8 房間門檻與容量
搜尋 `GAME_ROOMS`：
| 房間 | 容量 cap | 資產門檻 assetsGoal | 金幣擴建 coinCost |
| --- | ---: | ---: | ---: |
| 主房間 | 26 | 0 | 0 |
| 二樓閣樓 | 30 | 30,000 | 3,000 |
| 戶外庭院 | 34 | 100,000 | 8,000 |
門檻以 TWD 為基準再換算帳本幣別；改門檻不會收回已解鎖房間。

### 5.9 主題配色
搜尋 `GAME_THEMES`，每個 `pal` 五色大致是：
主色、淺色／布面、點綴色、深色／木色、很淺的背景色。
`buildCatalog()` 輪換五色產生款式；改配色會影響該主題全部家具、
牆紙與地板顯示，不影響擁有數量與擺放。

## 6. Three.js 座標與擴充

### 6.1 座標方向
- `x` 左右，正 x 往右；`y` 上下，正 y 往上，地板約 y=0。
- `z` 前後，正 z 往鏡頭／前方，負 z 往後牆。
- 旋轉單位是弧度，90 度為 `Math.PI / 2`。
- `put(parent,child,x,y,z,rx,ry,rz)` 放物件並設位置／旋轉。
- 常用造型：`rbox3` 圓角盒、`box3` 盒、`cyl3` 圓柱、`sph3` 球；
  `wbox3` 木紋、`fbox3` 布紋、`kbox3` 針織材質圓角盒。

### 6.2 格子座標換算
地板 8×8 格；存檔 `entry.x`、`entry.y` 是佔地左上角，不是中心。
```js
function gridToWorld(gx, gy) { return { x: gx - 4, z: gy - 4 }; }
```
家具中心要先加半個佔地：
`gridToWorld(entry.x + fw/2, entry.y + fd/2)`。
旋轉 90／270 度時 `effSize()` 交換寬深。
牆面家具用 `wall`（0 後牆、1 左牆）與 `slot`（0–3），
位置由 `wallSlotWorld(wall,slot)` 決定。貓咪邏輯位置也是格子座標，
再由 `syncCat3D()` 換成世界座標。

### 6.3 新增一種家具造型
以新增 `readingnook` 閱讀角為例，至少同步改四處：
1. `GAME_ARCH` 最後加
   `["readingnook","閱讀角","med",2,1,1,360,["原木","布面"]]`。
2. `PAINT` 加 `readingnook:function(c,v){...}` 回傳 SVG，
   否則縮圖與 2D 備援缺圖。
3. `BUILD3` 加 `readingnook:function(c,v,it){...}` 建立並回傳
   `THREE.Group`，原點放佔地中心地面。
4. 檢查名稱、價格、佔地、碰撞、長按、旋轉、收回。

注意：
- 目前每主題 100 件：牆紙 8 + 地板 8 + 家具展開 84；新增會超過 1,000，
  圖鑑文案與套裝里程碑可能要一起改。
- 新原型加在最後；插中間會改變後面家具稀有度雜湊與價格。
- `count` 目前最多 4，因價格倍率陣列只有四值；超過要先擴充公式。
- `labels` 數量至少等於 `count`，否則名稱出現 `undefined`。
- `cat:"wall"` 寬深通常 0、0 並用牆面 slot；地面家具給正確 fw/fd。
- BUILD3 找不到造型時會顯示方盒，通常代表 key 拼錯或漏加 builder。

### 6.4 新增主題
在 `GAME_THEMES` 最後加物件，`name`、`short`、`desc`、`wish`、`pal` 五色齊全。
- 新主題自動多 100 件，總數變 1,100。
- `wishInfo()` 目前 `% 10` 輪替願望；新增後改 `% GAME_THEMES.length`。
- 套裝里程碑在 `checkThemeBonus()`，目前 25／50／75／100 件。
- 加在最後，舊家具主題編號才不變。
- 特殊名稱可在 `GAME_NAME_OVERRIDE` 用 `"主題編號_arch_款式編號"` 指定。

### 6.5 鏡頭與長按參數
搜尋 `initRoom3D`、`bindRoom3DPointer`：
- 俯角 `pol:1.05`；左右角依寬高比選 `0.4` 或 `0.57`。
- 縮放距離 `radiusT` 限制 8–52；左右角 `azT` 限制 0.02–1.18。
- 上下角 `polT` 限制 0.72–1.28；平移 x/z 限制 -4.2–4.2，y 限制 0.1–3.4。
- 全貌留白由 `roomFrameRadius()` 計算；想留白更多要改該函式入鏡比例，
  只改初始 `radius:32` 沒用，取景會重算。
- 長按時間搜尋 `},450);`，目前 450 毫秒。
- 圓形選單大小／透明度搜尋 CSS `.radial-menu`、`.rbtn`。

## 7. 改完驗證清單
- [ ] 本機預覽能開、沒有空白頁，Console 沒有新紅色錯誤。
- [ ] 記支出、收入、轉帳各一筆，金額／分類／帳戶正確。
- [ ] 重新整理後三筆都還在。
- [ ] 行事曆色點正確：綠收入、紅支出、灰轉帳。
- [ ] 月／年度／歷年圖表合理，大類別可展開小類別。
- [ ] 帳戶明細每筆後餘額能回推到期初。
- [ ] 小份天天 CSV 測預覽、重複判重、0 元紀錄。
- [ ] 無大類別的分類進「未分類」，不自己變大類別。
- [ ] 小屋開啟、芋圓走動，餵飯／喝水／摸摸／玩耍正常。
- [ ] 長按家具出圓形選單；上下左右、90 度旋轉、收回、完成可用。
- [ ] 拖家具、雙指縮放／平移、回正面可用。
- [ ] 商店、圖鑑、任務、切換地點可開，數量與價格合理。
- [ ] 手機約 390px 寬無橫向溢出，下方快捷列不擋內容。
- [ ] 匯出 JSON 後能在測試環境匯入，資料相同。
- [ ] 改 Drive 時確認衝突提示、手動上傳／下載沒被跳過。

改存檔格式時額外測：匯入改版前 JSON、舊分類／帳戶／交易／家具都還在，
再重整一次沒有被空白覆寫。

## 8. 發佈到 GitHub Pages

### 8.1 Git 指令
```bash
git status
git diff --stat
git add index.html DEV-GUIDE.md
git commit -m "Describe the change"
git push
```
只改程式時 `git add index.html` 即可。不要把 JSON 備份、正式 CSV
或個人資料 commit 進公開倉庫。

### 8.2 GitHub 網頁上傳
開啟 `sweetsea115/fish-money-book` → `Add file` → `Upload files`，
上傳同名 `index.html` 覆蓋舊檔，填 commit 說明確認；
要更新指南就一起上傳 `DEV-GUIDE.md`。

### 8.3 等更新與清快取
Push 後等約 1–3 分鐘再開正式網址。仍是舊版時強制重新整理：
Windows `Ctrl+F5`、macOS `Cmd+Shift+R`；手機可關分頁重開，
或暫時在網址後加 `?v=日期時間` 測試。commit 已更新但 Pages 未更新時，
先等部署，不要連續重複 push。

### 8.4 改壞還原
- 本機 Git：`git log --oneline` 找上一版後還原。
- GitHub 網頁：從 commit 歷史下載上一版 `index.html` 再上傳覆蓋。
- 資料出問題：先停止記帳並保留現況，再用改版前 JSON 還原；
  不確定哪份較新時，不要反覆按 Drive 上傳／下載。

## 9. 建議打磨順序
1. 主題配色、背景、腰板顏色
2. 光線與曝光
3. 芋圓尾巴、耳朵、斑紋
4. 家具價格、任務獎勵、房間門檻
5. 既有家具 builder 細節
6. 新增家具造型或主題
7. 分類、帳戶、CSV、存檔、Drive 邏輯

前四類通常只改數字或顏色；最後一類牽涉正式資料，
一定要先備份並用測試資料跑完驗證清單再發佈。

---

# Design Guideline（設計規範）

2027-01-01 整理。改版前先讀這章；與舊章節衝突時以本章與現行程式為準
（例如擴建已改純金幣購買、介面圖示已改 inline SVG、借貸已改名信用）。

## 10. 設計原則

- **介面做減法**：不要無關工具列、多餘按鈕或數字徽章；每個動作只有一個
  主要位置，其他頁面頂多顯示狀態（例：小屋與任務不互跳、帳戶頁無轉帳按鈕）。
- **手機優先、一屏完成**：記一筆手機一屏；常用操作靠近拇指
  （下方主要列、次列固定在主列上方、懸浮加號）；行事曆一頁式看得到當日明細。
- **版面不跳動**：展開、儲存、購買、切頁、開彈窗後停在原位置；
  鏡頭與捲動不重置；提示不擋點擊；清單長度不推擠主要操作。
- **同一功能一個入口**：能收進一個入口分層就不要為每個對象各開一個
  （例：信用只開一個帳戶、裡面依人分列；設定拆子頁但入口只有設定）。
- **邊界資料不丟棄**：0 元紀錄照常保存；沒有歸屬的分類放「未分類」，
  不要替它發明身分；匯入先預覽、判重、說明無法匯入原因。
- **資料自己握著**：程式放使用者 GitHub、資料存本機並可同步使用者自己的
  Google Drive；存檔修復出錯絕不能丟整份資料（雙份保存、保留原始內容）。
- **獎勵自己賺**：匯入的既有紀錄不算任務、不送金幣；
  長期目標不要設得一碰就到（擴建純金幣購買，不用存錢達標）。
- **芋圓形象**：胖胖毛毛、圓潤立體、大頭小身體；斑紋平貼毛皮不可凸起；
  耳朵貼合臉、臉下半圓、身體不分兩截、不要耳根多一團或小耳朵；
  尾巴貼合身體、放背後正中間。修芋圓先做減法，不要用加細節救比例。

## 11. 視覺規範

- **介面圖示一律手寫 inline SVG**：放在 `04-ui.js` 的 `ICONS`，
  `icon("名稱")` 統一取用；規格 24 viewBox、`stroke="currentColor"`、
  線寬 2、圓角線端，顏色跟著按鈕文字與主題走，離線可顯示。
  不要再引入 Tabler 等圖示 CDN。例外保留 emoji：
  使用者可選的分類／帳戶／帳本圖示、芋圓對話與 toast 表情、原生下拉符號。
- **主題色**：6 個預設主題＋自訂主色＋跟隨系統／淺色／深色，
  套用背景、卡片、按鈕、導覽、圖表；小屋 3D 不受主題影響。
- **「？」hint**：設定／編輯表單的說明與範例收進欄位標題後的小「？」
  （一般欄位 13px、緊湊欄位 11px、保留隱形觸控範圍），
  點按約 0.3 秒淡入浮層，再點／點外面／捲動／Esc 關閉；
  不用說明小字佔版面，placeholder 範例保留在輸入框內。
- **膠囊按鈕**：同層級入口切換用膠囊式按鈕
  （商店木工店／扭蛋機／家具商店、家具主題／類型切換、次選單）。
- **表格對齊**：標題列與輸入框固定同高、同列欄位上下對齊；
  單欄欄位滿版寬；手機列表資訊分行，不擠字（例：週期收支列表）。
- **小屋取景**：預設看得到整個房間全貌、四周留約 7% 空白；
  房間佔手機畫面六成以上；圓形選單縮小半透明不擋家具。

## 12. 互動規範

- **長按移動家具**：長按約 0.45 秒進入移動（進度圈、家具浮起），
  圓形選單上下左右／90 度旋轉／收回／完成／取消；
  進入編輯深複製快照、重複長按同一件不覆蓋快照，
  取消回原位置角度、新擺放取消收回背包；編輯時下方只剩空白、取消、完成。
- **左滑複製／刪除**：明細每筆左滑露出複製／刪除
  （行事曆、帳戶、圖表小類別明細一致）；刪除有確認；
  股票交割紀錄擋下並提示去投資頁。
- **計算機彈窗**：金額欄位一律唯讀＋不叫手機內建鍵盤，
  點金額或計算機圖示跳上層小視窗，OK 帶回結果、取消不改原值；
  計算機保留 . 在左 0 在右、= 快速計算、算式預覽。
  拆帳各列、預算、週期、信用、投資金額欄位都適用。
- **彈窗捲動不穿透**：彈窗標題固定、清單獨立捲動，
  背景鎖定捲動並加 overscroll-behavior。
- **搜尋不打斷輸入**：搜尋只更新結果區，中文組字中不重繪。
- **自動補齊不重複**：週期收支與信用計畫到期（或提前天數到）開啟程式補齊，
  紀錄日期用到期日、防重複；刪掉自動產生的那期不補回。
- **先展示再推送**：改東西先在記帳本 Space 展示，Chen 確認後才推 GitHub；
  每次推送前先問核准，推完抓公開網址逐檔比對確認新版。

## 13. 程式結構補充

- 多檔案載入順序不能調換：01-core（存檔、分類、餘額，freshGame／ensureGame
  不要搬走）→ 02 信用 → 03 投資 → 04 UI → 05 小屋 → 06 小屋 3D →
  07 各頁 → 08 編輯器 → 09 匯入匯出 → 10 Drive → 11 事件啟動。
- `sw.js` 必須留在倉庫根目錄（放進 `assets/` 會失效）；
  改版 bump 快取版本；Drive／登入／匯率 API 不進快取。
- 存檔相容：新增欄位給預設值、舊存檔在 `parseStoredState()`／`ensureGame()`
  一次性遷移並用旗標防重跑（例：窗戶家具 `decorV`）；
  底層 type 值不因顯示改名而變（信用仍為 `loan`）。
- 本機雙份保存：localStorage＋IndexedDB 鏡像，開啟還原較新一份；
  儲存寫完讀回驗證，失敗要顯示、不能被成功訊息蓋掉。
- 拆帳資料以單筆內含 `splits` 陣列實作：圖表／預算依拆分列、
  餘額依各列帳戶、明細一筆總額整筆編輯，CSV 匯出展開多列。

## 版面原則（2027-01-02）

- 畫面上不放說明書式長說明段落，會壓縮內容空間；
  需要說明收進標題後小「？」hint，完整操作說明寫 OPERATION.md。
- 空狀態文案一句即可；數字、狀態、芋圓台詞保留。
- 旅遊帳戶／旅遊模式／信用多幣別／多列代墊的資料欄位見 01-core、02-loans；
  待結算刷卡結算前不進圖表與信用卡餘額。

## 月結小報告（2027-01-02）

- 待處理收件匣已於 2027-01-02 晚間依 Chen 要求整組移除，待結算／待退稅／代墊在各自帳戶頁處理；帳戶排序為編輯模式拖曳把手（28px），不再用上下箭頭。
- 月結小報告在圖表月頁頂部，依統計期別（月開始日）計算；行事曆本身固定自然月。
- 跨頁跳轉需記來源，返回鍵回到來源頁（如旅遊帳戶 → 信用 → 返回旅遊帳戶）。

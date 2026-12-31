"use strict";
/* ============================================================
   assets/js/10-drive.js（10/11）— Google Drive 同步：OAuth、自動/定時上傳、衝突處理。
   載入順序就是檔名編號順序，不要調換；全部檔案共用全域變數。
   ============================================================ */
/* ---------------- Google Drive sync ---------------- */
var accessToken=null,tokenExpiry=0,tokenClient=null;
var syncBusy=false,syncError="",pendingRemote=null;
var syncDebounce=null,intervalTimer=null;
function scheduleSync(){
  updateSyncPill();
  if(state.settings.syncMode!=="auto")return;
  if(!accessToken||!state.settings.dirty)return;
  clearTimeout(syncDebounce);
  syncDebounce=setTimeout(function(){uploadToDrive({})},1500);
}
function restartIntervalTimer(){
  clearInterval(intervalTimer);
  if(state.settings.syncMode==="interval"){
    intervalTimer=setInterval(function(){
      if(accessToken&&state.settings.dirty)uploadToDrive({});
    },Math.max(1,state.settings.intervalMin)*60000);
  }
}
function driveFetch(url,options){
  options=options||{};
  options.headers=Object.assign({},options.headers||{},{Authorization:"Bearer "+accessToken});
  return fetch(url,options).then(function(r){
    if(r.status===401){
      accessToken=null;tokenExpiry=0;
      throw new Error("Google 登入已過期，請重新連接");
    }
    if(!r.ok){
      return r.text().then(function(t){
        var msg="Drive 請求失敗（HTTP "+r.status+"）";
        try{var j=JSON.parse(t);if(j.error&&j.error.message)msg=j.error.message}catch(e){}
        var err=new Error(msg);err.status=r.status;throw err;
      });
    }
    return r;
  });
}
function findDriveFile(){
  var q=encodeURIComponent("name='"+DRIVE_FILE_NAME+"' and trashed=false");
  return driveFetch("https://www.googleapis.com/drive/v3/files?q="+q+"&spaces=drive&fields=files(id,name,modifiedTime,size)&pageSize=10&orderBy=modifiedTime desc")
    .then(function(r){return r.json()})
    .then(function(j){return (j.files&&j.files[0])||null});
}
function downloadDriveFile(fileId){
  return driveFetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(fileId)+"?alt=media")
    .then(function(r){return r.json()});
}
function markSynced(modifiedTime){
  state.settings.dirty=false;
  state.settings.lastSyncAt=Date.now();
  state.settings.lastSyncedUpdatedAt=state.updatedAt;
  if(modifiedTime)state.settings.lastDriveModifiedTime=modifiedTime;
  syncError="";
  saveLocal();updateSyncPill();
}
function showConflict(remote){
  pendingRemote=remote;
  var localCount=state.transactions.length;
  var remoteCount=(remote.transactions||[]).length;
  openModal("<h2>"+icon("alert","ic-alert")+" 雲端與本機都有變更</h2>"+
    "<p style=\"line-height:1.7\">雲端那份（"+remoteCount+" 筆紀錄，更新於 "+esc(fmtTime(remote.updatedAt))+
    "）和這台裝置（"+localCount+" 筆紀錄，更新於 "+esc(fmtTime(state.updatedAt))+
    "）不一樣，可能是另一台裝置先改過。請選要保留哪一份，另一份會被覆蓋。</p>"+
    '<div class="actions" style="flex-direction:column;align-items:stretch">'+
    '<button class="btn" data-action="conflict-remote">'+icon("download")+' 使用雲端那份（覆蓋本機）</button>'+
    '<button class="btn coral" data-action="conflict-local">'+icon("upload")+' 使用本機這份（覆蓋雲端）</button>'+
    '<button class="btn ghost" data-action="conflict-backup">先匯出本機 JSON 備份再決定</button>'+
    '<button class="btn ghost" data-action="close-modal">稍後再說</button></div>');
}
function uploadToDrive(opts){
  opts=opts||{};
  if(syncBusy)return Promise.resolve(false);
  if(!accessToken){
    if(opts.manual)toast("請先連接 Google Drive");
    return Promise.resolve(false);
  }
  if(Date.now()>tokenExpiry){
    accessToken=null;syncError="Google 登入已過期，請重新連接";
    updateSyncPill();if(ui.view==="sync")render();
    if(opts.manual)toast(syncError);
    return Promise.resolve(false);
  }
  if(!state.settings.dirty&&!opts.manual&&!opts.force)return Promise.resolve(true);
  syncBusy=true;syncError="";updateSyncPill();
  var fileId=state.settings.driveFileId;
  var checkRemote=fileId
    ?driveFetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(fileId)+"?fields=id,name,modifiedTime")
        .then(function(r){return r.json()})
        .catch(function(e){if(e.status===404)return null;throw e})
    :findDriveFile();
  return checkRemote.then(function(meta){
    if(meta&&meta.id)state.settings.driveFileId=meta.id;
    var remoteChanged=meta&&state.settings.lastDriveModifiedTime&&
      meta.modifiedTime!==state.settings.lastDriveModifiedTime;
    if(remoteChanged&&!opts.force){
      return downloadDriveFile(meta.id).then(function(remote){
        if(remote&&remote.updatedAt>state.settings.lastSyncedUpdatedAt&&remote.updatedAt!==state.updatedAt){
          syncBusy=false;updateSyncPill();showConflict(remote);
          return false;
        }
        state.settings.lastDriveModifiedTime=meta.modifiedTime;
        return doUpload(meta.id,opts);
      });
    }
    return doUpload(meta?meta.id:null,opts);
  }).catch(function(e){
    syncBusy=false;syncError=e.message||"同步失敗";
    updateSyncPill();if(ui.view==="sync")render();
    toast("雲端儲存失敗："+syncError);
    return false;
  });
}
function doUpload(fileId,opts){
  var payload=JSON.stringify(state);
  var req;
  if(fileId){
    req=driveFetch("https://www.googleapis.com/upload/drive/v3/files/"+encodeURIComponent(fileId)+"?uploadType=media&fields=id,modifiedTime",{
      method:"PATCH",headers:{"Content-Type":"application/json"},body:payload});
  }else{
    var boundary="fishmoneybook"+Date.now();
    var body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+
      JSON.stringify({name:DRIVE_FILE_NAME,mimeType:"application/json"})+
      "\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+
      "\r\n--"+boundary+"--";
    req=driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime",{
      method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body:body});
  }
  return req.then(function(r){return r.json()}).then(function(meta){
    state.settings.driveFileId=meta.id;
    syncBusy=false;
    markSynced(meta.modifiedTime);
    if(opts.manual)toast("已儲存到 Google Drive ☁️");
    if(ui.view==="sync")render();
    return true;
  });
}
function applyRemote(remote,modifiedTime){
  applyImportedState(remote,"已載入雲端帳本");
  markSynced(modifiedTime||state.settings.lastDriveModifiedTime);
  render();
}
function afterConnect(){
  syncBusy=true;syncError="";updateSyncPill();
  findDriveFile().then(function(meta){
    if(!meta){
      syncBusy=false;
      return uploadToDrive({manual:true,force:true}).then(function(){
        toast("已連接，帳本已建立在你的 Google Drive ☁️");
        if(ui.view==="sync")render();
      });
    }
    state.settings.driveFileId=meta.id;
    return downloadDriveFile(meta.id).then(function(remote){
      syncBusy=false;
      var localHasData=state.transactions.length>0||state.settings.lastSyncAt>0;
      if(!localHasData||(!state.settings.dirty&&remote.updatedAt>=state.updatedAt)){
        applyRemote(remote,meta.modifiedTime);
        toast("已連接並載入雲端帳本 ☁️");
      }else if(remote.updatedAt===state.updatedAt){
        markSynced(meta.modifiedTime);render();
        toast("已連接 Google Drive，資料是最新版 ☁️");
      }else{
        showConflict(remote);
      }
      if(ui.view==="sync"&&!pendingRemote)render();
    });
  }).catch(function(e){
    syncBusy=false;syncError=e.message||"連接失敗";
    updateSyncPill();if(ui.view==="sync")render();
    toast("連接失敗："+syncError);
  });
}
function connectDrive(){
  var clientId=(state.settings.clientId||"").trim();
  if(!clientId){
    toast("請先照下方步驟申請並貼上 OAuth Client ID");
    goto("sync");return;
  }
  if(!(window.google&&google.accounts&&google.accounts.oauth2)){
    syncError="Google 登入元件尚未載入（可能離線或被瀏覽器阻擋），請稍後再試；在 GitHub Pages 上開啟通常最穩定。";
    updateSyncPill();if(ui.view==="sync")render();toast(syncError);return;
  }
  try{
    tokenClient=google.accounts.oauth2.initTokenClient({
      client_id:clientId,
      scope:"https://www.googleapis.com/auth/drive.file",
      callback:function(resp){
        if(resp&&resp.access_token){
          accessToken=resp.access_token;
          tokenExpiry=Date.now()+((resp.expires_in||3600)-60)*1000;
          syncError="";updateSyncPill();
          afterConnect();
        }else{
          syncError="Google 授權未完成，請再試一次";
          updateSyncPill();if(ui.view==="sync")render();toast(syncError);
        }
      },
      error_callback:function(err){
        syncError="Google 登入視窗被阻擋或已取消。若在 App 內建瀏覽器開啟，請改用一般瀏覽器或 GitHub Pages 網址再試。";
        updateSyncPill();if(ui.view==="sync")render();toast(syncError);
      }
    });
    tokenClient.requestAccessToken({prompt:""});
  }catch(e){
    syncError="無法開啟 Google 登入："+e.message;
    updateSyncPill();toast(syncError);
  }
}
function disconnectDrive(){
  if(accessToken&&window.google&&google.accounts&&google.accounts.oauth2){
    try{google.accounts.oauth2.revoke(accessToken,function(){})}catch(e){}
  }
  accessToken=null;tokenExpiry=0;syncError="";
  updateSyncPill();render();toast("已中斷 Google Drive 連接（雲端檔案還在）");
}
function downloadFromDrive(){
  if(!accessToken){toast("請先連接 Google Drive");return}
  syncBusy=true;updateSyncPill();
  findDriveFile().then(function(meta){
    if(!meta)throw new Error("雲端還沒有帳本檔案，請先儲存一次");
    state.settings.driveFileId=meta.id;
    return downloadDriveFile(meta.id).then(function(remote){
      syncBusy=false;updateSyncPill();
      confirmModal("從雲端下載？",
        "雲端那份有 "+(remote.transactions||[]).length+" 筆紀錄（更新於 "+fmtTime(remote.updatedAt)+
        "），下載會覆蓋這台裝置目前的資料。","下載並覆蓋",function(){
          applyRemote(remote,meta.modifiedTime);
          toast("已從雲端下載 ☁️");
        });
    });
  }).catch(function(e){
    syncBusy=false;syncError=e.message;updateSyncPill();
    if(ui.view==="sync")render();toast(syncError);
  });
}


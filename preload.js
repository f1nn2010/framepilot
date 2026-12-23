const {contextBridge,ipcRenderer,webUtils}=require('electron');
contextBridge.exposeInMainWorld('studio',{
 call:(op,arg)=>ipcRenderer.invoke('command',op,arg),
 paths:files=>Array.from(files).map(f=>webUtils.getPathForFile(f)).filter(Boolean),
 onProgress:cb=>ipcRenderer.on('progress',(_,data)=>cb(data)),
});

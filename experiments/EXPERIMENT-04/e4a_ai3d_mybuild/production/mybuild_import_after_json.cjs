const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const spec='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const msgs=[]; p.on('console',m=>{const t=m.text(); if(!/WebGL|GPU stall/.test(t))msgs.push(m.type()+' '+t.slice(0,200));});
  p.on('pageerror',e=>msgs.push('PAGEERROR '+String(e).slice(0,400)));
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.waitForTimeout(500);
  let inp=p.locator('#file');
  await inp.setInputFiles(spec);
  await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000}).catch(e=>console.log('wait spec err',String(e).slice(0,200)));
  await p.waitForTimeout(2500);
  const before=await p.evaluate(()=>({
    loaded:!!window.__venaSpec, title:document.title,
    specName:window.__venaSpec && (window.__venaSpec.项目名||window.__venaSpec.名称||window.__venaSpec.项目||Object.keys(window.__venaSpec).slice(0,10)),
    globals:{vena:typeof window.__vena, venaKeys:window.__vena?Object.keys(window.__vena).slice(0,30):null, specKeys:window.__venaSpec?Object.keys(window.__venaSpec).slice(0,25):null},
    totalProps:window.__venaSpec?JSON.stringify(window.__venaSpec).length:null,
    ui:(document.body.innerText||'').slice(0,800)
  }));
  console.log('BEFORE',JSON.stringify(before).slice(0,3000));
  await p.screenshot({path:path.join(root,'evidence/mybuild_03_json_loaded.png')});

  // reload file input to import GLB as prop
  await inp.setInputFiles(luma);
  await p.waitForTimeout(5000);
  const after=await p.evaluate(()=>{
    const s=window.__venaSpec; let glbs=[];
    const walk=(loc,arr)=>{(arr||[]).forEach(r=>{ if(r&&r.类型==='GLB模型'||r&&r.数据&&r.数据.base64) glbs.push({loc,id:r.id,name:r.名称,类型:r.类型,位置:r.位置,旋转:r.旋转,参数:r.参数,dataLen:r.数据&&r.数据.base64&&r.数据.base64.length}); });};
    walk('园区',s&&s.园区&&s.园区.摆件);
    for(const bid of Object.keys(s&&s.建筑||{})){const b=s.建筑[bid]; walk('建筑:'+bid,(b.摆件)||[]); for(const f of (b.楼层||[])){walk('楼层',f.摆件||[]); for(const r of (f.房间||[]))walk('房间',r.摆件||[]);}}
    let grp=null; try{grp=window.__vena&&window.__vena.getObjectByName?window.__vena.getObjectByName('摆件'):null;}catch(e){}
    let last=null;
    if(grp&&grp.children&&grp.children.length){let g=grp.children[grp.children.length-1]; last={type:g.type,name:g.name,children:g.children.length,meshChildren:g.children.filter(x=>x.isMesh).length,userData:g.userData};}
    // show DOM messages/text after import
    const txt=(document.body.innerText||'');
    return {glbRecords:glbs.slice(-4), glbCount:glbs.length, gName:grp&&grp.name,gChildren:grp&&grp.children.length,last:last, mentions:tips(txt), hasImportToast:/已导入 GLB 摆件/.test(txt), size:JSON.stringify(s).length};
    function tips(t){return t.split('\n').filter(x=>/GLB|摆件|导入|错误|失败/.test(x)).slice(0,12);}
  });
  console.log('AFTER',JSON.stringify(after).slice(0,5000));
  console.log('MSGS',JSON.stringify(msgs.slice(-30)).slice(0,4000));
  await p.screenshot({path:path.join(root,'evidence/mybuild_04_luma_imported_as_prop.png')});
  await b.close();
})();

const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path'); const fs=require('fs'); const crypto=require('crypto');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const specPath='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const logs=[]; p.on('console',m=>{const t=m.text(); if(!/WebGL|GPU stall/.test(t)) logs.push(m.type()+' '+t.slice(0,180));});
  p.on('pageerror',e=>logs.push('PAGEERROR '+String(e).slice(0,400)));
  const t0=Date.now();
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.locator('#file').setInputFiles(specPath);
  await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000});
  await p.waitForTimeout(700);
  const tJson=Date.now()-t0;
  await p.locator('#file').setInputFiles(luma);
  try { await p.waitForFunction(()=>JSON.stringify(window.__venaSpec||{}).includes('luma_open'),{timeout:60000}); }
  catch(e) { console.log('WAIT_LUMA_IMPORT_TIMEOUT',String(e).slice(0,300)); }
  await p.waitForTimeout(1200);
  const lid=await p.evaluate(()=>{ const s=window.__venaSpec; let r=null; const scan=arr=>{for(const x of arr||[]) if(x.名称==='luma_open') r=x;}; scan(s.园区&&s.园区.摆件); for(const b of Object.values(s.建筑||{})){scan(b.摆件);for(const f of b.楼层||[]){scan(f.摆件);for(const rm of f.房间||[])scan(rm.摆件);}} window.__lumaId=r&&r.id; return window.__lumaId; });
  console.log('LUMA_ID',lid);
  try { await p.waitForFunction(()=>{let n=0;window.__vena.scene.traverse(o=>{if(o.isMesh&&o.userData&&o.userData.propId===window.__lumaId)n++;});return n>0;},{timeout:30000}); }
  catch(e) { console.log('WAIT_LUMA_MESH_TIMEOUT',String(e).slice(0,300)); }
  await p.waitForTimeout(300);
  const tImport=Date.now()-t0;
  console.log('TIMES',JSON.stringify({loadAndJsonMs:tJson,afterImportMs:tImport}));

  // Locate LUMA meshes, view it close-up, and try an actual page mouse click on it.
  let info=await p.evaluate(()=>{
    const E=window.__vena, T=window.THREE; const ms=[];
    E.scene.traverse(o=>{ if(o.isMesh&&o.userData&&o.userData.propId===window.__lumaId) ms.push(o); });
    let box=new T.Box3();
    for(const m of ms){m.updateWorldMatrix(true,false); box.expandByObject(m);}
    const c=box.getCenter(new T.Vector3()), s=box.getSize(new T.Vector3());
    E.setView([c.x+2.6,c.y+2.0,c.z+4.2],[c.x,c.y,c.z]);
    window.__lumaInfo={count:ms.length,center:c.toArray(),size:s.toArray()};
    return {count:ms.length,center:c.toArray(),size:s.toArray(),vis:ms.map(m=>m.visible).slice(0,5)};
  });
  console.log('LUMA_MESHES',JSON.stringify(info));
  await p.waitForTimeout(900);
  await p.screenshot({path:path.join(root,'evidence/mybuild_05_luma_closeup.png')});
  let xy=await p.evaluate(()=>{
    const E=window.__vena,T=window.THREE; const c=new T.Vector3(...window.__lumaInfo.center); c.project(E.camera);
    return {x:(c.x+1)/2*innerWidth,y:(1-c.y)/2*innerHeight,ndc:[c.x,c.y,c.z],cam:E.camera.position.toArray()};
  });
  console.log('CLICK_XY',JSON.stringify(xy));
  await p.mouse.click(xy.x,xy.y);
  await p.waitForTimeout(500);
  let sel=await p.evaluate(()=>window.__vena.selectedProp?JSON.parse(JSON.stringify(window.__vena.selectedProp)):null);
  console.log('SELECTED',JSON.stringify(sel));
  if(!sel) {
    let alt=await p.evaluate(({x,y})=>window.__vena.clickAt(x,y),xy);
    await p.waitForTimeout(400);
    sel=await p.evaluate(()=>window.__vena.selectedProp?JSON.parse(JSON.stringify(window.__vena.selectedProp)):null);
    console.log('SELECTED_AFTER_HOOK',JSON.stringify(alt),JSON.stringify(sel));
  }
  const fields=await p.evaluate(()=>[...document.querySelectorAll('[data-kind="propnum"]')].map(x=>({field:x.dataset.field,value:x.value})).filter(x=>/目标尺寸|^x$|^y$|^z$|^rot$/.test(x.field)));
  console.log('EDIT_FIELDS',JSON.stringify(fields));
  await p.screenshot({path:path.join(root,'evidence/mybuild_06_luma_selected_panel.png')});
  if(fields.length && !(await p.locator('[data-kind="propnum"][data-field="参数.目标尺寸_m"]').first().isVisible())){
    try { await p.getByText(/选中摆件\s*·/).first().click(); await p.waitForTimeout(300); }
    catch(e) { console.log('EXPAND_PROP_PANEL_ERR',String(e).slice(0,200)); }
  }
  console.log('FIELDS_VISIBLE',await p.locator('[data-kind="propnum"][data-field="参数.目标尺寸_m"]').first().isVisible().catch(()=>false));
  await p.screenshot({path:path.join(root,'evidence/mybuild_06b_luma_selected_expanded.png')});

  async function setField(field,val){
    let loc=p.locator(`[data-kind="propnum"][data-field="${field}"]`).first();
    if(await loc.count()===0){console.log('NOFIELD',field);return false;}
    await loc.fill(String(val)); await loc.press('Enter'); await p.waitForTimeout(800);
    let v=await p.evaluate(()=>{
      const s=window.__venaSpec; let r=null;
      const scan=arr=>{for(const x of arr||[]) if(x.名称==='luma_open') r=x;};
      scan(s.园区&&s.园区.摆件);
      for(const b of Object.values(s.建筑||{})){
        scan(b.摆件);
        for(const f of b.楼层||[]){
          scan(f.摆件);
          for(const rm of f.房间||[]) scan(rm.摆件);
        }
      }
      return r;
    });
    console.log('SET',field,val,'=>',JSON.stringify(v&&({target:v.参数&&v.参数.目标尺寸_m,x:v.位置&&v.位置[0],y:v.位置&&v.位置[1],z:v.位置&&v.位置[2],rot:v.旋转})));
    return true;
  }
  let rec0=await p.evaluate(()=>{let s=window.__venaSpec;for(const x of (s.园区&&s.园区.摆件)||[])if(x.名称==='luma_open')return JSON.parse(JSON.stringify({参数:x.参数,位置:x.位置,旋转:x.旋转}));return null;});
  console.log('REC_BEFORE',JSON.stringify(rec0));
  if(sel){
    await setField('参数.目标尺寸_m',2.0);
    await setField('x',-8);
    await setField('rot',30);
    await p.screenshot({path:path.join(root,'evidence/mybuild_07_luma_after_edits.png')});
    // Undo via the real UI button (#btn-undo), then read rotation.
    const undoBtn=p.locator('#btn-undo');
    console.log('UNDO_BTN_COUNT',await undoBtn.count());
    if(await undoBtn.count()) { await undoBtn.click(); await p.waitForTimeout(600); }
    let afterUndo=await p.evaluate(()=>{let s=window.__venaSpec;for(const x of (s.园区&&s.园区.摆件)||[])if(x.名称==='luma_open')return JSON.parse(JSON.stringify({参数:x.参数,位置:x.位置,旋转:x.旋转}));return null;});
    console.log('REC_AFTER_UNDO',JSON.stringify(afterUndo));
    // Try natural language about LUMA in prop command field (if present, may switch to prop-level)
    const cmd=p.locator('#prop-cmd');
    console.log('CMD_COUNT',await cmd.count());
    if(await cmd.count() && !(await cmd.isVisible())){
      try { await p.getByText(/自然语言批量生成/).first().click(); await p.waitForTimeout(300); } catch(e) {}
    }
    if(await cmd.count()){
      await cmd.fill('把 luma_open 放大到2米并移到桌面上'); await cmd.press('Enter'); await p.waitForTimeout(800);
      console.log('NLP_TOAST',JSON.stringify(await p.locator('.toast').allTextContents().catch(()=>[])).slice(0,600));
      const txt=(await p.locator('body').innerText()).split('\n').filter(x=>/识别|未能|命令|luma/i.test(x)).slice(-10);
      console.log('NLP_TEXT',JSON.stringify(txt).slice(0,800));
    }
  }
  // Save the edited/undo-final MyBuild spec for cooperation analysis (read-only export of project state).
  const spec=await p.evaluate(()=>window.__venaSpec);
  fs.writeFileSync(path.join(root,'evidence/mybuild_luma_loaded_edited_spec.json'),JSON.stringify(spec));
  console.log('SPEC_SAVED_BYTES',fs.statSync(path.join(root,'evidence/mybuild_luma_loaded_edited_spec.json')).size);
  // Check embedded LUMA base64 equals original GLB bytes hash.
  const shas=await p.evaluate(async()=>{
    let rec; const s=window.__venaSpec;
    const scan=arr=>{for(const x of arr||[])if(x.名称==='luma_open')rec=x;};
    scan(s.园区&&s.园区.摆件); for(const b of Object.values(s.建筑||{})){scan(b.摆件);for(const f of b.楼层||[]){scan(f.摆件);for(const r of f.房间||[])scan(r.摆件);}}
    const b64=rec&&rec.数据&&rec.数据.base64; if(!b64)return null;
    const raw=atob(b64); const a=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);
    const h=await crypto.subtle.digest('SHA-256',a);
    return {bytes:a.length,sha:[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join(''),head:[...a.slice(0,4)],hasMeshes:true};
  });
  console.log('EMBED_SHA',JSON.stringify(shas));
  console.log('ORIG_SHA',crypto.createHash('sha256').update(fs.readFileSync(luma)).digest('hex'),fs.statSync(luma).size);
  console.log('FINAL_LOGS',JSON.stringify(logs.slice(-15)).slice(0,2000));
  await b.close();
})();

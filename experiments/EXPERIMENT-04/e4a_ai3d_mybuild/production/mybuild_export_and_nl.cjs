const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path'); const fs=require('fs');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const specPath='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,400))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,400));});
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.locator('#file').setInputFiles(specPath);
  await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000});
  await p.locator('#file').setInputFiles(luma);
  await p.waitForFunction(()=>JSON.stringify(window.__venaSpec||{}).includes('luma_open'),{timeout:60000});
  await p.waitForFunction(()=>{let n=0;window.__vena.scene.traverse(o=>{if(o.isMesh&&o.userData&&o.userData.propId&&window.__vena.spec&&JSON.stringify(window.__venaSpec).includes('luma_open'))n++;}); return n>0;},{timeout:30000}).catch(()=>{});
  await p.waitForTimeout(1200);
  let bid=await p.evaluate(()=>{let s=window.__venaSpec;let r=(s.园区.摆件||[]).find(x=>x.名称==='luma_open');return r&&r.id;});
  console.log('LUMA_ID',bid);
  // test natural-language compliance on supported generator vs unsupported imported GLB
  const nl=await p.evaluate(async()=>{
    const out={};
    out.beforePropCount=window.__vena.propCount();
    out.bad=await window.__vena.runPropCommand('把 luma_open 放大到2米并移到桌面上');
    out.afterBadText=document.body.innerText.includes('未能识别摆件类型');
    out.good=await window.__vena.runPropCommand('放3棵树');
    out.afterGoodPropCount=window.__vena.propCount();
    return out;
  });
  console.log('NLP',JSON.stringify(nl));
  // Restore from accidental valid additions by loading JSON + luma again? No disk change.
  // Export actual full scene GLB through UI download button.
  const btn=p.locator('#btn-glb');
  console.log('GLB_BTN_COUNT',await btn.count());
  let dl=null;
  const t0=Date.now();
  try{
    const [d]=await Promise.all([p.waitForEvent('download',{timeout:240000}),btn.click()]);
    dl=d; const out=path.join(root,'evidence/mybuild_scene_export.glb');
    await dl.saveAs(out);
    console.log('GLB_EXPORT',JSON.stringify({ms:Date.now()-t0,name:dl.suggestedFilename(),bytes:fs.statSync(out).size,path:out}));
  }catch(e){console.log('GLB_EXPORT_ERR',String(e).slice(0,600),'ms',Date.now()-t0);}
  console.log('ERRS',JSON.stringify(errs.slice(-20)).slice(0,2500));
  await b.close();
})();

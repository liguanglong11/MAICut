const pw=require('/tmp/e03_pydeps/playwright/driver/package'); const path=require('path'); const fs=require('fs');
(async()=>{
  const root=path.resolve(__dirname,'..'); const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const specPath='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true});
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.locator('#file').setInputFiles(specPath); await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000}); await p.waitForTimeout(400);
  await p.locator('#file').setInputFiles(luma); await p.waitForFunction(()=>JSON.stringify(window.__venaSpec||{}).includes('luma_open'),{timeout:60000});
  await p.waitForFunction(()=>{let n=0;window.__vena.scene.traverse(o=>{if(o.isMesh&&o.userData&&o.userData.propId)n++;});return n>0;},{timeout:30000}).catch(()=>{}); await p.waitForTimeout(800);
  const cnt=await p.evaluate(()=>{const park=window.__venaSpec.园区.摆件||[];return {park:park.length,types:park.slice(-3).map(x=>x.类型),luma:park.filter(x=>x.名称==='luma_open').length};});
  console.log('CLEAN_CHECK',JSON.stringify(cnt));
  fs.writeFileSync(path.join(root,'evidence/mybuild_clean_loaded_spec.json'),JSON.stringify(await p.evaluate(()=>window.__venaSpec)));
  const t0=Date.now(); const [d]=await Promise.all([p.waitForEvent('download',{timeout:240000}),p.locator('#btn-glb').click()]);
  const out=path.join(root,'evidence/mybuild_scene_export_clean.glb'); await d.saveAs(out);
  console.log('CLEAN_EXPORT',JSON.stringify({ms:Date.now()-t0,bytes:fs.statSync(out).size,name:d.suggestedFilename()}));
  await b.close();
})();

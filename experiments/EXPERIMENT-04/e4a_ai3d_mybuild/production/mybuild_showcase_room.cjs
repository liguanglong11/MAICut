const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path');
(async()=>{
  const root=path.resolve(__dirname,'..'); const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const specPath='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1});
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.locator('#file').setInputFiles(specPath); await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000}); await p.waitForTimeout(500);
  await p.evaluate(()=>window.__vena.focusTo({level:'room',bid:'C',fidx:0,ridx:2})); await p.waitForTimeout(800);
  await p.locator('#file').setInputFiles(luma); await p.waitForFunction(()=>JSON.stringify(window.__venaSpec||{}).includes('luma_open'),{timeout:60000}); await p.waitForTimeout(5000);
  const pos=await p.evaluate(()=>{let s=window.__venaSpec;let r=(s.园区.建筑.C.楼层[0].房间[2].摆件||[]).find(x=>x.名称==='luma_open');return r&&{id:r.id,位置:r.位置,参数:r.参数}});
  console.log('LUMA',JSON.stringify(pos));
  if(pos){ const [x,y,z]=pos.位置; // MyBuild spec x,y,z -> Three (x,z,-y)
    await p.evaluate(({x,y,z})=>window.__vena.setView([x+0.8,1.45,(-y)+1.25],[x,0.9,(-y)]),{x,y,z});
    await p.waitForTimeout(1200);
    await p.screenshot({path:path.join(root,'evidence/mybuild_10_room_luma_closeup.png')});
    // toggle night through UI button if present
    try { await p.evaluate(()=>window.__vena.setNight(true)); await p.waitForTimeout(900); await p.screenshot({path:path.join(root,'evidence/mybuild_11_room_luma_night.png')}); console.log('NIGHT_HOOK_OK'); } catch(e) { console.log('NIGHT_HOOK_ERR',String(e).slice(0,200)); }
    // select via computed projection for optional evidence (click selected prop)
  }
  await b.close();
})();

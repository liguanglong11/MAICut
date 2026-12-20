const pw=require('/tmp/e03_pydeps/playwright/driver/package'); const path=require('path');
(async()=>{
  const root=path.resolve(__dirname,'..'); const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const specPath='/Users/wang/projects/3D建模/交接包/维纳乐园_园区规格.json';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1200,height:800}});
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.locator('#file').setInputFiles(specPath); await p.waitForFunction(()=>!!window.__venaSpec,{timeout:120000}); await p.waitForTimeout(500);
  for(const text of ['把 luma_open 放大到2米','把 luma_open 放大到2米并移到桌面上','放3棵树']){
    const r=await p.evaluate(async(text)=>{
      const before=new Set((window.__venaSpec.园区.摆件||[]).map(x=>x.id));
      const n=await window.__vena.runPropCommand(text);
      const added=(window.__venaSpec.园区.摆件||[]).filter(x=>!before.has(x.id)).map(x=>({名称:x.名称,类型:x.类型,位置:x.位置,参数:x.参数}));
      const tail=(document.body.innerText||'').split('\n').filter(x=>/识别|未能|摆件/.test(x)).slice(-5); return {text,n,added:added.slice(0,5),tail};
    },text);
    console.log(JSON.stringify(r).slice(0,1500));
  }
  await b.close();
})();

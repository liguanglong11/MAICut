const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path'); const fs=require('fs');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const mb='/Users/wang/projects/3D建模/交接包/MAIBuild.html';
  const luma='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb';
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  p.on('console',m=>console.log('CONSOLE',m.type(),m.text().slice(0,250)));
  p.on('pageerror',e=>console.log('PAGEERROR',String(e).slice(0,400)));
  await p.goto('file://'+mb,{waitUntil:'load',timeout:120000});
  await p.waitForTimeout(1500);
  console.log('TITLE',await p.title());
  console.log('BODY_TEXT', (await p.locator('body').innerText()).slice(0,2500));
  const dom=await p.evaluate(()=>({
    inputs:[...document.querySelectorAll('input')].map(x=>({id:x.id,type:x.type,accept:x.getAttribute('accept'),style:x.getAttribute('style'),value:x.value})).slice(0,30),
    buttons:[...document.querySelectorAll('button')].map(x=>({id:x.id,text:x.innerText.slice(0,60),title:x.title,disabled:x.disabled})).slice(0,80),
    selects:[...document.querySelectorAll('select')].map(x=>({id:x.id,options:[...x.options].map(o=>o.value).slice(0,15)})).slice(0,15),
    globals:Object.keys(window).filter(k=>/^(MB|mb|APP|app|state|scene|VIEW|viewer|__)/.test(k)).slice(0,80),
    loaderMessages:document.body.innerText.includes('错误')?document.body.innerText.slice(0,500):null
  }));
  console.log('DOM',JSON.stringify(dom).slice(0,6000));
  await p.screenshot({path:path.join(root,'evidence/mybuild_01_initial.png')});
  // Try the actual GLB import entry.
  const inp=p.locator('input[type=file]').first();
  console.log('INPUT_COUNT',await p.locator('input[type=file]').count());
  try {
    await inp.setInputFiles(luma);
    console.log('SET_INPUT_FILES_OK');
  } catch(e) { console.log('SET_INPUT_FILES_ERR',String(e).slice(0,500)); }
  await p.waitForTimeout(2500);
  const after=await p.evaluate(()=>({
    body:(document.body.innerText||'').slice(0,2500),
    toast:[...document.querySelectorAll('*')].filter(x=>x.children.length===0&&/错误|失败|成功|已导入|导入|GLB|glb|素材/.test(x.textContent||'')).slice(0,25).map(x=>(x.textContent||'').trim().slice(0,200)),
    inputs:[...document.querySelectorAll('input')].map(x=>({id:x.id,accept:x.getAttribute('accept'),value:x.value,hidden:x.offsetParent===null})).slice(0,20),
    canvasCount:document.querySelectorAll('canvas').length,
    globals:Object.keys(window).filter(k=>/^(MB|mb|APP|app|state|scene|VIEW|viewer|__)/.test(k)).slice(0,80)
  }));
  console.log('AFTER',JSON.stringify(after).slice(0,5000));
  await p.screenshot({path:path.join(root,'evidence/mybuild_02_after_glb_import.png')});
  await b.close();
})();

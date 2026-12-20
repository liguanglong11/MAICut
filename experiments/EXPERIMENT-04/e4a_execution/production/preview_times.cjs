const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path'), fs=require('fs');
const root=__dirname, out=path.join(root,'..','qa','timeline_previews'); fs.mkdirSync(out,{recursive:true});
const HT=[0.4,2.2,5.0,6.8,9.0,10.45,11.35,12.1,14.8,15.8,17.2,19.2,21.2,23.2,24.5];
const VT=[1.8,3.1,4.8,5.6,6.6,7.4,8.2,9.6,10.9,11.8,12.3,13.0,14.0,14.7];
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
 for (const [fmt,vert,ts] of [['h',false,HT],['v',true,VT]]){
  const page=await browser.newPage({viewport:vert?{width:1080,height:1920}:{width:1920,height:1080},deviceScaleFactor:1});
  page.on('pageerror',e=>console.log(fmt,'pageerr',e.message)); page.on('console',m=>{if(m.type()==='error') console.log(fmt,'err',m.text())});
  await page.goto('file://'+path.join(root,'scene.html')+'?format='+fmt); await page.waitForFunction('window.READY===true',{timeout:60000});
  for(const t of ts){ await page.evaluate(async t=>{window.renderAt(t); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},t); await page.screenshot({path:path.join(out,`${fmt}_${String(t).replace('.','_')}.jpg`),type:'jpeg',quality:90}); console.log(fmt,t); }
  await page.close();
 }
 await browser.close();
})();

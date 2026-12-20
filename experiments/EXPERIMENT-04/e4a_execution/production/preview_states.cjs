const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path');
const root=__dirname, out=path.join(root,'..','qa','previews'); require('fs').mkdirSync(out,{recursive:true});
const states=[
 ['h_folded', false,{openness:0,temp:0,light:.12,camPos:[1.55,1.12,4.0],camTarget:[.08,.34,0],fov:33}],
 ['h_mid', false,{openness:.55,temp:0,light:.55,camPos:[1.9,1.32,4.25],camTarget:[.12,.82,0],fov:35}],
 ['h_open_warm', false,{openness:1,temp:0,light:1,camPos:[1.9,1.38,4.45],camTarget:[.18,.88,0],fov:35}],
 ['h_open_natural', false,{openness:1,temp:1,light:1,camPos:[1.9,1.38,4.45],camTarget:[.18,.88,0],fov:35}],
 ['h_open_cool', false,{openness:1,temp:2,light:1,camPos:[1.9,1.38,4.45],camTarget:[.18,.88,0],fov:35}],
 ['v_open_warm', true,{openness:1,temp:0,light:1,camPos:[1.3,1.28,5.3],camTarget:[.15,.92,0],fov:34}],
 ['v_folded', true,{openness:0,temp:0,light:.12,camPos:[1.2,1.1,4.8],camTarget:[.08,.38,0],fov:33}],
];
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
 for (const [name,vert,s] of states){
  const page=await browser.newPage({viewport:vert?{width:1080,height:1920}:{width:1920,height:1080},deviceScaleFactor:1});
  page.on('console',m=>{ if(m.type()==='error') console.log(name,'consoleerr',m.text()); });
  page.on('pageerror',e=>console.log(name,'pageerr',e.message));
  await page.goto('file://'+path.join(root,'scene.html')+'?format='+(vert?'v':'h'));
  await page.waitForFunction('window.READY===true',{timeout:60000});
  await page.evaluate(s=>window.setSceneStatic(s),s);
  await page.waitForTimeout(300);
  await page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:93});
  console.log('saved',name); await page.close();
 }
 await browser.close();
})();

const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const FF='/Users/wang/.local/bin/ffmpeg';
const fmt=process.argv.includes('--v')?'v':'h';
const duration=fmt==='v'?15:25, fps=30, W=fmt==='v'?1080:1920, H=fmt==='v'?1920:1080;
const bench=process.argv.includes('--bench');
const outDir=path.join(__dirname,'..','..','e4a_execution','deliverables'); // resolved below
const qaDir=path.join(__dirname,'..','qa');
fs.mkdirSync(qaDir,{recursive:true});
const rawOut=path.join(qaDir,`video_${fmt}_noaudio.mp4`);
const out=path.join(__dirname,'..','deliverables',`video_${fmt}_noaudio_tmp.mp4`);
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files','--enable-webgl','--ignore-gpu-blocklist']});
 const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
 page.on('pageerror',e=>console.error('PAGEERR',e.message));page.on('console',m=>{if(m.type()==='error') console.error('CONSOLE',m.text())});
 await page.goto('file://'+path.join(__dirname,'scene.html')+'?format='+fmt); await page.waitForFunction('window.READY===true',{timeout:60000});
 const total=bench?10:Math.round(duration*fps);
 const ff=spawn(FF,['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','-', '-an','-c:v','libx264','-preset','slow','-crf','15','-pix_fmt','yuv420p','-r',String(fps),'-movflags','+faststart',rawOut],{stdio:['pipe','inherit','inherit']});
 let writeChain=Promise.resolve(); let bytes=0; const t0=Date.now();
 for(let i=0;i<total;i++){
  const t=i/fps;
  await page.evaluate(async t=>{window.renderAt(t);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},t);
  const buf=await page.screenshot({type:'jpeg',quality:94});
  bytes+=buf.length;
  if(!ff.stdin.write(buf)) await new Promise(r=>ff.stdin.once('drain',r));
  if(i%50===0) console.log(fmt,i+'/'+total,((Date.now()-t0)/1000).toFixed(1)+'s');
 }
 ff.stdin.end(); const code=await new Promise(r=>ff.on('close',r));
 console.log('ffmpeg exit',code,'frames',total,'bytes',bytes,'elapsed',((Date.now()-t0)/1000).toFixed(1));
 await browser.close();
 if(code!==0||bench) process.exit(code||0);
 fs.copyFileSync(rawOut,out);
 fs.writeFileSync(path.join(qaDir,`render_${fmt}_timing.json`),JSON.stringify({frames:total,fps,elapsed_s:+( (Date.now()-t0)/1000).toFixed(2),jpeg_bytes:bytes},null,2));
})();

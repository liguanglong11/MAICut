const pw=require('/tmp/e03_pydeps/playwright/driver/package');const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'); const out=path.join(root,'evidence','outputs'); const web=path.join(root,'evidence','web');
const input=path.join(root,'evidence','inputs','luma_ref_h_folded.jpg');
const prompt='Realistic product commercial shot. The folded LUMA desk lamp on the dark stone table slowly unfolds its four articulated cream-white arms. The sage-green dome shade rises and settles. At the end, a warm light turns on and softly glows across the table. Keep the exact same lamp shape, proportions, colors, base, background and framing. Slow locked-off camera with a subtle push-in. Photorealistic materials, natural reflections, soft shadows, subtle dust in the air. No people. No text. No logo.';
(async()=>{const start=Date.now();let rec={input,prompt,model:'LTX 2.5',aspect:'Landscape (16:9)',duration:'2 seconds',started_at:new Date().toISOString()};
 const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors']}); const ctx=await b.newContext({viewport:{width:1440,height:1200},locale:'en-US'}); const p=await ctx.newPage();
 p.on('response',async r=>{const ct=r.headers()['content-type']||''; const u=r.url(); if(ct.includes('video')||/\.mp4(\?|$)/.test(u)){rec.video_responses=rec.video_responses||[]; rec.video_responses.push({status:r.status(),url:u,content_type:ct}); console.log('VIDEO RESPONSE',r.status(),u,ct);}});
 try{await p.goto('https://upsampler.com/free-video-generator-no-signup',{waitUntil:'domcontentloaded',timeout:60000});await p.waitForTimeout(2000);const acc=p.getByRole('button',{name:'Accept',exact:true});if(await acc.count()) await acc.first().click();await p.waitForTimeout(500);
  await p.locator('input[type=file]').setInputFiles(input); await p.waitForTimeout(1600); console.log('uploaded');
  await p.locator('#prompt-input').fill(prompt); rec.prompt_filled=true;
  await p.screenshot({path:path.join(web,'upsampler_direct_filled.jpg'),type:'jpeg',quality:88});
  const gen=p.getByRole('button',{name:/Generate Video/i}); console.log('gen count',await gen.count()); await gen.first().click(); rec.clicked_at=new Date().toISOString(); console.log('clicked generate');
  await p.waitForTimeout(3000); await p.screenshot({path:path.join(web,'upsampler_direct_after_click.jpg'),type:'jpeg',quality:88});
  // poll for up to 6min, log state
  let last=''; for(let i=0;i<36;i++){await p.waitForTimeout(10000); const txt=await p.locator('body').innerText(); if(txt!==last){console.log('poll',i,(Date.now()-start)/1000,JSON.stringify(txt.slice(-900)).slice(-1000)); last=txt;}
    const vids=await p.locator('video').evaluateAll(vs=>vs.map(v=>({src:v.currentSrc||v.src,poster:v.poster,ready:v.readyState})));
    const links=await p.locator('a').evaluateAll(as=>as.filter(a=>a.href).map(a=>({t:a.innerText.trim(),href:a.href,download:a.download})).filter(x=>/download|mp4|video/i.test(x.t+' '+x.href)));
    if(vids.some(v=>v.src&&v.src.startsWith('http')) || links.some(l=>/download/i.test(l.t))){rec.after_videos=vids; rec.after_links=links; await p.screenshot({path:path.join(web,'upsampler_direct_result.jpg'),type:'jpeg',quality:88}); break;}
    if(/error|failed|limit|sign in|login|quota/i.test(txt.slice(-1200))){console.log('possible error text; continue');}
  }
  rec.after_videos=await p.locator('video').evaluateAll(vs=>vs.map(v=>({src:v.currentSrc||v.src,poster:v.poster,ready:v.readyState}))); rec.after_links=await p.locator('a').evaluateAll(as=>as.filter(a=>a.href).map(a=>({t:a.innerText.trim(),href:a.href,download:a.download})).filter(x=>/download|mp4|video/i.test(x.t+' '+x.href))); rec.final_text=(await p.locator('body').innerText()).slice(-3000);
  await p.screenshot({path:path.join(web,'upsampler_direct_final.jpg'),type:'jpeg',quality:88});
  // try direct download from first real <video> src
  let src=rec.after_videos?.find(v=>v.src&&v.src.startsWith('http'))?.src;
  if(!src){const al=rec.after_links?.find(l=>l.href&&/mp4|download/.test(l.href)); if(al) src=al.href;}
  if(src){console.log('downloading',src); const rr=await ctx.request.get(src,{timeout:120000}); const bb=await rr.body(); const dest=path.join(out,'direct_ai_ltx25_unfold_attempt1.mp4'); fs.writeFileSync(dest,bb); rec.downloaded={path:dest,status:rr.status(),bytes:bb.length,url:src}; console.log('saved',dest,bb.length);}
 }catch(e){rec.error=String(e);console.log('ERR',e);try{await p.screenshot({path:path.join(web,'upsampler_direct_error.jpg'),type:'jpeg',quality:88});}catch{}}
 rec.elapsed_s=(Date.now()-start)/1000; fs.writeFileSync(path.join(root,'evidence','outputs','direct_ai_ltx25_unfold_attempt1.json'),JSON.stringify(rec,null,2)); console.log('elapsed',rec.elapsed_s); await b.close();})();

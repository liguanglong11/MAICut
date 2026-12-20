const pw=require('/tmp/e03_pydeps/playwright/driver/package');const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'); const out=path.join(root,'evidence','outputs'); const web=path.join(root,'evidence','web');
const input=path.join(root,'evidence','inputs','luma_ref_h_folded.jpg');
const prompt='Realistic product commercial shot. The folded LUMA desk lamp on the dark stone table slowly unfolds its four articulated cream-white arms. The sage-green dome shade rises and settles. At the end, a warm light turns on and softly glows across the table. Keep the exact same lamp shape, proportions, colors, base, background and framing. Slow locked-off camera with a subtle push-in. Photorealistic materials, natural reflections, soft shadows, subtle dust in the air. No people. No text. No logo.';
(async()=>{const start=Date.now();let rec={input,prompt,model:'LTX 2.5',aspect:'Landscape (16:9)',duration:'2 seconds',started_at:new Date().toISOString()};
 const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors']}); const ctx=await b.newContext({viewport:{width:1440,height:1200},locale:'en-US'}); const p=await ctx.newPage();
 const vidres=[]; p.on('response',async r=>{const ct=r.headers()['content-type']||'',u=r.url();if(ct.includes('video')&&!u.includes('_static')){vidres.push({status:r.status(),url:u,ct});console.log('NEWVIDEO',r.status(),u);}});
 try{await p.goto('https://upsampler.com/free-video-generator-no-signup',{waitUntil:'domcontentloaded',timeout:60000});await p.waitForTimeout(2000);const acc=p.getByRole('button',{name:'Accept',exact:true});if(await acc.count())await acc.first().click();await p.waitForTimeout(400);
  rec.baseline_videos=await p.locator('video').evaluateAll(vs=>vs.map(v=>v.currentSrc||v.src)); rec.baseline_links=await p.locator('a').evaluateAll(as=>as.map(a=>a.href).filter(u=>u&&/mp4|download/i.test(u)));
  await p.locator('input[type=file]').setInputFiles(input); await p.waitForTimeout(1200); await p.locator('#prompt-input').fill(prompt); await p.screenshot({path:path.join(web,'upsampler_direct2_filled.jpg'),type:'jpeg',quality:88});
  await p.getByRole('button',{name:/Generate Video/i}).first().click(); rec.clicked_at=new Date().toISOString(); console.log('clicked');
  let done=false;
  for(let i=0;i<48;i++){await p.waitForTimeout(10000); const txt=await p.locator('body').innerText(); const m=txt.match(/WAITING FOR A FREE GPU[\s\S]{0,120}/i)||txt.match(/(Generating|generation)[^\n]{0,100}/i); const vs=await p.locator('video').evaluateAll(vs=>vs.map(v=>v.currentSrc||v.src));
   const newv=vs.filter(s=>!rec.baseline_videos.includes(s)); const newlinks=await p.locator('a').evaluateAll(as=>as.map(a=>a.href).filter(u=>u&&/mp4|download/i.test(u))); const added=newlinks.filter(u=>!rec.baseline_links.includes(u));
   console.log('poll',i,(Date.now()-start)/1000,'vids',vs.length,'new',newv.length,'links',newlinks.length,'progress',m?m[0].slice(0,120):'-');
   if(i===1||i===5||i===11||i===23) await p.screenshot({path:path.join(web,`upsampler_direct2_poll${i}.jpg`),type:'jpeg',quality:88});
   if(newv.length||added.length){rec.after_videos=vs; rec.after_links=newlinks; rec.result_url=(newv[0]||added[0]); await p.screenshot({path:path.join(web,'upsampler_direct2_result.jpg'),type:'jpeg',quality:88}); done=true; break;}
   if(/limit|sign in|login|quota|failed|error/i.test(txt.slice(0,1400)) && !/error/i.test('')) {/* log only */ if(i===0) console.log('PTOPNOTE',txt.slice(0,900));}
  }
  rec.final_text=(await p.locator('body').innerText()).slice(0,2500); rec.vidres=vidres; rec.done=done; rec.elapsed_s=(Date.now()-start)/1000;
  if(done){const rr=await ctx.request.get(rec.result_url,{timeout:120000}); const bb=await rr.body();const dest=path.join(out,'direct_ai_ltx25_unfold.mp4');fs.writeFileSync(dest,bb);rec.downloaded={path:dest,status:rr.status(),bytes:bb.length,url:rec.result_url}; console.log('saved',dest,bb.length);}
 }catch(e){rec.error=String(e);console.log('ERR',e);try{await p.screenshot({path:path.join(web,'upsampler_direct2_error.jpg'),type:'jpeg',quality:88});}catch{}}
 rec.elapsed_s=(Date.now()-start)/1000; fs.writeFileSync(path.join(out,'direct_ai_ltx25_unfold.json'),JSON.stringify(rec,null,2)); console.log('elapsed',rec.elapsed_s); await b.close();})();

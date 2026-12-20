const pw=require('/tmp/e03_pydeps/playwright/driver/package');const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),web=path.join(root,'evidence','web'),out=path.join(root,'evidence','outputs');
const input=path.join(root,'evidence','inputs','luma_ref_h_open.jpg');
const prompt='Turn this 3D render into a photorealistic commercial product photograph. Keep the exact same LUMA folding desk lamp: identical sage-green dome shade, cream-white four-segment articulated arms and round base, brass hinges, inner warm glow. Same pose, same composition, same dark stone table and deep green-black wall. Make the materials physically real: matte sage enamel shade, cream powder-coated metal, real brass hinge details, realistic surface microtexture, natural soft reflections, physically correct contact shadows, subtle dust particles and very soft studio light falloff. Full-frame product photo, 85mm lens, premium editorial lighting. No text. No logo. No people.';
(async()=>{const start=Date.now();let rec={input,prompt,model:'Qwen Image Edit',started_at:new Date().toISOString()};const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors']});const ctx=await b.newContext({viewport:{width:1440,height:1200},locale:'en-US'});const p=await ctx.newPage();
 try{await p.goto('https://upsampler.com/free-image-editing-model-no-signup',{waitUntil:'domcontentloaded',timeout:60000});await p.waitForTimeout(2000);let acc=p.getByRole('button',{name:'Accept',exact:true});if(await acc.count())await acc.first().click();await p.waitForTimeout(300);
 rec.baseline_images=await p.locator('img').evaluateAll(imgs=>imgs.map(i=>i.currentSrc||i.src).filter(Boolean));
 await p.locator('input[type=file]').setInputFiles(input);await p.waitForTimeout(1200);
 const ta=p.locator('textarea');console.log('textarea count',await ta.count()); await ta.first().fill(prompt); await p.screenshot({path:path.join(web,'upsampler_image_edit_filled.jpg'),type:'jpeg',quality:88});
 const btn=p.getByRole('button',{name:/Edit Image/i});console.log('edit buttons',await btn.count());await btn.first().click();rec.clicked_at=new Date().toISOString();
 let done=false, lastStatus='';
 for(let i=0;i<60;i++){await p.waitForTimeout(5000);const txt=await p.locator('body').innerText(); const waiting=/WAITING FOR A FREE GPU/i.test(txt); const generating=/(GENERATING|GENERATION)/i.test(txt); const status=(txt.match(/WAITING FOR A FREE GPU[^\n]*/i)||txt.match(/(GENERATING|GENERATION)[^\n]*/i)||['ready?'])[0];
   if(status!==lastStatus){console.log('poll',i,(Date.now()-start)/1000,status);lastStatus=status;}
   if(i===2||i===6||i===12||i===24)await p.screenshot({path:path.join(web,`upsampler_image_edit_v2_poll${i}.jpg`),type:'jpeg',quality:88});
   if(!waiting&&!generating){await p.waitForTimeout(4000);const txt2=await p.locator('body').innerText(); const imgs=await p.locator('img').evaluateAll(imgs=>imgs.map(i=>({src:i.currentSrc||i.src,nw:i.naturalWidth,nh:i.naturalHeight})).filter(x=>x.src)); rec.imgs_after=imgs; await p.screenshot({path:path.join(web,'upsampler_image_edit_v2_after.jpg'),type:'jpeg',quality:88}); console.log('post-wait text tail',JSON.stringify(txt2.slice(-900)).slice(-1100));
      const cand=imgs.filter(x=>x.nw>=600 && !rec.baseline_images.includes(x.src)).sort((a,b)=>b.nw*b.nh-a.nw*a.nh)[0];
      if(cand){done=true;rec.result_src=cand.src;console.log('candidate',cand.nw,cand.nh,cand.src.slice(0,200));} else {console.log('no candidate yet');}
      if(done)break;
   }
 }
 if(done){let src=rec.result_src; let buf; if(src.startsWith('data:')){buf=Buffer.from(src.split(',')[1],'base64');}else if(src.startsWith('blob:')){const b64=await p.evaluate(async s=>{const r=await fetch(s);const a=new Uint8Array(await r.arrayBuffer());let str='';for(let i=0;i<a.length;i+=0x8000)str+=String.fromCharCode(...a.subarray(i,i+0x8000));return btoa(str)},src);buf=Buffer.from(b64,'base64');}else{const rr=await ctx.request.get(src,{timeout:120000});buf=await rr.body();} const dest=path.join(out,'ai_image_edit_hero_qwen.png');fs.writeFileSync(dest,buf);rec.downloaded={path:dest,bytes:buf.length,src:src.slice(0,500)};console.log('saved',dest,buf.length);}
 rec.done=done;rec.text_tail=(await p.locator('body').innerText()).slice(-1500);rec.elapsed_s=(Date.now()-start)/1000;
  rec.done=done;rec.text_tail=(await p.locator('body').innerText()).slice(-1500);rec.elapsed_s=(Date.now()-start)/1000;
 }catch(e){rec.error=String(e);console.log('ERR',e);try{await p.screenshot({path:path.join(web,'upsampler_image_edit_error.jpg'),type:'jpeg',quality:88});}catch{}}
 fs.writeFileSync(path.join(out,'ai_image_edit_hero_qwen.json'),JSON.stringify(rec,null,2));console.log('done',rec.done,'elapsed',rec.elapsed_s);await b.close();})();

const pw=require('/tmp/e03_pydeps/playwright/driver/package');const path=require('path'),fs=require('fs');
(async()=>{const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors']});
 for(const [name,url,re] of [['doubao','https://www.doubao.com/chat/',/视频生成/],['jimeng','https://jimeng.jianying.com/',/开始创作/],['kling','https://klingai.com/',/立即体验|开启创作/]]){const ctx=await b.newContext({viewport:{width:1440,height:1000},locale:'zh-CN'});const p=await ctx.newPage();try{await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});await p.waitForTimeout(3500);const before=(await p.locator('body').innerText()).slice(0,900);console.log('\n===',name,'before',p.url(),before.replace(/\n/g,' | ').slice(0,400));
 let el=p.getByText(re).first(); console.log('matchcount',await el.count());if(await el.count()){try{await el.click({timeout:5000});console.log('clicked',re)}catch(e){console.log('clickerr',e.message.slice(0,200))}} await p.waitForTimeout(5000);
 const after=(await p.locator('body').innerText()).slice(0,1400);console.log('afterurl',p.url(),'\nAFTER',after.replace(/\n/g,' | ').slice(0,900));
 await p.screenshot({path:path.join(__dirname,'..','evidence','web',`cn_${name}_after_click.jpg`),type:'jpeg',quality:88}); fs.writeFileSync(path.join(__dirname,'..','evidence','web',`cn_${name}_after_click.txt`),after);
 }catch(e){console.log(name,'ERR',e.message)}await ctx.close();}
 await b.close();})();

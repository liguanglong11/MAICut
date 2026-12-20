const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const fs=require('fs'),path=require('path');
const out=path.join(__dirname,'..','evidence','web');
const sites=[
 ['hf_compare','https://huggingface.co/spaces/ysharma/image-to-video-compare'],
 ['upsampler','https://upsampler.com/free-video-generator-no-signup'],
 ['vheer','https://vheer.com/'],
 ['movoa','https://movoa.ai/video/ai-video-generator-free-no-sign-up'],
 ['jimeng','https://jimeng.jianying.com/'],
 ['doubao','https://www.doubao.com/'],
 ['kling','https://klingai.com/']
];
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors','--ignore-gpu-blocklist']});
 for (const [name,url] of sites){
  const ctx=await browser.newContext({viewport:{width:1440,height:1000},userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',locale:'zh-CN'});
  const page=await ctx.newPage(); let rec={name,url,attempts:[]};
  try{
   const resp=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000}); await page.waitForTimeout(4000);
   rec.status=resp?resp.status():null; rec.final_url=page.url(); rec.title=await page.title();
   const text=(await page.locator('body').innerText().catch(()=>'' )).slice(0,3500); rec.text=text;
   await page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:88});
  }catch(e){rec.error=String(e).slice(0,400); try{await page.screenshot({path:path.join(out,name+'_error.jpg'),type:'jpeg',quality:88});}catch{} }
  fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(rec,null,2)); console.log(name,'status',rec.status,'final',rec.final_url,'title',rec.title,'err',rec.error||'','textlen',rec.text?.length||0);
  await ctx.close();
 }
 await browser.close();
})();

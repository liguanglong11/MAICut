const pw=require('/tmp/e03_pydeps/playwright/driver/package');
const path=require('path');
(async()=>{
  const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--allow-file-access-from-files']});
  const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  await p.goto('file://'+path.join(__dirname,'lab_cards.html'));
  const ids=['title','context','ground','motion','cn1','cn2','multi','failures','lookdev','verdict','end'];
  for(const id of ids){
    await p.evaluate(id=>{document.querySelectorAll('.card').forEach(c=>c.classList.toggle('on',c.id===id));},id);
    await p.waitForTimeout(300);
    await p.screenshot({path:path.join(__dirname,'card_'+id+'.png')});
    console.log(id);
  }
  await b.close();
})();

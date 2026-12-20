const pw=require('/tmp/e03_pydeps/playwright/driver/package');const path=require('path');
(async()=>{const b=await pw.chromium.launch({executablePath:'/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true,args:['--ignore-certificate-errors']});const p=await (await b.newContext({viewport:{width:1440,height:1000},locale:'en-US'})).newPage();await p.goto('https://multimodalart-ltx23-restyle-ic-lora.hf.space/',{waitUntil:'domcontentloaded',timeout:60000});await p.waitForTimeout(5000);
let inputs=p.locator('input[type=file]');console.log('before',await inputs.count(),await inputs.evaluateAll(xs=>xs.map(x=>({a:x.accept,id:x.id,outer:x.outerHTML.slice(0,220)}))));
await inputs.nth(0).setInputFiles(path.join(__dirname,'..','evidence','outputs','3d_base_unfold_960x540_24fps.mp4'));await p.waitForTimeout(2000);
console.log('after inputs',await p.locator('input[type=file]').count(),await p.locator('input[type=file]').evaluateAll(xs=>xs.map(x=>({a:x.accept,id:x.id,outer:x.outerHTML.slice(0,260)}))));
console.log('text', (await p.locator('body').innerText()).slice(0,1100).replace(/\n/g,' | '));
console.log('labels',await p.locator('label').allInnerTexts());await p.screenshot({path:path.join(__dirname,'..','evidence','web','hf_restyle_after_video.jpg'),type:'jpeg',quality:88});await b.close();})();

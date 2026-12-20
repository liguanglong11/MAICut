const pw = require('/tmp/e03_pydeps/playwright/driver/package');
const path = require('path');
const fs = require('fs');

(async () => {
  const root = path.resolve(__dirname, '..');
  const out = path.join(root, 'evidence', 'constraints');
  const sceneUrl = 'file://' + path.join(root, '..', 'e4a_execution', 'production', 'scene.html') + '?format=h';
  const b = await pw.chromium.launch({
    executablePath: '/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',
    headless: true,
    args: ['--allow-file-access-from-files', '--enable-webgl', '--ignore-gpu-blocklist']
  });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto(sceneUrl);
  await p.waitForFunction('window.READY===true', { timeout: 60000 });
  await p.evaluate(() => { for (const id of ['hud','copy','fictional','grain','fade']) document.getElementById(id).style.display='none'; });

  const cfgs = [
    ['open', { openness: 1, temp: 0, light: 1, camPos: [1.95,1.38,4.35], camTarget: [0.18,0.88,0], fov: 34.5 }],
    ['folded', { openness: 0, temp: 0, light: 0, camPos: [1.55,1.12,4.0], camTarget: [0.08,0.34,0], fov: 33 }],
    ['side', { openness: 1, temp: 1, light: 1, camPos: [-2.70,1.38,3.75], camTarget: [0.18,0.88,0], fov: 34.5 }]
  ];
  const getPng = async file => {
    const s = await p.evaluate(() => document.getElementById('gl').toDataURL('image/png').split(',')[1]);
    fs.writeFileSync(path.join(out, file), Buffer.from(s, 'base64'));
  };

  for (const [name, cfg] of cfgs) {
    await p.evaluate(cfg => window.setSceneStatic(cfg), cfg);
    await p.waitForTimeout(120);
    await p.evaluate(() => {
      const E = window.__E4;
      window.__near = E.camera.near; window.__far = E.camera.far;
      E.camera.near = 2; E.camera.far = 8; E.camera.updateProjectionMatrix();
      window.__oldMat = []; window.__hidden = [];
      const inLamp = new Set(); E.lampRoot.traverse(o => inLamp.add(o));
      window.__inLamp = inLamp;
      E.scene.traverse(o => {
        if (o.isSprite || o.isPoints || (o.isMesh && (o.material.transparent || o.material.depthWrite === false))) {
          if (o.visible) { o.visible = false; window.__hidden.push(o); }
        }
      });
      E.scene.traverse(o => {
        if (o.isMesh) { window.__oldMat.push([o, o.material]); o.material = new E.THREE.MeshDepthMaterial({ depthPacking: E.THREE.BasicDepthPacking }); }
      });
      window.__oldBg = E.scene.background;
      E.scene.background = null;
      E.renderer.setClearColor(0x000000, 1);
      E.renderer.render(E.scene, E.camera);
    });
    await getPng(`depth2_full_${name}.png`);

    await p.evaluate(() => {
      const E = window.__E4;
      window.__hideNonLamp = [];
      E.scene.traverse(o => {
        if (o.isMesh && !window.__inLamp.has(o) && o.visible) { o.visible = false; window.__hideNonLamp.push(o); }
      });
      E.renderer.render(E.scene, E.camera);
    });
    await getPng(`depth2_lamp_${name}.png`);

    await p.evaluate(() => {
      const E = window.__E4;
      for (const o of window.__hideNonLamp) o.visible = true;
      for (const o of window.__hidden) o.visible = true;
      for (const [o, m] of window.__oldMat) o.material = m;
      E.scene.background = window.__oldBg;
      E.camera.near = window.__near; E.camera.far = window.__far; E.camera.updateProjectionMatrix();
      E.renderer.render(E.scene, E.camera);
    });
  }
  await b.close();
})();

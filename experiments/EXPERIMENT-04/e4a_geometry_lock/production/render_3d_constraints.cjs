const pw = require('/tmp/e03_pydeps/playwright/driver/package');
const path = require('path');
const fs = require('fs');

(async () => {
  const root = path.resolve(__dirname, '..');
  const out = path.join(root, 'evidence', 'constraints');
  fs.mkdirSync(out, { recursive: true });
  const sceneUrl = 'file://' + path.join(root, '..', 'e4a_execution', 'production', 'scene.html') + '?format=h';
  const b = await pw.chromium.launch({
    executablePath: '/tmp/e03_browsers/chrome-headless-shell-mac-arm64/chrome-headless-shell',
    headless: true,
    args: ['--allow-file-access-from-files', '--enable-webgl', '--ignore-gpu-blocklist']
  });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto(sceneUrl);
  await p.waitForFunction('window.READY===true', { timeout: 60000 });
  await p.evaluate(() => {
    for (const id of ['hud', 'copy', 'fictional', 'grain', 'fade']) document.getElementById(id).style.display = 'none';
  });

  const cfgs = [
    ['open', { openness: 1, temp: 0, light: 1, camPos: [1.95, 1.38, 4.35], camTarget: [0.18, 0.88, 0], fov: 34.5 }],
    ['folded', { openness: 0, temp: 0, light: 0, camPos: [1.55, 1.12, 4.0], camTarget: [0.08, 0.34, 0], fov: 33 }],
    ['side', { openness: 1, temp: 1, light: 1, camPos: [-2.70, 1.38, 3.75], camTarget: [0.18, 0.88, 0], fov: 34.5 }]
  ];

  const canvasB64 = async (file) => {
    const b64 = await p.evaluate(() => document.getElementById('gl').toDataURL('image/png').split(',')[1]);
    fs.writeFileSync(path.join(out, file), Buffer.from(b64, 'base64'));
  };

  for (const [name, cfg] of cfgs) {
    await p.evaluate(cfg => window.setSceneStatic(cfg), cfg);
    await p.waitForTimeout(150);
    await canvasB64(`rgb_${name}.png`);
    await p.screenshot({ path: path.join(out, `page_${name}.jpg`), type: 'jpeg', quality: 93 });

    // Real 3D depth (view-space depth packing) from the Three.js scene.
    await p.evaluate(() => {
      const E = window.__E4;
      window.__oldMat = []; window.__hidden = [];
      E.scene.traverse(o => { if ((o.isSprite || o.isPoints || (o.isMesh && (o.material.transparent || o.material.depthWrite === false))) && o.visible){ o.visible=false; window.__hidden.push(o); } });
      E.scene.traverse(o => {
        if (o.isMesh) { window.__oldMat.push([o, o.material]); o.material = new E.THREE.MeshDepthMaterial({ depthPacking: E.THREE.BasicDepthPacking }); }
      });
      const oldBg = E.scene.background;
      window.__oldBg = oldBg;
      E.scene.background = null;
      E.renderer.setClearColor(0x000000, 1);
      E.renderer.render(E.scene, E.camera);
    });
    await canvasB64(`depth_${name}.png`);
    await p.evaluate(() => {
      const E = window.__E4;
      for (const [o, m] of window.__oldMat) o.material = m;
      window.__oldMat = [];
      for (const o of window.__hidden) o.visible=true;
      E.scene.background = window.__oldBg;
    });

    // Normal map (view-space normals).
    await p.evaluate(() => {
      const E = window.__E4;
      window.__oldMat2 = []; window.__hidden2 = [];
      E.scene.traverse(o => { if ((o.isSprite || o.isPoints || (o.isMesh && (o.material.transparent || o.material.depthWrite === false))) && o.visible){ o.visible=false; window.__hidden2.push(o); } });
      E.scene.traverse(o => {
        if (o.isMesh) { window.__oldMat2.push([o, o.material]); o.material = new E.THREE.MeshNormalMaterial(); }
      });
      E.scene.background = null;
      E.renderer.setClearColor(0x000000, 1);
      E.renderer.render(E.scene, E.camera);
    });
    await canvasB64(`normal_${name}.png`);
    await p.evaluate(() => {
      const E = window.__E4;
      for (const [o, m] of window.__oldMat2) o.material = m;
      window.__oldMat2 = [];
      for (const o of window.__hidden2) o.visible=true;
      E.scene.background = window.__oldBg;
    });
  }

  // Restore the original open pose and export the untouched lamp group as GLB.
  await p.evaluate(cfg => window.setSceneStatic(cfg), cfgs[0][1]);
  await p.waitForTimeout(150);
  for (const [name, cfg] of cfgs.slice(0, 2)) {
    await p.evaluate(cfg => window.setSceneStatic(cfg), cfg);
    await p.waitForTimeout(100);
    const b64 = await p.evaluate(async () => {
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
      const ex = new GLTFExporter();
      const ab = await new Promise((res, rej) => ex.parse(window.__E4.lampRoot, res, rej, { binary: true, onlyVisible: true }));
      const bytes = new Uint8Array(ab);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    });
    fs.writeFileSync(path.join(out, `luma_${name}.glb`), Buffer.from(b64, 'base64'));
    console.log('exported', name, 'glb');
  }
  await b.close();
})();

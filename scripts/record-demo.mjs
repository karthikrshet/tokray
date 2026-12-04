#!/usr/bin/env node
// Records the README demo GIFs from sample data (nothing from your machine is shown):
//   assets/demo-terminal.gif   npx tokray → fix → wrapped
//   assets/demo-dashboard.gif  clicking through the offline dashboard
// Needs Playwright (any Chromium) and ffmpeg. Not part of the published package.
//   npx -y playwright@1 install chromium   # once, if you have no Chrome
//   node scripts/record-demo.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = loadPlaywright();
const OUT = path.join(ROOT, 'assets');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-rec-'));

function loadPlaywright() {
  for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) {
    try {
      return require(p);
    } catch {
      /* try next */
    }
  }
  console.error('Playwright not found. Run: npm i -D playwright  (or npx -y playwright install chromium)');
  process.exit(1);
}

const chromePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));

function demo(args) {
  return execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'demo.js'), ...args], {
    encoding: 'utf8',
    env: (({ NO_COLOR, ...rest }) => ({ ...rest, FORCE_COLOR: '1' }))(process.env),
    cwd: work,
  });
}

// ---------- ANSI → HTML ----------
const COLORS = { 31: '#dc2626', 32: '#16a34a', 33: '#d97706', 34: '#2563eb', 35: '#ea580c', 36: '#ea580c' };
function ansiToHtml(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let open = 0;
  return text
    .split('\n')
    .map((line) => {
      let html = '';
      let i = 0;
      for (const m of line.matchAll(/\x1b\[([0-9;]*)m/g)) {
        html += esc(line.slice(i, m.index));
        i = m.index + m[0].length;
        const code = m[1];
        if (code === '0' || code === '') {
          html += '</span>'.repeat(open);
          open = 0;
        } else if (code === '1') {
          html += '<span style="font-weight:700">';
          open++;
        } else if (code === '2') {
          html += '<span style="color:#a8a29e">';
          open++;
        } else if (code === '38;5;208') {
          html += '<span style="color:#ea580c">';
          open++;
        } else if (COLORS[code]) {
          html += `<span style="color:${COLORS[code]}">`;
          open++;
        }
      }
      html += esc(line.slice(i)) + '</span>'.repeat(open);
      open = 0;
      return html || '&nbsp;';
    });
}

// ---------- terminal GIF ----------
async function recordTerminal(browser) {
  const scan = ansiToHtml(demo(['--limit', '2']).trimEnd());
  const fix = ansiToHtml(demo(['fix', '--limit', '3']).trimEnd());
  const wrapped = ansiToHtml(demo(['wrapped', '--out', path.join(work, 'card.svg')]).trimEnd());
  const card = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, 'wrapped-example.png')).toString('base64');
  const scenes = [
    { cmd: 'npx tokray', lines: scan, hold: 3800 },
    { cmd: 'npx tokray fix', lines: fix, hold: 3200 },
    { cmd: 'npx tokray wrapped', lines: wrapped, image: card, hold: 3600 },
  ];
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;background:#fff7ed;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .win{position:absolute;inset:18px;background:#fff;border:1px solid #f0e6dc;border-radius:14px;box-shadow:0 10px 30px rgba(234,88,12,.12);overflow:hidden;display:flex;flex-direction:column}
    .bar{height:36px;display:flex;align-items:center;gap:8px;padding:0 14px;border-bottom:1px solid #f5ede4;background:#fffaf5}
    .dot{width:12px;height:12px;border-radius:50%}.t{margin-left:10px;color:#78716c;font:13px -apple-system,Segoe UI,sans-serif}
    .term{flex:1;padding:14px 18px;font-size:13.5px;line-height:1.5;color:#1c1917;white-space:pre-wrap;overflow:hidden}
    .p{color:#ea580c;font-weight:700}.cur{display:inline-block;width:8px;height:16px;background:#ea580c;vertical-align:-3px;animation:b 1s steps(1) infinite}
    @keyframes b{50%{opacity:0}} img{width:520px;border-radius:10px;border:1px solid #f0e6dc;margin:8px 0 0 0;box-shadow:0 6px 18px rgba(0,0,0,.06)}
  </style></head><body><div class="win"><div class="bar"><span class="dot" style="background:#fb923c"></span><span class="dot" style="background:#fdba74"></span><span class="dot" style="background:#fed7aa"></span><span class="t">~/code/shop — tokray</span></div><div class="term" id="t"></div></div>
  <script>
    const scenes = ${JSON.stringify(scenes)};
    const t = document.getElementById('t');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scroll = () => { t.scrollTop = t.scrollHeight; };
    async function run() {
      await sleep(500);
      for (const s of scenes) {
        t.innerHTML = '';
        const prompt = document.createElement('div');
        prompt.innerHTML = '<span class="p">❯</span> ';
        t.appendChild(prompt);
        const cur = document.createElement('span'); cur.className = 'cur'; prompt.appendChild(cur);
        for (const ch of s.cmd) { cur.insertAdjacentText('beforebegin', ch); await sleep(70); }
        await sleep(350); cur.remove();
        for (const l of s.lines) { const d = document.createElement('div'); d.innerHTML = l; t.appendChild(d); scroll(); await sleep(28); }
        if (s.image) { const i = new Image(); i.src = s.image; t.appendChild(i); await sleep(50); scroll(); }
        await sleep(s.hold);
      }
      window.__done = true;
    }
    run();
  </script></body></html>`;
  const page = await newRecordingPage(browser, { width: 980, height: 640 });
  await page.setContent(html);
  await page.waitForFunction(() => window.__done === true, null, { timeout: 120000 });
  return finishRecording(page, 'demo-terminal.gif', 900, 10, 64);
}

// ---------- dashboard GIF ----------
async function recordDashboard(browser) {
  const file = path.join(work, 'dashboard.html');
  demo(['dashboard', '--out', file]);
  const page = await newRecordingPage(browser, { width: 1180, height: 760 });
  await page.goto('file://' + file);
  await page.waitForSelector('.summary');
  const pause = (ms) => page.waitForTimeout(ms);
  const smooth = (y) => page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y);
  await pause(1600);
  await smooth(330); // weekly trend
  await pause(1800);
  await smooth(700); // leaks
  await pause(900);
  await page.locator('.leak', { hasText: 'Repeated file reads' }).click();
  await pause(600);
  await page.locator('#findings').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.getElementById('findings').scrollIntoView({ behavior: 'smooth' }));
  await pause(1800);
  await page.locator('.evidence-toggle').first().click();
  await pause(1400);
  await smooth(700);
  await pause(600);
  await page.locator('.leak', { hasText: 'Repeated file reads' }).click(); // clear
  await page.evaluate(() => document.getElementById('findings').scrollIntoView({ behavior: 'smooth' }));
  await pause(900);
  await page.locator('.segmented button', { hasText: 'Medium' }).click();
  await pause(1200);
  await page.locator('.search input').pressSequentially('cache', { delay: 110 });
  await pause(1600);
  await page.locator('.search input').fill('');
  await page.locator('.segmented button', { hasText: 'All' }).click();
  await page.evaluate(() => document.querySelector('.table-wrap').scrollIntoView({ behavior: 'smooth', block: 'center' }));
  await pause(1400);
  await page.locator('tr.clickable').nth(1).click();
  await pause(2200);
  await smooth(0);
  await pause(1500);
  return finishRecording(page, 'demo-dashboard.gif', 800, 7, 64);
}

async function newRecordingPage(browser, size) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: work, size } });
  return ctx.newPage();
}

async function finishRecording(page, name, width, fps = 10, colors = 96) {
  const video = page.video();
  await page.context().close();
  const webm = await video.path();
  const out = path.join(OUT, name);
  const filters = `fps=${fps},scale=${width}:-1:flags=lanczos`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-vf', `${filters},palettegen=stats_mode=diff:max_colors=${colors}`, path.join(work, 'pal.png')]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-i', path.join(work, 'pal.png'), '-lavfi', `${filters} [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, out]);
  console.log(`✔ ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1024 / 1024).toFixed(2)} MB)`);
}

const browser = await chromium.launch(chromePath ? { executablePath: chromePath, args: ['--no-sandbox'] } : {});
try {
  await recordTerminal(browser);
  await recordDashboard(browser);
} finally {
  await browser.close();
}

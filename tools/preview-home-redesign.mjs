// Local design review. No worker, checkout or production configuration changes.
import { createServer } from 'node:http';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const require = createRequire(import.meta.url);
const root = resolve('public');
const port = Number(process.argv[2] || 4863);
createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (/^\/(?:[a-z]{2}\/)?$/.test(url.pathname) || ['/pricing','/start'].includes(url.pathname)) {
    try {
      const entry = url.pathname === '/pricing' ? 'pricing-page' : url.pathname === '/start' ? 'start-page' : 'home-page';
      const out = buildSync({ entryPoints:[`src/lib/${entry}.ts`], bundle:true, platform:'node', format:'cjs', write:false });
      const mod = {exports:{}};
      new Function('module','exports','require',out.outputFiles[0].text)(mod, mod.exports, require);
      let html;
      if (entry === 'pricing-page') {
        const priceOut = buildSync({entryPoints:['src/lib/voice-pro.ts'],bundle:true,platform:'node',format:'cjs',write:false});
        const prices = {exports:{}};
        new Function('module','exports','require',priceOut.outputFiles[0].text)(prices,prices.exports,require);
        html = mod.exports.pricingPage('https://glyphcall.com',prices.exports.voicePrices());
      } else if (entry === 'start-page') html = mod.exports.startPage('https://glyphcall.com');
      else html = mod.exports.landingPage('Glyphcall','https://glyphcall.com',true,{lang:url.pathname.split('/')[1] || 'en'});
      res.writeHead(200, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'}).end(html);
    } catch (e) { res.writeHead(500).end(String(e)); }
    return;
  }
  if (url.pathname === '/e') { res.writeHead(204).end(); return; }
  const file = resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, {'content-type':({'.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'})[extname(file)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(302,{location:'https://glyphcall.com' + url.pathname + url.search}).end(); }
}).listen(port,'127.0.0.1',() => console.log(`Homepage preview: http://127.0.0.1:${port}`));

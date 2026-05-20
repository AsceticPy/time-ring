/*
 * BCD Time Ring — build pipeline
 * Inline shared.css + shared.js + page-inline-script per HTML, minify, obfuscate, write to dist/.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { minify: terserMinify } = require('terser');
const Obfuscator = require('javascript-obfuscator');
const CleanCSS = require('clean-css');
const { minify: htmlMinify } = require('html-minifier-terser');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');

const PAGES = [
  { src: 'index.html',                  dst: 'index.html' },
  { src: 'variants/orrery.html',        dst: 'variants/orrery.html' },
  { src: 'variants/oscilloscope.html',  dst: 'variants/oscilloscope.html' },
  { src: 'variants/ripple.html',        dst: 'variants/ripple.html' },
  { src: 'variants/particles.html',     dst: 'variants/particles.html' },
  { src: 'variants/spiral.html',        dst: 'variants/spiral.html' },
  { src: 'variants/radar.html',         dst: 'variants/radar.html' },
];

const TERSER_OPTS = {
  ecma: 2020,
  module: false,
  compress: { passes: 2, drop_console: false },
  mangle: {
    toplevel: true,
    reserved: [
      'BCDRing',
      'window', 'document', 'navigator', 'localStorage', 'matchMedia',
      'requestAnimationFrame', 'cancelAnimationFrame', 'performance',
      'console', 'Math', 'Date', 'Array', 'Object', 'String', 'Number', 'JSON',
    ],
  },
  format: { comments: false },
};

const OBFUSCATOR_OPTS = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.6,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.2,
  stringArray: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayThreshold: 0.8,
  identifierNamesGenerator: 'mangled',
  selfDefending: false,
  debugProtection: false,
  disableConsoleOutput: false,
  simplify: true,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
};

const HTML_MIN_OPTS = {
  collapseWhitespace: true,
  removeComments: true,
  conservativeCollapse: false,
  minifyCSS: false,        // déjà fait
  minifyJS: false,         // déjà fait
  removeAttributeQuotes: false,
  removeRedundantAttributes: true,
  useShortDoctype: true,
  decodeEntities: false,
};

const cssMinifier = new CleanCSS({ level: 2, returnPromise: false });

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

function ensureDir(file) {
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function extractAndStripScripts(html) {
  // capture les <script src="(../)?shared.js"> et le DERNIER <script>...</script> inline avant </body>
  const result = { html, sharedScriptTag: null, inlineScriptTag: null, inlineScriptBody: '' };

  const sharedRe = /<script\s+src=["'](?:\.\.\/)?shared\.js["']\s*><\/script>/i;
  const m1 = html.match(sharedRe);
  if (m1) {
    result.sharedScriptTag = m1[0];
    result.html = result.html.replace(m1[0], '');
  }

  // dernier <script>...</script> inline (sans src)
  const inlineRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let last = null;
  let m;
  while ((m = inlineRe.exec(result.html)) !== null) last = m;
  if (last) {
    result.inlineScriptTag = last[0];
    result.inlineScriptBody = last[1];
    result.html = result.html.replace(last[0], '');
  }

  return result;
}

function extractAndStripCSSLink(html) {
  const re = /<link\s+rel=["']stylesheet["']\s+href=["'](?:\.\.\/)?shared\.css["']\s*\/?>/i;
  const m = html.match(re);
  if (m) {
    return { html: html.replace(m[0], '__INLINE_CSS__'), tag: m[0] };
  }
  return { html, tag: null };
}

function injectRobotsMeta(html) {
  if (/<meta\s+name=["']robots["']/i.test(html)) return html;
  return html.replace(
    /<head([^>]*)>/i,
    '<head$1><meta name="robots" content="noindex,nofollow">'
  );
}

async function buildPage(page, sharedJs, minifiedCss) {
  const srcPath = path.join(ROOT, page.src);
  const dstPath = path.join(DIST, page.dst);
  let html = fs.readFileSync(srcPath, 'utf8');

  // CSS
  const cssExtract = extractAndStripCSSLink(html);
  html = cssExtract.html;

  // Scripts
  const scriptExtract = extractAndStripScripts(html);
  html = scriptExtract.html;

  // Bundle JS (shared.js + inline body)
  const hasShared = scriptExtract.sharedScriptTag !== null;
  const bundled = (hasShared ? sharedJs + '\n;' : '') + scriptExtract.inlineScriptBody;

  let finalJs = '';
  if (bundled.trim()) {
    const tres = await terserMinify(bundled, TERSER_OPTS);
    if (tres.error) throw tres.error;
    const obf = Obfuscator.obfuscate(tres.code, OBFUSCATOR_OPTS).getObfuscatedCode();
    finalJs = obf;
  }

  // Re-inject : CSS dans <head>, JS avant </body>
  if (cssExtract.tag) {
    html = html.replace('__INLINE_CSS__', `<style>${minifiedCss}</style>`);
  }
  if (finalJs) {
    html = html.replace(/<\/body>/i, `<script>${finalJs}</script></body>`);
  }

  // Meta robots
  html = injectRobotsMeta(html);

  // Minify HTML
  const finalHtml = await htmlMinify(html, HTML_MIN_OPTS);

  ensureDir(dstPath);
  fs.writeFileSync(dstPath, finalHtml);

  const srcSize = fs.statSync(srcPath).size;
  const sharedSize = hasShared ? Buffer.byteLength(sharedJs) : 0;
  const sharedCssSize = cssExtract.tag ? Buffer.byteLength(fs.readFileSync(path.join(ROOT, 'shared.css'))) : 0;
  const totalInputSize = srcSize + sharedSize + sharedCssSize;
  const outSize = fs.statSync(dstPath).size;
  console.log(
    `  ${page.dst.padEnd(34)} ` +
    `src+shared=${(totalInputSize / 1024).toFixed(1)}kB → ` +
    `dist=${(outSize / 1024).toFixed(1)}kB ` +
    `(${((outSize / totalInputSize) * 100).toFixed(0)}%)`
  );
}

function writeRobotsTxt() {
  const robotsPath = path.join(DIST, 'robots.txt');
  ensureDir(robotsPath);
  fs.writeFileSync(robotsPath, 'User-agent: *\nDisallow: /\n');
  console.log(`  robots.txt                          → ${path.relative(ROOT, robotsPath)}`);
}

async function main() {
  console.log('[build] reading sources…');
  const sharedJs = read('shared.js');
  const sharedCss = read('shared.css');

  console.log('[build] minifying CSS…');
  const cssRes = cssMinifier.minify(sharedCss);
  if (cssRes.errors && cssRes.errors.length) {
    console.error('clean-css errors:', cssRes.errors);
    process.exit(1);
  }
  const minifiedCss = cssRes.styles;
  console.log(`  shared.css : ${(Buffer.byteLength(sharedCss) / 1024).toFixed(1)}kB → ${(Buffer.byteLength(minifiedCss) / 1024).toFixed(1)}kB`);

  // Vide dist/
  if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  console.log('[build] building pages…');
  for (const page of PAGES) {
    await buildPage(page, sharedJs, minifiedCss);
  }

  console.log('[build] writing robots.txt…');
  writeRobotsTxt();

  console.log('[build] done. dist/ ready to deploy.');
}

main().catch((err) => {
  console.error('[build] ERROR:', err);
  process.exit(1);
});

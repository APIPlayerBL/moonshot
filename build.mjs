import { build } from 'esbuild';
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { Script } from 'node:vm';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchmakerEndpoint } from './online/yandex-config.mjs';
import { yandexReviewProductIds } from './online/yandex-perks-config.mjs';
import { releaseZip } from './release-zip.mjs';

const root = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const mode = process.argv[2] ?? 'offline';
const profiles = ['offline','multiplayer','yandex'];
const option = process.argv[3];
const check = option === '--check';
// Named previews keep review candidates isolated from past builds and backups.
const namedPreview = /^--preview=([a-z0-9][a-z0-9-]{0,56}-build)$/.exec(option ?? '')?.[1];
const preview = option === '--preview' ? 'auto-range-build' : namedPreview;
if (process.argv.length > 4 || !profiles.includes(mode) || (option !== undefined && !check && !preview)) {
  throw new Error('Usage: node build.mjs [offline|multiplayer|yandex] [--check|--preview[=NAME-build]]');
}

const roomEndpoint = mode === 'yandex'
  ? matchmakerEndpoint(process.env.MOONSHOT_MP_ENDPOINT, { allowTestPort: Boolean(namedPreview || check) }) : '';
const roomProfile = mode === 'multiplayer' ? 'loopback' : roomEndpoint ? 'yandex' : null;

const productIds = mode === 'yandex' ? yandexReviewProductIds(process.env, { check, namedPreview }) : null;

const main = resolve(root, 'main.js');
function exactReplace(source, anchor, substitute) {
  if (source.split(anchor).length !== 2) throw new Error('Expected exactly one build marker: ' + anchor);
  return source.replace(anchor, () => substitute);
}
function profilePlugin() {
  return {
    name: 'moonshot-' + mode,
    setup(profile) {
      if (roomProfile) {
        profile.onResolve({ filter: /^\.\/player\.js$/ }, args => {
          if (args.importer === main) return { path: resolve(root,'online','player-bridge.js') };
        });
      }
      if (mode === 'multiplayer') {
        profile.onResolve({ filter: /^\.\/ranch-save\.js$/ }, args => {
          if (args.importer === main) return { path:'tab-save', namespace:'moonshot-local' };
        });
        profile.onLoad({ filter: /^tab-save$/, namespace:'moonshot-local' }, () => ({
          resolveDir:root, loader:'js',
          contents:"import {createRanchSaveStorage as baseStorage} from './ranch-save.js'; export const createRanchSaveStorage = () => baseStorage(() => globalThis.sessionStorage);",
        }));
      }
      if (mode === 'yandex') {
        profile.onLoad({ filter: /[\\/]main\.js$/ }, async args => {
          if (args.path !== main) return;
          const source = await readFile(main, 'utf8');
          const rendered = 'renderer.render(scene, view);';
          return {
            loader: 'js', resolveDir: root,
            contents: "import {beginYandexProfile,reportYandexFrame} from './online/" + (productIds ? "yandex-perks-profile.js" : "yandex.js") + "';\n" +
              exactReplace(exactReplace(source, 'try {\n  run();', 'try {\n  beginYandexProfile();\n  run();'), rendered, rendered + '\n    reportYandexFrame();'),
          };
        });
      }
    },
  };
}

async function safeDirectory(parent, name) {
  const full = join(parent, name);
  try { await mkdir(full); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const stat = await lstat(full);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(full) !== full) throw new Error('Unsafe output directory: ' + full);
  return full;
}
async function guardExistingOutput(path) {
  let stat;
  try { stat = await lstat(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (stat && (stat.isSymbolicLink() || stat.nlink > 1 || !stat.isFile() || await realpath(path) !== path)) throw new Error('Unsafe output file: ' + path);
}

async function writeOutput(path, contents) {
  await guardExistingOutput(path);
  const buffer = Buffer.from(contents);
  let existing = null;
  try { existing = await readFile(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (existing?.equals(buffer)) return;
  const temporary = path + '.' + randomUUID() + '.tmp';
  await writeFile(temporary, buffer, { flag: 'wx' });
  try { await rename(temporary, path); }
  catch (error) { await rm(temporary, { force: true }); throw error; }
}

const result = await build({
  absWorkingDir: root,
  entryPoints: ['main.js'],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: ['es2022'],
  legalComments: 'inline',
  charset: 'utf8',
  plugins: mode === 'offline' ? [] : [profilePlugin()],
  define: {
    ...(roomProfile ? { __MOONSHOT_ROOM_PROFILE__: JSON.stringify(roomProfile), __MOONSHOT_ROOM_ENDPOINT__: JSON.stringify(roomEndpoint) } : {}),
    ...(productIds ? { __MOONSHOT_REVIEW_PRODUCT_IDS__: JSON.stringify(productIds) } : {}),
  },
  metafile: true,
});
const browserModules = Object.keys(result.metafile.inputs);
if (mode === 'offline' && browserModules.some(file => file.startsWith('online/') || file.includes('online\\'))) throw new Error('Offline bundle unexpectedly depends on online profile');
const normalizedModules = browserModules.map(file => file.replace(/\\/g, '/'));
if (normalizedModules.includes('online/player-bridge.js') !== Boolean(roomProfile)) throw new Error('Unexpected room client in this profile');
if (normalizedModules.includes('online/yandex.js') !== (mode === 'yandex')) throw new Error('Unexpected Yandex SDK adapter in this profile');
const reviewModules = ['online/yandex-perks-profile.js', 'online/yandex-purchases.js'];
for (const module of reviewModules) {
  if (normalizedModules.includes(module) !== Boolean(productIds)) throw new Error('Unexpected payment module in this profile: ' + module);
}
const allowedYandexModules = new Set(['online/yandex.js', ...(productIds ? reviewModules : [])]);
if (mode === 'yandex' && !roomProfile && normalizedModules.some(file => file.startsWith('online/') && !allowedYandexModules.has(file))) {
  throw new Error('Unconfigured Yandex build unexpectedly attaches a room dependency');
}
const template = await readFile(join(root,'template.html'), 'utf8');
const brickStyles = await Promise.all(['brick-font.css', 'brick-ui.css', 'brick-hud.css', 'planet-picker.css', 'upgrades.css', 'shooting-range.css'].map(file => readFile(join(root, file), 'utf8')));
const fontLicense = (await readFile(join(root, 'Nunito-OFL.txt'), 'utf8')).replace(/\*\//g, '* /');
const styledTemplate = exactReplace(template, '<!-- BRICK_UI_STYLES -->', '<style>/*\n' + fontLicense + '\n*/</style>' + brickStyles.map(css => '<style>' + css + '</style>').join(''));
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let html = exactReplace(styledTemplate,'<!-- GAME_BUNDLE -->','<script>' + script + '</script>');
if (mode === 'yandex') {
  html = exactReplace(html,'</head>','<script id="moonshot-yandex-sdk" async src="/sdk.js"></script>\n</head>');
  if (!roomEndpoint) {
    const saveStatus = '<p id="saveStatus">Проверка сохранения…</p>';
    html = exactReplace(html, saveStatus, saveStatus + '\n      <aside id="onlinePanel" aria-label="Сетевая игра MOONSHOT" style="max-width:min(165px,43vw);color:#c6d6e8;text-align:right;font-size:11px;line-height:1.35"><span id="onlineStatus" role="status" data-state="offline">Одиночная игра · сервер не настроен</span></aside>');
  }
}
const scriptUrls = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*['"]([^'"]+)['"]/gi)].map(match => match[1]);
if (mode === 'yandex' ? scriptUrls.length !== 1 || scriptUrls[0] !== '/sdk.js' : scriptUrls.length !== 0) throw new Error('Unexpected profile script sources');
const archive = mode === 'yandex' ? releaseZip([['index.html', html]]) : null;
new Script(script);
if (check) {
  console.log(JSON.stringify({ mode, roomProfile, roomEndpoint:roomEndpoint || null, perksReview:Boolean(productIds), bytes:Buffer.byteLength(html), sha256:createHash('sha256').update(html).digest('hex').toUpperCase(), browserModules, scriptUrls, archiveSHA256:archive && createHash('sha256').update(archive).digest('hex').toUpperCase(), warnings:result.warnings.length }));
} else {
  const outputRoot = preview ? await safeDirectory(await safeDirectory(root, 'previews'), preview) : root;
  if (mode === 'offline') {
    const output = join(outputRoot, 'index.html');
    await writeOutput(output, html);
    console.log('Compiled standalone: ' + output);
  } else {
    const dist = await safeDirectory(outputRoot, 'dist');
    const profileDir = await safeDirectory(dist, mode);
    const output = join(profileDir, 'index.html');
    const zip = join(dist, 'moonshot-yandex.zip');
    if (archive) await guardExistingOutput(zip);
    await writeOutput(output, html);
    console.log('Compiled ' + mode + ': ' + output);
    if (archive) {
      await writeOutput(zip, archive);
      console.log('Packaged ' + zip);
    }
  }
}

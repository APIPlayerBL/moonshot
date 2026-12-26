import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchmakerEndpoint } from './online/yandex-config.mjs';
import { releaseZip } from './release-zip.mjs';

const root = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const match = /^--preview=([a-z0-9][a-z0-9-]{0,56})-build$/.exec(process.argv[2] ?? '');
const output = /^--output=([a-z0-9][a-z0-9-]{0,56}-handoff)$/.exec(process.argv[3] ?? '');
if (!match || process.argv.length > 4 || (process.argv[3] !== undefined && !output) || match[1].endsWith('-qa')) {
  throw new Error('Usage: node package-release.mjs --preview=NAME-build [--output=NAME-handoff] (not a QA build)');
}
if (['MOONSHOT_PERKS_REVIEW','MOONSHOT_PERK_INCOME_SKU','MOONSHOT_PERK_RANGE_SKU'].some(key => process.env[key])) {
  throw new Error('Payment review configuration cannot be packed into a release');
}
const endpoint = matchmakerEndpoint(process.env.MOONSHOT_MP_ENDPOINT);
const hash = data => createHash('sha256').update(data).digest('hex').toUpperCase();
async function checkedDirectory(full) {
  const stat = await lstat(full);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(full) !== full) throw new Error('Unsafe directory: ' + full);
  return full;
}
async function checkedFile(full) {
  const stat = await lstat(full);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || await realpath(full) !== full) throw new Error('Unsafe file: ' + full);
  return readFile(full);
}
function profileCheck(mode) {
  const checked = spawnSync(process.execPath, ['build.mjs', mode, '--check'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (checked.error || checked.status !== 0) throw checked.error ?? new Error(checked.stderr || 'Cannot verify ' + mode);
  const proof = JSON.parse(checked.stdout);
  if (proof.mode !== mode || proof.warnings !== 0 || proof.perksReview || proof.roomEndpoint !== (mode === 'yandex' && endpoint ? endpoint : null)) {
    throw new Error('Unexpected release profile configuration: ' + mode);
  }
  return proof;
}
const previewBase = await checkedDirectory(join(root, 'previews'));
const preview = await checkedDirectory(join(previewBase, match[1] + '-build'));
const candidateDist = await checkedDirectory(join(preview, 'dist'));
const candidateMulti = await checkedDirectory(join(candidateDist, 'multiplayer'));
const candidateYandex = await checkedDirectory(join(candidateDist, 'yandex'));
const sourceOnline = await checkedDirectory(join(root, 'online'));

const offline = await checkedFile(join(preview, 'index.html'));
const localHtml = await checkedFile(join(candidateMulti, 'index.html'));
const platformHtml = await checkedFile(join(candidateYandex, 'index.html'));
const frontendZip = await checkedFile(join(candidateDist, 'moonshot-yandex.zip'));
const [offlineProof, multiProof, platformProof] = ['offline','multiplayer','yandex'].map(profileCheck);
if (hash(offline) !== offlineProof.sha256 || hash(localHtml) !== multiProof.sha256 ||
    hash(platformHtml) !== platformProof.sha256 || hash(frontendZip) !== platformProof.archiveSHA256 ||
    !frontendZip.equals(releaseZip([['index.html', platformHtml]]))) {
  throw new Error('The saved preview does not match the live, unconfigured-for-payments builds');
}

const readmeInside = [
  '# MOONSHOT: локальный сервер комнат',
  '',
  'Распакуйте архив полностью. Нужен Node.js 22 или новее. Установка npm-зависимостей не нужна.',
  'В корне распакованной папки: node online/server.mjs 8765. В браузере: http://127.0.0.1:8765/. Остановка: Ctrl+C.',
  'Точка проверки: GET /health. Комнаты по пять игроков, в памяти процесса. Сохранения и покупки сервер не обслуживает.',
  '',
  'Для доверенной локальной сети явно задайте частный IPv4 машины: node online/server.mjs 8765 --host 192.168.1.10 (адрес замените своим).',
  'Не выставляйте HTTP-порт в интернет. Для публичной интеграции нужен отдельный TLS-прокси/хост и ограниченный ingress.',
  'Серверу передаётся только точный HTTPS Origin платформенного iframe через --allow-origin; это не wildcard и не домен сервера.',
  'Адреса в этом файле — примеры. Хостинг, настройки брандмауэра и консоли Yandex этим пакетом не меняются.',
  '',
].join('\n');

const backendEntries = [
  ['README-RU.md', Buffer.from(readmeInside)],
  ['package.json', Buffer.from(JSON.stringify({name:'moonshot-room-server',version:'1.0.0',private:true,type:'module',engines:{node:'>=22'},scripts:{start:'node online/server.mjs'}}, null, 2) + '\n')],
  ['motion-config.js', await checkedFile(join(root, 'motion-config.js'))],
  ['online/server.mjs', await checkedFile(join(sourceOnline, 'server.mjs'))],
  ['online/room.mjs', await checkedFile(join(sourceOnline, 'room.mjs'))],
  ['dist/multiplayer/index.html', localHtml],
];
const backendZip = releaseZip(backendEntries);
const checksum = (data, name) => hash(data) + '  ' + name;
const checksums = [checksum(frontendZip,'frontend/moonshot-yandex.zip'), checksum(backendZip,'backend/moonshot-room-server.zip')].join('\n') + '\n';
const readme = [
  '# MOONSHOT: локальный комплект к релизу',
  '',
  '- frontend/moonshot-yandex.zip — только индекс игры для Yandex Games. Внешний SDK подключится на площадке через /sdk.js.',
  '- backend/moonshot-room-server.zip — отдельный сервер комнат с локальной/LAN-версией и инструкцией запуска; Node.js 22+, без npm install.',
  '- SHA256SUMS.txt — контрольные суммы выданных ZIP; manifest.json — состав архивов и SHA точных игровых файлов.',
  '',
  endpoint ? 'В архив задан публичный HTTPS-адрес матчмейкера: ' + endpoint + '. Сам сервер не развёрнут этим пакетом.' :
    'В архиве Yandex адрес матчмейкера не задан: на площадке по умолчанию одиночный режим. Запуск локального Node-сервера не подключает его к Yandex.',
  'Для подключения нужны отдельно подготовленные публичный HTTPS-хост, точный origin игрового iframe в CORS и согласование хоста с площадкой.',
  '',
  'Платные функции в этом комплекте отключены. Не включайте реальные товары до серверной/облачной синхронизации прогресса и прав между устройствами, а также проверки в среде Yandex.',
  'Никакой публикации, настройки аккаунта, реальной оплаты или переноса пользовательских сейвов этот комплект не выполняет.',
  '',
].join('\n');
const manifest = {
  schema: 1,
  status: 'prepared-locally-not-published',
  platform: { roomEndpoint: endpoint || null, paymentsEnabled: false },
  profiles: { offlineSHA256:offlineProof.sha256, localMultiplayerSHA256:multiProof.sha256, yandexSHA256:platformProof.sha256 },
  archives: {
    'frontend/moonshot-yandex.zip': { sha256:hash(frontendZip), entries:{'index.html':hash(platformHtml)} },
    'backend/moonshot-room-server.zip': { sha256:hash(backendZip), entries:Object.fromEntries(backendEntries.map(([path,bytes])=>[path,hash(bytes)])) },
  },
};
const files = [
  ['frontend/moonshot-yandex.zip', frontendZip],
  ['backend/moonshot-room-server.zip', backendZip],
  ['README-RU.md', Buffer.from(readme)],
  ['SHA256SUMS.txt', Buffer.from(checksums)],
  ['manifest.json', Buffer.from(JSON.stringify(manifest,null,2) + '\n')],
];
const name = output?.[1] ?? match[1] + '-handoff';
const dest = join(previewBase, name);
if (dest === preview) throw new Error('Output may not replace its input');
const folders = ['frontend','backend'];
async function verifyFolder(target) {
  await checkedDirectory(target);
  const expectations = new Map([
    [target, ['README-RU.md','SHA256SUMS.txt','manifest.json',...folders]],
    [join(target,'frontend'), ['moonshot-yandex.zip']],
    [join(target,'backend'), ['moonshot-room-server.zip']],
  ]);
  for (const [folder, expected] of expectations) {
    await checkedDirectory(folder);
    const actual = await readdir(folder);
    if (JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort())) throw new Error('Unexpected files in handoff: ' + folder);
  }
  for (const [path, bytes] of files) {
    if (!(await checkedFile(join(target,path))).equals(bytes)) throw new Error('Handoff exists with different bytes, choose a new --output: ' + path);
  }
}
let exists = true;
try { await lstat(dest); } catch(error) { if (error.code !== 'ENOENT') throw error; exists = false; }
if (!exists) {
  const stage = join(previewBase, '.' + name + '.' + randomUUID() + '.tmp');
  await mkdir(stage);
  try {
    await checkedDirectory(stage);
    for (const folder of folders) await mkdir(join(stage,folder));
    for (const [path, data] of files) await writeFile(join(stage,path),data,{flag:'wx'});
    await verifyFolder(stage);
    await rename(stage,dest);
  } catch (error) {
    for (const [path] of files) await unlink(join(stage,path)).catch(()=>{});
    for (const folder of folders) await rmdir(join(stage,folder)).catch(()=>{});
    await rmdir(stage).catch(()=>{});
    throw error;
  }
}
await verifyFolder(dest);
console.log(JSON.stringify({handoff:dest,...manifest}));

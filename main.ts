// 暮雪冰壶 TWILIGHT CURLING — make.fun 交付程序（Node 22，仅标准库）
//
// 作用：把本目录的 game/（离线单文件游戏，game/index.html 无网络请求）与
// screenshots/（3–4 张真实渲染截图）原样复制到输出目录，再用 vendor 里
// kit 原样提供的 buildDossier 生成 dossier.json。评分环境会在全新容器里
// 连跑两次并要求输出逐字节一致，所以这里全程确定性：
//   - 按文件名排序遍历，不依赖文件系统返回顺序；
//   - 先清掉输出目录里旧的 game/、screenshots/、dossier.json，避免残留文件
//     让两次结果不一致；
//   - 不写入时间戳、随机数或本机路径。
//
// 本地自查：
//   mkdir -p /tmp/out1 /tmp/out2
//   MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts
//   MAKEFUN_OUTPUT_DIR=/tmp/out2 node main.ts
//   diff -r /tmp/out1 /tmp/out2   # 应无任何差异

import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// 评分 gate 的上限（与 kit starter 一致）：只有 text_max_bytes 影响 dossier
// 的字节构成，其余用于在本地提前拒绝评分端也会拒绝的条目——截图超过 4 张
// 或单张超过 256 KiB、game/ 文件超过 993 个或总计超过 48 MiB、game/ 内
// 路径超过 1000 字节等。
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** 递归复制目录：条目按名称排序，逐文件复制，目录结构原样保留。 */
function copyTreeSorted(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  const entries = readdirSync(src, { withFileTypes: true })
    .slice()
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyTreeSorted(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
    } else {
      // 符号链接/特殊文件不属于静态游戏文件，直接报错而不是静默带入。
      throw new Error(`main.ts: ${from} 不是普通文件或目录，无法交付`);
    }
  }
}

/** 清理上一次运行留下的交付物，保证重复运行结果一致。 */
function cleanOutput(): void {
  mkdirSync(outDir, { recursive: true });
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

function deliver(): void {
  const gameSrc = join(here, 'game');
  const shotsSrc = join(here, 'screenshots');
  if (!existsSync(join(gameSrc, 'index.html'))) {
    throw new Error('main.ts: game/index.html 不存在，游戏入口缺失');
  }
  cleanOutput();
  copyTreeSorted(gameSrc, join(outDir, 'game'));
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(shotsSrc)) {
    copyTreeSorted(shotsSrc, join(outDir, 'screenshots'));
  }
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier 遇到第一个拒绝理由就停；本地把全部超限项一次列清，
    // 方便改完再提交，而不是来回试。评分端不回传输出，这里只影响本地。
    console.error(refusalReport(err));
    process.exitCode = 1;
  }
}

// ---- 以下为 dossier 拒绝诊断：列出全部超限项（kit 各游戏通用逻辑） ----

interface TreeStats {
  entries: number;
  totalBytes: number;
  files: { path: string; bytes: number }[];
  directories: string[];
  problems: string[];
}

/** 按 buildDossier 的口径走一遍 game/：每个文件、目录、链接都算一个条目。 */
function scanGameTree(): TreeStats {
  const stats: TreeStats = {
    entries: 0,
    totalBytes: 0,
    files: [],
    directories: [],
    problems: [],
  };
  const gameDir = join(outDir, 'game');
  const maxPathBytes = CAPS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    let names: string[];
    try {
      names = readdirSync(rel === '' ? gameDir : join(gameDir, rel)).sort();
    } catch {
      stats.problems.push(`dossier: game/${rel} 无法读取`);
      continue;
    }
    for (const name of names) {
      const path = rel === '' ? name : `${rel}/${name}`;
      stats.entries += 1;
      if (Buffer.byteLength(path) > maxPathBytes) {
        stats.problems.push(
          `dossier cap: game/${path} 路径 ${Buffer.byteLength(path)} 字节（上限 ${maxPathBytes}）`,
        );
      }
      const st = lstatSync(join(gameDir, path));
      if (st.isDirectory()) {
        stats.directories.push(path);
        stack.push(path);
      } else if (st.isFile()) {
        stats.files.push({ path, bytes: st.size });
        stats.totalBytes += st.size;
      } else {
        stats.problems.push(
          `dossier: game/${path} 是符号链接或特殊文件（game/ 只放普通文件与目录）`,
        );
      }
    }
  }
  return stats;
}

function gameRefusals(): string[] {
  const found: string[] = [];
  const gameDir = join(outDir, 'game');
  let isDir = false;
  try {
    isDir = lstatSync(gameDir).isDirectory();
  } catch {
    isDir = false;
  }
  if (!isDir) {
    found.push('dossier: game/ 缺失或不是目录（应为静态文件目录，index.html 在其根部）');
    return found;
  }
  const stats = scanGameTree();
  found.push(...stats.problems.slice(0, 5));
  if (stats.problems.length > 5) {
    found.push(`dossier: 另有 ${stats.problems.length - 5} 项 game/ 问题`);
  }
  const maxFiles = CAPS.game_max_files ?? Number.POSITIVE_INFINITY;
  if (stats.entries > maxFiles) {
    found.push(`dossier cap: game/ 共 ${stats.entries} 个条目（上限 ${maxFiles}）`);
  }
  const maxBytes = CAPS.game_max_bytes ?? Number.POSITIVE_INFINITY;
  if (stats.totalBytes > maxBytes) {
    const largest = stats.files
      .slice()
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.path}（${f.bytes} 字节）`)
      .join('、');
    found.push(
      `dossier cap: game/ 文件总计 ${stats.totalBytes} 字节（上限 ${maxBytes}）；最大：${largest}`,
    );
  }
  const index = stats.files.find((f) => f.path === 'index.html');
  if (stats.directories.includes('index.html')) {
    found.push('dossier: game/index.html 是目录，不是页面');
  } else if (index === undefined) {
    found.push('dossier: game/index.html 缺失（浏览器打开的页面，应在 game/ 根部）');
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(
      `dossier cap: game/index.html 为 ${index.bytes} 字节（上限 ${INDEX_HTML_MAX_BYTES}）`,
    );
  }
  return found;
}

function screenshotRefusals(): string[] {
  const found: string[] = [];
  const shotsDir = join(outDir, 'screenshots');
  let isDir = false;
  try {
    isDir = lstatSync(shotsDir).isDirectory();
  } catch {
    isDir = false;
  }
  if (!isDir) {
    found.push('dossier: screenshots/ 缺失或不是目录（应放 PNG/JPEG 截图，按文件名排序第一张为封面）');
    return found;
  }
  const maxShots = Math.min(CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(
    CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES,
    DOSSIER_MAX_BYTES,
  );
  const shots = readdirSync(shotsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) {
    found.push('dossier: screenshots/ 没有图片（按文件名排序第一张为封面）');
  }
  if (shots.length > maxShots) {
    found.push(`dossier cap: screenshots/ 共 ${shots.length} 个文件（上限 ${maxShots}）：${shots.join('、')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name} 文件名不合规（字母/数字/._-，1–128 字符，不以 . 或 - 开头）`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} 为 ${bytes} 字节（上限 ${maxShotBytes}）`);
    }
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      found.push(`dossier: screenshots/${name} 既不是 PNG 也不是 JPEG`);
    }
  }
  return found;
}

/** buildDossier 拒绝时打印的完整诊断：全部超限项 + buildDossier 自己的说法。 */
function refusalReport(err: Error): string {
  let found: string[] = [];
  try {
    found = [...gameRefusals(), ...screenshotRefusals()];
  } catch {
    // 遍历中途文件消失等异常时，退回只报 buildDossier 的原话。
  }
  if (found.length === 0) {
    return `main.ts: 未写出 dossier.json：${err.message}`;
  }
  return [
    `main.ts: 未写出 dossier.json：buildDossier 拒绝此条目（${found.length} 项）：`,
    ...found.map((line) => `  ${line}`),
    `（buildDossier 在第一项处停下：${err.message}）`,
  ].join('\n');
}

deliver();

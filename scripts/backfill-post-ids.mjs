import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { generatePostId } from './post-id-hash.mjs';

const POSTS_DIR = path.resolve(process.cwd(), 'posts');

function parseArgs(argv) {
  const args = { dir: POSTS_DIR, write: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      args.dir = path.resolve(process.cwd(), argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--write') {
      args.write = true;
    } else if (argv[i] === '--dry-run') {
      args.write = false;
    }
  }
  return args;
}

/**
 * 与 `src/content.config.ts` 的 generateId 保持一致：
 * 取文件名 → 去 .md → decodeURIComponent → % 替换为 -。
 */
function slugFromFileName(fileName) {
  let name = fileName.replace(/\.md$/i, '');
  try {
    name = decodeURIComponent(name);
  } catch {
    // 已是解码形式，保持原样
  }
  return name.replace(/%/g, '-');
}

function toPositiveInt(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

/**
 * 行插入写回：解析校验用 gray-matter，写回只做行级插入与删除，
 * 除新增 `id` 行与删除 `abbrlink` 行外逐字节不变。
 */
function applyIdToRaw(raw, id, hadAbbrlink) {
  const lines = raw.split('\n');
  if (lines[0].trim() !== '---') {
    throw new Error('首行不是 frontmatter 起始标记');
  }
  let closing = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      closing = i;
      break;
    }
  }
  if (closing === -1) throw new Error('未找到 frontmatter 结束标记');

  const out = [...lines.slice(0, closing), ...lines.slice(closing)];
  out.splice(1, 0, `id: ${id}`);
  const result = out;
  if (hadAbbrlink) {
    const index = result.findIndex((line, i) => i > 0 && /^\s*abbrlink\s*:/.test(line));
    if (index === -1) throw new Error('解析到 abbrlink 但行级删除未命中');
    result.splice(index, 1);
  }
  return result.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const entries = (await fs.readdir(args.dir)).filter((f) => f.toLowerCase().endsWith('.md')).sort();
  const used = new Set();
  const plans = [];
  const skipped = [];

  for (const file of entries) {
    const full = path.join(args.dir, file);
    const raw = await fs.readFile(full, 'utf8');
    let parsed;
    try {
      parsed = matter(raw);
    } catch (error) {
      skipped.push({ file, reason: `frontmatter 解析失败: ${error.message}` });
      continue;
    }
    if (!parsed.matter) {
      skipped.push({ file, reason: '无 frontmatter' });
      continue;
    }
    const existingId = toPositiveInt(parsed.data.id);
    if (existingId !== null) {
      if (used.has(existingId)) {
        plans.push({ file, full, raw, mode: 'conflict', oldId: existingId });
      } else {
        used.add(existingId);
        skipped.push({ file, reason: '已有合法 id' });
      }
      continue;
    }
    const inherited = toPositiveInt(parsed.data.abbrlink);
    if (inherited !== null && !used.has(inherited)) {
      used.add(inherited);
      plans.push({ file, full, raw, mode: 'inherit', id: inherited });
    } else if (inherited !== null) {
      plans.push({ file, full, raw, mode: 'conflict-abbrlink', oldId: inherited });
    } else {
      plans.push({ file, full, raw, mode: 'generate', slug: slugFromFileName(file) });
    }
  }

  let inheritedCount = 0;
  let generatedCount = 0;
  let conflictCount = 0;
  for (const plan of plans) {
    if (plan.mode === 'generate') {
      const { id, seed } = generatePostId(plan.slug, used);
      used.add(id);
      plan.id = id;
      plan.seed = seed;
      generatedCount += 1;
    } else if (plan.mode === 'inherit') {
      inheritedCount += 1;
    } else {
      const slug = slugFromFileName(plan.file);
      const { id, seed } = generatePostId(`${slug}#${plan.oldId}`, used);
      used.add(id);
      plan.id = id;
      plan.seed = seed;
      plan.mode = 'regenerate';
      conflictCount += 1;
    }
  }

  console.log(`扫描文件数: ${entries.length}`);
  console.log(`新增数: ${plans.length}（继承 abbrlink: ${inheritedCount}，新生成: ${generatedCount}，冲突重算: ${conflictCount}）`);
  console.log(`跳过数: ${skipped.length}`);
  for (const item of skipped) console.log(`  跳过 ${item.file}：${item.reason}`);
  for (const plan of plans) {
    console.log(`  ${plan.mode === 'inherit' ? '继承' : plan.mode === 'regenerate' ? '冲突重算' : '生成'} ${plan.file} → id: ${plan.id}`);
  }

  if (!args.write) {
    console.log('dry-run：未写入任何文件，加 --write 正式执行');
    return;
  }

  for (const plan of plans) {
    const hadAbbrlink = plan.mode === 'inherit' || plan.mode === 'regenerate';
    let next;
    try {
      next = applyIdToRaw(plan.raw, plan.id, hadAbbrlink);
    } catch (error) {
      console.error(`写入失败 ${plan.file}: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    if (next === plan.raw) {
      console.error(`写入失败 ${plan.file}: 内容无变化`);
      process.exitCode = 1;
      return;
    }
    const tmp = `${plan.full}.tmp`;
    try {
      await fs.writeFile(tmp, next, 'utf8');
      await fs.rename(tmp, plan.full);
    } catch (error) {
      try {
        await fs.rm(tmp, { force: true });
      } catch {
        // 清理失败不掩盖原始错误
      }
      console.error(`写入失败 ${plan.file}: ${error.message}`);
      process.exitCode = 1;
      return;
    }
  }
  console.log(`已写入 ${plans.length} 个文件`);
}

main().catch((error) => {
  console.error(`执行失败: ${error.message}`);
  process.exitCode = 1;
});

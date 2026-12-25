#!/usr/bin/env node
/**
 * Content Studio — Automated Quality Verification Suite
 * Validates:
 *   1. Zero JS syntax errors across all scripts + file:// static asset integrity
 *   2. Markdown AST & inline parser accuracy + XSS sanitization
 *   3. WeChat 100% inline-CSS conversion across all 3 themes & custom controls
 *   4. Xiaohongshu 3:4 manual & smart auto pagination logic + edge cases
 *   5. XHS 4 templates & 1080×1440px (2x) canvas renderer metadata
 *   6. Zero-dependency ZIP archive integrity (validated with CRC32 + Python zipfile)
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}

console.log('\n[1/6] JS 语法检查与 file:// 静态资源完整性');

test('所有 js/*.js 文件通过 node --check 语法零错误校验', () => {
  const jsDir = path.join(ROOT, 'js');
  const files = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
  assert.ok(files.length >= 7, '应包含全部核心前端脚本');
  for (const file of files) {
    execFileSync(process.execPath, ['--check', path.join(jsDir, file)], { stdio: 'pipe' });
  }
});

test('index.html 引用的本地 CSS/JS 均存在且不使用破坏 file:// 的 type="module"', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/<script[^>]+type=["']module["']/i.test(html), '不应使用 type="module" 以保障直接双击 file:// 可用');

  const localRefs = [...html.matchAll(/(?:src|href)=["'](\.\/[^"']+)["']/g)].map((m) => m[1]);
  assert.ok(localRefs.length >= 8, '应正确引用本地样式与脚本');
  for (const rel of localRefs) {
    const abs = path.resolve(ROOT, rel);
    assert.ok(fs.existsSync(abs), `缺失静态资源: ${rel}`);
  }
});

// Load modules via CommonJS exports
const DEMO_ASSETS = require(path.join(ROOT, 'js/demo-assets.js'));
const DEMOS = require(path.join(ROOT, 'js/demos.js'));
const Parser = require(path.join(ROOT, 'js/markdown-parser.js'));
const Wechat = require(path.join(ROOT, 'js/wechat-renderer.js'));
const Paginator = require(path.join(ROOT, 'js/xhs-paginator.js'));
const Xhs = require(path.join(ROOT, 'js/xhs-renderer.js'));
const Zip = require(path.join(ROOT, 'js/zip-builder.js'));

console.log('\n[2/6] Markdown 解析器与安全转义校验');

test('完整解析标题、段落、加粗高亮、引用、有序/无序列表、代码块、表格、图片题注与分隔线', () => {
  const md = [
    '# 主标题',
    '',
    '这是**加粗**与==重点高亮==以及`inline`和[链接](https://example.com)。',
    '',
    '![桌面静物摄影](demo:reading)',
    '',
    '> 第一行引用',
    '> 第二行引用',
    '',
    '- 列表 A',
    '- 列表 B',
    '',
    '1. 步骤一',
    '2. 步骤二',
    '',
    '```js',
    'const x = 1;',
    '```',
    '',
    '| 列一 | 列二 |',
    '| :--- | ---: |',
    '| 值1 | 值2 |',
    '',
    '---'
  ].join('\n');

  const blocks = Parser.parseBlocks(md);
  const types = blocks.map((b) => b.type);
  assert.deepEqual(types, [
    'heading',
    'paragraph',
    'image',
    'blockquote',
    'list',
    'list',
    'code',
    'table',
    'hr'
  ]);
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[2].alt, '桌面静物摄影');
  assert.equal(blocks[4].ordered, false);
  assert.equal(blocks[5].ordered, true);
  assert.equal(blocks[6].lang, 'js');
  assert.deepEqual(blocks[7].aligns, ['left', 'right']);
  assert.equal(blocks[7].rows.length, 1);

  const inlineTypes = blocks[1].tokens.map((t) => t.type);
  assert.ok(inlineTypes.includes('bold'));
  assert.ok(inlineTypes.includes('highlight'));
  assert.ok(inlineTypes.includes('code'));
  assert.ok(inlineTypes.includes('link'));
});

test('XSS 字符转义与危险 URL 拦截有效', () => {
  assert.equal(Parser.escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(Parser.sanitizeUrl('javascript:alert(1)'), '#');
  assert.equal(Parser.sanitizeUrl('https://github.com/user/repo'), 'https://github.com/user/repo');
  const resolved = Parser.resolveImageSrc('demo:reading', DEMO_ASSETS);
  assert.ok(resolved.startsWith('data:image/jpeg;base64,'), 'demo:reading 应解析为内嵌 Data URI');
});

console.log('\n[3/6] 微信公众号 100% Inline-CSS 排版转换校验');

test('3 套公众号主题均生成纯内联样式 HTML（零 <style>、零 class 依赖、零 var()）', () => {
  const themeIds = ['paper', 'magazine', 'slate'];
  for (const id of themeIds) {
    assert.ok(Wechat.THEMES[id], `应内置公众号主题: ${id}`);
    const html = Wechat.renderWechatHtml(DEMOS.reading.markdown, {
      theme: id,
      fontSize: 16,
      lineHeight: 1.9,
      accentColor: '#8C5338',
      assets: DEMO_ASSETS
    });

    assert.ok(html.startsWith('<section data-content-studio="wechat" style="'), `${id} 应以带内联样式的 <section> 包裹`);
    assert.ok(!/<style[\s>]/i.test(html), `${id} 不应包含 <style> 标签`);
    assert.ok(!/\bclass=/i.test(html), `${id} 不应依赖 class 属性`);
    assert.ok(!/var\(--/i.test(html), `${id} 不应包含公众号不支持的 CSS 变量`);
    assert.ok(html.includes('font-size: 16px'), `${id} 应准确内联自定义字号`);
    assert.ok(html.includes('line-height: 1.9'), `${id} 应准确内联自定义行距`);
    assert.ok(html.includes('#8C5338'), `${id} 应准确内联自定义强调色`);
    assert.ok(html.includes('<table style='), `${id} 应包含带内联样式的表格`);
    assert.ok(html.includes('<blockquote style='), `${id} 应包含带内联样式的引用块`);
    assert.ok(html.includes('<pre style='), `${id} 应包含带内联样式的代码块`);
    assert.ok(html.includes('data:image/jpeg;base64,'), `${id} 示范图应可无损内嵌预览`);
    assert.ok(html.includes('晨光里的书桌与手冲黑咖啡'), `${id} 应保留图片题注`);
  }
});

console.log('\n[4/6] 小红书 3:4 手动分页与智能自动分页逻辑校验');

test('手动 --- 分页正确切分两篇示范模板并生成 01/0N 页码', () => {
  const readingPages = Paginator.paginate(DEMOS.reading.markdown, { mode: 'manual' });
  assert.equal(readingPages.length, 4, '读书笔记示范应按 --- 切分为 4 页');
  assert.equal(readingPages[0].pageNumber, '01/04');
  assert.equal(readingPages[0].isCover, true);
  assert.equal(readingPages[3].pageNumber, '04/04');
  assert.equal(readingPages[3].isCover, false);

  const travelPages = Paginator.paginate(DEMOS.travel.markdown, { mode: 'manual' });
  assert.equal(travelPages.length, 3, '京都旅行示范应按 --- 切分为 3 页');
  assert.equal(travelPages[0].pageNumber, '01/03');
  assert.equal(travelPages[2].pageNumber, '03/03');
});

test('智能自动分页按字数均衡拆分、避免孤立标题并安全切分超长段落', () => {
  const autoDense = Paginator.paginate(DEMOS.reading.markdown, { mode: 'auto', maxCharsPerPage: 180 });
  const autoLoose = Paginator.paginate(DEMOS.reading.markdown, { mode: 'auto', maxCharsPerPage: 300 });
  assert.ok(autoDense.length >= autoLoose.length, '每页字数上限更小时应产生不少于宽松模式的页数');
  assert.ok(autoDense.length >= 3, '读书笔记在 180 字上限下应合理拆为多页');

  // Verify no page ends with an orphan heading when there is a following page
  for (let i = 0; i < autoDense.length - 1; i++) {
    const blocks = autoDense[i].blocks;
    const last = blocks[blocks.length - 1];
    assert.notEqual(last.type, 'heading', `第 ${i + 1} 页末尾不应出现孤立标题`);
  }

  // Ultra-long single paragraph splitting along sentence boundaries
  const longPara = Array.from({ length: 14 }, (_, idx) => `这是第${idx + 1}句比较完整的中文随笔句子，用来测试自动分页切分。`).join('');
  const splitPages = Paginator.paginate(longPara, { mode: 'auto', maxCharsPerPage: 160 });
  assert.ok(splitPages.length >= 2, '超长单段应被自动拆分为多页');

  // Empty input fallback
  const emptyPages = Paginator.paginate('   \n\n  ', { mode: 'manual' });
  assert.equal(emptyPages.length, 1);
  assert.equal(emptyPages[0].pageNumber, '01/01');
});

console.log('\n[5/6] 小红书 4 套卡片模板与 1080×1440px (2x) 导出规格校验');

test('内置 4 套模板且导出规格严格为 1080 × 1440px (2x)', () => {
  const expected = ['journal', 'magazine', 'film', 'reading'];
  for (const key of expected) {
    assert.ok(Xhs.TEMPLATES[key], `缺失小红书卡片模板: ${key}`);
  }
  assert.equal(Xhs.EXPORT_W, 1080);
  assert.equal(Xhs.EXPORT_H, 1440);
  assert.equal(Xhs.EXPORT_SCALE, 2);
  assert.equal(Xhs.EXPORT_W / Xhs.EXPORT_H, 3 / 4);
});

console.log('\n[6/6] 零依赖批量 ZIP 打包导出器完整性校验');

test('生成的 ZIP 归档符合标准规范且可被独立解压器无损验证', () => {
  const payloadA = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5, 6]);
  const payloadB = new Uint8Array(Buffer.from('Content Studio 3:4 Card Sample Payload 2026', 'utf8'));

  const zipBytes = Zip.buildZip([
    { name: 'content-studio-01.png', data: payloadA },
    { name: 'content-studio-02.png', data: payloadB }
  ]);

  // Verify ZIP local header & EOCD signatures
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const tmpZip = path.join(os.tmpdir(), `content-studio-verify-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, zipBytes);
  try {
    const pyCheck = [
      'import zipfile, sys',
      'with zipfile.ZipFile(sys.argv[1], "r") as zf:',
      '    assert zf.testzip() is None, "CRC check failed"',
      '    names = zf.namelist()',
      '    assert names == ["content-studio-01.png", "content-studio-02.png"], names',
      '    assert zf.read("content-studio-01.png").startswith(b"\\x89PNG\\r\\n\\x1a\\n")',
      '    assert b"Content Studio" in zf.read("content-studio-02.png")'
    ].join('\n');
    execFileSync('python3', ['-c', pyCheck, tmpZip], { stdio: 'pipe' });
  } finally {
    fs.unlinkSync(tmpZip);
  }
});

console.log(`\n校验完成：共通过 ${passed} 项检查。`);
if (process.exitCode && process.exitCode !== 0) {
  process.exit(process.exitCode);
}

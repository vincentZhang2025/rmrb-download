#!/usr/bin/env node
/**
 * 人民日报完整版PDF下载脚本
 * 
 * 用法:
 *   node download.js [日期或日期范围]
 *   node download.js 2026-06-03          # 下载单日
 *   node download.js 2026-06-01:2026-06-05  # 下载日期范围
 *   node download.js today               # 下载今日
 * 
 * 输出目录默认: 当前目录下的 rmrb_full/
 * 可通过 --output 参数指定: node download.js today --output D:\papers
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

let PDFDocument;
try {
  PDFDocument = require('pdf-lib').PDFDocument;
} catch {
  console.error('错误: 需要安装 pdf-lib 库');
  console.error('请运行: npm install pdf-lib');
  process.exit(1);
}

// ---- 配置 ----
const DEFAULT_OUTPUT = path.join(process.cwd(), 'rmrb_full');
const BASE_URL = 'https://paper.people.com.cn/rmrb/pc';
const MAX_NODE = 24; // 每天最多版面数
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // ms

// ---- 工具函数 ----
function parseArgs() {
  const args = process.argv.slice(2);
  const result = { dateRange: [], output: DEFAULT_OUTPUT };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--output' && args[i + 1]) {
      result.output = args[++i];
    } else {
      result.dateRange.push(args[i]);
    }
  }
  return result;
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateRange(input) {
  const dates = [];
  if (input === 'today') {
    dates.push(formatDate(new Date()));
  } else if (input.includes(':')) {
    const [start, end] = input.split(':').map(s => new Date(s));
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      dates.push(formatDate(new Date(d)));
    }
  } else {
    dates.push(input);
  }
  return dates;
}

function fetchUrl(url, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout }, res => {
      if (res.statusCode === 200) {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      } else {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ---- 核心逻辑 ----

/**
 * 获取某天的版面PDF链接
 * 返回: [{node, url}] 或空数组
 */
async function getPageLinks(dateStr) {
  const [y, m, d] = dateStr.split('-');
  const ym = y + m;
  const links = [];
  for (let i = 1; i <= MAX_NODE; i++) {
    const nodeUrl = `${BASE_URL}/layout/${ym}/${d}/node_${String(i).padStart(2, '0')}.html`;
    try {
      const html = (await fetchUrl(nodeUrl)).toString('utf8');
      const match = html.match(/attachement[^\s"']+\.pdf/);
      if (match) {
        links.push({ node: i, url: `${BASE_URL}/${match[0]}` });
      }
    } catch {
      break; // 超出版面数，停止
    }
  }
  return links;
}

/**
 * 下载单个版面PDF（带重试）
 */
async function downloadPage(pageInfo) {
  for (let retry = 0; retry < MAX_RETRIES; retry++) {
    try {
      const buf = await fetchUrl(pageInfo.url);
      return buf;
    } catch (e) {
      if (retry < MAX_RETRIES - 1) {
        await sleep(RETRY_DELAY);
      }
    }
  }
  return null; // 下载失败
}

/**
 * 合并多个PDF buffer为一个PDF
 */
async function mergePdfs(buffers) {
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    try {
      const pdf = await PDFDocument.load(buf);
      const pages = await merged.copyPages(pdf, pdf.getPageIndices());
      pages.forEach(pg => merged.addPage(pg));
    } catch {
      // 跳过损坏的PDF
    }
  }
  return await merged.save();
}

/**
 * 下载某天的人民日报完整版
 */
async function downloadDay(dateStr, outputDir) {
  const outputFile = path.join(outputDir, `rmrb_full_${dateStr}.pdf`);

  // 断点续传：已存在的文件跳过
  if (fs.existsSync(outputFile)) {
    const sizeMB = (fs.statSync(outputFile).size / 1024 / 1024).toFixed(2);
    console.log(`${dateStr}: 已存在 (${sizeMB} MB)，跳过`);
    return { date: dateStr, status: 'skip', size: sizeMB };
  }

  // 获取版面链接
  const pageLinks = await getPageLinks(dateStr);
  if (pageLinks.length === 0) {
    console.log(`${dateStr}: 无可用版面`);
    return { date: dateStr, status: 'no_pages' };
  }

  // 下载各版面
  const pdfBuffers = [];
  const failed = [];
  for (const pl of pageLinks) {
    const buf = await downloadPage(pl);
    if (buf) {
      pdfBuffers.push(buf);
      process.stdout.write(` ${pl.node}(${(buf.length / 1024).toFixed(0)}K)`);
    } else {
      failed.push(pl.node);
      process.stdout.write(` ${pl.node}(FAIL)`);
    }
  }

  // 合并
  if (pdfBuffers.length === 0) {
    console.log(`\n${dateStr}: 全部下载失败`);
    return { date: dateStr, status: 'all_failed' };
  }

  const merged = await mergePdfs(pdfBuffers);
  fs.writeFileSync(outputFile, Buffer.from(merged));
  const sizeMB = (merged.length / 1024 / 1024).toFixed(2);

  const failMsg = failed.length > 0 ? ` (缺版面: ${failed.join(',')})` : '';
  console.log(`\n${dateStr}: ${pdfBuffers.length}版 → ${sizeMB} MB${failMsg}`);

  return { date: dateStr, status: 'ok', pages: pdfBuffers.length, size: sizeMB, failed };
}

// ---- 主入口 ----
async function main() {
  const { dateRange, output } = parseArgs();

  if (dateRange.length === 0) {
    console.log('用法: node download.js <日期或范围> [--output 目录]');
    console.log('示例:');
    console.log('  node download.js today');
    console.log('  node download.js 2026-06-03');
    console.log('  node download.js 2026-06-01:2026-06-05');
    process.exit(1);
  }

  // 解析所有日期
  const dates = [];
  for (const input of dateRange) {
    dates.push(...parseDateRange(input));
  }

  // 确保输出目录存在
  if (!fs.existsSync(output)) {
    fs.mkdirSync(output, { recursive: true });
  }

  console.log(`\n=== 人民日报完整版PDF下载 ===`);
  console.log(`日期: ${dates.join(', ')}`);
  console.log(`输出: ${output}\n`);

  const results = [];
  for (const d of dates) {
    const result = await downloadDay(d, output);
    results.push(result);
  }

  // 汇总
  const ok = results.filter(r => r.status === 'ok');
  const skip = results.filter(r => r.status === 'skip');
  const fail = results.filter(r => r.status !== 'ok' && r.status !== 'skip');

  console.log(`\n=== 下载完成 ===`);
  if (ok.length) console.log(`成功: ${ok.length}天 (${ok.reduce((s, r) => s + parseFloat(r.size), 0).toFixed(2)} MB)`);
  if (skip.length) console.log(`跳过: ${skip.length}天 (已存在)`);
  if (fail.length) console.log(`失败: ${fail.length}天`);
}

main().catch(err => {
  console.error('致命错误:', err.message);
  process.exit(1);
});

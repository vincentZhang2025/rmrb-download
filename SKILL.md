---
name: rmrb-download
description: 人民日报完整版PDF下载工具。下载指定日期的人民日报所有版面PDF并合并为完整版单文件。支持单日下载、日期范围批量下载、断点续传。触发词：下载人民日报、人民日报下载、下载报纸、下载今日报纸、rmrb、人民日报PDF。当用户要求下载某天或某段时间的人民日报时使用此skill。
---

# 人民日报完整版PDF下载

## 工作原理

1. 访问人民网报纸版面页面，提取各版面的PDF下载链接
2. 下载所有版面PDF（通常工作日20版，周末8版）
3. 使用 pdf-lib 合并为单个完整版PDF文件

## 依赖

- Node.js >= 14
- npm 包: pdf-lib（首次使用需安装）

## 使用方式

### 首次使用：安装依赖

```bash
cd <skill_dir>/scripts
npm install pdf-lib
```

### 下载命令

```bash
# 下载今日
node <skill_dir>/scripts/download.js today

# 下载指定日期
node <skill_dir>/scripts/download.js 2026-06-03

# 下载日期范围
node <skill_dir>/scripts/download.js 2026-06-01:2026-06-05

# 指定输出目录
node <skill_dir>/scripts/download.js today --output D:\papers
```

### 执行流程

1. 解析用户请求，确定日期范围
2. 运行 `download.js`，传入日期参数
3. 默认输出目录: `~/.qclaw/workspace/rmrb_full/`（可通过 --output 指定）
4. 文件命名: `rmrb_full_YYYY-MM-DD.pdf`
5. 已存在的文件自动跳过（断点续传）

### 典型用法

用户说"下载今日人民日报"：
```bash
node <skill_dir>/scripts/download.js today --output C:\Users\Administrator\.qclaw\workspace\rmrb_full
```

用户说"下载5月25日到5月31日的人民日报"：
```bash
node <skill_dir>/scripts/download.js 2026-05-25:2026-05-31 --output C:\Users\Administrator\.qclaw\workspace\rmrb_full
```

## 注意事项

- 工作日通常20版，周末8版，属正常现象
- 部分版面可能下载失败（如广告版），脚本会跳过并继续
- PDF为图片版，文字提取需OCR
- 如遇网络超时，重新运行即可（断点续传）

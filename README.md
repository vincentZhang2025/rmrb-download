# rmrb-download

人民日报完整版PDF下载工具 - OpenClaw Skill

下载指定日期的人民日报所有版面PDF并合并为完整版单文件。

## 功能

- 下载单日或日期范围的人民日报完整版PDF
- 自动获取所有版面（工作日通常20版，周末8版）
- 合并为单个PDF文件
- 断点续传：已下载的文件自动跳过

## 安装

1. 安装 OpenClaw / QClaw
2. 将此 skill 放入 `~/.qclaw/skills/` 目录
3. 安装依赖：
```bash
cd scripts
npm install
```

## 使用

```bash
# 下载今日
node scripts/download.js today

# 下载指定日期
node scripts/download.js 2026-06-03

# 下载日期范围
node scripts/download.js 2026-06-01:2026-06-05

# 指定输出目录
node scripts/download.js today --output /path/to/output
```

## 技术细节

- 版面页面URL: `https://paper.people.com.cn/rmrb/pc/layout/YYYYMM/DD/node_XX.html`
- PDF链接格式: `https://paper.people.com.cn/rmrb/pc/attachement/YYYYMM/DD/<uuid>.pdf`
- 每个版面有独立PDF，UUID动态生成需逐页获取
- 使用 [pdf-lib](https://pdf-lib.js.org/) 合并PDF

## License

MIT

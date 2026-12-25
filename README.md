# Content Studio · 个人创作排版工具

纯前端、零后端、零付费 API 依赖的个人创作排版工具。同一份 Markdown 左侧书写、右侧实时预览，内容自动保存至浏览器 `localStorage`，适合读书笔记、生活复盘与旅行美食随笔的日常排版和发布。

## 核心功能

- **模式 A · 微信公众号排版器**
  - 内置 3 套克制耐看的排版主题：**极简纸感** / **杂志衬线** / **清爽科技灰**；
  - 支持自由调节字号（14–18px）、行距（1.60–2.05）与强调色（6 套预设 + 自定义取色）；
  - 完整支持标题、引用块、列表、代码块、表格、加粗、`==高亮==` 与图片题注；
  - **一键复制到公众号**：所有样式自动转为纯内联 CSS（无 `<style>`、无 `class`、无 CSS 变量），直接粘贴至微信公众号后台编辑器样式 100% 还原。
- **模式 B · 小红书 3:4 图文卡片生成器**
  - 支持用 `---` 手动分页，也支持按字数自动智能分页（避免孤立标题、按句意拆分长段）；
  - 内置 4 套高质感卡片模板：**暖白手账** / **极简杂志封面** / **胶片日记** / **素雅读书卡**；
  - 支持自定义页眉小标、页码（如 `01/04`）、底部个人署名、插图上传与圆角裁切；
  - 原生 Canvas 2x 高清渲染（**1080 × 1440px**），支持**单张导出 PNG** 与零依赖**一键 ZIP 批量打包导出**。
- **开箱即用与响应式适配**
  - 内置 2 篇示范文章（《慢思考与留白》读书复盘、《京都雨天散步记》旅行美食日记），打开即可切换主题与导出；
  - 桌面端左右分栏，移动端自动切换「编辑 / 预览」视图。

## 本地直接使用（零构建）

无需安装任何依赖或启动服务端，直接用浏览器双击打开项目根目录的 `index.html` 即可使用（全部模块采用经典脚本加载、内嵌示范图 Data URI 与纯前端 ZIP 打包器，在 `file://` 协议下也可正常导出高清 PNG 与 ZIP）。

如需以本地静态服务器预览：

```bash
cd content-studio
python3 -m http.server 8080
# 浏览器访问 http://localhost:8080
```

## 部署到 GitHub Pages

1. 将整个 `content-studio` 目录推送至任意 GitHub 仓库（如 `content-studio`）。
2. 打开仓库的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 中选择 **Deploy from a branch**。
4. Branch 选择 `main`，目录选择 `/ (root)`（若项目在子目录中则将 `content-studio` 内容放至仓库根目录），点击 **Save**。
5. 等待约 1 分钟即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问。

## 运行自动化质量校验

项目附带零依赖 Node.js 自动化校验脚本（需要 Node 18+ 与 Python 3），用于验证全部 JS 语法、Markdown 解析、公众号内联 CSS 转换、3:4 分页逻辑及 ZIP 打包完整性：

```bash
node scripts/verify.mjs
```

## 目录结构

```text
content-studio/
├── index.html              # 主入口（可直接双击打开）
├── css/studio.css          # 纸感克制编辑台样式与响应式布局
├── js/
│   ├── demo-assets.js      # 内嵌示范图 Data URI（保障 file:// 零跨域导出）
│   ├── demos.js            # 2 篇开箱示范文章
│   ├── markdown-parser.js  # 零依赖 Markdown AST 与行内语法解析器
│   ├── wechat-renderer.js  # 公众号 3 套主题与 100% 内联 CSS 转换器
│   ├── xhs-paginator.js    # 小红书 3:4 手动 / 智能自动分页引擎
│   ├── xhs-renderer.js     # 原生 Canvas 2D 高清 1080×1440px 卡片渲染器
│   ├── zip-builder.js      # 零依赖标准 ZIP（CRC32 + STORE）打包器
│   └── app.js              # 交互状态与 localStorage 自动保存控制器
├── assets/                 # 示范静态摄影图文件
├── scripts/verify.mjs      # 自动化校验脚本
└── README.md
```

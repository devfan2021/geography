# 🌏 地理学习舱 · Geo Atlas

面向上海五•四学制地理的**多年级学习网站**。当前第一阶段聚焦 **七年级上册（中国地理总论）期末复习**；
内容层按“学段 stage → 单元 unit → 考点 topic → 题目 question”组织，后续加入 7 下、补齐 6 年级、衔接中考/会考与跨学科案例分析时，只需新增内容包。

- 前端：Vite + Vue 3 + TypeScript + Pinia + Vue Router（`app/`）
- 内容层：JSON 内容包（`content/`）+ 题目配图（`app/public/media/`）
- 原始资料：`resource/`（不计入 git，约 876 MB）
- 内容流水线：`scripts/`（从解析版 PDF 抽取 → 结构化 → 校验）
- 本地服务：`serve.py`（支持 HTTP Range 分片，托管前端构建产物与 `/resource` 原始 PDF）

## 快速开始

```bash
./serve.sh          # 首次会自动 npm install + build，然后启动 http://localhost:8642/
```

开发模式（前端热更新，`/resource` 代理到 8642）：

```bash
python3 serve.py          # 终端 1：提供资料 PDF
cd app && npm run dev     # 终端 2：打开 http://localhost:5173/
```

> 请通过本地服务器访问：电子教科书约 471 MB、图册约 245 MB，阅读器需要 HTTP Range 分片按需加载。
> 直接双击 `dist/index.html`（file://）无法分片读取 PDF。

常用命令：

```bash
cd app && npm run build              # 构建到 app/dist
python3 scripts/validate_content.py  # 校验内容包（结构、引用、图片/PDF 是否存在）
python3 scripts/build_content.py     # 由 /tmp/geo_raw.json 重建 questions/papers/cards
python3 scripts/build_resources.py   # 扫描 resource/7上 生成资料目录 resources.json
/tmp/geovenv/bin/python scripts/extract_pdf.py  # 用 PyMuPDF 从解析版 PDF 抽取题目与配图（构建期一次性）
```

## 第一阶段（7 上期末）功能

| 模块 | 路由 | 说明 |
|---|---|---|
| 学习驾驶舱 | `/` | 考试倒计时、今日任务（闪卡/刷题/错题）、优先突破考点、5 单元进度、最近模考、提分路线、多年级规划 |
| 学习地图 | `/map` | 5 单元 19 个考点全景图，显示每个考点的练习状态（未练/薄弱/掌握）与入口（精讲/练题/闪卡） |
| 考点精讲 | `/topic/:id` | 教师视角：课标要求、核心知识、常见设问与答题模板、易错陷阱、记忆口诀、关联易错点、关联真题在线解析 |
| 记忆闪卡 | `/cards` | 81 张卡片；按单元/考点筛选、只练未掌握、重新打乱；三档掌握度（不会/模糊/会了）；Space 翻面、1/2/3 评分、←/→ 翻卡 |
| 刷题训练 | `/practice` | 每日一练（未做题+错题优先）、随机摸底、错题复练、按单元/考点/题量自选；选择题即时判分，非选择题“参考答案 + 自评”；答错自动入错题本 |
| 错题本 | `/wrong` | 待攻克/已攻克；按错因、单元筛选；修改错因；查看解析、回看考点；标记攻克、重新攻克、移出；一键错题复练（答对自动攻克） |
| 模考中心 | `/exams` | 10 套试卷：5 单元达标卷 + 2 整卷（2024-2025 期末卷、2025-2026 模拟卷）+ 3 套考题猜想专项；显示历史最好成绩、原卷 PDF |
| 模考考场 | `/exam/:id` | 计时自动交卷、答题卡、刷新/断线会话恢复；交卷后选择题自动判分，非选择题对照参考答案逐题自评（对/半对/错），生成报告 |
| 学习报告 | `/report` | 累计报告（闪卡掌握率、刷题正确率、模考平均、19 考点热力图、能力层级与题型得分率、模考趋势）；单次模考逐题报告与错题回顾 |
| 易错诊所 | `/clinic` | 13 个高频易错专题（典型错法 + 纠错辨析 + 关联考点 + 专项题组） |
| 资料中心 | `/resources` | 43 份 PDF：教科书/图册、核心考点、培优卷、期末真题与模拟卷、考题猜想、考点大串讲、速记清单（含 7 下预览） |
| PDF 阅读器 | `/reader?rel=` | 基于 pdf.js；Range 分片、目录大纲、全文搜索、适应宽度/缩放、键盘翻页、移动端滑动与双指缩放、断点续读 |
| 计划与设置 | `/settings` | 考试日期、每日目标、进度 JSON 导出/导入/重置、旧版迁移说明、多年级路线与内容统计 |

## 内容规模（7 上）

- 5 个单元 · 19 个考点（含精讲/口诀/陷阱/答题模板）· 13 个易错专题
- 258 道去重题目（选择 228 / 填空 4 / 综合 26；其中 252 题属 7 上范围，6 道跨册拓展题保留在试卷中但不进入单元练习/统计）；123 题带配图
- 10 套试卷：`unit1`–`unit5` 单元达标卷（培优）、`final2425` 期末卷（25 题 / 100 分 / 60 min）、`mock2526` 模拟卷（29 题 / 100 分 / 60 min）、`drill01`–`drill03` 考题猜想
- 81 张闪卡（由旧版静态站迁移，保留 `legacyKey` 以兼容旧进度）
- 43 份 PDF 资料索引（`content/7a/resources.json`）

## 目录结构

```
.
├── app/                      # Vue 3 应用
│   ├── src/
│   │   ├── content.ts        # 内容层类型、索引与查询工具
│   │   ├── stores/progress.ts# 学习进度（Pinia + localStorage 迁移/备份）
│   │   ├── pages/            # Dashboard / StudyMap / TopicDetail / Flashcards /
│   │   │                     # Practice / WrongBook / Exams / ExamRunner / Report /
│   │   │                     # Clinic / Resources / Reader / Settings
│   │   ├── components/       # QuestionCard / ZoomImg / ScoreRing
│   │   └── styles/main.css   # 设计系统（纸感 + 墨绿/赭石）
│   ├── public/media/7a/      # 题目配图（按 paperId 分目录）
│   └── dist/                 # 构建产物（serve.py 托管）
├── content/
│   ├── manifest.json         # 多学段规划（7上 active，7下/6年级/中考 planned）
│   └── 7a/
│       ├── units.json        # 单元与考点精讲内容
│       ├── misconceptions.json
│       ├── questions.json    # 258 题（题干/材料/答案/解析/图片/难度/能力/易错点/来源）
│       ├── papers.json       # 10 套试卷（分节与每题分值）
│       ├── cards.json        # 81 张闪卡
│       └── resources.json    # 资料目录
├── scripts/
│   ├── extract_pdf.py        # PDF → 原始题目 + 裁图（PyMuPDF，构建期）
│   ├── build_content.py      # 原始题目 → 内容包（分类/去重/组卷/迁移闪卡）
│   ├── build_resources.py    # 扫描 resource 生成资料目录
│   └── validate_content.py   # 内容完整性校验
├── serve.py / serve.sh       # 本地服务器（SPA 回退 + /resource Range 206）
├── release.sh                # 云端构建并发布到 Nginx 目录（校验 → npm ci → build → 发布）
├── sync-resources.sh         # 本地执行：rsync 同步 resource/ 到云端项目目录
├── resource/                 # 原始资料（gitignored）
└── site/                     # 旧版纯静态站（保留作对照，可删除）
```

## 内容数据约定（新增学段时参考）

- `questions.json` 字段：`id, paperId, number, unit, topicId, topicIds[], misconceptionIds[], scope('7a'|'other'), type('choice'|'fill'|'comprehensive'), stem, material?, images[], optionImages?, options[{key,text}], answer, explanation, subQuestions[{no,prompt,answer,explanation}], difficulty(1-3), ability('识记'|'理解'|'应用'|'综合'), source{paperId,number,page,pdf}`
- `papers.json` 字段：`id, kind('unit'|'final'|'mock'|'drill'), unit?, title, subtitle, minutes, fullScore, sections[{title, kind, questions[{id,score}]}], sourceName, pdf`
- `cards.json` 字段：`id, unit, topicId, legacyKey, q, a, wrong[], why`
- 新增 7 下/六年级：在 `content/` 下增加对应内容包（如 `content/7b/...`），在 `manifest.json` 把对应 stage 改为 `active`，前端按学段切换读取即可复用全部学习与测评闭环。

## 进度与隐私

- 所有学习数据（闪卡掌握度、qstats、错题本、练习/模考记录、阅读页码）保存在浏览器 `localStorage` 的 `geo-atlas-v1`，不上传服务器。
- 首次打开会自动迁移旧版静态站 `site/` 的进度（`geo-7a-final-v2` / `geo-7a-final-v1`）：闪卡掌握度（按 `legacyKey` 映射）与阅读页码。
- 换设备前请在「计划与设置」导出 JSON 备份，再在新设备导入。

## 发布到云端（方案 B：Nginx，资源与产物分离）

约定目录（均可按实际环境调整）：

| 用途 | 目录 | 来源 |
|---|---|---|
| 云端 git 仓库 | `/root/paseo-agent/geography` | 云端 `git clone` / `git pull` |
| PDF 等原始资料 | `/root/data-resource/geography/`（下含 `7上/...`） | 本地电脑运行 `./sync-resources.sh` 同步（已在 `.gitignore`，不随 git 走） |
| Nginx 站点根目录 | `/var/www/geography`（对外访问 `/geography/`） | 云端运行 `./release.sh` 构建并发布 |

> 资源目录与 git 仓库目录相互独立；同步目标写在本地 `.deploy.env` 的 `REMOTE_DIR` 中，Nginx 的 `/geography/resource/` alias 指向同一目录即可。

### 首次准备（服务器）

- 安装 Node ≥ 20.19（或 ≥ 22.12）、python3、rsync、nginx；若系统默认 Node 偏旧，`release.sh` 会自动挑选 `/usr/local/node-*` 或 nvm 下的合规版本。
- 拉取代码并允许发布目录写入：

```bash
git clone <仓库地址> /root/paseo-agent/geography
mkdir -p /var/www/geography
```

### 1）资源同步（在本地电脑执行）

服务器地址、端口、目录与登录方式都保存在**本地** `.deploy.env`（已加入 `.gitignore`，不会提交；模板见 `.deploy.env.example`）：

```bash
cp .deploy.env.example .deploy.env && chmod 600 .deploy.env
# 编辑 .deploy.env：填 REMOTE_HOST / REMOTE_USER / REMOTE_PORT / REMOTE_DIR
# 登录凭据优先推荐 SSH_KEY（专用部署密钥），也可留 REMOTE_PASSWORD 作备用
```

首次使用密钥时，把本地公钥加入服务器（仅一次）：

```bash
# 本地查看公钥
cat ~/.ssh/geo_atlas_deploy.pub
# 服务器上执行（或写入 /root/.ssh/authorized_keys）
echo 'ssh-ed25519 AAAA... geo-atlas-deploy' >> /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
```

之后同步只需：

```bash
./sync-resources.sh                       # 本地 resource/ → REMOTE_DIR（断点续传，只传变化文件）
DELETE=1 ./sync-resources.sh              # 可选：删除云端多余文件
DRY_RUN=1 ./sync-resources.sh             # 可选：只演练
DEPLOY_CONF=/path/to/other.env ./sync-resources.sh   # 可选：使用其它配置文件
```

### 2）产物构建并发布（在云端仓库目录执行）

默认按 `/geography/` 子路径构建，并发布到 `/var/www/geography`（适配 `/etc/nginx/default.d/geography.conf` 的二级目录站点）：

```bash
cd /root/paseo-agent/geography
./release.sh                              # 构建（base=/geography/）→ 发布到 /var/www/geography
./release.sh /data/www/geography          # 或自定义 Nginx 站点目录
SITE_BASE=/ ./release.sh                  # 若独立域名根路径部署
SKIP_INSTALL=1 ./release.sh               # 跳过 npm ci，复用已有 node_modules
```

脚本会：自动挑选满足版本要求的 Node（如 `/usr/local/node-v24.24.0`）→ 校验内容包（若存在 `resource/`）→ 安装依赖并按 `VITE_BASE` 构建 → 将 `app/dist` 同步到发布目录（`rsync --delete`，旧文件自动清理）。

### Nginx 配置（`/geography/` 子目录部署）

```nginx
# /etc/nginx/default.d/geography.conf（server 块内 include）
location = /geography {
    return 301 /geography/;
}

# 资料 PDF：指向资源同步目录，Nginx 原生支持 Range/206
location /geography/resource/ {
    alias /root/data-resource/geography/;
    add_header Accept-Ranges bytes;
    expires 7d;
}

# 带 hash 的构建产物可长期缓存
location ~ ^/geography/assets/ {
    root /var/www;
    expires 30d;
    access_log off;
}

# 前端静态文件 + SPA history 路由回退
location /geography/ {
    root /var/www;
    index index.html;
    try_files $uri $uri/ /geography/index.html;
    expires -1;
    add_header Cache-Control "no-cache";
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

> 权限提示：`/root` 默认权限为 `550`，nginx 进程无法穿越到 `/root/data-resource/...`（会返回 403）。需执行一次：
> `setfacl -m u:nginx:--x /root`（仅授予 nginx 穿越权限，不能列举 `/root` 目录内容）。ACL 随文件系统持久保存。

验收：`curl -I http://<服务器>/geography/exams` 返回 200；`curl -I -H "Range: bytes=0-99" "http://<服务器>/geography/resource/7%E4%B8%8A/<任一PDF>"` 返回 206。

### 日常更新

```bash
# 云端：更新代码并发布
cd /srv/geo-atlas && git pull && ./release.sh

# 本地：资料有新增/替换时同步
./sync-resources.sh
```

## 旧版说明

`site/` 为第一阶段之前的纯静态版本（commit `ddd41eb`），其 `serve.py` 只服务旧站。新版统一由根目录 `serve.py` / `serve.sh` 启动；确认不再需要旧站后可删除 `site/`。

<p align="center">
  <img src="docs/assets/stack-trail-cover.jpg" alt="Stack Trail：从模糊想法出发，沿证据路线抵达可交付产品" width="100%">
</p>

<h1 align="center">Stack Trail</h1>

<p align="center">
  <strong>别看整座山，只抵达下一个路标。</strong><br>
  用一个真实项目，把产品判断、设计、构建、验证、运营与作品表达连成可回溯的全栈实践路线。
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="docs/README.md">文档地图</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a> ·
  <a href="SECURITY.md">安全说明</a>
</p>

<p align="center">
  <a href="https://github.com/chenzhiyong1994/stack-trail/actions/workflows/ci.yml"><img src="https://github.com/chenzhiyong1994/stack-trail/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-0.14.0-cb321b" alt="0.14.0">
  <img src="https://img.shields.io/badge/Node.js-22%2B-174d40?logo=nodedotjs&logoColor=white" alt="Node.js 22+">
  <img src="https://img.shields.io/badge/data-local--first-c8ee61" alt="Local-first data">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173f35" alt="MIT License"></a>
</p>

AI 让“做出一个 Demo”越来越快，但把一个想法推进到真实验证，仍然很容易卡在中间：下一步不清楚、证据散落、AI 贡献和个人判断混在一起，最后也很难讲清自己究竟完成了什么。

Stack Trail 不是课程列表，也不替你生成一份看起来完整的答案。它是一套本地优先的项目推进工具：把大目标拆成唯一下一步，用任务、证据、决策和关卡保留过程，再从同一份真实数据生成能力反馈与作品集。

## 它解决什么

| 常见断点 | Stack Trail 的做法 |
| --- | --- |
| 面对完整项目，不知道今天先做什么 | 每次只突出一个路标；用周结果、优先任务和 30–180 分钟工作会话推进 |
| “做完了”却无法证明为什么这样做 | 让成果、证据、反向信号、决策变化和版本历史彼此关联 |
| AI 给了很多建议，却模糊了个人贡献 | 单独记录 AI 做了什么、用户检查了什么，以及建议是否被采纳 |
| 测试、运营和结果常被留到最后 | 用四个硬关卡、行为测试、结果指标和冷启动实验约束完整闭环 |
| 项目结束后，又要重新拼一份案例 | 直接从过程数据生成速览、完整案例、复盘、答辩稿和求职发布包 |

## 一条完整路线

```mermaid
flowchart LR
    A["能力诊断"] --> B["三天热身"]
    B --> C["个人主项目"]
    C --> D["选题关"]
    D --> E["方案关"]
    E --> F["Demo 关"]
    F --> G["发布关"]
    G --> H["冷启动与结果"]
    H --> I["作品集与调优"]
```

关卡不按“花了多久”放行，而按材料是否可检查、结论是否有证据、责任边界是否说清来判断。早期关卡回退时，下游结论会失效，但已经留下的材料不会被删除。

## 真实产品界面

<p align="center">
  <img src="docs/assets/execution-cockpit.jpg" alt="Stack Trail 实战驾驶舱：唯一下一步、周结果、关卡预演与阻断雷达" width="100%">
</p>

<p align="center">
  <img src="docs/assets/capability-map.jpg" alt="Stack Trail 能力成长地图：阶段、五域画像与下一步成长计划" width="49%">
  <img src="docs/assets/portfolio.jpg" alt="Stack Trail 作品集：由真实项目材料生成的多种案例叙事" width="49%">
</p>

> 截图来自本地应用的真实渲染，使用合成演示内容，不包含真实用户、公司、访谈或项目资料；封面为项目原创生成素材。

## 现在可以做什么

### 推进真实工作

- 首次能力诊断、三天热身，以及可配置的个人主项目；
- 选题、方案、Demo、发布四个证据关卡和 16 个结构化任务；
- 每周唯一结果、最多三个优先任务、可恢复的专注工作会话；
- 阻断雷达、关卡预演、周复盘与完整活动时间线。

### 建立证据链

- 结构化证据库，支持强弱程度与支持、反向、中性立场；
- 关键决策、引用证据、结果记录、编辑和反转；
- 匿名行为测试、改版前后复测、重复阻碍与样本治理；
- 最多三个核心结果指标，以及基线、目标、检查点和口径排除。

### 在边界内使用 AI

- 关键追问、相邻示例、Rubric 检查、下一步拆解四种陪练入口；
- 模型调用统一经过服务端 Adapter，不把密钥放进浏览器；
- 请求校验、上下文上限、超时止损和截断披露；
- 没有配置模型或调用失败时自动使用静态陪练，任务与 Rubric 仍可继续。

### 把过程变成作品

- L0–L3 阶段、产品/设计/构建/质量/运营五域与六项共同脊柱；
- 3 分钟速览、完整案例、项目复盘和项目答辩四种叙事；
- 分层项目介绍、简历条目、证据附件与离线 HTML 求职发布包；
- JSON 备份、恢复点、Markdown/CSV 导出和调优日志。

## 快速开始

需要 Node.js 22+ 与 npm。

```bash
git clone https://github.com/chenzhiyong1994/stack-trail.git
cd stack-trail
npm ci
npm run dev
```

打开 `http://localhost:5173`。默认不需要模型密钥；前端和静态陪练可以直接使用。

如果要接入兼容 OpenAI Responses API 的模型，在启动服务的同一进程环境中设置以下变量：

```text
AI_API_KEY=your-server-side-key
AI_MODEL=your-model
AI_BASE_URL=https://api.openai.com/v1
```

变量名模板见 [`.env.example`](.env.example)。项目不会自动读取 `.env`，也不会向浏览器下发 `AI_API_KEY`。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 同时启动 Vite 前端与 Express 服务 |
| `npm test` | 运行领域、状态迁移、可访问性和服务边界测试 |
| `npm run build` | 类型检查并生成生产构建 |
| `npm run check:bundle` | 检查首屏和异步模块 gzip 预算 |
| `npm run check:public` | 检查待公开文件、常见凭证和个人路径泄露 |
| `npm run check` | 运行公开性、测试、构建和包体完整门禁 |

生产构建后可使用 `NODE_ENV=production npm start` 同时托管前端与 `/api`。当前服务没有账号、远程数据库和公网级限流，不应直接作为公开多用户服务部署。

## 系统怎样工作

```mermaid
flowchart LR
    UI["React UI"] --> DOMAIN["领域规则与状态图"]
    DOMAIN --> STORE["版本化 localStorage"]
    STORE --> EXPORT["JSON / Markdown / CSV / HTML"]
    UI --> API["Express /api/coach"]
    API --> ADAPTER["模型 Adapter"]
    ADAPTER --> MODEL["可选模型服务"]
    ADAPTER --> FALLBACK["静态陪练降级"]
    DOMAIN --> ASSETS["任务 · 证据 · 决策 · 测试 · 结果"]
    ASSETS --> PORTFOLIO["能力反馈与作品集"]
```

核心代码入口：

- [`src/domain.ts`](src/domain.ts)：任务、关卡、证据、决策和进度规则；
- [`src/storage.ts`](src/storage.ts)：schema v11、迁移、原子写入与恢复；
- [`src/features/`](src/features/)：驾驶舱、验证、能力、作品集、冷启动与求职发布；
- [`server/ai-adapter.ts`](server/ai-adapter.ts)：模型无关的陪练适配与静态降级；
- [`server/index.ts`](server/index.ts)：API、安全响应头与生产静态托管。

完整材料从[文档地图](docs/README.md)进入。

## 数据与隐私边界

- 项目数据默认只保存在当前浏览器，并可导出备份；仓库不包含遥测、账号或云同步实现。
- 只有在配置模型后，当前任务所需的成果、依据和证据上下文才会发送到你选择的模型服务商；提交前应先脱敏。
- 真实姓名、联系方式、企业机密、未公开访谈原文和任何 API Key 都不应进入仓库、Issue、截图或模型上下文。
- 应用会从 Google Fonts 加载字体；核心项目数据不会随字体请求发送。
- 公开源码不等于已经适合托管为公共 SaaS。当前架构明确面向单浏览器、单用户自测。

更多安全问题请查看[安全与隐私报告方式](SECURITY.md)。

## 当前状态与边界

当前版本为 **v0.14.0 单用户自测 MVP**。自动化门禁覆盖 83 项测试、完整状态迁移、随机损坏修复、服务边界、构建和包体预算，但仍不会把本地验证描述成生产成熟度。

仍待真实项目长期验证的内容包括：

- 6–8 周完整项目能否在不绕过规则的情况下持续走通；
- Rubric 对真实材料是否过松或过严；
- AI 陪练的长期帮助度、成本和失败恢复体验；
- 何时值得从本地存储升级到身份、数据库与受邀试用。

项目不会把 AI 反馈包装成专家认证，也暂不实现社区、支付、招聘交易或多人协作。路线与退出条件见[长程开发路线](docs/development-roadmap.md)。

## 参与项目

比起“再加一个功能”，这里更欢迎能暴露真实断点的贡献：可复现的状态错误、证据链缺口、Rubric 误判、无障碍问题、迁移失败、隐私风险，以及让一段复杂流程更容易理解的小改进。

提交前请阅读[贡献指南](CONTRIBUTING.md)与[社区行为准则](CODE_OF_CONDUCT.md)。涉及凭证、私人材料或越权访问的问题，请不要公开开 Issue，改用 [GitHub Private Vulnerability Reporting](SECURITY.md)。

本项目采用 [MIT License](LICENSE)。

---

<p align="center">
  如果你也在尝试把“会用 AI”变成一条能交付、能验证、也能讲清楚的真实路径，欢迎带着一个经过脱敏的失败案例来讨论。
</p>

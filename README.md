# Stack Trail

面向产品经理的 AI 辅助全栈能力培养 Web 应用。当前已完成单人自测 MVP 的第一个可运行版本。

它不是课程列表，而是一条可实际推进的产品构建路线：

`能力诊断 → 三天热身 → 个人主项目 → 四个硬关卡 → 作品集 → 调优清单`

## 当前版本

v0.1 覆盖：

- 首次引导、轻量能力诊断和人机责任确认；
- 成长首页与唯一下一步；
- “用户访谈洞察整理器”三天热身任务；
- 选题、方案、Demo、发布四个证据关卡；
- 成果、决策依据、AI 贡献、证据和复盘保存；
- “通过 / 需修改”Rubric 预检与关卡回退；
- 追问、示例、Rubric 检查、下一步拆解四种 AI 陪练入口；
- 基于通过证据的能力图谱；
- 从关卡材料生成的作品集预览；
- 产品调优日志、CSV 导出和完整 JSON 备份/恢复。

当前数据采用版本化 `localStorage` 持久化，适合发起人单人自测。模型密钥只在服务端读取；未配置模型或模型不可用时，应用自动使用静态陪练，任务和 Rubric 不受影响。

## 本地运行

需要 Node.js 22+。

```bash
npm install
npm run dev
```

打开 `http://localhost:5173`。前端开发服务会将 `/api` 请求代理到 `http://localhost:8787`。

可选：复制 `.env.example` 为 `.env` 并填写服务端模型配置。运行前需要把环境变量加载到当前进程；项目不会读取或向浏览器下发 API Key。

```bash
npm run test
npm run build
```

生产构建后，以 `NODE_ENV=production npm start` 启动 Express 服务即可同时托管 `dist` 和 `/api/coach`。

## 必读材料

1. [产品框架](docs/product-framework.md)
2. [开发交接说明](docs/development-handoff.md)
3. [长程开发路线](docs/development-roadmap.md)
4. [项目协作规则](AGENTS.md)

## 技术结构

- `src/domain.ts`：核心对象、关卡蓝图、进度和静态材料预检；
- `src/storage.ts`：版本化本地持久化、备份和恢复；
- `src/App.tsx`：单人 P0 工作流和界面；
- `server/ai-adapter.ts`：模型无关的服务端陪练适配与静态降级；
- `server/index.ts`：AI API 与生产静态托管。

首版仍明确不实现邀请、同伴互评、主理人反馈队列、付费、社区、招聘或多职业培养路径，也不会未经确认公开部署。

## 项目关系

- `product-manager`：产品决策源，负责产品定位、范围和规则；
- `stack-trail`：独立开发项目，负责设计、代码、测试和部署。

产品范围发生变化时，应先完成产品决策，再同步本仓库中的材料。

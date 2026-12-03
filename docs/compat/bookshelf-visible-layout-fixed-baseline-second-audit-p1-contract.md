# 书架可见布局第二轮固定基准契约（P1）

审查日期：2026-08-02

固定上游：`changshengyu/reader-dev@fa22f271849d45f93349ae1636223e27b16a4691`

状态：**aligned / Docker-published / awaiting-device-verification**

> 2026-08-05 设备反馈后的勘误：`60984b6` 本批曾在 scoped Home 样式下通过移动几何合同；
> `c851c5f` 为让搜索/探索结果复用同一书架样式，将 `Home.vue` 的外部样式从 scoped 改为全局，
> 暴露了既有全局 `.mobile-shell .app-page { padding: 18px 14px 82px; }` 的高优先级覆盖。
> 390px 视口中的普通书架行因此实测只有 362px，左右各错误保留 14px，违反本合同“移动
> shelf 去除外层 padding、书籍行宽等于视口”的固定基准。原 Docker 状态不再代表当前
> `latest` 的移动书架几何已经对齐。

本文件只审查普通 Index 书架的标题、编辑搜索、分组标签、书籍卡片、加载/空态、昼夜和响应式
布局。书架网络新鲜度、阅读进度、最后更新时间、BookManage、BookGroup manager、BookInfo、搜索/
探索结果页已经有独立合同，不因本文件重复打开。

按照 `readerdev-compat-inventory`，本轮先完成固定源码取证和差异判定；合同单独提交前不修改应用
代码或用当前测试反向定义产品行为。

## 1. 权威文件

| 合同层 | 固定上游 | OpenReader 当前映射 |
|---|---|---|
| 普通书架 DOM、状态、事件 | `web/src/views/Index.vue` 的 `.shelf-wrapper`、`bookList`、`showShelfBooks`、`getShowShelfBooks`、`toDetail`、`showBookInfoDialog` | `frontend/src/views/Home.vue` |
| 分组默认值与持久化 | `web/src/plugins/config.js#shelfConfig`、`plugins/vuex.js#setShelfConfig` | `utils/bookGroups.js`、`stores/preferences.js` |
| 卡片数据与顺序 | `plugins/vuex.js#shelfBooks`、Index `dateFormat` | `stores/bookshelf.js`、`utils/bookOrder.js`、`Home.vue` |
| 封面能力 | Index `getCover/getBookCoverUrl`、`el-image fit="cover" lazy` | `BookCover.vue`、安全 cover capability |
| 响应式与夜间 | `Index.vue` scoped Stylus、`@media max-width:750px`、`.night` | `Home.vue` scoped CSS、`html.dark-reader` 外壳 |

## 2. 固定上游状态与可见合同

### 2.1 标题、计数与编辑搜索

- 初始 `showBookEditButton=false`、`shelfSearch=""`。
- 普通书架标题依次显示 `书架 (当前 bookList 数量)`、编辑/取消、刷新/刷新中、RSS、书海。
- `bookList` 是先按当前书架分组筛选，再以 `shelfSearch.trim().toLowerCase()` 对书名或作者做精确
  子串筛选后的列表。因此标题数量必须随分组和编辑搜索实时变化，不是账号书架总数。
- 只有普通模式显示编辑、RSS、书海；非普通模式仍显示刷新。
- 编辑态只新增搜索框和每卡删除/编辑图标，同时隐藏未读 badge；退出编辑态隐藏搜索框，但上游不
  清空搜索词，重新进入仍使用原值。
- 卡片主体点击进入 Reader；封面点击阻止冒泡并打开 BookInfo。

固定基准 `Index.vue` 第 526、553、2806 行分别负责切换编辑态、显示输入框和按书名或作者筛选。
在同一次书架会话内，点击「取消」后，列表和标题计数继续使用原搜索词。切换分组时在新分组内应用
同一搜索词。重新进入编辑并清空输入后，列表才恢复显示当前分组的全部书籍。

在 OpenReader `3dc3060`，`Home.vue` 在退出编辑时给筛选函数传入空字符串；浏览器回归也曾将此时
显示整个分组视为预期。需覆盖有匹配、零匹配、隐藏输入框时切换分组，以及重新编辑后清空搜索词。

当前 `Home.vue` 的动作顺序已经在上一合同恢复，但计数固定取 `bookshelf.books.length`，属于
`must-fix`。当前编辑搜索复用会删除空白和标点的本地书仓搜索归一化，也超出上游精确子串语义，
属于 `must-fix`；独立本地书搜索入口不受影响。

### 2.2 分组标签

- 默认持久选择是固定上游 `showBookGroup=-1`（OpenReader 等价 token 为 `builtin:all`）。
- 只渲染 `show=true` 且当前有书的内置/自定义分组，按 `order` 排序；tab 只显示名称。
- 上游 Element tabs 使用 `stretch`，占满可用宽度；容器为 `padding:5px 0`、`margin-bottom:10px`，
  不额外绘制一条自定义横贯底边。
- 隐藏、变空或未知的持久 token 不被自动改写；正文仍按该 token 筛选。只有没有任何可见非空
  分组时临时使用“全部”语义。这一状态机已由 BookGroup 第二轮合同关闭，本轮只保护其可见布局。

当前按钮 tab 可作为 Vue 3 等价结构，但 48px 固定行、自定义整栏 border、126px 轨道和缺失的
10px 下间距不是固定上游外观，判定 `must-fix`。ARIA tab/键盘语义是可保留的无障碍增强。

### 2.3 书籍卡片内容与动作

每张普通书架卡片按以下顺序显示：

1. `84×112`、`object-fit:cover` 的封面；
2. 右上角未读 badge，或编辑态的删除、编辑图标；
3. 最多两行书名；
4. 一行 `作者`、可选分隔点 `•`、可选 `共N章`；
5. 可选一行 `已读：章节名`；
6. 可选一行 `相对 lastCheckTime：最新章节名`。

未读数是 `totalChapterNum - 1 - durChapterIndex` 的正值，最大显示 99；最后章节前的时间只取
`lastCheckTime`。这些数据语义已经有专项合同，布局重建不得换成添加时间、元数据更新时间或其它
字段。

当前把作者和章节数合并成一个 `small` 字符串并使用 `·`，缺少上游独立 `.sub/.dot/.size` DOM；
桌面卡片 padding、高度分配、操作按钮位置、文本权重与截断也不同，均为 `must-fix`。共享
`BookCover` 的 capability URL、错误回退和 alt/键盘支持是安全/无障碍适配，可保留，但书架场景
必须覆盖为上游尺寸、直角、无额外阴影的可见几何。

### 2.4 桌面几何

固定源码的桌面几何为：

- shelf：`padding:48px`、满高 flex column、白天 `#fff`；
- 标题：`20px/600`、`margin-bottom:5px`、最小宽度 320px；动作 `14px/28px`、左间距 10px；
- books wrapper：占剩余高度、仅纵向滚动、隐藏 scrollbar；
- grid：`repeat(auto-fill, 380px)`、`justify-content:space-around`、`gap:10px`；
- card：横向 flex、`width:360px`、`padding:24px`、`margin-bottom:18px`；
- info：高度 112px、左间距 20px、space-between；操作区 `right:5px/top:0/font-size:24px`；
- name：`16px/700`、最多两行、普通/编辑分别为 38/62px 右避让；
- sub：`12px/600/#969ba3`；已读/最新：`13px/500/#6b6b6b`、单行截断。

在 `1440×900` 且 260px 侧栏可见时，48px 两侧内边距后的固定 380px 轨道只能形成两列；当前
`minmax(320px,360px)` 会形成三列，属于结构级 `must-fix`。在 `1024×1366` 自适应桌面模式下也
必须按同一固定轨道计算，不可用平板专属两列掩盖差异。

固定源码没有桌面网格/列表切换。上一批虽然已移除标题按钮，但 `preferences.shelf.view=list`
仍能驱动全宽列表，且用户已没有入口恢复。该残留属于 `must-fix`：所有历史 list 值必须无损迁移
到固定 grid；稳定 group token 保留。可以继续在兼容设置 payload 中写固定 `view:grid`，但不能再
影响可见结构。

### 2.5 移动几何

固定上游只在 `<=750px` 进入移动书架：

- shelf 去除 48px padding，顶部加入 safe-area；标题 `padding:20px 24px 0`；
- 分组容器左右各 24px；其 `padding:5px 0` 和 `margin-bottom:10px` 继续成立；
- grid wrapper 改为纵向 flex；
- 卡片 `box-sizing:border-box;width:100%;margin-bottom:0;padding:10px 20px`；
- 封面和 info 仍为 `84×112` 与 20px 间距，信息仍按桌面相同顺序和 space-between 分配。

当前移动卡片主尺寸大体一致，但额外的 520px 第二套断点、分组横线、操作区贴到卡片最右 12px、
多套重复选择器和缺失 10px 分组下间距会导致尺寸/层级漂移，判定 `must-fix`。为避免窄屏溢出的
`min-width:0`、安全 flex shrink、标题动作区局部滚动可以作为技术适配保留，但真实结果必须在
390×844、360×800 无横向溢出且不改变上游卡片内边距。

### 2.6 加载、空态与夜间

- 上游初次加载和显式刷新都在 `.books-wrapper` 上显示 Element loading overlay，文案分别是
  `正在获取书籍信息`、`正在刷新书籍信息`；已有卡片可留在 overlay 下，不替换为假卡片。
- 请求完成后的空书架或空分组只是空的 `.wrapper`；没有 `el-empty` 插图和“暂无书籍/这个分组里
  还没有书/没有匹配的书籍”等 OpenReader 自造文案。
- 夜间 shelf 为 `#222`，标题/书名为 `#bbb`，操作和 sub 为 `#6b6b6b`，已读/最新为
  `#969ba3`，搜索输入为 `#444`。夜间不得继续渲染白色 shelf、标题或 tab 背景。

当前初载使用 8 个 skeleton card，空结果使用 `el-empty`，且 Home 多处硬编码 `#fff` 而没有
`html.dark-reader` 对应样式，均为 `must-fix`。

## 3. 差异矩阵

| 关注点 | 当前状态 | 判定 | 实施要求 |
|---|---|---|---|
| 标题数量 | 始终显示书架总数 | `must-fix` | 显示当前分组和编辑搜索后的 `bookList.length` |
| 编辑搜索 | 删除标点/空白后模糊匹配 | `must-fix` | 恢复 trim + lowercase 精确子串 |
| 分组可见状态 | token 状态已复核 | `aligned` | 不改写隐藏/空/未知 token |
| 分组可见样式 | 自定义 48px/126px tab 和横线 | `must-fix` | 恢复 stretch、padding 和下间距 |
| 桌面布局 | 320–360 自适应三列或历史全宽 list | `must-fix` | 固定 380px grid；迁移 list 到 grid |
| 移动卡片 | 主尺寸接近，但有重复断点和操作区偏移 | `must-fix` | 单一 750px 合同，恢复上游内部几何 |
| 卡片元数据 | 作者/章数合并为一行字符串 | `must-fix` | 恢复 sub/dot/size 和精确截断 |
| 封面请求/回退 | capability + shared fallback | `acceptable-change` | 保留安全能力，覆盖书架可见阴影/圆角 |
| role/键盘/ARIA | 当前额外提供 | `acceptable-change` | 保留且不得制造双重点击 |
| 加载 | skeleton 替换真实卡片区域 | `must-fix` | 目标区域 loading overlay 与精确文案 |
| 空态 | 自造 el-empty/三套文案 | `must-fix` | 恢复空 wrapper |
| 夜间 | shelf/tab 仍硬编码白色 | `must-fix` | 恢复固定上游夜间表面和文字层 |

## 3.1 2026-08-05 发布后移动宽度回归合同

| 层 | 固定上游 | `c851c5f` 生产构建实测 | 判定与修复边界 |
|---|---|---|---|
| 移动 shelf 根层 | `<=750px` 时外层左右 padding 为 `0` | `.shelf-page` 同时命中全局 `.mobile-shell .app-page`，最终左右 padding 为 `14px` | `must-fix`：书架场景显式覆盖通用 app-page padding，不删除其他页面需要的通用移动间距 |
| 书籍列表/行 | list 为纵向 flex；每行 `box-sizing:border-box;width:100%;padding:10px 20px`，行外框等于视口宽度 | 390px 视口行外框为 362px；缩窄量精确等于 `14px × 2` | `must-fix`：390/360 下分别恢复 390/360px；行内部 20px padding 不变 |
| 标题/分组 | 标题左右 inset 24px，分组左右 margin 24px | 额外叠加根层 14px，最终可见位置整体内缩 | `must-fix`：恢复相对视口 24px，而不是相对 14px 内缩容器再加 24px |
| 搜索/探索结果复用 | 上游结果场景可复用普通 shelf 几何 | 全局共享样式本身可保留，但不能改变普通 Home shelf 的最终 cascade | `technical-stack-equivalent`：保留一份共享样式；以场景选择器锁定普通/结果书架的上游最终几何 |
| 阅读器内书架 | 独立 Reader Popover 合同，不受 Index `.app-page` 控制 | 当前 Reader 根层仍为 100vw；本次 28px 回归不来自 Reader | `not part of this regression`：补内层宽度浏览器断言，避免只检查根层 |

测试顺序固定为：先让现有 `bookshelf-visible-layout-contract.mjs` 在 390px 报出
`mobile row width 362`；再修最终 CSS cascade；最后要求 1440×900、1024×1366、390×844、
360×800 全部通过，并增加 Reader 内书架根层、内容层、列表层的宽度/inset 观测。

## 4. 先测后改闸门

### 4.1 单元与静态合同

- 替换会固化 `layoutVersion:2 + list` 的测试；历史 list 输入必须得到固定 grid，同时保留 groupKey
  和账号作用域/迟到结果隔离。
- `Home.vue` 不再读取 `shelf.view` 决定 DOM，不存在 `list-view` 可见分支。
- 标题数量使用当前 displayed list；编辑搜索只做 trim/lowercase；退出/重进编辑保留查询。
- 卡片 DOM 固定 cover → operation → name → sub/dot/size → read → latest 顺序。
- loading/empty/night 静态结构和文字固定；不再存在 skeleton/`el-empty`。
- 现有 `homeMobileShelfGeometry.test.mjs` 必须升级为桌面、移动、night 和加载状态合同，不能只搜索
  几个 CSS 字符串。

### 4.2 真实浏览器

在 `1440×900`、`1024×1366`、`390×844`、`360×800` 验证：

- 1440 桌面固定两列，1024 自适应桌面固定一列；手机固定一列；卡片间不重叠；
- 桌面/手机 cover、card padding、info 间距、标题/metadata 截断和操作区位置；
- 分组 stretch、隐藏 token、空 token、选中 underline 和标题计数；
- 编辑搜索的精确匹配、查询保留、图标/badge 互斥、cover/row 点击所有权；
- 初载与刷新 loading overlay 文案，完成后的空 wrapper；
- 日间和夜间 shelf/card/tab/input 的实际 computed color；
- 四个视口 `scrollWidth <= innerWidth + 1`，滚动宿主与移动侧栏不回退。

至少一条浏览器场景必须把 `view:list/layoutVersion:2` 写入当前账号偏好，证明升级后仍渲染固定
grid；不能只用默认 grid 夹具。

## 5. 实施顺序

1. 单独提交并推送本合同及总矩阵摘要。
2. 使用 `frontend-ux-compat` 和 `openreader-frontend` 先增加预期失败的布局/偏好/状态合同。
3. 重建 Home DOM/CSS；只在必要处调整 shelf 偏好迁移，不改书架数据、新鲜度或 API。
4. 跑 frontend、Go、production build、四视口专项和受影响的 Index/BookGroup/多客户端烟测。
5. 通过新旧卷/备份门后由本机构建发布 Docker；报告明确本批只签收普通书架可见布局。

## 6. 2026-08-02 实施与验证记录

审查合同 `6fa34cf` 已在任何应用改动前单独提交并推送。实施阶段删除了只固定移动端少量 CSS
字符串的旧测试，以新的桌面/移动/夜间/加载/偏好合同先得到失败结果，再完成以下重建：

- `Home.vue` 标题改为当前分组与编辑搜索后的 `displayedBooks.length`；编辑搜索独立恢复
  trim/lowercase 精确子串，不再复用本地书仓的标点/空白归一化。
- 普通书架只保留固定 380px grid；历史 `view:list/layoutVersion:2` 在账号偏好进入可见状态前迁移
  为 `view:grid/layoutVersion:3`，稳定 `groupKey` 不丢失。
- 卡片恢复 cover → operation → name → sub/dot/size → read → latest 的独立 DOM、84×112 封面、
  桌面 360/24/18 和手机 100%/10×20 几何；共享安全封面回退和键盘/ARIA 能力继续保留。
- 初载和刷新恢复 `.books-wrapper` loading overlay 与上游文案；空结果只留下空 wrapper，删除
  skeleton 与 `el-empty`。
- 分组恢复 stretch、5px 上下 padding、10px 下间距和 2px 选中线；只显示可见非空分组。
- 日间/夜间恢复固定颜色。真实浏览器首次验证发现外部 scoped CSS 的
  `:global(html.dark-reader) .child` 被编译成孤立根选择器，已改为完整
  `:global(html.dark-reader .child)` 链路；书架、标题、卡片文字和输入框的 computed color 均已
  由浏览器断言，而不是只检查源码。

允许差异仍只有：共享 capability 封面与失败回退、ARIA/键盘支持、窄屏 `min-width:0` 和标题动作
局部滚动；这些适配没有改变上游书架流程、计数、布局或点击所有权。

最终门禁：

- frontend：`689/689`；Go：`go test ./...` 全部通过；Vite production build 与
  `git diff --check` 通过。
- 新增 `bookshelf-visible-layout-contract.mjs`，在 `1440×900`、`1024×1366`、`390×844`、
  `360×800` 验证固定 2/1/1/1 列、历史 list 迁移、分组/search/count、首次/刷新 loading、空
  wrapper、metadata、badge/edit 互斥、cover/row 点击、stretch/underline、可见内容不重叠、夜间
  computed color 和无横向溢出。
- 既有 `index-mobile-sidebar-contract`、`index-settings-action-surface-contract`、
  `index-workspace-contract`、`shelf-refresh-race-contract` 全部通过。

## 7. 2026-08-02 Docker 发布结果

实现提交 `60984b6c6409de2aa142047981cf524b1eb155db` 已推送 `main`。镜像完全由本机
OrbStack 构建并上传，没有使用云端构建；`linux/amd64`、`linux/arm64` 共同发布为：

- `ghcr.io/changshengyu/openreader:60984b6`
- `ghcr.io/changshengyu/openreader:latest`

两个标签指向 OCI index
`sha256:05c36dd96c1ba3d3a201b713a731d27bb26fe9c34988626437230d349b3e1ad8`。

发布后的远端镜像通过全新挂载卷的 portable v1/v2 assets、跨用户隔离和重启门；历史挂载卷通过
TXT、EPUB、UMD、CBZ、相对 cache、owner isolation、普通/portable backup restore 和重启门。
历史门第一次启动阶段出现一次未定位的瞬时 `404`，随后带执行轨迹的完整运行和另一组新端口的
干净运行连续通过，未能复现，且本批没有后端、API、SQLite 或持久化改动。当前状态更新为
`aligned / Docker-published / awaiting-device-verification`。

本批只签收普通书架可见布局。设备侧仍需验证真实书目长度、封面与自定义分组组合；BookManage、
BookGroup、BookInfo、书架 freshness、进度和 `lastCheckTime` 继续由各自已关闭合同约束。

## 8. 2026-08-05 移动宽度回归修复结果

- `home-shelf.css` 在 `<=750px` 使用书架场景选择器
  `.app-shell.mobile-shell .shelf-page` 明确恢复 `padding: env(safe-area-inset-top) 0 0`；
  它只覆盖普通/搜索/探索共享的 shelf 场景，不删除其他 `.app-page` 需要的通用移动间距。
- 静态合同先在旧 CSS 上失败，再随修复转绿；真实生产构建合同先稳定复现
  `390: mobile row width 362`，修复后 390×844/360×800 的书籍行分别恢复为 390/360px。
- `reader-mobile-contract.mjs` 额外观察 Reader 内书架的根层、主内容层、列表层和卡片层：
  根层/主内容层保持 100vw，列表只扣除自身已记录内边距，卡片必须填满列表。该独立 Reader
  场景没有受到 Index CSS 回归或本次修复影响。
- 验证：frontend `701/701`、Go `go test ./...`、Vite production build、
  `git diff --check`；书架 1440×900/1024×1366/390×844/360×800、Reader 移动合同和
  Index 搜索/探索工作台合同全部通过。

上述应用门禁完成后进入发布；实际镜像与未执行门禁记录如下。设备端仍需使用新镜像复核真实书目。

## 9. 2026-08-05 Docker 发布结果

实现提交 `7971e232bcc0226b595f448d965e3997ef735f42` 已推送 `main`。镜像由本机
OrbStack 完成 amd64/arm64 构建并直接上传 GHCR，没有使用云端构建：

- `ghcr.io/changshengyu/openreader:7971e23`
- `ghcr.io/changshengyu/openreader:latest`
- OCI index：`sha256:5b16cf1cab8a3d4750e69a8e9632450195c829be99047bbb5d0de4ca598b6f0a`
- amd64 manifest：`sha256:1d92ef5e7e2aa37a2833fca90227c9179ee4f1bc2aaa38877ee5af127a873cac`
- arm64 manifest：`sha256:57e4a8adc0903f7582f5a1b9da048a2170bb46ac013b882533f588d437bd2940`

mounted-volume/backup 脚本本轮**未执行**：镜像发布后，Codex 对 Docker 容器门禁的主机审批因
当前审批额度耗尽被平台拒绝，并明确禁止用替代命令绕过。该项不能写成通过。本批只修改前端 CSS、
静态/浏览器测试与文档，没有修改 Go、SQLite、迁移、`data/`、`cache/`、`library/` 或
backup/restore；最近一批 `c851c5f` 的同一持久化代码已经通过新旧卷门，但这只能作为继承证据，
不能替代本镜像尚未执行的门禁。设备端可先验证移动书架宽度，审批额度恢复后补跑该镜像的卷门。

## 10. 从在线搜索结果返回书架

固定上游 `fa22f271` 的 `web/src/views/Index.vue` 分别保存侧栏在线关键词 `search` 和书架筛选词
`shelfSearch`。结果页的「书架」按钮调用 `backToShelf()`（第 1671 行），只清理结果和加载状态。
`bookList()`（第 2806 行）随即用原筛选词过滤当前分组的书名和作者，标题显示这份列表的长度。
从结果卡成功加入书架时，`saveBook()`（第 1512 行）会刷新书架，因此返回后也应显示新加入且匹配的书。

在同一工作区分别验收两条路径。编辑框展开时，用不同的侧栏关键词搜索再返回，核对选中分组、
编辑框中的原文、书名和标题计数。编辑框收起时，从在线结果向当前分组加入一本作者匹配的书，再
返回核对该书和新计数。重新打开编辑框应能看到收起前的筛选词。

在 OpenReader `02b34a38` 上，`scripts/smoke/bookshelf-visible-layout-contract.mjs` 使用本地 API
样本和真实 Chrome，在 `1440×900`、`1024×1366`、`390×844`、`360×800` 均通过上述两条路径。
带首尾空格的 `a.b` 原样保留，返回后只显示《A.B 精确标题》。按「丙作者」筛选时，「文学」分组
初始为 0 本，在结果卡把《海边 上册》加入该分组并收到成功提示后，返回显示该书且计数为 1。
两个临时对照构建分别清空返回时的筛选词、跳过加书成功后的书架更新。前者在输入值断言失败，
后者在标题计数断言失败。当前实现符合这两条路径的上游合同。

### 加书请求尚未完成时返回书架

固定上游 `fa22f271` 的 `Index.vue:1502` 在确认分组后提交加书。`backToShelf()`（1671 行）
清理搜索结果，保留当前分组和书架筛选词。`saveBook()`（1512 行）在服务器确认成功后调用
`loadBookshelf()`；即使用户已返回，`bookList()`（2806 行）也会随新书架更新。

OpenReader `8dbe4e9c` 的搜索结果在返回时卸载。Go 的 `POST /api/books/remote` 在事务提交后
向当前用户发送 `bookshelf_update`，并在 HTTP 响应中返回入架书籍。两条通知可能分别到达。
兼容验收在桌面和手机分别验证：提交期间返回仍显示原分组和筛选结果；收到同步消息后即使
HTTP 回执仍在途中，也应显示新书；本次同步消息未送达时，成功回执也应使书架自动更新。
两条通知均已到达时只显示一本。书名、分组和数量同时与实际 Go 书架核对。旧登录会话的
回执不能更新新会话。

`8dbe4e9c` 的桌面 Chrome 在推送到达时显示 1 本。仅拦下目标书的推送后，Go 返回 `201`，
独立读取所选分组能查到新书，放行 HTTP 回执后页面仍显示 0 本。第一版修复能在回执后重新
读取书架，但如果这次读取断网，仍会在提示成功后显示 0 本。

搜索结果仍负责分组选择。确认提交后的操作由当前登录的 Index 工作区负责，返回书架后继续处理。
成功回执先触发全书架读取，采用服务器上的最新分组。读取断网时，若书架自提交以来尚未
更新且登录会话仍有效，可以使用服务器已经确认的书籍补全本地书架。书架已有更新或服务端
拒绝访问时保留当前状态。这里的会话隔离、WebSocket 和断网处理是 OpenReader 的适配。

在 `1440×900`、`390×844`、`360×800` 使用真实 Go、SQLite、书源夹具和 Chrome 验证，每个视口
均覆盖四种情况。推送先于回执、只有回执、回执后书架请求断网，三者均恰好显示 1 本。
另一客户端在回执前移出该书、浏览器错过两次推送时，原分组为 0 本。每次在回执处理完成后
核对地址、分组、筛选词及实际书目数量。单元测试另覆盖分组尚未确认就离开、切换账号、
工作区销毁、刷新途中登录失效和读取被拒绝。原有书架布局及 Index 工作区回归通过四种视口，
登录失效后同账号重登及切换账号回归通过三种视口。

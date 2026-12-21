# 吉他练习台 · 模块化快照

> 快照日期：2026-12-11（v1.8.0：钢琴键位回退为 1-7 弹当前八度 do~si，单独按 Shift 升八度 / Ctrl 降八度（C2–C6），取消 A-J/Q-U 两排；屏幕琴键改为当前八度一组（7 白 + 5 黑）并随切八度重建；修复不同八度感知响度 / 音色不一致（低频增益补偿、滤波下限抬高、master 轻压缩）。v1.7.0：修复节拍器主页节拍环在超宽画布中偏小偏置的观感——环放大居中、半径随宽高自适应并锁定 CSS/位图比例始终正圆；吉他 / 钢琴页节拍环支持直接拖拽为悬浮窗，位置按页持久化（`gt_page_ring_pos_v1`），双击复位，切页自动显隐。v1.6.0：中央水印独立开关可叠加、四页各自一套。v1.5.0：钢琴节拍环并入键盘映射右侧、修复水印拖动跳回。v1.4.0：节拍环联动、钢琴长按、水印分页、删除随机间隔下拉）
> 来源：线上最终版「吉他弹奏练习.html」（历经多轮迭代，功能完整）
> 本目录为**拆分版**，另附 `吉他弹奏练习-合并版.html`（单文件，可直接双击运行）。

---

## 一、目录结构

```
吉他练习台-模块化快照/
├─ index.html                  页面骨架：DOM 结构、画布、按钮、DIY 面板、节拍器/调音器/吉他/钢琴四页
├─ style.css                   全部样式：6 套主题变量、卡片、节拍环、DIY 抽屉、乐器、钢琴键与跟弹 lane、2s 过渡
├─ guitar.js                   吉他练习模块：乐理、拨弦、变调夹、和弦/单音、跟弹校验、乐谱库
├─ metronome.js                节拍器 + 调音器 + 标签页切换（节拍环 paintRing/drawRing、共享组件 window.BEAT_RING、吉他/钢琴环联动主节拍器 M.run、吉他/钢琴环拖拽悬浮 gt_page_ring_pos_v1、音效、递增训练、调音表盘）
├─ piano.js                    钢琴模块 v1.8.0：单排 1-7 弹当前八度、Shift/Ctrl 切八度(C2-C6)、当前八度 7 白+5 黑屏幕琴键、八度响度归一化 voiceParams、长按持续音 noteOn/noteOff、跟弹练习、5 首内置谱、导入/拖拽、乐谱预览
├─ appearance.js               外观模块：主题切换、自主配色、衣柜乐器、主体布局(自由放置/随机组合二选一)+独立中央水印开关(四页 A.wm，可叠加)、
│                              拖动保留旋转、水印按 data-wm 写回当前页、卡片自动淡化、DIY 面板拖动缩放停靠、色板、面板淡化
├─ 吉他弹奏练习-合并版.html      拆分前的完整单文件备份（功能与拆分版一致，含钢琴）
└─ README.md                   本说明
```

> 说明：`metronome.js` 同时包含「节拍器 / 调音器 / 标签页切换」，因为这三部分在原文件中同属一段脚本、共享少量初始化逻辑；`appearance.js` 由原「主题切换」段与「DIY 配色+衣柜」段合并而成。

---

## 二、怎么运行

### 方式 1：VS Code + Live Server（推荐）
1. 用 VS Code 打开本文件夹；
2. 安装 Live Server 插件，右键 `index.html` → **Open with Live Server**；
3. 浏览器自动打开，改代码后保存会自动刷新。

### 方式 2：直接双击
双击 `index.html` 用 Chrome / Edge 打开即可。
本项目全部为原生 HTML/CSS/JS，**无构建、无外部依赖、无 npm 安装**；
脚本使用经典 `<script src>`（非 ES Module），按顺序加载，请勿调整 `index.html` 中四个 js 的引用顺序：
`guitar.js → metronome.js → piano.js → appearance.js`。

---

## 三、改哪个功能动哪个文件

| 想改什么 | 改这里 | 备注 |
|---|---|---|
| 颜色、间距、圆角、动画时长、主题外观 | `style.css` | 主题切换过渡当前为 2000ms（搜索 `animation-duration:2s`）；钢琴键样式搜 `钢琴模块`，跟弹 lane 搜 `pianoLane` |
| 节拍速度、拍号、细分、节拍环、音效、递增训练 | `metronome.js` | 环绘制 `paintRing`（主环封装 `drawRing`）；吉他/钢琴页复用 `window.BEAT_RING.mount`，`mountPageRings` 用 `M.run/M.bpm` 联动主节拍器，计时用 Web Audio 时钟 |
| 调音表盘、音准判定 | `metronome.js` | 调音器 `drawGauge` |
| 吉他拨弦音色、和弦、变调夹、跟弹判定、乐谱 | `guitar.js` | 乐谱库 `SONGS`、解析 `parseScore`、练习 `startPractice/stopPractice`、判定 `judge/strictPluck`、滚动 `frame`、试听 `demoPlay` |
| 钢琴键位、八度切换、黑键、长按延音、音色/响度、音量、琴键样式、乐谱预览 | `piano.js` | 单排映射 `KEY_DIGITS/KEY_MAP`、当前八度 `octave` 与 `setOctave/shiftOctave/refreshOctaveUI`、黑键 `BLACK_AFTER`、响度归一化 `voiceParams`、短音 `playMidi`、持续音 `noteOn/noteOff/releaseMidiKey`、`heldKeys/mouseHeld`、预览 `#pianoScoreView`；样式在 `style.css` 搜 `钢琴模块` |
| 钢琴跟弹、乐谱解析、内置曲目、目标物理键提示 | `piano.js` | 乐谱表 `PIANO_SONGS`、解析 `parseScore`、练习 `startPractice/frame/judge/practiceOnKey`、键位提示 `keyHint/physKey`（当前八度内提示按 1-7，跨八度提示先 Shift/Ctrl 切到目标音区） |
| 主题下拉/箭头/自动轮换 | `appearance.js` | 主题表 `THEMES`、入口 `apply(id)` |
| 自主配色、色板、亮度、面板淡化 | `appearance.js` | 配色状态 `V`、色板 `PALETTE` |
| 衣柜乐器、布局、拖动、旋转、淡化、随机组合、双页水印 | `appearance.js` | 乐器表 `INSTR`、出生位置 `birthPos`、渲染 `renderArt`、水印两套 `A.wm/activeWmKey/curWm`、随机 `randomizeOnce/startAutoRand/scheduleRand`、间隔 `randDelay`(0–10min 随机)、立即刷新 `#randNow` |
| DIY 面板拖动/缩放/左右停靠 | `appearance.js` | 几何持久化 `gt_diy_panel_geom_v1` |
| 页面结构、新增按钮/控件/新练习页 | `index.html` | 配套样式写进 `style.css`，交互写进对应 js |

### 模块间通信约定
- 四个 js 都是经典脚本，按 `guitar.js → metronome.js → piano.js → appearance.js` 顺序执行；
- 各模块内部用 IIFE 隔离，对外只通过 `window` 上的钩子通信（如 `window.__setPal`、`window.__applyDiy`、`window.PIANO_API`）；
- **不要跨模块直接改对方内部变量**；需要联动时走 DOM 事件或 `window` 钩子。
- 每个练习模块的键盘监听都应先判断自己的页面是否激活（如 `#page-piano.classList.contains('on')`），避免在别的页面按数字误触发。

---

## 四、钢琴模块使用说明（v1.8.0）

### 1. 手动弹奏（1-7 弹当前八度，Shift/Ctrl 切换音区）
- `1 2 3 4 5 6 7` 始终弹**当前八度**的 do re mi fa sol la si；默认 C4，键盘映射卡与琴键左侧实时显示当前音区。
- **单独按 `Shift` 升高一个八度、`Ctrl` 降低一个八度**，范围 C2–C6（到顶 / 到底后再按会在 `#pianoHint` 提示）；切换后屏幕琴键整体重建为该八度的 7 白 + 5 黑，当前音区持久化到 `gt_piano_v1`，刷新保留。
- 屏幕琴键只显示当前八度一组（7 个白键 + 5 个黑键 C#/D#/F#/G#/A#），鼠标 / 触摸点击同样发声；音量滑块实时调节。
- **长按持续发音**：键盘按住数字键或鼠标/触摸按住琴键时声音持续保持、琴键高亮，松开后约 0.28s 淡出；多键同时按各自独立发声，切窗/失焦自动释放，避免长鸣。
- **黑键（升 / 降半音）**：物理键盘不再占用 Shift 做半音（Shift 已用于切八度），半音请直接用鼠标 / 触摸点屏幕黑键。
- 音色由 WebAudio 三角波 + 谐波 + 低通滤波 + 指数包络合成；`voiceParams(midi,vel)` 按音高做低频增益补偿与滤波下限抬高，master 经轻压缩器平滑不同八度响度，无需音频文件。
- 音量与当前音区保存在 `localStorage` 的 `gt_piano_v1`（`{volume, octave}`）。
- 钢琴页键盘映射卡右侧有**节拍环**：在节拍器主页点「开始」后，钢琴页环也同步打拍子（用主节拍器 BPM）；开始跟弹时优先用 `#pianoBpm`；乐谱区有**只读乐谱预览**（选谱/应用谱后同步显示，可看着谱自由弹）。

### 2. 跟弹练习（与吉他同款）
- **开始跟弹 / 结束**：`#pianoBtnPractice`；**先听一遍 / 停止**：`#pianoBtnDemo`。
- **严格模式（默认开）**：弹对目标音才进入下一个音；弹其他音照常发声、不判错、不清连击、不推进（自由弹奏优先）；当前目标琴键高亮（`.target`），顶部提示实际要按的物理键（如 G4（按 T）），lane 里依次排列音符块。
- **节奏模式（取消勾选严格模式）**：音符沿 lane 滚动到黄线，按时间差判定「完美 / 很好 / 跟上 / 偏早 / 偏晚 / 漏音」，带预备倒计时、节拍器、进度条与命中率/连击统计。
- **当前八度 + 手动切音区**：跟弹时目标音落在当前屏幕琴键（统一用 `[data-midi]` 匹配白 / 黑键）并高亮；若目标音在其他八度，顶部提示会显示「切 Cx 按 n」，按 `Shift` / `Ctrl` 切到对应音区后再按 1-7；黑键目标用鼠标点屏幕黑键。开始跟弹时记住当前音区，结束后自动恢复。若导入谱含 C2–C6 之外的音，建议改用 C 调首调数字简谱。
- 速度 BPM 可在 `#pianoBpm` 调整（40–180）；节拍器勾选 `#pianoMetroChk`。

### 3. 乐谱格式（`parseScore`）
- 行首 `# 标题`、`@bpm 80`（也支持 `@title`）；其余 token 按空格或 `|` 分隔。
- **首调数字简谱（推荐，C 调白键）**：`1 2 3 4 5 6 7` 中音；`1'` 高八度（可多个 `''`）；`5,` 低八度（可多个 `,`）；`0` 或 `-` 休止；`1:0.5` 表示该音占 0.5 拍。
- 也兼容固定音名：`C4 D4 E4 F#4 Bb3`（F#/Bb 等黑键用鼠标点屏幕黑键弹出；C2–C6 音域内可通过 Shift/Ctrl 切八度后弹奏，超出范围建议改用首调数字简谱移到 C 调）。
- 内置 5 首入门简化主旋律：《送别》《千与千寻 Always with Me》《成都》《平凡之路（主歌片段）》《荒·郑鱼（副歌片段）》。
  - 后两首为**入门简化片段（C 调首调、节奏简化），非原版完整谱**；需要准确原调请用「打开本地乐谱 / 拖拽 / 编辑应用」导入自己的谱子。
- 导入方式：`#pianoOpenBtn` 选文件、把 `.txt` 拖到 `#pianoDropZone`、或在「查看/编辑当前谱子」文本框改完点「应用这段谱」。

### 4. 对外 API（`window.PIANO_API`）
- `version`（v1.8.0）、`play(deg, oct)`（deg 1–7、oct 2–6）、`setOctave(2~6)`、`getOctave()`；
- `startPractice()`、`stopPractice()`、`loadScore(text, name)`，方便以后接入自动弹奏或外部乐谱。

### 以后新增一个练习模块（如笛子 / 钢琴进阶）
1. 新建 `xxx.js`，用 IIFE 包裹，内部自带 AudioContext 或复用公共音频，暴露 `window.XXX_API`；
2. 在 `index.html` 的 `.tabs` 加一个 `<button class="tab" data-page="xxx">`，并在页面区加 `<section class="page" id="page-xxx">`；
3. 在 `index.html` 底部按顺序加 `<script src="xxx.js"></script>`；
4. 样式追加到 `style.css` 末尾，优先使用 `var(--panel)/--line/--text/--amber/--accent` 以自动适配 6 套主题；
5. 键盘监听先判断 `#page-xxx` 是否激活，避免与其他模块冲突；
6. 标签切换由 `metronome.js` 里的通用逻辑自动处理，无需额外注册。

---

## 五、本地存储（localStorage）说明

代码包**不包含**你浏览器里已保存的配置；配置由浏览器单独存储，换浏览器/清缓存会重置。主要键：

| 键 | 内容 |
|---|---|
| `gt_theme_v1` / `gt_theme_auto_v1` | 当前主题、自动轮换设置 |
| `gt_diy_color_v1` | 自主配色（6 区 13 项） |
| `gt_diy_art_v1` | 衣柜：布局、乐器开关、位置、大小、旋转、淡化、随机开关 `autoRand`（开启即 0–10 分钟随机刷新，无固定间隔字段）、中央水印两套 `wm.practice/wm.piano`（乐器/大小/淡化/旋转/水平垂直位置） |
| `gt_diy_dock_v1` | DIY 面板停靠左右 |
| `gt_diy_panel_geom_v1` | DIY 面板自由位置与尺寸 |
| `gt_brightness_v1` | 全局亮度 |
| `gt_diy_panel_fade_v1` | DIY 面板淡化 |
| `gt_app_title_v1` | 自定义主标题 |
| `gt_piano_v1` | 钢琴音量 `volume` 与当前音区 `octave`（C2–C6，1-7 始终按当前八度发声，Shift/Ctrl 切换） |
| `gt_page_ring_pos_v1` | 吉他 / 钢琴节拍环悬浮位置 `{g:{x,y},p:{x,y}}`（视口坐标，双击复位清除） |

---

## 六、已实现功能清单（本快照完整保留）

1. 节拍器：BPM 滑块/预设/手动输入、拍号、四分/八分等细分、重音、电子音色、音量、预备拍、节拍环可视化（主页环放大居中、半径随画布宽高自适应，CSS 与位图比例锁定，始终正圆）、速度递增训练。
2. 调音器：麦克风拾音、表盘指针、音高偏差提示、主题适配。
3. 吉他（原「吉他练习」标签改名）：六弦拨弦（Karplus-Strong 合成）、单音/和弦区分提示、变调夹、跟弹严格校验（弹错不进下一个音）、内置乐谱（两只老虎、平凡之路、成都）、外部乐谱导入、扫弦/拨弦交互、跟弹节拍环（联动节拍器主页开始，可直接拖成悬浮窗、位置记忆、双击复位）、只读乐谱预览。
4. 钢琴练习：单排 1-7 弹当前八度 do~si、单独按 Shift 升八度 / Ctrl 降八度（C2–C6，持久化）、屏幕当前八度一组 7 白 + 5 黑键（鼠标/触摸点黑键）、音量、按键高亮、键盘/鼠标长按持续发声（松开淡出、多键独立）、WebAudio 合成音色并按音高做响度归一化（voiceParams + master 压缩）；跟弹练习（严格/节奏双模式、自由弹奏优先、听一遍、BPM、节拍环、倒计时、lane 滚动、判定与统计、目标物理键/切音区提示、开始/结束自动记忆恢复音区）、5 首内置简化谱、本地打开/拖拽/编辑导入、只读乐谱预览、音量与音区持久化；钢琴页节拍环默认在「键盘映射」卡片右侧空白（#pRing 置于 .keyMapRing，窄屏自动换行到下方），也可直接拖成悬浮窗、位置记忆、双击复位。
5. 六套主题：现代浅色、赛博朋克、复古、森野、小清新、极简黑白；下拉 + 上下箭头 + 随机自动轮换；切换 2s 柔和交叉过渡。
6. 自主配色：6 大分区 13 项颜色、40 色常用色板 + 自定义取色、全局亮度、DIY 面板淡化。
7. 衣柜（原「乐器装饰」）：19 种统一卡通 SVG 乐器；主体布局为单选（自由放置 / 随机组合二选一，随机组合默认优先开启）；「中央水印」是独立开关，可与自由放置 / 随机组合同时开启叠加。
   - 自由放置：左上→左下→右下固定出生序列，可拖动，拖动保留旋转，进入卡片区域自动淡化；
   - 中央水印（独立开关 `A.wmOn`）：节拍器 / 调音器 / 吉他 / 钢琴**四页各自独立**一套（乐器/大小/淡化/旋转/水平/垂直位置，存于 `A.wm.metro/tuner/practice/piano`），切到对应页面再在 DIY 面板调整，四套分别持久化；可与随机组合 / 自由放置同屏叠加（水印为背景层、主体乐器在上）；在「拖动摆放」模式下拖动水印（`svg[data-wm]`），坐标实时写回当前页 `curWm()`，松手重绘不跳回，拖动模式下水印浮到最上层便于抓取；
   - 随机组合：开启立即换一批，之后每次在 0–10 分钟内随机间隔自动刷新（已删除间隔下拉）；每次随机乐器、数量（3–5 个，最多 5）、大小、位置、角度；「立即刷新」按钮可主动换一批；可随时停止，开关持久化。
8. DIY 面板：右下角打开、标题栏拖动、右下角缩放、左右停靠、关闭、几何持久化；面板自身可淡化。
9. 主标题点击改名、自动居中、本地记忆。
10. 全部配置 localStorage 持久化，刷新不丢失（随机组合开关、四套中央水印与水印开关、钢琴音量均记忆；随机组合默认开启，手动停止后刷新保持停止；v1.5.0 及以前的旧「中央水印布局」首次加载自动迁移为独立开关开启）。

---

## 七、后续优化建议

- 新增乐器：在 `appearance.js` 的 `INSTR` 表加一项，并在页面顶部 SVG sprite（`#ic-xxx`）补对应卡通图标。
- 调整主题过渡快慢：`style.css` 搜索 `::view-transition-old` 的 `animation-duration`（当前 2s）与兜底 `transition ... 2s`。
- 调整卡片自动淡化阈值：`appearance.js` 的 `fadeOverCards`（重叠比例 0.3、淡化系数 0.38）。
- 调整随机组合刷新间隔：`appearance.js` 的 `randDelay()` 现返回 0–600000ms 随机（`scheduleRand` 下限钳制 1s 防 0 延迟连刷）；`#randNow` 绑定 `randomizeOnce()`；旧间隔下拉 `#randEvery` 已删除。
- 中央水印开关 / 四页配置 / 拖动存储：`appearance.js` 中 `A.wmOn` 是独立开关（`#wmToggle`），与主体布局解耦；四页配置在 `A.wm.metro/tuner/practice/piano`，`activeWmKey()` 按 `.page.on` 映射，`curWm()` 取当前页套，`syncCenterCtl()` 回填面板，`syncWmToggle()` 刷新开关文案；`renderArt()` 先画水印（`svgItem(...,isWm=true)` 加 `data-wm`）再画随机 / 自由主体；`bindDrag` 按 `dragIsWm`（`el.hasAttribute('data-wm')`）决定写 `curWm()` 还是 `A.pos`；改水印默认值看 `defaultWm()`，旧数据迁移看 `WM_KEYS` 与 `A.lay==='center'` 迁移块。
- 节拍环绘制与拖拽：主页环 `paintRing` 未传 radius 时按 `Math.min(w*0.2,h*0.38,92)` 自适应、`cy=h*0.5`（预备节 `inPre` 下移收缩以避让顶部预备徽章）；吉他 / 钢琴 miniRing 由 `BEAT_RING.mount` 显式传 radius。拖拽悬浮是 metronome.js 末尾独立 IIFE（`gt_page_ring_pos_v1`）：首次拖动把环容器移到 `document.body` 做视口 fixed（规避 `.wrap` 的 `filter` 使 fixed 包含块错位、滚动后飞出），`syncVisibility()` 按 `.page.on` 显隐，双击 `insertBefore` 移回 `origParent`；改默认位置 / 复位逻辑看 `floatToBody / applySaved / makeDraggable`。
- 钢琴扩展：当前八度键位（`KEY_DIGITS/KEY_MAP`、`octave`、`shiftOctave/refreshOctaveUI`）、黑键（`BLACK_AFTER`，鼠标点按）、八度响度归一化（`voiceParams`）与长按持续音（`noteOn/noteOff`、`heldKeys`、`mouseHeld`）已完成；后续可加延音踏板、多声部/双手、更多内置完整原调谱；练习引擎 `frame/judge` 与音频函数已模块化，不影响其他页面。
- 打包桌面版：本目录可直接作为 Tauri / Electron 的入口目录，`index.html` 为入口，无需改业务代码。

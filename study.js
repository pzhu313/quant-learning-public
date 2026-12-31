const root = document.getElementById('study');
const storageKey = 'quant-study:practice:v1';
let pack = { saved: false, bytes: 0 };
let course, items, archive, progress;
let view = 'today';
window.addEventListener('click',()=>setTimeout(()=>window.dispatchEvent(new Event('notebook-panel')),0));
let current;
let feedback = null;
let alternateInput = false;
let reviewing = false;
let queue = [];
let busy = false;
let transient = false;
let statusMessage = '';
const titles = { today: '今日', reading: '精读', downloads: '下载', review: '复习', account: '我的' };
let activeNote = '';
let selection = '';
let filterText = '';
const h = value => String(value ?? '').replace(/[&<>"']/g, key => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[key]);
const two = n => String(n).padStart(2, '0');
const pad = number => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(number);
const size = n => n > 1048576 ? pad(n / 1048576) + ' MB' : n ? pad(n / 1024) + ' KB' : '';
const getItem = id => items.find(item => item.id === id);
const bestRecord = item => progress.results[item.id];
const mastered = item => bestRecord(item)?.correct === true;
const marked = item => progress.bookmarks.includes(item.id);
const due = item => bestRecord(item)?.correct === false;
const completed = questions => questions.filter(mastered).length;
const countDue = () => items.filter(due).length;
const questionNumber = item => item.unitInfo.questions.findIndex(q => q.id === item.id) + 1;

function readProgress() {
  try {
    archive = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
  } catch {
    transient = true;
    archive = {};
  }
  // New units only append stable question IDs. Never mix records from unrelated packs.
  const priorKey = Object.keys(archive).reverse().find(k => course.compatible?.includes(k));
  const previous = archive[course.revision] || (priorKey && JSON.parse(JSON.stringify(archive[priorKey])));
  progress = previous?.results && Array.isArray(previous.bookmarks) && Array.isArray(previous.attempts)
    ? previous : { results: {}, bookmarks: [], attempts: [] };
  archive[course.revision] = progress;
  current = getItem(progress.currentId) || items.find(item => !mastered(item)) || items[0];
}

function persist() {
  progress.currentId = current.id;
  try {
    localStorage.setItem(storageKey, JSON.stringify(archive));
    transient = false;
  } catch {
    transient = true;
  }
  const notice = root.querySelector('.storage-note');
  if (notice) notice.hidden = !transient;
}

function networkLabel() {
  if (!navigator.onLine) return pack.saved ? '离线学习' : '网络已断开';
  return pack.saved ? '可离线学习' : '在线学习';
}

function header() {
  return `<header class="study-head">
    <div class="study-inner study-bar">
      <a class="study-brand" href="./#/01" aria-label="量化自学网站首页">量化自学</a>
      <div class="study-actions">
        <button type="button" class="study-net" ${items?.length ? 'data-view="downloads"' : 'data-op="reload"'}>${networkLabel()}</button>
        <button type="button" class="install-app" data-op="install">安装 App</button>
      </div>
    </div>
    <p class="storage-note" role="status" ${transient ? '' : 'hidden'}>设备存储不可用，离开此页前请导出学习记录。</p>
  </header>`;
}

function navigation() {
  const count = countDue();
  return `<nav class="study-nav" aria-label="学习导航"><div class="study-inner nav-row">${Object.entries(titles).map(([key,title]) => `
    <button type="button" data-view="${key}" ${view === key ? 'aria-current="page"' : ''}>
      <i class="tab-icon icon-${key}" aria-hidden="true"></i>
      <span>${title}${key === 'review' && count ? ' · ' + count : ''}</span>
    </button>`).join('')}</div></nav>`;
}

// The projection drawing is part of the exercise. It uses the coordinates in
// that question, and keeps the answer label hidden until the learner submits.
function drawing(item) {
  const vector = item.prompt.match(/[（(]\s*(\d+)\s*[,，]\s*(\d+)\s*[）)]/);
  if (item.unitInfo.id !== 'U01' || !vector || !/向量/.test(item.prompt)) return '';
  const x = Number(vector[1]), y = Number(vector[2]);
  if (x <= 0 || y <= 0) return '';
  const py = 104 - Math.min(76, 120 * y / x);
  return `<svg class="study-plot" viewBox="0 0 210 128" role="img" aria-label="从原点出发的向量，终点为 (${x}, ${y})，向横轴引垂线">
    <path d="M25 12V104H200 M25 104L145 ${py}" fill="none" stroke="#827b67" stroke-width="1"/>
    <path d="M25 104L145 ${py}" fill="none" stroke="#e4c58f" stroke-width="1.75"/>
    <path d="M145 104V${py}" fill="none" stroke="#d8c28f" stroke-dasharray="3 4"/>
    <path d="M135 104v-10h10" stroke="#b89d66" fill="none"/>
    <path d="M25 104H145" stroke="#ddd4be" stroke-width="1.5"/>
    <circle cx="145" cy="${py}" r="3.4" fill="#f4d79e"/>
    <circle cx="145" cy="104" r="3" fill="#e5decd"/>
    <g fill="#eadfc6" font-size="15" font-family="Georgia,serif">
      <text x="8" y="119">O</text><text x="154" y="${py + 3}">(${x}, ${y})</text>
      <text x="140" y="122">H</text><text x="192" y="120">x</text><text x="9" y="18">y</text>
    </g>
  </svg>`;
}

function hero(label, title, body, extra = '') {
  return `<section class="study-hero"><div class="study-inner study-hero-content">
    <div><p class="overline">${h(label)}</p><h1 tabindex="-1">${h(title)}</h1>${body}</div>${extra}
  </div></section>`;
}

function courseList() {
  const total = completed(items);
  return `<section class="course-index">
    <h2>课程进度</h2><p class="course-name">${h(course.title)}</p>
    ${course.readings?.length ? `<button type="button" data-view="reading" class="study-row digest-index">精读与实验 · ${course.readings.length} 篇</button>` : ''}
    <div class="progress-label"><span>已掌握</span><span>${total} / ${items.length} 题</span></div>
    <progress max="${items.length}" value="${total}" aria-label="课程完成进度"></progress>
    <div class="study-list">${course.units.map((unit, index) => {
      const target = unit.questions.find(q => !mastered(q)) || unit.questions[0];
      const here = unit.id === current.unitInfo.id && view === 'today';
      return `<button type="button" data-question="${h(target.id)}" class="study-row unit-row" ${here ? 'aria-current="step"' : ''}>
        <span class="row-num">${two(index + 1)}</span>
        <span>${h(unit.title)}</span><small>${completed(unit.questions)} / ${unit.questions.length}</small>
      </button>`;
    }).join('')}</div>
  </section>`;
}

function radioOptions(q) {
  return `<div class="answer-choices">${q.options.map((option, i) => {
    const isPicked = feedback?.index === i;
    const verdict = feedback && i === q.answer ? 'correct' : isPicked ? 'incorrect' : '';
    return `<label class="answer-choice ${verdict}">
      <input type="radio" name="answer" value="${i}" ${isPicked ? 'checked' : ''} ${feedback ? 'disabled' : 'required'}>
      <span class="letter">${String.fromCharCode(65 + i)}</span>
      <span>${h(option)}</span>
      ${verdict ? `<small>${verdict === 'correct' ? '正确' : '你的选择'}</small>` : ''}
    </label>`;
  }).join('')}</div>`;
}

function textAnswer(q) {
  const coordinate = q.type === 'choice';
  const unit = q.unit || '';
  return `<label class="answer-field"><span>${coordinate ? '输入坐标' : '你的答案'}</span>
    <span class="answer-box"><input name="answer" type="text" autocomplete="off"
      placeholder="${coordinate ? '例如 (x, y)' : '输入数值'}" maxlength="80"
      required ${feedback ? 'readonly' : ''} value="${h(feedback?.answer || '')}">${h(unit)}</span>
  </label>`;
}

function resultPanel(q) {
  const title = feedback.correct ? '回答正确' : '再检查一下';
  const correctAnswer = q.type === 'choice' ? q.options[q.answer] : q.answer + (q.unit || '');
  return `<div class="answer-result ${feedback.correct ? 'correct' : 'incorrect'}" tabindex="-1" role="status">
    <h3>${title}</h3>
    ${feedback.correct ? '' : `<p>参考答案为 ${h(correctAnswer)}。</p>`}
    <p>${h(q.explanation)}</p>
    ${q.variant ? `<details class="transfer">
      <summary>举一反三</summary><p>${h(q.variant.question)}</p>
      <details><summary>查看变式解法</summary><p>${h(q.variant.solution)}</p></details>
    </details>` : ''}
    ${!feedback.correct && q.pitfall ? `<p>${h(q.pitfall)}</p>` : ''}
    ${!feedback.correct ? '<p class="small-print">本题已加入错题复习，答对后自动移出。</p>' : ''}
  </div>`;
}

function exercise() {
  const q = current;
  const unit = q.unitInfo;
  const position = questionNumber(q);
  const numeric = q.type === 'number';
  const canType = !numeric && /^[（(]\s*[-+\d.]+\s*[,，]\s*[-+\d.]+\s*[）)]$/.test(q.options[q.answer].trim());
  const last = reviewing ? queue.length <= 1 : items.indexOf(q) === items.length - 1;
  return `<div class="practice-area">
    <div class="question-toolbar">
      <span>${reviewing ? '复习练习' : '单元练习'}　${position} / ${unit.questions.length}</span>
      <button type="button" data-op="bookmark" class="mark-question" aria-pressed="${marked(q)}">${marked(q) ? '已收藏' : '收藏本题'}</button>
    </div>
    <form id="study-answer">
      <fieldset><legend>${h(q.prompt)}</legend>
      ${numeric || alternateInput ? textAnswer(q) : radioOptions(q)}
      </fieldset>
      ${!feedback && canType ? `<button class="text-control" type="button" data-op="change-input">${alternateInput ? '改用选项作答' : '手动输入坐标'}</button>` : ''}
      <div id="answer-error" role="alert"></div>
      ${feedback ? resultPanel(q) : ''}
      <div class="action-pair">${feedback ? `
        <button type="button" class="${feedback.correct ? 'secondary' : 'primary'}" data-op="retry">重新作答</button>
        <button type="button" class="${feedback.correct ? 'primary' : 'secondary'}" data-op="next">${last ? (reviewing ? '查看复习' : '查看进度') : '下一题'}</button>`
        : '<button class="primary" type="submit">提交答案</button>'}
      </div>
    </form>
    <details class="study-lesson">
      <summary>阅读本节讲义</summary><div>${h(unit.lesson)}</div>
    </details>
    <div class="lesson-steps" aria-label="本单元练习">${unit.questions.map((other, i) =>
      `<button type="button" data-question="${h(other.id)}" ${other.id === q.id ? 'aria-current="step"' : ''}>
        第 ${i + 1} 题${mastered(other) ? ' ✓' : due(other) ? ' · 待复习' : ''}
      </button>`
    ).join('')}</div>
  </div>`;
}

function setsLink(compact = false) {
  return `<a href="./sets.html?from=app" class="sets-volume${compact ? ' is-compact' : ''}">
    <svg viewBox="0 0 62 42" focusable="false" aria-hidden="true">
      <g stroke="currentColor" stroke-width="1" fill="none">
        <circle cx="21" cy="21" r="18"/><circle cx="41" cy="21" r="18"/>
        <path d="M31 6a18 18 0 0 1 0 30a18 18 0 0 1 0-30Z" fill="currentColor" opacity=".28"/>
        <path d="M25 14h12m-14 7h16m-14 7h12"/>
      </g>
    </svg>
    <span>${compact ? '' : '<small>数学竞赛　/　小蓝本 · 高中卷 1</small>'}
      <strong>《集合》精读</strong>
      <span>${compact ? '9 讲 · 高亮与图文笔记' : '9 讲 · 91 道例题 · 168 道习题'}</span>
      ${compact ? '' : '<span>逐步推导与变式，支持高亮和图文笔记</span>'}
    </span>
    <b>打开读本</b>
  </a>`;
}

function reading() {
  const rows = course.readings || [];
  const note = rows.find(a => a.slug === activeNote);
  if (note) {
    const first = course.units.find(u=>u.slugs?.includes(note.slug))?.questions[0];
    return hero(h(note.category),note.title,`<p class="hero-note">${h(note.scope || note.summary)}</p>`) + `
      <article class="study-inner digest">
        ${note.sourceIds?.includes('R0589') ? setsLink(true) : ''}
        <div class="digest-links"><button class="text-control" type="button" data-read="">全部精读</button>
        ${first ? `<button class="text-control" type="button" data-question="${h(first.id)}">配套练习</button>` : ''}</div>
        ${(note.sourceIds || []).length ? `<p class="digest-source">书库编号　${h(note.sourceIds.join(' · '))}</p>` : ''}
        ${note.sections.map(s=>`<section><h2>${h(s.heading)}</h2>${s.paragraphs.map(p=>`<p>${h(p)}</p>`).join('')}</section>`).join('')}
        <details><summary>Python 实验</summary><pre>${h(note.code)}</pre></details>
        <details><summary>对照运行结果</summary><pre>${h(note.result)}</pre></details>
          ${(note.links || []).filter(l=>l.href.startsWith('#') && rows.some(a=>a.slug===l.href.slice(1))).map(l=>`<button class="study-row" type="button" data-read="${h(l.href.slice(1))}">${h(l.label)}</button>`).join('')}
        ${(note.links || []).filter(l=>/^https:\/\//.test(l.href)).map(l=>`<a class="study-row" href="${h(l.href)}" target="_blank" rel="noopener noreferrer">${h(l.label)}（联网）</a>`).join('')}
        <button type="button" class="secondary" data-read="">返回精读列表</button>
      </article>`;
  }
  const groups = [...new Set([...otherReaders.map(b=>b.kind),...rows.map(a=>a.category)])];
  return hero('READING ROOM', '研读笔记',`<p class="hero-note">${rows.length ? rows.length+' 篇讲解与配套实验' : '请联网更新课包后阅读'}</p>`) +
    `<section class="study-inner digest"><div class="digest-search">
      <input type="search" id="digest-query" value="${h(filterText)}" placeholder="书名、章节、正文或吉米多维奇题号" aria-label="搜索精读">
      <select id="digest-group" aria-label="精读栏目"><option value="">全部栏目</option>${groups.map(g=>`<option ${g===selection?'selected':''}>${h(g)}</option>`).join('')}</select>
    </div><div id="digest-list">${readingRows()}</div></section>`;
}

const otherReaders=[
 {
  "id": "R0590",
  "url": "./functions.html",
  "kind": "数学竞赛",
  "title": "《函数与函数方程》",
  "subtitle": "小蓝本 · 高中卷 2",
  "meta": "7 讲 · 138 道例题 · 110 道习题",
  "tags": "熊斌 小蓝书 映射 单调性 奇偶性 周期性 最值 构造函数 迭代 柯西方程 高中数学奥林匹克小丛书"
 },
 {
  "id": "R0037",
  "url": "./agreeing.html",
  "kind": "概率与博弈",
  "title": "分歧与共识",
  "subtitle": "Aumann · 1976",
  "meta": "论文 · 共同知识与贝叶斯更新",
  "tags": "agreeing to disagree robert 奥曼 共同先验 后验概率 贝叶斯 博弈论"
 },
 {
  "id": "R0715",
  "url": "./hessian.html",
  "kind": "金融计量",
  "title": "信息矩阵",
  "subtitle": "讲义 · EJ2a",
  "meta": "正态似然 · 得分与 Hessian",
  "tags": "信息量 计量 讲义 海森 Fisher score 方差 得分 协方差 Hessian EJ2a 正态"
 },
 {
  "id": "R0717",
  "url": "./bivariate.html",
  "kind": "金融计量",
  "title": "二元正态分布",
  "subtitle": "讲义 · EJ3a",
  "meta": "联合密度 · 条件分布与回归",
  "tags": "EJ3a BivariateNormal bivariate normal 二维 联合正态 相关系数 配方 线性回归 OLS 讲义"
 },
 {
  "id": "R0020",
  "url": "./hypothesis.html",
  "kind": "计算机与数据工程",
  "title": "基于性质的测试",
  "subtitle": "Hypothesis · 2019",
  "meta": "论文 · 生成输入与缩减反例",
  "tags": "编程 property-based testing python Hypothesis 测试 反例 MacIver Hatfield-Dodds"
 },
 {
  "id": "R0934",
  "url": "./compactness.html",
  "kind": "数学分析",
  "title": "紧致性与序列紧致性",
  "subtitle": "MIT · 18.100B",
  "meta": "分析 I · 可数基与有限子覆盖",
  "tags": "MIT 18.100B compactness 序列紧 紧致 聚点 可数基 开覆盖 有限子覆盖 度量空间 紧性"
 },
 {
  "id": "R0908",
  "url": "./compact-sets.html",
  "kind": "数学分析",
  "title": "紧集与康托集",
  "subtitle": "2010 · 作业三",
  "meta": "直积、有限子覆盖与贝尔纲定理",
  "tags": "R0908 MIT 18.100B Analysis I compact-sets 直积、有限子覆盖与贝尔纲定理 2010 · 作业三 紧集与康托集"
 },
 {
  "id": "R0920",
  "url": "./connected.html",
  "kind": "数学分析",
  "title": "连通性与收敛子列",
  "subtitle": "2010 · 作业四",
  "meta": "可数基、相对拓扑与有理数反例",
  "tags": "R0920 MIT 18.100B Analysis I connected 可数基、相对拓扑与有理数反例 2010 · 作业四 连通性与收敛子列"
 },
 {
  "id": "R0945",
  "url": "./metric-four.html",
  "kind": "数学分析",
  "title": "度量与紧性习题四",
  "subtitle": "2006 · 作业四",
  "meta": "开球、紧性与连通性",
  "tags": "R0945 MIT 18.100B Analysis I metric-four 开球、紧性与连通性 2006 · 作业四 度量与紧性习题四"
 },
 {
  "id": "R0919",
  "url": "./metric-solutions.html",
  "kind": "数学分析",
  "title": "度量与紧性解法复盘",
  "subtitle": "2006 · 解答四",
  "meta": "八道原解逐步复盘与勘误",
  "tags": "R0919 MIT 18.100B Analysis I metric-solutions 八道原解逐步复盘与勘误 2006 · 解答四 度量与紧性解法复盘"
 },
 {
  "id": "R0931",
  "url": "./cantor.html",
  "kind": "数学分析",
  "title": "康托函数与魔鬼阶梯",
  "subtitle": "MIT · 专题讲义",
  "meta": "康托集、区间与阶梯函数",
  "tags": "R0931 MIT 18.100B Analysis I cantor 康托集、区间与阶梯函数 MIT · 专题讲义 康托函数与魔鬼阶梯"
 },
 {
  "id": "R0902",
  "url": "./metric-three.html",
  "kind": "数学分析",
  "title": "度量与拓扑习题三",
  "subtitle": "2006 · 作业三",
  "meta": "范数、内点、边界与紧集",
  "tags": "R0902 MIT 18.100B Analysis I metric-three 范数、内点、边界与紧集 2006 · 作业三 度量与拓扑习题三"
 },
 {
  "id": "R0933",
  "url": "./topology-solutions.html",
  "kind": "数学分析",
  "title": "度量与拓扑解法复盘",
  "subtitle": "2006 · 解答三",
  "meta": "度量空间中的证明与勘误",
  "tags": "R0933 MIT 18.100B Analysis I topology-solutions 度量空间中的证明与勘误 2006 · 解答三 度量与拓扑解法复盘"
 },
 {
  "id": "R0903",
  "url": "./riemann.html",
  "kind": "数学分析",
  "title": "黎曼可积与几乎处处连续",
  "subtitle": "MIT · 专题讲义",
  "meta": "零测集、振幅与黎曼可积性",
  "tags": "R0903 MIT 18.100B Analysis I riemann 零测集、振幅与黎曼可积性 MIT · 专题讲义 黎曼可积与几乎处处连续"
 },
 {
  "id": "R0911",
  "url": "./cauchy.html",
  "kind": "数学分析",
  "title": "柯西列与上下极限",
  "subtitle": "2010 · 作业五",
  "meta": "有理数、极限下界与有限对称差",
  "tags": "R0911 MIT 18.100B Analysis I cauchy 有理数、极限下界与有限对称差 2010 · 作业五 柯西列与上下极限"
 },
 {
  "id": "R0943",
  "url": "./ordered-fields.html",
  "kind": "数学分析",
  "title": "序关系与有序域",
  "subtitle": "2010 · 作业一",
  "meta": "偏序、字典序和阿基米德性质",
  "tags": "R0943 MIT 18.100B Analysis I ordered-fields 偏序、字典序和阿基米德性质 2010 · 作业一 序关系与有序域"
 },
 {
  "id": "R0929",
  "url": "./countability.html",
  "kind": "数学分析",
  "title": "可数性与度量空间",
  "subtitle": "2010 · 作业二",
  "meta": "对角线、可数族与集合的极限点",
  "tags": "R0929 MIT 18.100B Analysis I countability 对角线、可数族与集合的极限点 2010 · 作业二 可数性与度量空间"
 },
 {
  "id": "R0941",
  "url": "./continuous.html",
  "kind": "数学分析",
  "title": "连续性与复指数",
  "subtitle": "2010 · 作业七",
  "meta": "离散空间、无理缺口与一致尾估计",
  "tags": "R0941 MIT 18.100B Analysis I continuous 离散空间、无理缺口与一致尾估计 2010 · 作业七 连续性与复指数"
 },
 {
  "id": "R0906",
  "url": "./series.html",
  "kind": "数学分析",
  "title": "无穷级数与不动点",
  "subtitle": "2010 · 作业六",
  "meta": "极限比较、平方可和、幂级数与压缩映射",
  "tags": "R0906 MIT 18.100B Analysis I series 极限比较、平方可和、幂级数与压缩映射 2010 · 作业六 无穷级数与不动点"
 },
 {
  "id": "R0914",
  "url": "./uniform.html",
  "kind": "数学分析",
  "title": "一致连续与单侧极限",
  "subtitle": "2010 · 作业八",
  "meta": "稠密集、单侧极限和一致连续",
  "tags": "R0914 MIT 18.100B Analysis I uniform 稠密集、单侧极限和一致连续 2010 · 作业八 一致连续与单侧极限"
 },
 {
  "id": "R0928",
  "url": "./taylor.html",
  "kind": "数学分析",
  "title": "导数与泰勒估计",
  "subtitle": "2010 · 作业九",
  "meta": "幂次条件、中值定理与余项估计",
  "tags": "R0928 MIT 18.100B Analysis I taylor 幂次条件、中值定理与余项估计 2010 · 作业九 导数与泰勒估计"
 },
 {
  "id": "R0035",
  "url": "./patterns.html",
  "kind": "概率与博弈",
  "title": "随机序列的等待时间",
  "subtitle": "Li · 1980",
  "meta": "停时、重叠权重与竞争概率",
  "tags": "R0035 Shuo-Yen Robert Li Penney Conway probability martingale patterns 停时、重叠权重与竞争概率 Li · 1980 随机序列的等待时间"
 },
 {
  "id": "R0940",
  "url": "./integrals.html",
  "kind": "数学分析",
  "title": "黎曼积分与零测集",
  "subtitle": "2010 · 作业十",
  "meta": "达布和、零测集与积分距离",
  "tags": "R0940 MIT 18.100B Analysis I integrals 达布和、零测集与积分距离 2010 · 作业十 黎曼积分与零测集"
 },
 {
  "id": "R0922",
  "url": "./improper.html",
  "kind": "数学分析",
  "title": "反常积分与收敛判别",
  "subtitle": "2010 · 作业十一",
  "meta": "积分端点、幂次比较与绝对收敛",
  "tags": "R0922 MIT 18.100B Analysis I improper 积分端点、幂次比较与绝对收敛 2010 · 作业十一 反常积分与收敛判别"
 },
 {
  "id": "R0924",
  "url": "./function-series.html",
  "kind": "数学分析",
  "title": "函数列与泰勒级数",
  "subtitle": "2010 · 作业十二",
  "meta": "一致收敛、逐项求导与光滑性",
  "tags": "R0924 MIT 18.100B Analysis I function-series 一致收敛、逐项求导与光滑性 2010 · 作业十二 函数列与泰勒级数"
 },
 {
  "id": "R0969",
  "url": "./density.html",
  "kind": "测度与积分",
  "title": "积分空间的稠密逼近",
  "subtitle": "MIT · 第十六讲",
  "meta": "简单函数、Lusin 定理与连续函数逼近",
  "tags": "R0969 density 积分空间的稠密逼近 MIT 18.125 · 2003 简单函数、Lusin 定理与连续函数逼近 MIT · 第十六讲"
 },
 {
  "id": "R0300",
  "url": "./cne.html",
  "kind": "投资组合",
  "title": "中国股票因子风险模型",
  "subtitle": "CNE5 · 2013 年 9 月",
  "meta": "行业约束、风险分解与模型验证",
  "tags": "R0300 cne 中国股票因子风险模型 MSCI · Barra China Equity Model 行业约束、风险分解与模型验证 CNE5 · 2013 年 9 月"
 },
 {
  "id": "R0301",
  "url": "./use.html",
  "kind": "投资组合",
  "title": "美国股票因子风险模型",
  "subtitle": "USE4 · 2013 年 10 月",
  "meta": "协方差校准、优化偏差与特异风险",
  "tags": "R0301 use 美国股票因子风险模型 MSCI · Barra US Equity Model 协方差校准、优化偏差与特异风险 USE4 · 2013 年 10 月"
 },
 {
  "id": "R0885",
  "url": "./fomc.html",
  "kind": "国际金融与研究写作",
  "title": "美联储公告前的收益漂移",
  "subtitle": "Kurov 等 · 2021",
  "meta": "事件窗口、记者会分组和不确定性",
  "tags": "R0885 fomc 美联储公告前的收益漂移 A. Kurov · M. Halova Wolfe · T. Gilbert · Finance Research Letters 40, 101781 事件窗口、记者会分组和不确定性 Kurov 等 · 2021"
 },
 {
  "id": "R0960",
  "url": "./measure-start.html",
  "kind": "测度与积分",
  "title": "可测集合与可测函数",
  "subtitle": "MIT · 第一讲",
  "meta": "集合运算、可测复合与生成族",
  "tags": "R0960 measure-start 可测集合与可测函数 MIT 18.125 · 2003 集合运算、可测复合与生成族 MIT · 第一讲"
 },
 {
  "id": "R0964",
  "url": "./measure-two.html",
  "kind": "测度与积分",
  "title": "可测函数与勒贝格积分的定义",
  "subtitle": "MIT · 第二讲",
  "meta": "射线判别、上下极限与积分定义",
  "tags": "R0964 measure-two 可测函数与勒贝格积分的定义 MIT 18.125 · 2003 射线判别、上下极限与积分定义 MIT · 第二讲"
 },
 {
  "id": "R0958",
  "url": "./measure-three.html",
  "kind": "测度与积分",
  "title": "黎曼可积性与测度的连续性",
  "subtitle": "MIT · 第三讲",
  "meta": "可积判据、递增递减集合与非负积分",
  "tags": "R0958 measure-three 黎曼可积性与测度的连续性 MIT 18.125 · 2003 可积判据、递增递减集合与非负积分 MIT · 第三讲"
 },
 {
  "id": "R1037",
  "url": "./littlewood.html",
  "kind": "测度与积分",
  "title": "可测集的有限区间逼近",
  "subtitle": "2021 · 作业四",
  "meta": "原像、外测度与李特尔伍德第一原理",
  "tags": "R1037 littlewood 可测集的有限区间逼近 MIT 18.102 · 2021 原像、外测度与李特尔伍德第一原理 2021 · 作业四"
 },
 {
  "id": "R1087",
  "url": "./sequence-dual.html",
  "kind": "测度与积分",
  "title": "序列空间、完备性与对偶",
  "subtitle": "2021 · 作业一",
  "meta": "序列不等式、完备性与线性泛函",
  "tags": "R1087 sequence-dual 序列空间、完备性与对偶 MIT 18.102 · 2021 序列不等式、完备性与线性泛函 2021 · 作业一"
 },
 {
  "id": "R1044",
  "url": "./operator-two.html",
  "kind": "测度与积分",
  "title": "算子求逆、商空间与闭值域",
  "subtitle": "2021 · 作业二",
  "meta": "几何级数、商范数与闭图反例",
  "tags": "R1044 operator-two 算子求逆、商空间与闭值域 MIT 18.102 · 2021 几何级数、商范数与闭图反例 2021 · 作业二"
 },
 {
  "id": "R1052",
  "url": "./adjoint-three.html",
  "kind": "测度与积分",
  "title": "对偶算子与开集分解",
  "subtitle": "2021 · 作业三",
  "meta": "泛函延拓、移位与实线上的区间",
  "tags": "R1052 adjoint-three 对偶算子与开集分解 MIT 18.102 · 2021 泛函延拓、移位与实线上的区间 2021 · 作业三"
 },
 {
  "id": "R1054",
  "url": "./lp-density.html",
  "kind": "测度与积分",
  "title": "函数空间的稠密性与内积",
  "subtitle": "2021 · 作业七",
  "meta": "可分性、乘法算子与极化恒等式",
  "tags": "R1054 lp-density 函数空间的稠密性与内积 MIT 18.102 · 2021 可分性、乘法算子与极化恒等式 2021 · 作业七"
 },
 {
  "id": "R1050",
  "url": "./egorov.html",
  "kind": "测度与积分",
  "title": "可测函数与叶戈罗夫定理",
  "subtitle": "2021 · 作业五",
  "meta": "有限测度、可测拼接与近一致收敛",
  "tags": "R1050 egorov 可测函数与叶戈罗夫定理 MIT 18.102 · 2021 有限测度、可测拼接与近一致收敛 2021 · 作业五"
 },
 {
  "id": "R1072",
  "url": "./integral-six.html",
  "kind": "测度与积分",
  "title": "积分极限与函数逼近",
  "subtitle": "2021 · 作业六",
  "meta": "阶梯函数、积分逼近与傅里叶系数",
  "tags": "R1072 integral-six 积分极限与函数逼近 MIT 18.102 · 2021 阶梯函数、积分逼近与傅里叶系数 2021 · 作业六"
 },
 {
  "id": "R1062",
  "url": "./hilbert-eight.html",
  "kind": "测度与积分",
  "title": "正交系与索博列夫嵌入",
  "subtitle": "2021 · 作业八",
  "meta": "正交投影、加权傅里叶级数与嵌入",
  "tags": "R1062 hilbert-eight 正交系与索博列夫嵌入 MIT 18.102 · 2021 正交投影、加权傅里叶级数与嵌入 2021 · 作业八"
 },
 {
  "id": "R1053",
  "url": "./functional-midterm.html",
  "kind": "测度与积分",
  "title": "完备性、商范数与本质上确界",
  "subtitle": "2021 · 期中试题",
  "meta": "利普希茨函数、商范数、一致有界与简单函数",
  "tags": "R1053 functional-midterm 完备性、商范数与本质上确界 MIT 18.102 · 2021 利普希茨函数、商范数、一致有界与简单函数 2021 · 期中试题"
 },
 {
  "id": "R0973",
  "url": "./monotone.html",
  "kind": "测度与积分",
  "title": "单调收敛与法图引理",
  "subtitle": "MIT · 第四讲",
  "meta": "单调收敛、非负和与下极限",
  "tags": "R0973 monotone 单调收敛与法图引理 MIT 18.125 · 2003 单调收敛、非负和与下极限 MIT · 第四讲"
 },
 {
  "id": "R0957",
  "url": "./dominated.html",
  "kind": "测度与积分",
  "title": "可积函数与控制收敛",
  "subtitle": "MIT · 第五讲",
  "meta": "绝对可积、积分线性与极限交换",
  "tags": "R0957 dominated 可积函数与控制收敛 MIT 18.125 · 2003 绝对可积、积分线性与极限交换 MIT · 第五讲"
 },
 {
  "id": "R0966",
  "url": "./outer-volume.html",
  "kind": "测度与积分",
  "title": "从矩形体积到勒贝格外测度",
  "subtitle": "MIT · 第六讲",
  "meta": "有限并、开集、紧集与外测度",
  "tags": "R0966 outer-volume 从矩形体积到勒贝格外测度 MIT 18.125 · 2003 有限并、开集、紧集与外测度 MIT · 第六讲"
 },
 {
  "id": "R0310",
  "url": "./attribution.html",
  "kind": "投资组合",
  "title": "非美股票组合的业绩归因",
  "subtitle": "1985 · Brinson 与 Fachler",
  "meta": "基准、市场配置、选股与交互项",
  "tags": "R0310 attribution 非美股票组合的业绩归因 G. Brinson 与 N. Fachler 基准、市场配置、选股与交互项 1985 · Brinson 与 Fachler"
 },
 {
  "id": "R0961",
  "url": "./measurable-volume.html",
  "kind": "测度与积分",
  "title": "勒贝格可测集与可数可加性",
  "subtitle": "MIT · 第七讲",
  "meta": "内外逼近、可数可加性与局部化",
  "tags": "R0961 measurable-volume 勒贝格可测集与可数可加性 MIT 18.125 · 2003 内外逼近、可数可加性与局部化 MIT · 第七讲"
 },
 {
  "id": "R0971",
  "url": "./regular-sets.html",
  "kind": "测度与积分",
  "title": "测度正则性与可测性判据",
  "subtitle": "MIT · 第八讲",
  "meta": "正则性、完备性与分割判据",
  "tags": "R0971 regular-sets 测度正则性与可测性判据 MIT 18.125 · 2003 正则性、完备性与分割判据 MIT · 第八讲"
 },
 {
  "id": "R0963",
  "url": "./translation-volume.html",
  "kind": "测度与积分",
  "title": "平移不变性与不可测集",
  "subtitle": "MIT · 第九讲",
  "meta": "平移、代表元、线性变换与体积",
  "tags": "R0963 translation-volume 平移不变性与不可测集 MIT 18.125 · 2003 平移、代表元、线性变换与体积 MIT · 第九讲"
 },
 {
  "id": "R0985",
  "url": "./projection-nine.html",
  "kind": "测度与积分",
  "title": "光滑逼近与闭凸集投影",
  "subtitle": "2021 · 作业九",
  "meta": "卷积、光滑逼近与最佳逼近",
  "tags": "R0985 projection-nine 光滑逼近与闭凸集投影 MIT 18.102 · 2021 卷积、光滑逼近与最佳逼近 2021 · 作业九"
 },
 {
  "id": "R0984",
  "url": "./compact-ten.html",
  "kind": "测度与积分",
  "title": "紧算子、移位与谱",
  "subtitle": "2021 · 作业十",
  "meta": "紧性、积分算子与移位算子",
  "tags": "R0984 compact-ten 紧算子、移位与谱 MIT 18.102 · 2021 紧性、积分算子与移位算子 2021 · 作业十"
 },
 {
  "id": "R1074",
  "url": "./functional-final.html",
  "kind": "测度与积分",
  "title": "傅里叶系数、积分极限与算子谱",
  "subtitle": "2021 · 期末试题",
  "meta": "傅里叶分析、极限与谱",
  "tags": "R1074 functional-final 傅里叶系数、积分极限与算子谱 MIT 18.102 · 2021 傅里叶分析、极限与谱 2021 · 期末试题"
 },
 {
  "id": "R0327",
  "url": "./shortfall.html",
  "kind": "投资组合",
  "title": "执行缺口与交易成本",
  "subtitle": "1988 · André F. Perold",
  "meta": "纸面组合、逆向选择、资金守恒与未成交成本",
  "tags": "R0327 shortfall 执行缺口与交易成本 André F. Perold 纸面组合、逆向选择、资金守恒与未成交成本 1988 · André F. Perold"
 },
 {
  "id": "R0977",
  "url": "./product-ten.html",
  "kind": "测度与积分",
  "title": "正线性泛函与黎兹表示定理",
  "subtitle": "MIT · 第十讲",
  "meta": "正性、紧支撑与测度的构造",
  "tags": "R0977 product-ten 正线性泛函与黎兹表示定理 MIT 18.125 · 2003 正性、紧支撑与测度的构造 MIT · 第十讲"
 },
 {
  "id": "R0974",
  "url": "./product-eleven.html",
  "kind": "测度与积分",
  "title": "卢津定理与半连续逼近",
  "subtitle": "MIT · 第十一讲",
  "meta": "卢津定理、半连续性和逼近",
  "tags": "R0974 product-eleven 卢津定理与半连续逼近 MIT 18.125 · 2003 卢津定理、半连续性和逼近 MIT · 第十一讲"
 },
 {
  "id": "R0955",
  "url": "./product-twelve.html",
  "kind": "测度与积分",
  "title": "几乎处处收敛与逐项积分",
  "subtitle": "MIT · 第十二讲",
  "meta": "可测函数、控制收敛与积分级数",
  "tags": "R0955 product-twelve 几乎处处收敛与逐项积分 MIT 18.125 · 2003 可测函数、控制收敛与积分级数 MIT · 第十二讲"
 },
 {
  "id": "R0972",
  "url": "./egoroff-limit.html",
  "kind": "测度与积分",
  "title": "叶戈罗夫定理与收敛方式",
  "subtitle": "MIT · 第十三讲",
  "meta": "近一致收敛、依测度收敛与子列",
  "tags": "R0972 egoroff-limit 叶戈罗夫定理与收敛方式 MIT 18.125 · 2003 近一致收敛、依测度收敛与子列 MIT · 第十三讲"
 },
 {
  "id": "R0965",
  "url": "./convex-fourteen.html",
  "kind": "测度与积分",
  "title": "凸函数与积分不等式",
  "subtitle": "MIT · 第十四讲",
  "meta": "支撑线、詹森、赫尔德和闵可夫斯基不等式",
  "tags": "R0965 convex-fourteen 凸函数与积分不等式 MIT 18.125 · 2003 支撑线、詹森、赫尔德和闵可夫斯基不等式 MIT · 第十四讲"
 },
 {
  "id": "R0956",
  "url": "./lp-fifteen.html",
  "kind": "测度与积分",
  "title": "勒贝格空间与完备性",
  "subtitle": "MIT · 第十五讲",
  "meta": "等价类、范数、柯西列与反例",
  "tags": "R0956 lp-fifteen 勒贝格空间与完备性 MIT 18.125 · 2003 等价类、范数、柯西列与反例 MIT · 第十五讲"
 },
 {
  "id": "R0937",
  "url": "./real-one.html",
  "kind": "数学分析",
  "title": "从上确界到实指数",
  "subtitle": "2006 · 作业一",
  "meta": "有理次幂、上确界、复数序与无理性",
  "tags": "R0937 real-one 从上确界到实指数 MIT 18.100B · 2006 有理次幂、上确界、复数序与无理性 2006 · 作业一"
 },
 {
  "id": "R0916",
  "url": "./real-two.html",
  "kind": "数学分析",
  "title": "上下界、等势与聚点",
  "subtitle": "2006 · 作业二",
  "meta": "界、等势、聚点、复数与内部",
  "tags": "R0916 real-two 上下界、等势与聚点 MIT 18.100B · 2006 界、等势、聚点、复数与内部 2006 · 作业二"
 },
 {
  "id": "R0967",
  "url": "./lp-inclusion.html",
  "kind": "测度与积分",
  "title": "勒贝格空间的包含关系",
  "subtitle": "MIT · 第十七讲",
  "meta": "有限测度、幂函数与包含关系",
  "tags": "R0967 lp-inclusion 勒贝格空间的包含关系 MIT 18.125 · 2003 有限测度、幂函数与包含关系 MIT · 第十七讲"
 },
 {
  "id": "R0917",
  "url": "./real-one-sol.html",
  "kind": "数学分析",
  "title": "实指数与有序域的证明复核",
  "subtitle": "2006 · 作业一解答",
  "meta": "实指数构造、上确界与序公理",
  "tags": "R0917 real-one-sol 实指数与有序域的证明复核 MIT 18.100B · 2006 实指数构造、上确界与序公理 2006 · 作业一解答"
 },
 {
  "id": "R0948",
  "url": "./real-two-sol.html",
  "kind": "数学分析",
  "title": "从集合到拓扑的证明复核",
  "subtitle": "2006 · 作业二解答",
  "meta": "等势构造、极限点与拓扑证明",
  "tags": "R0948 real-two-sol 从集合到拓扑的证明复核 MIT 18.100B · 2006 等势构造、极限点与拓扑证明 2006 · 作业二解答"
 },
 {
  "id": "R0975",
  "url": "./fubini.html",
  "kind": "测度与积分",
  "title": "富比尼定理与乘积测度",
  "subtitle": "MIT · 第十八讲",
  "meta": "乘积测度、切片、累次积分",
  "tags": "R0975 fubini 富比尼定理与乘积测度 MIT 18.125 · 2003 乘积测度、切片、累次积分 MIT · 第十八讲"
 },
 {
  "id": "R0437",
  "url": "./sample-quantiles.html",
  "kind": "概率与博弈",
  "title": "样本分位数的九种算法",
  "subtitle": "1996 · Hyndman 与 Fan",
  "meta": "顺序统计量、九种算法、勘误与严格排序概率",
  "tags": "R0437 sample-quantiles 样本分位数的九种算法 R. J. Hyndman 与 Y. Fan 顺序统计量、九种算法、勘误与严格排序概率 1996 · Hyndman 与 Fan"
 },
 {
  "id": "R0976",
  "url": "./product-spaces.html",
  "kind": "测度与积分",
  "title": "欧氏乘积空间与切片",
  "subtitle": "MIT · 第十九讲",
  "meta": "欧氏空间、切片与零测集",
  "tags": "R0976 product-spaces 欧氏乘积空间与切片 MIT 18.125 · 2003 欧氏空间、切片与零测集 MIT · 第十九讲"
 },
 {
  "id": "R0978",
  "url": "./convolution.html",
  "kind": "测度与积分",
  "title": "卷积与积分估计",
  "subtitle": "MIT · 第二十讲",
  "meta": "卷积、平移与范数",
  "tags": "R0978 convolution 卷积与积分估计 MIT 18.125 · 2003 卷积、平移与范数 MIT · 第二十讲"
 },
 {
  "id": "R0968",
  "url": "./smooth-approx.html",
  "kind": "测度与积分",
  "title": "光滑逼近与近似恒等核",
  "subtitle": "MIT · 第二十一讲",
  "meta": "光滑核、逼近与支撑",
  "tags": "R0968 smooth-approx 光滑逼近与近似恒等核 MIT 18.125 · 2003 光滑核、逼近与支撑 MIT · 第二十一讲"
 },
 {
  "id": "R0959",
  "url": "./calculus-max.html",
  "kind": "测度与积分",
  "title": "覆盖引理与极大函数",
  "subtitle": "MIT · 第二十二讲",
  "meta": "微积分基本定理、维塔利覆盖、弱型估计",
  "tags": "R0959 calculus-max 覆盖引理与极大函数 MIT 18.125 · 2003 微积分基本定理、维塔利覆盖、弱型估计 MIT · 第二十二讲"
 },
 {
  "id": "R0970",
  "url": "./differentiation.html",
  "kind": "测度与积分",
  "title": "勒贝格微分定理",
  "subtitle": "MIT · 第二十三讲",
  "meta": "局部平均、勒贝格点、微积分基本定理",
  "tags": "R0970 differentiation 勒贝格微分定理 MIT 18.125 · 2003 局部平均、勒贝格点、微积分基本定理 MIT · 第二十三讲"
 },
 {
  "id": "R0962",
  "url": "./mixed-norms.html",
  "kind": "测度与积分",
  "title": "积分不等式与混合范数",
  "subtitle": "MIT · 第二十四讲",
  "meta": "闵可夫斯基不等式、混合范数与估计",
  "tags": "R0962 mixed-norms 积分不等式与混合范数 MIT 18.125 · 2003 闵可夫斯基不等式、混合范数与估计 MIT · 第二十四讲"
 },
 {
  "id": "R1083",
  "url": "./quotient-baire.html",
  "kind": "测度与积分",
  "title": "商空间、贝尔纲定理与一致有界",
  "subtitle": "2021 · 第三讲",
  "meta": "商范数、完备性、逐点有界与一致有界",
  "tags": "R1083 quotient-baire 商空间、贝尔纲定理与一致有界 MIT 18.102 · 2021 商范数、完备性、逐点有界与一致有界 2021 · 第三讲"
 },
 {
  "id": "R0982",
  "url": "./open-mapping.html",
  "kind": "测度与积分",
  "title": "开映射定理与闭图像定理",
  "subtitle": "2021 · 第四讲",
  "meta": "满射、连续逆、图范数与完备性",
  "tags": "R0982 open-mapping 开映射定理与闭图像定理 MIT 18.102 · 2021 满射、连续逆、图范数与完备性 2021 · 第四讲"
 },
 {
  "id": "R0983",
  "url": "./hahn-banach.html",
  "kind": "测度与积分",
  "title": "佐恩引理与哈恩–巴拿赫定理",
  "subtitle": "2021 · 第五讲",
  "meta": "保范延拓、偏序、极大元、对偶",
  "tags": "R0983 hahn-banach 佐恩引理与哈恩–巴拿赫定理 MIT 18.102 · 2021 保范延拓、偏序、极大元、对偶 2021 · 第五讲"
 },
 {
  "id": "R0018",
  "url": "./pandas-data.html",
  "kind": "数据处理与可视化",
  "title": "从标签对齐到面板回归",
  "subtitle": "SciPy 2010 · Wes McKinney",
  "meta": "pandas、数据清洗、行业去均值、面板、时序对齐",
  "tags": "R0018 pandas-data 从标签对齐到面板回归 Wes McKinney pandas、数据清洗、行业去均值、面板、时序对齐 SciPy 2010 · Wes McKinney"
 },
 {
  "id": "R0921",
  "url": "./real-five.html",
  "kind": "数学分析",
  "title": "完备性、递推与黄金分割",
  "subtitle": "2006 · 作业五",
  "meta": "完备、闭集、递推、黄金分割",
  "tags": "R0921 real-five 完备性、递推与黄金分割 MIT 18.100B · 2006 完备、闭集、递推、黄金分割 2006 · 作业五"
 },
 {
  "id": "R0932",
  "url": "./real-six.html",
  "kind": "数学分析",
  "title": "序列极限与级数重排",
  "subtitle": "2006 · 作业六",
  "meta": "收敛、无穷级数、绝对收敛与重排",
  "tags": "R0932 real-six 序列极限与级数重排 MIT 18.100B · 2006 收敛、无穷级数、绝对收敛与重排 2006 · 作业六"
 },
 {
  "id": "R0936",
  "url": "./real-seven.html",
  "kind": "数学分析",
  "title": "交错级数与集合间距离",
  "subtitle": "2006 · 作业七",
  "meta": "交错级数、余项、紧集与距离",
  "tags": "R0936 real-seven 交错级数与集合间距离 MIT 18.100B · 2006 交错级数、余项、紧集与距离 2006 · 作业七"
 },
 {
  "id": "R0909",
  "url": "./real-eight.html",
  "kind": "数学分析",
  "title": "中值定理、压缩映射与泰勒判别",
  "subtitle": "2006 · 作业八",
  "meta": "微分中值定理、不动点、极值与 Hölder 连续",
  "tags": "R0909 real-eight 中值定理、压缩映射与泰勒判别 MIT 18.100B · 2006 微分中值定理、不动点、极值与 Hölder 连续 2006 · 作业八"
 },
 {
  "id": "R1056",
  "url": "./double-outer.html",
  "kind": "测度与积分",
  "title": "双对偶与实数集的外测度",
  "subtitle": "2021 · 第六讲",
  "meta": "等距嵌入、自反、外测度与覆盖",
  "tags": "R1056 double-outer 双对偶与实数集的外测度 MIT 18.102 · 2021 等距嵌入、自反、外测度与覆盖 2021 · 第六讲"
 },
 {
  "id": "R1057",
  "url": "./sigma-cover.html",
  "kind": "测度与积分",
  "title": "区间覆盖与 σ 代数",
  "subtitle": "2021 · 第七讲",
  "meta": "区间、外测度、可数并与 σ 代数",
  "tags": "R1057 sigma-cover 区间覆盖与 σ 代数 MIT 18.102 · 2021 区间、外测度、可数并与 σ 代数 2021 · 第七讲"
 },
 {
  "id": "R0999",
  "url": "./caratheodory-split.html",
  "kind": "测度与积分",
  "title": "勒贝格可测集与测度",
  "subtitle": "2021 · 第八讲",
  "meta": "可测集、可数可加性、零测集",
  "tags": "R0999 caratheodory-split 勒贝格可测集与测度 MIT 18.102 · 2021 可测集、可数可加性、零测集 2021 · 第八讲"
 },
 {
  "id": "R1082",
  "url": "./measurable-nine.html",
  "kind": "测度与积分",
  "title": "勒贝格可测函数",
  "subtitle": "2021 · 第九讲",
  "meta": "原像、可测性、几乎处处收敛",
  "tags": "R1082 measurable-nine 勒贝格可测函数 MIT 18.102 · 2021 原像、可测性、几乎处处收敛 2021 · 第九讲"
 },
 {
  "id": "R1081",
  "url": "./simple-ten.html",
  "kind": "测度与积分",
  "title": "简单函数与非负积分",
  "subtitle": "2021 · 第十讲",
  "meta": "示性函数、分割、简单函数逼近",
  "tags": "R1081 simple-ten 简单函数与非负积分 MIT 18.102 · 2021 示性函数、分割、简单函数逼近 2021 · 第十讲"
 },
 {
  "id": "R1048",
  "url": "./convergence-eleven.html",
  "kind": "测度与积分",
  "title": "非负积分与收敛定理",
  "subtitle": "2021 · 第十一讲",
  "meta": "非负积分、单调收敛与法图引理",
  "tags": "R1048 convergence-eleven 非负积分与收敛定理 MIT 18.102 · 2021 非负积分、单调收敛与法图引理 2021 · 第十一讲"
 },
 {
  "id": "R0930",
  "url": "./real-six-sol.html",
  "kind": "数学分析",
  "title": "序列与级数重排的解法复核",
  "subtitle": "2006 · 作业六解答",
  "meta": "极限、部分和、条件收敛",
  "tags": "R0930 real-six-sol 序列与级数重排的解法复核 MIT 18.100B · 2006 极限、部分和、条件收敛 2006 · 作业六解答"
 },
 {
  "id": "R0923",
  "url": "./real-seven-sol.html",
  "kind": "数学分析",
  "title": "交错级数与集合距离的解法复核",
  "subtitle": "2006 题单 · 2010 秋收录",
  "meta": "交错级数、一致连续、紧集与距离",
  "tags": "R0923 real-seven-sol 交错级数与集合距离的解法复核 Sawyer Tabony · MIT 18.100B 交错级数、一致连续、紧集与距离 2006 题单 · 2010 秋收录"
 },
 {
  "id": "R0950",
  "url": "./real-eight-sol.html",
  "kind": "数学分析",
  "title": "微分中值与泰勒展开的解法复核",
  "subtitle": "2010 秋 · 作业八解答",
  "meta": "中值定理、不动点、泰勒余项",
  "tags": "R0950 real-eight-sol 微分中值与泰勒展开的解法复核 MIT 18.100B · 2010 中值定理、不动点、泰勒余项 2010 秋 · 作业八解答"
 },
 {
  "id": "R0023",
  "url": "./qlib-platform.html",
  "kind": "数据处理与可视化",
  "title": "Qlib 的数据流与缓存实验",
  "subtitle": "2020 · Qlib",
  "meta": "动态股票池、因子表达式、缓存与滚动训练",
  "tags": "R0023 qlib-platform Qlib 的数据流与缓存实验 Yang 等 · 2020 动态股票池、因子表达式、缓存与滚动训练 2020 · Qlib"
 },
 {
  "id": "R1077",
  "url": "./integral-twelve.html",
  "kind": "测度与积分",
  "title": "可积函数与控制收敛",
  "subtitle": "2021 · 第十二讲",
  "meta": "勒贝格可积、正负部、控制收敛",
  "tags": "R1077 integral-twelve 可积函数与控制收敛 MIT 18.102 · 2021 勒贝格可积、正负部、控制收敛 2021 · 第十二讲"
 },
 {
  "id": "R1069",
  "url": "./lp-thirteen.html",
  "kind": "测度与积分",
  "title": "Lp 空间的范数与完备性",
  "subtitle": "2021 · 第十三讲",
  "meta": "Lp 空间、范数、完备性",
  "tags": "R1069 lp-thirteen Lp 空间的范数与完备性 MIT 18.102 · 2021 Lp 空间、范数、完备性 2021 · 第十三讲"
 },
 {
  "id": "R1051",
  "url": "./hilbert-fourteen.html",
  "kind": "测度与积分",
  "title": "希尔伯特空间基础",
  "subtitle": "2021 · 第十四讲",
  "meta": "内积、正交性、完备性",
  "tags": "R1051 hilbert-fourteen 希尔伯特空间基础 MIT 18.102 · 2021 内积、正交性、完备性 2021 · 第十四讲"
 },
 {
  "id": "R0918",
  "url": "./real-nine.html",
  "kind": "数学分析",
  "title": "一致收敛与处处不可微函数",
  "subtitle": "2006 · 作业九",
  "meta": "一致收敛、导数列、逼近、无处可微",
  "tags": "R0918 real-nine 一致收敛与处处不可微函数 MIT 18.100B · 2006 一致收敛、导数列、逼近、无处可微 2006 · 作业九"
 },
 {
  "id": "R0900",
  "url": "./real-nine-sol.html",
  "kind": "数学分析",
  "title": "一致收敛与多项式逼近的解法复核",
  "subtitle": "作业九解答 · 题单 2006 · 资源页 2010",
  "meta": "奇点、一致收敛、复合函数、递推逼近",
  "tags": "R0900 real-nine-sol 一致收敛与多项式逼近的解法复核 Sawyer Tabony · MIT 18.100B 奇点、一致收敛、复合函数、递推逼近 作业九解答 · 题单 2006 · 资源页 2010"
 },
 {
  "id": "R0947",
  "url": "./real-ten.html",
  "kind": "数学分析",
  "title": "紧致性与函数列的选择",
  "subtitle": "2006 · 作业十",
  "meta": "反常积分、等度连续、逐点拓扑、Helly 选择",
  "tags": "R0947 real-ten 紧致性与函数列的选择 MIT 18.100B · 2006 反常积分、等度连续、逐点拓扑、Helly 选择 2006 · 作业十"
 },
 {
  "id": "R0949",
  "url": "./real-ten-sol.html",
  "kind": "数学分析",
  "title": "函数列与紧致性的解法复核",
  "subtitle": "2010 秋 · 作业十解答",
  "meta": "紧集、可微函数列、逐点收敛",
  "tags": "R0949 real-ten-sol 函数列与紧致性的解法复核 MIT 18.100B · 2010 紧集、可微函数列、逐点收敛 2010 秋 · 作业十解答"
 },
 {
  "id": "R1060",
  "url": "./fourier-fifteen.html",
  "kind": "测度与积分",
  "title": "标准正交基与傅里叶级数",
  "subtitle": "2021 · 第十五讲",
  "meta": "标准正交基、帕塞瓦尔等式、傅里叶级数",
  "tags": "R1060 fourier-fifteen 标准正交基与傅里叶级数 MIT 18.102 · 2021 标准正交基、帕塞瓦尔等式、傅里叶级数 2021 · 第十五讲"
 },
 {
  "id": "R1080",
  "url": "./fejer-sixteen.html",
  "kind": "测度与积分",
  "title": "费耶尔平均与傅里叶收敛",
  "subtitle": "2021 · 第十六讲",
  "meta": "费耶尔核、平均与收敛",
  "tags": "R1080 fejer-sixteen 费耶尔平均与傅里叶收敛 MIT 18.102 · 2021 费耶尔核、平均与收敛 2021 · 第十六讲"
 },
 {
  "id": "R1073",
  "url": "./riesz-seventeen.html",
  "kind": "测度与积分",
  "title": "最小化、正交补与里斯表示",
  "subtitle": "2021 · 第十七讲",
  "meta": "最佳逼近、正交投影、里斯表示",
  "tags": "R1073 riesz-seventeen 最小化、正交补与里斯表示 MIT 18.102 · 2021 最佳逼近、正交投影、里斯表示 2021 · 第十七讲"
 },
 {
  "id": "R1055",
  "url": "./adjoint-eighteen.html",
  "kind": "测度与积分",
  "title": "希尔伯特空间上的伴随算子",
  "subtitle": "2021 · 第十八讲",
  "meta": "伴随、核、值域与投影",
  "tags": "R1055 adjoint-eighteen 希尔伯特空间上的伴随算子 MIT 18.102 · 2021 伴随、核、值域与投影 2021 · 第十八讲"
 },
 {
  "id": "R1039",
  "url": "./finite-nineteen.html",
  "kind": "测度与积分",
  "title": "紧子集与有限秩算子",
  "subtitle": "2021 · 第十九讲",
  "meta": "尾项、紧性与有限秩逼近",
  "tags": "R1039 finite-nineteen 紧子集与有限秩算子 MIT 18.102 · 2021 尾项、紧性与有限秩逼近 2021 · 第十九讲"
 },
 {
  "id": "R1065",
  "url": "./spectrum-twenty.html",
  "kind": "测度与积分",
  "title": "紧算子与有界算子的谱",
  "subtitle": "2021 · 第二十讲",
  "meta": "紧算子、可逆性与谱",
  "tags": "R1065 spectrum-twenty 紧算子与有界算子的谱 MIT 18.102 · 2021 紧算子、可逆性与谱 2021 · 第二十讲"
 },
 {
  "id": "R0021",
  "url": "./benchmark-bias.html",
  "kind": "投资组合",
  "title": "历史股票池与前视基准偏差",
  "subtitle": "2009 · 前视基准偏差",
  "meta": "基准成分、时间截点与绩效归因",
  "tags": "R0021 benchmark-bias 历史股票池与前视基准偏差 Gilles Daniel、Didier Sornette 与 Peter Woehrmann 基准成分、时间截点与绩效归因 2009 · 前视基准偏差"
 },
 {
  "id": "R1038",
  "url": "./selfadjoint-twentyone.html",
  "kind": "测度与积分",
  "title": "自伴算子的谱与特征空间",
  "subtitle": "2021 · 第二十一讲",
  "meta": "自伴、实谱、特征空间",
  "tags": "R1038 selfadjoint-twentyone 自伴算子的谱与特征空间 MIT 18.102 · 2021 自伴、实谱、特征空间 2021 · 第二十一讲"
 },
 {
  "id": "R1045",
  "url": "./spectral-twentytwo.html",
  "kind": "测度与积分",
  "title": "紧自伴算子的谱定理",
  "subtitle": "2021 · 第二十二讲",
  "meta": "谱定理、特征向量与正交分解",
  "tags": "R1045 spectral-twentytwo 紧自伴算子的谱定理 MIT 18.102 · 2021 谱定理、特征向量与正交分解 2021 · 第二十二讲"
 },
 {
  "id": "R1066",
  "url": "./dirichlet-twentythree.html",
  "kind": "测度与积分",
  "title": "区间上的狄利克雷问题",
  "subtitle": "2021 · 第二十三讲",
  "meta": "边界条件、格林函数与谱展开",
  "tags": "R1066 dirichlet-twentythree 区间上的狄利克雷问题 MIT 18.102 · 2021 边界条件、格林函数与谱展开 2021 · 第二十三讲"
 },
 {
  "id": "R0912",
  "url": "./real-weierstrass.html",
  "kind": "数学分析",
  "title": "魏尔斯特拉斯函数与不可微性",
  "subtitle": "2010 · 魏尔斯特拉斯函数",
  "meta": "一致收敛、尺度与差商",
  "tags": "R0912 real-weierstrass 魏尔斯特拉斯函数与不可微性 MIT 18.100B · 2010 一致收敛、尺度与差商 2010 · 魏尔斯特拉斯函数"
 },
 {
  "id": "R0926",
  "url": "./real-sequence-complete.html",
  "kind": "数学分析",
  "title": "序列空间的完备性",
  "subtitle": "2010 · 序列空间",
  "meta": "逐坐标极限、有限截断、尾和与上确界",
  "tags": "R0926 real-sequence-complete 序列空间的完备性 MIT 18.100B · 2010 逐坐标极限、有限截断、尾和与上确界 2010 · 序列空间"
 },
 {
  "id": "R0942",
  "url": "./real-quiz-one.html",
  "kind": "数学分析",
  "title": "紧性与度量空间的测验解答",
  "subtitle": "2010 · 练习测验一解答",
  "meta": "紧性、覆盖与反例",
  "tags": "R0942 real-quiz-one 紧性与度量空间的测验解答 MIT 18.100B · 2010 紧性、覆盖与反例 2010 · 练习测验一解答"
 },
 {
  "id": "R0910",
  "url": "./real-quiz-two.html",
  "kind": "数学分析",
  "title": "连通、序列与级数的测验解答",
  "subtitle": "2010 · 练习测验二解答",
  "meta": "分离集、上下极限与幂级数",
  "tags": "R0910 real-quiz-two 连通、序列与级数的测验解答 MIT 18.100B · 2010 分离集、上下极限与幂级数 2010 · 练习测验二解答"
 },
 {
  "id": "R0944",
  "url": "./real-quiz-three.html",
  "kind": "数学分析",
  "title": "连续函数与微分的测验解答",
  "subtitle": "2010 · 练习测验三解答",
  "meta": "连续函数、极限与微分",
  "tags": "R0944 real-quiz-three 连续函数与微分的测验解答 MIT 18.100B · 2010 连续函数、极限与微分 2010 · 练习测验三解答"
 },
 {
  "id": "R0935",
  "url": "./real-quiz-one-paper.html",
  "kind": "数学分析",
  "title": "练习测验一专题训练",
  "subtitle": "2010 · 练习测验一原卷",
  "meta": "紧性、可数与集合运算",
  "tags": "R0935 real-quiz-one-paper 练习测验一专题训练 MIT 18.100B · 2010 紧性、可数与集合运算 2010 · 练习测验一原卷"
 },
 {
  "id": "R0913",
  "url": "./real-quiz-two-paper.html",
  "kind": "数学分析",
  "title": "练习测验二专题训练",
  "subtitle": "2010 · 练习测验二原卷",
  "meta": "连通、收敛与级数",
  "tags": "R0913 real-quiz-two-paper 练习测验二专题训练 MIT 18.100B · 2010 连通、收敛与级数 2010 · 练习测验二原卷"
 },
 {
  "id": "R0901",
  "url": "./real-quiz-three-paper.html",
  "kind": "数学分析",
  "title": "连续性测验手写批注与原题",
  "subtitle": "2010 · 连续性测验手写卷",
  "meta": "最大函数、连续像与中值定理",
  "tags": "R0901 real-quiz-three-paper 连续性测验手写批注与原题 MIT 18.100B · 2010 最大函数、连续像与中值定理 2010 · 连续性测验手写卷"
 },
 {
  "id": "R1043",
  "url": "./banach-one.html",
  "kind": "测度与积分",
  "title": "赋范空间与巴拿赫空间",
  "subtitle": "2021 · 第一讲",
  "meta": "范数、完备性与基本例子",
  "tags": "R1043 banach-one 赋范空间与巴拿赫空间 MIT 18.102 · 2021 范数、完备性与基本例子 2021 · 第一讲"
 },
 {
  "id": "R1036",
  "url": "./bounded-two.html",
  "kind": "测度与积分",
  "title": "有界线性算子与对偶空间",
  "subtitle": "2021 · 第二讲",
  "meta": "有界性、算子范数与连续性",
  "tags": "R1036 bounded-two 有界线性算子与对偶空间 MIT 18.102 · 2021 有界性、算子范数与连续性 2021 · 第二讲"
 },
 {
  "id": "R0915",
  "url": "./real-construction.html",
  "kind": "数学分析",
  "title": "实数的构造",
  "subtitle": "2010 秋 · 实数的构造",
  "meta": "实数构造、运算与完备性",
  "tags": "R0915 real-construction 实数的构造 MIT 18.100B · 2010 实数构造、运算与完备性 2010 秋 · 实数的构造"
 },
 {
  "id": "R0326",
  "url": "./equal-risk.html",
  "kind": "投资组合",
  "title": "等风险贡献组合的性质",
  "subtitle": "2010 · 等风险贡献",
  "meta": "风险贡献、对数约束与分散化",
  "tags": "R0326 equal-risk 等风险贡献组合的性质 Sébastien Maillard、Thierry Roncalli 与 Jérôme Teïletche 风险贡献、对数约束与分散化 2010 · 等风险贡献"
 },
 {
  "id": "R0905",
  "url": "./real-five-sol.html",
  "kind": "数学分析",
  "title": "分析作业五的逐题解答",
  "subtitle": "2006 · 作业五解答",
  "meta": "分析作业五、解法与变式",
  "tags": "R0905 real-five-sol 分析作业五的逐题解答 MIT 18.100B · 2006 分析作业五、解法与变式 2006 · 作业五解答"
 },
 {
  "id": "R0925",
  "url": "./real-quiz-four-paper.html",
  "kind": "数学分析",
  "title": "练习测验四专题训练",
  "subtitle": "2010 · 练习测验四原卷",
  "meta": "分析测验四、解题与辨析",
  "tags": "R0925 real-quiz-four-paper 练习测验四专题训练 MIT 18.100B · 2010 分析测验四、解题与辨析 2010 · 练习测验四原卷"
 },
 {
  "id": "R0938",
  "url": "./real-quiz-four.html",
  "kind": "数学分析",
  "title": "练习测验四排版解答",
  "subtitle": "2010 秋 · 练习测验四排版解答",
  "meta": "分析测验四、逐步校注",
  "tags": "R0938 real-quiz-four 练习测验四排版解答 MIT 18.100B · 2010 分析测验四、逐步校注 2010 秋 · 练习测验四排版解答"
 },
 {
  "id": "R0904",
  "url": "./real-final-sol.html",
  "kind": "数学分析",
  "title": "期末练习排版解答",
  "subtitle": "2010 · 期末练习解答",
  "meta": "期末练习、逐问解答",
  "tags": "R0904 real-final-sol 期末练习排版解答 MIT 18.100B · 2010 期末练习、逐问解答 2010 · 期末练习解答"
 },
 {
  "id": "R0927",
  "url": "./real-final-paper.html",
  "kind": "数学分析",
  "title": "分析期末练习原卷精讲",
  "subtitle": "2010 · 期末练习原卷",
  "meta": "综合判断、独立训练与证明",
  "tags": "R0927 real-final-paper 分析期末练习原卷精讲 MIT 18.100B · 2010 综合判断、独立训练与证明 2010 · 期末练习原卷"
 },
 {
  "id": "R0907",
  "url": "./real-quiz-four-ink.html",
  "kind": "数学分析",
  "title": "练习测验四手写解答校读",
  "subtitle": "2010 · 练习测验四手写卷",
  "meta": "手写解答、思路与校注",
  "tags": "R0907 real-quiz-four-ink 练习测验四手写解答校读 MIT 18.100B · 2010 手写解答、思路与校注 2010 · 练习测验四手写卷"
 },
 {
  "id": "R0899",
  "url": "./real-quiz-one-ink.html",
  "kind": "数学分析",
  "title": "测验一手写解答校读",
  "subtitle": "2010 · 练习测验一手写解答",
  "meta": "测验一、手写推导与校注",
  "tags": "R0899 real-quiz-one-ink 测验一手写解答校读 MIT 18.100B · 2010 测验一、手写推导与校注 2010 · 练习测验一手写解答"
 },
 {
  "id": "R0939",
  "url": "./real-quiz-two-ink.html",
  "kind": "数学分析",
  "title": "测验二手写解答校读",
  "subtitle": "2010 · 测验二手写解答",
  "meta": "测验二、手写推导与反例",
  "tags": "R0939 real-quiz-two-ink 测验二手写解答校读 MIT 18.100B · 2010 测验二、手写推导与反例 2010 · 测验二手写解答"
 },
 {
  "id": "R0946",
  "url": "./real-quiz-three-blank.html",
  "kind": "数学分析",
  "title": "测验二同卷再练",
  "subtitle": "2010 秋 · 练习测验二同卷（归档名 prac3）",
  "meta": "测验二同卷、独立推导与勘误",
  "tags": "R0946 real-quiz-three-blank 测验二同卷再练 Katrin Wehrheim · MIT 18.100B · 2010 测验二同卷、独立推导与勘误 2010 秋 · 练习测验二同卷（归档名 prac3）"
 },
 {
  "id": "R0317",
  "url": "./portfolio-selection.html",
  "kind": "投资组合",
  "title": "投资组合选择",
  "subtitle": "1952 · 投资组合选择",
  "meta": "均值方差、有效前沿与资产配置",
  "tags": "R0317 portfolio-selection 投资组合选择 Harry Markowitz 均值方差、有效前沿与资产配置 1952 · 投资组合选择"
 },
 {
  "id": "R0651",
  "url": "./noise-dressing.html",
  "kind": "投资组合",
  "title": "金融相关矩阵中的噪声",
  "subtitle": "1999 · 金融相关矩阵中的噪声",
  "meta": "相关矩阵、特征值与噪声基准",
  "tags": "R0651 noise-dressing 金融相关矩阵中的噪声 Laurent Laloux、Pierre Cizeau、Jean-Philippe Bouchaud 与 Marc Potters 相关矩阵、特征值与噪声基准 1999 · 金融相关矩阵中的噪声"
 },
 {
  "id": "R0656",
  "url": "./cross-correlations.html",
  "kind": "投资组合",
  "title": "金融时间序列互相关的普适与非普适性质",
  "subtitle": "1999 · 金融时间序列互相关",
  "meta": "谱间距、模态结构与局部化",
  "tags": "R0656 cross-correlations 金融时间序列互相关的普适与非普适性质 Vasiliki Plerou、Parameswaran Gopikrishnan、Bernd Rosenow、Luís A. Nunes Amaral 与 H. Eugene Stanley 谱间距、模态结构与局部化 1999 · 金融时间序列互相关"
 },
 {
  "id": "R0294",
  "url": "./kelly-rate.html",
  "kind": "投资组合",
  "title": "信息率的新解释",
  "subtitle": "1956 · 信息率与长期对数增长",
  "meta": "信息、对数增长与下注比例",
  "tags": "R0294 kelly-rate 信息率的新解释 J. L. Kelly, Jr. 信息、对数增长与下注比例 1956 · 信息率与长期对数增长"
 },
 {
  "id": "R0059",
  "url": "./complete-markets.html",
  "kind": "投资组合",
  "title": "连续交易与完备市场",
  "subtitle": "1983 · 连续交易与完备市场",
  "meta": "随机积分、复制策略与完备性",
  "tags": "R0059 complete-markets 连续交易与完备市场 J. Michael Harrison 与 Stanley R. Pliska 随机积分、复制策略与完备性 1983 · 连续交易与完备市场"
 },
 {
  "id": "R0466",
  "url": "./cvxpy-model.html",
  "kind": "最优化",
  "title": "用 Python 描述凸优化问题",
  "subtitle": "2016 · CVXPY 建模语言",
  "meta": "凸优化建模与求解",
  "tags": "R0466 cvxpy-model 用 Python 描述凸优化问题 Steven Diamond 与 Stephen Boyd 凸优化建模与求解 2016 · CVXPY 建模语言"
 },
 {
  "id": "R0307",
  "url": "./optimizer-risk.html",
  "kind": "投资组合",
  "title": "优化组合的风险预测",
  "subtitle": "2012 · 优化组合的风险预测",
  "meta": "优化偏差、协方差估计与风险预测",
  "tags": "R0307 optimizer-risk 优化组合的风险预测 Jose Menchero、Jun Wang 与 D. J. Orr 优化偏差、协方差估计与风险预测 2012 · 优化组合的风险预测"
 },
 {
  "id": "R0821",
  "url": "./capm-short.html",
  "kind": "投资组合",
  "title": "资本资产定价与卖空限制",
  "subtitle": "1977 · 资本资产定价与卖空限制",
  "meta": "卖空限制与资产定价",
  "tags": "R0821 capm-short 资本资产定价与卖空限制 Stephen A. Ross 卖空限制与资产定价 1977 · 资本资产定价与卖空限制"
 },
 {
  "id": "R0675",
  "url": "./merton-allocation.html",
  "kind": "投资组合",
  "title": "默顿的跨期配置",
  "subtitle": "MF 825 · 已知参数下的跨期配置",
  "meta": "跨期配置与风险偏好",
  "tags": "R0675 merton-allocation 默顿的跨期配置 讲义未署名 · BU MF 825 课程资料 跨期配置与风险偏好 MF 825 · 已知参数下的跨期配置"
 },
 {
  "id": "R0850",
  "url": "./dynamic-correlation.html",
  "kind": "投资组合",
  "title": "动态条件相关模型",
  "subtitle": "2002 · 动态条件相关",
  "meta": "动态条件相关、波动预测与检验",
  "tags": "R0850 dynamic-correlation 动态条件相关模型 Robert Engle 动态条件相关、波动预测与检验 2002 · 动态条件相关"
 },
 {
  "id": "R0659",
  "url": "./black-merton.html",
  "kind": "投资组合",
  "title": "布莱克与默顿的组合理论",
  "subtitle": "2023 春 · 高级投资学 · 组合理论一",
  "meta": "多期配置与静态组合",
  "tags": "R0659 black-merton 布莱克与默顿的组合理论 Eric Jacquier · Boston University 多期配置与静态组合 2023 春 · 高级投资学 · 组合理论一"
 },
 {
  "id": "R0720",
  "url": "./two-pass.html",
  "kind": "投资组合",
  "title": "法马与麦克贝思两步回归",
  "subtitle": "MF 840 · 法马与麦克贝思两步回归",
  "meta": "截面定价、分组与误差变量",
  "tags": "R0720 two-pass 法马与麦克贝思两步回归 MF 840 课程笔记，原稿未署名 截面定价、分组与误差变量 MF 840 · 法马与麦克贝思两步回归"
 },
 {
  "id": "R0665",
  "url": "./fund-smoothing.html",
  "kind": "投资组合",
  "title": "对冲基金业绩与收益平滑",
  "subtitle": "2023 年春 · MF 825 · 对冲基金业绩评估札记",
  "meta": "报告偏差、流动性与平滑",
  "tags": "R0665 fund-smoothing 对冲基金业绩与收益平滑 Eric Jacquier · 波士顿大学 Questrom 商学院 报告偏差、流动性与平滑 2023 年春 · MF 825 · 对冲基金业绩评估札记"
 },
 {
  "id": "R0667",
  "url": "./bl-views.html",
  "kind": "投资组合",
  "title": "均衡收益与主动观点",
  "subtitle": "MF 825 · 组合理论一 · 2023 年春季",
  "meta": "反向优化、均衡收益与贝叶斯观点",
  "tags": "R0667 bl-views 均衡收益与主动观点 Eric Jacquier 反向优化、均衡收益与贝叶斯观点 MF 825 · 组合理论一 · 2023 年春季"
 },
 {
  "id": "R0654",
  "url": "./low-rank.html",
  "kind": "线性代数",
  "title": "矩阵的最佳低秩逼近",
  "subtitle": "1936 · 矩阵低秩逼近与因子解释",
  "meta": "奇异值、最小二乘与因子",
  "tags": "R0654 low-rank 矩阵的最佳低秩逼近 Carl Eckart · Gale Young 奇异值、最小二乘与因子 1936 · 矩阵低秩逼近与因子解释"
 },
 {
  "id": "R0217",
  "url": "./value-international.html",
  "kind": "资产定价",
  "title": "国际市场的账面市值比",
  "subtitle": "2014 · 实务应用 · 国际股票横截面",
  "meta": "价值因子与跨市场证据",
  "tags": "R0217 value-international 国际市场的账面市值比 Gauri Goyal · 据 Bali、Cakici 与 Fabozzi 的研究 价值因子与跨市场证据 2014 · 实务应用 · 国际股票横截面"
 },
 {
  "id": "R0843",
  "url": "./hac-covariance.html",
  "kind": "金融计量",
  "title": "异方差与自相关稳健协方差",
  "subtitle": "1987 · 异方差与自相关稳健协方差",
  "meta": "长期方差与稳健推断",
  "tags": "R0843 hac-covariance 异方差与自相关稳健协方差 Whitney K. Newey 与 Kenneth D. West 长期方差与稳健推断 1987 · 异方差与自相关稳健协方差"
 },
 {
  "id": "R0443",
  "url": "./sharpe-statistics.html",
  "kind": "投资组合",
  "title": "夏普比率的统计推断",
  "subtitle": "2002 · 夏普比率的统计推断",
  "meta": "夏普比率、时间聚合与标准误",
  "tags": "R0443 sharpe-statistics 夏普比率的统计推断 Andrew W. Lo 夏普比率、时间聚合与标准误 2002 · 夏普比率的统计推断"
 },
 {
  "id": "R0025",
  "url": "./delisting-bias.html",
  "kind": "资产定价",
  "title": "退市收益与数据库偏差",
  "subtitle": "1997 · 金融学杂志 · 第 52 卷第 1 期",
  "meta": "遗漏退市收益、样本与选择偏差",
  "tags": "R0025 delisting-bias 退市收益与数据库偏差 Tyler Shumway 遗漏退市收益、样本与选择偏差 1997 · 金融学杂志 · 第 52 卷第 1 期"
 },
 {
  "id": "R0869",
  "url": "./proxy-loss.html",
  "kind": "金融计量",
  "title": "有误差的波动率代理与预测比较",
  "subtitle": "2011 · 波动率预测比较",
  "meta": "波动率代理、稳健损失函数与预测比较",
  "tags": "R0869 proxy-loss 有误差的波动率代理与预测比较 Andrew J. Patton 波动率代理、稳健损失函数与预测比较 2011 · 波动率预测比较"
 },
 {
  "id": "R0322",
  "url": "./sharpe-testing.html",
  "kind": "投资组合",
  "title": "夏普比率的稳健比较",
  "subtitle": "2008 · 夏普比率的稳健比较",
  "meta": "配对收益、区块自助法与检验",
  "tags": "R0322 sharpe-testing 夏普比率的稳健比较 Olivier Ledoit 与 Michael Wolf 配对收益、区块自助法与检验 2008 · 夏普比率的稳健比较"
 },
 {
  "id": "R0311",
  "url": "./china-factor.html",
  "kind": "投资组合",
  "title": "中国股票本地行业因子模型",
  "subtitle": "2025 · 本地行业分类与因子风险",
  "meta": "行业暴露、因子收益与组合风险",
  "tags": "R0311 china-factor 中国股票本地行业因子模型 MSCI 行业暴露、因子收益与组合风险 2025 · 本地行业分类与因子风险"
 },
 {
  "id": "R0026",
  "url": "./numpy-strides.html",
  "kind": "计算机与数据工程",
  "title": "数组的存储与数值计算",
  "subtitle": "2011 · NumPy 数组与高效数值计算",
  "meta": "数组步长、视图与数值循环",
  "tags": "R0026 numpy-strides 数组的存储与数值计算 Stéfan van der Walt、S. Chris Colbert、Gaël Varoquaux 数组步长、视图与数值循环 2011 · NumPy 数组与高效数值计算"
 },
 {
  "id": "R0848",
  "url": "./unit-root.html",
  "kind": "金融计量",
  "title": "单位根下的自回归估计",
  "subtitle": "1979 · 单位根下的自回归估计",
  "meta": "单位根、非标准极限与检验",
  "tags": "R0848 unit-root 单位根下的自回归估计 David A. Dickey 与 Wayne A. Fuller 单位根、非标准极限与检验 1979 · 单位根下的自回归估计"
 },
 {
  "id": "R0019",
  "url": "./dremel-query.html",
  "kind": "计算机与数据工程",
  "title": "嵌套数据与列式查询",
  "subtitle": "2011 · Dremel 与嵌套数据",
  "meta": "Dremel、嵌套记录与并行聚合",
  "tags": "R0019 dremel-query 嵌套数据与列式查询 Sergey Melnik、Andrey Gubarev、Jing Jing Long、Geoffrey Romer、Shiva Shivakumar、Matt Tolton、Theo Vassilakis Dremel、嵌套记录与并行聚合 2011 · Dremel 与嵌套数据"
 },
 {
  "id": "R0856",
  "url": "./garch-original.html",
  "kind": "金融计量",
  "title": "广义自回归条件异方差",
  "subtitle": "1986 · 条件异方差与波动预测",
  "meta": "条件方差、持久性与估计",
  "tags": "R0856 garch-original 广义自回归条件异方差 Tim Bollerslev 条件方差、持久性与估计 1986 · 条件异方差与波动预测"
 },
 {
  "id": "R0488",
  "url": "./qiu-algebra.html",
  "kind": "高等代数",
  "title": "丘维声高等代数 · 上册前五章",
  "subtitle": "丘维声 · 第二版上册 · 教材",
  "meta": "上册前五章 · 1135 讲 · 第五章 274 讲",
  "tags": "R0488 qiu-algebra 高代 线性代数 方程组 消元法 数域 配料 排列 逆序数 行列式 性质 余子式 范德蒙德 克拉默 拉普拉斯 插值 向量空间 秩 极大线性无关组 基 维数 解空间 基础解系 特解 共线 共面 二次曲线 矩阵运算 分块 逆矩阵 正交矩阵 线性映射 区组设计 矩阵相抵 广义逆 矩阵相似 特征向量 特征值 对角化 谱半径 矩阵指数 上册引言至第五章，含线性方程组、行列式、向量空间、矩阵运算、相抵与相似全七节。含补充题五 24 题与特征值应用。"
 },
 {
  "id": "R0490",
  "url": "./qiu-guide.html",
  "kind": "高等代数",
  "title": "丘维声高等代数学习指导书 · 上册前五章",
  "subtitle": "丘维声 · 第二版上册 · 学习指导书",
  "meta": "上册前五章 · 1167 讲 · 第五章 295 讲",
  "tags": "R0490 qiu-guide 高代 线性代数 方程组 消元法 数域 配料 排列 逆序数 行列式 性质 余子式 范德蒙德 克拉默 拉普拉斯 插值 向量空间 秩 极大线性无关组 基 维数 解空间 基础解系 特解 共线 共面 二次曲线 矩阵运算 分块 逆矩阵 正交矩阵 线性映射 区组设计 矩阵相抵 广义逆 矩阵相似 特征向量 特征值 对角化 谱半径 矩阵指数 上册引言至第五章，含线性方程组、行列式、向量空间、矩阵运算、相抵与相似全七节。含补充题五 37 题。"
 },
 {
  "id": "R0533",
  "url": "./pku-fang.html",
  "kind": "数学分析",
  "title": "北大数学分析第一册 · 第一章 函数",
  "subtitle": "北京大学数学系 · 方企勤编",
  "meta": "第一册第一章 · 77 讲 · 100 道配题",
  "tags": "R0533 pku-fang 北京大学数学系 方企勤 北大数学分析 预备知识 第一章 函数 取整函数 绝对值 反函数定理 切比雪夫 反三角函数 狄利克雷 单调 值域 定义域 逐节精读函数概念、奇偶性与周期、复合与反函数、基本初等函数。含卷首预备知识、10 道教材例题、两道卷首思考题和六道自编综合题。联读吉米多维奇第一册第 17–30、151–236 题。"
 },
 {
  "id": "R0891",
  "url": "./ecnu-real.html",
  "kind": "数学分析",
  "title": "数学分析上册 · 正文与附录",
  "subtitle": "第五版上册 · 第一至十一章及附录",
  "meta": "第五版前言 · 第一至十一章 · 实数理论 · 积分表 100 条",
  "tags": "R0891 ecnu-real 数学分析上册 · 正文与附录 华东师范大学数学系 第五版上册 · 第一至十一章及附录 第五版前言 · 第一至十一章 · 实数理论 · 积分表 100 条 第一至十一章涵盖实数与函数、极限、连续性、微分、中值定理、完备性、不定积分、定积分及其应用、反常积分。第十一章从独立截断到无穷积分与瑕积分的柯西准则、比较、狄利克雷与阿贝尔判别法，配读吉米多维奇第 2334–2395 题。 增读第五版前言六项修订、附录Ⅰ实数理论八节及附录Ⅱ积分表十二类共 100 条，每条附推导、验算和变式。 华东师大 附言 前言 附录一 附录二 附录1 附录2 戴德金分划 实数理论 积分公式表"
 },
 {
  "id": "R0545",
  "url": "./demidovich-real.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 实数、极限、连续性与函数方程",
  "subtitle": "题解第一册 · 第一章 §1–3、§5–10",
  "meta": "题解第一册 · 第 1–236、381–820 题 · 676 题",
  "tags": "R0545 demidovich-real 吉米多维奇 · 实数、极限、连续性与函数方程 吉米多维奇 · 费定晖、周学圣编译 题解第一册 · 第 1–236、381–820 题 · 676 题 题解第一册 · 第一章 §1–3、§5–10 已读实数 1–40、数列 41–150、函数 151–236、函数极限与阶 381–661、连续性 662–758、反函数与参数方程 759–784、一致连续 785–808、函数方程 809–820。第 237–380 题的作图专题暂未收录。本次配读华东师大第七章，重点精修第 101–137 题等 60 题。"
 },
 {
  "id": "R0546",
  "url": "./demidovich-derivative.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 一元函数微分学",
  "subtitle": "题解第二册 · 第二章 §1–15",
  "meta": "题解第二册 · 第二章 §1–15 · 第 821–1627 题 · 807 题",
  "tags": "R0546 demidovich-derivative 吉米多维奇 · 一元函数微分学 吉米多维奇 · 费定晖、周学圣编译 题解第二册 · 第二章 §1–15 · 第 821–1627 题 · 807 题 题解第二册 · 第二章 §1–15 第二章第 821–1627 题。求导、微分和高阶导数，中值定理、单调性与凹凸性，不定式、泰勒公式、极值和作图，最优化、相切阶与曲率、方程近似解。对应华东师大第五、六章。"
 },
 {
  "id": "R0547",
  "url": "./demidovich-integral.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 积分及其应用",
  "subtitle": "题解第三册 · 第三、四章",
  "meta": "题解第三册 · 第三、四章 · 918 题",
  "tags": "R0547 demidovich-integral 吉米多维奇 · 积分及其应用 吉米多维奇 · 费定晖、周学圣编译 题解第三册 · 第三、四章 · 918 题 题解第三册 · 第三、四章 配读华东师大第八至十一章。第 1628–2180 题为不定积分，第 2181–2333 题为定积分基础，第 2334–2395 题为广义积分、绝对与条件收敛及柯西主值，第 2396–2545 题为定积分的应用与近似计算。"
 },
 {
  "id": "R0892",
  "url": "./ecnu-lower.html",
  "kind": "数学分析",
  "title": "数学分析下册 · 第十二至二十三章",
  "subtitle": "第五版下册 · 第十二至二十三章",
  "meta": "数项级数至向量函数微分学 · 十二章共 850 个习题及分问",
  "tags": "R0892 ecnu-lower 数学分析下册 · 第十二至二十三章 华东师范大学数学系 数项级数至向量函数微分学 · 十二章共 850 个习题及分问 第五版下册 · 第十二至二十三章 第十二章从部分和讲到重排与柯西积。第十三章比较逐点收敛和一致收敛，梳理换序条件。第十四章从收敛半径与端点出发，推导泰勒展开和欧拉公式。第十五章由正交性计算傅里叶系数，比较周期与半区间延拓，解释跳点、均方误差和能量等式。第十六章从平面点集出发，比较二重极限、累次极限和沿路径的极限，讨论连续与一致连续。第十七章从切平面与全微分出发，用链式法则、梯度、泰勒公式和二次型研究局部变化、极值与最小二乘。第十八章用隐函数定理和反函数定理研究局部解与坐标变换，从切线、切平面走到拉格朗日乘数法和条件极值。第十九章从变限积分求导出发，用一致收敛检验反常积分能否与极限、微分或积分交换，再推导伽马函数和贝塔函数的性质。第二十章通过弧长、位移、切向与方向比较两类曲线积分，推导质量、功和环流。第二十一章从二重积分的存在性到格林公式、空间换元、力学应用、多重积分与反常积分。第二十二章逐步推导两类曲面积分、高斯公式与斯托克斯公式，讨论场论初步、奇点和方向。第二十三章从欧氏空间与向量函数的微分到反函数定理和隐函数定理，逐步证明 19 条定理。联读吉米多维奇第 2546–2985、3018–3027、3136–4462 题。 华东师大 华师大 第12章 第十二章 数项级数 第13章 第十三章 函数列 函数项级数 一致收敛 一致连续 逐点收敛 内闭一致 尖峰 极限换序 逐项积分 逐项求导 习题13.1 习题13.2 第14章 第十四章 幂级数 收敛半径 收敛区间 端点 逐项运算 泰勒级数 麦克劳林 余项 二项式 欧拉公式 复数 复指数 近似计算 习题14.1 习题14.2 习题14.3 第15章 第十五章 傅里叶级数 傅立叶级数 Fourier 三角级数 三角函数系 正交系 正弦级数 余弦级数 半区间展开 周期延拓 跳跃间断点 按段光滑 吉布斯现象 黎曼勒贝格引理 狄利克雷核 帕塞瓦尔等式 贝塞尔不等式 费耶尔核 习题15.1 习题15.2 习题15.3 华东师大 第16章 第十六章 平面点集 聚点 闭域套 二重极限 累次极限 重极限 多元函数的极限与连续 二元函数 一致连续 等值线 直纹面 定义域 习题16.1 习题16.2 习题16.3 华东师大 第17章 第十七章 多元函数微分学 二元函数 偏导数 全微分 可微 切平面 法线 误差传播 链式法则 方向导数 梯度 齐次函数 混合偏导 二阶微分 中值定理 泰勒公式 极值 鞍点 正定 二次型 海森矩阵 最小二乘 习题17.1 习题17.2 习题17.3 习题17.4 华东师大 第18章 第十八章 隐函数定理 隐函数组 反函数定理 反映射 局部逆 隐式求导 雅可比行列式 雅可比矩阵 变量代换 球坐标 曲线交线 切平面 法平面 正交 法向量 条件极值 拉格朗日乘数 拉格朗日乘子 奇点 双纽线 叶形线 包络 习题18.1 习题18.2 习题18.3 习题18.4 第十八章总练习 华东师大 第19章 第十九章 含参量积分 含参积分 含参数积分 含参量正常积分 含参量反常积分 积分号下求导 莱布尼茨公式 积分换序 一致收敛 一致柯西准则 反常积分一致收敛 狄利克雷积分 欧拉积分 伽马函数 伽玛函数 Gamma函数 Γ函数 贝塔函数 Beta函数 B函数 习题19.1 习题19.2 习题19.3 第十九章总练习 华东师大 第20章 第二十章 曲线积分 弧长积分 第一型曲线积分 第二型曲线积分 做功 方向余弦 线密度 质心 转动惯量 环流 全微分 路径无关 习题20.1 习题20.2 第二十章总练习 华东师大 第21章 第二十一章 重积分 二重积分 三重积分 多重积分 广义积分 直角坐标 格林公式 路径无关 变量变换 极坐标 柱面坐标 球坐标 曲面面积 零面积 质心 惯量 引力 反常二重积分 雅可比 第二十一章总练习 习题21.1 习题21.2 习题21.3 习题21.4 习题21.5 习题21.6 习题21.7 习题21.8 华东师大 第22章 第二十二章 曲面积分 第一型 第二型 定向 通量 曲面面积 斯托克斯公式 高斯公式 奥斯特罗格拉茨基公式 场论初步 梯度 散度 旋度 有势场 管量场 调和场 第二十二章总练习 习题22.1 习题22.2 习题22.3 习题22.4 华东师大 第23章 第二十三章 向量函数微分学 欧氏空间 内积 范数 微分 余项 复合映射 链式法则 向量中值不等式 黑塞矩阵 逆映射 反函数定理 隐函数定理 拉格朗日乘数 压缩映射 不动点 习题23.1 习题23.2 习题23.3 第二十三章总练习"
 },
 {
  "id": "R0548",
  "url": "./demidovich-series.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 数项级数至傅里叶级数",
  "subtitle": "题解第四册 · 第五章前六节与第七节选题",
  "meta": "题解第四册 · 第 2546–2985、3018–3027 题 · 450 题",
  "tags": "R0548 demidovich-series 吉米多维奇 · 数项级数至傅里叶级数 吉米多维奇 · 费定晖、周学圣编译 题解第四册 · 第 2546–2985、3018–3027 题 · 450 题 题解第四册 · 第五章前六节与第七节选题 配读华东师大第十二至十五章。第 2546–2715 题研究数项级数与重排，第 2716–2811 题分析收敛域、一致误差与逐项运算，第 2812–2935 题讲解幂级数与近似计算。第 2936–2985 题练习傅里叶展开、积分和能量计算，第 3018–3027 题从三角级数求和还原函数与间断点。 华东师大 华师大 第12章 第十二章 数项级数 第13章 第十三章 函数列 函数项级数 一致收敛 一致连续 逐点收敛 内闭一致 尖峰 极限换序 逐项积分 逐项求导 习题13.1 习题13.2 第14章 第十四章 幂级数 收敛半径 收敛区间 端点 逐项运算 泰勒级数 麦克劳林 余项 二项式 欧拉公式 复数 复指数 近似计算 习题14.1 习题14.2 习题14.3 第15章 第十五章 傅里叶级数 傅立叶级数 Fourier 三角级数 三角函数系 正交系 正弦级数 余弦级数 半区间展开 周期延拓 跳跃间断点 按段光滑 吉布斯现象 黎曼勒贝格引理 狄利克雷核 帕塞瓦尔等式 贝塞尔不等式 费耶尔核 习题15.1 习题15.2 习题15.3"
 },
 {
  "id": "R0549",
  "url": "./demidovich-multi.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 多元函数微分学",
  "subtitle": "题解第五册 · 第六、七章",
  "meta": "题解第五册 · 第 3136–3900 题 · 765 题",
  "tags": "R0549 demidovich-multi 数学分析 吉米多维奇 · 多元函数微分学 题解第五册 · 第六、七章 题解第五册 · 第 3136–3900 题 · 765 题 配读华东师大第十六至十九章。第 3136–3210 题研究定义域、曲面、极限与连续。第 3211–3360 题练习偏导、全微分、复合求导和方向导数。第 3361–3580 题讨论隐函数、变量代换和几何应用。第 3581–3604 题训练泰勒展开，第 3605–3620 题辨认奇点。第 3621–3650 题讨论无条件极值，第 3651–3710 题研究条件极值与应用。第 3711–3740 题讨论带参数的常义积分，第 3741–3783 题检验广义积分的一致收敛性。第 3784–3840 题练习积分号下的微分与积分，第 3841–3880 题运用欧拉积分，第 3881–3900 题练习傅里叶积分公式。另选 61 题配读第二十三章，从向量与矩阵角度复核同一问题。 费定晖 周学圣 华东师大 第16章 第十六章 平面点集 聚点 闭域套 二重极限 累次极限 重极限 多元函数的极限与连续 二元函数 一致连续 等值线 直纹面 定义域 习题16.1 习题16.2 习题16.3 华东师大 第17章 第十七章 多元函数微分学 二元函数 偏导数 全微分 可微 切平面 法线 误差传播 链式法则 方向导数 梯度 齐次函数 混合偏导 二阶微分 中值定理 泰勒公式 极值 鞍点 正定 二次型 海森矩阵 最小二乘 拉普拉斯 调和函数 热传导 无条件极值 华东师大 第18章 第十八章 隐函数定理 隐函数组 反函数定理 反映射 局部逆 隐式求导 雅可比行列式 雅可比矩阵 变量代换 球坐标 曲线交线 切平面 法平面 正交 法向量 条件极值 拉格朗日乘数 拉格朗日乘子 奇点 双纽线 叶形线 包络 隐式微分 共焦曲面 渐屈线 交叉点 尖点 约束最优 特征值 华东师大 第19章 第十九章 含参量积分 含参积分 含参数积分 含参量正常积分 含参量反常积分 积分号下求导 莱布尼茨公式 积分换序 一致收敛 一致柯西准则 反常积分一致收敛 狄利克雷积分 欧拉积分 伽马函数 伽玛函数 Gamma函数 Γ函数 贝塔函数 Beta函数 B函数 第七章 带参数的积分 带参数的常义积分 带参数的广义积分 广义积分号下的微分法和积分法 傅里叶积分公式 华东师大 第23章 第二十三章 向量函数微分学 欧氏空间 内积 范数 微分 余项 复合映射 链式法则 向量中值不等式 黑塞矩阵 逆映射 反函数定理 隐函数定理 拉格朗日乘数 压缩映射 不动点 习题23.1 习题23.2 习题23.3 第二十三章总练习"
 },
 {
  "id": "R0550",
  "url": "./demidovich-line.html",
  "kind": "数学分析",
  "title": "吉米多维奇 · 重积分、曲线与曲面积分",
  "subtitle": "题解第六册 · 第八章 §1–17",
  "meta": "题解第六册 · 第 3901–4462 题 · 562 题",
  "tags": "R0550 demidovich-line 数学分析 吉米多维奇 · 重积分、曲线与曲面积分 题解第六册 · 第八章 §1–17 题解第六册 · 第 3901–4462 题 · 562 题 配读华东师大第二十至二十二章。第 3901–4220 题练习重积分，第 4221–4340 题为曲线积分、格林公式及应用，第 4341–4462 题为曲面积分、斯托克斯公式、高斯公式与场论。 费定晖 周学圣 格林公式 二重积分 物理应用 华东师大 第20章 第二十章 曲线积分 弧长积分 第一型曲线积分 第二型曲线积分 做功 方向余弦 线密度 质心 转动惯量 环流 全微分 路径无关 习题20.1 习题20.2 第二十章总练习 华东师大 第21章 第二十一章 重积分 二重积分 三重积分 多重积分 广义积分 直角坐标 格林公式 路径无关 变量变换 极坐标 柱面坐标 球坐标 曲面面积 零面积 质心 惯量 引力 反常二重积分 雅可比 第二十一章总练习 习题21.1 习题21.2 习题21.3 习题21.4 习题21.5 习题21.6 习题21.7 习题21.8 华东师大 第22章 第二十二章 曲面积分 第一型 第二型 定向 通量 曲面面积 斯托克斯公式 高斯公式 奥斯特罗格拉茨基公式 场论初步 梯度 散度 旋度 有势场 管量场 调和场 第二十二章总练习 习题22.1 习题22.2 习题22.3 习题22.4"
 }
];
function volumeLink(b,compact=false){
 return `<a href="${b.url}?from=app" class="sets-volume${compact?' is-compact':''}">
 <svg viewBox="0 0 62 42" aria-hidden="true" fill="none" stroke="currentColor"><path d="${b.id==='R0590'?'M3 25H59M28 2V40M5 8Q28 62 56 5':'M6 21L20 6L42 6L56 21L42 36L20 36ZM20 6L42 36M42 6L20 36M6 21H56'}"/></svg>
 <span>${compact?'':'<small>'+b.kind+'　/　'+b.subtitle+'</small>'}<strong>${b.title}精读</strong><span>${b.meta}</span></span><b>打开读本</b></a>`
}
function seriesJump(value){
 const v=value.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 {
   const q=v.replace(/[《》·:：§]/g,'').replace(/^(矩阵的相抵与相似|相抵与相似|矩阵相抵|矩阵相似|广义逆|特征值|特征向量|特征多项式|可对角化|实对称矩阵|矩阵指数|谱半径|圆盘定理)/,'高代$1').replace(/^(矩阵的运算|矩阵运算|矩阵乘法|分块矩阵|可逆矩阵|正交矩阵|线性映射|区组设计|克罗内克积)/,'高代$1').replace(/^(n维向量空间|向量空间|矩阵的秩|五点定二次曲线|基础解系|极大线性无关组)/,'高代$1').replace(/^行列式/,'高代第二章行列式').replace(/\(?第[二2]版\)?/g,'');
   const title=q.match(/^((?:丘维声(?:编著|编|著)?)?(?:高等代数|高代)(?:上册)?(?:学习指导书|指导书|教材|课本)?|(?:丘维声)?(?:学习指导书|指导书)|丘维声|qiu-algebra|qiu-guide|r0488|r0490)(.*)$/);
   if(title){
     const guide=/(?:指导书|qiu-guide|r0490)$/.test(title[1]);
     const name=title[2].replace(/^上册/,'');
     const simIdx=guide?{"5.1":"5K1","等价关系与集合的划分":"5K1","第五章第1节":"5K1","第五章第一节":"5K1","第5章第1节":"5K1","第5章第一节":"5K1","矩阵的相抵与相似第1节":"5K1","矩阵的相抵与相似第一节":"5K1","矩阵相似第1节":"5K1","矩阵相似第一节":"5K1","5.1例1(1)":"5E1","例5.1.1(1)":"5E1","5.1例题1(1)":"5E1","例题5.1.1(1)":"5E1","5.1典型例1(1)":"5E1","典型例5.1.1(1)":"5E1","5.1例1.1":"5E1","例5.1.1.1":"5E1","5.1例题1.1":"5E1","例题5.1.1.1":"5E1","5.1典型例1.1":"5E1","典型例5.1.1.1":"5E1","5.1例1":"5E1","例5.1.1":"5E1","5.1例题1":"5E1","例题5.1.1":"5E1","5.1典型例1":"5E1","典型例5.1.1":"5E1","5.1例1(2)":"5E2","例5.1.1(2)":"5E2","5.1例题1(2)":"5E2","例题5.1.1(2)":"5E2","5.1典型例1(2)":"5E2","典型例5.1.1(2)":"5E2","5.1例1.2":"5E2","例5.1.1.2":"5E2","5.1例题1.2":"5E2","例题5.1.1.2":"5E2","5.1典型例1.2":"5E2","典型例5.1.1.2":"5E2","5.1例2(1)":"5E3","例5.1.2(1)":"5E3","5.1例题2(1)":"5E3","例题5.1.2(1)":"5E3","5.1典型例2(1)":"5E3","典型例5.1.2(1)":"5E3","5.1例2.1":"5E3","例5.1.2.1":"5E3","5.1例题2.1":"5E3","例题5.1.2.1":"5E3","5.1典型例2.1":"5E3","典型例5.1.2.1":"5E3","5.1例2":"5E3","例5.1.2":"5E3","5.1例题2":"5E3","例题5.1.2":"5E3","5.1典型例2":"5E3","典型例5.1.2":"5E3","5.1例2(2)":"5E4","例5.1.2(2)":"5E4","5.1例题2(2)":"5E4","例题5.1.2(2)":"5E4","5.1典型例2(2)":"5E4","典型例5.1.2(2)":"5E4","5.1例2.2":"5E4","例5.1.2.2":"5E4","5.1例题2.2":"5E4","例题5.1.2.2":"5E4","5.1典型例2.2":"5E4","典型例5.1.2.2":"5E4","5.1例2(3)":"5E5","例5.1.2(3)":"5E5","5.1例题2(3)":"5E5","例题5.1.2(3)":"5E5","5.1典型例2(3)":"5E5","典型例5.1.2(3)":"5E5","5.1例2.3":"5E5","例5.1.2.3":"5E5","5.1例题2.3":"5E5","例题5.1.2.3":"5E5","5.1典型例2.3":"5E5","典型例5.1.2.3":"5E5","5.1例3(1)":"5E6","例5.1.3(1)":"5E6","5.1例题3(1)":"5E6","例题5.1.3(1)":"5E6","5.1典型例3(1)":"5E6","典型例5.1.3(1)":"5E6","5.1例3.1":"5E6","例5.1.3.1":"5E6","5.1例题3.1":"5E6","例题5.1.3.1":"5E6","5.1典型例3.1":"5E6","典型例5.1.3.1":"5E6","5.1例3":"5E6","例5.1.3":"5E6","5.1例题3":"5E6","例题5.1.3":"5E6","5.1典型例3":"5E6","典型例5.1.3":"5E6","5.1例3(2)":"5E7","例5.1.3(2)":"5E7","5.1例题3(2)":"5E7","例题5.1.3(2)":"5E7","5.1典型例3(2)":"5E7","典型例5.1.3(2)":"5E7","5.1例3.2":"5E7","例5.1.3.2":"5E7","5.1例题3.2":"5E7","例题5.1.3.2":"5E7","5.1典型例3.2":"5E7","典型例5.1.3.2":"5E7","5.1例3(3)":"5E8","例5.1.3(3)":"5E8","5.1例题3(3)":"5E8","例题5.1.3(3)":"5E8","5.1典型例3(3)":"5E8","典型例5.1.3(3)":"5E8","5.1例3.3":"5E8","例5.1.3.3":"5E8","5.1例题3.3":"5E8","例题5.1.3.3":"5E8","5.1典型例3.3":"5E8","典型例5.1.3.3":"5E8","5.1例4(1)":"5E9","例5.1.4(1)":"5E9","5.1例题4(1)":"5E9","例题5.1.4(1)":"5E9","5.1典型例4(1)":"5E9","典型例5.1.4(1)":"5E9","5.1例4.1":"5E9","例5.1.4.1":"5E9","5.1例题4.1":"5E9","例题5.1.4.1":"5E9","5.1典型例4.1":"5E9","典型例5.1.4.1":"5E9","5.1例4":"5E9","例5.1.4":"5E9","5.1例题4":"5E9","例题5.1.4":"5E9","5.1典型例4":"5E9","典型例5.1.4":"5E9","5.1例4(2)":"5E10","例5.1.4(2)":"5E10","5.1例题4(2)":"5E10","例题5.1.4(2)":"5E10","5.1典型例4(2)":"5E10","典型例5.1.4(2)":"5E10","5.1例4.2":"5E10","例5.1.4.2":"5E10","5.1例题4.2":"5E10","例题5.1.4.2":"5E10","5.1典型例4.2":"5E10","典型例5.1.4.2":"5E10","5.1例4(3)":"5E11","例5.1.4(3)":"5E11","5.1例题4(3)":"5E11","例题5.1.4(3)":"5E11","5.1典型例4(3)":"5E11","典型例5.1.4(3)":"5E11","5.1例4.3":"5E11","例5.1.4.3":"5E11","5.1例题4.3":"5E11","例题5.1.4.3":"5E11","5.1典型例4.3":"5E11","典型例5.1.4.3":"5E11","5.1.1(1)":"5Q1","5.1第1题(1)":"5Q1","5.1第1(1)":"5Q1","习题5.1.1(1)":"5Q1","习题5.1第1题(1)":"5Q1","习题5.1第1(1)":"5Q1","5.1习题1(1)":"5Q1","5.1习题第1题(1)":"5Q1","习题5.1":"5Q1","5.1.1.1":"5Q1","5.1第1题.1":"5Q1","5.1第1.1":"5Q1","习题5.1.1.1":"5Q1","习题5.1第1题.1":"5Q1","习题5.1第1.1":"5Q1","5.1习题1.1":"5Q1","5.1习题第1题.1":"5Q1","5.1.1":"5Q1","5.1第1题":"5Q1","5.1第1":"5Q1","习题5.1.1":"5Q1","习题5.1第1题":"5Q1","习题5.1第1":"5Q1","5.1习题1":"5Q1","5.1习题第1题":"5Q1","5.1.1(2)":"5Q2","5.1第1题(2)":"5Q2","5.1第1(2)":"5Q2","习题5.1.1(2)":"5Q2","习题5.1第1题(2)":"5Q2","习题5.1第1(2)":"5Q2","5.1习题1(2)":"5Q2","5.1习题第1题(2)":"5Q2","5.1.1.2":"5Q2","5.1第1题.2":"5Q2","5.1第1.2":"5Q2","习题5.1.1.2":"5Q2","习题5.1第1题.2":"5Q2","习题5.1第1.2":"5Q2","5.1习题1.2":"5Q2","5.1习题第1题.2":"5Q2","5.1.2(1)":"5Q3","5.1第2题(1)":"5Q3","5.1第2(1)":"5Q3","习题5.1.2(1)":"5Q3","习题5.1第2题(1)":"5Q3","习题5.1第2(1)":"5Q3","5.1习题2(1)":"5Q3","5.1习题第2题(1)":"5Q3","5.1.2.1":"5Q3","5.1第2题.1":"5Q3","5.1第2.1":"5Q3","习题5.1.2.1":"5Q3","习题5.1第2题.1":"5Q3","习题5.1第2.1":"5Q3","5.1习题2.1":"5Q3","5.1习题第2题.1":"5Q3","5.1.2":"5Q3","5.1第2题":"5Q3","5.1第2":"5Q3","习题5.1.2":"5Q3","习题5.1第2题":"5Q3","习题5.1第2":"5Q3","5.1习题2":"5Q3","5.1习题第2题":"5Q3","5.1.2(2)":"5Q4","5.1第2题(2)":"5Q4","5.1第2(2)":"5Q4","习题5.1.2(2)":"5Q4","习题5.1第2题(2)":"5Q4","习题5.1第2(2)":"5Q4","5.1习题2(2)":"5Q4","5.1习题第2题(2)":"5Q4","5.1.2.2":"5Q4","5.1第2题.2":"5Q4","5.1第2.2":"5Q4","习题5.1.2.2":"5Q4","习题5.1第2题.2":"5Q4","习题5.1第2.2":"5Q4","5.1习题2.2":"5Q4","5.1习题第2题.2":"5Q4","5.1.2(3)":"5Q5","5.1第2题(3)":"5Q5","5.1第2(3)":"5Q5","习题5.1.2(3)":"5Q5","习题5.1第2题(3)":"5Q5","习题5.1第2(3)":"5Q5","5.1习题2(3)":"5Q5","5.1习题第2题(3)":"5Q5","5.1.2.3":"5Q5","5.1第2题.3":"5Q5","5.1第2.3":"5Q5","习题5.1.2.3":"5Q5","习题5.1第2题.3":"5Q5","习题5.1第2.3":"5Q5","5.1习题2.3":"5Q5","5.1习题第2题.3":"5Q5","5.1.3":"5Q6","5.1第3题":"5Q6","5.1第3":"5Q6","习题5.1.3":"5Q6","习题5.1第3题":"5Q6","习题5.1第3":"5Q6","5.1习题3":"5Q6","5.1习题第3题":"5Q6","5.1.4":"5Q7","5.1第4题":"5Q7","5.1第4":"5Q7","习题5.1.4":"5Q7","习题5.1第4题":"5Q7","习题5.1第4":"5Q7","5.1习题4":"5Q7","5.1习题第4题":"5Q7","5.1.5":"5Q8","5.1第5题":"5Q8","5.1第5":"5Q8","习题5.1.5":"5Q8","习题5.1第5题":"5Q8","习题5.1第5":"5Q8","5.1习题5":"5Q8","5.1习题第5题":"5Q8","5.2":"5K8","矩阵的相抵":"5K8","第五章第2节":"5K8","第五章第二节":"5K8","第5章第2节":"5K8","第5章第二节":"5K8","矩阵的相抵与相似第2节":"5K8","矩阵的相抵与相似第二节":"5K8","矩阵相似第2节":"5K8","矩阵相似第二节":"5K8","5.2例1":"5E12","例5.2.1":"5E12","5.2例题1":"5E12","例题5.2.1":"5E12","5.2典型例1":"5E12","典型例5.2.1":"5E12","5.2例2":"5E13","例5.2.2":"5E13","5.2例题2":"5E13","例题5.2.2":"5E13","5.2典型例2":"5E13","典型例5.2.2":"5E13","5.2例3":"5E14","例5.2.3":"5E14","5.2例题3":"5E14","例题5.2.3":"5E14","5.2典型例3":"5E14","典型例5.2.3":"5E14","5.2例4":"5E15","例5.2.4":"5E15","5.2例题4":"5E15","例题5.2.4":"5E15","5.2典型例4":"5E15","典型例5.2.4":"5E15","5.2例5":"5E16","例5.2.5":"5E16","5.2例题5":"5E16","例题5.2.5":"5E16","5.2典型例5":"5E16","典型例5.2.5":"5E16","5.2例6(1)":"5E17","例5.2.6(1)":"5E17","5.2例题6(1)":"5E17","例题5.2.6(1)":"5E17","5.2典型例6(1)":"5E17","典型例5.2.6(1)":"5E17","5.2例6.1":"5E17","例5.2.6.1":"5E17","5.2例题6.1":"5E17","例题5.2.6.1":"5E17","5.2典型例6.1":"5E17","典型例5.2.6.1":"5E17","5.2例6":"5E17","例5.2.6":"5E17","5.2例题6":"5E17","例题5.2.6":"5E17","5.2典型例6":"5E17","典型例5.2.6":"5E17","5.2例6(2)":"5E18","例5.2.6(2)":"5E18","5.2例题6(2)":"5E18","例题5.2.6(2)":"5E18","5.2典型例6(2)":"5E18","典型例5.2.6(2)":"5E18","5.2例6.2":"5E18","例5.2.6.2":"5E18","5.2例题6.2":"5E18","例题5.2.6.2":"5E18","5.2典型例6.2":"5E18","典型例5.2.6.2":"5E18","5.2例7":"5E19","例5.2.7":"5E19","5.2例题7":"5E19","例题5.2.7":"5E19","5.2典型例7":"5E19","典型例5.2.7":"5E19","5.2例8":"5E20","例5.2.8":"5E20","5.2例题8":"5E20","例题5.2.8":"5E20","5.2典型例8":"5E20","典型例5.2.8":"5E20","5.2例9":"5E21","例5.2.9":"5E21","5.2例题9":"5E21","例题5.2.9":"5E21","5.2典型例9":"5E21","典型例5.2.9":"5E21","5.2.1(1)":"5Q9","5.2第1题(1)":"5Q9","5.2第1(1)":"5Q9","习题5.2.1(1)":"5Q9","习题5.2第1题(1)":"5Q9","习题5.2第1(1)":"5Q9","5.2习题1(1)":"5Q9","5.2习题第1题(1)":"5Q9","习题5.2":"5Q9","5.2.1.1":"5Q9","5.2第1题.1":"5Q9","5.2第1.1":"5Q9","习题5.2.1.1":"5Q9","习题5.2第1题.1":"5Q9","习题5.2第1.1":"5Q9","5.2习题1.1":"5Q9","5.2习题第1题.1":"5Q9","5.2.1":"5Q9","5.2第1题":"5Q9","5.2第1":"5Q9","习题5.2.1":"5Q9","习题5.2第1题":"5Q9","习题5.2第1":"5Q9","5.2习题1":"5Q9","5.2习题第1题":"5Q9","5.2.1(2)":"5Q10","5.2第1题(2)":"5Q10","5.2第1(2)":"5Q10","习题5.2.1(2)":"5Q10","习题5.2第1题(2)":"5Q10","习题5.2第1(2)":"5Q10","5.2习题1(2)":"5Q10","5.2习题第1题(2)":"5Q10","5.2.1.2":"5Q10","5.2第1题.2":"5Q10","5.2第1.2":"5Q10","习题5.2.1.2":"5Q10","习题5.2第1题.2":"5Q10","习题5.2第1.2":"5Q10","5.2习题1.2":"5Q10","5.2习题第1题.2":"5Q10","5.2.1(3)":"5Q11","5.2第1题(3)":"5Q11","5.2第1(3)":"5Q11","习题5.2.1(3)":"5Q11","习题5.2第1题(3)":"5Q11","习题5.2第1(3)":"5Q11","5.2习题1(3)":"5Q11","5.2习题第1题(3)":"5Q11","5.2.1.3":"5Q11","5.2第1题.3":"5Q11","5.2第1.3":"5Q11","习题5.2.1.3":"5Q11","习题5.2第1题.3":"5Q11","习题5.2第1.3":"5Q11","5.2习题1.3":"5Q11","5.2习题第1题.3":"5Q11","5.2.2":"5Q12","5.2第2题":"5Q12","5.2第2":"5Q12","习题5.2.2":"5Q12","习题5.2第2题":"5Q12","习题5.2第2":"5Q12","5.2习题2":"5Q12","5.2习题第2题":"5Q12","5.2.3":"5Q13","5.2第3题":"5Q13","5.2第3":"5Q13","习题5.2.3":"5Q13","习题5.2第3题":"5Q13","习题5.2第3":"5Q13","5.2习题3":"5Q13","5.2习题第3题":"5Q13","5.2.4(1)":"5Q14","5.2第4题(1)":"5Q14","5.2第4(1)":"5Q14","习题5.2.4(1)":"5Q14","习题5.2第4题(1)":"5Q14","习题5.2第4(1)":"5Q14","5.2习题4(1)":"5Q14","5.2习题第4题(1)":"5Q14","5.2.4.1":"5Q14","5.2第4题.1":"5Q14","5.2第4.1":"5Q14","习题5.2.4.1":"5Q14","习题5.2第4题.1":"5Q14","习题5.2第4.1":"5Q14","5.2习题4.1":"5Q14","5.2习题第4题.1":"5Q14","5.2.4":"5Q14","5.2第4题":"5Q14","5.2第4":"5Q14","习题5.2.4":"5Q14","习题5.2第4题":"5Q14","习题5.2第4":"5Q14","5.2习题4":"5Q14","5.2习题第4题":"5Q14","5.2.4(2)":"5Q15","5.2第4题(2)":"5Q15","5.2第4(2)":"5Q15","习题5.2.4(2)":"5Q15","习题5.2第4题(2)":"5Q15","习题5.2第4(2)":"5Q15","5.2习题4(2)":"5Q15","5.2习题第4题(2)":"5Q15","5.2.4.2":"5Q15","5.2第4题.2":"5Q15","5.2第4.2":"5Q15","习题5.2.4.2":"5Q15","习题5.2第4题.2":"5Q15","习题5.2第4.2":"5Q15","5.2习题4.2":"5Q15","5.2习题第4题.2":"5Q15","5.2.5":"5Q16","5.2第5题":"5Q16","5.2第5":"5Q16","习题5.2.5":"5Q16","习题5.2第5题":"5Q16","习题5.2第5":"5Q16","5.2习题5":"5Q16","5.2习题第5题":"5Q16","5.2.6":"5Q17","5.2第6题":"5Q17","5.2第6":"5Q17","习题5.2.6":"5Q17","习题5.2第6题":"5Q17","习题5.2第6":"5Q17","5.2习题6":"5Q17","5.2习题第6题":"5Q17","5.2.7":"5Q18","5.2第7题":"5Q18","5.2第7":"5Q18","习题5.2.7":"5Q18","习题5.2第7题":"5Q18","习题5.2第7":"5Q18","5.2习题7":"5Q18","5.2习题第7题":"5Q18","5.2.8":"5Q19","5.2第8题":"5Q19","5.2第8":"5Q19","习题5.2.8":"5Q19","习题5.2第8题":"5Q19","习题5.2第8":"5Q19","5.2习题8":"5Q19","5.2习题第8题":"5Q19","5.3":"5K13","广义逆矩阵":"5K13","第五章第3节":"5K13","第五章第三节":"5K13","第5章第3节":"5K13","第5章第三节":"5K13","矩阵的相抵与相似第3节":"5K13","矩阵的相抵与相似第三节":"5K13","矩阵相似第3节":"5K13","矩阵相似第三节":"5K13","5.3例1":"5E22","例5.3.1":"5E22","5.3例题1":"5E22","例题5.3.1":"5E22","5.3典型例1":"5E22","典型例5.3.1":"5E22","5.3例2":"5E23","例5.3.2":"5E23","5.3例题2":"5E23","例题5.3.2":"5E23","5.3典型例2":"5E23","典型例5.3.2":"5E23","5.3例3":"5E24","例5.3.3":"5E24","5.3例题3":"5E24","例题5.3.3":"5E24","5.3典型例3":"5E24","典型例5.3.3":"5E24","5.3例4":"5E25","例5.3.4":"5E25","5.3例题4":"5E25","例题5.3.4":"5E25","5.3典型例4":"5E25","典型例5.3.4":"5E25","5.3例5":"5E26","例5.3.5":"5E26","5.3例题5":"5E26","例题5.3.5":"5E26","5.3典型例5":"5E26","典型例5.3.5":"5E26","5.3例6":"5E27","例5.3.6":"5E27","5.3例题6":"5E27","例题5.3.6":"5E27","5.3典型例6":"5E27","典型例5.3.6":"5E27","5.3例7":"5E28","例5.3.7":"5E28","5.3例题7":"5E28","例题5.3.7":"5E28","5.3典型例7":"5E28","典型例5.3.7":"5E28","5.3例8":"5E29","例5.3.8":"5E29","5.3例题8":"5E29","例题5.3.8":"5E29","5.3典型例8":"5E29","典型例5.3.8":"5E29","5.3例9":"5E30","例5.3.9":"5E30","5.3例题9":"5E30","例题5.3.9":"5E30","5.3典型例9":"5E30","典型例5.3.9":"5E30","5.3.1":"5Q20","5.3第1题":"5Q20","5.3第1":"5Q20","习题5.3.1":"5Q20","习题5.3第1题":"5Q20","习题5.3第1":"5Q20","5.3习题1":"5Q20","5.3习题第1题":"5Q20","习题5.3":"5Q20","5.3.2":"5Q21","5.3第2题":"5Q21","5.3第2":"5Q21","习题5.3.2":"5Q21","习题5.3第2题":"5Q21","习题5.3第2":"5Q21","5.3习题2":"5Q21","5.3习题第2题":"5Q21","5.3.3(1)":"5Q22","5.3第3题(1)":"5Q22","5.3第3(1)":"5Q22","习题5.3.3(1)":"5Q22","习题5.3第3题(1)":"5Q22","习题5.3第3(1)":"5Q22","5.3习题3(1)":"5Q22","5.3习题第3题(1)":"5Q22","5.3.3.1":"5Q22","5.3第3题.1":"5Q22","5.3第3.1":"5Q22","习题5.3.3.1":"5Q22","习题5.3第3题.1":"5Q22","习题5.3第3.1":"5Q22","5.3习题3.1":"5Q22","5.3习题第3题.1":"5Q22","5.3.3":"5Q22","5.3第3题":"5Q22","5.3第3":"5Q22","习题5.3.3":"5Q22","习题5.3第3题":"5Q22","习题5.3第3":"5Q22","5.3习题3":"5Q22","5.3习题第3题":"5Q22","5.3.3(2)":"5Q23","5.3第3题(2)":"5Q23","5.3第3(2)":"5Q23","习题5.3.3(2)":"5Q23","习题5.3第3题(2)":"5Q23","习题5.3第3(2)":"5Q23","5.3习题3(2)":"5Q23","5.3习题第3题(2)":"5Q23","5.3.3.2":"5Q23","5.3第3题.2":"5Q23","5.3第3.2":"5Q23","习题5.3.3.2":"5Q23","习题5.3第3题.2":"5Q23","习题5.3第3.2":"5Q23","5.3习题3.2":"5Q23","5.3习题第3题.2":"5Q23","5.3.3(3)":"5Q24","5.3第3题(3)":"5Q24","5.3第3(3)":"5Q24","习题5.3.3(3)":"5Q24","习题5.3第3题(3)":"5Q24","习题5.3第3(3)":"5Q24","5.3习题3(3)":"5Q24","5.3习题第3题(3)":"5Q24","5.3.3.3":"5Q24","5.3第3题.3":"5Q24","5.3第3.3":"5Q24","习题5.3.3.3":"5Q24","习题5.3第3题.3":"5Q24","习题5.3第3.3":"5Q24","5.3习题3.3":"5Q24","5.3习题第3题.3":"5Q24","5.3.4":"5Q25","5.3第4题":"5Q25","5.3第4":"5Q25","习题5.3.4":"5Q25","习题5.3第4题":"5Q25","习题5.3第4":"5Q25","5.3习题4":"5Q25","5.3习题第4题":"5Q25","5.3.5":"5Q26","5.3第5题":"5Q26","5.3第5":"5Q26","习题5.3.5":"5Q26","习题5.3第5题":"5Q26","习题5.3第5":"5Q26","5.3习题5":"5Q26","5.3习题第5题":"5Q26","5.3.6":"5Q27","5.3第6题":"5Q27","5.3第6":"5Q27","习题5.3.6":"5Q27","习题5.3第6题":"5Q27","习题5.3第6":"5Q27","5.3习题6":"5Q27","5.3习题第6题":"5Q27","5.3.7(1)":"5Q28","5.3第7题(1)":"5Q28","5.3第7(1)":"5Q28","习题5.3.7(1)":"5Q28","习题5.3第7题(1)":"5Q28","习题5.3第7(1)":"5Q28","5.3习题7(1)":"5Q28","5.3习题第7题(1)":"5Q28","5.3.7.1":"5Q28","5.3第7题.1":"5Q28","5.3第7.1":"5Q28","习题5.3.7.1":"5Q28","习题5.3第7题.1":"5Q28","习题5.3第7.1":"5Q28","5.3习题7.1":"5Q28","5.3习题第7题.1":"5Q28","5.3.7":"5Q28","5.3第7题":"5Q28","5.3第7":"5Q28","习题5.3.7":"5Q28","习题5.3第7题":"5Q28","习题5.3第7":"5Q28","5.3习题7":"5Q28","5.3习题第7题":"5Q28","5.3.7(2)":"5Q29","5.3第7题(2)":"5Q29","5.3第7(2)":"5Q29","习题5.3.7(2)":"5Q29","习题5.3第7题(2)":"5Q29","习题5.3第7(2)":"5Q29","5.3习题7(2)":"5Q29","5.3习题第7题(2)":"5Q29","5.3.7.2":"5Q29","5.3第7题.2":"5Q29","5.3第7.2":"5Q29","习题5.3.7.2":"5Q29","习题5.3第7题.2":"5Q29","习题5.3第7.2":"5Q29","5.3习题7.2":"5Q29","5.3习题第7题.2":"5Q29","5.3.7(3)":"5Q30","5.3第7题(3)":"5Q30","5.3第7(3)":"5Q30","习题5.3.7(3)":"5Q30","习题5.3第7题(3)":"5Q30","习题5.3第7(3)":"5Q30","5.3习题7(3)":"5Q30","5.3习题第7题(3)":"5Q30","5.3.7.3":"5Q30","5.3第7题.3":"5Q30","5.3第7.3":"5Q30","习题5.3.7.3":"5Q30","习题5.3第7题.3":"5Q30","习题5.3第7.3":"5Q30","5.3习题7.3":"5Q30","5.3习题第7题.3":"5Q30","5.3.8":"5Q31","5.3第8题":"5Q31","5.3第8":"5Q31","习题5.3.8":"5Q31","习题5.3第8题":"5Q31","习题5.3第8":"5Q31","5.3习题8":"5Q31","5.3习题第8题":"5Q31","5.3.9":"5Q32","5.3第9题":"5Q32","5.3第9":"5Q32","习题5.3.9":"5Q32","习题5.3第9题":"5Q32","习题5.3第9":"5Q32","5.3习题9":"5Q32","5.3习题第9题":"5Q32","5.3.10":"5Q33","5.3第10题":"5Q33","5.3第10":"5Q33","习题5.3.10":"5Q33","习题5.3第10题":"5Q33","习题5.3第10":"5Q33","5.3习题10":"5Q33","5.3习题第10题":"5Q33","5.3.11":"5Q34","5.3第11题":"5Q34","5.3第11":"5Q34","习题5.3.11":"5Q34","习题5.3第11题":"5Q34","习题5.3第11":"5Q34","5.3习题11":"5Q34","5.3习题第11题":"5Q34","5.3.12":"5Q35","5.3第12题":"5Q35","5.3第12":"5Q35","习题5.3.12":"5Q35","习题5.3第12题":"5Q35","习题5.3第12":"5Q35","5.3习题12":"5Q35","5.3习题第12题":"5Q35","5.3.13":"5Q36","5.3第13题":"5Q36","5.3第13":"5Q36","习题5.3.13":"5Q36","习题5.3第13题":"5Q36","习题5.3第13":"5Q36","5.3习题13":"5Q36","5.3习题第13题":"5Q36","5.3.14":"5Q37","5.3第14题":"5Q37","5.3第14":"5Q37","习题5.3.14":"5Q37","习题5.3第14题":"5Q37","习题5.3第14":"5Q37","5.3习题14":"5Q37","5.3习题第14题":"5Q37","5.4":"5K21","矩阵的相似":"5K21","第五章第4节":"5K21","第五章第四节":"5K21","第5章第4节":"5K21","第5章第四节":"5K21","矩阵的相抵与相似第4节":"5K21","矩阵的相抵与相似第四节":"5K21","矩阵相似第4节":"5K21","矩阵相似第四节":"5K21","5.4例1":"5E31","例5.4.1":"5E31","5.4例题1":"5E31","例题5.4.1":"5E31","5.4典型例1":"5E31","典型例5.4.1":"5E31","5.4例2":"5E32","例5.4.2":"5E32","5.4例题2":"5E32","例题5.4.2":"5E32","5.4典型例2":"5E32","典型例5.4.2":"5E32","5.4例3":"5E33","例5.4.3":"5E33","5.4例题3":"5E33","例题5.4.3":"5E33","5.4典型例3":"5E33","典型例5.4.3":"5E33","5.4例4":"5E34","例5.4.4":"5E34","5.4例题4":"5E34","例题5.4.4":"5E34","5.4典型例4":"5E34","典型例5.4.4":"5E34","5.4例5":"5E35","例5.4.5":"5E35","5.4例题5":"5E35","例题5.4.5":"5E35","5.4典型例5":"5E35","典型例5.4.5":"5E35","5.4例6":"5E36","例5.4.6":"5E36","5.4例题6":"5E36","例题5.4.6":"5E36","5.4典型例6":"5E36","典型例5.4.6":"5E36","5.4例7(1)":"5E37","例5.4.7(1)":"5E37","5.4例题7(1)":"5E37","例题5.4.7(1)":"5E37","5.4典型例7(1)":"5E37","典型例5.4.7(1)":"5E37","5.4例7.1":"5E37","例5.4.7.1":"5E37","5.4例题7.1":"5E37","例题5.4.7.1":"5E37","5.4典型例7.1":"5E37","典型例5.4.7.1":"5E37","5.4例7":"5E37","例5.4.7":"5E37","5.4例题7":"5E37","例题5.4.7":"5E37","5.4典型例7":"5E37","典型例5.4.7":"5E37","5.4例7(2)":"5E38","例5.4.7(2)":"5E38","5.4例题7(2)":"5E38","例题5.4.7(2)":"5E38","5.4典型例7(2)":"5E38","典型例5.4.7(2)":"5E38","5.4例7.2":"5E38","例5.4.7.2":"5E38","5.4例题7.2":"5E38","例题5.4.7.2":"5E38","5.4典型例7.2":"5E38","典型例5.4.7.2":"5E38","5.4例7(3)":"5E39","例5.4.7(3)":"5E39","5.4例题7(3)":"5E39","例题5.4.7(3)":"5E39","5.4典型例7(3)":"5E39","典型例5.4.7(3)":"5E39","5.4例7.3":"5E39","例5.4.7.3":"5E39","5.4例题7.3":"5E39","例题5.4.7.3":"5E39","5.4典型例7.3":"5E39","典型例5.4.7.3":"5E39","5.4例7(4)":"5E40","例5.4.7(4)":"5E40","5.4例题7(4)":"5E40","例题5.4.7(4)":"5E40","5.4典型例7(4)":"5E40","典型例5.4.7(4)":"5E40","5.4例7.4":"5E40","例5.4.7.4":"5E40","5.4例题7.4":"5E40","例题5.4.7.4":"5E40","5.4典型例7.4":"5E40","典型例5.4.7.4":"5E40","5.4例7(5)":"5E41","例5.4.7(5)":"5E41","5.4例题7(5)":"5E41","例题5.4.7(5)":"5E41","5.4典型例7(5)":"5E41","典型例5.4.7(5)":"5E41","5.4例7.5":"5E41","例5.4.7.5":"5E41","5.4例题7.5":"5E41","例题5.4.7.5":"5E41","5.4典型例7.5":"5E41","典型例5.4.7.5":"5E41","5.4例8":"5E42","例5.4.8":"5E42","5.4例题8":"5E42","例题5.4.8":"5E42","5.4典型例8":"5E42","典型例5.4.8":"5E42","5.4例9":"5E43","例5.4.9":"5E43","5.4例题9":"5E43","例题5.4.9":"5E43","5.4典型例9":"5E43","典型例5.4.9":"5E43","5.4例10":"5E44","例5.4.10":"5E44","5.4例题10":"5E44","例题5.4.10":"5E44","5.4典型例10":"5E44","典型例5.4.10":"5E44","5.4例11":"5E45","例5.4.11":"5E45","5.4例题11":"5E45","例题5.4.11":"5E45","5.4典型例11":"5E45","典型例5.4.11":"5E45","5.4例12":"5E46","例5.4.12":"5E46","5.4例题12":"5E46","例题5.4.12":"5E46","5.4典型例12":"5E46","典型例5.4.12":"5E46","5.4例13":"5E47","例5.4.13":"5E47","5.4例题13":"5E47","例题5.4.13":"5E47","5.4典型例13":"5E47","典型例5.4.13":"5E47","5.4例14":"5E48","例5.4.14":"5E48","5.4例题14":"5E48","例题5.4.14":"5E48","5.4典型例14":"5E48","典型例5.4.14":"5E48","5.4例15":"5E49","例5.4.15":"5E49","5.4例题15":"5E49","例题5.4.15":"5E49","5.4典型例15":"5E49","典型例5.4.15":"5E49","5.4例16":"5E50","例5.4.16":"5E50","5.4例题16":"5E50","例题5.4.16":"5E50","5.4典型例16":"5E50","典型例5.4.16":"5E50","5.4.1":"5Q38","5.4第1题":"5Q38","5.4第1":"5Q38","习题5.4.1":"5Q38","习题5.4第1题":"5Q38","习题5.4第1":"5Q38","5.4习题1":"5Q38","5.4习题第1题":"5Q38","习题5.4":"5Q38","5.4.2":"5Q39","5.4第2题":"5Q39","5.4第2":"5Q39","习题5.4.2":"5Q39","习题5.4第2题":"5Q39","习题5.4第2":"5Q39","5.4习题2":"5Q39","5.4习题第2题":"5Q39","5.4.3":"5Q40","5.4第3题":"5Q40","5.4第3":"5Q40","习题5.4.3":"5Q40","习题5.4第3题":"5Q40","习题5.4第3":"5Q40","5.4习题3":"5Q40","5.4习题第3题":"5Q40","5.4.4":"5Q41","5.4第4题":"5Q41","5.4第4":"5Q41","习题5.4.4":"5Q41","习题5.4第4题":"5Q41","习题5.4第4":"5Q41","5.4习题4":"5Q41","5.4习题第4题":"5Q41","5.4.5":"5Q42","5.4第5题":"5Q42","5.4第5":"5Q42","习题5.4.5":"5Q42","习题5.4第5题":"5Q42","习题5.4第5":"5Q42","5.4习题5":"5Q42","5.4习题第5题":"5Q42","5.4.6":"5Q43","5.4第6题":"5Q43","5.4第6":"5Q43","习题5.4.6":"5Q43","习题5.4第6题":"5Q43","习题5.4第6":"5Q43","5.4习题6":"5Q43","5.4习题第6题":"5Q43","5.4.7":"5Q44","5.4第7题":"5Q44","5.4第7":"5Q44","习题5.4.7":"5Q44","习题5.4第7题":"5Q44","习题5.4第7":"5Q44","5.4习题7":"5Q44","5.4习题第7题":"5Q44","5.4.8":"5Q45","5.4第8题":"5Q45","5.4第8":"5Q45","习题5.4.8":"5Q45","习题5.4第8题":"5Q45","习题5.4第8":"5Q45","5.4习题8":"5Q45","5.4习题第8题":"5Q45","5.4.9":"5Q46","5.4第9题":"5Q46","5.4第9":"5Q46","习题5.4.9":"5Q46","习题5.4第9题":"5Q46","习题5.4第9":"5Q46","5.4习题9":"5Q46","5.4习题第9题":"5Q46","5.4.10":"5Q47","5.4第10题":"5Q47","5.4第10":"5Q47","习题5.4.10":"5Q47","习题5.4第10题":"5Q47","习题5.4第10":"5Q47","5.4习题10":"5Q47","5.4习题第10题":"5Q47","5.4.11":"5Q48","5.4第11题":"5Q48","5.4第11":"5Q48","习题5.4.11":"5Q48","习题5.4第11题":"5Q48","习题5.4第11":"5Q48","5.4习题11":"5Q48","5.4习题第11题":"5Q48","5.4.12":"5Q49","5.4第12题":"5Q49","5.4第12":"5Q49","习题5.4.12":"5Q49","习题5.4第12题":"5Q49","习题5.4第12":"5Q49","5.4习题12":"5Q49","5.4习题第12题":"5Q49","5.4.13":"5Q50","5.4第13题":"5Q50","5.4第13":"5Q50","习题5.4.13":"5Q50","习题5.4第13题":"5Q50","习题5.4第13":"5Q50","5.4习题13":"5Q50","5.4习题第13题":"5Q50","5.4.14":"5Q51","5.4第14题":"5Q51","5.4第14":"5Q51","习题5.4.14":"5Q51","习题5.4第14题":"5Q51","习题5.4第14":"5Q51","5.4习题14":"5Q51","5.4习题第14题":"5Q51","5.5":"5K27","矩阵的特征值和特征向量":"5K27","第五章第5节":"5K27","第五章第五节":"5K27","第5章第5节":"5K27","第5章第五节":"5K27","矩阵的相抵与相似第5节":"5K27","矩阵的相抵与相似第五节":"5K27","矩阵相似第5节":"5K27","矩阵相似第五节":"5K27","5.5例1":"5E51","例5.5.1":"5E51","5.5例题1":"5E51","例题5.5.1":"5E51","5.5典型例1":"5E51","典型例5.5.1":"5E51","5.5例2":"5E52","例5.5.2":"5E52","5.5例题2":"5E52","例题5.5.2":"5E52","5.5典型例2":"5E52","典型例5.5.2":"5E52","5.5例3":"5E53","例5.5.3":"5E53","5.5例题3":"5E53","例题5.5.3":"5E53","5.5典型例3":"5E53","典型例5.5.3":"5E53","5.5例4":"5E54","例5.5.4":"5E54","5.5例题4":"5E54","例题5.5.4":"5E54","5.5典型例4":"5E54","典型例5.5.4":"5E54","5.5例5":"5E55","例5.5.5":"5E55","5.5例题5":"5E55","例题5.5.5":"5E55","5.5典型例5":"5E55","典型例5.5.5":"5E55","5.5例6(1)":"5E56","例5.5.6(1)":"5E56","5.5例题6(1)":"5E56","例题5.5.6(1)":"5E56","5.5典型例6(1)":"5E56","典型例5.5.6(1)":"5E56","5.5例6.1":"5E56","例5.5.6.1":"5E56","5.5例题6.1":"5E56","例题5.5.6.1":"5E56","5.5典型例6.1":"5E56","典型例5.5.6.1":"5E56","5.5例6":"5E56","例5.5.6":"5E56","5.5例题6":"5E56","例题5.5.6":"5E56","5.5典型例6":"5E56","典型例5.5.6":"5E56","5.5例6(2)":"5E57","例5.5.6(2)":"5E57","5.5例题6(2)":"5E57","例题5.5.6(2)":"5E57","5.5典型例6(2)":"5E57","典型例5.5.6(2)":"5E57","5.5例6.2":"5E57","例5.5.6.2":"5E57","5.5例题6.2":"5E57","例题5.5.6.2":"5E57","5.5典型例6.2":"5E57","典型例5.5.6.2":"5E57","5.5例7":"5E58","例5.5.7":"5E58","5.5例题7":"5E58","例题5.5.7":"5E58","5.5典型例7":"5E58","典型例5.5.7":"5E58","5.5例8(1)":"5E59","例5.5.8(1)":"5E59","5.5例题8(1)":"5E59","例题5.5.8(1)":"5E59","5.5典型例8(1)":"5E59","典型例5.5.8(1)":"5E59","5.5例8.1":"5E59","例5.5.8.1":"5E59","5.5例题8.1":"5E59","例题5.5.8.1":"5E59","5.5典型例8.1":"5E59","典型例5.5.8.1":"5E59","5.5例8":"5E59","例5.5.8":"5E59","5.5例题8":"5E59","例题5.5.8":"5E59","5.5典型例8":"5E59","典型例5.5.8":"5E59","5.5例8(2)":"5E60","例5.5.8(2)":"5E60","5.5例题8(2)":"5E60","例题5.5.8(2)":"5E60","5.5典型例8(2)":"5E60","典型例5.5.8(2)":"5E60","5.5例8.2":"5E60","例5.5.8.2":"5E60","5.5例题8.2":"5E60","例题5.5.8.2":"5E60","5.5典型例8.2":"5E60","典型例5.5.8.2":"5E60","5.5例8(3)":"5E61","例5.5.8(3)":"5E61","5.5例题8(3)":"5E61","例题5.5.8(3)":"5E61","5.5典型例8(3)":"5E61","典型例5.5.8(3)":"5E61","5.5例8.3":"5E61","例5.5.8.3":"5E61","5.5例题8.3":"5E61","例题5.5.8.3":"5E61","5.5典型例8.3":"5E61","典型例5.5.8.3":"5E61","5.5例9(1)":"5E62","例5.5.9(1)":"5E62","5.5例题9(1)":"5E62","例题5.5.9(1)":"5E62","5.5典型例9(1)":"5E62","典型例5.5.9(1)":"5E62","5.5例9.1":"5E62","例5.5.9.1":"5E62","5.5例题9.1":"5E62","例题5.5.9.1":"5E62","5.5典型例9.1":"5E62","典型例5.5.9.1":"5E62","5.5例9":"5E62","例5.5.9":"5E62","5.5例题9":"5E62","例题5.5.9":"5E62","5.5典型例9":"5E62","典型例5.5.9":"5E62","5.5例9(2)":"5E63","例5.5.9(2)":"5E63","5.5例题9(2)":"5E63","例题5.5.9(2)":"5E63","5.5典型例9(2)":"5E63","典型例5.5.9(2)":"5E63","5.5例9.2":"5E63","例5.5.9.2":"5E63","5.5例题9.2":"5E63","例题5.5.9.2":"5E63","5.5典型例9.2":"5E63","典型例5.5.9.2":"5E63","5.5例10":"5E64","例5.5.10":"5E64","5.5例题10":"5E64","例题5.5.10":"5E64","5.5典型例10":"5E64","典型例5.5.10":"5E64","5.5例11":"5E65","例5.5.11":"5E65","5.5例题11":"5E65","例题5.5.11":"5E65","5.5典型例11":"5E65","典型例5.5.11":"5E65","5.5例12":"5E66","例5.5.12":"5E66","5.5例题12":"5E66","例题5.5.12":"5E66","5.5典型例12":"5E66","典型例5.5.12":"5E66","5.5例13":"5E67","例5.5.13":"5E67","5.5例题13":"5E67","例题5.5.13":"5E67","5.5典型例13":"5E67","典型例5.5.13":"5E67","5.5例14":"5E68","例5.5.14":"5E68","5.5例题14":"5E68","例题5.5.14":"5E68","5.5典型例14":"5E68","典型例5.5.14":"5E68","5.5.1(1)":"5Q52","5.5第1题(1)":"5Q52","5.5第1(1)":"5Q52","习题5.5.1(1)":"5Q52","习题5.5第1题(1)":"5Q52","习题5.5第1(1)":"5Q52","5.5习题1(1)":"5Q52","5.5习题第1题(1)":"5Q52","习题5.5":"5Q52","5.5.1.1":"5Q52","5.5第1题.1":"5Q52","5.5第1.1":"5Q52","习题5.5.1.1":"5Q52","习题5.5第1题.1":"5Q52","习题5.5第1.1":"5Q52","5.5习题1.1":"5Q52","5.5习题第1题.1":"5Q52","5.5.1":"5Q52","5.5第1题":"5Q52","5.5第1":"5Q52","习题5.5.1":"5Q52","习题5.5第1题":"5Q52","习题5.5第1":"5Q52","5.5习题1":"5Q52","5.5习题第1题":"5Q52","5.5.1(2)":"5Q53","5.5第1题(2)":"5Q53","5.5第1(2)":"5Q53","习题5.5.1(2)":"5Q53","习题5.5第1题(2)":"5Q53","习题5.5第1(2)":"5Q53","5.5习题1(2)":"5Q53","5.5习题第1题(2)":"5Q53","5.5.1.2":"5Q53","5.5第1题.2":"5Q53","5.5第1.2":"5Q53","习题5.5.1.2":"5Q53","习题5.5第1题.2":"5Q53","习题5.5第1.2":"5Q53","5.5习题1.2":"5Q53","5.5习题第1题.2":"5Q53","5.5.1(3)":"5Q54","5.5第1题(3)":"5Q54","5.5第1(3)":"5Q54","习题5.5.1(3)":"5Q54","习题5.5第1题(3)":"5Q54","习题5.5第1(3)":"5Q54","5.5习题1(3)":"5Q54","5.5习题第1题(3)":"5Q54","5.5.1.3":"5Q54","5.5第1题.3":"5Q54","5.5第1.3":"5Q54","习题5.5.1.3":"5Q54","习题5.5第1题.3":"5Q54","习题5.5第1.3":"5Q54","5.5习题1.3":"5Q54","5.5习题第1题.3":"5Q54","5.5.1(4)":"5Q55","5.5第1题(4)":"5Q55","5.5第1(4)":"5Q55","习题5.5.1(4)":"5Q55","习题5.5第1题(4)":"5Q55","习题5.5第1(4)":"5Q55","5.5习题1(4)":"5Q55","5.5习题第1题(4)":"5Q55","5.5.1.4":"5Q55","5.5第1题.4":"5Q55","5.5第1.4":"5Q55","习题5.5.1.4":"5Q55","习题5.5第1题.4":"5Q55","习题5.5第1.4":"5Q55","5.5习题1.4":"5Q55","5.5习题第1题.4":"5Q55","5.5.1(5)":"5Q56","5.5第1题(5)":"5Q56","5.5第1(5)":"5Q56","习题5.5.1(5)":"5Q56","习题5.5第1题(5)":"5Q56","习题5.5第1(5)":"5Q56","5.5习题1(5)":"5Q56","5.5习题第1题(5)":"5Q56","5.5.1.5":"5Q56","5.5第1题.5":"5Q56","5.5第1.5":"5Q56","习题5.5.1.5":"5Q56","习题5.5第1题.5":"5Q56","习题5.5第1.5":"5Q56","5.5习题1.5":"5Q56","5.5习题第1题.5":"5Q56","5.5.2(1)":"5Q57","5.5第2题(1)":"5Q57","5.5第2(1)":"5Q57","习题5.5.2(1)":"5Q57","习题5.5第2题(1)":"5Q57","习题5.5第2(1)":"5Q57","5.5习题2(1)":"5Q57","5.5习题第2题(1)":"5Q57","5.5.2.1":"5Q57","5.5第2题.1":"5Q57","5.5第2.1":"5Q57","习题5.5.2.1":"5Q57","习题5.5第2题.1":"5Q57","习题5.5第2.1":"5Q57","5.5习题2.1":"5Q57","5.5习题第2题.1":"5Q57","5.5.2":"5Q57","5.5第2题":"5Q57","5.5第2":"5Q57","习题5.5.2":"5Q57","习题5.5第2题":"5Q57","习题5.5第2":"5Q57","5.5习题2":"5Q57","5.5习题第2题":"5Q57","5.5.2(2)":"5Q58","5.5第2题(2)":"5Q58","5.5第2(2)":"5Q58","习题5.5.2(2)":"5Q58","习题5.5第2题(2)":"5Q58","习题5.5第2(2)":"5Q58","5.5习题2(2)":"5Q58","5.5习题第2题(2)":"5Q58","5.5.2.2":"5Q58","5.5第2题.2":"5Q58","5.5第2.2":"5Q58","习题5.5.2.2":"5Q58","习题5.5第2题.2":"5Q58","习题5.5第2.2":"5Q58","5.5习题2.2":"5Q58","5.5习题第2题.2":"5Q58","5.5.3":"5Q59","5.5第3题":"5Q59","5.5第3":"5Q59","习题5.5.3":"5Q59","习题5.5第3题":"5Q59","习题5.5第3":"5Q59","5.5习题3":"5Q59","5.5习题第3题":"5Q59","5.5.4":"5Q60","5.5第4题":"5Q60","5.5第4":"5Q60","习题5.5.4":"5Q60","习题5.5第4题":"5Q60","习题5.5第4":"5Q60","5.5习题4":"5Q60","5.5习题第4题":"5Q60","5.5.5":"5Q61","5.5第5题":"5Q61","5.5第5":"5Q61","习题5.5.5":"5Q61","习题5.5第5题":"5Q61","习题5.5第5":"5Q61","5.5习题5":"5Q61","5.5习题第5题":"5Q61","5.5.6":"5Q62","5.5第6题":"5Q62","5.5第6":"5Q62","习题5.5.6":"5Q62","习题5.5第6题":"5Q62","习题5.5第6":"5Q62","5.5习题6":"5Q62","5.5习题第6题":"5Q62","5.5.7":"5Q63","5.5第7题":"5Q63","5.5第7":"5Q63","习题5.5.7":"5Q63","习题5.5第7题":"5Q63","习题5.5第7":"5Q63","5.5习题7":"5Q63","5.5习题第7题":"5Q63","5.5.8":"5Q64","5.5第8题":"5Q64","5.5第8":"5Q64","习题5.5.8":"5Q64","习题5.5第8题":"5Q64","习题5.5第8":"5Q64","5.5习题8":"5Q64","5.5习题第8题":"5Q64","5.5.9":"5Q65","5.5第9题":"5Q65","5.5第9":"5Q65","习题5.5.9":"5Q65","习题5.5第9题":"5Q65","习题5.5第9":"5Q65","5.5习题9":"5Q65","5.5习题第9题":"5Q65","5.5.10":"5Q66","5.5第10题":"5Q66","5.5第10":"5Q66","习题5.5.10":"5Q66","习题5.5第10题":"5Q66","习题5.5第10":"5Q66","5.5习题10":"5Q66","5.5习题第10题":"5Q66","5.5.11":"5Q67","5.5第11题":"5Q67","5.5第11":"5Q67","习题5.5.11":"5Q67","习题5.5第11题":"5Q67","习题5.5第11":"5Q67","5.5习题11":"5Q67","5.5习题第11题":"5Q67","5.5.12":"5Q68","5.5第12题":"5Q68","5.5第12":"5Q68","习题5.5.12":"5Q68","习题5.5第12题":"5Q68","习题5.5第12":"5Q68","5.5习题12":"5Q68","5.5习题第12题":"5Q68","5.5.13(1)":"5Q69","5.5第13题(1)":"5Q69","5.5第13(1)":"5Q69","习题5.5.13(1)":"5Q69","习题5.5第13题(1)":"5Q69","习题5.5第13(1)":"5Q69","5.5习题13(1)":"5Q69","5.5习题第13题(1)":"5Q69","5.5.13.1":"5Q69","5.5第13题.1":"5Q69","5.5第13.1":"5Q69","习题5.5.13.1":"5Q69","习题5.5第13题.1":"5Q69","习题5.5第13.1":"5Q69","5.5习题13.1":"5Q69","5.5习题第13题.1":"5Q69","5.5.13":"5Q69","5.5第13题":"5Q69","5.5第13":"5Q69","习题5.5.13":"5Q69","习题5.5第13题":"5Q69","习题5.5第13":"5Q69","5.5习题13":"5Q69","5.5习题第13题":"5Q69","5.5.13(2)":"5Q70","5.5第13题(2)":"5Q70","5.5第13(2)":"5Q70","习题5.5.13(2)":"5Q70","习题5.5第13题(2)":"5Q70","习题5.5第13(2)":"5Q70","5.5习题13(2)":"5Q70","5.5习题第13题(2)":"5Q70","5.5.13.2":"5Q70","5.5第13题.2":"5Q70","5.5第13.2":"5Q70","习题5.5.13.2":"5Q70","习题5.5第13题.2":"5Q70","习题5.5第13.2":"5Q70","5.5习题13.2":"5Q70","5.5习题第13题.2":"5Q70","5.5.14":"5Q71","5.5第14题":"5Q71","5.5第14":"5Q71","习题5.5.14":"5Q71","习题5.5第14题":"5Q71","习题5.5第14":"5Q71","5.5习题14":"5Q71","5.5习题第14题":"5Q71","5.5.15":"5Q72","5.5第15题":"5Q72","5.5第15":"5Q72","习题5.5.15":"5Q72","习题5.5第15题":"5Q72","习题5.5第15":"5Q72","5.5习题15":"5Q72","5.5习题第15题":"5Q72","5.5.16":"5Q73","5.5第16题":"5Q73","5.5第16":"5Q73","习题5.5.16":"5Q73","习题5.5第16题":"5Q73","习题5.5第16":"5Q73","5.5习题16":"5Q73","5.5习题第16题":"5Q73","5.5.17":"5Q74","5.5第17题":"5Q74","5.5第17":"5Q74","习题5.5.17":"5Q74","习题5.5第17题":"5Q74","习题5.5第17":"5Q74","5.5习题17":"5Q74","5.5习题第17题":"5Q74","5.5.18":"5Q75","5.5第18题":"5Q75","5.5第18":"5Q75","习题5.5.18":"5Q75","习题5.5第18题":"5Q75","习题5.5第18":"5Q75","5.5习题18":"5Q75","5.5习题第18题":"5Q75","5.6":"5K34","矩阵可对角化的条件":"5K34","第五章第6节":"5K34","第五章第六节":"5K34","第5章第6节":"5K34","第5章第六节":"5K34","矩阵的相抵与相似第6节":"5K34","矩阵的相抵与相似第六节":"5K34","矩阵相似第6节":"5K34","矩阵相似第六节":"5K34","5.6例1":"5E69","例5.6.1":"5E69","5.6例题1":"5E69","例题5.6.1":"5E69","5.6典型例1":"5E69","典型例5.6.1":"5E69","5.6例2":"5E70","例5.6.2":"5E70","5.6例题2":"5E70","例题5.6.2":"5E70","5.6典型例2":"5E70","典型例5.6.2":"5E70","5.6例3":"5E71","例5.6.3":"5E71","5.6例题3":"5E71","例题5.6.3":"5E71","5.6典型例3":"5E71","典型例5.6.3":"5E71","5.6例4":"5E72","例5.6.4":"5E72","5.6例题4":"5E72","例题5.6.4":"5E72","5.6典型例4":"5E72","典型例5.6.4":"5E72","5.6例5":"5E73","例5.6.5":"5E73","5.6例题5":"5E73","例题5.6.5":"5E73","5.6典型例5":"5E73","典型例5.6.5":"5E73","5.6例6":"5E74","例5.6.6":"5E74","5.6例题6":"5E74","例题5.6.6":"5E74","5.6典型例6":"5E74","典型例5.6.6":"5E74","5.6例7":"5E75","例5.6.7":"5E75","5.6例题7":"5E75","例题5.6.7":"5E75","5.6典型例7":"5E75","典型例5.6.7":"5E75","5.6例8":"5E76","例5.6.8":"5E76","5.6例题8":"5E76","例题5.6.8":"5E76","5.6典型例8":"5E76","典型例5.6.8":"5E76","5.6例9":"5E77","例5.6.9":"5E77","5.6例题9":"5E77","例题5.6.9":"5E77","5.6典型例9":"5E77","典型例5.6.9":"5E77","5.6例10(1)":"5E78","例5.6.10(1)":"5E78","5.6例题10(1)":"5E78","例题5.6.10(1)":"5E78","5.6典型例10(1)":"5E78","典型例5.6.10(1)":"5E78","5.6例10.1":"5E78","例5.6.10.1":"5E78","5.6例题10.1":"5E78","例题5.6.10.1":"5E78","5.6典型例10.1":"5E78","典型例5.6.10.1":"5E78","5.6例10":"5E78","例5.6.10":"5E78","5.6例题10":"5E78","例题5.6.10":"5E78","5.6典型例10":"5E78","典型例5.6.10":"5E78","5.6例10(2)":"5E79","例5.6.10(2)":"5E79","5.6例题10(2)":"5E79","例题5.6.10(2)":"5E79","5.6典型例10(2)":"5E79","典型例5.6.10(2)":"5E79","5.6例10.2":"5E79","例5.6.10.2":"5E79","5.6例题10.2":"5E79","例题5.6.10.2":"5E79","5.6典型例10.2":"5E79","典型例5.6.10.2":"5E79","5.6例11":"5E80","例5.6.11":"5E80","5.6例题11":"5E80","例题5.6.11":"5E80","5.6典型例11":"5E80","典型例5.6.11":"5E80","5.6例12":"5E81","例5.6.12":"5E81","5.6例题12":"5E81","例题5.6.12":"5E81","5.6典型例12":"5E81","典型例5.6.12":"5E81","5.6例13":"5E82","例5.6.13":"5E82","5.6例题13":"5E82","例题5.6.13":"5E82","5.6典型例13":"5E82","典型例5.6.13":"5E82","5.6例14":"5E83","例5.6.14":"5E83","5.6例题14":"5E83","例题5.6.14":"5E83","5.6典型例14":"5E83","典型例5.6.14":"5E83","5.6.1(1)":"5Q76","5.6第1题(1)":"5Q76","5.6第1(1)":"5Q76","习题5.6.1(1)":"5Q76","习题5.6第1题(1)":"5Q76","习题5.6第1(1)":"5Q76","5.6习题1(1)":"5Q76","5.6习题第1题(1)":"5Q76","习题5.6":"5Q76","5.6.1.1":"5Q76","5.6第1题.1":"5Q76","5.6第1.1":"5Q76","习题5.6.1.1":"5Q76","习题5.6第1题.1":"5Q76","习题5.6第1.1":"5Q76","5.6习题1.1":"5Q76","5.6习题第1题.1":"5Q76","5.6.1":"5Q76","5.6第1题":"5Q76","5.6第1":"5Q76","习题5.6.1":"5Q76","习题5.6第1题":"5Q76","习题5.6第1":"5Q76","5.6习题1":"5Q76","5.6习题第1题":"5Q76","5.6.1(2)":"5Q77","5.6第1题(2)":"5Q77","5.6第1(2)":"5Q77","习题5.6.1(2)":"5Q77","习题5.6第1题(2)":"5Q77","习题5.6第1(2)":"5Q77","5.6习题1(2)":"5Q77","5.6习题第1题(2)":"5Q77","5.6.1.2":"5Q77","5.6第1题.2":"5Q77","5.6第1.2":"5Q77","习题5.6.1.2":"5Q77","习题5.6第1题.2":"5Q77","习题5.6第1.2":"5Q77","5.6习题1.2":"5Q77","5.6习题第1题.2":"5Q77","5.6.1(3)":"5Q78","5.6第1题(3)":"5Q78","5.6第1(3)":"5Q78","习题5.6.1(3)":"5Q78","习题5.6第1题(3)":"5Q78","习题5.6第1(3)":"5Q78","5.6习题1(3)":"5Q78","5.6习题第1题(3)":"5Q78","5.6.1.3":"5Q78","5.6第1题.3":"5Q78","5.6第1.3":"5Q78","习题5.6.1.3":"5Q78","习题5.6第1题.3":"5Q78","习题5.6第1.3":"5Q78","5.6习题1.3":"5Q78","5.6习题第1题.3":"5Q78","5.6.1(4)":"5Q79","5.6第1题(4)":"5Q79","5.6第1(4)":"5Q79","习题5.6.1(4)":"5Q79","习题5.6第1题(4)":"5Q79","习题5.6第1(4)":"5Q79","5.6习题1(4)":"5Q79","5.6习题第1题(4)":"5Q79","5.6.1.4":"5Q79","5.6第1题.4":"5Q79","5.6第1.4":"5Q79","习题5.6.1.4":"5Q79","习题5.6第1题.4":"5Q79","习题5.6第1.4":"5Q79","5.6习题1.4":"5Q79","5.6习题第1题.4":"5Q79","5.6.1(5)":"5Q80","5.6第1题(5)":"5Q80","5.6第1(5)":"5Q80","习题5.6.1(5)":"5Q80","习题5.6第1题(5)":"5Q80","习题5.6第1(5)":"5Q80","5.6习题1(5)":"5Q80","5.6习题第1题(5)":"5Q80","5.6.1.5":"5Q80","5.6第1题.5":"5Q80","5.6第1.5":"5Q80","习题5.6.1.5":"5Q80","习题5.6第1题.5":"5Q80","习题5.6第1.5":"5Q80","5.6习题1.5":"5Q80","5.6习题第1题.5":"5Q80","5.6.1(6)":"5Q81","5.6第1题(6)":"5Q81","5.6第1(6)":"5Q81","习题5.6.1(6)":"5Q81","习题5.6第1题(6)":"5Q81","习题5.6第1(6)":"5Q81","5.6习题1(6)":"5Q81","5.6习题第1题(6)":"5Q81","5.6.1.6":"5Q81","5.6第1题.6":"5Q81","5.6第1.6":"5Q81","习题5.6.1.6":"5Q81","习题5.6第1题.6":"5Q81","习题5.6第1.6":"5Q81","5.6习题1.6":"5Q81","5.6习题第1题.6":"5Q81","5.6.1(7)":"5Q82","5.6第1题(7)":"5Q82","5.6第1(7)":"5Q82","习题5.6.1(7)":"5Q82","习题5.6第1题(7)":"5Q82","习题5.6第1(7)":"5Q82","5.6习题1(7)":"5Q82","5.6习题第1题(7)":"5Q82","5.6.1.7":"5Q82","5.6第1题.7":"5Q82","5.6第1.7":"5Q82","习题5.6.1.7":"5Q82","习题5.6第1题.7":"5Q82","习题5.6第1.7":"5Q82","5.6习题1.7":"5Q82","5.6习题第1题.7":"5Q82","5.6.2(1)":"5Q83","5.6第2题(1)":"5Q83","5.6第2(1)":"5Q83","习题5.6.2(1)":"5Q83","习题5.6第2题(1)":"5Q83","习题5.6第2(1)":"5Q83","5.6习题2(1)":"5Q83","5.6习题第2题(1)":"5Q83","5.6.2.1":"5Q83","5.6第2题.1":"5Q83","5.6第2.1":"5Q83","习题5.6.2.1":"5Q83","习题5.6第2题.1":"5Q83","习题5.6第2.1":"5Q83","5.6习题2.1":"5Q83","5.6习题第2题.1":"5Q83","5.6.2":"5Q83","5.6第2题":"5Q83","5.6第2":"5Q83","习题5.6.2":"5Q83","习题5.6第2题":"5Q83","习题5.6第2":"5Q83","5.6习题2":"5Q83","5.6习题第2题":"5Q83","5.6.2(2)":"5Q84","5.6第2题(2)":"5Q84","5.6第2(2)":"5Q84","习题5.6.2(2)":"5Q84","习题5.6第2题(2)":"5Q84","习题5.6第2(2)":"5Q84","5.6习题2(2)":"5Q84","5.6习题第2题(2)":"5Q84","5.6.2.2":"5Q84","5.6第2题.2":"5Q84","5.6第2.2":"5Q84","习题5.6.2.2":"5Q84","习题5.6第2题.2":"5Q84","习题5.6第2.2":"5Q84","5.6习题2.2":"5Q84","5.6习题第2题.2":"5Q84","5.6.3":"5Q85","5.6第3题":"5Q85","5.6第3":"5Q85","习题5.6.3":"5Q85","习题5.6第3题":"5Q85","习题5.6第3":"5Q85","5.6习题3":"5Q85","5.6习题第3题":"5Q85","5.6.4":"5Q86","5.6第4题":"5Q86","5.6第4":"5Q86","习题5.6.4":"5Q86","习题5.6第4题":"5Q86","习题5.6第4":"5Q86","5.6习题4":"5Q86","5.6习题第4题":"5Q86","5.6.5":"5Q87","5.6第5题":"5Q87","5.6第5":"5Q87","习题5.6.5":"5Q87","习题5.6第5题":"5Q87","习题5.6第5":"5Q87","5.6习题5":"5Q87","5.6习题第5题":"5Q87","5.6.6":"5Q88","5.6第6题":"5Q88","5.6第6":"5Q88","习题5.6.6":"5Q88","习题5.6第6题":"5Q88","习题5.6第6":"5Q88","5.6习题6":"5Q88","5.6习题第6题":"5Q88","5.6.7":"5Q89","5.6第7题":"5Q89","5.6第7":"5Q89","习题5.6.7":"5Q89","习题5.6第7题":"5Q89","习题5.6第7":"5Q89","5.6习题7":"5Q89","5.6习题第7题":"5Q89","5.6.8":"5Q90","5.6第8题":"5Q90","5.6第8":"5Q90","习题5.6.8":"5Q90","习题5.6第8题":"5Q90","习题5.6第8":"5Q90","5.6习题8":"5Q90","5.6习题第8题":"5Q90","5.6.9":"5Q91","5.6第9题":"5Q91","5.6第9":"5Q91","习题5.6.9":"5Q91","习题5.6第9题":"5Q91","习题5.6第9":"5Q91","5.6习题9":"5Q91","5.6习题第9题":"5Q91","5.6.10":"5Q92","5.6第10题":"5Q92","5.6第10":"5Q92","习题5.6.10":"5Q92","习题5.6第10题":"5Q92","习题5.6第10":"5Q92","5.6习题10":"5Q92","5.6习题第10题":"5Q92","5.6.11":"5Q93","5.6第11题":"5Q93","5.6第11":"5Q93","习题5.6.11":"5Q93","习题5.6第11题":"5Q93","习题5.6第11":"5Q93","5.6习题11":"5Q93","5.6习题第11题":"5Q93","5.6.12":"5Q94","5.6第12题":"5Q94","5.6第12":"5Q94","习题5.6.12":"5Q94","习题5.6第12题":"5Q94","习题5.6第12":"5Q94","5.6习题12":"5Q94","5.6习题第12题":"5Q94","5.6.13":"5Q95","5.6第13题":"5Q95","5.6第13":"5Q95","习题5.6.13":"5Q95","习题5.6第13题":"5Q95","习题5.6第13":"5Q95","5.6习题13":"5Q95","5.6习题第13题":"5Q95","5.6.14":"5Q96","5.6第14题":"5Q96","5.6第14":"5Q96","习题5.6.14":"5Q96","习题5.6第14题":"5Q96","习题5.6第14":"5Q96","5.6习题14":"5Q96","5.6习题第14题":"5Q96","5.6.15":"5Q97","5.6第15题":"5Q97","5.6第15":"5Q97","习题5.6.15":"5Q97","习题5.6第15题":"5Q97","习题5.6第15":"5Q97","5.6习题15":"5Q97","5.6习题第15题":"5Q97","5.6.16":"5Q98","5.6第16题":"5Q98","5.6第16":"5Q98","习题5.6.16":"5Q98","习题5.6第16题":"5Q98","习题5.6第16":"5Q98","5.6习题16":"5Q98","5.6习题第16题":"5Q98","5.7":"5K39","实对称矩阵的对角化":"5K39","第五章第7节":"5K39","第五章第七节":"5K39","第5章第7节":"5K39","第5章第七节":"5K39","矩阵的相抵与相似第7节":"5K39","矩阵的相抵与相似第七节":"5K39","矩阵相似第7节":"5K39","矩阵相似第七节":"5K39","5.7例1":"5E84","例5.7.1":"5E84","5.7例题1":"5E84","例题5.7.1":"5E84","5.7典型例1":"5E84","典型例5.7.1":"5E84","5.7例2":"5E85","例5.7.2":"5E85","5.7例题2":"5E85","例题5.7.2":"5E85","5.7典型例2":"5E85","典型例5.7.2":"5E85","5.7例3":"5E86","例5.7.3":"5E86","5.7例题3":"5E86","例题5.7.3":"5E86","5.7典型例3":"5E86","典型例5.7.3":"5E86","5.7例4":"5E87","例5.7.4":"5E87","5.7例题4":"5E87","例题5.7.4":"5E87","5.7典型例4":"5E87","典型例5.7.4":"5E87","5.7例5":"5E88","例5.7.5":"5E88","5.7例题5":"5E88","例题5.7.5":"5E88","5.7典型例5":"5E88","典型例5.7.5":"5E88","5.7例6":"5E89","例5.7.6":"5E89","5.7例题6":"5E89","例题5.7.6":"5E89","5.7典型例6":"5E89","典型例5.7.6":"5E89","5.7例7":"5E90","例5.7.7":"5E90","5.7例题7":"5E90","例题5.7.7":"5E90","5.7典型例7":"5E90","典型例5.7.7":"5E90","5.7例8":"5E91","例5.7.8":"5E91","5.7例题8":"5E91","例题5.7.8":"5E91","5.7典型例8":"5E91","典型例5.7.8":"5E91","5.7例9":"5E92","例5.7.9":"5E92","5.7例题9":"5E92","例题5.7.9":"5E92","5.7典型例9":"5E92","典型例5.7.9":"5E92","5.7.1(1)":"5Q99","5.7第1题(1)":"5Q99","5.7第1(1)":"5Q99","习题5.7.1(1)":"5Q99","习题5.7第1题(1)":"5Q99","习题5.7第1(1)":"5Q99","5.7习题1(1)":"5Q99","5.7习题第1题(1)":"5Q99","习题5.7":"5Q99","5.7.1.1":"5Q99","5.7第1题.1":"5Q99","5.7第1.1":"5Q99","习题5.7.1.1":"5Q99","习题5.7第1题.1":"5Q99","习题5.7第1.1":"5Q99","5.7习题1.1":"5Q99","5.7习题第1题.1":"5Q99","5.7.1":"5Q99","5.7第1题":"5Q99","5.7第1":"5Q99","习题5.7.1":"5Q99","习题5.7第1题":"5Q99","习题5.7第1":"5Q99","5.7习题1":"5Q99","5.7习题第1题":"5Q99","5.7.1(2)":"5Q100","5.7第1题(2)":"5Q100","5.7第1(2)":"5Q100","习题5.7.1(2)":"5Q100","习题5.7第1题(2)":"5Q100","习题5.7第1(2)":"5Q100","5.7习题1(2)":"5Q100","5.7习题第1题(2)":"5Q100","5.7.1.2":"5Q100","5.7第1题.2":"5Q100","5.7第1.2":"5Q100","习题5.7.1.2":"5Q100","习题5.7第1题.2":"5Q100","习题5.7第1.2":"5Q100","5.7习题1.2":"5Q100","5.7习题第1题.2":"5Q100","5.7.1(3)":"5Q101","5.7第1题(3)":"5Q101","5.7第1(3)":"5Q101","习题5.7.1(3)":"5Q101","习题5.7第1题(3)":"5Q101","习题5.7第1(3)":"5Q101","5.7习题1(3)":"5Q101","5.7习题第1题(3)":"5Q101","5.7.1.3":"5Q101","5.7第1题.3":"5Q101","5.7第1.3":"5Q101","习题5.7.1.3":"5Q101","习题5.7第1题.3":"5Q101","习题5.7第1.3":"5Q101","5.7习题1.3":"5Q101","5.7习题第1题.3":"5Q101","5.7.1(4)":"5Q102","5.7第1题(4)":"5Q102","5.7第1(4)":"5Q102","习题5.7.1(4)":"5Q102","习题5.7第1题(4)":"5Q102","习题5.7第1(4)":"5Q102","5.7习题1(4)":"5Q102","5.7习题第1题(4)":"5Q102","5.7.1.4":"5Q102","5.7第1题.4":"5Q102","5.7第1.4":"5Q102","习题5.7.1.4":"5Q102","习题5.7第1题.4":"5Q102","习题5.7第1.4":"5Q102","5.7习题1.4":"5Q102","5.7习题第1题.4":"5Q102","5.7.2":"5Q103","5.7第2题":"5Q103","5.7第2":"5Q103","习题5.7.2":"5Q103","习题5.7第2题":"5Q103","习题5.7第2":"5Q103","5.7习题2":"5Q103","5.7习题第2题":"5Q103","5.7.3":"5Q104","5.7第3题":"5Q104","5.7第3":"5Q104","习题5.7.3":"5Q104","习题5.7第3题":"5Q104","习题5.7第3":"5Q104","5.7习题3":"5Q104","5.7习题第3题":"5Q104","5.7.4":"5Q105","5.7第4题":"5Q105","5.7第4":"5Q105","习题5.7.4":"5Q105","习题5.7第4题":"5Q105","习题5.7第4":"5Q105","5.7习题4":"5Q105","5.7习题第4题":"5Q105","5.7.5":"5Q106","5.7第5题":"5Q106","5.7第5":"5Q106","习题5.7.5":"5Q106","习题5.7第5题":"5Q106","习题5.7第5":"5Q106","5.7习题5":"5Q106","5.7习题第5题":"5Q106","5.7.6":"5Q107","5.7第6题":"5Q107","5.7第6":"5Q107","习题5.7.6":"5Q107","习题5.7第6题":"5Q107","习题5.7第6":"5Q107","5.7习题6":"5Q107","5.7习题第6题":"5Q107","5.7.7":"5Q108","5.7第7题":"5Q108","5.7第7":"5Q108","习题5.7.7":"5Q108","习题5.7第7题":"5Q108","习题5.7第7":"5Q108","5.7习题7":"5Q108","5.7习题第7题":"5Q108","5.7.8":"5Q109","5.7第8题":"5Q109","5.7第8":"5Q109","习题5.7.8":"5Q109","习题5.7第8题":"5Q109","习题5.7第8":"5Q109","5.7习题8":"5Q109","5.7习题第8题":"5Q109","5.7.9":"5Q110","5.7第9题":"5Q110","5.7第9":"5Q110","习题5.7.9":"5Q110","习题5.7第9题":"5Q110","习题5.7第9":"5Q110","5.7习题9":"5Q110","5.7习题第9题":"5Q110","5.7.10":"5Q111","5.7第10题":"5Q111","5.7第10":"5Q111","习题5.7.10":"5Q111","习题5.7第10题":"5Q111","习题5.7第10":"5Q111","5.7习题10":"5Q111","5.7习题第10题":"5Q111","补充题五":"5Q112","补充题五1":"5Q112","补充题五第1题":"5Q112","补充题五.1":"5Q112","第五章补充题":"5Q112","第五章补充题1":"5Q112","第五章补充题第1题":"5Q112","第五章补充题.1":"5Q112","第5章补充题":"5Q112","第5章补充题1":"5Q112","第5章补充题第1题":"5Q112","第5章补充题.1":"5Q112","矩阵相似补充题":"5Q112","矩阵相似补充题1":"5Q112","矩阵相似补充题第1题":"5Q112","矩阵相似补充题.1":"5Q112","第五章补充题五":"5Q112","第五章补充题五1":"5Q112","第五章补充题五第1题":"5Q112","第五章补充题五.1":"5Q112","补充题五2(1)":"5Q113","补充题五第2题(1)":"5Q113","补充题五.2(1)":"5Q113","补充题五2.1":"5Q113","补充题五第2题.1":"5Q113","补充题五.2.1":"5Q113","补充题五2":"5Q113","补充题五第2题":"5Q113","补充题五.2":"5Q113","第五章补充题2(1)":"5Q113","第五章补充题第2题(1)":"5Q113","第五章补充题.2(1)":"5Q113","第五章补充题2.1":"5Q113","第五章补充题第2题.1":"5Q113","第五章补充题.2.1":"5Q113","第五章补充题2":"5Q113","第五章补充题第2题":"5Q113","第五章补充题.2":"5Q113","第5章补充题2(1)":"5Q113","第5章补充题第2题(1)":"5Q113","第5章补充题.2(1)":"5Q113","第5章补充题2.1":"5Q113","第5章补充题第2题.1":"5Q113","第5章补充题.2.1":"5Q113","第5章补充题2":"5Q113","第5章补充题第2题":"5Q113","第5章补充题.2":"5Q113","矩阵相似补充题2(1)":"5Q113","矩阵相似补充题第2题(1)":"5Q113","矩阵相似补充题.2(1)":"5Q113","矩阵相似补充题2.1":"5Q113","矩阵相似补充题第2题.1":"5Q113","矩阵相似补充题.2.1":"5Q113","矩阵相似补充题2":"5Q113","矩阵相似补充题第2题":"5Q113","矩阵相似补充题.2":"5Q113","第五章补充题五2(1)":"5Q113","第五章补充题五第2题(1)":"5Q113","第五章补充题五.2(1)":"5Q113","第五章补充题五2.1":"5Q113","第五章补充题五第2题.1":"5Q113","第五章补充题五.2.1":"5Q113","第五章补充题五2":"5Q113","第五章补充题五第2题":"5Q113","第五章补充题五.2":"5Q113","补充题五2(2)":"5Q114","补充题五第2题(2)":"5Q114","补充题五.2(2)":"5Q114","补充题五2.2":"5Q114","补充题五第2题.2":"5Q114","补充题五.2.2":"5Q114","第五章补充题2(2)":"5Q114","第五章补充题第2题(2)":"5Q114","第五章补充题.2(2)":"5Q114","第五章补充题2.2":"5Q114","第五章补充题第2题.2":"5Q114","第五章补充题.2.2":"5Q114","第5章补充题2(2)":"5Q114","第5章补充题第2题(2)":"5Q114","第5章补充题.2(2)":"5Q114","第5章补充题2.2":"5Q114","第5章补充题第2题.2":"5Q114","第5章补充题.2.2":"5Q114","矩阵相似补充题2(2)":"5Q114","矩阵相似补充题第2题(2)":"5Q114","矩阵相似补充题.2(2)":"5Q114","矩阵相似补充题2.2":"5Q114","矩阵相似补充题第2题.2":"5Q114","矩阵相似补充题.2.2":"5Q114","第五章补充题五2(2)":"5Q114","第五章补充题五第2题(2)":"5Q114","第五章补充题五.2(2)":"5Q114","第五章补充题五2.2":"5Q114","第五章补充题五第2题.2":"5Q114","第五章补充题五.2.2":"5Q114","补充题五3":"5Q115","补充题五第3题":"5Q115","补充题五.3":"5Q115","第五章补充题3":"5Q115","第五章补充题第3题":"5Q115","第五章补充题.3":"5Q115","第5章补充题3":"5Q115","第5章补充题第3题":"5Q115","第5章补充题.3":"5Q115","矩阵相似补充题3":"5Q115","矩阵相似补充题第3题":"5Q115","矩阵相似补充题.3":"5Q115","第五章补充题五3":"5Q115","第五章补充题五第3题":"5Q115","第五章补充题五.3":"5Q115","补充题五4(1)":"5Q116","补充题五第4题(1)":"5Q116","补充题五.4(1)":"5Q116","补充题五4.1":"5Q116","补充题五第4题.1":"5Q116","补充题五.4.1":"5Q116","补充题五4":"5Q116","补充题五第4题":"5Q116","补充题五.4":"5Q116","第五章补充题4(1)":"5Q116","第五章补充题第4题(1)":"5Q116","第五章补充题.4(1)":"5Q116","第五章补充题4.1":"5Q116","第五章补充题第4题.1":"5Q116","第五章补充题.4.1":"5Q116","第五章补充题4":"5Q116","第五章补充题第4题":"5Q116","第五章补充题.4":"5Q116","第5章补充题4(1)":"5Q116","第5章补充题第4题(1)":"5Q116","第5章补充题.4(1)":"5Q116","第5章补充题4.1":"5Q116","第5章补充题第4题.1":"5Q116","第5章补充题.4.1":"5Q116","第5章补充题4":"5Q116","第5章补充题第4题":"5Q116","第5章补充题.4":"5Q116","矩阵相似补充题4(1)":"5Q116","矩阵相似补充题第4题(1)":"5Q116","矩阵相似补充题.4(1)":"5Q116","矩阵相似补充题4.1":"5Q116","矩阵相似补充题第4题.1":"5Q116","矩阵相似补充题.4.1":"5Q116","矩阵相似补充题4":"5Q116","矩阵相似补充题第4题":"5Q116","矩阵相似补充题.4":"5Q116","第五章补充题五4(1)":"5Q116","第五章补充题五第4题(1)":"5Q116","第五章补充题五.4(1)":"5Q116","第五章补充题五4.1":"5Q116","第五章补充题五第4题.1":"5Q116","第五章补充题五.4.1":"5Q116","第五章补充题五4":"5Q116","第五章补充题五第4题":"5Q116","第五章补充题五.4":"5Q116","补充题五4(2)":"5Q117","补充题五第4题(2)":"5Q117","补充题五.4(2)":"5Q117","补充题五4.2":"5Q117","补充题五第4题.2":"5Q117","补充题五.4.2":"5Q117","第五章补充题4(2)":"5Q117","第五章补充题第4题(2)":"5Q117","第五章补充题.4(2)":"5Q117","第五章补充题4.2":"5Q117","第五章补充题第4题.2":"5Q117","第五章补充题.4.2":"5Q117","第5章补充题4(2)":"5Q117","第5章补充题第4题(2)":"5Q117","第5章补充题.4(2)":"5Q117","第5章补充题4.2":"5Q117","第5章补充题第4题.2":"5Q117","第5章补充题.4.2":"5Q117","矩阵相似补充题4(2)":"5Q117","矩阵相似补充题第4题(2)":"5Q117","矩阵相似补充题.4(2)":"5Q117","矩阵相似补充题4.2":"5Q117","矩阵相似补充题第4题.2":"5Q117","矩阵相似补充题.4.2":"5Q117","第五章补充题五4(2)":"5Q117","第五章补充题五第4题(2)":"5Q117","第五章补充题五.4(2)":"5Q117","第五章补充题五4.2":"5Q117","第五章补充题五第4题.2":"5Q117","第五章补充题五.4.2":"5Q117","补充题五5":"5Q118","补充题五第5题":"5Q118","补充题五.5":"5Q118","第五章补充题5":"5Q118","第五章补充题第5题":"5Q118","第五章补充题.5":"5Q118","第5章补充题5":"5Q118","第5章补充题第5题":"5Q118","第5章补充题.5":"5Q118","矩阵相似补充题5":"5Q118","矩阵相似补充题第5题":"5Q118","矩阵相似补充题.5":"5Q118","第五章补充题五5":"5Q118","第五章补充题五第5题":"5Q118","第五章补充题五.5":"5Q118","补充题五6(1)":"5Q119","补充题五第6题(1)":"5Q119","补充题五.6(1)":"5Q119","补充题五6.1":"5Q119","补充题五第6题.1":"5Q119","补充题五.6.1":"5Q119","补充题五6":"5Q119","补充题五第6题":"5Q119","补充题五.6":"5Q119","第五章补充题6(1)":"5Q119","第五章补充题第6题(1)":"5Q119","第五章补充题.6(1)":"5Q119","第五章补充题6.1":"5Q119","第五章补充题第6题.1":"5Q119","第五章补充题.6.1":"5Q119","第五章补充题6":"5Q119","第五章补充题第6题":"5Q119","第五章补充题.6":"5Q119","第5章补充题6(1)":"5Q119","第5章补充题第6题(1)":"5Q119","第5章补充题.6(1)":"5Q119","第5章补充题6.1":"5Q119","第5章补充题第6题.1":"5Q119","第5章补充题.6.1":"5Q119","第5章补充题6":"5Q119","第5章补充题第6题":"5Q119","第5章补充题.6":"5Q119","矩阵相似补充题6(1)":"5Q119","矩阵相似补充题第6题(1)":"5Q119","矩阵相似补充题.6(1)":"5Q119","矩阵相似补充题6.1":"5Q119","矩阵相似补充题第6题.1":"5Q119","矩阵相似补充题.6.1":"5Q119","矩阵相似补充题6":"5Q119","矩阵相似补充题第6题":"5Q119","矩阵相似补充题.6":"5Q119","第五章补充题五6(1)":"5Q119","第五章补充题五第6题(1)":"5Q119","第五章补充题五.6(1)":"5Q119","第五章补充题五6.1":"5Q119","第五章补充题五第6题.1":"5Q119","第五章补充题五.6.1":"5Q119","第五章补充题五6":"5Q119","第五章补充题五第6题":"5Q119","第五章补充题五.6":"5Q119","补充题五6(2)":"5Q120","补充题五第6题(2)":"5Q120","补充题五.6(2)":"5Q120","补充题五6.2":"5Q120","补充题五第6题.2":"5Q120","补充题五.6.2":"5Q120","第五章补充题6(2)":"5Q120","第五章补充题第6题(2)":"5Q120","第五章补充题.6(2)":"5Q120","第五章补充题6.2":"5Q120","第五章补充题第6题.2":"5Q120","第五章补充题.6.2":"5Q120","第5章补充题6(2)":"5Q120","第5章补充题第6题(2)":"5Q120","第5章补充题.6(2)":"5Q120","第5章补充题6.2":"5Q120","第5章补充题第6题.2":"5Q120","第5章补充题.6.2":"5Q120","矩阵相似补充题6(2)":"5Q120","矩阵相似补充题第6题(2)":"5Q120","矩阵相似补充题.6(2)":"5Q120","矩阵相似补充题6.2":"5Q120","矩阵相似补充题第6题.2":"5Q120","矩阵相似补充题.6.2":"5Q120","第五章补充题五6(2)":"5Q120","第五章补充题五第6题(2)":"5Q120","第五章补充题五.6(2)":"5Q120","第五章补充题五6.2":"5Q120","第五章补充题五第6题.2":"5Q120","第五章补充题五.6.2":"5Q120","补充题五6(3)":"5Q121","补充题五第6题(3)":"5Q121","补充题五.6(3)":"5Q121","补充题五6.3":"5Q121","补充题五第6题.3":"5Q121","补充题五.6.3":"5Q121","第五章补充题6(3)":"5Q121","第五章补充题第6题(3)":"5Q121","第五章补充题.6(3)":"5Q121","第五章补充题6.3":"5Q121","第五章补充题第6题.3":"5Q121","第五章补充题.6.3":"5Q121","第5章补充题6(3)":"5Q121","第5章补充题第6题(3)":"5Q121","第5章补充题.6(3)":"5Q121","第5章补充题6.3":"5Q121","第5章补充题第6题.3":"5Q121","第5章补充题.6.3":"5Q121","矩阵相似补充题6(3)":"5Q121","矩阵相似补充题第6题(3)":"5Q121","矩阵相似补充题.6(3)":"5Q121","矩阵相似补充题6.3":"5Q121","矩阵相似补充题第6题.3":"5Q121","矩阵相似补充题.6.3":"5Q121","第五章补充题五6(3)":"5Q121","第五章补充题五第6题(3)":"5Q121","第五章补充题五.6(3)":"5Q121","第五章补充题五6.3":"5Q121","第五章补充题五第6题.3":"5Q121","第五章补充题五.6.3":"5Q121","补充题五6(4)":"5Q122","补充题五第6题(4)":"5Q122","补充题五.6(4)":"5Q122","补充题五6.4":"5Q122","补充题五第6题.4":"5Q122","补充题五.6.4":"5Q122","第五章补充题6(4)":"5Q122","第五章补充题第6题(4)":"5Q122","第五章补充题.6(4)":"5Q122","第五章补充题6.4":"5Q122","第五章补充题第6题.4":"5Q122","第五章补充题.6.4":"5Q122","第5章补充题6(4)":"5Q122","第5章补充题第6题(4)":"5Q122","第5章补充题.6(4)":"5Q122","第5章补充题6.4":"5Q122","第5章补充题第6题.4":"5Q122","第5章补充题.6.4":"5Q122","矩阵相似补充题6(4)":"5Q122","矩阵相似补充题第6题(4)":"5Q122","矩阵相似补充题.6(4)":"5Q122","矩阵相似补充题6.4":"5Q122","矩阵相似补充题第6题.4":"5Q122","矩阵相似补充题.6.4":"5Q122","第五章补充题五6(4)":"5Q122","第五章补充题五第6题(4)":"5Q122","第五章补充题五.6(4)":"5Q122","第五章补充题五6.4":"5Q122","第五章补充题五第6题.4":"5Q122","第五章补充题五.6.4":"5Q122","补充题五7":"5Q123","补充题五第7题":"5Q123","补充题五.7":"5Q123","第五章补充题7":"5Q123","第五章补充题第7题":"5Q123","第五章补充题.7":"5Q123","第5章补充题7":"5Q123","第5章补充题第7题":"5Q123","第5章补充题.7":"5Q123","矩阵相似补充题7":"5Q123","矩阵相似补充题第7题":"5Q123","矩阵相似补充题.7":"5Q123","第五章补充题五7":"5Q123","第五章补充题五第7题":"5Q123","第五章补充题五.7":"5Q123","补充题五8":"5Q124","补充题五第8题":"5Q124","补充题五.8":"5Q124","第五章补充题8":"5Q124","第五章补充题第8题":"5Q124","第五章补充题.8":"5Q124","第5章补充题8":"5Q124","第5章补充题第8题":"5Q124","第5章补充题.8":"5Q124","矩阵相似补充题8":"5Q124","矩阵相似补充题第8题":"5Q124","矩阵相似补充题.8":"5Q124","第五章补充题五8":"5Q124","第五章补充题五第8题":"5Q124","第五章补充题五.8":"5Q124","补充题五9":"5Q125","补充题五第9题":"5Q125","补充题五.9":"5Q125","第五章补充题9":"5Q125","第五章补充题第9题":"5Q125","第五章补充题.9":"5Q125","第5章补充题9":"5Q125","第5章补充题第9题":"5Q125","第5章补充题.9":"5Q125","矩阵相似补充题9":"5Q125","矩阵相似补充题第9题":"5Q125","矩阵相似补充题.9":"5Q125","第五章补充题五9":"5Q125","第五章补充题五第9题":"5Q125","第五章补充题五.9":"5Q125","补充题五10":"5Q126","补充题五第10题":"5Q126","补充题五.10":"5Q126","第五章补充题10":"5Q126","第五章补充题第10题":"5Q126","第五章补充题.10":"5Q126","第5章补充题10":"5Q126","第5章补充题第10题":"5Q126","第5章补充题.10":"5Q126","矩阵相似补充题10":"5Q126","矩阵相似补充题第10题":"5Q126","矩阵相似补充题.10":"5Q126","第五章补充题五10":"5Q126","第五章补充题五第10题":"5Q126","第五章补充题五.10":"5Q126","补充题五11":"5Q127","补充题五第11题":"5Q127","补充题五.11":"5Q127","第五章补充题11":"5Q127","第五章补充题第11题":"5Q127","第五章补充题.11":"5Q127","第5章补充题11":"5Q127","第5章补充题第11题":"5Q127","第5章补充题.11":"5Q127","矩阵相似补充题11":"5Q127","矩阵相似补充题第11题":"5Q127","矩阵相似补充题.11":"5Q127","第五章补充题五11":"5Q127","第五章补充题五第11题":"5Q127","第五章补充题五.11":"5Q127","补充题五12":"5Q128","补充题五第12题":"5Q128","补充题五.12":"5Q128","第五章补充题12":"5Q128","第五章补充题第12题":"5Q128","第五章补充题.12":"5Q128","第5章补充题12":"5Q128","第5章补充题第12题":"5Q128","第5章补充题.12":"5Q128","矩阵相似补充题12":"5Q128","矩阵相似补充题第12题":"5Q128","矩阵相似补充题.12":"5Q128","第五章补充题五12":"5Q128","第五章补充题五第12题":"5Q128","第五章补充题五.12":"5Q128","补充题五13":"5Q129","补充题五第13题":"5Q129","补充题五.13":"5Q129","第五章补充题13":"5Q129","第五章补充题第13题":"5Q129","第五章补充题.13":"5Q129","第5章补充题13":"5Q129","第5章补充题第13题":"5Q129","第5章补充题.13":"5Q129","矩阵相似补充题13":"5Q129","矩阵相似补充题第13题":"5Q129","矩阵相似补充题.13":"5Q129","第五章补充题五13":"5Q129","第五章补充题五第13题":"5Q129","第五章补充题五.13":"5Q129","补充题五14":"5Q130","补充题五第14题":"5Q130","补充题五.14":"5Q130","第五章补充题14":"5Q130","第五章补充题第14题":"5Q130","第五章补充题.14":"5Q130","第5章补充题14":"5Q130","第5章补充题第14题":"5Q130","第5章补充题.14":"5Q130","矩阵相似补充题14":"5Q130","矩阵相似补充题第14题":"5Q130","矩阵相似补充题.14":"5Q130","第五章补充题五14":"5Q130","第五章补充题五第14题":"5Q130","第五章补充题五.14":"5Q130","补充题五15":"5Q131","补充题五第15题":"5Q131","补充题五.15":"5Q131","第五章补充题15":"5Q131","第五章补充题第15题":"5Q131","第五章补充题.15":"5Q131","第5章补充题15":"5Q131","第5章补充题第15题":"5Q131","第5章补充题.15":"5Q131","矩阵相似补充题15":"5Q131","矩阵相似补充题第15题":"5Q131","矩阵相似补充题.15":"5Q131","第五章补充题五15":"5Q131","第五章补充题五第15题":"5Q131","第五章补充题五.15":"5Q131","补充题五16":"5Q132","补充题五第16题":"5Q132","补充题五.16":"5Q132","第五章补充题16":"5Q132","第五章补充题第16题":"5Q132","第五章补充题.16":"5Q132","第5章补充题16":"5Q132","第5章补充题第16题":"5Q132","第5章补充题.16":"5Q132","矩阵相似补充题16":"5Q132","矩阵相似补充题第16题":"5Q132","矩阵相似补充题.16":"5Q132","第五章补充题五16":"5Q132","第五章补充题五第16题":"5Q132","第五章补充题五.16":"5Q132","补充题五17":"5Q133","补充题五第17题":"5Q133","补充题五.17":"5Q133","第五章补充题17":"5Q133","第五章补充题第17题":"5Q133","第五章补充题.17":"5Q133","第5章补充题17":"5Q133","第5章补充题第17题":"5Q133","第5章补充题.17":"5Q133","矩阵相似补充题17":"5Q133","矩阵相似补充题第17题":"5Q133","矩阵相似补充题.17":"5Q133","第五章补充题五17":"5Q133","第五章补充题五第17题":"5Q133","第五章补充题五.17":"5Q133","补充题五18(1)":"5Q134","补充题五第18题(1)":"5Q134","补充题五.18(1)":"5Q134","补充题五18.1":"5Q134","补充题五第18题.1":"5Q134","补充题五.18.1":"5Q134","补充题五18":"5Q134","补充题五第18题":"5Q134","补充题五.18":"5Q134","第五章补充题18(1)":"5Q134","第五章补充题第18题(1)":"5Q134","第五章补充题.18(1)":"5Q134","第五章补充题18.1":"5Q134","第五章补充题第18题.1":"5Q134","第五章补充题.18.1":"5Q134","第五章补充题18":"5Q134","第五章补充题第18题":"5Q134","第五章补充题.18":"5Q134","第5章补充题18(1)":"5Q134","第5章补充题第18题(1)":"5Q134","第5章补充题.18(1)":"5Q134","第5章补充题18.1":"5Q134","第5章补充题第18题.1":"5Q134","第5章补充题.18.1":"5Q134","第5章补充题18":"5Q134","第5章补充题第18题":"5Q134","第5章补充题.18":"5Q134","矩阵相似补充题18(1)":"5Q134","矩阵相似补充题第18题(1)":"5Q134","矩阵相似补充题.18(1)":"5Q134","矩阵相似补充题18.1":"5Q134","矩阵相似补充题第18题.1":"5Q134","矩阵相似补充题.18.1":"5Q134","矩阵相似补充题18":"5Q134","矩阵相似补充题第18题":"5Q134","矩阵相似补充题.18":"5Q134","第五章补充题五18(1)":"5Q134","第五章补充题五第18题(1)":"5Q134","第五章补充题五.18(1)":"5Q134","第五章补充题五18.1":"5Q134","第五章补充题五第18题.1":"5Q134","第五章补充题五.18.1":"5Q134","第五章补充题五18":"5Q134","第五章补充题五第18题":"5Q134","第五章补充题五.18":"5Q134","补充题五18(2)":"5Q135","补充题五第18题(2)":"5Q135","补充题五.18(2)":"5Q135","补充题五18.2":"5Q135","补充题五第18题.2":"5Q135","补充题五.18.2":"5Q135","第五章补充题18(2)":"5Q135","第五章补充题第18题(2)":"5Q135","第五章补充题.18(2)":"5Q135","第五章补充题18.2":"5Q135","第五章补充题第18题.2":"5Q135","第五章补充题.18.2":"5Q135","第5章补充题18(2)":"5Q135","第5章补充题第18题(2)":"5Q135","第5章补充题.18(2)":"5Q135","第5章补充题18.2":"5Q135","第5章补充题第18题.2":"5Q135","第5章补充题.18.2":"5Q135","矩阵相似补充题18(2)":"5Q135","矩阵相似补充题第18题(2)":"5Q135","矩阵相似补充题.18(2)":"5Q135","矩阵相似补充题18.2":"5Q135","矩阵相似补充题第18题.2":"5Q135","矩阵相似补充题.18.2":"5Q135","第五章补充题五18(2)":"5Q135","第五章补充题五第18题(2)":"5Q135","第五章补充题五.18(2)":"5Q135","第五章补充题五18.2":"5Q135","第五章补充题五第18题.2":"5Q135","第五章补充题五.18.2":"5Q135","补充题五19":"5Q136","补充题五第19题":"5Q136","补充题五.19":"5Q136","第五章补充题19":"5Q136","第五章补充题第19题":"5Q136","第五章补充题.19":"5Q136","第5章补充题19":"5Q136","第5章补充题第19题":"5Q136","第5章补充题.19":"5Q136","矩阵相似补充题19":"5Q136","矩阵相似补充题第19题":"5Q136","矩阵相似补充题.19":"5Q136","第五章补充题五19":"5Q136","第五章补充题五第19题":"5Q136","第五章补充题五.19":"5Q136","补充题五20":"5Q137","补充题五第20题":"5Q137","补充题五.20":"5Q137","第五章补充题20":"5Q137","第五章补充题第20题":"5Q137","第五章补充题.20":"5Q137","第5章补充题20":"5Q137","第5章补充题第20题":"5Q137","第5章补充题.20":"5Q137","矩阵相似补充题20":"5Q137","矩阵相似补充题第20题":"5Q137","矩阵相似补充题.20":"5Q137","第五章补充题五20":"5Q137","第五章补充题五第20题":"5Q137","第五章补充题五.20":"5Q137","补充题五21":"5Q138","补充题五第21题":"5Q138","补充题五.21":"5Q138","第五章补充题21":"5Q138","第五章补充题第21题":"5Q138","第五章补充题.21":"5Q138","第5章补充题21":"5Q138","第5章补充题第21题":"5Q138","第5章补充题.21":"5Q138","矩阵相似补充题21":"5Q138","矩阵相似补充题第21题":"5Q138","矩阵相似补充题.21":"5Q138","第五章补充题五21":"5Q138","第五章补充题五第21题":"5Q138","第五章补充题五.21":"5Q138","补充题五22":"5Q139","补充题五第22题":"5Q139","补充题五.22":"5Q139","第五章补充题22":"5Q139","第五章补充题第22题":"5Q139","第五章补充题.22":"5Q139","第5章补充题22":"5Q139","第5章补充题第22题":"5Q139","第5章补充题.22":"5Q139","矩阵相似补充题22":"5Q139","矩阵相似补充题第22题":"5Q139","矩阵相似补充题.22":"5Q139","第五章补充题五22":"5Q139","第五章补充题五第22题":"5Q139","第五章补充题五.22":"5Q139","补充题五23":"5Q140","补充题五第23题":"5Q140","补充题五.23":"5Q140","第五章补充题23":"5Q140","第五章补充题第23题":"5Q140","第五章补充题.23":"5Q140","第5章补充题23":"5Q140","第5章补充题第23题":"5Q140","第5章补充题.23":"5Q140","矩阵相似补充题23":"5Q140","矩阵相似补充题第23题":"5Q140","矩阵相似补充题.23":"5Q140","第五章补充题五23":"5Q140","第五章补充题五第23题":"5Q140","第五章补充题五.23":"5Q140","补充题五24":"5Q141","补充题五第24题":"5Q141","补充题五.24":"5Q141","第五章补充题24":"5Q141","第五章补充题第24题":"5Q141","第五章补充题.24":"5Q141","第5章补充题24":"5Q141","第5章补充题第24题":"5Q141","第5章补充题.24":"5Q141","矩阵相似补充题24":"5Q141","矩阵相似补充题第24题":"5Q141","矩阵相似补充题.24":"5Q141","第五章补充题五24":"5Q141","第五章补充题五第24题":"5Q141","第五章补充题五.24":"5Q141","补充题五25":"5Q142","补充题五第25题":"5Q142","补充题五.25":"5Q142","第五章补充题25":"5Q142","第五章补充题第25题":"5Q142","第五章补充题.25":"5Q142","第5章补充题25":"5Q142","第5章补充题第25题":"5Q142","第5章补充题.25":"5Q142","矩阵相似补充题25":"5Q142","矩阵相似补充题第25题":"5Q142","矩阵相似补充题.25":"5Q142","第五章补充题五25":"5Q142","第五章补充题五第25题":"5Q142","第五章补充题五.25":"5Q142","补充题五26":"5Q143","补充题五第26题":"5Q143","补充题五.26":"5Q143","第五章补充题26":"5Q143","第五章补充题第26题":"5Q143","第五章补充题.26":"5Q143","第5章补充题26":"5Q143","第5章补充题第26题":"5Q143","第5章补充题.26":"5Q143","矩阵相似补充题26":"5Q143","矩阵相似补充题第26题":"5Q143","矩阵相似补充题.26":"5Q143","第五章补充题五26":"5Q143","第五章补充题五第26题":"5Q143","第五章补充题五.26":"5Q143","补充题五27":"5Q144","补充题五第27题":"5Q144","补充题五.27":"5Q144","第五章补充题27":"5Q144","第五章补充题第27题":"5Q144","第五章补充题.27":"5Q144","第5章补充题27":"5Q144","第5章补充题第27题":"5Q144","第5章补充题.27":"5Q144","矩阵相似补充题27":"5Q144","矩阵相似补充题第27题":"5Q144","矩阵相似补充题.27":"5Q144","第五章补充题五27":"5Q144","第五章补充题五第27题":"5Q144","第五章补充题五.27":"5Q144","补充题五28":"5Q145","补充题五第28题":"5Q145","补充题五.28":"5Q145","第五章补充题28":"5Q145","第五章补充题第28题":"5Q145","第五章补充题.28":"5Q145","第5章补充题28":"5Q145","第5章补充题第28题":"5Q145","第5章补充题.28":"5Q145","矩阵相似补充题28":"5Q145","矩阵相似补充题第28题":"5Q145","矩阵相似补充题.28":"5Q145","第五章补充题五28":"5Q145","第五章补充题五第28题":"5Q145","第五章补充题五.28":"5Q145","补充题五29":"5Q146","补充题五第29题":"5Q146","补充题五.29":"5Q146","第五章补充题29":"5Q146","第五章补充题第29题":"5Q146","第五章补充题.29":"5Q146","第5章补充题29":"5Q146","第5章补充题第29题":"5Q146","第5章补充题.29":"5Q146","矩阵相似补充题29":"5Q146","矩阵相似补充题第29题":"5Q146","矩阵相似补充题.29":"5Q146","第五章补充题五29":"5Q146","第五章补充题五第29题":"5Q146","第五章补充题五.29":"5Q146","补充题五30":"5Q147","补充题五第30题":"5Q147","补充题五.30":"5Q147","第五章补充题30":"5Q147","第五章补充题第30题":"5Q147","第五章补充题.30":"5Q147","第5章补充题30":"5Q147","第5章补充题第30题":"5Q147","第5章补充题.30":"5Q147","矩阵相似补充题30":"5Q147","矩阵相似补充题第30题":"5Q147","矩阵相似补充题.30":"5Q147","第五章补充题五30":"5Q147","第五章补充题五第30题":"5Q147","第五章补充题五.30":"5Q147","补充题五31":"5Q148","补充题五第31题":"5Q148","补充题五.31":"5Q148","第五章补充题31":"5Q148","第五章补充题第31题":"5Q148","第五章补充题.31":"5Q148","第5章补充题31":"5Q148","第5章补充题第31题":"5Q148","第5章补充题.31":"5Q148","矩阵相似补充题31":"5Q148","矩阵相似补充题第31题":"5Q148","矩阵相似补充题.31":"5Q148","第五章补充题五31":"5Q148","第五章补充题五第31题":"5Q148","第五章补充题五.31":"5Q148","补充题五32":"5Q149","补充题五第32题":"5Q149","补充题五.32":"5Q149","第五章补充题32":"5Q149","第五章补充题第32题":"5Q149","第五章补充题.32":"5Q149","第5章补充题32":"5Q149","第5章补充题第32题":"5Q149","第5章补充题.32":"5Q149","矩阵相似补充题32":"5Q149","矩阵相似补充题第32题":"5Q149","矩阵相似补充题.32":"5Q149","第五章补充题五32":"5Q149","第五章补充题五第32题":"5Q149","第五章补充题五.32":"5Q149","补充题五33":"5Q150","补充题五第33题":"5Q150","补充题五.33":"5Q150","第五章补充题33":"5Q150","第五章补充题第33题":"5Q150","第五章补充题.33":"5Q150","第5章补充题33":"5Q150","第5章补充题第33题":"5Q150","第5章补充题.33":"5Q150","矩阵相似补充题33":"5Q150","矩阵相似补充题第33题":"5Q150","矩阵相似补充题.33":"5Q150","第五章补充题五33":"5Q150","第五章补充题五第33题":"5Q150","第五章补充题五.33":"5Q150","补充题五34":"5Q151","补充题五第34题":"5Q151","补充题五.34":"5Q151","第五章补充题34":"5Q151","第五章补充题第34题":"5Q151","第五章补充题.34":"5Q151","第5章补充题34":"5Q151","第5章补充题第34题":"5Q151","第5章补充题.34":"5Q151","矩阵相似补充题34":"5Q151","矩阵相似补充题第34题":"5Q151","矩阵相似补充题.34":"5Q151","第五章补充题五34":"5Q151","第五章补充题五第34题":"5Q151","第五章补充题五.34":"5Q151","补充题五35":"5Q152","补充题五第35题":"5Q152","补充题五.35":"5Q152","第五章补充题35":"5Q152","第五章补充题第35题":"5Q152","第五章补充题.35":"5Q152","第5章补充题35":"5Q152","第5章补充题第35题":"5Q152","第5章补充题.35":"5Q152","矩阵相似补充题35":"5Q152","矩阵相似补充题第35题":"5Q152","矩阵相似补充题.35":"5Q152","第五章补充题五35":"5Q152","第五章补充题五第35题":"5Q152","第五章补充题五.35":"5Q152","补充题五36":"5Q153","补充题五第36题":"5Q153","补充题五.36":"5Q153","第五章补充题36":"5Q153","第五章补充题第36题":"5Q153","第五章补充题.36":"5Q153","第5章补充题36":"5Q153","第5章补充题第36题":"5Q153","第5章补充题.36":"5Q153","矩阵相似补充题36":"5Q153","矩阵相似补充题第36题":"5Q153","矩阵相似补充题.36":"5Q153","第五章补充题五36":"5Q153","第五章补充题五第36题":"5Q153","第五章补充题五.36":"5Q153","补充题五37":"5Q154","补充题五第37题":"5Q154","补充题五.37":"5Q154","第五章补充题37":"5Q154","第五章补充题第37题":"5Q154","第五章补充题.37":"5Q154","第5章补充题37":"5Q154","第5章补充题第37题":"5Q154","第5章补充题.37":"5Q154","矩阵相似补充题37":"5Q154","矩阵相似补充题第37题":"5Q154","矩阵相似补充题.37":"5Q154","第五章补充题五37":"5Q154","第五章补充题五第37题":"5Q154","第五章补充题五.37":"5Q154","第五章":"5K1","第5章":"5K1","矩阵的相抵与相似":"5K1","第五章矩阵的相抵与相似":"5K1","相抵与相似":"5K1","等价关系":"5K1","集合的划分":"5K1","相抵":"5K8","矩阵相抵":"5K8","相抵标准形":"5K8","广义逆":"5K13","矩阵相似":"5K21","相似":"5K21","特征值":"5K27","特征向量":"5K27","特征多项式":"5K27","特征空间":"5K27","对角化":"5K34","可对角化":"5K34","实对称矩阵":"5K39","正交对角化":"5K39","谱与伴随矩阵":"5Q132","线性微分方程":"5Q147","投入产出":"5Q94","正交相似":"5K40","商集":"5K7","伪逆":"5K18","满秩分解":"5E14","几何重数":"5K33","代数重数":"5K33","实谱定理":"5K44","保距变换":"5Q116","复内积":"5Q119","酉矩阵":"5Q125","正规矩阵":"5Q128","圆盘定理":"5Q132","谱半径":"5Q134","稳定矩阵":"5Q136","伴随矩阵的特征值":"5Q142","微分方程组":"5Q147","矩阵指数":"5Q148","旋转矩阵":"5Q152"}:{"5.1":"5K1","等价关系与集合的划分":"5K1","第五章第1节":"5K1","第五章第一节":"5K1","第5章第1节":"5K1","第5章第一节":"5K1","矩阵的相抵与相似第1节":"5K1","矩阵的相抵与相似第一节":"5K1","矩阵相似第1节":"5K1","矩阵相似第一节":"5K1","5.1例1(1)":"5E1","例5.1.1(1)":"5E1","5.1例题1(1)":"5E1","例题5.1.1(1)":"5E1","5.1典型例1(1)":"5E1","典型例5.1.1(1)":"5E1","5.1例1.1":"5E1","例5.1.1.1":"5E1","5.1例题1.1":"5E1","例题5.1.1.1":"5E1","5.1典型例1.1":"5E1","典型例5.1.1.1":"5E1","5.1例1":"5E1","例5.1.1":"5E1","5.1例题1":"5E1","例题5.1.1":"5E1","5.1典型例1":"5E1","典型例5.1.1":"5E1","5.1例1(2)":"5E2","例5.1.1(2)":"5E2","5.1例题1(2)":"5E2","例题5.1.1(2)":"5E2","5.1典型例1(2)":"5E2","典型例5.1.1(2)":"5E2","5.1例1.2":"5E2","例5.1.1.2":"5E2","5.1例题1.2":"5E2","例题5.1.1.2":"5E2","5.1典型例1.2":"5E2","典型例5.1.1.2":"5E2","5.1例2(1)":"5E3","例5.1.2(1)":"5E3","5.1例题2(1)":"5E3","例题5.1.2(1)":"5E3","5.1典型例2(1)":"5E3","典型例5.1.2(1)":"5E3","5.1例2.1":"5E3","例5.1.2.1":"5E3","5.1例题2.1":"5E3","例题5.1.2.1":"5E3","5.1典型例2.1":"5E3","典型例5.1.2.1":"5E3","5.1例2":"5E3","例5.1.2":"5E3","5.1例题2":"5E3","例题5.1.2":"5E3","5.1典型例2":"5E3","典型例5.1.2":"5E3","5.1例2(2)":"5E4","例5.1.2(2)":"5E4","5.1例题2(2)":"5E4","例题5.1.2(2)":"5E4","5.1典型例2(2)":"5E4","典型例5.1.2(2)":"5E4","5.1例2.2":"5E4","例5.1.2.2":"5E4","5.1例题2.2":"5E4","例题5.1.2.2":"5E4","5.1典型例2.2":"5E4","典型例5.1.2.2":"5E4","5.1例2(3)":"5E5","例5.1.2(3)":"5E5","5.1例题2(3)":"5E5","例题5.1.2(3)":"5E5","5.1典型例2(3)":"5E5","典型例5.1.2(3)":"5E5","5.1例2.3":"5E5","例5.1.2.3":"5E5","5.1例题2.3":"5E5","例题5.1.2.3":"5E5","5.1典型例2.3":"5E5","典型例5.1.2.3":"5E5","5.1例3(1)":"5E6","例5.1.3(1)":"5E6","5.1例题3(1)":"5E6","例题5.1.3(1)":"5E6","5.1典型例3(1)":"5E6","典型例5.1.3(1)":"5E6","5.1例3.1":"5E6","例5.1.3.1":"5E6","5.1例题3.1":"5E6","例题5.1.3.1":"5E6","5.1典型例3.1":"5E6","典型例5.1.3.1":"5E6","5.1例3":"5E6","例5.1.3":"5E6","5.1例题3":"5E6","例题5.1.3":"5E6","5.1典型例3":"5E6","典型例5.1.3":"5E6","5.1例3(2)":"5E7","例5.1.3(2)":"5E7","5.1例题3(2)":"5E7","例题5.1.3(2)":"5E7","5.1典型例3(2)":"5E7","典型例5.1.3(2)":"5E7","5.1例3.2":"5E7","例5.1.3.2":"5E7","5.1例题3.2":"5E7","例题5.1.3.2":"5E7","5.1典型例3.2":"5E7","典型例5.1.3.2":"5E7","5.1例3(3)":"5E8","例5.1.3(3)":"5E8","5.1例题3(3)":"5E8","例题5.1.3(3)":"5E8","5.1典型例3(3)":"5E8","典型例5.1.3(3)":"5E8","5.1例3.3":"5E8","例5.1.3.3":"5E8","5.1例题3.3":"5E8","例题5.1.3.3":"5E8","5.1典型例3.3":"5E8","典型例5.1.3.3":"5E8","5.1例4(1)":"5E9","例5.1.4(1)":"5E9","5.1例题4(1)":"5E9","例题5.1.4(1)":"5E9","5.1典型例4(1)":"5E9","典型例5.1.4(1)":"5E9","5.1例4.1":"5E9","例5.1.4.1":"5E9","5.1例题4.1":"5E9","例题5.1.4.1":"5E9","5.1典型例4.1":"5E9","典型例5.1.4.1":"5E9","5.1例4":"5E9","例5.1.4":"5E9","5.1例题4":"5E9","例题5.1.4":"5E9","5.1典型例4":"5E9","典型例5.1.4":"5E9","5.1例4(2)":"5E10","例5.1.4(2)":"5E10","5.1例题4(2)":"5E10","例题5.1.4(2)":"5E10","5.1典型例4(2)":"5E10","典型例5.1.4(2)":"5E10","5.1例4.2":"5E10","例5.1.4.2":"5E10","5.1例题4.2":"5E10","例题5.1.4.2":"5E10","5.1典型例4.2":"5E10","典型例5.1.4.2":"5E10","5.1例4(3)":"5E11","例5.1.4(3)":"5E11","5.1例题4(3)":"5E11","例题5.1.4(3)":"5E11","5.1典型例4(3)":"5E11","典型例5.1.4(3)":"5E11","5.1例4.3":"5E11","例5.1.4.3":"5E11","5.1例题4.3":"5E11","例题5.1.4.3":"5E11","5.1典型例4.3":"5E11","典型例5.1.4.3":"5E11","5.1.1(1)":"5Q1","5.1第1题(1)":"5Q1","5.1第1(1)":"5Q1","习题5.1.1(1)":"5Q1","习题5.1第1题(1)":"5Q1","习题5.1第1(1)":"5Q1","5.1习题1(1)":"5Q1","5.1习题第1题(1)":"5Q1","习题5.1":"5Q1","5.1.1.1":"5Q1","5.1第1题.1":"5Q1","5.1第1.1":"5Q1","习题5.1.1.1":"5Q1","习题5.1第1题.1":"5Q1","习题5.1第1.1":"5Q1","5.1习题1.1":"5Q1","5.1习题第1题.1":"5Q1","5.1.1":"5Q1","5.1第1题":"5Q1","5.1第1":"5Q1","习题5.1.1":"5Q1","习题5.1第1题":"5Q1","习题5.1第1":"5Q1","5.1习题1":"5Q1","5.1习题第1题":"5Q1","5.1.1(2)":"5Q2","5.1第1题(2)":"5Q2","5.1第1(2)":"5Q2","习题5.1.1(2)":"5Q2","习题5.1第1题(2)":"5Q2","习题5.1第1(2)":"5Q2","5.1习题1(2)":"5Q2","5.1习题第1题(2)":"5Q2","5.1.1.2":"5Q2","5.1第1题.2":"5Q2","5.1第1.2":"5Q2","习题5.1.1.2":"5Q2","习题5.1第1题.2":"5Q2","习题5.1第1.2":"5Q2","5.1习题1.2":"5Q2","5.1习题第1题.2":"5Q2","5.1.2(1)":"5Q3","5.1第2题(1)":"5Q3","5.1第2(1)":"5Q3","习题5.1.2(1)":"5Q3","习题5.1第2题(1)":"5Q3","习题5.1第2(1)":"5Q3","5.1习题2(1)":"5Q3","5.1习题第2题(1)":"5Q3","5.1.2.1":"5Q3","5.1第2题.1":"5Q3","5.1第2.1":"5Q3","习题5.1.2.1":"5Q3","习题5.1第2题.1":"5Q3","习题5.1第2.1":"5Q3","5.1习题2.1":"5Q3","5.1习题第2题.1":"5Q3","5.1.2":"5Q3","5.1第2题":"5Q3","5.1第2":"5Q3","习题5.1.2":"5Q3","习题5.1第2题":"5Q3","习题5.1第2":"5Q3","5.1习题2":"5Q3","5.1习题第2题":"5Q3","5.1.2(2)":"5Q4","5.1第2题(2)":"5Q4","5.1第2(2)":"5Q4","习题5.1.2(2)":"5Q4","习题5.1第2题(2)":"5Q4","习题5.1第2(2)":"5Q4","5.1习题2(2)":"5Q4","5.1习题第2题(2)":"5Q4","5.1.2.2":"5Q4","5.1第2题.2":"5Q4","5.1第2.2":"5Q4","习题5.1.2.2":"5Q4","习题5.1第2题.2":"5Q4","习题5.1第2.2":"5Q4","5.1习题2.2":"5Q4","5.1习题第2题.2":"5Q4","5.1.2(3)":"5Q5","5.1第2题(3)":"5Q5","5.1第2(3)":"5Q5","习题5.1.2(3)":"5Q5","习题5.1第2题(3)":"5Q5","习题5.1第2(3)":"5Q5","5.1习题2(3)":"5Q5","5.1习题第2题(3)":"5Q5","5.1.2.3":"5Q5","5.1第2题.3":"5Q5","5.1第2.3":"5Q5","习题5.1.2.3":"5Q5","习题5.1第2题.3":"5Q5","习题5.1第2.3":"5Q5","5.1习题2.3":"5Q5","5.1习题第2题.3":"5Q5","5.1.3":"5Q6","5.1第3题":"5Q6","5.1第3":"5Q6","习题5.1.3":"5Q6","习题5.1第3题":"5Q6","习题5.1第3":"5Q6","5.1习题3":"5Q6","5.1习题第3题":"5Q6","5.1.4":"5Q7","5.1第4题":"5Q7","5.1第4":"5Q7","习题5.1.4":"5Q7","习题5.1第4题":"5Q7","习题5.1第4":"5Q7","5.1习题4":"5Q7","5.1习题第4题":"5Q7","5.1.5":"5Q8","5.1第5题":"5Q8","5.1第5":"5Q8","习题5.1.5":"5Q8","习题5.1第5题":"5Q8","习题5.1第5":"5Q8","5.1习题5":"5Q8","5.1习题第5题":"5Q8","5.2":"5K8","矩阵的相抵":"5K8","第五章第2节":"5K8","第五章第二节":"5K8","第5章第2节":"5K8","第5章第二节":"5K8","矩阵的相抵与相似第2节":"5K8","矩阵的相抵与相似第二节":"5K8","矩阵相似第2节":"5K8","矩阵相似第二节":"5K8","5.2例1":"5E12","例5.2.1":"5E12","5.2例题1":"5E12","例题5.2.1":"5E12","5.2典型例1":"5E12","典型例5.2.1":"5E12","5.2例2":"5E13","例5.2.2":"5E13","5.2例题2":"5E13","例题5.2.2":"5E13","5.2典型例2":"5E13","典型例5.2.2":"5E13","5.2例3":"5E14","例5.2.3":"5E14","5.2例题3":"5E14","例题5.2.3":"5E14","5.2典型例3":"5E14","典型例5.2.3":"5E14","5.2例4":"5E15","例5.2.4":"5E15","5.2例题4":"5E15","例题5.2.4":"5E15","5.2典型例4":"5E15","典型例5.2.4":"5E15","5.2例5":"5E16","例5.2.5":"5E16","5.2例题5":"5E16","例题5.2.5":"5E16","5.2典型例5":"5E16","典型例5.2.5":"5E16","5.2例6(1)":"5E17","例5.2.6(1)":"5E17","5.2例题6(1)":"5E17","例题5.2.6(1)":"5E17","5.2典型例6(1)":"5E17","典型例5.2.6(1)":"5E17","5.2例6.1":"5E17","例5.2.6.1":"5E17","5.2例题6.1":"5E17","例题5.2.6.1":"5E17","5.2典型例6.1":"5E17","典型例5.2.6.1":"5E17","5.2例6":"5E17","例5.2.6":"5E17","5.2例题6":"5E17","例题5.2.6":"5E17","5.2典型例6":"5E17","典型例5.2.6":"5E17","5.2例6(2)":"5E18","例5.2.6(2)":"5E18","5.2例题6(2)":"5E18","例题5.2.6(2)":"5E18","5.2典型例6(2)":"5E18","典型例5.2.6(2)":"5E18","5.2例6.2":"5E18","例5.2.6.2":"5E18","5.2例题6.2":"5E18","例题5.2.6.2":"5E18","5.2典型例6.2":"5E18","典型例5.2.6.2":"5E18","5.2例7":"5E19","例5.2.7":"5E19","5.2例题7":"5E19","例题5.2.7":"5E19","5.2典型例7":"5E19","典型例5.2.7":"5E19","5.2例8":"5E20","例5.2.8":"5E20","5.2例题8":"5E20","例题5.2.8":"5E20","5.2典型例8":"5E20","典型例5.2.8":"5E20","5.2.1(1)":"5Q9","5.2第1题(1)":"5Q9","5.2第1(1)":"5Q9","习题5.2.1(1)":"5Q9","习题5.2第1题(1)":"5Q9","习题5.2第1(1)":"5Q9","5.2习题1(1)":"5Q9","5.2习题第1题(1)":"5Q9","习题5.2":"5Q9","5.2.1.1":"5Q9","5.2第1题.1":"5Q9","5.2第1.1":"5Q9","习题5.2.1.1":"5Q9","习题5.2第1题.1":"5Q9","习题5.2第1.1":"5Q9","5.2习题1.1":"5Q9","5.2习题第1题.1":"5Q9","5.2.1":"5Q9","5.2第1题":"5Q9","5.2第1":"5Q9","习题5.2.1":"5Q9","习题5.2第1题":"5Q9","习题5.2第1":"5Q9","5.2习题1":"5Q9","5.2习题第1题":"5Q9","5.2.1(2)":"5Q10","5.2第1题(2)":"5Q10","5.2第1(2)":"5Q10","习题5.2.1(2)":"5Q10","习题5.2第1题(2)":"5Q10","习题5.2第1(2)":"5Q10","5.2习题1(2)":"5Q10","5.2习题第1题(2)":"5Q10","5.2.1.2":"5Q10","5.2第1题.2":"5Q10","5.2第1.2":"5Q10","习题5.2.1.2":"5Q10","习题5.2第1题.2":"5Q10","习题5.2第1.2":"5Q10","5.2习题1.2":"5Q10","5.2习题第1题.2":"5Q10","5.2.1(3)":"5Q11","5.2第1题(3)":"5Q11","5.2第1(3)":"5Q11","习题5.2.1(3)":"5Q11","习题5.2第1题(3)":"5Q11","习题5.2第1(3)":"5Q11","5.2习题1(3)":"5Q11","5.2习题第1题(3)":"5Q11","5.2.1.3":"5Q11","5.2第1题.3":"5Q11","5.2第1.3":"5Q11","习题5.2.1.3":"5Q11","习题5.2第1题.3":"5Q11","习题5.2第1.3":"5Q11","5.2习题1.3":"5Q11","5.2习题第1题.3":"5Q11","5.2.2":"5Q12","5.2第2题":"5Q12","5.2第2":"5Q12","习题5.2.2":"5Q12","习题5.2第2题":"5Q12","习题5.2第2":"5Q12","5.2习题2":"5Q12","5.2习题第2题":"5Q12","5.2.3":"5Q13","5.2第3题":"5Q13","5.2第3":"5Q13","习题5.2.3":"5Q13","习题5.2第3题":"5Q13","习题5.2第3":"5Q13","5.2习题3":"5Q13","5.2习题第3题":"5Q13","5.2.4(1)":"5Q14","5.2第4题(1)":"5Q14","5.2第4(1)":"5Q14","习题5.2.4(1)":"5Q14","习题5.2第4题(1)":"5Q14","习题5.2第4(1)":"5Q14","5.2习题4(1)":"5Q14","5.2习题第4题(1)":"5Q14","5.2.4.1":"5Q14","5.2第4题.1":"5Q14","5.2第4.1":"5Q14","习题5.2.4.1":"5Q14","习题5.2第4题.1":"5Q14","习题5.2第4.1":"5Q14","5.2习题4.1":"5Q14","5.2习题第4题.1":"5Q14","5.2.4":"5Q14","5.2第4题":"5Q14","5.2第4":"5Q14","习题5.2.4":"5Q14","习题5.2第4题":"5Q14","习题5.2第4":"5Q14","5.2习题4":"5Q14","5.2习题第4题":"5Q14","5.2.4(2)":"5Q15","5.2第4题(2)":"5Q15","5.2第4(2)":"5Q15","习题5.2.4(2)":"5Q15","习题5.2第4题(2)":"5Q15","习题5.2第4(2)":"5Q15","5.2习题4(2)":"5Q15","5.2习题第4题(2)":"5Q15","5.2.4.2":"5Q15","5.2第4题.2":"5Q15","5.2第4.2":"5Q15","习题5.2.4.2":"5Q15","习题5.2第4题.2":"5Q15","习题5.2第4.2":"5Q15","5.2习题4.2":"5Q15","5.2习题第4题.2":"5Q15","5.2.5":"5Q16","5.2第5题":"5Q16","5.2第5":"5Q16","习题5.2.5":"5Q16","习题5.2第5题":"5Q16","习题5.2第5":"5Q16","5.2习题5":"5Q16","5.2习题第5题":"5Q16","5.2.6":"5Q17","5.2第6题":"5Q17","5.2第6":"5Q17","习题5.2.6":"5Q17","习题5.2第6题":"5Q17","习题5.2第6":"5Q17","5.2习题6":"5Q17","5.2习题第6题":"5Q17","5.2.7":"5Q18","5.2第7题":"5Q18","5.2第7":"5Q18","习题5.2.7":"5Q18","习题5.2第7题":"5Q18","习题5.2第7":"5Q18","5.2习题7":"5Q18","5.2习题第7题":"5Q18","5.2.8":"5Q19","5.2第8题":"5Q19","5.2第8":"5Q19","习题5.2.8":"5Q19","习题5.2第8题":"5Q19","习题5.2第8":"5Q19","5.2习题8":"5Q19","5.2习题第8题":"5Q19","5.3":"5K13","广义逆矩阵":"5K13","第五章第3节":"5K13","第五章第三节":"5K13","第5章第3节":"5K13","第5章第三节":"5K13","矩阵的相抵与相似第3节":"5K13","矩阵的相抵与相似第三节":"5K13","矩阵相似第3节":"5K13","矩阵相似第三节":"5K13","5.3例1":"5E21","例5.3.1":"5E21","5.3例题1":"5E21","例题5.3.1":"5E21","5.3典型例1":"5E21","典型例5.3.1":"5E21","5.3例2":"5E22","例5.3.2":"5E22","5.3例题2":"5E22","例题5.3.2":"5E22","5.3典型例2":"5E22","典型例5.3.2":"5E22","5.3例3":"5E23","例5.3.3":"5E23","5.3例题3":"5E23","例题5.3.3":"5E23","5.3典型例3":"5E23","典型例5.3.3":"5E23","5.3例4":"5E24","例5.3.4":"5E24","5.3例题4":"5E24","例题5.3.4":"5E24","5.3典型例4":"5E24","典型例5.3.4":"5E24","5.3例5":"5E25","例5.3.5":"5E25","5.3例题5":"5E25","例题5.3.5":"5E25","5.3典型例5":"5E25","典型例5.3.5":"5E25","5.3例6":"5E26","例5.3.6":"5E26","5.3例题6":"5E26","例题5.3.6":"5E26","5.3典型例6":"5E26","典型例5.3.6":"5E26","5.3例7":"5E27","例5.3.7":"5E27","5.3例题7":"5E27","例题5.3.7":"5E27","5.3典型例7":"5E27","典型例5.3.7":"5E27","5.3例8":"5E28","例5.3.8":"5E28","5.3例题8":"5E28","例题5.3.8":"5E28","5.3典型例8":"5E28","典型例5.3.8":"5E28","5.3例9":"5E29","例5.3.9":"5E29","5.3例题9":"5E29","例题5.3.9":"5E29","5.3典型例9":"5E29","典型例5.3.9":"5E29","5.3.1":"5Q20","5.3第1题":"5Q20","5.3第1":"5Q20","习题5.3.1":"5Q20","习题5.3第1题":"5Q20","习题5.3第1":"5Q20","5.3习题1":"5Q20","5.3习题第1题":"5Q20","习题5.3":"5Q20","5.3.2":"5Q21","5.3第2题":"5Q21","5.3第2":"5Q21","习题5.3.2":"5Q21","习题5.3第2题":"5Q21","习题5.3第2":"5Q21","5.3习题2":"5Q21","5.3习题第2题":"5Q21","5.3.3":"5Q22","5.3第3题":"5Q22","5.3第3":"5Q22","习题5.3.3":"5Q22","习题5.3第3题":"5Q22","习题5.3第3":"5Q22","5.3习题3":"5Q22","5.3习题第3题":"5Q22","5.3.4":"5Q23","5.3第4题":"5Q23","5.3第4":"5Q23","习题5.3.4":"5Q23","习题5.3第4题":"5Q23","习题5.3第4":"5Q23","5.3习题4":"5Q23","5.3习题第4题":"5Q23","5.3.5(1)":"5Q24","5.3第5题(1)":"5Q24","5.3第5(1)":"5Q24","习题5.3.5(1)":"5Q24","习题5.3第5题(1)":"5Q24","习题5.3第5(1)":"5Q24","5.3习题5(1)":"5Q24","5.3习题第5题(1)":"5Q24","5.3.5.1":"5Q24","5.3第5题.1":"5Q24","5.3第5.1":"5Q24","习题5.3.5.1":"5Q24","习题5.3第5题.1":"5Q24","习题5.3第5.1":"5Q24","5.3习题5.1":"5Q24","5.3习题第5题.1":"5Q24","5.3.5":"5Q24","5.3第5题":"5Q24","5.3第5":"5Q24","习题5.3.5":"5Q24","习题5.3第5题":"5Q24","习题5.3第5":"5Q24","5.3习题5":"5Q24","5.3习题第5题":"5Q24","5.3.5(2)":"5Q25","5.3第5题(2)":"5Q25","5.3第5(2)":"5Q25","习题5.3.5(2)":"5Q25","习题5.3第5题(2)":"5Q25","习题5.3第5(2)":"5Q25","5.3习题5(2)":"5Q25","5.3习题第5题(2)":"5Q25","5.3.5.2":"5Q25","5.3第5题.2":"5Q25","5.3第5.2":"5Q25","习题5.3.5.2":"5Q25","习题5.3第5题.2":"5Q25","习题5.3第5.2":"5Q25","5.3习题5.2":"5Q25","5.3习题第5题.2":"5Q25","5.3.5(3)":"5Q26","5.3第5题(3)":"5Q26","5.3第5(3)":"5Q26","习题5.3.5(3)":"5Q26","习题5.3第5题(3)":"5Q26","习题5.3第5(3)":"5Q26","5.3习题5(3)":"5Q26","5.3习题第5题(3)":"5Q26","5.3.5.3":"5Q26","5.3第5题.3":"5Q26","5.3第5.3":"5Q26","习题5.3.5.3":"5Q26","习题5.3第5题.3":"5Q26","习题5.3第5.3":"5Q26","5.3习题5.3":"5Q26","5.3习题第5题.3":"5Q26","5.3.6":"5Q27","5.3第6题":"5Q27","5.3第6":"5Q27","习题5.3.6":"5Q27","习题5.3第6题":"5Q27","习题5.3第6":"5Q27","5.3习题6":"5Q27","5.3习题第6题":"5Q27","5.3.7":"5Q28","5.3第7题":"5Q28","5.3第7":"5Q28","习题5.3.7":"5Q28","习题5.3第7题":"5Q28","习题5.3第7":"5Q28","5.3习题7":"5Q28","5.3习题第7题":"5Q28","5.3.8":"5Q29","5.3第8题":"5Q29","5.3第8":"5Q29","习题5.3.8":"5Q29","习题5.3第8题":"5Q29","习题5.3第8":"5Q29","5.3习题8":"5Q29","5.3习题第8题":"5Q29","5.3.9":"5Q30","5.3第9题":"5Q30","5.3第9":"5Q30","习题5.3.9":"5Q30","习题5.3第9题":"5Q30","习题5.3第9":"5Q30","5.3习题9":"5Q30","5.3习题第9题":"5Q30","5.3.10":"5Q31","5.3第10题":"5Q31","5.3第10":"5Q31","习题5.3.10":"5Q31","习题5.3第10题":"5Q31","习题5.3第10":"5Q31","5.3习题10":"5Q31","5.3习题第10题":"5Q31","5.3.11":"5Q32","5.3第11题":"5Q32","5.3第11":"5Q32","习题5.3.11":"5Q32","习题5.3第11题":"5Q32","习题5.3第11":"5Q32","5.3习题11":"5Q32","5.3习题第11题":"5Q32","5.4":"5K21","矩阵的相似":"5K21","第五章第4节":"5K21","第五章第四节":"5K21","第5章第4节":"5K21","第5章第四节":"5K21","矩阵的相抵与相似第4节":"5K21","矩阵的相抵与相似第四节":"5K21","矩阵相似第4节":"5K21","矩阵相似第四节":"5K21","5.4例1":"5E30","例5.4.1":"5E30","5.4例题1":"5E30","例题5.4.1":"5E30","5.4典型例1":"5E30","典型例5.4.1":"5E30","5.4例2":"5E31","例5.4.2":"5E31","5.4例题2":"5E31","例题5.4.2":"5E31","5.4典型例2":"5E31","典型例5.4.2":"5E31","5.4例3":"5E32","例5.4.3":"5E32","5.4例题3":"5E32","例题5.4.3":"5E32","5.4典型例3":"5E32","典型例5.4.3":"5E32","5.4例4":"5E33","例5.4.4":"5E33","5.4例题4":"5E33","例题5.4.4":"5E33","5.4典型例4":"5E33","典型例5.4.4":"5E33","5.4例5":"5E34","例5.4.5":"5E34","5.4例题5":"5E34","例题5.4.5":"5E34","5.4典型例5":"5E34","典型例5.4.5":"5E34","5.4例6":"5E35","例5.4.6":"5E35","5.4例题6":"5E35","例题5.4.6":"5E35","5.4典型例6":"5E35","典型例5.4.6":"5E35","5.4例7(1)":"5E36","例5.4.7(1)":"5E36","5.4例题7(1)":"5E36","例题5.4.7(1)":"5E36","5.4典型例7(1)":"5E36","典型例5.4.7(1)":"5E36","5.4例7.1":"5E36","例5.4.7.1":"5E36","5.4例题7.1":"5E36","例题5.4.7.1":"5E36","5.4典型例7.1":"5E36","典型例5.4.7.1":"5E36","5.4例7":"5E36","例5.4.7":"5E36","5.4例题7":"5E36","例题5.4.7":"5E36","5.4典型例7":"5E36","典型例5.4.7":"5E36","5.4例7(2)":"5E37","例5.4.7(2)":"5E37","5.4例题7(2)":"5E37","例题5.4.7(2)":"5E37","5.4典型例7(2)":"5E37","典型例5.4.7(2)":"5E37","5.4例7.2":"5E37","例5.4.7.2":"5E37","5.4例题7.2":"5E37","例题5.4.7.2":"5E37","5.4典型例7.2":"5E37","典型例5.4.7.2":"5E37","5.4例8":"5E38","例5.4.8":"5E38","5.4例题8":"5E38","例题5.4.8":"5E38","5.4典型例8":"5E38","典型例5.4.8":"5E38","5.4例9":"5E39","例5.4.9":"5E39","5.4例题9":"5E39","例题5.4.9":"5E39","5.4典型例9":"5E39","典型例5.4.9":"5E39","5.4例10":"5E40","例5.4.10":"5E40","5.4例题10":"5E40","例题5.4.10":"5E40","5.4典型例10":"5E40","典型例5.4.10":"5E40","5.4例11":"5E41","例5.4.11":"5E41","5.4例题11":"5E41","例题5.4.11":"5E41","5.4典型例11":"5E41","典型例5.4.11":"5E41","5.4例12":"5E42","例5.4.12":"5E42","5.4例题12":"5E42","例题5.4.12":"5E42","5.4典型例12":"5E42","典型例5.4.12":"5E42","5.4例13":"5E43","例5.4.13":"5E43","5.4例题13":"5E43","例题5.4.13":"5E43","5.4典型例13":"5E43","典型例5.4.13":"5E43","5.4.1":"5Q33","5.4第1题":"5Q33","5.4第1":"5Q33","习题5.4.1":"5Q33","习题5.4第1题":"5Q33","习题5.4第1":"5Q33","5.4习题1":"5Q33","5.4习题第1题":"5Q33","习题5.4":"5Q33","5.4.2":"5Q34","5.4第2题":"5Q34","5.4第2":"5Q34","习题5.4.2":"5Q34","习题5.4第2题":"5Q34","习题5.4第2":"5Q34","5.4习题2":"5Q34","5.4习题第2题":"5Q34","5.4.3":"5Q35","5.4第3题":"5Q35","5.4第3":"5Q35","习题5.4.3":"5Q35","习题5.4第3题":"5Q35","习题5.4第3":"5Q35","5.4习题3":"5Q35","5.4习题第3题":"5Q35","5.4.4":"5Q36","5.4第4题":"5Q36","5.4第4":"5Q36","习题5.4.4":"5Q36","习题5.4第4题":"5Q36","习题5.4第4":"5Q36","5.4习题4":"5Q36","5.4习题第4题":"5Q36","5.4.5":"5Q37","5.4第5题":"5Q37","5.4第5":"5Q37","习题5.4.5":"5Q37","习题5.4第5题":"5Q37","习题5.4第5":"5Q37","5.4习题5":"5Q37","5.4习题第5题":"5Q37","5.4.6":"5Q38","5.4第6题":"5Q38","5.4第6":"5Q38","习题5.4.6":"5Q38","习题5.4第6题":"5Q38","习题5.4第6":"5Q38","5.4习题6":"5Q38","5.4习题第6题":"5Q38","5.4.7":"5Q39","5.4第7题":"5Q39","5.4第7":"5Q39","习题5.4.7":"5Q39","习题5.4第7题":"5Q39","习题5.4第7":"5Q39","5.4习题7":"5Q39","5.4习题第7题":"5Q39","5.4.8":"5Q40","5.4第8题":"5Q40","5.4第8":"5Q40","习题5.4.8":"5Q40","习题5.4第8题":"5Q40","习题5.4第8":"5Q40","5.4习题8":"5Q40","5.4习题第8题":"5Q40","5.4.9":"5Q41","5.4第9题":"5Q41","5.4第9":"5Q41","习题5.4.9":"5Q41","习题5.4第9题":"5Q41","习题5.4第9":"5Q41","5.4习题9":"5Q41","5.4习题第9题":"5Q41","5.4.10":"5Q42","5.4第10题":"5Q42","5.4第10":"5Q42","习题5.4.10":"5Q42","习题5.4第10题":"5Q42","习题5.4第10":"5Q42","5.4习题10":"5Q42","5.4习题第10题":"5Q42","5.4.11":"5Q43","5.4第11题":"5Q43","5.4第11":"5Q43","习题5.4.11":"5Q43","习题5.4第11题":"5Q43","习题5.4第11":"5Q43","5.4习题11":"5Q43","5.4习题第11题":"5Q43","5.4.12":"5Q44","5.4第12题":"5Q44","5.4第12":"5Q44","习题5.4.12":"5Q44","习题5.4第12题":"5Q44","习题5.4第12":"5Q44","5.4习题12":"5Q44","5.4习题第12题":"5Q44","5.5":"5K27","矩阵的特征值和特征向量":"5K27","第五章第5节":"5K27","第五章第五节":"5K27","第5章第5节":"5K27","第5章第五节":"5K27","矩阵的相抵与相似第5节":"5K27","矩阵的相抵与相似第五节":"5K27","矩阵相似第5节":"5K27","矩阵相似第五节":"5K27","5.5例1":"5E44","例5.5.1":"5E44","5.5例题1":"5E44","例题5.5.1":"5E44","5.5典型例1":"5E44","典型例5.5.1":"5E44","5.5例2":"5E45","例5.5.2":"5E45","5.5例题2":"5E45","例题5.5.2":"5E45","5.5典型例2":"5E45","典型例5.5.2":"5E45","5.5例3":"5E46","例5.5.3":"5E46","5.5例题3":"5E46","例题5.5.3":"5E46","5.5典型例3":"5E46","典型例5.5.3":"5E46","5.5例4":"5E47","例5.5.4":"5E47","5.5例题4":"5E47","例题5.5.4":"5E47","5.5典型例4":"5E47","典型例5.5.4":"5E47","5.5例5":"5E48","例5.5.5":"5E48","5.5例题5":"5E48","例题5.5.5":"5E48","5.5典型例5":"5E48","典型例5.5.5":"5E48","5.5例6(1)":"5E49","例5.5.6(1)":"5E49","5.5例题6(1)":"5E49","例题5.5.6(1)":"5E49","5.5典型例6(1)":"5E49","典型例5.5.6(1)":"5E49","5.5例6.1":"5E49","例5.5.6.1":"5E49","5.5例题6.1":"5E49","例题5.5.6.1":"5E49","5.5典型例6.1":"5E49","典型例5.5.6.1":"5E49","5.5例6":"5E49","例5.5.6":"5E49","5.5例题6":"5E49","例题5.5.6":"5E49","5.5典型例6":"5E49","典型例5.5.6":"5E49","5.5例6(2)":"5E50","例5.5.6(2)":"5E50","5.5例题6(2)":"5E50","例题5.5.6(2)":"5E50","5.5典型例6(2)":"5E50","典型例5.5.6(2)":"5E50","5.5例6.2":"5E50","例5.5.6.2":"5E50","5.5例题6.2":"5E50","例题5.5.6.2":"5E50","5.5典型例6.2":"5E50","典型例5.5.6.2":"5E50","5.5例7":"5E51","例5.5.7":"5E51","5.5例题7":"5E51","例题5.5.7":"5E51","5.5典型例7":"5E51","典型例5.5.7":"5E51","5.5例8(1)":"5E52","例5.5.8(1)":"5E52","5.5例题8(1)":"5E52","例题5.5.8(1)":"5E52","5.5典型例8(1)":"5E52","典型例5.5.8(1)":"5E52","5.5例8.1":"5E52","例5.5.8.1":"5E52","5.5例题8.1":"5E52","例题5.5.8.1":"5E52","5.5典型例8.1":"5E52","典型例5.5.8.1":"5E52","5.5例8":"5E52","例5.5.8":"5E52","5.5例题8":"5E52","例题5.5.8":"5E52","5.5典型例8":"5E52","典型例5.5.8":"5E52","5.5例8(2)":"5E53","例5.5.8(2)":"5E53","5.5例题8(2)":"5E53","例题5.5.8(2)":"5E53","5.5典型例8(2)":"5E53","典型例5.5.8(2)":"5E53","5.5例8.2":"5E53","例5.5.8.2":"5E53","5.5例题8.2":"5E53","例题5.5.8.2":"5E53","5.5典型例8.2":"5E53","典型例5.5.8.2":"5E53","5.5例8(3)":"5E54","例5.5.8(3)":"5E54","5.5例题8(3)":"5E54","例题5.5.8(3)":"5E54","5.5典型例8(3)":"5E54","典型例5.5.8(3)":"5E54","5.5例8.3":"5E54","例5.5.8.3":"5E54","5.5例题8.3":"5E54","例题5.5.8.3":"5E54","5.5典型例8.3":"5E54","典型例5.5.8.3":"5E54","5.5例9(1)":"5E55","例5.5.9(1)":"5E55","5.5例题9(1)":"5E55","例题5.5.9(1)":"5E55","5.5典型例9(1)":"5E55","典型例5.5.9(1)":"5E55","5.5例9.1":"5E55","例5.5.9.1":"5E55","5.5例题9.1":"5E55","例题5.5.9.1":"5E55","5.5典型例9.1":"5E55","典型例5.5.9.1":"5E55","5.5例9":"5E55","例5.5.9":"5E55","5.5例题9":"5E55","例题5.5.9":"5E55","5.5典型例9":"5E55","典型例5.5.9":"5E55","5.5例9(2)":"5E56","例5.5.9(2)":"5E56","5.5例题9(2)":"5E56","例题5.5.9(2)":"5E56","5.5典型例9(2)":"5E56","典型例5.5.9(2)":"5E56","5.5例9.2":"5E56","例5.5.9.2":"5E56","5.5例题9.2":"5E56","例题5.5.9.2":"5E56","5.5典型例9.2":"5E56","典型例5.5.9.2":"5E56","5.5例10":"5E57","例5.5.10":"5E57","5.5例题10":"5E57","例题5.5.10":"5E57","5.5典型例10":"5E57","典型例5.5.10":"5E57","5.5例11":"5E58","例5.5.11":"5E58","5.5例题11":"5E58","例题5.5.11":"5E58","5.5典型例11":"5E58","典型例5.5.11":"5E58","5.5例12":"5E59","例5.5.12":"5E59","5.5例题12":"5E59","例题5.5.12":"5E59","5.5典型例12":"5E59","典型例5.5.12":"5E59","5.5例13":"5E60","例5.5.13":"5E60","5.5例题13":"5E60","例题5.5.13":"5E60","5.5典型例13":"5E60","典型例5.5.13":"5E60","5.5例14":"5E61","例5.5.14":"5E61","5.5例题14":"5E61","例题5.5.14":"5E61","5.5典型例14":"5E61","典型例5.5.14":"5E61","5.5例15":"5E62","例5.5.15":"5E62","5.5例题15":"5E62","例题5.5.15":"5E62","5.5典型例15":"5E62","典型例5.5.15":"5E62","5.5.1(1)":"5Q45","5.5第1题(1)":"5Q45","5.5第1(1)":"5Q45","习题5.5.1(1)":"5Q45","习题5.5第1题(1)":"5Q45","习题5.5第1(1)":"5Q45","5.5习题1(1)":"5Q45","5.5习题第1题(1)":"5Q45","习题5.5":"5Q45","5.5.1.1":"5Q45","5.5第1题.1":"5Q45","5.5第1.1":"5Q45","习题5.5.1.1":"5Q45","习题5.5第1题.1":"5Q45","习题5.5第1.1":"5Q45","5.5习题1.1":"5Q45","5.5习题第1题.1":"5Q45","5.5.1":"5Q45","5.5第1题":"5Q45","5.5第1":"5Q45","习题5.5.1":"5Q45","习题5.5第1题":"5Q45","习题5.5第1":"5Q45","5.5习题1":"5Q45","5.5习题第1题":"5Q45","5.5.1(2)":"5Q46","5.5第1题(2)":"5Q46","5.5第1(2)":"5Q46","习题5.5.1(2)":"5Q46","习题5.5第1题(2)":"5Q46","习题5.5第1(2)":"5Q46","5.5习题1(2)":"5Q46","5.5习题第1题(2)":"5Q46","5.5.1.2":"5Q46","5.5第1题.2":"5Q46","5.5第1.2":"5Q46","习题5.5.1.2":"5Q46","习题5.5第1题.2":"5Q46","习题5.5第1.2":"5Q46","5.5习题1.2":"5Q46","5.5习题第1题.2":"5Q46","5.5.1(3)":"5Q47","5.5第1题(3)":"5Q47","5.5第1(3)":"5Q47","习题5.5.1(3)":"5Q47","习题5.5第1题(3)":"5Q47","习题5.5第1(3)":"5Q47","5.5习题1(3)":"5Q47","5.5习题第1题(3)":"5Q47","5.5.1.3":"5Q47","5.5第1题.3":"5Q47","5.5第1.3":"5Q47","习题5.5.1.3":"5Q47","习题5.5第1题.3":"5Q47","习题5.5第1.3":"5Q47","5.5习题1.3":"5Q47","5.5习题第1题.3":"5Q47","5.5.1(4)":"5Q48","5.5第1题(4)":"5Q48","5.5第1(4)":"5Q48","习题5.5.1(4)":"5Q48","习题5.5第1题(4)":"5Q48","习题5.5第1(4)":"5Q48","5.5习题1(4)":"5Q48","5.5习题第1题(4)":"5Q48","5.5.1.4":"5Q48","5.5第1题.4":"5Q48","5.5第1.4":"5Q48","习题5.5.1.4":"5Q48","习题5.5第1题.4":"5Q48","习题5.5第1.4":"5Q48","5.5习题1.4":"5Q48","5.5习题第1题.4":"5Q48","5.5.1(5)":"5Q49","5.5第1题(5)":"5Q49","5.5第1(5)":"5Q49","习题5.5.1(5)":"5Q49","习题5.5第1题(5)":"5Q49","习题5.5第1(5)":"5Q49","5.5习题1(5)":"5Q49","5.5习题第1题(5)":"5Q49","5.5.1.5":"5Q49","5.5第1题.5":"5Q49","5.5第1.5":"5Q49","习题5.5.1.5":"5Q49","习题5.5第1题.5":"5Q49","习题5.5第1.5":"5Q49","5.5习题1.5":"5Q49","5.5习题第1题.5":"5Q49","5.5.2(1)":"5Q50","5.5第2题(1)":"5Q50","5.5第2(1)":"5Q50","习题5.5.2(1)":"5Q50","习题5.5第2题(1)":"5Q50","习题5.5第2(1)":"5Q50","5.5习题2(1)":"5Q50","5.5习题第2题(1)":"5Q50","5.5.2.1":"5Q50","5.5第2题.1":"5Q50","5.5第2.1":"5Q50","习题5.5.2.1":"5Q50","习题5.5第2题.1":"5Q50","习题5.5第2.1":"5Q50","5.5习题2.1":"5Q50","5.5习题第2题.1":"5Q50","5.5.2":"5Q50","5.5第2题":"5Q50","5.5第2":"5Q50","习题5.5.2":"5Q50","习题5.5第2题":"5Q50","习题5.5第2":"5Q50","5.5习题2":"5Q50","5.5习题第2题":"5Q50","5.5.2(2)":"5Q51","5.5第2题(2)":"5Q51","5.5第2(2)":"5Q51","习题5.5.2(2)":"5Q51","习题5.5第2题(2)":"5Q51","习题5.5第2(2)":"5Q51","5.5习题2(2)":"5Q51","5.5习题第2题(2)":"5Q51","5.5.2.2":"5Q51","5.5第2题.2":"5Q51","5.5第2.2":"5Q51","习题5.5.2.2":"5Q51","习题5.5第2题.2":"5Q51","习题5.5第2.2":"5Q51","5.5习题2.2":"5Q51","5.5习题第2题.2":"5Q51","5.5.3":"5Q52","5.5第3题":"5Q52","5.5第3":"5Q52","习题5.5.3":"5Q52","习题5.5第3题":"5Q52","习题5.5第3":"5Q52","5.5习题3":"5Q52","5.5习题第3题":"5Q52","5.5.4":"5Q53","5.5第4题":"5Q53","5.5第4":"5Q53","习题5.5.4":"5Q53","习题5.5第4题":"5Q53","习题5.5第4":"5Q53","5.5习题4":"5Q53","5.5习题第4题":"5Q53","5.5.5":"5Q54","5.5第5题":"5Q54","5.5第5":"5Q54","习题5.5.5":"5Q54","习题5.5第5题":"5Q54","习题5.5第5":"5Q54","5.5习题5":"5Q54","5.5习题第5题":"5Q54","5.5.6":"5Q55","5.5第6题":"5Q55","5.5第6":"5Q55","习题5.5.6":"5Q55","习题5.5第6题":"5Q55","习题5.5第6":"5Q55","5.5习题6":"5Q55","5.5习题第6题":"5Q55","5.5.7":"5Q56","5.5第7题":"5Q56","5.5第7":"5Q56","习题5.5.7":"5Q56","习题5.5第7题":"5Q56","习题5.5第7":"5Q56","5.5习题7":"5Q56","5.5习题第7题":"5Q56","5.5.8":"5Q57","5.5第8题":"5Q57","5.5第8":"5Q57","习题5.5.8":"5Q57","习题5.5第8题":"5Q57","习题5.5第8":"5Q57","5.5习题8":"5Q57","5.5习题第8题":"5Q57","5.5.9":"5Q58","5.5第9题":"5Q58","5.5第9":"5Q58","习题5.5.9":"5Q58","习题5.5第9题":"5Q58","习题5.5第9":"5Q58","5.5习题9":"5Q58","5.5习题第9题":"5Q58","5.5.10":"5Q59","5.5第10题":"5Q59","5.5第10":"5Q59","习题5.5.10":"5Q59","习题5.5第10题":"5Q59","习题5.5第10":"5Q59","5.5习题10":"5Q59","5.5习题第10题":"5Q59","5.5.11":"5Q60","5.5第11题":"5Q60","5.5第11":"5Q60","习题5.5.11":"5Q60","习题5.5第11题":"5Q60","习题5.5第11":"5Q60","5.5习题11":"5Q60","5.5习题第11题":"5Q60","5.5.12":"5Q61","5.5第12题":"5Q61","5.5第12":"5Q61","习题5.5.12":"5Q61","习题5.5第12题":"5Q61","习题5.5第12":"5Q61","5.5习题12":"5Q61","5.5习题第12题":"5Q61","5.5.13(1)":"5Q62","5.5第13题(1)":"5Q62","5.5第13(1)":"5Q62","习题5.5.13(1)":"5Q62","习题5.5第13题(1)":"5Q62","习题5.5第13(1)":"5Q62","5.5习题13(1)":"5Q62","5.5习题第13题(1)":"5Q62","5.5.13.1":"5Q62","5.5第13题.1":"5Q62","5.5第13.1":"5Q62","习题5.5.13.1":"5Q62","习题5.5第13题.1":"5Q62","习题5.5第13.1":"5Q62","5.5习题13.1":"5Q62","5.5习题第13题.1":"5Q62","5.5.13":"5Q62","5.5第13题":"5Q62","5.5第13":"5Q62","习题5.5.13":"5Q62","习题5.5第13题":"5Q62","习题5.5第13":"5Q62","5.5习题13":"5Q62","5.5习题第13题":"5Q62","5.5.13(2)":"5Q63","5.5第13题(2)":"5Q63","5.5第13(2)":"5Q63","习题5.5.13(2)":"5Q63","习题5.5第13题(2)":"5Q63","习题5.5第13(2)":"5Q63","5.5习题13(2)":"5Q63","5.5习题第13题(2)":"5Q63","5.5.13.2":"5Q63","5.5第13题.2":"5Q63","5.5第13.2":"5Q63","习题5.5.13.2":"5Q63","习题5.5第13题.2":"5Q63","习题5.5第13.2":"5Q63","5.5习题13.2":"5Q63","5.5习题第13题.2":"5Q63","5.5.14":"5Q64","5.5第14题":"5Q64","5.5第14":"5Q64","习题5.5.14":"5Q64","习题5.5第14题":"5Q64","习题5.5第14":"5Q64","5.5习题14":"5Q64","5.5习题第14题":"5Q64","5.5.15":"5Q65","5.5第15题":"5Q65","5.5第15":"5Q65","习题5.5.15":"5Q65","习题5.5第15题":"5Q65","习题5.5第15":"5Q65","5.5习题15":"5Q65","5.5习题第15题":"5Q65","5.5.16":"5Q66","5.5第16题":"5Q66","5.5第16":"5Q66","习题5.5.16":"5Q66","习题5.5第16题":"5Q66","习题5.5第16":"5Q66","5.5习题16":"5Q66","5.5习题第16题":"5Q66","5.5.17":"5Q67","5.5第17题":"5Q67","5.5第17":"5Q67","习题5.5.17":"5Q67","习题5.5第17题":"5Q67","习题5.5第17":"5Q67","5.5习题17":"5Q67","5.5习题第17题":"5Q67","5.5.18":"5Q68","5.5第18题":"5Q68","5.5第18":"5Q68","习题5.5.18":"5Q68","习题5.5第18题":"5Q68","习题5.5第18":"5Q68","5.5习题18":"5Q68","5.5习题第18题":"5Q68","5.5.19":"5Q69","5.5第19题":"5Q69","5.5第19":"5Q69","习题5.5.19":"5Q69","习题5.5第19题":"5Q69","习题5.5第19":"5Q69","5.5习题19":"5Q69","5.5习题第19题":"5Q69","5.6":"5K34","矩阵可对角化的条件":"5K34","第五章第6节":"5K34","第五章第六节":"5K34","第5章第6节":"5K34","第5章第六节":"5K34","矩阵的相抵与相似第6节":"5K34","矩阵的相抵与相似第六节":"5K34","矩阵相似第6节":"5K34","矩阵相似第六节":"5K34","5.6例1":"5E63","例5.6.1":"5E63","5.6例题1":"5E63","例题5.6.1":"5E63","5.6典型例1":"5E63","典型例5.6.1":"5E63","5.6例2":"5E64","例5.6.2":"5E64","5.6例题2":"5E64","例题5.6.2":"5E64","5.6典型例2":"5E64","典型例5.6.2":"5E64","5.6例3":"5E65","例5.6.3":"5E65","5.6例题3":"5E65","例题5.6.3":"5E65","5.6典型例3":"5E65","典型例5.6.3":"5E65","5.6例4":"5E66","例5.6.4":"5E66","5.6例题4":"5E66","例题5.6.4":"5E66","5.6典型例4":"5E66","典型例5.6.4":"5E66","5.6例5":"5E67","例5.6.5":"5E67","5.6例题5":"5E67","例题5.6.5":"5E67","5.6典型例5":"5E67","典型例5.6.5":"5E67","5.6例6":"5E68","例5.6.6":"5E68","5.6例题6":"5E68","例题5.6.6":"5E68","5.6典型例6":"5E68","典型例5.6.6":"5E68","5.6例7":"5E69","例5.6.7":"5E69","5.6例题7":"5E69","例题5.6.7":"5E69","5.6典型例7":"5E69","典型例5.6.7":"5E69","5.6例8":"5E70","例5.6.8":"5E70","5.6例题8":"5E70","例题5.6.8":"5E70","5.6典型例8":"5E70","典型例5.6.8":"5E70","5.6例9":"5E71","例5.6.9":"5E71","5.6例题9":"5E71","例题5.6.9":"5E71","5.6典型例9":"5E71","典型例5.6.9":"5E71","5.6例10":"5E72","例5.6.10":"5E72","5.6例题10":"5E72","例题5.6.10":"5E72","5.6典型例10":"5E72","典型例5.6.10":"5E72","5.6例11":"5E73","例5.6.11":"5E73","5.6例题11":"5E73","例题5.6.11":"5E73","5.6典型例11":"5E73","典型例5.6.11":"5E73","5.6例12(1)":"5E74","例5.6.12(1)":"5E74","5.6例题12(1)":"5E74","例题5.6.12(1)":"5E74","5.6典型例12(1)":"5E74","典型例5.6.12(1)":"5E74","5.6例12.1":"5E74","例5.6.12.1":"5E74","5.6例题12.1":"5E74","例题5.6.12.1":"5E74","5.6典型例12.1":"5E74","典型例5.6.12.1":"5E74","5.6例12":"5E74","例5.6.12":"5E74","5.6例题12":"5E74","例题5.6.12":"5E74","5.6典型例12":"5E74","典型例5.6.12":"5E74","5.6例12(2)":"5E75","例5.6.12(2)":"5E75","5.6例题12(2)":"5E75","例题5.6.12(2)":"5E75","5.6典型例12(2)":"5E75","典型例5.6.12(2)":"5E75","5.6例12.2":"5E75","例5.6.12.2":"5E75","5.6例题12.2":"5E75","例题5.6.12.2":"5E75","5.6典型例12.2":"5E75","典型例5.6.12.2":"5E75","5.6例13":"5E76","例5.6.13":"5E76","5.6例题13":"5E76","例题5.6.13":"5E76","5.6典型例13":"5E76","典型例5.6.13":"5E76","5.6例14":"5E77","例5.6.14":"5E77","5.6例题14":"5E77","例题5.6.14":"5E77","5.6典型例14":"5E77","典型例5.6.14":"5E77","5.6例15":"5E78","例5.6.15":"5E78","5.6例题15":"5E78","例题5.6.15":"5E78","5.6典型例15":"5E78","典型例5.6.15":"5E78","5.6例16":"5E79","例5.6.16":"5E79","5.6例题16":"5E79","例题5.6.16":"5E79","5.6典型例16":"5E79","典型例5.6.16":"5E79","5.6.1(1)":"5Q70","5.6第1题(1)":"5Q70","5.6第1(1)":"5Q70","习题5.6.1(1)":"5Q70","习题5.6第1题(1)":"5Q70","习题5.6第1(1)":"5Q70","5.6习题1(1)":"5Q70","5.6习题第1题(1)":"5Q70","习题5.6":"5Q70","5.6.1.1":"5Q70","5.6第1题.1":"5Q70","5.6第1.1":"5Q70","习题5.6.1.1":"5Q70","习题5.6第1题.1":"5Q70","习题5.6第1.1":"5Q70","5.6习题1.1":"5Q70","5.6习题第1题.1":"5Q70","5.6.1":"5Q70","5.6第1题":"5Q70","5.6第1":"5Q70","习题5.6.1":"5Q70","习题5.6第1题":"5Q70","习题5.6第1":"5Q70","5.6习题1":"5Q70","5.6习题第1题":"5Q70","5.6.1(2)":"5Q71","5.6第1题(2)":"5Q71","5.6第1(2)":"5Q71","习题5.6.1(2)":"5Q71","习题5.6第1题(2)":"5Q71","习题5.6第1(2)":"5Q71","5.6习题1(2)":"5Q71","5.6习题第1题(2)":"5Q71","5.6.1.2":"5Q71","5.6第1题.2":"5Q71","5.6第1.2":"5Q71","习题5.6.1.2":"5Q71","习题5.6第1题.2":"5Q71","习题5.6第1.2":"5Q71","5.6习题1.2":"5Q71","5.6习题第1题.2":"5Q71","5.6.1(3)":"5Q72","5.6第1题(3)":"5Q72","5.6第1(3)":"5Q72","习题5.6.1(3)":"5Q72","习题5.6第1题(3)":"5Q72","习题5.6第1(3)":"5Q72","5.6习题1(3)":"5Q72","5.6习题第1题(3)":"5Q72","5.6.1.3":"5Q72","5.6第1题.3":"5Q72","5.6第1.3":"5Q72","习题5.6.1.3":"5Q72","习题5.6第1题.3":"5Q72","习题5.6第1.3":"5Q72","5.6习题1.3":"5Q72","5.6习题第1题.3":"5Q72","5.6.1(4)":"5Q73","5.6第1题(4)":"5Q73","5.6第1(4)":"5Q73","习题5.6.1(4)":"5Q73","习题5.6第1题(4)":"5Q73","习题5.6第1(4)":"5Q73","5.6习题1(4)":"5Q73","5.6习题第1题(4)":"5Q73","5.6.1.4":"5Q73","5.6第1题.4":"5Q73","5.6第1.4":"5Q73","习题5.6.1.4":"5Q73","习题5.6第1题.4":"5Q73","习题5.6第1.4":"5Q73","5.6习题1.4":"5Q73","5.6习题第1题.4":"5Q73","5.6.1(5)":"5Q74","5.6第1题(5)":"5Q74","5.6第1(5)":"5Q74","习题5.6.1(5)":"5Q74","习题5.6第1题(5)":"5Q74","习题5.6第1(5)":"5Q74","5.6习题1(5)":"5Q74","5.6习题第1题(5)":"5Q74","5.6.1.5":"5Q74","5.6第1题.5":"5Q74","5.6第1.5":"5Q74","习题5.6.1.5":"5Q74","习题5.6第1题.5":"5Q74","习题5.6第1.5":"5Q74","5.6习题1.5":"5Q74","5.6习题第1题.5":"5Q74","5.6.1(6)":"5Q75","5.6第1题(6)":"5Q75","5.6第1(6)":"5Q75","习题5.6.1(6)":"5Q75","习题5.6第1题(6)":"5Q75","习题5.6第1(6)":"5Q75","5.6习题1(6)":"5Q75","5.6习题第1题(6)":"5Q75","5.6.1.6":"5Q75","5.6第1题.6":"5Q75","5.6第1.6":"5Q75","习题5.6.1.6":"5Q75","习题5.6第1题.6":"5Q75","习题5.6第1.6":"5Q75","5.6习题1.6":"5Q75","5.6习题第1题.6":"5Q75","5.6.1(7)":"5Q76","5.6第1题(7)":"5Q76","5.6第1(7)":"5Q76","习题5.6.1(7)":"5Q76","习题5.6第1题(7)":"5Q76","习题5.6第1(7)":"5Q76","5.6习题1(7)":"5Q76","5.6习题第1题(7)":"5Q76","5.6.1.7":"5Q76","5.6第1题.7":"5Q76","5.6第1.7":"5Q76","习题5.6.1.7":"5Q76","习题5.6第1题.7":"5Q76","习题5.6第1.7":"5Q76","5.6习题1.7":"5Q76","5.6习题第1题.7":"5Q76","5.6.2(1)":"5Q77","5.6第2题(1)":"5Q77","5.6第2(1)":"5Q77","习题5.6.2(1)":"5Q77","习题5.6第2题(1)":"5Q77","习题5.6第2(1)":"5Q77","5.6习题2(1)":"5Q77","5.6习题第2题(1)":"5Q77","5.6.2.1":"5Q77","5.6第2题.1":"5Q77","5.6第2.1":"5Q77","习题5.6.2.1":"5Q77","习题5.6第2题.1":"5Q77","习题5.6第2.1":"5Q77","5.6习题2.1":"5Q77","5.6习题第2题.1":"5Q77","5.6.2":"5Q77","5.6第2题":"5Q77","5.6第2":"5Q77","习题5.6.2":"5Q77","习题5.6第2题":"5Q77","习题5.6第2":"5Q77","5.6习题2":"5Q77","5.6习题第2题":"5Q77","5.6.2(2)":"5Q78","5.6第2题(2)":"5Q78","5.6第2(2)":"5Q78","习题5.6.2(2)":"5Q78","习题5.6第2题(2)":"5Q78","习题5.6第2(2)":"5Q78","5.6习题2(2)":"5Q78","5.6习题第2题(2)":"5Q78","5.6.2.2":"5Q78","5.6第2题.2":"5Q78","5.6第2.2":"5Q78","习题5.6.2.2":"5Q78","习题5.6第2题.2":"5Q78","习题5.6第2.2":"5Q78","5.6习题2.2":"5Q78","5.6习题第2题.2":"5Q78","5.6.3":"5Q79","5.6第3题":"5Q79","5.6第3":"5Q79","习题5.6.3":"5Q79","习题5.6第3题":"5Q79","习题5.6第3":"5Q79","5.6习题3":"5Q79","5.6习题第3题":"5Q79","5.6.4":"5Q80","5.6第4题":"5Q80","5.6第4":"5Q80","习题5.6.4":"5Q80","习题5.6第4题":"5Q80","习题5.6第4":"5Q80","5.6习题4":"5Q80","5.6习题第4题":"5Q80","5.6.5":"5Q81","5.6第5题":"5Q81","5.6第5":"5Q81","习题5.6.5":"5Q81","习题5.6第5题":"5Q81","习题5.6第5":"5Q81","5.6习题5":"5Q81","5.6习题第5题":"5Q81","5.6.6":"5Q82","5.6第6题":"5Q82","5.6第6":"5Q82","习题5.6.6":"5Q82","习题5.6第6题":"5Q82","习题5.6第6":"5Q82","5.6习题6":"5Q82","5.6习题第6题":"5Q82","5.6.7":"5Q83","5.6第7题":"5Q83","5.6第7":"5Q83","习题5.6.7":"5Q83","习题5.6第7题":"5Q83","习题5.6第7":"5Q83","5.6习题7":"5Q83","5.6习题第7题":"5Q83","5.6.8":"5Q84","5.6第8题":"5Q84","5.6第8":"5Q84","习题5.6.8":"5Q84","习题5.6第8题":"5Q84","习题5.6第8":"5Q84","5.6习题8":"5Q84","5.6习题第8题":"5Q84","5.6.9":"5Q85","5.6第9题":"5Q85","5.6第9":"5Q85","习题5.6.9":"5Q85","习题5.6第9题":"5Q85","习题5.6第9":"5Q85","5.6习题9":"5Q85","5.6习题第9题":"5Q85","5.6.10":"5Q86","5.6第10题":"5Q86","5.6第10":"5Q86","习题5.6.10":"5Q86","习题5.6第10题":"5Q86","习题5.6第10":"5Q86","5.6习题10":"5Q86","5.6习题第10题":"5Q86","5.6.11":"5Q87","5.6第11题":"5Q87","5.6第11":"5Q87","习题5.6.11":"5Q87","习题5.6第11题":"5Q87","习题5.6第11":"5Q87","5.6习题11":"5Q87","5.6习题第11题":"5Q87","5.6.12":"5Q88","5.6第12题":"5Q88","5.6第12":"5Q88","习题5.6.12":"5Q88","习题5.6第12题":"5Q88","习题5.6第12":"5Q88","5.6习题12":"5Q88","5.6习题第12题":"5Q88","5.6.13":"5Q89","5.6第13题":"5Q89","5.6第13":"5Q89","习题5.6.13":"5Q89","习题5.6第13题":"5Q89","习题5.6第13":"5Q89","5.6习题13":"5Q89","5.6习题第13题":"5Q89","5.6.14":"5Q90","5.6第14题":"5Q90","5.6第14":"5Q90","习题5.6.14":"5Q90","习题5.6第14题":"5Q90","习题5.6第14":"5Q90","5.6习题14":"5Q90","5.6习题第14题":"5Q90","5.6.15":"5Q91","5.6第15题":"5Q91","5.6第15":"5Q91","习题5.6.15":"5Q91","习题5.6第15题":"5Q91","习题5.6第15":"5Q91","5.6习题15":"5Q91","5.6习题第15题":"5Q91","5.7":"5K39","实对称矩阵的对角化":"5K39","第五章第7节":"5K39","第五章第七节":"5K39","第5章第7节":"5K39","第5章第七节":"5K39","矩阵的相抵与相似第7节":"5K39","矩阵的相抵与相似第七节":"5K39","矩阵相似第7节":"5K39","矩阵相似第七节":"5K39","5.7例1":"5E80","例5.7.1":"5E80","5.7例题1":"5E80","例题5.7.1":"5E80","5.7典型例1":"5E80","典型例5.7.1":"5E80","5.7例2":"5E81","例5.7.2":"5E81","5.7例题2":"5E81","例题5.7.2":"5E81","5.7典型例2":"5E81","典型例5.7.2":"5E81","5.7例3":"5E82","例5.7.3":"5E82","5.7例题3":"5E82","例题5.7.3":"5E82","5.7典型例3":"5E82","典型例5.7.3":"5E82","5.7例4":"5E83","例5.7.4":"5E83","5.7例题4":"5E83","例题5.7.4":"5E83","5.7典型例4":"5E83","典型例5.7.4":"5E83","5.7例5":"5E84","例5.7.5":"5E84","5.7例题5":"5E84","例题5.7.5":"5E84","5.7典型例5":"5E84","典型例5.7.5":"5E84","5.7例6":"5E85","例5.7.6":"5E85","5.7例题6":"5E85","例题5.7.6":"5E85","5.7典型例6":"5E85","典型例5.7.6":"5E85","5.7例7":"5E86","例5.7.7":"5E86","5.7例题7":"5E86","例题5.7.7":"5E86","5.7典型例7":"5E86","典型例5.7.7":"5E86","5.7例8":"5E87","例5.7.8":"5E87","5.7例题8":"5E87","例题5.7.8":"5E87","5.7典型例8":"5E87","典型例5.7.8":"5E87","5.7例9":"5E88","例5.7.9":"5E88","5.7例题9":"5E88","例题5.7.9":"5E88","5.7典型例9":"5E88","典型例5.7.9":"5E88","5.7.1(1)":"5Q92","5.7第1题(1)":"5Q92","5.7第1(1)":"5Q92","习题5.7.1(1)":"5Q92","习题5.7第1题(1)":"5Q92","习题5.7第1(1)":"5Q92","5.7习题1(1)":"5Q92","5.7习题第1题(1)":"5Q92","习题5.7":"5Q92","5.7.1.1":"5Q92","5.7第1题.1":"5Q92","5.7第1.1":"5Q92","习题5.7.1.1":"5Q92","习题5.7第1题.1":"5Q92","习题5.7第1.1":"5Q92","5.7习题1.1":"5Q92","5.7习题第1题.1":"5Q92","5.7.1":"5Q92","5.7第1题":"5Q92","5.7第1":"5Q92","习题5.7.1":"5Q92","习题5.7第1题":"5Q92","习题5.7第1":"5Q92","5.7习题1":"5Q92","5.7习题第1题":"5Q92","5.7.1(2)":"5Q93","5.7第1题(2)":"5Q93","5.7第1(2)":"5Q93","习题5.7.1(2)":"5Q93","习题5.7第1题(2)":"5Q93","习题5.7第1(2)":"5Q93","5.7习题1(2)":"5Q93","5.7习题第1题(2)":"5Q93","5.7.1.2":"5Q93","5.7第1题.2":"5Q93","5.7第1.2":"5Q93","习题5.7.1.2":"5Q93","习题5.7第1题.2":"5Q93","习题5.7第1.2":"5Q93","5.7习题1.2":"5Q93","5.7习题第1题.2":"5Q93","5.7.1(3)":"5Q94","5.7第1题(3)":"5Q94","5.7第1(3)":"5Q94","习题5.7.1(3)":"5Q94","习题5.7第1题(3)":"5Q94","习题5.7第1(3)":"5Q94","5.7习题1(3)":"5Q94","5.7习题第1题(3)":"5Q94","5.7.1.3":"5Q94","5.7第1题.3":"5Q94","5.7第1.3":"5Q94","习题5.7.1.3":"5Q94","习题5.7第1题.3":"5Q94","习题5.7第1.3":"5Q94","5.7习题1.3":"5Q94","5.7习题第1题.3":"5Q94","5.7.1(4)":"5Q95","5.7第1题(4)":"5Q95","5.7第1(4)":"5Q95","习题5.7.1(4)":"5Q95","习题5.7第1题(4)":"5Q95","习题5.7第1(4)":"5Q95","5.7习题1(4)":"5Q95","5.7习题第1题(4)":"5Q95","5.7.1.4":"5Q95","5.7第1题.4":"5Q95","5.7第1.4":"5Q95","习题5.7.1.4":"5Q95","习题5.7第1题.4":"5Q95","习题5.7第1.4":"5Q95","5.7习题1.4":"5Q95","5.7习题第1题.4":"5Q95","5.7.2":"5Q96","5.7第2题":"5Q96","5.7第2":"5Q96","习题5.7.2":"5Q96","习题5.7第2题":"5Q96","习题5.7第2":"5Q96","5.7习题2":"5Q96","5.7习题第2题":"5Q96","5.7.3":"5Q97","5.7第3题":"5Q97","5.7第3":"5Q97","习题5.7.3":"5Q97","习题5.7第3题":"5Q97","习题5.7第3":"5Q97","5.7习题3":"5Q97","5.7习题第3题":"5Q97","5.7.4":"5Q98","5.7第4题":"5Q98","5.7第4":"5Q98","习题5.7.4":"5Q98","习题5.7第4题":"5Q98","习题5.7第4":"5Q98","5.7习题4":"5Q98","5.7习题第4题":"5Q98","5.7.5":"5Q99","5.7第5题":"5Q99","5.7第5":"5Q99","习题5.7.5":"5Q99","习题5.7第5题":"5Q99","习题5.7第5":"5Q99","5.7习题5":"5Q99","5.7习题第5题":"5Q99","5.7.6":"5Q100","5.7第6题":"5Q100","5.7第6":"5Q100","习题5.7.6":"5Q100","习题5.7第6题":"5Q100","习题5.7第6":"5Q100","5.7习题6":"5Q100","5.7习题第6题":"5Q100","5.7.7":"5Q101","5.7第7题":"5Q101","5.7第7":"5Q101","习题5.7.7":"5Q101","习题5.7第7题":"5Q101","习题5.7第7":"5Q101","5.7习题7":"5Q101","5.7习题第7题":"5Q101","5.7.8":"5Q102","5.7第8题":"5Q102","5.7第8":"5Q102","习题5.7.8":"5Q102","习题5.7第8题":"5Q102","习题5.7第8":"5Q102","5.7习题8":"5Q102","5.7习题第8题":"5Q102","5.7.9":"5Q103","5.7第9题":"5Q103","5.7第9":"5Q103","习题5.7.9":"5Q103","习题5.7第9题":"5Q103","习题5.7第9":"5Q103","5.7习题9":"5Q103","5.7习题第9题":"5Q103","5.7.10":"5Q104","5.7第10题":"5Q104","5.7第10":"5Q104","习题5.7.10":"5Q104","习题5.7第10题":"5Q104","习题5.7第10":"5Q104","5.7习题10":"5Q104","5.7习题第10题":"5Q104","补充题五":"5Q105","补充题五1":"5Q105","补充题五第1题":"5Q105","补充题五.1":"5Q105","第五章补充题":"5Q105","第五章补充题1":"5Q105","第五章补充题第1题":"5Q105","第五章补充题.1":"5Q105","第5章补充题":"5Q105","第5章补充题1":"5Q105","第5章补充题第1题":"5Q105","第5章补充题.1":"5Q105","矩阵相似补充题":"5Q105","矩阵相似补充题1":"5Q105","矩阵相似补充题第1题":"5Q105","矩阵相似补充题.1":"5Q105","第五章补充题五":"5Q105","第五章补充题五1":"5Q105","第五章补充题五第1题":"5Q105","第五章补充题五.1":"5Q105","补充题五2(1)":"5Q106","补充题五第2题(1)":"5Q106","补充题五.2(1)":"5Q106","补充题五2.1":"5Q106","补充题五第2题.1":"5Q106","补充题五.2.1":"5Q106","补充题五2":"5Q106","补充题五第2题":"5Q106","补充题五.2":"5Q106","第五章补充题2(1)":"5Q106","第五章补充题第2题(1)":"5Q106","第五章补充题.2(1)":"5Q106","第五章补充题2.1":"5Q106","第五章补充题第2题.1":"5Q106","第五章补充题.2.1":"5Q106","第五章补充题2":"5Q106","第五章补充题第2题":"5Q106","第五章补充题.2":"5Q106","第5章补充题2(1)":"5Q106","第5章补充题第2题(1)":"5Q106","第5章补充题.2(1)":"5Q106","第5章补充题2.1":"5Q106","第5章补充题第2题.1":"5Q106","第5章补充题.2.1":"5Q106","第5章补充题2":"5Q106","第5章补充题第2题":"5Q106","第5章补充题.2":"5Q106","矩阵相似补充题2(1)":"5Q106","矩阵相似补充题第2题(1)":"5Q106","矩阵相似补充题.2(1)":"5Q106","矩阵相似补充题2.1":"5Q106","矩阵相似补充题第2题.1":"5Q106","矩阵相似补充题.2.1":"5Q106","矩阵相似补充题2":"5Q106","矩阵相似补充题第2题":"5Q106","矩阵相似补充题.2":"5Q106","第五章补充题五2(1)":"5Q106","第五章补充题五第2题(1)":"5Q106","第五章补充题五.2(1)":"5Q106","第五章补充题五2.1":"5Q106","第五章补充题五第2题.1":"5Q106","第五章补充题五.2.1":"5Q106","第五章补充题五2":"5Q106","第五章补充题五第2题":"5Q106","第五章补充题五.2":"5Q106","补充题五2(2)":"5Q107","补充题五第2题(2)":"5Q107","补充题五.2(2)":"5Q107","补充题五2.2":"5Q107","补充题五第2题.2":"5Q107","补充题五.2.2":"5Q107","第五章补充题2(2)":"5Q107","第五章补充题第2题(2)":"5Q107","第五章补充题.2(2)":"5Q107","第五章补充题2.2":"5Q107","第五章补充题第2题.2":"5Q107","第五章补充题.2.2":"5Q107","第5章补充题2(2)":"5Q107","第5章补充题第2题(2)":"5Q107","第5章补充题.2(2)":"5Q107","第5章补充题2.2":"5Q107","第5章补充题第2题.2":"5Q107","第5章补充题.2.2":"5Q107","矩阵相似补充题2(2)":"5Q107","矩阵相似补充题第2题(2)":"5Q107","矩阵相似补充题.2(2)":"5Q107","矩阵相似补充题2.2":"5Q107","矩阵相似补充题第2题.2":"5Q107","矩阵相似补充题.2.2":"5Q107","第五章补充题五2(2)":"5Q107","第五章补充题五第2题(2)":"5Q107","第五章补充题五.2(2)":"5Q107","第五章补充题五2.2":"5Q107","第五章补充题五第2题.2":"5Q107","第五章补充题五.2.2":"5Q107","补充题五3":"5Q108","补充题五第3题":"5Q108","补充题五.3":"5Q108","第五章补充题3":"5Q108","第五章补充题第3题":"5Q108","第五章补充题.3":"5Q108","第5章补充题3":"5Q108","第5章补充题第3题":"5Q108","第5章补充题.3":"5Q108","矩阵相似补充题3":"5Q108","矩阵相似补充题第3题":"5Q108","矩阵相似补充题.3":"5Q108","第五章补充题五3":"5Q108","第五章补充题五第3题":"5Q108","第五章补充题五.3":"5Q108","补充题五4(1)":"5Q109","补充题五第4题(1)":"5Q109","补充题五.4(1)":"5Q109","补充题五4.1":"5Q109","补充题五第4题.1":"5Q109","补充题五.4.1":"5Q109","补充题五4":"5Q109","补充题五第4题":"5Q109","补充题五.4":"5Q109","第五章补充题4(1)":"5Q109","第五章补充题第4题(1)":"5Q109","第五章补充题.4(1)":"5Q109","第五章补充题4.1":"5Q109","第五章补充题第4题.1":"5Q109","第五章补充题.4.1":"5Q109","第五章补充题4":"5Q109","第五章补充题第4题":"5Q109","第五章补充题.4":"5Q109","第5章补充题4(1)":"5Q109","第5章补充题第4题(1)":"5Q109","第5章补充题.4(1)":"5Q109","第5章补充题4.1":"5Q109","第5章补充题第4题.1":"5Q109","第5章补充题.4.1":"5Q109","第5章补充题4":"5Q109","第5章补充题第4题":"5Q109","第5章补充题.4":"5Q109","矩阵相似补充题4(1)":"5Q109","矩阵相似补充题第4题(1)":"5Q109","矩阵相似补充题.4(1)":"5Q109","矩阵相似补充题4.1":"5Q109","矩阵相似补充题第4题.1":"5Q109","矩阵相似补充题.4.1":"5Q109","矩阵相似补充题4":"5Q109","矩阵相似补充题第4题":"5Q109","矩阵相似补充题.4":"5Q109","第五章补充题五4(1)":"5Q109","第五章补充题五第4题(1)":"5Q109","第五章补充题五.4(1)":"5Q109","第五章补充题五4.1":"5Q109","第五章补充题五第4题.1":"5Q109","第五章补充题五.4.1":"5Q109","第五章补充题五4":"5Q109","第五章补充题五第4题":"5Q109","第五章补充题五.4":"5Q109","补充题五4(2)":"5Q110","补充题五第4题(2)":"5Q110","补充题五.4(2)":"5Q110","补充题五4.2":"5Q110","补充题五第4题.2":"5Q110","补充题五.4.2":"5Q110","第五章补充题4(2)":"5Q110","第五章补充题第4题(2)":"5Q110","第五章补充题.4(2)":"5Q110","第五章补充题4.2":"5Q110","第五章补充题第4题.2":"5Q110","第五章补充题.4.2":"5Q110","第5章补充题4(2)":"5Q110","第5章补充题第4题(2)":"5Q110","第5章补充题.4(2)":"5Q110","第5章补充题4.2":"5Q110","第5章补充题第4题.2":"5Q110","第5章补充题.4.2":"5Q110","矩阵相似补充题4(2)":"5Q110","矩阵相似补充题第4题(2)":"5Q110","矩阵相似补充题.4(2)":"5Q110","矩阵相似补充题4.2":"5Q110","矩阵相似补充题第4题.2":"5Q110","矩阵相似补充题.4.2":"5Q110","第五章补充题五4(2)":"5Q110","第五章补充题五第4题(2)":"5Q110","第五章补充题五.4(2)":"5Q110","第五章补充题五4.2":"5Q110","第五章补充题五第4题.2":"5Q110","第五章补充题五.4.2":"5Q110","补充题五5":"5Q111","补充题五第5题":"5Q111","补充题五.5":"5Q111","第五章补充题5":"5Q111","第五章补充题第5题":"5Q111","第五章补充题.5":"5Q111","第5章补充题5":"5Q111","第5章补充题第5题":"5Q111","第5章补充题.5":"5Q111","矩阵相似补充题5":"5Q111","矩阵相似补充题第5题":"5Q111","矩阵相似补充题.5":"5Q111","第五章补充题五5":"5Q111","第五章补充题五第5题":"5Q111","第五章补充题五.5":"5Q111","补充题五6":"5Q112","补充题五第6题":"5Q112","补充题五.6":"5Q112","第五章补充题6":"5Q112","第五章补充题第6题":"5Q112","第五章补充题.6":"5Q112","第5章补充题6":"5Q112","第5章补充题第6题":"5Q112","第5章补充题.6":"5Q112","矩阵相似补充题6":"5Q112","矩阵相似补充题第6题":"5Q112","矩阵相似补充题.6":"5Q112","第五章补充题五6":"5Q112","第五章补充题五第6题":"5Q112","第五章补充题五.6":"5Q112","补充题五7(1)":"5Q113","补充题五第7题(1)":"5Q113","补充题五.7(1)":"5Q113","补充题五7.1":"5Q113","补充题五第7题.1":"5Q113","补充题五.7.1":"5Q113","补充题五7":"5Q113","补充题五第7题":"5Q113","补充题五.7":"5Q113","第五章补充题7(1)":"5Q113","第五章补充题第7题(1)":"5Q113","第五章补充题.7(1)":"5Q113","第五章补充题7.1":"5Q113","第五章补充题第7题.1":"5Q113","第五章补充题.7.1":"5Q113","第五章补充题7":"5Q113","第五章补充题第7题":"5Q113","第五章补充题.7":"5Q113","第5章补充题7(1)":"5Q113","第5章补充题第7题(1)":"5Q113","第5章补充题.7(1)":"5Q113","第5章补充题7.1":"5Q113","第5章补充题第7题.1":"5Q113","第5章补充题.7.1":"5Q113","第5章补充题7":"5Q113","第5章补充题第7题":"5Q113","第5章补充题.7":"5Q113","矩阵相似补充题7(1)":"5Q113","矩阵相似补充题第7题(1)":"5Q113","矩阵相似补充题.7(1)":"5Q113","矩阵相似补充题7.1":"5Q113","矩阵相似补充题第7题.1":"5Q113","矩阵相似补充题.7.1":"5Q113","矩阵相似补充题7":"5Q113","矩阵相似补充题第7题":"5Q113","矩阵相似补充题.7":"5Q113","第五章补充题五7(1)":"5Q113","第五章补充题五第7题(1)":"5Q113","第五章补充题五.7(1)":"5Q113","第五章补充题五7.1":"5Q113","第五章补充题五第7题.1":"5Q113","第五章补充题五.7.1":"5Q113","第五章补充题五7":"5Q113","第五章补充题五第7题":"5Q113","第五章补充题五.7":"5Q113","补充题五7(2)":"5Q114","补充题五第7题(2)":"5Q114","补充题五.7(2)":"5Q114","补充题五7.2":"5Q114","补充题五第7题.2":"5Q114","补充题五.7.2":"5Q114","第五章补充题7(2)":"5Q114","第五章补充题第7题(2)":"5Q114","第五章补充题.7(2)":"5Q114","第五章补充题7.2":"5Q114","第五章补充题第7题.2":"5Q114","第五章补充题.7.2":"5Q114","第5章补充题7(2)":"5Q114","第5章补充题第7题(2)":"5Q114","第5章补充题.7(2)":"5Q114","第5章补充题7.2":"5Q114","第5章补充题第7题.2":"5Q114","第5章补充题.7.2":"5Q114","矩阵相似补充题7(2)":"5Q114","矩阵相似补充题第7题(2)":"5Q114","矩阵相似补充题.7(2)":"5Q114","矩阵相似补充题7.2":"5Q114","矩阵相似补充题第7题.2":"5Q114","矩阵相似补充题.7.2":"5Q114","第五章补充题五7(2)":"5Q114","第五章补充题五第7题(2)":"5Q114","第五章补充题五.7(2)":"5Q114","第五章补充题五7.2":"5Q114","第五章补充题五第7题.2":"5Q114","第五章补充题五.7.2":"5Q114","补充题五8":"5Q115","补充题五第8题":"5Q115","补充题五.8":"5Q115","第五章补充题8":"5Q115","第五章补充题第8题":"5Q115","第五章补充题.8":"5Q115","第5章补充题8":"5Q115","第5章补充题第8题":"5Q115","第5章补充题.8":"5Q115","矩阵相似补充题8":"5Q115","矩阵相似补充题第8题":"5Q115","矩阵相似补充题.8":"5Q115","第五章补充题五8":"5Q115","第五章补充题五第8题":"5Q115","第五章补充题五.8":"5Q115","补充题五9":"5Q116","补充题五第9题":"5Q116","补充题五.9":"5Q116","第五章补充题9":"5Q116","第五章补充题第9题":"5Q116","第五章补充题.9":"5Q116","第5章补充题9":"5Q116","第5章补充题第9题":"5Q116","第5章补充题.9":"5Q116","矩阵相似补充题9":"5Q116","矩阵相似补充题第9题":"5Q116","矩阵相似补充题.9":"5Q116","第五章补充题五9":"5Q116","第五章补充题五第9题":"5Q116","第五章补充题五.9":"5Q116","补充题五10":"5Q117","补充题五第10题":"5Q117","补充题五.10":"5Q117","第五章补充题10":"5Q117","第五章补充题第10题":"5Q117","第五章补充题.10":"5Q117","第5章补充题10":"5Q117","第5章补充题第10题":"5Q117","第5章补充题.10":"5Q117","矩阵相似补充题10":"5Q117","矩阵相似补充题第10题":"5Q117","矩阵相似补充题.10":"5Q117","第五章补充题五10":"5Q117","第五章补充题五第10题":"5Q117","第五章补充题五.10":"5Q117","补充题五11":"5Q118","补充题五第11题":"5Q118","补充题五.11":"5Q118","第五章补充题11":"5Q118","第五章补充题第11题":"5Q118","第五章补充题.11":"5Q118","第5章补充题11":"5Q118","第5章补充题第11题":"5Q118","第5章补充题.11":"5Q118","矩阵相似补充题11":"5Q118","矩阵相似补充题第11题":"5Q118","矩阵相似补充题.11":"5Q118","第五章补充题五11":"5Q118","第五章补充题五第11题":"5Q118","第五章补充题五.11":"5Q118","补充题五12":"5Q119","补充题五第12题":"5Q119","补充题五.12":"5Q119","第五章补充题12":"5Q119","第五章补充题第12题":"5Q119","第五章补充题.12":"5Q119","第5章补充题12":"5Q119","第5章补充题第12题":"5Q119","第5章补充题.12":"5Q119","矩阵相似补充题12":"5Q119","矩阵相似补充题第12题":"5Q119","矩阵相似补充题.12":"5Q119","第五章补充题五12":"5Q119","第五章补充题五第12题":"5Q119","第五章补充题五.12":"5Q119","补充题五13":"5Q120","补充题五第13题":"5Q120","补充题五.13":"5Q120","第五章补充题13":"5Q120","第五章补充题第13题":"5Q120","第五章补充题.13":"5Q120","第5章补充题13":"5Q120","第5章补充题第13题":"5Q120","第5章补充题.13":"5Q120","矩阵相似补充题13":"5Q120","矩阵相似补充题第13题":"5Q120","矩阵相似补充题.13":"5Q120","第五章补充题五13":"5Q120","第五章补充题五第13题":"5Q120","第五章补充题五.13":"5Q120","补充题五14":"5Q121","补充题五第14题":"5Q121","补充题五.14":"5Q121","第五章补充题14":"5Q121","第五章补充题第14题":"5Q121","第五章补充题.14":"5Q121","第5章补充题14":"5Q121","第5章补充题第14题":"5Q121","第5章补充题.14":"5Q121","矩阵相似补充题14":"5Q121","矩阵相似补充题第14题":"5Q121","矩阵相似补充题.14":"5Q121","第五章补充题五14":"5Q121","第五章补充题五第14题":"5Q121","第五章补充题五.14":"5Q121","补充题五15":"5Q122","补充题五第15题":"5Q122","补充题五.15":"5Q122","第五章补充题15":"5Q122","第五章补充题第15题":"5Q122","第五章补充题.15":"5Q122","第5章补充题15":"5Q122","第5章补充题第15题":"5Q122","第5章补充题.15":"5Q122","矩阵相似补充题15":"5Q122","矩阵相似补充题第15题":"5Q122","矩阵相似补充题.15":"5Q122","第五章补充题五15":"5Q122","第五章补充题五第15题":"5Q122","第五章补充题五.15":"5Q122","补充题五16":"5Q123","补充题五第16题":"5Q123","补充题五.16":"5Q123","第五章补充题16":"5Q123","第五章补充题第16题":"5Q123","第五章补充题.16":"5Q123","第5章补充题16":"5Q123","第5章补充题第16题":"5Q123","第5章补充题.16":"5Q123","矩阵相似补充题16":"5Q123","矩阵相似补充题第16题":"5Q123","矩阵相似补充题.16":"5Q123","第五章补充题五16":"5Q123","第五章补充题五第16题":"5Q123","第五章补充题五.16":"5Q123","补充题五17":"5Q124","补充题五第17题":"5Q124","补充题五.17":"5Q124","第五章补充题17":"5Q124","第五章补充题第17题":"5Q124","第五章补充题.17":"5Q124","第5章补充题17":"5Q124","第5章补充题第17题":"5Q124","第5章补充题.17":"5Q124","矩阵相似补充题17":"5Q124","矩阵相似补充题第17题":"5Q124","矩阵相似补充题.17":"5Q124","第五章补充题五17":"5Q124","第五章补充题五第17题":"5Q124","第五章补充题五.17":"5Q124","补充题五18":"5Q125","补充题五第18题":"5Q125","补充题五.18":"5Q125","第五章补充题18":"5Q125","第五章补充题第18题":"5Q125","第五章补充题.18":"5Q125","第5章补充题18":"5Q125","第5章补充题第18题":"5Q125","第5章补充题.18":"5Q125","矩阵相似补充题18":"5Q125","矩阵相似补充题第18题":"5Q125","矩阵相似补充题.18":"5Q125","第五章补充题五18":"5Q125","第五章补充题五第18题":"5Q125","第五章补充题五.18":"5Q125","补充题五19":"5Q126","补充题五第19题":"5Q126","补充题五.19":"5Q126","第五章补充题19":"5Q126","第五章补充题第19题":"5Q126","第五章补充题.19":"5Q126","第5章补充题19":"5Q126","第5章补充题第19题":"5Q126","第5章补充题.19":"5Q126","矩阵相似补充题19":"5Q126","矩阵相似补充题第19题":"5Q126","矩阵相似补充题.19":"5Q126","第五章补充题五19":"5Q126","第五章补充题五第19题":"5Q126","第五章补充题五.19":"5Q126","补充题五20":"5Q127","补充题五第20题":"5Q127","补充题五.20":"5Q127","第五章补充题20":"5Q127","第五章补充题第20题":"5Q127","第五章补充题.20":"5Q127","第5章补充题20":"5Q127","第5章补充题第20题":"5Q127","第5章补充题.20":"5Q127","矩阵相似补充题20":"5Q127","矩阵相似补充题第20题":"5Q127","矩阵相似补充题.20":"5Q127","第五章补充题五20":"5Q127","第五章补充题五第20题":"5Q127","第五章补充题五.20":"5Q127","补充题五21":"5Q128","补充题五第21题":"5Q128","补充题五.21":"5Q128","第五章补充题21":"5Q128","第五章补充题第21题":"5Q128","第五章补充题.21":"5Q128","第5章补充题21":"5Q128","第5章补充题第21题":"5Q128","第5章补充题.21":"5Q128","矩阵相似补充题21":"5Q128","矩阵相似补充题第21题":"5Q128","矩阵相似补充题.21":"5Q128","第五章补充题五21":"5Q128","第五章补充题五第21题":"5Q128","第五章补充题五.21":"5Q128","补充题五22":"5Q129","补充题五第22题":"5Q129","补充题五.22":"5Q129","第五章补充题22":"5Q129","第五章补充题第22题":"5Q129","第五章补充题.22":"5Q129","第5章补充题22":"5Q129","第5章补充题第22题":"5Q129","第5章补充题.22":"5Q129","矩阵相似补充题22":"5Q129","矩阵相似补充题第22题":"5Q129","矩阵相似补充题.22":"5Q129","第五章补充题五22":"5Q129","第五章补充题五第22题":"5Q129","第五章补充题五.22":"5Q129","补充题五23":"5Q130","补充题五第23题":"5Q130","补充题五.23":"5Q130","第五章补充题23":"5Q130","第五章补充题第23题":"5Q130","第五章补充题.23":"5Q130","第5章补充题23":"5Q130","第5章补充题第23题":"5Q130","第5章补充题.23":"5Q130","矩阵相似补充题23":"5Q130","矩阵相似补充题第23题":"5Q130","矩阵相似补充题.23":"5Q130","第五章补充题五23":"5Q130","第五章补充题五第23题":"5Q130","第五章补充题五.23":"5Q130","补充题五24":"5Q131","补充题五第24题":"5Q131","补充题五.24":"5Q131","第五章补充题24":"5Q131","第五章补充题第24题":"5Q131","第五章补充题.24":"5Q131","第5章补充题24":"5Q131","第5章补充题第24题":"5Q131","第5章补充题.24":"5Q131","矩阵相似补充题24":"5Q131","矩阵相似补充题第24题":"5Q131","矩阵相似补充题.24":"5Q131","第五章补充题五24":"5Q131","第五章补充题五第24题":"5Q131","第五章补充题五.24":"5Q131","第五章应用":"5K50","第五章应用1":"5K50","特征值应用":"5K50","特征值应用1":"5K50","第五章应用小天地":"5K50","第五章应用小天地1":"5K50","第五章应用2":"5K51","特征值应用2":"5K51","第五章应用小天地2":"5K51","第五章应用3":"5K52","特征值应用3":"5K52","第五章应用小天地3":"5K52","第五章应用4":"5K53","特征值应用4":"5K53","第五章应用小天地4":"5K53","第五章应用5":"5K54","特征值应用5":"5K54","第五章应用小天地5":"5K54","第五章应用6":"5K55","特征值应用6":"5K55","第五章应用小天地6":"5K55","第五章":"5K1","第5章":"5K1","矩阵的相抵与相似":"5K1","第五章矩阵的相抵与相似":"5K1","相抵与相似":"5K1","等价关系":"5K1","集合的划分":"5K1","相抵":"5K8","矩阵相抵":"5K8","相抵标准形":"5K8","广义逆":"5K13","矩阵相似":"5K21","相似":"5K21","特征值":"5K27","特征向量":"5K27","特征多项式":"5K27","特征空间":"5K27","对角化":"5K34","可对角化":"5K34","实对称矩阵":"5K39","正交对角化":"5K39","谱与伴随矩阵":"5Q111","线性微分方程":"5Q125","应用小天地第五章":"5K50","投入产出":"5Q88","正交相似":"5K40","商集":"5K7","伪逆":"5K18","满秩分解":"5E14","几何重数":"5K33","代数重数":"5K33","实谱定理":"5K44","保距变换":"5Q109","圆盘定理":"5Q111","谱半径":"5Q113","主成分分析":"5K55","主成分":"5K55","稳定矩阵":"5Q115","伴随矩阵的特征值":"5Q120","微分方程组":"5Q125","矩阵指数":"5Q126","旋转矩阵":"5Q130"};
     const simID=simIdx[name]||simIdx[name.replace(/^第[五5]章(?:矩阵的相抵与相似)?/,'')];
     if(typeof simID==='string'&&simID.startsWith('5')){
       const label=(guide?'高代指导书':'丘维声高等代数')+' · '+name;
       return guide?['R0490',simID,label,'./qiu-guide.html']:['R0488',simID,label,'./qiu-algebra.html'];
     }
     const matIdx=guide?{"4.1":"4K1","矩阵的加法、数量乘法与乘法运算":"4K1","第四章第1节":"4K1","第四章第一节":"4K1","第4章第1节":"4K1","第4章第一节":"4K1","矩阵的运算第1节":"4K1","矩阵的运算第一节":"4K1","矩阵运算第1节":"4K1","矩阵运算第一节":"4K1","4.1例1":"4E1","例4.1.1":"4E1","4.1例题1":"4E1","例题4.1.1":"4E1","4.1典型例1":"4E1","典型例4.1.1":"4E1","4.1例2":"4E2","例4.1.2":"4E2","4.1例题2":"4E2","例题4.1.2":"4E2","4.1典型例2":"4E2","典型例4.1.2":"4E2","4.1例3":"4E3","例4.1.3":"4E3","4.1例题3":"4E3","例题4.1.3":"4E3","4.1典型例3":"4E3","典型例4.1.3":"4E3","4.1例4":"4E4","例4.1.4":"4E4","4.1例题4":"4E4","例题4.1.4":"4E4","4.1典型例4":"4E4","典型例4.1.4":"4E4","4.1例5":"4E5","例4.1.5":"4E5","4.1例题5":"4E5","例题4.1.5":"4E5","4.1典型例5":"4E5","典型例4.1.5":"4E5","4.1例6":"4E6","例4.1.6":"4E6","4.1例题6":"4E6","例题4.1.6":"4E6","4.1典型例6":"4E6","典型例4.1.6":"4E6","4.1例7":"4E7","例4.1.7":"4E7","4.1例题7":"4E7","例题4.1.7":"4E7","4.1典型例7":"4E7","典型例4.1.7":"4E7","4.1例8":"4E8","例4.1.8":"4E8","4.1例题8":"4E8","例题4.1.8":"4E8","4.1典型例8":"4E8","典型例4.1.8":"4E8","4.1例9":"4E9","例4.1.9":"4E9","4.1例题9":"4E9","例题4.1.9":"4E9","4.1典型例9":"4E9","典型例4.1.9":"4E9","4.1例10":"4E10","例4.1.10":"4E10","4.1例题10":"4E10","例题4.1.10":"4E10","4.1典型例10":"4E10","典型例4.1.10":"4E10","4.1例11":"4E11","例4.1.11":"4E11","4.1例题11":"4E11","例题4.1.11":"4E11","4.1典型例11":"4E11","典型例4.1.11":"4E11","4.1例12":"4E12","例4.1.12":"4E12","4.1例题12":"4E12","例题4.1.12":"4E12","4.1典型例12":"4E12","典型例4.1.12":"4E12","4.1.1":"4Q1","4.1第1题":"4Q1","4.1第1":"4Q1","习题4.1.1":"4Q1","习题4.1第1题":"4Q1","习题4.1第1":"4Q1","4.1习题1":"4Q1","4.1习题第1题":"4Q1","习题4.1":"4Q1","4.1.2":"4Q2","4.1第2题":"4Q2","4.1第2":"4Q2","习题4.1.2":"4Q2","习题4.1第2题":"4Q2","习题4.1第2":"4Q2","4.1习题2":"4Q2","4.1习题第2题":"4Q2","4.1.3(1)":"4Q3","4.1第3题(1)":"4Q3","4.1第3(1)":"4Q3","习题4.1.3(1)":"4Q3","习题4.1第3题(1)":"4Q3","习题4.1第3(1)":"4Q3","4.1习题3(1)":"4Q3","4.1习题第3题(1)":"4Q3","4.1.3.1":"4Q3","4.1第3题.1":"4Q3","4.1第3.1":"4Q3","习题4.1.3.1":"4Q3","习题4.1第3题.1":"4Q3","习题4.1第3.1":"4Q3","4.1习题3.1":"4Q3","4.1习题第3题.1":"4Q3","4.1.3":"4Q3","4.1第3题":"4Q3","4.1第3":"4Q3","习题4.1.3":"4Q3","习题4.1第3题":"4Q3","习题4.1第3":"4Q3","4.1习题3":"4Q3","4.1习题第3题":"4Q3","4.1.3(2)":"4Q4","4.1第3题(2)":"4Q4","4.1第3(2)":"4Q4","习题4.1.3(2)":"4Q4","习题4.1第3题(2)":"4Q4","习题4.1第3(2)":"4Q4","4.1习题3(2)":"4Q4","4.1习题第3题(2)":"4Q4","4.1.3.2":"4Q4","4.1第3题.2":"4Q4","4.1第3.2":"4Q4","习题4.1.3.2":"4Q4","习题4.1第3题.2":"4Q4","习题4.1第3.2":"4Q4","4.1习题3.2":"4Q4","4.1习题第3题.2":"4Q4","4.1.3(3)":"4Q5","4.1第3题(3)":"4Q5","4.1第3(3)":"4Q5","习题4.1.3(3)":"4Q5","习题4.1第3题(3)":"4Q5","习题4.1第3(3)":"4Q5","4.1习题3(3)":"4Q5","4.1习题第3题(3)":"4Q5","4.1.3.3":"4Q5","4.1第3题.3":"4Q5","4.1第3.3":"4Q5","习题4.1.3.3":"4Q5","习题4.1第3题.3":"4Q5","习题4.1第3.3":"4Q5","4.1习题3.3":"4Q5","4.1习题第3题.3":"4Q5","4.1.3(4)":"4Q6","4.1第3题(4)":"4Q6","4.1第3(4)":"4Q6","习题4.1.3(4)":"4Q6","习题4.1第3题(4)":"4Q6","习题4.1第3(4)":"4Q6","4.1习题3(4)":"4Q6","4.1习题第3题(4)":"4Q6","4.1.3.4":"4Q6","4.1第3题.4":"4Q6","4.1第3.4":"4Q6","习题4.1.3.4":"4Q6","习题4.1第3题.4":"4Q6","习题4.1第3.4":"4Q6","4.1习题3.4":"4Q6","4.1习题第3题.4":"4Q6","4.1.3(5)":"4Q7","4.1第3题(5)":"4Q7","4.1第3(5)":"4Q7","习题4.1.3(5)":"4Q7","习题4.1第3题(5)":"4Q7","习题4.1第3(5)":"4Q7","4.1习题3(5)":"4Q7","4.1习题第3题(5)":"4Q7","4.1.3.5":"4Q7","4.1第3题.5":"4Q7","4.1第3.5":"4Q7","习题4.1.3.5":"4Q7","习题4.1第3题.5":"4Q7","习题4.1第3.5":"4Q7","4.1习题3.5":"4Q7","4.1习题第3题.5":"4Q7","4.1.3(6)":"4Q8","4.1第3题(6)":"4Q8","4.1第3(6)":"4Q8","习题4.1.3(6)":"4Q8","习题4.1第3题(6)":"4Q8","习题4.1第3(6)":"4Q8","4.1习题3(6)":"4Q8","4.1习题第3题(6)":"4Q8","4.1.3.6":"4Q8","4.1第3题.6":"4Q8","4.1第3.6":"4Q8","习题4.1.3.6":"4Q8","习题4.1第3题.6":"4Q8","习题4.1第3.6":"4Q8","4.1习题3.6":"4Q8","4.1习题第3题.6":"4Q8","4.1.3(7)":"4Q9","4.1第3题(7)":"4Q9","4.1第3(7)":"4Q9","习题4.1.3(7)":"4Q9","习题4.1第3题(7)":"4Q9","习题4.1第3(7)":"4Q9","4.1习题3(7)":"4Q9","4.1习题第3题(7)":"4Q9","4.1.3.7":"4Q9","4.1第3题.7":"4Q9","4.1第3.7":"4Q9","习题4.1.3.7":"4Q9","习题4.1第3题.7":"4Q9","习题4.1第3.7":"4Q9","4.1习题3.7":"4Q9","4.1习题第3题.7":"4Q9","4.1.3(8)":"4Q10","4.1第3题(8)":"4Q10","4.1第3(8)":"4Q10","习题4.1.3(8)":"4Q10","习题4.1第3题(8)":"4Q10","习题4.1第3(8)":"4Q10","4.1习题3(8)":"4Q10","4.1习题第3题(8)":"4Q10","4.1.3.8":"4Q10","4.1第3题.8":"4Q10","4.1第3.8":"4Q10","习题4.1.3.8":"4Q10","习题4.1第3题.8":"4Q10","习题4.1第3.8":"4Q10","4.1习题3.8":"4Q10","4.1习题第3题.8":"4Q10","4.1.3(9)":"4Q11","4.1第3题(9)":"4Q11","4.1第3(9)":"4Q11","习题4.1.3(9)":"4Q11","习题4.1第3题(9)":"4Q11","习题4.1第3(9)":"4Q11","4.1习题3(9)":"4Q11","4.1习题第3题(9)":"4Q11","4.1.3.9":"4Q11","4.1第3题.9":"4Q11","4.1第3.9":"4Q11","习题4.1.3.9":"4Q11","习题4.1第3题.9":"4Q11","习题4.1第3.9":"4Q11","4.1习题3.9":"4Q11","4.1习题第3题.9":"4Q11","4.1.3(10)":"4Q12","4.1第3题(10)":"4Q12","4.1第3(10)":"4Q12","习题4.1.3(10)":"4Q12","习题4.1第3题(10)":"4Q12","习题4.1第3(10)":"4Q12","4.1习题3(10)":"4Q12","4.1习题第3题(10)":"4Q12","4.1.3.10":"4Q12","4.1第3题.10":"4Q12","4.1第3.10":"4Q12","习题4.1.3.10":"4Q12","习题4.1第3题.10":"4Q12","习题4.1第3.10":"4Q12","4.1习题3.10":"4Q12","4.1习题第3题.10":"4Q12","4.1.3(11)":"4Q13","4.1第3题(11)":"4Q13","4.1第3(11)":"4Q13","习题4.1.3(11)":"4Q13","习题4.1第3题(11)":"4Q13","习题4.1第3(11)":"4Q13","4.1习题3(11)":"4Q13","4.1习题第3题(11)":"4Q13","4.1.3.11":"4Q13","4.1第3题.11":"4Q13","4.1第3.11":"4Q13","习题4.1.3.11":"4Q13","习题4.1第3题.11":"4Q13","习题4.1第3.11":"4Q13","4.1习题3.11":"4Q13","4.1习题第3题.11":"4Q13","4.1.3(12)":"4Q14","4.1第3题(12)":"4Q14","4.1第3(12)":"4Q14","习题4.1.3(12)":"4Q14","习题4.1第3题(12)":"4Q14","习题4.1第3(12)":"4Q14","4.1习题3(12)":"4Q14","4.1习题第3题(12)":"4Q14","4.1.3.12":"4Q14","4.1第3题.12":"4Q14","4.1第3.12":"4Q14","习题4.1.3.12":"4Q14","习题4.1第3题.12":"4Q14","习题4.1第3.12":"4Q14","4.1习题3.12":"4Q14","4.1习题第3题.12":"4Q14","4.1.3(13)":"4Q15","4.1第3题(13)":"4Q15","4.1第3(13)":"4Q15","习题4.1.3(13)":"4Q15","习题4.1第3题(13)":"4Q15","习题4.1第3(13)":"4Q15","4.1习题3(13)":"4Q15","4.1习题第3题(13)":"4Q15","4.1.3.13":"4Q15","4.1第3题.13":"4Q15","4.1第3.13":"4Q15","习题4.1.3.13":"4Q15","习题4.1第3题.13":"4Q15","习题4.1第3.13":"4Q15","4.1习题3.13":"4Q15","4.1习题第3题.13":"4Q15","4.1.3(14)":"4Q16","4.1第3题(14)":"4Q16","4.1第3(14)":"4Q16","习题4.1.3(14)":"4Q16","习题4.1第3题(14)":"4Q16","习题4.1第3(14)":"4Q16","4.1习题3(14)":"4Q16","4.1习题第3题(14)":"4Q16","4.1.3.14":"4Q16","4.1第3题.14":"4Q16","4.1第3.14":"4Q16","习题4.1.3.14":"4Q16","习题4.1第3题.14":"4Q16","习题4.1第3.14":"4Q16","4.1习题3.14":"4Q16","4.1习题第3题.14":"4Q16","4.1.3(15)":"4Q17","4.1第3题(15)":"4Q17","4.1第3(15)":"4Q17","习题4.1.3(15)":"4Q17","习题4.1第3题(15)":"4Q17","习题4.1第3(15)":"4Q17","4.1习题3(15)":"4Q17","4.1习题第3题(15)":"4Q17","4.1.3.15":"4Q17","4.1第3题.15":"4Q17","4.1第3.15":"4Q17","习题4.1.3.15":"4Q17","习题4.1第3题.15":"4Q17","习题4.1第3.15":"4Q17","4.1习题3.15":"4Q17","4.1习题第3题.15":"4Q17","4.1.4":"4Q18","4.1第4题":"4Q18","4.1第4":"4Q18","习题4.1.4":"4Q18","习题4.1第4题":"4Q18","习题4.1第4":"4Q18","4.1习题4":"4Q18","4.1习题第4题":"4Q18","4.1.5":"4Q19","4.1第5题":"4Q19","4.1第5":"4Q19","习题4.1.5":"4Q19","习题4.1第5题":"4Q19","习题4.1第5":"4Q19","4.1习题5":"4Q19","4.1习题第5题":"4Q19","4.1.6(1)":"4Q20","4.1第6题(1)":"4Q20","4.1第6(1)":"4Q20","习题4.1.6(1)":"4Q20","习题4.1第6题(1)":"4Q20","习题4.1第6(1)":"4Q20","4.1习题6(1)":"4Q20","4.1习题第6题(1)":"4Q20","4.1.6.1":"4Q20","4.1第6题.1":"4Q20","4.1第6.1":"4Q20","习题4.1.6.1":"4Q20","习题4.1第6题.1":"4Q20","习题4.1第6.1":"4Q20","4.1习题6.1":"4Q20","4.1习题第6题.1":"4Q20","4.1.6":"4Q20","4.1第6题":"4Q20","4.1第6":"4Q20","习题4.1.6":"4Q20","习题4.1第6题":"4Q20","习题4.1第6":"4Q20","4.1习题6":"4Q20","4.1习题第6题":"4Q20","4.1.6(2)":"4Q21","4.1第6题(2)":"4Q21","4.1第6(2)":"4Q21","习题4.1.6(2)":"4Q21","习题4.1第6题(2)":"4Q21","习题4.1第6(2)":"4Q21","4.1习题6(2)":"4Q21","4.1习题第6题(2)":"4Q21","4.1.6.2":"4Q21","4.1第6题.2":"4Q21","4.1第6.2":"4Q21","习题4.1.6.2":"4Q21","习题4.1第6题.2":"4Q21","习题4.1第6.2":"4Q21","4.1习题6.2":"4Q21","4.1习题第6题.2":"4Q21","4.1.6(3)":"4Q22","4.1第6题(3)":"4Q22","4.1第6(3)":"4Q22","习题4.1.6(3)":"4Q22","习题4.1第6题(3)":"4Q22","习题4.1第6(3)":"4Q22","4.1习题6(3)":"4Q22","4.1习题第6题(3)":"4Q22","4.1.6.3":"4Q22","4.1第6题.3":"4Q22","4.1第6.3":"4Q22","习题4.1.6.3":"4Q22","习题4.1第6题.3":"4Q22","习题4.1第6.3":"4Q22","4.1习题6.3":"4Q22","4.1习题第6题.3":"4Q22","4.1.6(4)":"4Q23","4.1第6题(4)":"4Q23","4.1第6(4)":"4Q23","习题4.1.6(4)":"4Q23","习题4.1第6题(4)":"4Q23","习题4.1第6(4)":"4Q23","4.1习题6(4)":"4Q23","4.1习题第6题(4)":"4Q23","4.1.6.4":"4Q23","4.1第6题.4":"4Q23","4.1第6.4":"4Q23","习题4.1.6.4":"4Q23","习题4.1第6题.4":"4Q23","习题4.1第6.4":"4Q23","4.1习题6.4":"4Q23","4.1习题第6题.4":"4Q23","4.1.6(5)":"4Q24","4.1第6题(5)":"4Q24","4.1第6(5)":"4Q24","习题4.1.6(5)":"4Q24","习题4.1第6题(5)":"4Q24","习题4.1第6(5)":"4Q24","4.1习题6(5)":"4Q24","4.1习题第6题(5)":"4Q24","4.1.6.5":"4Q24","4.1第6题.5":"4Q24","4.1第6.5":"4Q24","习题4.1.6.5":"4Q24","习题4.1第6题.5":"4Q24","习题4.1第6.5":"4Q24","4.1习题6.5":"4Q24","4.1习题第6题.5":"4Q24","4.1.6(6)":"4Q25","4.1第6题(6)":"4Q25","4.1第6(6)":"4Q25","习题4.1.6(6)":"4Q25","习题4.1第6题(6)":"4Q25","习题4.1第6(6)":"4Q25","4.1习题6(6)":"4Q25","4.1习题第6题(6)":"4Q25","4.1.6.6":"4Q25","4.1第6题.6":"4Q25","4.1第6.6":"4Q25","习题4.1.6.6":"4Q25","习题4.1第6题.6":"4Q25","习题4.1第6.6":"4Q25","4.1习题6.6":"4Q25","4.1习题第6题.6":"4Q25","4.1.6(7)":"4Q26","4.1第6题(7)":"4Q26","4.1第6(7)":"4Q26","习题4.1.6(7)":"4Q26","习题4.1第6题(7)":"4Q26","习题4.1第6(7)":"4Q26","4.1习题6(7)":"4Q26","4.1习题第6题(7)":"4Q26","4.1.6.7":"4Q26","4.1第6题.7":"4Q26","4.1第6.7":"4Q26","习题4.1.6.7":"4Q26","习题4.1第6题.7":"4Q26","习题4.1第6.7":"4Q26","4.1习题6.7":"4Q26","4.1习题第6题.7":"4Q26","4.1.6(8)":"4Q27","4.1第6题(8)":"4Q27","4.1第6(8)":"4Q27","习题4.1.6(8)":"4Q27","习题4.1第6题(8)":"4Q27","习题4.1第6(8)":"4Q27","4.1习题6(8)":"4Q27","4.1习题第6题(8)":"4Q27","4.1.6.8":"4Q27","4.1第6题.8":"4Q27","4.1第6.8":"4Q27","习题4.1.6.8":"4Q27","习题4.1第6题.8":"4Q27","习题4.1第6.8":"4Q27","4.1习题6.8":"4Q27","4.1习题第6题.8":"4Q27","4.1.7":"4Q28","4.1第7题":"4Q28","4.1第7":"4Q28","习题4.1.7":"4Q28","习题4.1第7题":"4Q28","习题4.1第7":"4Q28","4.1习题7":"4Q28","4.1习题第7题":"4Q28","4.1.8":"4Q29","4.1第8题":"4Q29","4.1第8":"4Q29","习题4.1.8":"4Q29","习题4.1第8题":"4Q29","习题4.1第8":"4Q29","4.1习题8":"4Q29","4.1习题第8题":"4Q29","4.1.9":"4Q30","4.1第9题":"4Q30","4.1第9":"4Q30","习题4.1.9":"4Q30","习题4.1第9题":"4Q30","习题4.1第9":"4Q30","4.1习题9":"4Q30","4.1习题第9题":"4Q30","4.1.10(1)":"4Q31","4.1第10题(1)":"4Q31","4.1第10(1)":"4Q31","习题4.1.10(1)":"4Q31","习题4.1第10题(1)":"4Q31","习题4.1第10(1)":"4Q31","4.1习题10(1)":"4Q31","4.1习题第10题(1)":"4Q31","4.1.10.1":"4Q31","4.1第10题.1":"4Q31","4.1第10.1":"4Q31","习题4.1.10.1":"4Q31","习题4.1第10题.1":"4Q31","习题4.1第10.1":"4Q31","4.1习题10.1":"4Q31","4.1习题第10题.1":"4Q31","4.1.10":"4Q31","4.1第10题":"4Q31","4.1第10":"4Q31","习题4.1.10":"4Q31","习题4.1第10题":"4Q31","习题4.1第10":"4Q31","4.1习题10":"4Q31","4.1习题第10题":"4Q31","4.1.10(2)":"4Q32","4.1第10题(2)":"4Q32","4.1第10(2)":"4Q32","习题4.1.10(2)":"4Q32","习题4.1第10题(2)":"4Q32","习题4.1第10(2)":"4Q32","4.1习题10(2)":"4Q32","4.1习题第10题(2)":"4Q32","4.1.10.2":"4Q32","4.1第10题.2":"4Q32","4.1第10.2":"4Q32","习题4.1.10.2":"4Q32","习题4.1第10题.2":"4Q32","习题4.1第10.2":"4Q32","4.1习题10.2":"4Q32","4.1习题第10题.2":"4Q32","4.1.10(3)":"4Q33","4.1第10题(3)":"4Q33","4.1第10(3)":"4Q33","习题4.1.10(3)":"4Q33","习题4.1第10题(3)":"4Q33","习题4.1第10(3)":"4Q33","4.1习题10(3)":"4Q33","4.1习题第10题(3)":"4Q33","4.1.10.3":"4Q33","4.1第10题.3":"4Q33","4.1第10.3":"4Q33","习题4.1.10.3":"4Q33","习题4.1第10题.3":"4Q33","习题4.1第10.3":"4Q33","4.1习题10.3":"4Q33","4.1习题第10题.3":"4Q33","4.1.10(4)":"4Q34","4.1第10题(4)":"4Q34","4.1第10(4)":"4Q34","习题4.1.10(4)":"4Q34","习题4.1第10题(4)":"4Q34","习题4.1第10(4)":"4Q34","4.1习题10(4)":"4Q34","4.1习题第10题(4)":"4Q34","4.1.10.4":"4Q34","4.1第10题.4":"4Q34","4.1第10.4":"4Q34","习题4.1.10.4":"4Q34","习题4.1第10题.4":"4Q34","习题4.1第10.4":"4Q34","4.1习题10.4":"4Q34","4.1习题第10题.4":"4Q34","4.1.11":"4Q35","4.1第11题":"4Q35","4.1第11":"4Q35","习题4.1.11":"4Q35","习题4.1第11题":"4Q35","习题4.1第11":"4Q35","4.1习题11":"4Q35","4.1习题第11题":"4Q35","4.1.12":"4Q36","4.1第12题":"4Q36","4.1第12":"4Q36","习题4.1.12":"4Q36","习题4.1第12题":"4Q36","习题4.1第12":"4Q36","4.1习题12":"4Q36","4.1习题第12题":"4Q36","4.1.13":"4Q37","4.1第13题":"4Q37","4.1第13":"4Q37","习题4.1.13":"4Q37","习题4.1第13题":"4Q37","习题4.1第13":"4Q37","4.1习题13":"4Q37","4.1习题第13题":"4Q37","4.1.14":"4Q38","4.1第14题":"4Q38","4.1第14":"4Q38","习题4.1.14":"4Q38","习题4.1第14题":"4Q38","习题4.1第14":"4Q38","4.1习题14":"4Q38","4.1习题第14题":"4Q38","4.1.15(1)":"4Q39","4.1第15题(1)":"4Q39","4.1第15(1)":"4Q39","习题4.1.15(1)":"4Q39","习题4.1第15题(1)":"4Q39","习题4.1第15(1)":"4Q39","4.1习题15(1)":"4Q39","4.1习题第15题(1)":"4Q39","4.1.15.1":"4Q39","4.1第15题.1":"4Q39","4.1第15.1":"4Q39","习题4.1.15.1":"4Q39","习题4.1第15题.1":"4Q39","习题4.1第15.1":"4Q39","4.1习题15.1":"4Q39","4.1习题第15题.1":"4Q39","4.1.15":"4Q39","4.1第15题":"4Q39","4.1第15":"4Q39","习题4.1.15":"4Q39","习题4.1第15题":"4Q39","习题4.1第15":"4Q39","4.1习题15":"4Q39","4.1习题第15题":"4Q39","4.1.15(2)":"4Q40","4.1第15题(2)":"4Q40","4.1第15(2)":"4Q40","习题4.1.15(2)":"4Q40","习题4.1第15题(2)":"4Q40","习题4.1第15(2)":"4Q40","4.1习题15(2)":"4Q40","4.1习题第15题(2)":"4Q40","4.1.15.2":"4Q40","4.1第15题.2":"4Q40","4.1第15.2":"4Q40","习题4.1.15.2":"4Q40","习题4.1第15题.2":"4Q40","习题4.1第15.2":"4Q40","4.1习题15.2":"4Q40","4.1习题第15题.2":"4Q40","4.1.15(3)":"4Q41","4.1第15题(3)":"4Q41","4.1第15(3)":"4Q41","习题4.1.15(3)":"4Q41","习题4.1第15题(3)":"4Q41","习题4.1第15(3)":"4Q41","4.1习题15(3)":"4Q41","4.1习题第15题(3)":"4Q41","4.1.15.3":"4Q41","4.1第15题.3":"4Q41","4.1第15.3":"4Q41","习题4.1.15.3":"4Q41","习题4.1第15题.3":"4Q41","习题4.1第15.3":"4Q41","4.1习题15.3":"4Q41","4.1习题第15题.3":"4Q41","4.1.16":"4Q42","4.1第16题":"4Q42","4.1第16":"4Q42","习题4.1.16":"4Q42","习题4.1第16题":"4Q42","习题4.1第16":"4Q42","4.1习题16":"4Q42","4.1习题第16题":"4Q42","4.2":"4K13","特殊矩阵":"4K13","第四章第2节":"4K13","第四章第二节":"4K13","第4章第2节":"4K13","第4章第二节":"4K13","矩阵的运算第2节":"4K13","矩阵的运算第二节":"4K13","矩阵运算第2节":"4K13","矩阵运算第二节":"4K13","4.2例1":"4E13","例4.2.1":"4E13","4.2例题1":"4E13","例题4.2.1":"4E13","4.2典型例1":"4E13","典型例4.2.1":"4E13","4.2例2":"4E14","例4.2.2":"4E14","4.2例题2":"4E14","例题4.2.2":"4E14","4.2典型例2":"4E14","典型例4.2.2":"4E14","4.2例3":"4E15","例4.2.3":"4E15","4.2例题3":"4E15","例题4.2.3":"4E15","4.2典型例3":"4E15","典型例4.2.3":"4E15","4.2例4":"4E16","例4.2.4":"4E16","4.2例题4":"4E16","例题4.2.4":"4E16","4.2典型例4":"4E16","典型例4.2.4":"4E16","4.2例5":"4E17","例4.2.5":"4E17","4.2例题5":"4E17","例题4.2.5":"4E17","4.2典型例5":"4E17","典型例4.2.5":"4E17","4.2例6":"4E18","例4.2.6":"4E18","4.2例题6":"4E18","例题4.2.6":"4E18","4.2典型例6":"4E18","典型例4.2.6":"4E18","4.2例7":"4E19","例4.2.7":"4E19","4.2例题7":"4E19","例题4.2.7":"4E19","4.2典型例7":"4E19","典型例4.2.7":"4E19","4.2例8":"4E20","例4.2.8":"4E20","4.2例题8":"4E20","例题4.2.8":"4E20","4.2典型例8":"4E20","典型例4.2.8":"4E20","4.2例9(1)":"4E21","例4.2.9(1)":"4E21","4.2例题9(1)":"4E21","例题4.2.9(1)":"4E21","4.2典型例9(1)":"4E21","典型例4.2.9(1)":"4E21","4.2例9.1":"4E21","例4.2.9.1":"4E21","4.2例题9.1":"4E21","例题4.2.9.1":"4E21","4.2典型例9.1":"4E21","典型例4.2.9.1":"4E21","4.2例9":"4E21","例4.2.9":"4E21","4.2例题9":"4E21","例题4.2.9":"4E21","4.2典型例9":"4E21","典型例4.2.9":"4E21","4.2例9(2)":"4E22","例4.2.9(2)":"4E22","4.2例题9(2)":"4E22","例题4.2.9(2)":"4E22","4.2典型例9(2)":"4E22","典型例4.2.9(2)":"4E22","4.2例9.2":"4E22","例4.2.9.2":"4E22","4.2例题9.2":"4E22","例题4.2.9.2":"4E22","4.2典型例9.2":"4E22","典型例4.2.9.2":"4E22","4.2例10(1)":"4E23","例4.2.10(1)":"4E23","4.2例题10(1)":"4E23","例题4.2.10(1)":"4E23","4.2典型例10(1)":"4E23","典型例4.2.10(1)":"4E23","4.2例10.1":"4E23","例4.2.10.1":"4E23","4.2例题10.1":"4E23","例题4.2.10.1":"4E23","4.2典型例10.1":"4E23","典型例4.2.10.1":"4E23","4.2例10":"4E23","例4.2.10":"4E23","4.2例题10":"4E23","例题4.2.10":"4E23","4.2典型例10":"4E23","典型例4.2.10":"4E23","4.2例10(2)":"4E24","例4.2.10(2)":"4E24","4.2例题10(2)":"4E24","例题4.2.10(2)":"4E24","4.2典型例10(2)":"4E24","典型例4.2.10(2)":"4E24","4.2例10.2":"4E24","例4.2.10.2":"4E24","4.2例题10.2":"4E24","例题4.2.10.2":"4E24","4.2典型例10.2":"4E24","典型例4.2.10.2":"4E24","4.2例11":"4E25","例4.2.11":"4E25","4.2例题11":"4E25","例题4.2.11":"4E25","4.2典型例11":"4E25","典型例4.2.11":"4E25","4.2例12":"4E26","例4.2.12":"4E26","4.2例题12":"4E26","例题4.2.12":"4E26","4.2典型例12":"4E26","典型例4.2.12":"4E26","4.2.1":"4Q43","4.2第1题":"4Q43","4.2第1":"4Q43","习题4.2.1":"4Q43","习题4.2第1题":"4Q43","习题4.2第1":"4Q43","4.2习题1":"4Q43","4.2习题第1题":"4Q43","习题4.2":"4Q43","4.2.2":"4Q44","4.2第2题":"4Q44","4.2第2":"4Q44","习题4.2.2":"4Q44","习题4.2第2题":"4Q44","习题4.2第2":"4Q44","4.2习题2":"4Q44","4.2习题第2题":"4Q44","4.2.3":"4Q45","4.2第3题":"4Q45","4.2第3":"4Q45","习题4.2.3":"4Q45","习题4.2第3题":"4Q45","习题4.2第3":"4Q45","4.2习题3":"4Q45","4.2习题第3题":"4Q45","4.2.4":"4Q46","4.2第4题":"4Q46","4.2第4":"4Q46","习题4.2.4":"4Q46","习题4.2第4题":"4Q46","习题4.2第4":"4Q46","4.2习题4":"4Q46","4.2习题第4题":"4Q46","4.2.5":"4Q47","4.2第5题":"4Q47","4.2第5":"4Q47","习题4.2.5":"4Q47","习题4.2第5题":"4Q47","习题4.2第5":"4Q47","4.2习题5":"4Q47","4.2习题第5题":"4Q47","4.2.6":"4Q48","4.2第6题":"4Q48","4.2第6":"4Q48","习题4.2.6":"4Q48","习题4.2第6题":"4Q48","习题4.2第6":"4Q48","4.2习题6":"4Q48","4.2习题第6题":"4Q48","4.2.7":"4Q49","4.2第7题":"4Q49","4.2第7":"4Q49","习题4.2.7":"4Q49","习题4.2第7题":"4Q49","习题4.2第7":"4Q49","4.2习题7":"4Q49","4.2习题第7题":"4Q49","4.2.8":"4Q50","4.2第8题":"4Q50","4.2第8":"4Q50","习题4.2.8":"4Q50","习题4.2第8题":"4Q50","习题4.2第8":"4Q50","4.2习题8":"4Q50","4.2习题第8题":"4Q50","4.2.9":"4Q51","4.2第9题":"4Q51","4.2第9":"4Q51","习题4.2.9":"4Q51","习题4.2第9题":"4Q51","习题4.2第9":"4Q51","4.2习题9":"4Q51","4.2习题第9题":"4Q51","4.2.10":"4Q52","4.2第10题":"4Q52","4.2第10":"4Q52","习题4.2.10":"4Q52","习题4.2第10题":"4Q52","习题4.2第10":"4Q52","4.2习题10":"4Q52","4.2习题第10题":"4Q52","4.2.11":"4Q53","4.2第11题":"4Q53","4.2第11":"4Q53","习题4.2.11":"4Q53","习题4.2第11题":"4Q53","习题4.2第11":"4Q53","4.2习题11":"4Q53","4.2习题第11题":"4Q53","4.2.12":"4Q54","4.2第12题":"4Q54","4.2第12":"4Q54","习题4.2.12":"4Q54","习题4.2第12题":"4Q54","习题4.2第12":"4Q54","4.2习题12":"4Q54","4.2习题第12题":"4Q54","4.2.13":"4Q55","4.2第13题":"4Q55","4.2第13":"4Q55","习题4.2.13":"4Q55","习题4.2第13题":"4Q55","习题4.2第13":"4Q55","4.2习题13":"4Q55","4.2习题第13题":"4Q55","4.3":"4K22","矩阵乘积的秩与行列式":"4K22","第四章第3节":"4K22","第四章第三节":"4K22","第4章第3节":"4K22","第4章第三节":"4K22","矩阵的运算第3节":"4K22","矩阵的运算第三节":"4K22","矩阵运算第3节":"4K22","矩阵运算第三节":"4K22","4.3例1":"4E27","例4.3.1":"4E27","4.3例题1":"4E27","例题4.3.1":"4E27","4.3典型例1":"4E27","典型例4.3.1":"4E27","4.3例2":"4E28","例4.3.2":"4E28","4.3例题2":"4E28","例题4.3.2":"4E28","4.3典型例2":"4E28","典型例4.3.2":"4E28","4.3例3":"4E29","例4.3.3":"4E29","4.3例题3":"4E29","例题4.3.3":"4E29","4.3典型例3":"4E29","典型例4.3.3":"4E29","4.3例4":"4E30","例4.3.4":"4E30","4.3例题4":"4E30","例题4.3.4":"4E30","4.3典型例4":"4E30","典型例4.3.4":"4E30","4.3例5":"4E31","例4.3.5":"4E31","4.3例题5":"4E31","例题4.3.5":"4E31","4.3典型例5":"4E31","典型例4.3.5":"4E31","4.3例6":"4E32","例4.3.6":"4E32","4.3例题6":"4E32","例题4.3.6":"4E32","4.3典型例6":"4E32","典型例4.3.6":"4E32","4.3例7":"4E33","例4.3.7":"4E33","4.3例题7":"4E33","例题4.3.7":"4E33","4.3典型例7":"4E33","典型例4.3.7":"4E33","4.3例8":"4E34","例4.3.8":"4E34","4.3例题8":"4E34","例题4.3.8":"4E34","4.3典型例8":"4E34","典型例4.3.8":"4E34","4.3例9":"4E35","例4.3.9":"4E35","4.3例题9":"4E35","例题4.3.9":"4E35","4.3典型例9":"4E35","典型例4.3.9":"4E35","4.3例10":"4E36","例4.3.10":"4E36","4.3例题10":"4E36","例题4.3.10":"4E36","4.3典型例10":"4E36","典型例4.3.10":"4E36","4.3例11":"4E37","例4.3.11":"4E37","4.3例题11":"4E37","例题4.3.11":"4E37","4.3典型例11":"4E37","典型例4.3.11":"4E37","4.3例12":"4E38","例4.3.12":"4E38","4.3例题12":"4E38","例题4.3.12":"4E38","4.3典型例12":"4E38","典型例4.3.12":"4E38","4.3例13":"4E39","例4.3.13":"4E39","4.3例题13":"4E39","例题4.3.13":"4E39","4.3典型例13":"4E39","典型例4.3.13":"4E39","4.3例14":"4E40","例4.3.14":"4E40","4.3例题14":"4E40","例题4.3.14":"4E40","4.3典型例14":"4E40","典型例4.3.14":"4E40","4.3例15":"4E41","例4.3.15":"4E41","4.3例题15":"4E41","例题4.3.15":"4E41","4.3典型例15":"4E41","典型例4.3.15":"4E41","4.3例16":"4E42","例4.3.16":"4E42","4.3例题16":"4E42","例题4.3.16":"4E42","4.3典型例16":"4E42","典型例4.3.16":"4E42","4.3.1":"4Q56","4.3第1题":"4Q56","4.3第1":"4Q56","习题4.3.1":"4Q56","习题4.3第1题":"4Q56","习题4.3第1":"4Q56","4.3习题1":"4Q56","4.3习题第1题":"4Q56","习题4.3":"4Q56","4.3.2":"4Q57","4.3第2题":"4Q57","4.3第2":"4Q57","习题4.3.2":"4Q57","习题4.3第2题":"4Q57","习题4.3第2":"4Q57","4.3习题2":"4Q57","4.3习题第2题":"4Q57","4.3.3":"4Q58","4.3第3题":"4Q58","4.3第3":"4Q58","习题4.3.3":"4Q58","习题4.3第3题":"4Q58","习题4.3第3":"4Q58","4.3习题3":"4Q58","4.3习题第3题":"4Q58","4.3.4":"4Q59","4.3第4题":"4Q59","4.3第4":"4Q59","习题4.3.4":"4Q59","习题4.3第4题":"4Q59","习题4.3第4":"4Q59","4.3习题4":"4Q59","4.3习题第4题":"4Q59","4.3.5":"4Q60","4.3第5题":"4Q60","4.3第5":"4Q60","习题4.3.5":"4Q60","习题4.3第5题":"4Q60","习题4.3第5":"4Q60","4.3习题5":"4Q60","4.3习题第5题":"4Q60","4.3.6":"4Q61","4.3第6题":"4Q61","4.3第6":"4Q61","习题4.3.6":"4Q61","习题4.3第6题":"4Q61","习题4.3第6":"4Q61","4.3习题6":"4Q61","4.3习题第6题":"4Q61","4.3.7":"4Q62","4.3第7题":"4Q62","4.3第7":"4Q62","习题4.3.7":"4Q62","习题4.3第7题":"4Q62","习题4.3第7":"4Q62","4.3习题7":"4Q62","4.3习题第7题":"4Q62","4.3.8":"4Q63","4.3第8题":"4Q63","4.3第8":"4Q63","习题4.3.8":"4Q63","习题4.3第8题":"4Q63","习题4.3第8":"4Q63","4.3习题8":"4Q63","4.3习题第8题":"4Q63","4.3.9":"4Q64","4.3第9题":"4Q64","4.3第9":"4Q64","习题4.3.9":"4Q64","习题4.3第9题":"4Q64","习题4.3第9":"4Q64","4.3习题9":"4Q64","4.3习题第9题":"4Q64","4.3.10":"4Q65","4.3第10题":"4Q65","4.3第10":"4Q65","习题4.3.10":"4Q65","习题4.3第10题":"4Q65","习题4.3第10":"4Q65","4.3习题10":"4Q65","4.3习题第10题":"4Q65","4.3.11":"4Q66","4.3第11题":"4Q66","4.3第11":"4Q66","习题4.3.11":"4Q66","习题4.3第11题":"4Q66","习题4.3第11":"4Q66","4.3习题11":"4Q66","4.3习题第11题":"4Q66","4.3.12":"4Q67","4.3第12题":"4Q67","4.3第12":"4Q67","习题4.3.12":"4Q67","习题4.3第12题":"4Q67","习题4.3第12":"4Q67","4.3习题12":"4Q67","4.3习题第12题":"4Q67","4.3.13":"4Q68","4.3第13题":"4Q68","4.3第13":"4Q68","习题4.3.13":"4Q68","习题4.3第13题":"4Q68","习题4.3第13":"4Q68","4.3习题13":"4Q68","4.3习题第13题":"4Q68","4.3.14":"4Q69","4.3第14题":"4Q69","4.3第14":"4Q69","习题4.3.14":"4Q69","习题4.3第14题":"4Q69","习题4.3第14":"4Q69","4.3习题14":"4Q69","4.3习题第14题":"4Q69","4.3.15":"4Q70","4.3第15题":"4Q70","4.3第15":"4Q70","习题4.3.15":"4Q70","习题4.3第15题":"4Q70","习题4.3第15":"4Q70","4.3习题15":"4Q70","4.3习题第15题":"4Q70","4.3.16":"4Q71","4.3第16题":"4Q71","4.3第16":"4Q71","习题4.3.16":"4Q71","习题4.3第16题":"4Q71","习题4.3第16":"4Q71","4.3习题16":"4Q71","4.3习题第16题":"4Q71","4.3.17":"4Q72","4.3第17题":"4Q72","4.3第17":"4Q72","习题4.3.17":"4Q72","习题4.3第17题":"4Q72","习题4.3第17":"4Q72","4.3习题17":"4Q72","4.3习题第17题":"4Q72","4.3.18":"4Q73","4.3第18题":"4Q73","4.3第18":"4Q73","习题4.3.18":"4Q73","习题4.3第18题":"4Q73","习题4.3第18":"4Q73","4.3习题18":"4Q73","4.3习题第18题":"4Q73","4.4":"4K27","可逆矩阵":"4K27","第四章第4节":"4K27","第四章第四节":"4K27","第4章第4节":"4K27","第4章第四节":"4K27","矩阵的运算第4节":"4K27","矩阵的运算第四节":"4K27","矩阵运算第4节":"4K27","矩阵运算第四节":"4K27","4.4例1":"4E43","例4.4.1":"4E43","4.4例题1":"4E43","例题4.4.1":"4E43","4.4典型例1":"4E43","典型例4.4.1":"4E43","4.4例2":"4E44","例4.4.2":"4E44","4.4例题2":"4E44","例题4.4.2":"4E44","4.4典型例2":"4E44","典型例4.4.2":"4E44","4.4例3":"4E45","例4.4.3":"4E45","4.4例题3":"4E45","例题4.4.3":"4E45","4.4典型例3":"4E45","典型例4.4.3":"4E45","4.4例4":"4E46","例4.4.4":"4E46","4.4例题4":"4E46","例题4.4.4":"4E46","4.4典型例4":"4E46","典型例4.4.4":"4E46","4.4例5":"4E47","例4.4.5":"4E47","4.4例题5":"4E47","例题4.4.5":"4E47","4.4典型例5":"4E47","典型例4.4.5":"4E47","4.4例6(1)":"4E48","例4.4.6(1)":"4E48","4.4例题6(1)":"4E48","例题4.4.6(1)":"4E48","4.4典型例6(1)":"4E48","典型例4.4.6(1)":"4E48","4.4例6.1":"4E48","例4.4.6.1":"4E48","4.4例题6.1":"4E48","例题4.4.6.1":"4E48","4.4典型例6.1":"4E48","典型例4.4.6.1":"4E48","4.4例6":"4E48","例4.4.6":"4E48","4.4例题6":"4E48","例题4.4.6":"4E48","4.4典型例6":"4E48","典型例4.4.6":"4E48","4.4例6(2)":"4E49","例4.4.6(2)":"4E49","4.4例题6(2)":"4E49","例题4.4.6(2)":"4E49","4.4典型例6(2)":"4E49","典型例4.4.6(2)":"4E49","4.4例6.2":"4E49","例4.4.6.2":"4E49","4.4例题6.2":"4E49","例题4.4.6.2":"4E49","4.4典型例6.2":"4E49","典型例4.4.6.2":"4E49","4.4例6(3)":"4E50","例4.4.6(3)":"4E50","4.4例题6(3)":"4E50","例题4.4.6(3)":"4E50","4.4典型例6(3)":"4E50","典型例4.4.6(3)":"4E50","4.4例6.3":"4E50","例4.4.6.3":"4E50","4.4例题6.3":"4E50","例题4.4.6.3":"4E50","4.4典型例6.3":"4E50","典型例4.4.6.3":"4E50","4.4例6(4)":"4E51","例4.4.6(4)":"4E51","4.4例题6(4)":"4E51","例题4.4.6(4)":"4E51","4.4典型例6(4)":"4E51","典型例4.4.6(4)":"4E51","4.4例6.4":"4E51","例4.4.6.4":"4E51","4.4例题6.4":"4E51","例题4.4.6.4":"4E51","4.4典型例6.4":"4E51","典型例4.4.6.4":"4E51","4.4例7":"4E52","例4.4.7":"4E52","4.4例题7":"4E52","例题4.4.7":"4E52","4.4典型例7":"4E52","典型例4.4.7":"4E52","4.4例8":"4E53","例4.4.8":"4E53","4.4例题8":"4E53","例题4.4.8":"4E53","4.4典型例8":"4E53","典型例4.4.8":"4E53","4.4例9":"4E54","例4.4.9":"4E54","4.4例题9":"4E54","例题4.4.9":"4E54","4.4典型例9":"4E54","典型例4.4.9":"4E54","4.4例10":"4E55","例4.4.10":"4E55","4.4例题10":"4E55","例题4.4.10":"4E55","4.4典型例10":"4E55","典型例4.4.10":"4E55","4.4例11(1)":"4E56","例4.4.11(1)":"4E56","4.4例题11(1)":"4E56","例题4.4.11(1)":"4E56","4.4典型例11(1)":"4E56","典型例4.4.11(1)":"4E56","4.4例11.1":"4E56","例4.4.11.1":"4E56","4.4例题11.1":"4E56","例题4.4.11.1":"4E56","4.4典型例11.1":"4E56","典型例4.4.11.1":"4E56","4.4例11":"4E56","例4.4.11":"4E56","4.4例题11":"4E56","例题4.4.11":"4E56","4.4典型例11":"4E56","典型例4.4.11":"4E56","4.4例11(2)":"4E57","例4.4.11(2)":"4E57","4.4例题11(2)":"4E57","例题4.4.11(2)":"4E57","4.4典型例11(2)":"4E57","典型例4.4.11(2)":"4E57","4.4例11.2":"4E57","例4.4.11.2":"4E57","4.4例题11.2":"4E57","例题4.4.11.2":"4E57","4.4典型例11.2":"4E57","典型例4.4.11.2":"4E57","4.4例12":"4E58","例4.4.12":"4E58","4.4例题12":"4E58","例题4.4.12":"4E58","4.4典型例12":"4E58","典型例4.4.12":"4E58","4.4例13":"4E59","例4.4.13":"4E59","4.4例题13":"4E59","例题4.4.13":"4E59","4.4典型例13":"4E59","典型例4.4.13":"4E59","4.4例14":"4E60","例4.4.14":"4E60","4.4例题14":"4E60","例题4.4.14":"4E60","4.4典型例14":"4E60","典型例4.4.14":"4E60","4.4例15(1)":"4E61","例4.4.15(1)":"4E61","4.4例题15(1)":"4E61","例题4.4.15(1)":"4E61","4.4典型例15(1)":"4E61","典型例4.4.15(1)":"4E61","4.4例15.1":"4E61","例4.4.15.1":"4E61","4.4例题15.1":"4E61","例题4.4.15.1":"4E61","4.4典型例15.1":"4E61","典型例4.4.15.1":"4E61","4.4例15":"4E61","例4.4.15":"4E61","4.4例题15":"4E61","例题4.4.15":"4E61","4.4典型例15":"4E61","典型例4.4.15":"4E61","4.4例15(2)":"4E62","例4.4.15(2)":"4E62","4.4例题15(2)":"4E62","例题4.4.15(2)":"4E62","4.4典型例15(2)":"4E62","典型例4.4.15(2)":"4E62","4.4例15.2":"4E62","例4.4.15.2":"4E62","4.4例题15.2":"4E62","例题4.4.15.2":"4E62","4.4典型例15.2":"4E62","典型例4.4.15.2":"4E62","4.4例16":"4E63","例4.4.16":"4E63","4.4例题16":"4E63","例题4.4.16":"4E63","4.4典型例16":"4E63","典型例4.4.16":"4E63","4.4.1":"4Q74","4.4第1题":"4Q74","4.4第1":"4Q74","习题4.4.1":"4Q74","习题4.4第1题":"4Q74","习题4.4第1":"4Q74","4.4习题1":"4Q74","4.4习题第1题":"4Q74","习题4.4":"4Q74","4.4.2(1)":"4Q75","4.4第2题(1)":"4Q75","4.4第2(1)":"4Q75","习题4.4.2(1)":"4Q75","习题4.4第2题(1)":"4Q75","习题4.4第2(1)":"4Q75","4.4习题2(1)":"4Q75","4.4习题第2题(1)":"4Q75","4.4.2.1":"4Q75","4.4第2题.1":"4Q75","4.4第2.1":"4Q75","习题4.4.2.1":"4Q75","习题4.4第2题.1":"4Q75","习题4.4第2.1":"4Q75","4.4习题2.1":"4Q75","4.4习题第2题.1":"4Q75","4.4.2":"4Q75","4.4第2题":"4Q75","4.4第2":"4Q75","习题4.4.2":"4Q75","习题4.4第2题":"4Q75","习题4.4第2":"4Q75","4.4习题2":"4Q75","4.4习题第2题":"4Q75","4.4.2(2)":"4Q76","4.4第2题(2)":"4Q76","4.4第2(2)":"4Q76","习题4.4.2(2)":"4Q76","习题4.4第2题(2)":"4Q76","习题4.4第2(2)":"4Q76","4.4习题2(2)":"4Q76","4.4习题第2题(2)":"4Q76","4.4.2.2":"4Q76","4.4第2题.2":"4Q76","4.4第2.2":"4Q76","习题4.4.2.2":"4Q76","习题4.4第2题.2":"4Q76","习题4.4第2.2":"4Q76","4.4习题2.2":"4Q76","4.4习题第2题.2":"4Q76","4.4.2(3)":"4Q77","4.4第2题(3)":"4Q77","4.4第2(3)":"4Q77","习题4.4.2(3)":"4Q77","习题4.4第2题(3)":"4Q77","习题4.4第2(3)":"4Q77","4.4习题2(3)":"4Q77","4.4习题第2题(3)":"4Q77","4.4.2.3":"4Q77","4.4第2题.3":"4Q77","4.4第2.3":"4Q77","习题4.4.2.3":"4Q77","习题4.4第2题.3":"4Q77","习题4.4第2.3":"4Q77","4.4习题2.3":"4Q77","4.4习题第2题.3":"4Q77","4.4.2(4)":"4Q78","4.4第2题(4)":"4Q78","4.4第2(4)":"4Q78","习题4.4.2(4)":"4Q78","习题4.4第2题(4)":"4Q78","习题4.4第2(4)":"4Q78","4.4习题2(4)":"4Q78","4.4习题第2题(4)":"4Q78","4.4.2.4":"4Q78","4.4第2题.4":"4Q78","4.4第2.4":"4Q78","习题4.4.2.4":"4Q78","习题4.4第2题.4":"4Q78","习题4.4第2.4":"4Q78","4.4习题2.4":"4Q78","4.4习题第2题.4":"4Q78","4.4.3":"4Q79","4.4第3题":"4Q79","4.4第3":"4Q79","习题4.4.3":"4Q79","习题4.4第3题":"4Q79","习题4.4第3":"4Q79","4.4习题3":"4Q79","4.4习题第3题":"4Q79","4.4.4":"4Q80","4.4第4题":"4Q80","4.4第4":"4Q80","习题4.4.4":"4Q80","习题4.4第4题":"4Q80","习题4.4第4":"4Q80","4.4习题4":"4Q80","4.4习题第4题":"4Q80","4.4.5":"4Q81","4.4第5题":"4Q81","4.4第5":"4Q81","习题4.4.5":"4Q81","习题4.4第5题":"4Q81","习题4.4第5":"4Q81","4.4习题5":"4Q81","4.4习题第5题":"4Q81","4.4.6":"4Q82","4.4第6题":"4Q82","4.4第6":"4Q82","习题4.4.6":"4Q82","习题4.4第6题":"4Q82","习题4.4第6":"4Q82","4.4习题6":"4Q82","4.4习题第6题":"4Q82","4.4.7(1)":"4Q83","4.4第7题(1)":"4Q83","4.4第7(1)":"4Q83","习题4.4.7(1)":"4Q83","习题4.4第7题(1)":"4Q83","习题4.4第7(1)":"4Q83","4.4习题7(1)":"4Q83","4.4习题第7题(1)":"4Q83","4.4.7.1":"4Q83","4.4第7题.1":"4Q83","4.4第7.1":"4Q83","习题4.4.7.1":"4Q83","习题4.4第7题.1":"4Q83","习题4.4第7.1":"4Q83","4.4习题7.1":"4Q83","4.4习题第7题.1":"4Q83","4.4.7":"4Q83","4.4第7题":"4Q83","4.4第7":"4Q83","习题4.4.7":"4Q83","习题4.4第7题":"4Q83","习题4.4第7":"4Q83","4.4习题7":"4Q83","4.4习题第7题":"4Q83","4.4.7(2)":"4Q84","4.4第7题(2)":"4Q84","4.4第7(2)":"4Q84","习题4.4.7(2)":"4Q84","习题4.4第7题(2)":"4Q84","习题4.4第7(2)":"4Q84","4.4习题7(2)":"4Q84","4.4习题第7题(2)":"4Q84","4.4.7.2":"4Q84","4.4第7题.2":"4Q84","4.4第7.2":"4Q84","习题4.4.7.2":"4Q84","习题4.4第7题.2":"4Q84","习题4.4第7.2":"4Q84","4.4习题7.2":"4Q84","4.4习题第7题.2":"4Q84","4.4.7(3)":"4Q85","4.4第7题(3)":"4Q85","4.4第7(3)":"4Q85","习题4.4.7(3)":"4Q85","习题4.4第7题(3)":"4Q85","习题4.4第7(3)":"4Q85","4.4习题7(3)":"4Q85","4.4习题第7题(3)":"4Q85","4.4.7.3":"4Q85","4.4第7题.3":"4Q85","4.4第7.3":"4Q85","习题4.4.7.3":"4Q85","习题4.4第7题.3":"4Q85","习题4.4第7.3":"4Q85","4.4习题7.3":"4Q85","4.4习题第7题.3":"4Q85","4.4.7(4)":"4Q86","4.4第7题(4)":"4Q86","4.4第7(4)":"4Q86","习题4.4.7(4)":"4Q86","习题4.4第7题(4)":"4Q86","习题4.4第7(4)":"4Q86","4.4习题7(4)":"4Q86","4.4习题第7题(4)":"4Q86","4.4.7.4":"4Q86","4.4第7题.4":"4Q86","4.4第7.4":"4Q86","习题4.4.7.4":"4Q86","习题4.4第7题.4":"4Q86","习题4.4第7.4":"4Q86","4.4习题7.4":"4Q86","4.4习题第7题.4":"4Q86","4.4.8(1)":"4Q87","4.4第8题(1)":"4Q87","4.4第8(1)":"4Q87","习题4.4.8(1)":"4Q87","习题4.4第8题(1)":"4Q87","习题4.4第8(1)":"4Q87","4.4习题8(1)":"4Q87","4.4习题第8题(1)":"4Q87","4.4.8.1":"4Q87","4.4第8题.1":"4Q87","4.4第8.1":"4Q87","习题4.4.8.1":"4Q87","习题4.4第8题.1":"4Q87","习题4.4第8.1":"4Q87","4.4习题8.1":"4Q87","4.4习题第8题.1":"4Q87","4.4.8":"4Q87","4.4第8题":"4Q87","4.4第8":"4Q87","习题4.4.8":"4Q87","习题4.4第8题":"4Q87","习题4.4第8":"4Q87","4.4习题8":"4Q87","4.4习题第8题":"4Q87","4.4.8(2)":"4Q88","4.4第8题(2)":"4Q88","4.4第8(2)":"4Q88","习题4.4.8(2)":"4Q88","习题4.4第8题(2)":"4Q88","习题4.4第8(2)":"4Q88","4.4习题8(2)":"4Q88","4.4习题第8题(2)":"4Q88","4.4.8.2":"4Q88","4.4第8题.2":"4Q88","4.4第8.2":"4Q88","习题4.4.8.2":"4Q88","习题4.4第8题.2":"4Q88","习题4.4第8.2":"4Q88","4.4习题8.2":"4Q88","4.4习题第8题.2":"4Q88","4.4.8(3)":"4Q89","4.4第8题(3)":"4Q89","4.4第8(3)":"4Q89","习题4.4.8(3)":"4Q89","习题4.4第8题(3)":"4Q89","习题4.4第8(3)":"4Q89","4.4习题8(3)":"4Q89","4.4习题第8题(3)":"4Q89","4.4.8.3":"4Q89","4.4第8题.3":"4Q89","4.4第8.3":"4Q89","习题4.4.8.3":"4Q89","习题4.4第8题.3":"4Q89","习题4.4第8.3":"4Q89","4.4习题8.3":"4Q89","4.4习题第8题.3":"4Q89","4.4.9":"4Q90","4.4第9题":"4Q90","4.4第9":"4Q90","习题4.4.9":"4Q90","习题4.4第9题":"4Q90","习题4.4第9":"4Q90","4.4习题9":"4Q90","4.4习题第9题":"4Q90","4.4.10(1)":"4Q91","4.4第10题(1)":"4Q91","4.4第10(1)":"4Q91","习题4.4.10(1)":"4Q91","习题4.4第10题(1)":"4Q91","习题4.4第10(1)":"4Q91","4.4习题10(1)":"4Q91","4.4习题第10题(1)":"4Q91","4.4.10.1":"4Q91","4.4第10题.1":"4Q91","4.4第10.1":"4Q91","习题4.4.10.1":"4Q91","习题4.4第10题.1":"4Q91","习题4.4第10.1":"4Q91","4.4习题10.1":"4Q91","4.4习题第10题.1":"4Q91","4.4.10":"4Q91","4.4第10题":"4Q91","4.4第10":"4Q91","习题4.4.10":"4Q91","习题4.4第10题":"4Q91","习题4.4第10":"4Q91","4.4习题10":"4Q91","4.4习题第10题":"4Q91","4.4.10(2)":"4Q92","4.4第10题(2)":"4Q92","4.4第10(2)":"4Q92","习题4.4.10(2)":"4Q92","习题4.4第10题(2)":"4Q92","习题4.4第10(2)":"4Q92","4.4习题10(2)":"4Q92","4.4习题第10题(2)":"4Q92","4.4.10.2":"4Q92","4.4第10题.2":"4Q92","4.4第10.2":"4Q92","习题4.4.10.2":"4Q92","习题4.4第10题.2":"4Q92","习题4.4第10.2":"4Q92","4.4习题10.2":"4Q92","4.4习题第10题.2":"4Q92","4.4.10(3)":"4Q93","4.4第10题(3)":"4Q93","4.4第10(3)":"4Q93","习题4.4.10(3)":"4Q93","习题4.4第10题(3)":"4Q93","习题4.4第10(3)":"4Q93","4.4习题10(3)":"4Q93","4.4习题第10题(3)":"4Q93","4.4.10.3":"4Q93","4.4第10题.3":"4Q93","4.4第10.3":"4Q93","习题4.4.10.3":"4Q93","习题4.4第10题.3":"4Q93","习题4.4第10.3":"4Q93","4.4习题10.3":"4Q93","4.4习题第10题.3":"4Q93","4.4.10(4)":"4Q94","4.4第10题(4)":"4Q94","4.4第10(4)":"4Q94","习题4.4.10(4)":"4Q94","习题4.4第10题(4)":"4Q94","习题4.4第10(4)":"4Q94","4.4习题10(4)":"4Q94","4.4习题第10题(4)":"4Q94","4.4.10.4":"4Q94","4.4第10题.4":"4Q94","4.4第10.4":"4Q94","习题4.4.10.4":"4Q94","习题4.4第10题.4":"4Q94","习题4.4第10.4":"4Q94","4.4习题10.4":"4Q94","4.4习题第10题.4":"4Q94","4.4.11":"4Q95","4.4第11题":"4Q95","4.4第11":"4Q95","习题4.4.11":"4Q95","习题4.4第11题":"4Q95","习题4.4第11":"4Q95","4.4习题11":"4Q95","4.4习题第11题":"4Q95","4.4.12":"4Q96","4.4第12题":"4Q96","4.4第12":"4Q96","习题4.4.12":"4Q96","习题4.4第12题":"4Q96","习题4.4第12":"4Q96","4.4习题12":"4Q96","4.4习题第12题":"4Q96","4.4.13":"4Q97","4.4第13题":"4Q97","4.4第13":"4Q97","习题4.4.13":"4Q97","习题4.4第13题":"4Q97","习题4.4第13":"4Q97","4.4习题13":"4Q97","4.4习题第13题":"4Q97","4.4.14":"4Q98","4.4第14题":"4Q98","4.4第14":"4Q98","习题4.4.14":"4Q98","习题4.4第14题":"4Q98","习题4.4第14":"4Q98","4.4习题14":"4Q98","4.4习题第14题":"4Q98","4.4.15":"4Q99","4.4第15题":"4Q99","4.4第15":"4Q99","习题4.4.15":"4Q99","习题4.4第15题":"4Q99","习题4.4第15":"4Q99","4.4习题15":"4Q99","4.4习题第15题":"4Q99","4.4.16":"4Q100","4.4第16题":"4Q100","4.4第16":"4Q100","习题4.4.16":"4Q100","习题4.4第16题":"4Q100","习题4.4第16":"4Q100","4.4习题16":"4Q100","4.4习题第16题":"4Q100","4.5":"4K35","矩阵的分块":"4K35","第四章第5节":"4K35","第四章第五节":"4K35","第4章第5节":"4K35","第4章第五节":"4K35","矩阵的运算第5节":"4K35","矩阵的运算第五节":"4K35","矩阵运算第5节":"4K35","矩阵运算第五节":"4K35","4.5例1":"4E64","例4.5.1":"4E64","4.5例题1":"4E64","例题4.5.1":"4E64","4.5典型例1":"4E64","典型例4.5.1":"4E64","4.5例2":"4E65","例4.5.2":"4E65","4.5例题2":"4E65","例题4.5.2":"4E65","4.5典型例2":"4E65","典型例4.5.2":"4E65","4.5例3":"4E66","例4.5.3":"4E66","4.5例题3":"4E66","例题4.5.3":"4E66","4.5典型例3":"4E66","典型例4.5.3":"4E66","4.5例4":"4E67","例4.5.4":"4E67","4.5例题4":"4E67","例题4.5.4":"4E67","4.5典型例4":"4E67","典型例4.5.4":"4E67","4.5例5":"4E68","例4.5.5":"4E68","4.5例题5":"4E68","例题4.5.5":"4E68","4.5典型例5":"4E68","典型例4.5.5":"4E68","4.5例6":"4E69","例4.5.6":"4E69","4.5例题6":"4E69","例题4.5.6":"4E69","4.5典型例6":"4E69","典型例4.5.6":"4E69","4.5例7":"4E70","例4.5.7":"4E70","4.5例题7":"4E70","例题4.5.7":"4E70","4.5典型例7":"4E70","典型例4.5.7":"4E70","4.5例8(1)":"4E71","例4.5.8(1)":"4E71","4.5例题8(1)":"4E71","例题4.5.8(1)":"4E71","4.5典型例8(1)":"4E71","典型例4.5.8(1)":"4E71","4.5例8.1":"4E71","例4.5.8.1":"4E71","4.5例题8.1":"4E71","例题4.5.8.1":"4E71","4.5典型例8.1":"4E71","典型例4.5.8.1":"4E71","4.5例8":"4E71","例4.5.8":"4E71","4.5例题8":"4E71","例题4.5.8":"4E71","4.5典型例8":"4E71","典型例4.5.8":"4E71","4.5例8(2)":"4E72","例4.5.8(2)":"4E72","4.5例题8(2)":"4E72","例题4.5.8(2)":"4E72","4.5典型例8(2)":"4E72","典型例4.5.8(2)":"4E72","4.5例8.2":"4E72","例4.5.8.2":"4E72","4.5例题8.2":"4E72","例题4.5.8.2":"4E72","4.5典型例8.2":"4E72","典型例4.5.8.2":"4E72","4.5例9":"4E73","例4.5.9":"4E73","4.5例题9":"4E73","例题4.5.9":"4E73","4.5典型例9":"4E73","典型例4.5.9":"4E73","4.5例10":"4E74","例4.5.10":"4E74","4.5例题10":"4E74","例题4.5.10":"4E74","4.5典型例10":"4E74","典型例4.5.10":"4E74","4.5例11":"4E75","例4.5.11":"4E75","4.5例题11":"4E75","例题4.5.11":"4E75","4.5典型例11":"4E75","典型例4.5.11":"4E75","4.5例12":"4E76","例4.5.12":"4E76","4.5例题12":"4E76","例题4.5.12":"4E76","4.5典型例12":"4E76","典型例4.5.12":"4E76","4.5例13":"4E77","例4.5.13":"4E77","4.5例题13":"4E77","例题4.5.13":"4E77","4.5典型例13":"4E77","典型例4.5.13":"4E77","4.5例14":"4E78","例4.5.14":"4E78","4.5例题14":"4E78","例题4.5.14":"4E78","4.5典型例14":"4E78","典型例4.5.14":"4E78","4.5例15":"4E79","例4.5.15":"4E79","4.5例题15":"4E79","例题4.5.15":"4E79","4.5典型例15":"4E79","典型例4.5.15":"4E79","4.5例16":"4E80","例4.5.16":"4E80","4.5例题16":"4E80","例题4.5.16":"4E80","4.5典型例16":"4E80","典型例4.5.16":"4E80","4.5例17":"4E81","例4.5.17":"4E81","4.5例题17":"4E81","例题4.5.17":"4E81","4.5典型例17":"4E81","典型例4.5.17":"4E81","4.5例18":"4E82","例4.5.18":"4E82","4.5例题18":"4E82","例题4.5.18":"4E82","4.5典型例18":"4E82","典型例4.5.18":"4E82","4.5例19":"4E83","例4.5.19":"4E83","4.5例题19":"4E83","例题4.5.19":"4E83","4.5典型例19":"4E83","典型例4.5.19":"4E83","4.5例20":"4E84","例4.5.20":"4E84","4.5例题20":"4E84","例题4.5.20":"4E84","4.5典型例20":"4E84","典型例4.5.20":"4E84","4.5例21":"4E85","例4.5.21":"4E85","4.5例题21":"4E85","例题4.5.21":"4E85","4.5典型例21":"4E85","典型例4.5.21":"4E85","4.5例22":"4E86","例4.5.22":"4E86","4.5例题22":"4E86","例题4.5.22":"4E86","4.5典型例22":"4E86","典型例4.5.22":"4E86","4.5例23":"4E87","例4.5.23":"4E87","4.5例题23":"4E87","例题4.5.23":"4E87","4.5典型例23":"4E87","典型例4.5.23":"4E87","4.5例24":"4E88","例4.5.24":"4E88","4.5例题24":"4E88","例题4.5.24":"4E88","4.5典型例24":"4E88","典型例4.5.24":"4E88","4.5例25(1)":"4E89","例4.5.25(1)":"4E89","4.5例题25(1)":"4E89","例题4.5.25(1)":"4E89","4.5典型例25(1)":"4E89","典型例4.5.25(1)":"4E89","4.5例25.1":"4E89","例4.5.25.1":"4E89","4.5例题25.1":"4E89","例题4.5.25.1":"4E89","4.5典型例25.1":"4E89","典型例4.5.25.1":"4E89","4.5例25":"4E89","例4.5.25":"4E89","4.5例题25":"4E89","例题4.5.25":"4E89","4.5典型例25":"4E89","典型例4.5.25":"4E89","4.5例25(2)":"4E90","例4.5.25(2)":"4E90","4.5例题25(2)":"4E90","例题4.5.25(2)":"4E90","4.5典型例25(2)":"4E90","典型例4.5.25(2)":"4E90","4.5例25.2":"4E90","例4.5.25.2":"4E90","4.5例题25.2":"4E90","例题4.5.25.2":"4E90","4.5典型例25.2":"4E90","典型例4.5.25.2":"4E90","4.5例26":"4E91","例4.5.26":"4E91","4.5例题26":"4E91","例题4.5.26":"4E91","4.5典型例26":"4E91","典型例4.5.26":"4E91","4.5例27":"4E92","例4.5.27":"4E92","4.5例题27":"4E92","例题4.5.27":"4E92","4.5典型例27":"4E92","典型例4.5.27":"4E92","4.5例28":"4E93","例4.5.28":"4E93","4.5例题28":"4E93","例题4.5.28":"4E93","4.5典型例28":"4E93","典型例4.5.28":"4E93","4.5.1":"4Q101","4.5第1题":"4Q101","4.5第1":"4Q101","习题4.5.1":"4Q101","习题4.5第1题":"4Q101","习题4.5第1":"4Q101","4.5习题1":"4Q101","4.5习题第1题":"4Q101","习题4.5":"4Q101","4.5.2(1)":"4Q102","4.5第2题(1)":"4Q102","4.5第2(1)":"4Q102","习题4.5.2(1)":"4Q102","习题4.5第2题(1)":"4Q102","习题4.5第2(1)":"4Q102","4.5习题2(1)":"4Q102","4.5习题第2题(1)":"4Q102","4.5.2.1":"4Q102","4.5第2题.1":"4Q102","4.5第2.1":"4Q102","习题4.5.2.1":"4Q102","习题4.5第2题.1":"4Q102","习题4.5第2.1":"4Q102","4.5习题2.1":"4Q102","4.5习题第2题.1":"4Q102","4.5.2":"4Q102","4.5第2题":"4Q102","4.5第2":"4Q102","习题4.5.2":"4Q102","习题4.5第2题":"4Q102","习题4.5第2":"4Q102","4.5习题2":"4Q102","4.5习题第2题":"4Q102","4.5.2(2)":"4Q103","4.5第2题(2)":"4Q103","4.5第2(2)":"4Q103","习题4.5.2(2)":"4Q103","习题4.5第2题(2)":"4Q103","习题4.5第2(2)":"4Q103","4.5习题2(2)":"4Q103","4.5习题第2题(2)":"4Q103","4.5.2.2":"4Q103","4.5第2题.2":"4Q103","4.5第2.2":"4Q103","习题4.5.2.2":"4Q103","习题4.5第2题.2":"4Q103","习题4.5第2.2":"4Q103","4.5习题2.2":"4Q103","4.5习题第2题.2":"4Q103","4.5.3":"4Q104","4.5第3题":"4Q104","4.5第3":"4Q104","习题4.5.3":"4Q104","习题4.5第3题":"4Q104","习题4.5第3":"4Q104","4.5习题3":"4Q104","4.5习题第3题":"4Q104","4.5.4":"4Q105","4.5第4题":"4Q105","4.5第4":"4Q105","习题4.5.4":"4Q105","习题4.5第4题":"4Q105","习题4.5第4":"4Q105","4.5习题4":"4Q105","4.5习题第4题":"4Q105","4.5.5":"4Q106","4.5第5题":"4Q106","4.5第5":"4Q106","习题4.5.5":"4Q106","习题4.5第5题":"4Q106","习题4.5第5":"4Q106","4.5习题5":"4Q106","4.5习题第5题":"4Q106","4.5.6":"4Q107","4.5第6题":"4Q107","4.5第6":"4Q107","习题4.5.6":"4Q107","习题4.5第6题":"4Q107","习题4.5第6":"4Q107","4.5习题6":"4Q107","4.5习题第6题":"4Q107","4.5.7":"4Q108","4.5第7题":"4Q108","4.5第7":"4Q108","习题4.5.7":"4Q108","习题4.5第7题":"4Q108","习题4.5第7":"4Q108","4.5习题7":"4Q108","4.5习题第7题":"4Q108","4.5.8":"4Q109","4.5第8题":"4Q109","4.5第8":"4Q109","习题4.5.8":"4Q109","习题4.5第8题":"4Q109","习题4.5第8":"4Q109","4.5习题8":"4Q109","4.5习题第8题":"4Q109","4.5.9":"4Q110","4.5第9题":"4Q110","4.5第9":"4Q110","习题4.5.9":"4Q110","习题4.5第9题":"4Q110","习题4.5第9":"4Q110","4.5习题9":"4Q110","4.5习题第9题":"4Q110","4.5.10":"4Q111","4.5第10题":"4Q111","4.5第10":"4Q111","习题4.5.10":"4Q111","习题4.5第10题":"4Q111","习题4.5第10":"4Q111","4.5习题10":"4Q111","4.5习题第10题":"4Q111","4.5.11":"4Q112","4.5第11题":"4Q112","4.5第11":"4Q112","习题4.5.11":"4Q112","习题4.5第11题":"4Q112","习题4.5第11":"4Q112","4.5习题11":"4Q112","4.5习题第11题":"4Q112","4.5.12":"4Q113","4.5第12题":"4Q113","4.5第12":"4Q113","习题4.5.12":"4Q113","习题4.5第12题":"4Q113","习题4.5第12":"4Q113","4.5习题12":"4Q113","4.5习题第12题":"4Q113","4.5.13":"4Q114","4.5第13题":"4Q114","4.5第13":"4Q114","习题4.5.13":"4Q114","习题4.5第13题":"4Q114","习题4.5第13":"4Q114","4.5习题13":"4Q114","4.5习题第13题":"4Q114","4.5.14":"4Q115","4.5第14题":"4Q115","4.5第14":"4Q115","习题4.5.14":"4Q115","习题4.5第14题":"4Q115","习题4.5第14":"4Q115","4.5习题14":"4Q115","4.5习题第14题":"4Q115","4.5.15":"4Q116","4.5第15题":"4Q116","4.5第15":"4Q116","习题4.5.15":"4Q116","习题4.5第15题":"4Q116","习题4.5第15":"4Q116","4.5习题15":"4Q116","4.5习题第15题":"4Q116","4.5.16":"4Q117","4.5第16题":"4Q117","4.5第16":"4Q117","习题4.5.16":"4Q117","习题4.5第16题":"4Q117","习题4.5第16":"4Q117","4.5习题16":"4Q117","4.5习题第16题":"4Q117","4.5.17":"4Q118","4.5第17题":"4Q118","4.5第17":"4Q118","习题4.5.17":"4Q118","习题4.5第17题":"4Q118","习题4.5第17":"4Q118","4.5习题17":"4Q118","4.5习题第17题":"4Q118","4.5.18":"4Q119","4.5第18题":"4Q119","4.5第18":"4Q119","习题4.5.18":"4Q119","习题4.5第18题":"4Q119","习题4.5第18":"4Q119","4.5习题18":"4Q119","4.5习题第18题":"4Q119","4.5.19":"4Q120","4.5第19题":"4Q120","4.5第19":"4Q120","习题4.5.19":"4Q120","习题4.5第19题":"4Q120","习题4.5第19":"4Q120","4.5习题19":"4Q120","4.5习题第19题":"4Q120","4.5.20":"4Q121","4.5第20题":"4Q121","4.5第20":"4Q121","习题4.5.20":"4Q121","习题4.5第20题":"4Q121","习题4.5第20":"4Q121","4.5习题20":"4Q121","4.5习题第20题":"4Q121","4.5.21":"4Q122","4.5第21题":"4Q122","4.5第21":"4Q122","习题4.5.21":"4Q122","习题4.5第21题":"4Q122","习题4.5第21":"4Q122","4.5习题21":"4Q122","4.5习题第21题":"4Q122","4.5.22":"4Q123","4.5第22题":"4Q123","4.5第22":"4Q123","习题4.5.22":"4Q123","习题4.5第22题":"4Q123","习题4.5第22":"4Q123","4.5习题22":"4Q123","4.5习题第22题":"4Q123","4.5.23":"4Q124","4.5第23题":"4Q124","4.5第23":"4Q124","习题4.5.23":"4Q124","习题4.5第23题":"4Q124","习题4.5第23":"4Q124","4.5习题23":"4Q124","4.5习题第23题":"4Q124","4.5.24":"4Q125","4.5第24题":"4Q125","4.5第24":"4Q125","习题4.5.24":"4Q125","习题4.5第24题":"4Q125","习题4.5第24":"4Q125","4.5习题24":"4Q125","4.5习题第24题":"4Q125","4.6":"4K43","正交矩阵与欧几里得空间":"4K43","第四章第6节":"4K43","第四章第六节":"4K43","第4章第6节":"4K43","第4章第六节":"4K43","矩阵的运算第6节":"4K43","矩阵的运算第六节":"4K43","矩阵运算第6节":"4K43","矩阵运算第六节":"4K43","4.6例1":"4E94","例4.6.1":"4E94","4.6例题1":"4E94","例题4.6.1":"4E94","4.6典型例1":"4E94","典型例4.6.1":"4E94","4.6例2":"4E95","例4.6.2":"4E95","4.6例题2":"4E95","例题4.6.2":"4E95","4.6典型例2":"4E95","典型例4.6.2":"4E95","4.6例3":"4E96","例4.6.3":"4E96","4.6例题3":"4E96","例题4.6.3":"4E96","4.6典型例3":"4E96","典型例4.6.3":"4E96","4.6例4":"4E97","例4.6.4":"4E97","4.6例题4":"4E97","例题4.6.4":"4E97","4.6典型例4":"4E97","典型例4.6.4":"4E97","4.6例5":"4E98","例4.6.5":"4E98","4.6例题5":"4E98","例题4.6.5":"4E98","4.6典型例5":"4E98","典型例4.6.5":"4E98","4.6例6":"4E99","例4.6.6":"4E99","4.6例题6":"4E99","例题4.6.6":"4E99","4.6典型例6":"4E99","典型例4.6.6":"4E99","4.6例7":"4E100","例4.6.7":"4E100","4.6例题7":"4E100","例题4.6.7":"4E100","4.6典型例7":"4E100","典型例4.6.7":"4E100","4.6例8(1)":"4E101","例4.6.8(1)":"4E101","4.6例题8(1)":"4E101","例题4.6.8(1)":"4E101","4.6典型例8(1)":"4E101","典型例4.6.8(1)":"4E101","4.6例8.1":"4E101","例4.6.8.1":"4E101","4.6例题8.1":"4E101","例题4.6.8.1":"4E101","4.6典型例8.1":"4E101","典型例4.6.8.1":"4E101","4.6例8":"4E101","例4.6.8":"4E101","4.6例题8":"4E101","例题4.6.8":"4E101","4.6典型例8":"4E101","典型例4.6.8":"4E101","4.6例8(2)":"4E102","例4.6.8(2)":"4E102","4.6例题8(2)":"4E102","例题4.6.8(2)":"4E102","4.6典型例8(2)":"4E102","典型例4.6.8(2)":"4E102","4.6例8.2":"4E102","例4.6.8.2":"4E102","4.6例题8.2":"4E102","例题4.6.8.2":"4E102","4.6典型例8.2":"4E102","典型例4.6.8.2":"4E102","4.6例9(1)":"4E103","例4.6.9(1)":"4E103","4.6例题9(1)":"4E103","例题4.6.9(1)":"4E103","4.6典型例9(1)":"4E103","典型例4.6.9(1)":"4E103","4.6例9.1":"4E103","例4.6.9.1":"4E103","4.6例题9.1":"4E103","例题4.6.9.1":"4E103","4.6典型例9.1":"4E103","典型例4.6.9.1":"4E103","4.6例9":"4E103","例4.6.9":"4E103","4.6例题9":"4E103","例题4.6.9":"4E103","4.6典型例9":"4E103","典型例4.6.9":"4E103","4.6例9(2)":"4E104","例4.6.9(2)":"4E104","4.6例题9(2)":"4E104","例题4.6.9(2)":"4E104","4.6典型例9(2)":"4E104","典型例4.6.9(2)":"4E104","4.6例9.2":"4E104","例4.6.9.2":"4E104","4.6例题9.2":"4E104","例题4.6.9.2":"4E104","4.6典型例9.2":"4E104","典型例4.6.9.2":"4E104","4.6例10(1)":"4E105","例4.6.10(1)":"4E105","4.6例题10(1)":"4E105","例题4.6.10(1)":"4E105","4.6典型例10(1)":"4E105","典型例4.6.10(1)":"4E105","4.6例10.1":"4E105","例4.6.10.1":"4E105","4.6例题10.1":"4E105","例题4.6.10.1":"4E105","4.6典型例10.1":"4E105","典型例4.6.10.1":"4E105","4.6例10":"4E105","例4.6.10":"4E105","4.6例题10":"4E105","例题4.6.10":"4E105","4.6典型例10":"4E105","典型例4.6.10":"4E105","4.6例10(2)":"4E106","例4.6.10(2)":"4E106","4.6例题10(2)":"4E106","例题4.6.10(2)":"4E106","4.6典型例10(2)":"4E106","典型例4.6.10(2)":"4E106","4.6例10.2":"4E106","例4.6.10.2":"4E106","4.6例题10.2":"4E106","例题4.6.10.2":"4E106","4.6典型例10.2":"4E106","典型例4.6.10.2":"4E106","4.6例11":"4E107","例4.6.11":"4E107","4.6例题11":"4E107","例题4.6.11":"4E107","4.6典型例11":"4E107","典型例4.6.11":"4E107","4.6例12":"4E108","例4.6.12":"4E108","4.6例题12":"4E108","例题4.6.12":"4E108","4.6典型例12":"4E108","典型例4.6.12":"4E108","4.6例13":"4E109","例4.6.13":"4E109","4.6例题13":"4E109","例题4.6.13":"4E109","4.6典型例13":"4E109","典型例4.6.13":"4E109","4.6例14":"4E110","例4.6.14":"4E110","4.6例题14":"4E110","例题4.6.14":"4E110","4.6典型例14":"4E110","典型例4.6.14":"4E110","4.6例15":"4E111","例4.6.15":"4E111","4.6例题15":"4E111","例题4.6.15":"4E111","4.6典型例15":"4E111","典型例4.6.15":"4E111","4.6例16":"4E112","例4.6.16":"4E112","4.6例题16":"4E112","例题4.6.16":"4E112","4.6典型例16":"4E112","典型例4.6.16":"4E112","4.6例17":"4E113","例4.6.17":"4E113","4.6例题17":"4E113","例题4.6.17":"4E113","4.6典型例17":"4E113","典型例4.6.17":"4E113","4.6例18":"4E114","例4.6.18":"4E114","4.6例题18":"4E114","例题4.6.18":"4E114","4.6典型例18":"4E114","典型例4.6.18":"4E114","4.6例19":"4E115","例4.6.19":"4E115","4.6例题19":"4E115","例题4.6.19":"4E115","4.6典型例19":"4E115","典型例4.6.19":"4E115","4.6例20":"4E116","例4.6.20":"4E116","4.6例题20":"4E116","例题4.6.20":"4E116","4.6典型例20":"4E116","典型例4.6.20":"4E116","4.6例21":"4E117","例4.6.21":"4E117","4.6例题21":"4E117","例题4.6.21":"4E117","4.6典型例21":"4E117","典型例4.6.21":"4E117","4.6例22(1)":"4E118","例4.6.22(1)":"4E118","4.6例题22(1)":"4E118","例题4.6.22(1)":"4E118","4.6典型例22(1)":"4E118","典型例4.6.22(1)":"4E118","4.6例22.1":"4E118","例4.6.22.1":"4E118","4.6例题22.1":"4E118","例题4.6.22.1":"4E118","4.6典型例22.1":"4E118","典型例4.6.22.1":"4E118","4.6例22":"4E118","例4.6.22":"4E118","4.6例题22":"4E118","例题4.6.22":"4E118","4.6典型例22":"4E118","典型例4.6.22":"4E118","4.6例22(2)":"4E119","例4.6.22(2)":"4E119","4.6例题22(2)":"4E119","例题4.6.22(2)":"4E119","4.6典型例22(2)":"4E119","典型例4.6.22(2)":"4E119","4.6例22.2":"4E119","例4.6.22.2":"4E119","4.6例题22.2":"4E119","例题4.6.22.2":"4E119","4.6典型例22.2":"4E119","典型例4.6.22.2":"4E119","4.6例22(3)":"4E120","例4.6.22(3)":"4E120","4.6例题22(3)":"4E120","例题4.6.22(3)":"4E120","4.6典型例22(3)":"4E120","典型例4.6.22(3)":"4E120","4.6例22.3":"4E120","例4.6.22.3":"4E120","4.6例题22.3":"4E120","例题4.6.22.3":"4E120","4.6典型例22.3":"4E120","典型例4.6.22.3":"4E120","4.6例22(4)":"4E121","例4.6.22(4)":"4E121","4.6例题22(4)":"4E121","例题4.6.22(4)":"4E121","4.6典型例22(4)":"4E121","典型例4.6.22(4)":"4E121","4.6例22.4":"4E121","例4.6.22.4":"4E121","4.6例题22.4":"4E121","例题4.6.22.4":"4E121","4.6典型例22.4":"4E121","典型例4.6.22.4":"4E121","4.6例23":"4E122","例4.6.23":"4E122","4.6例题23":"4E122","例题4.6.23":"4E122","4.6典型例23":"4E122","典型例4.6.23":"4E122","4.6例24":"4E123","例4.6.24":"4E123","4.6例题24":"4E123","例题4.6.24":"4E123","4.6典型例24":"4E123","典型例4.6.24":"4E123","4.6.1":"4Q126","4.6第1题":"4Q126","4.6第1":"4Q126","习题4.6.1":"4Q126","习题4.6第1题":"4Q126","习题4.6第1":"4Q126","4.6习题1":"4Q126","4.6习题第1题":"4Q126","习题4.6":"4Q126","4.6.2":"4Q127","4.6第2题":"4Q127","4.6第2":"4Q127","习题4.6.2":"4Q127","习题4.6第2题":"4Q127","习题4.6第2":"4Q127","4.6习题2":"4Q127","4.6习题第2题":"4Q127","4.6.3":"4Q128","4.6第3题":"4Q128","4.6第3":"4Q128","习题4.6.3":"4Q128","习题4.6第3题":"4Q128","习题4.6第3":"4Q128","4.6习题3":"4Q128","4.6习题第3题":"4Q128","4.6.4":"4Q129","4.6第4题":"4Q129","4.6第4":"4Q129","习题4.6.4":"4Q129","习题4.6第4题":"4Q129","习题4.6第4":"4Q129","4.6习题4":"4Q129","4.6习题第4题":"4Q129","4.6.5":"4Q130","4.6第5题":"4Q130","4.6第5":"4Q130","习题4.6.5":"4Q130","习题4.6第5题":"4Q130","习题4.6第5":"4Q130","4.6习题5":"4Q130","4.6习题第5题":"4Q130","4.6.6":"4Q131","4.6第6题":"4Q131","4.6第6":"4Q131","习题4.6.6":"4Q131","习题4.6第6题":"4Q131","习题4.6第6":"4Q131","4.6习题6":"4Q131","4.6习题第6题":"4Q131","4.6.7":"4Q132","4.6第7题":"4Q132","4.6第7":"4Q132","习题4.6.7":"4Q132","习题4.6第7题":"4Q132","习题4.6第7":"4Q132","4.6习题7":"4Q132","4.6习题第7题":"4Q132","4.6.8":"4Q133","4.6第8题":"4Q133","4.6第8":"4Q133","习题4.6.8":"4Q133","习题4.6第8题":"4Q133","习题4.6第8":"4Q133","4.6习题8":"4Q133","4.6习题第8题":"4Q133","4.6.9":"4Q134","4.6第9题":"4Q134","4.6第9":"4Q134","习题4.6.9":"4Q134","习题4.6第9题":"4Q134","习题4.6第9":"4Q134","4.6习题9":"4Q134","4.6习题第9题":"4Q134","4.6.10":"4Q135","4.6第10题":"4Q135","4.6第10":"4Q135","习题4.6.10":"4Q135","习题4.6第10题":"4Q135","习题4.6第10":"4Q135","4.6习题10":"4Q135","4.6习题第10题":"4Q135","4.6.11":"4Q136","4.6第11题":"4Q136","4.6第11":"4Q136","习题4.6.11":"4Q136","习题4.6第11题":"4Q136","习题4.6第11":"4Q136","4.6习题11":"4Q136","4.6习题第11题":"4Q136","4.6.12":"4Q137","4.6第12题":"4Q137","4.6第12":"4Q137","习题4.6.12":"4Q137","习题4.6第12题":"4Q137","习题4.6第12":"4Q137","4.6习题12":"4Q137","4.6习题第12题":"4Q137","4.6.13":"4Q138","4.6第13题":"4Q138","4.6第13":"4Q138","习题4.6.13":"4Q138","习题4.6第13题":"4Q138","习题4.6第13":"4Q138","4.6习题13":"4Q138","4.6习题第13题":"4Q138","4.6.14":"4Q139","4.6第14题":"4Q139","4.6第14":"4Q139","习题4.6.14":"4Q139","习题4.6第14题":"4Q139","习题4.6第14":"4Q139","4.6习题14":"4Q139","4.6习题第14题":"4Q139","4.7":"4K53","从kn到ks的线性映射":"4K53","第四章第7节":"4K53","第四章第七节":"4K53","第4章第7节":"4K53","第4章第七节":"4K53","矩阵的运算第7节":"4K53","矩阵的运算第七节":"4K53","矩阵运算第7节":"4K53","矩阵运算第七节":"4K53","4.7例1(1)":"4E124","例4.7.1(1)":"4E124","4.7例题1(1)":"4E124","例题4.7.1(1)":"4E124","4.7典型例1(1)":"4E124","典型例4.7.1(1)":"4E124","4.7例1.1":"4E124","例4.7.1.1":"4E124","4.7例题1.1":"4E124","例题4.7.1.1":"4E124","4.7典型例1.1":"4E124","典型例4.7.1.1":"4E124","4.7例1":"4E124","例4.7.1":"4E124","4.7例题1":"4E124","例题4.7.1":"4E124","4.7典型例1":"4E124","典型例4.7.1":"4E124","4.7例1(2)":"4E125","例4.7.1(2)":"4E125","4.7例题1(2)":"4E125","例题4.7.1(2)":"4E125","4.7典型例1(2)":"4E125","典型例4.7.1(2)":"4E125","4.7例1.2":"4E125","例4.7.1.2":"4E125","4.7例题1.2":"4E125","例题4.7.1.2":"4E125","4.7典型例1.2":"4E125","典型例4.7.1.2":"4E125","4.7例1(3)":"4E126","例4.7.1(3)":"4E126","4.7例题1(3)":"4E126","例题4.7.1(3)":"4E126","4.7典型例1(3)":"4E126","典型例4.7.1(3)":"4E126","4.7例1.3":"4E126","例4.7.1.3":"4E126","4.7例题1.3":"4E126","例题4.7.1.3":"4E126","4.7典型例1.3":"4E126","典型例4.7.1.3":"4E126","4.7例1(4)":"4E127","例4.7.1(4)":"4E127","4.7例题1(4)":"4E127","例题4.7.1(4)":"4E127","4.7典型例1(4)":"4E127","典型例4.7.1(4)":"4E127","4.7例1.4":"4E127","例4.7.1.4":"4E127","4.7例题1.4":"4E127","例题4.7.1.4":"4E127","4.7典型例1.4":"4E127","典型例4.7.1.4":"4E127","4.7例2(1)":"4E128","例4.7.2(1)":"4E128","4.7例题2(1)":"4E128","例题4.7.2(1)":"4E128","4.7典型例2(1)":"4E128","典型例4.7.2(1)":"4E128","4.7例2.1":"4E128","例4.7.2.1":"4E128","4.7例题2.1":"4E128","例题4.7.2.1":"4E128","4.7典型例2.1":"4E128","典型例4.7.2.1":"4E128","4.7例2":"4E128","例4.7.2":"4E128","4.7例题2":"4E128","例题4.7.2":"4E128","4.7典型例2":"4E128","典型例4.7.2":"4E128","4.7例2(2)":"4E129","例4.7.2(2)":"4E129","4.7例题2(2)":"4E129","例题4.7.2(2)":"4E129","4.7典型例2(2)":"4E129","典型例4.7.2(2)":"4E129","4.7例2.2":"4E129","例4.7.2.2":"4E129","4.7例题2.2":"4E129","例题4.7.2.2":"4E129","4.7典型例2.2":"4E129","典型例4.7.2.2":"4E129","4.7例3":"4E130","例4.7.3":"4E130","4.7例题3":"4E130","例题4.7.3":"4E130","4.7典型例3":"4E130","典型例4.7.3":"4E130","4.7例4":"4E131","例4.7.4":"4E131","4.7例题4":"4E131","例题4.7.4":"4E131","4.7典型例4":"4E131","典型例4.7.4":"4E131","4.7例5(1)":"4E132","例4.7.5(1)":"4E132","4.7例题5(1)":"4E132","例题4.7.5(1)":"4E132","4.7典型例5(1)":"4E132","典型例4.7.5(1)":"4E132","4.7例5.1":"4E132","例4.7.5.1":"4E132","4.7例题5.1":"4E132","例题4.7.5.1":"4E132","4.7典型例5.1":"4E132","典型例4.7.5.1":"4E132","4.7例5":"4E132","例4.7.5":"4E132","4.7例题5":"4E132","例题4.7.5":"4E132","4.7典型例5":"4E132","典型例4.7.5":"4E132","4.7例5(2)":"4E133","例4.7.5(2)":"4E133","4.7例题5(2)":"4E133","例题4.7.5(2)":"4E133","4.7典型例5(2)":"4E133","典型例4.7.5(2)":"4E133","4.7例5.2":"4E133","例4.7.5.2":"4E133","4.7例题5.2":"4E133","例题4.7.5.2":"4E133","4.7典型例5.2":"4E133","典型例4.7.5.2":"4E133","4.7例5(3)":"4E134","例4.7.5(3)":"4E134","4.7例题5(3)":"4E134","例题4.7.5(3)":"4E134","4.7典型例5(3)":"4E134","典型例4.7.5(3)":"4E134","4.7例5.3":"4E134","例4.7.5.3":"4E134","4.7例题5.3":"4E134","例题4.7.5.3":"4E134","4.7典型例5.3":"4E134","典型例4.7.5.3":"4E134","4.7例6":"4E135","例4.7.6":"4E135","4.7例题6":"4E135","例题4.7.6":"4E135","4.7典型例6":"4E135","典型例4.7.6":"4E135","4.7例7":"4E136","例4.7.7":"4E136","4.7例题7":"4E136","例题4.7.7":"4E136","4.7典型例7":"4E136","典型例4.7.7":"4E136","4.7例8":"4E137","例4.7.8":"4E137","4.7例题8":"4E137","例题4.7.8":"4E137","4.7典型例8":"4E137","典型例4.7.8":"4E137","4.7.1(1)":"4Q140","4.7第1题(1)":"4Q140","4.7第1(1)":"4Q140","习题4.7.1(1)":"4Q140","习题4.7第1题(1)":"4Q140","习题4.7第1(1)":"4Q140","4.7习题1(1)":"4Q140","4.7习题第1题(1)":"4Q140","习题4.7":"4Q140","4.7.1.1":"4Q140","4.7第1题.1":"4Q140","4.7第1.1":"4Q140","习题4.7.1.1":"4Q140","习题4.7第1题.1":"4Q140","习题4.7第1.1":"4Q140","4.7习题1.1":"4Q140","4.7习题第1题.1":"4Q140","4.7.1":"4Q140","4.7第1题":"4Q140","4.7第1":"4Q140","习题4.7.1":"4Q140","习题4.7第1题":"4Q140","习题4.7第1":"4Q140","4.7习题1":"4Q140","4.7习题第1题":"4Q140","4.7.1(2)":"4Q141","4.7第1题(2)":"4Q141","4.7第1(2)":"4Q141","习题4.7.1(2)":"4Q141","习题4.7第1题(2)":"4Q141","习题4.7第1(2)":"4Q141","4.7习题1(2)":"4Q141","4.7习题第1题(2)":"4Q141","4.7.1.2":"4Q141","4.7第1题.2":"4Q141","4.7第1.2":"4Q141","习题4.7.1.2":"4Q141","习题4.7第1题.2":"4Q141","习题4.7第1.2":"4Q141","4.7习题1.2":"4Q141","4.7习题第1题.2":"4Q141","4.7.1(3)":"4Q142","4.7第1题(3)":"4Q142","4.7第1(3)":"4Q142","习题4.7.1(3)":"4Q142","习题4.7第1题(3)":"4Q142","习题4.7第1(3)":"4Q142","4.7习题1(3)":"4Q142","4.7习题第1题(3)":"4Q142","4.7.1.3":"4Q142","4.7第1题.3":"4Q142","4.7第1.3":"4Q142","习题4.7.1.3":"4Q142","习题4.7第1题.3":"4Q142","习题4.7第1.3":"4Q142","4.7习题1.3":"4Q142","4.7习题第1题.3":"4Q142","4.7.1(4)":"4Q143","4.7第1题(4)":"4Q143","4.7第1(4)":"4Q143","习题4.7.1(4)":"4Q143","习题4.7第1题(4)":"4Q143","习题4.7第1(4)":"4Q143","4.7习题1(4)":"4Q143","4.7习题第1题(4)":"4Q143","4.7.1.4":"4Q143","4.7第1题.4":"4Q143","4.7第1.4":"4Q143","习题4.7.1.4":"4Q143","习题4.7第1题.4":"4Q143","习题4.7第1.4":"4Q143","4.7习题1.4":"4Q143","4.7习题第1题.4":"4Q143","4.7.2(1)":"4Q144","4.7第2题(1)":"4Q144","4.7第2(1)":"4Q144","习题4.7.2(1)":"4Q144","习题4.7第2题(1)":"4Q144","习题4.7第2(1)":"4Q144","4.7习题2(1)":"4Q144","4.7习题第2题(1)":"4Q144","4.7.2.1":"4Q144","4.7第2题.1":"4Q144","4.7第2.1":"4Q144","习题4.7.2.1":"4Q144","习题4.7第2题.1":"4Q144","习题4.7第2.1":"4Q144","4.7习题2.1":"4Q144","4.7习题第2题.1":"4Q144","4.7.2":"4Q144","4.7第2题":"4Q144","4.7第2":"4Q144","习题4.7.2":"4Q144","习题4.7第2题":"4Q144","习题4.7第2":"4Q144","4.7习题2":"4Q144","4.7习题第2题":"4Q144","4.7.2(2)":"4Q145","4.7第2题(2)":"4Q145","4.7第2(2)":"4Q145","习题4.7.2(2)":"4Q145","习题4.7第2题(2)":"4Q145","习题4.7第2(2)":"4Q145","4.7习题2(2)":"4Q145","4.7习题第2题(2)":"4Q145","4.7.2.2":"4Q145","4.7第2题.2":"4Q145","4.7第2.2":"4Q145","习题4.7.2.2":"4Q145","习题4.7第2题.2":"4Q145","习题4.7第2.2":"4Q145","4.7习题2.2":"4Q145","4.7习题第2题.2":"4Q145","4.7.2(3)":"4Q146","4.7第2题(3)":"4Q146","4.7第2(3)":"4Q146","习题4.7.2(3)":"4Q146","习题4.7第2题(3)":"4Q146","习题4.7第2(3)":"4Q146","4.7习题2(3)":"4Q146","4.7习题第2题(3)":"4Q146","4.7.2.3":"4Q146","4.7第2题.3":"4Q146","4.7第2.3":"4Q146","习题4.7.2.3":"4Q146","习题4.7第2题.3":"4Q146","习题4.7第2.3":"4Q146","4.7习题2.3":"4Q146","4.7习题第2题.3":"4Q146","4.7.3":"4Q147","4.7第3题":"4Q147","4.7第3":"4Q147","习题4.7.3":"4Q147","习题4.7第3题":"4Q147","习题4.7第3":"4Q147","4.7习题3":"4Q147","4.7习题第3题":"4Q147","4.7.4":"4Q148","4.7第4题":"4Q148","4.7第4":"4Q148","习题4.7.4":"4Q148","习题4.7第4题":"4Q148","习题4.7第4":"4Q148","4.7习题4":"4Q148","4.7习题第4题":"4Q148","4.7.5":"4Q149","4.7第5题":"4Q149","4.7第5":"4Q149","习题4.7.5":"4Q149","习题4.7第5题":"4Q149","习题4.7第5":"4Q149","4.7习题5":"4Q149","4.7习题第5题":"4Q149","4.7.6":"4Q150","4.7第6题":"4Q150","4.7第6":"4Q150","习题4.7.6":"4Q150","习题4.7第6题":"4Q150","习题4.7第6":"4Q150","4.7习题6":"4Q150","4.7习题第6题":"4Q150","4.7.7":"4Q151","4.7第7题":"4Q151","4.7第7":"4Q151","习题4.7.7":"4Q151","习题4.7第7题":"4Q151","习题4.7第7":"4Q151","4.7习题7":"4Q151","4.7习题第7题":"4Q151","4.7.8":"4Q152","4.7第8题":"4Q152","4.7第8":"4Q152","习题4.7.8":"4Q152","习题4.7第8题":"4Q152","习题4.7第8":"4Q152","4.7习题8":"4Q152","4.7习题第8题":"4Q152","4.7.9(1)":"4Q153","4.7第9题(1)":"4Q153","4.7第9(1)":"4Q153","习题4.7.9(1)":"4Q153","习题4.7第9题(1)":"4Q153","习题4.7第9(1)":"4Q153","4.7习题9(1)":"4Q153","4.7习题第9题(1)":"4Q153","4.7.9.1":"4Q153","4.7第9题.1":"4Q153","4.7第9.1":"4Q153","习题4.7.9.1":"4Q153","习题4.7第9题.1":"4Q153","习题4.7第9.1":"4Q153","4.7习题9.1":"4Q153","4.7习题第9题.1":"4Q153","4.7.9":"4Q153","4.7第9题":"4Q153","4.7第9":"4Q153","习题4.7.9":"4Q153","习题4.7第9题":"4Q153","习题4.7第9":"4Q153","4.7习题9":"4Q153","4.7习题第9题":"4Q153","4.7.9(2)":"4Q154","4.7第9题(2)":"4Q154","4.7第9(2)":"4Q154","习题4.7.9(2)":"4Q154","习题4.7第9题(2)":"4Q154","习题4.7第9(2)":"4Q154","4.7习题9(2)":"4Q154","4.7习题第9题(2)":"4Q154","4.7.9.2":"4Q154","4.7第9题.2":"4Q154","4.7第9.2":"4Q154","习题4.7.9.2":"4Q154","习题4.7第9题.2":"4Q154","习题4.7第9.2":"4Q154","4.7习题9.2":"4Q154","4.7习题第9题.2":"4Q154","补充题四":"4Q155","补充题四1":"4Q155","补充题四第1题":"4Q155","补充题四.1":"4Q155","第四章补充题":"4Q155","第四章补充题1":"4Q155","第四章补充题第1题":"4Q155","第四章补充题.1":"4Q155","第4章补充题":"4Q155","第4章补充题1":"4Q155","第4章补充题第1题":"4Q155","第4章补充题.1":"4Q155","矩阵运算补充题":"4Q155","矩阵运算补充题1":"4Q155","矩阵运算补充题第1题":"4Q155","矩阵运算补充题.1":"4Q155","第四章补充题四":"4Q155","第四章补充题四1":"4Q155","第四章补充题四第1题":"4Q155","第四章补充题四.1":"4Q155","补充题四2":"4Q156","补充题四第2题":"4Q156","补充题四.2":"4Q156","第四章补充题2":"4Q156","第四章补充题第2题":"4Q156","第四章补充题.2":"4Q156","第4章补充题2":"4Q156","第4章补充题第2题":"4Q156","第4章补充题.2":"4Q156","矩阵运算补充题2":"4Q156","矩阵运算补充题第2题":"4Q156","矩阵运算补充题.2":"4Q156","第四章补充题四2":"4Q156","第四章补充题四第2题":"4Q156","第四章补充题四.2":"4Q156","补充题四3":"4Q157","补充题四第3题":"4Q157","补充题四.3":"4Q157","第四章补充题3":"4Q157","第四章补充题第3题":"4Q157","第四章补充题.3":"4Q157","第4章补充题3":"4Q157","第4章补充题第3题":"4Q157","第4章补充题.3":"4Q157","矩阵运算补充题3":"4Q157","矩阵运算补充题第3题":"4Q157","矩阵运算补充题.3":"4Q157","第四章补充题四3":"4Q157","第四章补充题四第3题":"4Q157","第四章补充题四.3":"4Q157","补充题四4":"4Q158","补充题四第4题":"4Q158","补充题四.4":"4Q158","第四章补充题4":"4Q158","第四章补充题第4题":"4Q158","第四章补充题.4":"4Q158","第4章补充题4":"4Q158","第4章补充题第4题":"4Q158","第4章补充题.4":"4Q158","矩阵运算补充题4":"4Q158","矩阵运算补充题第4题":"4Q158","矩阵运算补充题.4":"4Q158","第四章补充题四4":"4Q158","第四章补充题四第4题":"4Q158","第四章补充题四.4":"4Q158","补充题四5":"4Q159","补充题四第5题":"4Q159","补充题四.5":"4Q159","第四章补充题5":"4Q159","第四章补充题第5题":"4Q159","第四章补充题.5":"4Q159","第4章补充题5":"4Q159","第4章补充题第5题":"4Q159","第4章补充题.5":"4Q159","矩阵运算补充题5":"4Q159","矩阵运算补充题第5题":"4Q159","矩阵运算补充题.5":"4Q159","第四章补充题四5":"4Q159","第四章补充题四第5题":"4Q159","第四章补充题四.5":"4Q159","补充题四6":"4Q160","补充题四第6题":"4Q160","补充题四.6":"4Q160","第四章补充题6":"4Q160","第四章补充题第6题":"4Q160","第四章补充题.6":"4Q160","第4章补充题6":"4Q160","第4章补充题第6题":"4Q160","第4章补充题.6":"4Q160","矩阵运算补充题6":"4Q160","矩阵运算补充题第6题":"4Q160","矩阵运算补充题.6":"4Q160","第四章补充题四6":"4Q160","第四章补充题四第6题":"4Q160","第四章补充题四.6":"4Q160","补充题四7":"4Q161","补充题四第7题":"4Q161","补充题四.7":"4Q161","第四章补充题7":"4Q161","第四章补充题第7题":"4Q161","第四章补充题.7":"4Q161","第4章补充题7":"4Q161","第4章补充题第7题":"4Q161","第4章补充题.7":"4Q161","矩阵运算补充题7":"4Q161","矩阵运算补充题第7题":"4Q161","矩阵运算补充题.7":"4Q161","第四章补充题四7":"4Q161","第四章补充题四第7题":"4Q161","第四章补充题四.7":"4Q161","补充题四8":"4Q162","补充题四第8题":"4Q162","补充题四.8":"4Q162","第四章补充题8":"4Q162","第四章补充题第8题":"4Q162","第四章补充题.8":"4Q162","第4章补充题8":"4Q162","第4章补充题第8题":"4Q162","第4章补充题.8":"4Q162","矩阵运算补充题8":"4Q162","矩阵运算补充题第8题":"4Q162","矩阵运算补充题.8":"4Q162","第四章补充题四8":"4Q162","第四章补充题四第8题":"4Q162","第四章补充题四.8":"4Q162","补充题四9(1)":"4Q163","补充题四第9题(1)":"4Q163","补充题四.9(1)":"4Q163","补充题四9.1":"4Q163","补充题四第9题.1":"4Q163","补充题四.9.1":"4Q163","补充题四9":"4Q163","补充题四第9题":"4Q163","补充题四.9":"4Q163","第四章补充题9(1)":"4Q163","第四章补充题第9题(1)":"4Q163","第四章补充题.9(1)":"4Q163","第四章补充题9.1":"4Q163","第四章补充题第9题.1":"4Q163","第四章补充题.9.1":"4Q163","第四章补充题9":"4Q163","第四章补充题第9题":"4Q163","第四章补充题.9":"4Q163","第4章补充题9(1)":"4Q163","第4章补充题第9题(1)":"4Q163","第4章补充题.9(1)":"4Q163","第4章补充题9.1":"4Q163","第4章补充题第9题.1":"4Q163","第4章补充题.9.1":"4Q163","第4章补充题9":"4Q163","第4章补充题第9题":"4Q163","第4章补充题.9":"4Q163","矩阵运算补充题9(1)":"4Q163","矩阵运算补充题第9题(1)":"4Q163","矩阵运算补充题.9(1)":"4Q163","矩阵运算补充题9.1":"4Q163","矩阵运算补充题第9题.1":"4Q163","矩阵运算补充题.9.1":"4Q163","矩阵运算补充题9":"4Q163","矩阵运算补充题第9题":"4Q163","矩阵运算补充题.9":"4Q163","第四章补充题四9(1)":"4Q163","第四章补充题四第9题(1)":"4Q163","第四章补充题四.9(1)":"4Q163","第四章补充题四9.1":"4Q163","第四章补充题四第9题.1":"4Q163","第四章补充题四.9.1":"4Q163","第四章补充题四9":"4Q163","第四章补充题四第9题":"4Q163","第四章补充题四.9":"4Q163","补充题四9(2)":"4Q164","补充题四第9题(2)":"4Q164","补充题四.9(2)":"4Q164","补充题四9.2":"4Q164","补充题四第9题.2":"4Q164","补充题四.9.2":"4Q164","第四章补充题9(2)":"4Q164","第四章补充题第9题(2)":"4Q164","第四章补充题.9(2)":"4Q164","第四章补充题9.2":"4Q164","第四章补充题第9题.2":"4Q164","第四章补充题.9.2":"4Q164","第4章补充题9(2)":"4Q164","第4章补充题第9题(2)":"4Q164","第4章补充题.9(2)":"4Q164","第4章补充题9.2":"4Q164","第4章补充题第9题.2":"4Q164","第4章补充题.9.2":"4Q164","矩阵运算补充题9(2)":"4Q164","矩阵运算补充题第9题(2)":"4Q164","矩阵运算补充题.9(2)":"4Q164","矩阵运算补充题9.2":"4Q164","矩阵运算补充题第9题.2":"4Q164","矩阵运算补充题.9.2":"4Q164","第四章补充题四9(2)":"4Q164","第四章补充题四第9题(2)":"4Q164","第四章补充题四.9(2)":"4Q164","第四章补充题四9.2":"4Q164","第四章补充题四第9题.2":"4Q164","第四章补充题四.9.2":"4Q164","补充题四9(3)":"4Q165","补充题四第9题(3)":"4Q165","补充题四.9(3)":"4Q165","补充题四9.3":"4Q165","补充题四第9题.3":"4Q165","补充题四.9.3":"4Q165","第四章补充题9(3)":"4Q165","第四章补充题第9题(3)":"4Q165","第四章补充题.9(3)":"4Q165","第四章补充题9.3":"4Q165","第四章补充题第9题.3":"4Q165","第四章补充题.9.3":"4Q165","第4章补充题9(3)":"4Q165","第4章补充题第9题(3)":"4Q165","第4章补充题.9(3)":"4Q165","第4章补充题9.3":"4Q165","第4章补充题第9题.3":"4Q165","第4章补充题.9.3":"4Q165","矩阵运算补充题9(3)":"4Q165","矩阵运算补充题第9题(3)":"4Q165","矩阵运算补充题.9(3)":"4Q165","矩阵运算补充题9.3":"4Q165","矩阵运算补充题第9题.3":"4Q165","矩阵运算补充题.9.3":"4Q165","第四章补充题四9(3)":"4Q165","第四章补充题四第9题(3)":"4Q165","第四章补充题四.9(3)":"4Q165","第四章补充题四9.3":"4Q165","第四章补充题四第9题.3":"4Q165","第四章补充题四.9.3":"4Q165","补充题四9(4)":"4Q166","补充题四第9题(4)":"4Q166","补充题四.9(4)":"4Q166","补充题四9.4":"4Q166","补充题四第9题.4":"4Q166","补充题四.9.4":"4Q166","第四章补充题9(4)":"4Q166","第四章补充题第9题(4)":"4Q166","第四章补充题.9(4)":"4Q166","第四章补充题9.4":"4Q166","第四章补充题第9题.4":"4Q166","第四章补充题.9.4":"4Q166","第4章补充题9(4)":"4Q166","第4章补充题第9题(4)":"4Q166","第4章补充题.9(4)":"4Q166","第4章补充题9.4":"4Q166","第4章补充题第9题.4":"4Q166","第4章补充题.9.4":"4Q166","矩阵运算补充题9(4)":"4Q166","矩阵运算补充题第9题(4)":"4Q166","矩阵运算补充题.9(4)":"4Q166","矩阵运算补充题9.4":"4Q166","矩阵运算补充题第9题.4":"4Q166","矩阵运算补充题.9.4":"4Q166","第四章补充题四9(4)":"4Q166","第四章补充题四第9题(4)":"4Q166","第四章补充题四.9(4)":"4Q166","第四章补充题四9.4":"4Q166","第四章补充题四第9题.4":"4Q166","第四章补充题四.9.4":"4Q166","补充题四10":"4Q167","补充题四第10题":"4Q167","补充题四.10":"4Q167","第四章补充题10":"4Q167","第四章补充题第10题":"4Q167","第四章补充题.10":"4Q167","第4章补充题10":"4Q167","第4章补充题第10题":"4Q167","第4章补充题.10":"4Q167","矩阵运算补充题10":"4Q167","矩阵运算补充题第10题":"4Q167","矩阵运算补充题.10":"4Q167","第四章补充题四10":"4Q167","第四章补充题四第10题":"4Q167","第四章补充题四.10":"4Q167","补充题四11(1)":"4Q168","补充题四第11题(1)":"4Q168","补充题四.11(1)":"4Q168","补充题四11.1":"4Q168","补充题四第11题.1":"4Q168","补充题四.11.1":"4Q168","补充题四11":"4Q168","补充题四第11题":"4Q168","补充题四.11":"4Q168","第四章补充题11(1)":"4Q168","第四章补充题第11题(1)":"4Q168","第四章补充题.11(1)":"4Q168","第四章补充题11.1":"4Q168","第四章补充题第11题.1":"4Q168","第四章补充题.11.1":"4Q168","第四章补充题11":"4Q168","第四章补充题第11题":"4Q168","第四章补充题.11":"4Q168","第4章补充题11(1)":"4Q168","第4章补充题第11题(1)":"4Q168","第4章补充题.11(1)":"4Q168","第4章补充题11.1":"4Q168","第4章补充题第11题.1":"4Q168","第4章补充题.11.1":"4Q168","第4章补充题11":"4Q168","第4章补充题第11题":"4Q168","第4章补充题.11":"4Q168","矩阵运算补充题11(1)":"4Q168","矩阵运算补充题第11题(1)":"4Q168","矩阵运算补充题.11(1)":"4Q168","矩阵运算补充题11.1":"4Q168","矩阵运算补充题第11题.1":"4Q168","矩阵运算补充题.11.1":"4Q168","矩阵运算补充题11":"4Q168","矩阵运算补充题第11题":"4Q168","矩阵运算补充题.11":"4Q168","第四章补充题四11(1)":"4Q168","第四章补充题四第11题(1)":"4Q168","第四章补充题四.11(1)":"4Q168","第四章补充题四11.1":"4Q168","第四章补充题四第11题.1":"4Q168","第四章补充题四.11.1":"4Q168","第四章补充题四11":"4Q168","第四章补充题四第11题":"4Q168","第四章补充题四.11":"4Q168","补充题四11(2)":"4Q169","补充题四第11题(2)":"4Q169","补充题四.11(2)":"4Q169","补充题四11.2":"4Q169","补充题四第11题.2":"4Q169","补充题四.11.2":"4Q169","第四章补充题11(2)":"4Q169","第四章补充题第11题(2)":"4Q169","第四章补充题.11(2)":"4Q169","第四章补充题11.2":"4Q169","第四章补充题第11题.2":"4Q169","第四章补充题.11.2":"4Q169","第4章补充题11(2)":"4Q169","第4章补充题第11题(2)":"4Q169","第4章补充题.11(2)":"4Q169","第4章补充题11.2":"4Q169","第4章补充题第11题.2":"4Q169","第4章补充题.11.2":"4Q169","矩阵运算补充题11(2)":"4Q169","矩阵运算补充题第11题(2)":"4Q169","矩阵运算补充题.11(2)":"4Q169","矩阵运算补充题11.2":"4Q169","矩阵运算补充题第11题.2":"4Q169","矩阵运算补充题.11.2":"4Q169","第四章补充题四11(2)":"4Q169","第四章补充题四第11题(2)":"4Q169","第四章补充题四.11(2)":"4Q169","第四章补充题四11.2":"4Q169","第四章补充题四第11题.2":"4Q169","第四章补充题四.11.2":"4Q169","补充题四11(3)":"4Q170","补充题四第11题(3)":"4Q170","补充题四.11(3)":"4Q170","补充题四11.3":"4Q170","补充题四第11题.3":"4Q170","补充题四.11.3":"4Q170","第四章补充题11(3)":"4Q170","第四章补充题第11题(3)":"4Q170","第四章补充题.11(3)":"4Q170","第四章补充题11.3":"4Q170","第四章补充题第11题.3":"4Q170","第四章补充题.11.3":"4Q170","第4章补充题11(3)":"4Q170","第4章补充题第11题(3)":"4Q170","第4章补充题.11(3)":"4Q170","第4章补充题11.3":"4Q170","第4章补充题第11题.3":"4Q170","第4章补充题.11.3":"4Q170","矩阵运算补充题11(3)":"4Q170","矩阵运算补充题第11题(3)":"4Q170","矩阵运算补充题.11(3)":"4Q170","矩阵运算补充题11.3":"4Q170","矩阵运算补充题第11题.3":"4Q170","矩阵运算补充题.11.3":"4Q170","第四章补充题四11(3)":"4Q170","第四章补充题四第11题(3)":"4Q170","第四章补充题四.11(3)":"4Q170","第四章补充题四11.3":"4Q170","第四章补充题四第11题.3":"4Q170","第四章补充题四.11.3":"4Q170","补充题四11(4)":"4Q171","补充题四第11题(4)":"4Q171","补充题四.11(4)":"4Q171","补充题四11.4":"4Q171","补充题四第11题.4":"4Q171","补充题四.11.4":"4Q171","第四章补充题11(4)":"4Q171","第四章补充题第11题(4)":"4Q171","第四章补充题.11(4)":"4Q171","第四章补充题11.4":"4Q171","第四章补充题第11题.4":"4Q171","第四章补充题.11.4":"4Q171","第4章补充题11(4)":"4Q171","第4章补充题第11题(4)":"4Q171","第4章补充题.11(4)":"4Q171","第4章补充题11.4":"4Q171","第4章补充题第11题.4":"4Q171","第4章补充题.11.4":"4Q171","矩阵运算补充题11(4)":"4Q171","矩阵运算补充题第11题(4)":"4Q171","矩阵运算补充题.11(4)":"4Q171","矩阵运算补充题11.4":"4Q171","矩阵运算补充题第11题.4":"4Q171","矩阵运算补充题.11.4":"4Q171","第四章补充题四11(4)":"4Q171","第四章补充题四第11题(4)":"4Q171","第四章补充题四.11(4)":"4Q171","第四章补充题四11.4":"4Q171","第四章补充题四第11题.4":"4Q171","第四章补充题四.11.4":"4Q171","补充题四12":"4Q172","补充题四第12题":"4Q172","补充题四.12":"4Q172","第四章补充题12":"4Q172","第四章补充题第12题":"4Q172","第四章补充题.12":"4Q172","第4章补充题12":"4Q172","第4章补充题第12题":"4Q172","第4章补充题.12":"4Q172","矩阵运算补充题12":"4Q172","矩阵运算补充题第12题":"4Q172","矩阵运算补充题.12":"4Q172","第四章补充题四12":"4Q172","第四章补充题四第12题":"4Q172","第四章补充题四.12":"4Q172","补充题四13":"4Q173","补充题四第13题":"4Q173","补充题四.13":"4Q173","第四章补充题13":"4Q173","第四章补充题第13题":"4Q173","第四章补充题.13":"4Q173","第4章补充题13":"4Q173","第4章补充题第13题":"4Q173","第4章补充题.13":"4Q173","矩阵运算补充题13":"4Q173","矩阵运算补充题第13题":"4Q173","矩阵运算补充题.13":"4Q173","第四章补充题四13":"4Q173","第四章补充题四第13题":"4Q173","第四章补充题四.13":"4Q173","补充题四14(1)":"4Q174","补充题四第14题(1)":"4Q174","补充题四.14(1)":"4Q174","补充题四14.1":"4Q174","补充题四第14题.1":"4Q174","补充题四.14.1":"4Q174","补充题四14":"4Q174","补充题四第14题":"4Q174","补充题四.14":"4Q174","第四章补充题14(1)":"4Q174","第四章补充题第14题(1)":"4Q174","第四章补充题.14(1)":"4Q174","第四章补充题14.1":"4Q174","第四章补充题第14题.1":"4Q174","第四章补充题.14.1":"4Q174","第四章补充题14":"4Q174","第四章补充题第14题":"4Q174","第四章补充题.14":"4Q174","第4章补充题14(1)":"4Q174","第4章补充题第14题(1)":"4Q174","第4章补充题.14(1)":"4Q174","第4章补充题14.1":"4Q174","第4章补充题第14题.1":"4Q174","第4章补充题.14.1":"4Q174","第4章补充题14":"4Q174","第4章补充题第14题":"4Q174","第4章补充题.14":"4Q174","矩阵运算补充题14(1)":"4Q174","矩阵运算补充题第14题(1)":"4Q174","矩阵运算补充题.14(1)":"4Q174","矩阵运算补充题14.1":"4Q174","矩阵运算补充题第14题.1":"4Q174","矩阵运算补充题.14.1":"4Q174","矩阵运算补充题14":"4Q174","矩阵运算补充题第14题":"4Q174","矩阵运算补充题.14":"4Q174","第四章补充题四14(1)":"4Q174","第四章补充题四第14题(1)":"4Q174","第四章补充题四.14(1)":"4Q174","第四章补充题四14.1":"4Q174","第四章补充题四第14题.1":"4Q174","第四章补充题四.14.1":"4Q174","第四章补充题四14":"4Q174","第四章补充题四第14题":"4Q174","第四章补充题四.14":"4Q174","补充题四14(2)":"4Q175","补充题四第14题(2)":"4Q175","补充题四.14(2)":"4Q175","补充题四14.2":"4Q175","补充题四第14题.2":"4Q175","补充题四.14.2":"4Q175","第四章补充题14(2)":"4Q175","第四章补充题第14题(2)":"4Q175","第四章补充题.14(2)":"4Q175","第四章补充题14.2":"4Q175","第四章补充题第14题.2":"4Q175","第四章补充题.14.2":"4Q175","第4章补充题14(2)":"4Q175","第4章补充题第14题(2)":"4Q175","第4章补充题.14(2)":"4Q175","第4章补充题14.2":"4Q175","第4章补充题第14题.2":"4Q175","第4章补充题.14.2":"4Q175","矩阵运算补充题14(2)":"4Q175","矩阵运算补充题第14题(2)":"4Q175","矩阵运算补充题.14(2)":"4Q175","矩阵运算补充题14.2":"4Q175","矩阵运算补充题第14题.2":"4Q175","矩阵运算补充题.14.2":"4Q175","第四章补充题四14(2)":"4Q175","第四章补充题四第14题(2)":"4Q175","第四章补充题四.14(2)":"4Q175","第四章补充题四14.2":"4Q175","第四章补充题四第14题.2":"4Q175","第四章补充题四.14.2":"4Q175","补充题四14(3)":"4Q176","补充题四第14题(3)":"4Q176","补充题四.14(3)":"4Q176","补充题四14.3":"4Q176","补充题四第14题.3":"4Q176","补充题四.14.3":"4Q176","第四章补充题14(3)":"4Q176","第四章补充题第14题(3)":"4Q176","第四章补充题.14(3)":"4Q176","第四章补充题14.3":"4Q176","第四章补充题第14题.3":"4Q176","第四章补充题.14.3":"4Q176","第4章补充题14(3)":"4Q176","第4章补充题第14题(3)":"4Q176","第4章补充题.14(3)":"4Q176","第4章补充题14.3":"4Q176","第4章补充题第14题.3":"4Q176","第4章补充题.14.3":"4Q176","矩阵运算补充题14(3)":"4Q176","矩阵运算补充题第14题(3)":"4Q176","矩阵运算补充题.14(3)":"4Q176","矩阵运算补充题14.3":"4Q176","矩阵运算补充题第14题.3":"4Q176","矩阵运算补充题.14.3":"4Q176","第四章补充题四14(3)":"4Q176","第四章补充题四第14题(3)":"4Q176","第四章补充题四.14(3)":"4Q176","第四章补充题四14.3":"4Q176","第四章补充题四第14题.3":"4Q176","第四章补充题四.14.3":"4Q176","补充题四15":"4Q177","补充题四第15题":"4Q177","补充题四.15":"4Q177","第四章补充题15":"4Q177","第四章补充题第15题":"4Q177","第四章补充题.15":"4Q177","第4章补充题15":"4Q177","第4章补充题第15题":"4Q177","第4章补充题.15":"4Q177","矩阵运算补充题15":"4Q177","矩阵运算补充题第15题":"4Q177","矩阵运算补充题.15":"4Q177","第四章补充题四15":"4Q177","第四章补充题四第15题":"4Q177","第四章补充题四.15":"4Q177","补充题四16":"4Q178","补充题四第16题":"4Q178","补充题四.16":"4Q178","第四章补充题16":"4Q178","第四章补充题第16题":"4Q178","第四章补充题.16":"4Q178","第4章补充题16":"4Q178","第4章补充题第16题":"4Q178","第4章补充题.16":"4Q178","矩阵运算补充题16":"4Q178","矩阵运算补充题第16题":"4Q178","矩阵运算补充题.16":"4Q178","第四章补充题四16":"4Q178","第四章补充题四第16题":"4Q178","第四章补充题四.16":"4Q178","补充题四17":"4Q179","补充题四第17题":"4Q179","补充题四.17":"4Q179","第四章补充题17":"4Q179","第四章补充题第17题":"4Q179","第四章补充题.17":"4Q179","第4章补充题17":"4Q179","第4章补充题第17题":"4Q179","第4章补充题.17":"4Q179","矩阵运算补充题17":"4Q179","矩阵运算补充题第17题":"4Q179","矩阵运算补充题.17":"4Q179","第四章补充题四17":"4Q179","第四章补充题四第17题":"4Q179","第四章补充题四.17":"4Q179","补充题四18":"4Q180","补充题四第18题":"4Q180","补充题四.18":"4Q180","第四章补充题18":"4Q180","第四章补充题第18题":"4Q180","第四章补充题.18":"4Q180","第4章补充题18":"4Q180","第4章补充题第18题":"4Q180","第4章补充题.18":"4Q180","矩阵运算补充题18":"4Q180","矩阵运算补充题第18题":"4Q180","矩阵运算补充题.18":"4Q180","第四章补充题四18":"4Q180","第四章补充题四第18题":"4Q180","第四章补充题四.18":"4Q180","补充题四19":"4Q181","补充题四第19题":"4Q181","补充题四.19":"4Q181","第四章补充题19":"4Q181","第四章补充题第19题":"4Q181","第四章补充题.19":"4Q181","第4章补充题19":"4Q181","第4章补充题第19题":"4Q181","第4章补充题.19":"4Q181","矩阵运算补充题19":"4Q181","矩阵运算补充题第19题":"4Q181","矩阵运算补充题.19":"4Q181","第四章补充题四19":"4Q181","第四章补充题四第19题":"4Q181","第四章补充题四.19":"4Q181","补充题四20":"4Q182","补充题四第20题":"4Q182","补充题四.20":"4Q182","第四章补充题20":"4Q182","第四章补充题第20题":"4Q182","第四章补充题.20":"4Q182","第4章补充题20":"4Q182","第4章补充题第20题":"4Q182","第4章补充题.20":"4Q182","矩阵运算补充题20":"4Q182","矩阵运算补充题第20题":"4Q182","矩阵运算补充题.20":"4Q182","第四章补充题四20":"4Q182","第四章补充题四第20题":"4Q182","第四章补充题四.20":"4Q182","补充题四21":"4Q183","补充题四第21题":"4Q183","补充题四.21":"4Q183","第四章补充题21":"4Q183","第四章补充题第21题":"4Q183","第四章补充题.21":"4Q183","第4章补充题21":"4Q183","第4章补充题第21题":"4Q183","第4章补充题.21":"4Q183","矩阵运算补充题21":"4Q183","矩阵运算补充题第21题":"4Q183","矩阵运算补充题.21":"4Q183","第四章补充题四21":"4Q183","第四章补充题四第21题":"4Q183","第四章补充题四.21":"4Q183","补充题四22":"4Q184","补充题四第22题":"4Q184","补充题四.22":"4Q184","第四章补充题22":"4Q184","第四章补充题第22题":"4Q184","第四章补充题.22":"4Q184","第4章补充题22":"4Q184","第4章补充题第22题":"4Q184","第4章补充题.22":"4Q184","矩阵运算补充题22":"4Q184","矩阵运算补充题第22题":"4Q184","矩阵运算补充题.22":"4Q184","第四章补充题四22":"4Q184","第四章补充题四第22题":"4Q184","第四章补充题四.22":"4Q184","补充题四23":"4Q185","补充题四第23题":"4Q185","补充题四.23":"4Q185","第四章补充题23":"4Q185","第四章补充题第23题":"4Q185","第四章补充题.23":"4Q185","第4章补充题23":"4Q185","第4章补充题第23题":"4Q185","第4章补充题.23":"4Q185","矩阵运算补充题23":"4Q185","矩阵运算补充题第23题":"4Q185","矩阵运算补充题.23":"4Q185","第四章补充题四23":"4Q185","第四章补充题四第23题":"4Q185","第四章补充题四.23":"4Q185","补充题四24":"4Q186","补充题四第24题":"4Q186","补充题四.24":"4Q186","第四章补充题24":"4Q186","第四章补充题第24题":"4Q186","第四章补充题.24":"4Q186","第4章补充题24":"4Q186","第4章补充题第24题":"4Q186","第4章补充题.24":"4Q186","矩阵运算补充题24":"4Q186","矩阵运算补充题第24题":"4Q186","矩阵运算补充题.24":"4Q186","第四章补充题四24":"4Q186","第四章补充题四第24题":"4Q186","第四章补充题四.24":"4Q186","补充题四25":"4Q187","补充题四第25题":"4Q187","补充题四.25":"4Q187","第四章补充题25":"4Q187","第四章补充题第25题":"4Q187","第四章补充题.25":"4Q187","第4章补充题25":"4Q187","第4章补充题第25题":"4Q187","第4章补充题.25":"4Q187","矩阵运算补充题25":"4Q187","矩阵运算补充题第25题":"4Q187","矩阵运算补充题.25":"4Q187","第四章补充题四25":"4Q187","第四章补充题四第25题":"4Q187","第四章补充题四.25":"4Q187","补充题四26(1)":"4Q188","补充题四第26题(1)":"4Q188","补充题四.26(1)":"4Q188","补充题四26.1":"4Q188","补充题四第26题.1":"4Q188","补充题四.26.1":"4Q188","补充题四26":"4Q188","补充题四第26题":"4Q188","补充题四.26":"4Q188","第四章补充题26(1)":"4Q188","第四章补充题第26题(1)":"4Q188","第四章补充题.26(1)":"4Q188","第四章补充题26.1":"4Q188","第四章补充题第26题.1":"4Q188","第四章补充题.26.1":"4Q188","第四章补充题26":"4Q188","第四章补充题第26题":"4Q188","第四章补充题.26":"4Q188","第4章补充题26(1)":"4Q188","第4章补充题第26题(1)":"4Q188","第4章补充题.26(1)":"4Q188","第4章补充题26.1":"4Q188","第4章补充题第26题.1":"4Q188","第4章补充题.26.1":"4Q188","第4章补充题26":"4Q188","第4章补充题第26题":"4Q188","第4章补充题.26":"4Q188","矩阵运算补充题26(1)":"4Q188","矩阵运算补充题第26题(1)":"4Q188","矩阵运算补充题.26(1)":"4Q188","矩阵运算补充题26.1":"4Q188","矩阵运算补充题第26题.1":"4Q188","矩阵运算补充题.26.1":"4Q188","矩阵运算补充题26":"4Q188","矩阵运算补充题第26题":"4Q188","矩阵运算补充题.26":"4Q188","第四章补充题四26(1)":"4Q188","第四章补充题四第26题(1)":"4Q188","第四章补充题四.26(1)":"4Q188","第四章补充题四26.1":"4Q188","第四章补充题四第26题.1":"4Q188","第四章补充题四.26.1":"4Q188","第四章补充题四26":"4Q188","第四章补充题四第26题":"4Q188","第四章补充题四.26":"4Q188","补充题四26(2)":"4Q189","补充题四第26题(2)":"4Q189","补充题四.26(2)":"4Q189","补充题四26.2":"4Q189","补充题四第26题.2":"4Q189","补充题四.26.2":"4Q189","第四章补充题26(2)":"4Q189","第四章补充题第26题(2)":"4Q189","第四章补充题.26(2)":"4Q189","第四章补充题26.2":"4Q189","第四章补充题第26题.2":"4Q189","第四章补充题.26.2":"4Q189","第4章补充题26(2)":"4Q189","第4章补充题第26题(2)":"4Q189","第4章补充题.26(2)":"4Q189","第4章补充题26.2":"4Q189","第4章补充题第26题.2":"4Q189","第4章补充题.26.2":"4Q189","矩阵运算补充题26(2)":"4Q189","矩阵运算补充题第26题(2)":"4Q189","矩阵运算补充题.26(2)":"4Q189","矩阵运算补充题26.2":"4Q189","矩阵运算补充题第26题.2":"4Q189","矩阵运算补充题.26.2":"4Q189","第四章补充题四26(2)":"4Q189","第四章补充题四第26题(2)":"4Q189","第四章补充题四.26(2)":"4Q189","第四章补充题四26.2":"4Q189","第四章补充题四第26题.2":"4Q189","第四章补充题四.26.2":"4Q189","补充题四26(3)":"4Q190","补充题四第26题(3)":"4Q190","补充题四.26(3)":"4Q190","补充题四26.3":"4Q190","补充题四第26题.3":"4Q190","补充题四.26.3":"4Q190","第四章补充题26(3)":"4Q190","第四章补充题第26题(3)":"4Q190","第四章补充题.26(3)":"4Q190","第四章补充题26.3":"4Q190","第四章补充题第26题.3":"4Q190","第四章补充题.26.3":"4Q190","第4章补充题26(3)":"4Q190","第4章补充题第26题(3)":"4Q190","第4章补充题.26(3)":"4Q190","第4章补充题26.3":"4Q190","第4章补充题第26题.3":"4Q190","第4章补充题.26.3":"4Q190","矩阵运算补充题26(3)":"4Q190","矩阵运算补充题第26题(3)":"4Q190","矩阵运算补充题.26(3)":"4Q190","矩阵运算补充题26.3":"4Q190","矩阵运算补充题第26题.3":"4Q190","矩阵运算补充题.26.3":"4Q190","第四章补充题四26(3)":"4Q190","第四章补充题四第26题(3)":"4Q190","第四章补充题四.26(3)":"4Q190","第四章补充题四26.3":"4Q190","第四章补充题四第26题.3":"4Q190","第四章补充题四.26.3":"4Q190","补充题四26(4)":"4Q191","补充题四第26题(4)":"4Q191","补充题四.26(4)":"4Q191","补充题四26.4":"4Q191","补充题四第26题.4":"4Q191","补充题四.26.4":"4Q191","第四章补充题26(4)":"4Q191","第四章补充题第26题(4)":"4Q191","第四章补充题.26(4)":"4Q191","第四章补充题26.4":"4Q191","第四章补充题第26题.4":"4Q191","第四章补充题.26.4":"4Q191","第4章补充题26(4)":"4Q191","第4章补充题第26题(4)":"4Q191","第4章补充题.26(4)":"4Q191","第4章补充题26.4":"4Q191","第4章补充题第26题.4":"4Q191","第4章补充题.26.4":"4Q191","矩阵运算补充题26(4)":"4Q191","矩阵运算补充题第26题(4)":"4Q191","矩阵运算补充题.26(4)":"4Q191","矩阵运算补充题26.4":"4Q191","矩阵运算补充题第26题.4":"4Q191","矩阵运算补充题.26.4":"4Q191","第四章补充题四26(4)":"4Q191","第四章补充题四第26题(4)":"4Q191","第四章补充题四.26(4)":"4Q191","第四章补充题四26.4":"4Q191","第四章补充题四第26题.4":"4Q191","第四章补充题四.26.4":"4Q191","补充题四26(5)":"4Q192","补充题四第26题(5)":"4Q192","补充题四.26(5)":"4Q192","补充题四26.5":"4Q192","补充题四第26题.5":"4Q192","补充题四.26.5":"4Q192","第四章补充题26(5)":"4Q192","第四章补充题第26题(5)":"4Q192","第四章补充题.26(5)":"4Q192","第四章补充题26.5":"4Q192","第四章补充题第26题.5":"4Q192","第四章补充题.26.5":"4Q192","第4章补充题26(5)":"4Q192","第4章补充题第26题(5)":"4Q192","第4章补充题.26(5)":"4Q192","第4章补充题26.5":"4Q192","第4章补充题第26题.5":"4Q192","第4章补充题.26.5":"4Q192","矩阵运算补充题26(5)":"4Q192","矩阵运算补充题第26题(5)":"4Q192","矩阵运算补充题.26(5)":"4Q192","矩阵运算补充题26.5":"4Q192","矩阵运算补充题第26题.5":"4Q192","矩阵运算补充题.26.5":"4Q192","第四章补充题四26(5)":"4Q192","第四章补充题四第26题(5)":"4Q192","第四章补充题四.26(5)":"4Q192","第四章补充题四26.5":"4Q192","第四章补充题四第26题.5":"4Q192","第四章补充题四.26.5":"4Q192","补充题四26(6)":"4Q193","补充题四第26题(6)":"4Q193","补充题四.26(6)":"4Q193","补充题四26.6":"4Q193","补充题四第26题.6":"4Q193","补充题四.26.6":"4Q193","第四章补充题26(6)":"4Q193","第四章补充题第26题(6)":"4Q193","第四章补充题.26(6)":"4Q193","第四章补充题26.6":"4Q193","第四章补充题第26题.6":"4Q193","第四章补充题.26.6":"4Q193","第4章补充题26(6)":"4Q193","第4章补充题第26题(6)":"4Q193","第4章补充题.26(6)":"4Q193","第4章补充题26.6":"4Q193","第4章补充题第26题.6":"4Q193","第4章补充题.26.6":"4Q193","矩阵运算补充题26(6)":"4Q193","矩阵运算补充题第26题(6)":"4Q193","矩阵运算补充题.26(6)":"4Q193","矩阵运算补充题26.6":"4Q193","矩阵运算补充题第26题.6":"4Q193","矩阵运算补充题.26.6":"4Q193","第四章补充题四26(6)":"4Q193","第四章补充题四第26题(6)":"4Q193","第四章补充题四.26(6)":"4Q193","第四章补充题四26.6":"4Q193","第四章补充题四第26题.6":"4Q193","第四章补充题四.26.6":"4Q193","补充题四26(7)":"4Q194","补充题四第26题(7)":"4Q194","补充题四.26(7)":"4Q194","补充题四26.7":"4Q194","补充题四第26题.7":"4Q194","补充题四.26.7":"4Q194","第四章补充题26(7)":"4Q194","第四章补充题第26题(7)":"4Q194","第四章补充题.26(7)":"4Q194","第四章补充题26.7":"4Q194","第四章补充题第26题.7":"4Q194","第四章补充题.26.7":"4Q194","第4章补充题26(7)":"4Q194","第4章补充题第26题(7)":"4Q194","第4章补充题.26(7)":"4Q194","第4章补充题26.7":"4Q194","第4章补充题第26题.7":"4Q194","第4章补充题.26.7":"4Q194","矩阵运算补充题26(7)":"4Q194","矩阵运算补充题第26题(7)":"4Q194","矩阵运算补充题.26(7)":"4Q194","矩阵运算补充题26.7":"4Q194","矩阵运算补充题第26题.7":"4Q194","矩阵运算补充题.26.7":"4Q194","第四章补充题四26(7)":"4Q194","第四章补充题四第26题(7)":"4Q194","第四章补充题四.26(7)":"4Q194","第四章补充题四26.7":"4Q194","第四章补充题四第26题.7":"4Q194","第四章补充题四.26.7":"4Q194","补充题四26(8)":"4Q195","补充题四第26题(8)":"4Q195","补充题四.26(8)":"4Q195","补充题四26.8":"4Q195","补充题四第26题.8":"4Q195","补充题四.26.8":"4Q195","第四章补充题26(8)":"4Q195","第四章补充题第26题(8)":"4Q195","第四章补充题.26(8)":"4Q195","第四章补充题26.8":"4Q195","第四章补充题第26题.8":"4Q195","第四章补充题.26.8":"4Q195","第4章补充题26(8)":"4Q195","第4章补充题第26题(8)":"4Q195","第4章补充题.26(8)":"4Q195","第4章补充题26.8":"4Q195","第4章补充题第26题.8":"4Q195","第4章补充题.26.8":"4Q195","矩阵运算补充题26(8)":"4Q195","矩阵运算补充题第26题(8)":"4Q195","矩阵运算补充题.26(8)":"4Q195","矩阵运算补充题26.8":"4Q195","矩阵运算补充题第26题.8":"4Q195","矩阵运算补充题.26.8":"4Q195","第四章补充题四26(8)":"4Q195","第四章补充题四第26题(8)":"4Q195","第四章补充题四.26(8)":"4Q195","第四章补充题四26.8":"4Q195","第四章补充题四第26题.8":"4Q195","第四章补充题四.26.8":"4Q195","补充题四27":"4Q196","补充题四第27题":"4Q196","补充题四.27":"4Q196","第四章补充题27":"4Q196","第四章补充题第27题":"4Q196","第四章补充题.27":"4Q196","第4章补充题27":"4Q196","第4章补充题第27题":"4Q196","第4章补充题.27":"4Q196","矩阵运算补充题27":"4Q196","矩阵运算补充题第27题":"4Q196","矩阵运算补充题.27":"4Q196","第四章补充题四27":"4Q196","第四章补充题四第27题":"4Q196","第四章补充题四.27":"4Q196","补充题四28":"4Q197","补充题四第28题":"4Q197","补充题四.28":"4Q197","第四章补充题28":"4Q197","第四章补充题第28题":"4Q197","第四章补充题.28":"4Q197","第4章补充题28":"4Q197","第4章补充题第28题":"4Q197","第4章补充题.28":"4Q197","矩阵运算补充题28":"4Q197","矩阵运算补充题第28题":"4Q197","矩阵运算补充题.28":"4Q197","第四章补充题四28":"4Q197","第四章补充题四第28题":"4Q197","第四章补充题四.28":"4Q197","补充题四29":"4Q198","补充题四第29题":"4Q198","补充题四.29":"4Q198","第四章补充题29":"4Q198","第四章补充题第29题":"4Q198","第四章补充题.29":"4Q198","第4章补充题29":"4Q198","第4章补充题第29题":"4Q198","第4章补充题.29":"4Q198","矩阵运算补充题29":"4Q198","矩阵运算补充题第29题":"4Q198","矩阵运算补充题.29":"4Q198","第四章补充题四29":"4Q198","第四章补充题四第29题":"4Q198","第四章补充题四.29":"4Q198","补充题四30":"4Q199","补充题四第30题":"4Q199","补充题四.30":"4Q199","第四章补充题30":"4Q199","第四章补充题第30题":"4Q199","第四章补充题.30":"4Q199","第4章补充题30":"4Q199","第4章补充题第30题":"4Q199","第4章补充题.30":"4Q199","矩阵运算补充题30":"4Q199","矩阵运算补充题第30题":"4Q199","矩阵运算补充题.30":"4Q199","第四章补充题四30":"4Q199","第四章补充题四第30题":"4Q199","第四章补充题四.30":"4Q199","补充题四31":"4Q200","补充题四第31题":"4Q200","补充题四.31":"4Q200","第四章补充题31":"4Q200","第四章补充题第31题":"4Q200","第四章补充题.31":"4Q200","第4章补充题31":"4Q200","第4章补充题第31题":"4Q200","第4章补充题.31":"4Q200","矩阵运算补充题31":"4Q200","矩阵运算补充题第31题":"4Q200","矩阵运算补充题.31":"4Q200","第四章补充题四31":"4Q200","第四章补充题四第31题":"4Q200","第四章补充题四.31":"4Q200","第四章":"4K1","第4章":"4K1","矩阵的运算":"4K1","第四章矩阵的运算":"4K1","矩阵运算":"4K1","矩阵乘法":"4K4","矩阵的乘法":"4K1","矩阵加法":"4K1","矩阵乘积的秩":"4K22","乘积的秩":"4K22","秩不等式":"4K22","逆矩阵":"4K27","分块":"4K35","矩阵分块":"4K35","分块矩阵":"4K35","正交矩阵":"4K43","欧几里得空间":"4K43","线性映射":"4K59","整数矩阵":"4Q177","区组设计":"4Q168","关联矩阵":"4Q168","递推回归":"4K63","随机矩阵":"4Q163","航班":"4Q179","对合矩阵":"4Q181","幂等矩阵":"4Q182","哈达玛矩阵":"4Q186","hadamard":"4Q186","克罗内克积":"4Q188","kronecker积":"4Q188","秩一更新":"4Q199","费舍尔不等式":"4Q173","乘法结合律":"4K5","矩阵转置":"4K10","初等矩阵":"4K18","伴随矩阵":"4K28","分块乘法":"4K36","施密特正交化":"4K51","内积":"4K47"}:{"4.1":"4K1","矩阵的加法、数量乘法与乘法运算":"4K1","第四章第1节":"4K1","第四章第一节":"4K1","第4章第1节":"4K1","第4章第一节":"4K1","矩阵的运算第1节":"4K1","矩阵的运算第一节":"4K1","矩阵运算第1节":"4K1","矩阵运算第一节":"4K1","4.1例1":"4E1","例4.1.1":"4E1","4.1例题1":"4E1","例题4.1.1":"4E1","4.1典型例1":"4E1","典型例4.1.1":"4E1","4.1例2":"4E2","例4.1.2":"4E2","4.1例题2":"4E2","例题4.1.2":"4E2","4.1典型例2":"4E2","典型例4.1.2":"4E2","4.1例3":"4E3","例4.1.3":"4E3","4.1例题3":"4E3","例题4.1.3":"4E3","4.1典型例3":"4E3","典型例4.1.3":"4E3","4.1例4(1)":"4E4","例4.1.4(1)":"4E4","4.1例题4(1)":"4E4","例题4.1.4(1)":"4E4","4.1典型例4(1)":"4E4","典型例4.1.4(1)":"4E4","4.1例4.1":"4E4","例4.1.4.1":"4E4","4.1例题4.1":"4E4","例题4.1.4.1":"4E4","4.1典型例4.1":"4E4","典型例4.1.4.1":"4E4","4.1例4":"4E4","例4.1.4":"4E4","4.1例题4":"4E4","例题4.1.4":"4E4","4.1典型例4":"4E4","典型例4.1.4":"4E4","4.1例4(2)":"4E5","例4.1.4(2)":"4E5","4.1例题4(2)":"4E5","例题4.1.4(2)":"4E5","4.1典型例4(2)":"4E5","典型例4.1.4(2)":"4E5","4.1例4.2":"4E5","例4.1.4.2":"4E5","4.1例题4.2":"4E5","例题4.1.4.2":"4E5","4.1典型例4.2":"4E5","典型例4.1.4.2":"4E5","4.1例4(3)":"4E6","例4.1.4(3)":"4E6","4.1例题4(3)":"4E6","例题4.1.4(3)":"4E6","4.1典型例4(3)":"4E6","典型例4.1.4(3)":"4E6","4.1例4.3":"4E6","例4.1.4.3":"4E6","4.1例题4.3":"4E6","例题4.1.4.3":"4E6","4.1典型例4.3":"4E6","典型例4.1.4.3":"4E6","4.1例5":"4E7","例4.1.5":"4E7","4.1例题5":"4E7","例题4.1.5":"4E7","4.1典型例5":"4E7","典型例4.1.5":"4E7","4.1例6":"4E8","例4.1.6":"4E8","4.1例题6":"4E8","例题4.1.6":"4E8","4.1典型例6":"4E8","典型例4.1.6":"4E8","4.1例7":"4E9","例4.1.7":"4E9","4.1例题7":"4E9","例题4.1.7":"4E9","4.1典型例7":"4E9","典型例4.1.7":"4E9","4.1例8":"4E10","例4.1.8":"4E10","4.1例题8":"4E10","例题4.1.8":"4E10","4.1典型例8":"4E10","典型例4.1.8":"4E10","4.1例9":"4E11","例4.1.9":"4E11","4.1例题9":"4E11","例题4.1.9":"4E11","4.1典型例9":"4E11","典型例4.1.9":"4E11","4.1例10":"4E12","例4.1.10":"4E12","4.1例题10":"4E12","例题4.1.10":"4E12","4.1典型例10":"4E12","典型例4.1.10":"4E12","4.1例11":"4E13","例4.1.11":"4E13","4.1例题11":"4E13","例题4.1.11":"4E13","4.1典型例11":"4E13","典型例4.1.11":"4E13","4.1例12":"4E14","例4.1.12":"4E14","4.1例题12":"4E14","例题4.1.12":"4E14","4.1典型例12":"4E14","典型例4.1.12":"4E14","4.1.1":"4Q1","4.1第1题":"4Q1","4.1第1":"4Q1","习题4.1.1":"4Q1","习题4.1第1题":"4Q1","习题4.1第1":"4Q1","4.1习题1":"4Q1","4.1习题第1题":"4Q1","习题4.1":"4Q1","4.1.2":"4Q2","4.1第2题":"4Q2","4.1第2":"4Q2","习题4.1.2":"4Q2","习题4.1第2题":"4Q2","习题4.1第2":"4Q2","4.1习题2":"4Q2","4.1习题第2题":"4Q2","4.1.3(1)":"4Q3","4.1第3题(1)":"4Q3","4.1第3(1)":"4Q3","习题4.1.3(1)":"4Q3","习题4.1第3题(1)":"4Q3","习题4.1第3(1)":"4Q3","4.1习题3(1)":"4Q3","4.1习题第3题(1)":"4Q3","4.1.3.1":"4Q3","4.1第3题.1":"4Q3","4.1第3.1":"4Q3","习题4.1.3.1":"4Q3","习题4.1第3题.1":"4Q3","习题4.1第3.1":"4Q3","4.1习题3.1":"4Q3","4.1习题第3题.1":"4Q3","4.1.3":"4Q3","4.1第3题":"4Q3","4.1第3":"4Q3","习题4.1.3":"4Q3","习题4.1第3题":"4Q3","习题4.1第3":"4Q3","4.1习题3":"4Q3","4.1习题第3题":"4Q3","4.1.3(2)":"4Q4","4.1第3题(2)":"4Q4","4.1第3(2)":"4Q4","习题4.1.3(2)":"4Q4","习题4.1第3题(2)":"4Q4","习题4.1第3(2)":"4Q4","4.1习题3(2)":"4Q4","4.1习题第3题(2)":"4Q4","4.1.3.2":"4Q4","4.1第3题.2":"4Q4","4.1第3.2":"4Q4","习题4.1.3.2":"4Q4","习题4.1第3题.2":"4Q4","习题4.1第3.2":"4Q4","4.1习题3.2":"4Q4","4.1习题第3题.2":"4Q4","4.1.3(3)":"4Q5","4.1第3题(3)":"4Q5","4.1第3(3)":"4Q5","习题4.1.3(3)":"4Q5","习题4.1第3题(3)":"4Q5","习题4.1第3(3)":"4Q5","4.1习题3(3)":"4Q5","4.1习题第3题(3)":"4Q5","4.1.3.3":"4Q5","4.1第3题.3":"4Q5","4.1第3.3":"4Q5","习题4.1.3.3":"4Q5","习题4.1第3题.3":"4Q5","习题4.1第3.3":"4Q5","4.1习题3.3":"4Q5","4.1习题第3题.3":"4Q5","4.1.3(4)":"4Q6","4.1第3题(4)":"4Q6","4.1第3(4)":"4Q6","习题4.1.3(4)":"4Q6","习题4.1第3题(4)":"4Q6","习题4.1第3(4)":"4Q6","4.1习题3(4)":"4Q6","4.1习题第3题(4)":"4Q6","4.1.3.4":"4Q6","4.1第3题.4":"4Q6","4.1第3.4":"4Q6","习题4.1.3.4":"4Q6","习题4.1第3题.4":"4Q6","习题4.1第3.4":"4Q6","4.1习题3.4":"4Q6","4.1习题第3题.4":"4Q6","4.1.3(5)":"4Q7","4.1第3题(5)":"4Q7","4.1第3(5)":"4Q7","习题4.1.3(5)":"4Q7","习题4.1第3题(5)":"4Q7","习题4.1第3(5)":"4Q7","4.1习题3(5)":"4Q7","4.1习题第3题(5)":"4Q7","4.1.3.5":"4Q7","4.1第3题.5":"4Q7","4.1第3.5":"4Q7","习题4.1.3.5":"4Q7","习题4.1第3题.5":"4Q7","习题4.1第3.5":"4Q7","4.1习题3.5":"4Q7","4.1习题第3题.5":"4Q7","4.1.3(6)":"4Q8","4.1第3题(6)":"4Q8","4.1第3(6)":"4Q8","习题4.1.3(6)":"4Q8","习题4.1第3题(6)":"4Q8","习题4.1第3(6)":"4Q8","4.1习题3(6)":"4Q8","4.1习题第3题(6)":"4Q8","4.1.3.6":"4Q8","4.1第3题.6":"4Q8","4.1第3.6":"4Q8","习题4.1.3.6":"4Q8","习题4.1第3题.6":"4Q8","习题4.1第3.6":"4Q8","4.1习题3.6":"4Q8","4.1习题第3题.6":"4Q8","4.1.3(7)":"4Q9","4.1第3题(7)":"4Q9","4.1第3(7)":"4Q9","习题4.1.3(7)":"4Q9","习题4.1第3题(7)":"4Q9","习题4.1第3(7)":"4Q9","4.1习题3(7)":"4Q9","4.1习题第3题(7)":"4Q9","4.1.3.7":"4Q9","4.1第3题.7":"4Q9","4.1第3.7":"4Q9","习题4.1.3.7":"4Q9","习题4.1第3题.7":"4Q9","习题4.1第3.7":"4Q9","4.1习题3.7":"4Q9","4.1习题第3题.7":"4Q9","4.1.3(8)":"4Q10","4.1第3题(8)":"4Q10","4.1第3(8)":"4Q10","习题4.1.3(8)":"4Q10","习题4.1第3题(8)":"4Q10","习题4.1第3(8)":"4Q10","4.1习题3(8)":"4Q10","4.1习题第3题(8)":"4Q10","4.1.3.8":"4Q10","4.1第3题.8":"4Q10","4.1第3.8":"4Q10","习题4.1.3.8":"4Q10","习题4.1第3题.8":"4Q10","习题4.1第3.8":"4Q10","4.1习题3.8":"4Q10","4.1习题第3题.8":"4Q10","4.1.3(9)":"4Q11","4.1第3题(9)":"4Q11","4.1第3(9)":"4Q11","习题4.1.3(9)":"4Q11","习题4.1第3题(9)":"4Q11","习题4.1第3(9)":"4Q11","4.1习题3(9)":"4Q11","4.1习题第3题(9)":"4Q11","4.1.3.9":"4Q11","4.1第3题.9":"4Q11","4.1第3.9":"4Q11","习题4.1.3.9":"4Q11","习题4.1第3题.9":"4Q11","习题4.1第3.9":"4Q11","4.1习题3.9":"4Q11","4.1习题第3题.9":"4Q11","4.1.3(10)":"4Q12","4.1第3题(10)":"4Q12","4.1第3(10)":"4Q12","习题4.1.3(10)":"4Q12","习题4.1第3题(10)":"4Q12","习题4.1第3(10)":"4Q12","4.1习题3(10)":"4Q12","4.1习题第3题(10)":"4Q12","4.1.3.10":"4Q12","4.1第3题.10":"4Q12","4.1第3.10":"4Q12","习题4.1.3.10":"4Q12","习题4.1第3题.10":"4Q12","习题4.1第3.10":"4Q12","4.1习题3.10":"4Q12","4.1习题第3题.10":"4Q12","4.1.3(11)":"4Q13","4.1第3题(11)":"4Q13","4.1第3(11)":"4Q13","习题4.1.3(11)":"4Q13","习题4.1第3题(11)":"4Q13","习题4.1第3(11)":"4Q13","4.1习题3(11)":"4Q13","4.1习题第3题(11)":"4Q13","4.1.3.11":"4Q13","4.1第3题.11":"4Q13","4.1第3.11":"4Q13","习题4.1.3.11":"4Q13","习题4.1第3题.11":"4Q13","习题4.1第3.11":"4Q13","4.1习题3.11":"4Q13","4.1习题第3题.11":"4Q13","4.1.3(12)":"4Q14","4.1第3题(12)":"4Q14","4.1第3(12)":"4Q14","习题4.1.3(12)":"4Q14","习题4.1第3题(12)":"4Q14","习题4.1第3(12)":"4Q14","4.1习题3(12)":"4Q14","4.1习题第3题(12)":"4Q14","4.1.3.12":"4Q14","4.1第3题.12":"4Q14","4.1第3.12":"4Q14","习题4.1.3.12":"4Q14","习题4.1第3题.12":"4Q14","习题4.1第3.12":"4Q14","4.1习题3.12":"4Q14","4.1习题第3题.12":"4Q14","4.1.3(13)":"4Q15","4.1第3题(13)":"4Q15","4.1第3(13)":"4Q15","习题4.1.3(13)":"4Q15","习题4.1第3题(13)":"4Q15","习题4.1第3(13)":"4Q15","4.1习题3(13)":"4Q15","4.1习题第3题(13)":"4Q15","4.1.3.13":"4Q15","4.1第3题.13":"4Q15","4.1第3.13":"4Q15","习题4.1.3.13":"4Q15","习题4.1第3题.13":"4Q15","习题4.1第3.13":"4Q15","4.1习题3.13":"4Q15","4.1习题第3题.13":"4Q15","4.1.3(14)":"4Q16","4.1第3题(14)":"4Q16","4.1第3(14)":"4Q16","习题4.1.3(14)":"4Q16","习题4.1第3题(14)":"4Q16","习题4.1第3(14)":"4Q16","4.1习题3(14)":"4Q16","4.1习题第3题(14)":"4Q16","4.1.3.14":"4Q16","4.1第3题.14":"4Q16","4.1第3.14":"4Q16","习题4.1.3.14":"4Q16","习题4.1第3题.14":"4Q16","习题4.1第3.14":"4Q16","4.1习题3.14":"4Q16","4.1习题第3题.14":"4Q16","4.1.3(15)":"4Q17","4.1第3题(15)":"4Q17","4.1第3(15)":"4Q17","习题4.1.3(15)":"4Q17","习题4.1第3题(15)":"4Q17","习题4.1第3(15)":"4Q17","4.1习题3(15)":"4Q17","4.1习题第3题(15)":"4Q17","4.1.3.15":"4Q17","4.1第3题.15":"4Q17","4.1第3.15":"4Q17","习题4.1.3.15":"4Q17","习题4.1第3题.15":"4Q17","习题4.1第3.15":"4Q17","4.1习题3.15":"4Q17","4.1习题第3题.15":"4Q17","4.1.4":"4Q18","4.1第4题":"4Q18","4.1第4":"4Q18","习题4.1.4":"4Q18","习题4.1第4题":"4Q18","习题4.1第4":"4Q18","4.1习题4":"4Q18","4.1习题第4题":"4Q18","4.1.5":"4Q19","4.1第5题":"4Q19","4.1第5":"4Q19","习题4.1.5":"4Q19","习题4.1第5题":"4Q19","习题4.1第5":"4Q19","4.1习题5":"4Q19","4.1习题第5题":"4Q19","4.1.6(1)":"4Q20","4.1第6题(1)":"4Q20","4.1第6(1)":"4Q20","习题4.1.6(1)":"4Q20","习题4.1第6题(1)":"4Q20","习题4.1第6(1)":"4Q20","4.1习题6(1)":"4Q20","4.1习题第6题(1)":"4Q20","4.1.6.1":"4Q20","4.1第6题.1":"4Q20","4.1第6.1":"4Q20","习题4.1.6.1":"4Q20","习题4.1第6题.1":"4Q20","习题4.1第6.1":"4Q20","4.1习题6.1":"4Q20","4.1习题第6题.1":"4Q20","4.1.6":"4Q20","4.1第6题":"4Q20","4.1第6":"4Q20","习题4.1.6":"4Q20","习题4.1第6题":"4Q20","习题4.1第6":"4Q20","4.1习题6":"4Q20","4.1习题第6题":"4Q20","4.1.6(2)":"4Q21","4.1第6题(2)":"4Q21","4.1第6(2)":"4Q21","习题4.1.6(2)":"4Q21","习题4.1第6题(2)":"4Q21","习题4.1第6(2)":"4Q21","4.1习题6(2)":"4Q21","4.1习题第6题(2)":"4Q21","4.1.6.2":"4Q21","4.1第6题.2":"4Q21","4.1第6.2":"4Q21","习题4.1.6.2":"4Q21","习题4.1第6题.2":"4Q21","习题4.1第6.2":"4Q21","4.1习题6.2":"4Q21","4.1习题第6题.2":"4Q21","4.1.6(3)":"4Q22","4.1第6题(3)":"4Q22","4.1第6(3)":"4Q22","习题4.1.6(3)":"4Q22","习题4.1第6题(3)":"4Q22","习题4.1第6(3)":"4Q22","4.1习题6(3)":"4Q22","4.1习题第6题(3)":"4Q22","4.1.6.3":"4Q22","4.1第6题.3":"4Q22","4.1第6.3":"4Q22","习题4.1.6.3":"4Q22","习题4.1第6题.3":"4Q22","习题4.1第6.3":"4Q22","4.1习题6.3":"4Q22","4.1习题第6题.3":"4Q22","4.1.6(4)":"4Q23","4.1第6题(4)":"4Q23","4.1第6(4)":"4Q23","习题4.1.6(4)":"4Q23","习题4.1第6题(4)":"4Q23","习题4.1第6(4)":"4Q23","4.1习题6(4)":"4Q23","4.1习题第6题(4)":"4Q23","4.1.6.4":"4Q23","4.1第6题.4":"4Q23","4.1第6.4":"4Q23","习题4.1.6.4":"4Q23","习题4.1第6题.4":"4Q23","习题4.1第6.4":"4Q23","4.1习题6.4":"4Q23","4.1习题第6题.4":"4Q23","4.1.6(5)":"4Q24","4.1第6题(5)":"4Q24","4.1第6(5)":"4Q24","习题4.1.6(5)":"4Q24","习题4.1第6题(5)":"4Q24","习题4.1第6(5)":"4Q24","4.1习题6(5)":"4Q24","4.1习题第6题(5)":"4Q24","4.1.6.5":"4Q24","4.1第6题.5":"4Q24","4.1第6.5":"4Q24","习题4.1.6.5":"4Q24","习题4.1第6题.5":"4Q24","习题4.1第6.5":"4Q24","4.1习题6.5":"4Q24","4.1习题第6题.5":"4Q24","4.1.6(6)":"4Q25","4.1第6题(6)":"4Q25","4.1第6(6)":"4Q25","习题4.1.6(6)":"4Q25","习题4.1第6题(6)":"4Q25","习题4.1第6(6)":"4Q25","4.1习题6(6)":"4Q25","4.1习题第6题(6)":"4Q25","4.1.6.6":"4Q25","4.1第6题.6":"4Q25","4.1第6.6":"4Q25","习题4.1.6.6":"4Q25","习题4.1第6题.6":"4Q25","习题4.1第6.6":"4Q25","4.1习题6.6":"4Q25","4.1习题第6题.6":"4Q25","4.1.6(7)":"4Q26","4.1第6题(7)":"4Q26","4.1第6(7)":"4Q26","习题4.1.6(7)":"4Q26","习题4.1第6题(7)":"4Q26","习题4.1第6(7)":"4Q26","4.1习题6(7)":"4Q26","4.1习题第6题(7)":"4Q26","4.1.6.7":"4Q26","4.1第6题.7":"4Q26","4.1第6.7":"4Q26","习题4.1.6.7":"4Q26","习题4.1第6题.7":"4Q26","习题4.1第6.7":"4Q26","4.1习题6.7":"4Q26","4.1习题第6题.7":"4Q26","4.1.6(8)":"4Q27","4.1第6题(8)":"4Q27","4.1第6(8)":"4Q27","习题4.1.6(8)":"4Q27","习题4.1第6题(8)":"4Q27","习题4.1第6(8)":"4Q27","4.1习题6(8)":"4Q27","4.1习题第6题(8)":"4Q27","4.1.6.8":"4Q27","4.1第6题.8":"4Q27","4.1第6.8":"4Q27","习题4.1.6.8":"4Q27","习题4.1第6题.8":"4Q27","习题4.1第6.8":"4Q27","4.1习题6.8":"4Q27","4.1习题第6题.8":"4Q27","4.1.7":"4Q28","4.1第7题":"4Q28","4.1第7":"4Q28","习题4.1.7":"4Q28","习题4.1第7题":"4Q28","习题4.1第7":"4Q28","4.1习题7":"4Q28","4.1习题第7题":"4Q28","4.1.8":"4Q29","4.1第8题":"4Q29","4.1第8":"4Q29","习题4.1.8":"4Q29","习题4.1第8题":"4Q29","习题4.1第8":"4Q29","4.1习题8":"4Q29","4.1习题第8题":"4Q29","4.1.9":"4Q30","4.1第9题":"4Q30","4.1第9":"4Q30","习题4.1.9":"4Q30","习题4.1第9题":"4Q30","习题4.1第9":"4Q30","4.1习题9":"4Q30","4.1习题第9题":"4Q30","4.1.10(1)":"4Q31","4.1第10题(1)":"4Q31","4.1第10(1)":"4Q31","习题4.1.10(1)":"4Q31","习题4.1第10题(1)":"4Q31","习题4.1第10(1)":"4Q31","4.1习题10(1)":"4Q31","4.1习题第10题(1)":"4Q31","4.1.10.1":"4Q31","4.1第10题.1":"4Q31","4.1第10.1":"4Q31","习题4.1.10.1":"4Q31","习题4.1第10题.1":"4Q31","习题4.1第10.1":"4Q31","4.1习题10.1":"4Q31","4.1习题第10题.1":"4Q31","4.1.10":"4Q31","4.1第10题":"4Q31","4.1第10":"4Q31","习题4.1.10":"4Q31","习题4.1第10题":"4Q31","习题4.1第10":"4Q31","4.1习题10":"4Q31","4.1习题第10题":"4Q31","4.1.10(2)":"4Q32","4.1第10题(2)":"4Q32","4.1第10(2)":"4Q32","习题4.1.10(2)":"4Q32","习题4.1第10题(2)":"4Q32","习题4.1第10(2)":"4Q32","4.1习题10(2)":"4Q32","4.1习题第10题(2)":"4Q32","4.1.10.2":"4Q32","4.1第10题.2":"4Q32","4.1第10.2":"4Q32","习题4.1.10.2":"4Q32","习题4.1第10题.2":"4Q32","习题4.1第10.2":"4Q32","4.1习题10.2":"4Q32","4.1习题第10题.2":"4Q32","4.1.10(3)":"4Q33","4.1第10题(3)":"4Q33","4.1第10(3)":"4Q33","习题4.1.10(3)":"4Q33","习题4.1第10题(3)":"4Q33","习题4.1第10(3)":"4Q33","4.1习题10(3)":"4Q33","4.1习题第10题(3)":"4Q33","4.1.10.3":"4Q33","4.1第10题.3":"4Q33","4.1第10.3":"4Q33","习题4.1.10.3":"4Q33","习题4.1第10题.3":"4Q33","习题4.1第10.3":"4Q33","4.1习题10.3":"4Q33","4.1习题第10题.3":"4Q33","4.1.10(4)":"4Q34","4.1第10题(4)":"4Q34","4.1第10(4)":"4Q34","习题4.1.10(4)":"4Q34","习题4.1第10题(4)":"4Q34","习题4.1第10(4)":"4Q34","4.1习题10(4)":"4Q34","4.1习题第10题(4)":"4Q34","4.1.10.4":"4Q34","4.1第10题.4":"4Q34","4.1第10.4":"4Q34","习题4.1.10.4":"4Q34","习题4.1第10题.4":"4Q34","习题4.1第10.4":"4Q34","4.1习题10.4":"4Q34","4.1习题第10题.4":"4Q34","4.1.11":"4Q35","4.1第11题":"4Q35","4.1第11":"4Q35","习题4.1.11":"4Q35","习题4.1第11题":"4Q35","习题4.1第11":"4Q35","4.1习题11":"4Q35","4.1习题第11题":"4Q35","4.1.12":"4Q36","4.1第12题":"4Q36","4.1第12":"4Q36","习题4.1.12":"4Q36","习题4.1第12题":"4Q36","习题4.1第12":"4Q36","4.1习题12":"4Q36","4.1习题第12题":"4Q36","4.1.13":"4Q37","4.1第13题":"4Q37","4.1第13":"4Q37","习题4.1.13":"4Q37","习题4.1第13题":"4Q37","习题4.1第13":"4Q37","4.1习题13":"4Q37","4.1习题第13题":"4Q37","4.1.14":"4Q38","4.1第14题":"4Q38","4.1第14":"4Q38","习题4.1.14":"4Q38","习题4.1第14题":"4Q38","习题4.1第14":"4Q38","4.1习题14":"4Q38","4.1习题第14题":"4Q38","4.1.15":"4Q39","4.1第15题":"4Q39","4.1第15":"4Q39","习题4.1.15":"4Q39","习题4.1第15题":"4Q39","习题4.1第15":"4Q39","4.1习题15":"4Q39","4.1习题第15题":"4Q39","4.1.16(1)":"4Q40","4.1第16题(1)":"4Q40","4.1第16(1)":"4Q40","习题4.1.16(1)":"4Q40","习题4.1第16题(1)":"4Q40","习题4.1第16(1)":"4Q40","4.1习题16(1)":"4Q40","4.1习题第16题(1)":"4Q40","4.1.16.1":"4Q40","4.1第16题.1":"4Q40","4.1第16.1":"4Q40","习题4.1.16.1":"4Q40","习题4.1第16题.1":"4Q40","习题4.1第16.1":"4Q40","4.1习题16.1":"4Q40","4.1习题第16题.1":"4Q40","4.1.16":"4Q40","4.1第16题":"4Q40","4.1第16":"4Q40","习题4.1.16":"4Q40","习题4.1第16题":"4Q40","习题4.1第16":"4Q40","4.1习题16":"4Q40","4.1习题第16题":"4Q40","4.1.16(2)":"4Q41","4.1第16题(2)":"4Q41","4.1第16(2)":"4Q41","习题4.1.16(2)":"4Q41","习题4.1第16题(2)":"4Q41","习题4.1第16(2)":"4Q41","4.1习题16(2)":"4Q41","4.1习题第16题(2)":"4Q41","4.1.16.2":"4Q41","4.1第16题.2":"4Q41","4.1第16.2":"4Q41","习题4.1.16.2":"4Q41","习题4.1第16题.2":"4Q41","习题4.1第16.2":"4Q41","4.1习题16.2":"4Q41","4.1习题第16题.2":"4Q41","4.1.16(3)":"4Q42","4.1第16题(3)":"4Q42","4.1第16(3)":"4Q42","习题4.1.16(3)":"4Q42","习题4.1第16题(3)":"4Q42","习题4.1第16(3)":"4Q42","4.1习题16(3)":"4Q42","4.1习题第16题(3)":"4Q42","4.1.16.3":"4Q42","4.1第16题.3":"4Q42","4.1第16.3":"4Q42","习题4.1.16.3":"4Q42","习题4.1第16题.3":"4Q42","习题4.1第16.3":"4Q42","4.1习题16.3":"4Q42","4.1习题第16题.3":"4Q42","4.2":"4K13","特殊矩阵":"4K13","第四章第2节":"4K13","第四章第二节":"4K13","第4章第2节":"4K13","第4章第二节":"4K13","矩阵的运算第2节":"4K13","矩阵的运算第二节":"4K13","矩阵运算第2节":"4K13","矩阵运算第二节":"4K13","4.2例1":"4E15","例4.2.1":"4E15","4.2例题1":"4E15","例题4.2.1":"4E15","4.2典型例1":"4E15","典型例4.2.1":"4E15","4.2例2":"4E16","例4.2.2":"4E16","4.2例题2":"4E16","例题4.2.2":"4E16","4.2典型例2":"4E16","典型例4.2.2":"4E16","4.2例3":"4E17","例4.2.3":"4E17","4.2例题3":"4E17","例题4.2.3":"4E17","4.2典型例3":"4E17","典型例4.2.3":"4E17","4.2例4":"4E18","例4.2.4":"4E18","4.2例题4":"4E18","例题4.2.4":"4E18","4.2典型例4":"4E18","典型例4.2.4":"4E18","4.2例5":"4E19","例4.2.5":"4E19","4.2例题5":"4E19","例题4.2.5":"4E19","4.2典型例5":"4E19","典型例4.2.5":"4E19","4.2例6":"4E20","例4.2.6":"4E20","4.2例题6":"4E20","例题4.2.6":"4E20","4.2典型例6":"4E20","典型例4.2.6":"4E20","4.2例7":"4E21","例4.2.7":"4E21","4.2例题7":"4E21","例题4.2.7":"4E21","4.2典型例7":"4E21","典型例4.2.7":"4E21","4.2例8":"4E22","例4.2.8":"4E22","4.2例题8":"4E22","例题4.2.8":"4E22","4.2典型例8":"4E22","典型例4.2.8":"4E22","4.2例9(1)":"4E23","例4.2.9(1)":"4E23","4.2例题9(1)":"4E23","例题4.2.9(1)":"4E23","4.2典型例9(1)":"4E23","典型例4.2.9(1)":"4E23","4.2例9.1":"4E23","例4.2.9.1":"4E23","4.2例题9.1":"4E23","例题4.2.9.1":"4E23","4.2典型例9.1":"4E23","典型例4.2.9.1":"4E23","4.2例9":"4E23","例4.2.9":"4E23","4.2例题9":"4E23","例题4.2.9":"4E23","4.2典型例9":"4E23","典型例4.2.9":"4E23","4.2例9(2)":"4E24","例4.2.9(2)":"4E24","4.2例题9(2)":"4E24","例题4.2.9(2)":"4E24","4.2典型例9(2)":"4E24","典型例4.2.9(2)":"4E24","4.2例9.2":"4E24","例4.2.9.2":"4E24","4.2例题9.2":"4E24","例题4.2.9.2":"4E24","4.2典型例9.2":"4E24","典型例4.2.9.2":"4E24","4.2例10(1)":"4E25","例4.2.10(1)":"4E25","4.2例题10(1)":"4E25","例题4.2.10(1)":"4E25","4.2典型例10(1)":"4E25","典型例4.2.10(1)":"4E25","4.2例10.1":"4E25","例4.2.10.1":"4E25","4.2例题10.1":"4E25","例题4.2.10.1":"4E25","4.2典型例10.1":"4E25","典型例4.2.10.1":"4E25","4.2例10":"4E25","例4.2.10":"4E25","4.2例题10":"4E25","例题4.2.10":"4E25","4.2典型例10":"4E25","典型例4.2.10":"4E25","4.2例10(2)":"4E26","例4.2.10(2)":"4E26","4.2例题10(2)":"4E26","例题4.2.10(2)":"4E26","4.2典型例10(2)":"4E26","典型例4.2.10(2)":"4E26","4.2例10.2":"4E26","例4.2.10.2":"4E26","4.2例题10.2":"4E26","例题4.2.10.2":"4E26","4.2典型例10.2":"4E26","典型例4.2.10.2":"4E26","4.2例11":"4E27","例4.2.11":"4E27","4.2例题11":"4E27","例题4.2.11":"4E27","4.2典型例11":"4E27","典型例4.2.11":"4E27","4.2.1":"4Q43","4.2第1题":"4Q43","4.2第1":"4Q43","习题4.2.1":"4Q43","习题4.2第1题":"4Q43","习题4.2第1":"4Q43","4.2习题1":"4Q43","4.2习题第1题":"4Q43","习题4.2":"4Q43","4.2.2":"4Q44","4.2第2题":"4Q44","4.2第2":"4Q44","习题4.2.2":"4Q44","习题4.2第2题":"4Q44","习题4.2第2":"4Q44","4.2习题2":"4Q44","4.2习题第2题":"4Q44","4.2.3":"4Q45","4.2第3题":"4Q45","4.2第3":"4Q45","习题4.2.3":"4Q45","习题4.2第3题":"4Q45","习题4.2第3":"4Q45","4.2习题3":"4Q45","4.2习题第3题":"4Q45","4.2.4":"4Q46","4.2第4题":"4Q46","4.2第4":"4Q46","习题4.2.4":"4Q46","习题4.2第4题":"4Q46","习题4.2第4":"4Q46","4.2习题4":"4Q46","4.2习题第4题":"4Q46","4.2.5":"4Q47","4.2第5题":"4Q47","4.2第5":"4Q47","习题4.2.5":"4Q47","习题4.2第5题":"4Q47","习题4.2第5":"4Q47","4.2习题5":"4Q47","4.2习题第5题":"4Q47","4.2.6":"4Q48","4.2第6题":"4Q48","4.2第6":"4Q48","习题4.2.6":"4Q48","习题4.2第6题":"4Q48","习题4.2第6":"4Q48","4.2习题6":"4Q48","4.2习题第6题":"4Q48","4.2.7":"4Q49","4.2第7题":"4Q49","4.2第7":"4Q49","习题4.2.7":"4Q49","习题4.2第7题":"4Q49","习题4.2第7":"4Q49","4.2习题7":"4Q49","4.2习题第7题":"4Q49","4.2.8":"4Q50","4.2第8题":"4Q50","4.2第8":"4Q50","习题4.2.8":"4Q50","习题4.2第8题":"4Q50","习题4.2第8":"4Q50","4.2习题8":"4Q50","4.2习题第8题":"4Q50","4.2.9":"4Q51","4.2第9题":"4Q51","4.2第9":"4Q51","习题4.2.9":"4Q51","习题4.2第9题":"4Q51","习题4.2第9":"4Q51","4.2习题9":"4Q51","4.2习题第9题":"4Q51","4.2.10":"4Q52","4.2第10题":"4Q52","4.2第10":"4Q52","习题4.2.10":"4Q52","习题4.2第10题":"4Q52","习题4.2第10":"4Q52","4.2习题10":"4Q52","4.2习题第10题":"4Q52","4.2.11":"4Q53","4.2第11题":"4Q53","4.2第11":"4Q53","习题4.2.11":"4Q53","习题4.2第11题":"4Q53","习题4.2第11":"4Q53","4.2习题11":"4Q53","4.2习题第11题":"4Q53","4.2.12":"4Q54","4.2第12题":"4Q54","4.2第12":"4Q54","习题4.2.12":"4Q54","习题4.2第12题":"4Q54","习题4.2第12":"4Q54","4.2习题12":"4Q54","4.2习题第12题":"4Q54","4.2.13":"4Q55","4.2第13题":"4Q55","4.2第13":"4Q55","习题4.2.13":"4Q55","习题4.2第13题":"4Q55","习题4.2第13":"4Q55","4.2习题13":"4Q55","4.2习题第13题":"4Q55","4.3":"4K22","矩阵乘积的秩与行列式":"4K22","第四章第3节":"4K22","第四章第三节":"4K22","第4章第3节":"4K22","第4章第三节":"4K22","矩阵的运算第3节":"4K22","矩阵的运算第三节":"4K22","矩阵运算第3节":"4K22","矩阵运算第三节":"4K22","4.3例1":"4E28","例4.3.1":"4E28","4.3例题1":"4E28","例题4.3.1":"4E28","4.3典型例1":"4E28","典型例4.3.1":"4E28","4.3例2":"4E29","例4.3.2":"4E29","4.3例题2":"4E29","例题4.3.2":"4E29","4.3典型例2":"4E29","典型例4.3.2":"4E29","4.3例3":"4E30","例4.3.3":"4E30","4.3例题3":"4E30","例题4.3.3":"4E30","4.3典型例3":"4E30","典型例4.3.3":"4E30","4.3例4":"4E31","例4.3.4":"4E31","4.3例题4":"4E31","例题4.3.4":"4E31","4.3典型例4":"4E31","典型例4.3.4":"4E31","4.3例5":"4E32","例4.3.5":"4E32","4.3例题5":"4E32","例题4.3.5":"4E32","4.3典型例5":"4E32","典型例4.3.5":"4E32","4.3例6":"4E33","例4.3.6":"4E33","4.3例题6":"4E33","例题4.3.6":"4E33","4.3典型例6":"4E33","典型例4.3.6":"4E33","4.3例7":"4E34","例4.3.7":"4E34","4.3例题7":"4E34","例题4.3.7":"4E34","4.3典型例7":"4E34","典型例4.3.7":"4E34","4.3例8":"4E35","例4.3.8":"4E35","4.3例题8":"4E35","例题4.3.8":"4E35","4.3典型例8":"4E35","典型例4.3.8":"4E35","4.3例9":"4E36","例4.3.9":"4E36","4.3例题9":"4E36","例题4.3.9":"4E36","4.3典型例9":"4E36","典型例4.3.9":"4E36","4.3例10":"4E37","例4.3.10":"4E37","4.3例题10":"4E37","例题4.3.10":"4E37","4.3典型例10":"4E37","典型例4.3.10":"4E37","4.3例11":"4E38","例4.3.11":"4E38","4.3例题11":"4E38","例题4.3.11":"4E38","4.3典型例11":"4E38","典型例4.3.11":"4E38","4.3例12":"4E39","例4.3.12":"4E39","4.3例题12":"4E39","例题4.3.12":"4E39","4.3典型例12":"4E39","典型例4.3.12":"4E39","4.3例13":"4E40","例4.3.13":"4E40","4.3例题13":"4E40","例题4.3.13":"4E40","4.3典型例13":"4E40","典型例4.3.13":"4E40","4.3例14":"4E41","例4.3.14":"4E41","4.3例题14":"4E41","例题4.3.14":"4E41","4.3典型例14":"4E41","典型例4.3.14":"4E41","4.3例15":"4E42","例4.3.15":"4E42","4.3例题15":"4E42","例题4.3.15":"4E42","4.3典型例15":"4E42","典型例4.3.15":"4E42","4.3.1":"4Q56","4.3第1题":"4Q56","4.3第1":"4Q56","习题4.3.1":"4Q56","习题4.3第1题":"4Q56","习题4.3第1":"4Q56","4.3习题1":"4Q56","4.3习题第1题":"4Q56","习题4.3":"4Q56","4.3.2":"4Q57","4.3第2题":"4Q57","4.3第2":"4Q57","习题4.3.2":"4Q57","习题4.3第2题":"4Q57","习题4.3第2":"4Q57","4.3习题2":"4Q57","4.3习题第2题":"4Q57","4.3.3":"4Q58","4.3第3题":"4Q58","4.3第3":"4Q58","习题4.3.3":"4Q58","习题4.3第3题":"4Q58","习题4.3第3":"4Q58","4.3习题3":"4Q58","4.3习题第3题":"4Q58","4.3.4":"4Q59","4.3第4题":"4Q59","4.3第4":"4Q59","习题4.3.4":"4Q59","习题4.3第4题":"4Q59","习题4.3第4":"4Q59","4.3习题4":"4Q59","4.3习题第4题":"4Q59","4.3.5":"4Q60","4.3第5题":"4Q60","4.3第5":"4Q60","习题4.3.5":"4Q60","习题4.3第5题":"4Q60","习题4.3第5":"4Q60","4.3习题5":"4Q60","4.3习题第5题":"4Q60","4.3.6":"4Q61","4.3第6题":"4Q61","4.3第6":"4Q61","习题4.3.6":"4Q61","习题4.3第6题":"4Q61","习题4.3第6":"4Q61","4.3习题6":"4Q61","4.3习题第6题":"4Q61","4.3.7":"4Q62","4.3第7题":"4Q62","4.3第7":"4Q62","习题4.3.7":"4Q62","习题4.3第7题":"4Q62","习题4.3第7":"4Q62","4.3习题7":"4Q62","4.3习题第7题":"4Q62","4.3.8":"4Q63","4.3第8题":"4Q63","4.3第8":"4Q63","习题4.3.8":"4Q63","习题4.3第8题":"4Q63","习题4.3第8":"4Q63","4.3习题8":"4Q63","4.3习题第8题":"4Q63","4.3.9":"4Q64","4.3第9题":"4Q64","4.3第9":"4Q64","习题4.3.9":"4Q64","习题4.3第9题":"4Q64","习题4.3第9":"4Q64","4.3习题9":"4Q64","4.3习题第9题":"4Q64","4.3.10":"4Q65","4.3第10题":"4Q65","4.3第10":"4Q65","习题4.3.10":"4Q65","习题4.3第10题":"4Q65","习题4.3第10":"4Q65","4.3习题10":"4Q65","4.3习题第10题":"4Q65","4.3.11":"4Q66","4.3第11题":"4Q66","4.3第11":"4Q66","习题4.3.11":"4Q66","习题4.3第11题":"4Q66","习题4.3第11":"4Q66","4.3习题11":"4Q66","4.3习题第11题":"4Q66","4.3.12":"4Q67","4.3第12题":"4Q67","4.3第12":"4Q67","习题4.3.12":"4Q67","习题4.3第12题":"4Q67","习题4.3第12":"4Q67","4.3习题12":"4Q67","4.3习题第12题":"4Q67","4.3.13":"4Q68","4.3第13题":"4Q68","4.3第13":"4Q68","习题4.3.13":"4Q68","习题4.3第13题":"4Q68","习题4.3第13":"4Q68","4.3习题13":"4Q68","4.3习题第13题":"4Q68","4.3.14":"4Q69","4.3第14题":"4Q69","4.3第14":"4Q69","习题4.3.14":"4Q69","习题4.3第14题":"4Q69","习题4.3第14":"4Q69","4.3习题14":"4Q69","4.3习题第14题":"4Q69","4.3.15":"4Q70","4.3第15题":"4Q70","4.3第15":"4Q70","习题4.3.15":"4Q70","习题4.3第15题":"4Q70","习题4.3第15":"4Q70","4.3习题15":"4Q70","4.3习题第15题":"4Q70","4.3.16":"4Q71","4.3第16题":"4Q71","4.3第16":"4Q71","习题4.3.16":"4Q71","习题4.3第16题":"4Q71","习题4.3第16":"4Q71","4.3习题16":"4Q71","4.3习题第16题":"4Q71","4.3.17":"4Q72","4.3第17题":"4Q72","4.3第17":"4Q72","习题4.3.17":"4Q72","习题4.3第17题":"4Q72","习题4.3第17":"4Q72","4.3习题17":"4Q72","4.3习题第17题":"4Q72","4.3.18":"4Q73","4.3第18题":"4Q73","4.3第18":"4Q73","习题4.3.18":"4Q73","习题4.3第18题":"4Q73","习题4.3第18":"4Q73","4.3习题18":"4Q73","4.3习题第18题":"4Q73","4.3.19":"4Q74","4.3第19题":"4Q74","4.3第19":"4Q74","习题4.3.19":"4Q74","习题4.3第19题":"4Q74","习题4.3第19":"4Q74","4.3习题19":"4Q74","4.3习题第19题":"4Q74","4.4":"4K27","可逆矩阵":"4K27","第四章第4节":"4K27","第四章第四节":"4K27","第4章第4节":"4K27","第4章第四节":"4K27","矩阵的运算第4节":"4K27","矩阵的运算第四节":"4K27","矩阵运算第4节":"4K27","矩阵运算第四节":"4K27","4.4例1":"4E43","例4.4.1":"4E43","4.4例题1":"4E43","例题4.4.1":"4E43","4.4典型例1":"4E43","典型例4.4.1":"4E43","4.4例2":"4E44","例4.4.2":"4E44","4.4例题2":"4E44","例题4.4.2":"4E44","4.4典型例2":"4E44","典型例4.4.2":"4E44","4.4例3":"4E45","例4.4.3":"4E45","4.4例题3":"4E45","例题4.4.3":"4E45","4.4典型例3":"4E45","典型例4.4.3":"4E45","4.4例4":"4E46","例4.4.4":"4E46","4.4例题4":"4E46","例题4.4.4":"4E46","4.4典型例4":"4E46","典型例4.4.4":"4E46","4.4例5":"4E47","例4.4.5":"4E47","4.4例题5":"4E47","例题4.4.5":"4E47","4.4典型例5":"4E47","典型例4.4.5":"4E47","4.4例6(1)":"4E48","例4.4.6(1)":"4E48","4.4例题6(1)":"4E48","例题4.4.6(1)":"4E48","4.4典型例6(1)":"4E48","典型例4.4.6(1)":"4E48","4.4例6.1":"4E48","例4.4.6.1":"4E48","4.4例题6.1":"4E48","例题4.4.6.1":"4E48","4.4典型例6.1":"4E48","典型例4.4.6.1":"4E48","4.4例6":"4E48","例4.4.6":"4E48","4.4例题6":"4E48","例题4.4.6":"4E48","4.4典型例6":"4E48","典型例4.4.6":"4E48","4.4例6(2)":"4E49","例4.4.6(2)":"4E49","4.4例题6(2)":"4E49","例题4.4.6(2)":"4E49","4.4典型例6(2)":"4E49","典型例4.4.6(2)":"4E49","4.4例6.2":"4E49","例4.4.6.2":"4E49","4.4例题6.2":"4E49","例题4.4.6.2":"4E49","4.4典型例6.2":"4E49","典型例4.4.6.2":"4E49","4.4例6(3)":"4E50","例4.4.6(3)":"4E50","4.4例题6(3)":"4E50","例题4.4.6(3)":"4E50","4.4典型例6(3)":"4E50","典型例4.4.6(3)":"4E50","4.4例6.3":"4E50","例4.4.6.3":"4E50","4.4例题6.3":"4E50","例题4.4.6.3":"4E50","4.4典型例6.3":"4E50","典型例4.4.6.3":"4E50","4.4例7":"4E51","例4.4.7":"4E51","4.4例题7":"4E51","例题4.4.7":"4E51","4.4典型例7":"4E51","典型例4.4.7":"4E51","4.4例8":"4E52","例4.4.8":"4E52","4.4例题8":"4E52","例题4.4.8":"4E52","4.4典型例8":"4E52","典型例4.4.8":"4E52","4.4例9":"4E53","例4.4.9":"4E53","4.4例题9":"4E53","例题4.4.9":"4E53","4.4典型例9":"4E53","典型例4.4.9":"4E53","4.4例10":"4E54","例4.4.10":"4E54","4.4例题10":"4E54","例题4.4.10":"4E54","4.4典型例10":"4E54","典型例4.4.10":"4E54","4.4例11(1)":"4E55","例4.4.11(1)":"4E55","4.4例题11(1)":"4E55","例题4.4.11(1)":"4E55","4.4典型例11(1)":"4E55","典型例4.4.11(1)":"4E55","4.4例11.1":"4E55","例4.4.11.1":"4E55","4.4例题11.1":"4E55","例题4.4.11.1":"4E55","4.4典型例11.1":"4E55","典型例4.4.11.1":"4E55","4.4例11":"4E55","例4.4.11":"4E55","4.4例题11":"4E55","例题4.4.11":"4E55","4.4典型例11":"4E55","典型例4.4.11":"4E55","4.4例11(2)":"4E56","例4.4.11(2)":"4E56","4.4例题11(2)":"4E56","例题4.4.11(2)":"4E56","4.4典型例11(2)":"4E56","典型例4.4.11(2)":"4E56","4.4例11.2":"4E56","例4.4.11.2":"4E56","4.4例题11.2":"4E56","例题4.4.11.2":"4E56","4.4典型例11.2":"4E56","典型例4.4.11.2":"4E56","4.4例12":"4E57","例4.4.12":"4E57","4.4例题12":"4E57","例题4.4.12":"4E57","4.4典型例12":"4E57","典型例4.4.12":"4E57","4.4例13":"4E58","例4.4.13":"4E58","4.4例题13":"4E58","例题4.4.13":"4E58","4.4典型例13":"4E58","典型例4.4.13":"4E58","4.4例14(1)":"4E59","例4.4.14(1)":"4E59","4.4例题14(1)":"4E59","例题4.4.14(1)":"4E59","4.4典型例14(1)":"4E59","典型例4.4.14(1)":"4E59","4.4例14.1":"4E59","例4.4.14.1":"4E59","4.4例题14.1":"4E59","例题4.4.14.1":"4E59","4.4典型例14.1":"4E59","典型例4.4.14.1":"4E59","4.4例14":"4E59","例4.4.14":"4E59","4.4例题14":"4E59","例题4.4.14":"4E59","4.4典型例14":"4E59","典型例4.4.14":"4E59","4.4例14(2)":"4E60","例4.4.14(2)":"4E60","4.4例题14(2)":"4E60","例题4.4.14(2)":"4E60","4.4典型例14(2)":"4E60","典型例4.4.14(2)":"4E60","4.4例14.2":"4E60","例4.4.14.2":"4E60","4.4例题14.2":"4E60","例题4.4.14.2":"4E60","4.4典型例14.2":"4E60","典型例4.4.14.2":"4E60","4.4例15":"4E61","例4.4.15":"4E61","4.4例题15":"4E61","例题4.4.15":"4E61","4.4典型例15":"4E61","典型例4.4.15":"4E61","4.4.1":"4Q75","4.4第1题":"4Q75","4.4第1":"4Q75","习题4.4.1":"4Q75","习题4.4第1题":"4Q75","习题4.4第1":"4Q75","4.4习题1":"4Q75","4.4习题第1题":"4Q75","习题4.4":"4Q75","4.4.2(1)":"4Q76","4.4第2题(1)":"4Q76","4.4第2(1)":"4Q76","习题4.4.2(1)":"4Q76","习题4.4第2题(1)":"4Q76","习题4.4第2(1)":"4Q76","4.4习题2(1)":"4Q76","4.4习题第2题(1)":"4Q76","4.4.2.1":"4Q76","4.4第2题.1":"4Q76","4.4第2.1":"4Q76","习题4.4.2.1":"4Q76","习题4.4第2题.1":"4Q76","习题4.4第2.1":"4Q76","4.4习题2.1":"4Q76","4.4习题第2题.1":"4Q76","4.4.2":"4Q76","4.4第2题":"4Q76","4.4第2":"4Q76","习题4.4.2":"4Q76","习题4.4第2题":"4Q76","习题4.4第2":"4Q76","4.4习题2":"4Q76","4.4习题第2题":"4Q76","4.4.2(2)":"4Q77","4.4第2题(2)":"4Q77","4.4第2(2)":"4Q77","习题4.4.2(2)":"4Q77","习题4.4第2题(2)":"4Q77","习题4.4第2(2)":"4Q77","4.4习题2(2)":"4Q77","4.4习题第2题(2)":"4Q77","4.4.2.2":"4Q77","4.4第2题.2":"4Q77","4.4第2.2":"4Q77","习题4.4.2.2":"4Q77","习题4.4第2题.2":"4Q77","习题4.4第2.2":"4Q77","4.4习题2.2":"4Q77","4.4习题第2题.2":"4Q77","4.4.2(3)":"4Q78","4.4第2题(3)":"4Q78","4.4第2(3)":"4Q78","习题4.4.2(3)":"4Q78","习题4.4第2题(3)":"4Q78","习题4.4第2(3)":"4Q78","4.4习题2(3)":"4Q78","4.4习题第2题(3)":"4Q78","4.4.2.3":"4Q78","4.4第2题.3":"4Q78","4.4第2.3":"4Q78","习题4.4.2.3":"4Q78","习题4.4第2题.3":"4Q78","习题4.4第2.3":"4Q78","4.4习题2.3":"4Q78","4.4习题第2题.3":"4Q78","4.4.2(4)":"4Q79","4.4第2题(4)":"4Q79","4.4第2(4)":"4Q79","习题4.4.2(4)":"4Q79","习题4.4第2题(4)":"4Q79","习题4.4第2(4)":"4Q79","4.4习题2(4)":"4Q79","4.4习题第2题(4)":"4Q79","4.4.2.4":"4Q79","4.4第2题.4":"4Q79","4.4第2.4":"4Q79","习题4.4.2.4":"4Q79","习题4.4第2题.4":"4Q79","习题4.4第2.4":"4Q79","4.4习题2.4":"4Q79","4.4习题第2题.4":"4Q79","4.4.3":"4Q80","4.4第3题":"4Q80","4.4第3":"4Q80","习题4.4.3":"4Q80","习题4.4第3题":"4Q80","习题4.4第3":"4Q80","4.4习题3":"4Q80","4.4习题第3题":"4Q80","4.4.4":"4Q81","4.4第4题":"4Q81","4.4第4":"4Q81","习题4.4.4":"4Q81","习题4.4第4题":"4Q81","习题4.4第4":"4Q81","4.4习题4":"4Q81","4.4习题第4题":"4Q81","4.4.5":"4Q82","4.4第5题":"4Q82","4.4第5":"4Q82","习题4.4.5":"4Q82","习题4.4第5题":"4Q82","习题4.4第5":"4Q82","4.4习题5":"4Q82","4.4习题第5题":"4Q82","4.4.6":"4Q83","4.4第6题":"4Q83","4.4第6":"4Q83","习题4.4.6":"4Q83","习题4.4第6题":"4Q83","习题4.4第6":"4Q83","4.4习题6":"4Q83","4.4习题第6题":"4Q83","4.4.7(1)":"4Q84","4.4第7题(1)":"4Q84","4.4第7(1)":"4Q84","习题4.4.7(1)":"4Q84","习题4.4第7题(1)":"4Q84","习题4.4第7(1)":"4Q84","4.4习题7(1)":"4Q84","4.4习题第7题(1)":"4Q84","4.4.7.1":"4Q84","4.4第7题.1":"4Q84","4.4第7.1":"4Q84","习题4.4.7.1":"4Q84","习题4.4第7题.1":"4Q84","习题4.4第7.1":"4Q84","4.4习题7.1":"4Q84","4.4习题第7题.1":"4Q84","4.4.7":"4Q84","4.4第7题":"4Q84","4.4第7":"4Q84","习题4.4.7":"4Q84","习题4.4第7题":"4Q84","习题4.4第7":"4Q84","4.4习题7":"4Q84","4.4习题第7题":"4Q84","4.4.7(2)":"4Q85","4.4第7题(2)":"4Q85","4.4第7(2)":"4Q85","习题4.4.7(2)":"4Q85","习题4.4第7题(2)":"4Q85","习题4.4第7(2)":"4Q85","4.4习题7(2)":"4Q85","4.4习题第7题(2)":"4Q85","4.4.7.2":"4Q85","4.4第7题.2":"4Q85","4.4第7.2":"4Q85","习题4.4.7.2":"4Q85","习题4.4第7题.2":"4Q85","习题4.4第7.2":"4Q85","4.4习题7.2":"4Q85","4.4习题第7题.2":"4Q85","4.4.7(3)":"4Q86","4.4第7题(3)":"4Q86","4.4第7(3)":"4Q86","习题4.4.7(3)":"4Q86","习题4.4第7题(3)":"4Q86","习题4.4第7(3)":"4Q86","4.4习题7(3)":"4Q86","4.4习题第7题(3)":"4Q86","4.4.7.3":"4Q86","4.4第7题.3":"4Q86","4.4第7.3":"4Q86","习题4.4.7.3":"4Q86","习题4.4第7题.3":"4Q86","习题4.4第7.3":"4Q86","4.4习题7.3":"4Q86","4.4习题第7题.3":"4Q86","4.4.7(4)":"4Q87","4.4第7题(4)":"4Q87","4.4第7(4)":"4Q87","习题4.4.7(4)":"4Q87","习题4.4第7题(4)":"4Q87","习题4.4第7(4)":"4Q87","4.4习题7(4)":"4Q87","4.4习题第7题(4)":"4Q87","4.4.7.4":"4Q87","4.4第7题.4":"4Q87","4.4第7.4":"4Q87","习题4.4.7.4":"4Q87","习题4.4第7题.4":"4Q87","习题4.4第7.4":"4Q87","4.4习题7.4":"4Q87","4.4习题第7题.4":"4Q87","4.4.8(1)":"4Q88","4.4第8题(1)":"4Q88","4.4第8(1)":"4Q88","习题4.4.8(1)":"4Q88","习题4.4第8题(1)":"4Q88","习题4.4第8(1)":"4Q88","4.4习题8(1)":"4Q88","4.4习题第8题(1)":"4Q88","4.4.8.1":"4Q88","4.4第8题.1":"4Q88","4.4第8.1":"4Q88","习题4.4.8.1":"4Q88","习题4.4第8题.1":"4Q88","习题4.4第8.1":"4Q88","4.4习题8.1":"4Q88","4.4习题第8题.1":"4Q88","4.4.8":"4Q88","4.4第8题":"4Q88","4.4第8":"4Q88","习题4.4.8":"4Q88","习题4.4第8题":"4Q88","习题4.4第8":"4Q88","4.4习题8":"4Q88","4.4习题第8题":"4Q88","4.4.8(2)":"4Q89","4.4第8题(2)":"4Q89","4.4第8(2)":"4Q89","习题4.4.8(2)":"4Q89","习题4.4第8题(2)":"4Q89","习题4.4第8(2)":"4Q89","4.4习题8(2)":"4Q89","4.4习题第8题(2)":"4Q89","4.4.8.2":"4Q89","4.4第8题.2":"4Q89","4.4第8.2":"4Q89","习题4.4.8.2":"4Q89","习题4.4第8题.2":"4Q89","习题4.4第8.2":"4Q89","4.4习题8.2":"4Q89","4.4习题第8题.2":"4Q89","4.4.8(3)":"4Q90","4.4第8题(3)":"4Q90","4.4第8(3)":"4Q90","习题4.4.8(3)":"4Q90","习题4.4第8题(3)":"4Q90","习题4.4第8(3)":"4Q90","4.4习题8(3)":"4Q90","4.4习题第8题(3)":"4Q90","4.4.8.3":"4Q90","4.4第8题.3":"4Q90","4.4第8.3":"4Q90","习题4.4.8.3":"4Q90","习题4.4第8题.3":"4Q90","习题4.4第8.3":"4Q90","4.4习题8.3":"4Q90","4.4习题第8题.3":"4Q90","4.4.9":"4Q91","4.4第9题":"4Q91","4.4第9":"4Q91","习题4.4.9":"4Q91","习题4.4第9题":"4Q91","习题4.4第9":"4Q91","4.4习题9":"4Q91","4.4习题第9题":"4Q91","4.4.10(1)":"4Q92","4.4第10题(1)":"4Q92","4.4第10(1)":"4Q92","习题4.4.10(1)":"4Q92","习题4.4第10题(1)":"4Q92","习题4.4第10(1)":"4Q92","4.4习题10(1)":"4Q92","4.4习题第10题(1)":"4Q92","4.4.10.1":"4Q92","4.4第10题.1":"4Q92","4.4第10.1":"4Q92","习题4.4.10.1":"4Q92","习题4.4第10题.1":"4Q92","习题4.4第10.1":"4Q92","4.4习题10.1":"4Q92","4.4习题第10题.1":"4Q92","4.4.10":"4Q92","4.4第10题":"4Q92","4.4第10":"4Q92","习题4.4.10":"4Q92","习题4.4第10题":"4Q92","习题4.4第10":"4Q92","4.4习题10":"4Q92","4.4习题第10题":"4Q92","4.4.10(2)":"4Q93","4.4第10题(2)":"4Q93","4.4第10(2)":"4Q93","习题4.4.10(2)":"4Q93","习题4.4第10题(2)":"4Q93","习题4.4第10(2)":"4Q93","4.4习题10(2)":"4Q93","4.4习题第10题(2)":"4Q93","4.4.10.2":"4Q93","4.4第10题.2":"4Q93","4.4第10.2":"4Q93","习题4.4.10.2":"4Q93","习题4.4第10题.2":"4Q93","习题4.4第10.2":"4Q93","4.4习题10.2":"4Q93","4.4习题第10题.2":"4Q93","4.4.10(3)":"4Q94","4.4第10题(3)":"4Q94","4.4第10(3)":"4Q94","习题4.4.10(3)":"4Q94","习题4.4第10题(3)":"4Q94","习题4.4第10(3)":"4Q94","4.4习题10(3)":"4Q94","4.4习题第10题(3)":"4Q94","4.4.10.3":"4Q94","4.4第10题.3":"4Q94","4.4第10.3":"4Q94","习题4.4.10.3":"4Q94","习题4.4第10题.3":"4Q94","习题4.4第10.3":"4Q94","4.4习题10.3":"4Q94","4.4习题第10题.3":"4Q94","4.4.10(4)":"4Q95","4.4第10题(4)":"4Q95","4.4第10(4)":"4Q95","习题4.4.10(4)":"4Q95","习题4.4第10题(4)":"4Q95","习题4.4第10(4)":"4Q95","4.4习题10(4)":"4Q95","4.4习题第10题(4)":"4Q95","4.4.10.4":"4Q95","4.4第10题.4":"4Q95","4.4第10.4":"4Q95","习题4.4.10.4":"4Q95","习题4.4第10题.4":"4Q95","习题4.4第10.4":"4Q95","4.4习题10.4":"4Q95","4.4习题第10题.4":"4Q95","4.4.10(5)":"4Q96","4.4第10题(5)":"4Q96","4.4第10(5)":"4Q96","习题4.4.10(5)":"4Q96","习题4.4第10题(5)":"4Q96","习题4.4第10(5)":"4Q96","4.4习题10(5)":"4Q96","4.4习题第10题(5)":"4Q96","4.4.10.5":"4Q96","4.4第10题.5":"4Q96","4.4第10.5":"4Q96","习题4.4.10.5":"4Q96","习题4.4第10题.5":"4Q96","习题4.4第10.5":"4Q96","4.4习题10.5":"4Q96","4.4习题第10题.5":"4Q96","4.4.11":"4Q97","4.4第11题":"4Q97","4.4第11":"4Q97","习题4.4.11":"4Q97","习题4.4第11题":"4Q97","习题4.4第11":"4Q97","4.4习题11":"4Q97","4.4习题第11题":"4Q97","4.4.12":"4Q98","4.4第12题":"4Q98","4.4第12":"4Q98","习题4.4.12":"4Q98","习题4.4第12题":"4Q98","习题4.4第12":"4Q98","4.4习题12":"4Q98","4.4习题第12题":"4Q98","4.4.13":"4Q99","4.4第13题":"4Q99","4.4第13":"4Q99","习题4.4.13":"4Q99","习题4.4第13题":"4Q99","习题4.4第13":"4Q99","4.4习题13":"4Q99","4.4习题第13题":"4Q99","4.4.14":"4Q100","4.4第14题":"4Q100","4.4第14":"4Q100","习题4.4.14":"4Q100","习题4.4第14题":"4Q100","习题4.4第14":"4Q100","4.4习题14":"4Q100","4.4习题第14题":"4Q100","4.4.15":"4Q101","4.4第15题":"4Q101","4.4第15":"4Q101","习题4.4.15":"4Q101","习题4.4第15题":"4Q101","习题4.4第15":"4Q101","4.4习题15":"4Q101","4.4习题第15题":"4Q101","4.5":"4K35","矩阵的分块":"4K35","第四章第5节":"4K35","第四章第五节":"4K35","第4章第5节":"4K35","第4章第五节":"4K35","矩阵的运算第5节":"4K35","矩阵的运算第五节":"4K35","矩阵运算第5节":"4K35","矩阵运算第五节":"4K35","4.5例1":"4E62","例4.5.1":"4E62","4.5例题1":"4E62","例题4.5.1":"4E62","4.5典型例1":"4E62","典型例4.5.1":"4E62","4.5例2":"4E63","例4.5.2":"4E63","4.5例题2":"4E63","例题4.5.2":"4E63","4.5典型例2":"4E63","典型例4.5.2":"4E63","4.5例3":"4E64","例4.5.3":"4E64","4.5例题3":"4E64","例题4.5.3":"4E64","4.5典型例3":"4E64","典型例4.5.3":"4E64","4.5例4":"4E65","例4.5.4":"4E65","4.5例题4":"4E65","例题4.5.4":"4E65","4.5典型例4":"4E65","典型例4.5.4":"4E65","4.5例5":"4E66","例4.5.5":"4E66","4.5例题5":"4E66","例题4.5.5":"4E66","4.5典型例5":"4E66","典型例4.5.5":"4E66","4.5例6":"4E67","例4.5.6":"4E67","4.5例题6":"4E67","例题4.5.6":"4E67","4.5典型例6":"4E67","典型例4.5.6":"4E67","4.5例7(1)":"4E68","例4.5.7(1)":"4E68","4.5例题7(1)":"4E68","例题4.5.7(1)":"4E68","4.5典型例7(1)":"4E68","典型例4.5.7(1)":"4E68","4.5例7.1":"4E68","例4.5.7.1":"4E68","4.5例题7.1":"4E68","例题4.5.7.1":"4E68","4.5典型例7.1":"4E68","典型例4.5.7.1":"4E68","4.5例7":"4E68","例4.5.7":"4E68","4.5例题7":"4E68","例题4.5.7":"4E68","4.5典型例7":"4E68","典型例4.5.7":"4E68","4.5例7(2)":"4E69","例4.5.7(2)":"4E69","4.5例题7(2)":"4E69","例题4.5.7(2)":"4E69","4.5典型例7(2)":"4E69","典型例4.5.7(2)":"4E69","4.5例7.2":"4E69","例4.5.7.2":"4E69","4.5例题7.2":"4E69","例题4.5.7.2":"4E69","4.5典型例7.2":"4E69","典型例4.5.7.2":"4E69","4.5例8":"4E70","例4.5.8":"4E70","4.5例题8":"4E70","例题4.5.8":"4E70","4.5典型例8":"4E70","典型例4.5.8":"4E70","4.5例9":"4E71","例4.5.9":"4E71","4.5例题9":"4E71","例题4.5.9":"4E71","4.5典型例9":"4E71","典型例4.5.9":"4E71","4.5例10":"4E72","例4.5.10":"4E72","4.5例题10":"4E72","例题4.5.10":"4E72","4.5典型例10":"4E72","典型例4.5.10":"4E72","4.5例11":"4E73","例4.5.11":"4E73","4.5例题11":"4E73","例题4.5.11":"4E73","4.5典型例11":"4E73","典型例4.5.11":"4E73","4.5例12":"4E74","例4.5.12":"4E74","4.5例题12":"4E74","例题4.5.12":"4E74","4.5典型例12":"4E74","典型例4.5.12":"4E74","4.5例13":"4E75","例4.5.13":"4E75","4.5例题13":"4E75","例题4.5.13":"4E75","4.5典型例13":"4E75","典型例4.5.13":"4E75","4.5例14":"4E76","例4.5.14":"4E76","4.5例题14":"4E76","例题4.5.14":"4E76","4.5典型例14":"4E76","典型例4.5.14":"4E76","4.5例15":"4E77","例4.5.15":"4E77","4.5例题15":"4E77","例题4.5.15":"4E77","4.5典型例15":"4E77","典型例4.5.15":"4E77","4.5例16":"4E78","例4.5.16":"4E78","4.5例题16":"4E78","例题4.5.16":"4E78","4.5典型例16":"4E78","典型例4.5.16":"4E78","4.5例17":"4E79","例4.5.17":"4E79","4.5例题17":"4E79","例题4.5.17":"4E79","4.5典型例17":"4E79","典型例4.5.17":"4E79","4.5例18":"4E80","例4.5.18":"4E80","4.5例题18":"4E80","例题4.5.18":"4E80","4.5典型例18":"4E80","典型例4.5.18":"4E80","4.5例19":"4E81","例4.5.19":"4E81","4.5例题19":"4E81","例题4.5.19":"4E81","4.5典型例19":"4E81","典型例4.5.19":"4E81","4.5例20":"4E82","例4.5.20":"4E82","4.5例题20":"4E82","例题4.5.20":"4E82","4.5典型例20":"4E82","典型例4.5.20":"4E82","4.5例21":"4E83","例4.5.21":"4E83","4.5例题21":"4E83","例题4.5.21":"4E83","4.5典型例21":"4E83","典型例4.5.21":"4E83","4.5例22(1)":"4E84","例4.5.22(1)":"4E84","4.5例题22(1)":"4E84","例题4.5.22(1)":"4E84","4.5典型例22(1)":"4E84","典型例4.5.22(1)":"4E84","4.5例22.1":"4E84","例4.5.22.1":"4E84","4.5例题22.1":"4E84","例题4.5.22.1":"4E84","4.5典型例22.1":"4E84","典型例4.5.22.1":"4E84","4.5例22":"4E84","例4.5.22":"4E84","4.5例题22":"4E84","例题4.5.22":"4E84","4.5典型例22":"4E84","典型例4.5.22":"4E84","4.5例22(2)":"4E85","例4.5.22(2)":"4E85","4.5例题22(2)":"4E85","例题4.5.22(2)":"4E85","4.5典型例22(2)":"4E85","典型例4.5.22(2)":"4E85","4.5例22.2":"4E85","例4.5.22.2":"4E85","4.5例题22.2":"4E85","例题4.5.22.2":"4E85","4.5典型例22.2":"4E85","典型例4.5.22.2":"4E85","4.5例23":"4E86","例4.5.23":"4E86","4.5例题23":"4E86","例题4.5.23":"4E86","4.5典型例23":"4E86","典型例4.5.23":"4E86","4.5例24":"4E87","例4.5.24":"4E87","4.5例题24":"4E87","例题4.5.24":"4E87","4.5典型例24":"4E87","典型例4.5.24":"4E87","4.5例25":"4E88","例4.5.25":"4E88","4.5例题25":"4E88","例题4.5.25":"4E88","4.5典型例25":"4E88","典型例4.5.25":"4E88","4.5.1":"4Q102","4.5第1题":"4Q102","4.5第1":"4Q102","习题4.5.1":"4Q102","习题4.5第1题":"4Q102","习题4.5第1":"4Q102","4.5习题1":"4Q102","4.5习题第1题":"4Q102","习题4.5":"4Q102","4.5.2(1)":"4Q103","4.5第2题(1)":"4Q103","4.5第2(1)":"4Q103","习题4.5.2(1)":"4Q103","习题4.5第2题(1)":"4Q103","习题4.5第2(1)":"4Q103","4.5习题2(1)":"4Q103","4.5习题第2题(1)":"4Q103","4.5.2.1":"4Q103","4.5第2题.1":"4Q103","4.5第2.1":"4Q103","习题4.5.2.1":"4Q103","习题4.5第2题.1":"4Q103","习题4.5第2.1":"4Q103","4.5习题2.1":"4Q103","4.5习题第2题.1":"4Q103","4.5.2":"4Q103","4.5第2题":"4Q103","4.5第2":"4Q103","习题4.5.2":"4Q103","习题4.5第2题":"4Q103","习题4.5第2":"4Q103","4.5习题2":"4Q103","4.5习题第2题":"4Q103","4.5.2(2)":"4Q104","4.5第2题(2)":"4Q104","4.5第2(2)":"4Q104","习题4.5.2(2)":"4Q104","习题4.5第2题(2)":"4Q104","习题4.5第2(2)":"4Q104","4.5习题2(2)":"4Q104","4.5习题第2题(2)":"4Q104","4.5.2.2":"4Q104","4.5第2题.2":"4Q104","4.5第2.2":"4Q104","习题4.5.2.2":"4Q104","习题4.5第2题.2":"4Q104","习题4.5第2.2":"4Q104","4.5习题2.2":"4Q104","4.5习题第2题.2":"4Q104","4.5.3":"4Q105","4.5第3题":"4Q105","4.5第3":"4Q105","习题4.5.3":"4Q105","习题4.5第3题":"4Q105","习题4.5第3":"4Q105","4.5习题3":"4Q105","4.5习题第3题":"4Q105","4.5.4":"4Q106","4.5第4题":"4Q106","4.5第4":"4Q106","习题4.5.4":"4Q106","习题4.5第4题":"4Q106","习题4.5第4":"4Q106","4.5习题4":"4Q106","4.5习题第4题":"4Q106","4.5.5":"4Q107","4.5第5题":"4Q107","4.5第5":"4Q107","习题4.5.5":"4Q107","习题4.5第5题":"4Q107","习题4.5第5":"4Q107","4.5习题5":"4Q107","4.5习题第5题":"4Q107","4.5.6":"4Q108","4.5第6题":"4Q108","4.5第6":"4Q108","习题4.5.6":"4Q108","习题4.5第6题":"4Q108","习题4.5第6":"4Q108","4.5习题6":"4Q108","4.5习题第6题":"4Q108","4.5.7":"4Q109","4.5第7题":"4Q109","4.5第7":"4Q109","习题4.5.7":"4Q109","习题4.5第7题":"4Q109","习题4.5第7":"4Q109","4.5习题7":"4Q109","4.5习题第7题":"4Q109","4.5.8":"4Q110","4.5第8题":"4Q110","4.5第8":"4Q110","习题4.5.8":"4Q110","习题4.5第8题":"4Q110","习题4.5第8":"4Q110","4.5习题8":"4Q110","4.5习题第8题":"4Q110","4.5.9":"4Q111","4.5第9题":"4Q111","4.5第9":"4Q111","习题4.5.9":"4Q111","习题4.5第9题":"4Q111","习题4.5第9":"4Q111","4.5习题9":"4Q111","4.5习题第9题":"4Q111","4.5.10":"4Q112","4.5第10题":"4Q112","4.5第10":"4Q112","习题4.5.10":"4Q112","习题4.5第10题":"4Q112","习题4.5第10":"4Q112","4.5习题10":"4Q112","4.5习题第10题":"4Q112","4.5.11":"4Q113","4.5第11题":"4Q113","4.5第11":"4Q113","习题4.5.11":"4Q113","习题4.5第11题":"4Q113","习题4.5第11":"4Q113","4.5习题11":"4Q113","4.5习题第11题":"4Q113","4.5.12":"4Q114","4.5第12题":"4Q114","4.5第12":"4Q114","习题4.5.12":"4Q114","习题4.5第12题":"4Q114","习题4.5第12":"4Q114","4.5习题12":"4Q114","4.5习题第12题":"4Q114","4.5.13":"4Q115","4.5第13题":"4Q115","4.5第13":"4Q115","习题4.5.13":"4Q115","习题4.5第13题":"4Q115","习题4.5第13":"4Q115","4.5习题13":"4Q115","4.5习题第13题":"4Q115","4.5.14":"4Q116","4.5第14题":"4Q116","4.5第14":"4Q116","习题4.5.14":"4Q116","习题4.5第14题":"4Q116","习题4.5第14":"4Q116","4.5习题14":"4Q116","4.5习题第14题":"4Q116","4.5.15":"4Q117","4.5第15题":"4Q117","4.5第15":"4Q117","习题4.5.15":"4Q117","习题4.5第15题":"4Q117","习题4.5第15":"4Q117","4.5习题15":"4Q117","4.5习题第15题":"4Q117","4.5.16":"4Q118","4.5第16题":"4Q118","4.5第16":"4Q118","习题4.5.16":"4Q118","习题4.5第16题":"4Q118","习题4.5第16":"4Q118","4.5习题16":"4Q118","4.5习题第16题":"4Q118","4.5.17":"4Q119","4.5第17题":"4Q119","4.5第17":"4Q119","习题4.5.17":"4Q119","习题4.5第17题":"4Q119","习题4.5第17":"4Q119","4.5习题17":"4Q119","4.5习题第17题":"4Q119","4.5.18":"4Q120","4.5第18题":"4Q120","4.5第18":"4Q120","习题4.5.18":"4Q120","习题4.5第18题":"4Q120","习题4.5第18":"4Q120","4.5习题18":"4Q120","4.5习题第18题":"4Q120","4.5.19":"4Q121","4.5第19题":"4Q121","4.5第19":"4Q121","习题4.5.19":"4Q121","习题4.5第19题":"4Q121","习题4.5第19":"4Q121","4.5习题19":"4Q121","4.5习题第19题":"4Q121","4.5.20":"4Q122","4.5第20题":"4Q122","4.5第20":"4Q122","习题4.5.20":"4Q122","习题4.5第20题":"4Q122","习题4.5第20":"4Q122","4.5习题20":"4Q122","4.5习题第20题":"4Q122","4.5.21":"4Q123","4.5第21题":"4Q123","4.5第21":"4Q123","习题4.5.21":"4Q123","习题4.5第21题":"4Q123","习题4.5第21":"4Q123","4.5习题21":"4Q123","4.5习题第21题":"4Q123","4.5.22":"4Q124","4.5第22题":"4Q124","4.5第22":"4Q124","习题4.5.22":"4Q124","习题4.5第22题":"4Q124","习题4.5第22":"4Q124","4.5习题22":"4Q124","4.5习题第22题":"4Q124","4.5.23":"4Q125","4.5第23题":"4Q125","4.5第23":"4Q125","习题4.5.23":"4Q125","习题4.5第23题":"4Q125","习题4.5第23":"4Q125","4.5习题23":"4Q125","4.5习题第23题":"4Q125","4.6":"4K43","正交矩阵与欧几里得空间":"4K43","第四章第6节":"4K43","第四章第六节":"4K43","第4章第6节":"4K43","第4章第六节":"4K43","矩阵的运算第6节":"4K43","矩阵的运算第六节":"4K43","矩阵运算第6节":"4K43","矩阵运算第六节":"4K43","4.6例1":"4E89","例4.6.1":"4E89","4.6例题1":"4E89","例题4.6.1":"4E89","4.6典型例1":"4E89","典型例4.6.1":"4E89","4.6例2":"4E90","例4.6.2":"4E90","4.6例题2":"4E90","例题4.6.2":"4E90","4.6典型例2":"4E90","典型例4.6.2":"4E90","4.6例3":"4E91","例4.6.3":"4E91","4.6例题3":"4E91","例题4.6.3":"4E91","4.6典型例3":"4E91","典型例4.6.3":"4E91","4.6例4":"4E92","例4.6.4":"4E92","4.6例题4":"4E92","例题4.6.4":"4E92","4.6典型例4":"4E92","典型例4.6.4":"4E92","4.6例5":"4E93","例4.6.5":"4E93","4.6例题5":"4E93","例题4.6.5":"4E93","4.6典型例5":"4E93","典型例4.6.5":"4E93","4.6例6":"4E94","例4.6.6":"4E94","4.6例题6":"4E94","例题4.6.6":"4E94","4.6典型例6":"4E94","典型例4.6.6":"4E94","4.6例7":"4E95","例4.6.7":"4E95","4.6例题7":"4E95","例题4.6.7":"4E95","4.6典型例7":"4E95","典型例4.6.7":"4E95","4.6例8(1)":"4E96","例4.6.8(1)":"4E96","4.6例题8(1)":"4E96","例题4.6.8(1)":"4E96","4.6典型例8(1)":"4E96","典型例4.6.8(1)":"4E96","4.6例8.1":"4E96","例4.6.8.1":"4E96","4.6例题8.1":"4E96","例题4.6.8.1":"4E96","4.6典型例8.1":"4E96","典型例4.6.8.1":"4E96","4.6例8":"4E96","例4.6.8":"4E96","4.6例题8":"4E96","例题4.6.8":"4E96","4.6典型例8":"4E96","典型例4.6.8":"4E96","4.6例8(2)":"4E97","例4.6.8(2)":"4E97","4.6例题8(2)":"4E97","例题4.6.8(2)":"4E97","4.6典型例8(2)":"4E97","典型例4.6.8(2)":"4E97","4.6例8.2":"4E97","例4.6.8.2":"4E97","4.6例题8.2":"4E97","例题4.6.8.2":"4E97","4.6典型例8.2":"4E97","典型例4.6.8.2":"4E97","4.6例9(1)":"4E98","例4.6.9(1)":"4E98","4.6例题9(1)":"4E98","例题4.6.9(1)":"4E98","4.6典型例9(1)":"4E98","典型例4.6.9(1)":"4E98","4.6例9.1":"4E98","例4.6.9.1":"4E98","4.6例题9.1":"4E98","例题4.6.9.1":"4E98","4.6典型例9.1":"4E98","典型例4.6.9.1":"4E98","4.6例9":"4E98","例4.6.9":"4E98","4.6例题9":"4E98","例题4.6.9":"4E98","4.6典型例9":"4E98","典型例4.6.9":"4E98","4.6例9(2)":"4E99","例4.6.9(2)":"4E99","4.6例题9(2)":"4E99","例题4.6.9(2)":"4E99","4.6典型例9(2)":"4E99","典型例4.6.9(2)":"4E99","4.6例9.2":"4E99","例4.6.9.2":"4E99","4.6例题9.2":"4E99","例题4.6.9.2":"4E99","4.6典型例9.2":"4E99","典型例4.6.9.2":"4E99","4.6例10(1)":"4E100","例4.6.10(1)":"4E100","4.6例题10(1)":"4E100","例题4.6.10(1)":"4E100","4.6典型例10(1)":"4E100","典型例4.6.10(1)":"4E100","4.6例10.1":"4E100","例4.6.10.1":"4E100","4.6例题10.1":"4E100","例题4.6.10.1":"4E100","4.6典型例10.1":"4E100","典型例4.6.10.1":"4E100","4.6例10":"4E100","例4.6.10":"4E100","4.6例题10":"4E100","例题4.6.10":"4E100","4.6典型例10":"4E100","典型例4.6.10":"4E100","4.6例10(2)":"4E101","例4.6.10(2)":"4E101","4.6例题10(2)":"4E101","例题4.6.10(2)":"4E101","4.6典型例10(2)":"4E101","典型例4.6.10(2)":"4E101","4.6例10.2":"4E101","例4.6.10.2":"4E101","4.6例题10.2":"4E101","例题4.6.10.2":"4E101","4.6典型例10.2":"4E101","典型例4.6.10.2":"4E101","4.6例11":"4E102","例4.6.11":"4E102","4.6例题11":"4E102","例题4.6.11":"4E102","4.6典型例11":"4E102","典型例4.6.11":"4E102","4.6例12":"4E103","例4.6.12":"4E103","4.6例题12":"4E103","例题4.6.12":"4E103","4.6典型例12":"4E103","典型例4.6.12":"4E103","4.6例13":"4E104","例4.6.13":"4E104","4.6例题13":"4E104","例题4.6.13":"4E104","4.6典型例13":"4E104","典型例4.6.13":"4E104","4.6例14":"4E105","例4.6.14":"4E105","4.6例题14":"4E105","例题4.6.14":"4E105","4.6典型例14":"4E105","典型例4.6.14":"4E105","4.6例15":"4E106","例4.6.15":"4E106","4.6例题15":"4E106","例题4.6.15":"4E106","4.6典型例15":"4E106","典型例4.6.15":"4E106","4.6例16":"4E107","例4.6.16":"4E107","4.6例题16":"4E107","例题4.6.16":"4E107","4.6典型例16":"4E107","典型例4.6.16":"4E107","4.6例17":"4E108","例4.6.17":"4E108","4.6例题17":"4E108","例题4.6.17":"4E108","4.6典型例17":"4E108","典型例4.6.17":"4E108","4.6例18":"4E109","例4.6.18":"4E109","4.6例题18":"4E109","例题4.6.18":"4E109","4.6典型例18":"4E109","典型例4.6.18":"4E109","4.6例19":"4E110","例4.6.19":"4E110","4.6例题19":"4E110","例题4.6.19":"4E110","4.6典型例19":"4E110","典型例4.6.19":"4E110","4.6例20":"4E111","例4.6.20":"4E111","4.6例题20":"4E111","例题4.6.20":"4E111","4.6典型例20":"4E111","典型例4.6.20":"4E111","4.6.1":"4Q126","4.6第1题":"4Q126","4.6第1":"4Q126","习题4.6.1":"4Q126","习题4.6第1题":"4Q126","习题4.6第1":"4Q126","4.6习题1":"4Q126","4.6习题第1题":"4Q126","习题4.6":"4Q126","4.6.2":"4Q127","4.6第2题":"4Q127","4.6第2":"4Q127","习题4.6.2":"4Q127","习题4.6第2题":"4Q127","习题4.6第2":"4Q127","4.6习题2":"4Q127","4.6习题第2题":"4Q127","4.6.3":"4Q128","4.6第3题":"4Q128","4.6第3":"4Q128","习题4.6.3":"4Q128","习题4.6第3题":"4Q128","习题4.6第3":"4Q128","4.6习题3":"4Q128","4.6习题第3题":"4Q128","4.6.4":"4Q129","4.6第4题":"4Q129","4.6第4":"4Q129","习题4.6.4":"4Q129","习题4.6第4题":"4Q129","习题4.6第4":"4Q129","4.6习题4":"4Q129","4.6习题第4题":"4Q129","4.6.5":"4Q130","4.6第5题":"4Q130","4.6第5":"4Q130","习题4.6.5":"4Q130","习题4.6第5题":"4Q130","习题4.6第5":"4Q130","4.6习题5":"4Q130","4.6习题第5题":"4Q130","4.6.6":"4Q131","4.6第6题":"4Q131","4.6第6":"4Q131","习题4.6.6":"4Q131","习题4.6第6题":"4Q131","习题4.6第6":"4Q131","4.6习题6":"4Q131","4.6习题第6题":"4Q131","4.6.7":"4Q132","4.6第7题":"4Q132","4.6第7":"4Q132","习题4.6.7":"4Q132","习题4.6第7题":"4Q132","习题4.6第7":"4Q132","4.6习题7":"4Q132","4.6习题第7题":"4Q132","4.6.8":"4Q133","4.6第8题":"4Q133","4.6第8":"4Q133","习题4.6.8":"4Q133","习题4.6第8题":"4Q133","习题4.6第8":"4Q133","4.6习题8":"4Q133","4.6习题第8题":"4Q133","4.6.9":"4Q134","4.6第9题":"4Q134","4.6第9":"4Q134","习题4.6.9":"4Q134","习题4.6第9题":"4Q134","习题4.6第9":"4Q134","4.6习题9":"4Q134","4.6习题第9题":"4Q134","4.6.10":"4Q135","4.6第10题":"4Q135","4.6第10":"4Q135","习题4.6.10":"4Q135","习题4.6第10题":"4Q135","习题4.6第10":"4Q135","4.6习题10":"4Q135","4.6习题第10题":"4Q135","4.6.11":"4Q136","4.6第11题":"4Q136","4.6第11":"4Q136","习题4.6.11":"4Q136","习题4.6第11题":"4Q136","习题4.6第11":"4Q136","4.6习题11":"4Q136","4.6习题第11题":"4Q136","4.6.12":"4Q137","4.6第12题":"4Q137","4.6第12":"4Q137","习题4.6.12":"4Q137","习题4.6第12题":"4Q137","习题4.6第12":"4Q137","4.6习题12":"4Q137","4.6习题第12题":"4Q137","4.6.13":"4Q138","4.6第13题":"4Q138","4.6第13":"4Q138","习题4.6.13":"4Q138","习题4.6第13题":"4Q138","习题4.6第13":"4Q138","4.6习题13":"4Q138","4.6习题第13题":"4Q138","4.6.14":"4Q139","4.6第14题":"4Q139","4.6第14":"4Q139","习题4.6.14":"4Q139","习题4.6第14题":"4Q139","习题4.6第14":"4Q139","4.6习题14":"4Q139","4.6习题第14题":"4Q139","4.6.15":"4Q140","4.6第15题":"4Q140","4.6第15":"4Q140","习题4.6.15":"4Q140","习题4.6第15题":"4Q140","习题4.6第15":"4Q140","4.6习题15":"4Q140","4.6习题第15题":"4Q140","4.6.16(1)":"4Q141","4.6第16题(1)":"4Q141","4.6第16(1)":"4Q141","习题4.6.16(1)":"4Q141","习题4.6第16题(1)":"4Q141","习题4.6第16(1)":"4Q141","4.6习题16(1)":"4Q141","4.6习题第16题(1)":"4Q141","4.6.16.1":"4Q141","4.6第16题.1":"4Q141","4.6第16.1":"4Q141","习题4.6.16.1":"4Q141","习题4.6第16题.1":"4Q141","习题4.6第16.1":"4Q141","4.6习题16.1":"4Q141","4.6习题第16题.1":"4Q141","4.6.16":"4Q141","4.6第16题":"4Q141","4.6第16":"4Q141","习题4.6.16":"4Q141","习题4.6第16题":"4Q141","习题4.6第16":"4Q141","4.6习题16":"4Q141","4.6习题第16题":"4Q141","4.6.16(2)":"4Q142","4.6第16题(2)":"4Q142","4.6第16(2)":"4Q142","习题4.6.16(2)":"4Q142","习题4.6第16题(2)":"4Q142","习题4.6第16(2)":"4Q142","4.6习题16(2)":"4Q142","4.6习题第16题(2)":"4Q142","4.6.16.2":"4Q142","4.6第16题.2":"4Q142","4.6第16.2":"4Q142","习题4.6.16.2":"4Q142","习题4.6第16题.2":"4Q142","习题4.6第16.2":"4Q142","4.6习题16.2":"4Q142","4.6习题第16题.2":"4Q142","4.6.16(3)":"4Q143","4.6第16题(3)":"4Q143","4.6第16(3)":"4Q143","习题4.6.16(3)":"4Q143","习题4.6第16题(3)":"4Q143","习题4.6第16(3)":"4Q143","4.6习题16(3)":"4Q143","4.6习题第16题(3)":"4Q143","4.6.16.3":"4Q143","4.6第16题.3":"4Q143","4.6第16.3":"4Q143","习题4.6.16.3":"4Q143","习题4.6第16题.3":"4Q143","习题4.6第16.3":"4Q143","4.6习题16.3":"4Q143","4.6习题第16题.3":"4Q143","4.6.16(4)":"4Q144","4.6第16题(4)":"4Q144","4.6第16(4)":"4Q144","习题4.6.16(4)":"4Q144","习题4.6第16题(4)":"4Q144","习题4.6第16(4)":"4Q144","4.6习题16(4)":"4Q144","4.6习题第16题(4)":"4Q144","4.6.16.4":"4Q144","4.6第16题.4":"4Q144","4.6第16.4":"4Q144","习题4.6.16.4":"4Q144","习题4.6第16题.4":"4Q144","习题4.6第16.4":"4Q144","4.6习题16.4":"4Q144","4.6习题第16题.4":"4Q144","4.6.17":"4Q145","4.6第17题":"4Q145","4.6第17":"4Q145","习题4.6.17":"4Q145","习题4.6第17题":"4Q145","习题4.6第17":"4Q145","4.6习题17":"4Q145","4.6习题第17题":"4Q145","4.6.18":"4Q146","4.6第18题":"4Q146","4.6第18":"4Q146","习题4.6.18":"4Q146","习题4.6第18题":"4Q146","习题4.6第18":"4Q146","4.6习题18":"4Q146","4.6习题第18题":"4Q146","4.7":"4K53","从kn到ks的线性映射":"4K53","第四章第7节":"4K53","第四章第七节":"4K53","第4章第7节":"4K53","第4章第七节":"4K53","矩阵的运算第7节":"4K53","矩阵的运算第七节":"4K53","矩阵运算第7节":"4K53","矩阵运算第七节":"4K53","4.7例1(1)":"4E112","例4.7.1(1)":"4E112","4.7例题1(1)":"4E112","例题4.7.1(1)":"4E112","4.7典型例1(1)":"4E112","典型例4.7.1(1)":"4E112","4.7例1.1":"4E112","例4.7.1.1":"4E112","4.7例题1.1":"4E112","例题4.7.1.1":"4E112","4.7典型例1.1":"4E112","典型例4.7.1.1":"4E112","4.7例1":"4E112","例4.7.1":"4E112","4.7例题1":"4E112","例题4.7.1":"4E112","4.7典型例1":"4E112","典型例4.7.1":"4E112","4.7例1(2)":"4E113","例4.7.1(2)":"4E113","4.7例题1(2)":"4E113","例题4.7.1(2)":"4E113","4.7典型例1(2)":"4E113","典型例4.7.1(2)":"4E113","4.7例1.2":"4E113","例4.7.1.2":"4E113","4.7例题1.2":"4E113","例题4.7.1.2":"4E113","4.7典型例1.2":"4E113","典型例4.7.1.2":"4E113","4.7例1(3)":"4E114","例4.7.1(3)":"4E114","4.7例题1(3)":"4E114","例题4.7.1(3)":"4E114","4.7典型例1(3)":"4E114","典型例4.7.1(3)":"4E114","4.7例1.3":"4E114","例4.7.1.3":"4E114","4.7例题1.3":"4E114","例题4.7.1.3":"4E114","4.7典型例1.3":"4E114","典型例4.7.1.3":"4E114","4.7例1(4)":"4E115","例4.7.1(4)":"4E115","4.7例题1(4)":"4E115","例题4.7.1(4)":"4E115","4.7典型例1(4)":"4E115","典型例4.7.1(4)":"4E115","4.7例1.4":"4E115","例4.7.1.4":"4E115","4.7例题1.4":"4E115","例题4.7.1.4":"4E115","4.7典型例1.4":"4E115","典型例4.7.1.4":"4E115","4.7例2(1)":"4E116","例4.7.2(1)":"4E116","4.7例题2(1)":"4E116","例题4.7.2(1)":"4E116","4.7典型例2(1)":"4E116","典型例4.7.2(1)":"4E116","4.7例2.1":"4E116","例4.7.2.1":"4E116","4.7例题2.1":"4E116","例题4.7.2.1":"4E116","4.7典型例2.1":"4E116","典型例4.7.2.1":"4E116","4.7例2":"4E116","例4.7.2":"4E116","4.7例题2":"4E116","例题4.7.2":"4E116","4.7典型例2":"4E116","典型例4.7.2":"4E116","4.7例2(2)":"4E117","例4.7.2(2)":"4E117","4.7例题2(2)":"4E117","例题4.7.2(2)":"4E117","4.7典型例2(2)":"4E117","典型例4.7.2(2)":"4E117","4.7例2.2":"4E117","例4.7.2.2":"4E117","4.7例题2.2":"4E117","例题4.7.2.2":"4E117","4.7典型例2.2":"4E117","典型例4.7.2.2":"4E117","4.7例3":"4E118","例4.7.3":"4E118","4.7例题3":"4E118","例题4.7.3":"4E118","4.7典型例3":"4E118","典型例4.7.3":"4E118","4.7例4":"4E119","例4.7.4":"4E119","4.7例题4":"4E119","例题4.7.4":"4E119","4.7典型例4":"4E119","典型例4.7.4":"4E119","4.7例5(1)":"4E120","例4.7.5(1)":"4E120","4.7例题5(1)":"4E120","例题4.7.5(1)":"4E120","4.7典型例5(1)":"4E120","典型例4.7.5(1)":"4E120","4.7例5.1":"4E120","例4.7.5.1":"4E120","4.7例题5.1":"4E120","例题4.7.5.1":"4E120","4.7典型例5.1":"4E120","典型例4.7.5.1":"4E120","4.7例5":"4E120","例4.7.5":"4E120","4.7例题5":"4E120","例题4.7.5":"4E120","4.7典型例5":"4E120","典型例4.7.5":"4E120","4.7例5(2)":"4E121","例4.7.5(2)":"4E121","4.7例题5(2)":"4E121","例题4.7.5(2)":"4E121","4.7典型例5(2)":"4E121","典型例4.7.5(2)":"4E121","4.7例5.2":"4E121","例4.7.5.2":"4E121","4.7例题5.2":"4E121","例题4.7.5.2":"4E121","4.7典型例5.2":"4E121","典型例4.7.5.2":"4E121","4.7例5(3)":"4E122","例4.7.5(3)":"4E122","4.7例题5(3)":"4E122","例题4.7.5(3)":"4E122","4.7典型例5(3)":"4E122","典型例4.7.5(3)":"4E122","4.7例5.3":"4E122","例4.7.5.3":"4E122","4.7例题5.3":"4E122","例题4.7.5.3":"4E122","4.7典型例5.3":"4E122","典型例4.7.5.3":"4E122","4.7例6":"4E123","例4.7.6":"4E123","4.7例题6":"4E123","例题4.7.6":"4E123","4.7典型例6":"4E123","典型例4.7.6":"4E123","4.7例7":"4E124","例4.7.7":"4E124","4.7例题7":"4E124","例题4.7.7":"4E124","4.7典型例7":"4E124","典型例4.7.7":"4E124","4.7例8":"4E125","例4.7.8":"4E125","4.7例题8":"4E125","例题4.7.8":"4E125","4.7典型例8":"4E125","典型例4.7.8":"4E125","4.7.1(1)":"4Q147","4.7第1题(1)":"4Q147","4.7第1(1)":"4Q147","习题4.7.1(1)":"4Q147","习题4.7第1题(1)":"4Q147","习题4.7第1(1)":"4Q147","4.7习题1(1)":"4Q147","4.7习题第1题(1)":"4Q147","习题4.7":"4Q147","4.7.1.1":"4Q147","4.7第1题.1":"4Q147","4.7第1.1":"4Q147","习题4.7.1.1":"4Q147","习题4.7第1题.1":"4Q147","习题4.7第1.1":"4Q147","4.7习题1.1":"4Q147","4.7习题第1题.1":"4Q147","4.7.1":"4Q147","4.7第1题":"4Q147","4.7第1":"4Q147","习题4.7.1":"4Q147","习题4.7第1题":"4Q147","习题4.7第1":"4Q147","4.7习题1":"4Q147","4.7习题第1题":"4Q147","4.7.1(2)":"4Q148","4.7第1题(2)":"4Q148","4.7第1(2)":"4Q148","习题4.7.1(2)":"4Q148","习题4.7第1题(2)":"4Q148","习题4.7第1(2)":"4Q148","4.7习题1(2)":"4Q148","4.7习题第1题(2)":"4Q148","4.7.1.2":"4Q148","4.7第1题.2":"4Q148","4.7第1.2":"4Q148","习题4.7.1.2":"4Q148","习题4.7第1题.2":"4Q148","习题4.7第1.2":"4Q148","4.7习题1.2":"4Q148","4.7习题第1题.2":"4Q148","4.7.1(3)":"4Q149","4.7第1题(3)":"4Q149","4.7第1(3)":"4Q149","习题4.7.1(3)":"4Q149","习题4.7第1题(3)":"4Q149","习题4.7第1(3)":"4Q149","4.7习题1(3)":"4Q149","4.7习题第1题(3)":"4Q149","4.7.1.3":"4Q149","4.7第1题.3":"4Q149","4.7第1.3":"4Q149","习题4.7.1.3":"4Q149","习题4.7第1题.3":"4Q149","习题4.7第1.3":"4Q149","4.7习题1.3":"4Q149","4.7习题第1题.3":"4Q149","4.7.1(4)":"4Q150","4.7第1题(4)":"4Q150","4.7第1(4)":"4Q150","习题4.7.1(4)":"4Q150","习题4.7第1题(4)":"4Q150","习题4.7第1(4)":"4Q150","4.7习题1(4)":"4Q150","4.7习题第1题(4)":"4Q150","4.7.1.4":"4Q150","4.7第1题.4":"4Q150","4.7第1.4":"4Q150","习题4.7.1.4":"4Q150","习题4.7第1题.4":"4Q150","习题4.7第1.4":"4Q150","4.7习题1.4":"4Q150","4.7习题第1题.4":"4Q150","4.7.2":"4Q151","4.7第2题":"4Q151","4.7第2":"4Q151","习题4.7.2":"4Q151","习题4.7第2题":"4Q151","习题4.7第2":"4Q151","4.7习题2":"4Q151","4.7习题第2题":"4Q151","4.7.3":"4Q152","4.7第3题":"4Q152","4.7第3":"4Q152","习题4.7.3":"4Q152","习题4.7第3题":"4Q152","习题4.7第3":"4Q152","4.7习题3":"4Q152","4.7习题第3题":"4Q152","4.7.4":"4Q153","4.7第4题":"4Q153","4.7第4":"4Q153","习题4.7.4":"4Q153","习题4.7第4题":"4Q153","习题4.7第4":"4Q153","4.7习题4":"4Q153","4.7习题第4题":"4Q153","4.7.5":"4Q154","4.7第5题":"4Q154","4.7第5":"4Q154","习题4.7.5":"4Q154","习题4.7第5题":"4Q154","习题4.7第5":"4Q154","4.7习题5":"4Q154","4.7习题第5题":"4Q154","4.7.6":"4Q155","4.7第6题":"4Q155","4.7第6":"4Q155","习题4.7.6":"4Q155","习题4.7第6题":"4Q155","习题4.7第6":"4Q155","4.7习题6":"4Q155","4.7习题第6题":"4Q155","4.7.7":"4Q156","4.7第7题":"4Q156","4.7第7":"4Q156","习题4.7.7":"4Q156","习题4.7第7题":"4Q156","习题4.7第7":"4Q156","4.7习题7":"4Q156","4.7习题第7题":"4Q156","4.7.8(1)":"4Q157","4.7第8题(1)":"4Q157","4.7第8(1)":"4Q157","习题4.7.8(1)":"4Q157","习题4.7第8题(1)":"4Q157","习题4.7第8(1)":"4Q157","4.7习题8(1)":"4Q157","4.7习题第8题(1)":"4Q157","4.7.8.1":"4Q157","4.7第8题.1":"4Q157","4.7第8.1":"4Q157","习题4.7.8.1":"4Q157","习题4.7第8题.1":"4Q157","习题4.7第8.1":"4Q157","4.7习题8.1":"4Q157","4.7习题第8题.1":"4Q157","4.7.8":"4Q157","4.7第8题":"4Q157","4.7第8":"4Q157","习题4.7.8":"4Q157","习题4.7第8题":"4Q157","习题4.7第8":"4Q157","4.7习题8":"4Q157","4.7习题第8题":"4Q157","4.7.8(2)":"4Q158","4.7第8题(2)":"4Q158","4.7第8(2)":"4Q158","习题4.7.8(2)":"4Q158","习题4.7第8题(2)":"4Q158","习题4.7第8(2)":"4Q158","4.7习题8(2)":"4Q158","4.7习题第8题(2)":"4Q158","4.7.8.2":"4Q158","4.7第8题.2":"4Q158","4.7第8.2":"4Q158","习题4.7.8.2":"4Q158","习题4.7第8题.2":"4Q158","习题4.7第8.2":"4Q158","4.7习题8.2":"4Q158","4.7习题第8题.2":"4Q158","补充题四":"4Q159","补充题四1":"4Q159","补充题四第1题":"4Q159","补充题四.1":"4Q159","第四章补充题":"4Q159","第四章补充题1":"4Q159","第四章补充题第1题":"4Q159","第四章补充题.1":"4Q159","第4章补充题":"4Q159","第4章补充题1":"4Q159","第4章补充题第1题":"4Q159","第4章补充题.1":"4Q159","矩阵运算补充题":"4Q159","矩阵运算补充题1":"4Q159","矩阵运算补充题第1题":"4Q159","矩阵运算补充题.1":"4Q159","第四章补充题四":"4Q159","第四章补充题四1":"4Q159","第四章补充题四第1题":"4Q159","第四章补充题四.1":"4Q159","补充题四2":"4Q160","补充题四第2题":"4Q160","补充题四.2":"4Q160","第四章补充题2":"4Q160","第四章补充题第2题":"4Q160","第四章补充题.2":"4Q160","第4章补充题2":"4Q160","第4章补充题第2题":"4Q160","第4章补充题.2":"4Q160","矩阵运算补充题2":"4Q160","矩阵运算补充题第2题":"4Q160","矩阵运算补充题.2":"4Q160","第四章补充题四2":"4Q160","第四章补充题四第2题":"4Q160","第四章补充题四.2":"4Q160","补充题四3":"4Q161","补充题四第3题":"4Q161","补充题四.3":"4Q161","第四章补充题3":"4Q161","第四章补充题第3题":"4Q161","第四章补充题.3":"4Q161","第4章补充题3":"4Q161","第4章补充题第3题":"4Q161","第4章补充题.3":"4Q161","矩阵运算补充题3":"4Q161","矩阵运算补充题第3题":"4Q161","矩阵运算补充题.3":"4Q161","第四章补充题四3":"4Q161","第四章补充题四第3题":"4Q161","第四章补充题四.3":"4Q161","补充题四4":"4Q162","补充题四第4题":"4Q162","补充题四.4":"4Q162","第四章补充题4":"4Q162","第四章补充题第4题":"4Q162","第四章补充题.4":"4Q162","第4章补充题4":"4Q162","第4章补充题第4题":"4Q162","第4章补充题.4":"4Q162","矩阵运算补充题4":"4Q162","矩阵运算补充题第4题":"4Q162","矩阵运算补充题.4":"4Q162","第四章补充题四4":"4Q162","第四章补充题四第4题":"4Q162","第四章补充题四.4":"4Q162","补充题四5":"4Q163","补充题四第5题":"4Q163","补充题四.5":"4Q163","第四章补充题5":"4Q163","第四章补充题第5题":"4Q163","第四章补充题.5":"4Q163","第4章补充题5":"4Q163","第4章补充题第5题":"4Q163","第4章补充题.5":"4Q163","矩阵运算补充题5":"4Q163","矩阵运算补充题第5题":"4Q163","矩阵运算补充题.5":"4Q163","第四章补充题四5":"4Q163","第四章补充题四第5题":"4Q163","第四章补充题四.5":"4Q163","补充题四6":"4Q164","补充题四第6题":"4Q164","补充题四.6":"4Q164","第四章补充题6":"4Q164","第四章补充题第6题":"4Q164","第四章补充题.6":"4Q164","第4章补充题6":"4Q164","第4章补充题第6题":"4Q164","第4章补充题.6":"4Q164","矩阵运算补充题6":"4Q164","矩阵运算补充题第6题":"4Q164","矩阵运算补充题.6":"4Q164","第四章补充题四6":"4Q164","第四章补充题四第6题":"4Q164","第四章补充题四.6":"4Q164","补充题四7":"4Q165","补充题四第7题":"4Q165","补充题四.7":"4Q165","第四章补充题7":"4Q165","第四章补充题第7题":"4Q165","第四章补充题.7":"4Q165","第4章补充题7":"4Q165","第4章补充题第7题":"4Q165","第4章补充题.7":"4Q165","矩阵运算补充题7":"4Q165","矩阵运算补充题第7题":"4Q165","矩阵运算补充题.7":"4Q165","第四章补充题四7":"4Q165","第四章补充题四第7题":"4Q165","第四章补充题四.7":"4Q165","补充题四8":"4Q166","补充题四第8题":"4Q166","补充题四.8":"4Q166","第四章补充题8":"4Q166","第四章补充题第8题":"4Q166","第四章补充题.8":"4Q166","第4章补充题8":"4Q166","第4章补充题第8题":"4Q166","第4章补充题.8":"4Q166","矩阵运算补充题8":"4Q166","矩阵运算补充题第8题":"4Q166","矩阵运算补充题.8":"4Q166","第四章补充题四8":"4Q166","第四章补充题四第8题":"4Q166","第四章补充题四.8":"4Q166","补充题四9(1)":"4Q167","补充题四第9题(1)":"4Q167","补充题四.9(1)":"4Q167","补充题四9.1":"4Q167","补充题四第9题.1":"4Q167","补充题四.9.1":"4Q167","补充题四9":"4Q167","补充题四第9题":"4Q167","补充题四.9":"4Q167","第四章补充题9(1)":"4Q167","第四章补充题第9题(1)":"4Q167","第四章补充题.9(1)":"4Q167","第四章补充题9.1":"4Q167","第四章补充题第9题.1":"4Q167","第四章补充题.9.1":"4Q167","第四章补充题9":"4Q167","第四章补充题第9题":"4Q167","第四章补充题.9":"4Q167","第4章补充题9(1)":"4Q167","第4章补充题第9题(1)":"4Q167","第4章补充题.9(1)":"4Q167","第4章补充题9.1":"4Q167","第4章补充题第9题.1":"4Q167","第4章补充题.9.1":"4Q167","第4章补充题9":"4Q167","第4章补充题第9题":"4Q167","第4章补充题.9":"4Q167","矩阵运算补充题9(1)":"4Q167","矩阵运算补充题第9题(1)":"4Q167","矩阵运算补充题.9(1)":"4Q167","矩阵运算补充题9.1":"4Q167","矩阵运算补充题第9题.1":"4Q167","矩阵运算补充题.9.1":"4Q167","矩阵运算补充题9":"4Q167","矩阵运算补充题第9题":"4Q167","矩阵运算补充题.9":"4Q167","第四章补充题四9(1)":"4Q167","第四章补充题四第9题(1)":"4Q167","第四章补充题四.9(1)":"4Q167","第四章补充题四9.1":"4Q167","第四章补充题四第9题.1":"4Q167","第四章补充题四.9.1":"4Q167","第四章补充题四9":"4Q167","第四章补充题四第9题":"4Q167","第四章补充题四.9":"4Q167","补充题四9(2)":"4Q168","补充题四第9题(2)":"4Q168","补充题四.9(2)":"4Q168","补充题四9.2":"4Q168","补充题四第9题.2":"4Q168","补充题四.9.2":"4Q168","第四章补充题9(2)":"4Q168","第四章补充题第9题(2)":"4Q168","第四章补充题.9(2)":"4Q168","第四章补充题9.2":"4Q168","第四章补充题第9题.2":"4Q168","第四章补充题.9.2":"4Q168","第4章补充题9(2)":"4Q168","第4章补充题第9题(2)":"4Q168","第4章补充题.9(2)":"4Q168","第4章补充题9.2":"4Q168","第4章补充题第9题.2":"4Q168","第4章补充题.9.2":"4Q168","矩阵运算补充题9(2)":"4Q168","矩阵运算补充题第9题(2)":"4Q168","矩阵运算补充题.9(2)":"4Q168","矩阵运算补充题9.2":"4Q168","矩阵运算补充题第9题.2":"4Q168","矩阵运算补充题.9.2":"4Q168","第四章补充题四9(2)":"4Q168","第四章补充题四第9题(2)":"4Q168","第四章补充题四.9(2)":"4Q168","第四章补充题四9.2":"4Q168","第四章补充题四第9题.2":"4Q168","第四章补充题四.9.2":"4Q168","补充题四9(3)":"4Q169","补充题四第9题(3)":"4Q169","补充题四.9(3)":"4Q169","补充题四9.3":"4Q169","补充题四第9题.3":"4Q169","补充题四.9.3":"4Q169","第四章补充题9(3)":"4Q169","第四章补充题第9题(3)":"4Q169","第四章补充题.9(3)":"4Q169","第四章补充题9.3":"4Q169","第四章补充题第9题.3":"4Q169","第四章补充题.9.3":"4Q169","第4章补充题9(3)":"4Q169","第4章补充题第9题(3)":"4Q169","第4章补充题.9(3)":"4Q169","第4章补充题9.3":"4Q169","第4章补充题第9题.3":"4Q169","第4章补充题.9.3":"4Q169","矩阵运算补充题9(3)":"4Q169","矩阵运算补充题第9题(3)":"4Q169","矩阵运算补充题.9(3)":"4Q169","矩阵运算补充题9.3":"4Q169","矩阵运算补充题第9题.3":"4Q169","矩阵运算补充题.9.3":"4Q169","第四章补充题四9(3)":"4Q169","第四章补充题四第9题(3)":"4Q169","第四章补充题四.9(3)":"4Q169","第四章补充题四9.3":"4Q169","第四章补充题四第9题.3":"4Q169","第四章补充题四.9.3":"4Q169","补充题四9(4)":"4Q170","补充题四第9题(4)":"4Q170","补充题四.9(4)":"4Q170","补充题四9.4":"4Q170","补充题四第9题.4":"4Q170","补充题四.9.4":"4Q170","第四章补充题9(4)":"4Q170","第四章补充题第9题(4)":"4Q170","第四章补充题.9(4)":"4Q170","第四章补充题9.4":"4Q170","第四章补充题第9题.4":"4Q170","第四章补充题.9.4":"4Q170","第4章补充题9(4)":"4Q170","第4章补充题第9题(4)":"4Q170","第4章补充题.9(4)":"4Q170","第4章补充题9.4":"4Q170","第4章补充题第9题.4":"4Q170","第4章补充题.9.4":"4Q170","矩阵运算补充题9(4)":"4Q170","矩阵运算补充题第9题(4)":"4Q170","矩阵运算补充题.9(4)":"4Q170","矩阵运算补充题9.4":"4Q170","矩阵运算补充题第9题.4":"4Q170","矩阵运算补充题.9.4":"4Q170","第四章补充题四9(4)":"4Q170","第四章补充题四第9题(4)":"4Q170","第四章补充题四.9(4)":"4Q170","第四章补充题四9.4":"4Q170","第四章补充题四第9题.4":"4Q170","第四章补充题四.9.4":"4Q170","补充题四10":"4Q171","补充题四第10题":"4Q171","补充题四.10":"4Q171","第四章补充题10":"4Q171","第四章补充题第10题":"4Q171","第四章补充题.10":"4Q171","第4章补充题10":"4Q171","第4章补充题第10题":"4Q171","第4章补充题.10":"4Q171","矩阵运算补充题10":"4Q171","矩阵运算补充题第10题":"4Q171","矩阵运算补充题.10":"4Q171","第四章补充题四10":"4Q171","第四章补充题四第10题":"4Q171","第四章补充题四.10":"4Q171","补充题四11":"4Q172","补充题四第11题":"4Q172","补充题四.11":"4Q172","第四章补充题11":"4Q172","第四章补充题第11题":"4Q172","第四章补充题.11":"4Q172","第4章补充题11":"4Q172","第4章补充题第11题":"4Q172","第4章补充题.11":"4Q172","矩阵运算补充题11":"4Q172","矩阵运算补充题第11题":"4Q172","矩阵运算补充题.11":"4Q172","第四章补充题四11":"4Q172","第四章补充题四第11题":"4Q172","第四章补充题四.11":"4Q172","补充题四12":"4Q173","补充题四第12题":"4Q173","补充题四.12":"4Q173","第四章补充题12":"4Q173","第四章补充题第12题":"4Q173","第四章补充题.12":"4Q173","第4章补充题12":"4Q173","第4章补充题第12题":"4Q173","第4章补充题.12":"4Q173","矩阵运算补充题12":"4Q173","矩阵运算补充题第12题":"4Q173","矩阵运算补充题.12":"4Q173","第四章补充题四12":"4Q173","第四章补充题四第12题":"4Q173","第四章补充题四.12":"4Q173","补充题四13":"4Q174","补充题四第13题":"4Q174","补充题四.13":"4Q174","第四章补充题13":"4Q174","第四章补充题第13题":"4Q174","第四章补充题.13":"4Q174","第4章补充题13":"4Q174","第4章补充题第13题":"4Q174","第4章补充题.13":"4Q174","矩阵运算补充题13":"4Q174","矩阵运算补充题第13题":"4Q174","矩阵运算补充题.13":"4Q174","第四章补充题四13":"4Q174","第四章补充题四第13题":"4Q174","第四章补充题四.13":"4Q174","补充题四14":"4Q175","补充题四第14题":"4Q175","补充题四.14":"4Q175","第四章补充题14":"4Q175","第四章补充题第14题":"4Q175","第四章补充题.14":"4Q175","第4章补充题14":"4Q175","第4章补充题第14题":"4Q175","第4章补充题.14":"4Q175","矩阵运算补充题14":"4Q175","矩阵运算补充题第14题":"4Q175","矩阵运算补充题.14":"4Q175","第四章补充题四14":"4Q175","第四章补充题四第14题":"4Q175","第四章补充题四.14":"4Q175","补充题四15":"4Q176","补充题四第15题":"4Q176","补充题四.15":"4Q176","第四章补充题15":"4Q176","第四章补充题第15题":"4Q176","第四章补充题.15":"4Q176","第4章补充题15":"4Q176","第4章补充题第15题":"4Q176","第4章补充题.15":"4Q176","矩阵运算补充题15":"4Q176","矩阵运算补充题第15题":"4Q176","矩阵运算补充题.15":"4Q176","第四章补充题四15":"4Q176","第四章补充题四第15题":"4Q176","第四章补充题四.15":"4Q176","补充题四16":"4Q177","补充题四第16题":"4Q177","补充题四.16":"4Q177","第四章补充题16":"4Q177","第四章补充题第16题":"4Q177","第四章补充题.16":"4Q177","第4章补充题16":"4Q177","第4章补充题第16题":"4Q177","第4章补充题.16":"4Q177","矩阵运算补充题16":"4Q177","矩阵运算补充题第16题":"4Q177","矩阵运算补充题.16":"4Q177","第四章补充题四16":"4Q177","第四章补充题四第16题":"4Q177","第四章补充题四.16":"4Q177","补充题四17":"4Q178","补充题四第17题":"4Q178","补充题四.17":"4Q178","第四章补充题17":"4Q178","第四章补充题第17题":"4Q178","第四章补充题.17":"4Q178","第4章补充题17":"4Q178","第4章补充题第17题":"4Q178","第4章补充题.17":"4Q178","矩阵运算补充题17":"4Q178","矩阵运算补充题第17题":"4Q178","矩阵运算补充题.17":"4Q178","第四章补充题四17":"4Q178","第四章补充题四第17题":"4Q178","第四章补充题四.17":"4Q178","补充题四18":"4Q179","补充题四第18题":"4Q179","补充题四.18":"4Q179","第四章补充题18":"4Q179","第四章补充题第18题":"4Q179","第四章补充题.18":"4Q179","第4章补充题18":"4Q179","第4章补充题第18题":"4Q179","第4章补充题.18":"4Q179","矩阵运算补充题18":"4Q179","矩阵运算补充题第18题":"4Q179","矩阵运算补充题.18":"4Q179","第四章补充题四18":"4Q179","第四章补充题四第18题":"4Q179","第四章补充题四.18":"4Q179","补充题四19":"4Q180","补充题四第19题":"4Q180","补充题四.19":"4Q180","第四章补充题19":"4Q180","第四章补充题第19题":"4Q180","第四章补充题.19":"4Q180","第4章补充题19":"4Q180","第4章补充题第19题":"4Q180","第4章补充题.19":"4Q180","矩阵运算补充题19":"4Q180","矩阵运算补充题第19题":"4Q180","矩阵运算补充题.19":"4Q180","第四章补充题四19":"4Q180","第四章补充题四第19题":"4Q180","第四章补充题四.19":"4Q180","补充题四20":"4Q181","补充题四第20题":"4Q181","补充题四.20":"4Q181","第四章补充题20":"4Q181","第四章补充题第20题":"4Q181","第四章补充题.20":"4Q181","第4章补充题20":"4Q181","第4章补充题第20题":"4Q181","第4章补充题.20":"4Q181","矩阵运算补充题20":"4Q181","矩阵运算补充题第20题":"4Q181","矩阵运算补充题.20":"4Q181","第四章补充题四20":"4Q181","第四章补充题四第20题":"4Q181","第四章补充题四.20":"4Q181","补充题四21":"4Q182","补充题四第21题":"4Q182","补充题四.21":"4Q182","第四章补充题21":"4Q182","第四章补充题第21题":"4Q182","第四章补充题.21":"4Q182","第4章补充题21":"4Q182","第4章补充题第21题":"4Q182","第4章补充题.21":"4Q182","矩阵运算补充题21":"4Q182","矩阵运算补充题第21题":"4Q182","矩阵运算补充题.21":"4Q182","第四章补充题四21":"4Q182","第四章补充题四第21题":"4Q182","第四章补充题四.21":"4Q182","补充题四22(1)":"4Q183","补充题四第22题(1)":"4Q183","补充题四.22(1)":"4Q183","补充题四22.1":"4Q183","补充题四第22题.1":"4Q183","补充题四.22.1":"4Q183","补充题四22":"4Q183","补充题四第22题":"4Q183","补充题四.22":"4Q183","第四章补充题22(1)":"4Q183","第四章补充题第22题(1)":"4Q183","第四章补充题.22(1)":"4Q183","第四章补充题22.1":"4Q183","第四章补充题第22题.1":"4Q183","第四章补充题.22.1":"4Q183","第四章补充题22":"4Q183","第四章补充题第22题":"4Q183","第四章补充题.22":"4Q183","第4章补充题22(1)":"4Q183","第4章补充题第22题(1)":"4Q183","第4章补充题.22(1)":"4Q183","第4章补充题22.1":"4Q183","第4章补充题第22题.1":"4Q183","第4章补充题.22.1":"4Q183","第4章补充题22":"4Q183","第4章补充题第22题":"4Q183","第4章补充题.22":"4Q183","矩阵运算补充题22(1)":"4Q183","矩阵运算补充题第22题(1)":"4Q183","矩阵运算补充题.22(1)":"4Q183","矩阵运算补充题22.1":"4Q183","矩阵运算补充题第22题.1":"4Q183","矩阵运算补充题.22.1":"4Q183","矩阵运算补充题22":"4Q183","矩阵运算补充题第22题":"4Q183","矩阵运算补充题.22":"4Q183","第四章补充题四22(1)":"4Q183","第四章补充题四第22题(1)":"4Q183","第四章补充题四.22(1)":"4Q183","第四章补充题四22.1":"4Q183","第四章补充题四第22题.1":"4Q183","第四章补充题四.22.1":"4Q183","第四章补充题四22":"4Q183","第四章补充题四第22题":"4Q183","第四章补充题四.22":"4Q183","补充题四22(2)":"4Q184","补充题四第22题(2)":"4Q184","补充题四.22(2)":"4Q184","补充题四22.2":"4Q184","补充题四第22题.2":"4Q184","补充题四.22.2":"4Q184","第四章补充题22(2)":"4Q184","第四章补充题第22题(2)":"4Q184","第四章补充题.22(2)":"4Q184","第四章补充题22.2":"4Q184","第四章补充题第22题.2":"4Q184","第四章补充题.22.2":"4Q184","第4章补充题22(2)":"4Q184","第4章补充题第22题(2)":"4Q184","第4章补充题.22(2)":"4Q184","第4章补充题22.2":"4Q184","第4章补充题第22题.2":"4Q184","第4章补充题.22.2":"4Q184","矩阵运算补充题22(2)":"4Q184","矩阵运算补充题第22题(2)":"4Q184","矩阵运算补充题.22(2)":"4Q184","矩阵运算补充题22.2":"4Q184","矩阵运算补充题第22题.2":"4Q184","矩阵运算补充题.22.2":"4Q184","第四章补充题四22(2)":"4Q184","第四章补充题四第22题(2)":"4Q184","第四章补充题四.22(2)":"4Q184","第四章补充题四22.2":"4Q184","第四章补充题四第22题.2":"4Q184","第四章补充题四.22.2":"4Q184","补充题四22(3)":"4Q185","补充题四第22题(3)":"4Q185","补充题四.22(3)":"4Q185","补充题四22.3":"4Q185","补充题四第22题.3":"4Q185","补充题四.22.3":"4Q185","第四章补充题22(3)":"4Q185","第四章补充题第22题(3)":"4Q185","第四章补充题.22(3)":"4Q185","第四章补充题22.3":"4Q185","第四章补充题第22题.3":"4Q185","第四章补充题.22.3":"4Q185","第4章补充题22(3)":"4Q185","第4章补充题第22题(3)":"4Q185","第4章补充题.22(3)":"4Q185","第4章补充题22.3":"4Q185","第4章补充题第22题.3":"4Q185","第4章补充题.22.3":"4Q185","矩阵运算补充题22(3)":"4Q185","矩阵运算补充题第22题(3)":"4Q185","矩阵运算补充题.22(3)":"4Q185","矩阵运算补充题22.3":"4Q185","矩阵运算补充题第22题.3":"4Q185","矩阵运算补充题.22.3":"4Q185","第四章补充题四22(3)":"4Q185","第四章补充题四第22题(3)":"4Q185","第四章补充题四.22(3)":"4Q185","第四章补充题四22.3":"4Q185","第四章补充题四第22题.3":"4Q185","第四章补充题四.22.3":"4Q185","补充题四22(4)":"4Q186","补充题四第22题(4)":"4Q186","补充题四.22(4)":"4Q186","补充题四22.4":"4Q186","补充题四第22题.4":"4Q186","补充题四.22.4":"4Q186","第四章补充题22(4)":"4Q186","第四章补充题第22题(4)":"4Q186","第四章补充题.22(4)":"4Q186","第四章补充题22.4":"4Q186","第四章补充题第22题.4":"4Q186","第四章补充题.22.4":"4Q186","第4章补充题22(4)":"4Q186","第4章补充题第22题(4)":"4Q186","第4章补充题.22(4)":"4Q186","第4章补充题22.4":"4Q186","第4章补充题第22题.4":"4Q186","第4章补充题.22.4":"4Q186","矩阵运算补充题22(4)":"4Q186","矩阵运算补充题第22题(4)":"4Q186","矩阵运算补充题.22(4)":"4Q186","矩阵运算补充题22.4":"4Q186","矩阵运算补充题第22题.4":"4Q186","矩阵运算补充题.22.4":"4Q186","第四章补充题四22(4)":"4Q186","第四章补充题四第22题(4)":"4Q186","第四章补充题四.22(4)":"4Q186","第四章补充题四22.4":"4Q186","第四章补充题四第22题.4":"4Q186","第四章补充题四.22.4":"4Q186","补充题四22(5)":"4Q187","补充题四第22题(5)":"4Q187","补充题四.22(5)":"4Q187","补充题四22.5":"4Q187","补充题四第22题.5":"4Q187","补充题四.22.5":"4Q187","第四章补充题22(5)":"4Q187","第四章补充题第22题(5)":"4Q187","第四章补充题.22(5)":"4Q187","第四章补充题22.5":"4Q187","第四章补充题第22题.5":"4Q187","第四章补充题.22.5":"4Q187","第4章补充题22(5)":"4Q187","第4章补充题第22题(5)":"4Q187","第4章补充题.22(5)":"4Q187","第4章补充题22.5":"4Q187","第4章补充题第22题.5":"4Q187","第4章补充题.22.5":"4Q187","矩阵运算补充题22(5)":"4Q187","矩阵运算补充题第22题(5)":"4Q187","矩阵运算补充题.22(5)":"4Q187","矩阵运算补充题22.5":"4Q187","矩阵运算补充题第22题.5":"4Q187","矩阵运算补充题.22.5":"4Q187","第四章补充题四22(5)":"4Q187","第四章补充题四第22题(5)":"4Q187","第四章补充题四.22(5)":"4Q187","第四章补充题四22.5":"4Q187","第四章补充题四第22题.5":"4Q187","第四章补充题四.22.5":"4Q187","补充题四22(6)":"4Q188","补充题四第22题(6)":"4Q188","补充题四.22(6)":"4Q188","补充题四22.6":"4Q188","补充题四第22题.6":"4Q188","补充题四.22.6":"4Q188","第四章补充题22(6)":"4Q188","第四章补充题第22题(6)":"4Q188","第四章补充题.22(6)":"4Q188","第四章补充题22.6":"4Q188","第四章补充题第22题.6":"4Q188","第四章补充题.22.6":"4Q188","第4章补充题22(6)":"4Q188","第4章补充题第22题(6)":"4Q188","第4章补充题.22(6)":"4Q188","第4章补充题22.6":"4Q188","第4章补充题第22题.6":"4Q188","第4章补充题.22.6":"4Q188","矩阵运算补充题22(6)":"4Q188","矩阵运算补充题第22题(6)":"4Q188","矩阵运算补充题.22(6)":"4Q188","矩阵运算补充题22.6":"4Q188","矩阵运算补充题第22题.6":"4Q188","矩阵运算补充题.22.6":"4Q188","第四章补充题四22(6)":"4Q188","第四章补充题四第22题(6)":"4Q188","第四章补充题四.22(6)":"4Q188","第四章补充题四22.6":"4Q188","第四章补充题四第22题.6":"4Q188","第四章补充题四.22.6":"4Q188","补充题四22(7)":"4Q189","补充题四第22题(7)":"4Q189","补充题四.22(7)":"4Q189","补充题四22.7":"4Q189","补充题四第22题.7":"4Q189","补充题四.22.7":"4Q189","第四章补充题22(7)":"4Q189","第四章补充题第22题(7)":"4Q189","第四章补充题.22(7)":"4Q189","第四章补充题22.7":"4Q189","第四章补充题第22题.7":"4Q189","第四章补充题.22.7":"4Q189","第4章补充题22(7)":"4Q189","第4章补充题第22题(7)":"4Q189","第4章补充题.22(7)":"4Q189","第4章补充题22.7":"4Q189","第4章补充题第22题.7":"4Q189","第4章补充题.22.7":"4Q189","矩阵运算补充题22(7)":"4Q189","矩阵运算补充题第22题(7)":"4Q189","矩阵运算补充题.22(7)":"4Q189","矩阵运算补充题22.7":"4Q189","矩阵运算补充题第22题.7":"4Q189","矩阵运算补充题.22.7":"4Q189","第四章补充题四22(7)":"4Q189","第四章补充题四第22题(7)":"4Q189","第四章补充题四.22(7)":"4Q189","第四章补充题四22.7":"4Q189","第四章补充题四第22题.7":"4Q189","第四章补充题四.22.7":"4Q189","补充题四22(8)":"4Q190","补充题四第22题(8)":"4Q190","补充题四.22(8)":"4Q190","补充题四22.8":"4Q190","补充题四第22题.8":"4Q190","补充题四.22.8":"4Q190","第四章补充题22(8)":"4Q190","第四章补充题第22题(8)":"4Q190","第四章补充题.22(8)":"4Q190","第四章补充题22.8":"4Q190","第四章补充题第22题.8":"4Q190","第四章补充题.22.8":"4Q190","第4章补充题22(8)":"4Q190","第4章补充题第22题(8)":"4Q190","第4章补充题.22(8)":"4Q190","第4章补充题22.8":"4Q190","第4章补充题第22题.8":"4Q190","第4章补充题.22.8":"4Q190","矩阵运算补充题22(8)":"4Q190","矩阵运算补充题第22题(8)":"4Q190","矩阵运算补充题.22(8)":"4Q190","矩阵运算补充题22.8":"4Q190","矩阵运算补充题第22题.8":"4Q190","矩阵运算补充题.22.8":"4Q190","第四章补充题四22(8)":"4Q190","第四章补充题四第22题(8)":"4Q190","第四章补充题四.22(8)":"4Q190","第四章补充题四22.8":"4Q190","第四章补充题四第22题.8":"4Q190","第四章补充题四.22.8":"4Q190","补充题四23":"4Q191","补充题四第23题":"4Q191","补充题四.23":"4Q191","第四章补充题23":"4Q191","第四章补充题第23题":"4Q191","第四章补充题.23":"4Q191","第4章补充题23":"4Q191","第4章补充题第23题":"4Q191","第4章补充题.23":"4Q191","矩阵运算补充题23":"4Q191","矩阵运算补充题第23题":"4Q191","矩阵运算补充题.23":"4Q191","第四章补充题四23":"4Q191","第四章补充题四第23题":"4Q191","第四章补充题四.23":"4Q191","补充题四24":"4Q192","补充题四第24题":"4Q192","补充题四.24":"4Q192","第四章补充题24":"4Q192","第四章补充题第24题":"4Q192","第四章补充题.24":"4Q192","第4章补充题24":"4Q192","第4章补充题第24题":"4Q192","第4章补充题.24":"4Q192","矩阵运算补充题24":"4Q192","矩阵运算补充题第24题":"4Q192","矩阵运算补充题.24":"4Q192","第四章补充题四24":"4Q192","第四章补充题四第24题":"4Q192","第四章补充题四.24":"4Q192","补充题四25":"4Q193","补充题四第25题":"4Q193","补充题四.25":"4Q193","第四章补充题25":"4Q193","第四章补充题第25题":"4Q193","第四章补充题.25":"4Q193","第4章补充题25":"4Q193","第4章补充题第25题":"4Q193","第4章补充题.25":"4Q193","矩阵运算补充题25":"4Q193","矩阵运算补充题第25题":"4Q193","矩阵运算补充题.25":"4Q193","第四章补充题四25":"4Q193","第四章补充题四第25题":"4Q193","第四章补充题四.25":"4Q193","补充题四26":"4Q194","补充题四第26题":"4Q194","补充题四.26":"4Q194","第四章补充题26":"4Q194","第四章补充题第26题":"4Q194","第四章补充题.26":"4Q194","第4章补充题26":"4Q194","第4章补充题第26题":"4Q194","第4章补充题.26":"4Q194","矩阵运算补充题26":"4Q194","矩阵运算补充题第26题":"4Q194","矩阵运算补充题.26":"4Q194","第四章补充题四26":"4Q194","第四章补充题四第26题":"4Q194","第四章补充题四.26":"4Q194","区组设计":"4E126","区组设计1(1)":"4E126","区组设计1":"4E126","区组设计第":"4E126","区组设计第1(1)":"4E126","区组设计第1":"4E126","第四章应用例":"4E126","第四章应用例1(1)":"4E126","第四章应用例1":"4E126","第四章应用小天地例":"4E126","第四章应用小天地例1(1)":"4E126","第四章应用小天地例1":"4E126","区组设计1(2)":"4E127","区组设计第1(2)":"4E127","第四章应用例1(2)":"4E127","第四章应用小天地例1(2)":"4E127","区组设计1(3)":"4E128","区组设计第1(3)":"4E128","第四章应用例1(3)":"4E128","第四章应用小天地例1(3)":"4E128","区组设计1(4)":"4E129","区组设计第1(4)":"4E129","第四章应用例1(4)":"4E129","第四章应用小天地例1(4)":"4E129","区组设计2":"4E130","区组设计第2":"4E130","第四章应用例2":"4E130","第四章应用小天地例2":"4E130","区组设计3":"4E131","区组设计第3":"4E131","第四章应用例3":"4E131","第四章应用小天地例3":"4E131","区组设计4(1)":"4E132","区组设计4":"4E132","区组设计第4(1)":"4E132","区组设计第4":"4E132","第四章应用例4(1)":"4E132","第四章应用例4":"4E132","第四章应用小天地例4(1)":"4E132","第四章应用小天地例4":"4E132","区组设计4(2)":"4E133","区组设计第4(2)":"4E133","第四章应用例4(2)":"4E133","第四章应用小天地例4(2)":"4E133","区组设计4(3)":"4E134","区组设计第4(3)":"4E134","第四章应用例4(3)":"4E134","第四章应用小天地例4(3)":"4E134","第四章":"4K1","第4章":"4K1","矩阵的运算":"4K1","第四章矩阵的运算":"4K1","矩阵运算":"4K1","矩阵乘法":"4K4","矩阵的乘法":"4K1","矩阵加法":"4K1","矩阵乘积的秩":"4K22","乘积的秩":"4K22","秩不等式":"4K22","逆矩阵":"4K27","分块":"4K35","矩阵分块":"4K35","分块矩阵":"4K35","正交矩阵":"4K43","欧几里得空间":"4K43","线性映射":"4K59","整数矩阵":"4Q172","关联矩阵":"4K64","递推回归":"4K63","随机矩阵":"4Q167","航班":"4Q174","对合矩阵":"4Q176","幂等矩阵":"4Q177","哈达玛矩阵":"4Q181","hadamard":"4Q181","克罗内克积":"4Q183","kronecker积":"4Q183","秩一更新":"4Q193","费舍尔不等式":"4E131","乘法结合律":"4K5","矩阵转置":"4K10","初等矩阵":"4K18","伴随矩阵":"4K28","分块乘法":"4K36","施密特正交化":"4K51","内积":"4K47"};
     const matID=matIdx[name]||matIdx[name.replace(/^第[四4]章(?:矩阵的运算)?/,'')];
     if(typeof matID==='string'&&matID.startsWith('4')){
       const label=(guide?'高代指导书':'丘维声高等代数')+' · '+name;
       return guide?['R0490',matID,label,'./qiu-guide.html']:['R0488',matID,label,'./qiu-algebra.html'];
     }
     const vecIdx=guide?{"3.1":"3K1","n维向量空间与子空间":"3K1","第三章第1节":"3K1","第三章第一节":"3K1","第3章第1节":"3K1","第3章第一节":"3K1","n维向量空间第1节":"3K1","n维向量空间第一节":"3K1","向量空间第1节":"3K1","向量空间第一节":"3K1","3.1例1":"3E1","例3.1.1":"3E1","3.1例题1":"3E1","例题3.1.1":"3E1","3.1典型例1":"3E1","典型例3.1.1":"3E1","3.1例2":"3E2","例3.1.2":"3E2","3.1例题2":"3E2","例题3.1.2":"3E2","3.1典型例2":"3E2","典型例3.1.2":"3E2","3.1例3":"3E3","例3.1.3":"3E3","3.1例题3":"3E3","例题3.1.3":"3E3","3.1典型例3":"3E3","典型例3.1.3":"3E3","3.1例4":"3E4","例3.1.4":"3E4","3.1例题4":"3E4","例题3.1.4":"3E4","3.1典型例4":"3E4","典型例3.1.4":"3E4","3.1例5":"3E5","例3.1.5":"3E5","3.1例题5":"3E5","例题3.1.5":"3E5","3.1典型例5":"3E5","典型例3.1.5":"3E5","3.1例6(1)":"3E6","例3.1.6(1)":"3E6","3.1例题6(1)":"3E6","例题3.1.6(1)":"3E6","3.1典型例6(1)":"3E6","典型例3.1.6(1)":"3E6","3.1例6.1":"3E6","例3.1.6.1":"3E6","3.1例题6.1":"3E6","例题3.1.6.1":"3E6","3.1典型例6.1":"3E6","典型例3.1.6.1":"3E6","3.1例6":"3E6","例3.1.6":"3E6","3.1例题6":"3E6","例题3.1.6":"3E6","3.1典型例6":"3E6","典型例3.1.6":"3E6","3.1例6(2)":"3E7","例3.1.6(2)":"3E7","3.1例题6(2)":"3E7","例题3.1.6(2)":"3E7","3.1典型例6(2)":"3E7","典型例3.1.6(2)":"3E7","3.1例6.2":"3E7","例3.1.6.2":"3E7","3.1例题6.2":"3E7","例题3.1.6.2":"3E7","3.1典型例6.2":"3E7","典型例3.1.6.2":"3E7","3.1例7":"3E8","例3.1.7":"3E8","3.1例题7":"3E8","例题3.1.7":"3E8","3.1典型例7":"3E8","典型例3.1.7":"3E8","3.1.1(1)":"3Q1","3.1第1题(1)":"3Q1","3.1第1(1)":"3Q1","习题3.1.1(1)":"3Q1","习题3.1第1题(1)":"3Q1","习题3.1第1(1)":"3Q1","3.1习题1(1)":"3Q1","3.1习题第1题(1)":"3Q1","习题3.1":"3Q1","3.1.1.1":"3Q1","3.1第1题.1":"3Q1","3.1第1.1":"3Q1","习题3.1.1.1":"3Q1","习题3.1第1题.1":"3Q1","习题3.1第1.1":"3Q1","3.1习题1.1":"3Q1","3.1习题第1题.1":"3Q1","3.1.1":"3Q1","3.1第1题":"3Q1","3.1第1":"3Q1","习题3.1.1":"3Q1","习题3.1第1题":"3Q1","习题3.1第1":"3Q1","3.1习题1":"3Q1","3.1习题第1题":"3Q1","3.1.1(2)":"3Q2","3.1第1题(2)":"3Q2","3.1第1(2)":"3Q2","习题3.1.1(2)":"3Q2","习题3.1第1题(2)":"3Q2","习题3.1第1(2)":"3Q2","3.1习题1(2)":"3Q2","3.1习题第1题(2)":"3Q2","3.1.1.2":"3Q2","3.1第1题.2":"3Q2","3.1第1.2":"3Q2","习题3.1.1.2":"3Q2","习题3.1第1题.2":"3Q2","习题3.1第1.2":"3Q2","3.1习题1.2":"3Q2","3.1习题第1题.2":"3Q2","3.1.2":"3Q3","3.1第2题":"3Q3","3.1第2":"3Q3","习题3.1.2":"3Q3","习题3.1第2题":"3Q3","习题3.1第2":"3Q3","3.1习题2":"3Q3","3.1习题第2题":"3Q3","3.1.3(1)":"3Q4","3.1第3题(1)":"3Q4","3.1第3(1)":"3Q4","习题3.1.3(1)":"3Q4","习题3.1第3题(1)":"3Q4","习题3.1第3(1)":"3Q4","3.1习题3(1)":"3Q4","3.1习题第3题(1)":"3Q4","3.1.3.1":"3Q4","3.1第3题.1":"3Q4","3.1第3.1":"3Q4","习题3.1.3.1":"3Q4","习题3.1第3题.1":"3Q4","习题3.1第3.1":"3Q4","3.1习题3.1":"3Q4","3.1习题第3题.1":"3Q4","3.1.3":"3Q4","3.1第3题":"3Q4","3.1第3":"3Q4","习题3.1.3":"3Q4","习题3.1第3题":"3Q4","习题3.1第3":"3Q4","3.1习题3":"3Q4","3.1习题第3题":"3Q4","3.1.3(2)":"3Q5","3.1第3题(2)":"3Q5","3.1第3(2)":"3Q5","习题3.1.3(2)":"3Q5","习题3.1第3题(2)":"3Q5","习题3.1第3(2)":"3Q5","3.1习题3(2)":"3Q5","3.1习题第3题(2)":"3Q5","3.1.3.2":"3Q5","3.1第3题.2":"3Q5","3.1第3.2":"3Q5","习题3.1.3.2":"3Q5","习题3.1第3题.2":"3Q5","习题3.1第3.2":"3Q5","3.1习题3.2":"3Q5","3.1习题第3题.2":"3Q5","3.1.3(3)":"3Q6","3.1第3题(3)":"3Q6","3.1第3(3)":"3Q6","习题3.1.3(3)":"3Q6","习题3.1第3题(3)":"3Q6","习题3.1第3(3)":"3Q6","3.1习题3(3)":"3Q6","3.1习题第3题(3)":"3Q6","3.1.3.3":"3Q6","3.1第3题.3":"3Q6","3.1第3.3":"3Q6","习题3.1.3.3":"3Q6","习题3.1第3题.3":"3Q6","习题3.1第3.3":"3Q6","3.1习题3.3":"3Q6","3.1习题第3题.3":"3Q6","3.1.4":"3Q7","3.1第4题":"3Q7","3.1第4":"3Q7","习题3.1.4":"3Q7","习题3.1第4题":"3Q7","习题3.1第4":"3Q7","3.1习题4":"3Q7","3.1习题第4题":"3Q7","3.1.5":"3Q8","3.1第5题":"3Q8","3.1第5":"3Q8","习题3.1.5":"3Q8","习题3.1第5题":"3Q8","习题3.1第5":"3Q8","3.1习题5":"3Q8","3.1习题第5题":"3Q8","3.1.6":"3Q9","3.1第6题":"3Q9","3.1第6":"3Q9","习题3.1.6":"3Q9","习题3.1第6题":"3Q9","习题3.1第6":"3Q9","3.1习题6":"3Q9","3.1习题第6题":"3Q9","3.1.7":"3Q10","3.1第7题":"3Q10","3.1第7":"3Q10","习题3.1.7":"3Q10","习题3.1第7题":"3Q10","习题3.1第7":"3Q10","3.1习题7":"3Q10","3.1习题第7题":"3Q10","3.2":"3K11","线性相关与线性无关":"3K11","第三章第2节":"3K11","第三章第二节":"3K11","第3章第2节":"3K11","第3章第二节":"3K11","n维向量空间第2节":"3K11","n维向量空间第二节":"3K11","向量空间第2节":"3K11","向量空间第二节":"3K11","3.2例1":"3E9","例3.2.1":"3E9","3.2例题1":"3E9","例题3.2.1":"3E9","3.2典型例1":"3E9","典型例3.2.1":"3E9","3.2例2":"3E10","例3.2.2":"3E10","3.2例题2":"3E10","例题3.2.2":"3E10","3.2典型例2":"3E10","典型例3.2.2":"3E10","3.2例3":"3E11","例3.2.3":"3E11","3.2例题3":"3E11","例题3.2.3":"3E11","3.2典型例3":"3E11","典型例3.2.3":"3E11","3.2例4(1)":"3E12","例3.2.4(1)":"3E12","3.2例题4(1)":"3E12","例题3.2.4(1)":"3E12","3.2典型例4(1)":"3E12","典型例3.2.4(1)":"3E12","3.2例4.1":"3E12","例3.2.4.1":"3E12","3.2例题4.1":"3E12","例题3.2.4.1":"3E12","3.2典型例4.1":"3E12","典型例3.2.4.1":"3E12","3.2例4":"3E12","例3.2.4":"3E12","3.2例题4":"3E12","例题3.2.4":"3E12","3.2典型例4":"3E12","典型例3.2.4":"3E12","3.2例4(2)":"3E13","例3.2.4(2)":"3E13","3.2例题4(2)":"3E13","例题3.2.4(2)":"3E13","3.2典型例4(2)":"3E13","典型例3.2.4(2)":"3E13","3.2例4.2":"3E13","例3.2.4.2":"3E13","3.2例题4.2":"3E13","例题3.2.4.2":"3E13","3.2典型例4.2":"3E13","典型例3.2.4.2":"3E13","3.2例5":"3E14","例3.2.5":"3E14","3.2例题5":"3E14","例题3.2.5":"3E14","3.2典型例5":"3E14","典型例3.2.5":"3E14","3.2例6":"3E15","例3.2.6":"3E15","3.2例题6":"3E15","例题3.2.6":"3E15","3.2典型例6":"3E15","典型例3.2.6":"3E15","3.2例7":"3E16","例3.2.7":"3E16","3.2例题7":"3E16","例题3.2.7":"3E16","3.2典型例7":"3E16","典型例3.2.7":"3E16","3.2例8":"3E17","例3.2.8":"3E17","3.2例题8":"3E17","例题3.2.8":"3E17","3.2典型例8":"3E17","典型例3.2.8":"3E17","3.2例9":"3E18","例3.2.9":"3E18","3.2例题9":"3E18","例题3.2.9":"3E18","3.2典型例9":"3E18","典型例3.2.9":"3E18","3.2例10":"3E19","例3.2.10":"3E19","3.2例题10":"3E19","例题3.2.10":"3E19","3.2典型例10":"3E19","典型例3.2.10":"3E19","3.2例11":"3E20","例3.2.11":"3E20","3.2例题11":"3E20","例题3.2.11":"3E20","3.2典型例11":"3E20","典型例3.2.11":"3E20","3.2例12":"3E21","例3.2.12":"3E21","3.2例题12":"3E21","例题3.2.12":"3E21","3.2典型例12":"3E21","典型例3.2.12":"3E21","3.2.1(1)":"3Q11","3.2第1题(1)":"3Q11","3.2第1(1)":"3Q11","习题3.2.1(1)":"3Q11","习题3.2第1题(1)":"3Q11","习题3.2第1(1)":"3Q11","3.2习题1(1)":"3Q11","3.2习题第1题(1)":"3Q11","习题3.2":"3Q11","3.2.1.1":"3Q11","3.2第1题.1":"3Q11","3.2第1.1":"3Q11","习题3.2.1.1":"3Q11","习题3.2第1题.1":"3Q11","习题3.2第1.1":"3Q11","3.2习题1.1":"3Q11","3.2习题第1题.1":"3Q11","3.2.1":"3Q11","3.2第1题":"3Q11","3.2第1":"3Q11","习题3.2.1":"3Q11","习题3.2第1题":"3Q11","习题3.2第1":"3Q11","3.2习题1":"3Q11","3.2习题第1题":"3Q11","3.2.1(2)":"3Q12","3.2第1题(2)":"3Q12","3.2第1(2)":"3Q12","习题3.2.1(2)":"3Q12","习题3.2第1题(2)":"3Q12","习题3.2第1(2)":"3Q12","3.2习题1(2)":"3Q12","3.2习题第1题(2)":"3Q12","3.2.1.2":"3Q12","3.2第1题.2":"3Q12","3.2第1.2":"3Q12","习题3.2.1.2":"3Q12","习题3.2第1题.2":"3Q12","习题3.2第1.2":"3Q12","3.2习题1.2":"3Q12","3.2习题第1题.2":"3Q12","3.2.1(3)":"3Q13","3.2第1题(3)":"3Q13","3.2第1(3)":"3Q13","习题3.2.1(3)":"3Q13","习题3.2第1题(3)":"3Q13","习题3.2第1(3)":"3Q13","3.2习题1(3)":"3Q13","3.2习题第1题(3)":"3Q13","3.2.1.3":"3Q13","3.2第1题.3":"3Q13","3.2第1.3":"3Q13","习题3.2.1.3":"3Q13","习题3.2第1题.3":"3Q13","习题3.2第1.3":"3Q13","3.2习题1.3":"3Q13","3.2习题第1题.3":"3Q13","3.2.2(1)":"3Q14","3.2第2题(1)":"3Q14","3.2第2(1)":"3Q14","习题3.2.2(1)":"3Q14","习题3.2第2题(1)":"3Q14","习题3.2第2(1)":"3Q14","3.2习题2(1)":"3Q14","3.2习题第2题(1)":"3Q14","3.2.2.1":"3Q14","3.2第2题.1":"3Q14","3.2第2.1":"3Q14","习题3.2.2.1":"3Q14","习题3.2第2题.1":"3Q14","习题3.2第2.1":"3Q14","3.2习题2.1":"3Q14","3.2习题第2题.1":"3Q14","3.2.2":"3Q14","3.2第2题":"3Q14","3.2第2":"3Q14","习题3.2.2":"3Q14","习题3.2第2题":"3Q14","习题3.2第2":"3Q14","3.2习题2":"3Q14","3.2习题第2题":"3Q14","3.2.2(2)":"3Q15","3.2第2题(2)":"3Q15","3.2第2(2)":"3Q15","习题3.2.2(2)":"3Q15","习题3.2第2题(2)":"3Q15","习题3.2第2(2)":"3Q15","3.2习题2(2)":"3Q15","3.2习题第2题(2)":"3Q15","3.2.2.2":"3Q15","3.2第2题.2":"3Q15","3.2第2.2":"3Q15","习题3.2.2.2":"3Q15","习题3.2第2题.2":"3Q15","习题3.2第2.2":"3Q15","3.2习题2.2":"3Q15","3.2习题第2题.2":"3Q15","3.2.2(3)":"3Q16","3.2第2题(3)":"3Q16","3.2第2(3)":"3Q16","习题3.2.2(3)":"3Q16","习题3.2第2题(3)":"3Q16","习题3.2第2(3)":"3Q16","3.2习题2(3)":"3Q16","3.2习题第2题(3)":"3Q16","3.2.2.3":"3Q16","3.2第2题.3":"3Q16","3.2第2.3":"3Q16","习题3.2.2.3":"3Q16","习题3.2第2题.3":"3Q16","习题3.2第2.3":"3Q16","3.2习题2.3":"3Q16","3.2习题第2题.3":"3Q16","3.2.2(4)":"3Q17","3.2第2题(4)":"3Q17","3.2第2(4)":"3Q17","习题3.2.2(4)":"3Q17","习题3.2第2题(4)":"3Q17","习题3.2第2(4)":"3Q17","3.2习题2(4)":"3Q17","3.2习题第2题(4)":"3Q17","3.2.2.4":"3Q17","3.2第2题.4":"3Q17","3.2第2.4":"3Q17","习题3.2.2.4":"3Q17","习题3.2第2题.4":"3Q17","习题3.2第2.4":"3Q17","3.2习题2.4":"3Q17","3.2习题第2题.4":"3Q17","3.2.3":"3Q18","3.2第3题":"3Q18","3.2第3":"3Q18","习题3.2.3":"3Q18","习题3.2第3题":"3Q18","习题3.2第3":"3Q18","3.2习题3":"3Q18","3.2习题第3题":"3Q18","3.2.4":"3Q19","3.2第4题":"3Q19","3.2第4":"3Q19","习题3.2.4":"3Q19","习题3.2第4题":"3Q19","习题3.2第4":"3Q19","3.2习题4":"3Q19","3.2习题第4题":"3Q19","3.2.5":"3Q20","3.2第5题":"3Q20","3.2第5":"3Q20","习题3.2.5":"3Q20","习题3.2第5题":"3Q20","习题3.2第5":"3Q20","3.2习题5":"3Q20","3.2习题第5题":"3Q20","3.2.6":"3Q21","3.2第6题":"3Q21","3.2第6":"3Q21","习题3.2.6":"3Q21","习题3.2第6题":"3Q21","习题3.2第6":"3Q21","3.2习题6":"3Q21","3.2习题第6题":"3Q21","3.2.7":"3Q22","3.2第7题":"3Q22","3.2第7":"3Q22","习题3.2.7":"3Q22","习题3.2第7题":"3Q22","习题3.2第7":"3Q22","3.2习题7":"3Q22","3.2习题第7题":"3Q22","3.2.8":"3Q23","3.2第8题":"3Q23","3.2第8":"3Q23","习题3.2.8":"3Q23","习题3.2第8题":"3Q23","习题3.2第8":"3Q23","3.2习题8":"3Q23","3.2习题第8题":"3Q23","3.2.9":"3Q24","3.2第9题":"3Q24","3.2第9":"3Q24","习题3.2.9":"3Q24","习题3.2第9题":"3Q24","习题3.2第9":"3Q24","3.2习题9":"3Q24","3.2习题第9题":"3Q24","3.2.10":"3Q25","3.2第10题":"3Q25","3.2第10":"3Q25","习题3.2.10":"3Q25","习题3.2第10题":"3Q25","习题3.2第10":"3Q25","3.2习题10":"3Q25","3.2习题第10题":"3Q25","3.2.11":"3Q26","3.2第11题":"3Q26","3.2第11":"3Q26","习题3.2.11":"3Q26","习题3.2第11题":"3Q26","习题3.2第11":"3Q26","3.2习题11":"3Q26","3.2习题第11题":"3Q26","3.2.12":"3Q27","3.2第12题":"3Q27","3.2第12":"3Q27","习题3.2.12":"3Q27","习题3.2第12题":"3Q27","习题3.2第12":"3Q27","3.2习题12":"3Q27","3.2习题第12题":"3Q27","3.3":"3K20","极大线性无关组与向量组的秩":"3K20","第三章第3节":"3K20","第三章第三节":"3K20","第3章第3节":"3K20","第3章第三节":"3K20","n维向量空间第3节":"3K20","n维向量空间第三节":"3K20","向量空间第3节":"3K20","向量空间第三节":"3K20","3.3例1":"3E22","例3.3.1":"3E22","3.3例题1":"3E22","例题3.3.1":"3E22","3.3典型例1":"3E22","典型例3.3.1":"3E22","3.3例2":"3E23","例3.3.2":"3E23","3.3例题2":"3E23","例题3.3.2":"3E23","3.3典型例2":"3E23","典型例3.3.2":"3E23","3.3例3":"3E24","例3.3.3":"3E24","3.3例题3":"3E24","例题3.3.3":"3E24","3.3典型例3":"3E24","典型例3.3.3":"3E24","3.3例4":"3E25","例3.3.4":"3E25","3.3例题4":"3E25","例题3.3.4":"3E25","3.3典型例4":"3E25","典型例3.3.4":"3E25","3.3例5":"3E26","例3.3.5":"3E26","3.3例题5":"3E26","例题3.3.5":"3E26","3.3典型例5":"3E26","典型例3.3.5":"3E26","3.3例6":"3E27","例3.3.6":"3E27","3.3例题6":"3E27","例题3.3.6":"3E27","3.3典型例6":"3E27","典型例3.3.6":"3E27","3.3例7":"3E28","例3.3.7":"3E28","3.3例题7":"3E28","例题3.3.7":"3E28","3.3典型例7":"3E28","典型例3.3.7":"3E28","3.3例8":"3E29","例3.3.8":"3E29","3.3例题8":"3E29","例题3.3.8":"3E29","3.3典型例8":"3E29","典型例3.3.8":"3E29","3.3例9(1)":"3E30","例3.3.9(1)":"3E30","3.3例题9(1)":"3E30","例题3.3.9(1)":"3E30","3.3典型例9(1)":"3E30","典型例3.3.9(1)":"3E30","3.3例9.1":"3E30","例3.3.9.1":"3E30","3.3例题9.1":"3E30","例题3.3.9.1":"3E30","3.3典型例9.1":"3E30","典型例3.3.9.1":"3E30","3.3例9":"3E30","例3.3.9":"3E30","3.3例题9":"3E30","例题3.3.9":"3E30","3.3典型例9":"3E30","典型例3.3.9":"3E30","3.3例9(2)":"3E31","例3.3.9(2)":"3E31","3.3例题9(2)":"3E31","例题3.3.9(2)":"3E31","3.3典型例9(2)":"3E31","典型例3.3.9(2)":"3E31","3.3例9.2":"3E31","例3.3.9.2":"3E31","3.3例题9.2":"3E31","例题3.3.9.2":"3E31","3.3典型例9.2":"3E31","典型例3.3.9.2":"3E31","3.3例10":"3E32","例3.3.10":"3E32","3.3例题10":"3E32","例题3.3.10":"3E32","3.3典型例10":"3E32","典型例3.3.10":"3E32","3.3例11":"3E33","例3.3.11":"3E33","3.3例题11":"3E33","例题3.3.11":"3E33","3.3典型例11":"3E33","典型例3.3.11":"3E33","3.3.1":"3Q28","3.3第1题":"3Q28","3.3第1":"3Q28","习题3.3.1":"3Q28","习题3.3第1题":"3Q28","习题3.3第1":"3Q28","3.3习题1":"3Q28","3.3习题第1题":"3Q28","习题3.3":"3Q28","3.3.2":"3Q29","3.3第2题":"3Q29","3.3第2":"3Q29","习题3.3.2":"3Q29","习题3.3第2题":"3Q29","习题3.3第2":"3Q29","3.3习题2":"3Q29","3.3习题第2题":"3Q29","3.3.3(1)":"3Q30","3.3第3题(1)":"3Q30","3.3第3(1)":"3Q30","习题3.3.3(1)":"3Q30","习题3.3第3题(1)":"3Q30","习题3.3第3(1)":"3Q30","3.3习题3(1)":"3Q30","3.3习题第3题(1)":"3Q30","3.3.3.1":"3Q30","3.3第3题.1":"3Q30","3.3第3.1":"3Q30","习题3.3.3.1":"3Q30","习题3.3第3题.1":"3Q30","习题3.3第3.1":"3Q30","3.3习题3.1":"3Q30","3.3习题第3题.1":"3Q30","3.3.3":"3Q30","3.3第3题":"3Q30","3.3第3":"3Q30","习题3.3.3":"3Q30","习题3.3第3题":"3Q30","习题3.3第3":"3Q30","3.3习题3":"3Q30","3.3习题第3题":"3Q30","3.3.3(2)":"3Q31","3.3第3题(2)":"3Q31","3.3第3(2)":"3Q31","习题3.3.3(2)":"3Q31","习题3.3第3题(2)":"3Q31","习题3.3第3(2)":"3Q31","3.3习题3(2)":"3Q31","3.3习题第3题(2)":"3Q31","3.3.3.2":"3Q31","3.3第3题.2":"3Q31","3.3第3.2":"3Q31","习题3.3.3.2":"3Q31","习题3.3第3题.2":"3Q31","习题3.3第3.2":"3Q31","3.3习题3.2":"3Q31","3.3习题第3题.2":"3Q31","3.3.4":"3Q32","3.3第4题":"3Q32","3.3第4":"3Q32","习题3.3.4":"3Q32","习题3.3第4题":"3Q32","习题3.3第4":"3Q32","3.3习题4":"3Q32","3.3习题第4题":"3Q32","3.3.5":"3Q33","3.3第5题":"3Q33","3.3第5":"3Q33","习题3.3.5":"3Q33","习题3.3第5题":"3Q33","习题3.3第5":"3Q33","3.3习题5":"3Q33","3.3习题第5题":"3Q33","3.3.6":"3Q34","3.3第6题":"3Q34","3.3第6":"3Q34","习题3.3.6":"3Q34","习题3.3第6题":"3Q34","习题3.3第6":"3Q34","3.3习题6":"3Q34","3.3习题第6题":"3Q34","3.3.7":"3Q35","3.3第7题":"3Q35","3.3第7":"3Q35","习题3.3.7":"3Q35","习题3.3第7题":"3Q35","习题3.3第7":"3Q35","3.3习题7":"3Q35","3.3习题第7题":"3Q35","3.3.8":"3Q36","3.3第8题":"3Q36","3.3第8":"3Q36","习题3.3.8":"3Q36","习题3.3第8题":"3Q36","习题3.3第8":"3Q36","3.3习题8":"3Q36","3.3习题第8题":"3Q36","3.3.9":"3Q37","3.3第9题":"3Q37","3.3第9":"3Q37","习题3.3.9":"3Q37","习题3.3第9题":"3Q37","习题3.3第9":"3Q37","3.3习题9":"3Q37","3.3习题第9题":"3Q37","3.3.10":"3Q38","3.3第10题":"3Q38","3.3第10":"3Q38","习题3.3.10":"3Q38","习题3.3第10题":"3Q38","习题3.3第10":"3Q38","3.3习题10":"3Q38","3.3习题第10题":"3Q38","3.4":"3K27","向量空间kn及其子空间的基与维数":"3K27","第三章第4节":"3K27","第三章第四节":"3K27","第3章第4节":"3K27","第3章第四节":"3K27","n维向量空间第4节":"3K27","n维向量空间第四节":"3K27","向量空间第4节":"3K27","向量空间第四节":"3K27","3.4例1":"3E34","例3.4.1":"3E34","3.4例题1":"3E34","例题3.4.1":"3E34","3.4典型例1":"3E34","典型例3.4.1":"3E34","3.4例2":"3E35","例3.4.2":"3E35","3.4例题2":"3E35","例题3.4.2":"3E35","3.4典型例2":"3E35","典型例3.4.2":"3E35","3.4例3":"3E36","例3.4.3":"3E36","3.4例题3":"3E36","例题3.4.3":"3E36","3.4典型例3":"3E36","典型例3.4.3":"3E36","3.4例4":"3E37","例3.4.4":"3E37","3.4例题4":"3E37","例题3.4.4":"3E37","3.4典型例4":"3E37","典型例3.4.4":"3E37","3.4例5":"3E38","例3.4.5":"3E38","3.4例题5":"3E38","例题3.4.5":"3E38","3.4典型例5":"3E38","典型例3.4.5":"3E38","3.4.1":"3Q39","3.4第1题":"3Q39","3.4第1":"3Q39","习题3.4.1":"3Q39","习题3.4第1题":"3Q39","习题3.4第1":"3Q39","3.4习题1":"3Q39","3.4习题第1题":"3Q39","习题3.4":"3Q39","3.4.2":"3Q40","3.4第2题":"3Q40","3.4第2":"3Q40","习题3.4.2":"3Q40","习题3.4第2题":"3Q40","习题3.4第2":"3Q40","3.4习题2":"3Q40","3.4习题第2题":"3Q40","3.4.3(1)":"3Q41","3.4第3题(1)":"3Q41","3.4第3(1)":"3Q41","习题3.4.3(1)":"3Q41","习题3.4第3题(1)":"3Q41","习题3.4第3(1)":"3Q41","3.4习题3(1)":"3Q41","3.4习题第3题(1)":"3Q41","3.4.3.1":"3Q41","3.4第3题.1":"3Q41","3.4第3.1":"3Q41","习题3.4.3.1":"3Q41","习题3.4第3题.1":"3Q41","习题3.4第3.1":"3Q41","3.4习题3.1":"3Q41","3.4习题第3题.1":"3Q41","3.4.3":"3Q41","3.4第3题":"3Q41","3.4第3":"3Q41","习题3.4.3":"3Q41","习题3.4第3题":"3Q41","习题3.4第3":"3Q41","3.4习题3":"3Q41","3.4习题第3题":"3Q41","3.4.3(2)":"3Q42","3.4第3题(2)":"3Q42","3.4第3(2)":"3Q42","习题3.4.3(2)":"3Q42","习题3.4第3题(2)":"3Q42","习题3.4第3(2)":"3Q42","3.4习题3(2)":"3Q42","3.4习题第3题(2)":"3Q42","3.4.3.2":"3Q42","3.4第3题.2":"3Q42","3.4第3.2":"3Q42","习题3.4.3.2":"3Q42","习题3.4第3题.2":"3Q42","习题3.4第3.2":"3Q42","3.4习题3.2":"3Q42","3.4习题第3题.2":"3Q42","3.4.3(3)":"3Q43","3.4第3题(3)":"3Q43","3.4第3(3)":"3Q43","习题3.4.3(3)":"3Q43","习题3.4第3题(3)":"3Q43","习题3.4第3(3)":"3Q43","3.4习题3(3)":"3Q43","3.4习题第3题(3)":"3Q43","3.4.3.3":"3Q43","3.4第3题.3":"3Q43","3.4第3.3":"3Q43","习题3.4.3.3":"3Q43","习题3.4第3题.3":"3Q43","习题3.4第3.3":"3Q43","3.4习题3.3":"3Q43","3.4习题第3题.3":"3Q43","3.4.4":"3Q44","3.4第4题":"3Q44","3.4第4":"3Q44","习题3.4.4":"3Q44","习题3.4第4题":"3Q44","习题3.4第4":"3Q44","3.4习题4":"3Q44","3.4习题第4题":"3Q44","3.4.5":"3Q45","3.4第5题":"3Q45","3.4第5":"3Q45","习题3.4.5":"3Q45","习题3.4第5题":"3Q45","习题3.4第5":"3Q45","3.4习题5":"3Q45","3.4习题第5题":"3Q45","3.5":"3K34","矩阵的秩":"3K34","第三章第5节":"3K34","第三章第五节":"3K34","第3章第5节":"3K34","第3章第五节":"3K34","n维向量空间第5节":"3K34","n维向量空间第五节":"3K34","向量空间第5节":"3K34","向量空间第五节":"3K34","3.5例1":"3E39","例3.5.1":"3E39","3.5例题1":"3E39","例题3.5.1":"3E39","3.5典型例1":"3E39","典型例3.5.1":"3E39","3.5例2":"3E40","例3.5.2":"3E40","3.5例题2":"3E40","例题3.5.2":"3E40","3.5典型例2":"3E40","典型例3.5.2":"3E40","3.5例3":"3E41","例3.5.3":"3E41","3.5例题3":"3E41","例题3.5.3":"3E41","3.5典型例3":"3E41","典型例3.5.3":"3E41","3.5例4":"3E42","例3.5.4":"3E42","3.5例题4":"3E42","例题3.5.4":"3E42","3.5典型例4":"3E42","典型例3.5.4":"3E42","3.5例5":"3E43","例3.5.5":"3E43","3.5例题5":"3E43","例题3.5.5":"3E43","3.5典型例5":"3E43","典型例3.5.5":"3E43","3.5例6":"3E44","例3.5.6":"3E44","3.5例题6":"3E44","例题3.5.6":"3E44","3.5典型例6":"3E44","典型例3.5.6":"3E44","3.5例7":"3E45","例3.5.7":"3E45","3.5例题7":"3E45","例题3.5.7":"3E45","3.5典型例7":"3E45","典型例3.5.7":"3E45","3.5例8":"3E46","例3.5.8":"3E46","3.5例题8":"3E46","例题3.5.8":"3E46","3.5典型例8":"3E46","典型例3.5.8":"3E46","3.5例9":"3E47","例3.5.9":"3E47","3.5例题9":"3E47","例题3.5.9":"3E47","3.5典型例9":"3E47","典型例3.5.9":"3E47","3.5例10":"3E48","例3.5.10":"3E48","3.5例题10":"3E48","例题3.5.10":"3E48","3.5典型例10":"3E48","典型例3.5.10":"3E48","3.5.1(1)":"3Q46","3.5第1题(1)":"3Q46","3.5第1(1)":"3Q46","习题3.5.1(1)":"3Q46","习题3.5第1题(1)":"3Q46","习题3.5第1(1)":"3Q46","3.5习题1(1)":"3Q46","3.5习题第1题(1)":"3Q46","习题3.5":"3Q46","3.5.1.1":"3Q46","3.5第1题.1":"3Q46","3.5第1.1":"3Q46","习题3.5.1.1":"3Q46","习题3.5第1题.1":"3Q46","习题3.5第1.1":"3Q46","3.5习题1.1":"3Q46","3.5习题第1题.1":"3Q46","3.5.1":"3Q46","3.5第1题":"3Q46","3.5第1":"3Q46","习题3.5.1":"3Q46","习题3.5第1题":"3Q46","习题3.5第1":"3Q46","3.5习题1":"3Q46","3.5习题第1题":"3Q46","3.5.1(2)":"3Q47","3.5第1题(2)":"3Q47","3.5第1(2)":"3Q47","习题3.5.1(2)":"3Q47","习题3.5第1题(2)":"3Q47","习题3.5第1(2)":"3Q47","3.5习题1(2)":"3Q47","3.5习题第1题(2)":"3Q47","3.5.1.2":"3Q47","3.5第1题.2":"3Q47","3.5第1.2":"3Q47","习题3.5.1.2":"3Q47","习题3.5第1题.2":"3Q47","习题3.5第1.2":"3Q47","3.5习题1.2":"3Q47","3.5习题第1题.2":"3Q47","3.5.2(1)":"3Q48","3.5第2题(1)":"3Q48","3.5第2(1)":"3Q48","习题3.5.2(1)":"3Q48","习题3.5第2题(1)":"3Q48","习题3.5第2(1)":"3Q48","3.5习题2(1)":"3Q48","3.5习题第2题(1)":"3Q48","3.5.2.1":"3Q48","3.5第2题.1":"3Q48","3.5第2.1":"3Q48","习题3.5.2.1":"3Q48","习题3.5第2题.1":"3Q48","习题3.5第2.1":"3Q48","3.5习题2.1":"3Q48","3.5习题第2题.1":"3Q48","3.5.2":"3Q48","3.5第2题":"3Q48","3.5第2":"3Q48","习题3.5.2":"3Q48","习题3.5第2题":"3Q48","习题3.5第2":"3Q48","3.5习题2":"3Q48","3.5习题第2题":"3Q48","3.5.2(2)":"3Q49","3.5第2题(2)":"3Q49","3.5第2(2)":"3Q49","习题3.5.2(2)":"3Q49","习题3.5第2题(2)":"3Q49","习题3.5第2(2)":"3Q49","3.5习题2(2)":"3Q49","3.5习题第2题(2)":"3Q49","3.5.2.2":"3Q49","3.5第2题.2":"3Q49","3.5第2.2":"3Q49","习题3.5.2.2":"3Q49","习题3.5第2题.2":"3Q49","习题3.5第2.2":"3Q49","3.5习题2.2":"3Q49","3.5习题第2题.2":"3Q49","3.5.2(3)":"3Q50","3.5第2题(3)":"3Q50","3.5第2(3)":"3Q50","习题3.5.2(3)":"3Q50","习题3.5第2题(3)":"3Q50","习题3.5第2(3)":"3Q50","3.5习题2(3)":"3Q50","3.5习题第2题(3)":"3Q50","3.5.2.3":"3Q50","3.5第2题.3":"3Q50","3.5第2.3":"3Q50","习题3.5.2.3":"3Q50","习题3.5第2题.3":"3Q50","习题3.5第2.3":"3Q50","3.5习题2.3":"3Q50","3.5习题第2题.3":"3Q50","3.5.3":"3Q51","3.5第3题":"3Q51","3.5第3":"3Q51","习题3.5.3":"3Q51","习题3.5第3题":"3Q51","习题3.5第3":"3Q51","3.5习题3":"3Q51","3.5习题第3题":"3Q51","3.5.4":"3Q52","3.5第4题":"3Q52","3.5第4":"3Q52","习题3.5.4":"3Q52","习题3.5第4题":"3Q52","习题3.5第4":"3Q52","3.5习题4":"3Q52","3.5习题第4题":"3Q52","3.5.5":"3Q53","3.5第5题":"3Q53","3.5第5":"3Q53","习题3.5.5":"3Q53","习题3.5第5题":"3Q53","习题3.5第5":"3Q53","3.5习题5":"3Q53","3.5习题第5题":"3Q53","3.5.6":"3Q54","3.5第6题":"3Q54","3.5第6":"3Q54","习题3.5.6":"3Q54","习题3.5第6题":"3Q54","习题3.5第6":"3Q54","3.5习题6":"3Q54","3.5习题第6题":"3Q54","3.5.7":"3Q55","3.5第7题":"3Q55","3.5第7":"3Q55","习题3.5.7":"3Q55","习题3.5第7题":"3Q55","习题3.5第7":"3Q55","3.5习题7":"3Q55","3.5习题第7题":"3Q55","3.5.8":"3Q56","3.5第8题":"3Q56","3.5第8":"3Q56","习题3.5.8":"3Q56","习题3.5第8题":"3Q56","习题3.5第8":"3Q56","3.5习题8":"3Q56","3.5习题第8题":"3Q56","3.5.9":"3Q57","3.5第9题":"3Q57","3.5第9":"3Q57","习题3.5.9":"3Q57","习题3.5第9题":"3Q57","习题3.5第9":"3Q57","3.5习题9":"3Q57","3.5习题第9题":"3Q57","3.5.10":"3Q58","3.5第10题":"3Q58","3.5第10":"3Q58","习题3.5.10":"3Q58","习题3.5第10题":"3Q58","习题3.5第10":"3Q58","3.5习题10":"3Q58","3.5习题第10题":"3Q58","3.5.11":"3Q59","3.5第11题":"3Q59","3.5第11":"3Q59","习题3.5.11":"3Q59","习题3.5第11题":"3Q59","习题3.5第11":"3Q59","3.5习题11":"3Q59","3.5习题第11题":"3Q59","3.5.12":"3Q60","3.5第12题":"3Q60","3.5第12":"3Q60","习题3.5.12":"3Q60","习题3.5第12题":"3Q60","习题3.5第12":"3Q60","3.5习题12":"3Q60","3.5习题第12题":"3Q60","3.5.13":"3Q61","3.5第13题":"3Q61","3.5第13":"3Q61","习题3.5.13":"3Q61","习题3.5第13题":"3Q61","习题3.5第13":"3Q61","3.5习题13":"3Q61","3.5习题第13题":"3Q61","3.5.14":"3Q62","3.5第14题":"3Q62","3.5第14":"3Q62","习题3.5.14":"3Q62","习题3.5第14题":"3Q62","习题3.5第14":"3Q62","3.5习题14":"3Q62","3.5习题第14题":"3Q62","3.5.15":"3Q63","3.5第15题":"3Q63","3.5第15":"3Q63","习题3.5.15":"3Q63","习题3.5第15题":"3Q63","习题3.5第15":"3Q63","3.5习题15":"3Q63","3.5习题第15题":"3Q63","3.5.16":"3Q64","3.5第16题":"3Q64","3.5第16":"3Q64","习题3.5.16":"3Q64","习题3.5第16题":"3Q64","习题3.5第16":"3Q64","3.5习题16":"3Q64","3.5习题第16题":"3Q64","3.6":"3K42","线性方程组有解的充分必要条件":"3K42","第三章第6节":"3K42","第三章第六节":"3K42","第3章第6节":"3K42","第3章第六节":"3K42","n维向量空间第6节":"3K42","n维向量空间第六节":"3K42","向量空间第6节":"3K42","向量空间第六节":"3K42","3.6例1":"3E49","例3.6.1":"3E49","3.6例题1":"3E49","例题3.6.1":"3E49","3.6典型例1":"3E49","典型例3.6.1":"3E49","3.6例2":"3E50","例3.6.2":"3E50","3.6例题2":"3E50","例题3.6.2":"3E50","3.6典型例2":"3E50","典型例3.6.2":"3E50","3.6例3":"3E51","例3.6.3":"3E51","3.6例题3":"3E51","例题3.6.3":"3E51","3.6典型例3":"3E51","典型例3.6.3":"3E51","3.6例4":"3E52","例3.6.4":"3E52","3.6例题4":"3E52","例题3.6.4":"3E52","3.6典型例4":"3E52","典型例3.6.4":"3E52","3.6例5":"3E53","例3.6.5":"3E53","3.6例题5":"3E53","例题3.6.5":"3E53","3.6典型例5":"3E53","典型例3.6.5":"3E53","3.6.1":"3Q65","3.6第1题":"3Q65","3.6第1":"3Q65","习题3.6.1":"3Q65","习题3.6第1题":"3Q65","习题3.6第1":"3Q65","3.6习题1":"3Q65","3.6习题第1题":"3Q65","习题3.6":"3Q65","3.6.2":"3Q66","3.6第2题":"3Q66","3.6第2":"3Q66","习题3.6.2":"3Q66","习题3.6第2题":"3Q66","习题3.6第2":"3Q66","3.6习题2":"3Q66","3.6习题第2题":"3Q66","3.6.3":"3Q67","3.6第3题":"3Q67","3.6第3":"3Q67","习题3.6.3":"3Q67","习题3.6第3题":"3Q67","习题3.6第3":"3Q67","3.6习题3":"3Q67","3.6习题第3题":"3Q67","3.6.4":"3Q68","3.6第4题":"3Q68","3.6第4":"3Q68","习题3.6.4":"3Q68","习题3.6第4题":"3Q68","习题3.6第4":"3Q68","3.6习题4":"3Q68","3.6习题第4题":"3Q68","3.6.5":"3Q69","3.6第5题":"3Q69","3.6第5":"3Q69","习题3.6.5":"3Q69","习题3.6第5题":"3Q69","习题3.6第5":"3Q69","3.6习题5":"3Q69","3.6习题第5题":"3Q69","3.7":"3K46","齐次线性方程组的解集的结构":"3K46","第三章第7节":"3K46","第三章第七节":"3K46","第3章第7节":"3K46","第3章第七节":"3K46","n维向量空间第7节":"3K46","n维向量空间第七节":"3K46","向量空间第7节":"3K46","向量空间第七节":"3K46","3.7例1":"3E54","例3.7.1":"3E54","3.7例题1":"3E54","例题3.7.1":"3E54","3.7典型例1":"3E54","典型例3.7.1":"3E54","3.7例2":"3E55","例3.7.2":"3E55","3.7例题2":"3E55","例题3.7.2":"3E55","3.7典型例2":"3E55","典型例3.7.2":"3E55","3.7例3":"3E56","例3.7.3":"3E56","3.7例题3":"3E56","例题3.7.3":"3E56","3.7典型例3":"3E56","典型例3.7.3":"3E56","3.7例4(1)":"3E57","例3.7.4(1)":"3E57","3.7例题4(1)":"3E57","例题3.7.4(1)":"3E57","3.7典型例4(1)":"3E57","典型例3.7.4(1)":"3E57","3.7例4.1":"3E57","例3.7.4.1":"3E57","3.7例题4.1":"3E57","例题3.7.4.1":"3E57","3.7典型例4.1":"3E57","典型例3.7.4.1":"3E57","3.7例4":"3E57","例3.7.4":"3E57","3.7例题4":"3E57","例题3.7.4":"3E57","3.7典型例4":"3E57","典型例3.7.4":"3E57","3.7例4(2)":"3E58","例3.7.4(2)":"3E58","3.7例题4(2)":"3E58","例题3.7.4(2)":"3E58","3.7典型例4(2)":"3E58","典型例3.7.4(2)":"3E58","3.7例4.2":"3E58","例3.7.4.2":"3E58","3.7例题4.2":"3E58","例题3.7.4.2":"3E58","3.7典型例4.2":"3E58","典型例3.7.4.2":"3E58","3.7例5":"3E59","例3.7.5":"3E59","3.7例题5":"3E59","例题3.7.5":"3E59","3.7典型例5":"3E59","典型例3.7.5":"3E59","3.7例6":"3E60","例3.7.6":"3E60","3.7例题6":"3E60","例题3.7.6":"3E60","3.7典型例6":"3E60","典型例3.7.6":"3E60","3.7.1(1)":"3Q70","3.7第1题(1)":"3Q70","3.7第1(1)":"3Q70","习题3.7.1(1)":"3Q70","习题3.7第1题(1)":"3Q70","习题3.7第1(1)":"3Q70","3.7习题1(1)":"3Q70","3.7习题第1题(1)":"3Q70","习题3.7":"3Q70","3.7.1.1":"3Q70","3.7第1题.1":"3Q70","3.7第1.1":"3Q70","习题3.7.1.1":"3Q70","习题3.7第1题.1":"3Q70","习题3.7第1.1":"3Q70","3.7习题1.1":"3Q70","3.7习题第1题.1":"3Q70","3.7.1":"3Q70","3.7第1题":"3Q70","3.7第1":"3Q70","习题3.7.1":"3Q70","习题3.7第1题":"3Q70","习题3.7第1":"3Q70","3.7习题1":"3Q70","3.7习题第1题":"3Q70","3.7.1(2)":"3Q71","3.7第1题(2)":"3Q71","3.7第1(2)":"3Q71","习题3.7.1(2)":"3Q71","习题3.7第1题(2)":"3Q71","习题3.7第1(2)":"3Q71","3.7习题1(2)":"3Q71","3.7习题第1题(2)":"3Q71","3.7.1.2":"3Q71","3.7第1题.2":"3Q71","3.7第1.2":"3Q71","习题3.7.1.2":"3Q71","习题3.7第1题.2":"3Q71","习题3.7第1.2":"3Q71","3.7习题1.2":"3Q71","3.7习题第1题.2":"3Q71","3.7.1(3)":"3Q72","3.7第1题(3)":"3Q72","3.7第1(3)":"3Q72","习题3.7.1(3)":"3Q72","习题3.7第1题(3)":"3Q72","习题3.7第1(3)":"3Q72","3.7习题1(3)":"3Q72","3.7习题第1题(3)":"3Q72","3.7.1.3":"3Q72","3.7第1题.3":"3Q72","3.7第1.3":"3Q72","习题3.7.1.3":"3Q72","习题3.7第1题.3":"3Q72","习题3.7第1.3":"3Q72","3.7习题1.3":"3Q72","3.7习题第1题.3":"3Q72","3.7.1(4)":"3Q73","3.7第1题(4)":"3Q73","3.7第1(4)":"3Q73","习题3.7.1(4)":"3Q73","习题3.7第1题(4)":"3Q73","习题3.7第1(4)":"3Q73","3.7习题1(4)":"3Q73","3.7习题第1题(4)":"3Q73","3.7.1.4":"3Q73","3.7第1题.4":"3Q73","3.7第1.4":"3Q73","习题3.7.1.4":"3Q73","习题3.7第1题.4":"3Q73","习题3.7第1.4":"3Q73","3.7习题1.4":"3Q73","3.7习题第1题.4":"3Q73","3.7.2":"3Q74","3.7第2题":"3Q74","3.7第2":"3Q74","习题3.7.2":"3Q74","习题3.7第2题":"3Q74","习题3.7第2":"3Q74","3.7习题2":"3Q74","3.7习题第2题":"3Q74","3.7.3":"3Q75","3.7第3题":"3Q75","3.7第3":"3Q75","习题3.7.3":"3Q75","习题3.7第3题":"3Q75","习题3.7第3":"3Q75","3.7习题3":"3Q75","3.7习题第3题":"3Q75","3.7.4":"3Q76","3.7第4题":"3Q76","3.7第4":"3Q76","习题3.7.4":"3Q76","习题3.7第4题":"3Q76","习题3.7第4":"3Q76","3.7习题4":"3Q76","3.7习题第4题":"3Q76","3.7.5":"3Q77","3.7第5题":"3Q77","3.7第5":"3Q77","习题3.7.5":"3Q77","习题3.7第5题":"3Q77","习题3.7第5":"3Q77","3.7习题5":"3Q77","3.7习题第5题":"3Q77","3.7.6(1)":"3Q78","3.7第6题(1)":"3Q78","3.7第6(1)":"3Q78","习题3.7.6(1)":"3Q78","习题3.7第6题(1)":"3Q78","习题3.7第6(1)":"3Q78","3.7习题6(1)":"3Q78","3.7习题第6题(1)":"3Q78","3.7.6.1":"3Q78","3.7第6题.1":"3Q78","3.7第6.1":"3Q78","习题3.7.6.1":"3Q78","习题3.7第6题.1":"3Q78","习题3.7第6.1":"3Q78","3.7习题6.1":"3Q78","3.7习题第6题.1":"3Q78","3.7.6":"3Q78","3.7第6题":"3Q78","3.7第6":"3Q78","习题3.7.6":"3Q78","习题3.7第6题":"3Q78","习题3.7第6":"3Q78","3.7习题6":"3Q78","3.7习题第6题":"3Q78","3.7.6(2)":"3Q79","3.7第6题(2)":"3Q79","3.7第6(2)":"3Q79","习题3.7.6(2)":"3Q79","习题3.7第6题(2)":"3Q79","习题3.7第6(2)":"3Q79","3.7习题6(2)":"3Q79","3.7习题第6题(2)":"3Q79","3.7.6.2":"3Q79","3.7第6题.2":"3Q79","3.7第6.2":"3Q79","习题3.7.6.2":"3Q79","习题3.7第6题.2":"3Q79","习题3.7第6.2":"3Q79","3.7习题6.2":"3Q79","3.7习题第6题.2":"3Q79","3.7.6(3)":"3Q80","3.7第6题(3)":"3Q80","3.7第6(3)":"3Q80","习题3.7.6(3)":"3Q80","习题3.7第6题(3)":"3Q80","习题3.7第6(3)":"3Q80","3.7习题6(3)":"3Q80","3.7习题第6题(3)":"3Q80","3.7.6.3":"3Q80","3.7第6题.3":"3Q80","3.7第6.3":"3Q80","习题3.7.6.3":"3Q80","习题3.7第6题.3":"3Q80","习题3.7第6.3":"3Q80","3.7习题6.3":"3Q80","3.7习题第6题.3":"3Q80","3.7.7":"3Q81","3.7第7题":"3Q81","3.7第7":"3Q81","习题3.7.7":"3Q81","习题3.7第7题":"3Q81","习题3.7第7":"3Q81","3.7习题7":"3Q81","3.7习题第7题":"3Q81","3.7.8":"3Q82","3.7第8题":"3Q82","3.7第8":"3Q82","习题3.7.8":"3Q82","习题3.7第8题":"3Q82","习题3.7第8":"3Q82","3.7习题8":"3Q82","3.7习题第8题":"3Q82","3.8":"3K50","非齐次线性方程组的解集的结构":"3K50","第三章第8节":"3K50","第三章第八节":"3K50","第3章第8节":"3K50","第3章第八节":"3K50","n维向量空间第8节":"3K50","n维向量空间第八节":"3K50","向量空间第8节":"3K50","向量空间第八节":"3K50","3.8例1":"3E61","例3.8.1":"3E61","3.8例题1":"3E61","例题3.8.1":"3E61","3.8典型例1":"3E61","典型例3.8.1":"3E61","3.8例2":"3E62","例3.8.2":"3E62","3.8例题2":"3E62","例题3.8.2":"3E62","3.8典型例2":"3E62","典型例3.8.2":"3E62","3.8例3":"3E63","例3.8.3":"3E63","3.8例题3":"3E63","例题3.8.3":"3E63","3.8典型例3":"3E63","典型例3.8.3":"3E63","3.8例4":"3E64","例3.8.4":"3E64","3.8例题4":"3E64","例题3.8.4":"3E64","3.8典型例4":"3E64","典型例3.8.4":"3E64","3.8.1(1)":"3Q83","3.8第1题(1)":"3Q83","3.8第1(1)":"3Q83","习题3.8.1(1)":"3Q83","习题3.8第1题(1)":"3Q83","习题3.8第1(1)":"3Q83","3.8习题1(1)":"3Q83","3.8习题第1题(1)":"3Q83","习题3.8":"3Q83","3.8.1.1":"3Q83","3.8第1题.1":"3Q83","3.8第1.1":"3Q83","习题3.8.1.1":"3Q83","习题3.8第1题.1":"3Q83","习题3.8第1.1":"3Q83","3.8习题1.1":"3Q83","3.8习题第1题.1":"3Q83","3.8.1":"3Q83","3.8第1题":"3Q83","3.8第1":"3Q83","习题3.8.1":"3Q83","习题3.8第1题":"3Q83","习题3.8第1":"3Q83","3.8习题1":"3Q83","3.8习题第1题":"3Q83","3.8.1(2)":"3Q84","3.8第1题(2)":"3Q84","3.8第1(2)":"3Q84","习题3.8.1(2)":"3Q84","习题3.8第1题(2)":"3Q84","习题3.8第1(2)":"3Q84","3.8习题1(2)":"3Q84","3.8习题第1题(2)":"3Q84","3.8.1.2":"3Q84","3.8第1题.2":"3Q84","3.8第1.2":"3Q84","习题3.8.1.2":"3Q84","习题3.8第1题.2":"3Q84","习题3.8第1.2":"3Q84","3.8习题1.2":"3Q84","3.8习题第1题.2":"3Q84","3.8.1(3)":"3Q85","3.8第1题(3)":"3Q85","3.8第1(3)":"3Q85","习题3.8.1(3)":"3Q85","习题3.8第1题(3)":"3Q85","习题3.8第1(3)":"3Q85","3.8习题1(3)":"3Q85","3.8习题第1题(3)":"3Q85","3.8.1.3":"3Q85","3.8第1题.3":"3Q85","3.8第1.3":"3Q85","习题3.8.1.3":"3Q85","习题3.8第1题.3":"3Q85","习题3.8第1.3":"3Q85","3.8习题1.3":"3Q85","3.8习题第1题.3":"3Q85","3.8.2":"3Q86","3.8第2题":"3Q86","3.8第2":"3Q86","习题3.8.2":"3Q86","习题3.8第2题":"3Q86","习题3.8第2":"3Q86","3.8习题2":"3Q86","3.8习题第2题":"3Q86","3.8.3":"3Q87","3.8第3题":"3Q87","3.8第3":"3Q87","习题3.8.3":"3Q87","习题3.8第3题":"3Q87","习题3.8第3":"3Q87","3.8习题3":"3Q87","3.8习题第3题":"3Q87","3.8.4":"3Q88","3.8第4题":"3Q88","3.8第4":"3Q88","习题3.8.4":"3Q88","习题3.8第4题":"3Q88","习题3.8第4":"3Q88","3.8习题4":"3Q88","3.8习题第4题":"3Q88","3.8.5":"3Q89","3.8第5题":"3Q89","3.8第5":"3Q89","习题3.8.5":"3Q89","习题3.8第5题":"3Q89","习题3.8第5":"3Q89","3.8习题5":"3Q89","3.8习题第5题":"3Q89","3.8.6":"3Q90","3.8第6题":"3Q90","3.8第6":"3Q90","习题3.8.6":"3Q90","习题3.8第6题":"3Q90","习题3.8第6":"3Q90","3.8习题6":"3Q90","3.8习题第6题":"3Q90","3.8.7(1)":"3Q91","3.8第7题(1)":"3Q91","3.8第7(1)":"3Q91","习题3.8.7(1)":"3Q91","习题3.8第7题(1)":"3Q91","习题3.8第7(1)":"3Q91","3.8习题7(1)":"3Q91","3.8习题第7题(1)":"3Q91","3.8.7.1":"3Q91","3.8第7题.1":"3Q91","3.8第7.1":"3Q91","习题3.8.7.1":"3Q91","习题3.8第7题.1":"3Q91","习题3.8第7.1":"3Q91","3.8习题7.1":"3Q91","3.8习题第7题.1":"3Q91","3.8.7":"3Q91","3.8第7题":"3Q91","3.8第7":"3Q91","习题3.8.7":"3Q91","习题3.8第7题":"3Q91","习题3.8第7":"3Q91","3.8习题7":"3Q91","3.8习题第7题":"3Q91","3.8.7(2)":"3Q92","3.8第7题(2)":"3Q92","3.8第7(2)":"3Q92","习题3.8.7(2)":"3Q92","习题3.8第7题(2)":"3Q92","习题3.8第7(2)":"3Q92","3.8习题7(2)":"3Q92","3.8习题第7题(2)":"3Q92","3.8.7.2":"3Q92","3.8第7题.2":"3Q92","3.8第7.2":"3Q92","习题3.8.7.2":"3Q92","习题3.8第7题.2":"3Q92","习题3.8第7.2":"3Q92","3.8习题7.2":"3Q92","3.8习题第7题.2":"3Q92","3.8.8":"3Q93","3.8第8题":"3Q93","3.8第8":"3Q93","习题3.8.8":"3Q93","习题3.8第8题":"3Q93","习题3.8第8":"3Q93","3.8习题8":"3Q93","3.8习题第8题":"3Q93","3.8.9":"3Q94","3.8第9题":"3Q94","3.8第9":"3Q94","习题3.8.9":"3Q94","习题3.8第9题":"3Q94","习题3.8第9":"3Q94","3.8习题9":"3Q94","3.8习题第9题":"3Q94","补充题三":"3Q95","补充题三1":"3Q95","补充题三第1题":"3Q95","补充题三.1":"3Q95","第三章补充题":"3Q95","第三章补充题1":"3Q95","第三章补充题第1题":"3Q95","第三章补充题.1":"3Q95","第3章补充题":"3Q95","第3章补充题1":"3Q95","第3章补充题第1题":"3Q95","第3章补充题.1":"3Q95","向量空间补充题":"3Q95","向量空间补充题1":"3Q95","向量空间补充题第1题":"3Q95","向量空间补充题.1":"3Q95","第三章补充题三":"3Q95","第三章补充题三1":"3Q95","第三章补充题三第1题":"3Q95","第三章补充题三.1":"3Q95","补充题三2":"3Q96","补充题三第2题":"3Q96","补充题三.2":"3Q96","第三章补充题2":"3Q96","第三章补充题第2题":"3Q96","第三章补充题.2":"3Q96","第3章补充题2":"3Q96","第3章补充题第2题":"3Q96","第3章补充题.2":"3Q96","向量空间补充题2":"3Q96","向量空间补充题第2题":"3Q96","向量空间补充题.2":"3Q96","第三章补充题三2":"3Q96","第三章补充题三第2题":"3Q96","第三章补充题三.2":"3Q96","补充题三3":"3Q97","补充题三第3题":"3Q97","补充题三.3":"3Q97","第三章补充题3":"3Q97","第三章补充题第3题":"3Q97","第三章补充题.3":"3Q97","第3章补充题3":"3Q97","第3章补充题第3题":"3Q97","第3章补充题.3":"3Q97","向量空间补充题3":"3Q97","向量空间补充题第3题":"3Q97","向量空间补充题.3":"3Q97","第三章补充题三3":"3Q97","第三章补充题三第3题":"3Q97","第三章补充题三.3":"3Q97","补充题三4":"3Q98","补充题三第4题":"3Q98","补充题三.4":"3Q98","第三章补充题4":"3Q98","第三章补充题第4题":"3Q98","第三章补充题.4":"3Q98","第3章补充题4":"3Q98","第3章补充题第4题":"3Q98","第3章补充题.4":"3Q98","向量空间补充题4":"3Q98","向量空间补充题第4题":"3Q98","向量空间补充题.4":"3Q98","第三章补充题三4":"3Q98","第三章补充题三第4题":"3Q98","第三章补充题三.4":"3Q98","补充题三5":"3Q99","补充题三第5题":"3Q99","补充题三.5":"3Q99","第三章补充题5":"3Q99","第三章补充题第5题":"3Q99","第三章补充题.5":"3Q99","第3章补充题5":"3Q99","第3章补充题第5题":"3Q99","第3章补充题.5":"3Q99","向量空间补充题5":"3Q99","向量空间补充题第5题":"3Q99","向量空间补充题.5":"3Q99","第三章补充题三5":"3Q99","第三章补充题三第5题":"3Q99","第三章补充题三.5":"3Q99","补充题三6":"3Q100","补充题三第6题":"3Q100","补充题三.6":"3Q100","第三章补充题6":"3Q100","第三章补充题第6题":"3Q100","第三章补充题.6":"3Q100","第3章补充题6":"3Q100","第3章补充题第6题":"3Q100","第3章补充题.6":"3Q100","向量空间补充题6":"3Q100","向量空间补充题第6题":"3Q100","向量空间补充题.6":"3Q100","第三章补充题三6":"3Q100","第三章补充题三第6题":"3Q100","第三章补充题三.6":"3Q100","补充题三7":"3Q101","补充题三第7题":"3Q101","补充题三.7":"3Q101","第三章补充题7":"3Q101","第三章补充题第7题":"3Q101","第三章补充题.7":"3Q101","第3章补充题7":"3Q101","第3章补充题第7题":"3Q101","第3章补充题.7":"3Q101","向量空间补充题7":"3Q101","向量空间补充题第7题":"3Q101","向量空间补充题.7":"3Q101","第三章补充题三7":"3Q101","第三章补充题三第7题":"3Q101","第三章补充题三.7":"3Q101","补充题三8":"3Q102","补充题三第8题":"3Q102","补充题三.8":"3Q102","第三章补充题8":"3Q102","第三章补充题第8题":"3Q102","第三章补充题.8":"3Q102","第3章补充题8":"3Q102","第3章补充题第8题":"3Q102","第3章补充题.8":"3Q102","向量空间补充题8":"3Q102","向量空间补充题第8题":"3Q102","向量空间补充题.8":"3Q102","第三章补充题三8":"3Q102","第三章补充题三第8题":"3Q102","第三章补充题三.8":"3Q102","补充题三9":"3Q103","补充题三第9题":"3Q103","补充题三.9":"3Q103","第三章补充题9":"3Q103","第三章补充题第9题":"3Q103","第三章补充题.9":"3Q103","第3章补充题9":"3Q103","第3章补充题第9题":"3Q103","第3章补充题.9":"3Q103","向量空间补充题9":"3Q103","向量空间补充题第9题":"3Q103","向量空间补充题.9":"3Q103","第三章补充题三9":"3Q103","第三章补充题三第9题":"3Q103","第三章补充题三.9":"3Q103","补充题三10":"3Q104","补充题三第10题":"3Q104","补充题三.10":"3Q104","第三章补充题10":"3Q104","第三章补充题第10题":"3Q104","第三章补充题.10":"3Q104","第3章补充题10":"3Q104","第3章补充题第10题":"3Q104","第3章补充题.10":"3Q104","向量空间补充题10":"3Q104","向量空间补充题第10题":"3Q104","向量空间补充题.10":"3Q104","第三章补充题三10":"3Q104","第三章补充题三第10题":"3Q104","第三章补充题三.10":"3Q104","补充题三11":"3Q105","补充题三第11题":"3Q105","补充题三.11":"3Q105","第三章补充题11":"3Q105","第三章补充题第11题":"3Q105","第三章补充题.11":"3Q105","第3章补充题11":"3Q105","第3章补充题第11题":"3Q105","第3章补充题.11":"3Q105","向量空间补充题11":"3Q105","向量空间补充题第11题":"3Q105","向量空间补充题.11":"3Q105","第三章补充题三11":"3Q105","第三章补充题三第11题":"3Q105","第三章补充题三.11":"3Q105","第三章":"3K1","第3章":"3K1","向量空间":"3K1","n维向量空间":"3K1","第三章n维向量空间":"3K1","子空间":"3K9","线性相关":"3K11","线性无关":"3K11","线性相关性":"3K11","极大无关组":"3K20","极大线性无关组":"3K20","向量组的秩":"3K24","基":"3K27","维数":"3K29","基和维数":"3K27","基与维数":"3K27","矩阵秩":"3K34","行秩":"3K34","列秩":"3K34","方程组有解":"3K42","线性方程组有解的条件":"3K42","方程组有解的条件":"3K42","齐次方程组的解集":"3K46","齐次线性方程组的解集":"3K46","齐次解空间":"3K46","基础解系":"3K47","基础解组":"3K46","非齐次方程组的解集":"3K50","非齐次线性方程组的解集":"3K50","非齐次解集":"3K50","特解":"3K51","严格对角占优":"3Q95","三点共线":"3Q96","几何应用":"3Q96","方程组的几何应用":"3Q96","因子暴露":"3K55","五点定二次曲线":"3Q103","椭圆":"3Q104","四点定球":"3Q105","四点共面":"3Q98","基的扩充":"3K28","坐标":"3K30","行秩与列秩":"3K38","非零子式":"3K40","线性表出":"3K6","向量空间异文":"3Q50"}:{"3.1":"3K1","n维向量空间与子空间":"3K1","第三章第1节":"3K1","第三章第一节":"3K1","第3章第1节":"3K1","第3章第一节":"3K1","n维向量空间第1节":"3K1","n维向量空间第一节":"3K1","向量空间第1节":"3K1","向量空间第一节":"3K1","3.1例1":"3E1","例3.1.1":"3E1","3.1例题1":"3E1","例题3.1.1":"3E1","3.1典型例1":"3E1","典型例3.1.1":"3E1","3.1例2":"3E2","例3.1.2":"3E2","3.1例题2":"3E2","例题3.1.2":"3E2","3.1典型例2":"3E2","典型例3.1.2":"3E2","3.1例3":"3E3","例3.1.3":"3E3","3.1例题3":"3E3","例题3.1.3":"3E3","3.1典型例3":"3E3","典型例3.1.3":"3E3","3.1例4":"3E4","例3.1.4":"3E4","3.1例题4":"3E4","例题3.1.4":"3E4","3.1典型例4":"3E4","典型例3.1.4":"3E4","3.1例5":"3E5","例3.1.5":"3E5","3.1例题5":"3E5","例题3.1.5":"3E5","3.1典型例5":"3E5","典型例3.1.5":"3E5","3.1例6(1)":"3E6","例3.1.6(1)":"3E6","3.1例题6(1)":"3E6","例题3.1.6(1)":"3E6","3.1典型例6(1)":"3E6","典型例3.1.6(1)":"3E6","3.1例6.1":"3E6","例3.1.6.1":"3E6","3.1例题6.1":"3E6","例题3.1.6.1":"3E6","3.1典型例6.1":"3E6","典型例3.1.6.1":"3E6","3.1例6":"3E6","例3.1.6":"3E6","3.1例题6":"3E6","例题3.1.6":"3E6","3.1典型例6":"3E6","典型例3.1.6":"3E6","3.1例6(2)":"3E7","例3.1.6(2)":"3E7","3.1例题6(2)":"3E7","例题3.1.6(2)":"3E7","3.1典型例6(2)":"3E7","典型例3.1.6(2)":"3E7","3.1例6.2":"3E7","例3.1.6.2":"3E7","3.1例题6.2":"3E7","例题3.1.6.2":"3E7","3.1典型例6.2":"3E7","典型例3.1.6.2":"3E7","3.1例7":"3E8","例3.1.7":"3E8","3.1例题7":"3E8","例题3.1.7":"3E8","3.1典型例7":"3E8","典型例3.1.7":"3E8","3.1.1(1)":"3Q1","3.1第1题(1)":"3Q1","3.1第1(1)":"3Q1","习题3.1.1(1)":"3Q1","习题3.1第1题(1)":"3Q1","习题3.1第1(1)":"3Q1","3.1习题1(1)":"3Q1","3.1习题第1题(1)":"3Q1","习题3.1":"3Q1","3.1.1.1":"3Q1","3.1第1题.1":"3Q1","3.1第1.1":"3Q1","习题3.1.1.1":"3Q1","习题3.1第1题.1":"3Q1","习题3.1第1.1":"3Q1","3.1习题1.1":"3Q1","3.1习题第1题.1":"3Q1","3.1.1":"3Q1","3.1第1题":"3Q1","3.1第1":"3Q1","习题3.1.1":"3Q1","习题3.1第1题":"3Q1","习题3.1第1":"3Q1","3.1习题1":"3Q1","3.1习题第1题":"3Q1","3.1.1(2)":"3Q2","3.1第1题(2)":"3Q2","3.1第1(2)":"3Q2","习题3.1.1(2)":"3Q2","习题3.1第1题(2)":"3Q2","习题3.1第1(2)":"3Q2","3.1习题1(2)":"3Q2","3.1习题第1题(2)":"3Q2","3.1.1.2":"3Q2","3.1第1题.2":"3Q2","3.1第1.2":"3Q2","习题3.1.1.2":"3Q2","习题3.1第1题.2":"3Q2","习题3.1第1.2":"3Q2","3.1习题1.2":"3Q2","3.1习题第1题.2":"3Q2","3.1.2":"3Q3","3.1第2题":"3Q3","3.1第2":"3Q3","习题3.1.2":"3Q3","习题3.1第2题":"3Q3","习题3.1第2":"3Q3","3.1习题2":"3Q3","3.1习题第2题":"3Q3","3.1.3(1)":"3Q4","3.1第3题(1)":"3Q4","3.1第3(1)":"3Q4","习题3.1.3(1)":"3Q4","习题3.1第3题(1)":"3Q4","习题3.1第3(1)":"3Q4","3.1习题3(1)":"3Q4","3.1习题第3题(1)":"3Q4","3.1.3.1":"3Q4","3.1第3题.1":"3Q4","3.1第3.1":"3Q4","习题3.1.3.1":"3Q4","习题3.1第3题.1":"3Q4","习题3.1第3.1":"3Q4","3.1习题3.1":"3Q4","3.1习题第3题.1":"3Q4","3.1.3":"3Q4","3.1第3题":"3Q4","3.1第3":"3Q4","习题3.1.3":"3Q4","习题3.1第3题":"3Q4","习题3.1第3":"3Q4","3.1习题3":"3Q4","3.1习题第3题":"3Q4","3.1.3(2)":"3Q5","3.1第3题(2)":"3Q5","3.1第3(2)":"3Q5","习题3.1.3(2)":"3Q5","习题3.1第3题(2)":"3Q5","习题3.1第3(2)":"3Q5","3.1习题3(2)":"3Q5","3.1习题第3题(2)":"3Q5","3.1.3.2":"3Q5","3.1第3题.2":"3Q5","3.1第3.2":"3Q5","习题3.1.3.2":"3Q5","习题3.1第3题.2":"3Q5","习题3.1第3.2":"3Q5","3.1习题3.2":"3Q5","3.1习题第3题.2":"3Q5","3.1.3(3)":"3Q6","3.1第3题(3)":"3Q6","3.1第3(3)":"3Q6","习题3.1.3(3)":"3Q6","习题3.1第3题(3)":"3Q6","习题3.1第3(3)":"3Q6","3.1习题3(3)":"3Q6","3.1习题第3题(3)":"3Q6","3.1.3.3":"3Q6","3.1第3题.3":"3Q6","3.1第3.3":"3Q6","习题3.1.3.3":"3Q6","习题3.1第3题.3":"3Q6","习题3.1第3.3":"3Q6","3.1习题3.3":"3Q6","3.1习题第3题.3":"3Q6","3.1.4":"3Q7","3.1第4题":"3Q7","3.1第4":"3Q7","习题3.1.4":"3Q7","习题3.1第4题":"3Q7","习题3.1第4":"3Q7","3.1习题4":"3Q7","3.1习题第4题":"3Q7","3.1.5":"3Q8","3.1第5题":"3Q8","3.1第5":"3Q8","习题3.1.5":"3Q8","习题3.1第5题":"3Q8","习题3.1第5":"3Q8","3.1习题5":"3Q8","3.1习题第5题":"3Q8","3.1.6":"3Q9","3.1第6题":"3Q9","3.1第6":"3Q9","习题3.1.6":"3Q9","习题3.1第6题":"3Q9","习题3.1第6":"3Q9","3.1习题6":"3Q9","3.1习题第6题":"3Q9","3.1.7":"3Q10","3.1第7题":"3Q10","3.1第7":"3Q10","习题3.1.7":"3Q10","习题3.1第7题":"3Q10","习题3.1第7":"3Q10","3.1习题7":"3Q10","3.1习题第7题":"3Q10","3.2":"3K11","线性相关与线性无关":"3K11","第三章第2节":"3K11","第三章第二节":"3K11","第3章第2节":"3K11","第3章第二节":"3K11","n维向量空间第2节":"3K11","n维向量空间第二节":"3K11","向量空间第2节":"3K11","向量空间第二节":"3K11","3.2例1":"3E9","例3.2.1":"3E9","3.2例题1":"3E9","例题3.2.1":"3E9","3.2典型例1":"3E9","典型例3.2.1":"3E9","3.2例2":"3E10","例3.2.2":"3E10","3.2例题2":"3E10","例题3.2.2":"3E10","3.2典型例2":"3E10","典型例3.2.2":"3E10","3.2例3(1)":"3E11","例3.2.3(1)":"3E11","3.2例题3(1)":"3E11","例题3.2.3(1)":"3E11","3.2典型例3(1)":"3E11","典型例3.2.3(1)":"3E11","3.2例3.1":"3E11","例3.2.3.1":"3E11","3.2例题3.1":"3E11","例题3.2.3.1":"3E11","3.2典型例3.1":"3E11","典型例3.2.3.1":"3E11","3.2例3":"3E11","例3.2.3":"3E11","3.2例题3":"3E11","例题3.2.3":"3E11","3.2典型例3":"3E11","典型例3.2.3":"3E11","3.2例3(2)":"3E12","例3.2.3(2)":"3E12","3.2例题3(2)":"3E12","例题3.2.3(2)":"3E12","3.2典型例3(2)":"3E12","典型例3.2.3(2)":"3E12","3.2例3.2":"3E12","例3.2.3.2":"3E12","3.2例题3.2":"3E12","例题3.2.3.2":"3E12","3.2典型例3.2":"3E12","典型例3.2.3.2":"3E12","3.2例4":"3E13","例3.2.4":"3E13","3.2例题4":"3E13","例题3.2.4":"3E13","3.2典型例4":"3E13","典型例3.2.4":"3E13","3.2例5":"3E14","例3.2.5":"3E14","3.2例题5":"3E14","例题3.2.5":"3E14","3.2典型例5":"3E14","典型例3.2.5":"3E14","3.2例6":"3E15","例3.2.6":"3E15","3.2例题6":"3E15","例题3.2.6":"3E15","3.2典型例6":"3E15","典型例3.2.6":"3E15","3.2例7":"3E16","例3.2.7":"3E16","3.2例题7":"3E16","例题3.2.7":"3E16","3.2典型例7":"3E16","典型例3.2.7":"3E16","3.2例8":"3E17","例3.2.8":"3E17","3.2例题8":"3E17","例题3.2.8":"3E17","3.2典型例8":"3E17","典型例3.2.8":"3E17","3.2例9":"3E18","例3.2.9":"3E18","3.2例题9":"3E18","例题3.2.9":"3E18","3.2典型例9":"3E18","典型例3.2.9":"3E18","3.2例10":"3E19","例3.2.10":"3E19","3.2例题10":"3E19","例题3.2.10":"3E19","3.2典型例10":"3E19","典型例3.2.10":"3E19","3.2例11":"3E20","例3.2.11":"3E20","3.2例题11":"3E20","例题3.2.11":"3E20","3.2典型例11":"3E20","典型例3.2.11":"3E20","3.2.1(1)":"3Q11","3.2第1题(1)":"3Q11","3.2第1(1)":"3Q11","习题3.2.1(1)":"3Q11","习题3.2第1题(1)":"3Q11","习题3.2第1(1)":"3Q11","3.2习题1(1)":"3Q11","3.2习题第1题(1)":"3Q11","习题3.2":"3Q11","3.2.1.1":"3Q11","3.2第1题.1":"3Q11","3.2第1.1":"3Q11","习题3.2.1.1":"3Q11","习题3.2第1题.1":"3Q11","习题3.2第1.1":"3Q11","3.2习题1.1":"3Q11","3.2习题第1题.1":"3Q11","3.2.1":"3Q11","3.2第1题":"3Q11","3.2第1":"3Q11","习题3.2.1":"3Q11","习题3.2第1题":"3Q11","习题3.2第1":"3Q11","3.2习题1":"3Q11","3.2习题第1题":"3Q11","3.2.1(2)":"3Q12","3.2第1题(2)":"3Q12","3.2第1(2)":"3Q12","习题3.2.1(2)":"3Q12","习题3.2第1题(2)":"3Q12","习题3.2第1(2)":"3Q12","3.2习题1(2)":"3Q12","3.2习题第1题(2)":"3Q12","3.2.1.2":"3Q12","3.2第1题.2":"3Q12","3.2第1.2":"3Q12","习题3.2.1.2":"3Q12","习题3.2第1题.2":"3Q12","习题3.2第1.2":"3Q12","3.2习题1.2":"3Q12","3.2习题第1题.2":"3Q12","3.2.1(3)":"3Q13","3.2第1题(3)":"3Q13","3.2第1(3)":"3Q13","习题3.2.1(3)":"3Q13","习题3.2第1题(3)":"3Q13","习题3.2第1(3)":"3Q13","3.2习题1(3)":"3Q13","3.2习题第1题(3)":"3Q13","3.2.1.3":"3Q13","3.2第1题.3":"3Q13","3.2第1.3":"3Q13","习题3.2.1.3":"3Q13","习题3.2第1题.3":"3Q13","习题3.2第1.3":"3Q13","3.2习题1.3":"3Q13","3.2习题第1题.3":"3Q13","3.2.2(1)":"3Q14","3.2第2题(1)":"3Q14","3.2第2(1)":"3Q14","习题3.2.2(1)":"3Q14","习题3.2第2题(1)":"3Q14","习题3.2第2(1)":"3Q14","3.2习题2(1)":"3Q14","3.2习题第2题(1)":"3Q14","3.2.2.1":"3Q14","3.2第2题.1":"3Q14","3.2第2.1":"3Q14","习题3.2.2.1":"3Q14","习题3.2第2题.1":"3Q14","习题3.2第2.1":"3Q14","3.2习题2.1":"3Q14","3.2习题第2题.1":"3Q14","3.2.2":"3Q14","3.2第2题":"3Q14","3.2第2":"3Q14","习题3.2.2":"3Q14","习题3.2第2题":"3Q14","习题3.2第2":"3Q14","3.2习题2":"3Q14","3.2习题第2题":"3Q14","3.2.2(2)":"3Q15","3.2第2题(2)":"3Q15","3.2第2(2)":"3Q15","习题3.2.2(2)":"3Q15","习题3.2第2题(2)":"3Q15","习题3.2第2(2)":"3Q15","3.2习题2(2)":"3Q15","3.2习题第2题(2)":"3Q15","3.2.2.2":"3Q15","3.2第2题.2":"3Q15","3.2第2.2":"3Q15","习题3.2.2.2":"3Q15","习题3.2第2题.2":"3Q15","习题3.2第2.2":"3Q15","3.2习题2.2":"3Q15","3.2习题第2题.2":"3Q15","3.2.2(3)":"3Q16","3.2第2题(3)":"3Q16","3.2第2(3)":"3Q16","习题3.2.2(3)":"3Q16","习题3.2第2题(3)":"3Q16","习题3.2第2(3)":"3Q16","3.2习题2(3)":"3Q16","3.2习题第2题(3)":"3Q16","3.2.2.3":"3Q16","3.2第2题.3":"3Q16","3.2第2.3":"3Q16","习题3.2.2.3":"3Q16","习题3.2第2题.3":"3Q16","习题3.2第2.3":"3Q16","3.2习题2.3":"3Q16","3.2习题第2题.3":"3Q16","3.2.2(4)":"3Q17","3.2第2题(4)":"3Q17","3.2第2(4)":"3Q17","习题3.2.2(4)":"3Q17","习题3.2第2题(4)":"3Q17","习题3.2第2(4)":"3Q17","3.2习题2(4)":"3Q17","3.2习题第2题(4)":"3Q17","3.2.2.4":"3Q17","3.2第2题.4":"3Q17","3.2第2.4":"3Q17","习题3.2.2.4":"3Q17","习题3.2第2题.4":"3Q17","习题3.2第2.4":"3Q17","3.2习题2.4":"3Q17","3.2习题第2题.4":"3Q17","3.2.3":"3Q18","3.2第3题":"3Q18","3.2第3":"3Q18","习题3.2.3":"3Q18","习题3.2第3题":"3Q18","习题3.2第3":"3Q18","3.2习题3":"3Q18","3.2习题第3题":"3Q18","3.2.4":"3Q19","3.2第4题":"3Q19","3.2第4":"3Q19","习题3.2.4":"3Q19","习题3.2第4题":"3Q19","习题3.2第4":"3Q19","3.2习题4":"3Q19","3.2习题第4题":"3Q19","3.2.5":"3Q20","3.2第5题":"3Q20","3.2第5":"3Q20","习题3.2.5":"3Q20","习题3.2第5题":"3Q20","习题3.2第5":"3Q20","3.2习题5":"3Q20","3.2习题第5题":"3Q20","3.2.6":"3Q21","3.2第6题":"3Q21","3.2第6":"3Q21","习题3.2.6":"3Q21","习题3.2第6题":"3Q21","习题3.2第6":"3Q21","3.2习题6":"3Q21","3.2习题第6题":"3Q21","3.2.7":"3Q22","3.2第7题":"3Q22","3.2第7":"3Q22","习题3.2.7":"3Q22","习题3.2第7题":"3Q22","习题3.2第7":"3Q22","3.2习题7":"3Q22","3.2习题第7题":"3Q22","3.2.8":"3Q23","3.2第8题":"3Q23","3.2第8":"3Q23","习题3.2.8":"3Q23","习题3.2第8题":"3Q23","习题3.2第8":"3Q23","3.2习题8":"3Q23","3.2习题第8题":"3Q23","3.2.9":"3Q24","3.2第9题":"3Q24","3.2第9":"3Q24","习题3.2.9":"3Q24","习题3.2第9题":"3Q24","习题3.2第9":"3Q24","3.2习题9":"3Q24","3.2习题第9题":"3Q24","3.2.10":"3Q25","3.2第10题":"3Q25","3.2第10":"3Q25","习题3.2.10":"3Q25","习题3.2第10题":"3Q25","习题3.2第10":"3Q25","3.2习题10":"3Q25","3.2习题第10题":"3Q25","3.2.11":"3Q26","3.2第11题":"3Q26","3.2第11":"3Q26","习题3.2.11":"3Q26","习题3.2第11题":"3Q26","习题3.2第11":"3Q26","3.2习题11":"3Q26","3.2习题第11题":"3Q26","3.2.12":"3Q27","3.2第12题":"3Q27","3.2第12":"3Q27","习题3.2.12":"3Q27","习题3.2第12题":"3Q27","习题3.2第12":"3Q27","3.2习题12":"3Q27","3.2习题第12题":"3Q27","3.3":"3K20","极大线性无关组与向量组的秩":"3K20","第三章第3节":"3K20","第三章第三节":"3K20","第3章第3节":"3K20","第3章第三节":"3K20","n维向量空间第3节":"3K20","n维向量空间第三节":"3K20","向量空间第3节":"3K20","向量空间第三节":"3K20","3.3例1":"3E21","例3.3.1":"3E21","3.3例题1":"3E21","例题3.3.1":"3E21","3.3典型例1":"3E21","典型例3.3.1":"3E21","3.3例2":"3E22","例3.3.2":"3E22","3.3例题2":"3E22","例题3.3.2":"3E22","3.3典型例2":"3E22","典型例3.3.2":"3E22","3.3例3":"3E23","例3.3.3":"3E23","3.3例题3":"3E23","例题3.3.3":"3E23","3.3典型例3":"3E23","典型例3.3.3":"3E23","3.3例4":"3E24","例3.3.4":"3E24","3.3例题4":"3E24","例题3.3.4":"3E24","3.3典型例4":"3E24","典型例3.3.4":"3E24","3.3例5":"3E25","例3.3.5":"3E25","3.3例题5":"3E25","例题3.3.5":"3E25","3.3典型例5":"3E25","典型例3.3.5":"3E25","3.3例6":"3E26","例3.3.6":"3E26","3.3例题6":"3E26","例题3.3.6":"3E26","3.3典型例6":"3E26","典型例3.3.6":"3E26","3.3例7":"3E27","例3.3.7":"3E27","3.3例题7":"3E27","例题3.3.7":"3E27","3.3典型例7":"3E27","典型例3.3.7":"3E27","3.3例8":"3E28","例3.3.8":"3E28","3.3例题8":"3E28","例题3.3.8":"3E28","3.3典型例8":"3E28","典型例3.3.8":"3E28","3.3例9(1)":"3E29","例3.3.9(1)":"3E29","3.3例题9(1)":"3E29","例题3.3.9(1)":"3E29","3.3典型例9(1)":"3E29","典型例3.3.9(1)":"3E29","3.3例9.1":"3E29","例3.3.9.1":"3E29","3.3例题9.1":"3E29","例题3.3.9.1":"3E29","3.3典型例9.1":"3E29","典型例3.3.9.1":"3E29","3.3例9":"3E29","例3.3.9":"3E29","3.3例题9":"3E29","例题3.3.9":"3E29","3.3典型例9":"3E29","典型例3.3.9":"3E29","3.3例9(2)":"3E30","例3.3.9(2)":"3E30","3.3例题9(2)":"3E30","例题3.3.9(2)":"3E30","3.3典型例9(2)":"3E30","典型例3.3.9(2)":"3E30","3.3例9.2":"3E30","例3.3.9.2":"3E30","3.3例题9.2":"3E30","例题3.3.9.2":"3E30","3.3典型例9.2":"3E30","典型例3.3.9.2":"3E30","3.3例10":"3E31","例3.3.10":"3E31","3.3例题10":"3E31","例题3.3.10":"3E31","3.3典型例10":"3E31","典型例3.3.10":"3E31","3.3例11":"3E32","例3.3.11":"3E32","3.3例题11":"3E32","例题3.3.11":"3E32","3.3典型例11":"3E32","典型例3.3.11":"3E32","3.3.1":"3Q28","3.3第1题":"3Q28","3.3第1":"3Q28","习题3.3.1":"3Q28","习题3.3第1题":"3Q28","习题3.3第1":"3Q28","3.3习题1":"3Q28","3.3习题第1题":"3Q28","习题3.3":"3Q28","3.3.2":"3Q29","3.3第2题":"3Q29","3.3第2":"3Q29","习题3.3.2":"3Q29","习题3.3第2题":"3Q29","习题3.3第2":"3Q29","3.3习题2":"3Q29","3.3习题第2题":"3Q29","3.3.3(1)":"3Q30","3.3第3题(1)":"3Q30","3.3第3(1)":"3Q30","习题3.3.3(1)":"3Q30","习题3.3第3题(1)":"3Q30","习题3.3第3(1)":"3Q30","3.3习题3(1)":"3Q30","3.3习题第3题(1)":"3Q30","3.3.3.1":"3Q30","3.3第3题.1":"3Q30","3.3第3.1":"3Q30","习题3.3.3.1":"3Q30","习题3.3第3题.1":"3Q30","习题3.3第3.1":"3Q30","3.3习题3.1":"3Q30","3.3习题第3题.1":"3Q30","3.3.3":"3Q30","3.3第3题":"3Q30","3.3第3":"3Q30","习题3.3.3":"3Q30","习题3.3第3题":"3Q30","习题3.3第3":"3Q30","3.3习题3":"3Q30","3.3习题第3题":"3Q30","3.3.3(2)":"3Q31","3.3第3题(2)":"3Q31","3.3第3(2)":"3Q31","习题3.3.3(2)":"3Q31","习题3.3第3题(2)":"3Q31","习题3.3第3(2)":"3Q31","3.3习题3(2)":"3Q31","3.3习题第3题(2)":"3Q31","3.3.3.2":"3Q31","3.3第3题.2":"3Q31","3.3第3.2":"3Q31","习题3.3.3.2":"3Q31","习题3.3第3题.2":"3Q31","习题3.3第3.2":"3Q31","3.3习题3.2":"3Q31","3.3习题第3题.2":"3Q31","3.3.4":"3Q32","3.3第4题":"3Q32","3.3第4":"3Q32","习题3.3.4":"3Q32","习题3.3第4题":"3Q32","习题3.3第4":"3Q32","3.3习题4":"3Q32","3.3习题第4题":"3Q32","3.3.5":"3Q33","3.3第5题":"3Q33","3.3第5":"3Q33","习题3.3.5":"3Q33","习题3.3第5题":"3Q33","习题3.3第5":"3Q33","3.3习题5":"3Q33","3.3习题第5题":"3Q33","3.3.6":"3Q34","3.3第6题":"3Q34","3.3第6":"3Q34","习题3.3.6":"3Q34","习题3.3第6题":"3Q34","习题3.3第6":"3Q34","3.3习题6":"3Q34","3.3习题第6题":"3Q34","3.3.7":"3Q35","3.3第7题":"3Q35","3.3第7":"3Q35","习题3.3.7":"3Q35","习题3.3第7题":"3Q35","习题3.3第7":"3Q35","3.3习题7":"3Q35","3.3习题第7题":"3Q35","3.3.8":"3Q36","3.3第8题":"3Q36","3.3第8":"3Q36","习题3.3.8":"3Q36","习题3.3第8题":"3Q36","习题3.3第8":"3Q36","3.3习题8":"3Q36","3.3习题第8题":"3Q36","3.3.9":"3Q37","3.3第9题":"3Q37","3.3第9":"3Q37","习题3.3.9":"3Q37","习题3.3第9题":"3Q37","习题3.3第9":"3Q37","3.3习题9":"3Q37","3.3习题第9题":"3Q37","3.3.10":"3Q38","3.3第10题":"3Q38","3.3第10":"3Q38","习题3.3.10":"3Q38","习题3.3第10题":"3Q38","习题3.3第10":"3Q38","3.3习题10":"3Q38","3.3习题第10题":"3Q38","3.4":"3K27","向量空间kn及其子空间的基与维数":"3K27","第三章第4节":"3K27","第三章第四节":"3K27","第3章第4节":"3K27","第3章第四节":"3K27","n维向量空间第4节":"3K27","n维向量空间第四节":"3K27","向量空间第4节":"3K27","向量空间第四节":"3K27","3.4例1":"3E33","例3.4.1":"3E33","3.4例题1":"3E33","例题3.4.1":"3E33","3.4典型例1":"3E33","典型例3.4.1":"3E33","3.4例2":"3E34","例3.4.2":"3E34","3.4例题2":"3E34","例题3.4.2":"3E34","3.4典型例2":"3E34","典型例3.4.2":"3E34","3.4例3":"3E35","例3.4.3":"3E35","3.4例题3":"3E35","例题3.4.3":"3E35","3.4典型例3":"3E35","典型例3.4.3":"3E35","3.4例4":"3E36","例3.4.4":"3E36","3.4例题4":"3E36","例题3.4.4":"3E36","3.4典型例4":"3E36","典型例3.4.4":"3E36","3.4例5":"3E37","例3.4.5":"3E37","3.4例题5":"3E37","例题3.4.5":"3E37","3.4典型例5":"3E37","典型例3.4.5":"3E37","3.4.1":"3Q39","3.4第1题":"3Q39","3.4第1":"3Q39","习题3.4.1":"3Q39","习题3.4第1题":"3Q39","习题3.4第1":"3Q39","3.4习题1":"3Q39","3.4习题第1题":"3Q39","习题3.4":"3Q39","3.4.2":"3Q40","3.4第2题":"3Q40","3.4第2":"3Q40","习题3.4.2":"3Q40","习题3.4第2题":"3Q40","习题3.4第2":"3Q40","3.4习题2":"3Q40","3.4习题第2题":"3Q40","3.4.3(1)":"3Q41","3.4第3题(1)":"3Q41","3.4第3(1)":"3Q41","习题3.4.3(1)":"3Q41","习题3.4第3题(1)":"3Q41","习题3.4第3(1)":"3Q41","3.4习题3(1)":"3Q41","3.4习题第3题(1)":"3Q41","3.4.3.1":"3Q41","3.4第3题.1":"3Q41","3.4第3.1":"3Q41","习题3.4.3.1":"3Q41","习题3.4第3题.1":"3Q41","习题3.4第3.1":"3Q41","3.4习题3.1":"3Q41","3.4习题第3题.1":"3Q41","3.4.3":"3Q41","3.4第3题":"3Q41","3.4第3":"3Q41","习题3.4.3":"3Q41","习题3.4第3题":"3Q41","习题3.4第3":"3Q41","3.4习题3":"3Q41","3.4习题第3题":"3Q41","3.4.3(2)":"3Q42","3.4第3题(2)":"3Q42","3.4第3(2)":"3Q42","习题3.4.3(2)":"3Q42","习题3.4第3题(2)":"3Q42","习题3.4第3(2)":"3Q42","3.4习题3(2)":"3Q42","3.4习题第3题(2)":"3Q42","3.4.3.2":"3Q42","3.4第3题.2":"3Q42","3.4第3.2":"3Q42","习题3.4.3.2":"3Q42","习题3.4第3题.2":"3Q42","习题3.4第3.2":"3Q42","3.4习题3.2":"3Q42","3.4习题第3题.2":"3Q42","3.4.3(3)":"3Q43","3.4第3题(3)":"3Q43","3.4第3(3)":"3Q43","习题3.4.3(3)":"3Q43","习题3.4第3题(3)":"3Q43","习题3.4第3(3)":"3Q43","3.4习题3(3)":"3Q43","3.4习题第3题(3)":"3Q43","3.4.3.3":"3Q43","3.4第3题.3":"3Q43","3.4第3.3":"3Q43","习题3.4.3.3":"3Q43","习题3.4第3题.3":"3Q43","习题3.4第3.3":"3Q43","3.4习题3.3":"3Q43","3.4习题第3题.3":"3Q43","3.4.4":"3Q44","3.4第4题":"3Q44","3.4第4":"3Q44","习题3.4.4":"3Q44","习题3.4第4题":"3Q44","习题3.4第4":"3Q44","3.4习题4":"3Q44","3.4习题第4题":"3Q44","3.4.5":"3Q45","3.4第5题":"3Q45","3.4第5":"3Q45","习题3.4.5":"3Q45","习题3.4第5题":"3Q45","习题3.4第5":"3Q45","3.4习题5":"3Q45","3.4习题第5题":"3Q45","3.5":"3K34","矩阵的秩":"3K34","第三章第5节":"3K34","第三章第五节":"3K34","第3章第5节":"3K34","第3章第五节":"3K34","n维向量空间第5节":"3K34","n维向量空间第五节":"3K34","向量空间第5节":"3K34","向量空间第五节":"3K34","3.5例1":"3E38","例3.5.1":"3E38","3.5例题1":"3E38","例题3.5.1":"3E38","3.5典型例1":"3E38","典型例3.5.1":"3E38","3.5例2":"3E39","例3.5.2":"3E39","3.5例题2":"3E39","例题3.5.2":"3E39","3.5典型例2":"3E39","典型例3.5.2":"3E39","3.5例3":"3E40","例3.5.3":"3E40","3.5例题3":"3E40","例题3.5.3":"3E40","3.5典型例3":"3E40","典型例3.5.3":"3E40","3.5例4":"3E41","例3.5.4":"3E41","3.5例题4":"3E41","例题3.5.4":"3E41","3.5典型例4":"3E41","典型例3.5.4":"3E41","3.5例5":"3E42","例3.5.5":"3E42","3.5例题5":"3E42","例题3.5.5":"3E42","3.5典型例5":"3E42","典型例3.5.5":"3E42","3.5例6":"3E43","例3.5.6":"3E43","3.5例题6":"3E43","例题3.5.6":"3E43","3.5典型例6":"3E43","典型例3.5.6":"3E43","3.5例7":"3E44","例3.5.7":"3E44","3.5例题7":"3E44","例题3.5.7":"3E44","3.5典型例7":"3E44","典型例3.5.7":"3E44","3.5例8":"3E45","例3.5.8":"3E45","3.5例题8":"3E45","例题3.5.8":"3E45","3.5典型例8":"3E45","典型例3.5.8":"3E45","3.5例9":"3E46","例3.5.9":"3E46","3.5例题9":"3E46","例题3.5.9":"3E46","3.5典型例9":"3E46","典型例3.5.9":"3E46","3.5.1(1)":"3Q46","3.5第1题(1)":"3Q46","3.5第1(1)":"3Q46","习题3.5.1(1)":"3Q46","习题3.5第1题(1)":"3Q46","习题3.5第1(1)":"3Q46","3.5习题1(1)":"3Q46","3.5习题第1题(1)":"3Q46","习题3.5":"3Q46","3.5.1.1":"3Q46","3.5第1题.1":"3Q46","3.5第1.1":"3Q46","习题3.5.1.1":"3Q46","习题3.5第1题.1":"3Q46","习题3.5第1.1":"3Q46","3.5习题1.1":"3Q46","3.5习题第1题.1":"3Q46","3.5.1":"3Q46","3.5第1题":"3Q46","3.5第1":"3Q46","习题3.5.1":"3Q46","习题3.5第1题":"3Q46","习题3.5第1":"3Q46","3.5习题1":"3Q46","3.5习题第1题":"3Q46","3.5.1(2)":"3Q47","3.5第1题(2)":"3Q47","3.5第1(2)":"3Q47","习题3.5.1(2)":"3Q47","习题3.5第1题(2)":"3Q47","习题3.5第1(2)":"3Q47","3.5习题1(2)":"3Q47","3.5习题第1题(2)":"3Q47","3.5.1.2":"3Q47","3.5第1题.2":"3Q47","3.5第1.2":"3Q47","习题3.5.1.2":"3Q47","习题3.5第1题.2":"3Q47","习题3.5第1.2":"3Q47","3.5习题1.2":"3Q47","3.5习题第1题.2":"3Q47","3.5.2(1)":"3Q48","3.5第2题(1)":"3Q48","3.5第2(1)":"3Q48","习题3.5.2(1)":"3Q48","习题3.5第2题(1)":"3Q48","习题3.5第2(1)":"3Q48","3.5习题2(1)":"3Q48","3.5习题第2题(1)":"3Q48","3.5.2.1":"3Q48","3.5第2题.1":"3Q48","3.5第2.1":"3Q48","习题3.5.2.1":"3Q48","习题3.5第2题.1":"3Q48","习题3.5第2.1":"3Q48","3.5习题2.1":"3Q48","3.5习题第2题.1":"3Q48","3.5.2":"3Q48","3.5第2题":"3Q48","3.5第2":"3Q48","习题3.5.2":"3Q48","习题3.5第2题":"3Q48","习题3.5第2":"3Q48","3.5习题2":"3Q48","3.5习题第2题":"3Q48","3.5.2(2)":"3Q49","3.5第2题(2)":"3Q49","3.5第2(2)":"3Q49","习题3.5.2(2)":"3Q49","习题3.5第2题(2)":"3Q49","习题3.5第2(2)":"3Q49","3.5习题2(2)":"3Q49","3.5习题第2题(2)":"3Q49","3.5.2.2":"3Q49","3.5第2题.2":"3Q49","3.5第2.2":"3Q49","习题3.5.2.2":"3Q49","习题3.5第2题.2":"3Q49","习题3.5第2.2":"3Q49","3.5习题2.2":"3Q49","3.5习题第2题.2":"3Q49","3.5.2(3)":"3Q50","3.5第2题(3)":"3Q50","3.5第2(3)":"3Q50","习题3.5.2(3)":"3Q50","习题3.5第2题(3)":"3Q50","习题3.5第2(3)":"3Q50","3.5习题2(3)":"3Q50","3.5习题第2题(3)":"3Q50","3.5.2.3":"3Q50","3.5第2题.3":"3Q50","3.5第2.3":"3Q50","习题3.5.2.3":"3Q50","习题3.5第2题.3":"3Q50","习题3.5第2.3":"3Q50","3.5习题2.3":"3Q50","3.5习题第2题.3":"3Q50","3.5.3":"3Q51","3.5第3题":"3Q51","3.5第3":"3Q51","习题3.5.3":"3Q51","习题3.5第3题":"3Q51","习题3.5第3":"3Q51","3.5习题3":"3Q51","3.5习题第3题":"3Q51","3.5.4":"3Q52","3.5第4题":"3Q52","3.5第4":"3Q52","习题3.5.4":"3Q52","习题3.5第4题":"3Q52","习题3.5第4":"3Q52","3.5习题4":"3Q52","3.5习题第4题":"3Q52","3.5.5":"3Q53","3.5第5题":"3Q53","3.5第5":"3Q53","习题3.5.5":"3Q53","习题3.5第5题":"3Q53","习题3.5第5":"3Q53","3.5习题5":"3Q53","3.5习题第5题":"3Q53","3.5.6":"3Q54","3.5第6题":"3Q54","3.5第6":"3Q54","习题3.5.6":"3Q54","习题3.5第6题":"3Q54","习题3.5第6":"3Q54","3.5习题6":"3Q54","3.5习题第6题":"3Q54","3.5.7":"3Q55","3.5第7题":"3Q55","3.5第7":"3Q55","习题3.5.7":"3Q55","习题3.5第7题":"3Q55","习题3.5第7":"3Q55","3.5习题7":"3Q55","3.5习题第7题":"3Q55","3.5.8":"3Q56","3.5第8题":"3Q56","3.5第8":"3Q56","习题3.5.8":"3Q56","习题3.5第8题":"3Q56","习题3.5第8":"3Q56","3.5习题8":"3Q56","3.5习题第8题":"3Q56","3.5.9":"3Q57","3.5第9题":"3Q57","3.5第9":"3Q57","习题3.5.9":"3Q57","习题3.5第9题":"3Q57","习题3.5第9":"3Q57","3.5习题9":"3Q57","3.5习题第9题":"3Q57","3.5.10":"3Q58","3.5第10题":"3Q58","3.5第10":"3Q58","习题3.5.10":"3Q58","习题3.5第10题":"3Q58","习题3.5第10":"3Q58","3.5习题10":"3Q58","3.5习题第10题":"3Q58","3.5.11":"3Q59","3.5第11题":"3Q59","3.5第11":"3Q59","习题3.5.11":"3Q59","习题3.5第11题":"3Q59","习题3.5第11":"3Q59","3.5习题11":"3Q59","3.5习题第11题":"3Q59","3.5.12":"3Q60","3.5第12题":"3Q60","3.5第12":"3Q60","习题3.5.12":"3Q60","习题3.5第12题":"3Q60","习题3.5第12":"3Q60","3.5习题12":"3Q60","3.5习题第12题":"3Q60","3.5.13":"3Q61","3.5第13题":"3Q61","3.5第13":"3Q61","习题3.5.13":"3Q61","习题3.5第13题":"3Q61","习题3.5第13":"3Q61","3.5习题13":"3Q61","3.5习题第13题":"3Q61","3.5.14":"3Q62","3.5第14题":"3Q62","3.5第14":"3Q62","习题3.5.14":"3Q62","习题3.5第14题":"3Q62","习题3.5第14":"3Q62","3.5习题14":"3Q62","3.5习题第14题":"3Q62","3.5.15":"3Q63","3.5第15题":"3Q63","3.5第15":"3Q63","习题3.5.15":"3Q63","习题3.5第15题":"3Q63","习题3.5第15":"3Q63","3.5习题15":"3Q63","3.5习题第15题":"3Q63","3.5.16":"3Q64","3.5第16题":"3Q64","3.5第16":"3Q64","习题3.5.16":"3Q64","习题3.5第16题":"3Q64","习题3.5第16":"3Q64","3.5习题16":"3Q64","3.5习题第16题":"3Q64","3.6":"3K42","线性方程组有解的充分必要条件":"3K42","第三章第6节":"3K42","第三章第六节":"3K42","第3章第6节":"3K42","第3章第六节":"3K42","n维向量空间第6节":"3K42","n维向量空间第六节":"3K42","向量空间第6节":"3K42","向量空间第六节":"3K42","3.6例1":"3E47","例3.6.1":"3E47","3.6例题1":"3E47","例题3.6.1":"3E47","3.6典型例1":"3E47","典型例3.6.1":"3E47","3.6例2":"3E48","例3.6.2":"3E48","3.6例题2":"3E48","例题3.6.2":"3E48","3.6典型例2":"3E48","典型例3.6.2":"3E48","3.6例3":"3E49","例3.6.3":"3E49","3.6例题3":"3E49","例题3.6.3":"3E49","3.6典型例3":"3E49","典型例3.6.3":"3E49","3.6例4":"3E50","例3.6.4":"3E50","3.6例题4":"3E50","例题3.6.4":"3E50","3.6典型例4":"3E50","典型例3.6.4":"3E50","3.6例5":"3E51","例3.6.5":"3E51","3.6例题5":"3E51","例题3.6.5":"3E51","3.6典型例5":"3E51","典型例3.6.5":"3E51","3.6.1":"3Q65","3.6第1题":"3Q65","3.6第1":"3Q65","习题3.6.1":"3Q65","习题3.6第1题":"3Q65","习题3.6第1":"3Q65","3.6习题1":"3Q65","3.6习题第1题":"3Q65","习题3.6":"3Q65","3.6.2":"3Q66","3.6第2题":"3Q66","3.6第2":"3Q66","习题3.6.2":"3Q66","习题3.6第2题":"3Q66","习题3.6第2":"3Q66","3.6习题2":"3Q66","3.6习题第2题":"3Q66","3.6.3":"3Q67","3.6第3题":"3Q67","3.6第3":"3Q67","习题3.6.3":"3Q67","习题3.6第3题":"3Q67","习题3.6第3":"3Q67","3.6习题3":"3Q67","3.6习题第3题":"3Q67","3.6.4":"3Q68","3.6第4题":"3Q68","3.6第4":"3Q68","习题3.6.4":"3Q68","习题3.6第4题":"3Q68","习题3.6第4":"3Q68","3.6习题4":"3Q68","3.6习题第4题":"3Q68","3.6.5":"3Q69","3.6第5题":"3Q69","3.6第5":"3Q69","习题3.6.5":"3Q69","习题3.6第5题":"3Q69","习题3.6第5":"3Q69","3.6习题5":"3Q69","3.6习题第5题":"3Q69","3.7":"3K46","齐次线性方程组的解集的结构":"3K46","第三章第7节":"3K46","第三章第七节":"3K46","第3章第7节":"3K46","第3章第七节":"3K46","n维向量空间第7节":"3K46","n维向量空间第七节":"3K46","向量空间第7节":"3K46","向量空间第七节":"3K46","3.7例1":"3E52","例3.7.1":"3E52","3.7例题1":"3E52","例题3.7.1":"3E52","3.7典型例1":"3E52","典型例3.7.1":"3E52","3.7例2":"3E53","例3.7.2":"3E53","3.7例题2":"3E53","例题3.7.2":"3E53","3.7典型例2":"3E53","典型例3.7.2":"3E53","3.7例3":"3E54","例3.7.3":"3E54","3.7例题3":"3E54","例题3.7.3":"3E54","3.7典型例3":"3E54","典型例3.7.3":"3E54","3.7例4(1)":"3E55","例3.7.4(1)":"3E55","3.7例题4(1)":"3E55","例题3.7.4(1)":"3E55","3.7典型例4(1)":"3E55","典型例3.7.4(1)":"3E55","3.7例4.1":"3E55","例3.7.4.1":"3E55","3.7例题4.1":"3E55","例题3.7.4.1":"3E55","3.7典型例4.1":"3E55","典型例3.7.4.1":"3E55","3.7例4":"3E55","例3.7.4":"3E55","3.7例题4":"3E55","例题3.7.4":"3E55","3.7典型例4":"3E55","典型例3.7.4":"3E55","3.7例4(2)":"3E56","例3.7.4(2)":"3E56","3.7例题4(2)":"3E56","例题3.7.4(2)":"3E56","3.7典型例4(2)":"3E56","典型例3.7.4(2)":"3E56","3.7例4.2":"3E56","例3.7.4.2":"3E56","3.7例题4.2":"3E56","例题3.7.4.2":"3E56","3.7典型例4.2":"3E56","典型例3.7.4.2":"3E56","3.7例5":"3E57","例3.7.5":"3E57","3.7例题5":"3E57","例题3.7.5":"3E57","3.7典型例5":"3E57","典型例3.7.5":"3E57","3.7例6":"3E58","例3.7.6":"3E58","3.7例题6":"3E58","例题3.7.6":"3E58","3.7典型例6":"3E58","典型例3.7.6":"3E58","3.7.1(1)":"3Q70","3.7第1题(1)":"3Q70","3.7第1(1)":"3Q70","习题3.7.1(1)":"3Q70","习题3.7第1题(1)":"3Q70","习题3.7第1(1)":"3Q70","3.7习题1(1)":"3Q70","3.7习题第1题(1)":"3Q70","习题3.7":"3Q70","3.7.1.1":"3Q70","3.7第1题.1":"3Q70","3.7第1.1":"3Q70","习题3.7.1.1":"3Q70","习题3.7第1题.1":"3Q70","习题3.7第1.1":"3Q70","3.7习题1.1":"3Q70","3.7习题第1题.1":"3Q70","3.7.1":"3Q70","3.7第1题":"3Q70","3.7第1":"3Q70","习题3.7.1":"3Q70","习题3.7第1题":"3Q70","习题3.7第1":"3Q70","3.7习题1":"3Q70","3.7习题第1题":"3Q70","3.7.1(2)":"3Q71","3.7第1题(2)":"3Q71","3.7第1(2)":"3Q71","习题3.7.1(2)":"3Q71","习题3.7第1题(2)":"3Q71","习题3.7第1(2)":"3Q71","3.7习题1(2)":"3Q71","3.7习题第1题(2)":"3Q71","3.7.1.2":"3Q71","3.7第1题.2":"3Q71","3.7第1.2":"3Q71","习题3.7.1.2":"3Q71","习题3.7第1题.2":"3Q71","习题3.7第1.2":"3Q71","3.7习题1.2":"3Q71","3.7习题第1题.2":"3Q71","3.7.1(3)":"3Q72","3.7第1题(3)":"3Q72","3.7第1(3)":"3Q72","习题3.7.1(3)":"3Q72","习题3.7第1题(3)":"3Q72","习题3.7第1(3)":"3Q72","3.7习题1(3)":"3Q72","3.7习题第1题(3)":"3Q72","3.7.1.3":"3Q72","3.7第1题.3":"3Q72","3.7第1.3":"3Q72","习题3.7.1.3":"3Q72","习题3.7第1题.3":"3Q72","习题3.7第1.3":"3Q72","3.7习题1.3":"3Q72","3.7习题第1题.3":"3Q72","3.7.1(4)":"3Q73","3.7第1题(4)":"3Q73","3.7第1(4)":"3Q73","习题3.7.1(4)":"3Q73","习题3.7第1题(4)":"3Q73","习题3.7第1(4)":"3Q73","3.7习题1(4)":"3Q73","3.7习题第1题(4)":"3Q73","3.7.1.4":"3Q73","3.7第1题.4":"3Q73","3.7第1.4":"3Q73","习题3.7.1.4":"3Q73","习题3.7第1题.4":"3Q73","习题3.7第1.4":"3Q73","3.7习题1.4":"3Q73","3.7习题第1题.4":"3Q73","3.7.2":"3Q74","3.7第2题":"3Q74","3.7第2":"3Q74","习题3.7.2":"3Q74","习题3.7第2题":"3Q74","习题3.7第2":"3Q74","3.7习题2":"3Q74","3.7习题第2题":"3Q74","3.7.3":"3Q75","3.7第3题":"3Q75","3.7第3":"3Q75","习题3.7.3":"3Q75","习题3.7第3题":"3Q75","习题3.7第3":"3Q75","3.7习题3":"3Q75","3.7习题第3题":"3Q75","3.7.4":"3Q76","3.7第4题":"3Q76","3.7第4":"3Q76","习题3.7.4":"3Q76","习题3.7第4题":"3Q76","习题3.7第4":"3Q76","3.7习题4":"3Q76","3.7习题第4题":"3Q76","3.7.5":"3Q77","3.7第5题":"3Q77","3.7第5":"3Q77","习题3.7.5":"3Q77","习题3.7第5题":"3Q77","习题3.7第5":"3Q77","3.7习题5":"3Q77","3.7习题第5题":"3Q77","3.7.6(1)":"3Q78","3.7第6题(1)":"3Q78","3.7第6(1)":"3Q78","习题3.7.6(1)":"3Q78","习题3.7第6题(1)":"3Q78","习题3.7第6(1)":"3Q78","3.7习题6(1)":"3Q78","3.7习题第6题(1)":"3Q78","3.7.6.1":"3Q78","3.7第6题.1":"3Q78","3.7第6.1":"3Q78","习题3.7.6.1":"3Q78","习题3.7第6题.1":"3Q78","习题3.7第6.1":"3Q78","3.7习题6.1":"3Q78","3.7习题第6题.1":"3Q78","3.7.6":"3Q78","3.7第6题":"3Q78","3.7第6":"3Q78","习题3.7.6":"3Q78","习题3.7第6题":"3Q78","习题3.7第6":"3Q78","3.7习题6":"3Q78","3.7习题第6题":"3Q78","3.7.6(2)":"3Q79","3.7第6题(2)":"3Q79","3.7第6(2)":"3Q79","习题3.7.6(2)":"3Q79","习题3.7第6题(2)":"3Q79","习题3.7第6(2)":"3Q79","3.7习题6(2)":"3Q79","3.7习题第6题(2)":"3Q79","3.7.6.2":"3Q79","3.7第6题.2":"3Q79","3.7第6.2":"3Q79","习题3.7.6.2":"3Q79","习题3.7第6题.2":"3Q79","习题3.7第6.2":"3Q79","3.7习题6.2":"3Q79","3.7习题第6题.2":"3Q79","3.7.6(3)":"3Q80","3.7第6题(3)":"3Q80","3.7第6(3)":"3Q80","习题3.7.6(3)":"3Q80","习题3.7第6题(3)":"3Q80","习题3.7第6(3)":"3Q80","3.7习题6(3)":"3Q80","3.7习题第6题(3)":"3Q80","3.7.6.3":"3Q80","3.7第6题.3":"3Q80","3.7第6.3":"3Q80","习题3.7.6.3":"3Q80","习题3.7第6题.3":"3Q80","习题3.7第6.3":"3Q80","3.7习题6.3":"3Q80","3.7习题第6题.3":"3Q80","3.7.7":"3Q81","3.7第7题":"3Q81","3.7第7":"3Q81","习题3.7.7":"3Q81","习题3.7第7题":"3Q81","习题3.7第7":"3Q81","3.7习题7":"3Q81","3.7习题第7题":"3Q81","3.7.8":"3Q82","3.7第8题":"3Q82","3.7第8":"3Q82","习题3.7.8":"3Q82","习题3.7第8题":"3Q82","习题3.7第8":"3Q82","3.7习题8":"3Q82","3.7习题第8题":"3Q82","3.8":"3K50","非齐次线性方程组的解集的结构":"3K50","第三章第8节":"3K50","第三章第八节":"3K50","第3章第8节":"3K50","第3章第八节":"3K50","n维向量空间第8节":"3K50","n维向量空间第八节":"3K50","向量空间第8节":"3K50","向量空间第八节":"3K50","3.8例1":"3E59","例3.8.1":"3E59","3.8例题1":"3E59","例题3.8.1":"3E59","3.8典型例1":"3E59","典型例3.8.1":"3E59","3.8例2":"3E60","例3.8.2":"3E60","3.8例题2":"3E60","例题3.8.2":"3E60","3.8典型例2":"3E60","典型例3.8.2":"3E60","3.8例3":"3E61","例3.8.3":"3E61","3.8例题3":"3E61","例题3.8.3":"3E61","3.8典型例3":"3E61","典型例3.8.3":"3E61","3.8例4":"3E62","例3.8.4":"3E62","3.8例题4":"3E62","例题3.8.4":"3E62","3.8典型例4":"3E62","典型例3.8.4":"3E62","3.8.1(1)":"3Q83","3.8第1题(1)":"3Q83","3.8第1(1)":"3Q83","习题3.8.1(1)":"3Q83","习题3.8第1题(1)":"3Q83","习题3.8第1(1)":"3Q83","3.8习题1(1)":"3Q83","3.8习题第1题(1)":"3Q83","习题3.8":"3Q83","3.8.1.1":"3Q83","3.8第1题.1":"3Q83","3.8第1.1":"3Q83","习题3.8.1.1":"3Q83","习题3.8第1题.1":"3Q83","习题3.8第1.1":"3Q83","3.8习题1.1":"3Q83","3.8习题第1题.1":"3Q83","3.8.1":"3Q83","3.8第1题":"3Q83","3.8第1":"3Q83","习题3.8.1":"3Q83","习题3.8第1题":"3Q83","习题3.8第1":"3Q83","3.8习题1":"3Q83","3.8习题第1题":"3Q83","3.8.1(2)":"3Q84","3.8第1题(2)":"3Q84","3.8第1(2)":"3Q84","习题3.8.1(2)":"3Q84","习题3.8第1题(2)":"3Q84","习题3.8第1(2)":"3Q84","3.8习题1(2)":"3Q84","3.8习题第1题(2)":"3Q84","3.8.1.2":"3Q84","3.8第1题.2":"3Q84","3.8第1.2":"3Q84","习题3.8.1.2":"3Q84","习题3.8第1题.2":"3Q84","习题3.8第1.2":"3Q84","3.8习题1.2":"3Q84","3.8习题第1题.2":"3Q84","3.8.1(3)":"3Q85","3.8第1题(3)":"3Q85","3.8第1(3)":"3Q85","习题3.8.1(3)":"3Q85","习题3.8第1题(3)":"3Q85","习题3.8第1(3)":"3Q85","3.8习题1(3)":"3Q85","3.8习题第1题(3)":"3Q85","3.8.1.3":"3Q85","3.8第1题.3":"3Q85","3.8第1.3":"3Q85","习题3.8.1.3":"3Q85","习题3.8第1题.3":"3Q85","习题3.8第1.3":"3Q85","3.8习题1.3":"3Q85","3.8习题第1题.3":"3Q85","3.8.2":"3Q86","3.8第2题":"3Q86","3.8第2":"3Q86","习题3.8.2":"3Q86","习题3.8第2题":"3Q86","习题3.8第2":"3Q86","3.8习题2":"3Q86","3.8习题第2题":"3Q86","3.8.3":"3Q87","3.8第3题":"3Q87","3.8第3":"3Q87","习题3.8.3":"3Q87","习题3.8第3题":"3Q87","习题3.8第3":"3Q87","3.8习题3":"3Q87","3.8习题第3题":"3Q87","3.8.4":"3Q88","3.8第4题":"3Q88","3.8第4":"3Q88","习题3.8.4":"3Q88","习题3.8第4题":"3Q88","习题3.8第4":"3Q88","3.8习题4":"3Q88","3.8习题第4题":"3Q88","3.8.5":"3Q89","3.8第5题":"3Q89","3.8第5":"3Q89","习题3.8.5":"3Q89","习题3.8第5题":"3Q89","习题3.8第5":"3Q89","3.8习题5":"3Q89","3.8习题第5题":"3Q89","3.8.6":"3Q90","3.8第6题":"3Q90","3.8第6":"3Q90","习题3.8.6":"3Q90","习题3.8第6题":"3Q90","习题3.8第6":"3Q90","3.8习题6":"3Q90","3.8习题第6题":"3Q90","3.8.7(1)":"3Q91","3.8第7题(1)":"3Q91","3.8第7(1)":"3Q91","习题3.8.7(1)":"3Q91","习题3.8第7题(1)":"3Q91","习题3.8第7(1)":"3Q91","3.8习题7(1)":"3Q91","3.8习题第7题(1)":"3Q91","3.8.7.1":"3Q91","3.8第7题.1":"3Q91","3.8第7.1":"3Q91","习题3.8.7.1":"3Q91","习题3.8第7题.1":"3Q91","习题3.8第7.1":"3Q91","3.8习题7.1":"3Q91","3.8习题第7题.1":"3Q91","3.8.7":"3Q91","3.8第7题":"3Q91","3.8第7":"3Q91","习题3.8.7":"3Q91","习题3.8第7题":"3Q91","习题3.8第7":"3Q91","3.8习题7":"3Q91","3.8习题第7题":"3Q91","3.8.7(2)":"3Q92","3.8第7题(2)":"3Q92","3.8第7(2)":"3Q92","习题3.8.7(2)":"3Q92","习题3.8第7题(2)":"3Q92","习题3.8第7(2)":"3Q92","3.8习题7(2)":"3Q92","3.8习题第7题(2)":"3Q92","3.8.7.2":"3Q92","3.8第7题.2":"3Q92","3.8第7.2":"3Q92","习题3.8.7.2":"3Q92","习题3.8第7题.2":"3Q92","习题3.8第7.2":"3Q92","3.8习题7.2":"3Q92","3.8习题第7题.2":"3Q92","3.8.8":"3Q93","3.8第8题":"3Q93","3.8第8":"3Q93","习题3.8.8":"3Q93","习题3.8第8题":"3Q93","习题3.8第8":"3Q93","3.8习题8":"3Q93","3.8习题第8题":"3Q93","补充题三":"3Q94","补充题三1":"3Q94","补充题三第1题":"3Q94","补充题三.1":"3Q94","第三章补充题":"3Q94","第三章补充题1":"3Q94","第三章补充题第1题":"3Q94","第三章补充题.1":"3Q94","第3章补充题":"3Q94","第3章补充题1":"3Q94","第3章补充题第1题":"3Q94","第3章补充题.1":"3Q94","向量空间补充题":"3Q94","向量空间补充题1":"3Q94","向量空间补充题第1题":"3Q94","向量空间补充题.1":"3Q94","第三章补充题三":"3Q94","第三章补充题三1":"3Q94","第三章补充题三第1题":"3Q94","第三章补充题三.1":"3Q94","补充题三2":"3Q95","补充题三第2题":"3Q95","补充题三.2":"3Q95","第三章补充题2":"3Q95","第三章补充题第2题":"3Q95","第三章补充题.2":"3Q95","第3章补充题2":"3Q95","第3章补充题第2题":"3Q95","第3章补充题.2":"3Q95","向量空间补充题2":"3Q95","向量空间补充题第2题":"3Q95","向量空间补充题.2":"3Q95","第三章补充题三2":"3Q95","第三章补充题三第2题":"3Q95","第三章补充题三.2":"3Q95","几何应用例":"3E63","几何应用例1":"3E63","向量空间应用例":"3E63","向量空间应用例1":"3E63","第三章应用例":"3E63","第三章应用例1":"3E63","第三章应用小天地例":"3E63","第三章应用小天地例1":"3E63","几何应用例2":"3E64","向量空间应用例2":"3E64","第三章应用例2":"3E64","第三章应用小天地例2":"3E64","几何应用例3":"3E65","向量空间应用例3":"3E65","第三章应用例3":"3E65","第三章应用小天地例3":"3E65","几何应用例4":"3E66","向量空间应用例4":"3E66","第三章应用例4":"3E66","第三章应用小天地例4":"3E66","几何应用例5":"3E67","向量空间应用例5":"3E67","第三章应用例5":"3E67","第三章应用小天地例5":"3E67","几何应用例6":"3E68","向量空间应用例6":"3E68","第三章应用例6":"3E68","第三章应用小天地例6":"3E68","几何应用例7":"3E69","向量空间应用例7":"3E69","第三章应用例7":"3E69","第三章应用小天地例7":"3E69","几何应用例8":"3E70","向量空间应用例8":"3E70","第三章应用例8":"3E70","第三章应用小天地例8":"3E70","几何应用例9":"3E71","向量空间应用例9":"3E71","第三章应用例9":"3E71","第三章应用小天地例9":"3E71","几何应用例10":"3E72","向量空间应用例10":"3E72","第三章应用例10":"3E72","第三章应用小天地例10":"3E72","第三章":"3K1","第3章":"3K1","向量空间":"3K1","n维向量空间":"3K1","第三章n维向量空间":"3K1","子空间":"3K9","线性相关":"3K11","线性无关":"3K11","线性相关性":"3K11","极大无关组":"3K20","极大线性无关组":"3K20","向量组的秩":"3K24","基":"3K27","维数":"3K29","基和维数":"3K27","基与维数":"3K27","矩阵秩":"3K34","行秩":"3K34","列秩":"3K34","方程组有解":"3K42","线性方程组有解的条件":"3K42","方程组有解的条件":"3K42","齐次方程组的解集":"3K46","齐次线性方程组的解集":"3K46","齐次解空间":"3K46","基础解系":"3K47","基础解组":"3K46","非齐次方程组的解集":"3K50","非齐次线性方程组的解集":"3K50","非齐次解集":"3K50","特解":"3K51","严格对角占优":"3Q94","三点共线":"3E63","几何应用":"3E63","方程组的几何应用":"3E63","因子暴露":"3K55","五点定二次曲线":"3E70","椭圆":"3E71","四点定球":"3E72","四点共面":"3E65","基的扩充":"3K28","坐标":"3K30","行秩与列秩":"3K38","非零子式":"3K40","线性表出":"3K6","向量空间异文":"3Q50"};
     const vecID=vecIdx[name]||vecIdx[name.replace(/^第[三3]章(?:n维向量空间)?/,'')];
     if(typeof vecID==='string'&&vecID.startsWith('3')){
       const label=(guide?'高代指导书':'丘维声高等代数')+' · '+name;
       return guide?['R0490',vecID,label,'./qiu-guide.html']:['R0488',vecID,label,'./qiu-algebra.html'];
     }
     const detIdx=guide?{"2.1":"2K1","n元排列":"2K1","2.1例1":"2E1","例2.1.1":"2E1","2.1例题1":"2E1","例题2.1.1":"2E1","2.1典型例1":"2E1","典型例2.1.1":"2E1","2.1例2":"2E2","例2.1.2":"2E2","2.1例题2":"2E2","例题2.1.2":"2E2","2.1典型例2":"2E2","典型例2.1.2":"2E2","2.1例3":"2E3","例2.1.3":"2E3","2.1例题3":"2E3","例题2.1.3":"2E3","2.1典型例3":"2E3","典型例2.1.3":"2E3","2.1例4":"2E4","例2.1.4":"2E4","2.1例题4":"2E4","例题2.1.4":"2E4","2.1典型例4":"2E4","典型例2.1.4":"2E4","2.1例5":"2E5","例2.1.5":"2E5","2.1例题5":"2E5","例题2.1.5":"2E5","2.1典型例5":"2E5","典型例2.1.5":"2E5","2.1例6":"2E6","例2.1.6":"2E6","2.1例题6":"2E6","例题2.1.6":"2E6","2.1典型例6":"2E6","典型例2.1.6":"2E6","2.1.1(1)":"2Q1","2.1第1题(1)":"2Q1","2.1第1(1)":"2Q1","习题2.1.1(1)":"2Q1","习题2.1第1题(1)":"2Q1","习题2.1第1(1)":"2Q1","2.1习题1(1)":"2Q1","2.1习题第1题(1)":"2Q1","习题2.1":"2Q1","2.1.1.1":"2Q1","2.1第1题.1":"2Q1","2.1第1.1":"2Q1","习题2.1.1.1":"2Q1","习题2.1第1题.1":"2Q1","习题2.1第1.1":"2Q1","2.1习题1.1":"2Q1","2.1习题第1题.1":"2Q1","2.1.1":"2Q1","2.1第1题":"2Q1","2.1第1":"2Q1","习题2.1.1":"2Q1","习题2.1第1题":"2Q1","习题2.1第1":"2Q1","2.1习题1":"2Q1","2.1习题第1题":"2Q1","2.1.1(2)":"2Q2","2.1第1题(2)":"2Q2","2.1第1(2)":"2Q2","习题2.1.1(2)":"2Q2","习题2.1第1题(2)":"2Q2","习题2.1第1(2)":"2Q2","2.1习题1(2)":"2Q2","2.1习题第1题(2)":"2Q2","2.1.1.2":"2Q2","2.1第1题.2":"2Q2","2.1第1.2":"2Q2","习题2.1.1.2":"2Q2","习题2.1第1题.2":"2Q2","习题2.1第1.2":"2Q2","2.1习题1.2":"2Q2","2.1习题第1题.2":"2Q2","2.1.1(3)":"2Q3","2.1第1题(3)":"2Q3","2.1第1(3)":"2Q3","习题2.1.1(3)":"2Q3","习题2.1第1题(3)":"2Q3","习题2.1第1(3)":"2Q3","2.1习题1(3)":"2Q3","2.1习题第1题(3)":"2Q3","2.1.1.3":"2Q3","2.1第1题.3":"2Q3","2.1第1.3":"2Q3","习题2.1.1.3":"2Q3","习题2.1第1题.3":"2Q3","习题2.1第1.3":"2Q3","2.1习题1.3":"2Q3","2.1习题第1题.3":"2Q3","2.1.1(4)":"2Q4","2.1第1题(4)":"2Q4","2.1第1(4)":"2Q4","习题2.1.1(4)":"2Q4","习题2.1第1题(4)":"2Q4","习题2.1第1(4)":"2Q4","2.1习题1(4)":"2Q4","2.1习题第1题(4)":"2Q4","2.1.1.4":"2Q4","2.1第1题.4":"2Q4","2.1第1.4":"2Q4","习题2.1.1.4":"2Q4","习题2.1第1题.4":"2Q4","习题2.1第1.4":"2Q4","2.1习题1.4":"2Q4","2.1习题第1题.4":"2Q4","2.1.1(5)":"2Q5","2.1第1题(5)":"2Q5","2.1第1(5)":"2Q5","习题2.1.1(5)":"2Q5","习题2.1第1题(5)":"2Q5","习题2.1第1(5)":"2Q5","2.1习题1(5)":"2Q5","2.1习题第1题(5)":"2Q5","2.1.1.5":"2Q5","2.1第1题.5":"2Q5","2.1第1.5":"2Q5","习题2.1.1.5":"2Q5","习题2.1第1题.5":"2Q5","习题2.1第1.5":"2Q5","2.1习题1.5":"2Q5","2.1习题第1题.5":"2Q5","2.1.1(6)":"2Q6","2.1第1题(6)":"2Q6","2.1第1(6)":"2Q6","习题2.1.1(6)":"2Q6","习题2.1第1题(6)":"2Q6","习题2.1第1(6)":"2Q6","2.1习题1(6)":"2Q6","2.1习题第1题(6)":"2Q6","2.1.1.6":"2Q6","2.1第1题.6":"2Q6","2.1第1.6":"2Q6","习题2.1.1.6":"2Q6","习题2.1第1题.6":"2Q6","习题2.1第1.6":"2Q6","2.1习题1.6":"2Q6","2.1习题第1题.6":"2Q6","2.1.1(7)":"2Q7","2.1第1题(7)":"2Q7","2.1第1(7)":"2Q7","习题2.1.1(7)":"2Q7","习题2.1第1题(7)":"2Q7","习题2.1第1(7)":"2Q7","2.1习题1(7)":"2Q7","2.1习题第1题(7)":"2Q7","2.1.1.7":"2Q7","2.1第1题.7":"2Q7","2.1第1.7":"2Q7","习题2.1.1.7":"2Q7","习题2.1第1题.7":"2Q7","习题2.1第1.7":"2Q7","2.1习题1.7":"2Q7","2.1习题第1题.7":"2Q7","2.1.1(8)":"2Q8","2.1第1题(8)":"2Q8","2.1第1(8)":"2Q8","习题2.1.1(8)":"2Q8","习题2.1第1题(8)":"2Q8","习题2.1第1(8)":"2Q8","2.1习题1(8)":"2Q8","2.1习题第1题(8)":"2Q8","2.1.1.8":"2Q8","2.1第1题.8":"2Q8","2.1第1.8":"2Q8","习题2.1.1.8":"2Q8","习题2.1第1题.8":"2Q8","习题2.1第1.8":"2Q8","2.1习题1.8":"2Q8","2.1习题第1题.8":"2Q8","2.1.1(9)":"2Q9","2.1第1题(9)":"2Q9","2.1第1(9)":"2Q9","习题2.1.1(9)":"2Q9","习题2.1第1题(9)":"2Q9","习题2.1第1(9)":"2Q9","2.1习题1(9)":"2Q9","2.1习题第1题(9)":"2Q9","2.1.1.9":"2Q9","2.1第1题.9":"2Q9","2.1第1.9":"2Q9","习题2.1.1.9":"2Q9","习题2.1第1题.9":"2Q9","习题2.1第1.9":"2Q9","2.1习题1.9":"2Q9","2.1习题第1题.9":"2Q9","2.1.2(1)":"2Q10","2.1第2题(1)":"2Q10","2.1第2(1)":"2Q10","习题2.1.2(1)":"2Q10","习题2.1第2题(1)":"2Q10","习题2.1第2(1)":"2Q10","2.1习题2(1)":"2Q10","2.1习题第2题(1)":"2Q10","2.1.2.1":"2Q10","2.1第2题.1":"2Q10","2.1第2.1":"2Q10","习题2.1.2.1":"2Q10","习题2.1第2题.1":"2Q10","习题2.1第2.1":"2Q10","2.1习题2.1":"2Q10","2.1习题第2题.1":"2Q10","2.1.2":"2Q10","2.1第2题":"2Q10","2.1第2":"2Q10","习题2.1.2":"2Q10","习题2.1第2题":"2Q10","习题2.1第2":"2Q10","2.1习题2":"2Q10","2.1习题第2题":"2Q10","2.1.2(2)":"2Q11","2.1第2题(2)":"2Q11","2.1第2(2)":"2Q11","习题2.1.2(2)":"2Q11","习题2.1第2题(2)":"2Q11","习题2.1第2(2)":"2Q11","2.1习题2(2)":"2Q11","2.1习题第2题(2)":"2Q11","2.1.2.2":"2Q11","2.1第2题.2":"2Q11","2.1第2.2":"2Q11","习题2.1.2.2":"2Q11","习题2.1第2题.2":"2Q11","习题2.1第2.2":"2Q11","2.1习题2.2":"2Q11","2.1习题第2题.2":"2Q11","2.1.3":"2Q12","2.1第3题":"2Q12","2.1第3":"2Q12","习题2.1.3":"2Q12","习题2.1第3题":"2Q12","习题2.1第3":"2Q12","2.1习题3":"2Q12","2.1习题第3题":"2Q12","2.1.4(1)":"2Q13","2.1第4题(1)":"2Q13","2.1第4(1)":"2Q13","习题2.1.4(1)":"2Q13","习题2.1第4题(1)":"2Q13","习题2.1第4(1)":"2Q13","2.1习题4(1)":"2Q13","2.1习题第4题(1)":"2Q13","2.1.4.1":"2Q13","2.1第4题.1":"2Q13","2.1第4.1":"2Q13","习题2.1.4.1":"2Q13","习题2.1第4题.1":"2Q13","习题2.1第4.1":"2Q13","2.1习题4.1":"2Q13","2.1习题第4题.1":"2Q13","2.1.4":"2Q13","2.1第4题":"2Q13","2.1第4":"2Q13","习题2.1.4":"2Q13","习题2.1第4题":"2Q13","习题2.1第4":"2Q13","2.1习题4":"2Q13","2.1习题第4题":"2Q13","2.1.4(2)":"2Q14","2.1第4题(2)":"2Q14","2.1第4(2)":"2Q14","习题2.1.4(2)":"2Q14","习题2.1第4题(2)":"2Q14","习题2.1第4(2)":"2Q14","2.1习题4(2)":"2Q14","2.1习题第4题(2)":"2Q14","2.1.4.2":"2Q14","2.1第4题.2":"2Q14","2.1第4.2":"2Q14","习题2.1.4.2":"2Q14","习题2.1第4题.2":"2Q14","习题2.1第4.2":"2Q14","2.1习题4.2":"2Q14","2.1习题第4题.2":"2Q14","2.1.5(1)":"2Q15","2.1第5题(1)":"2Q15","2.1第5(1)":"2Q15","习题2.1.5(1)":"2Q15","习题2.1第5题(1)":"2Q15","习题2.1第5(1)":"2Q15","2.1习题5(1)":"2Q15","2.1习题第5题(1)":"2Q15","2.1.5.1":"2Q15","2.1第5题.1":"2Q15","2.1第5.1":"2Q15","习题2.1.5.1":"2Q15","习题2.1第5题.1":"2Q15","习题2.1第5.1":"2Q15","2.1习题5.1":"2Q15","2.1习题第5题.1":"2Q15","2.1.5":"2Q15","2.1第5题":"2Q15","2.1第5":"2Q15","习题2.1.5":"2Q15","习题2.1第5题":"2Q15","习题2.1第5":"2Q15","2.1习题5":"2Q15","2.1习题第5题":"2Q15","2.1.5(2)":"2Q16","2.1第5题(2)":"2Q16","2.1第5(2)":"2Q16","习题2.1.5(2)":"2Q16","习题2.1第5题(2)":"2Q16","习题2.1第5(2)":"2Q16","2.1习题5(2)":"2Q16","2.1习题第5题(2)":"2Q16","2.1.5.2":"2Q16","2.1第5题.2":"2Q16","2.1第5.2":"2Q16","习题2.1.5.2":"2Q16","习题2.1第5题.2":"2Q16","习题2.1第5.2":"2Q16","2.1习题5.2":"2Q16","2.1习题第5题.2":"2Q16","2.1.6(1)":"2Q17","2.1第6题(1)":"2Q17","2.1第6(1)":"2Q17","习题2.1.6(1)":"2Q17","习题2.1第6题(1)":"2Q17","习题2.1第6(1)":"2Q17","2.1习题6(1)":"2Q17","2.1习题第6题(1)":"2Q17","2.1.6.1":"2Q17","2.1第6题.1":"2Q17","2.1第6.1":"2Q17","习题2.1.6.1":"2Q17","习题2.1第6题.1":"2Q17","习题2.1第6.1":"2Q17","2.1习题6.1":"2Q17","2.1习题第6题.1":"2Q17","2.1.6":"2Q17","2.1第6题":"2Q17","2.1第6":"2Q17","习题2.1.6":"2Q17","习题2.1第6题":"2Q17","习题2.1第6":"2Q17","2.1习题6":"2Q17","2.1习题第6题":"2Q17","2.1.6(2)":"2Q18","2.1第6题(2)":"2Q18","2.1第6(2)":"2Q18","习题2.1.6(2)":"2Q18","习题2.1第6题(2)":"2Q18","习题2.1第6(2)":"2Q18","2.1习题6(2)":"2Q18","2.1习题第6题(2)":"2Q18","2.1.6.2":"2Q18","2.1第6题.2":"2Q18","2.1第6.2":"2Q18","习题2.1.6.2":"2Q18","习题2.1第6题.2":"2Q18","习题2.1第6.2":"2Q18","2.1习题6.2":"2Q18","2.1习题第6题.2":"2Q18","2.1.7":"2Q19","2.1第7题":"2Q19","2.1第7":"2Q19","习题2.1.7":"2Q19","习题2.1第7题":"2Q19","习题2.1第7":"2Q19","2.1习题7":"2Q19","2.1习题第7题":"2Q19","2.1.8(1)":"2Q20","2.1第8题(1)":"2Q20","2.1第8(1)":"2Q20","习题2.1.8(1)":"2Q20","习题2.1第8题(1)":"2Q20","习题2.1第8(1)":"2Q20","2.1习题8(1)":"2Q20","2.1习题第8题(1)":"2Q20","2.1.8.1":"2Q20","2.1第8题.1":"2Q20","2.1第8.1":"2Q20","习题2.1.8.1":"2Q20","习题2.1第8题.1":"2Q20","习题2.1第8.1":"2Q20","2.1习题8.1":"2Q20","2.1习题第8题.1":"2Q20","2.1.8":"2Q20","2.1第8题":"2Q20","2.1第8":"2Q20","习题2.1.8":"2Q20","习题2.1第8题":"2Q20","习题2.1第8":"2Q20","2.1习题8":"2Q20","2.1习题第8题":"2Q20","2.1.8(2)":"2Q21","2.1第8题(2)":"2Q21","2.1第8(2)":"2Q21","习题2.1.8(2)":"2Q21","习题2.1第8题(2)":"2Q21","习题2.1第8(2)":"2Q21","2.1习题8(2)":"2Q21","2.1习题第8题(2)":"2Q21","2.1.8.2":"2Q21","2.1第8题.2":"2Q21","2.1第8.2":"2Q21","习题2.1.8.2":"2Q21","习题2.1第8题.2":"2Q21","习题2.1第8.2":"2Q21","2.1习题8.2":"2Q21","2.1习题第8题.2":"2Q21","2.1.8(3)":"2Q22","2.1第8题(3)":"2Q22","2.1第8(3)":"2Q22","习题2.1.8(3)":"2Q22","习题2.1第8题(3)":"2Q22","习题2.1第8(3)":"2Q22","2.1习题8(3)":"2Q22","2.1习题第8题(3)":"2Q22","2.1.8.3":"2Q22","2.1第8题.3":"2Q22","2.1第8.3":"2Q22","习题2.1.8.3":"2Q22","习题2.1第8题.3":"2Q22","习题2.1第8.3":"2Q22","2.1习题8.3":"2Q22","2.1习题第8题.3":"2Q22","2.1.9":"2Q23","2.1第9题":"2Q23","2.1第9":"2Q23","习题2.1.9":"2Q23","习题2.1第9题":"2Q23","习题2.1第9":"2Q23","2.1习题9":"2Q23","2.1习题第9题":"2Q23","2.2":"2K7","行列式的定义":"2K7","2.2例1":"2E7","例2.2.1":"2E7","2.2例题1":"2E7","例题2.2.1":"2E7","2.2典型例1":"2E7","典型例2.2.1":"2E7","2.2例2":"2E8","例2.2.2":"2E8","2.2例题2":"2E8","例题2.2.2":"2E8","2.2典型例2":"2E8","典型例2.2.2":"2E8","2.2例3":"2E9","例2.2.3":"2E9","2.2例题3":"2E9","例题2.2.3":"2E9","2.2典型例3":"2E9","典型例2.2.3":"2E9","2.2例4":"2E10","例2.2.4":"2E10","2.2例题4":"2E10","例题2.2.4":"2E10","2.2典型例4":"2E10","典型例2.2.4":"2E10","2.2例5":"2E11","例2.2.5":"2E11","2.2例题5":"2E11","例题2.2.5":"2E11","2.2典型例5":"2E11","典型例2.2.5":"2E11","2.2.1(1)":"2Q24","2.2第1题(1)":"2Q24","2.2第1(1)":"2Q24","习题2.2.1(1)":"2Q24","习题2.2第1题(1)":"2Q24","习题2.2第1(1)":"2Q24","2.2习题1(1)":"2Q24","2.2习题第1题(1)":"2Q24","习题2.2":"2Q24","2.2.1.1":"2Q24","2.2第1题.1":"2Q24","2.2第1.1":"2Q24","习题2.2.1.1":"2Q24","习题2.2第1题.1":"2Q24","习题2.2第1.1":"2Q24","2.2习题1.1":"2Q24","2.2习题第1题.1":"2Q24","2.2.1":"2Q24","2.2第1题":"2Q24","2.2第1":"2Q24","习题2.2.1":"2Q24","习题2.2第1题":"2Q24","习题2.2第1":"2Q24","2.2习题1":"2Q24","2.2习题第1题":"2Q24","2.2.1(2)":"2Q25","2.2第1题(2)":"2Q25","2.2第1(2)":"2Q25","习题2.2.1(2)":"2Q25","习题2.2第1题(2)":"2Q25","习题2.2第1(2)":"2Q25","2.2习题1(2)":"2Q25","2.2习题第1题(2)":"2Q25","2.2.1.2":"2Q25","2.2第1题.2":"2Q25","2.2第1.2":"2Q25","习题2.2.1.2":"2Q25","习题2.2第1题.2":"2Q25","习题2.2第1.2":"2Q25","2.2习题1.2":"2Q25","2.2习题第1题.2":"2Q25","2.2.1(3)":"2Q26","2.2第1题(3)":"2Q26","2.2第1(3)":"2Q26","习题2.2.1(3)":"2Q26","习题2.2第1题(3)":"2Q26","习题2.2第1(3)":"2Q26","2.2习题1(3)":"2Q26","2.2习题第1题(3)":"2Q26","2.2.1.3":"2Q26","2.2第1题.3":"2Q26","2.2第1.3":"2Q26","习题2.2.1.3":"2Q26","习题2.2第1题.3":"2Q26","习题2.2第1.3":"2Q26","2.2习题1.3":"2Q26","2.2习题第1题.3":"2Q26","2.2.2(1)":"2Q27","2.2第2题(1)":"2Q27","2.2第2(1)":"2Q27","习题2.2.2(1)":"2Q27","习题2.2第2题(1)":"2Q27","习题2.2第2(1)":"2Q27","2.2习题2(1)":"2Q27","2.2习题第2题(1)":"2Q27","2.2.2.1":"2Q27","2.2第2题.1":"2Q27","2.2第2.1":"2Q27","习题2.2.2.1":"2Q27","习题2.2第2题.1":"2Q27","习题2.2第2.1":"2Q27","2.2习题2.1":"2Q27","2.2习题第2题.1":"2Q27","2.2.2":"2Q27","2.2第2题":"2Q27","2.2第2":"2Q27","习题2.2.2":"2Q27","习题2.2第2题":"2Q27","习题2.2第2":"2Q27","2.2习题2":"2Q27","2.2习题第2题":"2Q27","2.2.2(2)":"2Q28","2.2第2题(2)":"2Q28","2.2第2(2)":"2Q28","习题2.2.2(2)":"2Q28","习题2.2第2题(2)":"2Q28","习题2.2第2(2)":"2Q28","2.2习题2(2)":"2Q28","2.2习题第2题(2)":"2Q28","2.2.2.2":"2Q28","2.2第2题.2":"2Q28","2.2第2.2":"2Q28","习题2.2.2.2":"2Q28","习题2.2第2题.2":"2Q28","习题2.2第2.2":"2Q28","2.2习题2.2":"2Q28","2.2习题第2题.2":"2Q28","2.2.2(3)":"2Q29","2.2第2题(3)":"2Q29","2.2第2(3)":"2Q29","习题2.2.2(3)":"2Q29","习题2.2第2题(3)":"2Q29","习题2.2第2(3)":"2Q29","2.2习题2(3)":"2Q29","2.2习题第2题(3)":"2Q29","2.2.2.3":"2Q29","2.2第2题.3":"2Q29","2.2第2.3":"2Q29","习题2.2.2.3":"2Q29","习题2.2第2题.3":"2Q29","习题2.2第2.3":"2Q29","2.2习题2.3":"2Q29","2.2习题第2题.3":"2Q29","2.2.2(4)":"2Q30","2.2第2题(4)":"2Q30","2.2第2(4)":"2Q30","习题2.2.2(4)":"2Q30","习题2.2第2题(4)":"2Q30","习题2.2第2(4)":"2Q30","2.2习题2(4)":"2Q30","2.2习题第2题(4)":"2Q30","2.2.2.4":"2Q30","2.2第2题.4":"2Q30","2.2第2.4":"2Q30","习题2.2.2.4":"2Q30","习题2.2第2题.4":"2Q30","习题2.2第2.4":"2Q30","2.2习题2.4":"2Q30","2.2习题第2题.4":"2Q30","2.2.3":"2Q31","2.2第3题":"2Q31","2.2第3":"2Q31","习题2.2.3":"2Q31","习题2.2第3题":"2Q31","习题2.2第3":"2Q31","2.2习题3":"2Q31","2.2习题第3题":"2Q31","2.2.4":"2Q32","2.2第4题":"2Q32","2.2第4":"2Q32","习题2.2.4":"2Q32","习题2.2第4题":"2Q32","习题2.2第4":"2Q32","2.2习题4":"2Q32","2.2习题第4题":"2Q32","2.2.5":"2Q33","2.2第5题":"2Q33","2.2第5":"2Q33","习题2.2.5":"2Q33","习题2.2第5题":"2Q33","习题2.2第5":"2Q33","2.2习题5":"2Q33","2.2习题第5题":"2Q33","2.2.6":"2Q34","2.2第6题":"2Q34","2.2第6":"2Q34","习题2.2.6":"2Q34","习题2.2第6题":"2Q34","习题2.2第6":"2Q34","2.2习题6":"2Q34","2.2习题第6题":"2Q34","2.3":"2K12","行列式的性质":"2K12","2.3例1":"2E12","例2.3.1":"2E12","2.3例题1":"2E12","例题2.3.1":"2E12","2.3典型例1":"2E12","典型例2.3.1":"2E12","2.3例2":"2E13","例2.3.2":"2E13","2.3例题2":"2E13","例题2.3.2":"2E13","2.3典型例2":"2E13","典型例2.3.2":"2E13","2.3例3":"2E14","例2.3.3":"2E14","2.3例题3":"2E14","例题2.3.3":"2E14","2.3典型例3":"2E14","典型例2.3.3":"2E14","2.3例4":"2E15","例2.3.4":"2E15","2.3例题4":"2E15","例题2.3.4":"2E15","2.3典型例4":"2E15","典型例2.3.4":"2E15","2.3.1(1)":"2Q35","2.3第1题(1)":"2Q35","2.3第1(1)":"2Q35","习题2.3.1(1)":"2Q35","习题2.3第1题(1)":"2Q35","习题2.3第1(1)":"2Q35","2.3习题1(1)":"2Q35","2.3习题第1题(1)":"2Q35","习题2.3":"2Q35","2.3.1.1":"2Q35","2.3第1题.1":"2Q35","2.3第1.1":"2Q35","习题2.3.1.1":"2Q35","习题2.3第1题.1":"2Q35","习题2.3第1.1":"2Q35","2.3习题1.1":"2Q35","2.3习题第1题.1":"2Q35","2.3.1":"2Q35","2.3第1题":"2Q35","2.3第1":"2Q35","习题2.3.1":"2Q35","习题2.3第1题":"2Q35","习题2.3第1":"2Q35","2.3习题1":"2Q35","2.3习题第1题":"2Q35","2.3.1(2)":"2Q36","2.3第1题(2)":"2Q36","2.3第1(2)":"2Q36","习题2.3.1(2)":"2Q36","习题2.3第1题(2)":"2Q36","习题2.3第1(2)":"2Q36","2.3习题1(2)":"2Q36","2.3习题第1题(2)":"2Q36","2.3.1.2":"2Q36","2.3第1题.2":"2Q36","2.3第1.2":"2Q36","习题2.3.1.2":"2Q36","习题2.3第1题.2":"2Q36","习题2.3第1.2":"2Q36","2.3习题1.2":"2Q36","2.3习题第1题.2":"2Q36","2.3.1(3)":"2Q37","2.3第1题(3)":"2Q37","2.3第1(3)":"2Q37","习题2.3.1(3)":"2Q37","习题2.3第1题(3)":"2Q37","习题2.3第1(3)":"2Q37","2.3习题1(3)":"2Q37","2.3习题第1题(3)":"2Q37","2.3.1.3":"2Q37","2.3第1题.3":"2Q37","2.3第1.3":"2Q37","习题2.3.1.3":"2Q37","习题2.3第1题.3":"2Q37","习题2.3第1.3":"2Q37","2.3习题1.3":"2Q37","2.3习题第1题.3":"2Q37","2.3.1(4)":"2Q38","2.3第1题(4)":"2Q38","2.3第1(4)":"2Q38","习题2.3.1(4)":"2Q38","习题2.3第1题(4)":"2Q38","习题2.3第1(4)":"2Q38","2.3习题1(4)":"2Q38","2.3习题第1题(4)":"2Q38","2.3.1.4":"2Q38","2.3第1题.4":"2Q38","2.3第1.4":"2Q38","习题2.3.1.4":"2Q38","习题2.3第1题.4":"2Q38","习题2.3第1.4":"2Q38","2.3习题1.4":"2Q38","2.3习题第1题.4":"2Q38","2.3.2(1)":"2Q39","2.3第2题(1)":"2Q39","2.3第2(1)":"2Q39","习题2.3.2(1)":"2Q39","习题2.3第2题(1)":"2Q39","习题2.3第2(1)":"2Q39","2.3习题2(1)":"2Q39","2.3习题第2题(1)":"2Q39","2.3.2.1":"2Q39","2.3第2题.1":"2Q39","2.3第2.1":"2Q39","习题2.3.2.1":"2Q39","习题2.3第2题.1":"2Q39","习题2.3第2.1":"2Q39","2.3习题2.1":"2Q39","2.3习题第2题.1":"2Q39","2.3.2":"2Q39","2.3第2题":"2Q39","2.3第2":"2Q39","习题2.3.2":"2Q39","习题2.3第2题":"2Q39","习题2.3第2":"2Q39","2.3习题2":"2Q39","2.3习题第2题":"2Q39","2.3.2(2)":"2Q40","2.3第2题(2)":"2Q40","2.3第2(2)":"2Q40","习题2.3.2(2)":"2Q40","习题2.3第2题(2)":"2Q40","习题2.3第2(2)":"2Q40","2.3习题2(2)":"2Q40","2.3习题第2题(2)":"2Q40","2.3.2.2":"2Q40","2.3第2题.2":"2Q40","2.3第2.2":"2Q40","习题2.3.2.2":"2Q40","习题2.3第2题.2":"2Q40","习题2.3第2.2":"2Q40","2.3习题2.2":"2Q40","2.3习题第2题.2":"2Q40","2.3.3(1)":"2Q41","2.3第3题(1)":"2Q41","2.3第3(1)":"2Q41","习题2.3.3(1)":"2Q41","习题2.3第3题(1)":"2Q41","习题2.3第3(1)":"2Q41","2.3习题3(1)":"2Q41","2.3习题第3题(1)":"2Q41","2.3.3.1":"2Q41","2.3第3题.1":"2Q41","2.3第3.1":"2Q41","习题2.3.3.1":"2Q41","习题2.3第3题.1":"2Q41","习题2.3第3.1":"2Q41","2.3习题3.1":"2Q41","2.3习题第3题.1":"2Q41","2.3.3":"2Q41","2.3第3题":"2Q41","2.3第3":"2Q41","习题2.3.3":"2Q41","习题2.3第3题":"2Q41","习题2.3第3":"2Q41","2.3习题3":"2Q41","2.3习题第3题":"2Q41","2.3.3(2)":"2Q42","2.3第3题(2)":"2Q42","2.3第3(2)":"2Q42","习题2.3.3(2)":"2Q42","习题2.3第3题(2)":"2Q42","习题2.3第3(2)":"2Q42","2.3习题3(2)":"2Q42","2.3习题第3题(2)":"2Q42","2.3.3.2":"2Q42","2.3第3题.2":"2Q42","2.3第3.2":"2Q42","习题2.3.3.2":"2Q42","习题2.3第3题.2":"2Q42","习题2.3第3.2":"2Q42","2.3习题3.2":"2Q42","2.3习题第3题.2":"2Q42","2.3.4(1)":"2Q43","2.3第4题(1)":"2Q43","2.3第4(1)":"2Q43","习题2.3.4(1)":"2Q43","习题2.3第4题(1)":"2Q43","习题2.3第4(1)":"2Q43","2.3习题4(1)":"2Q43","2.3习题第4题(1)":"2Q43","2.3.4.1":"2Q43","2.3第4题.1":"2Q43","2.3第4.1":"2Q43","习题2.3.4.1":"2Q43","习题2.3第4题.1":"2Q43","习题2.3第4.1":"2Q43","2.3习题4.1":"2Q43","2.3习题第4题.1":"2Q43","2.3.4":"2Q43","2.3第4题":"2Q43","2.3第4":"2Q43","习题2.3.4":"2Q43","习题2.3第4题":"2Q43","习题2.3第4":"2Q43","2.3习题4":"2Q43","2.3习题第4题":"2Q43","2.3.4(2)":"2Q44","2.3第4题(2)":"2Q44","2.3第4(2)":"2Q44","习题2.3.4(2)":"2Q44","习题2.3第4题(2)":"2Q44","习题2.3第4(2)":"2Q44","2.3习题4(2)":"2Q44","2.3习题第4题(2)":"2Q44","2.3.4.2":"2Q44","2.3第4题.2":"2Q44","2.3第4.2":"2Q44","习题2.3.4.2":"2Q44","习题2.3第4题.2":"2Q44","习题2.3第4.2":"2Q44","2.3习题4.2":"2Q44","2.3习题第4题.2":"2Q44","2.3.4(3)":"2Q45","2.3第4题(3)":"2Q45","2.3第4(3)":"2Q45","习题2.3.4(3)":"2Q45","习题2.3第4题(3)":"2Q45","习题2.3第4(3)":"2Q45","2.3习题4(3)":"2Q45","2.3习题第4题(3)":"2Q45","2.3.4.3":"2Q45","2.3第4题.3":"2Q45","2.3第4.3":"2Q45","习题2.3.4.3":"2Q45","习题2.3第4题.3":"2Q45","习题2.3第4.3":"2Q45","2.3习题4.3":"2Q45","2.3习题第4题.3":"2Q45","2.3.4(4)":"2Q46","2.3第4题(4)":"2Q46","2.3第4(4)":"2Q46","习题2.3.4(4)":"2Q46","习题2.3第4题(4)":"2Q46","习题2.3第4(4)":"2Q46","2.3习题4(4)":"2Q46","2.3习题第4题(4)":"2Q46","2.3.4.4":"2Q46","2.3第4题.4":"2Q46","2.3第4.4":"2Q46","习题2.3.4.4":"2Q46","习题2.3第4题.4":"2Q46","习题2.3第4.4":"2Q46","2.3习题4.4":"2Q46","2.3习题第4题.4":"2Q46","2.4":"2K20","按一行或一列展开":"2K20","第4节":"2K20","第四节":"2K20","2.4例1":"2E16","例2.4.1":"2E16","2.4例题1":"2E16","例题2.4.1":"2E16","2.4典型例1":"2E16","典型例2.4.1":"2E16","2.4例2":"2E17","例2.4.2":"2E17","2.4例题2":"2E17","例题2.4.2":"2E17","2.4典型例2":"2E17","典型例2.4.2":"2E17","2.4例3":"2E18","例2.4.3":"2E18","2.4例题3":"2E18","例题2.4.3":"2E18","2.4典型例3":"2E18","典型例2.4.3":"2E18","2.4例4":"2E19","例2.4.4":"2E19","2.4例题4":"2E19","例题2.4.4":"2E19","2.4典型例4":"2E19","典型例2.4.4":"2E19","2.4例5":"2E20","例2.4.5":"2E20","2.4例题5":"2E20","例题2.4.5":"2E20","2.4典型例5":"2E20","典型例2.4.5":"2E20","2.4例6":"2E21","例2.4.6":"2E21","2.4例题6":"2E21","例题2.4.6":"2E21","2.4典型例6":"2E21","典型例2.4.6":"2E21","2.4例7":"2E22","例2.4.7":"2E22","2.4例题7":"2E22","例题2.4.7":"2E22","2.4典型例7":"2E22","典型例2.4.7":"2E22","2.4例8":"2E23","例2.4.8":"2E23","2.4例题8":"2E23","例题2.4.8":"2E23","2.4典型例8":"2E23","典型例2.4.8":"2E23","2.4例9":"2E24","例2.4.9":"2E24","2.4例题9":"2E24","例题2.4.9":"2E24","2.4典型例9":"2E24","典型例2.4.9":"2E24","2.4例10":"2E25","例2.4.10":"2E25","2.4例题10":"2E25","例题2.4.10":"2E25","2.4典型例10":"2E25","典型例2.4.10":"2E25","2.4例11":"2E26","例2.4.11":"2E26","2.4例题11":"2E26","例题2.4.11":"2E26","2.4典型例11":"2E26","典型例2.4.11":"2E26","2.4例12":"2E27","例2.4.12":"2E27","2.4例题12":"2E27","例题2.4.12":"2E27","2.4典型例12":"2E27","典型例2.4.12":"2E27","2.4例13":"2E28","例2.4.13":"2E28","2.4例题13":"2E28","例题2.4.13":"2E28","2.4典型例13":"2E28","典型例2.4.13":"2E28","2.4.1(1)":"2Q47","2.4第1题(1)":"2Q47","2.4第1(1)":"2Q47","习题2.4.1(1)":"2Q47","习题2.4第1题(1)":"2Q47","习题2.4第1(1)":"2Q47","2.4习题1(1)":"2Q47","2.4习题第1题(1)":"2Q47","习题2.4":"2Q47","2.4.1.1":"2Q47","2.4第1题.1":"2Q47","2.4第1.1":"2Q47","习题2.4.1.1":"2Q47","习题2.4第1题.1":"2Q47","习题2.4第1.1":"2Q47","2.4习题1.1":"2Q47","2.4习题第1题.1":"2Q47","2.4.1":"2Q47","2.4第1题":"2Q47","2.4第1":"2Q47","习题2.4.1":"2Q47","习题2.4第1题":"2Q47","习题2.4第1":"2Q47","2.4习题1":"2Q47","2.4习题第1题":"2Q47","2.4.1(2)":"2Q48","2.4第1题(2)":"2Q48","2.4第1(2)":"2Q48","习题2.4.1(2)":"2Q48","习题2.4第1题(2)":"2Q48","习题2.4第1(2)":"2Q48","2.4习题1(2)":"2Q48","2.4习题第1题(2)":"2Q48","2.4.1.2":"2Q48","2.4第1题.2":"2Q48","2.4第1.2":"2Q48","习题2.4.1.2":"2Q48","习题2.4第1题.2":"2Q48","习题2.4第1.2":"2Q48","2.4习题1.2":"2Q48","2.4习题第1题.2":"2Q48","2.4.1(3)":"2Q49","2.4第1题(3)":"2Q49","2.4第1(3)":"2Q49","习题2.4.1(3)":"2Q49","习题2.4第1题(3)":"2Q49","习题2.4第1(3)":"2Q49","2.4习题1(3)":"2Q49","2.4习题第1题(3)":"2Q49","2.4.1.3":"2Q49","2.4第1题.3":"2Q49","2.4第1.3":"2Q49","习题2.4.1.3":"2Q49","习题2.4第1题.3":"2Q49","习题2.4第1.3":"2Q49","2.4习题1.3":"2Q49","2.4习题第1题.3":"2Q49","2.4.1(4)":"2Q50","2.4第1题(4)":"2Q50","2.4第1(4)":"2Q50","习题2.4.1(4)":"2Q50","习题2.4第1题(4)":"2Q50","习题2.4第1(4)":"2Q50","2.4习题1(4)":"2Q50","2.4习题第1题(4)":"2Q50","2.4.1.4":"2Q50","2.4第1题.4":"2Q50","2.4第1.4":"2Q50","习题2.4.1.4":"2Q50","习题2.4第1题.4":"2Q50","习题2.4第1.4":"2Q50","2.4习题1.4":"2Q50","2.4习题第1题.4":"2Q50","2.4.2":"2Q51","2.4第2题":"2Q51","2.4第2":"2Q51","习题2.4.2":"2Q51","习题2.4第2题":"2Q51","习题2.4第2":"2Q51","2.4习题2":"2Q51","2.4习题第2题":"2Q51","2.4.3":"2Q52","2.4第3题":"2Q52","2.4第3":"2Q52","习题2.4.3":"2Q52","习题2.4第3题":"2Q52","习题2.4第3":"2Q52","2.4习题3":"2Q52","2.4习题第3题":"2Q52","2.4.4":"2Q53","2.4第4题":"2Q53","2.4第4":"2Q53","习题2.4.4":"2Q53","习题2.4第4题":"2Q53","习题2.4第4":"2Q53","2.4习题4":"2Q53","2.4习题第4题":"2Q53","2.4.5":"2Q54","2.4第5题":"2Q54","2.4第5":"2Q54","习题2.4.5":"2Q54","习题2.4第5题":"2Q54","习题2.4第5":"2Q54","2.4习题5":"2Q54","2.4习题第5题":"2Q54","2.4.6":"2Q55","2.4第6题":"2Q55","2.4第6":"2Q55","习题2.4.6":"2Q55","习题2.4第6题":"2Q55","习题2.4第6":"2Q55","2.4习题6":"2Q55","2.4习题第6题":"2Q55","2.4.7":"2Q56","2.4第7题":"2Q56","2.4第7":"2Q56","习题2.4.7":"2Q56","习题2.4第7题":"2Q56","习题2.4第7":"2Q56","2.4习题7":"2Q56","2.4习题第7题":"2Q56","2.4.8":"2Q57","2.4第8题":"2Q57","2.4第8":"2Q57","习题2.4.8":"2Q57","习题2.4第8题":"2Q57","习题2.4第8":"2Q57","2.4习题8":"2Q57","2.4习题第8题":"2Q57","2.4.9(1)":"2Q58","2.4第9题(1)":"2Q58","2.4第9(1)":"2Q58","习题2.4.9(1)":"2Q58","习题2.4第9题(1)":"2Q58","习题2.4第9(1)":"2Q58","2.4习题9(1)":"2Q58","2.4习题第9题(1)":"2Q58","2.4.9.1":"2Q58","2.4第9题.1":"2Q58","2.4第9.1":"2Q58","习题2.4.9.1":"2Q58","习题2.4第9题.1":"2Q58","习题2.4第9.1":"2Q58","2.4习题9.1":"2Q58","2.4习题第9题.1":"2Q58","2.4.9":"2Q58","2.4第9题":"2Q58","2.4第9":"2Q58","习题2.4.9":"2Q58","习题2.4第9题":"2Q58","习题2.4第9":"2Q58","2.4习题9":"2Q58","2.4习题第9题":"2Q58","2.4.9(2)":"2Q59","2.4第9题(2)":"2Q59","2.4第9(2)":"2Q59","习题2.4.9(2)":"2Q59","习题2.4第9题(2)":"2Q59","习题2.4第9(2)":"2Q59","2.4习题9(2)":"2Q59","2.4习题第9题(2)":"2Q59","2.4.9.2":"2Q59","2.4第9题.2":"2Q59","2.4第9.2":"2Q59","习题2.4.9.2":"2Q59","习题2.4第9题.2":"2Q59","习题2.4第9.2":"2Q59","2.4习题9.2":"2Q59","2.4习题第9题.2":"2Q59","2.4.10":"2Q60","2.4第10题":"2Q60","2.4第10":"2Q60","习题2.4.10":"2Q60","习题2.4第10题":"2Q60","习题2.4第10":"2Q60","2.4习题10":"2Q60","2.4习题第10题":"2Q60","2.4.11":"2Q61","2.4第11题":"2Q61","2.4第11":"2Q61","习题2.4.11":"2Q61","习题2.4第11题":"2Q61","习题2.4第11":"2Q61","2.4习题11":"2Q61","2.4习题第11题":"2Q61","2.4.12":"2Q62","2.4第12题":"2Q62","2.4第12":"2Q62","习题2.4.12":"2Q62","习题2.4第12题":"2Q62","习题2.4第12":"2Q62","2.4习题12":"2Q62","2.4习题第12题":"2Q62","2.4.13":"2Q63","2.4第13题":"2Q63","2.4第13":"2Q63","习题2.4.13":"2Q63","习题2.4第13题":"2Q63","习题2.4第13":"2Q63","2.4习题13":"2Q63","2.4习题第13题":"2Q63","2.4.14":"2Q64","2.4第14题":"2Q64","2.4第14":"2Q64","习题2.4.14":"2Q64","习题2.4第14题":"2Q64","习题2.4第14":"2Q64","2.4习题14":"2Q64","2.4习题第14题":"2Q64","2.4.15":"2Q65","2.4第15题":"2Q65","2.4第15":"2Q65","习题2.4.15":"2Q65","习题2.4第15题":"2Q65","习题2.4第15":"2Q65","2.4习题15":"2Q65","2.4习题第15题":"2Q65","2.4.16(1)":"2Q66","2.4第16题(1)":"2Q66","2.4第16(1)":"2Q66","习题2.4.16(1)":"2Q66","习题2.4第16题(1)":"2Q66","习题2.4第16(1)":"2Q66","2.4习题16(1)":"2Q66","2.4习题第16题(1)":"2Q66","2.4.16.1":"2Q66","2.4第16题.1":"2Q66","2.4第16.1":"2Q66","习题2.4.16.1":"2Q66","习题2.4第16题.1":"2Q66","习题2.4第16.1":"2Q66","2.4习题16.1":"2Q66","2.4习题第16题.1":"2Q66","2.4.16":"2Q66","2.4第16题":"2Q66","2.4第16":"2Q66","习题2.4.16":"2Q66","习题2.4第16题":"2Q66","习题2.4第16":"2Q66","2.4习题16":"2Q66","2.4习题第16题":"2Q66","2.4.16(2)":"2Q67","2.4第16题(2)":"2Q67","2.4第16(2)":"2Q67","习题2.4.16(2)":"2Q67","习题2.4第16题(2)":"2Q67","习题2.4第16(2)":"2Q67","2.4习题16(2)":"2Q67","2.4习题第16题(2)":"2Q67","2.4.16.2":"2Q67","2.4第16题.2":"2Q67","2.4第16.2":"2Q67","习题2.4.16.2":"2Q67","习题2.4第16题.2":"2Q67","习题2.4第16.2":"2Q67","2.4习题16.2":"2Q67","2.4习题第16题.2":"2Q67","2.4.17":"2Q68","2.4第17题":"2Q68","2.4第17":"2Q68","习题2.4.17":"2Q68","习题2.4第17题":"2Q68","习题2.4第17":"2Q68","2.4习题17":"2Q68","2.4习题第17题":"2Q68","2.4.18":"2Q69","2.4第18题":"2Q69","2.4第18":"2Q69","习题2.4.18":"2Q69","习题2.4第18题":"2Q69","习题2.4第18":"2Q69","2.4习题18":"2Q69","2.4习题第18题":"2Q69","2.4.19":"2Q70","2.4第19题":"2Q70","2.4第19":"2Q70","习题2.4.19":"2Q70","习题2.4第19题":"2Q70","习题2.4第19":"2Q70","2.4习题19":"2Q70","2.4习题第19题":"2Q70","2.5":"2K29","克拉默法则":"2K29","第5节":"2K29","第五节":"2K29","2.5例1":"2E29","例2.5.1":"2E29","2.5例题1":"2E29","例题2.5.1":"2E29","2.5典型例1":"2E29","典型例2.5.1":"2E29","2.5例2":"2E30","例2.5.2":"2E30","2.5例题2":"2E30","例题2.5.2":"2E30","2.5典型例2":"2E30","典型例2.5.2":"2E30","2.5例3":"2E31","例2.5.3":"2E31","2.5例题3":"2E31","例题2.5.3":"2E31","2.5典型例3":"2E31","典型例2.5.3":"2E31","2.5.1":"2Q71","2.5第1题":"2Q71","2.5第1":"2Q71","习题2.5.1":"2Q71","习题2.5第1题":"2Q71","习题2.5第1":"2Q71","2.5习题1":"2Q71","2.5习题第1题":"2Q71","习题2.5":"2Q71","2.5.2":"2Q72","2.5第2题":"2Q72","2.5第2":"2Q72","习题2.5.2":"2Q72","习题2.5第2题":"2Q72","习题2.5第2":"2Q72","2.5习题2":"2Q72","2.5习题第2题":"2Q72","2.5.3":"2Q73","2.5第3题":"2Q73","2.5第3":"2Q73","习题2.5.3":"2Q73","习题2.5第3题":"2Q73","习题2.5第3":"2Q73","2.5习题3":"2Q73","2.5习题第3题":"2Q73","2.5.4":"2Q74","2.5第4题":"2Q74","2.5第4":"2Q74","习题2.5.4":"2Q74","习题2.5第4题":"2Q74","习题2.5第4":"2Q74","2.5习题4":"2Q74","2.5习题第4题":"2Q74","2.5.5":"2Q75","2.5第5题":"2Q75","2.5第5":"2Q75","习题2.5.5":"2Q75","习题2.5第5题":"2Q75","习题2.5第5":"2Q75","2.5习题5":"2Q75","2.5习题第5题":"2Q75","2.5.6":"2Q76","2.5第6题":"2Q76","2.5第6":"2Q76","习题2.5.6":"2Q76","习题2.5第6题":"2Q76","习题2.5第6":"2Q76","2.5习题6":"2Q76","2.5习题第6题":"2Q76","2.6":"2K36","按多行或多列展开":"2K36","第6节":"2K36","第六节":"2K36","2.6例1":"2E32","例2.6.1":"2E32","2.6例题1":"2E32","例题2.6.1":"2E32","2.6典型例1":"2E32","典型例2.6.1":"2E32","2.6例2":"2E33","例2.6.2":"2E33","2.6例题2":"2E33","例题2.6.2":"2E33","2.6典型例2":"2E33","典型例2.6.2":"2E33","2.6例3":"2E34","例2.6.3":"2E34","2.6例题3":"2E34","例题2.6.3":"2E34","2.6典型例3":"2E34","典型例2.6.3":"2E34","2.6.1":"2Q77","2.6第1题":"2Q77","2.6第1":"2Q77","习题2.6.1":"2Q77","习题2.6第1题":"2Q77","习题2.6第1":"2Q77","2.6习题1":"2Q77","2.6习题第1题":"2Q77","习题2.6":"2Q77","2.6.2":"2Q78","2.6第2题":"2Q78","2.6第2":"2Q78","习题2.6.2":"2Q78","习题2.6第2题":"2Q78","习题2.6第2":"2Q78","2.6习题2":"2Q78","2.6习题第2题":"2Q78","2.6.3(1)":"2Q79","2.6第3题(1)":"2Q79","2.6第3(1)":"2Q79","习题2.6.3(1)":"2Q79","习题2.6第3题(1)":"2Q79","习题2.6第3(1)":"2Q79","2.6习题3(1)":"2Q79","2.6习题第3题(1)":"2Q79","2.6.3.1":"2Q79","2.6第3题.1":"2Q79","2.6第3.1":"2Q79","习题2.6.3.1":"2Q79","习题2.6第3题.1":"2Q79","习题2.6第3.1":"2Q79","2.6习题3.1":"2Q79","2.6习题第3题.1":"2Q79","2.6.3":"2Q79","2.6第3题":"2Q79","2.6第3":"2Q79","习题2.6.3":"2Q79","习题2.6第3题":"2Q79","习题2.6第3":"2Q79","2.6习题3":"2Q79","2.6习题第3题":"2Q79","2.6.3(2)":"2Q80","2.6第3题(2)":"2Q80","2.6第3(2)":"2Q80","习题2.6.3(2)":"2Q80","习题2.6第3题(2)":"2Q80","习题2.6第3(2)":"2Q80","2.6习题3(2)":"2Q80","2.6习题第3题(2)":"2Q80","2.6.3.2":"2Q80","2.6第3题.2":"2Q80","2.6第3.2":"2Q80","习题2.6.3.2":"2Q80","习题2.6第3题.2":"2Q80","习题2.6第3.2":"2Q80","2.6习题3.2":"2Q80","2.6习题第3题.2":"2Q80","补充题二":"2Q81","补充题二1(1)":"2Q81","补充题二第1题(1)":"2Q81","补充题二.1(1)":"2Q81","补充题二1.1":"2Q81","补充题二第1题.1":"2Q81","补充题二.1.1":"2Q81","补充题二1":"2Q81","补充题二第1题":"2Q81","补充题二.1":"2Q81","补充题21(1)":"2Q81","补充题2第1题(1)":"2Q81","补充题2.1(1)":"2Q81","补充题21.1":"2Q81","补充题2第1题.1":"2Q81","补充题2.1.1":"2Q81","补充题21":"2Q81","补充题2第1题":"2Q81","补充题2.1":"2Q81","第二章补充题":"2Q81","第二章补充题1(1)":"2Q81","第二章补充题第1题(1)":"2Q81","第二章补充题.1(1)":"2Q81","第二章补充题1.1":"2Q81","第二章补充题第1题.1":"2Q81","第二章补充题.1.1":"2Q81","第二章补充题1":"2Q81","第二章补充题第1题":"2Q81","第二章补充题.1":"2Q81","行列式补充题":"2Q81","行列式补充题1(1)":"2Q81","行列式补充题第1题(1)":"2Q81","行列式补充题.1(1)":"2Q81","行列式补充题1.1":"2Q81","行列式补充题第1题.1":"2Q81","行列式补充题.1.1":"2Q81","行列式补充题1":"2Q81","行列式补充题第1题":"2Q81","行列式补充题.1":"2Q81","补充题二1(2)":"2Q82","补充题二第1题(2)":"2Q82","补充题二.1(2)":"2Q82","补充题二1.2":"2Q82","补充题二第1题.2":"2Q82","补充题二.1.2":"2Q82","补充题21(2)":"2Q82","补充题2第1题(2)":"2Q82","补充题2.1(2)":"2Q82","补充题21.2":"2Q82","补充题2第1题.2":"2Q82","补充题2.1.2":"2Q82","第二章补充题1(2)":"2Q82","第二章补充题第1题(2)":"2Q82","第二章补充题.1(2)":"2Q82","第二章补充题1.2":"2Q82","第二章补充题第1题.2":"2Q82","第二章补充题.1.2":"2Q82","行列式补充题1(2)":"2Q82","行列式补充题第1题(2)":"2Q82","行列式补充题.1(2)":"2Q82","行列式补充题1.2":"2Q82","行列式补充题第1题.2":"2Q82","行列式补充题.1.2":"2Q82","补充题二2":"2Q83","补充题二第2题":"2Q83","补充题二.2":"2Q83","补充题22":"2Q83","补充题2第2题":"2Q83","补充题2.2":"2Q83","第二章补充题2":"2Q83","第二章补充题第2题":"2Q83","第二章补充题.2":"2Q83","行列式补充题2":"2Q83","行列式补充题第2题":"2Q83","行列式补充题.2":"2Q83","补充题二3":"2Q84","补充题二第3题":"2Q84","补充题二.3":"2Q84","补充题23":"2Q84","补充题2第3题":"2Q84","补充题2.3":"2Q84","第二章补充题3":"2Q84","第二章补充题第3题":"2Q84","第二章补充题.3":"2Q84","行列式补充题3":"2Q84","行列式补充题第3题":"2Q84","行列式补充题.3":"2Q84","补充题二4":"2Q85","补充题二第4题":"2Q85","补充题二.4":"2Q85","补充题24":"2Q85","补充题2第4题":"2Q85","补充题2.4":"2Q85","第二章补充题4":"2Q85","第二章补充题第4题":"2Q85","第二章补充题.4":"2Q85","行列式补充题4":"2Q85","行列式补充题第4题":"2Q85","行列式补充题.4":"2Q85","补充题二5":"2Q86","补充题二第5题":"2Q86","补充题二.5":"2Q86","补充题25":"2Q86","补充题2第5题":"2Q86","补充题2.5":"2Q86","第二章补充题5":"2Q86","第二章补充题第5题":"2Q86","第二章补充题.5":"2Q86","行列式补充题5":"2Q86","行列式补充题第5题":"2Q86","行列式补充题.5":"2Q86","补充题二6":"2Q87","补充题二第6题":"2Q87","补充题二.6":"2Q87","补充题26":"2Q87","补充题2第6题":"2Q87","补充题2.6":"2Q87","第二章补充题6":"2Q87","第二章补充题第6题":"2Q87","第二章补充题.6":"2Q87","行列式补充题6":"2Q87","行列式补充题第6题":"2Q87","行列式补充题.6":"2Q87","补充题二7":"2Q88","补充题二第7题":"2Q88","补充题二.7":"2Q88","补充题27":"2Q88","补充题2第7题":"2Q88","补充题2.7":"2Q88","第二章补充题7":"2Q88","第二章补充题第7题":"2Q88","第二章补充题.7":"2Q88","行列式补充题7":"2Q88","行列式补充题第7题":"2Q88","行列式补充题.7":"2Q88","补充题二8(1)":"2Q89","补充题二第8题(1)":"2Q89","补充题二.8(1)":"2Q89","补充题二8.1":"2Q89","补充题二第8题.1":"2Q89","补充题二.8.1":"2Q89","补充题二8":"2Q89","补充题二第8题":"2Q89","补充题二.8":"2Q89","补充题28(1)":"2Q89","补充题2第8题(1)":"2Q89","补充题2.8(1)":"2Q89","补充题28.1":"2Q89","补充题2第8题.1":"2Q89","补充题2.8.1":"2Q89","补充题28":"2Q89","补充题2第8题":"2Q89","补充题2.8":"2Q89","第二章补充题8(1)":"2Q89","第二章补充题第8题(1)":"2Q89","第二章补充题.8(1)":"2Q89","第二章补充题8.1":"2Q89","第二章补充题第8题.1":"2Q89","第二章补充题.8.1":"2Q89","第二章补充题8":"2Q89","第二章补充题第8题":"2Q89","第二章补充题.8":"2Q89","行列式补充题8(1)":"2Q89","行列式补充题第8题(1)":"2Q89","行列式补充题.8(1)":"2Q89","行列式补充题8.1":"2Q89","行列式补充题第8题.1":"2Q89","行列式补充题.8.1":"2Q89","行列式补充题8":"2Q89","行列式补充题第8题":"2Q89","行列式补充题.8":"2Q89","补充题二8(2)":"2Q90","补充题二第8题(2)":"2Q90","补充题二.8(2)":"2Q90","补充题二8.2":"2Q90","补充题二第8题.2":"2Q90","补充题二.8.2":"2Q90","补充题28(2)":"2Q90","补充题2第8题(2)":"2Q90","补充题2.8(2)":"2Q90","补充题28.2":"2Q90","补充题2第8题.2":"2Q90","补充题2.8.2":"2Q90","第二章补充题8(2)":"2Q90","第二章补充题第8题(2)":"2Q90","第二章补充题.8(2)":"2Q90","第二章补充题8.2":"2Q90","第二章补充题第8题.2":"2Q90","第二章补充题.8.2":"2Q90","行列式补充题8(2)":"2Q90","行列式补充题第8题(2)":"2Q90","行列式补充题.8(2)":"2Q90","行列式补充题8.2":"2Q90","行列式补充题第8题.2":"2Q90","行列式补充题.8.2":"2Q90","补充题二9":"2Q91","补充题二第9题":"2Q91","补充题二.9":"2Q91","补充题29":"2Q91","补充题2第9题":"2Q91","补充题2.9":"2Q91","第二章补充题9":"2Q91","第二章补充题第9题":"2Q91","第二章补充题.9":"2Q91","行列式补充题9":"2Q91","行列式补充题第9题":"2Q91","行列式补充题.9":"2Q91","补充题二10":"2Q92","补充题二第10题":"2Q92","补充题二.10":"2Q92","补充题210":"2Q92","补充题2第10题":"2Q92","补充题2.10":"2Q92","第二章补充题10":"2Q92","第二章补充题第10题":"2Q92","第二章补充题.10":"2Q92","行列式补充题10":"2Q92","行列式补充题第10题":"2Q92","行列式补充题.10":"2Q92","补充题二11":"2Q93","补充题二第11题":"2Q93","补充题二.11":"2Q93","补充题211":"2Q93","补充题2第11题":"2Q93","补充题2.11":"2Q93","第二章补充题11":"2Q93","第二章补充题第11题":"2Q93","第二章补充题.11":"2Q93","行列式补充题11":"2Q93","行列式补充题第11题":"2Q93","行列式补充题.11":"2Q93","补充题二12":"2Q94","补充题二第12题":"2Q94","补充题二.12":"2Q94","补充题212":"2Q94","补充题2第12题":"2Q94","补充题2.12":"2Q94","第二章补充题12":"2Q94","第二章补充题第12题":"2Q94","第二章补充题.12":"2Q94","行列式补充题12":"2Q94","行列式补充题第12题":"2Q94","行列式补充题.12":"2Q94","补充题二13":"2Q95","补充题二第13题":"2Q95","补充题二.13":"2Q95","补充题213":"2Q95","补充题2第13题":"2Q95","补充题2.13":"2Q95","第二章补充题13":"2Q95","第二章补充题第13题":"2Q95","第二章补充题.13":"2Q95","行列式补充题13":"2Q95","行列式补充题第13题":"2Q95","行列式补充题.13":"2Q95","补充题二14":"2Q96","补充题二第14题":"2Q96","补充题二.14":"2Q96","补充题214":"2Q96","补充题2第14题":"2Q96","补充题2.14":"2Q96","第二章补充题14":"2Q96","第二章补充题第14题":"2Q96","第二章补充题.14":"2Q96","行列式补充题14":"2Q96","行列式补充题第14题":"2Q96","行列式补充题.14":"2Q96","补充题二15":"2Q97","补充题二第15题":"2Q97","补充题二.15":"2Q97","补充题215":"2Q97","补充题2第15题":"2Q97","补充题2.15":"2Q97","第二章补充题15":"2Q97","第二章补充题第15题":"2Q97","第二章补充题.15":"2Q97","行列式补充题15":"2Q97","行列式补充题第15题":"2Q97","行列式补充题.15":"2Q97","补充题二16":"2Q98","补充题二第16题":"2Q98","补充题二.16":"2Q98","补充题216":"2Q98","补充题2第16题":"2Q98","补充题2.16":"2Q98","第二章补充题16":"2Q98","第二章补充题第16题":"2Q98","第二章补充题.16":"2Q98","行列式补充题16":"2Q98","行列式补充题第16题":"2Q98","行列式补充题.16":"2Q98","第二章":"2K1","第2章":"2K1","行列式":"2K1","第二章行列式":"2K1","行列式的应用":"2Q89","斐波那契":"2Q89","行列式求导":"2Q91","插值":"2Q98","三对角":"2Q94","克拉默":"2K29","克拉马":"2K29","拉普拉斯":"2K36","范德蒙德":"2K25","范德蒙":"2K25","逆序数":"2K4","第二章第一节":"2K1","第2章第一节":"2K1","行列式第一节":"2K1","第二章行列式第一节":"2K1","第二章第1节":"2K1","第2章第1节":"2K1","行列式第1节":"2K1","第二章行列式第1节":"2K1","第二章第二节":"2K7","第2章第二节":"2K7","行列式第二节":"2K7","第二章行列式第二节":"2K7","第二章第2节":"2K7","第2章第2节":"2K7","行列式第2节":"2K7","第二章行列式第2节":"2K7","第二章第三节":"2K12","第2章第三节":"2K12","行列式第三节":"2K12","第二章行列式第三节":"2K12","第二章第3节":"2K12","第2章第3节":"2K12","行列式第3节":"2K12","第二章行列式第3节":"2K12","第2章补充题2":"2Q81","第二章行列式补充题2":"2Q81"}:{"2.1":"2K1","n元排列":"2K1","2.1例1":"2E1","例2.1.1":"2E1","2.1例题1":"2E1","例题2.1.1":"2E1","2.1典型例1":"2E1","典型例2.1.1":"2E1","2.1例2":"2E2","例2.1.2":"2E2","2.1例题2":"2E2","例题2.1.2":"2E2","2.1典型例2":"2E2","典型例2.1.2":"2E2","2.1例3":"2E3","例2.1.3":"2E3","2.1例题3":"2E3","例题2.1.3":"2E3","2.1典型例3":"2E3","典型例2.1.3":"2E3","2.1例4":"2E4","例2.1.4":"2E4","2.1例题4":"2E4","例题2.1.4":"2E4","2.1典型例4":"2E4","典型例2.1.4":"2E4","2.1例5":"2E5","例2.1.5":"2E5","2.1例题5":"2E5","例题2.1.5":"2E5","2.1典型例5":"2E5","典型例2.1.5":"2E5","2.1例6":"2E6","例2.1.6":"2E6","2.1例题6":"2E6","例题2.1.6":"2E6","2.1典型例6":"2E6","典型例2.1.6":"2E6","2.1.1(1)":"2Q1","2.1第1题(1)":"2Q1","2.1第1(1)":"2Q1","习题2.1.1(1)":"2Q1","习题2.1第1题(1)":"2Q1","习题2.1第1(1)":"2Q1","2.1习题1(1)":"2Q1","2.1习题第1题(1)":"2Q1","习题2.1":"2Q1","2.1.1.1":"2Q1","2.1第1题.1":"2Q1","2.1第1.1":"2Q1","习题2.1.1.1":"2Q1","习题2.1第1题.1":"2Q1","习题2.1第1.1":"2Q1","2.1习题1.1":"2Q1","2.1习题第1题.1":"2Q1","2.1.1":"2Q1","2.1第1题":"2Q1","2.1第1":"2Q1","习题2.1.1":"2Q1","习题2.1第1题":"2Q1","习题2.1第1":"2Q1","2.1习题1":"2Q1","2.1习题第1题":"2Q1","2.1.1(2)":"2Q2","2.1第1题(2)":"2Q2","2.1第1(2)":"2Q2","习题2.1.1(2)":"2Q2","习题2.1第1题(2)":"2Q2","习题2.1第1(2)":"2Q2","2.1习题1(2)":"2Q2","2.1习题第1题(2)":"2Q2","2.1.1.2":"2Q2","2.1第1题.2":"2Q2","2.1第1.2":"2Q2","习题2.1.1.2":"2Q2","习题2.1第1题.2":"2Q2","习题2.1第1.2":"2Q2","2.1习题1.2":"2Q2","2.1习题第1题.2":"2Q2","2.1.1(3)":"2Q3","2.1第1题(3)":"2Q3","2.1第1(3)":"2Q3","习题2.1.1(3)":"2Q3","习题2.1第1题(3)":"2Q3","习题2.1第1(3)":"2Q3","2.1习题1(3)":"2Q3","2.1习题第1题(3)":"2Q3","2.1.1.3":"2Q3","2.1第1题.3":"2Q3","2.1第1.3":"2Q3","习题2.1.1.3":"2Q3","习题2.1第1题.3":"2Q3","习题2.1第1.3":"2Q3","2.1习题1.3":"2Q3","2.1习题第1题.3":"2Q3","2.1.1(4)":"2Q4","2.1第1题(4)":"2Q4","2.1第1(4)":"2Q4","习题2.1.1(4)":"2Q4","习题2.1第1题(4)":"2Q4","习题2.1第1(4)":"2Q4","2.1习题1(4)":"2Q4","2.1习题第1题(4)":"2Q4","2.1.1.4":"2Q4","2.1第1题.4":"2Q4","2.1第1.4":"2Q4","习题2.1.1.4":"2Q4","习题2.1第1题.4":"2Q4","习题2.1第1.4":"2Q4","2.1习题1.4":"2Q4","2.1习题第1题.4":"2Q4","2.1.1(5)":"2Q5","2.1第1题(5)":"2Q5","2.1第1(5)":"2Q5","习题2.1.1(5)":"2Q5","习题2.1第1题(5)":"2Q5","习题2.1第1(5)":"2Q5","2.1习题1(5)":"2Q5","2.1习题第1题(5)":"2Q5","2.1.1.5":"2Q5","2.1第1题.5":"2Q5","2.1第1.5":"2Q5","习题2.1.1.5":"2Q5","习题2.1第1题.5":"2Q5","习题2.1第1.5":"2Q5","2.1习题1.5":"2Q5","2.1习题第1题.5":"2Q5","2.1.1(6)":"2Q6","2.1第1题(6)":"2Q6","2.1第1(6)":"2Q6","习题2.1.1(6)":"2Q6","习题2.1第1题(6)":"2Q6","习题2.1第1(6)":"2Q6","2.1习题1(6)":"2Q6","2.1习题第1题(6)":"2Q6","2.1.1.6":"2Q6","2.1第1题.6":"2Q6","2.1第1.6":"2Q6","习题2.1.1.6":"2Q6","习题2.1第1题.6":"2Q6","习题2.1第1.6":"2Q6","2.1习题1.6":"2Q6","2.1习题第1题.6":"2Q6","2.1.1(7)":"2Q7","2.1第1题(7)":"2Q7","2.1第1(7)":"2Q7","习题2.1.1(7)":"2Q7","习题2.1第1题(7)":"2Q7","习题2.1第1(7)":"2Q7","2.1习题1(7)":"2Q7","2.1习题第1题(7)":"2Q7","2.1.1.7":"2Q7","2.1第1题.7":"2Q7","2.1第1.7":"2Q7","习题2.1.1.7":"2Q7","习题2.1第1题.7":"2Q7","习题2.1第1.7":"2Q7","2.1习题1.7":"2Q7","2.1习题第1题.7":"2Q7","2.1.1(8)":"2Q8","2.1第1题(8)":"2Q8","2.1第1(8)":"2Q8","习题2.1.1(8)":"2Q8","习题2.1第1题(8)":"2Q8","习题2.1第1(8)":"2Q8","2.1习题1(8)":"2Q8","2.1习题第1题(8)":"2Q8","2.1.1.8":"2Q8","2.1第1题.8":"2Q8","2.1第1.8":"2Q8","习题2.1.1.8":"2Q8","习题2.1第1题.8":"2Q8","习题2.1第1.8":"2Q8","2.1习题1.8":"2Q8","2.1习题第1题.8":"2Q8","2.1.1(9)":"2Q9","2.1第1题(9)":"2Q9","2.1第1(9)":"2Q9","习题2.1.1(9)":"2Q9","习题2.1第1题(9)":"2Q9","习题2.1第1(9)":"2Q9","2.1习题1(9)":"2Q9","2.1习题第1题(9)":"2Q9","2.1.1.9":"2Q9","2.1第1题.9":"2Q9","2.1第1.9":"2Q9","习题2.1.1.9":"2Q9","习题2.1第1题.9":"2Q9","习题2.1第1.9":"2Q9","2.1习题1.9":"2Q9","2.1习题第1题.9":"2Q9","2.1.2(1)":"2Q10","2.1第2题(1)":"2Q10","2.1第2(1)":"2Q10","习题2.1.2(1)":"2Q10","习题2.1第2题(1)":"2Q10","习题2.1第2(1)":"2Q10","2.1习题2(1)":"2Q10","2.1习题第2题(1)":"2Q10","2.1.2.1":"2Q10","2.1第2题.1":"2Q10","2.1第2.1":"2Q10","习题2.1.2.1":"2Q10","习题2.1第2题.1":"2Q10","习题2.1第2.1":"2Q10","2.1习题2.1":"2Q10","2.1习题第2题.1":"2Q10","2.1.2":"2Q10","2.1第2题":"2Q10","2.1第2":"2Q10","习题2.1.2":"2Q10","习题2.1第2题":"2Q10","习题2.1第2":"2Q10","2.1习题2":"2Q10","2.1习题第2题":"2Q10","2.1.2(2)":"2Q11","2.1第2题(2)":"2Q11","2.1第2(2)":"2Q11","习题2.1.2(2)":"2Q11","习题2.1第2题(2)":"2Q11","习题2.1第2(2)":"2Q11","2.1习题2(2)":"2Q11","2.1习题第2题(2)":"2Q11","2.1.2.2":"2Q11","2.1第2题.2":"2Q11","2.1第2.2":"2Q11","习题2.1.2.2":"2Q11","习题2.1第2题.2":"2Q11","习题2.1第2.2":"2Q11","2.1习题2.2":"2Q11","2.1习题第2题.2":"2Q11","2.1.3":"2Q12","2.1第3题":"2Q12","2.1第3":"2Q12","习题2.1.3":"2Q12","习题2.1第3题":"2Q12","习题2.1第3":"2Q12","2.1习题3":"2Q12","2.1习题第3题":"2Q12","2.1.4(1)":"2Q13","2.1第4题(1)":"2Q13","2.1第4(1)":"2Q13","习题2.1.4(1)":"2Q13","习题2.1第4题(1)":"2Q13","习题2.1第4(1)":"2Q13","2.1习题4(1)":"2Q13","2.1习题第4题(1)":"2Q13","2.1.4.1":"2Q13","2.1第4题.1":"2Q13","2.1第4.1":"2Q13","习题2.1.4.1":"2Q13","习题2.1第4题.1":"2Q13","习题2.1第4.1":"2Q13","2.1习题4.1":"2Q13","2.1习题第4题.1":"2Q13","2.1.4":"2Q13","2.1第4题":"2Q13","2.1第4":"2Q13","习题2.1.4":"2Q13","习题2.1第4题":"2Q13","习题2.1第4":"2Q13","2.1习题4":"2Q13","2.1习题第4题":"2Q13","2.1.4(2)":"2Q14","2.1第4题(2)":"2Q14","2.1第4(2)":"2Q14","习题2.1.4(2)":"2Q14","习题2.1第4题(2)":"2Q14","习题2.1第4(2)":"2Q14","2.1习题4(2)":"2Q14","2.1习题第4题(2)":"2Q14","2.1.4.2":"2Q14","2.1第4题.2":"2Q14","2.1第4.2":"2Q14","习题2.1.4.2":"2Q14","习题2.1第4题.2":"2Q14","习题2.1第4.2":"2Q14","2.1习题4.2":"2Q14","2.1习题第4题.2":"2Q14","2.1.5(1)":"2Q15","2.1第5题(1)":"2Q15","2.1第5(1)":"2Q15","习题2.1.5(1)":"2Q15","习题2.1第5题(1)":"2Q15","习题2.1第5(1)":"2Q15","2.1习题5(1)":"2Q15","2.1习题第5题(1)":"2Q15","2.1.5.1":"2Q15","2.1第5题.1":"2Q15","2.1第5.1":"2Q15","习题2.1.5.1":"2Q15","习题2.1第5题.1":"2Q15","习题2.1第5.1":"2Q15","2.1习题5.1":"2Q15","2.1习题第5题.1":"2Q15","2.1.5":"2Q15","2.1第5题":"2Q15","2.1第5":"2Q15","习题2.1.5":"2Q15","习题2.1第5题":"2Q15","习题2.1第5":"2Q15","2.1习题5":"2Q15","2.1习题第5题":"2Q15","2.1.5(2)":"2Q16","2.1第5题(2)":"2Q16","2.1第5(2)":"2Q16","习题2.1.5(2)":"2Q16","习题2.1第5题(2)":"2Q16","习题2.1第5(2)":"2Q16","2.1习题5(2)":"2Q16","2.1习题第5题(2)":"2Q16","2.1.5.2":"2Q16","2.1第5题.2":"2Q16","2.1第5.2":"2Q16","习题2.1.5.2":"2Q16","习题2.1第5题.2":"2Q16","习题2.1第5.2":"2Q16","2.1习题5.2":"2Q16","2.1习题第5题.2":"2Q16","2.1.5(3)":"2Q17","2.1第5题(3)":"2Q17","2.1第5(3)":"2Q17","习题2.1.5(3)":"2Q17","习题2.1第5题(3)":"2Q17","习题2.1第5(3)":"2Q17","2.1习题5(3)":"2Q17","2.1习题第5题(3)":"2Q17","2.1.5.3":"2Q17","2.1第5题.3":"2Q17","2.1第5.3":"2Q17","习题2.1.5.3":"2Q17","习题2.1第5题.3":"2Q17","习题2.1第5.3":"2Q17","2.1习题5.3":"2Q17","2.1习题第5题.3":"2Q17","2.1.6":"2Q18","2.1第6题":"2Q18","2.1第6":"2Q18","习题2.1.6":"2Q18","习题2.1第6题":"2Q18","习题2.1第6":"2Q18","2.1习题6":"2Q18","2.1习题第6题":"2Q18","2.2":"2K7","行列式的定义":"2K7","2.2例1":"2E7","例2.2.1":"2E7","2.2例题1":"2E7","例题2.2.1":"2E7","2.2典型例1":"2E7","典型例2.2.1":"2E7","2.2例2":"2E8","例2.2.2":"2E8","2.2例题2":"2E8","例题2.2.2":"2E8","2.2典型例2":"2E8","典型例2.2.2":"2E8","2.2例3":"2E9","例2.2.3":"2E9","2.2例题3":"2E9","例题2.2.3":"2E9","2.2典型例3":"2E9","典型例2.2.3":"2E9","2.2例4":"2E10","例2.2.4":"2E10","2.2例题4":"2E10","例题2.2.4":"2E10","2.2典型例4":"2E10","典型例2.2.4":"2E10","2.2例5":"2E11","例2.2.5":"2E11","2.2例题5":"2E11","例题2.2.5":"2E11","2.2典型例5":"2E11","典型例2.2.5":"2E11","2.2.1(1)":"2Q19","2.2第1题(1)":"2Q19","2.2第1(1)":"2Q19","习题2.2.1(1)":"2Q19","习题2.2第1题(1)":"2Q19","习题2.2第1(1)":"2Q19","2.2习题1(1)":"2Q19","2.2习题第1题(1)":"2Q19","习题2.2":"2Q19","2.2.1.1":"2Q19","2.2第1题.1":"2Q19","2.2第1.1":"2Q19","习题2.2.1.1":"2Q19","习题2.2第1题.1":"2Q19","习题2.2第1.1":"2Q19","2.2习题1.1":"2Q19","2.2习题第1题.1":"2Q19","2.2.1":"2Q19","2.2第1题":"2Q19","2.2第1":"2Q19","习题2.2.1":"2Q19","习题2.2第1题":"2Q19","习题2.2第1":"2Q19","2.2习题1":"2Q19","2.2习题第1题":"2Q19","2.2.1(2)":"2Q20","2.2第1题(2)":"2Q20","2.2第1(2)":"2Q20","习题2.2.1(2)":"2Q20","习题2.2第1题(2)":"2Q20","习题2.2第1(2)":"2Q20","2.2习题1(2)":"2Q20","2.2习题第1题(2)":"2Q20","2.2.1.2":"2Q20","2.2第1题.2":"2Q20","2.2第1.2":"2Q20","习题2.2.1.2":"2Q20","习题2.2第1题.2":"2Q20","习题2.2第1.2":"2Q20","2.2习题1.2":"2Q20","2.2习题第1题.2":"2Q20","2.2.1(3)":"2Q21","2.2第1题(3)":"2Q21","2.2第1(3)":"2Q21","习题2.2.1(3)":"2Q21","习题2.2第1题(3)":"2Q21","习题2.2第1(3)":"2Q21","2.2习题1(3)":"2Q21","2.2习题第1题(3)":"2Q21","2.2.1.3":"2Q21","2.2第1题.3":"2Q21","2.2第1.3":"2Q21","习题2.2.1.3":"2Q21","习题2.2第1题.3":"2Q21","习题2.2第1.3":"2Q21","2.2习题1.3":"2Q21","2.2习题第1题.3":"2Q21","2.2.2(1)":"2Q22","2.2第2题(1)":"2Q22","2.2第2(1)":"2Q22","习题2.2.2(1)":"2Q22","习题2.2第2题(1)":"2Q22","习题2.2第2(1)":"2Q22","2.2习题2(1)":"2Q22","2.2习题第2题(1)":"2Q22","2.2.2.1":"2Q22","2.2第2题.1":"2Q22","2.2第2.1":"2Q22","习题2.2.2.1":"2Q22","习题2.2第2题.1":"2Q22","习题2.2第2.1":"2Q22","2.2习题2.1":"2Q22","2.2习题第2题.1":"2Q22","2.2.2":"2Q22","2.2第2题":"2Q22","2.2第2":"2Q22","习题2.2.2":"2Q22","习题2.2第2题":"2Q22","习题2.2第2":"2Q22","2.2习题2":"2Q22","2.2习题第2题":"2Q22","2.2.2(2)":"2Q23","2.2第2题(2)":"2Q23","2.2第2(2)":"2Q23","习题2.2.2(2)":"2Q23","习题2.2第2题(2)":"2Q23","习题2.2第2(2)":"2Q23","2.2习题2(2)":"2Q23","2.2习题第2题(2)":"2Q23","2.2.2.2":"2Q23","2.2第2题.2":"2Q23","2.2第2.2":"2Q23","习题2.2.2.2":"2Q23","习题2.2第2题.2":"2Q23","习题2.2第2.2":"2Q23","2.2习题2.2":"2Q23","2.2习题第2题.2":"2Q23","2.2.2(3)":"2Q24","2.2第2题(3)":"2Q24","2.2第2(3)":"2Q24","习题2.2.2(3)":"2Q24","习题2.2第2题(3)":"2Q24","习题2.2第2(3)":"2Q24","2.2习题2(3)":"2Q24","2.2习题第2题(3)":"2Q24","2.2.2.3":"2Q24","2.2第2题.3":"2Q24","2.2第2.3":"2Q24","习题2.2.2.3":"2Q24","习题2.2第2题.3":"2Q24","习题2.2第2.3":"2Q24","2.2习题2.3":"2Q24","2.2习题第2题.3":"2Q24","2.2.2(4)":"2Q25","2.2第2题(4)":"2Q25","2.2第2(4)":"2Q25","习题2.2.2(4)":"2Q25","习题2.2第2题(4)":"2Q25","习题2.2第2(4)":"2Q25","2.2习题2(4)":"2Q25","2.2习题第2题(4)":"2Q25","2.2.2.4":"2Q25","2.2第2题.4":"2Q25","2.2第2.4":"2Q25","习题2.2.2.4":"2Q25","习题2.2第2题.4":"2Q25","习题2.2第2.4":"2Q25","2.2习题2.4":"2Q25","2.2习题第2题.4":"2Q25","2.2.3":"2Q26","2.2第3题":"2Q26","2.2第3":"2Q26","习题2.2.3":"2Q26","习题2.2第3题":"2Q26","习题2.2第3":"2Q26","2.2习题3":"2Q26","2.2习题第3题":"2Q26","2.2.4":"2Q27","2.2第4题":"2Q27","2.2第4":"2Q27","习题2.2.4":"2Q27","习题2.2第4题":"2Q27","习题2.2第4":"2Q27","2.2习题4":"2Q27","2.2习题第4题":"2Q27","2.2.5":"2Q28","2.2第5题":"2Q28","2.2第5":"2Q28","习题2.2.5":"2Q28","习题2.2第5题":"2Q28","习题2.2第5":"2Q28","2.2习题5":"2Q28","2.2习题第5题":"2Q28","2.2.6":"2Q29","2.2第6题":"2Q29","2.2第6":"2Q29","习题2.2.6":"2Q29","习题2.2第6题":"2Q29","习题2.2第6":"2Q29","2.2习题6":"2Q29","2.2习题第6题":"2Q29","2.3":"2K12","行列式的性质":"2K12","2.3例1":"2E12","例2.3.1":"2E12","2.3例题1":"2E12","例题2.3.1":"2E12","2.3典型例1":"2E12","典型例2.3.1":"2E12","2.3例2":"2E13","例2.3.2":"2E13","2.3例题2":"2E13","例题2.3.2":"2E13","2.3典型例2":"2E13","典型例2.3.2":"2E13","2.3例3":"2E14","例2.3.3":"2E14","2.3例题3":"2E14","例题2.3.3":"2E14","2.3典型例3":"2E14","典型例2.3.3":"2E14","2.3例4":"2E15","例2.3.4":"2E15","2.3例题4":"2E15","例题2.3.4":"2E15","2.3典型例4":"2E15","典型例2.3.4":"2E15","2.3.1(1)":"2Q30","2.3第1题(1)":"2Q30","2.3第1(1)":"2Q30","习题2.3.1(1)":"2Q30","习题2.3第1题(1)":"2Q30","习题2.3第1(1)":"2Q30","2.3习题1(1)":"2Q30","2.3习题第1题(1)":"2Q30","习题2.3":"2Q30","2.3.1.1":"2Q30","2.3第1题.1":"2Q30","2.3第1.1":"2Q30","习题2.3.1.1":"2Q30","习题2.3第1题.1":"2Q30","习题2.3第1.1":"2Q30","2.3习题1.1":"2Q30","2.3习题第1题.1":"2Q30","2.3.1":"2Q30","2.3第1题":"2Q30","2.3第1":"2Q30","习题2.3.1":"2Q30","习题2.3第1题":"2Q30","习题2.3第1":"2Q30","2.3习题1":"2Q30","2.3习题第1题":"2Q30","2.3.1(2)":"2Q31","2.3第1题(2)":"2Q31","2.3第1(2)":"2Q31","习题2.3.1(2)":"2Q31","习题2.3第1题(2)":"2Q31","习题2.3第1(2)":"2Q31","2.3习题1(2)":"2Q31","2.3习题第1题(2)":"2Q31","2.3.1.2":"2Q31","2.3第1题.2":"2Q31","2.3第1.2":"2Q31","习题2.3.1.2":"2Q31","习题2.3第1题.2":"2Q31","习题2.3第1.2":"2Q31","2.3习题1.2":"2Q31","2.3习题第1题.2":"2Q31","2.3.1(3)":"2Q32","2.3第1题(3)":"2Q32","2.3第1(3)":"2Q32","习题2.3.1(3)":"2Q32","习题2.3第1题(3)":"2Q32","习题2.3第1(3)":"2Q32","2.3习题1(3)":"2Q32","2.3习题第1题(3)":"2Q32","2.3.1.3":"2Q32","2.3第1题.3":"2Q32","2.3第1.3":"2Q32","习题2.3.1.3":"2Q32","习题2.3第1题.3":"2Q32","习题2.3第1.3":"2Q32","2.3习题1.3":"2Q32","2.3习题第1题.3":"2Q32","2.3.1(4)":"2Q33","2.3第1题(4)":"2Q33","2.3第1(4)":"2Q33","习题2.3.1(4)":"2Q33","习题2.3第1题(4)":"2Q33","习题2.3第1(4)":"2Q33","2.3习题1(4)":"2Q33","2.3习题第1题(4)":"2Q33","2.3.1.4":"2Q33","2.3第1题.4":"2Q33","2.3第1.4":"2Q33","习题2.3.1.4":"2Q33","习题2.3第1题.4":"2Q33","习题2.3第1.4":"2Q33","2.3习题1.4":"2Q33","2.3习题第1题.4":"2Q33","2.3.2(1)":"2Q34","2.3第2题(1)":"2Q34","2.3第2(1)":"2Q34","习题2.3.2(1)":"2Q34","习题2.3第2题(1)":"2Q34","习题2.3第2(1)":"2Q34","2.3习题2(1)":"2Q34","2.3习题第2题(1)":"2Q34","2.3.2.1":"2Q34","2.3第2题.1":"2Q34","2.3第2.1":"2Q34","习题2.3.2.1":"2Q34","习题2.3第2题.1":"2Q34","习题2.3第2.1":"2Q34","2.3习题2.1":"2Q34","2.3习题第2题.1":"2Q34","2.3.2":"2Q34","2.3第2题":"2Q34","2.3第2":"2Q34","习题2.3.2":"2Q34","习题2.3第2题":"2Q34","习题2.3第2":"2Q34","2.3习题2":"2Q34","2.3习题第2题":"2Q34","2.3.2(2)":"2Q35","2.3第2题(2)":"2Q35","2.3第2(2)":"2Q35","习题2.3.2(2)":"2Q35","习题2.3第2题(2)":"2Q35","习题2.3第2(2)":"2Q35","2.3习题2(2)":"2Q35","2.3习题第2题(2)":"2Q35","2.3.2.2":"2Q35","2.3第2题.2":"2Q35","2.3第2.2":"2Q35","习题2.3.2.2":"2Q35","习题2.3第2题.2":"2Q35","习题2.3第2.2":"2Q35","2.3习题2.2":"2Q35","2.3习题第2题.2":"2Q35","2.3.3(1)":"2Q36","2.3第3题(1)":"2Q36","2.3第3(1)":"2Q36","习题2.3.3(1)":"2Q36","习题2.3第3题(1)":"2Q36","习题2.3第3(1)":"2Q36","2.3习题3(1)":"2Q36","2.3习题第3题(1)":"2Q36","2.3.3.1":"2Q36","2.3第3题.1":"2Q36","2.3第3.1":"2Q36","习题2.3.3.1":"2Q36","习题2.3第3题.1":"2Q36","习题2.3第3.1":"2Q36","2.3习题3.1":"2Q36","2.3习题第3题.1":"2Q36","2.3.3":"2Q36","2.3第3题":"2Q36","2.3第3":"2Q36","习题2.3.3":"2Q36","习题2.3第3题":"2Q36","习题2.3第3":"2Q36","2.3习题3":"2Q36","2.3习题第3题":"2Q36","2.3.3(2)":"2Q37","2.3第3题(2)":"2Q37","2.3第3(2)":"2Q37","习题2.3.3(2)":"2Q37","习题2.3第3题(2)":"2Q37","习题2.3第3(2)":"2Q37","2.3习题3(2)":"2Q37","2.3习题第3题(2)":"2Q37","2.3.3.2":"2Q37","2.3第3题.2":"2Q37","2.3第3.2":"2Q37","习题2.3.3.2":"2Q37","习题2.3第3题.2":"2Q37","习题2.3第3.2":"2Q37","2.3习题3.2":"2Q37","2.3习题第3题.2":"2Q37","2.3.4(1)":"2Q38","2.3第4题(1)":"2Q38","2.3第4(1)":"2Q38","习题2.3.4(1)":"2Q38","习题2.3第4题(1)":"2Q38","习题2.3第4(1)":"2Q38","2.3习题4(1)":"2Q38","2.3习题第4题(1)":"2Q38","2.3.4.1":"2Q38","2.3第4题.1":"2Q38","2.3第4.1":"2Q38","习题2.3.4.1":"2Q38","习题2.3第4题.1":"2Q38","习题2.3第4.1":"2Q38","2.3习题4.1":"2Q38","2.3习题第4题.1":"2Q38","2.3.4":"2Q38","2.3第4题":"2Q38","2.3第4":"2Q38","习题2.3.4":"2Q38","习题2.3第4题":"2Q38","习题2.3第4":"2Q38","2.3习题4":"2Q38","2.3习题第4题":"2Q38","2.3.4(2)":"2Q39","2.3第4题(2)":"2Q39","2.3第4(2)":"2Q39","习题2.3.4(2)":"2Q39","习题2.3第4题(2)":"2Q39","习题2.3第4(2)":"2Q39","2.3习题4(2)":"2Q39","2.3习题第4题(2)":"2Q39","2.3.4.2":"2Q39","2.3第4题.2":"2Q39","2.3第4.2":"2Q39","习题2.3.4.2":"2Q39","习题2.3第4题.2":"2Q39","习题2.3第4.2":"2Q39","2.3习题4.2":"2Q39","2.3习题第4题.2":"2Q39","2.3.4(3)":"2Q40","2.3第4题(3)":"2Q40","2.3第4(3)":"2Q40","习题2.3.4(3)":"2Q40","习题2.3第4题(3)":"2Q40","习题2.3第4(3)":"2Q40","2.3习题4(3)":"2Q40","2.3习题第4题(3)":"2Q40","2.3.4.3":"2Q40","2.3第4题.3":"2Q40","2.3第4.3":"2Q40","习题2.3.4.3":"2Q40","习题2.3第4题.3":"2Q40","习题2.3第4.3":"2Q40","2.3习题4.3":"2Q40","2.3习题第4题.3":"2Q40","2.4":"2K20","按一行或一列展开":"2K20","第4节":"2K20","第四节":"2K20","2.4例1":"2E16","例2.4.1":"2E16","2.4例题1":"2E16","例题2.4.1":"2E16","2.4典型例1":"2E16","典型例2.4.1":"2E16","2.4例2":"2E17","例2.4.2":"2E17","2.4例题2":"2E17","例题2.4.2":"2E17","2.4典型例2":"2E17","典型例2.4.2":"2E17","2.4例3":"2E18","例2.4.3":"2E18","2.4例题3":"2E18","例题2.4.3":"2E18","2.4典型例3":"2E18","典型例2.4.3":"2E18","2.4例4":"2E19","例2.4.4":"2E19","2.4例题4":"2E19","例题2.4.4":"2E19","2.4典型例4":"2E19","典型例2.4.4":"2E19","2.4例5":"2E20","例2.4.5":"2E20","2.4例题5":"2E20","例题2.4.5":"2E20","2.4典型例5":"2E20","典型例2.4.5":"2E20","2.4例6":"2E21","例2.4.6":"2E21","2.4例题6":"2E21","例题2.4.6":"2E21","2.4典型例6":"2E21","典型例2.4.6":"2E21","2.4例7":"2E22","例2.4.7":"2E22","2.4例题7":"2E22","例题2.4.7":"2E22","2.4典型例7":"2E22","典型例2.4.7":"2E22","2.4例8":"2E23","例2.4.8":"2E23","2.4例题8":"2E23","例题2.4.8":"2E23","2.4典型例8":"2E23","典型例2.4.8":"2E23","2.4例9":"2E24","例2.4.9":"2E24","2.4例题9":"2E24","例题2.4.9":"2E24","2.4典型例9":"2E24","典型例2.4.9":"2E24","2.4例10":"2E25","例2.4.10":"2E25","2.4例题10":"2E25","例题2.4.10":"2E25","2.4典型例10":"2E25","典型例2.4.10":"2E25","2.4例11":"2E26","例2.4.11":"2E26","2.4例题11":"2E26","例题2.4.11":"2E26","2.4典型例11":"2E26","典型例2.4.11":"2E26","2.4.1(1)":"2Q41","2.4第1题(1)":"2Q41","2.4第1(1)":"2Q41","习题2.4.1(1)":"2Q41","习题2.4第1题(1)":"2Q41","习题2.4第1(1)":"2Q41","2.4习题1(1)":"2Q41","2.4习题第1题(1)":"2Q41","习题2.4":"2Q41","2.4.1.1":"2Q41","2.4第1题.1":"2Q41","2.4第1.1":"2Q41","习题2.4.1.1":"2Q41","习题2.4第1题.1":"2Q41","习题2.4第1.1":"2Q41","2.4习题1.1":"2Q41","2.4习题第1题.1":"2Q41","2.4.1":"2Q41","2.4第1题":"2Q41","2.4第1":"2Q41","习题2.4.1":"2Q41","习题2.4第1题":"2Q41","习题2.4第1":"2Q41","2.4习题1":"2Q41","2.4习题第1题":"2Q41","2.4.1(2)":"2Q42","2.4第1题(2)":"2Q42","2.4第1(2)":"2Q42","习题2.4.1(2)":"2Q42","习题2.4第1题(2)":"2Q42","习题2.4第1(2)":"2Q42","2.4习题1(2)":"2Q42","2.4习题第1题(2)":"2Q42","2.4.1.2":"2Q42","2.4第1题.2":"2Q42","2.4第1.2":"2Q42","习题2.4.1.2":"2Q42","习题2.4第1题.2":"2Q42","习题2.4第1.2":"2Q42","2.4习题1.2":"2Q42","2.4习题第1题.2":"2Q42","2.4.1(3)":"2Q43","2.4第1题(3)":"2Q43","2.4第1(3)":"2Q43","习题2.4.1(3)":"2Q43","习题2.4第1题(3)":"2Q43","习题2.4第1(3)":"2Q43","2.4习题1(3)":"2Q43","2.4习题第1题(3)":"2Q43","2.4.1.3":"2Q43","2.4第1题.3":"2Q43","2.4第1.3":"2Q43","习题2.4.1.3":"2Q43","习题2.4第1题.3":"2Q43","习题2.4第1.3":"2Q43","2.4习题1.3":"2Q43","2.4习题第1题.3":"2Q43","2.4.1(4)":"2Q44","2.4第1题(4)":"2Q44","2.4第1(4)":"2Q44","习题2.4.1(4)":"2Q44","习题2.4第1题(4)":"2Q44","习题2.4第1(4)":"2Q44","2.4习题1(4)":"2Q44","2.4习题第1题(4)":"2Q44","2.4.1.4":"2Q44","2.4第1题.4":"2Q44","2.4第1.4":"2Q44","习题2.4.1.4":"2Q44","习题2.4第1题.4":"2Q44","习题2.4第1.4":"2Q44","2.4习题1.4":"2Q44","2.4习题第1题.4":"2Q44","2.4.2":"2Q45","2.4第2题":"2Q45","2.4第2":"2Q45","习题2.4.2":"2Q45","习题2.4第2题":"2Q45","习题2.4第2":"2Q45","2.4习题2":"2Q45","2.4习题第2题":"2Q45","2.4.3":"2Q46","2.4第3题":"2Q46","2.4第3":"2Q46","习题2.4.3":"2Q46","习题2.4第3题":"2Q46","习题2.4第3":"2Q46","2.4习题3":"2Q46","2.4习题第3题":"2Q46","2.4.4":"2Q47","2.4第4题":"2Q47","2.4第4":"2Q47","习题2.4.4":"2Q47","习题2.4第4题":"2Q47","习题2.4第4":"2Q47","2.4习题4":"2Q47","2.4习题第4题":"2Q47","2.4.5":"2Q48","2.4第5题":"2Q48","2.4第5":"2Q48","习题2.4.5":"2Q48","习题2.4第5题":"2Q48","习题2.4第5":"2Q48","2.4习题5":"2Q48","2.4习题第5题":"2Q48","2.4.6":"2Q49","2.4第6题":"2Q49","2.4第6":"2Q49","习题2.4.6":"2Q49","习题2.4第6题":"2Q49","习题2.4第6":"2Q49","2.4习题6":"2Q49","2.4习题第6题":"2Q49","2.4.7":"2Q50","2.4第7题":"2Q50","2.4第7":"2Q50","习题2.4.7":"2Q50","习题2.4第7题":"2Q50","习题2.4第7":"2Q50","2.4习题7":"2Q50","2.4习题第7题":"2Q50","2.4.8":"2Q51","2.4第8题":"2Q51","2.4第8":"2Q51","习题2.4.8":"2Q51","习题2.4第8题":"2Q51","习题2.4第8":"2Q51","2.4习题8":"2Q51","2.4习题第8题":"2Q51","2.4.9(1)":"2Q52","2.4第9题(1)":"2Q52","2.4第9(1)":"2Q52","习题2.4.9(1)":"2Q52","习题2.4第9题(1)":"2Q52","习题2.4第9(1)":"2Q52","2.4习题9(1)":"2Q52","2.4习题第9题(1)":"2Q52","2.4.9.1":"2Q52","2.4第9题.1":"2Q52","2.4第9.1":"2Q52","习题2.4.9.1":"2Q52","习题2.4第9题.1":"2Q52","习题2.4第9.1":"2Q52","2.4习题9.1":"2Q52","2.4习题第9题.1":"2Q52","2.4.9":"2Q52","2.4第9题":"2Q52","2.4第9":"2Q52","习题2.4.9":"2Q52","习题2.4第9题":"2Q52","习题2.4第9":"2Q52","2.4习题9":"2Q52","2.4习题第9题":"2Q52","2.4.9(2)":"2Q53","2.4第9题(2)":"2Q53","2.4第9(2)":"2Q53","习题2.4.9(2)":"2Q53","习题2.4第9题(2)":"2Q53","习题2.4第9(2)":"2Q53","2.4习题9(2)":"2Q53","2.4习题第9题(2)":"2Q53","2.4.9.2":"2Q53","2.4第9题.2":"2Q53","2.4第9.2":"2Q53","习题2.4.9.2":"2Q53","习题2.4第9题.2":"2Q53","习题2.4第9.2":"2Q53","2.4习题9.2":"2Q53","2.4习题第9题.2":"2Q53","2.4.10":"2Q54","2.4第10题":"2Q54","2.4第10":"2Q54","习题2.4.10":"2Q54","习题2.4第10题":"2Q54","习题2.4第10":"2Q54","2.4习题10":"2Q54","2.4习题第10题":"2Q54","2.4.11":"2Q55","2.4第11题":"2Q55","2.4第11":"2Q55","习题2.4.11":"2Q55","习题2.4第11题":"2Q55","习题2.4第11":"2Q55","2.4习题11":"2Q55","2.4习题第11题":"2Q55","2.4.12":"2Q56","2.4第12题":"2Q56","2.4第12":"2Q56","习题2.4.12":"2Q56","习题2.4第12题":"2Q56","习题2.4第12":"2Q56","2.4习题12":"2Q56","2.4习题第12题":"2Q56","2.4.13":"2Q57","2.4第13题":"2Q57","2.4第13":"2Q57","习题2.4.13":"2Q57","习题2.4第13题":"2Q57","习题2.4第13":"2Q57","2.4习题13":"2Q57","2.4习题第13题":"2Q57","2.4.14":"2Q58","2.4第14题":"2Q58","2.4第14":"2Q58","习题2.4.14":"2Q58","习题2.4第14题":"2Q58","习题2.4第14":"2Q58","2.4习题14":"2Q58","2.4习题第14题":"2Q58","2.5":"2K32","克拉默法则":"2K32","第5节":"2K32","第五节":"2K32","2.5例1":"2E27","例2.5.1":"2E27","2.5例题1":"2E27","例题2.5.1":"2E27","2.5典型例1":"2E27","典型例2.5.1":"2E27","2.5例2":"2E28","例2.5.2":"2E28","2.5例题2":"2E28","例题2.5.2":"2E28","2.5典型例2":"2E28","典型例2.5.2":"2E28","2.5例3":"2E29","例2.5.3":"2E29","2.5例题3":"2E29","例题2.5.3":"2E29","2.5典型例3":"2E29","典型例2.5.3":"2E29","2.5.1":"2Q59","2.5第1题":"2Q59","2.5第1":"2Q59","习题2.5.1":"2Q59","习题2.5第1题":"2Q59","习题2.5第1":"2Q59","2.5习题1":"2Q59","2.5习题第1题":"2Q59","习题2.5":"2Q59","2.5.2":"2Q60","2.5第2题":"2Q60","2.5第2":"2Q60","习题2.5.2":"2Q60","习题2.5第2题":"2Q60","习题2.5第2":"2Q60","2.5习题2":"2Q60","2.5习题第2题":"2Q60","2.5.3":"2Q61","2.5第3题":"2Q61","2.5第3":"2Q61","习题2.5.3":"2Q61","习题2.5第3题":"2Q61","习题2.5第3":"2Q61","2.5习题3":"2Q61","2.5习题第3题":"2Q61","2.5.4":"2Q62","2.5第4题":"2Q62","2.5第4":"2Q62","习题2.5.4":"2Q62","习题2.5第4题":"2Q62","习题2.5第4":"2Q62","2.5习题4":"2Q62","2.5习题第4题":"2Q62","2.5.5":"2Q63","2.5第5题":"2Q63","2.5第5":"2Q63","习题2.5.5":"2Q63","习题2.5第5题":"2Q63","习题2.5第5":"2Q63","2.5习题5":"2Q63","2.5习题第5题":"2Q63","2.5.6":"2Q64","2.5第6题":"2Q64","2.5第6":"2Q64","习题2.5.6":"2Q64","习题2.5第6题":"2Q64","习题2.5第6":"2Q64","2.5习题6":"2Q64","2.5习题第6题":"2Q64","2.6":"2K39","按多行或多列展开":"2K39","第6节":"2K39","第六节":"2K39","2.6例1":"2E30","例2.6.1":"2E30","2.6例题1":"2E30","例题2.6.1":"2E30","2.6典型例1":"2E30","典型例2.6.1":"2E30","2.6例2":"2E31","例2.6.2":"2E31","2.6例题2":"2E31","例题2.6.2":"2E31","2.6典型例2":"2E31","典型例2.6.2":"2E31","2.6例3":"2E32","例2.6.3":"2E32","2.6例题3":"2E32","例题2.6.3":"2E32","2.6典型例3":"2E32","典型例2.6.3":"2E32","2.6.1":"2Q65","2.6第1题":"2Q65","2.6第1":"2Q65","习题2.6.1":"2Q65","习题2.6第1题":"2Q65","习题2.6第1":"2Q65","2.6习题1":"2Q65","2.6习题第1题":"2Q65","习题2.6":"2Q65","2.6.2":"2Q66","2.6第2题":"2Q66","2.6第2":"2Q66","习题2.6.2":"2Q66","习题2.6第2题":"2Q66","习题2.6第2":"2Q66","2.6习题2":"2Q66","2.6习题第2题":"2Q66","2.6.3(1)":"2Q67","2.6第3题(1)":"2Q67","2.6第3(1)":"2Q67","习题2.6.3(1)":"2Q67","习题2.6第3题(1)":"2Q67","习题2.6第3(1)":"2Q67","2.6习题3(1)":"2Q67","2.6习题第3题(1)":"2Q67","2.6.3.1":"2Q67","2.6第3题.1":"2Q67","2.6第3.1":"2Q67","习题2.6.3.1":"2Q67","习题2.6第3题.1":"2Q67","习题2.6第3.1":"2Q67","2.6习题3.1":"2Q67","2.6习题第3题.1":"2Q67","2.6.3":"2Q67","2.6第3题":"2Q67","2.6第3":"2Q67","习题2.6.3":"2Q67","习题2.6第3题":"2Q67","习题2.6第3":"2Q67","2.6习题3":"2Q67","2.6习题第3题":"2Q67","2.6.3(2)":"2Q68","2.6第3题(2)":"2Q68","2.6第3(2)":"2Q68","习题2.6.3(2)":"2Q68","习题2.6第3题(2)":"2Q68","习题2.6第3(2)":"2Q68","2.6习题3(2)":"2Q68","2.6习题第3题(2)":"2Q68","2.6.3.2":"2Q68","2.6第3题.2":"2Q68","2.6第3.2":"2Q68","习题2.6.3.2":"2Q68","习题2.6第3题.2":"2Q68","习题2.6第3.2":"2Q68","2.6习题3.2":"2Q68","2.6习题第3题.2":"2Q68","补充题二":"2Q69","补充题二1(1)":"2Q69","补充题二第1题(1)":"2Q69","补充题二.1(1)":"2Q69","补充题二1.1":"2Q69","补充题二第1题.1":"2Q69","补充题二.1.1":"2Q69","补充题二1":"2Q69","补充题二第1题":"2Q69","补充题二.1":"2Q69","补充题21(1)":"2Q69","补充题2第1题(1)":"2Q69","补充题2.1(1)":"2Q69","补充题21.1":"2Q69","补充题2第1题.1":"2Q69","补充题2.1.1":"2Q69","补充题21":"2Q69","补充题2第1题":"2Q69","补充题2.1":"2Q69","第二章补充题":"2Q69","第二章补充题1(1)":"2Q69","第二章补充题第1题(1)":"2Q69","第二章补充题.1(1)":"2Q69","第二章补充题1.1":"2Q69","第二章补充题第1题.1":"2Q69","第二章补充题.1.1":"2Q69","第二章补充题1":"2Q69","第二章补充题第1题":"2Q69","第二章补充题.1":"2Q69","行列式补充题":"2Q69","行列式补充题1(1)":"2Q69","行列式补充题第1题(1)":"2Q69","行列式补充题.1(1)":"2Q69","行列式补充题1.1":"2Q69","行列式补充题第1题.1":"2Q69","行列式补充题.1.1":"2Q69","行列式补充题1":"2Q69","行列式补充题第1题":"2Q69","行列式补充题.1":"2Q69","补充题二1(2)":"2Q70","补充题二第1题(2)":"2Q70","补充题二.1(2)":"2Q70","补充题二1.2":"2Q70","补充题二第1题.2":"2Q70","补充题二.1.2":"2Q70","补充题21(2)":"2Q70","补充题2第1题(2)":"2Q70","补充题2.1(2)":"2Q70","补充题21.2":"2Q70","补充题2第1题.2":"2Q70","补充题2.1.2":"2Q70","第二章补充题1(2)":"2Q70","第二章补充题第1题(2)":"2Q70","第二章补充题.1(2)":"2Q70","第二章补充题1.2":"2Q70","第二章补充题第1题.2":"2Q70","第二章补充题.1.2":"2Q70","行列式补充题1(2)":"2Q70","行列式补充题第1题(2)":"2Q70","行列式补充题.1(2)":"2Q70","行列式补充题1.2":"2Q70","行列式补充题第1题.2":"2Q70","行列式补充题.1.2":"2Q70","补充题二2":"2Q71","补充题二第2题":"2Q71","补充题二.2":"2Q71","补充题22":"2Q71","补充题2第2题":"2Q71","补充题2.2":"2Q71","第二章补充题2":"2Q71","第二章补充题第2题":"2Q71","第二章补充题.2":"2Q71","行列式补充题2":"2Q71","行列式补充题第2题":"2Q71","行列式补充题.2":"2Q71","补充题二3":"2Q72","补充题二第3题":"2Q72","补充题二.3":"2Q72","补充题23":"2Q72","补充题2第3题":"2Q72","补充题2.3":"2Q72","第二章补充题3":"2Q72","第二章补充题第3题":"2Q72","第二章补充题.3":"2Q72","行列式补充题3":"2Q72","行列式补充题第3题":"2Q72","行列式补充题.3":"2Q72","补充题二4":"2Q73","补充题二第4题":"2Q73","补充题二.4":"2Q73","补充题24":"2Q73","补充题2第4题":"2Q73","补充题2.4":"2Q73","第二章补充题4":"2Q73","第二章补充题第4题":"2Q73","第二章补充题.4":"2Q73","行列式补充题4":"2Q73","行列式补充题第4题":"2Q73","行列式补充题.4":"2Q73","补充题二5":"2Q74","补充题二第5题":"2Q74","补充题二.5":"2Q74","补充题25":"2Q74","补充题2第5题":"2Q74","补充题2.5":"2Q74","第二章补充题5":"2Q74","第二章补充题第5题":"2Q74","第二章补充题.5":"2Q74","行列式补充题5":"2Q74","行列式补充题第5题":"2Q74","行列式补充题.5":"2Q74","补充题二6":"2Q75","补充题二第6题":"2Q75","补充题二.6":"2Q75","补充题26":"2Q75","补充题2第6题":"2Q75","补充题2.6":"2Q75","第二章补充题6":"2Q75","第二章补充题第6题":"2Q75","第二章补充题.6":"2Q75","行列式补充题6":"2Q75","行列式补充题第6题":"2Q75","行列式补充题.6":"2Q75","补充题二7":"2Q76","补充题二第7题":"2Q76","补充题二.7":"2Q76","补充题27":"2Q76","补充题2第7题":"2Q76","补充题2.7":"2Q76","第二章补充题7":"2Q76","第二章补充题第7题":"2Q76","第二章补充题.7":"2Q76","行列式补充题7":"2Q76","行列式补充题第7题":"2Q76","行列式补充题.7":"2Q76","应用例":"2E33","应用例1(1)":"2E33","应用例1":"2E33","应用小天地例":"2E33","应用小天地例1(1)":"2E33","应用小天地例1":"2E33","行列式应用例":"2E33","行列式应用例1(1)":"2E33","行列式应用例1":"2E33","第二章应用例":"2E33","第二章应用例1(1)":"2E33","第二章应用例1":"2E33","应用例1(2)":"2E34","应用小天地例1(2)":"2E34","行列式应用例1(2)":"2E34","第二章应用例1(2)":"2E34","应用例2":"2E35","应用小天地例2":"2E35","行列式应用例2":"2E35","第二章应用例2":"2E35","应用例3":"2E36","应用小天地例3":"2E36","行列式应用例3":"2E36","第二章应用例3":"2E36","应用例4":"2E37","应用小天地例4":"2E37","行列式应用例4":"2E37","第二章应用例4":"2E37","应用例5":"2E38","应用小天地例5":"2E38","行列式应用例5":"2E38","第二章应用例5":"2E38","应用例6":"2E39","应用小天地例6":"2E39","行列式应用例6":"2E39","第二章应用例6":"2E39","应用例7":"2E40","应用小天地例7":"2E40","行列式应用例7":"2E40","第二章应用例7":"2E40","应用例8":"2E41","应用小天地例8":"2E41","行列式应用例8":"2E41","第二章应用例8":"2E41","第二章":"2K1","第2章":"2K1","行列式":"2K1","第二章行列式":"2K1","行列式的应用":"2E33","斐波那契":"2E33","行列式求导":"2E35","插值":"2E41","三对角":"2E38","克拉默":"2K32","克拉马":"2K32","拉普拉斯":"2K39","范德蒙德":"2K28","范德蒙":"2K28","逆序数":"2K4","第二章第一节":"2K1","第2章第一节":"2K1","行列式第一节":"2K1","第二章行列式第一节":"2K1","第二章第1节":"2K1","第2章第1节":"2K1","行列式第1节":"2K1","第二章行列式第1节":"2K1","第二章第二节":"2K7","第2章第二节":"2K7","行列式第二节":"2K7","第二章行列式第二节":"2K7","第二章第2节":"2K7","第2章第2节":"2K7","行列式第2节":"2K7","第二章行列式第2节":"2K7","第二章第三节":"2K12","第2章第三节":"2K12","行列式第三节":"2K12","第二章行列式第三节":"2K12","第二章第3节":"2K12","第2章第3节":"2K12","行列式第3节":"2K12","第二章行列式第3节":"2K12","第2章补充题2":"2Q69","第二章行列式补充题2":"2Q69","2.4正文例1":"2K25","2.4正文例2":"2K26","2.4正文例3":"2K27"};
     const detID=detIdx[name]||detIdx[name.replace(/^第[二2]章(?:行列式)?/,'')];
     if(typeof detID==='string'&&detID.startsWith('2')){
       const label=(guide?'高代指导书':'丘维声高等代数')+' · '+name;
       return guide?['R0490',detID,label,'./qiu-guide.html']:['R0488',detID,label,'./qiu-algebra.html'];
     }
     const ids=guide?{"引言":"1K1","回归":"1K5","因子中性化":"1K5","1.1":"1K6","1.1例1":"1E1","1.1例2":"1E2","1.1例3":"1E3","1.1例4":"1E4","1.1例4(1)":"1E4","1.1例4(2)":"1E5","1.1.1.1":"1Q1","习题1.1第1题(1)":"1Q1","1.1.1":"1Q1","习题1.1":"1Q1","1.1.1.2":"1Q2","习题1.1第1题(2)":"1Q2","1.1.1.3":"1Q3","习题1.1第1题(3)":"1Q3","1.1.1.4":"1Q4","习题1.1第1题(4)":"1Q4","1.1.1.5":"1Q5","习题1.1第1题(5)":"1Q5","1.1.2.1":"1Q6","习题1.1第2题(1)":"1Q6","1.1.2":"1Q6","1.1.2.2":"1Q7","习题1.1第2题(2)":"1Q7","1.1.3.1":"1Q8","习题1.1第3题(1)":"1Q8","1.1.3":"1Q8","1.1.3.2":"1Q9","习题1.1第3题(2)":"1Q9","1.1.3.3":"1Q10","习题1.1第3题(3)":"1Q10","1.2":"1K23","1.2例1":"1E6","1.2例2":"1E7","1.2例2(1)":"1E7","1.2例2(2)":"1E8","1.2例3":"1E9","1.2例4":"1E10","1.2例5":"1E11","1.2.1":"1Q11","习题1.2第1题":"1Q11","习题1.2":"1Q11","1.2.2":"1Q12","习题1.2第2题":"1Q12","1.2.3.1":"1Q13","习题1.2第3题(1)":"1Q13","1.2.3":"1Q13","1.2.3.2":"1Q14","习题1.2第3题(2)":"1Q14","1.2.4":"1Q15","习题1.2第4题":"1Q15","1.2.5":"1Q16","习题1.2第5题":"1Q16","1.2.6":"1Q17","习题1.2第6题":"1Q17","1.2.7.1":"1Q18","习题1.2第7题(1)":"1Q18","1.2.7":"1Q18","1.2.7.2":"1Q19","习题1.2第7题(2)":"1Q19","1.2.8":"1Q20","习题1.2第8题":"1Q20","1.3":"1K32","1.3例1":"1E12","1.3例2":"1E13","1.3思考题":"1K37","1.3.1":"1Q21","习题1.3第1题":"1Q21","习题1.3":"1Q21","1.3.2":"1Q22","习题1.3第2题":"1Q22","补充1":"1Q23","补充题一第1题":"1Q23","补充题":"1Q23","补充题1":"1Q23","补充2":"1Q24","补充题一第2题":"1Q24","补充题2":"1Q24","补充3":"1Q25","补充题一第3题":"1Q25","补充题3":"1Q25","":"1K6","第一章":"1K6","线性方程组":"1K6","消元法":"1K6","数域":"1K32","数域上的线性方程组":"1K32","解的情况":"1K23","阶梯形":"1K13","第1章":"1K6","第1节":"1K6","第一节":"1K6","例1.1.1":"1E1","例题1.1.1":"1E1","1.1例题1":"1E1","例1.1.2":"1E2","例题1.1.2":"1E2","1.1例题2":"1E2","例1.1.3":"1E3","例题1.1.3":"1E3","1.1例题3":"1E3","例1.1.4":"1E4","例题1.1.4":"1E4","1.1例题4":"1E4","1.1.1(1)":"1Q1","1.1第1题.1":"1Q1","1.1第1题(1)":"1Q1","1.1第1.1":"1Q1","1.1第1(1)":"1Q1","习题1.1.1.1":"1Q1","习题1.1.1(1)":"1Q1","习题1.1第1题.1":"1Q1","习题1.1第1.1":"1Q1","习题1.1第1(1)":"1Q1","1.1习题1.1":"1Q1","1.1习题第1题.1":"1Q1","1.1习题1(1)":"1Q1","1.1习题第1题(1)":"1Q1","习题1.1第1题":"1Q1","习题1.1.1":"1Q1","1.1第1题":"1Q1","1.1第1":"1Q1","习题1.1第1":"1Q1","1.1习题1":"1Q1","1.1习题第1题":"1Q1","1.1.1(2)":"1Q2","1.1第1题.2":"1Q2","1.1第1题(2)":"1Q2","1.1第1.2":"1Q2","1.1第1(2)":"1Q2","习题1.1.1.2":"1Q2","习题1.1.1(2)":"1Q2","习题1.1第1题.2":"1Q2","习题1.1第1.2":"1Q2","习题1.1第1(2)":"1Q2","1.1习题1.2":"1Q2","1.1习题第1题.2":"1Q2","1.1习题1(2)":"1Q2","1.1习题第1题(2)":"1Q2","1.1.1(3)":"1Q3","1.1第1题.3":"1Q3","1.1第1题(3)":"1Q3","1.1第1.3":"1Q3","1.1第1(3)":"1Q3","习题1.1.1.3":"1Q3","习题1.1.1(3)":"1Q3","习题1.1第1题.3":"1Q3","习题1.1第1.3":"1Q3","习题1.1第1(3)":"1Q3","1.1习题1.3":"1Q3","1.1习题第1题.3":"1Q3","1.1习题1(3)":"1Q3","1.1习题第1题(3)":"1Q3","1.1.1(4)":"1Q4","1.1第1题.4":"1Q4","1.1第1题(4)":"1Q4","1.1第1.4":"1Q4","1.1第1(4)":"1Q4","习题1.1.1.4":"1Q4","习题1.1.1(4)":"1Q4","习题1.1第1题.4":"1Q4","习题1.1第1.4":"1Q4","习题1.1第1(4)":"1Q4","1.1习题1.4":"1Q4","1.1习题第1题.4":"1Q4","1.1习题1(4)":"1Q4","1.1习题第1题(4)":"1Q4","1.1.1(5)":"1Q5","1.1第1题.5":"1Q5","1.1第1题(5)":"1Q5","1.1第1.5":"1Q5","1.1第1(5)":"1Q5","习题1.1.1.5":"1Q5","习题1.1.1(5)":"1Q5","习题1.1第1题.5":"1Q5","习题1.1第1.5":"1Q5","习题1.1第1(5)":"1Q5","1.1习题1.5":"1Q5","1.1习题第1题.5":"1Q5","1.1习题1(5)":"1Q5","1.1习题第1题(5)":"1Q5","1.1.2(1)":"1Q6","1.1第2题.1":"1Q6","1.1第2题(1)":"1Q6","1.1第2.1":"1Q6","1.1第2(1)":"1Q6","习题1.1.2.1":"1Q6","习题1.1.2(1)":"1Q6","习题1.1第2题.1":"1Q6","习题1.1第2.1":"1Q6","习题1.1第2(1)":"1Q6","1.1习题2.1":"1Q6","1.1习题第2题.1":"1Q6","1.1习题2(1)":"1Q6","1.1习题第2题(1)":"1Q6","习题1.1第2题":"1Q6","习题1.1.2":"1Q6","1.1第2题":"1Q6","1.1第2":"1Q6","习题1.1第2":"1Q6","1.1习题2":"1Q6","1.1习题第2题":"1Q6","1.1.2(2)":"1Q7","1.1第2题.2":"1Q7","1.1第2题(2)":"1Q7","1.1第2.2":"1Q7","1.1第2(2)":"1Q7","习题1.1.2.2":"1Q7","习题1.1.2(2)":"1Q7","习题1.1第2题.2":"1Q7","习题1.1第2.2":"1Q7","习题1.1第2(2)":"1Q7","1.1习题2.2":"1Q7","1.1习题第2题.2":"1Q7","1.1习题2(2)":"1Q7","1.1习题第2题(2)":"1Q7","1.1.3(1)":"1Q8","1.1第3题.1":"1Q8","1.1第3题(1)":"1Q8","1.1第3.1":"1Q8","1.1第3(1)":"1Q8","习题1.1.3.1":"1Q8","习题1.1.3(1)":"1Q8","习题1.1第3题.1":"1Q8","习题1.1第3.1":"1Q8","习题1.1第3(1)":"1Q8","1.1习题3.1":"1Q8","1.1习题第3题.1":"1Q8","1.1习题3(1)":"1Q8","1.1习题第3题(1)":"1Q8","习题1.1第3题":"1Q8","习题1.1.3":"1Q8","1.1第3题":"1Q8","1.1第3":"1Q8","习题1.1第3":"1Q8","1.1习题3":"1Q8","1.1习题第3题":"1Q8","1.1.3(2)":"1Q9","1.1第3题.2":"1Q9","1.1第3题(2)":"1Q9","1.1第3.2":"1Q9","1.1第3(2)":"1Q9","习题1.1.3.2":"1Q9","习题1.1.3(2)":"1Q9","习题1.1第3题.2":"1Q9","习题1.1第3.2":"1Q9","习题1.1第3(2)":"1Q9","1.1习题3.2":"1Q9","1.1习题第3题.2":"1Q9","1.1习题3(2)":"1Q9","1.1习题第3题(2)":"1Q9","1.1.3(3)":"1Q10","1.1第3题.3":"1Q10","1.1第3题(3)":"1Q10","1.1第3.3":"1Q10","1.1第3(3)":"1Q10","习题1.1.3.3":"1Q10","习题1.1.3(3)":"1Q10","习题1.1第3题.3":"1Q10","习题1.1第3.3":"1Q10","习题1.1第3(3)":"1Q10","1.1习题3.3":"1Q10","1.1习题第3题.3":"1Q10","1.1习题3(3)":"1Q10","1.1习题第3题(3)":"1Q10","第2节":"1K23","第二节":"1K23","例1.2.1":"1E6","例题1.2.1":"1E6","1.2例题1":"1E6","例1.2.2":"1E7","例题1.2.2":"1E7","1.2例题2":"1E7","例1.2.3":"1E9","例题1.2.3":"1E9","1.2例题3":"1E9","例1.2.4":"1E10","例题1.2.4":"1E10","1.2例题4":"1E10","例1.2.5":"1E11","例题1.2.5":"1E11","1.2例题5":"1E11","1.2第1题":"1Q11","1.2第1":"1Q11","习题1.2.1":"1Q11","习题1.2第1":"1Q11","1.2习题1":"1Q11","1.2习题第1题":"1Q11","1.2第2题":"1Q12","1.2第2":"1Q12","习题1.2.2":"1Q12","习题1.2第2":"1Q12","1.2习题2":"1Q12","1.2习题第2题":"1Q12","1.2.3(1)":"1Q13","1.2第3题.1":"1Q13","1.2第3题(1)":"1Q13","1.2第3.1":"1Q13","1.2第3(1)":"1Q13","习题1.2.3.1":"1Q13","习题1.2.3(1)":"1Q13","习题1.2第3题.1":"1Q13","习题1.2第3.1":"1Q13","习题1.2第3(1)":"1Q13","1.2习题3.1":"1Q13","1.2习题第3题.1":"1Q13","1.2习题3(1)":"1Q13","1.2习题第3题(1)":"1Q13","习题1.2第3题":"1Q13","习题1.2.3":"1Q13","1.2第3题":"1Q13","1.2第3":"1Q13","习题1.2第3":"1Q13","1.2习题3":"1Q13","1.2习题第3题":"1Q13","1.2.3(2)":"1Q14","1.2第3题.2":"1Q14","1.2第3题(2)":"1Q14","1.2第3.2":"1Q14","1.2第3(2)":"1Q14","习题1.2.3.2":"1Q14","习题1.2.3(2)":"1Q14","习题1.2第3题.2":"1Q14","习题1.2第3.2":"1Q14","习题1.2第3(2)":"1Q14","1.2习题3.2":"1Q14","1.2习题第3题.2":"1Q14","1.2习题3(2)":"1Q14","1.2习题第3题(2)":"1Q14","1.2第4题":"1Q15","1.2第4":"1Q15","习题1.2.4":"1Q15","习题1.2第4":"1Q15","1.2习题4":"1Q15","1.2习题第4题":"1Q15","1.2第5题":"1Q16","1.2第5":"1Q16","习题1.2.5":"1Q16","习题1.2第5":"1Q16","1.2习题5":"1Q16","1.2习题第5题":"1Q16","1.2第6题":"1Q17","1.2第6":"1Q17","习题1.2.6":"1Q17","习题1.2第6":"1Q17","1.2习题6":"1Q17","1.2习题第6题":"1Q17","1.2.7(1)":"1Q18","1.2第7题.1":"1Q18","1.2第7题(1)":"1Q18","1.2第7.1":"1Q18","1.2第7(1)":"1Q18","习题1.2.7.1":"1Q18","习题1.2.7(1)":"1Q18","习题1.2第7题.1":"1Q18","习题1.2第7.1":"1Q18","习题1.2第7(1)":"1Q18","1.2习题7.1":"1Q18","1.2习题第7题.1":"1Q18","1.2习题7(1)":"1Q18","1.2习题第7题(1)":"1Q18","习题1.2第7题":"1Q18","习题1.2.7":"1Q18","1.2第7题":"1Q18","1.2第7":"1Q18","习题1.2第7":"1Q18","1.2习题7":"1Q18","1.2习题第7题":"1Q18","1.2.7(2)":"1Q19","1.2第7题.2":"1Q19","1.2第7题(2)":"1Q19","1.2第7.2":"1Q19","1.2第7(2)":"1Q19","习题1.2.7.2":"1Q19","习题1.2.7(2)":"1Q19","习题1.2第7题.2":"1Q19","习题1.2第7.2":"1Q19","习题1.2第7(2)":"1Q19","1.2习题7.2":"1Q19","1.2习题第7题.2":"1Q19","1.2习题7(2)":"1Q19","1.2习题第7题(2)":"1Q19","1.2第8题":"1Q20","1.2第8":"1Q20","习题1.2.8":"1Q20","习题1.2第8":"1Q20","1.2习题8":"1Q20","1.2习题第8题":"1Q20","第3节":"1K32","第三节":"1K32","例1.3.1":"1E12","例题1.3.1":"1E12","1.3例题1":"1E12","例1.3.2":"1E13","例题1.3.2":"1E13","1.3例题2":"1E13","1.3第1题":"1Q21","1.3第1":"1Q21","习题1.3.1":"1Q21","习题1.3第1":"1Q21","1.3习题1":"1Q21","1.3习题第1题":"1Q21","1.3第2题":"1Q22","1.3第2":"1Q22","习题1.3.2":"1Q22","习题1.3第2":"1Q22","1.3习题2":"1Q22","1.3习题第2题":"1Q22"}:{"引言":"1K1","回归":"1K5","因子中性化":"1K5","1.1":"1K6","1.1内容精华例1":"1E1","1.1内容精华例2":"1E2","1.1内容精华例3":"1E3","1.1内容精华例4":"1E4","1.1例1":"1E5","1.1例2":"1E6","1.1例3":"1E7","1.1例4":"1E8","1.1例4(1)":"1E8","1.1例4(2)":"1E9","1.1.1.1":"1Q1","习题1.1第1题(1)":"1Q1","1.1.1":"1Q1","习题1.1":"1Q1","1.1.1.2":"1Q2","习题1.1第1题(2)":"1Q2","1.1.1.3":"1Q3","习题1.1第1题(3)":"1Q3","1.1.1.4":"1Q4","习题1.1第1题(4)":"1Q4","1.1.1.5":"1Q5","习题1.1第1题(5)":"1Q5","1.1.2.1":"1Q6","习题1.1第2题(1)":"1Q6","1.1.2":"1Q6","1.1.2.2":"1Q7","习题1.1第2题(2)":"1Q7","1.1.3.1":"1Q8","习题1.1第3题(1)":"1Q8","1.1.3":"1Q8","1.1.3.2":"1Q9","习题1.1第3题(2)":"1Q9","1.1.3.3":"1Q10","习题1.1第3题(3)":"1Q10","1.2":"1K25","1.2例1":"1E10","1.2例2":"1E11","1.2例3":"1E12","1.2例3(1)":"1E12","1.2例3(2)":"1E13","1.2例4":"1E14","1.2例5":"1E15","1.2.1":"1Q11","习题1.2第1题":"1Q11","习题1.2":"1Q11","1.2.2":"1Q12","习题1.2第2题":"1Q12","1.2.3.1":"1Q13","习题1.2第3题(1)":"1Q13","1.2.3":"1Q13","1.2.3.2":"1Q14","习题1.2第3题(2)":"1Q14","1.2.4":"1Q15","习题1.2第4题":"1Q15","1.2.5":"1Q16","习题1.2第5题":"1Q16","1.2.6":"1Q17","习题1.2第6题":"1Q17","1.2.7.1":"1Q18","习题1.2第7题(1)":"1Q18","1.2.7":"1Q18","1.2.7.2":"1Q19","习题1.2第7题(2)":"1Q19","1.2.8":"1Q20","习题1.2第8题":"1Q20","1.3":"1K34","1.3例1":"1E16","1.3例2":"1E17","1.3思考题":"1K39","1.3.1":"1Q21","习题1.3第1题":"1Q21","习题1.3":"1Q21","1.3.2":"1Q22","习题1.3第2题":"1Q22","补充1":"1Q23","补充题一第1题":"1Q23","补充题":"1Q23","补充题1":"1Q23","补充2":"1Q24","补充题一第2题":"1Q24","补充题2":"1Q24","补充3":"1Q25","补充题一第3题":"1Q25","补充题3":"1Q25","配料1":"1Q26","配料模型第1问":"1Q26","配料":"1Q26","配料模型1":"1Q26","配料2":"1Q27","配料模型第2问":"1Q27","配料模型2":"1Q27","配料3":"1Q28","配料模型第3问":"1Q28","配料模型3":"1Q28","配料4":"1Q29","配料模型第4问":"1Q29","配料模型4":"1Q29","配料5":"1Q30","配料模型第5问":"1Q30","配料模型5":"1Q30","":"1K6","第一章":"1K6","线性方程组":"1K6","消元法":"1K6","数域":"1K34","数域上的线性方程组":"1K34","解的情况":"1K25","阶梯形":"1K15","第1章":"1K6","第1节":"1K6","第一节":"1K6","例1.1.1":"1E5","例题1.1.1":"1E5","1.1例题1":"1E5","例1.1.2":"1E6","例题1.1.2":"1E6","1.1例题2":"1E6","例1.1.3":"1E7","例题1.1.3":"1E7","1.1例题3":"1E7","例1.1.4":"1E8","例题1.1.4":"1E8","1.1例题4":"1E8","1.1.1(1)":"1Q1","1.1第1题.1":"1Q1","1.1第1题(1)":"1Q1","1.1第1.1":"1Q1","1.1第1(1)":"1Q1","习题1.1.1.1":"1Q1","习题1.1.1(1)":"1Q1","习题1.1第1题.1":"1Q1","习题1.1第1.1":"1Q1","习题1.1第1(1)":"1Q1","1.1习题1.1":"1Q1","1.1习题第1题.1":"1Q1","1.1习题1(1)":"1Q1","1.1习题第1题(1)":"1Q1","习题1.1第1题":"1Q1","习题1.1.1":"1Q1","1.1第1题":"1Q1","1.1第1":"1Q1","习题1.1第1":"1Q1","1.1习题1":"1Q1","1.1习题第1题":"1Q1","1.1.1(2)":"1Q2","1.1第1题.2":"1Q2","1.1第1题(2)":"1Q2","1.1第1.2":"1Q2","1.1第1(2)":"1Q2","习题1.1.1.2":"1Q2","习题1.1.1(2)":"1Q2","习题1.1第1题.2":"1Q2","习题1.1第1.2":"1Q2","习题1.1第1(2)":"1Q2","1.1习题1.2":"1Q2","1.1习题第1题.2":"1Q2","1.1习题1(2)":"1Q2","1.1习题第1题(2)":"1Q2","1.1.1(3)":"1Q3","1.1第1题.3":"1Q3","1.1第1题(3)":"1Q3","1.1第1.3":"1Q3","1.1第1(3)":"1Q3","习题1.1.1.3":"1Q3","习题1.1.1(3)":"1Q3","习题1.1第1题.3":"1Q3","习题1.1第1.3":"1Q3","习题1.1第1(3)":"1Q3","1.1习题1.3":"1Q3","1.1习题第1题.3":"1Q3","1.1习题1(3)":"1Q3","1.1习题第1题(3)":"1Q3","1.1.1(4)":"1Q4","1.1第1题.4":"1Q4","1.1第1题(4)":"1Q4","1.1第1.4":"1Q4","1.1第1(4)":"1Q4","习题1.1.1.4":"1Q4","习题1.1.1(4)":"1Q4","习题1.1第1题.4":"1Q4","习题1.1第1.4":"1Q4","习题1.1第1(4)":"1Q4","1.1习题1.4":"1Q4","1.1习题第1题.4":"1Q4","1.1习题1(4)":"1Q4","1.1习题第1题(4)":"1Q4","1.1.1(5)":"1Q5","1.1第1题.5":"1Q5","1.1第1题(5)":"1Q5","1.1第1.5":"1Q5","1.1第1(5)":"1Q5","习题1.1.1.5":"1Q5","习题1.1.1(5)":"1Q5","习题1.1第1题.5":"1Q5","习题1.1第1.5":"1Q5","习题1.1第1(5)":"1Q5","1.1习题1.5":"1Q5","1.1习题第1题.5":"1Q5","1.1习题1(5)":"1Q5","1.1习题第1题(5)":"1Q5","1.1.2(1)":"1Q6","1.1第2题.1":"1Q6","1.1第2题(1)":"1Q6","1.1第2.1":"1Q6","1.1第2(1)":"1Q6","习题1.1.2.1":"1Q6","习题1.1.2(1)":"1Q6","习题1.1第2题.1":"1Q6","习题1.1第2.1":"1Q6","习题1.1第2(1)":"1Q6","1.1习题2.1":"1Q6","1.1习题第2题.1":"1Q6","1.1习题2(1)":"1Q6","1.1习题第2题(1)":"1Q6","习题1.1第2题":"1Q6","习题1.1.2":"1Q6","1.1第2题":"1Q6","1.1第2":"1Q6","习题1.1第2":"1Q6","1.1习题2":"1Q6","1.1习题第2题":"1Q6","1.1.2(2)":"1Q7","1.1第2题.2":"1Q7","1.1第2题(2)":"1Q7","1.1第2.2":"1Q7","1.1第2(2)":"1Q7","习题1.1.2.2":"1Q7","习题1.1.2(2)":"1Q7","习题1.1第2题.2":"1Q7","习题1.1第2.2":"1Q7","习题1.1第2(2)":"1Q7","1.1习题2.2":"1Q7","1.1习题第2题.2":"1Q7","1.1习题2(2)":"1Q7","1.1习题第2题(2)":"1Q7","1.1.3(1)":"1Q8","1.1第3题.1":"1Q8","1.1第3题(1)":"1Q8","1.1第3.1":"1Q8","1.1第3(1)":"1Q8","习题1.1.3.1":"1Q8","习题1.1.3(1)":"1Q8","习题1.1第3题.1":"1Q8","习题1.1第3.1":"1Q8","习题1.1第3(1)":"1Q8","1.1习题3.1":"1Q8","1.1习题第3题.1":"1Q8","1.1习题3(1)":"1Q8","1.1习题第3题(1)":"1Q8","习题1.1第3题":"1Q8","习题1.1.3":"1Q8","1.1第3题":"1Q8","1.1第3":"1Q8","习题1.1第3":"1Q8","1.1习题3":"1Q8","1.1习题第3题":"1Q8","1.1.3(2)":"1Q9","1.1第3题.2":"1Q9","1.1第3题(2)":"1Q9","1.1第3.2":"1Q9","1.1第3(2)":"1Q9","习题1.1.3.2":"1Q9","习题1.1.3(2)":"1Q9","习题1.1第3题.2":"1Q9","习题1.1第3.2":"1Q9","习题1.1第3(2)":"1Q9","1.1习题3.2":"1Q9","1.1习题第3题.2":"1Q9","1.1习题3(2)":"1Q9","1.1习题第3题(2)":"1Q9","1.1.3(3)":"1Q10","1.1第3题.3":"1Q10","1.1第3题(3)":"1Q10","1.1第3.3":"1Q10","1.1第3(3)":"1Q10","习题1.1.3.3":"1Q10","习题1.1.3(3)":"1Q10","习题1.1第3题.3":"1Q10","习题1.1第3.3":"1Q10","习题1.1第3(3)":"1Q10","1.1习题3.3":"1Q10","1.1习题第3题.3":"1Q10","1.1习题3(3)":"1Q10","1.1习题第3题(3)":"1Q10","第2节":"1K25","第二节":"1K25","例1.2.1":"1E10","例题1.2.1":"1E10","1.2例题1":"1E10","例1.2.2":"1E11","例题1.2.2":"1E11","1.2例题2":"1E11","例1.2.3":"1E12","例题1.2.3":"1E12","1.2例题3":"1E12","例1.2.4":"1E14","例题1.2.4":"1E14","1.2例题4":"1E14","例1.2.5":"1E15","例题1.2.5":"1E15","1.2例题5":"1E15","1.2第1题":"1Q11","1.2第1":"1Q11","习题1.2.1":"1Q11","习题1.2第1":"1Q11","1.2习题1":"1Q11","1.2习题第1题":"1Q11","1.2第2题":"1Q12","1.2第2":"1Q12","习题1.2.2":"1Q12","习题1.2第2":"1Q12","1.2习题2":"1Q12","1.2习题第2题":"1Q12","1.2.3(1)":"1Q13","1.2第3题.1":"1Q13","1.2第3题(1)":"1Q13","1.2第3.1":"1Q13","1.2第3(1)":"1Q13","习题1.2.3.1":"1Q13","习题1.2.3(1)":"1Q13","习题1.2第3题.1":"1Q13","习题1.2第3.1":"1Q13","习题1.2第3(1)":"1Q13","1.2习题3.1":"1Q13","1.2习题第3题.1":"1Q13","1.2习题3(1)":"1Q13","1.2习题第3题(1)":"1Q13","习题1.2第3题":"1Q13","习题1.2.3":"1Q13","1.2第3题":"1Q13","1.2第3":"1Q13","习题1.2第3":"1Q13","1.2习题3":"1Q13","1.2习题第3题":"1Q13","1.2.3(2)":"1Q14","1.2第3题.2":"1Q14","1.2第3题(2)":"1Q14","1.2第3.2":"1Q14","1.2第3(2)":"1Q14","习题1.2.3.2":"1Q14","习题1.2.3(2)":"1Q14","习题1.2第3题.2":"1Q14","习题1.2第3.2":"1Q14","习题1.2第3(2)":"1Q14","1.2习题3.2":"1Q14","1.2习题第3题.2":"1Q14","1.2习题3(2)":"1Q14","1.2习题第3题(2)":"1Q14","1.2第4题":"1Q15","1.2第4":"1Q15","习题1.2.4":"1Q15","习题1.2第4":"1Q15","1.2习题4":"1Q15","1.2习题第4题":"1Q15","1.2第5题":"1Q16","1.2第5":"1Q16","习题1.2.5":"1Q16","习题1.2第5":"1Q16","1.2习题5":"1Q16","1.2习题第5题":"1Q16","1.2第6题":"1Q17","1.2第6":"1Q17","习题1.2.6":"1Q17","习题1.2第6":"1Q17","1.2习题6":"1Q17","1.2习题第6题":"1Q17","1.2.7(1)":"1Q18","1.2第7题.1":"1Q18","1.2第7题(1)":"1Q18","1.2第7.1":"1Q18","1.2第7(1)":"1Q18","习题1.2.7.1":"1Q18","习题1.2.7(1)":"1Q18","习题1.2第7题.1":"1Q18","习题1.2第7.1":"1Q18","习题1.2第7(1)":"1Q18","1.2习题7.1":"1Q18","1.2习题第7题.1":"1Q18","1.2习题7(1)":"1Q18","1.2习题第7题(1)":"1Q18","习题1.2第7题":"1Q18","习题1.2.7":"1Q18","1.2第7题":"1Q18","1.2第7":"1Q18","习题1.2第7":"1Q18","1.2习题7":"1Q18","1.2习题第7题":"1Q18","1.2.7(2)":"1Q19","1.2第7题.2":"1Q19","1.2第7题(2)":"1Q19","1.2第7.2":"1Q19","1.2第7(2)":"1Q19","习题1.2.7.2":"1Q19","习题1.2.7(2)":"1Q19","习题1.2第7题.2":"1Q19","习题1.2第7.2":"1Q19","习题1.2第7(2)":"1Q19","1.2习题7.2":"1Q19","1.2习题第7题.2":"1Q19","1.2习题7(2)":"1Q19","1.2习题第7题(2)":"1Q19","1.2第8题":"1Q20","1.2第8":"1Q20","习题1.2.8":"1Q20","习题1.2第8":"1Q20","1.2习题8":"1Q20","1.2习题第8题":"1Q20","第3节":"1K34","第三节":"1K34","例1.3.1":"1E16","例题1.3.1":"1E16","1.3例题1":"1E16","例1.3.2":"1E17","例题1.3.2":"1E17","1.3例题2":"1E17","1.3第1题":"1Q21","1.3第1":"1Q21","习题1.3.1":"1Q21","习题1.3第1":"1Q21","1.3习题1":"1Q21","1.3习题第1题":"1Q21","1.3第2题":"1Q22","1.3第2":"1Q22","习题1.3.2":"1Q22","习题1.3第2":"1Q22","1.3习题2":"1Q22","1.3习题第2题":"1Q22"};
     const id=ids[name]||ids[name.replace(/^第[一1]章/,'')];
     if(typeof id==='string'){
       const label=(guide?'高代指导书':'丘维声高等代数')+' · '+(name||'线性方程组');
       return guide?['R0490',id,label,'./qiu-guide.html']:['R0488',id,label,'./qiu-algebra.html'];
     }
     return null;
   }
 }
 {
   const w=v.replace(/^(?:华东师范大学|华东师大|华师大|ecnu)?(?:数学分析)?(?:第五版|第5版)?(?:上册)?[·:：]?/,'');
   const go=(id,t)=>['R0891',id,t,'./ecnu-real.html'];
   if(/^(?:附言|前言|第五版前言|第5版前言|序言|卷首|附言部分)$/.test(w))return go('12K1','第五版前言');
   if(/^(?:附录|附录部分|实数理论|附录(?:i|一|1)(?:[·:：]?实数理论)?)$/.test(w))return go('13K1','附录Ⅰ · 实数理论');
   if(/^(?:积分(?:公式)?表|附录(?:ii|二|2)(?:[·:：]?积分表)?)$/.test(w))return go('14Q1','附录Ⅱ · 积分表');
   const q=w.match(/^(?:附录(?:ii|二|2)[·:：]?)?(?:积分表|积分公式表|积分公式|公式|附录(?:ii|二|2))(?:第)?(\d{1,3})(?:条|式|题|号)?$/);
   if(q&&+q[1]>=1&&+q[1]<=100)return go('14Q'+Number(q[1]),'积分表 · 第 '+Number(q[1])+' 条');
   const real=w.match(/^(?:实数理论|附录(?:一|i|1))(?:第)?(定义|引理|定理)(\d+)$/);
   if(real){
    const j=({定义:[7,11,13,18,22,23,41,44],引理:[5,6,17],定理:[12,13,14,15,16,19,21,22,24,30,32,35,42,44]})[real[1]][+real[2]-1];
    if(j)return go('13K'+j,'实数理论 · '+real[1]+' '+real[2]);
   }
 }
 {
   const jm=v.match(/^(?:吉米(?:多维奇)?|题解第一册)?(?:第|q)?(\d{1,3})题?$/);
   if(jm){
     const n=Number(jm[1]);
     if(n>=17&&n<=30||n>=151&&n<=236)return ['R0545','1Q'+(n<151?n:n-110),'吉米多维奇 · 第 '+n+' 题','./demidovich-real.html'];
   }
   const pk=v.match(/^(?:北大|北京大学(?:数学系)?|方企勤(?:编)?|pku(?:-fang)?|r0533)(.*)$/);
   if(pk){
     const tag=(id,t)=>['R0533',id,'北大 · '+t,'./pku-fang.html'];
     const t=pk[1].replace(/[《》·]/g,'').replace(/^方企勤(?:编)?/,'').replace(/^数学分析/,'').replace(/^(?:第?[一1]册|上册)/,'').replace(/^第?[一1]章/,'');
     const first={'':'1K12','函数':'1K12','预备知识':'1K1','预备':'1K1','逻辑符号':'1K1','集合初步':'1K3','绝对值与不等式':'1K8','函数概念':'1K12','函数的几种特性':'1K25','复合函数与反函数':'1K38','基本初等函数':'1K49','反函数定理':'1K47','反函数':'1K42','复合函数':'1K39','切比雪夫多项式':'1E9','狄利克雷函数':'1K37','章末自测':'1Q3','自测':'1Q3'}[t];
     if(typeof first==='string')return tag(first,t||'第一章 函数');
     const sec=t.replace(/^第([一二三四1-4])节/,(_,x)=>'1.'+({'一':1,'二':2,'三':3,'四':4}[x]||x)).replace(/^§/,'1.');
     const a=sec.match(/^1\.([1-4])(?:例(?:题)?([1-6]))?$/)||sec.match(/^例1\.([1-4])\.([1-6])$/);
     if(a){
       if(!a[2])return tag('1K'+[12,25,38,49][Number(a[1])-1],'第一章 §'+a[1]);
       if(a[1]==='1'||a[1]==='4'&&Number(a[2])<=4)return tag('1E'+(Number(a[2])+(a[1]==='1'?0:6)),'§'+a[1]+' 例 '+a[2]);
     }
     const z=t.match(/^(?:章末)?自(?:编综合题|测)(?:第)?([1-6])题?$/);
     if(z)return tag('1Q'+(+z[1]+2),'章末自测 '+z[1]);
     const q=t.match(/^(?:卷首)?思考题([12])$/);
     if(q)return tag('1Q'+q[1],'卷首思考题 '+q[1]);
     return null;
   }
 }

 {
   const sn=s=>({'一':'1','二':'2','三':'3'}[s]||s);
   const name=v.replace(/^第?(?:二十三|23)章(?:第([一二三1-3])节|§([1-3]))/,(_,a,b)=>'23.'+sn(a||b)).replace(/^第?(?:二十三|23)章(?=习题|定理|例)/,'');
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const match=name.match(/^(?:(?:习题)?23\.([1-3])|第?(?:二十三|23)章总练习题?|23\.4)(?:第|\.)([1-9]\d?)题?((?:\((?:[1-9]|ii?)\)|\.(?:[1-9]|ii?)){0,2})$/);
   if(match){
     const ids={"1.1":"12Q1","1.2.1":"12Q2","1.2.2":"12Q3","1.3.1":"12Q4","1.3.2":"12Q5","1.3.3":"12Q6","1.4.1":"12Q7","1.4.2":"12Q8","1.5":"12Q9","1.6.1":"12Q10","1.6.2":"12Q11","1.6.3":"12Q12","1.7.1":"12Q13","1.7.2":"12Q14","1.8":"12Q15","2.1":"12Q16","2.2.1":"12Q17","2.2.2":"12Q18","2.3":"12Q19","2.4.1":"12Q20","2.4.2":"12Q21","2.4.3":"12Q22","2.4.4":"12Q23","2.4.5":"12Q24","2.4.6":"12Q25","2.5":"12Q26","2.6.1":"12Q27","2.6.2":"12Q28","2.7.1":"12Q29","2.7.2":"12Q30","2.8.1":"12Q31","2.8.2":"12Q32","2.9.1":"12Q33","2.9.2.i":"12Q34","2.9.2.ii":"12Q35","2.10.1":"12Q36","2.10.2":"12Q37","2.11":"12Q38","2.12.1":"12Q39","2.12.2":"12Q40","3.1":"12Q41","3.2":"12Q42","3.3.1":"12Q43","3.3.2":"12Q44","3.3.3":"12Q45","3.4.1":"12Q46","3.4.2":"12Q47","3.5.1":"12Q48","3.5.2":"12Q49","3.6":"12Q50","3.7":"12Q51","3.8":"12Q52","3.9":"12Q53","4.1":"12Q54","4.2":"12Q55","4.3":"12Q56","4.4":"12Q57","4.5":"12Q58","4.6":"12Q59","4.7.1":"12Q60","4.7.2":"12Q61","4.8.1":"12Q62","4.8.2":"12Q63","4.9":"12Q64"},sec=match[1]||'4',q=match[2],parts=match[3].replace(/\(/g,'.').replace(/\)/g,'');
     const base=sec+'.'+q+parts;
     const id=ids[base]||ids[base+'.1']||ids[base+'.i'];
     return id?target(id,(sec==='4'?'第二十三章总练习':'习题 23.'+sec)+' 第 '+q+' 题'+parts.replace(/\.([\di]+)/g,'（$1）')):null;
   }
   const ex=name.match(/^23\.([1-3])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?23\.([1-3])\.(\d+)$/);
   if(ex){
     const id={"2.1":"12E1","2.2":"12E2","2.3":"12E3","2.4":"12E4","3.1":"12E5","3.2":"12E6"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第二十三章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.match(/^定理(23\.\d+)$/);
   if(th){
     const id={"23.1":"12K5","23.2":"12K10","23.3":"12K11","23.4":"12K12","23.5":"12K13","23.6":"12K14","23.7":"12K15","23.8":"12K19","23.9":"12K20","23.10":"12K21","23.11":"12K22","23.12":"12K24","23.13":"12K25","23.14":"12K27","23.15":"12K30","23.16":"12K31","23.17":"12K33","23.18":"12K39","23.19":"12K42"}[th[1]];
     return id?target(id,'第二十三章 · 定理 '+th[1]):null;
   }
   const rs=name.match(/^(?:习题)?23\.([1-3])$/);
   if(rs){
     const i=Number(rs[1])-1;
     return target(name.startsWith('习题')?'12Q'+[1,16,41,54][i]:'12K'+[1,16,32][i],name);
   }
   if(/^(?:第?(?:二十三|23)章总练习题?|23\.4)$/.test(name))return target('12Q54','第二十三章总练习');
   const k={'第二十三章':1,'第23章':1,'向量函数微分学':1,'欧氏空间':1,'向量函数':6,'向量函数的微分':16,'向量中值定理':27,'向量中值不等式':27,'黑塞矩阵':29,'反函数定理和隐函数定理':32,'压缩映射':35}[name];
   if(typeof k==='number')return target('12K'+k,'第二十三章 · '+(k===1?'向量函数微分学':name));
 }

 {
   const exQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?([34]\d{3})题?$/);
   const n=exQ?Number(exQ[1]):0;
   if(n>=4341&&n<=4462)return ['R0550','3Q'+(n-4340),'吉米多维奇 · 第 '+n+' 题','./demidovich-line.html'];
   const secNo=s=>({'一':'1','二':'2','三':'3','四':'4'}[s]||s);
   const jm=v.match(/^(?:吉米(?:多维奇)?|题解第六册)(?:第?(?:八|8)章|8\.)(?:第|§)?(1[4-7])节?$/);
   if(jm)return ['R0550','3K'+(Number(jm[1])-13),'吉米多维奇 · 第八章 §'+jm[1],'./demidovich-line.html'];
   const name=v.replace(/^第?(?:二十二|22)章(?:第([一二三四五六七八九1-9])节|§([1-4]))/,(_,a,b)=>'22.'+secNo(a||b)).replace(/^第?(?:二十二|22)章(?=习题|定理|例)/,'');
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const match=name.match(/^(?:(?:习题)?22\.([1-4])|第?(?:二十二|22)章总练习题?|22\.5)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(match){
     const ids={"1.1.1":"11Q1","1.1.2":"11Q2","1.1.3":"11Q3","1.1.4":"11Q4","1.2":"11Q5","1.3":"11Q6","1.4":"11Q7","2.1.1":"11Q8","2.1.2":"11Q9","2.1.3":"11Q10","2.1.4":"11Q11","2.1.5":"11Q12","2.2":"11Q13","2.3":"11Q14","2.4":"11Q15","3.1.1":"11Q16","3.1.2":"11Q17","3.1.3":"11Q18","3.1.4":"11Q19","3.1.5":"11Q20","3.2":"11Q21","3.3.1":"11Q22","3.3.2":"11Q23","3.3.3":"11Q24","3.4.1":"11Q25","3.4.2":"11Q26","3.5.1":"11Q27","3.5.2":"11Q28","3.6":"11Q29","3.7":"11Q30","3.8":"11Q31","3.9":"11Q32","4.1":"11Q33","4.2":"11Q34","4.3":"11Q35","4.4.1":"11Q36","4.4.2":"11Q37","4.4.3":"11Q38","4.5":"11Q39","4.6":"11Q40","4.7":"11Q41","4.8":"11Q42","4.9.1":"11Q43","4.9.2":"11Q44","5.1.1":"11Q45","5.1.2":"11Q46","5.1.3":"11Q47","5.2.1":"11Q48","5.2.2":"11Q49","5.3.1":"11Q50","5.3.2":"11Q51","5.4":"11Q52","5.5":"11Q53","5.6":"11Q54"},sec=match[1]||'5',q=match[2],v=match[3]||match[4];
     const base=sec+'.'+q;
     const id=v?ids[base+'.'+v]:ids[base]||ids[base+'.1'];
     return id?target(id,(sec==='5'?'第二十二章总练习':'习题 22.'+sec)+' 第 '+q+' 题'+(v?'（'+v+'）':'')):null;
   }
   const ex=name.match(/^22\.([1-4])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?22\.([1-4])\.(\d+)$/);
   if(ex){
     const id={"1.1":"11E1","1.2":"11E2","1.3":"11E3","2.1":"11E4","2.2":"11E5","2.3":"11E6","3.1":"11E7","3.2":"11E8","3.3":"11E9","4.1":"11E10","4.2":"11E11"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第二十二章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.match(/^定理(22\.\d+)$/);
   if(th){
     const id={"22.1":"11K3","22.2":"11K9","22.3":"11K11","22.4":"11K12","22.5":"11K13","22.6":"11K17","22.7":"11K20"}[th[1]];
     return id?target(id,'第二十二章 · 定理 '+th[1]):null;
   }
   const rs=name.match(/^(?:习题)?22\.([1-4])$/);
   if(rs){
     const i=Number(rs[1])-1;
     const code=name.startsWith('习题')?[1,8,16,33,45][i]:null;
     return target(code?'11Q'+code:'11K'+[1,6,13,21][i],name);
   }
   if(/^(?:第?(?:二十二|22)章总练习题?|22\.5)$/.test(name))return target('11Q45','第二十二章总练习');
   const k={'第二十二章':1,'第22章':1,'曲面积分':1,'第一型曲面积分':1,'第二型曲面积分':6,'高斯公式':13,'散度定理':13,'斯托克斯公式':17,'斯托克斯定理':17,'场论初步':21,'场论':21}[name];
   if(typeof k==='number')return target('11K'+k,'第二十二章 · '+(k===1?'曲面积分':name));

 }

 {
   const exQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?([34]\d{3})题?$/);
   const n=exQ?Number(exQ[1]):0;
   if(n>=3984&&n<=4220)return ['R0550','2Q'+(n-3983),'吉米多维奇 · 第 '+n+' 题','./demidovich-line.html'];
   const secNo=s=>({'一':'1','二':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9','十':'10'}[s]||s);
   const jm=v.match(/^(?:吉米(?:多维奇)?|题解第六册)(?:第?(?:八|8)章|8\.)(?:第|§)?([二三四五六七八九十2-9]|10)节?$/);
   if(jm)return ['R0550','2K'+(Number(secNo(jm[1]))-1),'吉米多维奇 · 第八章 §'+secNo(jm[1]),'./demidovich-line.html'];
   const name=v.replace(/^第?(?:二十一|21)章(?:第([一二三四五六七八九1-9])节|§([1-9]))/,(_,a,b)=>'21.'+secNo(a||b)).replace(/^第?(?:二十一|21)章(?=习题|定理|例)/,'');
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const match=name.match(/^(?:(?:习题)?21\.([1-8])|第?(?:二十一|21)章总练习题?|21\.10)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(match){
     const ids={"1.1":"10Q1","1.2":"10Q2","1.3":"10Q3","1.4":"10Q4","1.5":"10Q5","1.6":"10Q6","1.7":"10Q7","1.8":"10Q8","2.1.1":"10Q9","2.1.2":"10Q10","2.1.3":"10Q11","2.1.4":"10Q12","2.2.1":"10Q13","2.2.2":"10Q14","2.2.3":"10Q15","2.2.4":"10Q16","2.3.1":"10Q17","2.3.2":"10Q18","2.3.3":"10Q19","2.3.4":"10Q20","2.4":"10Q21","2.5":"10Q22","2.6.1":"10Q23","2.6.2":"10Q24","2.7":"10Q25","2.8":"10Q26","3.1.1":"10Q27","3.1.2":"10Q28","3.2.1":"10Q29","3.2.2":"10Q30","3.3":"10Q31","3.4":"10Q32","3.5.1":"10Q33","3.5.2":"10Q34","3.5.3":"10Q35","3.5.4":"10Q36","3.5.5":"10Q37","3.6.1":"10Q38","3.6.2":"10Q39","3.6.3":"10Q40","3.7":"10Q41","3.8":"10Q42","3.9":"10Q43","3.10":"10Q44","4.1.1":"10Q45","4.1.2":"10Q46","4.1.3":"10Q47","4.2.1":"10Q48","4.2.2":"10Q49","4.2.3":"10Q50","4.2.4":"10Q51","4.3.1":"10Q52","4.3.2":"10Q53","4.3.3":"10Q54","4.4.1":"10Q55","4.4.2":"10Q56","4.5.1":"10Q57","4.5.2":"10Q58","4.6.1":"10Q59","4.6.2":"10Q60","4.6.3":"10Q61","4.7":"10Q62","4.8.1":"10Q63","4.8.2":"10Q64","4.8.3":"10Q65","4.8.4":"10Q66","5.1.1":"10Q67","5.1.2":"10Q68","5.1.3":"10Q69","5.1.4":"10Q70","5.2.1":"10Q71","5.2.2":"10Q72","5.3.1":"10Q73","5.3.2":"10Q74","5.4.1":"10Q75","5.4.2":"10Q76","5.5":"10Q77","5.6":"10Q78","5.7.1":"10Q79","5.7.2":"10Q80","6.1":"10Q81","6.2":"10Q82","6.3.1":"10Q83","6.3.2":"10Q84","6.4.1":"10Q85","6.4.2":"10Q86","6.5.1":"10Q87","6.5.2":"10Q88","6.6.1":"10Q89","6.6.2":"10Q90","6.6.3":"10Q91","6.7":"10Q92","6.8":"10Q93","6.9":"10Q94","7.1":"10Q95","7.2":"10Q96","7.3":"10Q97","7.4":"10Q98","8.1.1":"10Q99","8.1.2":"10Q100","8.1.3":"10Q101","8.2":"10Q102","8.3.1":"10Q103","8.3.2":"10Q104","10.1.1":"10Q105","10.1.2":"10Q106","10.2.1":"10Q107","10.2.2":"10Q108","10.3":"10Q109","10.4":"10Q110","10.5.1":"10Q111","10.5.2":"10Q112","10.5.3":"10Q113","10.6":"10Q114","10.7":"10Q115","10.8":"10Q116","10.9":"10Q117","10.10":"10Q118","10.11":"10Q119","10.12":"10Q120","10.13":"10Q121","10.14":"10Q122","10.15":"10Q123","10.16.1":"10Q124","10.16.2":"10Q125","10.17":"10Q126"},sec=match[1]||'10',q=match[2],v=match[3]||match[4];
     const base=sec+'.'+q;
     const id=v?ids[base+'.'+v]:ids[base]||ids[base+'.1'];
     return id?target(id,(sec==='10'?'第二十一章总练习':'习题 21.'+sec)+' 第 '+q+' 题'+(v?'（'+v+'）':'')):null;
   }
   const ex=name.match(/^21\.([1-9])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?21\.([1-9])\.(\d+)$/);
   if(ex){
     const id={"2.1":"10E1","2.2":"10E2","2.3":"10E3","2.4":"10E4","3.1":"10E5","3.2":"10E6","3.3":"10E7","3.4":"10E8","4.1":"10E9","4.2":"10E10","4.3":"10E11","4.4":"10E12","4.5":"10E13","4.6":"10E14","5.1":"10E15","5.2":"10E16","5.3":"10E17","5.4":"10E18","5.5":"10E19","5.6":"10E20","6.1":"10E21","6.2":"10E22","6.3":"10E23","6.4":"10E24","6.5":"10E25","6.6":"10E26","6.7":"10E27","6.8":"10E28","7.1":"10E29","7.2":"10E30","7.3":"10E31","8.1":"10E32","8.2":"10E33"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第二十一章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.match(/^定理(21\.\d+)$/);
   if(th){
     const id={"21.1":"10K2","21.2":"10K3","21.3":"10K4","21.4":"10K7","21.5":"10K8","21.6":"10K9","21.7":"10K10","21.8":"10K14","21.9":"10K15","21.10":"10K17","21.11":"10K19","21.12":"10K22","21.13":"10K27","21.14":"10K29","21.15":"10K34","21.16":"10K36","21.17":"10K60","21.18":"10K61","21.19":"10K63","21.20":"10K64","21.21":"10K66"}[th[1]];
     return id?target(id,'第二十一章 · 定理 '+th[1]):null;
   }
   const rs=name.match(/^(?:习题)?21\.([1-9])$/);
   if(rs){
     const i=Number(rs[1])-1;
     const code=name.startsWith('习题')?[1,9,27,45,67,81,95,99][i]:null;
     return target(code?'10Q'+code:'10K'+[1,14,18,25,32,42,52,59,67][i],name);
   }
   if(/^(?:第?(?:二十一|21)章总练习题?|21\.10)$/.test(name))return target('10Q105','第二十一章总练习');
   const k={'第二十一章':1,'第21章':1,'重积分':1,'二重积分的概念':1,'三重积分':32,'重积分的应用':42,'n重积分':52,'多重积分':52,'反常二重积分':59,'一般换元公式':67,'二重积分的变量变换':25,'第二十一章格林公式':19}[name];
   if(typeof k==='number')return target('10K'+k,'第二十一章 · '+(k===1?'重积分':name));
 }

 const lineQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?([34]\d{3})题?$/);
 if(lineQ){
   const n=+lineQ[1],p=n>=3901&&n<=3983?n-3900:n>=4221&&n<=4340?n-4137:0;
   if(p)return ['R0550','1Q'+p,'吉米多维奇 · 第 '+n+' 题','./demidovich-line.html'];
 }
 {
   const part=v.match(/^(?:吉米(?:多维奇)?|题解第六册)(?:第?(?:八|8)章|8\.)(?:第?([一十二三123]+)节?|§(\d+))?$/);
   const sec=part?({'一':1,'十一':2,'十二':3,'十三':4,1:1,11:2,12:3,13:4}[part[1]||part[2]||'1']):{'二重积分':1,'吉米多维奇曲线积分':2,'格林公式':3,'曲线积分在物理学上的应用':4}[v];
   if(typeof sec==='number')return ['R0550','1K'+sec,'吉米多维奇 · 第八章 §'+[1,11,12,13][sec-1],'./demidovich-line.html'];
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const sectionNo=s=>({'一':'1','二':'2'}[s]||s);
   const name=v.replace(/^第?(?:二十|20)章(?:第([一二12])节|§([12]))/,(_,a,b)=>'20.'+sectionNo(a||b)).replace(/^第?(?:二十|20)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?20\.([12])|第?(?:二十|20)章总练习题?|20\.3)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?(?:\((i{1,3})\)|\.(i{1,3}))?$/);
   if(task){
     const ids={"1.1.1":"9Q1","1.1.2":"9Q2","1.1.3":"9Q3","1.1.4":"9Q4","1.1.5":"9Q5","1.1.6":"9Q6","1.1.7":"9Q7","1.2":"9Q8","1.3":"9Q9","1.4.1":"9Q10","1.4.2":"9Q11","1.5":"9Q12","2.1.1.i":"9Q13","2.1.1.ii":"9Q14","2.1.1.iii":"9Q15","2.1.2":"9Q16","2.1.3":"9Q17","2.1.4":"9Q18","2.1.5":"9Q19","2.2":"9Q20","2.3":"9Q21","2.4":"9Q22","2.5.1":"9Q23","2.5.2":"9Q24","3.1.1":"9Q25","3.1.2":"9Q26","3.1.3":"9Q27","3.1.4":"9Q28","3.1.5":"9Q29","3.1.6":"9Q30","3.2.1":"9Q31","3.2.2":"9Q32","3.3.1":"9Q33","3.3.2":"9Q34"},section=task[1]||'3',num=task[2],part=task[3]||task[4],sub=task[5]||task[6];
     if(sub&&!part)return null;
     const key=section+'.'+num+(part?'.'+part:'');
     const id=sub?ids[key+'.'+sub]:ids[key]||ids[key+(part?'.i':'.1')]||(!part&&ids[key+'.1.i']);
     if(!id)return null;
     return target(id,(section==='3'?'第二十章总练习':'习题 20.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'')+(sub?'（'+sub+'）':''));
   }
   const ex=name.match(/^20\.([12])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?20\.([12])\.(\d+)$/);
   if(ex){
     const id={"1.1":"9E1","1.2":"9E2","1.3":"9E3","1.4":"9E4","2.1":"9E5","2.2":"9E6","2.3":"9E7","2.4":"9E8","2.5":"9E9"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第二十章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.match(/^定理(20\.\d+)$/);
   if(th){
     const id={"20.1":"9K6"}[th[1]];
     return id?target(id,'第二十章 · 定理 '+th[1]):null;
   }

   const current={'第二十章':'9K1','第20章':'9K1','曲线积分':'9K1','20.1':'9K1','20.2':'9K10','20.3':'9Q25','习题20.1':'9Q1','习题20.2':'9Q13','第二十章总练习':'9Q25','第二十章总练习题':'9Q25','第20章总练习':'9Q25','第20章总练习题':'9Q25',
   '第一型曲线积分':'9K1','第一类曲线积分':'9K1','弧长积分':'9K1','第二型曲线积分':'9K10','第二类曲线积分':'9K10','两类曲线积分的联系':'9K16','方向余弦与曲线积分':'9K16','路径无关':'9K17','维维安尼曲线':'9Q30'}[name];
   if(typeof current==='string')return target(current,'第二十章 · '+({'9K1':'第一型曲线积分','9K10':'第二型曲线积分','9Q25':'总练习'}[current]||name));
 }

 const paramQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?(3[7-9]\d{2})题?$/);
 if(paramQ){
   const n=+paramQ[1];
   if(n>=3711&&n<=3900)return ['R0549','4Q'+(n-3710),'吉米多维奇 · 第 '+n+' 题','./demidovich-multi.html'];
 }
 {
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const sectionNo=s=>({'一':'1','二':'2','三':'3','四':'4','五':'5'}[s]||s);
   const dem=v.match(/^(?:吉米(?:多维奇)?|题解第五册)(?:第?(?:七|7)章|7\.)(?:第([一二三四五12345])节|§?([12345]))?$/);
   const demSec=dem?sectionNo(dem[1]||dem[2]||'1'):{'带参数的积分':'1','带参数的常义积分':'1','带参数的广义积分':'2','广义积分号下的微分法和积分法':'3','傅里叶积分':'5','傅里叶积分公式':'5'}[v];
   if(typeof demSec==='string')return ['R0549','4K'+demSec,'吉米多维奇 · 第七章 §'+demSec,'./demidovich-multi.html'];
   const name=v.replace(/^第?(?:十九|19)章(?:第([一二三123])节|§([123]))/,(_,a,b)=>'19.'+sectionNo(a||b)).replace(/^第?(?:十九|19)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?19\.([123])|第?(?:十九|19)章总练习题?|19\.4)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?(?:\((ii?)\)|\.(ii?))?$/);
   if(task){
     const ids={"1.1":"8Q1","1.2.1":"8Q2","1.2.2":"8Q3","1.3":"8Q4","1.4.1":"8Q5","1.4.2":"8Q6","1.5.1":"8Q7","1.5.2":"8Q8","1.6":"8Q9","1.7":"8Q10","1.8":"8Q11","1.9":"8Q12","1.10.1":"8Q13","1.10.2":"8Q14","2.1.1":"8Q15","2.1.2":"8Q16","2.1.3.i":"8Q17","2.1.3.ii":"8Q18","2.1.4":"8Q19","2.1.5":"8Q20","2.2":"8Q21","2.3":"8Q22","2.4.1":"8Q23","2.4.2":"8Q24","2.4.3":"8Q25","2.5.1":"8Q26","2.5.2":"8Q27","2.5.3":"8Q28","2.6.1":"8Q29","2.6.2":"8Q30","2.7":"8Q31","2.8":"8Q32","2.9":"8Q33","3.1.1":"8Q34","3.1.2":"8Q35","3.1.3":"8Q36","3.1.4":"8Q37","3.2.1":"8Q38","3.2.2":"8Q39","3.3.1":"8Q40","3.3.2":"8Q41","3.3.3":"8Q42","3.3.4":"8Q43","3.4":"8Q44","3.5":"8Q45","3.6.1":"8Q46","3.6.2":"8Q47","4.1":"8Q48","4.2":"8Q49","4.3":"8Q50","4.4":"8Q51","4.5":"8Q52","4.6.1":"8Q53","4.6.2":"8Q54"},section=task[1]||'4',num=task[2],part=task[3]||task[4],sub=task[5]||task[6];
     if(sub&&!part)return null;
     const key=section+'.'+num+(part?'.'+part:'');
     const id=sub?ids[key+'.'+sub]:ids[key]||ids[key+(part?'.i':'.1')];
     if(!id)return null;
     return target(id,(section==='4'?'第十九章总练习':'习题 19.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'')+(sub?'（'+sub+'）':''));
   }
   const ex=name.match(/^19\.([12])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?19\.([12])\.(\d+)$/);
   if(ex){
     const id={"1.1":"8E1","1.2":"8E2","1.3":"8E3","1.4":"8E4","2.1":"8E5","2.2":"8E6","2.3":"8E7","2.4":"8E8","2.5":"8E9","2.6":"8E10","2.7":"8E11"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第十九章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.match(/^定理(19\.\d+)$/);
   if(th){
     const id={"19.1":"8K2","19.2":"8K3","19.3":"8K4","19.4":"8K5","19.5":"8K6","19.6":"8K7","19.7":"8K9","19.8":"8K10","19.9":"8K11","19.10":"8K15","19.11":"8K16","19.12":"8K17","19.13":"8K18"}[th[1]];
     return id?target(id,'第十九章 · 定理 '+th[1]):null;
   }
   const current={
     '第十九章':'8K1','第19章':'8K1','含参量积分':'8K1','含参数积分':'8K1','含参积分':'8K1',
     '19.1':'8K1','19.2':'8K8','19.3':'8K20','19.4':'8Q48',
     '习题19.1':'8Q1','习题19.2':'8Q15','习题19.3':'8Q34',
     '第十九章总练习':'8Q48','第十九章总练习题':'8Q48','第19章总练习':'8Q48','第19章总练习题':'8Q48',
     '含参量正常积分':'8K1','含参正常积分':'8K1','积分号下求导':'8K4','变限积分求导':'8K5','莱布尼茨积分公式':'8K5',
     '含参量反常积分':'8K8','含参反常积分':'8K8','反常积分一致收敛':'8K8','含参量反常积分的一致收敛性':'8K8',
     '反常积分一致柯西准则':'8K9','反常积分号下求导':'8K16','反常积分换序':'8K17','狄利克雷积分':'8E10',
     '欧拉积分':'8K20','伽马函数':'8K20','伽玛函数':'8K20','γ函数':'8K20','gamma函数':'8K20',
     '贝塔函数':'8K26','贝塔积分':'8K26','β函数':'8K26','b函数':'8K26','beta函数':'8K26'
   }[name];
   if(typeof current==='string'){
      const labels={'8K1':'含参量正常积分','8K8':'含参量反常积分','8K20':'欧拉积分','8Q1':'习题 19.1','8Q15':'习题 19.2','8Q34':'习题 19.3','8Q48':'总练习'};
      return target(current,'第十九章 · '+(labels[current]||name));
   }
 }

 const implicitQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?(3[3-7]\d{2})题?$/);
 if(implicitQ){
   const n=+implicitQ[1];
   const i=n>=3361&&n<=3580?n-3360:n>=3605&&n<=3620?n-3384:n>=3651&&n<=3710?n-3414:0;
   if(i)return ['R0549','3Q'+i,'吉米多维奇 · 第 '+n+' 题','./demidovich-multi.html'];
 }
 {
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const name=v.replace(/^第?(?:十八|18)章(?:第([一二三四1234])节|§([1234]))/,(_,a,b)=>'18.'+({'一':'1','二':'2','三':'3','四':'4'}[a]||a||b)).replace(/^第?(?:十八|18)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?18\.([1234])|第?(?:十八|18)章总练习题?|18\.5)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(task){
     const ids={"1.1":"7Q1","1.2":"7Q2","1.3.1":"7Q3","1.3.2":"7Q4","1.3.3":"7Q5","1.3.4":"7Q6","1.3.5":"7Q7","1.3.6":"7Q8","1.4":"7Q9","1.5":"7Q10","1.6":"7Q11","1.7.1":"7Q12","1.7.2":"7Q13","1.8":"7Q14","1.9":"7Q15","2.1":"7Q16","2.2.1":"7Q17","2.2.2":"7Q18","2.2.3":"7Q19","2.3.1":"7Q20","2.3.2":"7Q21","2.4":"7Q22","2.5.1":"7Q23","2.5.2":"7Q24","2.6":"7Q25","2.7":"7Q26","2.8":"7Q27","2.9":"7Q28","2.10.1":"7Q29","2.10.2":"7Q30","3.1":"7Q31","3.2.1":"7Q32","3.2.2":"7Q33","3.3.1":"7Q34","3.3.2":"7Q35","3.4":"7Q36","3.5":"7Q37","3.6":"7Q38","3.7":"7Q39","3.8":"7Q40","3.9":"7Q41","3.10":"7Q42","3.11":"7Q43","4.1.1":"7Q44","4.1.2":"7Q45","4.1.3":"7Q46","4.2.1":"7Q47","4.2.2":"7Q48","4.3":"7Q49","4.4":"7Q50","4.5":"7Q51","4.6":"7Q52","4.7":"7Q53","5.1":"7Q54","5.2.1":"7Q55","5.2.2":"7Q56","5.3":"7Q57","5.4":"7Q58","5.5":"7Q59","5.6.1":"7Q60","5.6.2":"7Q61","5.7":"7Q62","5.8.1":"7Q63","5.8.2":"7Q64","5.9.1":"7Q65","5.9.2":"7Q66","5.10":"7Q67","5.11":"7Q68","5.12":"7Q69","5.13":"7Q70","5.14":"7Q71"},section=task[1]||'5',num=task[2],part=task[3]||task[4];
     const key=section+'.'+num,id=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
     if(!id)return null;
     return target(id,(section==='5'?'第十八章总练习':'习题 18.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':''));
   }
   const ex=name.match(/^18\.([1234])例(?:题)?(\d+)(?:\((\d+)\)|\.(\d+))?$/)||name.match(/^例(?:题)?18\.([1234])\.(\d+)(?:\((\d+)\)|\.(\d+))?$/);
   if(ex){
     const ids={"1.1":"7E1","1.2":"7E2","1.3":"7E3","1.4":"7E4","1.5":"7E5","2.1":"7E6","2.2":"7E7","2.3":"7E8","2.4":"7E9","2.5":"7E10","3.1":"7E11","3.2":"7E12","3.3":"7E13","3.4":"7E14","4.1":"7E15","4.2":"7E16","4.3":"7E17"},key=ex[1]+'.'+ex[2],part=ex[3]||ex[4],id=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
     return id?target(id,'第十八章 §'+ex[1]+' 例 '+ex[2]+(part?'（'+part+'）':'')):null;
   }
   const th=name.match(/^定理(18\.\d+)$/);
   if(th){
     const id={"18.1":"7K4","18.2":"7K7","18.3":"7K9","18.4":"7K12","18.5":"7K15","18.6":"7K23"}[th[1]];
     return id?target(id,'第十八章 · 定理 '+th[1]):null;
   }
   const current={
     '第十八章':'7K1','第18章':'7K1','隐函数定理及其应用':'7K1','隐函数':'7K1','隐函数定理':'7K4',
     '18.1':'7K1','18.2':'7K10','18.3':'7K16','18.4':'7K21','18.5':'7Q54',
     '习题18.1':'7Q1','习题18.2':'7Q16','习题18.3':'7Q31','习题18.4':'7Q44',
     '第十八章总练习':'7Q54','第十八章总练习题':'7Q54','第18章总练习':'7Q54','第18章总练习题':'7Q54',
     '隐式求导':'7K7','隐函数求导':'7K7','隐函数的导数':'7K7','隐函数组':'7K10','函数行列式':'7K11','雅可比':'7K11','雅可比行列式':'7K11',
     '雅可比矩阵':'7K11','jacobian':'7K11','隐函数组定理':'7K12','反函数定理':'7K15','局部逆':'7K14','反映射':'7K14','逆映射':'7K14',
     '球坐标':'7E9','波动方程':'7E10','几何应用':'7K16','空间切线':'7K17','法平面':'7K18','两曲面交线':'7K19',
     '叉积':'7K19','条件极值':'7K21','约束极值':'7K21','拉格朗日乘数':'7K22','拉格朗日乘数法':'7K22','拉格朗日乘子法':'7K22',
     '拉格朗日乘子':'7K22','拉格朗日乘数定理':'7K23','约束二阶条件':'7K24','笛卡儿叶形线':'7E2','双纽线':'7Q66'
   }[name];
   if(typeof current==='string'){
      const labels={'7K1':'隐函数','7K10':'隐函数组与反函数','7K16':'几何应用','7K21':'条件极值','7Q1':'习题 18.1','7Q16':'习题 18.2','7Q31':'习题 18.3','7Q44':'习题 18.4','7Q54':'总练习'};
      return target(current,'第十八章 · '+(labels[current]||name));
   }
 }

 const diffQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?(3[2-6]\d{2})题?$/);
 if(diffQ){
   const n=+diffQ[1];
   const i=n>=3211&&n<=3360?n-3210:n>=3581&&n<=3604?n-3430:n>=3621&&n<=3650?n-3446:0;
   if(i)return ['R0549','2Q'+i,'吉米多维奇 · 第 '+n+' 题','./demidovich-multi.html'];
 }
 {
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const name=v.replace(/^第?(?:十七|17)章(?:第([一二三四1234])节|§([1234]))/,(_,a,b)=>'17.'+({'一':'1','二':'2','三':'3','四':'4'}[a]||a||b)).replace(/^第?(?:十七|17)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?17\.([1234])|第?(?:十七|17)章总练习题?|17\.5)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(task){
     const ids={"1.1.1":"6Q1","1.1.2":"6Q2","1.1.3":"6Q3","1.1.4":"6Q4","1.1.5":"6Q5","1.1.6":"6Q6","1.1.7":"6Q7","1.1.8":"6Q8","1.1.9":"6Q9","1.1.10":"6Q10","1.2":"6Q11","1.3":"6Q12","1.4":"6Q13","1.5":"6Q14","1.6":"6Q15","1.7":"6Q16","1.8.1":"6Q17","1.8.2":"6Q18","1.9.1":"6Q19","1.9.2":"6Q20","1.10":"6Q21","1.11":"6Q22","1.12":"6Q23","1.13.1":"6Q24","1.13.2":"6Q25","1.14":"6Q26","1.15":"6Q27","1.16.1":"6Q28","1.16.2":"6Q29","1.16.3":"6Q30","1.17":"6Q31","1.18":"6Q32","1.19.1":"6Q33","1.19.2":"6Q34","1.20":"6Q35","2.1.1":"6Q36","2.1.2":"6Q37","2.1.3":"6Q38","2.1.4":"6Q39","2.1.5":"6Q40","2.1.6":"6Q41","2.2":"6Q42","2.3":"6Q43","2.4":"6Q44","2.5":"6Q45","2.6":"6Q46","2.7":"6Q47","2.8.1":"6Q48","2.8.2":"6Q49","2.9":"6Q50","3.1":"6Q51","3.2":"6Q52","3.3":"6Q53","3.4":"6Q54","3.5":"6Q55","3.6.1":"6Q56","3.6.2":"6Q57","3.6.3":"6Q58","3.6.4":"6Q59","3.7.1":"6Q60","3.7.2":"6Q61","3.8.1":"6Q62","3.8.2":"6Q63","3.8.3":"6Q64","3.9":"6Q65","3.10":"6Q66","4.1.1":"6Q67","4.1.2":"6Q68","4.1.3":"6Q69","4.1.4":"6Q70","4.1.5":"6Q71","4.1.6":"6Q72","4.1.7":"6Q73","4.2":"6Q74","4.3":"6Q75","4.4":"6Q76","4.5":"6Q77","4.6":"6Q78","4.7.1":"6Q79","4.7.2":"6Q80","4.7.3":"6Q81","4.7.4":"6Q82","4.8.1":"6Q83","4.8.2":"6Q84","4.8.3":"6Q85","4.9.1":"6Q86","4.9.2":"6Q87","4.9.3":"6Q88","4.10":"6Q89","4.11":"6Q90","4.12":"6Q91","4.13":"6Q92","4.14":"6Q93","4.15":"6Q94","4.16":"6Q95","4.17":"6Q96","4.18":"6Q97","4.19.1":"6Q98","4.19.2":"6Q99","4.19.3":"6Q100","4.20":"6Q101","5.1":"6Q102","5.2":"6Q103","5.3.1":"6Q104","5.3.2":"6Q105","5.4":"6Q106","5.5":"6Q107","5.6":"6Q108","5.7":"6Q109","5.8":"6Q110"},section=task[1]||'5',num=task[2],part=task[3]||task[4];
     const key=section+'.'+num,id=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
     if(!id)return null;
     return target(id,(section==='5'?'第十七章总练习':'习题 17.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':''));
   }
   const ex=name.match(/^17\.([1234])例(?:题)?(\d+)(?:\((\d+)\)|\.(\d+))?$/)||name.match(/^例(?:题)?17\.([1234])\.(\d+)(?:\((\d+)\)|\.(\d+))?$/);
   if(ex){
     const ids={"1.1":"6E1","1.2":"6E2","1.3":"6E3","1.4":"6E4","1.5":"6E5","1.6":"6E6","1.7":"6E7","1.8":"6E8","2.1":"6E9","2.2":"6E10","2.3":"6E11","2.4.1":"6E12","2.4.2":"6E13","2.5":"6E14","2.6":"6E15","2.7":"6E16","3.1":"6E17","3.2":"6E18","3.3":"6E19","4.1":"6E20","4.2":"6E21","4.3":"6E22","4.4":"6E23","4.5":"6E24","4.6":"6E25","4.7":"6E26","4.8":"6E27","4.9":"6E28","4.10":"6E29","4.11":"6E30"},key=ex[1]+'.'+ex[2],part=ex[3]||ex[4],id=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
     return id?target(id,'第十七章 §'+ex[1]+' 例 '+ex[2]+(part?'（'+part+'）':'')):null;
   }
   const th=name.match(/^定理(17\.\d+)$/);
   if(th){
     const id={"17.1":"6K5","17.2":"6K6","17.3":"6K7","17.4":"6K10","17.5":"6K13","17.6":"6K18","17.7":"6K23","17.8":"6K26","17.9":"6K28","17.10":"6K31","17.11":"6K32"}[th[1]];
     return id?target(id,'第十七章 · 定理 '+th[1]):null;
   }
   const diff={
     '第十七章':'6K1','第17章':'6K1','多元函数微分学':'6K1','多元微分':'6K1','多元微分学':'6K1',
     '17.1':'6K1','17.2':'6K12','17.3':'6K17','17.4':'6K21','17.5':'6Q102',
     '习题17.1':'6Q1','习题17.2':'6Q36','习题17.3':'6Q51','习题17.4':'6Q67',
     '第十七章总练习':'6Q102','第十七章总练习题':'6Q102','第17章总练习':'6Q102','第17章总练习题':'6Q102',
     '可微性':'6K1','全微分':'6K1','偏导数':'6K4','偏导':'6K4','切平面':'6K9','法线':'6E6','误差传播':'6E8',
     '链式法则':'6K13','多元复合函数':'6K12','极坐标':'6E10','齐次函数':'6Q47','方向导数':'6K17',
     '梯度':'6K19','高阶偏导':'6K21','混合偏导':'6K23','混合偏导数':'6K23','二阶链式法则':'6K24',
     '多元中值定理':'6K26','多元泰勒公式':'6K28','二元泰勒公式':'6K28','驻点':'6K31','无条件极值':'6K30',
     '海森矩阵':'6K32','二次型':'6K33','鞍点':'6E28','最小二乘':'6E30','最小二乘法':'6E30'
   }[name];
   if(typeof diff==='string'){
      const labels={'6K1':'可微性与全微分','6K12':'复合函数微分法','6K17':'方向导数与梯度','6K21':'泰勒公式与极值问题','6Q1':'习题 17.1','6Q36':'习题 17.2','6Q51':'习题 17.3','6Q67':'习题 17.4','6Q102':'总练习'};
      return target(diff,'第十七章 · '+(labels[diff]||name));
   }
 }

 const multiQ=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?(3[12]\d{2})题?$/);
 if(multiQ){
   const n=+multiQ[1];
   if(n>=3136&&n<=3210)return ['R0549','1Q'+(n-3135),'吉米多维奇 · 第 '+n+' 题','./demidovich-multi.html'];
   return null;
 }
 {
   const target=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const name=v.replace(/^第?(?:十六|16)章(?:第([一二三123])节|§([123]))/,(_,a,b)=>'16.'+({'一':'1','二':'2','三':'3'}[a]||a||b)).replace(/^第?(?:十六|16)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?16\.([123])|第?(?:十六|16)章总练习题?|16\.4)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(task){
     const ids={"1.1.1":"5Q1","1.1.2":"5Q2","1.1.3":"5Q3","1.1.4":"5Q4","1.1.5":"5Q5","1.1.6":"5Q6","1.1.7":"5Q7","1.1.8":"5Q8","1.1.9":"5Q9","1.2":"5Q10","1.3":"5Q11","1.4":"5Q12","1.5":"5Q13","1.6":"5Q14","1.7.1":"5Q15","1.7.2":"5Q16","1.7.3":"5Q17","1.8":"5Q18","1.9.1":"5Q19","1.9.2":"5Q20","1.9.3":"5Q21","1.9.4":"5Q22","1.9.5":"5Q23","1.9.6":"5Q24","1.9.7":"5Q25","1.9.8":"5Q26","1.9.9":"5Q27","1.9.10":"5Q28","1.10":"5Q29","1.11.1":"5Q30","1.11.2":"5Q31","1.11.3":"5Q32","1.12":"5Q33","1.13":"5Q34","1.14":"5Q35","2.1.1":"5Q36","2.1.2":"5Q37","2.1.3":"5Q38","2.1.4":"5Q39","2.1.5":"5Q40","2.1.6":"5Q41","2.1.7":"5Q42","2.2.1":"5Q43","2.2.2":"5Q44","2.2.3":"5Q45","2.2.4":"5Q46","2.2.5":"5Q47","2.2.6":"5Q48","2.2.7":"5Q49","2.3":"5Q50","2.4":"5Q51","2.5":"5Q52","2.6.1":"5Q53","2.6.2":"5Q54","2.7.1":"5Q55","2.7.2":"5Q56","2.7.3":"5Q57","2.7.4":"5Q58","2.8.1":"5Q59","2.8.2":"5Q60","2.8.3":"5Q61","2.8.4":"5Q62","2.9":"5Q63","2.10":"5Q64","3.1.1":"5Q65","3.1.2":"5Q66","3.1.3":"5Q67","3.1.4":"5Q68","3.1.5":"5Q69","3.1.6":"5Q70","3.1.7":"5Q71","3.1.8":"5Q72","3.2":"5Q73","3.3":"5Q74","3.4":"5Q75","3.5":"5Q76","3.6":"5Q77","3.7":"5Q78","3.8":"5Q79","3.9":"5Q80","3.10":"5Q81","4.1":"5Q82","4.2":"5Q83","4.3.1":"5Q84","4.3.2":"5Q85","4.4":"5Q86","4.5":"5Q87","4.6.1":"5Q88","4.6.2":"5Q89","4.7":"5Q90","4.8":"5Q91"}, section=task[1]||'4', num=task[2], part=task[3]||task[4];
     const key=section+'.'+num, id=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
     if(!id)return null;
     return target(id,(section==='4'?'第十六章总练习':'习题 16.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':''));
   }
   const ex=name.match(/^16\.([123])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?16\.([123])\.(\d+)$/);
   if(ex){
     const id={"1.1":"5E1","1.2":"5E2","1.3":"5E3","1.4":"5E4","1.5":"5E5","1.6":"5E6","2.1":"5E7","2.2":"5E8","2.3":"5E9","2.4":"5E10","2.5":"5E11","2.6":"5E12","2.7":"5E13","2.8":"5E14","3.1":"5E15"}[ex[1]+'.'+ex[2]];
     return id?target(id,'第十六章 §'+ex[1]+' 例 '+ex[2]):null;
   }
   const th=name.replace(/['’]/g,'′').match(/^定理(16\.\d+′?)$/);
   if(th){
     const id={"16.1":"5K9","16.2":"5K10","16.3":"5K11","16.4":"5K13","16.5":"5K17","16.6":"5K22","16.7":"5K27","16.8":"5K28","16.9":"5K29","16.10":"5K30","16.3′":"5K12"}[th[1]];
     return id?target(id,'第十六章 · 定理 '+th[1]):null;
   }
   const multi={
     '第十六章':'5K1','第16章':'5K1','多元函数的极限与连续':'5K1','多元函数极限与连续':'5K1',
     '16.1':'5K1','16.2':'5K16','16.3':'5K24','16.4':'5Q82','习题16.1':'5Q1','习题16.2':'5Q36','习题16.3':'5Q65',
     '第十六章总练习':'5Q82','第十六章总练习题':'5Q82','第16章总练习':'5Q82','第16章总练习题':'5Q82',
     '平面点集':'5K1','圆邻域':'5K2','方邻域':'5K2','界点':'5K3','聚点':'5K4','孤立点':'5K4','开域':'5K6',
     '平面点列':'5K8','闭域套':'5K10','聚点定理':'5K11','有限覆盖定理':'5K13','等值线':'5K14',
     '二元函数的极限':'5K16','多元函数的极限':'5K16','二重极限':'5K16','重极限':'5K16','路径极限':'5K17',
     '累次极限':'5K21','迭代极限':'5K21','二元函数的连续性':'5K24','多元函数的连续性':'5K24',
     '全增量':'5K25','偏增量':'5K25','二元复合函数':'5K27','介值性定理':'5K30'
   }[name];
   if(typeof multi==='string'){
      const label={'5K1':'平面点集与多元函数','5K16':'二元函数的极限','5K24':'二元函数的连续性','5Q1':'习题 16.1','5Q36':'习题 16.2','5Q65':'习题 16.3','5Q82':'总练习'}[multi]||name;
      return target(multi,'第十六章 · '+label);
   }
 }

 if(/^(?:吉米(?:多维奇)?)?(?:第|q)?(?:29|30)\d{2}题?$/.test(v)){
    const num=+v.match(/\d{4}/)[0];
    const i=num>=2936&&num<=2985?num-2935:num>=3018&&num<=3027?num-2967:0;
    if(i)return ['R0548','4Q'+i,'吉米多维奇 · 第 '+num+' 题','./demidovich-series.html'];
    if(num>=2986)return null;
 }
 if(/^(?:第?(?:十五|15)章|(?:习题|定理|例题?)?15\.)/.test(v)||/傅[里立]叶|fourier|三角级数|正交|正弦级数|余弦级数|跳点|按段光滑|分段光滑|周期延拓|奇延拓|偶延拓|半区间|吉布斯|贝塞尔|贝塞耳|勒贝格|勒贝古|狄利[克赫]雷核|帕[塞斯]瓦|费耶|费约|狄利[克赫]雷积分|半整数|核质量|波浪号/.test(v)){
   const textbook=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const name=v.replace(/^第?(?:十五|15)章(?:第([一二三123])节|§([123]))/,(_,a,b)=>'15.'+({'一':'1','二':'2','三':'3'}[a]||a||b)).replace(/^第?(?:十五|15)章(?=习题|定理|例)/,'');
   const task=name.match(/^(?:(?:习题)?15\.([123])|第?(?:十五|15)章总练习题?|15\.4)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?(?:\((ii?)\)|\.(ii?)|(ii?))?$/);
   if(task){
      const ids={"1.1.1.i":"4Q1","1.1.1.ii":"4Q2","1.1.2.i":"4Q3","1.1.2.ii":"4Q4","1.1.3":"4Q5","1.2":"4Q6","1.3.1":"4Q7","1.3.2":"4Q8","1.3.3":"4Q9","1.4":"4Q10","1.5":"4Q11","1.6":"4Q12","1.7.1":"4Q13","1.7.2":"4Q14","1.7.3.i":"4Q15","1.7.3.ii":"4Q16","1.7.4":"4Q17","1.7.5":"4Q18","1.8":"4Q19","1.9":"4Q20","1.10":"4Q21","2.1.1":"4Q22","2.1.2":"4Q23","2.1.3":"4Q24","2.1.4":"4Q25","2.2":"4Q26","2.3":"4Q27","2.4":"4Q28","2.5":"4Q29","2.6":"4Q30","2.7.1":"4Q31","2.7.2":"4Q32","2.8.1":"4Q33","2.8.2":"4Q34","3.1":"4Q35","3.2":"4Q36","3.3.1":"4Q37","3.3.2":"4Q38","3.3.3":"4Q39","3.4":"4Q40","3.5":"4Q41","4.1":"4Q42","4.2":"4Q43","4.3":"4Q44","4.4.1":"4Q45","4.4.2":"4Q46","4.5":"4Q47"}, section=task[1]||'4', num=task[2], part=task[3]||task[4], roman=task[5]||task[6]||task[7];
      const key=section+'.'+num+(part?'.'+part:'');
      const code=roman?ids[key+'.'+roman]:ids[key]||ids[key+'.i']||(!part&&(ids[key+'.1']||ids[key+'.1.i']));
      if(!code)return null;
      const label=(section==='4'?'第十五章总练习':'习题 15.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'')+(roman?'（'+roman+'）':'');
      return textbook(code,label);
   }
   const example=name.match(/^(?:习题)?15\.([12])例(?:题)?(\d+)(?:\((ii?)\)|\.(ii?)|(ii?))?$/)||name.match(/^例(?:题)?15\.([12])\.(\d+)(?:\((ii?)\)|\.(ii?)|(ii?))?$/);
   if(example){
      const ids={"1.1":"4E1","1.2":"4E2","1.3":"4E3","2.1":"4E4","2.2":"4E5","2.3":"4E6","2.4.i":"4E7","2.4.ii":"4E8"}, key=example[1]+'.'+example[2], roman=example[3]||example[4]||example[5];
      const id=roman?ids[key+'.'+roman]:ids[key]||ids[key+'.i'];
      if(id)return textbook(id,'第十五章 §'+example[1]+' 例 '+example[2]+(roman?'（'+roman+'）':''));
      return null;
   }
   const theorem=name.match(/^定理(15\.\d+)$/);
   if(theorem){
      const id={"15.1":"4K2","15.2":"4K4","15.3":"4K6"}[theorem[1]];
      if(id)return textbook(id,'第十五章 · 定理 '+theorem[1]);
      return null;
   }
   const fourier={
     '第十五章':'4K1','第15章':'4K1','傅里叶级数':'4K1','傅立叶级数':'4K1','fourier':'4K1','fourier级数':'4K1','三角级数':'4K1',
     '正交':'4K3','正交性':'4K3','正交系':'4K3','三角函数系的正交性':'4K3','傅里叶系数':'4K4','傅立叶系数':'4K4','波浪号':'4K5',
     '跳点':'4K6','傅里叶级数的收敛':'4K6','按段光滑':'4K7','分段光滑':'4K7','傅里叶积分区间':'4K8','周期延拓':'4K9',
     '吉布斯':'4K10','吉布斯现象':'4K10','傅里叶展开':'4K11','傅里叶级数展开':'4K11','非标准周期延拓':'4K12',
     '傅里叶奇偶性':'4K13','正弦级数':'4K14','余弦级数':'4K14','半区间展开':'4K14','半区间':'4K14','奇延拓':'4K14','偶延拓':'4K14',
     '贝塞尔不等式':'4K15','贝塞尔':'4K15','贝塞耳不等式':'4K15','黎曼勒贝格引理':'4K16','黎曼勒贝格':'4K16','黎曼勒贝古引理':'4K16',
     '半整数':'4K17','狄利克雷核':'4K18','狄利赫雷核':'4K18','核质量':'4K19','狄利克雷积分':'4K20','傅里叶收敛定理证明':'4K20',
     '傅里叶右极限':'4K21','傅里叶左极限':'4K22','帕塞瓦尔':'4K23','帕塞瓦尔等式':'4K23','帕斯瓦尔等式':'4K23','费耶尔核':'4K24','费耶尔':'4K24','费约核':'4K24',
     '第十五章总练习':'4Q42','第十五章总练习题':'4Q42','第15章总练习':'4Q42','第15章总练习题':'4Q42',
     '15.1':'4K1','15.2':'4K11','15.3':'4K15','15.4':'4Q42','习题15.1':'4Q1','习题15.2':'4Q22','习题15.3':'4Q35'
   }[name.replace(/[-—–·]/g,'')];
   if(typeof fourier==='string'){
     const label={'4K1':'傅里叶级数','4K11':'一般周期与半区间展开','4K15':'贝塞尔不等式','4Q1':'习题 15.1','4Q22':'习题 15.2','4Q35':'习题 15.3','4Q42':'总练习'}[fourier]||name;
     return textbook(fourier,'第十五章 · '+label);
   }
 }

 if(/^(?:吉米(?:多维奇)?)?(?:第|q)?(?:28|29)\d{2}题?$/.test(v)){
    const num=+v.match(/\d{4}/)[0];
    if(num>=2812&&num<=2935)return ['R0548','3Q'+(num-2811),'吉米多维奇 · 第 '+num+' 题','./demidovich-series.html'];
 }
 if(/^(?:(?:第?十四|第?14)章|(?:习题|定理|例题?)?14\.)/.test(v)||/幂级数|泰勒|半径|收敛区间|收敛圆|欧拉公式|二项式|复指数|复变量|复数项|麦克劳林|阿贝尔定理|柯西.?(?:阿达马|哈达玛)|棣莫弗|展开中心/.test(v)){
   const textbook=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
   const name=v.replace(/^第?(?:十四|14)章(?:第([一二三123])节|§([123]))/,(_,a,b)=>'14.'+({'一':'1','二':'2','三':'3'}[a]||a||b));
   const task=name.match(/^(?:(?:习题)?14\.([123])|第?(?:十四|14)章总练习题?|14\.4)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
   if(task){
      const ids={"1.1.1":"3Q1","1.1.2":"3Q2","1.1.3":"3Q3","1.1.4":"3Q4","1.1.5":"3Q5","1.1.6":"3Q6","1.1.7":"3Q7","1.1.8":"3Q8","1.2.1":"3Q9","1.2.2":"3Q10","1.2.3":"3Q11","1.3":"3Q12","1.4.1":"3Q13","1.4.2":"3Q14","1.5":"3Q15","1.6":"3Q16","1.7":"3Q17","1.8.1":"3Q18","1.8.2":"3Q19","1.9.1":"3Q20","1.9.2":"3Q21","1.10.1":"3Q22","1.10.2":"3Q23","1.10.3":"3Q24","1.11.1":"3Q25","1.11.2":"3Q26","2.1":"3Q27","2.2.1":"3Q28","2.2.2":"3Q29","2.2.3":"3Q30","2.2.4":"3Q31","2.2.5":"3Q32","2.2.6":"3Q33","2.2.7":"3Q34","2.2.8":"3Q35","2.2.9":"3Q36","2.3.1":"3Q37","2.3.2":"3Q38","2.3.3":"3Q39","2.4.1":"3Q40","2.4.2":"3Q41","2.5":"3Q42","3.1":"3Q43","3.2.1":"3Q44","3.2.2":"3Q45","4.1":"3Q46","4.2.1":"3Q47","4.2.2":"3Q48","4.2.3":"3Q49","4.3.1":"3Q50","4.3.2":"3Q51","4.3.3":"3Q52","4.3.4":"3Q53","4.4.1":"3Q54","4.4.2":"3Q55","4.5":"3Q56","4.6.1":"3Q57","4.6.2":"3Q58"}, section=task[1]||'4', num=task[2], part=task[3]||task[4];
      const key=section+'.'+num, code=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
      if(!code)return null;
      const label=(section==='4'?'第十四章总练习':'习题 14.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'');
      return textbook(code,label);
   }
   const example=name.match(/^(?:习题)?14\.([12])例(?:题)?(\d+)$/)||name.match(/^例(?:题)?14\.([12])\.(\d+)$/);
   if(example){
      const id={"1.1":"3E1","1.2":"3E2","1.3":"3E3","1.4":"3E4","1.5":"3E5","1.6":"3E6","1.7":"3E7","2.1":"3E8","2.2":"3E9","2.3":"3E10","2.4":"3E11","2.5":"3E12","2.6":"3E13","2.7":"3E14","2.8":"3E15","2.9":"3E16","2.10":"3E17"}[example[1]+'.'+example[2]];
      if(id)return textbook(id,'第十四章 §'+example[1]+' 例 '+example[2]);
   }
   const theorem=name.match(/^(?:第?(?:十四|14)章)?定理(14\.\d+)$/);
   if(theorem){
      const id={"14.1":"3K2","14.2":"3K4","14.3":"3K6","14.4":"3K7","14.5":"3K8","14.6":"3K9","14.7":"3K10","14.8":"3K11","14.9":"3K13","14.10":"3K14","14.11":"3K16"}[theorem[1]];
      if(id)return textbook(id,'第十四章 · 定理 '+theorem[1]);
   }
   const power={
    '第十四章':'3K1','第14章':'3K1','幂级数':'3K1','展开中心':'3K1','阿贝尔定理':'3K2',
    '收敛半径':'3K3','收敛区间':'3K3','柯西–阿达马公式':'3K6','柯西阿达马公式':'3K6','柯西-阿达马公式':'3K6','柯西哈达玛公式':'3K6',
    '幂级数的唯一性':'3K13','幂级数的乘法':'3K14','函数的幂级数展开':'3K15','幂级数展开':'3K15',
    '泰勒':'3K15','泰勒级数':'3K15','泰勒展开':'3K15','泰勒公式':'3K15','麦克劳林':'3K15','麦克劳林展开':'3K15','泰勒余项':'3K17',
    '二项式':'3E13','广义二项式':'3E13','二项式展开':'3E13',
    '复数项级数':'3K20','复变量的指数函数':'3K20','复变量的指数函数·欧拉公式':'3K20','复幂级数':'3K21','收敛圆':'3K21',
    '复指数':'3K22','复指数函数':'3K22','欧拉公式':'3K23','棣莫弗公式':'3Q43',
    '第十四章总练习':'3Q46','第十四章总练习题':'3Q46','第14章总练习':'3Q46','第14章总练习题':'3Q46',
    '14.1':'3K1','14.2':'3K15','14.3':'3K20','14.4':'3Q46','习题14.1':'3Q1','习题14.2':'3Q27','习题14.3':'3Q43'
   }[name];
   if(typeof power==='string'){
     const label={'3K1':'幂级数','3K15':'函数的幂级数展开','3K20':'复变量的指数函数 · 欧拉公式','3Q1':'习题 14.1','3Q27':'习题 14.2','3Q43':'习题 14.3','3Q46':'总练习'}[power]||name;
     return textbook(power,'第十四章 · '+label);
   }
 }

 const question=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?(27\d{2}|28\d{2})题?$/);
 if(question&&+question[1]>=2716&&+question[1]<=2811)
   return ['R0548','2Q'+(+question[1]-2715),'吉米多维奇 · 第 '+question[1]+' 题','./demidovich-series.html'];
 const textbook=(id,label)=>['R0892',id,label,'./ecnu-lower.html'];
 const task=v.match(/^(?:(?:习题)?13\.([12])|第?(?:十三|13)章总练习题?|13\.3)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
 if(task){
   const ids={"1.1.1":"2Q1","1.1.2":"2Q2","1.1.3":"2Q3","1.1.4":"2Q4","1.1.5":"2Q5","1.2":"2Q6","1.3.1":"2Q7","1.3.2":"2Q8","1.3.3":"2Q9","1.3.4":"2Q10","1.3.5":"2Q11","1.3.6":"2Q12","1.4":"2Q13","1.5":"2Q14","1.6":"2Q15","1.7":"2Q16","1.8":"2Q17","1.9.1":"2Q18","1.9.2":"2Q19","1.9.3":"2Q20","1.9.4":"2Q21","1.9.5":"2Q22","1.9.6":"2Q23","1.10":"2Q24","1.11":"2Q25","1.12":"2Q26","1.13":"2Q27","2.1.1":"2Q28","2.1.2":"2Q29","2.1.3":"2Q30","2.2":"2Q31","2.3":"2Q32","2.4":"2Q33","2.5":"2Q34","2.6":"2Q35","2.7":"2Q36","2.8":"2Q37","2.9.1":"2Q38","2.9.2":"2Q39","2.10":"2Q40","3.1.1":"2Q41","3.1.2":"2Q42","3.2.1":"2Q43","3.2.2":"2Q44","3.3.1":"2Q45","3.3.2":"2Q46","3.4":"2Q47","3.5":"2Q48","3.6":"2Q49","3.7":"2Q50"}, section=task[1]||'3', num=task[2], part=task[3]||task[4];
   const key=section+'.'+num, code=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
   if(!code)return null;
   const label=(section==='3'?'第十三章总练习':'习题 13.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'');
   return textbook(code,label);
 }
 const example=v.match(/^(?:习题)?13\.([12])例(?:题)?(\d+)$/);
 if(example){
    const id={"1.1":"2E1","1.2":"2E2","1.3":"2E3","1.4":"2E4","1.5":"2E5","1.6":"2E6","1.7":"2E7","2.1":"2E8","2.2":"2E9","2.3":"2E10","2.4":"2E11"}[example[1]+'.'+example[2]];
    if(id)return textbook(id,'第十三章 §'+example[1]+' 例 '+example[2]);
 }
 const theorem=v.match(/^定理(13\.\d+)$/);
 if(theorem){
    const id={"13.1":"2K4","13.2":"2K5","13.3":"2K10","13.4":"2K11","13.5":"2K12","13.6":"2K14","13.7":"2K15","13.8":"2K16","13.9":"2K18","13.10":"2K20","13.11":"2K21","13.12":"2K23","13.13":"2K24","13.14":"2K25"}[theorem[1]];
    if(id)return textbook(id,'第十三章 · 定理 '+theorem[1]);
 }
 const uniform={'第十三章':'2K1','第13章':'2K1','函数列与函数项级数':'2K1','函数列与函数项级数的一致收敛性':'2K1',
 '函数列':'2K1','逐点收敛':'2K1','一致收敛':'2K2','一致收敛性':'2K2','尖峰':'2E3','移动尖峰':'2E3',
 '内闭一致':'2K7','内闭一致收敛':'2K7','函数项级数':'2K8','一致柯西准则':'2K10','优级数判别法':'2K12',
 '魏尔斯特拉斯判别法':'2K12','极限换序':'2K16','一致收敛函数列与函数项级数的性质':'2K16',
 '逐项积分':'2K24','逐项求导':'2K25','第十三章总练习':'2Q41','第十三章总练习题':'2Q41','第13章总练习':'2Q41','第13章总练习题':'2Q41',
 '13.1':'2K1','13.2':'2K16','13.3':'2Q41','习题13.1':'2Q1','习题13.2':'2Q28'}[v];
 const section13=v.match(/^第(?:十三|13)章(?:第([一二12])节|§([12]))$/);
 if(section13)return textbook(['二','2'].includes(section13[1]||section13[2])?'2K16':'2K1',v);
 if(typeof uniform==='string'){
    const label={'2K1':'函数列与函数项级数','2K16':'一致收敛的性质','2Q1':'习题 13.1','2Q28':'习题 13.2','2Q41':'总练习'}[uniform]||v;
    return textbook(uniform,'第十三章 · '+label);
 }

 const m=v.match(/^(?:吉米(?:多维奇)?)?(?:第|q)?([0-9]{4})题?$/);
 if(m&&+m[1]>=2546&&+m[1]<=2715)return ['R0548','1Q'+(+m[1]-2545),'吉米多维奇 · 第 '+m[1]+' 题','./demidovich-series.html'];
 const item=v.match(/^(?:(?:习题)?12\.([123])|第(?:十二|12)章总练习题?)(?:第|\.)([1-9]\d?)题?(?:\(([1-9]\d?)\)|\.([1-9]\d?))?$/);
 if(item){
   const ids={"1.1.1":1,"1.1.2":2,"1.1.3":3,"1.1.4":4,"1.1.5":5,"1.2":6,"1.3":7,"1.4":8,"1.5.1":9,"1.5.2":10,"1.6.1":11,"1.6.2":12,"1.6.3":13,"1.7.1":14,"1.7.2":15,"1.7.3":16,"1.7.4":17,"1.8":18,"1.9":19,"1.10":20,"2.1.1":21,"2.1.2":22,"2.1.3":23,"2.1.4":24,"2.1.5":25,"2.1.6":26,"2.1.7":27,"2.1.8":28,"2.1.9":29,"2.1.10":30,"2.2.1":31,"2.2.2":32,"2.2.3":33,"2.2.4":34,"2.2.5":35,"2.2.6":36,"2.3":37,"2.4":38,"2.5":39,"2.6":40,"2.7":41,"2.8.1":42,"2.8.2":43,"2.9.1":44,"2.9.2":45,"2.9.3":46,"2.9.4":47,"2.10.1":48,"2.10.2":49,"2.10.3":50,"2.10.4":51,"2.10.5":52,"2.10.6":53,"2.10.7":54,"2.11":55,"2.12.1":56,"2.12.2":57,"2.13":58,"2.14.1":59,"2.14.2":60,"2.15":61,"3.1.1":62,"3.1.2":63,"3.1.3":64,"3.1.4":65,"3.1.5":66,"3.1.6":67,"3.1.7":68,"3.1.8":69,"3.1.9":70,"3.1.10":71,"3.2.1":72,"3.2.2":73,"3.2.3":74,"3.3":75,"3.4":76,"3.5.1":77,"3.5.2":78,"3.6":79,"3.7":80,"3.8":81,"4.1":82,"4.2":83,"4.3":84,"4.4":85,"4.5.1":86,"4.5.2":87,"4.5.3":88,"4.6":89,"4.7":90,"4.8":91}, section=item[1]||'4', num=item[2], part=item[3]||item[4];
   const key=section+'.'+num, code=part?ids[key+'.'+part]:ids[key]||ids[key+'.1'];
   if(!code)return null;
   const label=(section==='4'?'第十二章总练习':'习题 12.'+section)+' 第 '+num+' 题'+(part?'（'+part+'）':'');
   return ['R0892','1Q'+code,label,'./ecnu-lower.html'];
 }
 const extra={'柯西准则':['1K3','级数的柯西准则'],'比式判别法':['1K10','达朗贝尔判别法'],'根式判别法':['1K12','柯西根式判别法'],'积分判别法':['1K14','积分判别法'],'拉贝判别法':['1K15','拉贝判别法'],'柯西积':['1K28','级数的乘积'],'阿贝尔判别法':['1K31','阿贝尔判别法'],'狄利克雷判别法':['1K32','狄利克雷判别法']}[v];
 if(Array.isArray(extra))return ['R0892',extra[0],'第十二章 · '+extra[1],'./ecnu-lower.html'];
 const target={'第十二章':'1K1','第12章':'1K1','数项级数':'1K1','12.1':'1K1','部分和':'1K1','12.2':'1K7','正项级数':'1K7','12.3':'1K17','一般级数':'1K17','一般项级数':'1K17','交错级数':'1K17','莱布尼茨判别法':'1K18','第十二章总练习':'1Q82','第12章总练习':'1Q82'}[v];
 if(typeof target!=='string')return null;
 const label={'1K1':'数项级数','1K7':'正项级数','1K17':'一般级数','1K18':'莱布尼茨判别法','1Q82':'总练习'}[target];
 return ['R0892',target,'第十二章 · '+label,'./ecnu-lower.html'];
}
function improperJump(filter){
 const v=filter.trim().replace(/\s+/g,'');
 const m=v.match(/^(?:吉米(?:多维奇)?)?第?([0-9]{4})题?$/);
 if(m&&+m[1]>=2334&&+m[1]<=2395)return ['R0547','4Q'+(+m[1]-2333),'反常积分 · 第 '+m[1]+' 题'];
 const target={'第十一章':'11K1','第11章':'11K1','反常积分':'11K1','无穷积分':'11K8','瑕积分':'11K21','11.1':'11K1','11.2':'11K8','11.3':'11K21','狄利克雷':'11K18','阿贝尔':'11K19','柯西主值':'11Q70','主值':'11Q70'}[v];
 return typeof target==='string'?['R0891',target,'第十一章 · 反常积分']:null
}
function readingRows(){
  const direct=seriesJump(filterText)||improperJump(filterText);
  const terms=filterText.trim().toLowerCase().split(/\s+/);
  const bookMatches=(!selection || selection==='数学竞赛') && terms.every(t=>
    'r0589 数学竞赛 高中数学奥林匹克小丛书 小蓝本 小蓝书 刘诗雄 集合 精读 高亮 图文笔记 元素与集合 集合的运算 有限集元素的数目 集合的分划 子集族 集合的性质 分类原则 极端原理 容斥原理'.includes(t));
  const extra=otherReaders.filter(b=>(!selection||b.kind===selection)&&(direct?.[0]===b.id||terms.every(t=>[b.id,b.kind,b.title,b.subtitle,b.meta,b.tags,'精读 高亮 图文笔记'].join(' ').toLowerCase().includes(t))));
  if(direct)extra.sort((a,b)=>Number(b.id===direct[0])-Number(a.id===direct[0]));
  const count=extra.length+Number(bookMatches);
  const matches=(course?.readings||[]).filter(a=>{
    if(selection && a.category!==selection)return false;
    const text=[a.title,a.category,a.summary,a.scope,...(a.sourceIds||[]),...a.sections.flatMap(s=>[s.heading,...s.paragraphs])].join(' ').toLowerCase();
    return terms.every(t=>text.includes(t));
  });
  return `<p role="status" class="digest-source">${count ? count+' 份精读 · ' : ''}${matches.length} 篇笔记</p>`
    + (bookMatches ? setsLink() : '') + extra.map(b=>direct?.[0]===b.id?volumeLink({...b,title:direct[2]}).replace('?from=app','?from=app#'+direct[1]):volumeLink(b)).join('')
    + matches.map(a=>`<button class="digest-row" data-read="${h(a.slug)}" type="button"><small>${h(a.category)}　${h(a.sourceIds?.join(' · ') || '研习课程')}</small><strong>${h(a.title)}</strong><span>${h(a.summary)}</span></button>`).join('');
}
root.addEventListener('input',e=>{
  if(e.target.id!=='digest-query' && e.target.id!=='digest-group')return;
  filterText=root.querySelector('#digest-query').value;
  selection=root.querySelector('#digest-group').value;
  root.querySelector('#digest-list').innerHTML=readingRows();
});
function today() {
  const unit = current.unitInfo;
  const title = reviewing ? '复习' : '今日练习';
  const short = `<p class="hero-note">${completed(unit.questions)} / ${unit.questions.length} 题已掌握</p>`;
  return hero(`${title}　/　单元 ${two(course.units.indexOf(unit) + 1)}`, unit.title, short, drawing(current))
    + (reviewing ? '' : `<div class="sets-strip"><div class="study-inner">${setsLink(true)}<button class="study-row" type="button" data-view="reading">查看全部 ${otherReaders.length+1} 份精读与图文笔记　↗</button></div></div>`)
    + `<div class="study-inner split-content">${exercise()}${courseList()}</div>`;
}

function downloads() {
  const updateAvailable = pack.saved && pack.revision !== course.revision;
  const downloaded = pack.saved && !updateAvailable;
  const displaySize = size(pack.bytes || course.bytes);
  const subtitle = !pack.saved ? '下载后，即使断开网络也能阅读讲义、答题和复习。'
    : updateAvailable ? '已有新版课程，更新后可离线阅读新内容。' : '已保存讲义和练习，可随时离线学习。';
  return hero('离线课程', '我的下载', `<p class="hero-note">${subtitle}</p>`) + `
    <div class="study-inner split-content">
      <section class="page-section">
        <h2>${h(course.title)}</h2>
        <p>${h(course.summary)}</p>
        <dl class="info-rows">
          <div><dt>课程内容</dt><dd>${course.units.length} 个单元 · ${items.length} 题</dd></div>
          <div><dt>精读与代码</dt><dd>${course.readings?.length || 0} 篇</dd></div>
          <div><dt>课程版本</dt><dd>${h(course.revision)}</dd></div>
          <div><dt>更新日期</dt><dd>${h(course.updated)}</dd></div>
          ${pack.saved ? `<div><dt>已保存版本</dt><dd>${h(pack.revision)}</dd></div>` : ''}
          ${displaySize ? `<div><dt>${pack.saved ? '本机课包' : '课程数据'}大小</dt><dd>${displaySize}</dd></div>` : ''}
        </dl>
        <div class="action-pair">
          ${downloaded ? '<button type="button" class="primary" data-view="today">继续学习</button>' :
            `<button type="button" class="primary" data-op="save-pack" ${busy ? 'disabled' : ''}>${busy ? '正在下载…' : updateAvailable ? '更新课包' : '下载离线课包'}</button>`}
          ${pack.saved ? `<button type="button" class="secondary" data-op="remove-pack" ${busy ? 'disabled' : ''}>移除课包</button>` : ''}
        </div>
        <p role="status" class="download-status">${h(statusMessage)}</p>
        ${pack.saved ? '<p class="small-print">移除课包后，答题和收藏记录仍保存在本机。</p>' : ''}
      </section>${courseList()}
    </div>`;
}

function reviewGroup(title, questions, empty, group) {
  return `<section class="page-section">
    <h2>${title}</h2>${questions.length ? `
      <div class="study-list">${questions.map(q => `
        <button type="button" class="study-row review-item" data-review="${group}" data-start="${h(q.id)}">
          <small>${h(q.unitInfo.title)} · 第 ${questionNumber(q)} 题</small><span>${h(q.prompt)}</span>
        </button>`).join('')}
      </div>` : `<p>${empty}</p>`}
  </section>`;
}

function review() {
  const wrong = items.filter(due);
  const stars = items.filter(marked);
  const start = wrong.length ? 'wrong' : stars.length ? 'marked' : '';
  return hero('我的复习', `${wrong.length} 道错题待复习`, `<p class="hero-note">已收藏 ${stars.length} 题</p>`)
    + `<div class="study-inner">
        <div class="review-action">${start ? `<button type="button" class="primary" data-review="${start}">${wrong.length ? '开始错题复习' : '复习收藏题'}</button>` :
          '<button type="button" class="primary" data-view="today">继续练习</button>'}</div>
        <div class="review-grid">
          ${reviewGroup('错题', wrong, '答错的题会自动出现在这里，答对后移出。', 'wrong')}
          ${reviewGroup('收藏', stars, '练习时点「收藏本题」，就能随时回来复习。', 'marked')}
        </div>
      </div>`;
}

function account() {
  return hero('我的学习', `已掌握 ${completed(items)} / ${items.length} 题`,
    `<p class="hero-note">${countDue()} 道错题待复习</p>`) + `
    <div class="study-inner split-content">
      <section class="page-section">
        <h2>学习记录</h2>
        <p>本机保留每次作答、解析和收藏。导出一份记录，即可离开应用继续查阅。</p>
        <dl class="info-rows">
          <div><dt>作答次数</dt><dd>${progress.attempts.length} 次</dd></div>
          <div><dt>已收藏</dt><dd>${items.filter(marked).length} 题</dd></div>
          <div><dt>离线课包</dt><dd>${pack.saved ? '已下载' : '未下载'}</dd></div>
        </dl>
        <button type="button" class="primary" data-op="export">导出学习记录</button>
        <p class="small-print">练习记录与笔记分别保存。可将所有读本已保存的文字、图片和高亮同步至自己的 GitHub 私有仓库。</p>
        <button class="primary" type="button" data-notebook-sync>笔记同步 · GitHub</button>
        <div class="study-list account-links">
          <a class="study-row" href="./sets.html?from=app">《集合》精读与我的笔记</a>
          ${otherReaders.map(b=>`<a class="study-row" href="${b.url}?from=app">${b.title} · 我的笔记</a>`).join('')}
          <button type="button" class="study-row" data-view="downloads">管理离线课包</button>
          <a class="study-row" href="./journal.html#validation-reversal">回归预测实验与代码</a>
          <a class="study-row" href="./library.html">研读书库</a>
          <a class="study-row" href="./#/01">打开网站</a>
          <button type="button" class="study-row install-app" data-op="install">安装 App</button>
        </div>
        <p class="small-print">记录仅保存在当前设备的浏览器或已安装的应用中。清除网站数据前，请先导出记录。</p>
      </section>${courseList()}
    </div>`;
}

function render(moveFocus = true) {
  const panels = { today, reading, downloads, review, account };
  root.innerHTML = header() + panels[view]() + navigation();
  document.title = titles[view] + ' · 量化自学';
  if (moveFocus) {
    root.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function choose(item, startReview = false) {
  if (!item) return;
  reviewing = startReview;
  view = 'today';
  current = item;
  feedback = null;
  alternateInput = false;
  persist();
  render();
}

function updateExercise(focusSelector) {
  const opened = root.querySelector('.study-lesson')?.open;
  root.querySelector('.practice-area').outerHTML = exercise();
  root.querySelector('.study-lesson').open = !!opened;
  const focus = root.querySelector(focusSelector);
  focus?.focus({ preventScroll: true });
  focus?.scrollIntoView({ block: 'nearest' });
}

function parseCoordinate(value) {
  const match = value.normalize('NFKC').match(/^\s*\(?\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)?\s*$/);
  return match ? [Number(match[1]), Number(match[2])].join(',') : '';
}

function checkAnswer(raw) {
  const q = current;
  const answer = raw.trim().normalize('NFKC').replace(/−/g, '-');
  if (q.type === 'choice' && !alternateInput) {
    const index = Number(answer);
    return { answer: q.options[index], correct: index === q.answer, index };
  }
  if (q.type === 'choice') {
    const value = parseCoordinate(answer);
    if (!value) throw new Error('请用逗号分隔横、纵坐标。');
    return { answer, correct: value === parseCoordinate(q.options[q.answer]) };
  }
  const value = q.unit === '%' ? answer.replace(/%$/, '').trim() : answer;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value) || !Number.isFinite(Number(value))) {
    throw new Error('请填写有效数值，可输入小数或负数。');
  }
  return { answer, correct: Math.abs(Number(value) - q.answer) <= (q.tolerance || 0) + 1e-12 };
}

root.addEventListener('submit', event => {
  if (!event.target.matches('#study-answer')) return;
  event.preventDefault();
  if (feedback) return;
  try {
    feedback = checkAnswer(String(new FormData(event.target).get('answer') || ''));
  } catch (error) {
    root.querySelector('#answer-error').textContent = error.message;
    return;
  }
  const record = {
    qid: current.id, prompt: current.prompt, answer: feedback.answer, correct: feedback.correct,
    explanation: current.explanation, at: new Date().toISOString()
  };
  progress.results[current.id] = record;
  progress.attempts.push(record);
  persist();
  render(false);
  const result = root.querySelector('.answer-result');
  result.focus({ preventScroll: true });
  result.scrollIntoView({ block: 'nearest' });
});

function exportRecord() {
  const output = { title: course.title, revision: course.revision, exportedAt: new Date().toISOString(), versions: archive };
  const data = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' });
  const file = document.createElement('a');
  file.href = URL.createObjectURL(data);
  file.download = '量化自学-练习记录-' + output.exportedAt.slice(0, 10) + '.json';
  document.body.append(file);
  file.click();
  file.remove();
  setTimeout(() => URL.revokeObjectURL(file.href), 30000);
}

async function managePack(remove) {
  if (busy) return;
  busy = true;
  statusMessage = remove ? '正在移除课包…' : '正在保存讲义和练习…';
  render(false);
  try {
    if (!window.studyPack) throw new Error('当前浏览器暂时无法离线保存，请换用系统浏览器。');
    if (remove) {
      await window.studyPack.remove();
      pack = await window.studyPack.status();
      statusMessage = '课包已移除。';
    } else {
      pack = await window.studyPack.save();
      statusMessage = '课包已下载，可以离线学习。';
    }
  } catch (error) {
    statusMessage = error.message || '操作未完成，请联网后重试。';
  } finally {
    busy = false;
    if (view === 'downloads') render(false);
  }
}

root.addEventListener('click', event => {
  const control = event.target.closest('button');
  if (!control) return;
  const { op, view: nextView, question, review: group, start } = control.dataset;
  if (control.hasAttribute('data-read')) {
    activeNote=control.dataset.read;
    view='reading';
    render();
    return;
  }
  if (op === 'install') return window.installStudyApp?.();
  if (op === 'reload') return location.reload();
  if (nextView) {
    if (nextView === 'reading') activeNote='';
    view = nextView;
    render();
    return;
  }
  if (question) return choose(getItem(question));
  if (group) {
    const questions = items.filter(group === 'wrong' ? due : marked);
    const index = Math.max(0, questions.findIndex(q => q.id === start));
    queue = questions.slice(index).concat(questions.slice(0, index));
    return choose(queue[0], true);
  }
  switch (op) {
    case 'bookmark':
      progress.bookmarks = marked(current) ? progress.bookmarks.filter(id => id !== current.id)
        : [...progress.bookmarks, current.id];
      persist();
      control.setAttribute('aria-pressed', String(marked(current)));
      control.textContent = marked(current) ? '已收藏' : '收藏本题';
      break;
    case 'retry':
      feedback = null;
      updateExercise('input[name="answer"]');
      break;
    case 'change-input':
      alternateInput = !alternateInput;
      updateExercise('input[name="answer"]');
      break;
    case 'next': {
      if (reviewing) queue.shift();
      const next = reviewing ? queue[0] : items[items.indexOf(current) + 1];
      if (next) return choose(next, reviewing);
      view = reviewing ? 'review' : 'account';
      reviewing = false;
      feedback = null;
      current = items.find(item => !mastered(item)) || items[0];
      alternateInput = false;
      persist();
      render();
      break;
    }
    case 'save-pack': return managePack(false);
    case 'remove-pack': return managePack(true);
    case 'export': exportRecord(); break;
  }
});

function updateConnection() {
  const label = root.querySelector('.study-net');
  if (label) label.textContent = networkLabel();
}
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);

async function startPractice() {
  try {
    course = await window.studyPack.read();
    course.bytes ||= new Blob([JSON.stringify(course)]).size;
    items = course.units.flatMap(unit => unit.questions.map(q => ({ ...q, unitInfo: unit })));
    readProgress();
    const params = new URLSearchParams(location.search);
    const entry = getItem(params.get('q')) || items.find(item => item.unitInfo.id === params.get('unit'));
    if (entry) current = entry;
    const section = params.get('view');
    if (Object.hasOwn(titles, section)) view = section;
    if(params.has('read')){ activeNote=params.get('read'); view='reading'; }
    try {
      if (window.studyPack) pack = await window.studyPack.status();
    } catch {
      statusMessage = '暂时无法检查本机课包，请重新打开应用。';
    }
    render(false);
  } catch {
    root.innerHTML = header() + `<div class="study-inner load-failure">
      <h1>离线读本</h1>
      <p>可打开已缓存在本机的读本。练习课包暂时无法读取，联网后可重新加载。</p>
      <div class="digest"><div class="digest-search">
        <input type="search" id="digest-query" placeholder="书名、章节或吉米多维奇题号" aria-label="搜索精读">
        <select id="digest-group" aria-label="精读栏目"><option value="">全部栏目</option>${[...new Set(otherReaders.map(b=>b.kind))].map(g=>`<option>${h(g)}</option>`).join('')}</select>
      </div><div id="digest-list">${readingRows()}</div></div>
      <button class="primary" type="button" data-op="reload">重新加载</button>
      <a href="./#/01">返回网站</a>
    </div>`;
  }
}

startPractice();

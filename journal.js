const journal = document.getElementById('journal');
let articles = [];
let filter = '';
let query = new URLSearchParams(location.search).get('q') || '';
let lastRead = '';

// Treat all article text as text, even when the author pasted HTML.
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(label, href, className = '') {
  const node = element('a', className, label);
  node.href = href;
  return node;
}

function allowedLink(href) {
  if (typeof href !== 'string') return false;
  if (/^(?:#[a-z0-9-]+|\.\/(?:app\.html|#\/\d{2}))$/.test(href)) return true;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function siteHeader() {
  const header = element('header', 'journal-header');
  const brand = link('量化自学', './#/01', 'journal-brand');
  brand.append(element('small', '', 'QUANTITATIVE LEARNING'));
  const nav = element('nav', 'journal-nav');
  nav.setAttribute('aria-label', '主导航');
  const index = link('研读笔记', '#');
  index.setAttribute('aria-current', 'page');
  nav.append(index, link('研读书库', './library.html'), link('随身练习', './app.html'));
  header.append(brand, nav);
  return header;
}

function metadata(article) {
  const line = element('div', 'journal-meta');
  const date = element('time', '', article.date.replaceAll('-', ' / '));
  date.dateTime = article.date;
  line.append(element('span', '', article.category), date);
  return line;
}

function siteFooter() {
  const footer = element('footer', 'journal-footer');
  footer.append(link('返回量化自学', './#/01'), link('研究实践', './#/35'), link('我的学习', './#/42'));
  return footer;
}

function renderIndex() {
  document.title = '研读笔记 · 量化自学';
  const hero = element('section', 'journal-hero');
  const intro = element('div');
  intro.append(element('h1', '', '研读笔记'), element('p', '', '从一次手算、一个反例，读懂模型背后的假设。'));
  const photo = element('div', 'journal-photo');
  const image = element('img');
  image.src = './assets/derivatives.png';
  image.alt = '';
  photo.append(image);
  hero.append(intro, photo);

  const archive = element('section', 'journal-archive');
  archive.setAttribute('aria-label', '笔记列表');
  const book = link('', './sets.html', 'journal-book');
  const bookTitle = element('div');
  bookTitle.append(element('small', '', '数学竞赛 · 小蓝本高中卷 1'), element('h2', '', '《集合》九讲精读'));
  book.append(bookTitle, element('p', '', '91 道例题与 168 道习题。高亮推导，随题记下思路与草稿图。'),
    element('span', '', '打开精读本'));
  const bookSearch = 'r0589 刘诗雄 数学竞赛 小蓝本高中卷1集合 小蓝书 《集合》九讲精读 图文笔记 高亮 例题 习题 元素与集合 集合的运算 有限集元素的数目 集合的分划 子集族 集合的性质 分类原则 极端原理 容斥原理';
  const moreBooks=[
 [
  "./functions.html",
  "数学竞赛",
  "小蓝本 · 高中卷 2",
  "《函数与函数方程》精读",
  "138 道例题与 110 道习题。核验取值范围、迭代与函数方程的每一步。",
  "r0590 熊斌 小蓝书 映射 单调性 奇偶性 周期性 最值 构造函数 迭代 柯西方程 高中数学奥林匹克小丛书 7 讲 · 138 道例题 · 110 道习题"
 ],
 [
  "./agreeing.html",
  "概率与博弈",
  "Aumann · 1976",
  "分歧与共识精读",
  "共同先验为什么不够？从信息划分、反例到逐轮更新。",
  "r0037 agreeing to disagree robert 奥曼 共同先验 后验概率 贝叶斯 博弈论 论文 · 共同知识与贝叶斯更新"
 ],
 [
  "./hessian.html",
  "金融计量",
  "讲义 · EJ2a",
  "信息矩阵精读",
  "同样的四个观测，为什么算出两种信息量？对照手写符号、样本矩与模拟结果。",
  "r0715 信息量 计量 讲义 海森 Fisher score 方差 得分 协方差 Hessian EJ2a 正态 正态似然 · 得分与 Hessian"
 ],
 [
  "./bivariate.html",
  "金融计量",
  "讲义 · EJ3a",
  "二元正态分布精读",
  "从配方读出条件均值和剩余方差，再检查它们如何连接到回归。",
  "r0717 EJ3a BivariateNormal bivariate normal 二维 联合正态 相关系数 配方 线性回归 OLS 讲义 联合密度 · 条件分布与回归"
 ],
 [
  "./hypothesis.html",
  "计算机与数据工程",
  "Hypothesis · 2019",
  "基于性质的测试精读",
  "排序后看起来有序，为什么仍可能丢掉数据？从性质设计到寻找最小反例。",
  "r0020 编程 property-based testing python Hypothesis 测试 反例 MacIver Hatfield-Dodds 论文 · 生成输入与缩减反例"
 ],
 [
  "./compactness.html",
  "数学分析",
  "MIT · 18.100B",
  "紧致性与序列紧致性精读",
  "从一张可能不可数的开覆盖出发，逐步选出有限子覆盖。附引理 3 的作业详解。",
  "r0934 MIT 18.100B compactness 序列紧 紧致 聚点 可数基 开覆盖 有限子覆盖 度量空间 紧性 分析 I · 可数基与有限子覆盖"
 ],
 [
  "./compact-sets.html",
  "数学分析",
  "2010 · 作业三",
  "紧集与康托集精读",
  "六道主问题与选做证明。核对作业引用的 Rudin 第二章第 12、14、16、30 题，按题号对照不同版本。",
  "r0908 R0908 MIT 18.100B Analysis I compact-sets 直积、有限子覆盖与贝尔纲定理 2010 · 作业三 紧集与康托集 直积、有限子覆盖与贝尔纲定理"
 ],
 [
  "./connected.html",
  "数学分析",
  "2010 · 作业四",
  "连通性与收敛子列精读",
  "四道题。第一题参照同一学期的紧致性讲义，最后一题对比实数和有理数。",
  "r0920 R0920 MIT 18.100B Analysis I connected 可数基、相对拓扑与有理数反例 2010 · 作业四 连通性与收敛子列 可数基、相对拓扑与有理数反例"
 ],
 [
  "./metric-four.html",
  "数学分析",
  "2006 · 作业四",
  "度量与紧性习题四精读",
  "首页标明 2006 年，收录在 2010 年课程的往年题中。按原编号讲解八道正题和三道附加题。",
  "r0945 R0945 MIT 18.100B Analysis I metric-four 开球、紧性与连通性 2006 · 作业四 度量与紧性习题四 开球、紧性与连通性"
 ],
 [
  "./metric-solutions.html",
  "数学分析",
  "2006 · 解答四",
  "度量与紧性解法复盘精读",
  "Xiaoguang Ma 署名的往年题解，收录在 2010 年课程中。对照八道正题的解法，附加题见原题读本。",
  "r0919 R0919 MIT 18.100B Analysis I metric-solutions 八道原解逐步复盘与勘误 2006 · 解答四 度量与紧性解法复盘 八道原解逐步复盘与勘误"
 ],
 [
  "./cantor.html",
  "数学分析",
  "MIT · 专题讲义",
  "康托函数与魔鬼阶梯精读",
  "从删去中间三分之一开始，检查每一步的函数取值和极限性质。",
  "r0931 R0931 MIT 18.100B Analysis I cantor 康托集、区间与阶梯函数 MIT · 专题讲义 康托函数与魔鬼阶梯 康托集、区间与阶梯函数"
 ],
 [
  "./metric-three.html",
  "数学分析",
  "2006 · 作业三",
  "度量与拓扑习题三精读",
  "原页为 2006 年作业，收录在 2010 年课程的往年题中。逐题练习从定义出发验证距离与拓扑。",
  "r0902 R0902 MIT 18.100B Analysis I metric-three 范数、内点、边界与紧集 2006 · 作业三 度量与拓扑习题三 范数、内点、边界与紧集"
 ],
 [
  "./topology-solutions.html",
  "数学分析",
  "2006 · 解答三",
  "度量与拓扑解法复盘精读",
  "对读往年作业三的参考解法，逐项核实论证中的隐含条件。",
  "r0933 R0933 MIT 18.100B Analysis I topology-solutions 度量空间中的证明与勘误 2006 · 解答三 度量与拓扑解法复盘 度量空间中的证明与勘误"
 ],
 [
  "./riemann.html",
  "数学分析",
  "MIT · 专题讲义",
  "黎曼可积与几乎处处连续精读",
  "从区间覆盖的长度估计出发，跟读讲义的各步论证，辨析几乎处处与处处。",
  "r0903 R0903 MIT 18.100B Analysis I riemann 零测集、振幅与黎曼可积性 MIT · 专题讲义 黎曼可积与几乎处处连续 零测集、振幅与黎曼可积性"
 ],
 [
  "./cauchy.html",
  "数学分析",
  "2010 · 作业五",
  "柯西列与上下极限精读",
  "五题与选做题。补齐 Rudin 练习 3.4 和定义 3.16，比较等价关系、柯西列与尾部性质。",
  "r0911 R0911 MIT 18.100B Analysis I cauchy 有理数、极限下界与有限对称差 2010 · 作业五 柯西列与上下极限 有理数、极限下界与有限对称差"
 ],
 [
  "./ordered-fields.html",
  "数学分析",
  "2010 · 作业一",
  "序关系与有序域精读",
  "五道题及不计分小问。对照 Rudin 的序定义、实指数的构造和复数字典序，再回到归纳证明。",
  "r0943 R0943 MIT 18.100B Analysis I ordered-fields 偏序、字典序和阿基米德性质 2010 · 作业一 序关系与有序域 偏序、字典序和阿基米德性质"
 ],
 [
  "./countability.html",
  "数学分析",
  "2010 · 作业二",
  "可数性与度量空间精读",
  "五题含三道教材题。比较有理端点区间与自然数的幂集，再从距离定义识别开闭集。",
  "r0929 R0929 MIT 18.100B Analysis I countability 对角线、可数族与集合的极限点 2010 · 作业二 可数性与度量空间 对角线、可数族与集合的极限点"
 ],
 [
  "./continuous.html",
  "数学分析",
  "2010 · 作业七",
  "连续性与复指数精读",
  "五道题。补读 Rudin 第四章的两道习题，比较点处的连续性、跨缺口的延拓和复指数的幂级数证明。",
  "r0941 R0941 MIT 18.100B Analysis I continuous 离散空间、无理缺口与一致尾估计 2010 · 作业七 连续性与复指数 离散空间、无理缺口与一致尾估计"
 ],
 [
  "./series.html",
  "数学分析",
  "2010 · 作业六",
  "无穷级数与不动点精读",
  "从正项级数的比较到完备空间中的不动点，逐问检验边界情形与估计所需的条件。",
  "r0906 R0906 MIT 18.100B Analysis I series 极限比较、平方可和、幂级数与压缩映射 2010 · 作业六 无穷级数与不动点 极限比较、平方可和、幂级数与压缩映射"
 ],
 [
  "./uniform.html",
  "数学分析",
  "2010 · 作业八",
  "一致连续与单侧极限精读",
  "把序列判据和邻域判据互相转化，追踪连续性、一致连续性和柯西列之间的关系。",
  "r0914 R0914 MIT 18.100B Analysis I uniform 稠密集、单侧极限和一致连续 2010 · 作业八 一致连续与单侧极限 稠密集、单侧极限和一致连续"
 ],
 [
  "./taylor.html",
  "数学分析",
  "2010 · 作业九",
  "导数与泰勒估计精读",
  "从函数差的幂次控制出发，分析可导性、增长速度和三角函数误差，逐题辨析边界。",
  "r0928 R0928 MIT 18.100B Analysis I taylor 幂次条件、中值定理与余项估计 2010 · 作业九 导数与泰勒估计 幂次条件、中值定理与余项估计"
 ],
 [
  "./patterns.html",
  "概率与博弈",
  "Li · 1980",
  "随机序列的等待时间精读",
  "同样长的序列，为何平均等待更久的模式反而更经常先到？从原文算例到鞅、停时、并列命中和有记忆的模型。",
  "r0035 R0035 Shuo-Yen Robert Li Penney Conway probability martingale patterns 停时、重叠权重与竞争概率 Li · 1980 随机序列的等待时间 停时、重叠权重与竞争概率"
 ],
 [
  "./integrals.html",
  "数学分析",
  "2010 · 作业十",
  "黎曼积分与零测集精读",
  "从倒数列上的尖峰到黎曼积分的定义，检验零测集的稠密性与函数之间距离的适用范围。",
  "r0940 R0940 MIT 18.100B Analysis I integrals 达布和、零测集与积分距离 2010 · 作业十 黎曼积分与零测集 达布和、零测集与积分距离"
 ],
 [
  "./improper.html",
  "数学分析",
  "2010 · 作业十一",
  "反常积分与收敛判别精读",
  "对照教材中的定义和原题，分别考察零点、无穷远处的收敛，推导临界指数与反例。",
  "r0922 R0922 MIT 18.100B Analysis I improper 积分端点、幂次比较与绝对收敛 2010 · 作业十一 反常积分与收敛判别 积分端点、幂次比较与绝对收敛"
 ],
 [
  "./function-series.html",
  "数学分析",
  "2010 · 作业十二",
  "函数列与泰勒级数精读",
  "追踪极限和求导、积分交换的前提，区别泰勒级数的收敛和原函数的可恢复性。",
  "r0924 R0924 MIT 18.100B Analysis I function-series 一致收敛、逐项求导与光滑性 2010 · 作业十二 函数列与泰勒级数 一致收敛、逐项求导与光滑性"
 ],
 [
  "./density.html",
  "测度与积分",
  "MIT · 第十六讲",
  "积分空间的稠密逼近精读",
  "逐步补全测度与积分讲义，比较有限次幂可积与一致逼近所需的条件。",
  "r0969 R0969 density 积分空间的稠密逼近 MIT 18.125 · 2003 简单函数、Lusin 定理与连续函数逼近 MIT · 第十六讲 简单函数、Lusin 定理与连续函数逼近"
 ],
 [
  "./cne.html",
  "投资组合",
  "CNE5 · 2013 年 9 月",
  "中国股票因子风险模型精读",
  "研读 MSCI 的历史产品说明。用虚构样本演示市场与行业分解，检查预测偏差和样本外误差，不重建商业模型。",
  "r0300 R0300 cne 中国股票因子风险模型 MSCI · Barra China Equity Model 行业约束、风险分解与模型验证 CNE5 · 2013 年 9 月 行业约束、风险分解与模型验证"
 ],
 [
  "./use.html",
  "投资组合",
  "USE4 · 2013 年 10 月",
  "美国股票因子风险模型精读",
  "解读 MSCI 的 USE4 产品说明，辨别文档陈述、通用模型和独立教学实验。",
  "r0301 R0301 use 美国股票因子风险模型 MSCI · Barra US Equity Model 协方差校准、优化偏差与特异风险 USE4 · 2013 年 10 月 协方差校准、优化偏差与特异风险"
 ],
 [
  "./fomc.html",
  "国际金融与研究写作",
  "Kurov 等 · 2021",
  "美联储公告前的收益漂移精读",
  "比较公告前二十四小时与前一交易日开盘两个窗口，复算均值差、检验口径与回归，讨论分期与小样本识别问题。",
  "r0885 R0885 fomc 美联储公告前的收益漂移 A. Kurov · M. Halova Wolfe · T. Gilbert · Finance Research Letters 40, 101781 事件窗口、记者会分组和不确定性 Kurov 等 · 2021 事件窗口、记者会分组和不确定性"
 ],
 [
  "./measure-start.html",
  "测度与积分",
  "MIT · 第一讲",
  "可测集合与可测函数精读",
  "从原像出发证明复合与配对的可测性，对照 Borel 集与生成族。",
  "r0960 R0960 measure-start 可测集合与可测函数 MIT 18.125 · 2003 集合运算、可测复合与生成族 MIT · 第一讲 集合运算、可测复合与生成族"
 ],
 [
  "./measure-two.html",
  "测度与积分",
  "MIT · 第二讲",
  "可测函数与勒贝格积分的定义精读",
  "观察简单函数怎样逼近可测函数，证明上极限与下极限的可测性，推到非负积分的定义。",
  "r0964 R0964 measure-two 可测函数与勒贝格积分的定义 MIT 18.125 · 2003 射线判别、上下极限与积分定义 MIT · 第二讲 射线判别、上下极限与积分定义"
 ],
 [
  "./measure-three.html",
  "测度与积分",
  "MIT · 第三讲",
  "黎曼可积性与测度的连续性精读",
  "结合零测集，检查黎曼可积的判据、测度的上下连续性和非负积分的基本性质。",
  "r0958 R0958 measure-three 黎曼可积性与测度的连续性 MIT 18.125 · 2003 可积判据、递增递减集合与非负积分 MIT · 第三讲 可积判据、递增递减集合与非负积分"
 ],
 [
  "./littlewood.html",
  "测度与积分",
  "2021 · 作业四",
  "可测集的有限区间逼近精读",
  "用对称差控制误差，双向证明有限区间逼近与可测性的关系，再处理平移和伸缩。",
  "r1037 R1037 littlewood 可测集的有限区间逼近 MIT 18.102 · 2021 原像、外测度与李特尔伍德第一原理 2021 · 作业四 原像、外测度与李特尔伍德第一原理"
 ],
 [
  "./sequence-dual.html",
  "测度与积分",
  "2021 · 作业一",
  "序列空间、完备性与对偶精读",
  "从有限和推到无穷维的范数，逐步证明完备性、非紧性与连续泛函的表示。",
  "r1087 R1087 sequence-dual 序列空间、完备性与对偶 MIT 18.102 · 2021 序列不等式、完备性与线性泛函 2021 · 作业一 序列不等式、完备性与线性泛函"
 ],
 [
  "./operator-two.html",
  "测度与积分",
  "2021 · 作业二",
  "算子求逆、商空间与闭值域精读",
  "先算可逆扰动的范围，再辨析商空间的完备性与闭值域，追踪不完备时失效的结论。",
  "r1044 R1044 operator-two 算子求逆、商空间与闭值域 MIT 18.102 · 2021 几何级数、商范数与闭图反例 2021 · 作业二 几何级数、商范数与闭图反例"
 ],
 [
  "./adjoint-three.html",
  "测度与积分",
  "2021 · 作业三",
  "对偶算子与开集分解精读",
  "从延拓极限泛函到移位的对偶，区分有限截断与无穷维结论，再证明平移不变性与开集的可数分解。",
  "r1052 R1052 adjoint-three 对偶算子与开集分解 MIT 18.102 · 2021 泛函延拓、移位与实线上的区间 2021 · 作业三 泛函延拓、移位与实线上的区间"
 ],
 [
  "./lp-density.html",
  "测度与积分",
  "2021 · 作业七",
  "函数空间的稠密性与内积精读",
  "从有限区间走到整条实轴，区分有限指数与无穷指数，再由范数一步步恢复内积。",
  "r1054 R1054 lp-density 函数空间的稠密性与内积 MIT 18.102 · 2021 可分性、乘法算子与极化恒等式 2021 · 作业七 可分性、乘法算子与极化恒等式"
 ],
 [
  "./egorov.html",
  "测度与积分",
  "2021 · 作业五",
  "可测函数与叶戈罗夫定理精读",
  "从集合运算到扩充实数上的可测函数，再用可求和的例外集把几乎处处收敛转为近一致收敛。",
  "r1050 R1050 egorov 可测函数与叶戈罗夫定理 MIT 18.102 · 2021 有限测度、可测拼接与近一致收敛 2021 · 作业五 有限测度、可测拼接与近一致收敛"
 ],
 [
  "./integral-six.html",
  "测度与积分",
  "2021 · 作业六",
  "积分极限与函数逼近精读",
  "从少量例外点外的连续逼近走到积分范数逼近，逐步证明黎曼－勒贝格引理。",
  "r1072 R1072 integral-six 积分极限与函数逼近 MIT 18.102 · 2021 阶梯函数、积分逼近与傅里叶系数 2021 · 作业六 阶梯函数、积分逼近与傅里叶系数"
 ],
 [
  "./hilbert-eight.html",
  "测度与积分",
  "2021 · 作业八",
  "正交系与索博列夫嵌入精读",
  "由正交系的闭线性张成和最佳逼近引出周期索博列夫空间，解释何时能选取连续代表。",
  "r1062 R1062 hilbert-eight 正交系与索博列夫嵌入 MIT 18.102 · 2021 正交投影、加权傅里叶级数与嵌入 2021 · 作业八 正交投影、加权傅里叶级数与嵌入"
 ],
 [
  "./functional-midterm.html",
  "测度与积分",
  "2021 · 期中试题",
  "完备性、商范数与本质上确界精读",
  "从柯西列中的双重量词出发，证明五道题的八项结论，并用反例核查各题的前提。",
  "r1053 R1053 functional-midterm 完备性、商范数与本质上确界 MIT 18.102 · 2021 利普希茨函数、商范数、一致有界与简单函数 2021 · 期中试题 利普希茨函数、商范数、一致有界与简单函数"
 ],
 [
  "./monotone.html",
  "测度与积分",
  "MIT · 第四讲",
  "单调收敛与法图引理精读",
  "从简单函数的可加性出发，证明积分何时能穿过递增极限，以及一般非负序列只能先得到哪一侧的不等式。",
  "r0973 R0973 monotone 单调收敛与法图引理 MIT 18.125 · 2003 单调收敛、非负和与下极限 MIT · 第四讲 单调收敛、非负和与下极限"
 ],
 [
  "./dominated.html",
  "测度与积分",
  "MIT · 第五讲",
  "可积函数与控制收敛精读",
  "把正负部分的积分合成实值积分，辨认公共可积控制函数的作用，检验极限与积分能否交换。",
  "r0957 R0957 dominated 可积函数与控制收敛 MIT 18.125 · 2003 绝对可积、积分线性与极限交换 MIT · 第五讲 绝对可积、积分线性与极限交换"
 ],
 [
  "./outer-volume.html",
  "测度与积分",
  "MIT · 第六讲",
  "从矩形体积到勒贝格外测度精读",
  "把矩形上的体积逐层扩展到开集和任意集合，逐步追踪紧性与覆盖在证明中的用途。",
  "r0966 R0966 outer-volume 从矩形体积到勒贝格外测度 MIT 18.125 · 2003 有限并、开集、紧集与外测度 MIT · 第六讲 有限并、开集、紧集与外测度"
 ],
 [
  "./attribution.html",
  "投资组合",
  "1985 · Brinson 与 Fachler",
  "非美股票组合的业绩归因精读",
  "复核论文三张统计表与三市场算例，核对德国一行的印刷差错，比较基准、交互项和多期链接对结论的影响。",
  "r0310 R0310 attribution 非美股票组合的业绩归因 G. Brinson 与 N. Fachler 基准、市场配置、选股与交互项 1985 · Brinson 与 Fachler 基准、市场配置、选股与交互项"
 ],
 [
  "./measurable-volume.html",
  "测度与积分",
  "MIT · 第七讲",
  "勒贝格可测集与可数可加性精读",
  "从有限范围内的内外逼近走到一般可测集，拆解紧集逼近、可数并与分块计量。",
  "r0961 R0961 measurable-volume 勒贝格可测集与可数可加性 MIT 18.125 · 2003 内外逼近、可数可加性与局部化 MIT · 第七讲 内外逼近、可数可加性与局部化"
 ],
 [
  "./regular-sets.html",
  "测度与积分",
  "MIT · 第八讲",
  "测度正则性与可测性判据精读",
  "研究开集和闭集夹逼的误差，并用任意测试集的分割关系辨别可测性。",
  "r0971 R0971 regular-sets 测度正则性与可测性判据 MIT 18.125 · 2003 正则性、完备性与分割判据 MIT · 第八讲 正则性、完备性与分割判据"
 ],
 [
  "./translation-volume.html",
  "测度与积分",
  "MIT · 第九讲",
  "平移不变性与不可测集精读",
  "从勒贝格测度的平移不变性出发，追踪不可测集构造中的可数性和选择步骤，讨论线性变换下的体积。",
  "r0963 R0963 translation-volume 平移不变性与不可测集 MIT 18.125 · 2003 平移、代表元、线性变换与体积 MIT · 第九讲 平移、代表元、线性变换与体积"
 ],
 [
  "./projection-nine.html",
  "测度与积分",
  "2021 · 作业九",
  "光滑逼近与闭凸集投影精读",
  "从局部平均逼近函数，走到闭凸集内最近点的存在性和唯一性。",
  "r0985 R0985 projection-nine 光滑逼近与闭凸集投影 MIT 18.102 · 2021 卷积、光滑逼近与最佳逼近 2021 · 作业九 卷积、光滑逼近与最佳逼近"
 ],
 [
  "./compact-ten.html",
  "测度与积分",
  "2021 · 作业十",
  "紧算子、移位与谱精读",
  "比较积分如何抑制振荡，追踪移位算子的特征值、近似特征向量和谱边界。",
  "r0984 R0984 compact-ten 紧算子、移位与谱 MIT 18.102 · 2021 紧性、积分算子与移位算子 2021 · 作业十 紧性、积分算子与移位算子"
 ],
 [
  "./functional-final.html",
  "测度与积分",
  "2021 · 期末试题",
  "傅里叶系数、积分极限与算子谱精读",
  "拆解五道期末题，辨别逐点和范数极限、紧性与谱的不同检验。",
  "r1074 R1074 functional-final 傅里叶系数、积分极限与算子谱 MIT 18.102 · 2021 傅里叶分析、极限与谱 2021 · 期末试题 傅里叶分析、极限与谱"
 ],
 [
  "./shortfall.html",
  "投资组合",
  "1988 · André F. Perold",
  "执行缺口与交易成本精读",
  "用两本独立的现金与持仓账复核执行缺口，检查原文附录的符号，比较速度、逆向选择、基准与容量。",
  "r0327 R0327 shortfall 执行缺口与交易成本 André F. Perold 纸面组合、逆向选择、资金守恒与未成交成本 1988 · André F. Perold 纸面组合、逆向选择、资金守恒与未成交成本"
 ],
 [
  "./product-ten.html",
  "测度与积分",
  "MIT · 第十讲",
  "正线性泛函与黎兹表示定理精读",
  "由连续函数上的积分出发，分析正线性泛函怎样确定开集上的质量。",
  "r0977 R0977 product-ten 正线性泛函与黎兹表示定理 MIT 18.125 · 2003 正性、紧支撑与测度的构造 MIT · 第十讲 正性、紧支撑与测度的构造"
 ],
 [
  "./product-eleven.html",
  "测度与积分",
  "MIT · 第十一讲",
  "卢津定理与半连续逼近精读",
  "将集合的内外逼近转化成函数的连续近似，说明例外集与积分误差的区别。",
  "r0974 R0974 product-eleven 卢津定理与半连续逼近 MIT 18.125 · 2003 卢津定理、半连续性和逼近 MIT · 第十一讲 卢津定理、半连续性和逼近"
 ],
 [
  "./product-twelve.html",
  "测度与积分",
  "MIT · 第十二讲",
  "几乎处处收敛与逐项积分精读",
  "从卢津定理的推论过渡到控制收敛、逐项积分和可数可加性。",
  "r0955 R0955 product-twelve 几乎处处收敛与逐项积分 MIT 18.125 · 2003 可测函数、控制收敛与积分级数 MIT · 第十二讲 可测函数、控制收敛与积分级数"
 ],
 [
  "./egoroff-limit.html",
  "测度与积分",
  "MIT · 第十三讲",
  "叶戈罗夫定理与收敛方式精读",
  "从有限测度条件出发，比较点态、近一致与依测度收敛，并用子列证明积分极限。",
  "r0972 R0972 egoroff-limit 叶戈罗夫定理与收敛方式 MIT 18.125 · 2003 近一致收敛、依测度收敛与子列 MIT · 第十三讲 近一致收敛、依测度收敛与子列"
 ],
 [
  "./convex-fourteen.html",
  "测度与积分",
  "MIT · 第十四讲",
  "凸函数与积分不等式精读",
  "从割线与支撑线推到积分不等式，追踪归一化、等号条件与可积性。",
  "r0965 R0965 convex-fourteen 凸函数与积分不等式 MIT 18.125 · 2003 支撑线、詹森、赫尔德和闵可夫斯基不等式 MIT · 第十四讲 支撑线、詹森、赫尔德和闵可夫斯基不等式"
 ],
 [
  "./lp-fifteen.html",
  "测度与积分",
  "MIT · 第十五讲",
  "勒贝格空间与完备性精读",
  "构造完备性的证明，并用移动区间和尖峰区分逐点收敛与各阶范数收敛。",
  "r0956 R0956 lp-fifteen 勒贝格空间与完备性 MIT 18.125 · 2003 等价类、范数、柯西列与反例 MIT · 第十五讲 等价类、范数、柯西列与反例"
 ],
 [
  "./real-one.html",
  "数学分析",
  "2006 · 作业一",
  "从上确界到实指数精读",
  "从正实根定义分数幂，借上确界推广到实指数，检查复数序与乘法能否相容。",
  "r0937 R0937 real-one 从上确界到实指数 MIT 18.100B · 2006 有理次幂、上确界、复数序与无理性 2006 · 作业一 有理次幂、上确界、复数序与无理性"
 ],
 [
  "./real-two.html",
  "数学分析",
  "2006 · 作业二",
  "上下界、等势与聚点精读",
  "把双射、序列极限和开球语言放在一起，通过具体构造检验集合的边界与基数。",
  "r0916 R0916 real-two 上下界、等势与聚点 MIT 18.100B · 2006 界、等势、聚点、复数与内部 2006 · 作业二 界、等势、聚点、复数与内部"
 ],
 [
  "./lp-inclusion.html",
  "测度与积分",
  "MIT · 第十七讲",
  "勒贝格空间的包含关系精读",
  "改变底空间与指数，区分有限测度、序列及实轴上的包含关系。",
  "r0967 R0967 lp-inclusion 勒贝格空间的包含关系 MIT 18.125 · 2003 有限测度、幂函数与包含关系 MIT · 第十七讲 有限测度、幂函数与包含关系"
 ],
 [
  "./real-one-sol.html",
  "数学分析",
  "2006 · 作业一解答",
  "实指数与有序域的证明复核精读",
  "逐步复核第一份作业参考解答，补足隐含前提，比较不同论证的依赖关系。",
  "r0917 R0917 real-one-sol 实指数与有序域的证明复核 MIT 18.100B · 2006 实指数构造、上确界与序公理 2006 · 作业一解答 实指数构造、上确界与序公理"
 ],
 [
  "./real-two-sol.html",
  "数学分析",
  "2006 · 作业二解答",
  "从集合到拓扑的证明复核精读",
  "从原解的集合运算与显式构造出发，检验双向包含、界的锐性和聚点的完备列举。",
  "r0948 R0948 real-two-sol 从集合到拓扑的证明复核 MIT 18.100B · 2006 等势构造、极限点与拓扑证明 2006 · 作业二解答 等势构造、极限点与拓扑证明"
 ],
 [
  "./fubini.html",
  "测度与积分",
  "MIT · 第十八讲",
  "富比尼定理与乘积测度精读",
  "从矩形截面走向乘积空间上的积分，区分非负与绝对可积两种次序交换条件。",
  "r0975 R0975 fubini 富比尼定理与乘积测度 MIT 18.125 · 2003 乘积测度、切片、累次积分 MIT · 第十八讲 乘积测度、切片、累次积分"
 ],
 [
  "./sample-quantiles.html",
  "概率与博弈",
  "1996 · Hyndman 与 Fan",
  "样本分位数的九种算法精读",
  "用同一组数逐个算出九种阈值，核对连续插值、并列秩与双尾计数。附读同页的严格排序概率短文。",
  "r0437 R0437 sample-quantiles 样本分位数的九种算法 R. J. Hyndman 与 Y. Fan 顺序统计量、九种算法、勘误与严格排序概率 1996 · Hyndman 与 Fan 顺序统计量、九种算法、勘误与严格排序概率"
 ],
 [
  "./product-spaces.html",
  "测度与积分",
  "MIT · 第十九讲",
  "欧氏乘积空间与切片精读",
  "在欧氏空间中区分乘积测度与完备化，逐项核对几乎处处的切片性质。",
  "r0976 R0976 product-spaces 欧氏乘积空间与切片 MIT 18.125 · 2003 欧氏空间、切片与零测集 MIT · 第十九讲 欧氏空间、切片与零测集"
 ],
 [
  "./convolution.html",
  "测度与积分",
  "MIT · 第二十讲",
  "卷积与积分估计精读",
  "从平移下的积分开始，逐步核对卷积的存在性、估计与交换运算。",
  "r0978 R0978 convolution 卷积与积分估计 MIT 18.125 · 2003 卷积、平移与范数 MIT · 第二十讲 卷积、平移与范数"
 ],
 [
  "./smooth-approx.html",
  "测度与积分",
  "MIT · 第二十一讲",
  "光滑逼近与近似恒等核精读",
  "用光滑核构造逼近，区分核的质量、支撑和收敛的范数条件。",
  "r0968 R0968 smooth-approx 光滑逼近与近似恒等核 MIT 18.125 · 2003 光滑核、逼近与支撑 MIT · 第二十一讲 光滑核、逼近与支撑"
 ],
 [
  "./calculus-max.html",
  "测度与积分",
  "MIT · 第二十二讲",
  "覆盖引理与极大函数精读",
  "由局部平均的极大值估计超水平集，追踪覆盖过程中半径放大造成的常数。",
  "r0959 R0959 calculus-max 覆盖引理与极大函数 MIT 18.125 · 2003 微积分基本定理、维塔利覆盖、弱型估计 MIT · 第二十二讲 微积分基本定理、维塔利覆盖、弱型估计"
 ],
 [
  "./differentiation.html",
  "测度与积分",
  "MIT · 第二十三讲",
  "勒贝格微分定理精读",
  "把可积函数分解成连续近似与误差，用极大函数控制振荡，再回到不定积分的导数。",
  "r0970 R0970 differentiation 勒贝格微分定理 MIT 18.125 · 2003 局部平均、勒贝格点、微积分基本定理 MIT · 第二十三讲 局部平均、勒贝格点、微积分基本定理"
 ],
 [
  "./mixed-norms.html",
  "测度与积分",
  "MIT · 第二十四讲",
  "积分不等式与混合范数精读",
  "从两个方向的累次范数出发，辨别哪些交换操作带来不等式，哪些可取等。",
  "r0962 R0962 mixed-norms 积分不等式与混合范数 MIT 18.125 · 2003 闵可夫斯基不等式、混合范数与估计 MIT · 第二十四讲 闵可夫斯基不等式、混合范数与估计"
 ],
 [
  "./quotient-baire.html",
  "测度与积分",
  "2021 · 第三讲",
  "商空间、贝尔纲定理与一致有界精读",
  "借商范数测量到子空间的距离，再由完备性和闭集的内部推出算子族的一致界。",
  "r1083 R1083 quotient-baire 商空间、贝尔纲定理与一致有界 MIT 18.102 · 2021 商范数、完备性、逐点有界与一致有界 2021 · 第三讲 商范数、完备性、逐点有界与一致有界"
 ],
 [
  "./open-mapping.html",
  "测度与积分",
  "2021 · 第四讲",
  "开映射定理与闭图像定理精读",
  "从像的闭包包含一个球到逐步消去残差，追问闭图像何时能保证算子有界。",
  "r0982 R0982 open-mapping 开映射定理与闭图像定理 MIT 18.102 · 2021 满射、连续逆、图范数与完备性 2021 · 第四讲 满射、连续逆、图范数与完备性"
 ],
 [
  "./hahn-banach.html",
  "测度与积分",
  "2021 · 第五讲",
  "佐恩引理与哈恩–巴拿赫定理精读",
  "先解一个新方向上延拓值的上下界，再从链的上界过渡到极大延拓。",
  "r0983 R0983 hahn-banach 佐恩引理与哈恩–巴拿赫定理 MIT 18.102 · 2021 保范延拓、偏序、极大元、对偶 2021 · 第五讲 保范延拓、偏序、极大元、对偶"
 ],
 [
  "./pandas-data.html",
  "数据处理与可视化",
  "SciPy 2010 · Wes McKinney",
  "从标签对齐到面板回归精读",
  "逐段研读 pandas 早期论文，重算行情表、错位相加、固定效应与滚动回归，用键值核对识别面板错位。",
  "r0018 R0018 pandas-data 从标签对齐到面板回归 Wes McKinney pandas、数据清洗、行业去均值、面板、时序对齐 SciPy 2010 · Wes McKinney pandas、数据清洗、行业去均值、面板、时序对齐"
 ],
 [
  "./real-five.html",
  "数学分析",
  "2006 · 作业五",
  "完备性、递推与黄金分割精读",
  "从闭子空间的完备性出发，练习用严格界和递推等式控制极限。",
  "r0921 R0921 real-five 完备性、递推与黄金分割 MIT 18.100B · 2006 完备、闭集、递推、黄金分割 2006 · 作业五 完备、闭集、递推、黄金分割"
 ],
 [
  "./real-six.html",
  "数学分析",
  "2006 · 作业六",
  "序列极限与级数重排精读",
  "逐项追踪部分和，把条件收敛中的抵消与绝对收敛中的尾项控制区分开。",
  "r0932 R0932 real-six 序列极限与级数重排 MIT 18.100B · 2006 收敛、无穷级数、绝对收敛与重排 2006 · 作业六 收敛、无穷级数、绝对收敛与重排"
 ],
 [
  "./real-seven.html",
  "数学分析",
  "2006 · 作业七",
  "交错级数与集合间距离精读",
  "用部分和的单调性控制误差，辨别紧致性在集合距离证明中的作用。",
  "r0936 R0936 real-seven 交错级数与集合间距离 MIT 18.100B · 2006 交错级数、余项、紧集与距离 2006 · 作业七 交错级数、余项、紧集与距离"
 ],
 [
  "./real-eight.html",
  "数学分析",
  "2006 · 作业八",
  "中值定理、压缩映射与泰勒判别精读",
  "从导数的局部界推出整体结论，辨别点点严格缩短和统一压缩的差别，再用泰勒公式求尖锐常数。",
  "r0909 R0909 real-eight 中值定理、压缩映射与泰勒判别 MIT 18.100B · 2006 微分中值定理、不动点、极值与 Hölder 连续 2006 · 作业八 微分中值定理、不动点、极值与 Hölder 连续"
 ],
 [
  "./double-outer.html",
  "测度与积分",
  "2021 · 第六讲",
  "双对偶与实数集的外测度精读",
  "用保范延拓找到测量向量长度的泛函，再用可数区间覆盖刻画集合大小。",
  "r1056 R1056 double-outer 双对偶与实数集的外测度 MIT 18.102 · 2021 等距嵌入、自反、外测度与覆盖 2021 · 第六讲 等距嵌入、自反、外测度与覆盖"
 ],
 [
  "./sigma-cover.html",
  "测度与积分",
  "2021 · 第七讲",
  "区间覆盖与 σ 代数精读",
  "从有限覆盖的长度估计过渡到可数运算，辨清外测度、代数与 σ 代数的区别。",
  "r1057 R1057 sigma-cover 区间覆盖与 σ 代数 MIT 18.102 · 2021 区间、外测度、可数并与 σ 代数 2021 · 第七讲 区间、外测度、可数并与 σ 代数"
 ],
 [
  "./caratheodory-split.html",
  "测度与积分",
  "2021 · 第八讲",
  "勒贝格可测集与测度精读",
  "从集合把测试集分成两块的方式出发，追踪外测度何时能在分块上精确相加。",
  "r0999 R0999 caratheodory-split 勒贝格可测集与测度 MIT 18.102 · 2021 可测集、可数可加性、零测集 2021 · 第八讲 可测集、可数可加性、零测集"
 ],
 [
  "./measurable-nine.html",
  "测度与积分",
  "2021 · 第九讲",
  "勒贝格可测函数精读",
  "从开集原像和水平集出发，检验可测性怎样跨过函数运算与极限。",
  "r1082 R1082 measurable-nine 勒贝格可测函数 MIT 18.102 · 2021 原像、可测性、几乎处处收敛 2021 · 第九讲 原像、可测性、几乎处处收敛"
 ],
 [
  "./simple-ten.html",
  "测度与积分",
  "2021 · 第十讲",
  "简单函数与非负积分精读",
  "把值域切成小段，用分割与有限加法说明简单函数如何逼近非负函数。",
  "r1081 R1081 simple-ten 简单函数与非负积分 MIT 18.102 · 2021 示性函数、分割、简单函数逼近 2021 · 第十讲 示性函数、分割、简单函数逼近"
 ],
 [
  "./convergence-eleven.html",
  "测度与积分",
  "2021 · 第十一讲",
  "非负积分与收敛定理精读",
  "借助简单函数的下逼近，逐步建立非负积分和极限之间的关系。",
  "r1048 R1048 convergence-eleven 非负积分与收敛定理 MIT 18.102 · 2021 非负积分、单调收敛与法图引理 2021 · 第十一讲 非负积分、单调收敛与法图引理"
 ],
 [
  "./real-six-sol.html",
  "数学分析",
  "2006 · 作业六解答",
  "序列与级数重排的解法复核精读",
  "逐行核对作业六的参考解法，追踪极限中的不等号与重排中间项。",
  "r0930 R0930 real-six-sol 序列与级数重排的解法复核 MIT 18.100B · 2006 极限、部分和、条件收敛 2006 · 作业六解答 极限、部分和、条件收敛"
 ],
 [
  "./real-seven-sol.html",
  "数学分析",
  "2006 题单 · 2010 秋收录",
  "交错级数与集合距离的解法复核精读",
  "核查奇偶部分和、尖峰阈值与集合间距，并补解配套题单的三道附加题。",
  "r0923 R0923 real-seven-sol 交错级数与集合距离的解法复核 Sawyer Tabony · MIT 18.100B 交错级数、一致连续、紧集与距离 2006 题单 · 2010 秋收录 交错级数、一致连续、紧集与距离"
 ],
 [
  "./real-eight-sol.html",
  "数学分析",
  "2010 秋 · 作业八解答",
  "微分中值与泰勒展开的解法复核精读",
  "Xiaoguang Ma 的作业八解答。核查压缩条件、去心差商和泰勒余项，并补解配套题单的三道附加题。",
  "r0950 R0950 real-eight-sol 微分中值与泰勒展开的解法复核 MIT 18.100B · 2010 中值定理、不动点、泰勒余项 2010 秋 · 作业八解答 中值定理、不动点、泰勒余项"
 ],
 [
  "./qlib-platform.html",
  "数据处理与可视化",
  "2020 · Qlib",
  "Qlib 的数据流与缓存实验精读",
  "从可见时点构造数据，核对表一的耗时与存储，再用合成行情拆开表达式缓存和数据集缓存。",
  "r0023 R0023 qlib-platform Qlib 的数据流与缓存实验 Yang 等 · 2020 动态股票池、因子表达式、缓存与滚动训练 2020 · Qlib 动态股票池、因子表达式、缓存与滚动训练"
 ],
 [
  "./integral-twelve.html",
  "测度与积分",
  "2021 · 第十二讲",
  "可积函数与控制收敛精读",
  "从非负函数推广到一般可积函数，辨别哪一个控制条件可以允许极限通过积分号。",
  "r1077 R1077 integral-twelve 可积函数与控制收敛 MIT 18.102 · 2021 勒贝格可积、正负部、控制收敛 2021 · 第十二讲 勒贝格可积、正负部、控制收敛"
 ],
 [
  "./lp-thirteen.html",
  "测度与积分",
  "2021 · 第十三讲",
  "Lp 空间的范数与完备性精读",
  "跟踪零测集、等价类和范数的作用，检验收敛与完备性怎样联系。",
  "r1069 R1069 lp-thirteen Lp 空间的范数与完备性 MIT 18.102 · 2021 Lp 空间、范数、完备性 2021 · 第十三讲 Lp 空间、范数、完备性"
 ],
 [
  "./hilbert-fourteen.html",
  "测度与积分",
  "2021 · 第十四讲",
  "希尔伯特空间基础精读",
  "以向量长度和夹角为线索，考察内积、正交性与完备性。",
  "r1051 R1051 hilbert-fourteen 希尔伯特空间基础 MIT 18.102 · 2021 内积、正交性、完备性 2021 · 第十四讲 内积、正交性、完备性"
 ],
 [
  "./real-nine.html",
  "数学分析",
  "2006 · 作业九",
  "一致收敛与处处不可微函数精读",
  "在移动点上挑出最坏误差，由多项式逼近走到两种处处不可微的连续函数。",
  "r0918 R0918 real-nine 一致收敛与处处不可微函数 MIT 18.100B · 2006 一致收敛、导数列、逼近、无处可微 2006 · 作业九 一致收敛、导数列、逼近、无处可微"
 ],
 [
  "./real-nine-sol.html",
  "数学分析",
  "作业九解答 · 题单 2006 · 资源页 2010",
  "一致收敛与多项式逼近的解法复核精读",
  "逐行复核七道正题，补上统一下界、移动反例和平方根逼近的误差估计。",
  "r0900 R0900 real-nine-sol 一致收敛与多项式逼近的解法复核 Sawyer Tabony · MIT 18.100B 奇点、一致收敛、复合函数、递推逼近 作业九解答 · 题单 2006 · 资源页 2010 奇点、一致收敛、复合函数、递推逼近"
 ],
 [
  "./real-ten.html",
  "数学分析",
  "2006 · 作业十",
  "紧致性与函数列的选择精读",
  "用紧集有限覆盖统一控制函数族，再研究逐点收敛的限制和单调函数的子列。",
  "r0947 R0947 real-ten 紧致性与函数列的选择 MIT 18.100B · 2006 反常积分、等度连续、逐点拓扑、Helly 选择 2006 · 作业十 反常积分、等度连续、逐点拓扑、Helly 选择"
 ],
 [
  "./real-ten-sol.html",
  "数学分析",
  "2010 秋 · 作业十解答",
  "函数列与紧致性的解法复核精读",
  "核对 Xiaoguang Ma 所写作业十解答，补全紧性反证、积分尾部估计及题单的两道附加题。",
  "r0949 R0949 real-ten-sol 函数列与紧致性的解法复核 MIT 18.100B · 2010 紧集、可微函数列、逐点收敛 2010 秋 · 作业十解答 紧集、可微函数列、逐点收敛"
 ],
 [
  "./fourier-fifteen.html",
  "测度与积分",
  "2021 · 第十五讲",
  "标准正交基与傅里叶级数精读",
  "逐项核对正交展开、系数唯一与三角函数系，分辨平方平均收敛和逐点收敛。",
  "r1060 R1060 fourier-fifteen 标准正交基与傅里叶级数 MIT 18.102 · 2021 标准正交基、帕塞瓦尔等式、傅里叶级数 2021 · 第十五讲 标准正交基、帕塞瓦尔等式、傅里叶级数"
 ],
 [
  "./fejer-sixteen.html",
  "测度与积分",
  "2021 · 第十六讲",
  "费耶尔平均与傅里叶收敛精读",
  "用非负的平均核控制远处贡献，从连续函数逼近走到平方可积函数。",
  "r1080 R1080 fejer-sixteen 费耶尔平均与傅里叶收敛 MIT 18.102 · 2021 费耶尔核、平均与收敛 2021 · 第十六讲 费耶尔核、平均与收敛"
 ],
 [
  "./riesz-seventeen.html",
  "测度与积分",
  "2021 · 第十七讲",
  "最小化、正交补与里斯表示精读",
  "从距离的下确界构造最小元，建立正交分解，找出连续线性泛函的表示向量。",
  "r1073 R1073 riesz-seventeen 最小化、正交补与里斯表示 MIT 18.102 · 2021 最佳逼近、正交投影、里斯表示 2021 · 第十七讲 最佳逼近、正交投影、里斯表示"
 ],
 [
  "./adjoint-eighteen.html",
  "测度与积分",
  "2021 · 第十八讲",
  "希尔伯特空间上的伴随算子精读",
  "用里斯表示确定伴随算子，并用内积恒等式追踪核、值域与正交补。",
  "r1055 R1055 adjoint-eighteen 希尔伯特空间上的伴随算子 MIT 18.102 · 2021 伴随、核、值域与投影 2021 · 第十八讲 伴随、核、值域与投影"
 ],
 [
  "./finite-nineteen.html",
  "测度与积分",
  "2021 · 第十九讲",
  "紧子集与有限秩算子精读",
  "用一致小的正交尾项刻画紧性，再将几何判据转为算子的有限维近似。",
  "r1039 R1039 finite-nineteen 紧子集与有限秩算子 MIT 18.102 · 2021 尾项、紧性与有限秩逼近 2021 · 第十九讲 尾项、紧性与有限秩逼近"
 ],
 [
  "./spectrum-twenty.html",
  "测度与积分",
  "2021 · 第二十讲",
  "紧算子与有界算子的谱精读",
  "从紧算子对有界列的作用出发，对照无穷维算子的可逆性与谱。",
  "r1065 R1065 spectrum-twenty 紧算子与有界算子的谱 MIT 18.102 · 2021 紧算子、可逆性与谱 2021 · 第二十讲 紧算子、可逆性与谱"
 ],
 [
  "./benchmark-bias.html",
  "投资组合",
  "2009 · 前视基准偏差",
  "历史股票池与前视基准偏差精读",
  "逐表对照期初与期末成分，复核八个十年的收益与均值检验，重推估计误差，并在同一套合成行情上比较两套名单。",
  "r0021 R0021 benchmark-bias 历史股票池与前视基准偏差 Gilles Daniel、Didier Sornette 与 Peter Woehrmann 基准成分、时间截点与绩效归因 2009 · 前视基准偏差 基准成分、时间截点与绩效归因"
 ],
 [
  "./selfadjoint-twentyone.html",
  "测度与积分",
  "2021 · 第二十一讲",
  "自伴算子的谱与特征空间精读",
  "分开讨论自伴与紧性各自的作用，追踪非零特征值、重数与聚点。",
  "r1038 R1038 selfadjoint-twentyone 自伴算子的谱与特征空间 MIT 18.102 · 2021 自伴、实谱、特征空间 2021 · 第二十一讲 自伴、实谱、特征空间"
 ],
 [
  "./spectral-twentytwo.html",
  "测度与积分",
  "2021 · 第二十二讲",
  "紧自伴算子的谱定理精读",
  "逐步选取特征向量，证明余下空间上的作用，核对零特征空间的角色。",
  "r1045 R1045 spectral-twentytwo 紧自伴算子的谱定理 MIT 18.102 · 2021 谱定理、特征向量与正交分解 2021 · 第二十二讲 谱定理、特征向量与正交分解"
 ],
 [
  "./dirichlet-twentythree.html",
  "测度与积分",
  "2021 · 第二十三讲",
  "区间上的狄利克雷问题精读",
  "将边值问题转化为积分算子，核对解的存在性、正则性和边界条件。",
  "r1066 R1066 dirichlet-twentythree 区间上的狄利克雷问题 MIT 18.102 · 2021 边界条件、格林函数与谱展开 2021 · 第二十三讲 边界条件、格林函数与谱展开"
 ],
 [
  "./real-weierstrass.html",
  "数学分析",
  "2010 · 魏尔斯特拉斯函数",
  "魏尔斯特拉斯函数与不可微性精读",
  "用与每一层频率匹配的差商，说明处处连续的级数为何可能没有一处可微。",
  "r0912 R0912 real-weierstrass 魏尔斯特拉斯函数与不可微性 MIT 18.100B · 2010 一致收敛、尺度与差商 2010 · 魏尔斯特拉斯函数 一致收敛、尺度与差商"
 ],
 [
  "./real-sequence-complete.html",
  "数学分析",
  "2010 · 序列空间",
  "序列空间的完备性精读",
  "从柯西列得到各坐标的极限，逐步证明极限属于原空间，再验证范数收敛。",
  "r0926 R0926 real-sequence-complete 序列空间的完备性 MIT 18.100B · 2010 逐坐标极限、有限截断、尾和与上确界 2010 · 序列空间 逐坐标极限、有限截断、尾和与上确界"
 ],
 [
  "./real-quiz-one.html",
  "数学分析",
  "2010 · 练习测验一解答",
  "紧性与度量空间的测验解答精读",
  "与原卷逐问核对，修正交集枚举、孤立点半径和开集判断中的论证。",
  "r0942 R0942 real-quiz-one 紧性与度量空间的测验解答 MIT 18.100B · 2010 紧性、覆盖与反例 2010 · 练习测验一解答 紧性、覆盖与反例"
 ],
 [
  "./real-quiz-two.html",
  "数学分析",
  "2010 · 练习测验二解答",
  "连通、序列与级数的测验解答精读",
  "从分离集与开闭集出发，逐问复原证明，找出每一步需要的空间假设。",
  "r0910 R0910 real-quiz-two 连通、序列与级数的测验解答 MIT 18.100B · 2010 分离集、上下极限与幂级数 2010 · 练习测验二解答 分离集、上下极限与幂级数"
 ],
 [
  "./real-quiz-three.html",
  "数学分析",
  "2010 · 练习测验三解答",
  "连续函数与微分的测验解答精读",
  "以不等式的局部保持为起点，逐问核查极限运算和微分的使用条件。",
  "r0944 R0944 real-quiz-three 连续函数与微分的测验解答 MIT 18.100B · 2010 连续函数、极限与微分 2010 · 练习测验三解答 连续函数、极限与微分"
 ],
 [
  "./real-quiz-one-paper.html",
  "数学分析",
  "2010 · 练习测验一原卷",
  "练习测验一专题训练精读",
  "按卷面分值逐问训练构造和反例，拆开写出假设与评分要点。",
  "r0935 R0935 real-quiz-one-paper 练习测验一专题训练 MIT 18.100B · 2010 紧性、可数与集合运算 2010 · 练习测验一原卷 紧性、可数与集合运算"
 ],
 [
  "./real-quiz-two-paper.html",
  "数学分析",
  "2010 · 练习测验二原卷",
  "练习测验二专题训练精读",
  "逐题检查论证的必要条件，结合反例训练对近似命题的辨析。",
  "r0913 R0913 real-quiz-two-paper 练习测验二专题训练 MIT 18.100B · 2010 连通、收敛与级数 2010 · 练习测验二原卷 连通、收敛与级数"
 ],
 [
  "./real-quiz-three-paper.html",
  "数学分析",
  "2010 · 连续性测验手写卷",
  "连续性测验手写批注与原题精读",
  "手写卷首页标练习测验二，所附四道题与第三份排印解答对应。按题面逐问核对连续性、连通性和差商。",
  "r0901 R0901 real-quiz-three-paper 连续性测验手写批注与原题 MIT 18.100B · 2010 最大函数、连续像与中值定理 2010 · 连续性测验手写卷 最大函数、连续像与中值定理"
 ],
 [
  "./banach-one.html",
  "测度与积分",
  "2021 · 第一讲",
  "赋范空间与巴拿赫空间精读",
  "从范数公理与柯西列出发，逐项判断经典函数空间和序列空间的完备性。",
  "r1043 R1043 banach-one 赋范空间与巴拿赫空间 MIT 18.102 · 2021 范数、完备性与基本例子 2021 · 第一讲 范数、完备性与基本例子"
 ],
 [
  "./bounded-two.html",
  "测度与积分",
  "2021 · 第二讲",
  "有界线性算子与对偶空间精读",
  "从零点连续到统一范数界，比较线性算子的连续性、范数与对偶。",
  "r1036 R1036 bounded-two 有界线性算子与对偶空间 MIT 18.102 · 2021 有界性、算子范数与连续性 2021 · 第二讲 有界性、算子范数与连续性"
 ],
 [
  "./real-construction.html",
  "数学分析",
  "2010 秋 · 实数的构造",
  "实数的构造精读",
  "用有理柯西列的等价类构造实数，补全域、次序与最小上界的逐步验证。",
  "r0915 R0915 real-construction 实数的构造 MIT 18.100B · 2010 实数构造、运算与完备性 2010 秋 · 实数的构造 实数构造、运算与完备性"
 ],
 [
  "./equal-risk.html",
  "投资组合",
  "2010 · 等风险贡献",
  "等风险贡献组合的性质精读",
  "由风险分解推导预算解，重建四资产算例、农产品相关矩阵与两个附录。检验估计误差、持仓上限和换手的影响。",
  "r0326 R0326 equal-risk 等风险贡献组合的性质 Sébastien Maillard、Thierry Roncalli 与 Jérôme Teïletche 风险贡献、对数约束与分散化 2010 · 等风险贡献 风险贡献、对数约束与分散化"
 ],
 [
  "./real-five-sol.html",
  "数学分析",
  "2006 · 作业五解答",
  "分析作业五的逐题解答精读",
  "核对六道正式题中子列下标、负数平均界和黄金分割递推，另补配套题单的三道附加题。",
  "r0905 R0905 real-five-sol 分析作业五的逐题解答 MIT 18.100B · 2006 分析作业五、解法与变式 2006 · 作业五解答 分析作业五、解法与变式"
 ],
 [
  "./real-quiz-four-paper.html",
  "数学分析",
  "2010 · 练习测验四原卷",
  "练习测验四专题训练精读",
  "从原卷逐题寻找推理突破口，检查假设并练习变式。",
  "r0925 R0925 real-quiz-four-paper 练习测验四专题训练 MIT 18.100B · 2010 分析测验四、解题与辨析 2010 · 练习测验四原卷 分析测验四、解题与辨析"
 ],
 [
  "./real-quiz-four.html",
  "数学分析",
  "2010 秋 · 练习测验四排版解答",
  "练习测验四排版解答精读",
  "按练习测验四原卷核算达布和与反常积分尾界，辨明原题和改题中的严格不等号。",
  "r0938 R0938 real-quiz-four 练习测验四排版解答 MIT 18.100B · 2010 分析测验四、逐步校注 2010 秋 · 练习测验四排版解答 分析测验四、逐步校注"
 ],
 [
  "./real-final-sol.html",
  "数学分析",
  "2010 · 期末练习解答",
  "期末练习排版解答精读",
  "逐问对照原卷，补证第 5、6、9 题，核对第 7 题的差异集公式。",
  "r0904 R0904 real-final-sol 期末练习排版解答 MIT 18.100B · 2010 期末练习、逐问解答 2010 · 期末练习解答 期末练习、逐问解答"
 ],
 [
  "./real-final-paper.html",
  "数学分析",
  "2010 · 期末练习原卷",
  "分析期末练习原卷精讲精读",
  "九道计分题与第十题三小问加分题，依次训练实分析中的定义、构造与证明。",
  "r0927 R0927 real-final-paper 分析期末练习原卷精讲 MIT 18.100B · 2010 综合判断、独立训练与证明 2010 · 期末练习原卷 综合判断、独立训练与证明"
 ],
 [
  "./real-quiz-four-ink.html",
  "数学分析",
  "2010 · 练习测验四手写卷",
  "练习测验四手写解答校读精读",
  "逐行还原手写证明，用反例和不同解法检查关键步骤。",
  "r0907 R0907 real-quiz-four-ink 练习测验四手写解答校读 MIT 18.100B · 2010 手写解答、思路与校注 2010 · 练习测验四手写卷 手写解答、思路与校注"
 ],
 [
  "./real-quiz-one-ink.html",
  "数学分析",
  "2010 · 练习测验一手写解答",
  "测验一手写解答校读精读",
  "按笔迹逐步检查枚举下标、开球半径与判断题理由，对照九页空白卷和三页排版解答。",
  "r0899 R0899 real-quiz-one-ink 测验一手写解答校读 MIT 18.100B · 2010 测验一、手写推导与校注 2010 · 练习测验一手写解答 测验一、手写推导与校注"
 ],
 [
  "./real-quiz-two-ink.html",
  "数学分析",
  "2010 · 测验二手写解答",
  "测验二手写解答校读精读",
  "从连通性出发，核对测验二各条手写证明，逐一补全略步。",
  "r0939 R0939 real-quiz-two-ink 测验二手写解答校读 MIT 18.100B · 2010 测验二、手写推导与反例 2010 · 测验二手写解答 测验二、手写推导与反例"
 ],
 [
  "./real-quiz-three-blank.html",
  "数学分析",
  "2010 秋 · 练习测验二同卷（归档名 prac3）",
  "测验二同卷再练精读",
  "归档文件名为 prac3，封面及九页内容与测验二原卷一致。用新的证明、定量估计与反例独立复练。",
  "r0946 R0946 real-quiz-three-blank 测验二同卷再练 Katrin Wehrheim · MIT 18.100B · 2010 测验二同卷、独立推导与勘误 2010 秋 · 练习测验二同卷（归档名 prac3） 测验二同卷、独立推导与勘误"
 ],
 [
  "./portfolio-selection.html",
  "投资组合",
  "1952 · 投资组合选择",
  "投资组合选择精读",
  "拆解分散化的逻辑，重建七幅图背后的约束与几何，推导三项、四项资产的转折点，再用合成样本检验估计误差。",
  "r0317 R0317 portfolio-selection 投资组合选择 Harry Markowitz 均值方差、有效前沿与资产配置 1952 · 投资组合选择 均值方差、有效前沿与资产配置"
 ],
 [
  "./noise-dressing.html",
  "投资组合",
  "1999 · 金融相关矩阵中的噪声",
  "金融相关矩阵中的噪声精读",
  "用随机矩阵刻画有限样本的相关噪声，核算标普 500 样本的谱边界，辨析市场方向与方差份额，并用合成数据检验清洗前后的样本外风险。",
  "r0651 R0651 noise-dressing 金融相关矩阵中的噪声 Laurent Laloux、Pierre Cizeau、Jean-Philippe Bouchaud 与 Marc Potters 相关矩阵、特征值与噪声基准 1999 · 金融相关矩阵中的噪声 相关矩阵、特征值与噪声基准"
 ],
 [
  "./cross-correlations.html",
  "投资组合",
  "1999 · 金融时间序列互相关",
  "金融时间序列互相关的普适与非普适性质精读",
  "从千只股票的半小时收益出发，核对随机谱边界、展开间距、长程统计与逆参与比，检验小特征值和局域化的解释。",
  "r0656 R0656 cross-correlations 金融时间序列互相关的普适与非普适性质 Vasiliki Plerou、Parameswaran Gopikrishnan、Bernd Rosenow、Luís A. Nunes Amaral 与 H. Eugene Stanley 谱间距、模态结构与局部化 1999 · 金融时间序列互相关 谱间距、模态结构与局部化"
 ],
 [
  "./kelly-rate.html",
  "投资组合",
  "1956 · 信息率与长期对数增长",
  "信息率的新解释精读",
  "从含噪二元信号推导复利增长，比较公平赔率、错价与抽成，再检验概率误差和资金底线。",
  "r0294 R0294 kelly-rate 信息率的新解释 J. L. Kelly, Jr. 信息、对数增长与下注比例 1956 · 信息率与长期对数增长 信息、对数增长与下注比例"
 ],
 [
  "./complete-markets.html",
  "投资组合",
  "1983 · 连续交易与完备市场",
  "连续交易与完备市场精读",
  "由自融资与鞅表示逐步证明市场完备、鞅表示和等价鞅测度唯一的等价关系，核对极点论证中的可积性，再以多期树逐节点检验复制。",
  "r0059 R0059 complete-markets 连续交易与完备市场 J. Michael Harrison 与 Stanley R. Pliska 随机积分、复制策略与完备性 1983 · 连续交易与完备市场 随机积分、复制策略与完备性"
 ],
 [
  "./cvxpy-model.html",
  "最优化",
  "2016 · CVXPY 建模语言",
  "用 Python 描述凸优化问题精读",
  "逐行读懂最小二乘、LASSO 和网络流模型，核验锥表示、带符号的凸性规则与参数重用。",
  "r0466 R0466 cvxpy-model 用 Python 描述凸优化问题 Steven Diamond 与 Stephen Boyd 凸优化建模与求解 2016 · CVXPY 建模语言 凸优化建模与求解"
 ],
 [
  "./optimizer-risk.html",
  "投资组合",
  "2012 · 优化组合的风险预测",
  "优化组合的风险预测精读",
  "为什么单只股票风险预测得准，拿同一矩阵优化后风险却偏高？沿五幅图与两份附录重建特征组合校正，核算六种窗口，并用模拟数据检验换仓与改报的区别。",
  "r0307 R0307 optimizer-risk 优化组合的风险预测 Jose Menchero、Jun Wang 与 D. J. Orr 优化偏差、协方差估计与风险预测 2012 · 优化组合的风险预测 优化偏差、协方差估计与风险预测"
 ],
 [
  "./capm-short.html",
  "投资组合",
  "1977 · 资本资产定价与卖空限制",
  "资本资产定价与卖空限制精读",
  "以市场组合的均值方差效率为起点，从式（1）推到式（10）。复算两组卖空限制反例与三张前沿图，补出市场权重、影子价格和同均值的降方差检验，区分均衡定价与估计误差。",
  "r0821 R0821 capm-short 资本资产定价与卖空限制 Stephen A. Ross 卖空限制与资产定价 1977 · 资本资产定价与卖空限制 卖空限制与资产定价"
 ],
 [
  "./merton-allocation.html",
  "投资组合",
  "MF 825 · 已知参数下的跨期配置",
  "默顿的跨期配置精读",
  "从伊藤公式推导终值效用与风险资产比例，逐条检验离散调仓、厚尾、负效用及期限无关的适用条件。",
  "r0675 R0675 merton-allocation 默顿的跨期配置 讲义未署名 · BU MF 825 课程资料 跨期配置与风险偏好 MF 825 · 已知参数下的跨期配置 跨期配置与风险偏好"
 ],
 [
  "./dynamic-correlation.html",
  "投资组合",
  "2002 · 动态条件相关",
  "动态条件相关模型精读",
  "从动态套保推导两步估计，逐式核查标准化、相关递推与预测，比较模拟、实证和后续校正。",
  "r0850 R0850 dynamic-correlation 动态条件相关模型 Robert Engle 动态条件相关、波动预测与检验 2002 · 动态条件相关 动态条件相关、波动预测与检验"
 ],
 [
  "./black-merton.html",
  "投资组合",
  "2023 春 · 高级投资学 · 组合理论一",
  "布莱克与默顿的组合理论精读",
  "由风险资产前沿推导代表性投资者、零贝塔组合与市场溢价，补全图解和未证结论，检验市场代理与卖空限制。",
  "r0659 R0659 black-merton 布莱克与默顿的组合理论 Eric Jacquier · Boston University 多期配置与静态组合 2023 春 · 高级投资学 · 组合理论一 多期配置与静态组合"
 ],
 [
  "./two-pass.html",
  "投资组合",
  "MF 840 · 法马与麦克贝思两步回归",
  "法马与麦克贝思两步回归精读",
  "怎样从每只股票的时间序列估出风险暴露，再由每月横截面估出价格？用排序、换窗与逐月复算检查斜率偏差和不确定性。",
  "r0720 R0720 two-pass 法马与麦克贝思两步回归 MF 840 课程笔记，原稿未署名 截面定价、分组与误差变量 MF 840 · 法马与麦克贝思两步回归 截面定价、分组与误差变量"
 ],
 [
  "./fund-smoothing.html",
  "投资组合",
  "2023 年春 · MF 825 · 对冲基金业绩评估札记",
  "对冲基金业绩与收益平滑精读",
  "六页对冲基金业绩评估札记。推导移动平均的自相关、同期贝塔与詹森阿尔法，核对手记中的样本均值和夏普比率方向，再用合成数据检验两组平滑权重能否区分。",
  "r0665 R0665 fund-smoothing 对冲基金业绩与收益平滑 Eric Jacquier · 波士顿大学 Questrom 商学院 报告偏差、流动性与平滑 2023 年春 · MF 825 · 对冲基金业绩评估札记 报告偏差、流动性与平滑"
 ],
 [
  "./bl-views.html",
  "投资组合",
  "MF 825 · 组合理论一 · 2023 年春季",
  "均衡收益与主动观点精读",
  "由市值权重反推均衡超额收益，推导 Black–Litterman 的精度加权，再逐一计算三资产的四组观点及对应持仓。",
  "r0667 R0667 bl-views 均衡收益与主动观点 Eric Jacquier 反向优化、均衡收益与贝叶斯观点 MF 825 · 组合理论一 · 2023 年春季 反向优化、均衡收益与贝叶斯观点"
 ],
 [
  "./low-rank.html",
  "线性代数",
  "1936 · 矩阵低秩逼近与因子解释",
  "矩阵的最佳低秩逼近精读",
  "用奇异值分解求最小平方误差，补全存在性、重根与两组测验的解释条件。",
  "r0654 R0654 low-rank 矩阵的最佳低秩逼近 Carl Eckart · Gale Young 奇异值、最小二乘与因子 1936 · 矩阵低秩逼近与因子解释 奇异值、最小二乘与因子"
 ],
 [
  "./value-international.html",
  "资产定价",
  "2014 · 实务应用 · 国际股票横截面",
  "国际市场的账面市值比精读",
  "解读 Bali、Cakici 与 Fabozzi 的六国研究，分清账面变化、价格变化、滞后估值和按组收益差。",
  "r0217 R0217 value-international 国际市场的账面市值比 Gauri Goyal · 据 Bali、Cakici 与 Fabozzi 的研究 价值因子与跨市场证据 2014 · 实务应用 · 国际股票横截面 价值因子与跨市场证据"
 ],
 [
  "./hac-covariance.html",
  "金融计量",
  "1987 · 异方差与自相关稳健协方差",
  "异方差与自相关稳健协方差精读",
  "由广义矩估计推导长期协方差，复算等权截断出现负方差的例子。逐行证明巴特利特权重的半正定性，拆解一致性的四项误差与带宽增长条件，并比较不同相关结构下的区间覆盖。",
  "r0843 R0843 hac-covariance 异方差与自相关稳健协方差 Whitney K. Newey 与 Kenneth D. West 长期方差与稳健推断 1987 · 异方差与自相关稳健协方差 长期方差与稳健推断"
 ],
 [
  "./sharpe-statistics.html",
  "投资组合",
  "2002 · 夏普比率的统计推断",
  "夏普比率的统计推断精读",
  "月度夏普比率何时能乘根号十二？从一期估计的误差到跨期协方差，逐式检查图一与四张表，比较二十二只基金，检验平滑与年化怎样改变排名。",
  "r0443 R0443 sharpe-statistics 夏普比率的统计推断 Andrew W. Lo 夏普比率、时间聚合与标准误 2002 · 夏普比率的统计推断 夏普比率、时间聚合与标准误"
 ],
 [
  "./delisting-bias.html",
  "资产定价",
  "1997 · 金融学杂志 · 第 52 卷第 1 期",
  "退市收益与数据库偏差精读",
  "以公告、场外报价和最终分配追查历史 CRSP 文件遗漏的退市损失，重算表内数字并考察反转、首次公开发行、规模与价值组合。",
  "r0025 R0025 delisting-bias 退市收益与数据库偏差 Tyler Shumway 遗漏退市收益、样本与选择偏差 1997 · 金融学杂志 · 第 52 卷第 1 期 遗漏退市收益、样本与选择偏差"
 ],
 [
  "./proxy-loss.html",
  "金融计量",
  "2011 · 波动率预测比较",
  "有误差的波动率代理与预测比较精读",
  "比较九种损失与三类方差代理，推导稳健排序和齐次损失族，复核 IBM 实证、命题证明及尺度反例。",
  "r0869 R0869 proxy-loss 有误差的波动率代理与预测比较 Andrew J. Patton 波动率代理、稳健损失函数与预测比较 2011 · 波动率预测比较 波动率代理、稳健损失函数与预测比较"
 ]
].map(([path,kind,volume,title,description,keyword])=>{
    const row=link('',path,'journal-book'),titleBox=element('div');
    titleBox.append(element('small','',kind+' · '+volume),element('h2','',title));
    row.append(titleBox,element('p','',description),element('span','','打开精读本'));
    return {row,kind,search:[kind,volume,title,description,keyword,'高亮 图文笔记 精读'].join(' ').toLowerCase()}
  });
  const tools = element('div', 'journal-tools');
  const filters = element('div', 'journal-filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', '按栏目筛选');
  const input = element('input', 'journal-search');
  input.type = 'search';
  input.placeholder = '搜索标题与正文';
  input.setAttribute('aria-label', input.placeholder);
  input.value = query;
  const results = element('div', 'journal-results');
  const status = element('p', 'journal-status');
  status.setAttribute('role', 'status');

  function updateResults() {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = articles.filter(article =>
      (!filter || article.category === filter) && terms.every(term => article.search.includes(term))
    );
    book.hidden = (filter && filter !== '数学竞赛') || !terms.every(term => bookSearch.includes(term));
    results.replaceChildren();
    for(const b of moreBooks)b.row.hidden=!!(filter&&filter!==b.kind)||!terms.every(t=>b.search.includes(t));
    const showing=Number(!book.hidden)+moreBooks.filter(b=>!b.row.hidden).length;
    status.textContent = filter || terms.length
      ? '找到 ' + (!showing ? '' : showing+' 份精读 · ') + matches.length + ' 篇笔记' : '';
    for (const article of matches) {
      const row = element('article', 'journal-row');
      const title = element('h2');
      const entry = link(article.title, '#' + article.slug);
      entry.addEventListener('click', () => { lastRead = article.slug; });
      if (lastRead === article.slug) entry.dataset.returnLink = 'true';
      title.append(entry);
      const body = element('div');
      body.append(title, element('p', '', article.summary));
      row.append(metadata(article), body);
      results.append(row);
    }
    if (!matches.length && !showing) {
      const clear = element('button', 'journal-clear', '清除筛选，查看全部笔记');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        input.value = query = '';
        filters.firstElementChild.click();
        input.focus();
      });
      results.append(clear);
    }
  }

  for (const category of new Set(['', ...articles.map(article => article.category),...moreBooks.map(b=>b.kind)])) {
    const button = element('button', '', category || '全部');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(category === filter));
    button.addEventListener('click', () => {
      filter = category;
      for (const option of filters.children) option.setAttribute('aria-pressed', String(option === button));
      updateResults();
    });
    filters.append(button);
  }
  input.addEventListener('input', () => {
    query = input.value;
    updateResults();
  });
  tools.append(filters, input);
  archive.append(tools, status, book, ...moreBooks.map(b=>b.row), results);
  journal.append(hero, archive);
  updateResults();
  results.querySelector('[data-return-link]')?.focus({ preventScroll: true });
  lastRead = '';
}

function renderArticle(article) {
  document.title = article.title + ' · 研读笔记';
  const reader = element('article', 'journal-reader');
  const hero = element('header', 'journal-title');
  const heading = element('h1', '', article.title);
  hero.append(metadata(article), heading, element('p', '', article.summary));
  const layout = element('div', 'journal-layout');
  const side = element('aside', 'journal-aside');
  side.append(link('返回全部笔记', '#'));
  if (article.category === '数学竞赛' || article.sourceIds?.includes('R0589')) {
    side.append(link('《集合》九讲精读', './sets.html'),link('《函数与函数方程》七讲精读','./functions.html'));
  }
  side.append(link('在 App 中精读', './app.html?read='+encodeURIComponent(article.slug)));
  for(const id of article.sourceIds || []) {
    side.append(link('书库 · ' + id, './library.html?q=' + encodeURIComponent(id)));
  }
  const copy = element('div', 'journal-copy');
  if(article.scope) {
    const source = element('div','journal-scope');
    source.append(element('strong','','本篇范围'),element('p','',article.scope));
    copy.append(source);
  }
  for (const section of article.sections) {
    const block = element('section');
    block.append(element('h2', '', section.heading));
    for (const paragraph of section.paragraphs) block.append(element('p', '', paragraph));
    copy.append(block);
  }
  if (article.code) {
    const lab = element('section', 'journal-lab');
    lab.append(element('h2', '', '动手验证'));
    const source = element('details');
    const code = element('pre', '', article.code);
    source.append(element('summary', '', '展开 Python 代码'), code);
    const output = element('details');
    output.append(element('summary', '', '对照运行结果'), element('pre', '', article.result));
    const download = element('button', '', '下载 .py 文件');
    download.type = 'button';
    download.addEventListener('click', () => {
      const objectUrl = URL.createObjectURL(new Blob([article.code], {type:'text/plain;charset=utf-8'}));
      const file = link('下载', objectUrl);
      file.download = article.slug + '.py';
      file.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
    });
    lab.append(element('p', '', '示例使用 Python 3 标准库。下载后在文件所在目录运行下面的命令，试着改动一项输入，观察输出如何变化。'),
      element('pre', '', 'python ' + article.slug + '.py'), source, output, download);
    copy.append(lab);
  }
  const nav = element('nav', 'journal-related');
  nav.setAttribute('aria-label', '相关学习内容');
  for (const resource of article.links || []) {
    if (resource?.label && allowedLink(resource.href)) nav.append(link(resource.label, resource.href));
  }
  if (nav.childElementCount) copy.append(nav);
  copy.append(link('返回全部笔记', '#', 'journal-return'));
  layout.append(side, copy);
  reader.append(hero, layout);
  journal.append(reader);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function renderNotice(message, reload = false) {
  const notice = element('section', 'journal-notice');
  const retry = link(reload ? '重新加载笔记' : '返回全部笔记', reload ? location.href : '#');
  if (reload) retry.addEventListener('click', event => {
    event.preventDefault();
    location.reload();
  });
  notice.append(element('h1', '', message), retry);
  journal.append(notice);
}

function render() {
  const slug = location.hash.slice(1);
  const article = articles.find(item => item.slug === slug);
  journal.replaceChildren(siteHeader());
  if (!slug) renderIndex();
  else if (article) renderArticle(article);
  else renderNotice('这篇笔记已移到别处。');
  journal.append(siteFooter());
  if (slug) window.scrollTo(0, 0);
  else journal.querySelector('[data-return-link]')?.scrollIntoView({ block: 'nearest' });
}

async function openJournal() {
  try {
    const response = await fetch('./journal.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Journal unavailable');
    const data = await response.json();
    articles = data.articles.map(article => ({
      ...article,
      search: [article.title, article.category, article.summary, article.scope, ...(article.sourceIds||[]),
        ...article.sections.flatMap(section => [section.heading, ...section.paragraphs])
      ].join(' ').toLowerCase()
    }));
    render();
    window.addEventListener('hashchange', render);
  } catch {
    journal.replaceChildren(siteHeader());
    renderNotice('暂时无法载入研读笔记。', true);
    journal.append(siteFooter());
  }
}

openJournal();

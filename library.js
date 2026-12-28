const byId = id => document.getElementById('lib-' + id);
const form = byId('form');
const query = byId('query');
const topic = byId('topic');
const kind = byId('kind');
const notes = byId('notes');
const status = byId('status');
const results = byId('results');
const pages = byId('pages');
const shortcuts = byId('shortcuts');
const params = new URLSearchParams(location.search);
const pageSize = 12;
const courseNames = {
  '05': '数学专题总览', '06': '数学竞赛专题', '07': '数学分析专题',
  '08': '线性代数与代数进阶', '09': '最优化与数值计算', '11': '分析进阶',
  '12': '概率论', '14': '回归与计量', '17': 'Python 与程序设计',
  '22': '机器学习基础与经典模型', '26': '金融市场与交易机制', '27': '会计与公司金融',
  '28': '资产定价', '29': '投资组合与风险', '30': '衍生品与期货期权',
  '31': '固定收益', '32': '信用', '35': '研究实践', '36': '市场有据',
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(label, href, className = '') {
  const a = element('a', className, label);
  a.href = href;
  return a;
}

function button(text, className, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\u00ad]+/gu, ' ').trim();
}

function indexItems(items, articles) {
  const bySource = new Map();
  for (const article of articles) {
    if (!article.title || !/^[a-z0-9-]+$/i.test(article.slug)) continue;
    for (const id of new Set(article.sourceIds || [])) {
      if (!bySource.has(id)) bySource.set(id, []);
      bySource.get(id).push(article);
    }
  }
  return items.map(item => {
    const concepts = (item.concepts || []).filter(([term, page]) =>
      term && Number.isInteger(page) && page > 0 && (!item.pages || page <= item.pages)
    );
    const reader = ({
 "R0589": [
  "《集合》",
  "./sets.html",
  "9 讲 · 91 道例题 · 168 道习题",
  "第二版 · 刘诗雄",
  "正文按印刷页 1 至 105 页编排，习题解答见 106 至 153 页。",
  "小蓝书 九讲 容斥原理 极端原理"
 ],
 "R0590": [
  "《函数与函数方程》",
  "./functions.html",
  "7 讲 · 138 道例题 · 110 道习题",
  "小蓝本 · 高中卷 2",
  "正文按印刷页 1 至 132 页编排，习题解答见 133 至 162 页。",
  "熊斌 小蓝书 映射 单调性 奇偶性 周期性 最值 构造函数 迭代 柯西方程 高中数学奥林匹克小丛书"
 ],
 "R0037": [
  "分歧与共识",
  "./agreeing.html",
  "论文 · 共同知识与贝叶斯更新",
  "Aumann · 1976",
  "原刊第 1236 至 1239 页，对应带封面 PDF 的第 2 至 5 页。",
  "agreeing to disagree robert 奥曼 共同先验 后验概率 贝叶斯 博弈论"
 ],
 "R0715": [
  "信息矩阵",
  "./hessian.html",
  "正态似然 · 得分与 Hessian",
  "讲义 · EJ2a",
  "原讲义的密度、两阶导数与样本均值都在 PDF 第 1 页。",
  "信息量 计量 讲义 海森 Fisher score 方差 得分 协方差 Hessian EJ2a 正态"
 ],
 "R0717": [
  "二元正态分布",
  "./bivariate.html",
  "联合密度 · 条件分布与回归",
  "讲义 · EJ3a",
  "对应 PDF 第 1 至 4 页，含偏差检查及数值复算。",
  "EJ3a BivariateNormal bivariate normal 二维 联合正态 相关系数 配方 线性回归 OLS 讲义"
 ],
 "R0020": [
  "基于性质的测试",
  "./hypothesis.html",
  "论文 · 生成输入与缩减反例",
  "Hypothesis · 2019",
  "对应 PDF 第 1 至 3 页，附独立的 Python 教学实验。",
  "编程 property-based testing python Hypothesis 测试 反例 MacIver Hatfield-Dodds"
 ],
 "R0934": [
  "紧致性与序列紧致性",
  "./compactness.html",
  "分析 I · 可数基与有限子覆盖",
  "MIT · 18.100B",
  "对应讲义第 1 至 3 页，含引理 3 作业证明与有限网实验。",
  "MIT 18.100B compactness 序列紧 紧致 聚点 可数基 开覆盖 有限子覆盖 度量空间 紧性"
 ],
 "R0908": [
  "紧集与康托集",
  "./compact-sets.html",
  "直积、有限子覆盖与贝尔纲定理",
  "2010 · 作业三",
  "六道主问题与选做证明。核对作业引用的 Rudin 第二章第 12、14、16、30 题，按题号对照不同版本。",
  "R0908 MIT 18.100B Analysis I compact-sets 直积、有限子覆盖与贝尔纲定理 2010 · 作业三 紧集与康托集"
 ],
 "R0920": [
  "连通性与收敛子列",
  "./connected.html",
  "可数基、相对拓扑与有理数反例",
  "2010 · 作业四",
  "四道题。第一题参照同一学期的紧致性讲义，最后一题对比实数和有理数。",
  "R0920 MIT 18.100B Analysis I connected 可数基、相对拓扑与有理数反例 2010 · 作业四 连通性与收敛子列"
 ],
 "R0945": [
  "度量与紧性习题四",
  "./metric-four.html",
  "开球、紧性与连通性",
  "2006 · 作业四",
  "首页标明 2006 年，收录在 2010 年课程的往年题中。按原编号讲解八道正题和三道附加题。",
  "R0945 MIT 18.100B Analysis I metric-four 开球、紧性与连通性 2006 · 作业四 度量与紧性习题四"
 ],
 "R0919": [
  "度量与紧性解法复盘",
  "./metric-solutions.html",
  "八道原解逐步复盘与勘误",
  "2006 · 解答四",
  "Xiaoguang Ma 署名的往年题解，收录在 2010 年课程中。对照八道正题的解法，附加题见原题读本。",
  "R0919 MIT 18.100B Analysis I metric-solutions 八道原解逐步复盘与勘误 2006 · 解答四 度量与紧性解法复盘"
 ],
 "R0931": [
  "康托函数与魔鬼阶梯",
  "./cantor.html",
  "康托集、区间与阶梯函数",
  "MIT · 专题讲义",
  "从删去中间三分之一开始，检查每一步的函数取值和极限性质。",
  "R0931 MIT 18.100B Analysis I cantor 康托集、区间与阶梯函数 MIT · 专题讲义 康托函数与魔鬼阶梯"
 ],
 "R0902": [
  "度量与拓扑习题三",
  "./metric-three.html",
  "范数、内点、边界与紧集",
  "2006 · 作业三",
  "原页为 2006 年作业，收录在 2010 年课程的往年题中。逐题练习从定义出发验证距离与拓扑。",
  "R0902 MIT 18.100B Analysis I metric-three 范数、内点、边界与紧集 2006 · 作业三 度量与拓扑习题三"
 ],
 "R0933": [
  "度量与拓扑解法复盘",
  "./topology-solutions.html",
  "度量空间中的证明与勘误",
  "2006 · 解答三",
  "对读往年作业三的参考解法，逐项核实论证中的隐含条件。",
  "R0933 MIT 18.100B Analysis I topology-solutions 度量空间中的证明与勘误 2006 · 解答三 度量与拓扑解法复盘"
 ],
 "R0903": [
  "黎曼可积与几乎处处连续",
  "./riemann.html",
  "零测集、振幅与黎曼可积性",
  "MIT · 专题讲义",
  "从区间覆盖的长度估计出发，跟读讲义的各步论证，辨析几乎处处与处处。",
  "R0903 MIT 18.100B Analysis I riemann 零测集、振幅与黎曼可积性 MIT · 专题讲义 黎曼可积与几乎处处连续"
 ],
 "R0911": [
  "柯西列与上下极限",
  "./cauchy.html",
  "有理数、极限下界与有限对称差",
  "2010 · 作业五",
  "五题与选做题。补齐 Rudin 练习 3.4 和定义 3.16，比较等价关系、柯西列与尾部性质。",
  "R0911 MIT 18.100B Analysis I cauchy 有理数、极限下界与有限对称差 2010 · 作业五 柯西列与上下极限"
 ],
 "R0943": [
  "序关系与有序域",
  "./ordered-fields.html",
  "偏序、字典序和阿基米德性质",
  "2010 · 作业一",
  "五道题及不计分小问。对照 Rudin 的序定义、实指数的构造和复数字典序，再回到归纳证明。",
  "R0943 MIT 18.100B Analysis I ordered-fields 偏序、字典序和阿基米德性质 2010 · 作业一 序关系与有序域"
 ],
 "R0929": [
  "可数性与度量空间",
  "./countability.html",
  "对角线、可数族与集合的极限点",
  "2010 · 作业二",
  "五题含三道教材题。比较有理端点区间与自然数的幂集，再从距离定义识别开闭集。",
  "R0929 MIT 18.100B Analysis I countability 对角线、可数族与集合的极限点 2010 · 作业二 可数性与度量空间"
 ],
 "R0941": [
  "连续性与复指数",
  "./continuous.html",
  "离散空间、无理缺口与一致尾估计",
  "2010 · 作业七",
  "五道题。补读 Rudin 第四章的两道习题，比较点处的连续性、跨缺口的延拓和复指数的幂级数证明。",
  "R0941 MIT 18.100B Analysis I continuous 离散空间、无理缺口与一致尾估计 2010 · 作业七 连续性与复指数"
 ],
 "R0906": [
  "无穷级数与不动点",
  "./series.html",
  "极限比较、平方可和、幂级数与压缩映射",
  "2010 · 作业六",
  "从正项级数的比较到完备空间中的不动点，逐问检验边界情形与估计所需的条件。",
  "R0906 MIT 18.100B Analysis I series 极限比较、平方可和、幂级数与压缩映射 2010 · 作业六 无穷级数与不动点"
 ],
 "R0914": [
  "一致连续与单侧极限",
  "./uniform.html",
  "稠密集、单侧极限和一致连续",
  "2010 · 作业八",
  "把序列判据和邻域判据互相转化，追踪连续性、一致连续性和柯西列之间的关系。",
  "R0914 MIT 18.100B Analysis I uniform 稠密集、单侧极限和一致连续 2010 · 作业八 一致连续与单侧极限"
 ],
 "R0928": [
  "导数与泰勒估计",
  "./taylor.html",
  "幂次条件、中值定理与余项估计",
  "2010 · 作业九",
  "从函数差的幂次控制出发，分析可导性、增长速度和三角函数误差，逐题辨析边界。",
  "R0928 MIT 18.100B Analysis I taylor 幂次条件、中值定理与余项估计 2010 · 作业九 导数与泰勒估计"
 ],
 "R0035": [
  "随机序列的等待时间",
  "./patterns.html",
  "停时、重叠权重与竞争概率",
  "Li · 1980",
  "同样长的序列，为何平均等待更久的模式反而更经常先到？从原文算例到鞅、停时、并列命中和有记忆的模型。",
  "R0035 Shuo-Yen Robert Li Penney Conway probability martingale patterns 停时、重叠权重与竞争概率 Li · 1980 随机序列的等待时间"
 ],
 "R0940": [
  "黎曼积分与零测集",
  "./integrals.html",
  "达布和、零测集与积分距离",
  "2010 · 作业十",
  "从倒数列上的尖峰到黎曼积分的定义，检验零测集的稠密性与函数之间距离的适用范围。",
  "R0940 MIT 18.100B Analysis I integrals 达布和、零测集与积分距离 2010 · 作业十 黎曼积分与零测集"
 ],
 "R0922": [
  "反常积分与收敛判别",
  "./improper.html",
  "积分端点、幂次比较与绝对收敛",
  "2010 · 作业十一",
  "对照教材中的定义和原题，分别考察零点、无穷远处的收敛，推导临界指数与反例。",
  "R0922 MIT 18.100B Analysis I improper 积分端点、幂次比较与绝对收敛 2010 · 作业十一 反常积分与收敛判别"
 ],
 "R0924": [
  "函数列与泰勒级数",
  "./function-series.html",
  "一致收敛、逐项求导与光滑性",
  "2010 · 作业十二",
  "追踪极限和求导、积分交换的前提，区别泰勒级数的收敛和原函数的可恢复性。",
  "R0924 MIT 18.100B Analysis I function-series 一致收敛、逐项求导与光滑性 2010 · 作业十二 函数列与泰勒级数"
 ],
 "R0969": [
  "积分空间的稠密逼近",
  "./density.html",
  "简单函数、Lusin 定理与连续函数逼近",
  "MIT · 第十六讲",
  "逐步补全测度与积分讲义，比较有限次幂可积与一致逼近所需的条件。",
  "R0969 density 积分空间的稠密逼近 MIT 18.125 · 2003 简单函数、Lusin 定理与连续函数逼近 MIT · 第十六讲"
 ],
 "R0300": [
  "中国股票因子风险模型",
  "./cne.html",
  "行业约束、风险分解与模型验证",
  "CNE5 · 2013 年 9 月",
  "研读 MSCI 的历史产品说明。用虚构样本演示市场与行业分解，检查预测偏差和样本外误差，不重建商业模型。",
  "R0300 cne 中国股票因子风险模型 MSCI · Barra China Equity Model 行业约束、风险分解与模型验证 CNE5 · 2013 年 9 月"
 ],
 "R0301": [
  "美国股票因子风险模型",
  "./use.html",
  "协方差校准、优化偏差与特异风险",
  "USE4 · 2013 年 10 月",
  "解读 MSCI 的 USE4 产品说明，辨别文档陈述、通用模型和独立教学实验。",
  "R0301 use 美国股票因子风险模型 MSCI · Barra US Equity Model 协方差校准、优化偏差与特异风险 USE4 · 2013 年 10 月"
 ],
 "R0885": [
  "美联储公告前的收益漂移",
  "./fomc.html",
  "事件窗口、记者会分组和不确定性",
  "Kurov 等 · 2021",
  "比较公告前二十四小时与前一交易日开盘两个窗口，复算均值差、检验口径与回归，讨论分期与小样本识别问题。",
  "R0885 fomc 美联储公告前的收益漂移 A. Kurov · M. Halova Wolfe · T. Gilbert · Finance Research Letters 40, 101781 事件窗口、记者会分组和不确定性 Kurov 等 · 2021"
 ],
 "R0960": [
  "可测集合与可测函数",
  "./measure-start.html",
  "集合运算、可测复合与生成族",
  "MIT · 第一讲",
  "从原像出发证明复合与配对的可测性，对照 Borel 集与生成族。",
  "R0960 measure-start 可测集合与可测函数 MIT 18.125 · 2003 集合运算、可测复合与生成族 MIT · 第一讲"
 ],
 "R0964": [
  "可测函数与勒贝格积分的定义",
  "./measure-two.html",
  "射线判别、上下极限与积分定义",
  "MIT · 第二讲",
  "观察简单函数怎样逼近可测函数，证明上极限与下极限的可测性，推到非负积分的定义。",
  "R0964 measure-two 可测函数与勒贝格积分的定义 MIT 18.125 · 2003 射线判别、上下极限与积分定义 MIT · 第二讲"
 ],
 "R0958": [
  "黎曼可积性与测度的连续性",
  "./measure-three.html",
  "可积判据、递增递减集合与非负积分",
  "MIT · 第三讲",
  "结合零测集，检查黎曼可积的判据、测度的上下连续性和非负积分的基本性质。",
  "R0958 measure-three 黎曼可积性与测度的连续性 MIT 18.125 · 2003 可积判据、递增递减集合与非负积分 MIT · 第三讲"
 ],
 "R1037": [
  "可测集的有限区间逼近",
  "./littlewood.html",
  "原像、外测度与李特尔伍德第一原理",
  "2021 · 作业四",
  "用对称差控制误差，双向证明有限区间逼近与可测性的关系，再处理平移和伸缩。",
  "R1037 littlewood 可测集的有限区间逼近 MIT 18.102 · 2021 原像、外测度与李特尔伍德第一原理 2021 · 作业四"
 ],
 "R1087": [
  "序列空间、完备性与对偶",
  "./sequence-dual.html",
  "序列不等式、完备性与线性泛函",
  "2021 · 作业一",
  "从有限和推到无穷维的范数，逐步证明完备性、非紧性与连续泛函的表示。",
  "R1087 sequence-dual 序列空间、完备性与对偶 MIT 18.102 · 2021 序列不等式、完备性与线性泛函 2021 · 作业一"
 ],
 "R1044": [
  "算子求逆、商空间与闭值域",
  "./operator-two.html",
  "几何级数、商范数与闭图反例",
  "2021 · 作业二",
  "先算可逆扰动的范围，再辨析商空间的完备性与闭值域，追踪不完备时失效的结论。",
  "R1044 operator-two 算子求逆、商空间与闭值域 MIT 18.102 · 2021 几何级数、商范数与闭图反例 2021 · 作业二"
 ],
 "R1052": [
  "对偶算子与开集分解",
  "./adjoint-three.html",
  "泛函延拓、移位与实线上的区间",
  "2021 · 作业三",
  "从延拓极限泛函到移位的对偶，区分有限截断与无穷维结论，再证明平移不变性与开集的可数分解。",
  "R1052 adjoint-three 对偶算子与开集分解 MIT 18.102 · 2021 泛函延拓、移位与实线上的区间 2021 · 作业三"
 ],
 "R1054": [
  "函数空间的稠密性与内积",
  "./lp-density.html",
  "可分性、乘法算子与极化恒等式",
  "2021 · 作业七",
  "从有限区间走到整条实轴，区分有限指数与无穷指数，再由范数一步步恢复内积。",
  "R1054 lp-density 函数空间的稠密性与内积 MIT 18.102 · 2021 可分性、乘法算子与极化恒等式 2021 · 作业七"
 ],
 "R1050": [
  "可测函数与叶戈罗夫定理",
  "./egorov.html",
  "有限测度、可测拼接与近一致收敛",
  "2021 · 作业五",
  "从集合运算到扩充实数上的可测函数，再用可求和的例外集把几乎处处收敛转为近一致收敛。",
  "R1050 egorov 可测函数与叶戈罗夫定理 MIT 18.102 · 2021 有限测度、可测拼接与近一致收敛 2021 · 作业五"
 ],
 "R1072": [
  "积分极限与函数逼近",
  "./integral-six.html",
  "阶梯函数、积分逼近与傅里叶系数",
  "2021 · 作业六",
  "从少量例外点外的连续逼近走到积分范数逼近，逐步证明黎曼－勒贝格引理。",
  "R1072 integral-six 积分极限与函数逼近 MIT 18.102 · 2021 阶梯函数、积分逼近与傅里叶系数 2021 · 作业六"
 ],
 "R1062": [
  "正交系与索博列夫嵌入",
  "./hilbert-eight.html",
  "正交投影、加权傅里叶级数与嵌入",
  "2021 · 作业八",
  "由正交系的闭线性张成和最佳逼近引出周期索博列夫空间，解释何时能选取连续代表。",
  "R1062 hilbert-eight 正交系与索博列夫嵌入 MIT 18.102 · 2021 正交投影、加权傅里叶级数与嵌入 2021 · 作业八"
 ],
 "R1053": [
  "完备性、商范数与本质上确界",
  "./functional-midterm.html",
  "利普希茨函数、商范数、一致有界与简单函数",
  "2021 · 期中试题",
  "从柯西列中的双重量词出发，证明五道题的八项结论，并用反例核查各题的前提。",
  "R1053 functional-midterm 完备性、商范数与本质上确界 MIT 18.102 · 2021 利普希茨函数、商范数、一致有界与简单函数 2021 · 期中试题"
 ],
 "R0973": [
  "单调收敛与法图引理",
  "./monotone.html",
  "单调收敛、非负和与下极限",
  "MIT · 第四讲",
  "从简单函数的可加性出发，证明积分何时能穿过递增极限，以及一般非负序列只能先得到哪一侧的不等式。",
  "R0973 monotone 单调收敛与法图引理 MIT 18.125 · 2003 单调收敛、非负和与下极限 MIT · 第四讲"
 ],
 "R0957": [
  "可积函数与控制收敛",
  "./dominated.html",
  "绝对可积、积分线性与极限交换",
  "MIT · 第五讲",
  "把正负部分的积分合成实值积分，辨认公共可积控制函数的作用，检验极限与积分能否交换。",
  "R0957 dominated 可积函数与控制收敛 MIT 18.125 · 2003 绝对可积、积分线性与极限交换 MIT · 第五讲"
 ],
 "R0966": [
  "从矩形体积到勒贝格外测度",
  "./outer-volume.html",
  "有限并、开集、紧集与外测度",
  "MIT · 第六讲",
  "把矩形上的体积逐层扩展到开集和任意集合，逐步追踪紧性与覆盖在证明中的用途。",
  "R0966 outer-volume 从矩形体积到勒贝格外测度 MIT 18.125 · 2003 有限并、开集、紧集与外测度 MIT · 第六讲"
 ],
 "R0310": [
  "非美股票组合的业绩归因",
  "./attribution.html",
  "基准、市场配置、选股与交互项",
  "1985 · Brinson 与 Fachler",
  "复核论文三张统计表与三市场算例，核对德国一行的印刷差错，比较基准、交互项和多期链接对结论的影响。",
  "R0310 attribution 非美股票组合的业绩归因 G. Brinson 与 N. Fachler 基准、市场配置、选股与交互项 1985 · Brinson 与 Fachler"
 ],
 "R0961": [
  "勒贝格可测集与可数可加性",
  "./measurable-volume.html",
  "内外逼近、可数可加性与局部化",
  "MIT · 第七讲",
  "从有限范围内的内外逼近走到一般可测集，拆解紧集逼近、可数并与分块计量。",
  "R0961 measurable-volume 勒贝格可测集与可数可加性 MIT 18.125 · 2003 内外逼近、可数可加性与局部化 MIT · 第七讲"
 ],
 "R0971": [
  "测度正则性与可测性判据",
  "./regular-sets.html",
  "正则性、完备性与分割判据",
  "MIT · 第八讲",
  "研究开集和闭集夹逼的误差，并用任意测试集的分割关系辨别可测性。",
  "R0971 regular-sets 测度正则性与可测性判据 MIT 18.125 · 2003 正则性、完备性与分割判据 MIT · 第八讲"
 ],
 "R0963": [
  "平移不变性与不可测集",
  "./translation-volume.html",
  "平移、代表元、线性变换与体积",
  "MIT · 第九讲",
  "从勒贝格测度的平移不变性出发，追踪不可测集构造中的可数性和选择步骤，讨论线性变换下的体积。",
  "R0963 translation-volume 平移不变性与不可测集 MIT 18.125 · 2003 平移、代表元、线性变换与体积 MIT · 第九讲"
 ],
 "R0985": [
  "光滑逼近与闭凸集投影",
  "./projection-nine.html",
  "卷积、光滑逼近与最佳逼近",
  "2021 · 作业九",
  "从局部平均逼近函数，走到闭凸集内最近点的存在性和唯一性。",
  "R0985 projection-nine 光滑逼近与闭凸集投影 MIT 18.102 · 2021 卷积、光滑逼近与最佳逼近 2021 · 作业九"
 ],
 "R0984": [
  "紧算子、移位与谱",
  "./compact-ten.html",
  "紧性、积分算子与移位算子",
  "2021 · 作业十",
  "比较积分如何抑制振荡，追踪移位算子的特征值、近似特征向量和谱边界。",
  "R0984 compact-ten 紧算子、移位与谱 MIT 18.102 · 2021 紧性、积分算子与移位算子 2021 · 作业十"
 ],
 "R1074": [
  "傅里叶系数、积分极限与算子谱",
  "./functional-final.html",
  "傅里叶分析、极限与谱",
  "2021 · 期末试题",
  "拆解五道期末题，辨别逐点和范数极限、紧性与谱的不同检验。",
  "R1074 functional-final 傅里叶系数、积分极限与算子谱 MIT 18.102 · 2021 傅里叶分析、极限与谱 2021 · 期末试题"
 ],
 "R0327": [
  "执行缺口与交易成本",
  "./shortfall.html",
  "纸面组合、逆向选择、资金守恒与未成交成本",
  "1988 · André F. Perold",
  "用两本独立的现金与持仓账复核执行缺口，检查原文附录的符号，比较速度、逆向选择、基准与容量。",
  "R0327 shortfall 执行缺口与交易成本 André F. Perold 纸面组合、逆向选择、资金守恒与未成交成本 1988 · André F. Perold"
 ],
 "R0977": [
  "正线性泛函与黎兹表示定理",
  "./product-ten.html",
  "正性、紧支撑与测度的构造",
  "MIT · 第十讲",
  "由连续函数上的积分出发，分析正线性泛函怎样确定开集上的质量。",
  "R0977 product-ten 正线性泛函与黎兹表示定理 MIT 18.125 · 2003 正性、紧支撑与测度的构造 MIT · 第十讲"
 ],
 "R0974": [
  "卢津定理与半连续逼近",
  "./product-eleven.html",
  "卢津定理、半连续性和逼近",
  "MIT · 第十一讲",
  "将集合的内外逼近转化成函数的连续近似，说明例外集与积分误差的区别。",
  "R0974 product-eleven 卢津定理与半连续逼近 MIT 18.125 · 2003 卢津定理、半连续性和逼近 MIT · 第十一讲"
 ],
 "R0955": [
  "几乎处处收敛与逐项积分",
  "./product-twelve.html",
  "可测函数、控制收敛与积分级数",
  "MIT · 第十二讲",
  "从卢津定理的推论过渡到控制收敛、逐项积分和可数可加性。",
  "R0955 product-twelve 几乎处处收敛与逐项积分 MIT 18.125 · 2003 可测函数、控制收敛与积分级数 MIT · 第十二讲"
 ],
 "R0972": [
  "叶戈罗夫定理与收敛方式",
  "./egoroff-limit.html",
  "近一致收敛、依测度收敛与子列",
  "MIT · 第十三讲",
  "从有限测度条件出发，比较点态、近一致与依测度收敛，并用子列证明积分极限。",
  "R0972 egoroff-limit 叶戈罗夫定理与收敛方式 MIT 18.125 · 2003 近一致收敛、依测度收敛与子列 MIT · 第十三讲"
 ],
 "R0965": [
  "凸函数与积分不等式",
  "./convex-fourteen.html",
  "支撑线、詹森、赫尔德和闵可夫斯基不等式",
  "MIT · 第十四讲",
  "从割线与支撑线推到积分不等式，追踪归一化、等号条件与可积性。",
  "R0965 convex-fourteen 凸函数与积分不等式 MIT 18.125 · 2003 支撑线、詹森、赫尔德和闵可夫斯基不等式 MIT · 第十四讲"
 ],
 "R0956": [
  "勒贝格空间与完备性",
  "./lp-fifteen.html",
  "等价类、范数、柯西列与反例",
  "MIT · 第十五讲",
  "构造完备性的证明，并用移动区间和尖峰区分逐点收敛与各阶范数收敛。",
  "R0956 lp-fifteen 勒贝格空间与完备性 MIT 18.125 · 2003 等价类、范数、柯西列与反例 MIT · 第十五讲"
 ],
 "R0937": [
  "从上确界到实指数",
  "./real-one.html",
  "有理次幂、上确界、复数序与无理性",
  "2006 · 作业一",
  "从正实根定义分数幂，借上确界推广到实指数，检查复数序与乘法能否相容。",
  "R0937 real-one 从上确界到实指数 MIT 18.100B · 2006 有理次幂、上确界、复数序与无理性 2006 · 作业一"
 ],
 "R0916": [
  "上下界、等势与聚点",
  "./real-two.html",
  "界、等势、聚点、复数与内部",
  "2006 · 作业二",
  "把双射、序列极限和开球语言放在一起，通过具体构造检验集合的边界与基数。",
  "R0916 real-two 上下界、等势与聚点 MIT 18.100B · 2006 界、等势、聚点、复数与内部 2006 · 作业二"
 ],
 "R0967": [
  "勒贝格空间的包含关系",
  "./lp-inclusion.html",
  "有限测度、幂函数与包含关系",
  "MIT · 第十七讲",
  "改变底空间与指数，区分有限测度、序列及实轴上的包含关系。",
  "R0967 lp-inclusion 勒贝格空间的包含关系 MIT 18.125 · 2003 有限测度、幂函数与包含关系 MIT · 第十七讲"
 ],
 "R0917": [
  "实指数与有序域的证明复核",
  "./real-one-sol.html",
  "实指数构造、上确界与序公理",
  "2006 · 作业一解答",
  "逐步复核第一份作业参考解答，补足隐含前提，比较不同论证的依赖关系。",
  "R0917 real-one-sol 实指数与有序域的证明复核 MIT 18.100B · 2006 实指数构造、上确界与序公理 2006 · 作业一解答"
 ],
 "R0948": [
  "从集合到拓扑的证明复核",
  "./real-two-sol.html",
  "等势构造、极限点与拓扑证明",
  "2006 · 作业二解答",
  "从原解的集合运算与显式构造出发，检验双向包含、界的锐性和聚点的完备列举。",
  "R0948 real-two-sol 从集合到拓扑的证明复核 MIT 18.100B · 2006 等势构造、极限点与拓扑证明 2006 · 作业二解答"
 ],
 "R0975": [
  "富比尼定理与乘积测度",
  "./fubini.html",
  "乘积测度、切片、累次积分",
  "MIT · 第十八讲",
  "从矩形截面走向乘积空间上的积分，区分非负与绝对可积两种次序交换条件。",
  "R0975 fubini 富比尼定理与乘积测度 MIT 18.125 · 2003 乘积测度、切片、累次积分 MIT · 第十八讲"
 ],
 "R0437": [
  "样本分位数的九种算法",
  "./sample-quantiles.html",
  "顺序统计量、九种算法、勘误与严格排序概率",
  "1996 · Hyndman 与 Fan",
  "用同一组数逐个算出九种阈值，核对连续插值、并列秩与双尾计数。附读同页的严格排序概率短文。",
  "R0437 sample-quantiles 样本分位数的九种算法 R. J. Hyndman 与 Y. Fan 顺序统计量、九种算法、勘误与严格排序概率 1996 · Hyndman 与 Fan"
 ],
 "R0976": [
  "欧氏乘积空间与切片",
  "./product-spaces.html",
  "欧氏空间、切片与零测集",
  "MIT · 第十九讲",
  "在欧氏空间中区分乘积测度与完备化，逐项核对几乎处处的切片性质。",
  "R0976 product-spaces 欧氏乘积空间与切片 MIT 18.125 · 2003 欧氏空间、切片与零测集 MIT · 第十九讲"
 ],
 "R0978": [
  "卷积与积分估计",
  "./convolution.html",
  "卷积、平移与范数",
  "MIT · 第二十讲",
  "从平移下的积分开始，逐步核对卷积的存在性、估计与交换运算。",
  "R0978 convolution 卷积与积分估计 MIT 18.125 · 2003 卷积、平移与范数 MIT · 第二十讲"
 ],
 "R0968": [
  "光滑逼近与近似恒等核",
  "./smooth-approx.html",
  "光滑核、逼近与支撑",
  "MIT · 第二十一讲",
  "用光滑核构造逼近，区分核的质量、支撑和收敛的范数条件。",
  "R0968 smooth-approx 光滑逼近与近似恒等核 MIT 18.125 · 2003 光滑核、逼近与支撑 MIT · 第二十一讲"
 ],
 "R0959": [
  "覆盖引理与极大函数",
  "./calculus-max.html",
  "微积分基本定理、维塔利覆盖、弱型估计",
  "MIT · 第二十二讲",
  "由局部平均的极大值估计超水平集，追踪覆盖过程中半径放大造成的常数。",
  "R0959 calculus-max 覆盖引理与极大函数 MIT 18.125 · 2003 微积分基本定理、维塔利覆盖、弱型估计 MIT · 第二十二讲"
 ],
 "R0970": [
  "勒贝格微分定理",
  "./differentiation.html",
  "局部平均、勒贝格点、微积分基本定理",
  "MIT · 第二十三讲",
  "把可积函数分解成连续近似与误差，用极大函数控制振荡，再回到不定积分的导数。",
  "R0970 differentiation 勒贝格微分定理 MIT 18.125 · 2003 局部平均、勒贝格点、微积分基本定理 MIT · 第二十三讲"
 ],
 "R0962": [
  "积分不等式与混合范数",
  "./mixed-norms.html",
  "闵可夫斯基不等式、混合范数与估计",
  "MIT · 第二十四讲",
  "从两个方向的累次范数出发，辨别哪些交换操作带来不等式，哪些可取等。",
  "R0962 mixed-norms 积分不等式与混合范数 MIT 18.125 · 2003 闵可夫斯基不等式、混合范数与估计 MIT · 第二十四讲"
 ],
 "R1083": [
  "商空间、贝尔纲定理与一致有界",
  "./quotient-baire.html",
  "商范数、完备性、逐点有界与一致有界",
  "2021 · 第三讲",
  "借商范数测量到子空间的距离，再由完备性和闭集的内部推出算子族的一致界。",
  "R1083 quotient-baire 商空间、贝尔纲定理与一致有界 MIT 18.102 · 2021 商范数、完备性、逐点有界与一致有界 2021 · 第三讲"
 ],
 "R0982": [
  "开映射定理与闭图像定理",
  "./open-mapping.html",
  "满射、连续逆、图范数与完备性",
  "2021 · 第四讲",
  "从像的闭包包含一个球到逐步消去残差，追问闭图像何时能保证算子有界。",
  "R0982 open-mapping 开映射定理与闭图像定理 MIT 18.102 · 2021 满射、连续逆、图范数与完备性 2021 · 第四讲"
 ],
 "R0983": [
  "佐恩引理与哈恩–巴拿赫定理",
  "./hahn-banach.html",
  "保范延拓、偏序、极大元、对偶",
  "2021 · 第五讲",
  "先解一个新方向上延拓值的上下界，再从链的上界过渡到极大延拓。",
  "R0983 hahn-banach 佐恩引理与哈恩–巴拿赫定理 MIT 18.102 · 2021 保范延拓、偏序、极大元、对偶 2021 · 第五讲"
 ],
 "R0018": [
  "从标签对齐到面板回归",
  "./pandas-data.html",
  "pandas、数据清洗、行业去均值、面板、时序对齐",
  "SciPy 2010 · Wes McKinney",
  "逐段研读 pandas 早期论文，重算行情表、错位相加、固定效应与滚动回归，用键值核对识别面板错位。",
  "R0018 pandas-data 从标签对齐到面板回归 Wes McKinney pandas、数据清洗、行业去均值、面板、时序对齐 SciPy 2010 · Wes McKinney"
 ],
 "R0921": [
  "完备性、递推与黄金分割",
  "./real-five.html",
  "完备、闭集、递推、黄金分割",
  "2006 · 作业五",
  "从闭子空间的完备性出发，练习用严格界和递推等式控制极限。",
  "R0921 real-five 完备性、递推与黄金分割 MIT 18.100B · 2006 完备、闭集、递推、黄金分割 2006 · 作业五"
 ],
 "R0932": [
  "序列极限与级数重排",
  "./real-six.html",
  "收敛、无穷级数、绝对收敛与重排",
  "2006 · 作业六",
  "逐项追踪部分和，把条件收敛中的抵消与绝对收敛中的尾项控制区分开。",
  "R0932 real-six 序列极限与级数重排 MIT 18.100B · 2006 收敛、无穷级数、绝对收敛与重排 2006 · 作业六"
 ],
 "R0936": [
  "交错级数与集合间距离",
  "./real-seven.html",
  "交错级数、余项、紧集与距离",
  "2006 · 作业七",
  "用部分和的单调性控制误差，辨别紧致性在集合距离证明中的作用。",
  "R0936 real-seven 交错级数与集合间距离 MIT 18.100B · 2006 交错级数、余项、紧集与距离 2006 · 作业七"
 ],
 "R0909": [
  "中值定理、压缩映射与泰勒判别",
  "./real-eight.html",
  "微分中值定理、不动点、极值与 Hölder 连续",
  "2006 · 作业八",
  "从导数的局部界推出整体结论，辨别点点严格缩短和统一压缩的差别，再用泰勒公式求尖锐常数。",
  "R0909 real-eight 中值定理、压缩映射与泰勒判别 MIT 18.100B · 2006 微分中值定理、不动点、极值与 Hölder 连续 2006 · 作业八"
 ],
 "R1056": [
  "双对偶与实数集的外测度",
  "./double-outer.html",
  "等距嵌入、自反、外测度与覆盖",
  "2021 · 第六讲",
  "用保范延拓找到测量向量长度的泛函，再用可数区间覆盖刻画集合大小。",
  "R1056 double-outer 双对偶与实数集的外测度 MIT 18.102 · 2021 等距嵌入、自反、外测度与覆盖 2021 · 第六讲"
 ],
 "R1057": [
  "区间覆盖与 σ 代数",
  "./sigma-cover.html",
  "区间、外测度、可数并与 σ 代数",
  "2021 · 第七讲",
  "从有限覆盖的长度估计过渡到可数运算，辨清外测度、代数与 σ 代数的区别。",
  "R1057 sigma-cover 区间覆盖与 σ 代数 MIT 18.102 · 2021 区间、外测度、可数并与 σ 代数 2021 · 第七讲"
 ],
 "R0999": [
  "勒贝格可测集与测度",
  "./caratheodory-split.html",
  "可测集、可数可加性、零测集",
  "2021 · 第八讲",
  "从集合把测试集分成两块的方式出发，追踪外测度何时能在分块上精确相加。",
  "R0999 caratheodory-split 勒贝格可测集与测度 MIT 18.102 · 2021 可测集、可数可加性、零测集 2021 · 第八讲"
 ],
 "R1082": [
  "勒贝格可测函数",
  "./measurable-nine.html",
  "原像、可测性、几乎处处收敛",
  "2021 · 第九讲",
  "从开集原像和水平集出发，检验可测性怎样跨过函数运算与极限。",
  "R1082 measurable-nine 勒贝格可测函数 MIT 18.102 · 2021 原像、可测性、几乎处处收敛 2021 · 第九讲"
 ],
 "R1081": [
  "简单函数与非负积分",
  "./simple-ten.html",
  "示性函数、分割、简单函数逼近",
  "2021 · 第十讲",
  "把值域切成小段，用分割与有限加法说明简单函数如何逼近非负函数。",
  "R1081 simple-ten 简单函数与非负积分 MIT 18.102 · 2021 示性函数、分割、简单函数逼近 2021 · 第十讲"
 ],
 "R1048": [
  "非负积分与收敛定理",
  "./convergence-eleven.html",
  "非负积分、单调收敛与法图引理",
  "2021 · 第十一讲",
  "借助简单函数的下逼近，逐步建立非负积分和极限之间的关系。",
  "R1048 convergence-eleven 非负积分与收敛定理 MIT 18.102 · 2021 非负积分、单调收敛与法图引理 2021 · 第十一讲"
 ],
 "R0930": [
  "序列与级数重排的解法复核",
  "./real-six-sol.html",
  "极限、部分和、条件收敛",
  "2006 · 作业六解答",
  "逐行核对作业六的参考解法，追踪极限中的不等号与重排中间项。",
  "R0930 real-six-sol 序列与级数重排的解法复核 MIT 18.100B · 2006 极限、部分和、条件收敛 2006 · 作业六解答"
 ],
 "R0923": [
  "交错级数与集合距离的解法复核",
  "./real-seven-sol.html",
  "交错级数、一致连续、紧集与距离",
  "2006 题单 · 2010 秋收录",
  "核查奇偶部分和、尖峰阈值与集合间距，并补解配套题单的三道附加题。",
  "R0923 real-seven-sol 交错级数与集合距离的解法复核 Sawyer Tabony · MIT 18.100B 交错级数、一致连续、紧集与距离 2006 题单 · 2010 秋收录"
 ],
 "R0950": [
  "微分中值与泰勒展开的解法复核",
  "./real-eight-sol.html",
  "中值定理、不动点、泰勒余项",
  "2010 秋 · 作业八解答",
  "Xiaoguang Ma 的作业八解答。核查压缩条件、去心差商和泰勒余项，并补解配套题单的三道附加题。",
  "R0950 real-eight-sol 微分中值与泰勒展开的解法复核 MIT 18.100B · 2010 中值定理、不动点、泰勒余项 2010 秋 · 作业八解答"
 ],
 "R0023": [
  "Qlib 的数据流与缓存实验",
  "./qlib-platform.html",
  "动态股票池、因子表达式、缓存与滚动训练",
  "2020 · Qlib",
  "从可见时点构造数据，核对表一的耗时与存储，再用合成行情拆开表达式缓存和数据集缓存。",
  "R0023 qlib-platform Qlib 的数据流与缓存实验 Yang 等 · 2020 动态股票池、因子表达式、缓存与滚动训练 2020 · Qlib"
 ],
 "R1077": [
  "可积函数与控制收敛",
  "./integral-twelve.html",
  "勒贝格可积、正负部、控制收敛",
  "2021 · 第十二讲",
  "从非负函数推广到一般可积函数，辨别哪一个控制条件可以允许极限通过积分号。",
  "R1077 integral-twelve 可积函数与控制收敛 MIT 18.102 · 2021 勒贝格可积、正负部、控制收敛 2021 · 第十二讲"
 ],
 "R1069": [
  "Lp 空间的范数与完备性",
  "./lp-thirteen.html",
  "Lp 空间、范数、完备性",
  "2021 · 第十三讲",
  "跟踪零测集、等价类和范数的作用，检验收敛与完备性怎样联系。",
  "R1069 lp-thirteen Lp 空间的范数与完备性 MIT 18.102 · 2021 Lp 空间、范数、完备性 2021 · 第十三讲"
 ],
 "R1051": [
  "希尔伯特空间基础",
  "./hilbert-fourteen.html",
  "内积、正交性、完备性",
  "2021 · 第十四讲",
  "以向量长度和夹角为线索，考察内积、正交性与完备性。",
  "R1051 hilbert-fourteen 希尔伯特空间基础 MIT 18.102 · 2021 内积、正交性、完备性 2021 · 第十四讲"
 ],
 "R0918": [
  "一致收敛与处处不可微函数",
  "./real-nine.html",
  "一致收敛、导数列、逼近、无处可微",
  "2006 · 作业九",
  "在移动点上挑出最坏误差，由多项式逼近走到两种处处不可微的连续函数。",
  "R0918 real-nine 一致收敛与处处不可微函数 MIT 18.100B · 2006 一致收敛、导数列、逼近、无处可微 2006 · 作业九"
 ],
 "R0900": [
  "一致收敛与多项式逼近的解法复核",
  "./real-nine-sol.html",
  "奇点、一致收敛、复合函数、递推逼近",
  "作业九解答 · 题单 2006 · 资源页 2010",
  "逐行复核七道正题，补上统一下界、移动反例和平方根逼近的误差估计。",
  "R0900 real-nine-sol 一致收敛与多项式逼近的解法复核 Sawyer Tabony · MIT 18.100B 奇点、一致收敛、复合函数、递推逼近 作业九解答 · 题单 2006 · 资源页 2010"
 ],
 "R0947": [
  "紧致性与函数列的选择",
  "./real-ten.html",
  "反常积分、等度连续、逐点拓扑、Helly 选择",
  "2006 · 作业十",
  "用紧集有限覆盖统一控制函数族，再研究逐点收敛的限制和单调函数的子列。",
  "R0947 real-ten 紧致性与函数列的选择 MIT 18.100B · 2006 反常积分、等度连续、逐点拓扑、Helly 选择 2006 · 作业十"
 ],
 "R0949": [
  "函数列与紧致性的解法复核",
  "./real-ten-sol.html",
  "紧集、可微函数列、逐点收敛",
  "2010 秋 · 作业十解答",
  "核对 Xiaoguang Ma 所写作业十解答，补全紧性反证、积分尾部估计及题单的两道附加题。",
  "R0949 real-ten-sol 函数列与紧致性的解法复核 MIT 18.100B · 2010 紧集、可微函数列、逐点收敛 2010 秋 · 作业十解答"
 ],
 "R1060": [
  "标准正交基与傅里叶级数",
  "./fourier-fifteen.html",
  "标准正交基、帕塞瓦尔等式、傅里叶级数",
  "2021 · 第十五讲",
  "逐项核对正交展开、系数唯一与三角函数系，分辨平方平均收敛和逐点收敛。",
  "R1060 fourier-fifteen 标准正交基与傅里叶级数 MIT 18.102 · 2021 标准正交基、帕塞瓦尔等式、傅里叶级数 2021 · 第十五讲"
 ],
 "R1080": [
  "费耶尔平均与傅里叶收敛",
  "./fejer-sixteen.html",
  "费耶尔核、平均与收敛",
  "2021 · 第十六讲",
  "用非负的平均核控制远处贡献，从连续函数逼近走到平方可积函数。",
  "R1080 fejer-sixteen 费耶尔平均与傅里叶收敛 MIT 18.102 · 2021 费耶尔核、平均与收敛 2021 · 第十六讲"
 ],
 "R1073": [
  "最小化、正交补与里斯表示",
  "./riesz-seventeen.html",
  "最佳逼近、正交投影、里斯表示",
  "2021 · 第十七讲",
  "从距离的下确界构造最小元，建立正交分解，找出连续线性泛函的表示向量。",
  "R1073 riesz-seventeen 最小化、正交补与里斯表示 MIT 18.102 · 2021 最佳逼近、正交投影、里斯表示 2021 · 第十七讲"
 ],
 "R1055": [
  "希尔伯特空间上的伴随算子",
  "./adjoint-eighteen.html",
  "伴随、核、值域与投影",
  "2021 · 第十八讲",
  "用里斯表示确定伴随算子，并用内积恒等式追踪核、值域与正交补。",
  "R1055 adjoint-eighteen 希尔伯特空间上的伴随算子 MIT 18.102 · 2021 伴随、核、值域与投影 2021 · 第十八讲"
 ],
 "R1039": [
  "紧子集与有限秩算子",
  "./finite-nineteen.html",
  "尾项、紧性与有限秩逼近",
  "2021 · 第十九讲",
  "用一致小的正交尾项刻画紧性，再将几何判据转为算子的有限维近似。",
  "R1039 finite-nineteen 紧子集与有限秩算子 MIT 18.102 · 2021 尾项、紧性与有限秩逼近 2021 · 第十九讲"
 ],
 "R1065": [
  "紧算子与有界算子的谱",
  "./spectrum-twenty.html",
  "紧算子、可逆性与谱",
  "2021 · 第二十讲",
  "从紧算子对有界列的作用出发，对照无穷维算子的可逆性与谱。",
  "R1065 spectrum-twenty 紧算子与有界算子的谱 MIT 18.102 · 2021 紧算子、可逆性与谱 2021 · 第二十讲"
 ],
 "R0021": [
  "历史股票池与前视基准偏差",
  "./benchmark-bias.html",
  "基准成分、时间截点与绩效归因",
  "2009 · 前视基准偏差",
  "逐表对照期初与期末成分，复核八个十年的收益与均值检验，重推估计误差，并在同一套合成行情上比较两套名单。",
  "R0021 benchmark-bias 历史股票池与前视基准偏差 Gilles Daniel、Didier Sornette 与 Peter Woehrmann 基准成分、时间截点与绩效归因 2009 · 前视基准偏差"
 ],
 "R1038": [
  "自伴算子的谱与特征空间",
  "./selfadjoint-twentyone.html",
  "自伴、实谱、特征空间",
  "2021 · 第二十一讲",
  "分开讨论自伴与紧性各自的作用，追踪非零特征值、重数与聚点。",
  "R1038 selfadjoint-twentyone 自伴算子的谱与特征空间 MIT 18.102 · 2021 自伴、实谱、特征空间 2021 · 第二十一讲"
 ],
 "R1045": [
  "紧自伴算子的谱定理",
  "./spectral-twentytwo.html",
  "谱定理、特征向量与正交分解",
  "2021 · 第二十二讲",
  "逐步选取特征向量，证明余下空间上的作用，核对零特征空间的角色。",
  "R1045 spectral-twentytwo 紧自伴算子的谱定理 MIT 18.102 · 2021 谱定理、特征向量与正交分解 2021 · 第二十二讲"
 ],
 "R1066": [
  "区间上的狄利克雷问题",
  "./dirichlet-twentythree.html",
  "边界条件、格林函数与谱展开",
  "2021 · 第二十三讲",
  "将边值问题转化为积分算子，核对解的存在性、正则性和边界条件。",
  "R1066 dirichlet-twentythree 区间上的狄利克雷问题 MIT 18.102 · 2021 边界条件、格林函数与谱展开 2021 · 第二十三讲"
 ],
 "R0912": [
  "魏尔斯特拉斯函数与不可微性",
  "./real-weierstrass.html",
  "一致收敛、尺度与差商",
  "2010 · 魏尔斯特拉斯函数",
  "用与每一层频率匹配的差商，说明处处连续的级数为何可能没有一处可微。",
  "R0912 real-weierstrass 魏尔斯特拉斯函数与不可微性 MIT 18.100B · 2010 一致收敛、尺度与差商 2010 · 魏尔斯特拉斯函数"
 ],
 "R0926": [
  "序列空间的完备性",
  "./real-sequence-complete.html",
  "逐坐标极限、有限截断、尾和与上确界",
  "2010 · 序列空间",
  "从柯西列得到各坐标的极限，逐步证明极限属于原空间，再验证范数收敛。",
  "R0926 real-sequence-complete 序列空间的完备性 MIT 18.100B · 2010 逐坐标极限、有限截断、尾和与上确界 2010 · 序列空间"
 ],
 "R0942": [
  "紧性与度量空间的测验解答",
  "./real-quiz-one.html",
  "紧性、覆盖与反例",
  "2010 · 练习测验一解答",
  "与原卷逐问核对，修正交集枚举、孤立点半径和开集判断中的论证。",
  "R0942 real-quiz-one 紧性与度量空间的测验解答 MIT 18.100B · 2010 紧性、覆盖与反例 2010 · 练习测验一解答"
 ],
 "R0910": [
  "连通、序列与级数的测验解答",
  "./real-quiz-two.html",
  "分离集、上下极限与幂级数",
  "2010 · 练习测验二解答",
  "从分离集与开闭集出发，逐问复原证明，找出每一步需要的空间假设。",
  "R0910 real-quiz-two 连通、序列与级数的测验解答 MIT 18.100B · 2010 分离集、上下极限与幂级数 2010 · 练习测验二解答"
 ],
 "R0944": [
  "连续函数与微分的测验解答",
  "./real-quiz-three.html",
  "连续函数、极限与微分",
  "2010 · 练习测验三解答",
  "以不等式的局部保持为起点，逐问核查极限运算和微分的使用条件。",
  "R0944 real-quiz-three 连续函数与微分的测验解答 MIT 18.100B · 2010 连续函数、极限与微分 2010 · 练习测验三解答"
 ],
 "R0935": [
  "练习测验一专题训练",
  "./real-quiz-one-paper.html",
  "紧性、可数与集合运算",
  "2010 · 练习测验一原卷",
  "按卷面分值逐问训练构造和反例，拆开写出假设与评分要点。",
  "R0935 real-quiz-one-paper 练习测验一专题训练 MIT 18.100B · 2010 紧性、可数与集合运算 2010 · 练习测验一原卷"
 ],
 "R0913": [
  "练习测验二专题训练",
  "./real-quiz-two-paper.html",
  "连通、收敛与级数",
  "2010 · 练习测验二原卷",
  "逐题检查论证的必要条件，结合反例训练对近似命题的辨析。",
  "R0913 real-quiz-two-paper 练习测验二专题训练 MIT 18.100B · 2010 连通、收敛与级数 2010 · 练习测验二原卷"
 ],
 "R0901": [
  "连续性测验手写批注与原题",
  "./real-quiz-three-paper.html",
  "最大函数、连续像与中值定理",
  "2010 · 连续性测验手写卷",
  "手写卷首页标练习测验二，所附四道题与第三份排印解答对应。按题面逐问核对连续性、连通性和差商。",
  "R0901 real-quiz-three-paper 连续性测验手写批注与原题 MIT 18.100B · 2010 最大函数、连续像与中值定理 2010 · 连续性测验手写卷"
 ],
 "R1043": [
  "赋范空间与巴拿赫空间",
  "./banach-one.html",
  "范数、完备性与基本例子",
  "2021 · 第一讲",
  "从范数公理与柯西列出发，逐项判断经典函数空间和序列空间的完备性。",
  "R1043 banach-one 赋范空间与巴拿赫空间 MIT 18.102 · 2021 范数、完备性与基本例子 2021 · 第一讲"
 ],
 "R1036": [
  "有界线性算子与对偶空间",
  "./bounded-two.html",
  "有界性、算子范数与连续性",
  "2021 · 第二讲",
  "从零点连续到统一范数界，比较线性算子的连续性、范数与对偶。",
  "R1036 bounded-two 有界线性算子与对偶空间 MIT 18.102 · 2021 有界性、算子范数与连续性 2021 · 第二讲"
 ],
 "R0915": [
  "实数的构造",
  "./real-construction.html",
  "实数构造、运算与完备性",
  "2010 秋 · 实数的构造",
  "用有理柯西列的等价类构造实数，补全域、次序与最小上界的逐步验证。",
  "R0915 real-construction 实数的构造 MIT 18.100B · 2010 实数构造、运算与完备性 2010 秋 · 实数的构造"
 ],
 "R0326": [
  "等风险贡献组合的性质",
  "./equal-risk.html",
  "风险贡献、对数约束与分散化",
  "2010 · 等风险贡献",
  "由风险分解推导预算解，重建四资产算例、农产品相关矩阵与两个附录。检验估计误差、持仓上限和换手的影响。",
  "R0326 equal-risk 等风险贡献组合的性质 Sébastien Maillard、Thierry Roncalli 与 Jérôme Teïletche 风险贡献、对数约束与分散化 2010 · 等风险贡献"
 ],
 "R0905": [
  "分析作业五的逐题解答",
  "./real-five-sol.html",
  "分析作业五、解法与变式",
  "2006 · 作业五解答",
  "核对六道正式题中子列下标、负数平均界和黄金分割递推，另补配套题单的三道附加题。",
  "R0905 real-five-sol 分析作业五的逐题解答 MIT 18.100B · 2006 分析作业五、解法与变式 2006 · 作业五解答"
 ],
 "R0925": [
  "练习测验四专题训练",
  "./real-quiz-four-paper.html",
  "分析测验四、解题与辨析",
  "2010 · 练习测验四原卷",
  "从原卷逐题寻找推理突破口，检查假设并练习变式。",
  "R0925 real-quiz-four-paper 练习测验四专题训练 MIT 18.100B · 2010 分析测验四、解题与辨析 2010 · 练习测验四原卷"
 ],
 "R0938": [
  "练习测验四排版解答",
  "./real-quiz-four.html",
  "分析测验四、逐步校注",
  "2010 秋 · 练习测验四排版解答",
  "按练习测验四原卷核算达布和与反常积分尾界，辨明原题和改题中的严格不等号。",
  "R0938 real-quiz-four 练习测验四排版解答 MIT 18.100B · 2010 分析测验四、逐步校注 2010 秋 · 练习测验四排版解答"
 ],
 "R0904": [
  "期末练习排版解答",
  "./real-final-sol.html",
  "期末练习、逐问解答",
  "2010 · 期末练习解答",
  "逐问对照原卷，补证第 5、6、9 题，核对第 7 题的差异集公式。",
  "R0904 real-final-sol 期末练习排版解答 MIT 18.100B · 2010 期末练习、逐问解答 2010 · 期末练习解答"
 ],
 "R0927": [
  "分析期末练习原卷精讲",
  "./real-final-paper.html",
  "综合判断、独立训练与证明",
  "2010 · 期末练习原卷",
  "九道计分题与第十题三小问加分题，依次训练实分析中的定义、构造与证明。",
  "R0927 real-final-paper 分析期末练习原卷精讲 MIT 18.100B · 2010 综合判断、独立训练与证明 2010 · 期末练习原卷"
 ],
 "R0907": [
  "练习测验四手写解答校读",
  "./real-quiz-four-ink.html",
  "手写解答、思路与校注",
  "2010 · 练习测验四手写卷",
  "逐行还原手写证明，用反例和不同解法检查关键步骤。",
  "R0907 real-quiz-four-ink 练习测验四手写解答校读 MIT 18.100B · 2010 手写解答、思路与校注 2010 · 练习测验四手写卷"
 ],
 "R0899": [
  "测验一手写解答校读",
  "./real-quiz-one-ink.html",
  "测验一、手写推导与校注",
  "2010 · 练习测验一手写解答",
  "按笔迹逐步检查枚举下标、开球半径与判断题理由，对照九页空白卷和三页排版解答。",
  "R0899 real-quiz-one-ink 测验一手写解答校读 MIT 18.100B · 2010 测验一、手写推导与校注 2010 · 练习测验一手写解答"
 ],
 "R0939": [
  "测验二手写解答校读",
  "./real-quiz-two-ink.html",
  "测验二、手写推导与反例",
  "2010 · 测验二手写解答",
  "从连通性出发，核对测验二各条手写证明，逐一补全略步。",
  "R0939 real-quiz-two-ink 测验二手写解答校读 MIT 18.100B · 2010 测验二、手写推导与反例 2010 · 测验二手写解答"
 ],
 "R0946": [
  "测验二同卷再练",
  "./real-quiz-three-blank.html",
  "测验二同卷、独立推导与勘误",
  "2010 秋 · 练习测验二同卷（归档名 prac3）",
  "归档文件名为 prac3，封面及九页内容与测验二原卷一致。用新的证明、定量估计与反例独立复练。",
  "R0946 real-quiz-three-blank 测验二同卷再练 Katrin Wehrheim · MIT 18.100B · 2010 测验二同卷、独立推导与勘误 2010 秋 · 练习测验二同卷（归档名 prac3）"
 ],
 "R0317": [
  "投资组合选择",
  "./portfolio-selection.html",
  "均值方差、有效前沿与资产配置",
  "1952 · 投资组合选择",
  "拆解分散化的逻辑，重建七幅图背后的约束与几何，推导三项、四项资产的转折点，再用合成样本检验估计误差。",
  "R0317 portfolio-selection 投资组合选择 Harry Markowitz 均值方差、有效前沿与资产配置 1952 · 投资组合选择"
 ],
 "R0651": [
  "金融相关矩阵中的噪声",
  "./noise-dressing.html",
  "相关矩阵、特征值与噪声基准",
  "1999 · 金融相关矩阵中的噪声",
  "用随机矩阵刻画有限样本的相关噪声，核算标普 500 样本的谱边界，辨析市场方向与方差份额，并用合成数据检验清洗前后的样本外风险。",
  "R0651 noise-dressing 金融相关矩阵中的噪声 Laurent Laloux、Pierre Cizeau、Jean-Philippe Bouchaud 与 Marc Potters 相关矩阵、特征值与噪声基准 1999 · 金融相关矩阵中的噪声"
 ],
 "R0656": [
  "金融时间序列互相关的普适与非普适性质",
  "./cross-correlations.html",
  "谱间距、模态结构与局部化",
  "1999 · 金融时间序列互相关",
  "从千只股票的半小时收益出发，核对随机谱边界、展开间距、长程统计与逆参与比，检验小特征值和局域化的解释。",
  "R0656 cross-correlations 金融时间序列互相关的普适与非普适性质 Vasiliki Plerou、Parameswaran Gopikrishnan、Bernd Rosenow、Luís A. Nunes Amaral 与 H. Eugene Stanley 谱间距、模态结构与局部化 1999 · 金融时间序列互相关"
 ],
 "R0294": [
  "信息率的新解释",
  "./kelly-rate.html",
  "信息、对数增长与下注比例",
  "1956 · 信息率与长期对数增长",
  "从含噪二元信号推导复利增长，比较公平赔率、错价与抽成，再检验概率误差和资金底线。",
  "R0294 kelly-rate 信息率的新解释 J. L. Kelly, Jr. 信息、对数增长与下注比例 1956 · 信息率与长期对数增长"
 ],
 "R0059": [
  "连续交易与完备市场",
  "./complete-markets.html",
  "随机积分、复制策略与完备性",
  "1983 · 连续交易与完备市场",
  "由自融资与鞅表示逐步证明市场完备、鞅表示和等价鞅测度唯一的等价关系，核对极点论证中的可积性，再以多期树逐节点检验复制。",
  "R0059 complete-markets 连续交易与完备市场 J. Michael Harrison 与 Stanley R. Pliska 随机积分、复制策略与完备性 1983 · 连续交易与完备市场"
 ],
 "R0466": [
  "用 Python 描述凸优化问题",
  "./cvxpy-model.html",
  "凸优化建模与求解",
  "2016 · CVXPY 建模语言",
  "逐行读懂最小二乘、LASSO 和网络流模型，核验锥表示、带符号的凸性规则与参数重用。",
  "R0466 cvxpy-model 用 Python 描述凸优化问题 Steven Diamond 与 Stephen Boyd 凸优化建模与求解 2016 · CVXPY 建模语言"
 ],
 "R0307": [
  "优化组合的风险预测",
  "./optimizer-risk.html",
  "优化偏差、协方差估计与风险预测",
  "2012 · 优化组合的风险预测",
  "为什么单只股票风险预测得准，拿同一矩阵优化后风险却偏高？沿五幅图与两份附录重建特征组合校正，核算六种窗口，并用模拟数据检验换仓与改报的区别。",
  "R0307 optimizer-risk 优化组合的风险预测 Jose Menchero、Jun Wang 与 D. J. Orr 优化偏差、协方差估计与风险预测 2012 · 优化组合的风险预测"
 ],
 "R0821": [
  "资本资产定价与卖空限制",
  "./capm-short.html",
  "卖空限制与资产定价",
  "1977 · 资本资产定价与卖空限制",
  "以市场组合的均值方差效率为起点，从式（1）推到式（10）。复算两组卖空限制反例与三张前沿图，补出市场权重、影子价格和同均值的降方差检验，区分均衡定价与估计误差。",
  "R0821 capm-short 资本资产定价与卖空限制 Stephen A. Ross 卖空限制与资产定价 1977 · 资本资产定价与卖空限制"
 ],
 "R0675": [
  "默顿的跨期配置",
  "./merton-allocation.html",
  "跨期配置与风险偏好",
  "MF 825 · 已知参数下的跨期配置",
  "从伊藤公式推导终值效用与风险资产比例，逐条检验离散调仓、厚尾、负效用及期限无关的适用条件。",
  "R0675 merton-allocation 默顿的跨期配置 讲义未署名 · BU MF 825 课程资料 跨期配置与风险偏好 MF 825 · 已知参数下的跨期配置"
 ],
 "R0850": [
  "动态条件相关模型",
  "./dynamic-correlation.html",
  "动态条件相关、波动预测与检验",
  "2002 · 动态条件相关",
  "从动态套保推导两步估计，逐式核查标准化、相关递推与预测，比较模拟、实证和后续校正。",
  "R0850 dynamic-correlation 动态条件相关模型 Robert Engle 动态条件相关、波动预测与检验 2002 · 动态条件相关"
 ],
 "R0659": [
  "布莱克与默顿的组合理论",
  "./black-merton.html",
  "多期配置与静态组合",
  "2023 春 · 高级投资学 · 组合理论一",
  "由风险资产前沿推导代表性投资者、零贝塔组合与市场溢价，补全图解和未证结论，检验市场代理与卖空限制。",
  "R0659 black-merton 布莱克与默顿的组合理论 Eric Jacquier · Boston University 多期配置与静态组合 2023 春 · 高级投资学 · 组合理论一"
 ],
 "R0720": [
  "法马与麦克贝思两步回归",
  "./two-pass.html",
  "截面定价、分组与误差变量",
  "MF 840 · 法马与麦克贝思两步回归",
  "怎样从每只股票的时间序列估出风险暴露，再由每月横截面估出价格？用排序、换窗与逐月复算检查斜率偏差和不确定性。",
  "R0720 two-pass 法马与麦克贝思两步回归 MF 840 课程笔记，原稿未署名 截面定价、分组与误差变量 MF 840 · 法马与麦克贝思两步回归"
 ],
 "R0665": [
  "对冲基金业绩与收益平滑",
  "./fund-smoothing.html",
  "报告偏差、流动性与平滑",
  "2023 年春 · MF 825 · 对冲基金业绩评估札记",
  "六页对冲基金业绩评估札记。推导移动平均的自相关、同期贝塔与詹森阿尔法，核对手记中的样本均值和夏普比率方向，再用合成数据检验两组平滑权重能否区分。",
  "R0665 fund-smoothing 对冲基金业绩与收益平滑 Eric Jacquier · 波士顿大学 Questrom 商学院 报告偏差、流动性与平滑 2023 年春 · MF 825 · 对冲基金业绩评估札记"
 ],
 "R0667": [
  "均衡收益与主动观点",
  "./bl-views.html",
  "反向优化、均衡收益与贝叶斯观点",
  "MF 825 · 组合理论一 · 2023 年春季",
  "由市值权重反推均衡超额收益，推导 Black–Litterman 的精度加权，再逐一计算三资产的四组观点及对应持仓。",
  "R0667 bl-views 均衡收益与主动观点 Eric Jacquier 反向优化、均衡收益与贝叶斯观点 MF 825 · 组合理论一 · 2023 年春季"
 ],
 "R0654": [
  "矩阵的最佳低秩逼近",
  "./low-rank.html",
  "奇异值、最小二乘与因子",
  "1936 · 矩阵低秩逼近与因子解释",
  "用奇异值分解求最小平方误差，补全存在性、重根与两组测验的解释条件。",
  "R0654 low-rank 矩阵的最佳低秩逼近 Carl Eckart · Gale Young 奇异值、最小二乘与因子 1936 · 矩阵低秩逼近与因子解释"
 ],
 "R0217": [
  "国际市场的账面市值比",
  "./value-international.html",
  "价值因子与跨市场证据",
  "2014 · 实务应用 · 国际股票横截面",
  "解读 Bali、Cakici 与 Fabozzi 的六国研究，分清账面变化、价格变化、滞后估值和按组收益差。",
  "R0217 value-international 国际市场的账面市值比 Gauri Goyal · 据 Bali、Cakici 与 Fabozzi 的研究 价值因子与跨市场证据 2014 · 实务应用 · 国际股票横截面"
 ],
 "R0843": [
  "异方差与自相关稳健协方差",
  "./hac-covariance.html",
  "长期方差与稳健推断",
  "1987 · 异方差与自相关稳健协方差",
  "由广义矩估计推导长期协方差，复算等权截断出现负方差的例子。逐行证明巴特利特权重的半正定性，拆解一致性的四项误差与带宽增长条件，并比较不同相关结构下的区间覆盖。",
  "R0843 hac-covariance 异方差与自相关稳健协方差 Whitney K. Newey 与 Kenneth D. West 长期方差与稳健推断 1987 · 异方差与自相关稳健协方差"
 ],
 "R0443": [
  "夏普比率的统计推断",
  "./sharpe-statistics.html",
  "夏普比率、时间聚合与标准误",
  "2002 · 夏普比率的统计推断",
  "月度夏普比率何时能乘根号十二？从一期估计的误差到跨期协方差，逐式检查图一与四张表，比较二十二只基金，检验平滑与年化怎样改变排名。",
  "R0443 sharpe-statistics 夏普比率的统计推断 Andrew W. Lo 夏普比率、时间聚合与标准误 2002 · 夏普比率的统计推断"
 ],
 "R0025": [
  "退市收益与数据库偏差",
  "./delisting-bias.html",
  "遗漏退市收益、样本与选择偏差",
  "1997 · 金融学杂志 · 第 52 卷第 1 期",
  "以公告、场外报价和最终分配追查历史 CRSP 文件遗漏的退市损失，重算表内数字并考察反转、首次公开发行、规模与价值组合。",
  "R0025 delisting-bias 退市收益与数据库偏差 Tyler Shumway 遗漏退市收益、样本与选择偏差 1997 · 金融学杂志 · 第 52 卷第 1 期"
 ],
 "R0869": [
  "有误差的波动率代理与预测比较",
  "./proxy-loss.html",
  "波动率代理、稳健损失函数与预测比较",
  "2011 · 波动率预测比较",
  "比较九种损失与三类方差代理，推导稳健排序和齐次损失族，复核 IBM 实证、命题证明及尺度反例。",
  "R0869 proxy-loss 有误差的波动率代理与预测比较 Andrew J. Patton 波动率代理、稳健损失函数与预测比较 2011 · 波动率预测比较"
 ],
 "R0322": [
  "夏普比率的稳健比较",
  "./sharpe-testing.html",
  "配对收益、区块自助法与检验",
  "2008 · 夏普比率的稳健比较",
  "两只基金的夏普比率相差多少才有说服力？从同月配对出发，推导长期方差与学生化区间，按图选择循环块长。读全六种模拟和两组基金结果，再用合成月收益独立重做检验。",
  "R0322 sharpe-testing 夏普比率的稳健比较 Olivier Ledoit 与 Michael Wolf 配对收益、区块自助法与检验 2008 · 夏普比率的稳健比较"
 ]
})[item.id];
    const setsBook = !!reader;
    const search = normalize([item.id, item.title, item.topic, item.kind,
      setsBook ? reader.join(' ')+' 精读 高亮 图文笔记' : '',
      ...concepts.map(([term]) => term)].join(' '));
    return { ...item, concepts, setsBook, reader, search, articles: bySource.get(item.id) || [] };
  });
}

function matches(item, terms, subject, type, notesOnly) {
  return (!subject || item.topic === subject) && (!type || item.kind === type)
    && (!notesOnly || item.setsBook || item.articles.length > 0)
    && terms.every(term => item.search.includes(term));
}

function showDetail(item, panel) {
  const locations = element('div', 'lib-locations');
  if (item.setsBook) {
    locations.append(element('h4', '', item.reader[0]+' '+item.reader[3]),
      element('p', '', item.reader[4]+'打开精读本即可学习。若需原页对照，可在本机选择自己的 PDF。'));
  } else if (item.concepts.length) {
    locations.append(element('h4', '', '关键词定位 · 程序匹配'));
    const terms = element('dl', 'lib-terms');
    for (const [term, page] of item.concepts) {
      const pair = element('div');
      pair.append(element('dt', '', term), element('dd', '', '第 ' + page + ' 页'));
      terms.append(pair);
    }
    locations.append(terms, element('p', '', '从 PDF 第 1 页开始计数，可能与印刷页码不同。请对照原文核实词义。'));
  } else {
    locations.append(element('h4', '', '资料说明'), element('p', '', item.kind === '图页'
      ? '单独收录的图页，图页编号与原书页码可能不同。'
      : '暂未提取到可定位的关键词，书名与版本请以原资料为准。'));
  }
  const related = element('div', 'lib-related');
  if (item.setsBook) {
    related.append(element('h4', '', '独立精读本'), link(item.reader[0]+'精读', item.reader[1]));
  }
  if (item.articles.length) {
    related.append(element('h4', '', '研读笔记'));
    for (const article of item.articles) {
      related.append(link(article.title, './journal.html#' + article.slug));
    }
  }
  if (/^\d{2}$/.test(item.route)) {
    related.append(element('h4', '', '相关课程'),
      link((courseNames[item.route] || item.topic), './#/' + item.route));
  }
  panel.append(locations, related);
}

function renderRow(item, terms) {
  const row = element('article', 'lib-row');
  const meta = element('div', 'lib-meta');
  meta.append(element('span', 'lib-id', item.id), element('span', '', item.topic));
  const body = element('div', 'lib-body');
  body.append(element('h3', '', item.title));
  const info = element('p', 'lib-info');
  const count = (item.pages ? ' · ' + item.pages + ' 页' : '') + (item.visual && item.pages ? ' · 含扫描页' : '');
  info.append(element('span', '', item.kind + count));
  if (item.concepts.length) {
    const words = element('span', 'lib-words');
    for (const [term] of item.concepts) {
      const found = terms.some(word => normalize(term).includes(word));
      words.append(element(found ? 'mark' : 'span', '', term));
    }
    info.append(words);
  }
  body.append(info);
  const controls = element('div', 'lib-controls');
  if (item.setsBook) {
    body.append(element('p', 'lib-book-deck', item.reader[2]+' · 支持高亮与图文笔记'));
    controls.append(link('打开'+item.reader[0]+'精读本', item.reader[1], 'lib-read lib-book-link'));
  } else if (item.articles.length) {
    const article = item.articles[0];
    const read = link('有解读', './journal.html#' + article.slug, 'lib-read');
    read.setAttribute('aria-label', '有解读，阅读《' + article.title + '》');
    controls.append(read);
  }
  const panel = element('div', 'lib-detail');
  panel.id = 'detail-' + item.id;
  panel.hidden = true;
  const toggle = button('展开详情', 'lib-toggle', () => {
    if (!panel.childElementCount) showDetail(item, panel);
    panel.hidden = !panel.hidden;
    toggle.textContent = panel.hidden ? '展开详情' : '收起详情';
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-describedby', 'title-' + item.id);
  body.firstElementChild.id = 'title-' + item.id;
  controls.append(toggle);
  row.append(meta, body, controls, panel);
  return row;
}

function setOptions(select, values, initial) {
  for (const label of [...new Set(values)].sort((a, b) => a.localeCompare(b, 'zh-CN'))) {
    select.append(new Option(label, label));
  }
  if (initial && values.includes(initial)) select.value = initial;
  select.disabled = false;
}

// Keep filters in the URL so an article's Back link restores its library view.
function syncLocation(page) {
  const url = new URL(location.href);
  const filters = {
    q: query.value.trim(), topic: topic.value, kind: kind.value,
    notes: notes.checked ? '1' : '', page: page > 1 ? String(page) : '',
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function focusResults() {
  status.focus({ preventScroll: true });
  status.scrollIntoView({ block: 'start' });
}

function renderPagination(page, total, navigate) {
  pages.replaceChildren();
  shortcuts.replaceChildren();
  if (total < 2) return;
  for (const container of [shortcuts, pages]) {
    const previous = button('上一页', '', () => navigate(page - 1));
    const next = button('下一页', '', () => navigate(page + 1));
    previous.disabled = page === 1;
    next.disabled = page === total;
    container.append(previous);
    if (container === pages) {
      const picker = element('select', 'lib-picker');
      picker.setAttribute('aria-label', '选择结果页码');
      for (let i = 1; i <= total; i++) picker.append(new Option(i + ' / ' + total, i));
      picker.value = String(page);
      picker.addEventListener('change', () => navigate(Number(picker.value)));
      container.append(picker);
    }
    container.append(next);
  }
}

function openLibrary(items, articles) {
  const records = indexItems(items, articles || []);
  byId('total').textContent = records.length.toLocaleString('zh-CN');
  byId('subjects').textContent = new Set(records.map(item => item.topic)).size;
  if (articles) {
    byId('noted').textContent = records.filter(item => item.setsBook || item.articles.length).length;
    notes.disabled = false;
    notes.checked = params.get('notes') === '1';
  } else {
    const warning = byId('warning');
    warning.hidden = false;
    warning.append('笔记暂时无法载入，仍可打开独立精读本。', link('重新加载', location.href));
  }
  setOptions(topic, records.map(item => item.topic), params.get('topic'));
  setOptions(kind, records.map(item => item.kind), params.get('kind'));

  function reset() {
    query.value = topic.value = kind.value = '';
    notes.checked = false;
    render();
    query.focus();
  }

  function render(requestedPage = 1) {
    const terms = normalize(query.value).split(' ').filter(Boolean);
    const filtered = records.filter(item => matches(item, terms, topic.value, kind.value, notes.checked));
    const total = Math.ceil(filtered.length / pageSize);
    const page = Math.max(1, Math.min(total, Math.floor(requestedPage) || 1));
    const start = (page - 1) * pageSize;
    const count = filtered.length;
    status.textContent = '找到 ' + count + ' 条' + (total > 1 ? ' · 第 ' + page + ' / ' + total + ' 页' : '');
    const pageRecords = filtered.slice(start, start + pageSize);
    document.querySelector('.lib-feature').hidden = pageRecords.some(item => item.setsBook) || terms.length > 0 || !!topic.value || !!kind.value;
    const visible = pageRecords.map(item => renderRow(item, terms));
    results.replaceChildren(...visible);
    if (!count) {
      const empty = element('div', 'lib-empty');
      empty.append(element('h3', '', '没有匹配的资料'),
        element('p', '', '试试更短的标题，或减少筛选条件。多个词用空格分隔，需同时匹配。'),
        button('查看全部资料', 'lib-action', reset));
      results.append(empty);
    }
    renderPagination(page, total, target => {
      render(target);
      focusResults();
    });
    syncLocation(page);
  }

  query.addEventListener('input', event => { if (!event.isComposing) render(); });
  query.addEventListener('compositionend', () => render());
  for (const filter of [topic, kind, notes]) filter.addEventListener('change', () => render());
  byId('reset').addEventListener('click', reset);
  form.addEventListener('submit', event => {
    event.preventDefault();
    render();
    focusResults();
  });
  render(Number(params.get('page')));
}

async function loadData(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Unavailable');
  return response.json();
}

query.value = (params.get('q') || '').slice(0, 160);
Promise.all([
  loadData('./library.json'),
  loadData('./journal.json').then(data => Array.isArray(data.articles) ? data.articles : null).catch(() => null),
]).then(([items, articles]) => openLibrary(items, articles)).catch(() => {
  status.textContent = '索引暂时无法载入';
  results.replaceChildren(link('重新加载书库', location.href, 'lib-action'));
});

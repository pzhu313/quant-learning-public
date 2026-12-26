// Reflow the complete V1 lessons and tools without inheriting their image coordinates.
// The source regions remain the single source of truth for content and interaction hooks.
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const compactText = value => String(value ?? '').replace(/[\s\u200b]+/g, '').replace(/[↗›/·｜|]/g, '');
const SVG_NS = 'http://www.w3.org/2000/svg';
const CONTENT_SELECTOR = 'h2,h3,h4,table,svg,pre,ul,ol,dl,form,input,textarea,select,button,[contenteditable],[data-widget],[data-tab-group]';

// A few V1 dark regions are primary content, rather than supporting notes.
const MAIN_REGIONS = {
  '03': [1, 2, 3, 5, 6, 7],
  '08': [1, 2],
  '13': [1, 2],
  '15': [1, 2],
  '26': [0, 1],
  '28': [0, 1],
  '34': [0, 1],
  '35': [0, 1, 3],
  '36': [1, 2, 3, 4, 5, 6, 7],
  '44': [0, 1, 2, 3]
};

const TYPE_BY_PAGE = {
  '02': 'portal', '03': 'map', '04': 'path', '05': 'flow',
  '35': 'research', '36': 'insights', '37': 'longform',
  '38': 'reading', '39': 'proof', '40': 'workbench',
  '41': 'discussion', '42': 'dashboard', '44': 'search'
};

function pageType(id) {
  return TYPE_BY_PAGE[id] || (Number(id) >= 17 && Number(id) <= 25 ? 'lab' : Number(id) >= 26 && Number(id) <= 34 ? 'finance' : 'lesson');
}

function sameTitle(text, page) {
  const value = compactText(text).replace(/\d+$/, '');
  return value === compactText(page.name) || value === compactText(page.name).replace(/与/g, '和');
}

function removeRepeatedHeading(body, page) {
  let hadPageHeading = false;
  for (const heading of [...body.querySelectorAll('h1')]) {
    if (sameTitle(heading.textContent, page)) {
      heading.remove();
      hadPageHeading = true;
    } else {
      // An article or lesson title is content, even when the original used h1.
      const replacement = body.ownerDocument.createElement('h2');
      for (const attribute of heading.attributes) replacement.setAttribute(attribute.name, attribute.value);
      replacement.classList.add('v3-lesson-title');
      replacement.innerHTML = heading.innerHTML;
      heading.replaceWith(replacement);
    }
  }

  for (const crumb of [...body.querySelectorAll('.eyebrow, .breadcrumb, .breadcrumbs')]) {
    const text = crumb.textContent.trim();
    const isBreadcrumb = /[›／/]/.test(text) && /学习中心|金融与市场|研究实践|讨论交流|数据库与SQL/.test(text);
    const isHeroLabel = hadPageHeading && /^[A-Z\s&]+$/.test(text);
    const isRepeatedTitle = sameTitle(text, page);
    if (isBreadcrumb || isHeroLabel || isRepeatedTitle) crumb.remove();
  }

  // The global V3 hero already presents this exact description. Other prose stays.
  if (hadPageHeading && page.description) {
    for (const paragraph of [...body.querySelectorAll('p')]) {
      if (!paragraph.querySelector('a,button,input') && compactText(paragraph.textContent) === compactText(page.description)) paragraph.remove();
    }
  }
  return hadPageHeading;
}

function convertRouteSteps(body, id) {
  if (id !== '04') return;
  for (const container of body.querySelectorAll('div')) {
    const children = [...container.children];
    const steps = children.filter(child => child.style?.position === 'absolute' && child.querySelector('h2,h3,h4,.number'));
    if (steps.length < 3) continue;
    // The original staircase line belongs to its rigid layout, not its lesson.
    for (const child of children) if (child.localName === 'svg' && !child.querySelector('text')) child.remove();
    container.classList.add('v3-route-steps', 'v3-columns');
    for (const step of steps) step.classList.add('v3-route-step');
  }
}

function groupParallelBlocks(body, region) {
  const parents = [body, ...body.querySelectorAll('div')];
  for (const parent of parents) {
    if (parent.closest('[data-knowledge-map],svg')) continue;
    const children = [...parent.children];
    for (let index = 0; index < children.length - 1; index++) {
      const left = children[index];
      const right = children[index + 1];
      if (!left.classList.contains('placed') || !right.classList.contains('placed')) continue;
      const a = { x: parseFloat(left.style.left), y: parseFloat(left.style.top), w: parseFloat(left.style.width) };
      const b = { x: parseFloat(right.style.left), y: parseFloat(right.style.top), w: parseFloat(right.style.width) };
      const sideBySide = Math.abs(a.y - b.y) <= 24 && Math.abs(a.x - b.x) >= Math.min(a.w, b.w) * 0.7;
      if (!sideBySide || Math.max(a.w, b.w) > region.w * 0.8) continue;
      const row = body.ownerDocument.createElement('div');
      row.className = 'v3-columns v3-parallel-sections';
      left.before(row);
      row.append(left, right);
      index++;
    }
  }
}

function normalizeElement(element) {
  // All map positions and transforms are part of a deliberate 255px diagram.
  // They are independent of the old page coordinates and must remain intact.
  if (element.matches('[data-knowledge-map]')) element.classList.add('v3-knowledge-map');
  if (element.closest('[data-knowledge-map], [data-map-canvas]')) return;

  if (element.namespaceURI === SVG_NS) {
    if (element.localName === 'svg' && element.parentElement?.namespaceURI !== SVG_NS) element.classList.add('v3-diagram');
    return;
  }

  const style = element.style;
  if (!style) return;
  const wasPositioned = style.position === 'absolute' || element.classList.contains('placed');
  const wasGrid = style.display === 'grid';
  const wasCallout = /^(DIV|SECTION|ASIDE|BLOCKQUOTE)$/.test(element.tagName) &&
    (style.borderLeft || style.border || style.background || style.backgroundColor) &&
    !element.matches('.widget,.tabs,[data-tab-group]');

  if (wasPositioned) element.classList.add('v3-flow-block');
  if (wasGrid && !element.matches('.checklist,.meta-grid')) element.classList.add('v3-columns');
  if (element.classList.contains('columns')) element.classList.add('v3-columns');
  if (wasCallout) element.classList.add('v3-inline-callout');

  const preserveMinHeight = element.matches('textarea,[contenteditable="true"],.code-block,pre');
  const preservedMinHeight = preserveMinHeight ? style.minHeight : '';
  const preserveHiddenDisplay = style.display === 'none';
  const customProperties = [...style].filter(name => name.startsWith('--')).map(name => [name, style.getPropertyValue(name)]);

  // The new stylesheet owns spacing, typography, and columns. Reset inline image
  // measurements as well as artificial clipping, while retaining semantic hooks.
  for (const property of [...style]) {
    if (property.startsWith('--')) continue;
    if (/^(position|inset(?:-.+)?|top|right|bottom|left|width|min-width|max-width|height|min-height|max-height|transform(?:-.+)?|translate|overflow(?:-.+)?|z-index|float|clear|box-sizing|margin(?:-.+)?|padding(?:-.+)?|font(?:-.+)?|line-height|letter-spacing|color|background(?:-.+)?|border(?:-.+)?|box-shadow|text-shadow|grid(?:-.+)?|gap|row-gap|column-gap|flex(?:-.+)?|align(?:-.+)?|justify(?:-.+)?|white-space)$/.test(property)) style.removeProperty(property);
  }
  if (wasGrid || style.display === 'flex' || style.display === 'flow-root' || style.display === 'inline-block') style.removeProperty('display');
  if (preservedMinHeight) style.minHeight = preservedMinHeight;
  if (preserveHiddenDisplay) style.display = 'none';
  for (const [name, value] of customProperties) style.setProperty(name, value);
  if (!style.cssText.trim()) element.removeAttribute('style');

  if (element.matches('img,video,canvas')) {
    element.removeAttribute('width');
    element.removeAttribute('height');
    element.classList.add('v3-media');
  }
  if (element.matches('textarea,input:not([type="checkbox"]):not([type="radio"]),select,[contenteditable="true"]')) element.classList.add('v3-field');
  if (element.matches('[data-widget]')) element.classList.add('v3-live-widget');
  if (element.matches('[data-tab-group][data-tab-panel]')) element.classList.add('v3-tab-panel');
}

function removeEmptyWrappers(body) {
  for (const element of [...body.querySelectorAll('div,p,section')].reverse()) {
    // Empty live regions are populated after rendering; they must survive.
    const hasHook = [...element.attributes].some(attribute => attribute.name === 'id' || attribute.name.startsWith('data-') || attribute.name.startsWith('aria-') || attribute.name === 'contenteditable');
    if (hasHook || element.querySelector('input,button,textarea,select,svg,canvas,img,[data-widget],[id],[data-tab-group],br')) continue;
    if (!element.textContent.trim() && !element.children.length) element.remove();
  }
}

function wrapTables(body) {
  for (const table of body.querySelectorAll('table')) {
    const wrapper = body.ownerDocument.createElement('div');
    wrapper.className = 'v3-table-scroll';
    wrapper.setAttribute('tabindex', '0');
    wrapper.setAttribute('role', 'region');
    const caption = table.querySelector('caption')?.textContent.trim();
    wrapper.setAttribute('aria-label', caption || '学习数据表，可横向滚动');
    table.before(wrapper);
    wrapper.append(table);
  }
}

function prepareRegion(page, region, index) {
  const doc = new DOMParser().parseFromString(`<body>${region.html || ''}</body>`, 'text/html');
  const body = doc.body;
  // V1 region-scoped styles describe a fixed drawing canvas. They are replaced
  // centrally by v3.css instead of leaking into the responsive document.
  for (const style of body.querySelectorAll('style')) style.remove();
  const hadPageHeading = removeRepeatedHeading(body, page);
  convertRouteSteps(body, page.id);
  groupParallelBlocks(body, region);
  for (const element of body.querySelectorAll('*')) normalizeElement(element);
  removeEmptyWrappers(body);
  wrapTables(body);

  if (!body.textContent.trim() && !body.querySelector(CONTENT_SELECTOR + ',[id],[data-study-summary],[data-search-results]')) return null;

  const headingOnly = hadPageHeading && !body.querySelector('h2,h3,h4,table,svg,pre,ul,ol,dl,[data-widget],[data-tab-group],form,input,textarea,[contenteditable]');
  const onlyNavigation = !body.querySelector(CONTENT_SELECTOR) && [...body.children].every(child => !child.textContent.trim() || child.matches('a,.actions,.topic-links,nav') || child.querySelector('a'));
  const contentClass = headingOnly ? ' v3-introduction' : onlyNavigation ? ' v3-compact-panel' : '';
  const originalClasses = String(region.className || '').split(/\s+/).filter(name => name && !['compact', 'precision-region'].includes(name));
  const classes = ['v3-body-panel', `v3-region-${index}`, ...originalClasses].join(' ');
  const id = `v3-${page.id}-section-${index}`;
  const html = `<section id="${id}" class="${escapeHTML(classes)}${contentClass}" data-region-index="${index}" data-source-tone="${escapeHTML(region.tone || 'paper')}">${body.innerHTML}</section>`;

  // Introductory copy and primary tab controls always precede the lesson, even
  // where they were drawn over a dark hero in the original design.
  const primary = headingOnly || region.tone !== 'dark' || MAIN_REGIONS[page.id]?.includes(index);
  return { html, primary, index };
}

function subjectNavigation(page, allPages) {
  const ids = page.id === '02' ? ['05', '12', '17', '22', '26'] : page.id === '05' ? ['06', '07', '08', '09', '10', '11'] : [];
  if (!ids.length) return '';
  const names = page.id === '02' ? ['数学', '概率与统计', '编程与数据', '机器学习与 AI', '金融与市场'] : null;
  const pageMap = new Map((allPages || []).map(item => [String(item.id), item]));
  const items = ids.map((id, index) => `<a class="v3-subject-link" href="#/${id}"><span>${escapeHTML(names?.[index] || pageMap.get(id)?.name || id)}</span><span aria-hidden="true">↗</span></a>`).join('');
  return `<nav class="v3-subject-nav" aria-label="${page.id === '05' ? '数学专题' : '学科'}入口">${items}</nav>`;
}

/** Render all original lesson, exercise and application content as normal HTML. */
export function renderV3Content(page, allPages = []) {
  if (!page || String(page.id) === '01') return '';
  const normalizedPage = { ...page, id: String(page.id).padStart(2, '0') };
  const sections = (page.regions || []).map((region, index) => prepareRegion(normalizedPage, region, index)).filter(Boolean);
  const primary = sections.filter(section => section.primary);
  const secondary = sections.filter(section => !section.primary);
  const main = primary.map(section => section.html).join('');
  const side = secondary.length ? `<aside class="v3-side-copy" aria-label="补充说明与学习资源">${secondary.map(section => section.html).join('')}</aside>` : '';
  const type = pageType(normalizedPage.id);
  return `<div class="v3-page-content v3-page-${type}" data-content-page="${normalizedPage.id}">${subjectNavigation(normalizedPage, allPages)}<div class="v3-content-grid${side ? ' v3-has-sidebar' : ' v3-no-sidebar'}"><div class="v3-main-copy">${main}</div>${side}</div></div>`;
}

export default renderV3Content;

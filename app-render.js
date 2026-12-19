import { buildResultHeadline, buildFamilySummary, formatRegionLabel, telHref } from './finder-core.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function buildBenefitCard(match, underSenior, { ttsSupported, onSpeak }) {
  const { program, needsCheck, checkLabel, alreadyReceiving, period } = match;
  const card = el('article', 'benefit-card');
  const tags = el('div', 'tags');
  tags.append(el('span', 'tag', program.category));
  if (alreadyReceiving) tags.append(el('span', 'tag tag-receiving', '이미 받고 계신 제도'));
  if (needsCheck) tags.append(el('span', 'tag tag-check', checkLabel || '확인 필요'));
  if (period?.status === 'expiring') {
    const left = typeof period.daysLeft === 'number' && period.daysLeft >= 0 ? ` (${period.daysLeft}일 남음)` : '';
    tags.append(el('span', 'tag tag-expiring', `신청 기간 임박${left}`));
  }
  if (program.targets.region.scope === 'local') {
    tags.append(el('span', 'tag tag-local', formatRegionLabel(program.targets.region.province, program.targets.region.district || '')));
  }
  if (underSenior && program.targets.minAge < 65) tags.append(el('span', 'tag', '65세 미만도 해당 가능'));
  card.append(tags);
  card.append(el('h3', '', program.name));
  card.append(el('p', 'card-summary', program.summary));
  card.append(el('p', 'amount-label', '지원 내용'));
  card.append(el('p', 'amount', program.content.amountText));
  if (program.content.detail) {
    // 상세 설명은 textContent로만 넣어 XSS를 막는다.
    card.append(el('p', 'card-detail', program.content.detail));
  }
  card.append(el('p', 'condition', `대상: ${program.conditionText}`));

  const actions = el('div', 'card-actions');
  const tel = el('a', 'btn tel-btn', `📞 ${program.phone} 전화하기`);
  tel.href = telHref(program.phone);
  actions.append(tel);
  if (ttsSupported) {
    const listen = el('button', 'btn', '🔊 이 지원금 듣기');
    listen.type = 'button';
    listen.addEventListener('click', () => {
      onSpeak(`${program.name}. 지원 내용은 ${program.content.amountText}. ${program.content.detail || ''} ${program.conditionText}. 신청 방법. ${program.howToApply} 전화 문의는 ${program.phone}번이에요.`);
    });
    actions.append(listen);
  }
  card.append(actions);

  const details = el('details', 'details');
  details.append(el('summary', '', '신청 방법·준비물 펼쳐 보기'));
  const dl = el('dl');
  const add = (term, value) => {
    dl.append(el('dt', '', term));
    const dd = el('dd');
    if (value instanceof Node) dd.append(value); else dd.textContent = value;
    dl.append(dd);
  };
  add('신청 방법', program.howToApply);
  add('신청처', program.applyTo);
  add('전화 문의', program.phone);
  const docs = el('ul');
  for (const doc of program.documents) docs.append(el('li', '', doc));
  add('준비물', docs);
  add('신청 기간', program.period);
  add('주의할 점', program.notes);
  if (program.targets.incomeNote) add('소득 기준 안내', program.targets.incomeNote);
  if (needsCheck) add('확인 필요', `${checkLabel || '확인 필요'} — 신청 전에 129나 주민센터에 조건이 맞는지 확인해 주세요.`);
  const link = el('a', '', `${program.sourceLabel} (공식 출처, 새 창)`);
  link.href = program.sourceUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  add('공식 출처', link);
  add('확인일', program.checkedAt);
  details.append(dl);
  card.append(details);
  return card;
}

export function renderResults(result, dom, { ttsSupported, onSpeak }) {
  dom.headline.textContent = buildResultHeadline(result);
  dom.under.hidden = !result.underSenior;
  dom.under.textContent = result.underSenior
    ? `만 65세 미만이에요(만 ${result.age}세). 어르신 지원금 대상이 아닐 수 있어요. 어르신 지원금은 보통 만 60~65세부터 신청할 수 있고, 아래에는 지금 나이에도 확인해 볼 수 있는 다른 제도를 모았어요.`
    : '';
  dom.unknown.hidden = !result.incomeUnknown;
  if (dom.expired) {
    const expired = result.expired || [];
    dom.expired.hidden = expired.length === 0;
    dom.expired.textContent = expired.length
      ? `신청 기간이 지난 제도 ${expired.length}건은 결과에서 뺐어요: ${expired.map((item) => item.program.name).join(', ')}`
      : '';
  }

  dom.list.replaceChildren();
  if (result.matches.length === 0) {
    dom.list.append(el('p', 'empty', '지금 고르신 조건에 맞는 지원금을 찾지 못했어요. 그래도 가까운 주민센터나 129로 상담해 보세요.'));
  } else {
    const receiving = result.matches.filter((match) => match.alreadyReceiving);
    const others = result.matches.filter((match) => !match.alreadyReceiving);
    const appendCards = (list) => {
      for (const match of list) {
        dom.list.append(buildBenefitCard(match, result.underSenior, { ttsSupported, onSpeak }));
      }
    };
    if (receiving.length > 0) {
      dom.list.append(el('h3', 'group-heading', '이미 받고 계신 제도'));
      appendCards(receiving);
    }
    if (others.length > 0) {
      if (receiving.length > 0) dom.list.append(el('h3', 'group-heading', '함께 확인해 볼 수 있는 제도'));
      appendCards(others);
    }
  }
  dom.preview.value = buildFamilySummary(result);
  dom.status.textContent = '';
  dom.shareNative.hidden = !(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
}

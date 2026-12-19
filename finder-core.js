// DOM 없는 순수 로직: 만 나이 계산, 질문 답 검증, 지원금 매칭, 기간 판정, 요약 문구, 공유 URL.
export const APP_ID = 'senior-benefit-finder';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toDate(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value ?? Date.now());
}

export function getReferenceDate(now = new Date()) {
  const d = toDate(now);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getReferenceYear(now = new Date()) {
  return toDate(now).getFullYear();
}

// 기준일은 오늘 날짜에서 동적으로 계산한다. (테스트는 함수 인자로 날짜를 주입한다.)
export const REFERENCE_DATE = getReferenceDate();
export const CHECKED_AT = REFERENCE_DATE;
export const REFERENCE_YEAR = getReferenceYear();
export const APP_URL = 'https://jjoljjol.github.io/senior-benefit-finder/';
export const DATA_FILES = Object.freeze([
  'data/benefits-1.json',
  'data/benefits-2.json',
  'data/benefits-3.json',
  'data/benefits-local.json',
]);
export const REGIONS_FILE = 'data/regions.json';

export const MIN_BIRTH_YEAR = 1900;
export const MAX_BIRTH_YEAR = getReferenceYear();
export const UI_BIRTH_YEAR_MIN = getReferenceYear() - 110;
export const UI_BIRTH_YEAR_MAX = getReferenceYear();
export const SENIOR_AGE = 65;

export function getBirthYearRange(now = new Date()) {
  const year = getReferenceYear(now);
  return { min: year - 110, max: year };
}

export const INCOME_OPTIONS = Object.freeze([
  { value: 'basic', label: '기초생활수급자' },
  { value: 'nearPoor', label: '차상위계층' },
  { value: 'pension', label: '기초연금 수급' },
  { value: 'none', label: '아무것도 받지 않아요' },
  { value: 'unknown', label: '잘 모르겠어요' },
]);

export const HOUSEHOLD_OPTIONS = Object.freeze([
  { value: 'alone', label: '혼자 살아요' },
  { value: 'couple', label: '배우자와 둘이 살아요' },
  { value: 'family', label: '자녀·가족과 함께 살아요' },
  { value: 'other', label: '기타(조손가구 등)' },
]);

export const HOUSING_OPTIONS = Object.freeze([
  { value: 'own', label: '내 집(자가)' },
  { value: 'rent', label: '전세·월세' },
]);

export const FONT_SIZES = Object.freeze(['normal', 'large', 'xlarge']);

export const HELPLINES = Object.freeze([
  { label: '보건복지상담센터', display: '129', tel: '129' },
  { label: '복지로 상담(발신자부담)', display: '1566-0313', tel: '15660313' },
  { label: '국민연금공단(기초연금)', display: '1355', tel: '1355' },
]);

export const QUESTION_SPEECH = Object.freeze([
  '질문 1. 어르신은 몇 년생이세요? 태어난 해와 태어난 달을 고르고 다음 단추를 눌러 주세요. 태어난 달을 모르면 비워 두세요.',
  '질문 2. 어디에 사세요? 사는 시도와 시군구를 차례로 골라 주세요.',
  '질문 3. 지금 받고 있거나 해당되는 것이 있으세요? 기초생활수급자, 차상위계층, 기초연금 수급, 아무것도 받지 않아요, 잘 모르겠어요 중에서 해당되는 것을 모두 골라 주세요. 잘 모르겠으면 잘 모르겠어요만 고르세요.',
  '질문 4. 함께 사는 사람과 집은 어떤가요? 혼자 살아요, 배우자와 둘이 살아요, 자녀 가족과 함께 살아요, 기타 중에서 고르고, 집은 내 집인지 전세나 월세인지 골라 주세요.',
]);

export function buildQuestionSpeech(stepIndex) {
  return QUESTION_SPEECH[stepIndex] ?? '';
}

const INCOME_VALUES = INCOME_OPTIONS.map((o) => o.value);
const HOUSEHOLD_VALUES = HOUSEHOLD_OPTIONS.map((o) => o.value);
const HOUSING_VALUES = HOUSING_OPTIONS.map((o) => o.value);

export function parseBirthYear(value, referenceDate = new Date()) {
  if (value === '' || value === null || value === undefined) return null;
  const year = Number(value);
  if (!Number.isInteger(year)) return null;
  const maxYear = getReferenceYear(referenceDate);
  if (year < MIN_BIRTH_YEAR || year > maxYear) return null;
  return year;
}

export function parseBirthMonth(value) {
  if (value === '' || value === null || value === undefined) return null;
  const month = Number(value);
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return month;
}

// 출생 월이 있으면 생일 전/후를 반영한다(같은 달이면 생일이 지난 것으로 계산).
// 출생 월이 없으면 보수적으로 만 나이 = 기준연도 - 출생연도 - 1 로 계산한다.
export function calculateAge(birthYear, options = {}) {
  const opts = typeof options === 'number' ? { referenceYear: options } : (options || {});
  const refDate = toDate(opts.referenceDate ?? new Date());
  const refYear = opts.referenceYear ?? refDate.getFullYear();
  const year = parseBirthYear(birthYear, refDate);
  if (year === null) throw new RangeError('올바른 출생연도가 아니에요.');
  if (opts.birthMonth !== undefined && opts.birthMonth !== null && opts.birthMonth !== '') {
    const month = parseBirthMonth(opts.birthMonth);
    if (month === null) throw new RangeError('올바른 출생 월이 아니에요.');
    const refMonth = opts.referenceMonth ?? (refDate.getMonth() + 1);
    return Math.max(0, refYear - year - (refMonth < month ? 1 : 0));
  }
  return Math.max(0, refYear - year - 1);
}

export function normalizeIncomeStatuses(raw) {
  let list;
  if (Array.isArray(raw)) list = raw.map((v) => String(v));
  else if (typeof raw === 'string' && raw.trim()) list = [raw.trim()];
  else list = [];
  const unique = [...new Set(list)];
  if (unique.length === 0) throw new RangeError('수급·기초연금 항목을 하나 이상 골라 주세요.');
  for (const value of unique) {
    if (!INCOME_VALUES.includes(value)) throw new RangeError('수급·기초연금 항목을 골라 주세요.');
  }
  if (unique.includes('unknown') && unique.length > 1) {
    throw new RangeError('‘잘 모르겠어요’는 다른 답과 함께 고를 수 없어요.');
  }
  if (unique.includes('none') && unique.length > 1) {
    throw new RangeError('‘아무것도 받지 않아요’는 다른 답과 함께 고를 수 없어요.');
  }
  return unique;
}

export function normalizeAnswers(raw, options = {}) {
  if (!raw || typeof raw !== 'object') throw new RangeError('답이 비어 있어요.');
  const refDate = toDate(options.referenceDate ?? new Date());
  const birthYear = parseBirthYear(raw.birthYear, refDate);
  if (birthYear === null) throw new RangeError('출생연도를 골라 주세요.');
  let birthMonth = null;
  if (raw.birthMonth !== undefined && raw.birthMonth !== null && raw.birthMonth !== '') {
    birthMonth = parseBirthMonth(raw.birthMonth);
    if (birthMonth === null) throw new RangeError('출생 월을 다시 골라 주세요.');
  }
  const province = String(raw.province ?? '').trim();
  const district = String(raw.district ?? '').trim();
  if (!province || !district) throw new RangeError('사는 지역을 골라 주세요.');
  const rawIncome = raw.incomeStatuses !== undefined ? raw.incomeStatuses : raw.incomeStatus;
  const incomeStatuses = normalizeIncomeStatuses(rawIncome);
  if (!HOUSEHOLD_VALUES.includes(raw.household)) throw new RangeError('함께 사는 사람을 골라 주세요.');
  if (!HOUSING_VALUES.includes(raw.housing)) throw new RangeError('집 종류를 골라 주세요.');
  return { birthYear, birthMonth, province, district, incomeStatuses, household: raw.household, housing: raw.housing };
}

export function optionLabel(options, value) {
  return options.find((o) => o.value === value)?.label ?? '';
}

export function listProvinces(regions) {
  return Array.isArray(regions?.provinces) ? regions.provinces.map((p) => p.name) : [];
}

export function listDistricts(regions, province) {
  const found = regions?.provinces?.find((p) => p.name === province);
  return found && Array.isArray(found.districts) ? [...found.districts] : [];
}

export function isValidRegion(regions, province, district) {
  if (!province || !district) return false;
  return listDistricts(regions, province).includes(district);
}

export function formatRegionLabel(province, district) {
  if (!district || province === district) return province;
  return `${province} ${district}`;
}

export function telHref(phone) {
  const digits = String(phone ?? '').replace(/[^0-9]/g, '');
  return digits ? `tel:${digits}` : '';
}

// ---------- 신청 기간 판정 ----------
const FULL_DATE_RE = /(\d{4})\s*(?:년|[.\-/])\s*(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})\s*일?/g;
const YEAR_MONTH_RE = /(\d{4})\s*(?:년|[.\-/])\s*(\d{1,2})\s*월?/g;

function validDateParts(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function extractDates(text) {
  const found = [];
  for (const match of text.matchAll(FULL_DATE_RE)) {
    const iso = validDateParts(Number(match[1]), Number(match[2]), Number(match[3]));
    if (iso) found.push({ iso, index: match.index, end: match.index + match[0].length });
  }
  for (const match of text.matchAll(YEAR_MONTH_RE)) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (found.some((f) => start < f.end && end > f.index)) continue;
    const iso = validDateParts(Number(match[1]), Number(match[2]), 1);
    if (iso) found.push({ iso, index: start, end });
  }
  found.sort((a, b) => a.index - b.index);
  return found.map((f) => f.iso);
}

function daysBetween(fromIso, toIso) {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / 86400000);
}

export function evaluatePeriod(period, referenceDate = new Date()) {
  const raw = String(period ?? '');
  const info = { raw, startDate: null, endDate: null, status: 'unknown', daysLeft: null };
  const dates = extractDates(raw);
  if (dates.length >= 2) {
    info.startDate = dates[0];
    info.endDate = dates[dates.length - 1];
    const refIso = getReferenceDate(referenceDate);
    if (info.endDate < refIso) {
      info.status = 'expired';
    } else {
      info.daysLeft = daysBetween(refIso, info.endDate);
      info.status = info.daysLeft <= 30 ? 'expiring' : 'active';
    }
  }
  return info;
}

// ---------- 매칭 ----------
function matchesAge(targets, age) {
  if (typeof targets.minAge === 'number' && age < targets.minAge) return false;
  if (typeof targets.maxAge === 'number' && age > targets.maxAge) return false;
  return true;
}

function matchesRegion(targets, answers) {
  const scope = targets.region;
  if (!scope || scope.scope === 'nationwide') return true;
  if (scope.scope !== 'local') return false;
  if (scope.province !== answers.province) return false;
  if (scope.district && scope.district !== answers.district) return false;
  return true;
}

function evaluateIncome(program, incomeStatuses) {
  const targets = program.targets;
  const allowed = targets.income || ['any'];
  const excluded = targets.excludedIncome || [];
  const checkFor = targets.incomeCheckFor || [];
  if (incomeStatuses.some((status) => excluded.includes(status))) return { ok: false, needsCheck: false };
  // 기초생활보장·기초연금처럼 소득 확인이 필요한 제도: 비수급/모름 답변도 확인 필요로 노출한다.
  if (incomeStatuses.some((status) => checkFor.includes(status))) {
    return { ok: true, needsCheck: true, checkLabel: '신청 가능 여부 확인 필요' };
  }
  if (allowed.includes('any')) return { ok: true, needsCheck: false };
  if (incomeStatuses.includes('unknown')) {
    return { ok: true, needsCheck: true, checkLabel: '소득·수급 조건 확인 필요' };
  }
  if (incomeStatuses.some((status) => allowed.includes(status))) return { ok: true, needsCheck: false };
  return { ok: false, needsCheck: false };
}

function evaluate(program, answers, age, referenceDate) {
  const targets = program.targets;
  if (!matchesAge(targets, age)) return { matched: false, needsCheck: false, expired: false };
  if (!matchesRegion(targets, answers)) return { matched: false, needsCheck: false, expired: false };
  if (Array.isArray(targets.households) && !targets.households.includes('any') && !targets.households.includes(answers.household)) {
    return { matched: false, needsCheck: false, expired: false };
  }
  if (Array.isArray(targets.housing) && !targets.housing.includes('any') && !targets.housing.includes(answers.housing)) {
    return { matched: false, needsCheck: false, expired: false };
  }
  const income = evaluateIncome(program, answers.incomeStatuses);
  if (!income.ok) return { matched: false, needsCheck: false, expired: false };
  const period = evaluatePeriod(program.period, referenceDate);
  if (period.status === 'expired') return { matched: false, needsCheck: false, expired: true, period };
  const alreadyReceiving = Boolean(targets.receivingStatus && answers.incomeStatuses.includes(targets.receivingStatus));
  // 수급 유형을 '잘 모르겠어요'로 고른 경우, 질문만으로 확인할 수 없는 추가 조건
  // (소득인정액·재산·질환·거주 기간 등)이 있는 제도는 확정 카드가 아니라 '확인 필요'로 보여 준다.
  const unknownExtraCheck = targets.conditionStatus === 'needs-check' && answers.incomeStatuses.includes('unknown');
  const needsCheck = alreadyReceiving ? false : (income.needsCheck || unknownExtraCheck);
  const checkLabel = needsCheck ? (income.checkLabel || (unknownExtraCheck ? '추가 조건 확인 필요' : '확인 필요')) : '';
  return {
    matched: true,
    needsCheck,
    checkLabel,
    alreadyReceiving,
    period,
  };
}

export function matchBenefit(program, rawAnswers, options = {}) {
  const refDate = toDate(options.referenceDate ?? new Date());
  const answers = normalizeAnswers(rawAnswers, { referenceDate: refDate });
  const age = calculateAge(answers.birthYear, { referenceDate: refDate, birthMonth: answers.birthMonth });
  return evaluate(program, answers, age, refDate);
}

export function matchBenefits(rawAnswers, benefits, options = {}) {
  const refDate = toDate(options.referenceDate ?? new Date());
  const answers = normalizeAnswers(rawAnswers, { referenceDate: refDate });
  const age = calculateAge(answers.birthYear, { referenceDate: refDate, birthMonth: answers.birthMonth });
  const matches = [];
  const expired = [];
  for (const program of Array.isArray(benefits) ? benefits : []) {
    const result = evaluate(program, answers, age, refDate);
    if (result.matched) {
      matches.push({
        program,
        needsCheck: result.needsCheck,
        checkLabel: result.checkLabel || '',
        alreadyReceiving: result.alreadyReceiving,
        period: result.period,
      });
    } else if (result.expired) {
      expired.push({ program, period: result.period });
    }
  }
  return {
    answers,
    age,
    referenceYear: getReferenceYear(refDate),
    referenceDate: getReferenceDate(refDate),
    regionLabel: formatRegionLabel(answers.province, answers.district),
    underSenior: age < SENIOR_AGE,
    incomeUnknown: answers.incomeStatuses.includes('unknown'),
    matches,
    expired,
  };
}

// 공유 링크에는 수급 여부(민감 정보)를 넣지 않는다.
export function buildShareQuery(rawAnswers, options = {}) {
  const answers = normalizeAnswers(rawAnswers, options);
  const params = new URLSearchParams();
  params.set('y', String(answers.birthYear));
  if (answers.birthMonth) params.set('m', String(answers.birthMonth));
  params.set('p', answers.province);
  params.set('d', answers.district);
  params.set('l', answers.household);
  params.set('h', answers.housing);
  return `?${params.toString()}`;
}

export function buildShareUrl(rawAnswers, baseUrl = APP_URL, options = {}) {
  return `${baseUrl}${buildShareQuery(rawAnswers, options)}`;
}

// 공유 링크로 열면 수급 여부는 알 수 없으므로 '잘 모르겠어요' 상태로 확인 필요 제도를 함께 보여 준다.
// 예전 링크에 남아 있는 i= 값도 읽지 않는다.
export function parseShareQuery(search, regions = null, options = {}) {
  const text = String(search ?? '').trim();
  if (!text) return null;
  let query = text;
  if (/^https?:\/\//i.test(text)) {
    try {
      query = new URL(text).search;
    } catch {
      return null;
    }
  }
  const params = new URLSearchParams(query);
  try {
    const answers = normalizeAnswers({
      birthYear: params.get('y'),
      birthMonth: params.get('m') ?? '',
      province: params.get('p') ?? '',
      district: params.get('d') ?? '',
      incomeStatuses: ['unknown'],
      household: params.get('l') ?? '',
      housing: params.get('h') ?? '',
    }, options);
    if (regions && !isValidRegion(regions, answers.province, answers.district)) return null;
    return answers;
  } catch {
    return null;
  }
}

export function buildResultHeadline(result) {
  if (result.underSenior) return `${result.regionLabel} · 만 ${result.age}세가 지금 나이에 확인해 볼 수 있는 제도 ${result.matches.length}건이에요`;
  const receiving = result.matches.filter((m) => m.alreadyReceiving).length;
  const base = `${result.regionLabel} · 만 ${result.age}세 어르신이 확인해 볼 수 있는 제도 ${result.matches.length}건이에요`;
  return receiving > 0 ? `${base}(이미 받고 계신 제도 ${receiving}건 포함)` : base;
}

function matchSuffix(match) {
  if (match.alreadyReceiving) return ' (이미 받고 계신 제도)';
  if (match.needsCheck) return ` (${match.checkLabel || '확인 필요'})`;
  if (match.period?.status === 'expiring') return ' (신청 기간 임박)';
  return '';
}

export function buildFamilySummary(result) {
  const lines = ['[어르신 지원금 쉽게 찾기]'];
  if (result.underSenior) {
    lines.push('만 65세 미만이라 어르신 지원금 대상이 아닐 수 있어요.');
    lines.push(`${result.regionLabel} 님(만 ${result.age}세)이 지금 나이에 확인해 볼 수 있는 제도 ${result.matches.length}건이에요.`);
  } else {
    lines.push(`${result.regionLabel} 어르신(만 ${result.age}세)께서 확인해 볼 수 있는 제도 ${result.matches.length}건이에요.`);
  }
  if (result.incomeUnknown) lines.push('수급 여부를 몰라서 확인이 필요한 제도도 함께 담았어요.');
  if (result.expired?.length) lines.push(`신청 기간이 지난 제도 ${result.expired.length}건은 결과에서 뺐어요.`);
  if (result.matches.some((m) => m.period?.status === 'expiring')) lines.push('신청 기간이 곧 끝나는 제도가 있어요. 카드의 ‘신청 기간 임박’ 표시를 확인해 주세요.');
  const top = result.matches.slice(0, 6);
  for (const match of top) {
    lines.push(`· ${match.program.name} — ${match.program.content.amountText}${matchSuffix(match)}`);
  }
  if (result.matches.length > top.length) lines.push(`· 그 밖에 ${result.matches.length - top.length}건 더 있어요.`);
  lines.push('');
  lines.push(`자세히 보기: ${buildShareUrl(result.answers)}`);
  lines.push('최종 자격은 주민센터·기관에서 확인해 주세요.');
  lines.push(`(기준일 ${result.referenceDate || CHECKED_AT} · 공식 출처 확인분)`);
  return lines.join('\n');
}

export function buildResultSpeech(result) {
  const parts = [`${buildResultHeadline(result)}.`];
  if (result.underSenior) parts.push('만 65세 미만이에요. 어르신 지원금 대상이 아닐 수 있어요. 지금 나이에 확인해 볼 수 있는 다른 제도를 보여 드려요.');
  if (result.incomeUnknown) parts.push('수급 여부를 모르겠다고 하셔서, 확인이 필요한 제도도 함께 보여 드려요.');
  if (result.expired?.length) parts.push(`신청 기간이 지난 제도 ${result.expired.length}건은 결과에서 뺐어요.`);
  if (result.matches.some((m) => m.period?.status === 'expiring')) parts.push('신청 기간이 곧 끝나는 제도가 있어요. 신청 기간 임박 표시를 확인해 주세요.');
  for (const match of result.matches.slice(0, 5)) {
    const { program } = match;
    parts.push(`${program.name}. ${program.content.amountText}. ${program.conditionText}.${matchSuffix(match)}.`);
  }
  if (result.matches.length > 5) parts.push(`그 밖에 ${result.matches.length - 5}건이 더 있어요.`);
  parts.push('자세한 신청 방법과 준비물은 화면에서 확인해 주세요.');
  return parts.join(' ');
}

// DOM 없는 순수 로직: 만 나이 계산, 질문 답 검증, 지원금 매칭, 요약 문구, 공유 URL.
export const APP_ID = 'senior-benefit-finder';
export const REFERENCE_YEAR = 2026;
export const REFERENCE_DATE = '2026-12-19';
export const CHECKED_AT = '2026-12-19';
export const APP_URL = 'https://jjoljjol.github.io/senior-benefit-finder/';
export const DATA_FILES = Object.freeze([
  'data/benefits-1.json',
  'data/benefits-2.json',
  'data/benefits-3.json',
  'data/benefits-local.json',
]);
export const REGIONS_FILE = 'data/regions.json';

export const MIN_BIRTH_YEAR = 1900;
export const MAX_BIRTH_YEAR = REFERENCE_YEAR;
export const UI_BIRTH_YEAR_MIN = 1920;
export const UI_BIRTH_YEAR_MAX = 2010;
export const SENIOR_AGE = 65;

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
  '질문 1. 어르신은 몇 년생이세요? 태어난 해를 고르고 다음 단추를 눌러 주세요.',
  '질문 2. 어디에 사세요? 사는 시도와 시군구를 차례로 골라 주세요.',
  '질문 3. 지금 받고 있거나 해당되는 것이 있으세요? 기초생활수급자, 차상위계층, 기초연금 수급, 아무것도 받지 않아요, 잘 모르겠어요 중에서 하나를 골라 주세요.',
  '질문 4. 함께 사는 사람과 집은 어떤가요? 혼자 살아요, 배우자와 둘이 살아요, 자녀 가족과 함께 살아요, 기타 중에서 고르고, 집은 내 집인지 전세나 월세인지 골라 주세요.',
]);

export function buildQuestionSpeech(stepIndex) {
  return QUESTION_SPEECH[stepIndex] ?? '';
}

const INCOME_VALUES = INCOME_OPTIONS.map((o) => o.value);
const HOUSEHOLD_VALUES = HOUSEHOLD_OPTIONS.map((o) => o.value);
const HOUSING_VALUES = HOUSING_OPTIONS.map((o) => o.value);

export function parseBirthYear(value) {
  if (value === '' || value === null || value === undefined) return null;
  const year = Number(value);
  if (!Number.isInteger(year)) return null;
  if (year < MIN_BIRTH_YEAR || year > MAX_BIRTH_YEAR) return null;
  return year;
}

// 출생연도만 받으므로 기준 연도에서 출생연도를 뺀다. 1961년생은 2026년에 만 65세로 계산한다.
export function calculateAge(birthYear, referenceYear = REFERENCE_YEAR) {
  const year = parseBirthYear(birthYear);
  if (year === null) throw new RangeError('올바른 출생연도가 아니에요.');
  return referenceYear - year;
}

export function normalizeAnswers(raw) {
  if (!raw || typeof raw !== 'object') throw new RangeError('답이 비어 있어요.');
  const birthYear = parseBirthYear(raw.birthYear);
  if (birthYear === null) throw new RangeError('출생연도를 골라 주세요.');
  const province = String(raw.province ?? '').trim();
  const district = String(raw.district ?? '').trim();
  if (!province || !district) throw new RangeError('사는 지역을 골라 주세요.');
  if (!INCOME_VALUES.includes(raw.incomeStatus)) throw new RangeError('수급·기초연금 항목을 골라 주세요.');
  if (!HOUSEHOLD_VALUES.includes(raw.household)) throw new RangeError('함께 사는 사람을 골라 주세요.');
  if (!HOUSING_VALUES.includes(raw.housing)) throw new RangeError('집 종류를 골라 주세요.');
  return { birthYear, province, district, incomeStatus: raw.incomeStatus, household: raw.household, housing: raw.housing };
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

function evaluateIncome(program, incomeStatus) {
  const allowed = program.targets.income || ['any'];
  const excluded = program.targets.excludedIncome || [];
  if (excluded.includes(incomeStatus)) return { ok: false, needsCheck: false };
  if (allowed.includes('any')) return { ok: true, needsCheck: false };
  if (incomeStatus === 'unknown') return { ok: true, needsCheck: true };
  return { ok: allowed.includes(incomeStatus), needsCheck: false };
}

function evaluate(program, answers, age) {
  const targets = program.targets;
  if (!matchesAge(targets, age)) return { matched: false, needsCheck: false };
  if (!matchesRegion(targets, answers)) return { matched: false, needsCheck: false };
  if (Array.isArray(targets.households) && !targets.households.includes('any') && !targets.households.includes(answers.household)) {
    return { matched: false, needsCheck: false };
  }
  if (Array.isArray(targets.housing) && !targets.housing.includes('any') && !targets.housing.includes(answers.housing)) {
    return { matched: false, needsCheck: false };
  }
  const income = evaluateIncome(program, answers.incomeStatus);
  if (!income.ok) return { matched: false, needsCheck: false };
  return { matched: true, needsCheck: income.needsCheck };
}

export function matchBenefit(program, rawAnswers) {
  const answers = normalizeAnswers(rawAnswers);
  const age = calculateAge(answers.birthYear);
  return evaluate(program, answers, age);
}

export function matchBenefits(rawAnswers, benefits) {
  const answers = normalizeAnswers(rawAnswers);
  const age = calculateAge(answers.birthYear);
  const matches = [];
  for (const program of Array.isArray(benefits) ? benefits : []) {
    const result = evaluate(program, answers, age);
    if (result.matched) matches.push({ program, needsCheck: result.needsCheck });
  }
  return {
    answers,
    age,
    referenceYear: REFERENCE_YEAR,
    regionLabel: formatRegionLabel(answers.province, answers.district),
    underSenior: age < SENIOR_AGE,
    incomeUnknown: answers.incomeStatus === 'unknown',
    matches,
  };
}

export function buildShareQuery(rawAnswers) {
  const answers = normalizeAnswers(rawAnswers);
  const params = new URLSearchParams();
  params.set('y', String(answers.birthYear));
  params.set('p', answers.province);
  params.set('d', answers.district);
  params.set('i', answers.incomeStatus);
  params.set('l', answers.household);
  params.set('h', answers.housing);
  return `?${params.toString()}`;
}

export function buildShareUrl(rawAnswers, baseUrl = APP_URL) {
  return `${baseUrl}${buildShareQuery(rawAnswers)}`;
}

export function parseShareQuery(search, regions = null) {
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
      province: params.get('p') ?? '',
      district: params.get('d') ?? '',
      incomeStatus: params.get('i') ?? '',
      household: params.get('l') ?? '',
      housing: params.get('h') ?? '',
    });
    if (regions && !isValidRegion(regions, answers.province, answers.district)) return null;
    return answers;
  } catch {
    return null;
  }
}

export function buildResultHeadline(result) {
  if (result.underSenior) return `${result.regionLabel} · 만 ${result.age}세가 지금 나이에 해당될 수 있는 제도 ${result.matches.length}건이에요`;
  return `${result.regionLabel} · 만 ${result.age}세 어르신이 신청해 볼 수 있는 지원금 ${result.matches.length}건이에요`;
}

export function buildFamilySummary(result) {
  const lines = ['[어르신 지원금 쉽게 찾기]'];
  if (result.underSenior) {
    lines.push('만 65세 미만이라 어르신 지원금 대상이 아닐 수 있어요.');
    lines.push(`${result.regionLabel} 님(만 ${result.age}세)이 지금 나이에 해당될 수 있는 제도 ${result.matches.length}건이에요.`);
  } else {
    lines.push(`${result.regionLabel} 어르신(만 ${result.age}세)께서 받아 보실 수 있는 지원금 ${result.matches.length}건이에요.`);
  }
  if (result.incomeUnknown) lines.push('수급 여부를 몰라서 확인이 필요한 제도도 함께 담았어요.');
  const top = result.matches.slice(0, 6);
  for (const { program, needsCheck } of top) {
    lines.push(`· ${program.name} — ${program.content.amountText}${needsCheck ? ' (확인 필요)' : ''}`);
  }
  if (result.matches.length > top.length) lines.push(`· 그 밖에 ${result.matches.length - top.length}건 더 있어요.`);
  lines.push('');
  lines.push(`자세히 보기: ${buildShareUrl(result.answers)}`);
  lines.push('최종 자격은 주민센터·기관에서 확인해 주세요.');
  lines.push(`(기준일 ${CHECKED_AT} · 공식 출처 확인분)`);
  return lines.join('\n');
}

export function buildResultSpeech(result) {
  const parts = [`${buildResultHeadline(result)}.`];
  if (result.underSenior) parts.push('만 65세 미만이에요. 어르신 지원금 대상이 아닐 수 있어요. 지금 나이에 해당될 수 있는 다른 제도를 보여 드려요.');
  if (result.incomeUnknown) parts.push('수급 여부를 모르겠다고 하셔서, 확인이 필요한 제도도 함께 보여 드려요.');
  for (const { program, needsCheck } of result.matches.slice(0, 5)) {
    parts.push(`${program.name}. ${program.content.amountText}. ${program.conditionText}.${needsCheck ? ' 해당 여부는 확인이 필요해요.' : ''}`);
  }
  if (result.matches.length > 5) parts.push(`그 밖에 ${result.matches.length - 5}건이 더 있어요.`);
  parts.push('자세한 신청 방법과 준비물은 화면에서 확인해 주세요.');
  return parts.join(' ');
}

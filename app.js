import { BRAND, formatPageTitle } from './app-core.js';
import {
  APP_ID, DATA_FILES, REGIONS_FILE, FONT_SIZES, getReferenceYear, getBirthYearRange,
  parseBirthYear, parseBirthMonth, calculateAge, normalizeAnswers, listProvinces, listDistricts, isValidRegion,
  matchBenefits, buildShareQuery, buildShareUrl, parseShareQuery,
  buildFamilySummary, buildResultSpeech, buildQuestionSpeech,
} from './finder-core.js';
import { renderResults } from './app-render.js';
import { canShare, copyText, shareText } from './app-share.js';

const KEY_FONT = `${APP_ID}:font:v1`;
const KEY_ANSWERS = `${APP_ID}:answers:v1`;
const STEP_IDS = ['step-age', 'step-region', 'step-income', 'step-life'];
const $ = (id) => document.getElementById(id);
const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

const state = {
  step: 0,
  view: 'wizard',
  regions: null,
  benefits: [],
  result: null,
  answers: { birthYear: '', birthMonth: '', province: '', district: '', incomeStatuses: [], household: '', housing: '' },
};

function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function store(key, value) { try { localStorage.setItem(key, value); } catch { /* 저장을 못 해도 앱은 동작 */ } }
function read(key) { try { return localStorage.getItem(key); } catch { return null; } }

// ---------- 글자 크기 ----------
function applyFont(mode) {
  const value = FONT_SIZES.includes(mode) ? mode : 'normal';
  document.documentElement.dataset.font = value;
  for (const btn of document.querySelectorAll('.font-btn')) btn.setAttribute('aria-pressed', String(btn.dataset.font === value));
  store(KEY_FONT, value);
}

// ---------- 소리로 읽어 주기 ----------
function setSpeaking(on) {
  if (!ttsSupported) return;
  $('tts-play').hidden = on;
  $('tts-stop').hidden = !on;
}
function stopSpeech() {
  if (ttsSupported) window.speechSynthesis.cancel();
  setSpeaking(false);
}
function speak(text) {
  if (!ttsSupported || !text) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ko-KR';
  utter.rate = 0.9;
  const voices = window.speechSynthesis.getVoices?.() || [];
  const ko = voices.find((v) => v.lang === 'ko-KR') || voices.find((v) => String(v.lang).toLowerCase().startsWith('ko'));
  if (ko) utter.voice = ko;
  utter.onend = () => setSpeaking(false);
  utter.onerror = () => setSpeaking(false);
  setSpeaking(true);
  window.speechSynthesis.speak(utter);
}
function speakCurrent() {
  if (state.view === 'results' && state.result) { speak(buildResultSpeech(state.result)); return; }
  speak(buildQuestionSpeech(state.step));
}

// ---------- 질문 화면 ----------
function showError(message, focusEl) {
  const box = $('wizard-error');
  box.textContent = message;
  box.hidden = false;
  if (focusEl) focusEl.focus();
}
function clearError() {
  const box = $('wizard-error');
  box.hidden = true;
  box.textContent = '';
}
function showStep(step) {
  stopSpeech();
  state.step = Math.max(0, Math.min(3, step));
  state.view = 'wizard';
  state.result = null;
  $('wizard').hidden = false;
  $('results').hidden = true;
  $('progress-wrap').hidden = false;
  $('progress-text').textContent = `질문 ${state.step + 1} / 4`;
  $('progress-fill').style.width = `${((state.step + 1) / 4) * 100}%`;
  STEP_IDS.forEach((id, i) => { $(id).hidden = i !== state.step; });
  clearError();
  window.scrollTo?.(0, 0);
  $(STEP_IDS[state.step]).querySelector('h2')?.focus?.();
}

function setOptions(select, placeholder, values, selected = '') {
  const first = el('option', placeholder);
  first.value = '';
  select.replaceChildren(first);
  for (const value of values) {
    const option = el('option', value);
    option.value = value;
    select.append(option);
  }
  select.value = values.includes(selected) ? selected : '';
}
function fillProvinces(selected = '') {
  setOptions($('province'), '시·도를 골라 주세요', listProvinces(state.regions), selected);
}
function fillDistricts(province, selected = '') {
  const list = listDistricts(state.regions, province);
  setOptions($('district'), list.length ? '시·군·구를 골라 주세요' : '시·도를 먼저 골라 주세요', list, selected);
  $('district').disabled = list.length === 0;
}
function updateAgeResult() {
  const year = parseBirthYear($('birth-year').value);
  if (year === null) { $('age-result').textContent = ''; return; }
  const month = parseBirthMonth($('birth-month').value);
  const age = calculateAge(year, { birthMonth: month });
  $('age-result').textContent = month === null
    ? `만 ${age}세(태어난 달을 모르면 생일 전으로 보고 한 살 적게 계산했어요 · ${getReferenceYear()}년 기준)`
    : `만 ${age}세(오늘 날짜 기준 · 태어난 달 반영)로 계산했어요.`;
}
function applyAnswersToControls(answers) {
  $('birth-year').value = String(answers.birthYear);
  $('birth-month').value = answers.birthMonth ? String(answers.birthMonth) : '';
  fillProvinces(answers.province);
  fillDistricts(answers.province, answers.district);
  for (const input of document.querySelectorAll('input[name="income"]')) {
    input.checked = (answers.incomeStatuses || []).includes(input.value);
  }
  for (const [name, value] of [['household', answers.household], ['housing', answers.housing]]) {
    for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.checked = input.value === value;
  }
  updateAgeResult();
}
function selectedIncomes() {
  return [...document.querySelectorAll('input[name="income"]:checked')].map((input) => input.value);
}
function syncFromControls() {
  const a = state.answers;
  a.birthYear = $('birth-year').value;
  a.birthMonth = $('birth-month').value;
  a.province = $('province').value;
  a.district = $('district').value;
  a.incomeStatuses = selectedIncomes();
  a.household = document.querySelector('input[name="household"]:checked')?.value ?? '';
  a.housing = document.querySelector('input[name="housing"]:checked')?.value ?? '';
  return a;
}

function nextAge() {
  const year = parseBirthYear($('birth-year').value);
  if (year === null) { showError('태어난 해를 먼저 골라 주세요.', $('birth-year')); return; }
  const monthRaw = $('birth-month').value;
  if (monthRaw !== '' && parseBirthMonth(monthRaw) === null) { showError('태어난 달을 다시 골라 주세요.', $('birth-month')); return; }
  state.answers.birthYear = year;
  state.answers.birthMonth = monthRaw;
  showStep(1);
}
function nextRegion() {
  const province = $('province').value;
  const district = $('district').value;
  if (!province) { showError('사는 시·도를 골라 주세요.', $('province')); return; }
  if (!district) { showError('사는 시·군·구를 골라 주세요.', $('district')); return; }
  if (!isValidRegion(state.regions, province, district)) { showError('지역을 다시 골라 주세요.', $('province')); return; }
  state.answers.province = province;
  state.answers.district = district;
  showStep(2);
}
function nextIncome() {
  const values = selectedIncomes();
  if (values.length === 0) {
    showError('해당되는 것을 하나 이상 골라 주세요. 잘 모르면 ‘잘 모르겠어요’를 고르세요.', document.querySelector('input[name="income"]'));
    return;
  }
  state.answers.incomeStatuses = values;
  showStep(3);
}
function submitLife() {
  const household = document.querySelector('input[name="household"]:checked');
  if (!household) { showError('함께 사는 사람을 골라 주세요.', document.querySelector('input[name="household"]')); return; }
  const housing = document.querySelector('input[name="housing"]:checked');
  if (!housing) { showError('집 종류를 골라 주세요.', document.querySelector('input[name="housing"]')); return; }
  state.answers.household = household.value;
  state.answers.housing = housing.value;
  runSearch(true);
}
function editAnswers() {
  try { history.replaceState(null, '', window.location.pathname); } catch { /* 무시 */ }
  syncFromControls();
  showStep(0);
}
function restart() {
  try { localStorage.removeItem(KEY_ANSWERS); } catch { /* 무시 */ }
  try { history.replaceState(null, '', window.location.pathname); } catch { /* 무시 */ }
  state.answers = { birthYear: '', birthMonth: '', province: '', district: '', incomeStatuses: [], household: '', housing: '' };
  $('birth-year').value = '';
  $('birth-month').value = '';
  fillProvinces('');
  fillDistricts('');
  for (const input of document.querySelectorAll('#wizard input[type="radio"], #wizard input[type="checkbox"]')) input.checked = false;
  updateAgeResult();
  updateSavedBox();
  showStep(0);
}

// ---------- 저장된 답(자동 복원하지 않음) ----------
function readSavedAnswers() {
  try {
    const saved = JSON.parse(read(KEY_ANSWERS) || 'null');
    if (!saved) return null;
    if (!isValidRegion(state.regions, String(saved.province || ''), String(saved.district || ''))) return null;
    return normalizeAnswers(saved);
  } catch {
    return null;
  }
}
function updateSavedBox() {
  const box = $('saved-answers-box');
  if (!box) return;
  const saved = readSavedAnswers();
  box.hidden = !saved;
  if (!saved) {
    $('saved-status').textContent = '';
    return;
  }
  $('saved-status').textContent = '지난 답은 자동으로 불러오지 않아요. 버튼을 눌렀을 때만 불러와요.';
}
function loadSavedAnswers() {
  const saved = readSavedAnswers();
  if (!saved) { updateSavedBox(); return; }
  state.answers = { ...saved, incomeStatuses: [...saved.incomeStatuses] };
  applyAnswersToControls(saved);
  runSearch(false);
}
function clearSavedAnswers() {
  try { localStorage.removeItem(KEY_ANSWERS); } catch { /* 무시 */ }
  updateSavedBox();
}

// ---------- 결과 ----------
function runSearch(updateUrl) {
  let answers;
  try {
    answers = normalizeAnswers(state.answers);
  } catch (error) {
    showStep(state.step);
    showError(error.message);
    return;
  }
  stopSpeech();
  state.result = matchBenefits(answers, state.benefits);
  state.view = 'results';
  state.answers = { ...answers, incomeStatuses: [...answers.incomeStatuses] };
  store(KEY_ANSWERS, JSON.stringify(answers));
  updateSavedBox();
  if (updateUrl) { try { history.replaceState(null, '', buildShareQuery(answers)); } catch { /* 무시 */ } }
  renderResults(state.result, {
    headline: $('results-headline'),
    under: $('under-senior-note'),
    unknown: $('unknown-income-note'),
    expired: $('expired-note'),
    list: $('benefit-list'),
    preview: $('share-preview'),
    status: $('share-status'),
    shareNative: $('share-native'),
  }, { ttsSupported, onSpeak: speak });
  $('wizard').hidden = true;
  $('progress-wrap').hidden = true;
  $('results').hidden = false;
  clearError();
  window.scrollTo?.(0, 0);
  $('results-heading')?.focus?.();
}

// ---------- 카톡 공유 ----------
const COPY_FAIL = '복사가 안 됐어요. 아래 요약 글을 길게 눌러 직접 복사해 주세요.';
function setShareStatus(message) { $('share-status').textContent = message; }
async function copyKakao() {
  if (!state.result) return;
  const ok = await copyText(buildFamilySummary(state.result), $('share-preview'));
  setShareStatus(ok ? '카톡에 붙여 넣을 요약을 복사했어요. 카톡 대화창에서 붙여 넣으세요.' : COPY_FAIL);
}
async function copyUrl() {
  if (!state.result) return;
  const ok = await copyText(buildShareUrl(state.result.answers), $('share-preview'));
  setShareStatus(ok ? '공유 링크를 복사했어요. 링크에는 수급 여부가 담기지 않아요.' : COPY_FAIL);
}
async function shareNative() {
  if (!state.result || !canShare()) return;
  const status = await shareText(buildFamilySummary(state.result));
  if (status === 'shared') setShareStatus('공유 창을 열었어요.');
  else if (status === 'failed') setShareStatus('공유를 열지 못했어요. ‘카톡 요약 복사’를 사용해 보세요.');
}

// ---------- 시작 ----------
function bindEvents() {
  for (const btn of document.querySelectorAll('.font-btn')) btn.addEventListener('click', () => applyFont(btn.dataset.font));
  $('birth-year').addEventListener('change', () => { clearError(); updateAgeResult(); });
  $('birth-month').addEventListener('change', () => { clearError(); updateAgeResult(); });
  $('province').addEventListener('change', () => { clearError(); fillDistricts($('province').value); });
  $('district').addEventListener('change', clearError);
  for (const input of document.querySelectorAll('#wizard input[type="radio"], #wizard input[type="checkbox"]')) {
    input.addEventListener('change', clearError);
  }
  // ‘잘 모르겠어요’와 ‘아무것도 받지 않아요’는 다른 답과 함께 고를 수 없다.
  for (const input of document.querySelectorAll('input[name="income"]')) {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      if (input.value === 'unknown' || input.value === 'none') {
        for (const other of document.querySelectorAll('input[name="income"]')) {
          if (other !== input) other.checked = false;
        }
      } else {
        for (const value of ['unknown', 'none']) {
          const box = document.querySelector(`input[name="income"][value="${value}"]`);
          if (box) box.checked = false;
        }
      }
    });
  }
  $('next-age').addEventListener('click', nextAge);
  $('next-region').addEventListener('click', nextRegion);
  $('prev-region').addEventListener('click', () => showStep(0));
  $('next-income').addEventListener('click', nextIncome);
  $('prev-income').addEventListener('click', () => showStep(1));
  $('submit-life').addEventListener('click', submitLife);
  $('prev-life').addEventListener('click', () => showStep(2));
  $('edit-answers').addEventListener('click', editAnswers);
  $('restart-btn').addEventListener('click', restart);
  $('load-saved').addEventListener('click', loadSavedAnswers);
  $('clear-saved').addEventListener('click', clearSavedAnswers);
  $('tts-play').addEventListener('click', speakCurrent);
  $('tts-stop').addEventListener('click', stopSpeech);
  $('copy-kakao').addEventListener('click', copyKakao);
  $('copy-url').addEventListener('click', copyUrl);
  $('share-native').addEventListener('click', shareNative);
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}
async function loadData() {
  const [regions, ...chunks] = await Promise.all([fetchJson(REGIONS_FILE), ...DATA_FILES.map(fetchJson)]);
  return { regions, benefits: chunks.flatMap((chunk) => chunk.benefits || []) };
}

async function init() {
  document.title = formatPageTitle(document.body.dataset.appTitle || document.title);
  for (const node of document.querySelectorAll('[data-brand]')) node.textContent = BRAND;
  applyFont(read(KEY_FONT) || 'normal');
  const { min, max } = getBirthYearRange();
  for (let year = max; year >= min; year -= 1) {
    const option = el('option', `${year}년생`);
    option.value = String(year);
    $('birth-year').append(option);
  }
  bindEvents();
  $('tts-play').hidden = !ttsSupported;
  $('tts-stop').hidden = true;
  $('tts-unsupported').hidden = ttsSupported;
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
  }

  let data;
  try {
    data = await loadData();
  } catch {
    $('data-error').hidden = false;
    return;
  }
  state.regions = data.regions;
  state.benefits = data.benefits;
  fillProvinces('');
  fillDistricts('');

  // 공유 링크로 열었을 때만 바로 결과를 보여 준다. 저장된 답은 자동으로 복원하지 않는다.
  const fromQuery = parseShareQuery(window.location.search, state.regions);
  if (fromQuery) {
    state.answers = { ...fromQuery, incomeStatuses: [...fromQuery.incomeStatuses] };
    applyAnswersToControls(fromQuery);
    runSearch(false);
  } else {
    updateSavedBox();
    showStep(0);
  }
}

init();

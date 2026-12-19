// 지원금 데이터와 지역 데이터 검증 스크립트.
// 실행: node scripts/validate-data.js  (문제가 있으면 종료 코드 1)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DATA_FILES,
  REGIONS_FILE,
  INCOME_OPTIONS,
  HOUSEHOLD_OPTIONS,
  HOUSING_OPTIONS,
  isValidRegion,
} from '../finder-core.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INCOME_VALUES = [...INCOME_OPTIONS.map((o) => o.value), 'any'];
const INCOME_STATUSES = INCOME_OPTIONS.map((o) => o.value);
const HOUSEHOLD_VALUES = [...HOUSEHOLD_OPTIONS.map((o) => o.value), 'any'];
const HOUSING_VALUES = [...HOUSING_OPTIONS.map((o) => o.value), 'any'];
const REQUIRED_STRINGS = [
  'id', 'name', 'category', 'summary', 'conditionText', 'howToApply', 'applyTo',
  'phone', 'period', 'notes', 'sourceLabel', 'sourceUrl', 'checkedAt',
];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidHttpUrl(value) {
  if (!isNonEmptyString(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateValueList(list, allowed, label, errors, { allowAny = false } = {}) {
  if (!Array.isArray(list) || list.length === 0) {
    errors.push(`${label}: 비어 있지 않은 배열이어야 해요.`);
    return;
  }
  for (const value of list) {
    if (value === 'any' ? !allowAny : !allowed.includes(value)) {
      errors.push(`${label}: 허용되지 않은 값 "${value}"`);
    }
  }
  if (allowAny && list.includes('any') && list.length > 1) {
    errors.push(`${label}: 'any'는 단독으로만 쓸 수 있어요.`);
  }
  if (new Set(list).size !== list.length) errors.push(`${label}: 중복된 값이 있어요.`);
}

export function validateBenefitsData(benefits, { regions = null, minItems = 20 } = {}) {
  const errors = [];
  if (!Array.isArray(benefits)) {
    return { ok: false, errors: ['benefits는 배열이어야 해요.'], count: 0 };
  }
  if (benefits.length < minItems) errors.push(`지원금이 ${minItems}건 이상이어야 해요. (현재 ${benefits.length}건)`);
  const ids = new Set();
  const names = new Set();

  benefits.forEach((program, index) => {
    const where = `benefits[${index}]${program && program.id ? `(${program.id})` : ''}`;
    if (!program || typeof program !== 'object') {
      errors.push(`${where}: 객체가 아니에요.`);
      return;
    }
    for (const field of REQUIRED_STRINGS) {
      if (!isNonEmptyString(program[field])) errors.push(`${where}.${field}: 비어 있지 않은 문자열이어야 해요.`);
    }
    if (isNonEmptyString(program.id)) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(program.id)) errors.push(`${where}.id: 영문 소문자·숫자·하이픈만 쓸 수 있어요.`);
      if (ids.has(program.id)) errors.push(`${where}.id: 중복된 id예요.`);
      ids.add(program.id);
    }
    if (isNonEmptyString(program.name)) {
      if (names.has(program.name)) errors.push(`${where}.name: 중복된 이름이에요.`);
      names.add(program.name);
    }
    if (!isValidHttpUrl(program.sourceUrl)) errors.push(`${where}.sourceUrl: https 공식 출처 URL이어야 해요.`);
    if (!isValidDateString(program.checkedAt)) errors.push(`${where}.checkedAt: YYYY-MM-DD 형식의 확인일이어야 해요.`);
    if (isNonEmptyString(program.phone) && !/^(?:\d{3,4}|\d{2,4}-\d{3,4}-\d{4}|\d{3,4}-\d{4})$/.test(program.phone)) {
      errors.push(`${where}.phone: 전화번호 형식이 아니에요. ("${program.phone}")`);
    }

    if (!program.content || typeof program.content !== 'object') {
      errors.push(`${where}.content: 객체여야 해요.`);
    } else {
      if (!isNonEmptyString(program.content.amountText)) errors.push(`${where}.content.amountText: 지원 내용(금액/서비스)이 필요해요.`);
      if (!isNonEmptyString(program.content.detail)) errors.push(`${where}.content.detail: 상세 설명이 필요해요.`);
    }

    if (!Array.isArray(program.documents) || program.documents.length === 0 || program.documents.some((d) => !isNonEmptyString(d))) {
      errors.push(`${where}.documents: 비어 있지 않은 문자열 배열이어야 해요.`);
    }

    const targets = program.targets;
    if (!targets || typeof targets !== 'object') {
      errors.push(`${where}.targets: 객체여야 해요.`);
      return;
    }
    if (!Number.isInteger(targets.minAge) || targets.minAge < 0 || targets.minAge > 120) {
      errors.push(`${where}.targets.minAge: 0~120 사이 정수여야 해요.`);
    }
    if (targets.maxAge !== undefined && (!Number.isInteger(targets.maxAge) || targets.maxAge < targets.minAge || targets.maxAge > 120)) {
      errors.push(`${where}.targets.maxAge: minAge 이상 120 이하 정수여야 해요.`);
    }
    validateValueList(targets.income, INCOME_VALUES, `${where}.targets.income`, errors, { allowAny: true });
    if (targets.excludedIncome !== undefined) {
      validateValueList(targets.excludedIncome, INCOME_STATUSES, `${where}.targets.excludedIncome`, errors);
    }
    if (targets.incomeCheckFor !== undefined) {
      validateValueList(targets.incomeCheckFor, INCOME_STATUSES, `${where}.targets.incomeCheckFor`, errors);
    }
    if (targets.receivingStatus !== undefined && !INCOME_STATUSES.includes(targets.receivingStatus)) {
      errors.push(`${where}.targets.receivingStatus: 수급 상태 값이어야 해요.`);
    }
    // 모든 제도는 추가 조건 검증 상태를 명시해야 한다. 근거 없이 확정 표시하지 않는다.
    if (!['confirmed', 'needs-check'].includes(targets.conditionStatus)) {
      errors.push(`${where}.targets.conditionStatus: 'confirmed' 또는 'needs-check'여야 해요.`);
    }
    if (targets.households !== undefined) {
      validateValueList(targets.households, HOUSEHOLD_VALUES, `${where}.targets.households`, errors, { allowAny: true });
    }
    if (targets.housing !== undefined) {
      validateValueList(targets.housing, HOUSING_VALUES, `${where}.targets.housing`, errors, { allowAny: true });
    }
    const region = targets.region;
    if (!region || typeof region !== 'object') {
      errors.push(`${where}.targets.region: 지역 범위 객체가 필요해요.`);
    } else if (region.scope === 'nationwide') {
      // 전국 사업
    } else if (region.scope === 'local') {
      if (!isNonEmptyString(region.province)) errors.push(`${where}.targets.region.province: 시·도 이름이 필요해요.`);
      if (regions && isNonEmptyString(region.province)) {
        if (region.district && !isValidRegion(regions, region.province, region.district)) {
          errors.push(`${where}.targets.region: "${region.province} ${region.district}" 지역을 regions.json에서 찾을 수 없어요.`);
        } else if (!region.district && !regions.provinces?.some((p) => p.name === region.province)) {
          errors.push(`${where}.targets.region.province: "${region.province}" 시·도를 regions.json에서 찾을 수 없어요.`);
        }
      }
    } else {
      errors.push(`${where}.targets.region.scope: 'nationwide' 또는 'local'이어야 해요.`);
    }
    if (targets.incomeNote !== undefined && !isNonEmptyString(targets.incomeNote)) {
      errors.push(`${where}.targets.incomeNote: 문자열이어야 해요.`);
    }
  });

  return { ok: errors.length === 0, errors, count: benefits.length };
}

export function validateRegionsData(regions, { minProvinces = 16, minDistricts = 200 } = {}) {
  const errors = [];
  if (!regions || !Array.isArray(regions.provinces)) {
    return { ok: false, errors: ['provinces 배열이 필요해요.'], provinceCount: 0, districtCount: 0 };
  }
  if (!isNonEmptyString(regions.source)) errors.push('regions.source: 출처가 필요해요.');
  if (!isValidDateString(regions.checkedAt)) errors.push('regions.checkedAt: YYYY-MM-DD 형식의 확인일이 필요해요.');
  if (regions.provinces.length < minProvinces) errors.push(`시·도가 ${minProvinces}개 이상이어야 해요.`);
  const provinceNames = new Set();
  let districtCount = 0;
  regions.provinces.forEach((province, index) => {
    const where = `provinces[${index}]${province?.name ? `(${province.name})` : ''}`;
    if (!province || !isNonEmptyString(province.name)) {
      errors.push(`${where}.name: 시·도 이름이 필요해요.`);
      return;
    }
    if (provinceNames.has(province.name)) errors.push(`${where}.name: 중복된 시·도예요.`);
    provinceNames.add(province.name);
    if (!Array.isArray(province.districts) || province.districts.length === 0) {
      errors.push(`${where}.districts: 시·군·구가 하나 이상 있어야 해요.`);
      return;
    }
    if (province.districts.some((d) => !isNonEmptyString(d))) errors.push(`${where}.districts: 비어 있지 않은 문자열이어야 해요.`);
    if (new Set(province.districts).size !== province.districts.length) errors.push(`${where}.districts: 중복된 시·군·구가 있어요.`);
    districtCount += province.districts.length;
  });
  if (districtCount < minDistricts) errors.push(`시·군·구가 ${minDistricts}개 이상이어야 해요. (현재 ${districtCount}개)`);
  return { ok: errors.length === 0, errors, provinceCount: regions.provinces.length, districtCount };
}

export function loadBenefits(root = ROOT) {
  const benefits = [];
  for (const file of DATA_FILES) {
    const json = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    if (!Array.isArray(json.benefits)) throw new Error(`${file}: benefits 배열이 없어요.`);
    benefits.push(...json.benefits);
  }
  return benefits;
}

export function loadRegions(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, REGIONS_FILE), 'utf8'));
}

export function validateAll(root = ROOT) {
  const regions = loadRegions(root);
  const benefits = loadBenefits(root);
  const regionReport = validateRegionsData(regions);
  const benefitReport = validateBenefitsData(benefits, { regions });
  const errors = [...regionReport.errors, ...benefitReport.errors];
  return { ok: errors.length === 0, errors, count: benefitReport.count, regionReport };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  try {
    const report = validateAll();
    if (report.ok) {
      console.log(`[validate-data] OK: 지원금 ${report.count}건, 시·도 ${report.regionReport.provinceCount}개, 시·군·구 ${report.regionReport.districtCount}개`);
    } else {
      console.error(`[validate-data] 실패: ${report.errors.length}건의 문제`);
      for (const error of report.errors) console.error(` - ${error}`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`[validate-data] 오류: ${error.message}`);
    process.exitCode = 1;
  }
}

export { ROOT };

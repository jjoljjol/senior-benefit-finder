import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBenefitsData,
  validateRegionsData,
  validateAll,
  loadBenefits,
  loadRegions,
} from './scripts/validate-data.js';
import { CHECKED_AT } from './finder-core.js';

const benefits = loadBenefits();
const regions = loadRegions();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test('data files have at least 20 verified benefits and pass validation', () => {
  const report = validateAll();
  assert.deepEqual(report.errors, []);
  assert.equal(report.ok, true);
  assert.ok(report.count >= 20, `지원금 ${report.count}건`);
  assert.equal(new Set(benefits.map((b) => b.id)).size, benefits.length);
  const reportWithRegions = validateBenefitsData(benefits, { regions });
  assert.equal(reportWithRegions.ok, true);
});

test('every benefit declares a condition verification status and conditional ones are not implicit', () => {
  for (const benefit of benefits) {
    assert.ok(['confirmed', 'needs-check'].includes(benefit.targets.conditionStatus), `${benefit.id} conditionStatus`);
  }
  assert.ok(benefits.some((b) => b.targets.conditionStatus === 'confirmed'));
  assert.ok(benefits.some((b) => b.targets.conditionStatus === 'needs-check'));
  const missing = clone(benefits);
  delete missing[0].targets.conditionStatus;
  const report = validateBenefitsData(missing, { regions });
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((e) => e.includes('conditionStatus')));
  const bad = clone(benefits);
  bad[1].targets.conditionStatus = 'assumed';
  assert.equal(validateBenefitsData(bad, { regions }).ok, false);
});

test('version is 0.2.3 across package.json, sw.js and index.html; ads stay hidden slots only', async () => {
  const { readFileSync } = await import('node:fs');
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.equal(pkg.version, '0.2.3');
  assert.ok(sw.includes("aiorsi-v0.2.3"));
  assert.ok(sw.includes('./styles.css?v=0.2.3'));
  assert.ok(sw.includes('./app.js?v=0.2.3'));
  assert.ok(html.includes('./styles.css?v=0.2.3'));
  assert.ok(html.includes('./app.js?v=0.2.3'));
  assert.equal(/adsbygoogle|googlesyndication|pagead2|google-adsense-account/.test(html), false);
  assert.equal((html.match(/class="ad-slot" hidden/g) || []).length, 2);
});

test('header CSS keeps brand and app name on one line at 390px with large text', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.brand,\.brand-app\{white-space:nowrap\}/);
  assert.match(css, /@media \(max-width:480px\)/);
  assert.match(css, /html\[data-font="xlarge"\] \.brand\{/);
  assert.match(css, /html\[data-font="xlarge"\] \.brand-app\{/);
});

test('every benefit has official source_url and checkedAt', () => {
  for (const program of benefits) {
    assert.match(program.sourceUrl, /^https:\/\//, `${program.id} source URL`);
    assert.equal(program.checkedAt, CHECKED_AT, `${program.id} checkedAt`);
  }
});

test('validation fails when source URL or checked date is missing', () => {
  const noSource = clone(benefits);
  delete noSource[0].sourceUrl;
  const r1 = validateBenefitsData(noSource, { regions });
  assert.equal(r1.ok, false);
  assert.ok(r1.errors.some((e) => e.includes('sourceUrl')));

  const noDate = clone(benefits);
  delete noDate[1].checkedAt;
  const r2 = validateBenefitsData(noDate, { regions });
  assert.equal(r2.ok, false);
  assert.ok(r2.errors.some((e) => e.includes('checkedAt')));

  const badDate = clone(benefits);
  badDate[1].checkedAt = '2026-13-40';
  assert.equal(validateBenefitsData(badDate, { regions }).ok, false);

  const badUrl = clone(benefits);
  badUrl[0].sourceUrl = 'http://example.com';
  assert.equal(validateBenefitsData(badUrl, { regions }).ok, false);
});

test('validation fails on duplicate ids, missing targets and unknown local regions', () => {
  const dup = clone(benefits);
  dup[1].id = dup[0].id;
  assert.equal(validateBenefitsData(dup, { regions }).ok, false);

  const noTarget = clone(benefits);
  delete noTarget[0].targets;
  assert.equal(validateBenefitsData(noTarget, { regions }).ok, false);

  const noIncome = clone(benefits);
  noIncome[0].targets.income = [];
  assert.equal(validateBenefitsData(noIncome, { regions }).ok, false);

  const badRegion = clone(benefits);
  badRegion[0].targets.region = { scope: 'local', province: '서울특별시', district: '안산시' };
  const r = validateBenefitsData(badRegion, { regions });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('regions.json')));

  const tooFew = benefits.slice(0, 3);
  assert.equal(validateBenefitsData(tooFew, { regions }).ok, false);
});

test('required benefit topics are present', () => {
  const ids = new Set(benefits.map((b) => b.id));
  for (const id of [
    'basic-pension', 'senior-jobs', 'ltc-insurance', 'denture-support', 'implant-support',
    'energy-voucher', 'energy-efficiency', 'custom-care', 'emergency-safety',
    'senior-transport', 'senior-culture', 'dementia-screening', 'basic-livelihood',
    'emergency-welfare', 'catastrophic-medical', 'pneumococcal-vaccine', 'flu-vaccine',
    'ansan-longevity', 'suwon-filial', 'seocho-senior-transport', 'yeongdeungpo-longevity', 'jangsu-filial',
  ]) {
    assert.ok(ids.has(id), `${id} 데이터가 있어야 해요`);
  }
  assert.equal(benefits.filter((b) => b.targets.region.scope === 'nationwide').length >= 15, true);
  assert.equal(benefits.filter((b) => b.targets.region.scope === 'local').length >= 3, true);
});

test('regions data passes validation and includes 2026 administrative changes', () => {
  const report = validateRegionsData(regions);
  assert.deepEqual(report.errors, []);
  assert.equal(report.ok, true);
  assert.equal(report.provinceCount, 16);
  assert.ok(report.districtCount >= 200);
  const names = regions.provinces.map((p) => p.name);
  assert.ok(names.includes('전남광주통합특별시'));
  const incheon = regions.provinces.find((p) => p.name === '인천광역시').districts;
  for (const d of ['제물포구', '영종구', '서해구', '검단구']) assert.ok(incheon.includes(d), `인천 ${d}`);
  assert.equal(validateRegionsData({ provinces: [] }).ok, false);
  assert.equal(validateRegionsData({ ...clone(regions), checkedAt: '' }).ok, false);
});

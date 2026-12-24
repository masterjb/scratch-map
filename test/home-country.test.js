import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { homeCountryName, isHomeCode, normalizeCode, parseHomeCountry, worldCodes } from '../utils/home.js';
import { startApp } from './helpers.js';

const CODES = { DE: 'Germany', FR: 'France' };

describe('isHomeCode', () => {
  test('isHomeCode ignores the case of the stored code', () => {
    for (const code of ['DE', 'de', 'De']) assert.equal(isHomeCode(code, 'DE'), true, code);
    for (const code of ['FR', '', undefined, null]) assert.equal(isHomeCode(code, 'DE'), false, String(code));
    for (const code of ['DE', 'de', '']) assert.equal(isHomeCode(code, ''), false, code);
  });

  test('isHomeCode normalises both sides (case and spaces)', () => {
    assert.equal(isHomeCode(' de ', 'de'), true);
    assert.equal(isHomeCode('DE', ' de'), true);
    assert.equal(isHomeCode('DE ', 'DE'), true);
    assert.equal(isHomeCode('FR', ' de'), false);
    for (const home of ['', '   ', undefined, null, 42]) assert.equal(isHomeCode('DE', home), false, String(home));
    for (const code of ['', '  ', undefined, null, 42]) assert.equal(isHomeCode(code, 'DE'), false, String(code));
  });
});

describe('normalizeCode', () => {
  test('normalizeCode trims and upper-cases, non-strings give an empty code', () => {
    assert.equal(normalizeCode(' de '), 'DE');
    assert.equal(normalizeCode('US-ca'), 'US-CA');
    assert.equal(normalizeCode('DE'), 'DE');
    for (const value of [undefined, null, 42, {}, '']) assert.equal(normalizeCode(value), '', String(value));
  });
});

describe('parseHomeCountry', () => {
  test('accepts a world map code in any case and with spaces', () => {
    assert.deepEqual(parseHomeCountry('DE', CODES), { code: 'DE', error: '' });
    assert.deepEqual(parseHomeCountry('de', CODES), { code: 'DE', error: '' });
    assert.deepEqual(parseHomeCountry(' DE ', CODES), { code: 'DE', error: '' });
  });

  test('rejects anything that is not a code, with one log line', () => {
    for (const raw of ['XX', 'Germany', 'D E', 'toString']) {
      assert.deepEqual(parseHomeCountry(raw, CODES), {
        code: '',
        error: `Invalid HOME_COUNTRY provided [${JSON.stringify(raw)}], no home country set`
      });
    }
  });

  test('invalid HOME_COUNTRY is quoted, a newline stays on one line', () => {
    const { error } = parseHomeCountry('xx\nfake line', CODES);
    assert.equal(error, 'Invalid HOME_COUNTRY provided ["xx\\nfake line"], no home country set');
    assert.doesNotMatch(error, /\n/);
  });

  test('unset or empty means no home country and no error', () => {
    assert.deepEqual(parseHomeCountry(undefined, CODES), { code: '', error: '' });
    assert.deepEqual(parseHomeCountry('', CODES), { code: '', error: '' });
    assert.deepEqual(parseHomeCountry('   ', CODES), { code: '', error: '' });
  });

  test('uses the world map codes by default', () => {
    assert.equal(worldCodes().DE, 'Germany');
    assert.deepEqual(parseHomeCountry('de'), { code: 'DE', error: '' });
    assert.equal(homeCountryName('DE'), 'Germany');
    assert.equal(homeCountryName(''), '');
  });
});

test('an invalid HOME_COUNTRY is logged and the server still starts', async () => {
  const app = await startApp({ env: { HOME_COUNTRY: 'xx' } });
  try {
    const response = await fetch(`${app.base}/`);
    assert.equal(response.status, 200);
    assert.match(app.log(), /Invalid HOME_COUNTRY provided \["xx"\], no home country set/);
  } finally {
    await app.cleanup();
  }
});

test('a valid or empty HOME_COUNTRY logs nothing about it', async () => {
  for (const value of ['DE', '']) {
    const app = await startApp({ env: { HOME_COUNTRY: value } });
    try {
      assert.equal((await fetch(`${app.base}/`)).status, 200);
      assert.doesNotMatch(app.log(), /HOME_COUNTRY/);
    } finally {
      await app.cleanup();
    }
  }
});

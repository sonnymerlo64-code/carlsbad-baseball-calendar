import test from 'node:test';
import assert from 'node:assert/strict';
import {randomKey,validKey,digest,plannerLevel,validPracticeDate,tokenFrom} from './plannerSync.mjs';
test('random keys and SHA256 challenge format',()=>{
  const a=randomKey(),b=randomKey();
  assert.ok(validKey(a));assert.ok(validKey(digest(a)));assert.notEqual(a,b);assert.notEqual(digest(a),digest(b));
  assert.equal(validKey('short'),false);
});
test('only exact supported teams and real dates',()=>{
  assert.equal(plannerLevel('Freshman'),'Frosh');assert.equal(plannerLevel('All'),null);
  assert.equal(validPracticeDate('2027-01-04'),true);assert.equal(validPracticeDate('2026-02-30'),false);
});
test('only correct bearer token format accepted',()=>{
  const a=randomKey();
  assert.equal(tokenFrom(new Request('https://example.test',{headers:{authorization:'Bearer '+a}})),a);
  assert.equal(tokenFrom(new Request('https://example.test',{headers:{authorization:'Bearer x'}})),null);
});

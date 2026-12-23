import test from 'node:test';
import assert from 'node:assert/strict';
import {randomKey,validKey,digest,plannerLevel,validPracticeDate,tokenFrom,APPROVAL_COOKIE,approvalProof,authorizeForm,CALENDAR,pairChallenge} from './plannerSync.mjs';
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

test('Safari missing or null Origin is permitted only with the matching browser approval proof',()=>{
  const nonce=randomKey(),challenge=randomKey(),state=randomKey();
  const approval=approvalProof(nonce,challenge,state);
  const form=new URLSearchParams({challenge,state,approval});
  const cookie=APPROVAL_COOKIE+'='+nonce;
  const request=(headers)=>new Request(CALENDAR+'/api/planner-sync',{method:'POST',headers});
  assert.equal(authorizeForm(request({cookie}),form),true);
  assert.equal(authorizeForm(request({cookie,origin:'null'}),form),true);
  assert.equal(authorizeForm(request({cookie,origin:CALENDAR}),form),true);
  assert.equal(authorizeForm(request({cookie,origin:'https://evil.example'}),form),false);
  assert.equal(authorizeForm(request({origin:'null'}),form),false);
  assert.equal(authorizeForm(request({cookie:APPROVAL_COOKIE+'='+randomKey(),origin:'null'}),form),false);
  assert.equal(authorizeForm(request({cookie,origin:'null'}),new URLSearchParams({challenge,state:randomKey(),approval})),false);
  assert.equal(authorizeForm(request({cookie:cookie+'; '+cookie,origin:'null'}),form),false);
});

test('cross-window pairing binds the approval mode and includes both challenge and state',()=>{
  const nonce=randomKey(),challenge=randomKey(),state=randomKey();
  const approval=approvalProof(nonce,challenge,state,'pair');
  const request=new Request(CALENDAR+'/api/planner-sync',{method:'POST',headers:{cookie:APPROVAL_COOKIE+'='+nonce,origin:'null'}});
  assert.equal(authorizeForm(request,new URLSearchParams({challenge,state,approval,mode:'pair'})),true);
  assert.equal(authorizeForm(request,new URLSearchParams({challenge,state,approval,mode:'redirect'})),false);
  assert.equal(pairChallenge(challenge,state),challenge+'.'+state);
  assert.equal(pairChallenge(challenge,'bad'),null);
});

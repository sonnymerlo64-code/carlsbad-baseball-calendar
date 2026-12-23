
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey,digest,sessionApproval,authorizeSessionForm,pairedAccessToken,CALENDAR } from './plannerSync.mjs';
test('Safari approval uses the existing coach login, no additional cookie or Origin needed',()=>{
  const token=randomKey(),challenge=digest(randomKey()),state=randomKey(),now=Date.now();
  const approval=sessionApproval(token,challenge,state,'pair',now+600000);
  const form=new URLSearchParams({challenge,state,mode:'pair',approval});
  const req=(origin,cookie='cb_admin='+token)=>new Request(CALENDAR+'/api/planner-sync',{headers:{...(origin===undefined?{}:{origin}),cookie}});
  assert.equal(authorizeSessionForm(req(undefined),form,now),true);
  assert.equal(authorizeSessionForm(req('null'),form,now),true);
  assert.equal(authorizeSessionForm(req(CALENDAR),form,now),true);
  assert.equal(authorizeSessionForm(req('https://installed-app.example'),form,now),true);
  assert.equal(authorizeSessionForm(req('https://evil.example'),new URLSearchParams({...Object.fromEntries(form),approval:now+'.'+randomKey()}),now),false);
  assert.equal(authorizeSessionForm(req('https://evil.example',''),form,now),false);
  assert.equal(authorizeSessionForm(req('null','cb_admin='+randomKey()),form,now),false);
  assert.equal(authorizeSessionForm(req('null'),form,now+600001),false);
  assert.equal(authorizeSessionForm(req('null'),new URLSearchParams({...Object.fromEntries(form),state:randomKey()}),now),false);
});
test('paired access token is reproducible for recovery but bound to both original values',()=>{
  const verifier=randomKey(),state=randomKey(),token=pairedAccessToken(verifier,state);
  assert.equal(pairedAccessToken(verifier,state),token);
  assert.notEqual(pairedAccessToken(randomKey(),state),token);
  assert.notEqual(pairedAccessToken(verifier,randomKey()),token);
  assert.equal(pairedAccessToken('invalid',state),null);
});


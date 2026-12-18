const test=require('node:test');
const assert=require('node:assert/strict');
const Auth=require('../session-auth');
test('発行した再接続トークンだけが一致する',()=>{const x=Auth.issue();assert.equal(Auth.verify(x.token,x.hash),true);assert.equal(Auth.verify('wrong-token',x.hash),false)});
test('不正な形式・短いトークンを拒否する',()=>{const x=Auth.issue();assert.equal(Auth.verify(null,x.hash),false);assert.equal(Auth.verify('short',x.hash),false);assert.equal(Auth.verify(x.token,'bad-hash'),false)});
test('十分な長さの異なるトークンを発行する',()=>{const a=Auth.issue(),b=Auth.issue();assert.ok(a.token.length>=40);assert.notEqual(a.token,b.token);assert.notEqual(a.hash,b.hash)});

test('トークンの1文字改変と別ユーザーのハッシュでは認証できない',()=>{
 const a=Auth.issue(),b=Auth.issue();
 const changed=(a.token[0]==='A'?'B':'A')+a.token.slice(1);
 assert.equal(Auth.verify(changed,a.hash),false);
 assert.equal(Auth.verify(a.token,b.hash),false);
});
test('空文字・長すぎるトークン・不正なハッシュ長を拒否する',()=>{
 const x=Auth.issue();
 assert.equal(Auth.verify('',x.hash),false);
 assert.equal(Auth.verify('x'.repeat(129),x.hash),false);
 assert.equal(Auth.verify(x.token,'00'),false);
 assert.equal(Auth.verify(x.token,'z'.repeat(64)),false);
});
test('発行トークンはURL安全な文字だけで構成される',()=>{
 const x=Auth.issue();
 assert.match(x.token,/^[A-Za-z0-9_-]+$/);
 assert.equal(x.token.length,43);
});

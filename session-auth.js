'use strict';
const crypto=require('node:crypto');
function issue(){const token=crypto.randomBytes(32).toString('base64url');return {token,hash:hash(token)}}
function hash(token){return crypto.createHash('sha256').update(String(token),'utf8').digest('hex')}
function verify(token,expectedHash){
 if(typeof token!=='string'||typeof expectedHash!=='string'||token.length<32||token.length>128)return false;
 const actual=Buffer.from(hash(token),'hex'),expected=Buffer.from(expectedHash,'hex');
 return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
}
module.exports={issue,hash,verify};

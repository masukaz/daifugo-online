'use strict';
const fs=require('node:fs');
const path=require('node:path');
function encode(value){return JSON.stringify(value,(key,item)=>item instanceof Map?{$snapshotType:'Map',entries:[...item]}:item instanceof Set?{$snapshotType:'Set',values:[...item]}:item)}
function decode(source){return JSON.parse(source,(key,item)=>item&&item.$snapshotType==='Map'?new Map(item.entries):item&&item.$snapshotType==='Set'?new Set(item.values):item)}
function writeAtomic(file,value){
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true});
 const temp=file+'.'+process.pid+'.'+Date.now()+'.tmp';let fd=null;
 try{fd=fs.openSync(temp,'wx',0o600);fs.writeFileSync(fd,encode(value),'utf8');fs.fsyncSync(fd);fs.closeSync(fd);fd=null;fs.renameSync(temp,file);
  try{const dfd=fs.openSync(dir,'r');try{fs.fsyncSync(dfd)}finally{fs.closeSync(dfd)}}catch{}
 }catch(error){if(fd!==null)try{fs.closeSync(fd)}catch{};try{fs.unlinkSync(temp)}catch{};throw error}
}
function read(file){return fs.existsSync(file)?decode(fs.readFileSync(file,'utf8')):null}
module.exports={encode,decode,writeAtomic,read};

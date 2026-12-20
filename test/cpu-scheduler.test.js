'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
const scheduler = html.match(/function stopCpuLoop\(\)\{[\s\S]*?function cpuLoop\(\)\{[\s\S]*?\n\}/)?.[0];
const source = 'let cpuTimer=null,cpuTurnToken=0;\n' + scheduler;
assert.ok(source, 'CPU scheduler source must exist in the game page');
function harness(){
  let next=1; const timers=new Map();
  const context={turn:1,done:false,started:true,calls:0,
    setTimeout(fn,ms){const id=next++;timers.set(id,{fn,ms});return id;},
    clearTimeout(id){timers.delete(id);},
    cpu(){context.calls++;},
  };
  vm.createContext(context); vm.runInContext(source+'\nthis.getToken=()=>cpuTurnToken;',context);
  return {context,timers,fire(id){const item=timers.get(id);assert.ok(item);timers.delete(id);item.fn();}};
}
test('CPUスケジューラは同じ手番のタイマーを重複登録しない',()=>{
 const h=harness();h.context.cpuLoop();h.context.cpuLoop();
 assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].ms,650);
});
test('対局を停止すると予約済みCPU処理をキャンセルする',()=>{
 const h=harness();h.context.cpuLoop();const id=[...h.timers.keys()][0];h.context.stopCpuLoop();
 assert.equal(h.timers.size,0);assert.equal(h.context.getToken(),1);assert.equal(h.context.calls,0);
});
test('人間の手番に変わった後の古いタイマーはCPUを動かさない',()=>{
 const h=harness();h.context.cpuLoop();const id=[...h.timers.keys()][0];h.context.turn=0;h.fire(id);
 assert.equal(h.context.calls,0);assert.equal(h.timers.size,0);
});
test('停止後に新しく予約したCPU処理だけが実行される',()=>{
 const h=harness();h.context.cpuLoop();h.context.stopCpuLoop();h.context.cpuLoop();
 const id=[...h.timers.keys()][0];h.fire(id);assert.equal(h.context.calls,1);
});


test('ゲーム開始時はダイヤの3を持つプレイヤーから開始する',()=>{
 const startFn=html.match(/function start\(\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(startFn,'start() function must exist');
 const context={
  hands:[],turn:-1,field:[],shape:null,lastPlayer:null,passed:new Set(),rev:false,
  elevenBack:false,lockSuit:null,ranked:[],done:false,started:false,round:0,
  names:['ますかず','牙','ゆうみ','ビート'],
  deck(){return Array.from({length:54},(_,i)=>({v:i===37?3:((i%13)+3),s:i===37?'♦':['♠','♥','♦','♣'][i%4],n:String(i),sel:false}))},
  shuffle(a){return a},sortHand(){},stopCpuLoop(){},stopTurnClock(){},render(){},status(){},cpuLoop(){},
  log(){},playLocalSound(){},
 };
 vm.createContext(context);vm.runInContext(startFn,context);
 context.start();
 assert.equal(context.hands.length,4);
 const diamondThreeHolder=context.hands.findIndex(hand=>hand.some(card=>card.v===3&&card.s==='♦'));
 assert.ok(diamondThreeHolder>=0,'ダイヤの3が配られている');
 assert.equal(context.turn,diamondThreeHolder);
 assert.equal(context.started,true);
});

test('ローカルCPU対戦に効果音ON/OFFと主要イベント音を実装する',()=>{
 assert.match(html,/id="localSoundToggle"/);
 assert.match(html,/localStorage\.getItem\('daifugoLocalSound'\)/);
 for(const kind of ['deal','play','pass','revolution','eightcut','finish'])
  assert.match(html,new RegExp("playLocalSound\\('"+kind+"'\\)"),kind+' sound hook must exist');
});

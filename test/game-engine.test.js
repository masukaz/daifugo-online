'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),G=require('../game-engine');
const card=(id,suit,value)=>({id,suit,value});
test('54枚デッキ',()=>assert.equal(G.deck().length,54));
test('同数セット分類',()=>assert.equal(G.classify([card('H7','H',7),card('D7','D',7)]).type,'set'));
test('異なるスートの階段は不可',()=>assert.equal(G.classify([card('S3','S',3),card('S4','S',4),card('H5','H',5)]),null));
test('場の同数より強い札',()=>assert.equal(G.beats([card('S9','S',9),card('H9','H',9)],{shape:{type:'set',count:2,value:7}},false,null),true));
test('革命で強弱反転',()=>assert.equal(G.beats([card('S5','S',5)],{shape:{type:'single',count:1,value:9}},true,null),true));
test('8切りを検知できるカード値',()=>assert.equal(G.classify([card('D8','D',8)]).value,8));
test('ジョーカーは単独で分類',()=>assert.equal(G.classify([card('JOKER1','J',16)]).value,16));

test('順位交換は最下位から大富豪へ2枚、3位から富豪へ1枚',()=>{
 const room={players:new Map([['a',{seat:0}],['b',{seat:1}],['c',{seat:2}],['d',{seat:3}]])};
 const g=G.start(room);g.roundOver=true;g.previousRanking=['a','b','c','d'];
 const n=G.beginNextRound(g,room);
 assert.deepEqual(n.pendingExchange.map(x=>[x.id,x.to,x.count]),[['d','a',2],['c','b',1]]);
});

test('各プレイヤーには自分の手札だけが渡る',()=>{
 const room={players:new Map([['a',{seat:0,name:'A',connected:true}],['b',{seat:1,name:'B',connected:true}],['c',{seat:2,name:'C',connected:true}],['d',{seat:3,name:'D',connected:true}]])};
 const g=G.start(room),a=G.clientState(g,room,'a'),b=G.clientState(g,room,'b');
 assert.equal(a.hand.length,14);assert.equal(b.hand.length,14);
 assert.equal(Object.hasOwn(a,'hands'),false);assert.equal(Object.hasOwn(a,'privateHands'),false);
 assert.notDeepEqual(a.hand,b.hand);
});
test('誤ったプレイヤーの手番操作は拒否される',()=>{
 const room={players:new Map([['a',{seat:0,name:'A',connected:true}],['b',{seat:1,name:'B',connected:true}],['c',{seat:2,name:'C',connected:true}],['d',{seat:3,name:'D',connected:true}]])};
 const g=G.start(room),starter=g.players[g.turn],other=g.players.find(x=>x!==starter);
 assert.throws(()=>G.action(g,room,other,{action:'pass'}),/手番/);
});
test('パスは場が空なら拒否される',()=>{
 const room={players:new Map([['a',{seat:0}],['b',{seat:1}],['c',{seat:2}],['d',{seat:3}]])};
 const g=G.start(room),starter=g.players[g.turn];
 assert.throws(()=>G.action(g,room,starter,{action:'pass'}),/パス/);
});


function fixture(){
 const room={players:new Map([['a',{seat:0,name:'A',connected:true}],['b',{seat:1,name:'B',connected:true}],['c',{seat:2,name:'C',connected:true}],['d',{seat:3,name:'D',connected:true}]])};
 const g=G.start(room);
 g.hands=new Map([['a',[card('S5','S',5),card('S7','S',7),card('H3','H',3),card('D4','D',4),card('S8','S',8),card('D10','D',10)]],['b',[card('H6','H',6)]],['c',[card('C6','C',6)]],['d',[card('D6','D',6)]]]);
 g.turn=0;g.history=['round started'];g.field=null;g.finished=[];g.roundOver=false;return {room,g};
}
test('5スキップは次の1人を飛ばす',()=>{const {room,g}=fixture();G.action(g,room,'a',{action:'play',cards:['S5']});assert.equal(g.turn,2)});
test('8切り後は場を流して同じプレイヤーに戻る',()=>{const {room,g}=fixture();G.action(g,room,'a',{action:'play',cards:['S8']});assert.equal(g.field,null);assert.equal(g.turn,0)});
test('7渡しは選んだカードを次のプレイヤーへ移す',()=>{const {room,g}=fixture();G.action(g,room,'a',{action:'play',cards:['S7'],transferCardId:'H3'});assert.equal(g.hands.get('a').some(c=>c.id==='H3'),false);assert.equal(g.hands.get('b').some(c=>c.id==='H3'),true)});
test('10捨ては10の枚数と同じカードを手札から除く',()=>{const {room,g}=fixture();G.action(g,room,'a',{action:'play',cards:['D10'],discardCardIds:['H3']});assert.equal(g.hands.get('a').some(c=>c.id==='H3'),false);assert.equal(g.hands.get('a').some(c=>c.id==='D10'),false)});
test('4枚階段でも革命が発生する',()=>{const {room,g}=fixture();g.hands.set('a',[card('S3','S',3),card('S4','S',4),card('S5','S',5),card('S6','S',6)]);G.action(g,room,'a',{action:'play',cards:['S3','S4','S5','S6']});assert.equal(g.revolution,true)});
test('順位交換のカード移動は双方の枚数を正しく更新する',()=>{const {room,g}=fixture();g.roundOver=true;g.previousRanking=['a','b','c','d'];const n=G.beginNextRound(g,room);const before=[...n.hands].map(([id,h])=>[id,h.length]);G.exchange(n,room,'d',n.hands.get('d').slice(0,2).map(c=>c.id));G.exchange(n,room,'c',n.hands.get('c').slice(0,1).map(c=>c.id));assert.equal(n.pendingExchange,null);assert.equal(n.hands.get('d').length,before.find(x=>x[0]==='d')[1]-2);assert.equal(n.hands.get('a').length,before.find(x=>x[0]==='a')[1]+2);assert.equal(n.hands.get('c').length,before.find(x=>x[0]==='c')[1]-1);assert.equal(n.hands.get('b').length,before.find(x=>x[0]==='b')[1]+1)});


test('最後の8を出して上がったプレイヤーを次の手番にしない',()=>{
 const {room,g}=fixture();
 g.hands.set('a',[card('S8','S',8)]);
 g.hands.set('b',[card('H6','H',6),card('D9','D',9)]);
 g.finished=['d'];
 G.action(g,room,'a',{action:'play',cards:['S8']});
 assert.equal(g.roundOver,false);
 assert.equal(g.players[g.turn],'b');
});
test('場の主が上がった後に全員パスしたら残りのプレイヤーへ手番を渡す',()=>{
 const {room,g}=fixture();
 g.hands.set('a',[card('S9','S',9)]);
 g.hands.set('b',[card('H6','H',6)]);
 g.hands.set('c',[card('C6','C',6)]);
 g.hands.set('d',[card('D6','D',6)]);
 g.finished=['a'];
 g.field={cards:[card('S8','S',8)],shape:{type:'single',count:1,value:8,suit:'S'},playerId:'a'};
 g.lastPlayer='a';g.turn=2;g.passes=new Set(['b']);
 G.action(g,room,'c',{action:'pass'});
 G.action(g,room,'d',{action:'pass'});
 assert.notEqual(g.players[g.turn],'a');
});


test('3人対戦では54枚を18枚ずつ配り切る',()=>{
 const room={players:new Map([['a',{seat:0,name:'A'}],['b',{seat:1,name:'B'}],['c',{seat:2,name:'C'}]])};
 const g=G.start(room);
 assert.deepEqual([...g.hands.values()].map(h=>h.length),[18,18,18]);
 assert.equal([...g.hands.values()].flat().length,54);
});
test('順位交換が完了するまでは次ラウンドのカード操作を拒否する',()=>{
 const {room,g}=fixture();
 g.roundOver=true;g.previousRanking=['a','b','c','d'];
 const next=G.beginNextRound(g,room);
 assert.ok(next.pendingExchange);
 const id=next.players[next.turn];
 assert.throws(()=>G.action(next,room,id,{action:'play',cards:[next.hands.get(id)[0].id]}),/順位交換/);
});
test('順位交換が完了したら通常のカード操作に戻れる',()=>{
 const {room,g}=fixture();
 g.roundOver=true;g.previousRanking=['a','b','c','d'];
 const next=G.beginNextRound(g,room);
 G.exchange(next,room,'d',next.hands.get('d').slice(0,2).map(c=>c.id));
 G.exchange(next,room,'c',next.hands.get('c').slice(0,1).map(c=>c.id));
 assert.equal(next.pendingExchange,null);
 const starter=next.players[next.turn];
 const cardId=next.hands.get(starter).find(c=>c.id==='D3')?.id || next.hands.get(starter)[0].id;
 const transferCardId=next.hands.get(starter).find(c=>c.id!==cardId)?.id;
 assert.doesNotThrow(()=>G.action(next,room,starter,{action:'play',cards:[cardId],transferCardId}));
});

test('手番プレイヤー切断時は接続中プレイヤーへ手番を移す',()=>{
 const {room,g}=fixture();
 const current=g.players[g.turn];
 room.players.get(current).connected=false;
 const skipped=G.skipDisconnectedTurns(g,room);
 assert.equal(skipped,1);
 assert.equal(room.players.get(g.players[g.turn]).connected,true);
 assert.match(g.history.at(-1),/通信切断のため手番をスキップ/);
});
test('切断席が連続している場合は接続中の次席までスキップする',()=>{
 const {room,g}=fixture();
 const first=g.players[g.turn],second=g.players[(g.turn+1)%4];
 room.players.get(first).connected=false;
 room.players.get(second).connected=false;
 const skipped=G.skipDisconnectedTurns(g,room);
 assert.equal(skipped,2);
 assert.equal(room.players.get(g.players[g.turn]).connected,true);
});
test('全員切断中なら手番を壊さず復帰を待つ',()=>{
 const {room,g}=fixture();
 for(const p of room.players.values())p.connected=false;
 const oldTurn=g.turn;
 assert.equal(G.skipDisconnectedTurns(g,room),0);
 assert.equal(g.turn,oldTurn);
});

test('順位交換カードを一度提出した後は差し替えられない',()=>{
 const {room,g}=fixture();
 g.roundOver=true;g.previousRanking=['a','b','c','d'];
 const next=G.beginNextRound(g,room);
 const bottom=next.pendingExchange.find(x=>x.count===2);
 const picked=next.hands.get(bottom.id).slice(0,2).map(c=>c.id);
 G.exchange(next,room,bottom.id,picked);
 assert.throws(()=>G.exchange(next,room,bottom.id,next.hands.get(bottom.id).slice(2,4).map(c=>c.id)),/提出済み/);
 assert.deepEqual(bottom.cards,picked);
});

test('順位ポイントは1位+2、2位+1、3位0、4位-1で次ラウンドへ累積する',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const game=G.start(room);
 game.roundOver=true;
 game.previousRanking=['b','a','d','c'];
 game.finished=game.previousRanking.slice();
 const next=G.beginNextRound(game,room);
 assert.equal(next.points.get('b'),2);
 assert.equal(next.points.get('a'),1);
 assert.equal(next.points.get('d'),0);
 assert.equal(next.points.get('c'),-1);
 assert.equal(next.roundPoints.get('b'),2);
 assert.equal(next.roundPoints.get('c'),-1);
 const state=G.publicState(next,room);
 assert.deepEqual(state.players.map(p=>p.score),[1,2,-1,0]);
});
test('2ラウンド目以降も累計ポイントを保持して今回分だけ加算する',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const first=G.start(room);first.roundOver=true;first.previousRanking=['a','b','c','d'];
 const second=G.beginNextRound(first,room);
 second.roundOver=true;second.previousRanking=['d','c','b','a'];
 const third=G.beginNextRound(second,room);
 assert.equal(third.points.get('a'),1);
 assert.equal(third.points.get('b'),1);
 assert.equal(third.points.get('c'),1);
 assert.equal(third.points.get('d'),1);
});


test('順位交換は両者の提出完了後にだけカードを移動し、手札枚数を維持する',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const game=G.start(room);game.roundOver=true;game.previousRanking=['a','b','c','d'];
 const next=G.beginNextRound(game,room);
 const bottom=next.pendingExchange.find(x=>x.count===2);
 const third=next.pendingExchange.find(x=>x.count===1);
 const bottomCards=next.hands.get(bottom.id).slice(0,2).map(c=>c.id);
 const thirdCards=next.hands.get(third.id).slice(0,1).map(c=>c.id);
 const beforeBottom=next.hands.get(bottom.id).length;
 const beforeThird=next.hands.get(third.id).length;
 const beforeTop=next.hands.get('a').length;
 const beforeSecond=next.hands.get('b').length;
 G.exchange(next,room,bottom.id,bottomCards);
 assert.ok(next.pendingExchange,'片方だけの提出では交換を確定しない');
 assert.equal(next.hands.get(bottom.id).length,beforeBottom);
 G.exchange(next,room,third.id,thirdCards);
 assert.equal(next.pendingExchange,null);
 assert.equal(next.hands.get(bottom.id).length,beforeBottom-2);
 assert.equal(next.hands.get('a').length,beforeTop+2);
 assert.equal(next.hands.get(third.id).length,beforeThird-1);
 assert.equal(next.hands.get('b').length,beforeSecond+1);
 assert.ok(bottomCards.every(id=>next.hands.get('a').some(c=>c.id===id)));
 assert.ok(thirdCards.every(id=>next.hands.get('b').some(c=>c.id===id)));
 assert.equal(next.players.reduce((sum,id)=>sum+next.hands.get(id).length,0),54);
});

test('順位交換は指定枚数以外・重複カードを拒否する',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const game=G.start(room);game.roundOver=true;game.previousRanking=['a','b','c','d'];
 const next=G.beginNextRound(game,room);
 const bottom=next.pendingExchange.find(x=>x.count===2);
 const hand=next.hands.get(bottom.id);
 assert.throws(()=>G.exchange(next,room,bottom.id,[hand[0].id]),/枚数/);
 assert.throws(()=>G.exchange(next,room,bottom.id,[hand[0].id,hand[0].id]),/不正/);
});

test('3人対局では順位交換を発生させない',()=>{
 const room={players:new Map(['a','b','c'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const game=G.start(room);game.roundOver=true;game.previousRanking=['a','b','c'];
 const next=G.beginNextRound(game,room);
 assert.equal(next.pendingExchange,null);
});


test('切断中のプレイヤーを飛ばしても手番は接続中の未終了者に止まる',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const game=G.start(room);
 const disconnected=game.players[game.turn];
 room.players.get(disconnected).connected=false;
 const skipped=G.skipDisconnectedTurns(game,room);
 assert.ok(skipped>=1);
 assert.equal(room.players.get(game.players[game.turn]).connected,true);
 assert.equal(game.finished.includes(game.players[game.turn]),false);
});


test('7渡しの対象がすでに上がっている場合は次の未終了者へ渡す',()=>{
 const {room,g}=fixture();
 g.hands.set('a',[card('S7','S',7),card('H3','H',3)]);
 g.hands.set('b',[card('H6','H',6)]);
 g.hands.set('c',[card('C6','C',6)]);
 g.hands.set('d',[card('D6','D',6)]);
 g.finished=['b'];
 G.action(g,room,'a',{action:'play',cards:['S7'],transferCardId:'H3'});
 assert.equal(g.hands.get('b').some(c=>c.id==='H3'),false);
 assert.equal(g.hands.get('c').some(c=>c.id==='H3'),true);
 assert.equal(g.hands.get('a').some(c=>c.id==='H3'),false);
});
test('7渡しで不正なカードを指定しても手札・場・手番を変更しない',()=>{
 const {room,g}=fixture();
 const before=g.hands.get('a').map(c=>c.id);
 const turn=g.turn,field=g.field;
 assert.throws(()=>G.action(g,room,'a',{action:'play',cards:['S7'],transferCardId:'NOT-IN-HAND'}),/手札/);
 assert.deepEqual(g.hands.get('a').map(c=>c.id),before);
 assert.equal(g.turn,turn);
 assert.equal(g.field,field);
});
test('10捨てで重複指定や10本体の指定を拒否し状態を保つ',()=>{
 const {room,g}=fixture();
 const before=g.hands.get('a').map(c=>c.id);
 assert.throws(()=>G.action(g,room,'a',{action:'play',cards:['D10'],discardCardIds:['H3','H3']}),/枚数|選択/);
 assert.throws(()=>G.action(g,room,'a',{action:'play',cards:['D10'],discardCardIds:['D10']}),/選択/);
 assert.deepEqual(g.hands.get('a').map(c=>c.id),before);
 assert.equal(g.field,null);
});
test('パスが全員分そろうと場・パス履歴・縛りを解除して最後のプレイヤーへ戻る',()=>{
 const {room,g}=fixture();
 g.field={cards:[card('S9','S',9)],shape:{type:'single',count:1,value:9,suit:'S'},playerId:'a'};
 g.lastPlayer='a';g.turn=1;g.suitLock='S';g.elevenBack=true;
 G.action(g,room,'b',{action:'pass'});
 G.action(g,room,'c',{action:'pass'});
 G.action(g,room,'d',{action:'pass'});
 assert.equal(g.field,null);
 assert.equal(g.passes.size,0);
 assert.equal(g.suitLock,null);
 assert.equal(g.elevenBack,false);
 assert.equal(g.players[g.turn],'a');
});


test('4人対局を自動進行させると特殊効果を含めて4順位で終了する',()=>{
 for(let trial=0;trial<40;trial++){
  const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
  const g=G.start(room);let steps=0;
  while(!g.roundOver&&steps++<5000){
   const id=g.players[g.turn],hand=g.hands.get(id);
   const candidates=hand.filter(c=>{
    return !g.field||G.beats([c],g.field,g.revolution!==g.elevenBack,g.suitLock);
   }).sort((a,b)=>a.value-b.value);
   if(!g.field&&g.history.length===0){
    const starter=hand.find(c=>c.id==='D3');
    assert.ok(starter);
    G.action(g,room,id,{action:'play',cards:['D3']});
   }else if(candidates.length){
    const c=candidates[0],remaining=hand.filter(x=>x.id!==c.id);
    const msg={action:'play',cards:[c.id]};
    if(c.value===7&&remaining.length)msg.transferCardId=remaining[0].id;
    if(c.value===10&&remaining.length)msg.discardCardIds=[remaining[0].id];
    G.action(g,room,id,msg);
   }else if(g.field){
    G.action(g,room,id,{action:'pass'});
   }else{
    // No legal play on an empty field should not occur: a single card always classifies.
    assert.fail('場が空なのに出せるカードがない');
   }
   const total=[...g.hands.values()].reduce((n,h)=>n+h.length,0);
   assert.ok(total<=54);
  }
  assert.ok(g.roundOver,`trial ${trial} did not finish in ${steps} steps`);
  assert.equal(g.finished.length,4);
  assert.equal(new Set(g.finished).size,4);
  assert.deepEqual([...g.finished].sort(),['a','b','c','d']);
 }
});


test('最後の1枚が7または10でも効果カードで上がれる',()=>{
 for(const special of [7,10]){
  const {room,g}=fixture();
  g.hands.set('a',[card('S'+special,'S',special)]);
  g.hands.set('b',[card('H6','H',6)]);
  g.hands.set('c',[card('C6','C',6)]);
  g.hands.set('d',[card('D6','D',6)]);
  const msg={action:'play',cards:['S'+special]};
  assert.doesNotThrow(()=>G.action(g,room,'a',msg));
  assert.equal(g.finished.includes('a'),true);
 }
});


test('複数ラウンドを連続進行し順位交換と累計ポイントを維持する',()=>{
 const room={players:new Map([['a',{seat:0,name:'A',connected:true}],['b',{seat:1,name:'B',connected:true}],['c',{seat:2,name:'C',connected:true}],['d',{seat:3,name:'D',connected:true}]])};
 let g=G.start(room);
 const playRound=(game,roundNo)=>{
  let steps=0;
  while(!game.roundOver&&steps++<5000){
   const id=game.players[game.turn],hand=game.hands.get(id);
   const candidates=hand.filter(c=>!game.field||G.beats([c],game.field,game.revolution!==game.elevenBack,game.suitLock)).sort((a,b)=>a.value-b.value);
   if(!game.field&&game.history.length===0&&hand.some(c=>c.id==='D3')){G.action(game,room,id,{action:'play',cards:['D3']});}
   else if(candidates.length){
    const c=candidates[0],remaining=hand.filter(x=>x.id!==c.id),m={action:'play',cards:[c.id]};
    if(c.value===7&&remaining.length)m.transferCardId=remaining[0].id;
    if(c.value===10&&remaining.length)m.discardCardIds=[remaining[0].id];
    G.action(game,room,id,m);
   }else if(game.field)G.action(game,room,id,{action:'pass'});
   else assert.fail(`round ${roundNo}: empty field with no legal single`);
  }
  assert.ok(game.roundOver,`round ${roundNo} timed out`);
  assert.equal(new Set(game.finished).size,4);
 };
 for(let round=1;round<=4;round++){
  playRound(g,round);
  const ranked=g.finished.slice();
  const expectedPoints=new Map(g.players.map(id=>[id,(g.points.get(id)||0)+([2,1,0,-1][ranked.indexOf(id)])]));
  const next=G.beginNextRound(g,room);
  assert.equal(next.round,round+1);
  assert.deepEqual([...next.points], [...expectedPoints]);
  if(next.pendingExchange){
   for(const spec of next.pendingExchange){
    const hand=next.hands.get(spec.id);
    G.exchange(next,room,spec.id,hand.slice(0,spec.count).map(c=>c.id));
   }
   assert.equal(next.pendingExchange,null);
  }
  const allCards=[...next.hands.values()].flat();
  assert.equal(allCards.length,54,`round ${round}: 交換後の総枚数`);
  assert.equal(new Set(allCards.map(c=>c.id)).size,54,`round ${round}: カード重複・消失`);
  assert.deepEqual(new Set(allCards.map(c=>c.id)),new Set(G.deck().map(c=>c.id)),`round ${round}: 54枚のデッキ構成`);
  g=next;
 }
});


test('4人対局の配札は全54枚を重複なく配り、各人の枚数差は最大1枚',()=>{
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 for(let trial=0;trial<30;trial++){
  const g=G.start(room),hands=[...g.hands.values()];
  const cards=hands.flat();
  assert.equal(cards.length,54);
  assert.equal(new Set(cards.map(c=>c.id)).size,54);
  assert.deepEqual(new Set(cards.map(c=>c.id)),new Set(G.deck().map(c=>c.id)));
  const counts=hands.map(h=>h.length);
  assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 }
});


test('複数のランダム配札系列で3ラウンド連続対局と順位交換を検証する',()=>{
 for(let series=0;series<8;series++){
  const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
  let g=G.start(room);
  for(let round=1;round<=3;round++){
   let steps=0;
   while(!g.roundOver&&steps++<6000){
    const id=g.players[g.turn],hand=g.hands.get(id);
    const candidates=hand.filter(c=>!g.field||G.beats([c],g.field,g.revolution!==g.elevenBack,g.suitLock)).sort((a,b)=>a.value-b.value);
    if(!g.field&&g.history.length===0&&hand.some(c=>c.id==='D3')) G.action(g,room,id,{action:'play',cards:['D3']});
    else if(candidates.length){
     const c=candidates[0],remaining=hand.filter(x=>x.id!==c.id),msg={action:'play',cards:[c.id]};
     if(c.value===7&&remaining.length)msg.transferCardId=remaining[0].id;
     if(c.value===10&&remaining.length)msg.discardCardIds=[remaining[0].id];
     G.action(g,room,id,msg);
    }else if(g.field) G.action(g,room,id,{action:'pass'});
    else assert.fail(`series ${series}, round ${round}: empty field with no legal card`);
   }
   assert.ok(g.roundOver,`series ${series}, round ${round}: timed out`);
   assert.equal(new Set(g.finished).size,4);
   const previousPoints=new Map(g.points);
   const ranked=g.finished.slice();
   const next=G.beginNextRound(g,room);
   for(const id of next.players){
    const expected=(previousPoints.get(id)||0)+[2,1,0,-1][ranked.indexOf(id)];
    assert.equal(next.points.get(id),expected);
   }
   if(next.pendingExchange){
    for(const offer of next.pendingExchange){
     const ids=next.hands.get(offer.id).slice(0,offer.count).map(c=>c.id);
     G.exchange(next,room,offer.id,ids);
    }
   }
   assert.equal(next.pendingExchange,null);
   const cards=[...next.hands.values()].flat();
   assert.equal(cards.length,54);
   assert.equal(new Set(cards.map(c=>c.id)).size,54);
   g=next;
  }
 }
});


test('スート縛り中は異なるスートの階段を拒否し同じスートだけを許可する',()=>{
 const {room,g}=fixture();
 g.hands.set('c',[card('H7','H',7),card('H8','H',8),card('H9','H',9),card('S9b','S',9),card('S10b','S',10),card('S11b','S',11)]);
 g.field={cards:[card('S3','S',3),card('S4','S',4),card('S5','S',5)],shape:{type:'stairs',count:3,value:5,suit:'S'},playerId:'b'};
 g.suitLock='S';
 g.lastPlayer='b';
 g.turn=g.players.indexOf('c');
 assert.throws(()=>G.action(g,room,'c',{action:'play',cards:['H7','H8','H9']}),/強い組み合わせ/);
 assert.equal(g.suitLock,'S');
 G.action(g,room,'c',{action:'play',cards:['S9b','S10b','S11b'],discardCardIds:['H7']});
 assert.equal(g.field.shape.type,'stairs');
 assert.equal(g.suitLock,'S');
});

test('Jバックは発動し、場が流れると解除される',()=>{
 const {room,g}=fixture();
 g.hands.set('a',[card('S11','S',11),card('S3','S',3)]);
 g.hands.set('b',[card('H12','H',12)]);
 g.hands.set('c',[card('C12','C',12)]);
 g.hands.set('d',[card('D12','D',12)]);
 G.action(g,room,'a',{action:'play',cards:['S11']});
 assert.equal(g.elevenBack,true);
 G.action(g,room,'b',{action:'pass'});
 G.action(g,room,'c',{action:'pass'});
 G.action(g,room,'d',{action:'pass'});
 assert.equal(g.elevenBack,false);
 assert.equal(g.players[g.turn],'a');
});

test('ジョーカーは縛りのない単札の場で2より強いが、複数枚セットには出せない',()=>{
 const joker=card('JOKER1','J',16), two=card('S2','S',2);
 assert.equal(G.beats([joker],{shape:{type:'single',count:1,value:2,suit:'S'}},false,null),true);
 assert.equal(G.beats([joker],{shape:{type:'set',count:2,value:2,suit:null}},false,null),false);
});

test('複数の10を同時に出した場合は同じ枚数を捨てる必要がある',()=>{
 const {room,g}=fixture();
 g.hands.set('a',[card('D10','D',10),card('H10','H',10),card('C3','C',3),card('C4','C',4)]);
 assert.throws(()=>G.action(g,room,'a',{action:'play',cards:['D10','H10'],discardCardIds:['C3']}),/枚数/);
 assert.equal(g.hands.get('a').length,4);
 G.action(g,room,'a',{action:'play',cards:['D10','H10'],discardCardIds:['C3','C4']});
 assert.equal(g.hands.get('a').length,0);
 assert.equal(g.roundOver,false);
});

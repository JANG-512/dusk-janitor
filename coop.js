// One private, host-authoritative co-op channel. No lobby enumeration.
const SweepRoom = (() => {
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const prefix='ssaks-v21-';
  let peer, channel, timer, heartbeat, generation=0;
  function close(){
    generation++;clearTimeout(timer);clearInterval(heartbeat);
    const old=peer;peer=null;channel=null;
    if(old)old.destroy();
  }
  function open(code, hooks){
    close();
    const gen=generation;
    const hosting=!code;
    if(hosting)code=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%32]).join('');
    const fail=msg=>{if(gen===generation){close();hooks.end(msg);}};
    try{peer=hosting?new Peer(prefix+code):new Peer();}catch{fail('이 브라우저에서 협동 연결을 열 수 없습니다.');return;}
    timer=setTimeout(()=>fail('연결 시간이 초과됐습니다. 코드를 확인하고 다시 시도하세요.'),18000);
    function attach(conn){
      if(gen!==generation || channel || conn.label!=='ssaks-duo'){conn.close();return;}
      channel=conn;
      let lastPacket=performance.now();
      conn.on('open',()=>{
        if(gen!==generation)return;
        clearTimeout(timer);
        lastPacket=performance.now();
        heartbeat=setInterval(()=>{
          if(performance.now()-lastPacket>9000) fail('협동 연결이 끊겼습니다.');
          else if(conn.open) conn.send({kind:'ping'});
        },1500);
        hooks.ready();
      });
      conn.on('data',data=>{
        if(gen!==generation || !data || typeof data!=='object') return;
        lastPacket=performance.now();
        if(data.kind!=='ping') hooks.data(data);
      });
      conn.on('close',()=>fail('상대가 방을 나갔습니다.'));
      conn.on('error',()=>fail('협동 연결이 끊겼습니다.'));
    }
    peer.on('error',err=>fail(err.type==='peer-unavailable'?'해당 코드의 방을 찾을 수 없습니다.':'방 연결 실패 · 네트워크를 확인하고 다시 시도하세요.'));
    peer.on('disconnected',()=>{if(!channel?.open)fail('방 연결이 끊겼습니다.');});
    peer.on('connection',conn=>{if(hosting)attach(conn);else conn.close();});
    peer.on('open',()=>{
      if(gen!==generation)return;
      if(hosting){clearTimeout(timer);hooks.code(code);}
      else attach(peer.connect(prefix+code,{label:'ssaks-duo',reliable:true,serialization:'json'}));
    });
  }
  return {open,close,send(data){if(channel?.open)channel.send(data);},connected:()=>!!channel?.open};
})();

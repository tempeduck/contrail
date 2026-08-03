(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.WallTakeover=api;
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const order={emergency:0,followed:1,watchlist:2,priority_category:3,proximity:4};
  const keyOf=ac=>ac?.selection_key||(/^[0-9a-f]{6}$/i.test(ac?.hex||'')?`icao:${String(ac.hex).toLowerCase()}`:`flight:${ac?.flight||ac?.registration||''}`);
  const eventKey=row=>`${row.trigger.type}:${keyOf(row.aircraft)}`;
  function flatten(candidates,config,cooldowns,now){
    const rows=[];
    for(const candidate of candidates||[])for(const trigger of candidate.triggers||[]){
      const rule=config?.rules?.[trigger.type];
      const row={aircraft:candidate.aircraft,trigger:{type:trigger.type,priority:Number(trigger.priority)||0},rule};
      if(rule?.enabled&&(cooldowns.get(eventKey(row))||0)<=now)rows.push(row);
    }
    return rows.sort((a,b)=>b.trigger.priority-a.trigger.priority||(order[a.trigger.type]??99)-(order[b.trigger.type]??99)||keyOf(a.aircraft).localeCompare(keyOf(b.aircraft)));
  }
  function create(){
    let context=null,active=null,cooldowns=new Map();
    function finish(now){
      if(!active)return;
      cooldowns.set(eventKey(active),now+(Number(active.rule.cooldown_seconds)||0)*1000);
      active=null;
    }
    function reconcile(candidates,config,nextContext,nowValue){
      const now=Number.isFinite(nowValue)?nowValue:(typeof performance!=='undefined'?performance.now():Date.now());
      if(context!==nextContext){context=nextContext;active=null;cooldowns=new Map()}
      for(const [key,until] of cooldowns)if(until<=now)cooldowns.delete(key);
      if(!config?.enabled){active=null;return {state:'normal',active:null,transition:'disabled'}}
      const incoming=flatten(candidates,config,cooldowns,now);
      let transition='none';
      if(active){
        const current=incoming.find(row=>eventKey(row)===eventKey(active));
        if(!current){finish(now);transition='departed'}
        else if(now-active.started_at>=(Number(active.rule.duration_seconds)||0)*1000){finish(now);transition='expired'}
        else{
          active={...active,aircraft:current.aircraft};
          const challenger=incoming.find(row=>row.trigger.priority>active.trigger.priority);
          if(challenger){finish(now);active={...challenger,started_at:now};transition='preempted'}
        }
      }
      if(!active){
        const next=flatten(candidates,config,cooldowns,now)[0];
        if(next){active={...next,started_at:now};if(transition==='none')transition='started'}
      }
      return {state:active?'active':cooldowns.size?'cooldown':'normal',active:active?{aircraft:active.aircraft,trigger:active.trigger,started_at:active.started_at}:null,transition};
    }
    function reset(){context=null;active=null;cooldowns=new Map()}
    return {reconcile,reset};
  }
  return {create,keyOf};
});

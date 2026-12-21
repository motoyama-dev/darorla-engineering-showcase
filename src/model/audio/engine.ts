type Envelope = { from:number; to:number; start:number; end:number };
export function envelopeAt(env: Envelope,t:number) {
  return t>=env.end?env.to:t<=env.start?env.from:env.from+(env.to-env.from)*(t-env.start)/(env.end-env.start);
}
function change(param:AudioParam, value:number, time:number, duration:number, previous:Envelope):Envelope {
  const from=envelopeAt(previous,time);
  param.cancelScheduledValues(time);param.setValueAtTime(from,time);param.linearRampToValueAtTime(value,time+duration);
  return {from,to:value,start:time,end:time+duration};
}
const flat = (value:number):Envelope=>({from:value,to:value,start:0,end:0});

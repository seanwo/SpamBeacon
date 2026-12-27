import {clearTimeout as cancelTimer} from 'node:timers';

// Dispose outstanding feedback timers with the simulated window. Tests that
// advance a fake clock or check delivery pacing still control their own timers.
export function trackWindowTimers(t){
  const schedule=global.setTimeout,timers=new Set();
  t.mock.method(global,'setTimeout',(...args)=>{
    const timer=schedule(...args);
    timers.add(timer);
    return timer;
  });
  t.after(()=>{for(const timer of timers)cancelTimer(timer)});
}

export {setImmediate as settle} from 'node:timers/promises';

// Only accelerate delivery pacing. Notification timers keep their own clock.
// Return the spy so pacing tests can verify every scheduled delay.
export function mockBatchWait(t,wait){
  const schedule=global.setTimeout;
  return t.mock.method(global,'setTimeout',(fn,ms,...args)=>
    ms===1000?wait(fn,...args):schedule(fn,ms,...args));
}

export function skipBatchWait(t){
  return mockBatchWait(t,setImmediate);
}

// Pause a mock at the exact call under test until the test releases it.
export function pendingCall(){
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  return {
    started:started.promise,
    invoke(){started.resolve();return finish.promise},
    resolve:finish.resolve
  };
}

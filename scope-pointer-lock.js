/**
 * Native desktop pointer capture for one telescope element. Only fresh trusted
 * desktop input calls requestPointerLock; failures never get retried here.
 */
export function createScopePointerLock(element,{eligible=()=>true,onChange=()=>{}}={}){
  const doc=element?.ownerDocument;
  if(!doc)throw new TypeError('Scope pointer lock needs an element with an owner document');
  const view=doc.defaultView??globalThis;
  const now=()=>view.performance?.now?.()??globalThis.performance.now();
  const supported=typeof element.requestPointerLock==='function'&&typeof doc.exitPointerLock==='function';
  const owner=()=>doc.pointerLockElement===element;
  const canOwn=()=>element.ownerDocument===doc&&element.isConnected!==false&&!doc.hidden&&doc.hasFocus?.()!==false&&eligible();
  let state='free',attempt=null,awaitingExit=false,disposed=false,escapeUntil=0;

  function report(next){
    if(next===state)return;
    state=next;
    if(!disposed)onChange(next);
  }
  function detachDocument(){
    if(!disposed||attempt)return;
    doc.removeEventListener('pointerlockchange',changed);
    doc.removeEventListener('pointerlockerror',failedEvent);
  }
  function complete(current){
    if(current!==attempt)return;
    if(current.timer!==null)view.clearTimeout(current.timer);
    attempt=null;
    detachDocument();
  }
  function leaveOwned(){
    if(!owner()||awaitingExit)return;
    awaitingExit=true;
    try{doc.exitPointerLock();}catch{awaitingExit=false;}
  }
  function changed(){
    if(owner()){
      const accept=!disposed&&!awaitingExit&&canOwn()&&(attempt?.wanted||state==='locked');
      if(attempt)complete(attempt);
      if(accept){
        escapeUntil=0;
        report('locked');
      }else{
        leaveOwned();
        report('free');
      }
    }else{
      const browserReleased=state==='locked'&&!awaitingExit;
      awaitingExit=false;
      if(browserReleased)escapeUntil=now()+180;
      if(state==='locked')report('free');
    }
  }
  function failed(current=attempt){
    if(current&&current===attempt){
      const fallback=current.wanted&&canOwn();
      complete(current);
      report(fallback?'fallback':'free');
    }
  }
  function failedEvent(){
    // Promise-native browsers identify the relevant request in its rejection callback.
    // An old document error must not cancel a newer Promise request.
    if(attempt?.kind==='legacy')failed(attempt);
    else if(attempt?.kind==='starting')attempt.earlyError=true;
  }
  function desktopGesture(event){
    if(!event?.isTrusted||event.repeat||event.isPrimary===false||event.pointerType==='touch'||event.pointerType==='pen'||
      event.sourceCapabilities?.firesTouchEvents===true)return false;
    if(event.type==='keydown')return event.code==='KeyE'&&!event.altKey&&!event.ctrlKey&&!event.metaKey;
    if(event.type==='pointerdown')return event.pointerType==='mouse'&&event.button===0;
    return event.type==='click'&&(event.pointerType==='mouse'||!event.pointerType)&&event.button===0;
  }
  function request(event){
    if(disposed||!desktopGesture(event)||!canOwn()||attempt||awaitingExit||doc.pointerLockElement||
      view.navigator?.userActivation?.isActive===false)return false;
    escapeUntil=0;
    if(!supported){report('fallback');return false;}
    const current={wanted:true,timer:null,kind:'starting',earlyError:false};
    attempt=current;
    try{
      // Do not defer across an await and do not ask for raw/unadjusted movement.
      const native=element.requestPointerLock();
      current.kind=native&&typeof native.then==='function'?'promise':'legacy';
      if(current.earlyError&&current.kind==='legacy')failed(current);
      if(current===attempt){
        current.timer=view.setTimeout(()=>{
          if(current!==attempt)return;
          if(owner())changed();else failed(current);
        },1400);
        report('pending');
      }
      if(current.kind==='promise'){
        Promise.resolve(native).then(()=>{
          if(owner()&&(current===attempt||disposed||!canOwn()))changed();
        },()=>failed(current));
      }
    }catch{failed(current);}
    return true;
  }
  function release(){
    escapeUntil=0;
    if(attempt)attempt.wanted=false;
    leaveOwned();
    report('free');
  }
  function consumeEscape(event){
    if(event?.code!=='Escape'||!event.isTrusted)return false;
    if(owner()||state==='locked'||attempt?.wanted){
      release();
      return true;
    }
    // Chromium can send change before the keydown for the same native Escape.
    if(now()<escapeUntil){escapeUntil=0;return true;}
    return false;
  }
  function keyUp(event){if(event.isTrusted&&event.code==='Escape')escapeUntil=0;}
  function hidden(){if(doc.hidden)release();}
  function dispose(){
    if(disposed)return;
    disposed=true;release();
    doc.removeEventListener('visibilitychange',hidden);
    view.removeEventListener?.('blur',release);
    view.removeEventListener?.('pagehide',release);
    view.removeEventListener?.('keyup',keyUp);
    detachDocument();
  }
  doc.addEventListener('pointerlockchange',changed);
  doc.addEventListener('pointerlockerror',failedEvent);
  doc.addEventListener('visibilitychange',hidden);
  view.addEventListener?.('blur',release);
  view.addEventListener?.('pagehide',release);
  view.addEventListener?.('keyup',keyUp);
  return Object.freeze({
    request,release,consumeEscape,dispose,supported,
    get state(){return state;},
    get locked(){return state==='locked'&&owner()&&canOwn();},
  });
}


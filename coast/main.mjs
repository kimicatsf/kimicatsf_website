import { Circuit } from './core/ground.mjs';
import { Controls } from './controls.mjs';
import { challenge } from './core/tape.mjs';
import { Desk } from './core/desk.mjs';
import { data,stageAsk,deskHelp,setUpDesk,movePoint,cycleData,dataAction } from './ui/data.mjs';
import { Journal,storage } from './saves.mjs';
import { tune,preferences,advance,cycles,SEATS,CAMERA_NAMES } from './core/options.mjs';
import { conditions } from './view/weather.mjs';
import { binary } from './view/media.mjs';
import { Stereo } from './sound/stereo.mjs';
import { Navigation } from './ui/nav.mjs';
import { diagram } from './ui/map.mjs';
import { home,sizeButton,muteButton,canExpand,isFull,skyControl,homeHints } from './ui/home.mjs';
import {items,itemAction,fly} from './ui/items.mjs';
import {manual,inputs,meters} from './ui/manual.mjs';
import {hardware,WheelSetup,loadSetup} from './ui/hardware.mjs';
import { about } from './ui/about.mjs';
import { stroke } from './ui/sill.mjs';
import { settings,settingsAction,slide } from './ui/settings.mjs';
import { pounce,PitGame } from './ui/pounce.mjs';
import { PawRecord } from './pit/trial.mjs';
import { garage,garageAction,lookAt,swatch } from './ui/garage.mjs';
import { Turntable } from './ui/turntable.mjs';
import { atlas,atlasAction,prepareRuns } from './ui/atlas.mjs';
import { events,eventAction,cycleRival,select,target,rivals } from './ui/events.mjs';
import { prepare,lost,pause,check } from './ui/sessions.mjs';
import {reel,setUpReel,cycleReel,reelAction} from './ui/reel.mjs';
import { cards,Cards,acceptCards } from './ui/cards.mjs';
import { photo,Lab } from './ui/photo.mjs';
import { Album } from './core/sights.mjs';
import { postcard,preparePost,postAction,turnPage } from './ui/mail.mjs';
import { rally,openBook,routeAction } from './ui/rally.mjs';
import { finder,Viewfinder } from './ui/finder.mjs';
import { finish,resultAction } from './ui/podium.mjs';

import { MOMENTS,momentAt } from './core/moments.mjs';
import { moments,loadingMoment } from './ui/moments.mjs';
import { bookMoment,startMoment,retryMoment } from './moments.mjs';

import { clips,ClipEditor } from './ui/clips.mjs';

const scenes={items,pounce,postcard,clips,moments,'moment-load':loadingMoment,home,rally,finder,about,hardware,events,data,cards,photo,replay:reel,practice:stageAsk,'read-desk':deskHelp,garage,settings,controls:manual,inputs,nine:atlas,course:atlas,prepare,lost,paused:pause,results:finish,quit:check,restart:check,recover:check};
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const fade=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const prefKey='kimi.coast.settings.1';
const media={1:'sunny',2:'kiki',7:'oscar'};
const runKey=(id,wet)=>id+(wet?'-wet':'');
function prefs(){
  let data;
  try{data=JSON.parse(storage()?.getItem(prefKey)||'{}')}catch{data=null}
  return preferences(data,matchMedia('(prefers-reduced-motion: reduce)').matches);
}

class Game{
  get album(){
    return this.folio??=new Album(this.journal.local);
  }
  constructor(){
    this.dom=Object.fromEntries([...document.querySelectorAll('[id]')].map(el=>[el.id,el]));
    this.p=prefs();
    this.journal=new Journal();
    this.paws=new PawRecord(this.journal.local);
    this.road=new Circuit();
    this.map=diagram(this.road);
    this.library=new Map();
    this.audio=new Stereo(()=>this.toast('Sound is unavailable on this device.'));
    this.audio.set(this.p.volume,this.p.muted);
    this.mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;
    this.device=this.mobile?'touch':'keys';
    this.studio=new Turntable(this);
    this.nav=new Navigation(this,this.dom.surface);
    this.controls=new Controls(this.dom.driving,{
      action:name=>this.live()?this.act(name):this.nav.move(name),
      live:()=>this.live(),
      armed:()=>this.scene==='race'&&!!this.session?.race.items,
      device:kind=>this.deviceChanged(kind)
    });
    this.controls.wheel.assign(loadSetup());
    this.controls.bindPanel(this.dom.surface);
    this.dom.driving.addEventListener('click',e=>{
      const a=e.target.closest('[data-act]');
      if(a&&this.scene==='race')this.act(a.dataset.act,a);
    });
    this.stack=[];
    this.mode='sprint';
    this.event='sprint';
    this.scene='home';
    this.paint=this.journal.scheme;
    this.look=0;
    this.samples=[];
    this.load=0;
    this.turn=0;
    this.starting=false;
    this.locked=false;
    this.failed=false;
    this.mobileData=!!navigator.connection?.saveData;
    this.bind();
    acceptCards(this);
    this.enter('home');
    this.animate=ms=>{this.step(ms);this.frame=requestAnimationFrame(this.animate)};
    this.frame=requestAnimationFrame(this.animate);
    const ticket=momentAt(location.hash);
    if(ticket){
      this.open('moments');
      bookMoment(this,ticket.reel,ticket.frame);
    }else if(!this.mobileData)this.loadWorld();
  }
  live(){return this.scene==='race'||this.scene==='inputs'}
  bind(){
    const {dom}=this;
    const hidden=()=>{
      if(this.scene==='race')this.pause();
      if(this.scene==='replay')this.review.play(false);
      this.pit?.pause();
      this.audio.hide();
      this.studio.clear();
      this.controls.clear();
    };
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)hidden();
      else this.refresh();
    });
    window.addEventListener('blur',()=>{
      if(this.scene==='race')this.pause();
      if(this.scene==='replay')this.review.play(false);
      this.pit?.pause();
      this.audio.pause();
    });
    window.addEventListener('pagehide',hidden);
    const size=()=>this.updateButton('full',sizeButton());
    document.addEventListener('fullscreenchange',size);
    document.addEventListener('webkitfullscreenchange',size);
    dom.view.addEventListener('webglcontextlost',e=>{
      e.preventDefault();
      this.failure('Graphics interrupted','The browser released the graphics memory. Try Lite to use less memory.');
    });
    this.resize=new ResizeObserver(()=>this.refresh());
    this.resize.observe(dom.game);
    dom.surface.addEventListener('pointermove',e=>{
      if(e.pointerType!=='mouse'||!this.drive||this.p.reduced||this.session)return;
      const {exhibit}=this.drive;
      exhibit.cursor(e.clientX/dom.game.clientWidth,e.clientY/dom.game.clientHeight);
      this.drive.requested=performance.now();
    });
  }
  refresh(){
    if(this.failed||!this.drive)return;
    if(this.scene==='cards'||this.scene==='clips')return;
    if(this.scene==='photo'){this.lab.resize();return}
    if(this.scene==='finder'){this.finder.resize();return}
    this.drive.apply();
    if(this.pit)this.pit.box=null;
    this.hud?.size();
  }
  deviceChanged(kind){
    if(kind===this.device)return;
    this.device=kind;
    if(this.scene==='pounce')this.pit.show();
    if(this.scene==='home'){
      const el=this.dom.surface.querySelector('.hints');
      if(el&&!el.contains(document.activeElement))el.outerHTML=homeHints(this);
    }
    if(this.scene==='race')this.hud?.controls();
  }
  gesture(device){
    if(device)this.controls.use(device);
    if(!this.audio.ctx||this.audio.silent||this.audio.ctx.state!=='running')this.audio.wake();
    if(this.drive)this.drive.requested=performance.now();
  }
  async loadWorld(){
    this.ready??=this.build();
    return this.ready;
  }
  async build(){
    this.progress(.015);
    try{
      const {Drive}=await import('./drive.mjs');
      await frame();
      this.progress(.044);
      const d=new Drive(this);
      this.audio.preload();
      await d.load();
      if(this.failed)return false;
      this.drive=d;
      d.apply();
      d.showroom();
      d.menu(performance.now());
      this.progress(.96);
      for(let i=0;i<6;i++)await frame();
      if(!this.failed)this.coverOff();
      this.progress(1);
      return !this.failed;
    }catch(err){
      console.error('Circuit load failed',err?.message||err);
      this.failure('Couldn’t load the circuit','Check your connection and turn on hardware acceleration. This game uses WebGL 2.');
      return false;
    }
  }
  coverOff(){
    const {cover}=this.dom;
    if(!cover||cover.hidden)return;
    cover.classList.add('fade');
    setTimeout(()=>cover.hidden=true,550);
  }
  progress(value){
    if(value<this.load)return;
    this.load=value;
    const el=this.dom.loading;
    el.hidden=value>=1||this.failed;
    el.setAttribute('aria-valuenow',String(Math.floor(value*100)));
    this.dom.game.style.setProperty('--progress',String(value));
  }
  failure(title,message){
    this.failed=true;
    this.failTitle=title;
    this.failText=message;
    this.controls.clear();
    this.audio.pause();
    this.dom.cover.hidden=false;
    this.dom.cover.classList.remove('fade');
    this.dom.loading.hidden=this.dom.change.hidden=true;
    this.turn++;
    this.starting=this.locked=false;
    this.stack=[];
    this.enter('lost');
  }
  step(ms){
    if(document.hidden)return;
    try{
      this.controls.poll();
      this.nav.stick(this.controls.controller,ms);
      if(this.scene==='inputs')meters(this);
      if(this.scene==='items')fly(this,ms);
      if(this.scene==='hardware')this.wheels.poll(ms);
      if(this.scene==='race'&&this.controls.wheel.attached&&!this.controls.wheel.armed){
        if(!this.showCenter){this.toast('Center the wheel and release both pedals.',3200);this.showCenter=true}
      }else if(this.showCenter){this.showCenter=false;if(this.dom.notice.textContent.startsWith('Center the wheel'))this.toast('')}
      if(this.failed)return;
      if(!this.drive){
        if(this.last!=null&&this.samples.length<50)this.samples.push((ms-this.last)*.001);
        this.last=ms;
        return;
      }
      this.drive.run(ms);
    }catch(err){
      console.error(err);
      this.failure('Drive interrupted','Reload the circuit to try again. Completed times stay in this browser when local storage is available.');
    }
  }
  toast(text,ms=2200){
    const el=this.dom.notice;
    clearTimeout(this.hideNotice);
    el.classList.toggle('active',!!text);
    el.textContent=text;
    if(text)this.hideNotice=setTimeout(()=>el.classList.remove('active'),ms);
  }
  updateButton(name,html){
    const current=this.dom.surface.querySelector('[data-act="'+name+'"]');
    if(!current)return;
    const active=document.activeElement===current;
    current.outerHTML=html;
    if(active)this.nav.focus(this.nav.prefer(name),false);
  }
  write(){
    try{storage()?.setItem(prefKey,JSON.stringify(this.p))}
    catch{this.journal.persistent=false}
    this.dom.game.dataset.motion=this.p.reduced?'off':'on';
  }
  render(keep=true,key=null){
    this.plotSize?.disconnect();
    this.plotSize=null;
    const build=scenes[this.scene];
    this.nav.draw(build?build(this):'',{keep,key});
    if(this.scene==='garage')this.studio.release();
    if(this.scene==='pounce')this.pit.hook();
    if(this.scene==='data')setUpDesk(this);
    if(this.scene==='replay')setUpReel(this);
    if(this.scene==='photo')this.lab.hook();
    if(this.scene==='finder')this.finder.hook();
    if(this.scene==='postcard')preparePost(this);
    if(this.scene==='cards')this.cards.hook();
    if(this.scene==='clips')this.editor.hook();
  }
  enter(scene,key=null){
    const old=this.scene;
    this.scene=scene;
    if(old==='items')this.drill=null;
    if(old==='hardware'){this.controls.calibrating=false;this.wheels=null}
    if(scene==='hardware'){this.controls.calibrating=true;this.wheels=new WheelSetup(this)}
    if(old==='finder'){this.finder.close();this.finder=null}
    if(scene==='finder')this.finder=new Viewfinder(this);
    if(old==='clips'){this.editor.close();this.editor=null}
    if(old==='cards'){this.cards.close();this.cards=null}
    if(scene==='cards')this.cards=new Cards(this);
    if(old==='garage')this.studio.clear();
    if(old==='pounce'){this.pit.close();this.pit=null}
    if(scene==='pounce')this.pit=new PitGame(this);
    const {dom}=this;
    dom.game.dataset.scene=scene;
    dom.game.dataset.motion=this.p.reduced?'off':'on';
    dom.trackside.hidden=scene!=='race';
    if(scene!=='race')this.controls.clear();
    this.controls.panel=scene==='inputs'?dom.surface:null;
    if(scene==='nine'||scene==='course'){
      this.showMark=false;
      if(scene==='nine')prepareRuns(this);
    }
    if(scene==='events'&&this.event==='trial'&&!rivals(this).includes(this.p.rival))this.p.rival=1;
    if(!this.session&&this.drive&&(scene==='events'||scene==='garage'||(old==='garage'&&scene!=='photo')||scene==='home'))this.drive.showroom();
    if(scene==='events'||scene==='garage'){
      this.loadWorld();
      if(scene==='events'&&this.event==='trial')target(this);
    }
    if(scene==='data'&&this.desk?.source!==this.session)this.desk=new Desk(this.session);
    if(old==='photo'){this.lab.close();this.lab=null}
    if(old==='replay'&&scene!=='lost'&&scene!=='photo'&&scene!=='clips')this.drive.stopWatching();
    else if(scene==='results')this.drive.podium();
    this.toast('');
    this.render(false,key);
    if(scene==='race'){
      this.hud.controls();
      this.nav.highlight(false);
      dom.game.focus({preventScroll:true});
    }
  }
  open(scene,from=this.nav.key()){
    if(!scenes[scene])return;
    if(scene===this.stack.at(-1)?.scene)return this.back();
    if(scene==='controls')this.method=this.device==='wheel'?'pad':this.device;
    if(scene==='garage'){this.look=0;this.paint=this.journal.scheme;this.technical=false}
    this.audio.cue('open');
    this.stack.push({scene:this.scene,key:from});
    this.enter(scene);
  }
  back(){
    if(this.scene==='paused')return this.resume();
    if(this.scene==='results')return this.leave();
    if(this.starting){
      if(this.locked)return;
      this.starting=false;
      this.ticket=null;
      this.turn++;
      this.dom.change.hidden=true;
    }
    const previous=this.stack.pop();
    if(!previous)return;
    this.audio.cue('close');
    this.enter(previous.scene,previous.key);
  }
  leave(){
    this.controls.clear();
    this.audio.pause();
    this.audio.cue('close');
    this.hud=this.session=this.report=this.desk=null;
    this.folio?.follow(-1);
    this.stack=[];
    this.enter('home');
  }
  pause(){
    if(this.scene!=='race')return;
    if(this.report)return this.results();
    this.audio.pause();
    this.audio.cue('open');
    this.stack=[];
    this.enter('paused');
  }
  resume(recover=false){
    this.stack=[];
    this.drive.clock.reset();
    this.drive.budget.reset();
    this.enter('race');
    this.audio.cue('close');
    if(recover)this.controls.queue('reset');
  }
  record(){
    this.report=this.journal.finish(this.session);
    if(this.mode==='trial'&&this.report.ghost){
      this.library.delete(runKey(this.session.usedCoach?'training':'best',this.session.race.wet));
      this.previewLap=null;
    }
  }
  results(){
    this.controls.clear();
    this.audio.pause();
    this.stack=[];
    this.enter('results');
    const wipe=this.dom.change;
    this.audio.cue('shutter');
    if(!wipe.hidden){
      const turn=this.turn;
      wipe.className='running';
      setTimeout(()=>{if(this.turn===turn)wipe.hidden=true},335);
    }
  }
  rival(id,wet=this.p.wet,gp=true){
    if(id==='guest'&&this.guest)return Promise.resolve(this.guest);
    const {braking}=this.p;
    const key=(gp?'':'77-')+runKey(id==='best'&&braking?'training':id,wet);
    if(!this.library.has(key)){
      const input=media[id]?binary((gp?'gp-':'')+runKey(media[id],wet)+'.bin'):Promise.resolve(this.journal.readLap(braking,wet));
      const lap=input.then(bytes=>challenge(this.road,bytes,frame)).catch(err=>{this.library.delete(key);throw err});
      this.library.set(key,lap);
    }
    return this.library.get(key);
  }
  async launch(mode,seed,items=this.p.items){
    this.preparing=mode;
    const {p,dom}=this;
    const turn=++this.turn;
    if(mode==='trial'&&!rivals(this).includes(p.rival))p.rival='solo';
    const id=mode==='nine'?2:mode==='trial'?p.rival:'solo';
    this.starting=true;
    this.audio.cue('confirm');
    this.stack.push({scene:this.scene,key:this.nav.key()});
    const waiting=!this.drive||this.load<1||id!=='solo';
    if(waiting)this.enter('prepare');
    let opponent;
    try{
      const [ready,lap]=await Promise.all([this.loadWorld(),id==='solo'?null:this.rival(id)]);
      if(!ready||turn!==this.turn)return;
      opponent=lap;
    }catch{
      if(turn!==this.turn)return;
      this.back();
      this.toast('The ghost couldn’t be loaded. Try again or choose a solo lap.');
      return;
    }
    if(turn!==this.turn)return;
    const wipe=dom.change;
    wipe.hidden=false;
    wipe.className='';
    if(!p.reduced){
      await frame();
      if(turn!==this.turn)return;
      wipe.className='starting';
      await fade(194);
    }
    if(turn!==this.turn)return;
    this.locked=true;
    this.stack=[];
    this.report=this.desk=null;
    this.mode=mode;
    try{
      this.drive.start(mode,opponent,seed,items);
      this.drive.venue.render(1/60,1,this.drive.drivingView());
      await frame();
      if(turn!==this.turn)return;
      this.drive.venue.render(1/60,1,this.drive.drivingView());
      this.starting=this.locked=false;
      this.enter('race');
      this.drive.clock.reset();
      if(!document.hasFocus()||document.hidden)this.pause();
      wipe.className='running';
      setTimeout(()=>{if(this.turn===turn)wipe.hidden=true},330);
    }catch(err){
      console.error(err);
      this.failure('Couldn’t start','Reload the game to try again.');
    }
  }
  async full(){
    if(!canExpand())return;
    try{
      const html=document.documentElement;
      if(isFull())await(document.exitFullscreen??document.webkitExitFullscreen).call(document);
      else await(html.requestFullscreen??html.webkitRequestFullscreen).call(html);
    }catch{this.toast('Full screen is unavailable here.')}
  }
  apply(k){
    const {p}=this;
    this.write();
    tune(this.session,p,k);
    if(this.drive&&this.scene==='settings')this.drive.refreshFrame=10;
    if(['quality','sky','reduced'].includes(k))this.refresh();
    if(k==='sky'){
      const el=this.dom.surface.querySelector('.climate');
      if(el){
        const focus=this.nav.key();
        el.outerHTML=skyControl(p);
        if(this.nav.active&&focus)this.nav.focus(this.nav.prefer(focus),false);
      }
      this.dom.reader.textContent=conditions[p.sky].name;
      if(!this.dom.surface.querySelector('.climate span')?.offsetWidth)this.toast(conditions[p.sky].name,1320);
      this.loadWorld();
    }
    if(k==='seat'&&this.scene==='race')this.toast(CAMERA_NAMES[SEATS.indexOf(p.seat)],1100);
    if(k==='guide'&&this.scene==='race')this.toast(p.guide?'Racing line on':'Racing line off',1100);
    if(k==='hud'&&this.scene==='race')this.hud.controls();
    if(k==='hud'&&this.scene==='race')this.toast({full:'Instruments on',grip:'Tires · G in replay',slim:'Minimal instruments',off:'Instruments off'}[p.hud],1040);
    if(['volume','muted'].includes(k)){
      this.audio.set(p.volume,p.muted);
      if(k==='muted'){
        this.updateButton('mute',muteButton(p));
        if(this.scene==='race')this.toast(p.muted?'Sound off':'Sound on',1100);
        if(!p.muted)this.audio.wake();
      }
    }
  }
  cycle(k,d=1){
    if(this.scene==='clips'&&k==='clip-camera')return this.editor.angle(d);
    if(this.scene==='postcard'&&k==='postcard')return turnPage(this,d);
    if(this.scene==='cards'&&k==='postmark')return this.cards.move(d);
    if(this.scene==='replay'&&cycleReel(this,k,d))return;
    if(this.scene==='data'&&cycleData(this,k,d))return;
    if(k==='look'&&this.scene==='garage')return lookAt(this,d);
    if(!Object.hasOwn(this.p,k))return;
    if(k==='rival')cycleRival(this,d);
    else {
      this.p[k]=cycles[k]?advance(cycles[k],this.p[k],d):!this.p[k];
      this.apply(k);
    }
    if(k==='lesson')this.showMark=false;
    if(['events','nine','course','settings'].includes(this.scene))this.render(true);
    this.audio.cue('tick');
  }
  over(node){
    if(this.scene==='garage'&&node?.dataset?.paint)swatch(this,Number(node.dataset.paint));
    if(this.scene==='events'&&node?.dataset?.event&&node.dataset.event!==this.event)select(this,node.dataset.event,false);
  }
  input(k,node){
    if(this.scene==='replay'&&k==='reel'){
      if(this.review.retake)this.review.playing=false;
      this.review.seek(+node.value,this.review.scrub);
    }
    if(this.scene==='photo')return this.lab.input(k,node);
    if(this.scene==='clips'&&k==='clip-at')return this.editor.point(+node.value);
    if(this.scene==='finder')return this.finder.input(k,node);
    if(this.scene==='data'&&k==='point')movePoint(this,node);
    if(this.scene==='settings')slide(this,k,node);
  }
  act(name,node){
    if(name==='full')return this.full();
    if(name==='mute')return this.cycle('muted');
    if(this.locked)return;
    if(name==='retry-bend'&&(this.scene==='race'||this.scene==='paused')){
      if(!this.session?.window)return this.toast('Rewind opens after the first few seconds.');
      if(this.scene==='race')this.pause();
      this.drive.watch(null,this.session,true);
      return this.open('replay',name);
    }
    if(this.scene==='race'){
      if(name==='lookout'&&this.session?.race.mode==='free'){
        this.pause();
        return openBook(this,true);
      }
      if(name==='disconnect'){this.pause();return this.toast('Controller disconnected.')}
      if(name==='pause')return this.pause();
      if(name==='camera')return this.cycle('seat');
      if(name==='view')return this.cycle('hud');
      if(name==='guide')return this.cycle('guide');
      return;
    }
    if(this.scene==='hardware'&&name!=='back')return this.wheels.action(name);
    if(name==='back'||name==='cancel')return this.back();
    if(this.scene==='inputs'){
      if(name==='pause'||name==='controls')return this.back();
      if(name==='disconnect')return this.toast('Controller disconnected.');
      return;
    }
    if(this.scene==='controls'&&node?.dataset?.method&&name.startsWith('method-')){
      this.method=node.dataset.method;
      this.audio.cue('tick');
      this.render(false,name);
      return;
    }
    if(name==='retry'||name==='lite'){
      if(name==='lite'){this.p.quality='lite';this.write()}
      return location.reload();
    }
    if(this.failed||this.starting)return;
    if(this.scene==='finder')return this.finder.action(name);
    if(this.scene==='postcard')return postAction(this,name);
    if(this.scene==='rally')return routeAction(this,name);
    if(name==='rally'&&(this.scene==='paused'||this.scene==='events'))return openBook(this);
    if(this.scene==='clips')return this.editor.act(name);
    if(this.scene==='photo')return this.lab.action(name);
    if(this.scene==='cards')return this.cards.act(name);
    if(this.scene==='replay'&&this.review.retake){
      if(name==='take-over'){
        this.review.play(false);
        if(this.review.moment)startMoment(this);
        this.session.rejoin(Math.round(this.review.cursor));
        this.desk=null;
        this.hud.cue.urge=0;
        return this.resume();
      }
      if(name==='photo'||name==='view')return;
    }
    if(name==='clips'&&this.scene==='replay'&&!this.review.retake){
      if(!globalThis.VideoEncoder||!globalThis.VideoFrame)return this.toast('Video export needs a browser with WebCodecs. Try a recent Chrome or Safari.',3800);
      if(this.review.duration<.5)return this.toast('Drive for at least half a second to make a clip.');
      this.review.play(false);
      this.audio.pause();
      this.editor=new ClipEditor(this);
      return this.open('clips',name);
    }
    if(name==='photo'&&['replay','paused','garage'].includes(this.scene)){
        if(!this.drive?.venue)return this.toast('The car is still loading.');
        this.lab=new Lab(this);
        return this.open('photo',name);
    }
    if(this.scene==='replay')return reelAction(this,name);
    if((name==='watch-section'&&this.scene==='data'&&this.desk.canWatch)||
        (name==='replay'&&(this.scene==='results'||this.scene==='paused'))){
      this.drive.watch(name==='watch-section'?this.desk.indexAtPoint:null);
      return this.open('replay',name);
    }
    if(name==='pause'||name==='resume'){
      if(this.scene==='paused')return this.resume();
      if(this.scene==='home')return this.launch('sprint');
      return;
    }
    if(this.scene==='items'&&(name==='arm'||name==='practice-swat'))return itemAction(this,name);
    if(name==='wet'&&(this.scene==='events'||this.scene==='home')){
      this.p.wet=!this.p.wet;
      this.previewLap=null;
      if(!rivals(this).includes(this.p.rival))this.p.rival=1;
      if(this.scene==='events'&&this.event==='trial')target(this);
      this.write();
      this.drive?.showroom();
      this.render(true,'wet');
      this.audio.cue('tick');
      this.toast(this.p.wet?'Rain · Allow more braking distance':'Dry road',1450);
      this.loadWorld();
      return;
    }
    if(name==='sky'||name==='next-sky'||name==='prev-sky')return this.cycle('sky',name==='prev-sky'?-1:1);
    if(name==='before'||name==='after'||name==='choose')return this.cycle(node.dataset.dial,name==='before'?-1:1);
    if(this.scene==='about'&&name==='sill')return stroke(this);
    if(this.scene==='settings'&&settingsAction(this,name,node))return;
    if(this.scene==='garage'&&garageAction(this,name,node))return;
    if(this.scene==='pounce'){
      if(name==='pause')this.pit.pause();
      else if(['punch','stroke','prize'].includes(name))this.pit.command(name);
      return;
    }
    if((this.scene==='course'||this.scene==='nine')&&atlasAction(this,name,node))return;
    if(this.scene==='moments'&&name.startsWith('jump-')){
      const film=MOMENTS.find(m=>m.id===name.slice(5));
      if(film)return bookMoment(this,film);
    }
    if(this.scene==='events'&&eventAction(this,name,node))return;
    if(this.scene==='results'&&resultAction(this,name))return;
    if(this.scene==='data'&&dataAction(this,name))return;
    if(this.scene==='practice'&&name==='run-section'){
      this.p.lesson=this.desk.lesson.id;
      this.write();
      return this.launch('nine');
    }
    if(name==='sprint')return this.launch('sprint');
    if(name==='again'){
      if(this.session?.moment)return retryMoment(this);
      if(this.session?.race.leg)this.p.lesson=this.session.race.leg.id;
      return this.launch(this.mode,undefined,this.session?.options.items);
    }
    if(name==='abandon')return this.leave();
    if(name==='recover-now')return this.resume(true);
    if(name==='controls'&&name===this.scene)return this.back();
    if(scenes[name]&&name!==this.scene)this.open(name,node?.dataset.act);
  }
}

export const game=new Game();

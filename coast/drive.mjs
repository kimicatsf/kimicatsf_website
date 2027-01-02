import { budget } from './view/build.mjs';
import { observeTransfer } from './view/media.mjs';
import { warm } from './view/warm.mjs';
import { Venue } from './view/venue.mjs';
import { Budget,baseline } from './view/budget.mjs';
import { Programme } from './view/programme.mjs';
import { Exhibit } from './view/exhibit.mjs';
import { givePrize } from './pit/prize.mjs';
import { Session } from './session.mjs';
import { Stopwatch } from './core/clock.mjs';
import { soundView } from './sound/stereo.mjs';
import {Instruments} from './ui/instruments.mjs';
import {Sheet} from './core/sheet.mjs';
import { setup } from './core/options.mjs';

import {Review} from './view/review.mjs';
import {updateReel} from './ui/reel.mjs';
import { FinishPhoto } from './view/finish.mjs';
import { Standings } from './core/standings.mjs';
import { updateTimes } from './ui/podium.mjs';

// The menu, race, replay and camera share the context. Switching sessions
// resets temporal state, particle emitters and audio history, not the GPU.
export class Drive {
  constructor(g){
    this.game=g;
    const {p,dom,road}=g;
    this.budget=new Budget(p.quality,{mobile:g.mobile,cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory});
    this.venue=new Venue(dom.view,road,this.budget.quality,this.budget.compact);
    this.exhibit=new Exhibit(road,g.journal.scheme);
    this.clock=new Stopwatch();
    this.preview=-Infinity;
    this.options={};
    this.liveStep=()=>{
      const {session,controls}=g;
      const r=session.race;
      if(!r.finished||r.cooldown<1.9){
        const input=controls.read();
        if(input.reverse && !r.finished){
           if(!r.live || r.recovering)this.game.toast('Wait for the start to change direction.',1320);
           else if(r.player.speed>1.3)this.game.toast('Stop the car to change direction.',1390);
        }
        session.tick(input);
      }
    };
  }
  async load(){
    const g=this.game;
    // Count the transfer and the work to unpack the track separately.
    // Road construction can finish well before the city's last byte.
    let bytes=0,work=0;
    const update=()=>g.progress(.044+bytes*.691+work*.115);
    const observer=observeTransfer(this.budget.compact,x=>{bytes=x;update()});
    const mark=x=>{work=x;if(observer)update();else g.progress(x*.88)};
    try{await this.venue.load(mark,budget())}
    finally{observer?.disconnect()}
    g.progress(.85);
    this.budget.target=baseline(g.samples);
    this.apply();
    this.showroom();
    await warm(this.venue);
    g.progress(.91);
  }
  apply(){
    const {p,dom}=this.game;
    if(this.budget.mode!==p.quality)this.budget.set(p.quality);
    const {stage}=this.venue;
    const sky=(this.game.review?.source??this.game.session)?.moment?.sky??p.sky;
    if(stage.conditions!==sky)stage.climate(sky);
    this.budget.fit(stage,dom.game.clientWidth,dom.game.clientHeight,devicePixelRatio);
    this.game.studio.frame=null;
    this.refreshFrame=8;
    this.refresh();
  }
  refresh(){
    this.preview=-Infinity;
    this.settle=14;
    this.requested=performance.now();
  }
  attach(session){
    this.venue.attach(session);
    this.game.audio.attach(session);
    this.budget.reset();
    this.clock.reset();
    this.refresh();
  }
  watch(mark=null,source=this.game.session,retake=false){
    const g=this.game;
    const m=g.review=new Review(source,{mark,recent:g.scene==='paused',retake,seat:retake||g.p.reduced||mark!=null?g.p.seat:'cinema'});
    this.director=null;
    this.attach(m.session);
  }
  stopWatching(){
    const g=this.game;
    g.review=null;
    if(g.report)this.podium();
    else if(!g.session)this.showroom();
    else{
      this.attach(g.session);
      this.refreshFrame=12;
    }
  }
  review(ms){
    const g=this.game;
    const {audio,review:m,p}=g;
    const {venue}=this;
    const dt=this.clock.measure(ms);
    if(m.changed)this.settle=12;
    if(!m.playing&&!this.settle&&!m.changed)return;
    if(m.playing&&!m.scrub&&!m.changed&&this.budget.measure(dt)){
      this.budget.fit(venue.stage,g.dom.game.clientWidth,g.dom.game.clientHeight,devicePixelRatio);
    }
    this.settle=Math.max(0,this.settle-1);
    const delta=m.advance(ms);
    const pack=venue.render(delta,m.alpha,{seat:m.seat,director:m,imperial:p.imperial,reduced:p.reduced,blur:delta?p.blur/m.slow:0});
    if(m.playing&&!m.scrub)audio.update(soundView(venue,p,{slow:m.slow,seat:m.seat,external:!!venue.shot.external,cut:venue.shot.cameraKey??venue.lens.last,cameraVelocity:venue.shot.cameraVelocity,tick:m.session.display}));
    else if(audio.playing)audio.pause();
    updateReel(g,ms,pack);
  }
  podium(){
    const {session:live}=this.game;
    if(!this.snapshot||this.snapshot.source!==live){
      this.table=new Standings(live);
      this.snapshot=new FinishPhoto(live);
      this.attach(this.snapshot.session);
      this.snapshot.expose();
    }else if(this.venue.session!==this.snapshot.session)this.attach(this.snapshot.session);
    this.director=this.snapshot;
    this.refresh();
    this.menu(performance.now());
  }
  shower(session,active){
    session.race.wet=active;
    session.race.sweep.water=active?(this.standing??=new Sheet(session.road)):null;
  }
  showroom(){
    this.table=this.snapshot=null;
    const {scene,journal,paint,look,p}=this.game;
    if(this.game.paws?.wins)givePrize(this.venue.fleet);
    if(this.venue.stage.conditions!==p.sky)this.venue.stage.climate(p.sky);
    const {exhibit,venue}=this;
    if(scene==='events'){
      const programme=this.programme??=new Programme(this.game.road);
      programme.set(this.game.event,journal.scheme);
      this.shower(programme.session,this.game.p.wet);
      this.director=programme;
      if(venue.session!==programme.session)this.attach(programme.session);
      else venue.fleet.refinish(journal.scheme);
      this.refresh();
      return;
    }
    this.director=exhibit;
    const gallery=scene==='garage'||scene==='pounce';
    const scheme=gallery?paint:journal.scheme;
    exhibit.session.options.scheme=scheme;
    this.shower(exhibit.session,this.game.p.wet&&!gallery);
    if(venue.session!==exhibit.session)this.attach(exhibit.session);
    else venue.fleet.refinish(scheme);
    exhibit.panel(gallery,look);
    this.refresh();
  }
  menu(ms){
    const {p,dom,audio,studio,scene}=this.game;
    const {venue,director:exhibit}=this;
    const gallery=scene==='garage'&&exhibit===this.exhibit;
    const amount=gallery?studio.control(ms):0;
    if(this.preview!==-Infinity){
      const idle=ms-this.requested;
      if(!this.settle&&!(exhibit.sway>0)&&!exhibit.test?.grace&&(p.reduced||idle>60000)){
        if(audio.playing)audio.pause();
        return;
      }
      const fps=idle<3300&&exhibit.garage?60:idle<18000?30:15;
      if(ms-this.preview<1000/fps-1.1)return;
    }
    const dt=Math.min(.091,(ms-this.preview)*.001);
    this.preview=ms;
    this.settle=Math.max(0,this.settle-1);
    const options={director:exhibit,stack:dom.game.clientWidth/dom.game.clientHeight<=1.06,imperial:p.imperial,reduced:p.reduced};
    if(gallery)options.fit=studio.frame??=studio.bounds();
    exhibit.tick(dt,p.reduced);
    if(gallery)studio.run(dt,amount);
    venue.render(dt,exhibit.alpha??1,options);
    if(audio.output&&scene!=='pounce'){
      const seat=gallery&&exhibit.inside?'driver':'chase';
      audio.update(soundView(venue,p,{
        engine:gallery?exhibit.test.gain*p.engine:0,effects:0,ambient:.36*p.ambient,
        external:seat!=='driver',seat
      }));
    }
  }
  start(mode,opponent,seed=(Math.random()*0x100000000)>>>0,items=this.game.p.items){
    const g=this.game;
    const {p,journal}=g;
    // Restore detail behind the start transition, away from a live corner.
    if(this.budget.beginRace())this.apply();
    const options=setup(mode,{...p,items},journal.scheme);
    if(mode==='prix'||mode==='sprint')options.seed=seed;
    if(opponent){
      options.target=opponent;
      options.versus=mode==='nine'?2:p.rival;
      options.rival=typeof options.versus==='number'?options.versus:7;
    }
    this.table=this.snapshot=this.director=null;
    const session=new Session(g.road,options);
    this.attach(session);
    return this.adopt(session);
  }
  adopt(session){
    const g=this.game;
    const {controls,p}=g;
    session.stepHooks.push(r=>{
      if(g.scene==='race'&&g.session===session&&controls.last==='pad'&&p.vibration)controls.feedback.tick(r.player,r);
    });
    g.session=session;
    g.hud=new Instruments(g);
    return session;
  }
  drivingView(){
    const {controls,p}=this.game;
    const o=Object.assign(this.options,p);
    o.back=controls.back;
    o.look=controls.look;
    return o;
  }
  race(dt,now){
    const g=this.game;
    const {session,controls,p}=g;
    const alpha=this.clock.advance(dt,this.liveStep);
    const r=session.race;
    if(r.finished&&!g.report)g.record();
    controls.vibrate(r.finished?0:p.vibration,now);
    this.draw(dt,alpha);
    if(r.finished&&!p.reduced&&r.cooldown>=1.515&&g.dom.change.hidden){
      const wipe=g.dom.change;
      wipe.className='';
      wipe.hidden=false;
      void wipe.offsetWidth;
      wipe.className='starting';
    }
    if(r.finished&&r.cooldown>=1.85)g.results();
  }
  draw(dt,alpha){
    const o=this.drivingView();
    this.venue.render(dt,alpha,o);
    this.game.audio.update(soundView(this.venue,o,{external:!!this.venue.shot?.external}));
    const mirrors=this.venue.fleet.mirror;
    this.game.hud?.draw(dt,mirrors.visible?mirrors.feeds:null,o.back);
  }
  run(ms){
    const {scene,dom}=this.game;
    if(scene==='moments'||scene==='moment-load'||scene==='clips')return;
    if(scene==='replay')return this.review(ms);
    if(scene==='photo')return this.game.lab.run(ms);
    if(scene==='finder')return this.game.finder.run(ms);
    if(scene==='pounce'){
      const {pit,audio}=this.game;
      if(!pit.view&&this.director===this.exhibit)this.menu(ms);
      pit.tick();
      if(pit.view&&!pit.loading&&audio.output&&ms<pit.woke+60000&&document.hasFocus()){
        audio.update(soundView(this.venue,this.game.p,{
          seat:'chase',external:true,engine:0,effects:0,ambient:.23*this.game.p.ambient
        }));
      }else if(audio.playing)audio.pause();
      return;
    }
    if(scene==='rally'||scene==='postcard')return;
    if(scene==='cards')return this.game.cards.run();
    if(scene==='results'&&this.table?.pending&&this.table.advance())updateTimes(this.game);
    if(['course','nine','data','practice','read-desk'].includes(scene)){
      if(this.game.audio.playing)this.game.audio.pause();
      this.preview=-Infinity;
      return;
    }
    if(scene==='race'){
      const dt=this.clock.measure(ms);
      if(this.budget.measure(dt,true))this.budget.fit(this.venue.stage,dom.game.clientWidth,dom.game.clientHeight,devicePixelRatio);
      this.race(dt,ms);
    }else if(this.venue.session===this.director?.session)this.menu(ms);
    else if(this.refreshFrame>0&&this.venue.session&&this.game.session&&!this.game.locked){
      // Preserve a sharp paused frame through rotation, DPI and quality changes.
      this.refreshFrame--;
      this.venue.render(1/60,this.clock.phase,this.drivingView());
    }
  }
}

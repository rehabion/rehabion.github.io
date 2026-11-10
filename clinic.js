/* Patient side of Danisa the clinic receptionist — clinic.html?c=<clinic id>
   Voice (Gemini Live, locked pass) or text; bookings and red flags are handled by the worker. */
(function(){
  if(top!==self){try{top.location=self.location;}catch(e){}return;}
  const $=id=>document.getElementById(id);
  const slug=(new URLSearchParams(location.search).get('c')||'').toLowerCase();
  const API=RehabPass.API;
  let cfg=null,call=null,history=[],busy=false;

  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const md=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
  function add(who,text){const d=document.createElement('div');d.className='msg '+who;d.innerHTML=md(text);$('log').appendChild(d);$('log').scrollTop=1e9;return d;}

  async function load(){
    if(!slug){$('name').textContent='Clinic not found';$('where').textContent='This link is missing the clinic id.';return;}
    try{
      const r=await fetch(API+'/clinic/info?c='+encodeURIComponent(slug));cfg=await r.json();
      if(!r.ok)throw new Error(cfg.error);
    }catch(e){$('name').textContent='Clinic not found';$('where').textContent='Please check the link with your clinic.';$('form').classList.add('hidden');$('orb').classList.add('hidden');return;}
    document.title=cfg.name+' · Danisa';
    $('name').textContent=cfg.name;
    $('where').textContent=[cfg.address,cfg.city].filter(Boolean).join(', ')+(cfg.phone?' · '+cfg.phone:'');
    $('hours').textContent=todayHours();
    $('demo').classList.toggle('hidden',!cfg.demo);
    $('services').innerHTML=(cfg.services||[]).map(s=>'<span class="tag">'+esc(s)+'</span>').join('');
    $('therapists').innerHTML=(cfg.therapists||[]).map(t=>'<span class="tag"><b>'+esc(t.name)+'</b>'+(t.specialty?' · '+esc(t.specialty):'')+'</span>').join('');
    $('fees').textContent=cfg.fees||'';
    add('her',"Assalam o Alaikum! I'm **Danisa**, "+cfg.name+"'s receptionist. I can book, change or cancel an appointment, or answer questions about the clinic. Tap the circle to talk, or type below.");
    RehabPass.get();
    buildDays();
    const saved=mine();if(saved)showBooking(saved,true);
  }
  function todayHours(){
    const d=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()],h=cfg.hours&&cfg.hours[d];
    const f=x=>{const hh=Math.floor(x),mm=Math.round((x-hh)*60);return ((hh+11)%12+1)+(mm?':'+String(mm).padStart(2,'0'):'')+(hh<12?' am':' pm');};
    return h?'Open today '+f(h[0])+'–'+f(h[1]):'Closed today';
  }

  /* the last booking made on this phone — a convenience only; the clinic's copy is the real one */
  const KEY='danisa:bk:'+slug;
  function mine(){try{const b=JSON.parse(localStorage.getItem(KEY)||'null');return b&&b.start>Date.now()-3600e3?b:null;}catch(e){return null;}}
  function remember(b){try{b?localStorage.setItem(KEY,JSON.stringify(b)):localStorage.removeItem(KEY);}catch(e){}}
  let shown=null;
  function showBooking(b,quiet){
    shown=b;
    $('bkWhen').textContent=b.when;$('bkWith').textContent='with '+b.therapist;$('bkCode').textContent=b.code;
    $('bkWhere').textContent=b.address||'';$('bkErr').textContent='';$('booked').classList.remove('hidden');
    $('bkCal').classList.toggle('hidden',!b.start);
    if(!quiet){remember({code:b.code,when:b.when,therapist:b.therapist,address:b.address,start:b.start,minutes:b.minutes,phone:b.phone});
      $('booked').scrollIntoView({behavior:'smooth',block:'center'});if(b.advice)add('her','⚠️ '+b.advice);}
  }
  const pad=n=>String(n).padStart(2,'0');
  const icsTime=t=>{const d=new Date(t);return d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+pad(d.getUTCMinutes())+'00Z';};
  const icsText=s=>String(s).replace(/[\\,;]/g,'\\$&');
  $('bkCal').onclick=()=>{
    const b=shown;if(!b||!b.start)return;
    const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//REHABION//Danisa//EN','BEGIN:VEVENT','UID:'+b.code+'@rehabion','DTSTAMP:'+icsTime(Date.now()),'DTSTART:'+icsTime(b.start),'DTEND:'+icsTime(b.start+(b.minutes||30)*60e3),
      'SUMMARY:'+icsText('Physiotherapy — '+cfg.name),'LOCATION:'+icsText([cfg.address,cfg.city].filter(Boolean).join(', ')),'DESCRIPTION:'+icsText('With '+b.therapist+'. Booking code '+b.code+'. Bring any reports, X-rays or MRI.'),
      'BEGIN:VALARM','TRIGGER:-PT2H','ACTION:DISPLAY','DESCRIPTION:Physiotherapy appointment','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));a.download='appointment-'+b.code+'.ics';a.click();
  };
  $('bkShare').onclick=()=>{
    const b=shown;if(!b)return;
    const text='Physiotherapy appointment — '+cfg.name+'\n'+b.when+' with '+b.therapist+'\nBooking code: '+b.code+(cfg.address?'\n'+cfg.address:'');
    if(navigator.share)navigator.share({text}).catch(()=>{});else location.href='https://wa.me/?text='+encodeURIComponent(text);
  };
  $('bkCancel').onclick=async()=>{
    const b=shown;if(!b)return;
    const phone=b.phone||prompt('Your mobile number, to confirm:');if(!phone)return;
    if(!confirm('Cancel your appointment on '+b.when+'?'))return;
    try{const out=await RehabPass.post('/clinic/tool',{c:slug,name:'cancel_appointment',args:{code:b.code,phone}});
      if(!out.cancelled)throw new Error(out.error);
      remember(null);$('booked').classList.add('hidden');add('her','Your appointment on **'+b.when+'** is cancelled. You can book a new one any time.');
    }catch(e){$('bkErr').textContent=e.message||'Couldn’t cancel — please call the clinic.';}
  };
  function showEmergency(advice){
    if(advice)$('emText').textContent=advice;
    $('emergency').classList.remove('hidden');$('emergency').scrollIntoView({behavior:'smooth',block:'center'});
  }

  /* text */
  $('form').onsubmit=async e=>{
    e.preventDefault();
    const text=$('text').value.trim();if(!text||busy||!cfg)return;
    busy=true;$('sendBtn').disabled=true;$('text').value='';
    add('me',text);history.push({role:'user',content:text});
    const typing=add('her','…');typing.classList.add('typing');
    try{
      const d=await RehabPass.post('/clinic/chat',{c:slug,messages:history});
      typing.remove();add('her',d.reply);history.push({role:'assistant',content:d.reply});
      if(d.booking)showBooking(d.booking);
      if(d.emergency)showEmergency();
      if(d.offline)openQuick();
    }catch(err){typing.remove();add('her',err.status===429?'Lots of people are talking to me right now — please try again in a minute, or **book with the form** below.':'Sorry, I couldn’t connect. Please try again, or **book with the form** below.');history.pop();openQuick();}
    busy=false;$('sendBtn').disabled=false;$('text').focus();
  };

  /* voice — Danisa's tools run on the worker, the page only passes them through */
  let lineMe=null,lineHer=null;
  async function startCall(){
    if(call||!cfg)return;
    if(!navigator.mediaDevices||!window.AudioWorkletNode){$('status').textContent='This browser can’t use the microphone here — please type instead.';return;}
    call=await RehabVoice.start({path:'/clinic/live',body:{c:slug},
      kickoff:history.length?'(The caller has been typing to you already — continue from that: '+history.slice(-4).map(m=>m.role+': '+m.content).join(' | ').slice(0,800)+')':undefined,
      onTool:async(name,args)=>{
        const out=await RehabPass.post('/clinic/tool',{c:slug,name,args});
        if(out.booked)showBooking(Object.assign({phone:args.phone},out));
        if(out.emergency)showEmergency(out.advice);
        return out;
      },
      onText:(who,text,done)=>{
        if(who==='me'){if(!lineMe)lineMe=add('me','');lineMe.textContent=text.trim();if(done){history.push({role:'user',content:text.trim()});lineMe=null;}}
        else{if(!lineHer)lineHer=add('her','');lineHer.textContent=text.trim();if(done){history.push({role:'assistant',content:text.trim()});lineHer=null;}}
        $('log').scrollTop=1e9;
      },
      onState:(s,why)=>{
        document.body.dataset.v=s==='connecting'?'connecting':s==='live'?'live':'idle';
        $('callBtns').classList.toggle('hidden',s!=='live');
        $('status').textContent=s==='connecting'?'Connecting…':s==='live'?'Listening — just talk.':s==='error'?
          (why==='mic'?'Please allow the microphone, then tap again.':why==='busy'?'Lots of calls right now — please type, or try again shortly.':'The call couldn’t start — please type, or use “Book without talking” below.'):'Call ended. Tap to talk again.';
        if(s==='ended'||s==='error'){call=null;lineMe=lineHer=null;$('orb').innerHTML='Talk to<br>Danisa';}
        if(s==='live')$('orb').innerHTML='Listening…';
      }});
  }
  /* ── booking without the AI: the same tools Danisa uses, driven by buttons ── */
  let qDate=null,qPart='any',qSlot=null,moving=null;
  function openQuick(){$('quick').open=true;setTimeout(()=>$('quick').scrollIntoView({behavior:'smooth',block:'start'}),50);}
  function buildDays(){
    const tz=(cfg.tz==null?300:cfg.tz)*60e3,keys=['sun','mon','tue','wed','thu','fri','sat'],names=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const box=$('qDays');box.innerHTML='';
    for(let i=0,n=0;i<21&&n<10;i++){
      const d=new Date(Date.now()+tz+i*864e5),h=cfg.hours&&cfg.hours[keys[d.getUTCDay()]];
      if(!h)continue;n++;
      const date=d.toISOString().slice(0,10),b=document.createElement('button');b.type='button';b.dataset.d=date;
      b.innerHTML=(i===0?'Today':i===1?'Tomorrow':names[d.getUTCDay()])+'<small>'+d.getUTCDate()+' '+months[d.getUTCMonth()]+'</small>';
      b.onclick=()=>{qDate=date;box.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));slots();};
      box.appendChild(b);
    }
    if(!box.children.length)box.innerHTML='<p class="muted">No opening hours set yet — please call the clinic.</p>';
  }
  document.querySelectorAll('#qPart button').forEach(b=>b.onclick=()=>{qPart=b.dataset.p;document.querySelectorAll('#qPart button').forEach(x=>x.setAttribute('aria-pressed',x===b));if(qDate)slots();});
  async function slots(){
    qSlot=null;$('qForm').classList.add('hidden');$('qMove').classList.add('hidden');$('qSlots').innerHTML='<p class="muted">Checking…</p>';
    try{
      const out=await RehabPass.post('/clinic/tool',{c:slug,name:'find_slots',args:{date:qDate,part_of_day:qPart}});
      if(!out.slots||!out.slots.length){$('qSlots').innerHTML='<p class="muted">Nothing free then — try another day or time.</p>';return;}
      $('qSlots').innerHTML='';
      out.slots.forEach(s=>{const b=document.createElement('button');b.type='button';
        b.innerHTML='<b>'+esc(s.when.split(', ')[1]||s.when)+'</b><small>'+esc(s.therapist)+'</small>';
        b.onclick=()=>{qSlot=s;$('qSlots').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));$('qErr').textContent='';
          if(moving){$('qMoveText').textContent='Move '+moving.when+' → '+s.when+' with '+s.therapist+'?';$('qMove').classList.remove('hidden');return;}
          $('qForm').classList.remove('hidden');$('qName').focus();};
        $('qSlots').appendChild(b);});
    }catch(e){$('qSlots').innerHTML='<p class="err">'+(e.status===429?'Too many tries — please wait a minute.':'Couldn’t load the times — check your internet and try again.')+'</p>';}
  }
  function details(){
    const name=$('qName').value.trim(),phone=$('qPhone').value.trim(),why=$('qWhy').value.trim();
    if(!name)return $('qErr').textContent='Please write the patient’s name.',null;
    if(phone.replace(/\D/g,'').length<10)return $('qErr').textContent='Please write a mobile number we can call (like 03xx xxxxxxx).',null;
    if(why.length<3)return $('qErr').textContent='Please tell us briefly what the problem is.',null;
    return {name,phone,complaint:why};
  }
  $('qBook').onclick=async()=>{
    const d=details();if(!d||!qSlot)return;
    $('qBook').disabled=true;$('qErr').textContent='';
    try{
      const out=await RehabPass.post('/clinic/tool',{c:slug,name:'book_appointment',args:Object.assign({slot_id:qSlot.slot_id,red_flags_checked:true},d)});
      if(out.emergency){showEmergency(out.advice);return;}
      if(!out.booked){$('qErr').textContent=out.error||'Couldn’t book.';if(/no longer free/.test(out.error||''))slots();return;}
      showBooking(Object.assign({phone:d.phone},out));$('quick').open=false;$('qForm').classList.add('hidden');$('qSlots').innerHTML='';
      add('her','You’re booked for **'+out.when+'** with '+out.therapist+'. Your code is **'+out.code+'**.');
    }catch(e){$('qErr').textContent=e.status===429?'Too many bookings from this connection — please call the clinic.':'Couldn’t book — check your internet and try again.';}
    finally{$('qBook').disabled=false;}
  };
  $('qYes').onclick=()=>{
    showEmergency();
    RehabPass.post('/clinic/tool',{c:slug,name:'flag_emergency',args:{summary:('Patient said they have a red-flag symptom. '+[$('qName').value.trim(),$('qWhy').value.trim()].filter(Boolean).join(': ')).slice(0,300),phone:$('qPhone').value.trim(),source:'booking form'}}).catch(()=>{});
  };

  /* ── move a booking: pick the new time in the same day/slot picker ── */
  function startMove(b,phone){
    moving={code:b.code,phone,when:b.when};$('qMove').classList.add('hidden');$('qSlots').innerHTML='<p class="muted">Pick a new day for your '+esc(b.when)+' appointment.</p>';
    $('quick').querySelector('summary').firstChild.textContent='Change your time ';openQuick();
  }
  function stopMove(){moving=null;$('qMove').classList.add('hidden');$('qSlots').innerHTML='';$('quick').querySelector('summary').firstChild.textContent='Book without talking ';}
  $('qMoveStop').onclick=()=>{stopMove();$('quick').open=false;};
  $('qMoveGo').onclick=async()=>{
    if(!moving||!qSlot)return;
    $('qMoveGo').disabled=true;
    try{
      const out=await RehabPass.post('/clinic/tool',{c:slug,name:'move_appointment',args:{code:moving.code,phone:moving.phone,slot_id:qSlot.slot_id}});
      if(!out.moved){$('qErr').textContent=out.error||'Couldn’t move it.';if(/no longer free/.test(out.error||''))slots();return;}
      const phone=moving.phone;stopMove();$('quick').open=false;$('mOut').innerHTML='';
      showBooking(Object.assign({phone},out));add('her','Done — your appointment is now **'+out.when+'** with '+out.therapist+'. Same code: **'+out.code+'**.');
    }catch(e){$('qErr').textContent='Couldn’t connect — try again.';}
    finally{$('qMoveGo').disabled=false;}
  };
  $('bkMove').onclick=()=>{const b=shown;if(!b)return;const phone=b.phone||prompt('Your mobile number, to confirm:');if(phone)startMove(b,phone);};

  /* ── find or cancel a booking ── */
  $('mFind').onclick=async()=>{
    $('mErr').textContent='';$('mOut').innerHTML='';
    const phone=$('mPhone').value.trim(),name=$('mName').value.trim();
    if(!phone||!name){$('mErr').textContent='Please write the mobile number and name used for the booking.';return;}
    try{
      const out=await RehabPass.post('/clinic/tool',{c:slug,name:'my_bookings',args:{phone,name}});
      if(!out.found){$('mErr').textContent='No upcoming appointment matches that number and name. Check them, or talk to Danisa.';return;}
      out.bookings.forEach(b=>{const el=document.createElement('div');el.className='item';
        el.innerHTML='<div><b>'+esc(b.when)+'</b><span class="sub">'+esc(b.therapist)+' · code '+esc(b.code)+'</span></div><div class="row" style="flex:0 0 auto"><button class="small" data-m>Change time</button><button class="small" data-x>Cancel</button></div>';
        el.querySelector('[data-m]').onclick=()=>startMove(b,phone);
        el.querySelector('[data-x]').onclick=async()=>{
          if(!confirm('Cancel your appointment on '+b.when+'?'))return;
          const r=await RehabPass.post('/clinic/tool',{c:slug,name:'cancel_appointment',args:{code:b.code,phone}}).catch(()=>({}));
          if(r.cancelled){el.querySelector('.sub').textContent='Cancelled';el.querySelector('.row').remove();const m=mine();if(m&&m.code===b.code){remember(null);$('booked').classList.add('hidden');}}
          else $('mErr').textContent=r.error||'Couldn’t cancel — please call the clinic.';
        };
        $('mOut').appendChild(el);});
    }catch(e){$('mErr').textContent=e.status===429?'Too many tries — please wait a minute.':'Couldn’t connect — try again.';}
  };

  $('orb').onclick=()=>{if(call)call.end();else startCall();};
  $('orb').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('orb').click();}};
  $('end').onclick=()=>call&&call.end();
  $('mute').onclick=()=>{if(call)$('mute').textContent=call.mute()?'Unmute':'Mute';};
  load();
})();

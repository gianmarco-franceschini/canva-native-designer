/* Errori dei moduli accanto al campo (letti anche dagli screen reader) */
window.clearFieldErrors=function(f){
  [].forEach.call(f.querySelectorAll('.field-error'),function(p){p.parentNode.removeChild(p)});
  [].forEach.call(f.querySelectorAll('[aria-invalid]'),function(i){i.removeAttribute('aria-invalid');i.removeAttribute('aria-describedby')});
};
window.fieldError=function(f,input,msg){
  window.clearFieldErrors(f);
  var a=input.closest('label')||input;
  if(a.parentNode.classList.contains('appt-2'))a=a.parentNode;
  var p=document.createElement('p');p.className='field-error';p.setAttribute('role','alert');
  p.id=(f.id||'ap')+'-err-'+input.name;p.textContent=msg;
  a.parentNode.insertBefore(p,a.nextSibling);
  input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',p.id);
  input.focus();
};

(function(){
  var header=document.querySelector('.site-header');
  var btn=document.querySelector('.menu-btn');
  var menu=document.getElementById('menu');
  var dd=document.querySelector('.dd');
  var ddBtn=document.querySelector('.dd-btn');
  var desktop=window.matchMedia('(min-width:1021px)');

  var ddPanel=document.getElementById('dd-aree');
  var ddT,openedByHover=false;
  /* I menu chiusi non devono essere raggiungibili con il tasto Tab */
  function syncMenuFocus(){
    var closed=!desktop.matches&&!menu.classList.contains('open');
    menu.toggleAttribute('inert',closed);
    if(ddPanel)ddPanel.toggleAttribute('inert',closed||!dd.classList.contains('open'));
  }
  function setDd(open){
    clearTimeout(ddT);
    if(!open)openedByHover=false;
    dd.classList.toggle('open',open);
    ddBtn.setAttribute('aria-expanded',String(open));
    syncMenuFocus();
  }
  function setMenu(open){
    menu.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',String(open));
    btn.setAttribute('aria-label',open?'Chiudi il menu':'Apri il menu');
    if(!open)setDd(false);
    syncMenuFocus();
  }
  syncMenuFocus();
  if(btn&&menu){
    btn.addEventListener('click',function(){setMenu(!menu.classList.contains('open'))});
    menu.addEventListener('click',function(e){if(e.target.closest('a'))setMenu(false)});
  }
  if(dd&&ddBtn){
    ddBtn.addEventListener('click',function(e){
      e.stopPropagation();
      // Su computer un clic dopo il passaggio del mouse conferma l'apertura; da tastiera apre/chiude
      if(desktop.matches&&e.detail>0&&openedByHover){openedByHover=false;setDd(true)}
      else setDd(!dd.classList.contains('open'));
    });
    dd.addEventListener('mouseenter',function(){
      clearTimeout(ddT);
      if(desktop.matches&&!dd.classList.contains('open')){openedByHover=true;setDd(true)}
    });
    dd.addEventListener('mouseleave',function(){
      clearTimeout(ddT);
      if(desktop.matches)ddT=setTimeout(function(){
        if(!dd.querySelector(':focus-visible'))setDd(false); // resta aperta solo se si naviga con la tastiera
      },250);
    });
    dd.addEventListener('focusout',function(){
      if(desktop.matches)setTimeout(function(){
        if(!dd.contains(document.activeElement)&&!dd.matches(':hover'))setDd(false);
      },0);
    });
    document.addEventListener('click',function(e){if(!dd.contains(e.target))setDd(false)});
  }
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      if(dd&&dd.classList.contains('open')){setDd(false);ddBtn.focus();}
      else if(menu&&menu.classList.contains('open')){setMenu(false);btn.focus();}
    }
  });
  desktop.addEventListener&&desktop.addEventListener('change',function(){setMenu(false);setDd(false)});

  function onScroll(){header&&header.classList.toggle('scrolled',window.scrollY>8)}
  window.addEventListener('scroll',onScroll,{passive:true});onScroll();

  var y=document.getElementById('y');if(y)y.textContent=new Date().getFullYear();

  // Comparsa delle sezioni durante lo scorrimento: parte poco prima che l'elemento entri nello schermo,
  // gli elementi che compaiono insieme si susseguono a piccoli intervalli; scorrimento veloce e salti ai link sono gestiti
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    var els=[].slice.call(document.querySelectorAll('.card, .perk, .first'));
    els=els.filter(function(el){return el.getBoundingClientRect().top>window.innerHeight});
    els.forEach(function(el){el.classList.add('reveal')});
    function done(el){ // a comparsa finita l'elemento torna normale (le sue animazioni al passaggio del mouse restano quelle originali)
      el.classList.remove('reveal','in','instant');el.style.transitionDelay='';
    }
    function show(el,instant,delay){
      if(el.__shown)return;el.__shown=true;
      els=els.filter(function(x){return x!==el});
      if(instant){el.classList.add('instant','in');done(el);return}
      el.style.transitionDelay=delay+'ms';
      el.classList.add('in');
      var fin=function(ev){if(ev&&ev.target!==el)return;el.removeEventListener('transitionend',fin);done(el)};
      el.addEventListener('transitionend',fin);
      setTimeout(fin,1400+delay);
    }
    function sweep(){ // elementi già superati (salto a un link o scorrimento molto veloce): subito visibili, senza animazione
      els.slice().forEach(function(el){if(el.getBoundingClientRect().bottom<0)show(el,true)});
    }
    if('IntersectionObserver' in window){
      var io=new IntersectionObserver(function(entries){
        var vis=entries.filter(function(e){return e.isIntersecting}).sort(function(a,b){
          var ra=a.boundingClientRect,rb=b.boundingClientRect;return ra.top-rb.top||ra.left-rb.left});
        vis.forEach(function(e,i){io.unobserve(e.target);show(e.target,false,Math.min(i,3)*80)});
      },{rootMargin:'0px 0px 8% 0px',threshold:0.01});
      els.forEach(function(el){io.observe(el)});
      var ticking=false;
      window.addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(function(){ticking=false;sweep()})}},{passive:true});
      window.addEventListener('hashchange',function(){setTimeout(sweep,60)});
    }else{
      els.slice().forEach(function(el){show(el,true)});
    }
    window.addEventListener('beforeprint',function(){els.slice().forEach(function(el){show(el,true)})});
  }
})();

/* Modulo "Richiedi un appuntamento" (finestra a comparsa) */
(function(){
  var triggers=document.querySelectorAll('[data-appt]');
  if(!triggers.length||!window.HTMLDialogElement)return; // senza supporto resta il link ai contatti
  var css=document.querySelector('link[rel="stylesheet"][href$="style.css"]');
  var action=css?css.href.replace(/style\.css(\?.*)?$/,'contact.php'):'contact.php';
  var privacy=action.replace(/contact\.php$/,'privacy.html');
  var d=document.createElement('dialog');d.className='appt';d.setAttribute('aria-labelledby','appt-title');
  d.innerHTML=
  '<form method="post" action="'+action+'" class="appt-f" novalidate>'+
  '<button type="button" class="appt-x" aria-label="Chiudi">×</button>'+
  '<h2 id="appt-title">Richiedi un appuntamento</h2>'+
  '<p class="appt-intro">Lasci un recapito: lo studio la ricontatterà per fissare il primo colloquio. Prima di conferire l\'incarico riceverà un preventivo scritto.</p>'+
  '<input type="hidden" name="tipo" value="appuntamento"><input type="hidden" name="t">'+
  '<div aria-hidden="true" style="position:absolute;left:-9999px"><label>Non compilare<input name="sito_web" tabindex="-1" autocomplete="off"></label></div>'+
  '<label>Nome e cognome *<input name="nome" required maxlength="100" autocomplete="name"></label>'+
  '<div class="appt-2"><label>Telefono<input name="telefono" type="tel" maxlength="40" autocomplete="tel"></label>'+
  '<label>Email<input name="email" type="email" maxlength="150" autocomplete="email"></label></div>'+
  '<p class="appt-hint">Indichi almeno un recapito: telefono oppure email.</p>'+
  '<details class="appt-more"><summary>Aggiungi argomento e una breve nota (facoltativo)</summary>'+
  '<label>Argomento<select name="area"><option value="">— Non indicato —</option><option>Separazione o divorzio</option><option>Affidamento e mantenimento dei figli</option><option>Mediazione familiare</option><option>Amministrazione di sostegno</option><option>Convivenze e unioni civili</option><option>Altro</option></select></label>'+
  '<label>Breve nota<textarea name="messaggio" maxlength="2000" placeholder="Non inserisca dati sensibili"></textarea></label>'+
  '</details>'+
  '<label class="chk"><input type="checkbox" name="privacy" value="1" required><span>Ho letto l\'<a href="'+privacy+'" target="_blank">informativa privacy<span class="sr"> (si apre in una nuova scheda)</span></a>.</span></label>'+
  '<button class="btn" type="submit">Invia la richiesta</button>'+
  '<p class="appt-esito" role="status" aria-live="polite"></p>'+
  '<p class="appt-alt">Preferisce telefonare? <a href="tel:+390459690450">045 9690450</a></p>'+
  '</form>';
  document.body.appendChild(d);
  var f=d.querySelector('form'),e=d.querySelector('.appt-esito'),last;
  function open(ev){ev.preventDefault();last=this;f.t.value=Math.floor(Date.now()/1000);e.textContent='';clearFieldErrors(f);
    var m=document.getElementById('menu');if(m&&m.classList.contains('open')){var mb=document.querySelector('.menu-btn');if(mb)mb.click()}
    var a=this.getAttribute('data-area');f.area.value=a||'';
    d.showModal();document.documentElement.classList.add('noscroll');setTimeout(function(){f.nome.focus()},50)}
  for(var i=0;i<triggers.length;i++)triggers[i].addEventListener('click',open);
  function close(){d.close()}
  d.addEventListener('close',function(){document.documentElement.classList.remove('noscroll');if(last)last.focus()});
  d.querySelector('.appt-x').addEventListener('click',close);
  window.addEventListener('hashchange',function(){if(d.open)close()});
  d.addEventListener('click',function(ev){if(ev.target===d)close()});
  f.addEventListener('submit',function(ev){
    ev.preventDefault();
    var tel=f.telefono.value.trim(),em=f.email.value.trim();
    e.textContent='';
    if(!f.nome.value.trim()){fieldError(f,f.nome,'Indichi nome e cognome.');return}
    if(!tel&&!em){fieldError(f,f.telefono,'Indichi almeno un recapito: telefono oppure email.');return}
    if(em&&!f.email.checkValidity()){fieldError(f,f.email,'L\'indirizzo email non sembra corretto.');return}
    if(!f.privacy.checked){fieldError(f,f.privacy,'Confermi di aver letto l\'informativa privacy.');return}
    clearFieldErrors(f);
    var b=f.querySelector('button[type=submit]');b.disabled=true;e.textContent='Invio in corso…';
    fetch(action,{method:'POST',body:new FormData(f),headers:{Accept:'application/json'}})
    .then(function(r){if((r.headers.get('content-type')||'').indexOf('json')<0)throw 0;return r.json()})
    .then(function(x){e.textContent=x.message;if(x.ok){f.reset()}b.disabled=false})
    .catch(function(){e.textContent='Invio non riuscito. Chiami lo studio al 045 9690450.';b.disabled=false});
  });
})();

/* Scorrimento morbido verso le sezioni (uguale su tutti i browser) */
(function(){
  var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function headerH(){var h=document.querySelector('.site-header');return h?h.offsetHeight:0}
  function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2}
  function smoothTo(el){
    var start=window.scrollY,target=Math.max(0,el.getBoundingClientRect().top+start-headerH()-12);
    if(reduce){window.scrollTo(0,target);return}
    var dist=target-start,dur=Math.min(1100,Math.max(450,Math.abs(dist)*0.45)),t0=null;
    document.documentElement.style.scrollBehavior='auto';
    function step(ts){if(t0===null)t0=ts;var p=Math.min(1,(ts-t0)/dur);window.scrollTo(0,start+dist*ease(p));
      if(p<1)requestAnimationFrame(step);else document.documentElement.style.scrollBehavior=''}
    requestAnimationFrame(step);
  }
  window.smoothTo=smoothTo;
  document.addEventListener('click',function(ev){
    var a=ev.target.closest&&ev.target.closest('a[href*="#"]');if(!a||a.hasAttribute('data-appt'))return;
    var url=new URL(a.href,location.href);
    if(url.pathname!==location.pathname||!url.hash||url.hash.length<2)return;
    var el=document.getElementById(decodeURIComponent(url.hash.slice(1)));if(!el)return;
    ev.preventDefault();smoothTo(el);history.pushState(null,'',url.hash);
  });
  /* Voce del menu evidenziata in base alla sezione visibile */
  var links=[].slice.call(document.querySelectorAll('.menu>a[href*="#"]')).filter(function(a){var u=new URL(a.href,location.href);return u.pathname===location.pathname&&document.getElementById(u.hash.slice(1))});
  if(!links.length)return;
  var ticking=false;
  function spy(){ticking=false;var y=headerH()+80,cur=null;
    links.forEach(function(a){var s=document.getElementById(new URL(a.href).hash.slice(1));if(s.getBoundingClientRect().top<=y)cur=a});
    if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4)cur=links[links.length-1];
    links.forEach(function(a){a.classList.toggle('active',a===cur)})}
  window.addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(spy)}},{passive:true});spy();
})();

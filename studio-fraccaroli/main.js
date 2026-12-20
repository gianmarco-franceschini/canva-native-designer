(function(){
  var header=document.querySelector('.site-header');
  var btn=document.querySelector('.menu-btn');
  var menu=document.getElementById('menu');
  var dd=document.querySelector('.dd');
  var ddBtn=document.querySelector('.dd-btn');
  var desktop=window.matchMedia('(min-width:1021px)');

  function setMenu(open){
    menu.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',open);
    btn.setAttribute('aria-label',open?'Chiudi il menu':'Apri il menu');
  }
  function setDd(open){
    dd.classList.toggle('open',open);
    ddBtn.setAttribute('aria-expanded',open);
  }
  if(btn&&menu){
    btn.addEventListener('click',function(){setMenu(!menu.classList.contains('open'))});
    menu.addEventListener('click',function(e){
      if(e.target.closest('a')){setMenu(false);setDd(false);}
    });
  }
  if(dd&&ddBtn){
    ddBtn.addEventListener('click',function(e){e.stopPropagation();setDd(!dd.classList.contains('open'))});
    dd.addEventListener('mouseenter',function(){if(desktop.matches)setDd(true)});
    dd.addEventListener('mouseleave',function(){if(desktop.matches)setDd(false)});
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

  // Comparsa delle sezioni durante lo scorrimento (robusta anche con scorrimento veloce e salti ai link)
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    var els=[].slice.call(document.querySelectorAll('section h2, .rule, .card, .steps > div, .info p, .box, details, .ph, form, .doc h2, .doc > p, .doc ul, .cta'));
    els=els.filter(function(el){return el.getBoundingClientRect().top>window.innerHeight});
    els.forEach(function(el){
      el.classList.add('reveal');
      if(el.matches('.card, .steps > div'))el.style.transitionDelay=(Array.prototype.indexOf.call(el.parentNode.children,el)%4)*80+'ms';
    });
    var ticking=false;
    function check(){
      ticking=false;
      var limit=window.innerHeight*0.94;
      if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4)limit=1e9;
      els=els.filter(function(el){
        if(el.getBoundingClientRect().top<limit){el.classList.add('in');return false}
        return true;
      });
      if(!els.length){window.removeEventListener('scroll',onS);window.removeEventListener('resize',onS)}
    }
    function onS(){if(!ticking){ticking=true;requestAnimationFrame(check)}}
    window.addEventListener('scroll',onS,{passive:true});
    window.addEventListener('resize',onS);
    window.addEventListener('load',check);
    window.addEventListener('hashchange',function(){setTimeout(check,50)});
    window.addEventListener('beforeprint',function(){els.forEach(function(el){el.classList.add('in')})});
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
  '<form method="post" action="'+action+'" class="appt-f">'+
  '<button type="button" class="appt-x" aria-label="Chiudi">×</button>'+
  '<h2 id="appt-title">Richiedi un appuntamento</h2>'+
  '<p class="appt-intro">Compili i campi: lo studio la ricontatterà per concordare giorno e ora del colloquio.</p>'+
  '<input type="hidden" name="tipo" value="appuntamento"><input type="hidden" name="t">'+
  '<div aria-hidden="true" style="position:absolute;left:-9999px"><label>Non compilare<input name="sito_web" tabindex="-1" autocomplete="off"></label></div>'+
  '<label>Nome e cognome *<input name="nome" required maxlength="100" autocomplete="name"></label>'+
  '<div class="appt-2"><label>Telefono *<input name="telefono" type="tel" required maxlength="40" autocomplete="tel"></label>'+
  '<label>Email *<input name="email" type="email" required maxlength="150" autocomplete="email"></label></div>'+
  '<label>Argomento<select name="area"><option>Separazione o divorzio</option><option>Affidamento e mantenimento dei figli</option><option>Mediazione familiare</option><option>Amministrazione di sostegno</option><option>Convivenze e unioni civili</option><option>Altro</option></select></label>'+
  '<fieldset><legend>Giorni preferiti</legend><div class="appt-days">'+
  ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì'].map(function(g){return '<label class="pill"><input type="checkbox" name="giorni[]" value="'+g+'"><span>'+g+'</span></label>'}).join('')+
  '</div></fieldset>'+
  '<fieldset><legend>Fascia oraria</legend><div class="appt-days">'+
  ['Indifferente','Mattina','Pomeriggio'].map(function(g,i){return '<label class="pill"><input type="radio" name="fascia" value="'+g+'"'+(i?'':' checked')+'><span>'+g+'</span></label>'}).join('')+
  '</div></fieldset>'+
  '<label>Breve nota (facoltativa)<textarea name="messaggio" maxlength="2000" placeholder="Non inserisca dati sensibili"></textarea></label>'+
  '<label class="chk"><input type="checkbox" name="privacy" value="1" required><span>Ho letto l\'<a href="'+privacy+'" target="_blank">informativa privacy</a> e acconsento al trattamento dei dati per essere ricontattato/a.</span></label>'+
  '<button class="btn" type="submit">Invia la richiesta</button>'+
  '<p class="appt-esito" role="status" aria-live="polite"></p>'+
  '<p class="appt-alt">Preferisce telefonare? <a href="tel:+390459690450">045 9690450</a></p>'+
  '</form>';
  document.body.appendChild(d);
  var f=d.querySelector('form'),e=d.querySelector('.appt-esito'),last;
  function open(ev){ev.preventDefault();last=this;f.t.value=Math.floor(Date.now()/1000);e.textContent='';
    var m=document.getElementById('menu');if(m&&m.classList.contains('open')){var mb=document.querySelector('.menu-btn');if(mb)mb.click()}
    var a=this.getAttribute('data-area');if(a)f.area.value=a;
    d.showModal();document.documentElement.classList.add('noscroll');setTimeout(function(){f.nome.focus()},50)}
  for(var i=0;i<triggers.length;i++)triggers[i].addEventListener('click',open);
  function close(){d.close()}
  d.addEventListener('close',function(){document.documentElement.classList.remove('noscroll');if(last)last.focus()});
  d.querySelector('.appt-x').addEventListener('click',close);
  window.addEventListener('hashchange',function(){if(d.open)close()});
  d.addEventListener('click',function(ev){if(ev.target===d)close()});
  f.addEventListener('submit',function(ev){
    ev.preventDefault();var b=f.querySelector('button[type=submit]');b.disabled=true;e.textContent='Invio in corso…';
    fetch(action,{method:'POST',body:new FormData(f),headers:{Accept:'application/json'}})
    .then(function(r){if((r.headers.get('content-type')||'').indexOf('json')<0)throw 0;return r.json()})
    .then(function(x){e.textContent=x.message;if(x.ok){f.reset()}b.disabled=false})
    .catch(function(){e.textContent='Invio non riuscito. Chiami lo studio al 045 9690450.';b.disabled=false});
  });
})();

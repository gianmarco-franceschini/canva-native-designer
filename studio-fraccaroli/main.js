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

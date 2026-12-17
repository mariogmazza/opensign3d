const video=document.querySelector('#demo');
const buttons=[...document.querySelectorAll('[data-chapter]')];
function choose(i){buttons.forEach((b,j)=>{if(i===j)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');});}
buttons.forEach((b,i)=>b.addEventListener('click',()=>{
  const time=Number(b.dataset.time||0);
  if(!Number.isFinite(time))return;
  // Setting currentTime before metadata records the default start position,
  // keeping playback initiated by the user's action on mobile Safari.
  video.currentTime=time;
  choose(i);
  video.play().catch(()=>{});
  if (matchMedia('(max-width: 780px)').matches) {
    const bounds=video.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
      video.scrollIntoView({block:'center',behavior:reducedMotion?'auto':'smooth'});
    }
  }
}));
video.addEventListener('timeupdate',()=>{
  let i=0;
  for(let j=0;j<buttons.length;j++)if(video.currentTime+.15>=Number(buttons[j].dataset.time))i=j;
  choose(i);
});
video.addEventListener('error',()=>{document.querySelector('#video-fallback').hidden=false;});
choose(0);

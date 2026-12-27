// Desktop channels use the centre track in the lobby and a reading column in a call.
// Keep the form outside the app's frequently replaced DOM so that typing and uploads
// survive sidebar refreshes, voice transitions and layout changes.
export function dockConversation(sheet, close) {
  const life = new AbortController();
  const {signal} = life;
  let previous, current;
  function position() {
    const surface = document.querySelector('.classic-lobby .v55-connect-surface');
    const call = document.querySelector('.room-shell');
    const docking = innerWidth >= 900 && surface ? 'workspace' : call ? 'call' : 'overlay';
    if (sheet.dataset.dock !== docking) sheet.dataset.dock = docking;
    if (surface !== previous) {
      if (previous) { observer.unobserve(previous); previous.inert = false; }
      previous = surface;
      if (surface) observer.observe(surface);
    }
    if (!surface) return;
    surface.inert = docking === 'workspace';
    if (docking !== 'workspace') return;
    const rect = surface.getBoundingClientRect();
    const pos = [rect.x,rect.y,rect.width,rect.height].map(Math.round);
    if (pos.join() === current) return;
    current = pos.join();
    for (const [i, property] of ['left','top','width','height'].entries()) {
      sheet.style.setProperty('--vn-sheet-'+property, pos[i]+'px');
    }
  }
  const observer = new ResizeObserver(position);
  const root = document.getElementById('app');
  const tree = new MutationObserver(position);
  if (root) tree.observe(root,{childList:true});
  window.addEventListener('resize',position,{signal});
  document.addEventListener('click',e => {
    if (e.target.closest('#vnGoHome,#newRoomRail,#joinRoomRail,[data-recent-room],#mainVoiceChannel,#lobbyConnectNav,#chatToggle,.room-shell #vnMixButton,.room-shell #presenceToggle')) close();
  },{capture:true,signal});
  position();
  return () => {
    observer.disconnect();
    tree.disconnect();
    life.abort();
    if (previous) previous.inert = false;
  };
}

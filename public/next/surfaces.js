// Project the state of the few *owners* that affect other UI surfaces.
// A body:has(...) selector is expensive here. In Chromium even a new text
// node in the reader can otherwise invalidate the whole, unrelated lobby.
// Never observe chat rows, audio meters, participant tiles or descendants.
export function watchSurfaces(app) {
  const {body} = app.ownerDocument;
  const flag = (name, on) => body.toggleAttribute('data-vn-' + name, !!on);
  let main;
  function panels() {
    const room = main?.matches('.room-shell');
    flag('in-call', room);
    flag('connecting', main?.matches('.connect-open'));
    flag('call-chat', room && main.matches('.chat-panel-open'));
    flag('mobile-pane', room && main.matches('.mobile-members-open,.mobile-channels-open'));
    flag('tool-dock', room && main.matches('.vn-tools-docked'));
  }
  const panel = new MutationObserver(panels);
  function mount() {
    const next = app.querySelector(':scope > main');
    if (next === main) return;
    panel.disconnect();
    main = next;
    if (main) panel.observe(main, {attributeFilter:['class']});
    panels();
  }
  // During a modal-to-modal transition both backdrops may still be present.
  // Read the current stack, including a sheet in its exit animation.
  function modals() {
    flag('modal', body.querySelector(':scope > .modal-bg'));
    flag('profile', body.querySelector(':scope > .profile-studio-bg'));
  }
  const owner = new MutationObserver(mount);
  const portals = new MutationObserver(records => {
    for (const record of records) {
      for (const nodes of [record.addedNodes, record.removedNodes]) {
        for (const node of nodes) {
          if (node.matches?.('.modal-bg,.profile-studio-bg')) return modals();
        }
      }
    }
  });
  owner.observe(app, {childList:true});
  portals.observe(body, {childList:true});
  mount();
  modals();
  return () => {
    owner.disconnect();
    panel.disconnect();
    portals.disconnect();
  };
}

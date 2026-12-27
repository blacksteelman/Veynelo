// Profile cards can outlive a track, a popped-out room menu or the room itself.
// Resolve the current peer when activity changes and keep unrelated controls mounted.
export function registerProfileMusic(render) {
  if (customElements.get('veynelo-profile-music')) return;
  class ProfileMusic extends HTMLElement {
    connectedCallback() {
      this.eventName = this.hasAttribute('peer') ? 'veynelo-room-music' : 'veynelo-own-music';
      window.addEventListener(this.eventName, this);
      this.handleEvent();
    }
    disconnectedCallback() {
      window.removeEventListener(this.eventName, this);
    }
    handleEvent() {
      const markup = render(this.getAttribute('peer'), this.hasAttribute('compact')) || '';
      if (this.markup === markup) return;
      this.markup = markup;
      this.hidden = !markup;
      this.innerHTML = markup;
    }
  }
  customElements.define('veynelo-profile-music', ProfileMusic);
}

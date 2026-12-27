import {moreIcons} from './lucide.js';
import {LUCIDE} from '../vendor/icons/lucide.js';
const UI_ICONS = {more:"ellipsis",arrow:"arrow-right",clock:"clock",mic:"mic",headphones:"headphones",settings:"settings",copy:"copy",leave:"log-out",lock:"lock",spark:"sparkles",link:"link",share:"share-2",shield:"shield-check",crown:"crown",unlock:"lock-open",userx:"user-x",users:"users",palette:"palette",image:"image",grid:"layout-grid",check:"check",music:"music",gamepad:"gamepad-2",volume:"volume-2",chat:"message-square-text",send:"send",reply:"reply",screen:"monitor-up",expand:"maximize",game:"gamepad-2",edit:"pencil",trash:"trash-2",search:"search",refresh:"refresh-cw",smile:"smile",poll:"chart-bar",pin:"pin",tv:"tv",dice:"dices",menu:"menu",chevron:"chevron-down",micOff:"mic-off",login:"log-in",userPlus:"user-plus",userMinus:"user-minus",volumeOff:"volume-x",star:"star",monitor:"monitor",hash:"hash",plus:"plus",globe:"globe"};
// Icons that are not in the vendored set — drawn here in the same 24-px line style.
const EXTRA_ICONS = {
  orbit:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/><path d="M3 5l2 2M19 17l2 2"/>',
  tiles:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  stage:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M16 4v16M16 12h6"/><circle cx="9" cy="12" r="3"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2.25c-1.3 1-2 1.25-2 2.5M12 17v.01"/>',
  sliders:'<path d="M4 5h4m4 0h8M4 12h9m4 0h3M4 19h2m4 0h10"/><circle cx="10" cy="5" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="19" r="2"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  profile:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/>',
  keyboard:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M8 15h8"/>',
  pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  waves:'<path d="M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4"/>',
  panel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  signal:'<path d="M4 19v-2M9 19v-6M14 19V9M19 19V5" stroke-width="3"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  chatOff:'<path d="M4 4l16 16M9 4h9a3 3 0 0 1 3 3v8M3 8v12l5-3h5"/>',
  
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 13h6"/><path d="M9 17h4"/>',
  download: '<path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
  bookmark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  forward: '<path d="m14 6 6 6-6 6"/><path d="M20 12H9a5 5 0 0 0-5 5v1"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16"/><path d="M9 3v4"/><path d="M15 3v4"/>',
  server: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01"/><path d="M8 16.5h.01"/>',
  attach: '<path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.8 17.1a1.7 1.7 0 0 1-2.4-2.4L15 7"/>'
};
export function icon(name) {
  const common = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  return `<svg ${common}>${LUCIDE[UI_ICONS[name] ?? name] || moreIcons[name] || EXTRA_ICONS[name] || LUCIDE.ellipsis}</svg>`;
}

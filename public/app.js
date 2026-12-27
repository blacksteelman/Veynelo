import {samplePeer,selectedPair} from './next/rtc-stats.js';
import {ordered, visibleMessage, prepareAttempt, findConfirmation, uncertain, unconfirmed, deliveryUnknown, offlineDraft} from './next/delivery.js';
import {linkOrigin,serverAddress} from './next/address.js';
import {mountCallHealth, callReport, previewReport, recordCallEvent} from '/call-health.js?v=17.0.41';
import {mountSupportReport} from '/support-report.js';
import {createSettingsTransfer} from './settings-transfer.js';
import {rememberSession, readSession, clearStoredSession, restoredAudioState, createRoomStateSender, MAX_RECOVERY_ATTEMPTS, signalingRecoveryDelay} from '/room-session.js?v=17.0.41';
import {mountSoundDraft} from '/sound-draft.js';
import {mountMicComparison} from './mic-comparison.js';
import {sendsNow, storedEnterMode} from './enter-send.js';
import { createCollaborationFeatures, bindAnswerMedia, volumePreference, SCREEN_CODECS } from './collaboration.js?v=17.0.41';
import {AVATAR_FRAMES,VOICE_STYLES,avatarFrame,voiceStyle,smoothVoice,effectiveAccent} from './avatar-visuals.js';
import {normalizeRoomDesign,normalizeDesign,loadDesign,saveDesign,applyDesign,DESIGN_PRESETS} from './design.js';
import {openAppearanceStudio} from './appearance-studio.js';
import {createRoomSocial,STATUSES,DND_QUIET,handQueue} from './room-social.js';
import {normalizeReactions,reactionsMarkup,reactionPickerMarkup,mentionedIds,highlightMentions,attachMentionPicker,attachSwipeReply} from './chat-extras.js';
import {musicMarkup} from './music.js';
import {createOwnerPanel} from './owner15.js';
import {registerProfileMusic} from './profile-music.js';
import {createVoiceActivityDetector,visibleVoiceState} from './voice-activity.js';
import {animateArrival,motionAllowed,installExitMotion} from './motion.js';
import {installShortcutHints,bindDropZone,installDialogKeys} from './ui-hints.js';
import {openEmojiPicker,isEmoji} from './emoji-picker.js';
import {POLL_KEYS,parsePoll,pollMarkup,openPollComposer} from './chat-polls.js';
import {prepareChatImage,chatImageMarkup,openImageViewer} from './chat-media.js';
import {createWatchTogether} from './watch-together.js';
import {linkifyHtml,formatChatHtml,plainChatText,youtubeCardMarkup} from './chat-links.js';
import {richChatHtml,bindCodeCopy} from './chat-rich.js';
import {safeUrl,createAttachTray,filesMarkup,bindGallery,previewSlot,fillPreviews} from './chat-files.js?v=17.0.41';
import {installAppUpdateCard, mountUpdateSettingsPanel} from './app-update.js';
import {createChannels} from './channels.js?v=17.0.41';
import {createFriends} from './friends.js';
import {createSchedule} from './schedule.js';
import {loadKeymap,actionForKey,keyLabel,openKeymapDialog,mountKeymapEditor,KEY_ACTIONS} from './keymap.js';
import {createNotifyCenter} from './notify-center.js';
import {maybeShowWhatsNew, showWhatsNew} from './whats-new.js';
import {parseRoulette,rouletteMarkup,spinRoulette,openRouletteComposer,chatCommand} from './chat-roulette.js';
import {icon} from './next/icons.js';
import {homeHeader,homeNav,homeIntro,serverLabel,placeUtilities} from './next/home.js';
import {installControls,attachSliders,paintSlider,setMeter} from './next/controls.js';
import {initials,inkStyle,portrait,portraitContents,installPortraits} from './next/portrait.js';
import {viewSwitch,roomOptions,callSummary,callAccess,voiceRows,groupRoomNav} from './next/room.js';
import {makeConsole,studioControl,studioMarkup} from './next/console.js';
import {selectSegment} from './next/segments.js';
import {dockInfluence} from './next/interactions.js';
installControls();
installPortraits();
import {installTerminalWorld} from './terminal-world.js';
import {installOliveWorld} from './olive-world.js';
import {installFramePace, frameGap} from './frame-pace.js';
import {installOpenInApp, bindRoomAddress} from './open-in-app.js';
import {installLobbyKeys} from './lobby-keys.js';
import {installNavWidth} from './nav-width.js';
import {installLinkBar} from './link-bar.js';
import {installFrameDrag} from './frame-drag.js';
import {installTouchGestures} from './touch-gestures.js';

import {VIEWS_KEY, readViews, rememberView, viewFor} from './room-views.js';
installLobbyKeys(); installNavWidth();
import {installAvatarStill} from './avatar-still.js';
import {loadRoomDraft, saveRoomDraft} from './room-drafts.js';
import {plainMessage} from './plain-error.js';
import {micRecoveryPlan, longAway, offerMicrophone, withdrawMicrophoneOffer, showIosTipsOnce, createRoomWakeLock} from './mobile-call.js';
import {installEntryMotion} from './entry-motion.js';
import {installFirstSteps} from './first-steps.js';
import {installClickGuard} from './click-guard.js';
import {applyTextScale, restructureSettings, SETTINGS_GROUPS, EXTRA_RESET} from './settings-extra.js';
import {mountSettingsSectionPicker} from './settings-extra.js';
applyTextScale();
import {tuneVoiceSdp, createAutoLevel, effectiveVolume, createLinkWatch, linkLine, allowedPercent, LATENCY_MODES, CONNECTION_MODES, targetPlayoutMs, applyReceiverLatency} from './voice-tune.js';
import {hasThemeCue,playThemeCue} from './theme-sounds.js';
import {installRipple,installRoomEntrance,installRootState} from './ui-motion.js';
import {markSvg,wordmarkSvg,brandLockup,roomTile,roomGlyph,roomTileStyle,roomTileInner,ROOM_MARKS,normalizeRoomMark} from './brand.js';
import {attachCreatePreview} from './lobby-preview.js';
import {createChatSearch,createToastCenter,highlightText,reconcileMessages,rememberMessages,chatScrollAnchor,restoreChatScroll,createParticipantInspector,bindDialog} from './conversation.js?v=17.0.41';
import {createOutputRouter,createMicrophoneSwitcher,deviceOptions,microphoneErrorText,mountDeviceChecks,measureMicrophone} from './audio-devices.js?v=17.0.41';
import {avatarStorage,validAvatarSource} from './avatar-storage.js';
import {processMicrophone, warmNoise} from './noise-processing.js?v=17.0.41';
import {setVoicePlayback,updateVoiceVolume,releaseVoicePlayback} from './voice-playback.js';
import {mountWorkspaceLayout} from './workspace-layout.js';
import {createServerPresence} from './server-presence.js';
import {createJoinAttempt, observeJoinResult, releaseJoinSession} from './join-attempt.js';
import {iceTtlMs,iceRefreshDelay,iceCredentialsStale,candidateType,relayTransport,createIceRefresher,createPeerSignalQueue,sendIceCandidateWithRetry} from './ice-config.js';
import {createVoiceMeters} from './voice-meter.js';
import {createLiveField,REACTIONS} from './live-field.js';
import {loudness} from './voice-visual.js';
import {bindCallToolbar, bindVoiceRail, voiceRailMarkup} from './voice-rail.js?v=17.0.41';
import {createEventLine} from './room-events-line.js';
import {UI_SOUNDS,playCue,clipGain,createSoundBus,createSoundPlayback,playClip} from './ui-sounds.js?v=17.0.41';
let currentJoinAttempt=null;
const app = document.getElementById('app');
const CLIENT_VERSION = '17.0.41';
const AVATAR_DATA_LIMIT = 28_000_000;
const AVATAR_SOURCE_LIMIT = 20 * 1024 * 1024;
const AVATAR_MIMES = new Set(['image/png','image/jpeg','image/webp','image/gif']);

function savedVoiceLevel(direction) {
  const value = Number(localStorage.getItem('voxora-voice-' + direction));
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : 100;
}
const state = {
  inputVoiceLevel: savedVoiceLevel('input'),
  outputVoiceLevel: savedVoiceLevel('output'),
  phase: 'lobby',
  roomId: roomFromPath() || randomRoom(),
  lobbyConnectOpen: Boolean(roomFromPath()),
  lobbyRoomIntent: 'join',
  lobbySelectedRoom: null,
  joinNotice: '',
  roomTitle: roomFromPath() || '',
  roomMood: 'aurora',
  roomDesign: normalizeRoomDesign(),
  design: loadDesign(),
  roomEmblem: '✦',
  roomPassword: '',
  roomProtected: false,
  roomOwnerId: '',
  roomClosed: false,
  roomListed: true,
  roomSoundboardPolicy: 'everyone',
  name: localStorage.getItem('voxora-name') || '',
  selfId: '',
  token: '',
  eventToken: '',
  participants: new Map(),
  peers: new Map(),
  pendingCandidates: new Map(),
  peerHardRecovery: new Map(),
  peerRebuilds: new Map(),
  audios: new Map(),
  localTrack: null,
  stream: null,
  eventSource: null,
  iceServers: [],
  iceMode: 'host-only',
  turnConfigured: false,
  builtinStun: false,
  muted: false,
  deafened: false,
  ptt: (() => { try { return localStorage.getItem('voxora-ptt') === '1'; } catch { return false; } })(),
  speaking: false,
  voiceLevel: 0,
  selectedMic: localStorage.getItem('voxora-direct-mic') || '',
  selectedOutput: localStorage.getItem('voxora-direct-output') || '',
  devices: [],
  outputDevices: [],
  micSwitchBusy: false,
  outputSwitchBusy: false,
  processingBusy: false,
  echoCancellation: localStorage.getItem('voxora-echo') !== '0',
  noiseSuppression: localStorage.getItem('voxora-noise') !== '0',
  autoGainControl: localStorage.getItem('voxora-gain') !== '0',
  autoSensitivity: localStorage.getItem('voxora-auto-sensitivity') !== '0',
  levelPeers: localStorage.getItem('voxora-level-peers') !== '0',
  clickGuard: localStorage.getItem('voxora-click-guard') === '1',
  audioQuality: localStorage.getItem('voxora-audio-quality') || 'auto',
  latencyMode: ['low', 'balanced', 'stable'].includes(localStorage.getItem('voxora-latency-mode')) ? localStorage.getItem('voxora-latency-mode') : 'low',
  connectionMode: ['auto', 'direct-prefer', 'relay'].includes(localStorage.getItem('voxora-connection-mode')) ? localStorage.getItem('voxora-connection-mode') : 'auto',
  sensitivity: Math.max(10, Math.min(100, Number(localStorage.getItem('voxora-sensitivity') || 65))),
  inputLevel: 0,
  mutedBeforeDeafen: false,
  signalingRecoveryTimer: null,
  signalingRecovery: null,
  signalingRecoveryAttempt: 0,
  vadContext: null,
  vadTimer: null,
  micRecoveryBusy: false,
  deviceChangeTimer: null,
  copied: false,
  error: '',
  maxRoomSize: 6,
  signalingOnline: false,
  signalingRestarting: false,
  voiceSoloId: '',
  forceRelay: new URLSearchParams(location.search).get('forceRelay') === '1',
  installPrompt: null,
  previewActive: false,
  previewContext: null,
  previewFrame: null,
  healthOk: false,
  serverVersion: '',
  versionMismatch: false,
  serverUptimeSeconds: 0,
  healthLatencyMs: 0,
  serverRooms: 0,
  serverPeers: 0,
  serverRuntime: '',
  serverDeployment: '',
  micPermission: 'unknown',
  lobbyPreflightBusy: false,
  onboardingOpen: false,
  eventSounds: localStorage.getItem('voxora-event-sounds') !== '0',
  uiSoundVolume: Math.max(0, Math.min(100, Number(localStorage.getItem('voxora-ui-sound-volume') || 68))),
  // Other people's events (messages, mentions, hands, joins) have their own level; your own actions use uiSoundVolume.
  notifySoundVolume: Math.max(0, Math.min(100, Number(localStorage.getItem('voxora-notify-sound-volume') ?? 100) || 0)),
  uiAudioContext: null,
  lastUiToneAt: new Map(),
  signalingHadError: false,
  roomJoinedAt: 0,
  roomTicker: null,
  telemetryTimer: null,
  audioUnlockNeeded: false,
  uiTheme: localStorage.getItem('voxora-ui-theme') || 'obsidian',
  uiAccent: localStorage.getItem('voxora-ui-accent') || 'violet',
  avatarFrame: localStorage.getItem('voxora-avatar-frame') || 'neon',
  avatarMotion: localStorage.getItem('voxora-avatar-motion') || 'pulse',
  avatarData: localStorage.getItem('voxora-avatar-data') || '',
  glowIntensity: Math.max(20, Math.min(100, Number(localStorage.getItem('voxora-glow') || 78))),
  compactRoom: localStorage.getItem('voxora-compact-room') === '1',
  // 7.3 introduces the live field; switch to it once, afterwards the user's choice persists.
  roomView: (() => { try { if (!localStorage.getItem('voxora-field-intro')) { localStorage.setItem('voxora-field-intro', '1'); localStorage.setItem('voxora-room-view', 'field'); return 'field'; } } catch {} return localStorage.getItem('voxora-room-view') || (localStorage.getItem('voxora-compact-room') === '1' ? 'compact' : 'grid'); })(),
  roomScene: localStorage.getItem('voxora-room-scene') || 'aurora',
  // «Максимум» by default; a weak machine (few cores, little memory, integrated graphics) starts on «Авто».
  performanceMode: localStorage.getItem('voxora-performance-mode') || (weakMachine() ? 'auto' : 'full'),
  focusSpeaker: localStorage.getItem('voxora-focus-speaker') !== '0',
  effectiveFx: 'balanced',
  batteryLow: false,
  batteryCharging: true,
  autoBitrateCurrent: 0,
  autoBitrateLastChange: 0,
  networkTestResult: null,
  networkTestBusy: false,
  activeSpeakerId: '',
  activeSpeakerSince: 0,
  lifecycleLastTick: performance.now(),
  lifecycleTimer: null,
  wakeRecovery: null,
  backgroundVisualsPaused: document.visibilityState === 'hidden',
  lastWakeRecoveryAt: 0,
  micSystemMutedAt: 0,
  micSystemMuteTimer: null,
  manualRepairBusy: false,
  outputTestBusy: false,
  soundboardVolume: Math.max(0, Math.min(100, Number(localStorage.getItem('voxora-soundboard-volume') || 72))),
  soundboardEnabled: localStorage.getItem('voxora-soundboard-enabled') !== '0',
  soundboardDuckVoice: localStorage.getItem('voxora-soundboard-duck-voice') !== '0',
  soundboardBusy: false,
  startSoundContext: null,
  customSounds: [],
  customSoundsLoaded: false,
  customSoundBuffers: new Map(),
  soundUploadBusy: false,
  soundboardFavorites: [],
  soundboardRecent: [],
  roomEvents: [],
  roomEventsUnread: 0,
  chatMessages: [],
  chatOpen: false,
  chatUnread: 0,
  chatFirstUnreadId: '',
  chatUnreadFrom: '',
  chatNewBelow: 0,
  chatSending: null,
  chatLastTypingAt: 0,
  chatTypers: new Map(),
  chatTypingStopTimer: null,
  chatDraft: '',
  chatReplyTo: null,
  chatReactPicker: '',
  chatEditingId: '',
  chatDraftBeforeEdit: '',
  lastSignalingHeartbeatAt: 0,
  runtimeErrors: [],
  sessionMetrics: {
    startedAt: 0, signalingDrops: 0, signalingRecoveries: 0, signalingStaleRecoveries: 0, wakeRecoveries: 0,
    iceRestarts: 0, hardRebuilds: 0, mediaStalls: 0, outboundStalls: 0, iceRefreshes: 0, bitrateChanges: 0, micRecoveries: 0, playbackRestarts: 0,
    maxRttMs: 0, maxJitterMs: 0, maxLossPct: 0
  }
};

registerProfileMusic((peerId, compact) => {
  const track = peerId ? (state.phase === 'room' && state.participants.get(peerId)?.music) : collaborationFeatures.currentMusic();
  return musicMarkup(track, esc, !compact);
});
const collaborationFeatures = createCollaborationFeatures({state, esc, icon, api, auth, memberKey:()=>channelsUi.memberKey(), showToast, sendSignal: (peerId, payload) => sendSignal(peerId, payload), shareImage: file => sendChatImage(file), openMicrophone, addSpeechTransceiver, audioBitrateTarget, renderLobby, switchRoomSession, handleRoomDeleted, refreshParticipantGrid,routeOutput:target=>outputRouter.apply(target)});
const outputRouter=createOutputRouter({
  getTargets:()=>[...state.audios.values(),state.uiAudioContext,state.startSoundContext,state.outputTestAudio,state.comparisonAudio,...collaborationFeatures.outputTargets()],
  getSelected:()=>state.selectedOutput,createProbe:()=>new Audio(),
  commit: (id, fallbackFor) => {
    state.selectedOutput = id;
    if (fallbackFor) return;
    try { localStorage.setItem('voxora-direct-output', id); } catch {}
  },
  onReturn: () => {
    refreshAudioDeviceUi();
    audioDeviceStatus('Выбранный аудиовыход снова подключён.', 'good');
    showToast('Выбранный аудиовыход снова подключён.', 'good', {key:'audio-output'});
  },
  onFallback: () => {
    refreshAudioDeviceUi();
    audioDeviceStatus('Аудиовыход недоступен. Включён системный выход.');
    showToast('Аудиовыход недоступен. Включён системный выход.', 'neutral', {key:'audio-output'});
  }
});
const microphoneSwitcher=createMicrophoneSwitcher({
  acquire:(deviceId,{signal})=>openMicrophone(deviceId,{signal,fallback:false}),
  current:()=>({session:state.selfId,active:state.phase==='room',muted:state.muted,track:state.localTrack,stream:state.stream}),
  getSenders:()=>[...state.peers.values()].filter(link=>link.pc.connectionState!=='closed').map(link=>link.pc.getTransceivers().find(item=>item.receiver.track.kind==='audio')?.sender),
  commit:({stream,track,deviceId,fallbackFor})=>{
    // The slider may have moved while the new processing graph was loading.
    stream.voxoraProcessing?.setLevel?.(state.inputVoiceLevel);
    state.stream = stream;
    state.localTrack = track;
    if (fallbackFor) {
      stream.voxoraFallbackMic = fallbackFor;
    } else {
      state.selectedMic = deviceId;
      try { localStorage.setItem('voxora-direct-mic',deviceId); } catch {}
    }
    attachMicrophoneLifecycle(track);startVad(track);
  }
});
const toastCenter = createToastCenter({document});
installExitMotion(document); // every .modal-bg closes with the same short fade
installShortcutHints(document); // hover/focus hints with the key for dock and header actions
installRipple(document); installRoomEntrance(document); installRootState(document); // press ripple on primary buttons, dock and cards
setTimeout(() => { if (state.phase !== 'room' && !document.querySelector('.modal-bg')) maybeShowWhatsNew({version: CLIENT_VERSION, icon}); }, 1400);
installFramePace(); installAvatarStill({inCall: () => state.phase === 'room'}); setTimeout(warmNoise, 2500); setTimeout(() => installOpenInApp({mount:bar => { desktopOffer = bar; mountDesktopOffer(); }}).catch(() => {}), 2500); installTerminalWorld({tone: kind => playUiTone(kind)}); installOliveWorld({tone: kind => playUiTone(kind)}); installEntryMotion(); window.__voxoraClickGuard = {redelivered: 0}; installClickGuard({onRedeliver: () => { window.__voxoraClickGuard.redelivered++; }}); document.addEventListener('change', e => { if (e.target?.id !== 'autojoinToggle') return; localStorage.setItem('voxora-autojoin', e.target.checked ? '1' : '0'); showToast(e.target.checked ? 'При следующем запуске VEYNELO зайдёт в последнюю комнату' : 'Автовход выключен', 'good'); });
const firstSteps = installFirstSteps({recentRooms: () => recentRooms(), name: () => state.name, toast: (message, tone) => showToast(message, tone)}); installAppUpdateCard({icon, inRoom: updateBlocked, toast: (message, tone) => showToast(message, tone)});
installDialogKeys(document);
// Own window frame (desktop on Windows): the top strip drags the window, the window buttons take the theme's ink.
if (window.voxoraDesktop?.ownFrame) {
  const root = document.documentElement; root.classList.add('vx-own-frame');
  // 14.0.1: the strip is made of pieces lying only between pressable things (see frame-drag.js)
  installFrameDrag({bandHeight: () => parseFloat(getComputedStyle(root).getPropertyValue('--frame-h')) || 34});
  const hex = value => { const direct = /#[0-9a-f]{6}/i.exec(String(value)); if (direct) return direct[0].toLowerCase(); const m = String(value).match(/[\d.]+/g); if (!m) return ''; const v = /^color\(/.test(value) ? m.slice(0, 3).map(n => Number(n) * 255) : m.slice(0, 3).map(Number); return '#' + v.map(n => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join(''); };
  let sent = '';
  const syncFrame = () => { const ink = hex(getComputedStyle(root).getPropertyValue('--frame-ink') || '') || hex(getComputedStyle(document.body).color); const bg = hex(getComputedStyle(root).getPropertyValue('--frame-bg') || '') || '#00000000'; if (ink && ink + bg !== sent) { sent = ink + bg; callDesktop('setFrame', {color: bg, symbolColor: ink}); } };
  new MutationObserver(() => setTimeout(syncFrame, 60)).observe(root, {attributes: true, attributeFilter: ['data-design', 'data-color-scheme', 'style']});
  setTimeout(syncFrame, 300);
}
document.documentElement.style.setProperty('--vx-version', JSON.stringify(`VEYNELO ${CLIENT_VERSION}`)); // printed in a corner by themes that show a build number («Олива»)
const channelsUi = createChannels({getName: () => state.name.trim(), icon, toast: (message, kind) => showToast(message, kind), tone: kind => playUiTone(kind), joinRoom: (roomId, title, options) => joinRoomById(roomId, title, options), notify: payload => callDesktop('notify', payload)});
// The room chat is one more place for «переслать», the search over everything and links to messages.
channelsUi.setRoom({get id() { return state.roomId; }, get title() { return state.roomTitle || state.roomId; }, active: () => state.phase === 'room' && Boolean(state.roomId), messages: () => state.chatMessages,
  send: payload => api('/api/chat/send', {...auth(), ...payload}),
  open: id => { if (!document.getElementById('chatComposer')?.getClientRects().length) document.getElementById('chatToggle')?.click(); setTimeout(() => jumpToChatMessage(id), 260); }});
const friendsUi = createFriends({conversations: channelsUi, icon, toast: (message, kind) => showToast(message, kind), tone: kind => playUiTone(kind), notify: payload => callDesktop('notify', payload), joinRoom: (id, title) => { if (state.phase === 'room') return showToast(state.roomId === id ? 'Ты уже в этой комнате' : 'Сначала выйди из текущей комнаты', state.roomId === id ? 'neutral' : 'warn'); state.roomId = id; state.roomTitle = title || id; state.roomPassword = ''; state.lobbyConnectOpen = true; state.lobbyRoomIntent = 'join'; state.lobbySelectedRoom = null; state.error = ''; renderLobby(); if (state.name.trim()) joinRoom(); }, onAccount: account => { if (account?.name && !state.name.trim()) { state.name = account.name; localStorage.setItem('voxora-name', state.name); if (state.phase !== 'room') renderLobby(); } }});
// Invite links (/i/<token> → /room/<id>?invite=<token>): the token travels to /api/join; an expired one is explained.
state.inviteToken = (() => { const v = new URLSearchParams(location.search).get('invite') || ''; if (v === 'expired') setTimeout(() => showToast('Приглашение устарело или уже использовано — попроси новую ссылку', 'warn'), 900); return /^[a-f0-9]{24}$/.test(v) ? v : ''; })();
// One-click join from a call invite in a direct message (a fresh room for two).
const notifyCenter = notifyCenterRef = createNotifyCenter({icon, openItem: item => {
  const t = item.target; if (!t || !t.id) return;
  if (t.kind === 'friend-request') { void friendsUi.openRequest(t.id); return; }
  if (t.kind === 'room') {
    if (state.phase === 'room' && state.roomId === t.id) {
      setAnduMobilePanel('chat');
      const token = state.token;
      if (t.messageId) setTimeout(() => {
        if (state.phase === 'room' && state.token === token) jumpToChatMessage(t.messageId);
      }, 260);
    } else showToast(`Это было в чате комнаты «${t.id}» — зайди в неё, чтобы прочитать`, 'neutral');
    return;
  }
  channelsUi.setPending(t); channelsUi.openPending();
}});
// Server events («собираемся в пятницу в 20:00»): the list lives under the channels, reminders come as toasts and cards.
const scheduleUi = createSchedule({channels: channelsUi, icon, toast: (message, kind, options) => showToast(message, kind, options), tone: kind => playUiTone(kind), notify: payload => callDesktop('notify', payload), getName: () => state.name.trim(),
  joinRoom: (id, title) => { if (state.phase === 'room' && state.roomId === id) return showToast('Ты уже в этой комнате', 'neutral'); if (state.phase === 'room') return showToast('Сначала выйди из текущей комнаты', 'warn'); state.roomId = id; state.roomTitle = title || id; state.roomPassword = ''; state.lobbyConnectOpen = true; state.lobbyRoomIntent = 'join'; state.lobbySelectedRoom = null; state.error = ''; renderLobby(); if (state.name.trim()) joinRoom(); }});
// «Отошёл»: when the server owner turned the rule on, a person who is silent and does not touch the computer for
// N minutes is moved to the «Отошёл» room. The move is announced; coming back is one click on the room in the list.
let afkLastInput = Date.now(), afkLastVoice = Date.now(), afkMoving = false;
for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, () => { afkLastInput = Date.now(); }, {passive: true, capture: true});
window.addEventListener('pointermove', () => { if (Date.now() - afkLastInput > 5000) afkLastInput = Date.now(); }, {passive: true});
async function afkTick(forcedIdleSeconds = null) {
  const rule = state.afkRule; if (!rule || state.phase !== 'room' || state.roomId === rule.roomId || afkMoving) return false;
  if (state.speaking && !state.muted) afkLastVoice = Date.now();
  let idle = (Date.now() - afkLastInput) / 1000;
  if (window.voxoraDesktop?.idleSeconds) { try { idle = Math.min(idle, Number(await window.voxoraDesktop.idleSeconds()) || 0) || idle; } catch {} }
  const silent = (Date.now() - afkLastVoice) / 1000, limit = rule.minutes * 60;
  if (forcedIdleSeconds === null ? !(idle >= limit && silent >= limit) : forcedIdleSeconds < limit) return false;
  if (document.querySelector('[data-screen-live]') && state.participants.get(state.selfId)?.screenSharing) return false;   // showing the screen is not «away»
  afkMoving = true; const from = {id: state.roomId, title: state.roomTitle || state.roomId};
  try {
    await Promise.resolve(leaveRoom()); for (let i = 0; i < 40 && state.phase !== 'lobby'; i++) await new Promise(r => setTimeout(r, 100));
    if (state.phase !== 'lobby') return false;
    state.roomId = rule.roomId; state.roomTitle = rule.title; state.roomPassword = ''; state.lobbyConnectOpen = true; state.lobbyRoomIntent = 'join'; state.lobbySelectedRoom = null; state.error = '';
    renderLobby(); await joinRoom();
    showToast(`Ты ${rule.minutes} мин молчал и не трогал компьютер — VEYNELO перенесла тебя из «${from.title}» в «${rule.title}». Вернуться: «Комнаты сервера» → «${from.title}».`, 'neutral', {duration: 60000, key: 'afk-move'});
    return true;
  } finally { afkMoving = false; afkLastInput = afkLastVoice = Date.now(); }
}
setInterval(() => { afkTick().catch(() => {}); }, 30000);
async function refreshServerBadge() { const button = document.getElementById('lobbyServer'); if (!button || !window.voxoraDesktop?.getServers) return; try { const data = await window.voxoraDesktop.getServers(); button.classList.toggle('has-other-unread', data.servers.some(x => !x.active && x.unread)); } catch {} }
setInterval(refreshServerBadge, 45000); setTimeout(refreshServerBadge, 4000);
window.__voxoraDebug = {...(window.__voxoraDebug || {}), screenStats:collaborationFeatures.screenStats, afkTick, stuck: () => [...state.peers.values()].reduce((n, l) => n + (l.nudges || 0), 0), voiceStats: () => Promise.all([...state.peers.values()].map(async l => { const r = await l.pc.getStats(); let o = {}, sent = 0; for (const s of r.values()) { if (s.type === 'outbound-rtp' && s.kind === 'audio' && !sent) sent = s.bytesSent; } for (const s of r.values()) if (s.type === 'inbound-rtp' && s.kind === 'audio' && !o.received) o = {lost: s.packetsLost, received: s.packetsReceived, concealed: s.concealedSamples, total: s.totalSamplesReceived, fec: s.fecPacketsReceived, fecDiscarded: s.fecPacketsDiscarded, jbDelay: s.jitterBufferDelay, jbCount: s.jitterBufferEmittedCount, concealEvents: s.concealmentEvents}; return {...o, sent, state: l.pc.connectionState, sig: l.pc.signalingState + (l.pc.localDescription ? '+L' : '') + (l.pc.remoteDescription ? '+R' : '') + (l.offerInFlight ? '+busy' : ''), rtt: l.rttMs, quality: l.quality}; })), voice: () => ({fmtp: [...state.peers.values()].map(l => (String(l.pc.localDescription?.sdp || '').match(/a=fmtp:\d+ [^\r\n]*useinbandfec[^\r\n]*/) || [''])[0]), out: [...voiceOutApplied], gains: [...state.audios.keys()].map(id => [id, autoLevel.gain(id)]), meters: [...state.audios.keys()].map(id => voiceMeters.state(id)), played: [...state.audios.values()].map(el => ({volume: el.volume, paused: el.paused})), links: [...state.peers].map(([id, l]) => [id, linkLine(l)])})};
function joinRoomById(roomId, title = '', {unlisted = false} = {}) {
  if (state.phase === 'room') { if (state.roomId !== roomId) showToast('Сначала выйди из текущей комнаты, потом нажми «Присоединиться» ещё раз', 'warn'); return; }
  if (state.phase === 'joining') return;
  state.roomId = roomId; state.roomTitle = title ? `Звонок · ${title}`.slice(0, 48) : roomId; state.roomPassword = '';
  if (unlisted) state.roomListed = false;
  state.lobbyConnectOpen = true; state.lobbyRoomIntent = 'join'; state.lobbySelectedRoom = null; state.error = '';
  renderLobby(); if (state.name.trim()) joinRoom();
} // "Терминал" palette: boot log, wrist-computer bar, mascot (decoration only)
const voiceMeters = createVoiceMeters({onLevel: applyMeteredVoice});
const eventLine = createEventLine({esc});
const liveField = createLiveField({state, esc, avatarMarkup, speakingNow, setVolume, toggleMute: toggleRemoteMute, inspect: (id, anchor) => participantInspector.open(id, anchor), activityMarkup: peer => collaborationFeatures.activityMarkup(peer), onDetent: kind => { playUiTone('detent-' + kind); navigator.vibrate?.(8); }, react: sendReaction, greet: sendGreeting, linkState: fieldLinkState, linkStats: id => linkLine(state.peers.get(id)),
  moderation: {openProfile: id => { const p = participant(id); if (!p?.member) return showToast(`${p?.name || 'Участник'} зашёл без ключа устройства — профиля нет`, 'neutral'); friendsUi.openCard({member: p.member, name: p.name}); },
    canGiveWord: () => state.selfId === state.roomOwnerId && state.roomListenOnly, giveWord: (id, allow) => api('/api/room/speak', {...auth(), targetId: id, allow}).then(() => showToast(allow ? 'Слово дано' : 'Слово забрано', 'good', {key: 'listen-only'})).catch(error => showToast(error.message || 'Не получилось', 'warn')),
    canLowerHands: () => state.selfId === state.roomOwnerId, lowerHand: id => { sendSignal(id, {lowerHand: true}).catch(() => showToast('Не получилось — нет связи с сервером', 'warn')); const p = participant(id); if (p?.social) { p.social = {...p.social, hand:false}; liveField.refresh(); refreshSocialCard(); serverPresence.repaint?.(); } }},
  selfActions: {cheer: emoji => sendCheer(emoji), mine: () => social.mine(), muted: () => state.muted, toggleMute: () => setMuted(!state.muted), toggleHand: () => toggleMyHand(), setStatus: status => social.setStatus(status), openProfile: focus => openAppearance(focus)}});
// Hand, status and greetings travel through the per-peer signalling relay (see room-social.js).
const social = createRoomSocial({state, sendSignal, storage: localStorage,
  onChange: id => { liveField.refresh(); refreshSocialCard(id); serverPresence.repaint?.(); },
  onRaisedHand: id => { const name = participant(id)?.name || 'Участник'; eventLine.announce({kind: 'hand', title: name, detail: '✋ хочет сказать'}); playUiTone('hand'); }});
// One path for raising/lowering your hand (H, field pop, self menu, palette): announcement plus cue.
function toggleMyHand() {
  social.toggleHand(); const up = social.mine().hand;
  eventLine.announce({kind:'hand', title:up?'Твоя рука поднята':'Рука опущена', detail:up?'✋ все видят, что ты хочешь сказать':''});
  // Your own action is heard even in «Не беспокоить» (that status only quiets other people).
  playUiTone(up ? 'hand' : 'status', {force: state.eventSounds && social.dnd()});
}
function fieldLinkState(peerId) {
  const link = state.peers.get(peerId), cs = link?.pc?.connectionState;
  if (cs === 'disconnected' || cs === 'failed') return 'reconnecting';
  if (cs !== 'connected') return 'connecting';
  return link.quality === 'poor' ? 'poor' : link.quality === 'fair' ? 'fair' : 'good';
}
function socialBadges(p) {
  const status = STATUSES[p.social?.status], queue = handQueue(state.participants.values()), place = queue.indexOf(p.id) + 1;
  return `${p.social?.hand ? `<small class="hand-tag" title="Хочет сказать">✋${queue.length > 1 ? ' ' + place : ''}</small>` : ''}${status?.icon ? `<small class="status-tag" data-status="${esc(p.social.status)}" title="${esc(status.label)}">${status.icon} ${esc(status.short)}</small>` : ''}`;
}
function refreshSocialCard() {
  for (const card of document.querySelectorAll('[data-peer-card]')) {
    const p = participant(card.dataset.peerCard), name = card.querySelector('.person-name'); if (!p || !name) continue;
    name.querySelectorAll('.hand-tag,.status-tag').forEach(el => el.remove());
    name.insertAdjacentHTML('beforeend', socialBadges(p));
    card.classList.toggle('hand-raised', Boolean(p.social?.hand));
  }
  renderHandQueue();
}
// 14.0: who wants to speak, in the order the hands went up. Everybody sees the line; the host presses a name to give the word
// (the hand goes down, the person is told).
function renderHandQueue() {
  const dock = document.querySelector('.room-content'); if (!dock) return;   // drawn over the bottom of the room area: the call bar clips what hangs above it
  const ids = state.phase === 'room' ? handQueue(state.participants.values()) : [], host = state.selfId === state.roomOwnerId;
  let line = dock.querySelector('.hand-queue');
  if (!ids.length) { line?.remove(); return; }
  if (!line) { line = document.createElement('div'); line.className = 'hand-queue'; line.setAttribute('role', 'status'); dock.append(line);
    line.addEventListener('click', e => { const b = e.target.closest('[data-hand-give]'); if (!b) return; const id = b.dataset.handGive, p = participant(id); sendSignal(id, {lowerHand: true}).catch(() => showToast('Не получилось — нет связи с сервером', 'warn')); if (p?.social) { p.social = {...p.social, hand: false}; refreshSocialCard(); } }); }
  const sig = ids.join(',') + '|' + host; if (line.dataset.sig === sig) return; line.dataset.sig = sig;
  line.innerHTML = `<span class="hand-queue-title">✋ Хотят сказать</span>${ids.slice(0, 6).map((id, i) => { const name = esc(participant(id)?.name || '…'); return host && id !== state.selfId ? `<button type="button" data-hand-give="${esc(id)}" title="Дать слово — рука опустится">${i + 1}. ${name}</button>` : `<span>${i + 1}. ${name}${id === state.selfId ? ' (ты)' : ''}</span>`; }).join('')}${ids.length > 6 ? `<span>+${ids.length - 6}</span>` : ''}${host ? '<small>нажми на имя — дать слово</small>' : ''}`;
}
const greetSeen = new Map();
function sendGreeting(peerId) {
  if (!participant(peerId) || Date.now() - Number(greetSeen.get('out:' + peerId) || 0) < 10_000) return false;
  greetSeen.set('out:' + peerId, Date.now());
  sendSignal(peerId, {greet: true}).catch(() => showToast('Приветствие не дошло — нет связи с сервером', 'warn'));
  playUiTone('greet');
  return true;
}
const watchTogether = createWatchTogether({api, auth, esc, notify: showToast});
const CHEERS = ['👏','🔥','😂','❤️','🎉'];
let lastCheerAt = 0; const cheerSeen = new Map();
function sendCheer(emoji) {
  const now = Date.now();
  if (!isEmoji(emoji) || now - lastCheerAt < 2500) return false;
  lastCheerAt = now;
  for (const p of state.participants.values()) if (p.id !== state.selfId) sendSignal(p.id, {cheer: emoji}).catch(() => {});
  liveField.burst(state.selfId, emoji); playUiTone('reaction');
  return true;
}
function receiveCheer(fromPeer, emoji) {
  if (!isEmoji(emoji) || state.phase !== 'room') return;
  const now = Date.now(); if (now - Number(cheerSeen.get(fromPeer.id) || 0) < 1500) return; cheerSeen.set(fromPeer.id, now);
  liveField.burst(fromPeer.id, emoji); playUiTone('reaction');
}
function receiveGreeting(fromPeer) {
  if (state.phase !== 'room' || Date.now() - Number(greetSeen.get('in:' + fromPeer.id) || 0) < 10_000) return;
  greetSeen.set('in:' + fromPeer.id, Date.now());
  const name = participant(fromPeer.id)?.name || fromPeer.name || 'Участник';
  liveField.reaction(fromPeer.id, state.selfId, '👋');
  eventLine.announce({kind: 'reaction', title: `${name} приветствует тебя`, detail: '👋'});
  playUiTone('greet');
}
const serverPresence=createServerPresence({state,esc,icon,openProfile:()=>openAppearance('avatar'),notify:showToast,socialFor:presenceSocial});
// Server list rows of people in *this* call get the same hand/status marks (matched by name inside this room).
function presenceSocial(row) {
  if (state.phase !== 'room' || !row?.room || (row.room.title !== state.roomTitle && row.room.title !== state.roomId)) return '';
  const p = [...state.participants.values()].find(x => x.name === row.name); if (!p?.social) return '';
  const status = STATUSES[p.social.status];
  return `${p.social.hand ? ' <span class="presence-social" title="Хочет сказать">✋</span>' : ''}${status?.icon ? ` <span class="presence-social" title="${esc(status.label)}">${status.icon}</span>` : ''}`;
}
const participantInspector=createParticipantInspector({state,esc,icon,avatarMarkup,activityMarkup:peer=>collaborationFeatures.activityMarkup(peer)+musicMarkup(peer.music,esc,true),setVolume,toggleMute:toggleRemoteMute,toggleSolo:toggleVoiceSolo,kick:openKickConfirm});
// A single controller, shared by the two views. A mixer opens no new stream.
function applyMasterLevel(direction,value) {
  const percent=Math.max(1,Math.min(100,Math.round(Number(value)||1)));
  const id=direction+'VoiceLevel';
  state[id]=percent;
  if(direction==='input')state.stream?.voxoraProcessing?.setLevel?.(percent);
  else {
    refreshVoiceOutputs(true);
    if(state.outputTestAudio)state.outputTestAudio.volume=percent/100;
    if(state.comparisonAudio)state.comparisonAudio.volume=.65*percent/100;
  }
  const slider=document.getElementById(id);
  if(slider){slider.value=String(percent);paintSlider(slider);slider.previousElementSibling.value=percent+'%';}
  try{localStorage.setItem('voxora-voice-'+direction,String(percent));}
  catch{showToast('Уровень изменён только до перезапуска','warn',{key:'audio-storage'});}
  studio.refresh();
}
function roomRoute(inCall) {
  if(!inCall)return {
    title:state.healthOk?'Сервер доступен':state.healthChecked?'Нет ответа':'Проверка связи',
    detail:state.healthOk&&Number.isFinite(state.healthLatencyMs)?'Запрос к серверу · '+state.healthLatencyMs+' мс':'Диагностика подключения',
    link:state.healthOk?'good':state.healthChecked?'weak':'busy'
  };
  const summary=connectionSummary();
  const status=callHeaderStatus(summary,Math.max(0,state.participants.size-1));
  const times=[...state.peers.values()].filter(l=>l.pc?.connectionState==='connected'&&Number.isFinite(l.rttMs)).map(l=>l.rttMs);
  const path=[summary.direct&&summary.direct+' P2P',summary.turn&&summary.turn+' TURN',summary.checking&&'проверяем маршрут'].filter(Boolean).join(' · ');
  const latency=times.length?(times.length===1?'RTT ':'Макс. RTT ')+Math.max(...times)+' мс':'';
  return {title:status.text,link:status.link,detail:[path,latency].filter(Boolean).join(' · ')||'Диагностика подключения'};
}
const studio=makeConsole(state,{
  route:roomRoute,volume:setVolume,master:applyMasterLevel,ptt:togglePtt,pttKey:pttKeyHint,
  processing:applyAudioProcessing,listen:()=>collaborationFeatures.openMicCheck(),settings:openSettings,
  speaking:speakingNow,silence:toggleRemoteMute,solo:toggleVoiceSolo,closeChat:()=>setAnduMobilePanel(''),
  profile:(id,el)=>id===state.selfId?openAppearance('avatar'):participantInspector.open(id,el)
});
const chatSearch = createChatSearch({state,esc,icon,refreshMessages:refreshChatMessages,openChat:()=>setAnduMobilePanel('chat'),motionAllowed});
const RUNTIME_ERROR_LIMIT = 8;
function runtimeErrorMessage(value) {
  if (value instanceof Error) return String(value.message || value.name || 'Unknown error').slice(0, 240);
  if (value && typeof value === 'object' && 'message' in value) return String(value.message || 'Unknown error').slice(0, 240);
  return String(value || 'Unknown error').slice(0, 240);
}
function recordRuntimeError(kind, value, source = '') {
  const message = runtimeErrorMessage(value);
  const fingerprint = `${kind}:${message}:${source}`;
  const previous = state.runtimeErrors.at(-1);
  if (previous?.fingerprint === fingerprint && Date.now() - previous.at < 2000) return;
  state.runtimeErrors.push({kind, message, source:String(source || '').slice(0,160), at:Date.now(), fingerprint});
  if (state.runtimeErrors.length > RUNTIME_ERROR_LIMIT) state.runtimeErrors.splice(0, state.runtimeErrors.length - RUNTIME_ERROR_LIMIT);
  document.documentElement.dataset.runtime = 'degraded';
  setTimeout(() => showToast(`Ошибка интерфейса перехвачена: ${message}`, 'warn'), 0);
}
window.addEventListener('error', event => recordRuntimeError('error', event.error || event.message, event.filename || ''));
window.addEventListener('unhandledrejection', event => recordRuntimeError('promise', event.reason, 'unhandledrejection'));

function readStoredList(key, max = 24) {
  try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? [...new Set(value.map(String).filter(Boolean))].slice(0,max) : []; } catch { return []; }
}
state.soundboardFavorites = readStoredList('voxora-soundboard-favorites', 16);

const SESSION_METRIC_DEFAULTS = Object.freeze({
  startedAt: 0, signalingDrops: 0, signalingRecoveries: 0, signalingStaleRecoveries: 0, wakeRecoveries: 0,
  iceRestarts: 0, hardRebuilds: 0, mediaStalls: 0, outboundStalls: 0, iceRefreshes: 0, bitrateChanges: 0, micRecoveries: 0, playbackRestarts: 0,
  maxRttMs: 0, maxJitterMs: 0, maxLossPct: 0
});

function resetSessionMetrics() {
  state.callEvents = [];
  state.lastCallFault = null;
  state.sessionMetrics = {...SESSION_METRIC_DEFAULTS, startedAt: Date.now()};
}

function recordSessionMetric(name, amount = 1) {
  if (!Object.hasOwn(SESSION_METRIC_DEFAULTS, name) || name === 'startedAt' || name.startsWith('max')) return;
  recordCallEvent(state, name);
  state.sessionMetrics[name] = Number(state.sessionMetrics?.[name] || 0) + Math.max(0, Number(amount) || 0);
}

function updateSessionNetworkPeaks(rttMs = 0, jitterMs = 0, lossPct = 0) {
  if (!state.sessionMetrics) resetSessionMetrics();
  state.sessionMetrics.maxRttMs = Math.max(Number(state.sessionMetrics.maxRttMs || 0), Number(rttMs) || 0);
  state.sessionMetrics.maxJitterMs = Math.max(Number(state.sessionMetrics.maxJitterMs || 0), Number(jitterMs) || 0);
  state.sessionMetrics.maxLossPct = Math.max(Number(state.sessionMetrics.maxLossPct || 0), Number(lossPct) || 0);
}
state.soundboardRecent = readStoredList('voxora-soundboard-recent', 10);

const SOUNDBOARD_EFFECTS = [
  {id:'cat', emoji:'🐱', name:'Мяу', hint:'Настоящая кошка'},
  {id:'duck', emoji:'🦆', name:'Кря', hint:'Настоящие утки'},
  {id:'dog', emoji:'🐶', name:'Гав', hint:'Настоящая собака'},
  {id:'hen', emoji:'🐔', name:'Кудах', hint:'Курица снесла яйцо'},
  {id:'horse', emoji:'🐴', name:'Иго-го', hint:'Настоящая лошадь'},
  {id:'gull', emoji:'🐦', name:'Чайка', hint:'Крик чайки'},
  {id:'rooster', emoji:'🐓', name:'Кукареку', hint:'Настоящий петух'},
  {id:'sheep', emoji:'🐑', name:'Бе-е', hint:'Настоящая овца'},
  {id:'airhorn', emoji:'📣', name:'Air horn', hint:'Громкий сигнал'},
  {id:'boing', emoji:'🌀', name:'Boing', hint:'Пружина'},
  {id:'laser', emoji:'⚡', name:'Laser', hint:'Синтезатор'},
  {id:'pop', emoji:'●', name:'Pop', hint:'Короткий хлопок'},
  {id:'drum', emoji:'🥁', name:'Kick', hint:'Удар барабана'},
  {id:'bell', emoji:'🔔', name:'Bell', hint:'Колокольчик'}
];
const REAL_SOUNDBOARD_FILES = Object.freeze({cat:'/sounds/cat-meow.oga',duck:'/sounds/duck-quack.ogg',dog:'/sounds/dog-bark.ogg',hen:'/sounds/hen-cluck.ogg',horse:'/sounds/horse-neigh.ogg',gull:'/sounds/gull-call.ogg',rooster:'/sounds/rooster-crow.ogg',sheep:'/sounds/sheep-bleat.ogg'});
const SOUNDBOARD_IDS = new Set(SOUNDBOARD_EFFECTS.map(x => x.id));
function soundboardEffect(id) { return SOUNDBOARD_EFFECTS.find(x => x.id === id) || null; }
function soundKey(kind, id) { return kind === 'custom' ? `custom:${id}` : String(id || ''); }
function soundboardItemByKey(key) {
  const value=String(key||'');
  if(value.startsWith('custom:')) { const id=value.slice(7); const item=(state.customSounds||[]).find(x=>String(x.id)===id); return item ? {key:value,kind:'custom',id,emoji:item.emoji||'🎵',name:item.name||'Свой звук',hint:`${Math.max(1,Math.round(Number(item.bytes||0)/1024))} КБ`} : null; }
  const item=soundboardEffect(value); return item ? {...item,key:value,kind:'builtin'} : null;
}
function canUseSoundboard() { return state.roomSoundboardPolicy !== 'owner' || state.selfId === state.roomOwnerId; }
function soundboardSpeechActive() {
  if (state.speaking && !state.muted) return true;
  for (const peer of state.participants.values()) if (peer.id !== state.selfId && peer.speaking && !peer.muted) return true;
  return false;
}
function soundboardPermissionLabel() { return state.roomSoundboardPolicy === 'owner' ? 'Только хозяин' : 'Все участники'; }
function quickSoundItems() { return state.soundboardFavorites.map(soundboardItemByKey).filter(Boolean).slice(0,3); }
async function runSoundboardItem(item) {
  if (!item) return;
  if (!canUseSoundboard()) return showToast('Хозяин ограничил саундборд', 'warn');
  if (item.kind === 'custom') await triggerCustomSound(item.id); else await triggerSoundboard(item.id);
}
function quickSoundDockMarkup() {
  const items = quickSoundItems();
  if (!items.length) return `<div id="quickSoundDock" class="quick-sound-dock empty" aria-hidden="true"></div>`;
  return `<div id="quickSoundDock" class="quick-sound-dock" aria-label="Любимые звуки"><span>${icon('star')}</span>${items.map((item,index)=>`<button type="button" data-quick-sound="${esc(item.key)}" title="${esc(item.name)} · Alt+${index+1}" ${canUseSoundboard()?'':'disabled'}><i>${esc(item.emoji)}</i><b>${esc(item.name)}</b></button>`).join('')}</div>`;
}
function wireQuickSoundDock(root=document) {
  root.querySelectorAll?.('[data-quick-sound]').forEach(button=>button.addEventListener('click',()=>runSoundboardItem(soundboardItemByKey(button.dataset.quickSound))));
}
function refreshQuickSoundDock() {
  const old=document.getElementById('quickSoundDock'); if(!old)return;
  const box=document.createElement('div'); box.innerHTML=quickSoundDockMarkup(); const next=box.firstElementChild; old.replaceWith(next); wireQuickSoundDock(next);
}
function persistSoundboardLists() {
  try { localStorage.setItem('voxora-soundboard-favorites', JSON.stringify(state.soundboardFavorites.slice(0,16))); localStorage.setItem('voxora-soundboard-recent', JSON.stringify(state.soundboardRecent.slice(0,10))); } catch {}
}
function rememberSoundboardUse(key) {
  key=String(key||''); if(!key)return; state.soundboardRecent=[key,...state.soundboardRecent.filter(x=>x!==key)].slice(0,10); persistSoundboardLists();
}
function toggleSoundboardFavorite(key) {
  key=String(key||''); if(!key)return; state.soundboardFavorites=state.soundboardFavorites.includes(key) ? state.soundboardFavorites.filter(x=>x!==key) : [key,...state.soundboardFavorites].slice(0,16); persistSoundboardLists(); refreshQuickSoundDock();
}
function soundPadMarkup(item, {quick=false, owner=false}={}) {
  if(!item)return ''; const favorite=state.soundboardFavorites.includes(item.key); const attrs=item.kind==='custom'?`data-custom-sound="${esc(item.id)}"`:`data-sound-effect="${esc(item.id)}"`; const allowed=canUseSoundboard();
  return `<div class="sound-pad-wrap ${quick?'quick':''} ${allowed?'':'locked'}" data-sound-search="${esc(`${item.name} ${item.hint||''} ${item.folder||''}`.toLowerCase())}" data-sound-folder="${esc(item.folder || '')}"><button class="sound-pad ${item.kind==='custom'?'custom':''}" ${attrs} data-sound-key="${esc(item.key)}" ${allowed?'':'disabled'}><span>${esc(item.emoji)}</span><b>${esc(item.name)}</b><small>${esc(item.hint||'')}</small></button><button class="sound-favorite ${favorite?'active':''}" data-sound-favorite="${esc(item.key)}" aria-pressed="${favorite}" aria-label="Избранное: ${esc(item.name)}"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M8,2l1.9,3.9l4.1,.6l-3,3l.7,4.2L8,11.7L4.3,13.7L5,9.5l-3,-3l4.1,-.6z></path></svg></button>${item.kind==='custom'&&owner?`<button type="button" class="rename-custom-sound" data-rename-sound="${esc(item.id)}" title="Изменить название и папку" aria-label="Изменить звук ${esc(item.name)}">${icon('edit')}</button><button class="delete-custom-sound" data-delete-sound="${esc(item.id)}" title="Удалить"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`:''}</div>`;
}

function addRoomEvent(type, title, detail='', emoji='•') {
  if(state.phase!=='room')return; const event={id:`${Date.now()}-${Math.random().toString(36).slice(2,6)}`,type,title:String(title||'').slice(0,80),detail:String(detail||'').slice(0,120),emoji,at:Date.now()};
  state.roomEvents.unshift(event); if(state.roomEvents.length>60)state.roomEvents.length=60;
  if(!document.querySelector('.room-events-modal-bg')) state.roomEventsUnread=Math.min(99,state.roomEventsUnread+1); refreshRoomEventsBadge();
  // Your own actions and network notices are not announced; joins/leaves announce themselves with names.
  // In the field a sound is shown at its author's avatar instead of the line.
  if (type === 'sound') {
    const current = document.querySelector('[data-sound-current]');
    if (current) current.textContent = `${event.title}: ${event.detail}`;
  }
  if(['sound','room','screen'].includes(type)&&!/^Ты /.test(event.title)&&!(type==='sound'&&liveField.active())) eventLine.announce({kind:type,title:event.title,detail:event.detail});
}
function roomEventTime(at) { const sec=Math.max(0,Math.floor((Date.now()-Number(at||0))/1000)); if(sec<10)return 'сейчас'; if(sec<60)return `${sec} сек`; const min=Math.floor(sec/60); if(min<60)return `${min} мин`; return new Date(at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}); }
function refreshRoomEventsBadge() { const btn=document.getElementById('eventsRail'); if(!btn)return; let badge=btn.querySelector('.nav-badge'); if(state.roomEventsUnread>0){if(!badge){badge=document.createElement('b');badge.className='nav-badge';btn.appendChild(badge)}badge.textContent=state.roomEventsUnread>9?'9+':String(state.roomEventsUnread);}else badge?.remove(); }
function openRoomEvents() {
  document.querySelector('.room-events-modal-bg')?.remove(); state.roomEventsUnread=0; refreshRoomEventsBadge();
  const wrap=document.createElement('div'); wrap.className='modal-bg room-events-modal-bg'; const events=state.roomEvents;
  wrap.innerHTML=`<section class="modal room-events-modal"><header><div><span>КОМНАТА</span><h3>Что происходило</h3><p>Локальная лента текущей сессии. После выхода из комнаты она очищается.</p></div><button id="closeRoomEvents" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="room-events-list">${events.length?events.map(ev=>`<article class="room-event ${esc(ev.type)}"><i>${ev.emoji}</i><div><b>${esc(ev.title)}</b>${ev.detail?`<span>${esc(ev.detail)}</span>`:''}<small>${roomEventTime(ev.at)}</small></div></article>`).join(''):`<div class="room-events-empty"><span>${icon('spark')}</span><b>Пока тихо</b><small>Входы, выходы, саундборд и восстановление связи появятся здесь.</small></div>`}</div><footer><button id="clearRoomEvents" class="secondary-button">Очистить</button></footer></section>`;
  document.body.appendChild(wrap); const close=()=>wrap.remove(); wrap.querySelector('#closeRoomEvents')?.addEventListener('click',close); wrap.addEventListener('mousedown',e=>{if(e.target===wrap)close()}); wrap.querySelector('#clearRoomEvents')?.addEventListener('click',()=>{state.roomEvents=[];wrap.remove();openRoomEvents()});
}
function sessionDurationText() {
  const start = Number(state.sessionMetrics?.startedAt || state.roomJoinedAt || 0);
  if (!start) return '0 мин';
  const mins = Math.max(0, Math.floor((Date.now() - start) / 60000));
  if (mins < 60) return `${mins} мин`;
  const hours = Math.floor(mins / 60), rest = mins % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
function serverUptimeLabel() {
  const total = Math.max(0, Number(state.serverUptimeSeconds || 0));
  const mins = Math.floor(total / 60);
  if (mins < 1) return 'меньше минуты';
  if (mins < 60) return `${mins} мин`;
  const hours = Math.floor(mins / 60), rest = mins % 60;
  if (hours < 24) return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
  const days = Math.floor(hours / 24);
  return `${days} д ${hours % 24} ч`;
}
function sessionHealth() {
  const m = state.sessionMetrics || {};
  const severe = Number(m.hardRebuilds || 0) + Number(m.mediaStalls || 0);
  const recoveries = Number(m.iceRestarts || 0) + Number(m.signalingRecoveries || 0) + Number(m.wakeRecoveries || 0);
  if (severe >= 3 || Number(m.maxLossPct || 0) > 8 || Number(m.maxRttMs || 0) > 450) return {tone:'bad', label:'Нестабильно'};
  if (severe > 0 || recoveries >= 4 || Number(m.maxLossPct || 0) > 3 || Number(m.maxRttMs || 0) > 220) return {tone:'warn', label:'Есть просадки'};
  return {tone:'ok', label:'Стабильно'};
}

function randomRoom() {
  const bytes = new Uint8Array(3); crypto.getRandomValues(bytes);
  const code = [...bytes].map(x => x.toString(36).padStart(2,'0')).join('').slice(0,6);
  return `voice-${code}`;
}

function roomFromPath() {
  const raw = location.pathname.match(/^\/room\/([^/?#]+)/)?.[1] || '';
  if (!raw) return '';
  try { return decodeURIComponent(raw); } catch { return raw; }
}
function normalizeRoom(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 48);
}
function recentRooms() {
  try {
    const value = JSON.parse(localStorage.getItem('voxora-recent-rooms') || '[]');
    return Array.isArray(value) ? value.filter(x => typeof x === 'string').slice(0, 4) : [];
  } catch { return []; }
}
function rememberRoom(roomId) {
  const room = normalizeRoom(roomId);
  if (!room) return;
  const next = [room, ...recentRooms().filter(x => x !== room)].slice(0, 4);
  localStorage.setItem('voxora-recent-rooms', JSON.stringify(next));
}
let preferredOrigin;
function roomUrl(roomId = state.roomId) {
  return new URL('/room/' + encodeURIComponent(roomId), linkOrigin(location.origin,preferredOrigin)).href;
}
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

function versionMismatchBanner() {
  if (!state.versionMismatch) return '';
  return `<div class="version-banner"><div><span>${icon('spark')}</span><div><b>Доступно обновление интерфейса</b><small>Сервер ${esc(state.serverVersion || 'новее')} · клиент ${CLIENT_VERSION}</small></div></div><button id="refreshClientBuild" type="button">Обновить</button></div>`;
}
function updateBlocked() {
  return state.phase!=='lobby'||Boolean(state.selfId||state.screenStream||currentJoinAttempt);
}
async function refreshClientBuild() {
  if (updateBlocked()) {
    showToast('Интерфейс обновится после разговора','neutral');
    reloadWhenFree();return;
  }
  try {
    const registrations = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(registrations.map(reg => reg.update().catch(() => {})));
    // The worker atomically activates its complete shell. Never evict
    // working caches while checking for updates on an unstable network.
  } catch { showToast('Не удалось проверить обновление интерфейса','warn');return; }
  reloadWhenFree();
}

function microphonePermissionLabel() {
  if (state.previewActive || state.localTrack?.readyState === 'live') return {tone:'ready', title:'Микрофон', copy:'проверен'};
  if (state.micPermission === 'granted') return {tone:'ready', title:'Микрофон', copy:'разрешён'};
  if (state.micPermission === 'denied') return {tone:'bad', title:'Микрофон', copy:'заблокирован'};
  return {tone:'idle', title:'Микрофон', copy:'при входе'};
}
function lobbyPreflightChecks() {
  const secure = window.isSecureContext || isLocalAddress();
  return [
    {tone:state.healthOk?'ready':'bad', title:'Сервер', copy:state.healthOk ? `${state.healthLatencyMs || '—'} мс` : 'нет ответа'},
    {tone:secure?'ready':'bad', title:isLocalAddress()&&location.protocol!=='https:'?'Доступ':'HTTPS', copy:isLocalAddress()&&location.protocol!=='https:'?'локальный':secure?'защищено':'обязателен'},
    microphonePermissionLabel(),
    {tone:typeof RTCPeerConnection === 'function'?'ready':'bad', title:'WebRTC', copy:typeof RTCPeerConnection === 'function' ? 'доступен' : 'не найден'}
  ];
}
function lobbyPreflightMarkup() {
  const checks = lobbyPreflightChecks();
  if (!state.healthChecked&&!state.healthOk)checks[0]={tone:'pending',title:'Сервер',copy:'проверка…'};
  const ready = checks.filter(item => item.tone === 'ready').length;
  return `<section class="lobby-preflight" aria-label="Готовность к подключению"><header><div><b>Готовность к звонку</b><small>${ready}/${checks.length} проверок готовы</small></div><button id="runLobbyPreflight" type="button" ${state.lobbyPreflightBusy?'disabled':''}>${state.lobbyPreflightBusy?'Проверяем…':'Проверить'}</button></header><div>${checks.map(item=>`<span class="${item.tone}"><i></i><b>${item.title}</b><small>${item.copy}</small></span>`).join('')}</div></section>`;
}
let micPermissionWatch;
async function refreshMicrophonePermission() {
  try {
    if (!navigator.permissions?.query) return;
    const result = await navigator.permissions.query({name:'microphone'});
    state.micPermission = result.state || 'unknown';
    micPermissionWatch?.abort();
    micPermissionWatch = new AbortController();
    result.addEventListener?.('change', () => { state.micPermission = result.state || 'unknown'; updatePreflight(); }, {signal:micPermissionWatch.signal});
  } catch {}
}
async function runLobbyPreflight(button) {
  if (state.lobbyPreflightBusy) return;
  state.lobbyPreflightBusy = true;
  if (button) { button.disabled = true; button.textContent = 'Проверяем…'; }
  try {
    await Promise.all([loadHealth(), refreshMicrophonePermission()]);
    const checks = lobbyPreflightChecks();
    if (!state.healthOk) showToast('Сервер не ответил — проверь запуск VEYNELO', 'warn');
    else if (checks.some(item => item.tone === 'bad')) showToast('Есть настройка, требующая внимания', 'warn');
    else showToast('Базовая проверка пройдена', 'good');
  } finally {
    state.lobbyPreflightBusy = false;
    updatePreflight();
  }
}
function bindVersionRefresh() {
  document.getElementById('refreshClientBuild')?.addEventListener('click', refreshClientBuild);
}

const UI_THEMES = ['obsidian','neon','glass','royal','minimal'];
const PROFILE_FRAMES = AVATAR_FRAMES;
const PROFILE_ACCENTS = ['violet','blue','cyan','green','amber','rose'];
const PROFILE_MOTIONS = VOICE_STYLES;
const ROOM_SCENES = ['aurora','nebula','horizon','grid','void'];
const ROOM_MOODS = ['aurora','nebula','horizon','grid','void'];
const ROOM_EMBLEMS = ROOM_MARKS; // '✦' = first letter; icon ids otherwise (see brand.js)
const PERFORMANCE_MODES = ['auto','full','balanced','eco'];
const ROOM_VIEW_MODES = ['field','grid','stage','compact'];
const AUDIO_QUALITY_MODES = ['auto','studio','balanced','economy'];
function safeChoice(value, choices, fallback) { return choices.includes(String(value || '')) ? String(value) : fallback; }
function localProfile() {
  return {
    frame: avatarFrame(state.avatarFrame),
    accent: safeChoice(state.uiAccent, PROFILE_ACCENTS, 'violet'),
    motion: voiceStyle(state.avatarMotion),
    avatarData: validAvatarSource(state.avatarData,AVATAR_DATA_LIMIT) ? state.avatarData : ''
  };
}
function normalizeProfile(value, self = false) {
  const src = value && typeof value === 'object' ? value : {};
  return {
    frame: avatarFrame(src.frame || (self ? state.avatarFrame : 'line')),
    accent: safeChoice(src.accent, PROFILE_ACCENTS, self ? state.uiAccent : 'violet'),
    motion: voiceStyle(src.motion || (self ? state.avatarMotion : 'reactive')),
    avatarData: validAvatarSource(src.avatarData,AVATAR_DATA_LIMIT) ? src.avatarData : (self ? localProfile().avatarData : '')
  };
}
function saveAppearancePrefs() {
  localStorage.setItem('voxora-ui-theme', state.uiTheme);
  localStorage.setItem('voxora-ui-accent', state.uiAccent);
  localStorage.setItem('voxora-avatar-frame', state.avatarFrame);
  localStorage.setItem('voxora-avatar-motion', state.avatarMotion);
  localStorage.removeItem('voxora-avatar-data');
  localStorage.setItem('voxora-glow', String(state.glowIntensity));
  localStorage.setItem('voxora-compact-room', state.roomView === 'compact' ? '1' : '0');
  localStorage.setItem('voxora-room-view', state.roomView);
  // 14.0: and for this very room
  if (state.phase === 'room' && state.roomId) localStorage.setItem(VIEWS_KEY, JSON.stringify(rememberView(readViews(localStorage.getItem(VIEWS_KEY)), state.roomId, state.roomView, ROOM_VIEW_MODES)));
  localStorage.setItem('voxora-room-scene', state.roomScene);
  localStorage.setItem('voxora-performance-mode', state.performanceMode);
  localStorage.setItem('voxora-focus-speaker', state.focusSpeaker ? '1' : '0');
}
var integratedGpuCache;
function weakMachine() {
  const memory = Number(navigator.deviceMemory || 0), cores = Number(navigator.hardwareConcurrency || 0);
  return (memory && memory <= 4) || (cores && cores <= 4) || integratedGpu();
}
function integratedGpu() {
  if (integratedGpuCache !== undefined) return integratedGpuCache;
  try { const gl = document.createElement('canvas').getContext('webgl'); const info = gl?.getExtension('WEBGL_debug_renderer_info'); const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    integratedGpuCache = /Intel|UHD|Iris|Radeon(TM) Graphics|Radeon Graphics|Vega d+ Graphics|Mali|Adreno|PowerVR/i.test(name); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { integratedGpuCache = false; }
  return integratedGpuCache;
}
function resolvedPerformanceMode(mode = state.performanceMode) {
  const chosen = safeChoice(mode, PERFORMANCE_MODES, 'auto');
  if (chosen !== 'auto') return chosen;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return 'eco';
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const effectiveType = String(connection?.effectiveType || '');
  if (connection?.saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || state.batteryLow) return 'eco';
  const memory = Number(navigator.deviceMemory || 0);
  const cores = Number(navigator.hardwareConcurrency || 0);
  if ((memory && memory <= 2) || (cores && cores <= 2)) return 'eco';
  if (state.onBattery) return 'balanced';   // 13.0: running on the battery — fewer effects without being asked
  // Integrated graphics (Intel UHD/Iris, AMD APUs): glass and endless motion cost too much GPU.
  if (integratedGpu()) return 'balanced';
  if (effectiveType === '3g' || (memory && memory <= 4) || (cores && cores <= 4)) return 'balanced';
  if (!memory && window.matchMedia?.('(max-width: 760px)')?.matches) return 'balanced';
  return 'full';
}
function adaptiveModeReason() {
  if (state.performanceMode !== 'auto') return 'выбран вручную';
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (connection?.saveData) return 'в браузере включена экономия трафика';
  if (state.batteryLow) return 'низкий заряд батареи';
  if (state.onBattery) return 'работа от батареи';
  const type = String(connection?.effectiveType || '');
  if (type && type !== '4g') return `сеть ${type}`;
  return 'по возможностям устройства';
}
async function setupPowerAwareness() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const refresh = () => { if (state.performanceMode === 'auto') applyAppearance(); };
  connection?.addEventListener?.('change', refresh);
  try {
    if (!navigator.getBattery) return;
    const battery = await navigator.getBattery();
    const update = () => {
      state.batteryCharging = Boolean(battery.charging); state.onBattery = !battery.charging;
      state.batteryLow = !battery.charging && Number(battery.level) <= 0.2;
      refresh();
    };
    battery.addEventListener?.('levelchange', update);
    battery.addEventListener?.('chargingchange', update);
    update();
  } catch {}
}

function applyAppearance() {
  state.avatarFrame=avatarFrame(state.avatarFrame);state.avatarMotion=voiceStyle(state.avatarMotion);
  document.documentElement.dataset.ui='v6';
  state.uiTheme = safeChoice(state.uiTheme, UI_THEMES, 'obsidian');
  state.uiAccent = safeChoice(state.uiAccent, PROFILE_ACCENTS, 'violet');
  state.roomScene = safeChoice(state.roomScene, ROOM_SCENES, 'aurora');
  state.roomView = safeChoice(state.roomView, ROOM_VIEW_MODES, state.compactRoom ? 'compact' : 'grid');
  state.compactRoom = state.roomView === 'compact';
  state.performanceMode = safeChoice(state.performanceMode, PERFORMANCE_MODES, 'auto');
  state.effectiveFx = resolvedPerformanceMode();
  document.documentElement.dataset.theme = state.uiTheme;
  document.documentElement.dataset.accent = state.uiAccent;
  document.documentElement.dataset.scene = state.phase === 'room' ? safeChoice(state.roomMood, ROOM_MOODS, 'aurora') : state.roomScene;
  document.documentElement.dataset.fx = state.effectiveFx;
  document.documentElement.dataset.roomView = state.roomView;
  document.documentElement.dataset.roomMood = safeChoice(state.roomMood, ROOM_MOODS, 'aurora');
  document.documentElement.style.setProperty('--glow-strength', String(state.glowIntensity / 100));
  document.documentElement.classList.toggle('compact-room', state.roomView === 'compact');
  document.documentElement.classList.toggle('focus-speaker', state.focusSpeaker);

  applyDesign(state.design,state.roomDesign,state.phase==='room');
}
function avatarMarkup(peer, extraClass = '') {
  const self = peer?.id === state.selfId || !peer?.id;
  const profile = normalizeProfile(peer?.profile, self);
  const displayName=peer?.name||state.name||'V';
  const image=portraitContents(displayName,profile.avatarData);
  // One ring: at rest it is the profile frame, while speaking it becomes the voice indicator.
  const speaking = peer?.previewSpeaking ?? speakingNow(peer);
  const level = speaking ? Math.max(0, Math.min(1, Number(peer?.voiceLevel) || 0)) : 0;
  return `<div class="avatar-stage avatar-v2 frame-${profile.frame} accent-${effectiveAccent(profile.accent, peer?.name || state.name)} motion-${profile.motion} ${speaking ? 'is-speaking' : ''} ${peer?.muted ? 'is-muted' : ''} ${extraClass}" data-avatar-peer="${esc(peer?.id || '')}" style="--voice-level:${level.toFixed(3)};${inkStyle(displayName)}"><div class="avatar-media">${image}</div><span class="avatar-ring" aria-hidden="true"></span><span class="avatar-voice" aria-hidden="true"></span></div>`;
}
async function pushProfile({signal} = {}) {
  const profile = localProfile();
  if (state.phase === 'room' && state.selfId) {
    const result = await api('/api/profile', {...auth(), name: state.name, profile}, {signal});
    const accepted = normalizeProfile(result.profile, true);
    if (profile.avatarData && !accepted.avatarData) throw new Error('Сервер не принял аватар. Попробуй другое изображение.');
    state.name = String(result.name || state.name).trim().slice(0, 28) || state.name;
    const selfPeer = participant(state.selfId);
    if (selfPeer) state.participants.set(state.selfId, {...selfPeer, name: state.name, profile: accepted});
    refreshPeerProfileUi(state.selfId);
    return accepted;
  }
  return profile;
}
function refreshPeerProfileUi(peerId) {
  if (state.phase !== 'room') return;
  const p = participant(peerId);
  if (!p) return;
  const safe = CSS.escape(String(peerId || ''));
  document.querySelectorAll(`[data-avatar-peer="${safe}"]`).forEach(current => {
    if (current.closest('.profile-studio')) return; // the studio previews the unsaved draft
    const holder = document.createElement('div');
    holder.innerHTML = avatarMarkup(p);
    const next = holder.firstElementChild;
    if (!next) return;
    for (const cls of [...current.classList]) if (cls !== 'avatar-stage' && !/^frame-|^accent-|^motion-|^is-speaking$|^is-muted$/.test(cls)) next.classList.add(cls);
    current.replaceWith(next);
  });
  updateAvatarVoiceLevel(peerId, p.voiceLevel || 0);
  applyActiveSpeaker(true);
}

function volumeStorageKey(peer) {
  const room = encodeURIComponent(normalizeRoom(state.roomId));
  const name = encodeURIComponent(String(peer?.name || '').trim().toLocaleLowerCase('ru-RU'));
  return `voxora-volume:${room}:${name}`;
}
// Per-person volume follows the person: by their device id (any room, any server), then this room + name, then the name anywhere.
const personVolumeKeys = peer => [peer?.member ? `voxora-volume:m:${peer.member}` : '', volumeStorageKey(peer), `voxora-volume:n:${encodeURIComponent(String(peer?.name || '').trim().toLocaleLowerCase('ru-RU'))}`].filter(Boolean);
function withLocalPrefs(peer) {
  if (peer?.name) {
    try {
      for (const key of personVolumeKeys(peer)) {
        const saved = localStorage.getItem(key);
        if (saved === null) continue;
        const volume = volumePreference(saved);
        const previousVolume = volume || volumePreference(localStorage.getItem(key + ':last-audible')) || 100;
        return {...peer, volume, previousVolume};
      }
    } catch {}
  }
  return {...peer, volume: 100, previousVolume: 100};
}
function savePeerVolume(peer, volume) {
  if (!peer?.name) return;
  try {
    for (const key of personVolumeKeys(peer)) {
      const audible = volume || peer.previousVolume;
      if (audible > 0) localStorage.setItem(key + ':last-audible', String(Math.round(audible)));
      localStorage.setItem(key, String(Math.round(volume)));
    }
  } catch {}
}
// The screen behind a dialog may re-render while it is open (e.g. on resize); then focus goes back
// to the new element with the same id instead of being lost.
function restoreFocus(previous) {
  const target = previous?.isConnected ? previous : previous?.id ? document.getElementById(previous.id) : null;
  target?.focus?.({preventScroll:true});
}
// 13.0: an engine message ("TypeError: …", "Failed to fetch") never reaches the person as it is — see plain-error.js
function showToast(message, tone = 'neutral', options = {}) { const text = plainMessage(message); if (text !== message) console.warn('[veynelo] shown as «' + text + '»:', message); return toastCenter.show(text,tone,options);}
const {acquire: requestRoomWakeLock, release: releaseRoomWakeLock} = createRoomWakeLock({
  eligible: () => state.phase === 'room' && Boolean(navigator.wakeLock) && document.visibilityState === 'visible',
  request: () => navigator.wakeLock.request('screen')
});
function mountThemeSwitch() {
  const host=document.querySelector('.v55-top-actions,.room-actions');if(!host)return;
  const button=document.createElement('button');button.type='button';button.className='theme-switch';
  const sync=()=>{const light=document.documentElement.dataset.colorScheme==='light';button.innerHTML=light?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>';button.title=button.ariaLabel=light?'Включить тёмную тему':'Включить светлую тему';};
  button.onclick=()=>{state.design={...state.design,mode:document.documentElement.dataset.colorScheme==='light'?'dark':'light'};saveDesign(state.design);applyAppearance();sync();};sync();host.prepend(button);
}
// Interface icons: Lucide (ISC, vendored in vendor/icons/lucide.js), under VEYNELO's own short names.
// Technical failures in plain words (the server's own Russian messages pass through unchanged).
function friendlyHttpError(status) {
  if (status === 401) return 'Сессия устарела — переподключись к комнате';
  if (status === 413) return 'Слишком большой файл или сообщение';
  if (status === 429) return 'Слишком часто — подожди немного';
  if (status === 502 || status === 503 || status === 504) return 'Сервер перезапускается или перегружен — попробуй через минуту';
  if (status >= 500) return 'На сервере что-то пошло не так — попробуй ещё раз';
  return `Не получилось (код ${status})`;
}
async function api(path, body, {signal} = {}) {
  let res;
  try {
    res = await fetch(path, {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body), signal});
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    const offline = new Error(navigator.onLine ? 'Сервер не отвечает — проверь интернет или адрес сервера' : 'Нет интернета — VEYNELO переподключится сама, когда он появится');
    offline.status = 0; offline.network = true; throw offline;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error && data.error !== 'Unauthorized' && data.error !== 'Not found' ? data.error : friendlyHttpError(res.status));
    error.status = res.status;
    throw error;
  }
  return data;
}
async function getJson(path) { const res=await fetch(path,{cache:'no-store'}); const data=await res.json().catch(()=>({})); if(!res.ok) throw new Error(data.error||`HTTP ${res.status}`); return data; }
function auth() { return { peerId: state.selfId, token: state.token }; }
function participant(id) { return state.participants.get(id); }
function setParticipant(id, patch) {
  const current = state.participants.get(id);
  if (!current) return;
  const next = {...current, ...patch};
  state.participants.set(id, next);
  if (state.phase !== 'room') return;
  if ('speaking' in patch || 'muted' in patch || 'voiceLevel' in patch) refreshSpeakingUi(id);
  else refreshPeerTelemetry(id);
}
function shouldInitiate(remoteId) {
  return Boolean(state.selfId && remoteId && state.selfId.localeCompare(remoteId) < 0);
}

function isLocalAddress() {
  return ['localhost','127.0.0.1','::1'].includes(location.hostname);
}
function microphoneError(error) {
  if (!window.isSecureContext && !isLocalAddress()) return 'Открой VEYNELO по HTTPS — через обычный HTTP браузер не разрешит микрофон.';
  return microphoneErrorText(error?.name, {desktop: Boolean(window.voxoraDesktop?.desktop), message: error?.message});
}

function ensureUiAudio(force = false) {
  if (!force && !state.eventSounds) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!state.uiAudioContext || state.uiAudioContext.state === 'closed') state.uiAudioContext = new Ctx({latencyHint: 'interactive'});
  outputRouter.apply(state.uiAudioContext).catch(reportOutputError);
  state.uiAudioContext.resume().catch(() => {});
  return state.uiAudioContext;
}

const UI_TONE_PATTERNS = UI_SOUNDS; // soft, normalised cues (see ui-sounds.js)
// 14.0: one soft sound when the desktop app opens (Настройки → Вид → «Звук запуска»). It plays through its own short-lived
// audio context, so nothing keeps the sound service awake in the lobby afterwards. Themes with their own start cue keep it.
let startSoundDone = false;
async function playStartSound() {
  if (startSoundDone) return; startSoundDone = true;
  if (!window.voxoraDesktop || (window.voxoraDesktop.smoke && localStorage.getItem('voxora-start-sound') !== 'test') || !state.eventSounds || !(state.uiSoundVolume > 0) || tonesOff().has('start') || localStorage.getItem('voxora-start-sound') === '0') return;
  if (document.documentElement.dataset.design !== 'glass') return;
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  let ctx;
  const close = () => {
    if (state.startSoundContext === ctx) state.startSoundContext = null;
    ctx?.close().catch(() => {});
  };
  try {
    ctx = new Ctx(); state.startSoundContext = ctx;
    await outputRouter.apply(ctx); await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 400))]);
    if (ctx.state !== 'running') return close();
    const master = ctx.createGain(); master.gain.value = state.uiSoundVolume / 100; master.connect(ctx.destination);
    playCue(ctx, master, 'start', 1); setTimeout(close, 1600);
  } catch { close(); }
}
const NOTIFY_KINDS = new Set(['message', 'mention', 'hand', 'join', 'leave', 'greet', 'reaction', 'status']);
// 14.0: sounds switched off one by one (Настройки → Уведомления). Kept as a list of kinds in voxora-tones-off.
function tonesOff() { try { const v = JSON.parse(localStorage.getItem('voxora-tones-off') || '[]'); return new Set(Array.isArray(v) ? v.map(String) : []); } catch { return new Set(); } }
async function playUiTone(kind, {force=false} = {}) {
  if (!force && tonesOff().has(kind)) return false;
  if (!state.eventSounds && !force) return false;
  if (state.deafened && !force && (kind === 'join' || kind === 'leave')) return false;
  if (!force && kind.startsWith('theme-') && localStorage.getItem('voxora-theme-sounds') === '0') return false;
  if (!force && kind === 'theme-boot' && localStorage.getItem('voxora-start-sound') === '0') return false;
  const pattern = UI_TONE_PATTERNS[kind], theme = document.documentElement.dataset.design;
  if (!pattern && !hasThemeCue(kind, theme)) return false;
  if (!force && DND_QUIET.has(kind) && social.dnd()) return false;
  const stamp = performance.now();
  if (!force && stamp - Number(state.lastUiToneAt.get(kind) || 0) < 90) return false;
  state.lastUiToneAt.set(kind, stamp);
  try {
    const ctx = ensureUiAudio(force); if (!ctx) return false;
    await outputRouter.apply(ctx);
    const notification = NOTIFY_KINDS.has(kind);
    const voiceGain = notification && !force && state.phase === 'room' && soundboardSpeechActive() ? 0.48 : 1;
    const volume = state.uiSoundVolume / 100 * (notification ? state.notifySoundVolume / 100 : 1) * voiceGain;
    if (volume <= 0) return false;
    const master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    const duration = playThemeCue(ctx, master, kind, theme) || playCue(ctx, master, kind, 1);
    setTimeout(() => { try { master.disconnect(); } catch {} }, Math.ceil(duration * 1000) + 380);
    return true;
  } catch (error) {
    console.warn('ui tone failed', kind, error);
    return false;
  }
}

// While someone talks, sounds step back by ~10 dB so they never cover a voice.
function soundboardDuck() { return state.soundboardDuckVoice && soundboardSpeechActive() ? 0.32 : 1; }
function soundBus(ctx) {
  if (state.soundBusContext !== ctx || !state.soundBus) { state.soundBus = createSoundBus(ctx); state.soundBusContext = ctx; }
  return state.soundBus;
}
function soundboardGain(ctx, level = 1) {
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1, (state.soundboardVolume / 100) * level * soundboardDuck()));
  gain.connect(soundBus(ctx));
  return gain;
}
const soundboardPlayback = createSoundPlayback(active => {
  const button = document.querySelector('[data-sound-stop]');
  if (!button) return;
  button.setAttribute('aria-disabled', String(!active));
});
const soundClipCache = new Map();
async function loadSoundClip(ctx, url) {
  const key = url;
  if (!soundClipCache.has(key)) soundClipCache.set(key, fetch(url).then(r => { if (!r.ok) throw new Error('sound fetch'); return r.arrayBuffer(); }).then(data => ctx.decodeAudioData(data)).then(buffer => ({buffer, gain: clipGain(buffer)})).catch(error => { soundClipCache.delete(key); throw error; }));
  return soundClipCache.get(key);
}
async function playSoundClip(ctx, request, url) {
  const clip = await loadSoundClip(ctx, url);
  if (!request.isCurrent()) return false;
  request.play(playClip(ctx, soundBus(ctx), clip.buffer, {
    gain: clip.gain * (state.soundboardVolume / 100) * soundboardDuck()
  }));
  return true;
}
function noiseBuffer(ctx, seconds = 0.25) {
  const frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i=0;i<frames;i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
async function playSoundboardEffect(effectId, remoteName = '') {
  const effect = soundboardEffect(effectId);
  if (!effect || !state.soundboardEnabled || state.deafened) return false;
  const ctx = ensureUiAudio(true);
  if (!ctx) return false;
  const request = soundboardPlayback.begin();
  try {
    await outputRouter.apply(ctx);
    if (!request.isCurrent()) return false;
    if (REAL_SOUNDBOARD_FILES[effectId]) return await playSoundClip(ctx, request, REAL_SOUNDBOARD_FILES[effectId]);
    const now = ctx.currentTime + 0.012;
    // Synth effects are softened: a gentle low-pass before the shared limiter.
    const out = ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 3200; const level = soundboardGain(ctx, 0.6); out.connect(level);
    const envOsc = (type, f0, f1, start, duration, level = 0.28) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(Math.max(20,f0), start); osc.frequency.exponentialRampToValueAtTime(Math.max(20,f1), start + duration);
      gain.gain.setValueAtTime(0.0001,start); gain.gain.exponentialRampToValueAtTime(level,start+Math.min(.025,duration*.18)); gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(gain); gain.connect(out); osc.start(start); osc.stop(start+duration+.03);
    };
    if (effectId === 'airhorn') {
      [0,7,-7].forEach((detune,i)=>{ const osc=ctx.createOscillator(), gain=ctx.createGain(); osc.type='sawtooth'; osc.frequency.value=235+(i*2); osc.detune.value=detune; gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(.105,now+.025); gain.gain.setValueAtTime(.105,now+.34); gain.gain.exponentialRampToValueAtTime(.0001,now+.52); osc.connect(gain); gain.connect(out); osc.start(now); osc.stop(now+.55); });
    } else if (effectId === 'boing') {
      envOsc('sine', 520, 92, now, .58, .38); envOsc('triangle', 760, 145, now+.012, .45, .12);
    } else if (effectId === 'laser') {
      envOsc('sawtooth', 1450, 92, now, .32, .22); envOsc('square', 820, 65, now+.018, .25, .05);
    } else if (effectId === 'pop') {
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain(); src.buffer=noiseBuffer(ctx,.1); filter.type='lowpass'; filter.frequency.value=1250;
      gain.gain.setValueAtTime(.32,now); gain.gain.exponentialRampToValueAtTime(.0001,now+.085); src.connect(filter); filter.connect(gain); gain.connect(out); src.start(now); src.stop(now+.11); envOsc('sine',180,70,now,.11,.16);
    } else if (effectId === 'drum') {
      envOsc('sine', 165, 54, now, .38, .42);
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain(); src.buffer=noiseBuffer(ctx,.09); filter.type='highpass'; filter.frequency.value=1300; gain.gain.setValueAtTime(.13,now); gain.gain.exponentialRampToValueAtTime(.0001,now+.075); src.connect(filter); filter.connect(gain); gain.connect(out); src.start(now); src.stop(now+.1);
    } else if (effectId === 'bell') {
      [1,2.01,3.98].forEach((mul,i)=>{ const osc=ctx.createOscillator(), gain=ctx.createGain(); osc.type='sine'; osc.frequency.value=620*mul; gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(.23/(i+1),now+.012); gain.gain.exponentialRampToValueAtTime(.0001,now+.75-(i*.12)); osc.connect(gain); gain.connect(out); osc.start(now); osc.stop(now+.82); });
    }
    request.play({duration: 0.85, stop: () => { out.disconnect(); level.disconnect(); }});
    return true;
  } catch { request.cancel(); return false; }
}
async function triggerSoundboard(effectId) {
  const effect = soundboardEffect(effectId);
  if (!effect || state.soundboardBusy) return;
  if (!canUseSoundboard()) return showToast('Хозяин ограничил саундборд', 'warn');
  if (!state.signalingOnline) return showToast('Саундборду нужна связь с сервером комнаты', 'warn');
  state.soundboardBusy = true;
  rememberSoundboardUse(soundKey('builtin', effectId));
  addRoomEvent('sound','Ты · звук',`${effect.emoji} ${effect.name}`,'♫');
  liveField.soundEvent(state.selfId, effect.emoji, `Ты · ${effect.name}`);
  playSoundboardEffect(effectId);
  try { await api('/api/soundboard', {...auth(), effect: effectId}); }
  catch (error) { showToast(error.message || 'Не удалось проиграть звук', 'warn'); }
  finally { setTimeout(() => { state.soundboardBusy = false; }, 650); }
}

async function loadCustomSounds(force=false) {
  if (state.customSoundsLoaded && !force) return state.customSounds;
  const session=state.selfId;
  try { const data=session ? await api('/api/sounds/list',auth()) : {sounds:[]};if(session!==state.selfId)return [];state.soundMaxBytes=Number(data.maxBytes)||10*1024*1024; state.customSounds=Array.isArray(data.sounds)?data.sounds:[]; state.customSoundsLoaded=true; refreshQuickSoundDock(); }
  catch(error){ if(force) showToast(error.message||'Не удалось загрузить библиотеку звуков','warn'); }
  return state.customSounds;
}
async function playCustomSound(id, sender='') {
  if(!state.soundboardEnabled || state.deafened || !id) return false;
  const session = state.selfId;
  const ctx = ensureUiAudio(true);
  if (!ctx) return false;
  const request = soundboardPlayback.begin();
  try {
    await outputRouter.apply(ctx);
    let entry=state.customSoundBuffers.get(id);
    if(!entry){const response=await fetch(`/api/sounds/file/${encodeURIComponent(id)}`);if(!response.ok)throw new Error('sound fetch');const buffer=await ctx.decodeAudioData(await response.arrayBuffer());entry={buffer,gain:clipGain(buffer,30)};state.customSoundBuffers.set(id,entry);if(state.customSoundBuffers.size>24){const first=state.customSoundBuffers.keys().next().value;state.customSoundBuffers.delete(first);}}
    if (state.selfId !== session || !state.soundboardEnabled || state.deafened || !request.isCurrent()) {
      request.cancel();
      return false;
    }
    request.play(playClip(ctx, soundBus(ctx), entry.buffer, {
      gain: entry.gain * (state.soundboardVolume / 100) * soundboardDuck(), maxSeconds: 30
    }));
    return true;
  } catch { request.cancel(); return false; }
}
async function triggerCustomSound(id) {
  if (state.soundboardBusy || !id) return;
  if (!canUseSoundboard()) return showToast('Хозяин ограничил саундборд','warn');
  if (!state.signalingOnline) return showToast('Саундборду нужна связь с сервером комнаты','warn');

  const item = state.customSounds.find(sound => String(sound.id) === String(id));
  if (!item) return showToast('Этого звука больше нет в библиотеке','warn');

  const credentials = auth();
  const session = state.selfId;
  state.soundboardBusy = true;
  try {
    await playCustomSound(id);
    if (state.selfId !== session) return;
    await api('/api/soundboard', {...credentials, effect:`custom:${id}`});
    if (state.selfId !== session) return;
    rememberSoundboardUse(soundKey('custom', id));
    addRoomEvent('sound', 'Ты · свой звук', item.name || 'Свой звук', '♫');
    liveField.soundEvent(state.selfId, '♫', `Ты · ${item.name || 'свой звук'}`);
  } catch (error) {
    showToast(error.message || 'Не удалось проиграть звук', 'warn');
  } finally {
    setTimeout(() => { state.soundboardBusy = false; }, 650);
  }
}
async function validateSoundFile(file) {
  if(!file) throw new Error('Выбери аудиофайл');
  if(file.size>(state.soundMaxBytes||10*1024*1024)) throw new Error(`Файл превышает лимит сервера: ${Math.round((state.soundMaxBytes||10*1024*1024)/1024/1024*10)/10} МБ`);
  const allowed=['audio/mpeg','audio/ogg','audio/wav','audio/x-wav','audio/webm']; if(!allowed.includes(soundMime(file))) throw new Error('Нужен MP3, OGG, WAV или WebM');
  const duration=await new Promise((resolve,reject)=>{const a=document.createElement('audio'),url=URL.createObjectURL(file);let timer;const finish=(error)=>{clearTimeout(timer);const d=Number(a.duration);a.removeAttribute('src');a.load();URL.revokeObjectURL(url);error?reject(error):resolve(d);};a.preload='metadata';a.onloadedmetadata=()=>finish();a.onerror=()=>finish(new Error('Не удалось прочитать аудиофайл'));timer=setTimeout(()=>finish(new Error('Не удалось прочитать длительность за 10 секунд. Попробуй MP3 или WAV.')),10000);a.src=url;});
  if(!Number.isFinite(duration)||duration<=0||duration>30.5) throw new Error('Свой звук должен быть не длиннее 30 секунд'); return duration;
}
function soundMime(file){return ({mp3:'audio/mpeg',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',webm:'audio/webm'})[String(file?.name||'').split('.').pop().toLowerCase()]||file?.type;}
async function uploadCustomSound(file, button, chosenName = '') {
  if(state.soundUploadBusy)return; state.soundUploadBusy=true; if(button){button.disabled=true;button.textContent='Загружаем…';}
  const session=state.selfId,credentials=auth();
  try { const duration=await validateSoundFile(file); const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(new Error('Не удалось прочитать файл'));r.readAsDataURL(new Blob([file],{type:soundMime(file)}))});if(session!==state.selfId)return false; const base=(String(chosenName).trim()||String(file.name||'Свой звук').replace(/\.[^.]+$/,'').trim()).slice(0,28); const data=await api('/api/sounds/custom',{...credentials,name:base,dataUrl,duration});if(session!==state.selfId)return false; state.customSounds=Array.isArray(data.sounds)?data.sounds:state.customSounds; state.customSoundsLoaded=true; showToast(`Добавлен звук «${base}»`,'good'); if(document.querySelector('.soundboard-modal-bg'))openSoundboard(); return true; }
  catch(error){showToast(error.message||'Не удалось добавить звук','warn');const status=document.querySelector('[data-upload-status]');if(status)status.textContent=error.message||'Загрузка не удалась';return false;} finally{state.soundUploadBusy=false;if(button?.isConnected){button.disabled=false;button.textContent='Добавить в комнату';}const input=document.querySelector('#customSoundFile');if(input)input.value='';}
}
async function deleteCustomSound(id) { try{const data=await api('/api/sounds/delete',{...auth(),id});state.customSounds=Array.isArray(data.sounds)?data.sounds:[];state.customSoundsLoaded=true;showToast('Звук удалён','neutral');document.querySelector('.soundboard-modal-bg')?.remove();openSoundboard();}catch(error){showToast(error.message||'Не удалось удалить звук','warn');} }

function refreshOpenSoundboard() {
  const open = document.querySelector('.soundboard-modal-bg');
  if (!open) return;
  if (open.querySelector('.sound-upload-draft:not([hidden])')) {
    open.dataset.libraryChanged = '1';
  } else {
    openSoundboard();
  }
}
let activeSoundboardClose = null;
let refreshSoundboardLibrary = null;
let soundboardOpener = null;
let soundboardOpening = null;
async function openSoundboard() {
  if (soundboardOpening) return;
  let opener = soundboardOpener || document.activeElement;
  while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
  const session = state.selfId;
  const opening = loadCustomSounds();
  soundboardOpening = opening;
  try { await opening; }
  finally { soundboardOpening = null; }
  if (state.phase !== 'room' || state.selfId !== session) return;
  activeSoundboardClose?.(false);
  soundboardOpener = opener;
  const owner=state.selfId===state.roomOwnerId;
  const builtin=SOUNDBOARD_EFFECTS.map(x=>({...x,key:x.id,kind:'builtin'}));
  const customItems = () => state.customSounds.map(x=>({key:`custom:${x.id}`,kind:'custom',id:x.id,emoji:x.emoji||'🎵',name:x.name||'Свой звук',folder:x.folder||'',hint:`${Math.max(1,Math.round(Number(x.bytes||0)/1024))} КБ`}));
  const favoriteItems = () => state.soundboardFavorites.map(soundboardItemByKey).filter(Boolean);

  const wrap=document.createElement('div'); wrap.className='modal-bg soundboard-modal-bg';
  wrap.innerHTML=`<section class="modal soundboard-modal" role="dialog" aria-modal="true" aria-labelledby="soundboard-title"><header><div><h3 id="soundboard-title">Саундборд</h3><p>Избранное и недавние звуки остаются только на этом устройстве.</p></div><button id="closeSoundboard" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="soundboard-permission ${canUseSoundboard()?'ok':'locked'}"><span>${icon(canUseSoundboard()?'users':'lock')}</span><div><b>${soundboardPermissionLabel()}</b><small>${canUseSoundboard()?'Можно запускать эффекты в этой комнате.':'Звуки сейчас может запускать только хозяин комнаты.'}</small></div></div>
    <div class="soundboard-toolbar"><label><span>${icon('search')}</span><input id="soundSearch" aria-label="Поиск звуков" placeholder="Найти эффект или свой звук…" autocomplete="off"></label><small>Клавиши 1–8 запускают видимые звуки</small></div>
    <button type="button" class="secondary-button soundboard-stop" data-sound-stop aria-disabled="${!soundboardPlayback.active()}">Остановить звук у себя</button>
    <form class="soundboard-rename" data-sound-rename-form hidden>
      <label>Название звука <input name="name" maxlength="28" required></label>
      <label>Папка <input name="folder" maxlength="28" list="soundboard-folder-list" placeholder="Без папки" autocomplete="off"><small>Выбери существующую папку или введи новую.</small></label>
      <datalist id="soundboard-folder-list"></datalist>
      <div class="device-actions"><button class="secondary-button" type="submit">Сохранить</button><button class="secondary-button" type="button" data-cancel-rename>Отмена</button></div>
      <p role="status" data-rename-status></p>
    </form>
    <div data-sound-favorites></div>
    <div data-sound-recent></div>
    <div class="soundboard-section-title"><b>Встроенные</b><span>Записи животных и эффекты</span></div>
    <div class="soundboard-grid builtin-sounds">${builtin.map(x=>soundPadMarkup(x,{owner})).join('')}</div>
    <div class="soundboard-section-title custom-title"><b>Свои звуки</b><span data-sound-count></span></div>
    <label class="sound-folder-filter" data-sound-folder-filter hidden>Папка <select aria-label="Папка звуков"></select></label>
    <div class="soundboard-grid custom-sounds-grid"></div>
    <p data-sound-folder-empty role="status" hidden>В этой папке нет подходящих звуков.</p>
    <div id="soundSearchEmpty" class="sound-search-empty" role="status" hidden>Ничего не найдено</div>
    <div class="custom-sound-upload"><input id="customSoundFile" type="file" accept=".mp3,.ogg,.oga,.wav,.webm,audio/*" hidden><button id="uploadCustomSound" class="secondary-button" ${canUseSoundboard()?'':'disabled'}>＋ Добавить свой звук</button><small>${canUseSoundboard()?`MP3 / OGG / WAV / WebM · до ${Math.round((state.soundMaxBytes||10485760)/1048576*10)/10} МБ · 30 секунд. Доступен участникам этой комнаты.`:'Хозяин разрешил саундборд только себе. Попроси изменить права в настройках комнаты.'}</small><p data-upload-status role="status"></p></div>
    <div class="soundboard-controls"><label><div><b>Громкость саундборда</b><span>Только у тебя</span></div><input id="soundboardVolume" type="range" min="0" max="100" value="${state.soundboardVolume}"><strong>${state.soundboardVolume}%</strong></label><label class="toggle-row"><div><b>Слышать саундборд</b><span>Можно отключить чужие звуки только у себя.</span></div><input id="soundboardEnabled" type="checkbox" ${state.soundboardEnabled?'checked':''}><i></i></label><label class="toggle-row"><div><b>Беречь речь</b><span>Эффекты автоматически тише, пока кто-то говорит.</span></div><input id="soundboardDuckVoice" type="checkbox" ${state.soundboardDuckVoice?'checked':''}><i></i></label></div>
  </section>`;
  document.body.appendChild(wrap);
  let disposeDraft = () => {};
  const close = (restore = true) => {
    disposeDraft();
    wrap.remove();
    activeSoundboardClose = null;
    refreshSoundboardLibrary = null;
    soundboardOpener = null;
    if (restore) restoreFocus(opener);
  };
  activeSoundboardClose = close;
  wrap.querySelector('#closeSoundboard').addEventListener('click', () => close());
  const search = wrap.querySelector('#soundSearch');
  const favoriteGroup = wrap.querySelector('[data-sound-favorites]');
  const folderFilter = wrap.querySelector('[data-sound-folder-filter]');
  const folderSelect = folderFilter.querySelector('select');
  const folderOptions = wrap.querySelector('#soundboard-folder-list');
  const folderEmpty = wrap.querySelector('[data-sound-folder-empty]');
  const customGrid = wrap.querySelector('.custom-sounds-grid');
  const filter = () => {
    const query = search.value.trim().toLocaleLowerCase('ru-RU');
    let matches = 0;
    for (const pad of wrap.querySelectorAll('.sound-pad-wrap')) {
      const folder = folderSelect.value;
      const matchesFolder = pad.parentElement !== customGrid || !folder || folder === 'folder:' + pad.dataset.soundFolder;
      pad.hidden = !matchesFolder || !pad.dataset.soundSearch.includes(query);
      if (!pad.hidden) matches++;
    }
    for (const grid of wrap.querySelectorAll('.soundboard-grid')) {
      const hidden = Boolean(query) && !grid.querySelector('.sound-pad-wrap:not([hidden])');
      grid.hidden = hidden;
      if (grid.previousElementSibling?.classList.contains('soundboard-section-title')) {
        grid.previousElementSibling.hidden = hidden;
      }
    }
    folderEmpty.hidden = !folderSelect.value || Boolean(customGrid.querySelector('.sound-pad-wrap:not([hidden])'));
    wrap.querySelector('#soundSearchEmpty').hidden = matches > 0 || !folderEmpty.hidden;
  };
  const renderFavorites = () => {
    const items = favoriteItems();
    favoriteGroup.innerHTML = items.length ? `<div class="soundboard-section-title"><b>Избранное</b><span>${items.length}</span></div><div class="soundboard-grid quick-sounds">${items.slice(0,8).map(item=>soundPadMarkup(item,{quick:true,owner})).join('')}</div>` : '';
    filter();
  };
  const recentGroup = wrap.querySelector('[data-sound-recent]');
  const renderedLists = new Map();
  const renderLibrary = () => {
    const custom = customItems();
    const recent = state.soundboardRecent.map(soundboardItemByKey).filter(Boolean).slice(0,6);
    const focused = document.activeElement;
    const focusKey = ['data-rename-sound','data-delete-sound','data-sound-favorite','data-sound-key']
      .find(attribute => focused?.hasAttribute(attribute));
    const replace = (element, markup) => {
      if (renderedLists.get(element) === markup) return;
      renderedLists.set(element, markup);
      element.innerHTML = markup;
    };
    replace(customGrid, custom.map(item=>soundPadMarkup(item,{owner})).join('') ||
      '<div class="soundboard-empty is-quiet"><b>Своих звуков пока нет</b><small>Добавленные звуки доступны участникам комнаты.</small></div>');
    wrap.querySelector('[data-sound-count]').textContent = custom.length ? String(custom.length) : '';
    const folders = [...new Set(custom.map(item=>item.folder).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
    const selectedFolder = folderSelect.value;
    const choices = folders.map(folder=>new Option(folder,'folder:'+folder));
    if (custom.some(item=>!item.folder)) choices.push(new Option('Без папки','folder:'));
    folderSelect.replaceChildren(new Option('Все папки',''),...choices);
    if (choices.some(option=>option.value===selectedFolder)) folderSelect.value = selectedFolder;
    folderFilter.hidden = !folders.length;
    folderOptions.replaceChildren(...folders.map(folder=>new Option(folder,folder)));
    replace(recentGroup, recent.length ? `<div class="soundboard-section-title"><b>Недавние</b></div><div class="soundboard-grid recent-sounds">${recent.map(item=>soundPadMarkup(item,{quick:true,owner})).join('')}</div>` : '');
    renderFavorites();
    if (focusKey && !focused.isConnected) {
      const match = wrap.querySelector(`.sound-pad-wrap:not([hidden]) [${focusKey}="${CSS.escape(focused.getAttribute(focusKey))}"]`);
      (match || search).focus({preventScroll:true});
    }
  };
  refreshSoundboardLibrary = renderLibrary;
  const renameForm = wrap.querySelector('[data-sound-rename-form]');
  const renameName = renameForm.elements.name;
  const renameFolder = renameForm.elements.folder;
  const renameStatus = renameForm.querySelector('[data-rename-status]');
  const closeRename = () => {
    const id = CSS.escape(renameForm.dataset.soundId);
    renameForm.hidden = true;
    const target = wrap.querySelector(`.sound-pad-wrap:not([hidden]) [data-rename-sound="${id}"]`);
    (target || search).focus({preventScroll:true});
  };
  renameForm.querySelector('[data-cancel-rename]').addEventListener('click',closeRename);
  renameForm.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (!renameName.disabled) closeRename();
  });
  renameForm.addEventListener('submit', async event => {
    event.preventDefault();
    const name = renameName.value.trim();
    if (!name) { renameStatus.textContent = 'Введи название звука'; renameName.focus(); return; }
    const controls = [...renameForm.elements];
    controls.forEach(control => { control.disabled = true; });
    renameStatus.textContent = 'Сохраняем…';
    try {
      const data = await api('/api/sounds/rename', {...auth(),id:renameForm.dataset.soundId,name,folder:renameFolder.value.trim()});
      if (state.selfId !== session) return;
      state.customSounds = data.sounds;
      refreshQuickSoundDock();
      refreshSoundboardLibrary?.();
      if (wrap.isConnected) closeRename();
      showToast('Звук обновлён','good');
    } catch (error) {
      renameStatus.textContent = error.message || 'Не удалось переименовать звук';
    } finally {
      controls.forEach(control => { control.disabled = false; });
      if (!renameForm.hidden && wrap.isConnected) renameName.focus();
    }
  });
  const runPad = pad => {
    if (pad.disabled) return;
    if (pad.dataset.soundEffect) triggerSoundboard(pad.dataset.soundEffect);
    else triggerCustomSound(pad.dataset.customSound);
  };
  wrap.addEventListener('click', event => {
    const favorite = event.target.closest('[data-sound-favorite]');
    if (favorite) {
      const key = favorite.dataset.soundFavorite;
      const selector = `[data-sound-favorite="${CSS.escape(key)}"]`;
      toggleSoundboardFavorite(key);
      const pressed = state.soundboardFavorites.includes(key);
      renderFavorites();
      for (const button of wrap.querySelectorAll(selector)) {
        button.classList.toggle('active', pressed);
        button.setAttribute('aria-pressed', String(pressed));
      }
      if (!favorite.isConnected) {
        const replacement = wrap.querySelector(`.sound-pad-wrap:not([hidden]) ${selector}`);
        (replacement || search).focus({preventScroll:true});
      }
    }
    const rename = event.target.closest('[data-rename-sound]');
    if (rename) {
      const id = rename.dataset.renameSound;
      const item = state.customSounds.find(sound => String(sound.id) === id);
      if (item && !renameName.disabled) {
        renameForm.hidden = false;
        renameForm.dataset.soundId = id;
        renameName.value = item.name;
        renameFolder.value = item.folder || '';
        renameStatus.textContent = '';
        renameName.select();
        renameName.focus();
      }
    }
    const deletion = event.target.closest('[data-delete-sound]');
    if (deletion) deleteCustomSound(deletion.dataset.deleteSound);
    const pad = event.target.closest('[data-sound-effect],[data-custom-sound]');
    if (pad) runPad(pad);
  });
  wrap.querySelector('[data-sound-stop]').addEventListener('click', () => {
    if (soundboardPlayback.active()) soundboardPlayback.stop();
  });
  search.addEventListener('input', filter);
  folderSelect.addEventListener('change', filter);
  renderLibrary();
  disposeDraft = mountSoundDraft(wrap, {
    lastSound: state.roomEvents.find(event => event.type === 'sound'),
    uploadBusy: () => state.soundUploadBusy,
    maxBytes: () => state.soundMaxBytes || 10 * 1024 * 1024,
    validateSoundFile, routeOutput: audio => outputRouter.apply(audio),
    saveSound: uploadCustomSound, canUseSoundboard, refresh: openSoundboard
  });
  const slider=wrap.querySelector('#soundboardVolume'); slider?.addEventListener('input',()=>{state.soundboardVolume=Math.max(0,Math.min(100,Number(slider.value)||0));localStorage.setItem('voxora-soundboard-volume',String(state.soundboardVolume));const strong=slider.parentElement?.querySelector('strong');if(strong)strong.textContent=`${state.soundboardVolume}%`;});
  wrap.querySelector('#soundboardEnabled')?.addEventListener('change',e=>{state.soundboardEnabled=Boolean(e.currentTarget.checked);if (!state.soundboardEnabled) soundboardPlayback.stop();localStorage.setItem('voxora-soundboard-enabled',state.soundboardEnabled?'1':'0');});
  wrap.querySelector('#soundboardDuckVoice')?.addEventListener('change',e=>{state.soundboardDuckVoice=Boolean(e.currentTarget.checked);localStorage.setItem('voxora-soundboard-duck-voice',state.soundboardDuckVoice?'1':'0');});
  wrap.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
        event.target.closest('input,textarea,select,[contenteditable]') || !/^[1-8]$/.test(event.key)) return;
    const pads = [...wrap.querySelectorAll('.sound-pad-wrap:not([hidden]) .sound-pad:not(:disabled)')];
    const unique = [...new Map(pads.map(pad => [pad.dataset.soundKey, pad])).values()];
    const pad = unique[Number(event.key) - 1];
    if (!pad) return;
    event.preventDefault();
    event.stopPropagation();
    runPad(pad);
  });
  bindDialog(wrap, close, search);
}

function clearMicSystemMuteTimer() {
  if (state.micSystemMuteTimer) clearTimeout(state.micSystemMuteTimer);
  state.micSystemMuteTimer = null;
}
function microphoneSource() {
  return state.stream?.voxoraProcessing?.raw.getAudioTracks()[0] || state.localTrack;
}
const preferredMicrophone = () => state.selectedMic === 'default' ? '' : state.selectedMic;
const onFallbackMicrophone = () => Boolean(preferredMicrophone() && state.stream?.voxoraFallbackMic === preferredMicrophone());
const microphoneIsLive = () => state.localTrack?.readyState === 'live' && microphoneSource()?.readyState === 'live';
const FALLBACK_MIC_COPY = 'Временно используется системный микрофон. Выбранное устройство сохранено.';

function mayRecoverMicrophone() {
  return !document.hidden || Boolean(window.voxoraDesktop);
}
function attachMicrophoneLifecycle(track) {
  if (!track) return;
  clearMicSystemMuteTimer();
  state.micSystemMutedAt = 0;
  track.onended = () => {
    if (state.localTrack !== track) return;
    clearMicSystemMuteTimer();
    if (state.phase === 'room' && mayRecoverMicrophone()) recoverMicrophone('Микрофон отключён');
  };
  track.onmute = () => {
    if (state.localTrack !== track) return;
    state.micSystemMutedAt = Date.now();
    clearMicSystemMuteTimer();
    if (state.phase !== 'room') return;
    state.micSystemMuteTimer = setTimeout(() => {
      state.micSystemMuteTimer = null;
      if (state.phase === 'room' && state.localTrack === track && microphoneSource()?.muted && mayRecoverMicrophone()) {
        recoverMicrophone('Система приостановила микрофон');
      }
    }, 7000);
  };
  track.onunmute = () => {
    if (state.localTrack !== track) return;
    const mutedFor = state.micSystemMutedAt ? Date.now() - state.micSystemMutedAt : 0;
    state.micSystemMutedAt = 0;
    clearMicSystemMuteTimer();
    if (state.phase === 'room' && mutedFor > 1400) showToast('Микрофон снова доступен', 'good');
  };
}

// 13.0: back on screen after the background — give the system time to return the microphone, ask again only if it
// really stayed off (rules in mobile-call.js).
let micReturnTimer = 0, visibleSince = Date.now(), hiddenSince = 0;
function checkMicrophoneOnReturn() {
  clearTimeout(micReturnTimer);
  const look = () => {
    const track = state.localTrack; if (state.phase !== 'room' || !track) return;
    const plan = micRecoveryPlan({hidden: document.hidden, muted: Boolean(microphoneSource()?.muted), ended: !microphoneIsLive(), visibleForMs: Date.now() - visibleSince});
    if (plan === 'recover') recoverMicrophone(track.readyState !== 'live' ? 'Микрофон отключён' : 'Система приостановила микрофон');
    else if (plan === 'wait' && !document.hidden) micReturnTimer = setTimeout(look, 700);
    else if (plan === 'ok') {
      withdrawMicrophoneOffer();
      if (onFallbackMicrophone()) handleMediaDeviceChange();
    }
  };
  micReturnTimer = setTimeout(look, 700);
}
async function recoverMicrophone(reason = 'Микрофон недоступен', {retry = false, returning = false} = {}) {
  // A listener has no capture to recover. Device events must not trigger a new permission request.
  if (!state.localTrack || state.micRecoveryBusy || state.micSwitchBusy || state.processingBusy || state.phase !== 'room' || !mayRecoverMicrophone()) return false;
  const recovery = {};
  state.micRecoveryBusy = recovery;
  const session = state.selfId;
  const preferred = preferredMicrophone();
  const current = () => state.phase === 'room' && state.selfId === session && state.micRecoveryBusy === recovery && preferredMicrophone() === preferred;
  if (!retry && !returning) showToast(reason + ' — пробую восстановить', 'warn', {key:'microphone'});
  try {
    // Even a device with the old ID may be a newly connected headset.
    // Close the gate before replacing its track, also while deafened.
    setMuted(true, {cue:false});
    if (state.deafened) state.mutedBeforeDeafen = true;
    rememberSession(state);
    const preferredListed = preferred && state.devices.some(device => device.deviceId === preferred);
    let ok = preferredListed && await switchMic(preferred, {quiet:true});
    if (!current()) return false;
    if (!ok && returning && microphoneIsLive() && !microphoneSource()?.muted) {
      audioDeviceStatus(FALLBACK_MIC_COPY);
      return false;
    }
    if (!ok) {
      ok = await switchMic('', {quiet:true, fallbackFor:preferred});
    }
    if (!current()) return false;
    if (!ok) {
      if (!microphoneIsLive() || microphoneSource()?.muted) setMuted(true, {cue:false});
      audioDeviceStatus('Микрофон недоступен. Подключи устройство и попробуй снова.', 'warn');
      offerMicrophone({onPress: () => state.selfId === session && recoverMicrophone(reason, {retry:true})});
      return false;
    }
    withdrawMicrophoneOffer();
    recordSessionMetric('micRecoveries');
    const fallback = onFallbackMicrophone();
    const notice = fallback ? FALLBACK_MIC_COPY : returning ? 'Выбранный микрофон снова подключён.' : 'Микрофон восстановлен.';
    const message = state.muted ? notice + ' Передача голоса выключена.' : notice;
    audioDeviceStatus(message, fallback ? 'neutral' : 'good');
    showToast(message, fallback ? 'neutral' : 'good', {key:'microphone'});
    refreshLocalControlUi();
    refreshSpeakingUi(state.selfId);
    return true;
  } finally {
    if (state.micRecoveryBusy === recovery) {
      state.micRecoveryBusy = false;
      if (state.selfId === session) {
        refreshAudioDeviceUi();
        resumeInputDeviceCheck();
      }
    }
  }
}

let micDeviceCheckPending = false;
function resumeInputDeviceCheck() {
  if (!micDeviceCheckPending || state.micRecoveryBusy || state.micSwitchBusy || state.processingBusy) return;
  micDeviceCheckPending = false;
  if (state.phase === 'room') handleMediaDeviceChange();
}

function handleMediaDeviceChange() {
  if (state.deviceChangeTimer) clearTimeout(state.deviceChangeTimer);
  const session = state.selfId;
  state.deviceChangeTimer = setTimeout(async () => {
    state.deviceChangeTimer = null;
    const selected = state.selectedOutput;
    const outputWasListed = selected && state.outputDevices.some(device => device.deviceId === selected);
    try { await refreshDevices(); } catch { return; }
    if (selected && selected !== 'default' && !state.outputDevices.some(device => device.deviceId === selected)) {
      const outputKnown = outputWasListed || state.outputDevices.some(device => device.deviceId && !['default','communications'].includes(device.deviceId));
      if (outputKnown) void outputRouter.restore(selected).catch(reportOutputError);
    }
    if (state.phase !== 'room' || state.selfId !== session) return;
    if (state.micRecoveryBusy || state.micSwitchBusy || state.processingBusy) {
      micDeviceCheckPending = true;
      return;
    }
    const preferred = preferredMicrophone();
    const listed = preferred && state.devices.some(device => device.deviceId === preferred);
    const inputListKnown = state.devices.some(device => device.deviceId && !['default','communications'].includes(device.deviceId));
    const usingFallback = onFallbackMicrophone();
    const sourceGroup = microphoneSource()?.getSettings?.().groupId;
    const defaultGroup = state.devices.find(device => device.deviceId === 'default')?.groupId;
    if (!microphoneIsLive()) void recoverMicrophone('Микрофон отключён');
    else if (usingFallback && listed) void recoverMicrophone('', {returning:true});
    else if (preferred && !usingFallback && !listed && inputListKnown) void recoverMicrophone('Выбранный микрофон отключён');
    else if (!preferred && sourceGroup && defaultGroup && defaultGroup !== sourceGroup) void recoverMicrophone('Системный микрофон изменился');
  }, 450);
}

function stopLobbyMeter(keepStream = true) {
  if (state.previewFrame) cancelAnimationFrame(state.previewFrame);
  state.previewFrame = null;
  try { state.previewContext?.close(); } catch {}
  state.previewContext = null;
  state.previewActive = false;
  state.inputLevel = 0;
  if (!keepStream) {
    state.localTrack?.stop();
    state.stream?.getTracks().forEach(t => t.stop());
    state.localTrack = null;
    state.stream = null;
  }
}



function finishFirstRun() {
  localStorage.setItem('voxora-first-run-v2', '1');
  state.onboardingOpen = false;
  document.querySelector('.first-run-bg')?.remove();
  firstRunAudio?.abort();
  firstRunAudio = null;
  stopLobbyMeter(true);
}
const FIRST_RUN_PRESETS = [['glass','VEYNELO — тёплый обсидиан'],['midnight','Полночь — глубокий синий'],['oled','OLED — чистый чёрный'],['aurora','Аврора — изумрудный акцент']];
function applyFirstRunPreset(preset) {
  const next = DESIGN_PRESETS[preset] || DESIGN_PRESETS.hearth;
  state.design = normalizeDesign({...state.design, ...next});
  saveDesign(state.design); applyAppearance();
}
let firstRunAudio = null;
async function firstRunMicTest(button, meter, copy) {
  const signal = firstRunAudio.signal;
  button.disabled = true;
  button.textContent = 'Слушаем…';
  try {
    await measureMicrophone({
      state, openMicrophone, signal,
      report: (status, text, level) => {
        if (signal.aborted) return;
        if (copy?.isConnected) copy.textContent = text;
        if (meter?.isConnected && level != null) meter.style.width = Math.round(level * 100) + '%';
      }
    });
  } finally {
    if (button.isConnected) { button.disabled = false; button.textContent = 'Проверить ещё раз'; }
  }
}
function openFirstRun() {
  if (state.onboardingOpen || state.phase !== 'lobby') return;
  state.onboardingOpen = true;
  const wrap = document.createElement('div'); wrap.className = 'modal-bg first-run-bg';
  let step = 0;
  const steps = 3;   // 12.0: was 5 — the mood moved to the first step, «как тут всё устроено» to the last
  const renderStep = () => {
    firstRunAudio?.abort();
    firstRunAudio = new AbortController();
    const dots = Array.from({length:steps}, (_,i)=>`<i class="${i<=step?'active':''}"></i>`).join('');
    const commonHead = `<header class="first-run-head"><div class="first-run-brand">${markSvg({size:40,tile:true})}<div><b>${wordmarkSvg({height:18})}</b><span>первый запуск</span></div></div><button id="skipFirstRun" type="button">Пропустить</button></header><div class="first-run-progress">${dots}</div>`;
    let body = '';
    if (step === 0) body = `<section class="first-run-step"><span class="first-run-kicker">ПЕРВИЧНАЯ НАСТРОЙКА</span><h2>Профиль</h2><p>Укажи отображаемое имя. Изменить его можно позже в настройках профиля.</p><label class="field first-run-name"><span>Отображаемое имя</span><input id="firstRunName" maxlength="28" value="${esc(state.name)}" placeholder="Например, Саша" autocomplete="nickname"></label><div class="first-run-actions"><span></span><button id="firstRunNext" class="primary compact-primary">Дальше →</button></div></section>`;
    if (step === 1) body = `<section class="first-run-step"><span class="first-run-kicker">ЗВУК</span><h2>Проверим гарнитуру.</h2><p>Скажи пару слов. Через три секунды проверка завершится и микрофон отключится.</p><div class="first-run-audio-grid"><div class="first-run-audio-card"><span>${icon('mic')}</span><div><b>Микрофон</b><small id="firstRunMicCopy">Скажи пару слов после проверки</small></div><div class="first-run-meter"><i id="firstRunMeter"></i></div><button id="firstRunMic" class="secondary-button">Проверить микрофон</button></div><div class="first-run-audio-card"><span>${icon('headphones')}</span><div><b>Наушники / колонки</b><small>Прозвучат три тихие ноты</small></div><button id="firstRunOutput" class="secondary-button">Проверить звук</button></div></div><div class="first-run-actions"><button id="firstRunBack" class="secondary-button">← Назад</button><button id="firstRunNext" class="primary compact-primary">Дальше →</button></div></section>`;
    const styleBody = `<section class="first-run-step"><span class="first-run-kicker">СТИЛЬ</span><h2>Выбери настроение.</h2><p>Это быстрый старт. Фото, рамку и детали потом можно поменять в окне «Оформление».</p><div class="first-run-presets">${FIRST_RUN_PRESETS.map(([id,hint])=>{const p=DESIGN_PRESETS[id];return `<button data-first-preset="${id}" class="preset-card ${(state.design?.surface||'hearth')===p.surface&&state.design?.accent===p.accent?'selected':''}"><span class="preset-art vx-preset" data-surface="${p.surface}" style="--p-accent:${p.accent}"><i></i><i></i><i></i></span><b>${esc(p.label)}</b><small>${hint}</small></button>`;}).join('')}</div><div class="first-run-actions"><button id="firstRunBack" class="secondary-button">← Назад</button><button id="firstRunNext" class="primary compact-primary">Дальше →</button></div></section>`;
    const guideBody = `<section class="first-run-step"><span class="first-run-kicker">КАК ТУТ ВСЁ УСТРОЕНО</span><h2>Три места для общения.</h2><div class="first-run-guide">${[['headphones','Комнаты','Голос и чат. Позвать друга — кнопка «Пригласить», ссылка откроет VEYNELO сразу в комнате.'],['hash','Каналы','Текстовые чаты сервера слева, история сохраняется. Напиши @имя — человек получит уведомление.'],['users','Друзья','По желанию: аккаунт на сервере, личные сообщения и звонок в один клик.']].map(([ic,t,d])=>`<div><span>${icon(ic)}</span><b>${t}</b><small>${d}</small></div>`).join('')}</div><p class="first-run-keys"><kbd>M</kbd> микрофон · <kbd>?</kbd> все клавиши · <kbd>Esc</kbd> закрыть окно</p><div class="first-run-actions"><button id="firstRunBack" class="secondary-button">← Назад</button><button id="firstRunNext" class="primary compact-primary">Дальше →</button></div></section>`;
    if (step === 2) body = `<section class="first-run-step first-run-finish"><div class="first-run-ready">${icon('check')}</div><span class="first-run-kicker">НАСТРОЙКА ЗАВЕРШЕНА</span><h2>Профиль готов</h2><p>Аватар можно загрузить сейчас или изменить позже в настройках профиля.</p><div class="first-run-summary"><div>${avatarMarkup({id:'first-ready',name:state.name || 'V',speaking:true,profile:localProfile()}, 'first-ready-avatar')}<span><b>${esc(state.name || 'Гость')}</b><small>${appearanceThemeName(state.uiTheme)} · ${appearanceFrameName(state.avatarFrame)}</small></span></div><i><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,8.5l3.2,3L13,4.5></path></svg></i></div><div class="first-run-actions"><button id="firstRunProfile" class="secondary-button">Загрузить аватар</button><button id="firstRunFinish" class="primary compact-primary">Открыть VEYNELO</button></div></section>`;
    wrap.innerHTML = `<section class="modal first-run-modal" role="dialog" aria-modal="true" aria-label="Первый запуск, шаг ${step + 1} из ${steps}">${commonHead}${body}</section>`;
    { // the pieces of the two removed steps go into the steps that stayed
      const host = wrap.querySelector('.first-run-step'), actions = host?.querySelector('.first-run-actions'), from = document.createElement('div');
      if (host && actions && step === 0) { from.innerHTML = styleBody; const presets = from.querySelector('.first-run-presets'); if (presets) { const label = document.createElement('p'); label.className = 'first-run-sub'; label.textContent = 'Настроение — можно поменять позже в «Оформлении»'; host.insertBefore(label, actions); host.insertBefore(presets, actions); } }
      if (host && actions && step === 2) { from.innerHTML = guideBody; const guide = from.querySelector('.first-run-guide'); if (guide) host.insertBefore(guide, actions); }
    }
    setTimeout(() => wrap.querySelector('#firstRunName,#firstRunNext,#firstRunFinish')?.focus(), 30);
    const skip = () => { finishFirstRun(); };
    wrap.querySelector('#skipFirstRun')?.addEventListener('click', skip);
    wrap.querySelector('#firstRunName')?.addEventListener('input', e => { state.name = e.target.value; });
    wrap.querySelector('#firstRunBack')?.addEventListener('click', () => { step=Math.max(0,step-1); renderStep(); });
    wrap.querySelector('#firstRunNext')?.addEventListener('click', () => { if (step===0) { state.name=String(state.name||'').trim().slice(0,28); if(state.name) localStorage.setItem('voxora-name',state.name); } step=Math.min(steps-1,step+1); renderStep(); });
    wrap.querySelector('#firstRunFinish')?.addEventListener('click', () => { if(state.name) localStorage.setItem('voxora-name',state.name); finishFirstRun(); renderLobby(); });
    wrap.querySelector('#firstRunProfile')?.addEventListener('click', () => { if(state.name) localStorage.setItem('voxora-name',state.name); finishFirstRun(); renderLobby(); openAppearance('avatar'); });
    wrap.querySelector('#firstRunMic')?.addEventListener('click', e => firstRunMicTest(e.currentTarget, wrap.querySelector('#firstRunMeter'), wrap.querySelector('#firstRunMicCopy')));
    wrap.querySelector('#firstRunOutput')?.addEventListener('click', e => playOutputTest(e.currentTarget,firstRunAudio.signal));
    wrap.querySelectorAll('[data-first-preset]').forEach(button => button.addEventListener('click', e => {
      wrap.querySelectorAll('[data-first-preset]').forEach(x => x.classList.remove('selected'));
      e.currentTarget.classList.add('selected'); applyFirstRunPreset(e.currentTarget.dataset.firstPreset);
    }));
  };
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) finishFirstRun(); });
  wrap.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); finishFirstRun(); return; }
    if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); wrap.querySelector('#firstRunNext,#firstRunFinish')?.click(); }
  });
  document.body.appendChild(wrap); renderStep();
}

function render() {
  if (state.phase === 'lobby' || state.phase === 'joining') renderLobby();
  else renderRoom();
  channelsUi.paint();
}

// The lobby greets a person, not a dashboard: time of day and their name.
let desktopOffer;
function mountDesktopOffer() {
  if (!desktopOffer || desktopOffer.hidden) return;
  const host = document.querySelector('.lobby-discovery-panel');
  if (host && desktopOffer.parentElement !== host) host.append(desktopOffer);
}
let classicOwnerPanel;
function openOwnerPanel() {
  classicOwnerPanel ||= createOwnerPanel({esc, icon, openAccount: () => friendsUi.accountDialog(), memberKey: () => channelsUi.memberKey(), name: () => state.name.trim(), toast: showToast});
  return classicOwnerPanel.open();
}

function togglePeoplePanel(event) {
  if (state.phase === 'room' && state.chatOpen) {
    setAnduMobilePanel('');
    if (!document.documentElement.classList.contains('vx-presence-collapsed')) return;
  }
  const collapsed = document.documentElement.classList.toggle('vx-presence-collapsed');
  studio.syncView();
  event.currentTarget.setAttribute('aria-pressed',String(!collapsed));
  try { localStorage.setItem('voxora-people-open', collapsed ? '0' : '1'); } catch {}
}
function renderLobby() {
  const addressMode = state.lobbyRoomIntent === 'address';
  const creating = state.lobbyRoomIntent === 'create';
  const roomAddress = `<div class="field room-address-field"><label for="room">Адрес комнаты</label><div class="room-field"><input id="room" maxlength="48" value="${esc(state.roomId)}" placeholder="Например, games" autocomplete="off" spellcheck="false" autocapitalize="off"><button type="button" id="newRoom" class="icon-button" title="Сгенерировать другой адрес" aria-label="Сгенерировать другой адрес">${icon('refresh')}</button></div></div>`;
  window.dispatchEvent(new Event('veynelo-room-music'));
  delete document.documentElement.dataset.voiceCall;
  playStartSound(); document.documentElement.removeAttribute('data-self-speaking');
  const entering = !app.querySelector('.lobby-v55');
  applyAppearance();
  const recentLabel = id => collaborationFeatures.rooms().find(r => r.id === id)?.title || (id && id.startsWith('voice-') ? 'Недавняя комната' : id);
  const presenceCollapsed = document.documentElement.classList.contains('vx-presence-collapsed');
  app.innerHTML = `
  <main class="voxora-v55 lobby-v55 workspace-v6 product-v7 classic-lobby ${entering?'lobby-enter':''} ${state.lobbyConnectOpen || state.error || state.phase==='joining'?'connect-open':''}">
    ${homeHeader(state,{local:isLocalAddress(),presenceCollapsed})}
    ${versionMismatchBanner()}
    <section class="v55-workspace">
      ${homeNav({recent:recentRooms(),label:recentLabel,name:state.name.trim(),online:state.healthOk,
        avatar:avatarMarkup({id:'lobby-sidebar-profile',name:state.name || 'V',speaking:false,profile:localProfile()},'dock-avatar')})}
      <section class="v55-connect-surface">
        ${homeIntro({notice:state.serverNotice,online:state.healthOk,lastRoom:recentRooms()[0],lastName:recentLabel(recentRooms()[0])})}
        <section id="lobbyConnectCard" class="v55-connect-form ${addressMode?'by-link':''} ${state.lobbySelectedRoom?'lobby-existing-room':''}">
          <div class="vn-entry-main">
          <div class="connect-form-heading">
            ${creating?'<div class="create-room-preview"></div>':`<span>${icon(addressMode?'link':'headphones')}</span>`}
            <div><h2>${creating?'Создать комнату':addressMode?'Войти по ссылке':'Войти в комнату'}</h2>${creating?'<p id="roomPreviewCaption"></p>':''}</div>
            <button id="closeLobbyConnect" type="button" aria-label="Вернуться к каталогу" aria-keyshortcuts="Escape" title="Вернуться к каталогу (Esc)"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>
          </div>
          <div id="joinProgress">${joinProgressMarkup()}</div>
          ${state.lobbySelectedRoom?`<div class="lobby-room-context"><b>${esc(state.lobbySelectedRoom.title)}</b><small># ${esc(state.roomId)}</small><span>${state.lobbySelectedRoom.participants} / ${state.lobbySelectedRoom.maxParticipants} участников · ${state.lobbySelectedRoom.protected?'Нужен пароль':'Без пароля'}</span></div>`:''}
          ${state.lobbyRoomIntent==='create'?`<label class="field"><span>Название комнаты</span><input id="newRoomTitle" maxlength="48" value="${esc(state.roomTitle)}" placeholder="Например, Вечерний разговор" autocomplete="off"></label>`:''}
          ${addressMode ? `<div class="room-link-entry">
            <label class="field"><span>Ссылка или адрес комнаты</span><input id="room" value="${esc(state.linkDraft || '')}" aria-describedby="linkDestination" placeholder="${esc(location.origin)}/room/…" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
            <span id="linkDestination" role="status" aria-live="polite"></span>
            <button type="button" id="linkRetry" hidden>Повторить проверку</button>
          </div>` : ''}
          <div class="connect-identity">
            <label class="field"><span>Твоё имя</span><input id="name" maxlength="28" value="${esc(state.name)}" placeholder="Например, Саша" autocomplete="nickname" required></label>
            <button id="lobbyProfile" type="button" title="Изменить аватар" aria-label="Изменить аватар">
              ${avatarMarkup({id:'lobby-profile',name:state.name || 'V',speaking:false,profile:localProfile()}, 'vox-profile-avatar')}
              <i>${icon('edit')}</i>
            </button>
          </div>
          ${!creating&&!addressMode ? roomAddress : ''}
          <details class="advanced" ${state.lobbySelectedRoom?.protected||state.roomPassword?'open':''}>
            <summary>${creating?'Адрес и доступ':'Пароль комнаты'} <em></em></summary>
            <div class="entry-access">
              ${creating?roomAddress:''}
              <label class="field">${creating?'<span>Пароль</span>':''}<input id="password" maxlength="128" type="password" autocomplete="${creating?'new-password':'off'}" value="${esc(state.roomPassword)}" placeholder="${creating?'Необязательно':'Пароль комнаты'}" aria-label="Пароль комнаты"></label>
              ${creating?`<label class="directory-visibility"><input id="newRoomListed" type="checkbox" ${state.roomListed?'checked':''}> Показывать в каталоге сервера</label>`:''}
            </div>
          </details>
          <div id="entryError" role="alert" hidden></div>
          ${!window.isSecureContext && !isLocalAddress() ? '<div class="error soft">Для микрофона через интернет нужен HTTPS. Сам сервер может уже работать — браузер просто блокирует микрофон на HTTP.</div>' : ''}
          ${state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : ''}
          <div class="andu-connect-actions"><button id="join" class="andu-join-button" ${state.phase === 'joining' ? 'disabled' : ''}>${state.phase === 'joining' ? '<span class="spinner"></span><span>Подключаю…</span>' : `<span>${state.lobbyRoomIntent==='create'?'Создать и войти':'Подключиться'}</span><b><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,8h10M9,4l4,4l-4,4></path></svg></b>`}</button></div>
          </div>
          <aside class="entry-checks" aria-label="Проверка устройств и связи">
            <div class="vn-entry-art" aria-hidden="true"><img alt="" src="/next/headset.webp" loading="lazy" width="220" height="220"></div>
            ${state.previewActive ? `<div class="mic-check active"><div class="mic-check-copy"><span class="mic-check-icon">${icon('mic')}</span><div><b>Микрофон готов</b><small id="lobbyMicCopy">Скажи что-нибудь</small></div></div><div class="lobby-meter"><i id="lobbyMicFill" style="width:${Math.round(state.inputLevel*100)}%"></i></div><button id="stopMicTest" class="mini-action">Остановить</button></div>` : `<button type="button" id="testMic">${icon('mic')} Проверить микрофон</button>`}
            <details class="v55-preflight" ${matchMedia('(min-width: 1160px)').matches?'open':''}><summary>${icon('globe')} Диагностика связи ${icon('chevron')}</summary>${lobbyPreflightMarkup()}
              <p class="v55-encryption">${icon('lock')} Медиапоток защищён WebRTC и не сохраняется на сервере.</p>
            </details>
          </aside>
        </section>
        <section class="lobby-discovery-panel" aria-label="Комнаты на сервере"></section>
      </section>
      ${studioMarkup(false)}
      <aside class="server-presence-panel" data-server-presence aria-label="Люди сервера"></aside>
    </section>
  </main>`;
  studio.mount(app.querySelector('.v55-workspace'),false);
  const name = document.getElementById('name');
  const room = document.getElementById('room');
  const password = document.getElementById('password');
  const card = document.getElementById('lobbyConnectCard');
  const access = password.closest('details');
  function updatePasswordHint(required) {
    if (creating) return;
    password.required = required;
    access.querySelector('summary em').textContent = password.value ? 'Введён' : required ? 'Требуется' : 'Если нужен';
    if (required) access.open = true;
  }
  updatePasswordHint(Boolean(state.lobbySelectedRoom?.protected && !state.inviteToken));
  name?.addEventListener('input', e => {
    state.name=e.target.value;
    const profile=document.getElementById('lobbyProfile');
    const monogram=profile?.querySelector('.avatar-initials');if(monogram)monogram.textContent=initials(state.name.trim()||'V');
  });
  if (addressMode && state.phase === 'lobby' && state.lobbyConnectOpen) {
    bindRoomAddress({
      field:room, status:document.getElementById('linkDestination'), button:document.getElementById('join'),
      retry:document.getElementById('linkRetry'), rooms:()=>collaborationFeatures.rooms(),
      onChange(value) {
        if (state.linkDraft !== value) {
          state.roomPassword = ''; password.value = ''; updatePasswordHint(false);
          document.querySelector('.v55-connect-form .error[role=alert]')?.remove();
        }
        state.linkDraft = value; state.roomId = ''; state.roomTitle = ''; state.linkInvite = '';
      },
      onReady({room:id, invite}) {
        state.roomId = id; state.roomTitle = id; state.linkInvite = invite;
        const locked = !invite && collaborationFeatures.rooms().some(item=>item.id===id && item.protected);
        updatePasswordHint(locked);
      }
    });
  }
  if (!addressMode) room.addEventListener('input', () => {
    if (!creating) {
      if (normalizeRoom(state.roomId)!==normalizeRoom(room.value)) {
        state.roomPassword = ''; password.value = ''; updatePasswordHint(false);
      }
      state.roomTitle = room.value;
    }
    state.roomId = room.value;
    state.lobbySelectedRoom = null;
    card.querySelector('.lobby-room-context')?.remove();
    app.querySelector('.directory-room.is-selected')?.classList.remove('is-selected');
  });
  document.getElementById('newRoomTitle')?.addEventListener('input',e=>{state.roomTitle=e.target.value;});
  password.addEventListener('input', () => {
    state.roomPassword = password.value;
    updatePasswordHint(password.required);
  });
  document.getElementById('newRoom')?.addEventListener('click', () => {
    room.value = randomRoom();
    room.dispatchEvent(new Event('input',{bubbles:true}));
    room.select();
  });
  document.getElementById('newRoomRail')?.addEventListener('click', () => { state.lobbyConnectOpen=true;state.lobbyRoomIntent='create';state.lobbySelectedRoom=null;state.error='';state.roomId = randomRoom(); state.roomTitle = ''; state.roomPassword = ''; renderLobby();document.getElementById('newRoomTitle')?.focus({preventScroll:true}); });
  // A password typed while creating another room must not silently travel into this join.
  document.getElementById('lobbyJoinByAddress')?.addEventListener('click',()=>{state.roomPassword='';state.error='';state.joinNotice='';state.linkDraft='';state.linkInvite='';state.inviteToken='';state.lobbyConnectOpen=true;state.lobbyRoomIntent='address';state.lobbySelectedRoom=null;renderLobby();document.getElementById('room')?.focus({preventScroll:true});});
  document.getElementById('closeLobbyConnect')?.addEventListener('click',()=>{
    const previousRoom = state.lobbySelectedRoom?.id;
    state.lobbyConnectOpen=false; state.error=''; state.joinNotice=''; state.linkDraft=''; state.linkInvite='';
    state.roomPassword=''; state.lobbySelectedRoom=null; state.lobbyRoomIntent='join';
    renderLobby();
    const previous = previousRoom && [...app.querySelectorAll('[data-directory-room]')].find(item=>item.dataset.directoryRoom===previousRoom);
    (previous || document.getElementById(creating?'newRoomRail':'lobbyJoinByAddress'))?.focus();
  });
  card.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.isComposing || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    document.getElementById(state.phase==='joining'?'cancelJoin':'closeLobbyConnect')?.click();
  });
  document.getElementById('lobbySidebarProfile')?.addEventListener('click',()=>openAppearance('avatar'));
  document.getElementById('lobbyPresenceToggle')?.addEventListener('click', togglePeoplePanel);
  document.getElementById('lobbyQuickSetup')?.addEventListener('click',()=>openSettings('audio'));
  attachCreatePreview(card,{normalizeRoom,maxParticipants:()=>state.maxRoomSize||6});
  document.getElementById('vnFind').onclick=openCommandPalette;
  document.getElementById('vnGoHome').onclick=()=>{
    if (state.lobbyConnectOpen) document.getElementById('closeLobbyConnect')?.click();
    else app.querySelector('.v55-connect-surface').scrollTop=0;
  };
  document.querySelectorAll('[data-recent-room]').forEach(button => button.addEventListener('click', e => {
    // 12.0: one click goes straight in (the form opens only when there is no name yet or the room asks for a password).
    enterRoomById(e.currentTarget.dataset.recentRoom || state.roomId);
  }));
  document.getElementById('installApp')?.addEventListener('click', installApp);
  document.getElementById('runLobbyPreflight')?.addEventListener('click', e => runLobbyPreflight(e.currentTarget));
  const toggle=document.getElementById('classicNavToggle');
  const setNav=open=>{
    document.documentElement.classList.toggle('vx-classic-nav-open',open);
    toggle.setAttribute('aria-expanded',String(open));
    if(open)studio.hide();
  };
  setNav(false);
  toggle.onclick=()=>{
    const open=toggle.getAttribute('aria-expanded')!=='true';
    if (open&&!document.documentElement.classList.contains('vx-presence-collapsed'))document.getElementById('lobbyPresenceToggle').click();
    setNav(open);
    if (open)document.getElementById('vnGoHome').focus({preventScroll:true});
  };
  document.getElementById('lobbyPresenceToggle').addEventListener('click',()=>setNav(false));
  app.querySelector('.v55-connect-surface').addEventListener('click',()=>setNav(false));
  app.querySelector('.v55-sidebar').addEventListener('click',e=>{
    if(e.target.closest('button:not([data-vn-fold])'))setNav(false);
  });
  app.querySelector('.v55-sidebar').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){e.preventDefault();setNav(false);toggle.focus();}
  });
  document.getElementById('lobbyConnectNav').onclick=()=>document.getElementById('vnGoHome').click();
  const openServerPanel = () => window.voxoraDesktop?.desktop ? openDesktopServerModal() : openLobbyInfo('server');
  document.getElementById('lobbyServerRail')?.addEventListener('click', openServerPanel);
  document.getElementById('lobbyMusic')?.addEventListener('click', () => collaborationFeatures.openMusic());
  document.getElementById('lobbyOwner')?.addEventListener('click', openOwnerPanel);
  document.getElementById('lobbyHow')?.addEventListener('click', () => openLobbyInfo('how'));
  mountThemeSwitch();
  placeUtilities();
  document.getElementById('lobbySounds')?.addEventListener('click', () => openLobbyInfo('sounds'));
  document.getElementById('lobbyP2P')?.addEventListener('click', () => openLobbyInfo('p2p'));
  document.getElementById('lobbySettings')?.addEventListener('click', openSettings);
  document.getElementById('lobbyServer')?.addEventListener('click', openServerPanel);
  document.querySelectorAll('[data-lobby-info]').forEach(button => button.addEventListener('click', e => openLobbyInfo(e.currentTarget.dataset.lobbyInfo)));
  document.querySelectorAll('[data-lobby-sound]').forEach(button => button.addEventListener('click', e => previewLobbySound(e.currentTarget.dataset.lobbySound, e.currentTarget)));
  document.getElementById('lobbyProfile')?.addEventListener('click', () => openAppearance('avatar'));
  document.getElementById('stopMicTest')?.addEventListener('click', () => { stopLobbyMeter(false); renderLobby(); });
  const submit = document.getElementById('join');
  const entryError = document.getElementById('entryError');
  function showEntryError(input, message) {
    const section = input.closest('details');
    if (section) section.open = true;
    entryError.hidden = false;
    entryError.textContent = message;
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-errormessage',entryError.id);
    input.focus();
  }
  function clearEntryError() {
    const invalid = card.querySelector('[aria-errormessage="entryError"]');
    invalid?.removeAttribute('aria-invalid');
    invalid?.removeAttribute('aria-errormessage');
    entryError.hidden = true;
    entryError.textContent = '';
  }
  submit.addEventListener('click', () => {
    clearEntryError();
    if (!name.value.trim()) return showEntryError(name,'Укажи имя, которое увидят участники.');
    if (!addressMode && !normalizeRoom(room.value)) return showEntryError(room,'Укажи адрес комнаты или сгенерируй новый.');
    if (!addressMode && /[/?#]/.test(room.value)) return showEntryError(room,'Здесь нужен короткий адрес. Для приглашения выбери «Войти по ссылке».');
    if (password.required && !password.value) return showEntryError(password,'Для входа в эту комнату нужен пароль.');
    joinRoom();
  });
  [name, room, password, document.getElementById('newRoomTitle')].forEach(el => {
    el?.addEventListener('input',()=>{if (el.hasAttribute('aria-errormessage')) clearEntryError();});
    el?.addEventListener('keydown',e=>{
      if (e.key!=='Enter' || e.isComposing || submit.disabled) return;
      e.preventDefault();
      if (el.id==='newRoomTitle' && !name.value.trim()) name.focus();
      else submit.click();
    });
  });
  bindVersionRefresh();
  syncDesktopRoomState();
  refreshChatBadge();
  collaborationFeatures.mountLobby();
  mountDesktopOffer();
  serverPresence.mount();
  app.querySelector('.v55-connect-form')?.setAttribute('aria-busy',String(state.phase==='joining'));
  if(state.phase==='joining')app.querySelectorAll('button:not(#cancelJoin),input,select').forEach(control=>{control.disabled=true;});
  document.getElementById('cancelJoin')?.addEventListener('click',()=>currentJoinAttempt?.cancel());
  if(entering)animateArrival(app.querySelectorAll('.lobby-intro,.v55-connect-form,.lobby-discovery-panel'));
}

async function previewLobbySound(effectId, button = null) {
  const previousEnabled = state.soundboardEnabled;
  const previousDeafened = state.deafened;
  state.soundboardEnabled = true;
  state.deafened = false;
  const played = playSoundboardEffect(effectId);
  state.soundboardEnabled = previousEnabled;
  state.deafened = previousDeafened;
  if (await played && button) {
    button.classList.remove('playing');
    requestAnimationFrame(() => button.classList.add('playing'));
    setTimeout(() => button.classList.remove('playing'), 700);
  }
}

// 14.0: the owner's line in the lobby; drawn in place when it arrives or changes (no full redraw of the lobby)
function paintServerNotice() {
  const host = document.querySelector('.v55-connect-copy'); if (!host) return;
  let el = host.querySelector(':scope > .server-notice');
  if (!state.serverNotice) { el?.remove(); return; }
  if (!el) { el = document.createElement('p'); el.className = 'server-notice'; el.setAttribute('role', 'note'); el.innerHTML = '<b>Объявление</b><span></span>'; host.prepend(el);
    // the browser keeps what was on screen in place when something is added above it — the new line would end up out of sight
    requestAnimationFrame(() => { for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollTop > 0 && p.scrollTop <= el.offsetHeight + 40) p.scrollTop = 0; }); }
  el.querySelector('span').textContent = state.serverNotice;
}
function openLobbyInfo(kind = 'how') {
  document.querySelector('.andu-info-bg')?.remove();
  const pages = {
    how: {eyebrow:'КАК ЭТО РАБОТАЕТ',title:'Три шага до разговора',copy:'Аккаунт не нужен — хватит ссылки и микрофона.',items:[['1','Создай комнату','Её название сразу становится ссылкой-приглашением.'],['2','Отправь ссылку друзьям','Они откроют её в браузере или в приложении VEYNELO — регистрация не нужна.'],['3','Разговаривайте','Голос идёт напрямую между участниками, сервер только помогает найти друг друга.']],more:[['data','Что хранится и где'],['p2p','Как идёт голос']]},
    data: {eyebrow:'ТВОИ ДАННЫЕ',title:'Что хранится и где',copy:'Коротко: переписка — на сервере, настройки — на твоём компьютере, сервер не хранит голос.',items:[['Сервер','Что лежит на сервере','Комнаты и их настройки, сообщения каналов, личные сообщения и беседы, файлы из чата, аккаунты (имя, профиль и хеш пароля с солью). Сообщения хранятся ограниченное время, срок задаёт хозяин сервера.'],['ПК','Что лежит у тебя','Настройки, оформление, громкость людей и недописанные сообщения — они остаются на компьютере. Ещё здесь лежит ключ этого устройства: по нему сервер узнаёт тебя, поэтому вход не нужно повторять.'],['—','Что не хранится','Голос и показ экрана идут через WebRTC — напрямую или через TURN. VEYNELO не записывает медиапоток. Участники могут пользоваться средствами записи на своих устройствах.'],['!','Кто это видит','Хозяин сервера имеет доступ к тому, что лежит на сервере. Другим людям видно только то, что ты сам написал или показал.']],more:[['how','Назад: три шага до разговора']]},
    sounds: {eyebrow:'САУНДБОРД',title:'Настоящие записи, не имитация',copy:'Мяу, кря и гав лежат внутри сборки. В комнате эффект синхронно запускается у всех участников.',sounds:true},
    p2p: {eyebrow:'ЗВУК НАПРЯМУЮ',title:'Голос идёт напрямую между вами',copy:'Сервер нужен, чтобы вы нашли друг друга. Дальше звук идёт от человека к человеку, в зашифрованном виде.',items:[['1','Поиск пути','Сервер помогает компьютерам найти дорогу друг к другу через интернет.'],['2','Голос','Шифруется и идёт напрямую — сервер его не слышит и не хранит.'],['3','Запасной путь','Если сеть не пускает напрямую (мобильный интернет, рабочая сеть), звук идёт через сервер — тоже зашифрованным. Включает его хозяин сервера.']],more:[['data','Что хранится и где']]},
    server: {eyebrow:'СЕРВЕР',title:state.healthOk?'Сервер VEYNELO готов':'Проверяем сервер',copy:`Приложение ${CLIENT_VERSION} · сервер ${state.serverVersion || 'ещё не ответил'}.`,items:[['1','Данные','Переписка и аккаунты лежат на сервере его хозяина.'],['2','Комнаты',`До ${state.maxRoomSize} человек в одной комнате.`],['3','Для хозяина','Состояние сервера и советы — на странице /status этого сервера.']],more:[['data','Что хранится и где']]}
  };
  const page = pages[kind] || pages.how;
  const wrap=document.createElement('div'); wrap.className='modal-bg andu-info-bg';
  wrap.innerHTML=`<section class="modal andu-info-modal"><header><div><span>${page.eyebrow}</span><h3>${page.title}</h3><p>${page.copy}</p></div><button id="closeAnduInfo" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>${page.sounds?`<div class="andu-info-sounds">${SOUNDBOARD_EFFECTS.filter(x=>REAL_SOUNDBOARD_FILES[x.id]).map(x=>`<button data-info-sound="${x.id}"><span>${x.emoji}</span><b>${x.name}</b><small>${x.hint}</small></button>`).join('')}</div>`:`<div class="andu-info-list">${page.items.map(([mark,title,desc])=>`<div class="andu-info-step"><span>${mark}</span><p><b>${title}</b>${desc?`<small>${desc}</small>`:''}</p></div>`).join('')}</div>`}<footer>${(page.more||[]).map(([k,label])=>`<button type="button" class="secondary-button" data-info-open="${k}">${label}</button>`).join('')}<button id="doneAnduInfo" class="secondary-button">Понятно</button></footer></section>`;
  document.body.appendChild(wrap); const close=()=>wrap.remove();
  if (kind==='how') {
    const start=document.createElement('button');
    start.id='firstSetupGuide'; start.type='button'; start.className='secondary-button'; start.textContent='Первый запуск';
    start.onclick=()=>{ close(); openFirstRun(); };
    wrap.querySelector('footer').prepend(start);
  }
  wrap.querySelector('#closeAnduInfo')?.addEventListener('click',close); wrap.querySelector('#doneAnduInfo')?.addEventListener('click',close); wrap.addEventListener('mousedown',e=>{if(e.target===wrap)close()});
  wrap.querySelectorAll('[data-info-sound]').forEach(button=>button.addEventListener('click',e=>previewLobbySound(e.currentTarget.dataset.infoSound,e.currentTarget)));
  wrap.querySelectorAll('[data-info-open]').forEach(button=>button.addEventListener('click',e=>openLobbyInfo(e.currentTarget.dataset.infoOpen)));
}

async function openDesktopServerModal() {
  const previousFocus = document.activeElement;
  const bridge = window.voxoraDesktop;
  if (!bridge?.desktop) return openLobbyInfo('server');
  document.querySelector('.desktop-server-bg')?.remove();
  let connection = {mode:isLocalAddress()?'local':'remote',url:location.origin};
  let desktopSettings = {closeToTray:true,notifications:true,startAtLogin:false,startMinimized:false};
  try {
    const [nextConnection,nextSettings] = await Promise.all([bridge.getConnection(),bridge.getSettings?.()]);
    if (nextConnection) connection = nextConnection;
    if (nextSettings) desktopSettings = {...desktopSettings,...nextSettings};
  } catch {}
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg desktop-server-bg';
  wrap.innerHTML = `<section class="modal desktop-server-modal" role="dialog" aria-modal="true" aria-labelledby="desktopServerTitle">
    <header><div><span>ПОДКЛЮЧЕНИЕ</span><h3 id="desktopServerTitle">Твой сервер</h3><p>Одно место для ваших комнат и разговоров.</p></div><button id="closeDesktopServer" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="desktop-server-current ${connection.mode==='local'?'local':'remote'}"><i></i><div><small>Сейчас подключено</small><b>${connection.mode==='local'?'Локальное ядро':esc(connection.url || location.origin)}</b><span>${connection.mode==='local'?'Работает только на этом компьютере':'Голос, чат и комнаты используют выбранный сервер'}</span></div></div>
    ${bridge.getServers ? '<div class="desktop-server-list" id="desktopServerList" aria-live="polite"></div>' : ''}
    <div class="desktop-app-preferences">
      <label><div><b>Сворачивать в системный трей</b><span>Кнопка закрытия скрывает окно, голосовая комната продолжает работать.</span></div><input id="desktopCloseToTray" type="checkbox" ${desktopSettings.closeToTray?'checked':''}><i></i></label>
      <label><div><b>Системные уведомления</b><span>Вход участников и сообщения чата, когда окно неактивно.</span></div><input id="desktopNotifications" type="checkbox" ${desktopSettings.notifications?'checked':''}><i></i></label>
      <label><div><b>Запускать вместе с Windows</b><span>VEYNELO будет готова в системном трее сразу после входа в систему.</span></div><input id="desktopStartAtLogin" type="checkbox" ${desktopSettings.startAtLogin?'checked':''}><i></i></label>
      <label><div><b>Запускать свёрнутым в трей</b><span>При запуске окно не открывается — VEYNELO ждёт в трее. Удобно вместе с автозапуском.</span></div><input id="desktopStartMinimized" type="checkbox" ${desktopSettings.startMinimized?'checked':''}><i></i></label>
      <label><div><b>Входить в последнюю комнату при запуске</b><span>Через три секунды после запуска VEYNELO сама зайдёт туда, где ты был в прошлый раз. Вход можно отменить.</span></div><input id="autojoinToggle" type="checkbox" ${localStorage.getItem('voxora-autojoin')==='1'?'checked':''}><i></i></label>
      
      ${window.voxoraDesktop?.setOverlay ? `<label><div><b>Оверлей поверх игр</b><span>Кто в звонке и кто говорит — плашкой в углу экрана, пока ты в игре. Угол и «только говорящие» — в настройках комнаты.</span></div><input id="desktopOverlay" type="checkbox" ${localStorage.getItem('voxora-overlay')==='1'?'checked':''}><i></i></label>` : ''}
      <small id="desktopSettingsStatus" role="status">Настройки сохраняются на этом компьютере</small>
    </div>
    <form id="desktopServerForm">
      <label><span>Приглашение, ссылка или адрес сервера</span><input id="desktopServerUrl" type="text" inputmode="url" autocomplete="url" spellcheck="false" placeholder="Вставь приглашение или адрес" aria-label="Адрес VEYNELO-сервера" aria-describedby="desktopServerHint"></label>
      <p id="desktopServerHint" class="desktop-server-hint">Вставь ссылку-приглашение, домен или адрес сервера. HTTPS добавится автоматически. Друзьям нужно подключиться к тому же адресу. При смене сервера текущий разговор завершится.</p>
      <div id="desktopServerError" class="desktop-server-error" role="alert" hidden></div>
      <div class="desktop-server-actions"><button type="button" id="desktopUseLocal" class="secondary-button" ${bridge.useLocalServer ? '' : 'hidden'}>Локальное ядро</button><button type="submit" id="desktopConnectRemote" class="primary">Проверить и подключить</button></div>
    </form>
  </section>`;
  const serverPanel = wrap.querySelector('.desktop-server-modal');
  const preferences = wrap.querySelector('.desktop-app-preferences');
  // 13.0: nobody has to type an address — the manual way stays behind «Другой сервер…», and the field takes an
  // invitation (a link, an address with a room, voxora://) as well as an address.
  const otherServer = document.createElement('details'); otherServer.className = 'desktop-server-other'; otherServer.innerHTML = '<summary>Другой сервер…</summary>';
  { const form = wrap.querySelector('#desktopServerForm'); otherServer.append(form); form.hidden = true;   // folded = not there at all (not merely painted over)
    otherServer.addEventListener('toggle', () => { form.hidden = !otherServer.open; if (otherServer.open) form.querySelector('input')?.focus({preventScroll: true}); }); }
  serverPanel.insertBefore(otherServer, preferences);
  { const err = wrap.querySelector('#desktopServerError'); if (err) new MutationObserver(() => { if (!err.hidden) { otherServer.open = true; wrap.querySelector('#desktopServerForm').hidden = false; } }).observe(err, {attributes: true, attributeFilter: ['hidden']}); }
  const preferencesTitle = document.createElement('h4');
  preferencesTitle.className = 'desktop-preferences-title';
  preferencesTitle.textContent = 'Приложение на этом компьютере';
  serverPanel.insertBefore(preferencesTitle, preferences);
  document.body.appendChild(wrap);
  const input = wrap.querySelector('#desktopServerUrl');
  input.value = serverAddress(connection.mode === 'remote' ? connection.url || '' : connection.preferredUrl || '');
  const errorBox = wrap.querySelector('#desktopServerError');
  const remoteButton = wrap.querySelector('#desktopConnectRemote');
  const localButton = wrap.querySelector('#desktopUseLocal');
  // My servers: one click switches, a dot shows new channel messages on a server I am not on right now.
  const serverList = wrap.querySelector('#desktopServerList');
  async function paintServers() {
    if (!serverList) return; const data = await bridge.getServers().catch(() => null); if (!data) return;
    const rows = [{url: data.local.url, name: 'Локальное ядро (этот компьютер)', active: data.local.active, local: true}, ...data.servers];
    serverList.innerHTML = '<b class="desktop-server-list-title">Мои серверы</b>' + rows.map(row => `<div class="desktop-server-row ${row.active ? 'is-active' : ''}" data-server-url="${esc(row.url)}" ${row.local ? 'data-server-local="1"' : ''}><span class="desktop-server-row-icon">${icon(row.local ? 'monitor' : 'server')}${row.unread ? '<i title="Есть новые сообщения в каналах"></i>' : ''}</span><span class="desktop-server-row-text"><b>${esc(row.name)}</b><small>${row.local ? 'работает только на этом компьютере' : esc(serverAddress(row.url).replace(/^https?:\/\//, ''))}</small></span>${row.active ? '<em>сейчас здесь</em>' : `<button type="button" class="secondary-button" data-server-go>Перейти</button>`}${row.local ? '' : `<button type="button" class="desktop-server-tool" data-server-rename aria-label="Переименовать" title="Переименовать">${icon('edit')}</button><button type="button" class="desktop-server-tool" data-server-remove aria-label="Убрать из списка" title="Убрать из списка">${icon('trash')}</button>`}</div>`).join('') + (data.servers.length ? '' : '<small class="desktop-server-list-note">Подключись к серверу по адресу ниже — он появится в этом списке, и между серверами можно будет переключаться одним нажатием. У каждого сервера свой профиль, тема и переписка.</small>');
  }
  serverList?.addEventListener('click', async event => {
    const row = event.target.closest('[data-server-url]'); if (!row) return; const url = row.dataset.serverUrl;
    if (event.target.closest('[data-server-go]')) { const result = await (row.dataset.serverLocal ? bridge.useLocalServer() : bridge.connectToServer(serverAddress(url))); if (result && !result.ok) showToast(result.error || 'Сервер не отвечает', 'warn'); return; }
    if (event.target.closest('[data-server-remove]')) { await bridge.removeServer(url); return paintServers(); }
    if (event.target.closest('[data-server-rename]')) {
      const text = row.querySelector('.desktop-server-row-text'), old = text.querySelector('b').textContent;
      text.innerHTML = '<form class="desktop-server-rename"><input maxlength="40" aria-label="Название сервера"><button type="submit" class="secondary-button">Сохранить</button></form>';
      const input = text.querySelector('input'); input.value = old; input.focus(); input.select();
      text.querySelector('form').onsubmit = async e => { e.preventDefault(); await bridge.renameServer(url, input.value); paintServers(); };
      input.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); paintServers(); } };
    }
  });
  paintServers();
  const closeToTray = wrap.querySelector('#desktopCloseToTray');
  const notifications = wrap.querySelector('#desktopNotifications');
  const startAtLogin = wrap.querySelector('#desktopStartAtLogin');
  const settingsStatus = wrap.querySelector('#desktopSettingsStatus');
  wrap.querySelector('#desktopOverlay')?.addEventListener('change', e => { localStorage.setItem('voxora-overlay', e.currentTarget.checked ? '1' : '0'); syncGameOverlay(true); if (settingsStatus) settingsStatus.textContent = e.currentTarget.checked ? 'Оверлей появится в звонке, когда переключишься в игру' : 'Оверлей выключен'; });
  const close = () => { wrap.remove(); restoreFocus(previousFocus); };
  wrap.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    if (event.key !== 'Tab') return;
    const focusable = [...wrap.querySelectorAll('button:not(:disabled),input:not(:disabled)')].filter(node => node.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  const setError = message => { errorBox.textContent = message || ''; errorBox.hidden = !message; };
  if (connection.error) setError(`Сохранённый сервер недоступен. Сейчас открыт локальный режим. ${connection.error}`);
  wrap.querySelector('#closeDesktopServer')?.addEventListener('click', close);
  wrap.addEventListener('mousedown', event => { if (event.target === wrap) close(); });
  const saveDesktopSettings = async () => {
    settingsStatus.textContent = 'Сохраняю…';
    try {
      const result = await bridge.setSettings?.({closeToTray:closeToTray.checked,notifications:notifications.checked,startAtLogin:startAtLogin.checked,startMinimized:Boolean(wrap.querySelector('#desktopStartMinimized')?.checked)});
      if (!result) throw new Error('Настройки недоступны');
      settingsStatus.textContent = 'Сохранено';
    } catch { settingsStatus.textContent = 'Не удалось сохранить настройки'; }
  };
  closeToTray?.addEventListener('change', saveDesktopSettings);
  notifications?.addEventListener('change', saveDesktopSettings);
  startAtLogin?.addEventListener('change', saveDesktopSettings);
  wrap.querySelector('#desktopStartMinimized')?.addEventListener('change', saveDesktopSettings);
  wrap.querySelector('#desktopServerForm')?.addEventListener('submit', async event => {
    event.preventDefault(); setError('');
    const value = String(input.value || '').trim();
    if (!value) { setError('Введи адрес, например https://voice.example.com'); input.focus(); return; }
    remoteButton.disabled = true; localButton.disabled = true; remoteButton.textContent = 'Проверяю сервер…';
    try {
      const result = await bridge.connectToServer(serverAddress(value));
      if (!result?.ok) throw new Error(result?.error || 'Не удалось подключиться');
      remoteButton.textContent = 'Подключаю…';
    } catch (error) {
      setError(error?.message || 'Не удалось подключиться');
      remoteButton.disabled = false; localButton.disabled = false; remoteButton.textContent = 'Проверить и подключить';
    }
  });
  localButton?.addEventListener('click', async () => {
    setError(''); remoteButton.disabled = true; localButton.disabled = true; localButton.textContent = 'Переключаю…';
    try { const result = await bridge.useLocalServer(); if (!result?.ok) throw new Error(result?.error || 'Не удалось включить локальный режим'); }
    catch (error) { setError(error?.message || 'Не удалось включить локальный режим'); remoteButton.disabled = false; localButton.disabled = false; localButton.textContent = 'Локальное ядро'; }
  });
  setTimeout(() => input?.focus(), 80);
}

function openRoomCenter() {
  document.querySelector('.room-center-bg')?.remove();
  const summary = connectionSummary();
  const target = Math.max(0, state.participants.size - 1);
  const mode = connectionModeLabel(summary, target);
  const runtimeStatus = state.runtimeErrors.length ? `${state.runtimeErrors.length} перехвачено` : 'Ошибок нет';
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg room-center-bg';
  wrap.innerHTML = `<section class="modal room-center-modal" style="${roomTileStyle({id:state.roomId,title:state.roomTitle})}"><header><div><span>ЦЕНТР КОМНАТЫ</span><h3 class="room-center-title">${roomTile({id:state.roomId,title:state.roomTitle,emblem:state.roomEmblem},{size:'l'})}<span>${esc(state.roomTitle || state.roomId)}</span></h3><p>Связь, маршруты и состояние клиента в одном месте.</p></div><button id="closeRoomCenter" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="room-center-hero ${mode.tone}"><span><i></i>${mode.title}</span><b>${summary.connected}<em> / ${target}</em></b><small>${target ? mode.copy : 'Комната готова принять участников'}</small></div>
    <div class="room-center-grid">
      <div data-tone="${state.signalingOnline?'good':'warn'}"><i class="room-center-icon">${icon('link')}</i><span>Сервер</span><b>${state.signalingOnline?'На связи':'Переподключение'}</b><small>${state.healthLatencyMs?`${state.healthLatencyMs} мс до сервера`:'задержка ещё не измерена'}</small></div>
      <div data-tone="good"><i class="room-center-icon">${icon('share')}</i><span>Маршруты голоса</span><b>${summary.direct} напрямую · ${summary.turn} резерв</b><small>${state.turnConfigured?'резервный сервер (TURN) настроен':'без резервного сервера (TURN)'}</small></div>
      <div data-tone="${state.muted||state.localTrack?.readyState!=='live'?'warn':'good'}"><i class="room-center-icon">${icon('mic')}</i><span>Микрофон</span><b>${state.localTrack?.readyState!=='live'?'Не подключён':state.muted||state.deafened||!state.localTrack.enabled?'Выключен':state.speaking?'Передаёт голос':'Готов'}</b><small>${state.localTrack?.readyState==='live'?'устройство подключено':state.localTrack?'микрофон остановлен':'микрофон не подключён'}</small></div>
      <div data-tone="${state.runtimeErrors.length?'warn':'good'}"><i class="room-center-icon">${icon('shield')}</i><span>Надёжность</span><b>${runtimeStatus}</b><small>клиент ${CLIENT_VERSION} · сервер ${esc(state.serverVersion || '—')}</small></div>
    </div>
    <div class="room-center-actions"><button id="centerInvite" class="primary">${icon('link')}Пригласить</button><button id="centerNetworkTest" class="secondary-button">${icon('spark')}Проверить сеть</button><button id="centerDiagnostics" class="secondary-button">${icon('copy')}Диагностика</button><button id="centerSettings" class="secondary-button">${icon('settings')}Настройки</button></div>
    <div id="centerNetworkResult" class="network-test-result ${state.networkTestResult?.tone || ''}">${networkTestResultMarkup()}</div>
  </section>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('#closeRoomCenter')?.addEventListener('click', close);
  wrap.addEventListener('mousedown', event => { if (event.target === wrap) close(); });
  wrap.querySelector('#centerInvite')?.addEventListener('click', async () => { await shareInvite(); });
  wrap.querySelector('#centerNetworkTest')?.addEventListener('click', event => runNetworkTest(event.currentTarget, wrap.querySelector('#centerNetworkResult')));
  wrap.querySelector('#centerDiagnostics')?.addEventListener('click', event => openCallReport(event.currentTarget));
  wrap.querySelector('#centerSettings')?.addEventListener('click', () => { close(); openSettings(); });
}

function connectionSummary() {
  let direct = 0, turn = 0, connected = 0, checking = 0;
  for (const {pc, route} of state.peers.values()) {
    if (pc.connectionState === 'connected') {
      connected++;
      if (route === 'turn') turn++; else if (route === 'direct') direct++; else checking++;
    }
  }
  return {direct, turn, connected, checking};
}

function stopRoomTicker() {
  if (state.roomTicker) clearInterval(state.roomTicker);
  state.roomTicker = null;
}
function startRoomTicker() {
  stopRoomTicker();
  state.roomTicker = setInterval(() => { if (state.phase !== 'room') return; const el = document.getElementById('roomUptime'); if (el) el.textContent = `${roomUptimeText()} в комнате`; }, 10_000);
}
function roomUptimeText() {
  if (!state.roomJoinedAt) return 'только что';
  const seconds = Math.max(0, Math.floor((Date.now() - state.roomJoinedAt) / 1000));
  if (seconds < 60) return 'меньше минуты';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
function signalStatus() {
  if (!navigator.onLine) return 'Нет сети';
  if (state.signalingPaused) return 'Сервер недоступен';
  if (state.signalingRestarting) return 'Ждём запуска сервера';
  return state.signalingHadError ? 'Восстанавливаем связь' : 'Подключаемся';
}
function connectionModeLabel(summary, targetConnections) {
  if (!state.signalingOnline) return {title:signalStatus(), copy:summary.connected ? 'голос подключён' : 'нет связи с сервером', tone:'wait'};
  if (targetConnections === 0) return {title:'Ожидание', copy:'пригласи друзей', tone:'idle'};
  if (summary.connected < targetConnections) return {title:'Подключаем', copy:`${summary.connected} из ${targetConnections}`, tone:'wait'};
  if (summary.turn > 0) return {title:'Связь готова', copy:`${summary.turn} через резерв`, tone:'backup'};
  if (summary.direct === targetConnections) return {title:'Напрямую', copy:'голос P2P', tone:'direct'};
  return {title:'Связь готова', copy:'маршрут проверяется', tone:'idle'};
}

function activeSpeakerRibbonMarkup() {
  const current = state.activeSpeakerId ? participant(state.activeSpeakerId) : currentSpeakerCandidate()?.id ? participant(currentSpeakerCandidate().id) : null;
  const live = current && current.speaking && !current.muted;
  const accent = safeChoice(current?.profile?.accent, PROFILE_ACCENTS, 'violet');
  return `<div id="activeSpeakerRibbon" class="active-speaker-ribbon ${live ? 'live' : 'idle'}" data-accent="${accent}" aria-live="polite" aria-atomic="true">
    <span class="speaker-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <div><small>${live ? 'СЕЙЧАС ГОВОРИТ' : 'СЕЙЧАС ТИХО'}</small><b>${live ? esc(current.name) : 'Ожидание голоса'}</b></div>
  </div>`;
}
function refreshActiveSpeakerRibbon() {
  const host = document.getElementById('activeSpeakerRibbon');
  if (!host) return;
  const markup=activeSpeakerRibbonMarkup();if(host.dataset.markup===markup)return;
  const box = document.createElement('div'); box.innerHTML = markup;box.firstElementChild.dataset.markup=markup;
  host.replaceWith(box.firstElementChild);
}

function audioUnlockBanner() {
  if (!state.audioUnlockNeeded || state.deafened) return '';
  return `<div class="audio-unlock-banner"><div><span>${icon('headphones')}</span><div><b>Нужно включить звук</b><small>Браузер остановил автозапуск голосов участников.</small></div></div><button id="unlockAudio">Включить звук</button></div>`;
}
function refreshAudioUnlockUi() {
  const host = document.getElementById('audioUnlockSlot');
  if (!host) return;
  host.innerHTML = audioUnlockBanner();
  host.querySelector('#unlockAudio')?.addEventListener('click', unlockRemoteAudio);
}
async function unlockRemoteAudio() {
  ensureUiAudio()?.resume?.().catch(() => {});
  let blocked = false;
  for (const audio of state.audios.values()) {
    try {const id=[...state.audios].find(([,value])=>value===audio)?.[0];{const out=voiceOut(id);await updateVoiceVolume(audio,out.percent);}await audio.play(); } catch { blocked = true; }
  }
  state.audioUnlockNeeded = blocked;
  refreshAudioUnlockUi();
  if (!blocked) showToast('Звук включён', 'good');
}

function anduVoiceListMarkup(list = sortedParticipantList()) {
  return voiceRows(list,state.selfId,speakingNow);
}

function anduMemberListMarkup(list = sortedParticipantList()) {
  return list.map(p=>`<div class="andu-member ${speakingNow(p)?'speaking':''}">${avatarMarkup(p,'member-avatar')}<span><b>${esc(p.name)}${p.id===state.selfId?' · ты':''}</b><small>${p.muted?'Микрофон выключен':speakingNow(p)?'Говорит сейчас':'В голосовом канале'}</small></span></div>`).join('');
}

function refreshAnduSidePanels() {
  if (state.phase !== 'room') return;
  studio.refreshPeople();
  const list = sortedParticipantList();
  const voices=document.getElementById('anduVoiceList');
  if(voices){
    const key=list.map(p=>[p.id,p.name,p.muted,p.deafened,speakingNow(p),p.profile?.avatarData]).flat();
    if(voices._stamp?.length!==key.length||key.some((v,i)=>v!==voices._stamp[i])){
      voices._stamp=key;
      const focus=document.activeElement?.dataset?.voicePerson;
      voices.innerHTML=anduVoiceListMarkup(list);
      if(focus)voices.querySelector(`[data-voice-person="${CSS.escape(focus)}"]`)?.focus({preventScroll:true});
    }
  }
  const members = document.getElementById('anduMemberList'); if (members) members.innerHTML = anduMemberListMarkup(list);
  const count = document.getElementById('anduMembersCount'); if (count) count.textContent = `В СЕТИ — ${list.length}`;
  const voiceCount = document.querySelector('#mainVoiceChannel small'); if (voiceCount) voiceCount.textContent = String(list.length);
  const selfStatus = document.getElementById('anduSelfSidebarStatus'); if (selfStatus) selfStatus.textContent = state.muted ? 'Без микрофона' : state.speaking ? 'Говорит' : state.signalingOnline ? 'В сети' : 'Переподключение';
}

// 14.0 К2: on a phone the side panels follow the finger — see touch-gestures.js
installTouchGestures({inRoom: () => state.phase === 'room', openPanel: () => { const shell = document.querySelector('.andu-shell'); return shell?.classList.contains('mobile-channels-open') ? 'channels' : shell?.classList.contains('mobile-members-open') ? 'members' : ''; }, setPanel: panel => setAnduMobilePanel(panel)});
let chatReadingPosition = null;
function setAnduMobilePanel(panel = '') {
  const shell = document.querySelector('.andu-shell'); if (!shell) return;
  const channels = panel === 'channels', members = panel === 'members', chat = panel === 'chat';
  const channelsToggle = document.getElementById('mobileChannelsToggle');
  const channelsPanel = document.getElementById('workspaceChannels');
  const membersToggle = document.getElementById('mobileMembersToggle');
  const focusMembers = members && document.activeElement === membersToggle;
  const restoreMembers = !panel && shell.classList.contains('mobile-members-open') && document.getElementById('serverMembers')?.contains(document.activeElement);
  const focusChannels = channels && document.activeElement === channelsToggle;
  const restoreChannelsFocus = !panel && shell.classList.contains('mobile-channels-open')
    && channelsPanel?.contains(document.activeElement);
  const wasOpen = state.chatOpen;
  const chatPanel = document.getElementById('workspaceChat');
  const list = document.getElementById('voxChatList');
  const restoreFocus = wasOpen && !chat && panel === '' && chatPanel?.contains(document.activeElement);
  if (wasOpen && !chat) chatReadingPosition = chatScrollAnchor(list) || chatReadingPosition;
  state.chatOpen = chat;
  if (chat && !wasOpen) {
    state.chatUnreadFrom = state.chatUnread > 0
      ? state.chatMessages.find(message => message.id === state.chatFirstUnreadId)?.id || state.chatMessages[0]?.id || ''
      : '';
    state.chatFirstUnreadId = '';
    state.chatUnread = 0;
    state.chatNewBelow = 0;
  }
  shell.classList.toggle('mobile-channels-open', channels);
  shell.classList.toggle('mobile-members-open', members);
  shell.classList.toggle('chat-panel-open', chat);
  studio.syncView();
  document.getElementById('mainVoiceChannel')?.classList.toggle('active', !chat);
  document.getElementById('chatRail')?.classList.toggle('active', chat);
  document.getElementById('chatToggle')?.classList.toggle('active', chat);
  channelsToggle?.setAttribute('aria-expanded', String(channels));
  document.getElementById('mobileMembersToggle')?.setAttribute('aria-expanded', String(members));
  document.getElementById('roomPresenceToggle')?.setAttribute('aria-pressed', String(!chat && !document.documentElement.classList.contains('vx-presence-collapsed')));
  document.getElementById('chatToggle')?.setAttribute('aria-expanded', String(chat));
  refreshChatBadge();
  if (chat && !wasOpen) {
    requestAnimationFrame(() => {
      if (!state.chatOpen || !list?.isConnected) return;
      refreshChatMessages();
      if (!chatSearch.opened) {
        const firstUnread = list.querySelector('.chat-unread-divider');
        if (firstUnread) {
          list.scrollTop += firstUnread.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
        } else restoreChatScroll(list, chatReadingPosition);
      }
      const target = chatSearch.opened ? 'chatSearchInput' : matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 'roomChatHeading' : 'chatComposer';
      document.getElementById(target)?.focus({preventScroll: true});
    });
  }
  if (restoreFocus) document.getElementById('chatToggle')?.focus({preventScroll: true});
  if (focusMembers) document.getElementById('closeMobileMembers')?.focus({preventScroll:true});
  if (restoreMembers) membersToggle?.focus({preventScroll:true});
  if (focusChannels) document.getElementById('closeMobileChannels')?.focus({preventScroll: true});
  if (restoreChannelsFocus) channelsToggle?.focus({preventScroll: true});
}

function restoreRoomHistory(chat, recovering = false) {
  if (!Array.isArray(chat)) return;
  const last = state.chatMessages.at(-1);
  const before = new Set(state.chatMessages.map(message => message.id));
  const page = ordered(chat.map(normalizeChatMessage),150);
  state.chatMessages = page;
  if (!recovering) return;
  const fresh = page.filter(m => m.peerId !== state.selfId && !before.has(m.id) && (!last || m.at >= last.at));
  if (fresh.length) {
    if (!state.chatOpen || document.hidden) {
      if (!state.chatUnread) state.chatFirstUnreadId = fresh[0].id;
      state.chatUnread += fresh.length;
    } else state.chatNewBelow += fresh.length;
    refreshChatBadge();
  }
  refreshChatMessages();
}
function receiveRoomMessage(message) {
  if (!message.id || (!message.text && !message.image && !message.files?.length) || state.chatMessages.some(item => item.id === message.id)) return;
  const chatList = document.getElementById('voxChatList');
  const readingHistory = Boolean(state.chatOpen && chatList && chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight >= 90);
  if (message.at >= (state.chatMessages.at(-1)?.at || 0)) {
    state.chatMessages.push(message);
    if (state.chatMessages.length > 150) state.chatMessages.shift();
  } else state.chatMessages = ordered([...state.chatMessages,message],150);
  if (readingHistory && message.peerId !== state.selfId) state.chatNewBelow += 1;
  const mentioned = mentionedIds(message.text, state.participants.values());
  for (const id of mentioned) liveField.highlight(id);
  const mentionsMe = message.peerId !== state.selfId && mentioned.includes(state.selfId);
  if (mentionsMe) { playUiTone('mention'); eventLine.announce({kind:'mention', title:`${message.name} зовёт тебя`, detail:message.text.replace(/\s+/g,' ').slice(0,60)}); }
  if (message.peerId !== state.selfId) {
    const shouldUnread = !state.chatOpen || document.hidden;
    if (shouldUnread) {
      if (!state.chatUnread) state.chatFirstUnreadId = message.id;
      state.chatUnread += 1;
      if (!mentionsMe) playUiTone('message');
    }
    notifyDesktopMessage(message);
  }
  refreshChatBadge(); refreshChatMessages(false);
}
function editRoomMessage(message) {
  const index = state.chatMessages.findIndex(item => item.id === message.id);
  if (index < 0 || !visibleMessage(message) || message.editedAt < state.chatMessages[index].editedAt) return;
  state.chatMessages[index] = message;
  if (state.chatReplyTo?.id === message.id) state.chatReplyTo = {id:message.id,name:message.name,text:message.text.slice(0,180)};
  refreshChatMessages(false); refreshChatComposerContext(false);
}
function deleteRoomMessage(messageId) {
  if (!state.chatMessages.some(m => m.id === messageId)) return;
  state.chatMessages = state.chatMessages.filter(item => item.id !== messageId);
  if (state.chatReplyTo?.id === messageId || state.chatEditingId === messageId) cancelChatComposerContext({restoreDraft:state.chatEditingId === messageId});
  refreshChatMessages(false);
}
function normalizeChatMessage(value) {
  const source = value && typeof value === 'object' ? value : {};
  const replySource = source.replyTo && typeof source.replyTo === 'object' ? source.replyTo : null;
  return {
    id:String(source.id || ''), peerId:String(source.peerId || ''),
    name:String(source.name || 'Участник').slice(0,28), text:String(source.text || '').slice(0,1000),
    at:Number(source.at || Date.now()), editedAt:Math.max(0,Number(source.editedAt || 0)),
    image:source.image?.id ? {id:String(source.image.id), w:Number(source.image.w)||1, h:Number(source.image.h)||1} : null,
    // 12.0: uploaded files (any type) and the «переслано от» mark.
    files:(Array.isArray(source.files) ? source.files : []).slice(0,10).filter(f => f && /^[0-9a-f-]{36}$/.test(String(f.id)) && safeUrl(f)).map(f => ({id:String(f.id), name:String(f.name || 'файл').slice(0,120), size:Number(f.size)||0, type:String(f.type || ''), w:Number(f.w)||0, h:Number(f.h)||0, url:String(f.url)})),
    forwardFrom:String(source.forwardFrom || '').slice(0,28),
    replyTo:replySource ? {id:String(replySource.id || ''),name:String(replySource.name || 'Участник').slice(0,28),text:String(replySource.text || '').slice(0,180)} : null,
    reactions:normalizeReactions(source.reactions)
  };
}
function chatTime(value) {
  try { return new Date(Number(value) || Date.now()).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}); } catch { return ''; }
}
function jumboEmoji(text) {
  const parts = [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(String(text||'').trim())].map(s=>s.segment).filter(s=>s.trim());
  return parts.length > 0 && parts.length <= 3 && parts.every(isEmoji);
}
// One line of a room message: search marks, mentions, links, **bold**… (chat-rich.js adds code blocks, quotes, lists).
function roomChatInline(escaped) {
  const q = chatSearch.query ? esc(chatSearch.query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  const marked = q ? escaped.replace(new RegExp(q, 'gi'), m => `<mark>${m}</mark>`) : escaped;
  return formatChatHtml(linkifyHtml(highlightMentions(marked, state.participants.values(), state.selfId, esc)));
}
let roomTray = null;
const roomMarkup = new WeakMap();
function chatMessageMarkup(message,index) {
  const prev = index > 0 ? state.chatMessages[index - 1] : null;
  const author = participant(message.peerId);
  const stamp = JSON.stringify([prev?.id,state.chatUnreadFrom === message.id,state.selfId,state.roomOwnerId,
    state.chatReactPicker === message.id,chatSearch.query,channelsUi.isSaved(message.id),state.chatPinnedId === message.id,
    author?.profile?.accent,state.uiAccent,author?.member && friendsUi.isBlockedMember(author.member),
    message.text.includes('@') ? Array.from(state.participants.values(),p => [p.id,p.name]) : null,
    spunRoulettes.has(message.id)]);
  const cached = roomMarkup.get(message);
  if (cached && cached.stamp === stamp) return cached.html;
  const html = renderChatMessage(message,prev);
  roomMarkup.set(message,{html,stamp});
  return html;
}
function renderChatMessage(message,prev) {
  // A person from my block list: the message is folded away (one quiet line, no text).
  { const author = participant(message.peerId); if (author?.member && friendsUi.isBlockedMember(author.member)) return `<article class="vox-chat-message is-hidden-author" data-chat-message="${esc(message.id)}"><small>Сообщение скрыто: автор в твоём чёрном списке</small></article>`; }
  const own = message.peerId === state.selfId;
  const canDelete = own || state.selfId === state.roomOwnerId;
  const reply = message.replyTo?.id && message.replyTo.text ? `<button type="button" class="vox-chat-reply-ref" data-chat-jump-message="${esc(message.replyTo.id)}"><b>${esc(message.replyTo.name)}</b><span>${esc(plainChatText(message.replyTo.text)).replace(/\n/g,' ')}</span></button>` : '';
  // The author's name carries their voice light, the same colour as on the field.
  const who = effectiveAccent(participant(message.peerId)?.profile?.accent || (own ? state.uiAccent : ''), message.name);
  const mentionsMe = !own && mentionedIds(message.text, state.participants.values()).includes(state.selfId);
  // One to three emoji and nothing else: shown large, like a sticker.
  const jumbo = jumboEmoji(message.text), poll = parsePoll(message.text), roulette = !poll && parseRoulette(message.text);
  const divider = state.chatUnreadFrom === message.id ? '<div class="chat-unread-divider" role="separator"><span>Новые сообщения</span></div>' : '';
  // Several messages in a row from one person within five minutes read as one group (no repeated avatar and name).
  const cont = Boolean(prev && !divider && !message.replyTo?.id && prev.peerId === message.peerId && message.at - prev.at < 300000);
  return `<article class="vox-chat-message ${own?'own':''} ${cont?'is-cont':''} ${mentionsMe?'mentions-me':''} ${jumbo?'is-jumbo':''}" data-chat-message="${esc(message.id)}" style="--who:rgb(var(--voice-${who}))">${divider}<div class="vox-chat-avatar">${cont?`<time class="vox-chat-cont-time">${esc(chatTime(message.at))}</time>`:portrait(message.name)}</div><div class="vox-chat-bubble"><header><b>${highlightText(message.name,chatSearch.query,esc)}${own?' · ты':''}</b><time>${esc(chatTime(message.at))}</time>${message.editedAt?'<em>изменено</em>':''}<span class="vox-chat-actions"><button type="button" data-chat-reply="${esc(message.id)}" aria-label="Ответить на сообщение">${icon('reply')}</button><button type="button" data-chat-react-open="${esc(message.id)}" aria-label="Реакция на сообщение" aria-expanded="${state.chatReactPicker===message.id}">${icon('smile')}</button><button type="button" data-chat-copy="${esc(message.id)}" aria-label="Копировать сообщение">${icon('copy')}</button><button type="button" data-chat-forward="${esc(message.id)}" aria-label="Переслать сообщение" title="Переслать в канал или в личку">${icon('forward')}</button><button type="button" data-chat-save="${esc(message.id)}" aria-label="${channelsUi.isSaved(message.id)?'Убрать из сохранённого':'Сохранить себе'}" aria-pressed="${channelsUi.isSaved(message.id)}" title="${channelsUi.isSaved(message.id)?'Убрать из сохранённого':'Сохранить себе'}">${icon('bookmark')}</button>${state.selfId===state.roomOwnerId?`<button type="button" data-chat-pin="${esc(message.id)}" aria-label="${state.chatPinnedId===message.id?'Открепить':'Закрепить'} сообщение" title="${state.chatPinnedId===message.id?'Открепить':'Закрепить'}">${icon('pin')}</button>`:''}${own?`<button type="button" data-chat-edit="${esc(message.id)}" aria-label="Редактировать сообщение">${icon('edit')}</button>`:''}${canDelete?`<button type="button" data-chat-delete="${esc(message.id)}" aria-label="Удалить сообщение">${icon('trash')}</button>`:''}</span></header>${reply}${message.forwardFrom?`<div class="chat-forwarded">${icon('forward')}<span>Переслано от <b>${esc(message.forwardFrom)}</b></span></div>`:''}${roulette?rouletteMarkup(message,roulette,esc,!spunRoulettes.has(message.id)&&Date.now()-message.at<9000):poll?pollMarkup(message,poll,state.selfId,esc):message.text?`<div class="chat-rich">${richChatHtml(message.text,roomChatInline)}</div>${youtubeCardMarkup(message.text,esc)}${previewSlot(message.text)}`:''}${chatImageMarkup(message,esc)}${filesMarkup(message.files,icon)}${reactionsMarkup(poll?{...message,reactions:(message.reactions||[]).filter(x=>!POLL_KEYS.includes(x.emoji))}:message,state.selfId,esc)}${state.chatReactPicker===message.id?reactionPickerMarkup(message.id,esc):''}</div></article>`;
}
function chatTypingCopy() {
  const active = [...state.chatTypers.values()].filter(item => Date.now() - item.at < 5000).map(item => item.name);
  if (!active.length) return '';
  if (active.length === 1) return `${active[0]} печатает…`;
  return `${active.slice(0,2).join(' и ')} печатают…`;
}
function chatNewBelowLabel() {
  const count = Math.max(0, Math.min(99,state.chatNewBelow));
  if (count <= 1) return 'Новое сообщение';
  const last = count % 10, lastTwo = count % 100;
  const word = last === 1 && lastTwo !== 11 ? 'новое сообщение' : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'новых сообщения' : 'новых сообщений';
  return `${count} ${word}`;
}
function chatComposerContextMarkup() {
  if (state.chatEditingId) {
    const message = state.chatMessages.find(item => item.id === state.chatEditingId);
    return message ? `<span>${icon('edit')}</span><div><b>Редактирование сообщения</b><small>${esc(message.text).replace(/\n/g,' ')}</small></div><button type="button" data-chat-context-cancel aria-label="Отменить редактирование"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>` : '';
  }
  if (state.chatReplyTo?.id) return `<span>${icon('reply')}</span><div><b>Ответ для ${esc(state.chatReplyTo.name)}</b><small>${esc(state.chatReplyTo.text).replace(/\n/g,' ')}</small></div><button type="button" data-chat-context-cancel aria-label="Отменить ответ"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
  return '';
}
function chatPanelMarkup() {
  return `<aside id="workspaceChat" class="vox-chat-panel" aria-label="Текстовый канал">
    <div id="chatResizeHandle" class="chat-resize-handle" role="separator" tabindex="0" aria-label="Ширина чата" aria-orientation="vertical" aria-controls="workspaceChat" title="Ширина чата: перетащи или используй ← →. Двойной щелчок — сброс."></div>
    <header><div><span>${icon('chat')}</span><div><b id="roomChatHeading" tabindex="-1">Чат комнаты</b><small title="${esc(state.roomTitle || state.roomId)}">${esc(state.roomTitle || state.roomId)}</small></div></div><div class="chat-header-actions"><button id="chatSearchToggle" type="button" aria-label="Найти сообщение" title="Поиск · Ctrl+F" aria-expanded="${chatSearch.opened}">${icon('search')}</button><button id="closeChatPanel" type="button" aria-label="Вернуться к звонку" title="Вернуться к звонку"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d="M13 8H3m5-5L3 8l5 5"></path></svg><span>К звонку</span></button></div></header>
    ${chatSearch.markup()}
    <div id="chatPinnedBar"></div>
    <div id="voxChatList" class="vox-chat-list" aria-live="polite">${!state.chatOpen?'':state.chatMessages.length?state.chatMessages.map(chatMessageMarkup).join(''):`<div class="vox-chat-empty"><span>${icon('chat')}</span><b>Нет сообщений</b><p>Напиши первое сообщение в комнате.</p></div>`}</div>
    <button id="chatJumpLatest" class="vox-chat-jump" type="button" ${state.chatNewBelow?'':'hidden'}>${esc(chatNewBelowLabel())} <span><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M8,3v10M4,9l4,4l4,-4></path></svg></span></button><div id="chatTyping" class="vox-chat-typing">${esc(chatTypingCopy())}</div>
    <div id="chatAttachments" class="room-attachments" hidden></div><form id="chatForm" class="vox-chat-composer has-tools"><div id="chatComposeContext" class="vox-chat-compose-context" ${state.chatReplyTo||state.chatEditingId?'':'hidden'}>${chatComposerContextMarkup()}</div><textarea id="chatComposer" maxlength="1000" rows="1" placeholder="${state.chatEditingId?'Измени сообщение':'Написать в чат…'}" aria-label="Сообщение в чат" aria-describedby="chatSendStatus">${esc(state.chatDraft)}</textarea><button type="button" class="chat-emoji-button" data-chat-attach aria-label="Прикрепить файлы" title="Файлы и картинки — можно несколько, можно перетащить или вставить (Ctrl+V)">${icon('image')}</button><input type="file" multiple data-chat-file hidden><button type="button" class="chat-emoji-button" data-chat-roulette aria-label="Рулетка" title="Рулетка — случайный выбор для всех">${icon('dice')}</button><button type="button" class="chat-emoji-button" data-chat-poll aria-label="Создать опрос" title="Опрос">${icon('poll')}</button><button type="button" class="chat-emoji-button" data-chat-emoji aria-label="Эмодзи" title="Эмодзи">${icon('smile')}</button><button type="submit" aria-label="${state.chatEditingId?'Сохранить изменения':'Отправить сообщение'}" aria-disabled="${Boolean(state.chatSending)}">${state.chatEditingId?icon('edit'):icon('send')}</button><div id="chatSendStatus" class="chat-send-status" role="status"></div><small><span id="chatCounter">${state.chatDraft.length}</span>/1000 · Enter отправляет, Shift+Enter — новая строка</small></form></aside>`;
}
function refreshChatBadge() {
  document.querySelectorAll('[data-chat-badge]').forEach(badge => {
    badge.textContent = String(Math.min(99,state.chatUnread));
    badge.hidden = state.chatUnread < 1;
  });
  document.getElementById('chatToggle')?.classList.toggle('active', state.chatOpen);
  document.getElementById('chatRail')?.classList.toggle('active', state.chatOpen);
  if (state.phase === 'room') {
    const title = `VEYNELO · ${state.roomTitle || state.roomId}`;
    document.title = state.chatUnread ? `(${Math.min(99,state.chatUnread)}) ${title}` : title;
  }
  callDesktop('setUnreadCount', state.chatUnread);
}
const NOTIFY_KINDS_UI = [['dm', 'Личные сообщения'], ['mention', 'Упоминания (@имя)'], ['room', 'Сообщения в комнате'], ['friend', 'Заявки в друзья'], ['event', 'События сервера (напоминания)'], ['join', 'Кто-то вошёл в комнату']];
function notifyPrefs() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('voxora-notify-prefs') || '{}') || {}; } catch {}
  const out = {dm: true, mention: true, room: true, friend: true, event: true, join: false, seconds: 6, corner: 'bottom-right'};
  for (const [kind] of NOTIFY_KINDS_UI) if (typeof saved[kind] === 'boolean') out[kind] = saved[kind];
  if ([3, 6, 10].includes(Number(saved.seconds))) out.seconds = Number(saved.seconds);
  if (['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(saved.corner)) out.corner = saved.corner;
  return out;
}
function saveNotifyPref(key, value) { const next = {...notifyPrefs(), [key]: value}; try { localStorage.setItem('voxora-notify-prefs', JSON.stringify(next)); } catch {} return next; }
// Unread direct messages and mentions on the taskbar button and in the tray (desktop).
let unreadSent = -1;
function syncDesktopUnread() {
  if (!window.voxoraDesktop?.setUnread) return;
  const count = (friendsUi?.unreadCount?.() || 0) + (channelsUi?.mentionCount?.() || 0); if (count === unreadSent) return; unreadSent = count;
  let badge = '';
  if (count) { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#e5484d'; x.beginPath(); x.arc(16, 16, 15, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.font = `700 ${count > 9 ? 17 : 21}px "Segoe UI",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(count > 99 ? '99+' : String(count), 16, 17); badge = c.toDataURL('image/png'); } catch {} }
  callDesktop('setUnread', {count, badge});
}
if (window.voxoraDesktop?.setUnread) setInterval(syncDesktopUnread, 2000);
// The notification centre keeps what was announced (also when the card outside the app is switched off).
var notifyCenterRef;   // (no initialiser: the centre is created earlier in the file than this line runs)
function callDesktop(method, ...args) {
  if (method === 'notify' && args[0] && typeof args[0] === 'object') {
    try {
      const {target: explicitTarget, ...payload} = args[0];
      const target = explicitTarget ?? (payload.action === 'open-conversation' ? channelsUi.pending()
        : payload.action === 'show-chat' ? {kind: 'room', id: state.roomId, messageId: payload.messageId}
        : null);
      const id = notifyCenterRef?.add(payload, target);
      args[0] = id && target?.id ? {...payload, noticeId: id} : payload;
    } catch {}
  }
  try {
    if (method === 'notify' && !args[0]?.urgent && social.dnd()) return;
    // What to show outside the app, for how long and in which corner: Настройки → Сигналы.
    if (method === 'notify' && args[0] && typeof args[0] === 'object') { const prefs = notifyPrefs(), kind = args[0].kind || 'room'; if (prefs[kind] === false && !args[0].test) return; args[0] = {...args[0], lifetime: prefs.seconds * 1000, corner: prefs.corner}; }
    const fn = window.voxoraDesktop?.[method];
    // Notifications outside the app are drawn by the shell in the current look.
    if (method === 'notify' && args[0] && typeof args[0] === 'object') { const root = document.documentElement; args[0] = {...args[0], theme: root.dataset.design || 'glass', scheme: root.dataset.colorScheme || 'dark', accent: (getComputedStyle(root).getPropertyValue('--design-accent') || '').trim()}; }
    if (typeof fn === 'function') Promise.resolve(fn(...args)).catch(() => {});
  } catch {}
}
// Game overlay (desktop): send who is in the call and who is talking whenever that changes (checked 4× a second).
let lastOverlay = '';
function syncGameOverlay(force = false) {
  if (!window.voxoraDesktop?.setOverlay) return;
  const enabled = localStorage.getItem('voxora-overlay') === '1', onlySpeakers = localStorage.getItem('voxora-overlay-speakers') === '1';
  const people = state.phase !== 'room' || !enabled ? [] : [...state.participants.values()].map(p => {
    const self = p.id === state.selfId;
    const profile = normalizeProfile(p.profile, self), avatar = profile.avatarData && profile.avatarData.length < 120000 ? profile.avatarData : '';
    return {name: self ? (state.name.trim() || p.name) : p.name, self, accent: effectiveAccent(profile.accent, p.name), avatar, level: speakingNow(p) ? Math.round((Number(p.voiceLevel) || 0) * 10) / 10 : 0, muted: self ? state.muted : Boolean(p.muted), deafened: self ? state.deafened : Boolean(p.deafened), speaking: self ? Boolean(state.speaking && !state.muted) : Boolean(p.speaking && !p.muted)};
  }).filter(p => !onlySpeakers || p.speaking);
  const payload = {enabled, corner: localStorage.getItem('voxora-overlay-corner') || 'top-left', title: state.roomTitle || state.roomId || 'VEYNELO', people};
  const sig = JSON.stringify(payload); if (!force && sig === lastOverlay) return;
  lastOverlay = sig; window.voxoraDesktop.setOverlay(payload).catch?.(() => {});
}
if (window.voxoraDesktop?.setOverlay) setInterval(() => syncGameOverlay(), 250);
function syncDesktopRoomState() {
  callDesktop('setRoomState', {
    joined:state.phase === 'room', roomId:state.roomId, title:state.roomTitle || state.roomId,
    muted:state.muted, deafened:state.deafened, participants:state.participants.size,
    status:social.mine().status || 'online', recent:(() => { try { return recentRooms().slice(0, 6).map(id => ({id: String(id?.id || id), title: String(id?.title || id?.id || id)})); } catch { return []; } })()
  });
}
function notifyDesktopMessage(message) {
  const mentionsMe = mentionedIds(message.text, state.participants.values()).includes(state.selfId);
  callDesktop('notify', {
    kind: mentionsMe ? 'mention' : 'room',
    title: mentionsMe ? `${message.name} зовёт тебя · ${state.roomTitle || state.roomId}` : `${message.name} · ${state.roomTitle || state.roomId}`,
    body:plainChatText(message.text), action:'show-chat', urgent:mentionsMe, messageId:message.id
  });
}
async function copyChatMessage(messageId) {
  const message = state.chatMessages.find(item => item.id === String(messageId || ''));
  if (!message) return;
  try { await navigator.clipboard.writeText(message.text); showToast('Сообщение скопировано', 'good'); }
  catch { showToast('Не удалось скопировать сообщение', 'warn'); }
}
function cancelChatComposerContext({restoreDraft=true, focus=true} = {}) {
  if (state.chatEditingId && restoreDraft) state.chatDraft = state.chatDraftBeforeEdit;
  state.chatReplyTo = null;
  state.chatEditingId = '';
  state.chatDraftBeforeEdit = '';
  refreshChatComposerContext(focus);
}
function refreshChatComposerContext(focus = true) {
  const context = document.getElementById('chatComposeContext');
  const input = document.getElementById('chatComposer');
  const submit = document.querySelector('#chatForm>button[type="submit"]');
  if (context) {
    context.innerHTML = chatComposerContextMarkup();
    context.hidden = !(state.chatReplyTo || state.chatEditingId);
    context.querySelector('[data-chat-context-cancel]')?.addEventListener('click', () => cancelChatComposerContext());
  }
  if (input) {
    input.value = state.chatDraft;
    input.placeholder = state.chatEditingId ? 'Измени сообщение' : `Сообщение для #${state.roomTitle || state.roomId}`;
    input.style.height = 'auto'; input.style.height = `${Math.min(132,input.scrollHeight)}px`;
    const counter = document.getElementById('chatCounter'); if (counter) counter.textContent = String(state.chatDraft.length);
  }
  if (submit) { submit.innerHTML = state.chatEditingId ? icon('edit') : icon('send'); submit.setAttribute('aria-label',state.chatEditingId?'Сохранить изменения':'Отправить сообщение'); }
  if (focus && input?.isConnected) {
    input.focus({preventScroll:true});
    if (state.chatEditingId) input.setSelectionRange(input.value.length,input.value.length);
  }
}
function startChatReply(messageId) {
  const message = state.chatMessages.find(item => item.id === String(messageId || ''));
  if (!message) return;
  if (state.chatEditingId) cancelChatComposerContext({restoreDraft:true});
  state.chatReplyTo = {id:message.id,name:message.name,text:message.text.slice(0,180)};
  refreshChatComposerContext();
}
function startChatEdit(messageId) {
  const message = state.chatMessages.find(item => item.id === String(messageId || '') && item.peerId === state.selfId);
  if (!message) return;
  state.chatDraftBeforeEdit = state.chatEditingId ? state.chatDraftBeforeEdit : state.chatDraft;
  state.chatReplyTo = null;
  state.chatEditingId = message.id;
  state.chatDraft = message.text;
  refreshChatComposerContext();
}
function jumpToChatMessage(messageId) {
  const item = document.querySelector(`[data-chat-message="${CSS.escape(String(messageId || ''))}"]`);
  if (!item) { showToast('Исходное сообщение уже не в истории', 'neutral'); return; }
  item.scrollIntoView({behavior:motionAllowed()?'smooth':'auto',block:'center'});
  item.classList.remove('flash'); requestAnimationFrame(() => item.classList.add('flash'));
  setTimeout(() => item.classList.remove('flash'),1200);
}
function bindChatActions(root = document) {
  root.querySelectorAll?.('[data-chat-delete]').forEach(button => button.addEventListener('click', () => deleteChatMessage(button.dataset.chatDelete)));
  root.querySelectorAll?.('[data-chat-copy]').forEach(button => button.addEventListener('click', () => copyChatMessage(button.dataset.chatCopy)));
  const roomPlace = () => ({kind: 'room', id: state.roomId, title: 'Чат комнаты «' + (state.roomTitle || state.roomId) + '»'});
  root.querySelectorAll?.('[data-chat-forward]').forEach(button => button.addEventListener('click', () => { const m = state.chatMessages.find(x => x.id === button.dataset.chatForward); if (m) channelsUi.forwardDialog(m, roomPlace()); }));
  root.querySelectorAll?.('[data-chat-save]').forEach(button => button.addEventListener('click', () => { const m = state.chatMessages.find(x => x.id === button.dataset.chatSave); if (m) { channelsUi.toggleSaved(m, roomPlace()); const on = channelsUi.isSaved(m.id); button.setAttribute('aria-pressed', String(on)); button.title = on ? 'Убрать из сохранённого' : 'Сохранить себе'; } }));
  { const listBox = root.getElementById?.('voxChatList') || (root.matches?.('#voxChatList,[data-chat-message]') ? root : null); if (listBox) fillPreviews(listBox, channelsUi.memberKey()).catch(() => {}); }
  root.querySelectorAll?.('.chat-spoiler').forEach(el => { const show = () => el.classList.add('is-open'); el.addEventListener('click', show); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } }); });
  root.querySelectorAll?.('[data-chat-watch]').forEach(button => button.addEventListener('click', () => watchTogether.play(button.dataset.chatWatch)));
  root.querySelectorAll?.('[data-chat-pin]').forEach(button => button.addEventListener('click', () => pinChatMessage(state.chatPinnedId === button.dataset.chatPin ? '' : button.dataset.chatPin)));
  root.querySelectorAll?.('[data-poll-spin]').forEach(button => button.addEventListener('click', () => {
    const m = state.chatMessages.find(x => x.id === button.dataset.pollSpin), poll = m && parsePoll(m.text); if (!poll) return;
    // Spin among the leaders (or all options if nobody voted yet).
    const votes = new Map((m.reactions || []).map(r => [r.emoji, r.peers.length])), best = Math.max(0, ...poll.options.map(o => votes.get(o.key) || 0));
    const pool = poll.options.filter(o => !best || (votes.get(o.key) || 0) === best).map(o => o.label);
    const input = document.getElementById('chatComposer'); if (!input) return;
    if (pool.length < 2) { showToast(`Уже есть победитель: ${pool[0]}`, 'good'); return; }
    input.value = '/рулетка ' + pool.join(', '); sendChatMessage();
  }));
  root.querySelectorAll?.('[data-chat-image]').forEach(button => button.addEventListener('click', () => openImageViewer(button.dataset.chatImage)));
  root.querySelectorAll?.('[data-chat-reply]').forEach(button => button.addEventListener('click', () => startChatReply(button.dataset.chatReply)));
  root.querySelectorAll?.('[data-chat-edit]').forEach(button => button.addEventListener('click', () => startChatEdit(button.dataset.chatEdit)));
  root.querySelectorAll?.('[data-chat-jump-message]').forEach(button => button.addEventListener('click', () => jumpToChatMessage(button.dataset.chatJumpMessage)));
  root.querySelectorAll?.('[data-chat-react-open]').forEach(button => button.addEventListener('click', () => { state.chatReactPicker = state.chatReactPicker === button.dataset.chatReactOpen ? '' : button.dataset.chatReactOpen; refreshChatMessages(false); document.querySelector(`[data-chat-message="${CSS.escape(button.dataset.chatReactOpen)}"] .chat-reaction-picker button`)?.focus({preventScroll:true}); }));
  root.querySelectorAll?.('[data-chat-react]').forEach(button => button.addEventListener('click', () => toggleChatReaction(button.dataset.chatReact, button.dataset.emoji)));
  root.querySelectorAll?.('[data-chat-react-more]').forEach(button => button.addEventListener('click', () => openEmojiPicker(button, {title:'Реакция на сообщение', onPick: emoji => toggleChatReaction(button.dataset.chatReactMore, emoji)})));
}
async function toggleChatReaction(messageId, emoji) {
  if (!messageId || !emoji) return;
  state.chatReactPicker = '';
  const self = state.selfId;
  const original = state.chatMessages.find(item => item.id === messageId);
  try {
    const response = await api('/api/chat/react', {...auth(), messageId, emoji}, {signal:AbortSignal.timeout(12_000)});
    const index = state.chatMessages.indexOf(original);
    if (self === state.selfId && index >= 0 && response.message?.id === messageId) {
      state.chatMessages[index] = {...original,reactions:normalizeReactions(response.message.reactions)};
    }
    if (self === state.selfId) refreshChatMessages();
  }
  catch (error) { showToast(error.message || 'Реакция не дошла', 'warn'); refreshChatMessages(false); }
}
function refreshChatJump() {
  const button = document.getElementById('chatJumpLatest'); if (!button) return;
  button.hidden = state.chatNewBelow < 1;
  button.innerHTML = `${esc(chatNewBelowLabel())} <span><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M8,3v10M4,9l4,4l4,-4></path></svg></span>`;
}
function refreshChatMessages(scrollToEnd = false) {
  if (!state.chatOpen) return;
  const list = document.getElementById('voxChatList');
  if (!list) return;
  const nearEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
  const previousTop = list.scrollTop;
  const listTop=list.getBoundingClientRect().top;
  const anchor=nearEnd?null:[...list.children].find(element=>element.getBoundingClientRect().bottom>listTop);
  const anchorId=anchor?.dataset.chatMessage, anchorTop=anchor?.getBoundingClientRect().top;
  reconcileMessages(list,state.chatMessages,chatMessageMarkup,bindChatActions);
  startRouletteSpins(list);
  const pinned = document.getElementById('chatPinnedBar');
  if (pinned) { const html = pinnedBarMarkup(); if (pinned.innerHTML !== html) { pinned.innerHTML = html; pinned.querySelector('[data-chat-jump-message]')?.addEventListener('click', e => document.querySelector(`[data-chat-message="${CSS.escape(e.currentTarget.dataset.chatJumpMessage)}"]`)?.scrollIntoView({block:'center', behavior:'smooth'})); } }
  if(!state.chatMessages.length)list.innerHTML=`<div class="vox-chat-empty"><span>${icon('chat')}</span><b>Нет сообщений</b><p>Напиши первое сообщение в комнате.</p></div>`;
  const typing = document.getElementById('chatTyping'); if (typing) typing.textContent = chatTypingCopy();
  if (!chatSearch.query && (scrollToEnd || nearEnd)) { list.scrollTop = list.scrollHeight; state.chatNewBelow = 0; }
  else {
    const retained=anchorId?list.querySelector(`[data-chat-message="${CSS.escape(anchorId)}"]`):null;
    list.scrollTop=retained?previousTop+retained.getBoundingClientRect().top-anchorTop:Math.min(previousTop,Math.max(0,list.scrollHeight-list.clientHeight));
  }
  chatSearch.refresh();
  refreshChatJump();
}
function announceChatTyping(active) {
  if (!state.selfId || !state.signalingOnline) return;
  api('/api/chat/typing', {...auth(),active:Boolean(active)}).catch(() => {});
}
let chatSendFeedback = null, lastRoomAttempt = null;
function resetRoomRetry() {
  chatSendFeedback = lastRoomAttempt = null;
}
function setChatSendFeedback(message) {
  chatSendFeedback = message ? {peerId:state.selfId, message} : null;
  refreshChatSendingUi();
  if (message && !state.chatOpen) showToast(message, 'warn');
}

function refreshChatSendingUi() {
  const sending = Boolean(state.chatSending);
  const input = document.getElementById('chatComposer');
  const submit = document.querySelector('#chatForm>button[type="submit"]');
  const status = document.getElementById('chatSendStatus');
  if (input) input.readOnly = sending;
  if (submit) submit.setAttribute('aria-disabled', String(sending));
  if (status) {
    const failed = chatSendFeedback?.peerId === state.selfId ? chatSendFeedback.message : '';
    const message = sending ? 'Отправляем…' : failed;
    status.classList.toggle('is-error', Boolean(failed) && !sending);
    status.replaceChildren();
    if (message) status.append(document.createTextNode(message));
    if (failed && !sending) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'vn-room-retry';
      retry.textContent = lastRoomAttempt?.attempt?.uncertain ? 'Проверить и повторить' : 'Повторить';
      retry.addEventListener('click', () => sendChatMessage(lastRoomAttempt?.imageFile));
      status.append(retry);
    }
  }
}

async function sendChatMessage(imageFile = null) {
  if (state.phase !== 'room' || state.chatSending) return;
  setChatSendFeedback('');
  const input = document.getElementById('chatComposer');
  const draft = String(input?.value ?? state.chatDraft).replace(/\r/g, '').slice(0, 1000);
  const editing = state.chatEditingId;
  const replyToId = state.chatReplyTo?.id || '';
  const tray = roomTray;
  let text = draft.trim();
  if (imageFile && editing) {
    showToast('Закончи редактирование сообщения, чтобы отправить кадр', 'neutral');
    return;
  }
  if (!editing && !imageFile) {
    if (tray?.busy()) return showToast('Файл ещё загружается — подожди немного или убери его', 'neutral');
    if (tray?.failed()) return showToast('Повтори загрузку файла или убери его из сообщения', 'warn');
  }
  const files = editing || imageFile ? [] : (tray?.ready() || []);
  if (!text && !files.length && !imageFile) return;
  if (!editing && !imageFile) {
    const command = chatCommand(text);
    if (command === '') return showToast('Нужно минимум два варианта: /рулетка CS2, Dota, Minecraft', 'warn');
    if (command) text = command;
  }
  const credentials = auth();
  const roomId = state.roomId;
  const previous = lastRoomAttempt;
  const retry = previous && previous.roomId === roomId && previous.draft === draft && previous.replyToId === replyToId &&
    previous.editing === editing && previous.files.join() === files.join() && previous.imageFile === imageFile;
  if (retry) text = previous.text;
  const payload = editing ? {messageId:editing,text} : {text,files,replyToId,image:Boolean(imageFile)};
  const attempt = retry ? previous.attempt : prepareAttempt(payload, state.chatMessages);
  lastRoomAttempt = {roomId, draft, editing, replyToId, files, text, imageFile, attempt, peerId:retry ? previous.peerId : state.selfId};
  const owner = lastRoomAttempt.peerId;
  const confirmation = () => findConfirmation(attempt,state.chatMessages,m => m.peerId === owner);
  const sending = {};
  const current = () => state.phase === 'room' && state.chatSending === sending;
  state.chatSending = sending;
  state.chatDraft = draft;
  if (!editing) saveRoomDraft(roomId, draft);
  refreshChatSendingUi();
  try {
    if (!navigator.onLine) return setChatSendFeedback(offlineDraft);
    let result = attempt.uncertain && confirmation() ? {ok:true} : null;
    if (!result && attempt.uncertain && !state.signalingOnline) {
      return setChatSendFeedback('Ждём восстановления истории. Текст остался в поле.');
    }
    if (!result && attempt.uncertain && attempt.tail && !state.chatMessages.some(m => m.id === attempt.tail)) {
      return setChatSendFeedback('Это сообщение уже за пределами истории комнаты. Проверь переписку перед новой отправкой.');
    }
    if (!result) {
      const signal = AbortSignal.timeout(imageFile ? 30_000 : 15_000);
      const original = editing && state.chatMessages.find(m => m.id === editing);
      try {
        if (editing) {
          result = await api('/api/chat/edit', {...credentials, messageId:editing,text}, {signal});
        } else {
          const image = imageFile ? await prepareChatImage(imageFile) : undefined;
          if (!current()) return;
          result = await api('/api/chat/send', {...credentials, text, files, image, replyToId}, {signal});
        }
        if (result.ok !== true && !result.message?.id) throw unconfirmed();
      } catch (error) {
        if (!uncertain(error)) throw error;
        attempt.uncertain = true;
        if (!confirmation()) throw unconfirmed();
      }
      if (!current()) return;
      if (result?.message?.id) {
        const message = normalizeChatMessage(result.message);
        if (editing) {
          if (original && state.chatMessages.includes(original)) editRoomMessage(message);
        } else receiveRoomMessage(message);
      }
    }
    lastRoomAttempt = null;
    if (files.length) tray?.removeReady(files);
    if (state.chatDraft === draft && state.chatEditingId === editing && (state.chatReplyTo?.id || '') === replyToId) {
      if (!editing) {
        state.chatDraft = '';
        saveRoomDraft(roomId, '');
      }
      cancelChatComposerContext({focus:false});
      announceChatTyping(false);
    }
  } catch (error) {
    if (!current()) return;
    const message = uncertain(error) ? deliveryUnknown : error.message || 'Не удалось отправить сообщение';
    setChatSendFeedback(draft ? `${message.replace(/[.!?]$/, '')}. Текст остался в поле.` : message);
  } finally {
    if (current()) {
      state.chatSending = null;
      refreshChatSendingUi();
    }
  }
}
function sendChatImage(file) {
  if (file) return sendChatMessage(file);
}
// Roulette: spin each fresh one once, same winner for everyone (chat-roulette.js).
const spunRoulettes = new Set();
function startRouletteSpins(list) {
  list.querySelectorAll('.chat-roulette.is-spinning').forEach(el => {
    const id = el.dataset.roulette; if (spunRoulettes.has(id)) return; spunRoulettes.add(id);
    const message = state.chatMessages.find(m => m.id === id), r = message && parseRoulette(message.text); if (!r) return;
    spinRoulette(el, r, {tick: () => playUiTone('detent-mid'), onDone: () => { playUiTone('game-win'); liveField.burst(message.peerId, '🎉'); rouletteFollowUp(el, r); }});
  });
  // History (or a repaint) never replays a finished spin.
  state.chatMessages.forEach(m => { if (Date.now() - m.at >= 9000) spunRoulettes.add(m.id); });
}
function rouletteFollowUp(el, r) {
  if (!/кино|фильм|видео|сериал|ютуб|youtube|movie/i.test(r.options[r.winner])) return;
  const result = el.querySelector('.roulette-result');
  if (!result || result.querySelector('.roulette-go')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'roulette-go'; b.textContent = '📺 Смотреть вместе'; b.onclick = () => watchTogether.start(); result.append(b);
}
async function pinChatMessage(messageId) {
  try { await api('/api/chat/pin', {...auth(), messageId}); }
  catch (error) { showToast(error.message || 'Не удалось закрепить', 'warn'); }
}
function pinnedBarMarkup() {
  const m = state.chatMessages.find(item => item.id === state.chatPinnedId);
  if (!m) return '';
  const text = m.text ? plainChatText(m.text).replace(/\n/g, ' ').slice(0, 140) : '🖼 Картинка';
  return `<button type="button" class="chat-pinned" data-chat-jump-message="${esc(m.id)}">${icon('pin')}<span><b>Закреплено · ${esc(m.name)}</b><em>${esc(text)}</em></span></button>`;
}
async function deleteChatMessage(messageId) {
  if (!messageId) return;
  const self = state.selfId;
  try {
    const result = await api('/api/chat/delete', {...auth(),messageId}, {signal:AbortSignal.timeout(12_000)});
    if (self === state.selfId && result.ok && result.messageId === messageId) deleteRoomMessage(messageId);
  }
  catch (error) { showToast(error.message || 'Не удалось удалить сообщение', 'warn'); }
}
function wireChatPanel(root = document) {
  attachSwipeReply(document.body, '[data-chat-message]', el => startChatReply(el.dataset.chatMessage));
  chatSearch.bind();
  root.getElementById?.('closeChatPanel')?.addEventListener('click', () => setAnduMobilePanel(''));
  const form = root.getElementById?.('chatForm');
  const input = root.getElementById?.('chatComposer');
  refreshChatSendingUi();
  attachMentionPicker({input, esc, people: () => [...state.participants.values()].filter(p => p.id !== state.selfId)});
  const attach = form?.querySelector('[data-chat-attach]'), fileInput = form?.querySelector('[data-chat-file]');
  attach?.addEventListener('click', () => fileInput?.click());
  const trayHost = root.getElementById?.('chatAttachments');
  if (trayHost) { if (!roomTray) roomTray = createAttachTray(trayHost, {key: channelsUi.memberKey(), toast: (m, k) => showToast(m, k), retainFailed: true}); else roomTray.mount(trayHost); }
  const tray = roomTray;
  const addFiles = files => { if (tray === roomTray) tray?.add(files); };
  fileInput?.addEventListener('change', () => { const picked = [...(fileInput.files || [])]; fileInput.value = ''; if (picked.length) addFiles(picked); });
  input?.addEventListener('paste', event => { const picked = [...(event.clipboardData?.files || [])]; if (picked.length) { event.preventDefault(); addFiles(picked); } });
  const panel = form?.closest('.vox-chat-panel');
  if (panel && !panel.dataset.dropBound) { panel.dataset.dropBound = '1';
    panel.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); panel.classList.add('is-drop'); } });
    bindGallery(panel); bindCodeCopy(panel, (m, k) => showToast(m, k));
    panel.addEventListener('click', e => { const link = e.target.closest('a.chat-link'), hit = link && link.href.startsWith(location.origin + '/') && /#m\/(channel|dm|room)\/([A-Za-z0-9_-]{2,60})\/([0-9a-f-]{36})$/.exec(link.href); if (hit) { e.preventDefault(); channelsUi.openMessage(hit[1], hit[2], hit[3]); } });
    panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('is-drop'); });
    panel.addEventListener('drop', e => { panel.classList.remove('is-drop'); const picked = [...(e.dataTransfer?.files || [])]; if (picked.length) { e.preventDefault(); addFiles(picked); document.getElementById('chatComposer')?.focus(); } }); }
  const rouletteButton = form?.querySelector('[data-chat-roulette]');
  rouletteButton?.addEventListener('click', () => openRouletteComposer(rouletteButton, text => { if (!input) return; input.value = text; sendChatMessage(); }));
  const pollButton = form?.querySelector('[data-chat-poll]');
  pollButton?.addEventListener('click', () => openPollComposer(pollButton, text => { if (!input) return; input.value = text; sendChatMessage(); }));
  const emojiButton = form?.querySelector('[data-chat-emoji]');
  emojiButton?.addEventListener('click', () => openEmojiPicker(emojiButton, {title:'Эмодзи в сообщение', keepOpen:true, avoid:form, onPick: emoji => {
    if (!input) return; const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
    input.value = (input.value.slice(0, start) + emoji + input.value.slice(end)).slice(0, 1000); const pos = Math.min(1000, start + emoji.length);
    input.setSelectionRange(pos, pos); input.dispatchEvent(new Event('input', {bubbles:true}));
  }}));
  form?.addEventListener('submit', event => { event.preventDefault(); sendChatMessage(); });
  input?.addEventListener('keydown', event => {
    // ↑ in an empty composer edits your last message (like Telegram / Discord).
    if (event.key === 'ArrowUp' && !input.value && !state.chatEditingId && !event.shiftKey) { const mine = [...state.chatMessages].reverse().find(m => m.peerId === state.selfId && m.text && !parsePoll(m.text) && !parseRoulette(m.text)); if (mine) { event.preventDefault(); startChatEdit(mine.id); return; } }
    if (event.key === 'Escape' && (state.chatReplyTo || state.chatEditingId)) { event.preventDefault(); event.stopPropagation();cancelChatComposerContext(); return; }
    if (sendsNow(event, storedEnterMode())) { event.preventDefault(); sendChatMessage(); }
  });
  input?.addEventListener('input', () => {
    if (chatSendFeedback && !state.chatSending) setChatSendFeedback('');
    state.chatDraft = input.value.slice(0,1000);
    if (!state.chatEditingId) saveRoomDraft(state.roomId, state.chatDraft);   // 13.0: an unsent text survives leaving the room and a restart
    input.style.height = 'auto'; input.style.height = `${Math.min(132,input.scrollHeight)}px`;
    const counter = document.getElementById('chatCounter'); if (counter) counter.textContent = String(state.chatDraft.length);
    const now = Date.now(); if (now - state.chatLastTypingAt > 3000) { state.chatLastTypingAt = now; announceChatTyping(true); }
    if (state.chatTypingStopTimer) clearTimeout(state.chatTypingStopTimer);
    state.chatTypingStopTimer = setTimeout(() => announceChatTyping(false), 2200);
  });
  input?.addEventListener('blur', () => announceChatTyping(false));
  const list = root.getElementById?.('voxChatList');
  if(list)rememberMessages(list,state.chatMessages,chatMessageMarkup);
  list?.addEventListener('scroll', () => { if (list.scrollHeight-list.scrollTop-list.clientHeight < 55 && state.chatNewBelow) { state.chatNewBelow=0; refreshChatJump(); } }, {passive:true});
  root.getElementById?.('chatJumpLatest')?.addEventListener('click', () => { state.chatNewBelow=0; if(list)list.scrollTo({top:list.scrollHeight,behavior:motionAllowed()?'smooth':'auto'}); refreshChatJump(); });
  root.getElementById?.('chatComposeContext')?.querySelector('[data-chat-context-cancel]')?.addEventListener('click', () => cancelChatComposerContext());
  bindChatActions(root);
}


let deferredFullscreenRender=false,workspaceLayoutCleanup=null;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&deferredFullscreenRender){deferredFullscreenRender=false;renderRoom();}});
let refreshVoiceRail;
function renderRoom() {
  if (state.phase !== 'room') return;
  document.documentElement.dataset.voiceCall = '1';
  participantInspector.close(false);
  const entering = !app.querySelector('.room-shell');
  if(document.fullscreenElement?.id==='screenStage'||document.querySelector('#screenStage.screen-expanded')){deferredFullscreenRender=true;refreshParticipantGrid();return;}
  workspaceLayoutCleanup?.();workspaceLayoutCleanup=null;
  const retainedStage=document.getElementById('screenStage');
  const openChatPosition = state.chatOpen ? chatScrollAnchor(document.getElementById('voxChatList')) : null;
  applyAppearance();
  const list = sortedParticipantList();
  const summary = connectionSummary();
  const targetConnections = Math.max(0, list.length - 1);
  const connection = callHeaderStatus(summary, targetConnections);
  app.innerHTML = `
  <main class="room-shell andu-shell voxora-v5 voxora-v55 workspace-v6 product-v7 ${state.chatOpen?'chat-panel-open':''}">
    <aside id="workspaceChannels" class="andu-channels" aria-label="Каналы комнаты">
      <header><div class="v55-room-brand">${brandLockup()}</div><button id="closeMobileChannels" class="andu-mobile-close" aria-label="Закрыть каналы"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
      <div class="andu-channel-scroll">
        <button type="button" class="andu-channel" data-vn-unfold-nav aria-label="Развернуть навигацию" title="Развернуть навигацию">${icon('panel')}</button>
        
        <button id="mainVoiceChannel" class="andu-channel ${state.chatOpen?'':'active'}"><span>${icon('headphones')}</span><b>Голосовой<span class="channel-detail"> канал</span></b><small>${list.length}</small></button>
        <div id="anduVoiceList" class="andu-voice-list">${anduVoiceListMarkup(list)}</div>
        <hr class="rail-divider">
        <button id="chatRail" class="andu-channel ${state.chatOpen?'active':''}"><span>${icon('chat')}</span><b>Чат комнаты</b><small data-chat-badge ${state.chatUnread?'':'hidden'}>${Math.min(99,state.chatUnread)}</small></button>
        <button id="appearanceRail" class="andu-channel"><span>${icon('palette')}</span><b>Оформление</b></button><div class="channels-nav" data-channels-nav></div><div class="channels-nav friends-nav" data-friends-nav></div><details class="room-more-tools"><summary>Дополнительно</summary><button id="eventsRail" class="andu-channel"><span>${icon('clock')}</span><b>События комнаты</b></button></details>
        <div class="andu-category room-control-category"><span>УПРАВЛЕНИЕ</span></div>
        ${state.selfId === state.roomOwnerId ? `<button id="roomAccess" class="andu-channel sidebar-room-action ${state.roomClosed ? 'closed' : ''}" aria-label="${state.roomClosed ? 'Открыть вход в комнату' : 'Закрыть вход в комнату'}"><span data-room-access-icon>${icon(state.roomClosed ? 'unlock' : 'lock')}</span><b>Вход в комнату</b><small data-room-access-label>${state.roomClosed ? 'Закрыт' : 'Открыт'}</small></button>` : ''}
      </div>
      ${voiceRailMarkup(icon)}
      <footer><button id="sidebarProfile" class="sidebar-profile-button" type="button" title="Изменить профиль и аватар">${avatarMarkup({id:state.selfId,name:state.name,speaking:state.speaking,voiceLevel:state.voiceLevel,profile:localProfile()}, 'dock-avatar')}<div><b>${esc(state.name)}</b><small id="anduSelfSidebarStatus">${state.muted?'Без микрофона':state.speaking?'Говорит':'В сети'}</small></div></button><button id="channelMute" aria-label="Микрофон">${icon('mic')}</button><button id="settingsRail" aria-label="Настройки">${icon('settings')}</button></footer>
    </aside>
    <section class="room-app">
      <header class="room-header classic-call-header">
        <button id="workspaceNavigation" type="button" aria-label="Свернуть боковую панель" aria-expanded="true" aria-controls="workspaceChannels" title="Свернуть боковую панель"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg></button>
        <button id="mobileChannelsToggle" class="andu-mobile-header-button" aria-label="Открыть каналы" aria-controls="workspaceChannels" aria-expanded="false">${icon('menu')}</button>
        <div class="room-title-wrap">
          <div class="room-kicker"><span class="live-dot"></span> В ЭФИРЕ ${state.roomProtected ? `· ${icon('lock')} С ПАРОЛЕМ` : ''} ${state.selfId === state.roomOwnerId ? `· ${icon('crown')} ХОЗЯИН` : ''}</div>
          <button id="roomCenterHeader" title="Центр комнаты" class="room-emblem vx-room-tile vx-room-tile-l" style="${roomTileStyle({id:state.roomId,title:state.roomTitle})}" data-room-emblem aria-label="Открыть центр комнаты">${roomTileInner({emblem:state.roomEmblem,title:state.roomTitle,id:state.roomId})}</button>
          <div class="room-heading-line"><h2 title="${esc(state.roomTitle || state.roomId)}">${esc(state.roomTitle || state.roomId)}</h2><span id="roomClosedBadge" role="img" aria-label="Вход закрыт" title="Хозяин закрыл вход в комнату" ${state.roomClosed ? '' : 'hidden'}>${icon('lock')}</span></div>
          <button type="button" id="roomConnectionCopy" title="Диагностика связи" aria-haspopup="dialog" data-link="${connection.link}">${esc(connection.text)}</button>
          <p id="roomTopicLine" class="room-topic" title="${esc(state.roomTopic || '')}" ${state.roomTopic ? '' : 'hidden'}>${esc(state.roomTopic || '')}</p>
        </div>
        <div class="room-actions">${roomOptions()}
          ${studioControl()}
          <button id="roomPresenceToggle" aria-controls="serverMembers" class="room-presence-toggle" type="button" aria-pressed="${!state.chatOpen && !document.documentElement.classList.contains('vx-presence-collapsed')}" aria-label="Показать или скрыть статусы на сервере" title="Кто в сети на сервере">${icon('users')}</button>
          <button id="mobileMembersToggle" class="andu-mobile-header-button" aria-controls="serverMembers" aria-expanded="false" aria-label="Люди сервера">${icon('users')}</button>
          <button id="chatToggle" class="room-chat-toggle ${state.chatOpen?'active':''}" aria-label="Открыть чат комнаты" aria-expanded="${state.chatOpen}">${icon('chat')}<span data-chat-badge ${state.chatUnread?'':'hidden'}>${Math.min(99,state.chatUnread)}</span></button>
          <button id="copy" class="invite-button" aria-label="Пригласить в комнату">${icon('copy')}<span>${state.copied ? 'Ссылка скопирована' : 'Пригласить'}</span></button>
        </div>
      </header>
      <div id="versionBannerSlot">${versionMismatchBanner()}</div><div id="connectionBannerSlot">${iceBanner(summary)}</div>
      <div id="audioUnlockSlot">${audioUnlockBanner()}</div>
      <section class="room-content" tabindex="-1" aria-label="Разговор в комнате">
        <div class="v6-stage-heading"><div class="section-title"><div><span class="v615-live-dot" aria-hidden="true"></span><h1>В разговоре</h1><b aria-label="Количество участников">${list.length}</b></div><small id="roomUptime">${roomUptimeText()} в комнате</small></div><div class="stage-view-actions">${activeSpeakerRibbonMarkup()}${viewSwitch(state.roomView)}<button id="roomViewQuick" type="button" title="Выбрать вид комнаты" aria-label="Выбрать вид комнаты" aria-haspopup="dialog">${icon('users')}<span data-room-view-label>${roomViewName(state.roomView)}</span><span aria-hidden="true" class="vx-chevron">${icon('chevron')}</span></button></div></div>
        <div class="people-grid" data-count="${list.length}">${list.map(p => participantCard(p)).join('')}</div>
        <div class="live-field-host" data-live-field-host></div>
        <div class="stage-invite"><span>Ты первый в комнате</span><p>Отправь ссылку, чтобы начать разговор.</p><button id="stageInvite" type="button">Пригласить друзей</button></div>
      </section>
      <footer class="control-dock">
        ${callSummary(state.ptt)}
        <div class="main-controls" role="toolbar" aria-label="Управление звонком">
          <button id="mute" data-dock-group="voice" data-state="${state.muted ? 'off' : 'on'}" class="round-control ${state.muted ? 'danger' : ''} ${state.ptt ? 'ptt-active' : ''}" title="Микрофон" aria-label="${state.muted ? 'Включить микрофон' : 'Выключить микрофон'}" aria-pressed="${state.muted}">${icon(state.muted ? 'micOff' : 'mic')}<small>${state.ptt ? 'Зажми' : state.muted ? 'Выключен' : 'Микрофон'}</small></button>
          <button id="deafen" data-dock-group="voice" data-state="${state.deafened ? 'off' : 'on'}" class="round-control ${state.deafened ? 'danger' : ''}" title="Звук" aria-label="${state.deafened ? 'Вернуть звук' : 'Не слышать участников'}" aria-pressed="${state.deafened}">${icon(state.deafened ? 'volumeOff' : 'headphones')}<small>${state.deafened ? 'Звук выкл.' : 'Наушники'}</small></button>
          <button id="soundboard" data-dock-group="extra" class="round-control soundboard-control" title="Саундборд" aria-label="Открыть саундборд">${icon('music')}<small>Звуки</small></button>
          <button id="settings" data-dock-group="extra" class="round-control" title="Устройства, шумоподавление и проверка микрофона" aria-label="Настройки">${icon('settings')}<small>Настройки</small></button>
        </div>
        <button id="leave" class="leave-button" aria-label="Выйти из комнаты">${icon('leave')}<span>Выйти</span></button>
      </footer>
    </section>
    ${studioMarkup(true)}
    <aside id="serverMembers" class="andu-members server-presence-panel" aria-label="Люди сервера"><button id="closeMobileMembers" class="andu-mobile-close" aria-label="Закрыть участников"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button><section data-server-presence></section></aside>
    ${chatPanelMarkup()}
    <button id="anduMobileBackdrop" class="andu-mobile-backdrop" aria-label="Закрыть боковую панель"></button>
  </main>`;

  studio.mount(app.querySelector('.room-shell'),true);
  attachSliders(app.querySelector(".people-grid"));
  bindCallToolbar(app.querySelector('.main-controls'));
  refreshVoiceRail = bindVoiceRail(app.querySelector('.voice-rail'), state, {
    icon, canSpeak: canSpeakNow, toggleMic: () => setMuted(!state.muted),
    holdMic: down => { if (state.ptt && state.phase === 'room') setMuted(!down, {cue: 'ptt'}); },
    toggleSound: toggleDeafen, clearSolo: () => toggleVoiceSolo(), leave: leaveRoom
  });
  refreshVoiceRail();
  document.getElementById('copy')?.addEventListener('click', copyInvite);
  document.getElementById('watchTogetherButton')?.addEventListener('click', () => watchTogether.start());
  mountThemeSwitch();
  document.getElementById('copyServerRail')?.addEventListener('click', copyInvite);
  document.getElementById('roomServerRail')?.addEventListener('click', openRoomCenter);
  document.getElementById('roomMusic')?.addEventListener('click', () => collaborationFeatures.openMusic());
  document.getElementById('roomPresenceToggle')?.addEventListener('click', togglePeoplePanel);
  document.getElementById('roomCenterHeader')?.addEventListener('click', openRoomCenter);
  document.getElementById('roomConnectionCopy')?.addEventListener('click', () => openSettings('diagnostics'));
  document.getElementById('mainVoiceChannel')?.addEventListener('click', () => {
    setAnduMobilePanel('');
    document.querySelector('.room-content')?.focus({preventScroll:true});
  });
  document.getElementById('channelSettings')?.addEventListener('click', () => { setAnduMobilePanel(''); openSettings(); });
  document.getElementById('channelMute')?.addEventListener('click', () => !state.ptt && setMuted(!state.muted));
  document.getElementById('sidebarProfile')?.addEventListener('click', () => { setAnduMobilePanel(''); openAppearance('avatar'); });
  document.getElementById('dockProfile')?.addEventListener('click', () => openAppearance('avatar'));
  document.getElementById('mobileChannelsToggle')?.addEventListener('click', () => setAnduMobilePanel('channels'));
  document.getElementById('mobileMembersToggle')?.addEventListener('click', () => {
    if (matchMedia('(min-width:981px)').matches) document.getElementById('roomPresenceToggle')?.click();
    else setAnduMobilePanel('members');
  });
  document.getElementById('chatToggle')?.addEventListener('click', () => setAnduMobilePanel(state.chatOpen ? '' : 'chat'));
  document.getElementById('chatRail')?.addEventListener('click', () => setAnduMobilePanel(state.chatOpen ? '' : 'chat'));
  document.getElementById('closeMobileChannels')?.addEventListener('click', () => setAnduMobilePanel(''));
  document.getElementById('closeMobileMembers')?.addEventListener('click', () => setAnduMobilePanel(''));
  document.getElementById('anduMobileBackdrop')?.addEventListener('click', () => setAnduMobilePanel(''));
  wireChatPanel(document);
  document.getElementById('roomAccess')?.addEventListener('click', toggleRoomAccess);
  document.getElementById('roomViewQuick')?.addEventListener('click', openRoomView);
  document.getElementById('unlockAudio')?.addEventListener('click', unlockRemoteAudio);
  document.getElementById('mute')?.addEventListener('click', () => !state.ptt && setMuted(!state.muted));
  const muteButton = document.getElementById('mute');
  for (const button of [muteButton,document.getElementById('deafen')]) {
    button?.addEventListener('contextmenu', event => {
      event.preventDefault();
      openSettings('audio');
    });
  }
  muteButton?.addEventListener('pointerdown', event => {
    if (!state.ptt || event.button !== 0) return;
    pttPointerHeld = true;
    setMuted(false, {cue:'ptt'});
  });
  const releasePointerPtt = () => {
    if (!pttPointerHeld) return;
    pttPointerHeld = false;
    if (state.phase === 'room' && state.ptt && !pttKeyHeld && !state.muted) setMuted(true, {cue:'ptt'});
  };
  muteButton?.addEventListener('pointerup', releasePointerPtt);
  muteButton?.addEventListener('pointerleave', releasePointerPtt);
  muteButton?.addEventListener('pointercancel', releasePointerPtt);
  document.getElementById('deafen')?.addEventListener('click', toggleDeafen);
  document.getElementById('ptt')?.addEventListener('click', togglePtt);
  document.getElementById('soundboard')?.addEventListener('click', openSoundboard);
  wireQuickSoundDock();
  if (!state.customSoundsLoaded) loadCustomSounds().then(refreshQuickSoundDock);
  document.getElementById('appearance')?.addEventListener('click', openAppearance);
  document.getElementById('appearanceRail')?.addEventListener('click', () => { setAnduMobilePanel(''); openAppearance(); });
  document.getElementById('eventsRail')?.addEventListener('click', () => { setAnduMobilePanel(''); openRoomEvents(); });
  refreshRoomEventsBadge();
  document.getElementById('settings')?.addEventListener('click', openSettings);
  document.getElementById('settingsRail')?.addEventListener('click', () => { setAnduMobilePanel(''); openSettings(); });
  document.getElementById('shortcutsRail')?.addEventListener('click', openShortcuts);
  document.getElementById('leave')?.addEventListener('click', leaveRoom);
  collaborationFeatures.mountRoom(retainedStage);
  dockInfluence(app.querySelector(".main-controls"));
  serverPresence.mount();
  groupRoomNav(app.querySelector('.room-shell'),{
    openCommands:openCommandPalette,openPerson:(id,el)=>id===state.selfId?openAppearance('avatar'):participantInspector.open(id,el),
    ptt:togglePtt,view:setRoomView
  });
  callAccess(state,pttKeyHint);
  workspaceLayoutCleanup=mountWorkspaceLayout(app.querySelector('.room-shell'),{onSaveError:()=>showToast('Вид изменён, но браузер не разрешил сохранить его','warn',{key:'workspace-save'})});
  if (openChatPosition) restoreChatScroll(document.getElementById('voxChatList'), openChatPosition);
  document.getElementById('stageInvite')?.addEventListener('click',()=>document.getElementById('copy')?.click());
  applyDesign(state.design,state.roomDesign,true);
  mountLiveFieldIfNeeded();
  bindPeerControls();
  bindVersionRefresh();
  applyActiveSpeaker(true);
  syncDesktopRoomState();
  refreshChatBadge();
  if(entering)animateArrival(app.querySelectorAll('.v6-stage-heading,.person-card,.live-field'));
}

function mountLiveFieldIfNeeded() {
  const host = document.querySelector('[data-live-field-host]');
  // Room happenings live on the stage itself: in the field, or above the list views.
  if (state.phase === 'room') eventLine.attach(state.roomView === 'field' && host ? host : document.querySelector('.room-content'));
  if (state.phase !== 'room' || state.roomView !== 'field' || !host) { liveField.destroy(); return; }
  if (!liveField.active() || !host.querySelector('.live-field')) liveField.mount(host); else liveField.refresh();
}
function sortedParticipantList() {
  return [...state.participants.values()].sort((a,b) => {
    if (a.id === state.selfId) return -1; if (b.id === state.selfId) return 1;
    return a.name.localeCompare(b.name, 'ru');
  });
}
function bindPeerControls(root = document) {
  root.querySelectorAll?.('[data-peer-inspect]').forEach(el => el.addEventListener('click', () => participantInspector.open(el.dataset.peerInspect,el)));
  root.querySelectorAll?.('[data-volume]').forEach(slider => {
    const avatar = slider.closest('[data-peer-card]')?.querySelector('.avatar-wrap, .avatar, .peer-avatar, .avatar-v55');
    avatar?.addEventListener('wheel', event => {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const volume = Math.max(0, Math.min(200, Math.round(Number(slider.value) / 5) * 5 + (event.deltaY < 0 ? 5 : -5)));
      setVolume(slider.dataset.volume, volume, slider);
    }, {passive:false});
  });
  root.querySelectorAll?.('[data-volume]').forEach(el => {el.addEventListener('input', e => setVolume(e.target.dataset.volume, Number(e.target.value), e.target));el.addEventListener('dblclick',()=>setVolume(el.dataset.volume,100,el));el.title='100% — исходная громкость. Двойной щелчок — сброс.';});
  root.querySelectorAll?.('[data-peer-mute]').forEach(el => el.addEventListener('click', e => toggleRemoteMute(e.currentTarget.dataset.peerMute)));
  root.querySelectorAll?.('[data-peer-kick]').forEach(el => el.addEventListener('click', e => openKickConfirm(e.currentTarget.dataset.peerKick)));
  root.querySelectorAll?.('[data-edit-profile]').forEach(el => el.addEventListener('click', () => openAppearance('avatar')));
}
function createParticipantCardElement(peer) {
  const template = document.createElement('template');
  template.innerHTML = participantCard(peer).trim();
  return template.content.firstElementChild;
}
function refreshParticipantGrid() {
  window.dispatchEvent(new Event('veynelo-room-music'));
  if (state.phase !== 'room') return;
  clearMissingVoiceSolo();
  participantInspector.refresh();
  const list = sortedParticipantList();
  const roomCount=document.querySelector('#inlineServerRooms button.current small');
  const countText=list.length+' в разговоре';
  if(roomCount && roomCount.textContent!==countText) roomCount.textContent=countText;
  const grid = document.querySelector('.people-grid');
  if (!grid) return renderRoom();
  grid.dataset.count = String(list.length);
  const wanted = new Set(list.map(peer => String(peer.id)));
  grid.querySelectorAll(':scope > [data-peer-card]').forEach(card => {
    if (!wanted.has(String(card.dataset.peerCard || ''))) card.remove();
  });
  list.forEach((peer, index) => {
    const selector = `[data-peer-card="${CSS.escape(String(peer.id))}"]`;
    let card = grid.querySelector(`:scope > ${selector}`);
    const created = !card;
    if (!card) card = createParticipantCardElement(peer);
    if (!card) return;
    const currentAtIndex = grid.children[index] || null;
    if (card !== currentAtIndex) grid.insertBefore(card, currentAtIndex);
    if (created) {attachSliders(card);bindPeerControls(card);animateArrival([card]);}
    const activity = card.querySelector('[data-person-game]');
    const game = collaborationFeatures.activityMarkup(peer);
    if (activity && activity.innerHTML !== game) activity.innerHTML = game;
  });
  const sectionCount = document.querySelector('.section-title>div>b'); if (sectionCount) sectionCount.textContent = String(list.length);
  const overviewCount = document.querySelector('.room-overview .overview-card:first-child b'); if (overviewCount) overviewCount.innerHTML = `${list.length} <em>/ ${state.maxRoomSize}</em>`;
  refreshConnectionUi();
  refreshAnduSidePanels();
  liveField.refresh();
  collaborationFeatures.refreshScreenStage();
  applyActiveSpeaker(true);
  syncDesktopRoomState();
}

function iceBanner(summary) {
  // The link bar owns the retry action and status. Do not stack a second banner under it.
  if (!state.signalingOnline) return '';
  if (state.forceRelay) return '<div class="connection-banner warning"><b>Тест резервного соединения</b><span>Сейчас специально включён режим «только через сервер».</span></div>';
  if (state.iceMode === 'host-only') return '<div class="connection-banner warning"><b>Нужна настройка сети</b><span>Для разговоров через интернет серверу нужен встроенный STUN или TURN.</span></div>';
  // Normal TURN use belongs to the connection readout, not a second alert.
  return '';
}

function participantCard(p) {
  const self = p.id === state.selfId;
  const selfIsOwner = state.selfId === state.roomOwnerId;
  const owner = p.id === state.roomOwnerId;
  const link = state.peers.get(p.id);
  const cs = self ? 'local' : (link?.pc.connectionState || 'new');
  const subtitle = p.deafened ? 'Звук выключен' : p.muted ? 'Микрофон выключен' : speakingNow(p) ? 'Говорит сейчас' : self ? (owner ? 'Хозяин комнаты' : 'Это ты') : connectionSubtitle(link, cs);
  const route = self ? '' : routeBadge(link, cs);
  const badges = `${socialBadges(p)}${self ? '<small>ТЫ</small>' : ''}${owner ? '<small class="owner-tag">ХОЗЯИН</small>' : ''}${!self && (p.volume ?? 100) === 0 ? '<small class="quiet-tag">ТИХО У ТЕБЯ</small>' : ''}`;
  return `<article style="${inkStyle(p.name)}" data-peer-card="${esc(p.id)}" data-quality="${self ? 'local' : (link?.quality || 'checking')}" class="person-card ${p.social?.hand ? 'hand-raised' : ''} ${speakingNow(p) ? 'speaking' : ''} ${p.muted ? 'muted' : ''} ${owner ? 'owner' : ''} ${!self && (p.volume ?? 100) === 0 ? 'local-silenced' : ''}">
    <div class="person-top">
      <div class="avatar-wrap">${avatarMarkup(p)}<button class="vn-user-hit" type="button" ${self?'data-edit-profile':'data-peer-inspect="'+esc(p.id)+'"'} aria-label="${self?'Мой профиль':'Карточка · '+esc(p.name)}" aria-haspopup="dialog"></button><span class="mic-state ${p.muted ? 'off' : ''}">${p.muted ? icon('micOff') : icon('mic')}</span>${owner ? `<span class="owner-crown">${icon('crown')}</span>` : ''}</div>
      <div class="person-copy"><div class="person-name"><b class="vn-user-title" title="${esc(p.name)}">${esc(p.name)}</b>${badges}</div><div class="person-state" data-peer-state="${p.id}">${esc(subtitle)}</div><span data-person-game>${collaborationFeatures.activityMarkup(p)}</span><veynelo-profile-music compact peer="${esc(p.id)}"></veynelo-profile-music></div>
      ${route}
    </div>
    ${self ? `<button class="vn-card-profile" type="button" data-edit-profile>${icon('profile')}Мой профиль</button>` : `<div class="volume-row"><span>${icon('headphones')}</span><input data-volume="${p.id}" type="range" min="0" max="200" value="${p.volume ?? 100}" aria-label="Громкость ${esc(p.name)}"><b>${p.volume ?? 100}%</b><button class="peer-inspect" data-peer-inspect="${p.id}" type="button" aria-label="Настройки участника ${esc(p.name)}" title="Настройки участника" aria-haspopup="dialog">${icon('more')}</button></div>`}
  </article>`;
}

function connectionSubtitle(link, cs) {
  if (cs === 'connected') return link?.rttMs ? `Подключён · ${link.rttMs} мс` : 'Подключён';
  if (cs === 'failed') return 'Восстанавливаем связь…';
  if (cs === 'disconnected') return 'Связь прервалась…';
  if (cs === 'connecting') return 'Подключаем…';
  return 'Подключаем…';
}
function qualityDots(link) {
  const quality = link?.quality || 'checking';
  const label = quality === 'good' ? 'Хорошая связь' : quality === 'fair' ? 'Средняя связь' : quality === 'poor' ? 'Слабая связь' : 'Проверяем связь';
  return `<span class="quality-dots ${quality}" title="${label}"><i></i><i></i><i></i></span>`;
}
function routeBadge(link, cs) {
  if (cs !== 'connected') return '<div class="peer-badges"><span class="route-badge pending">•••</span></div>';
  const route = link?.route === 'turn'
    ? '<span class="route-badge backup">РЕЗЕРВ</span>'
    : link?.route === 'direct'
      ? '<span class="route-badge direct">НАПРЯМУЮ</span>'
      : '<span class="route-badge pending">СВЯЗЬ</span>';
  return `<div class="peer-badges">${route}${qualityDots(link)}</div>`;
}

function callHeaderStatus(summary, target) {
  if (!state.signalingOnline) return {link:'wait', text:signalStatus()};
  if (!target) return {link:'wait', text:'Ожидание участников'};
  if (summary.connected !== target) return {link:'busy', text:`Подключаем ${summary.connected}/${target}`};
  if ([...state.peers.values()].some(l => l.quality === 'poor')) return {link:'weak', text:'Связь слабая'};
  return {link:'good', text:summary.turn>0?(summary.direct?'Связь · P2P и TURN':'Связь · через TURN'):summary.direct?'Связь · напрямую':'Связь установлена'};
}
function refreshConnectionUi() {
  if (state.phase !== 'room') return;
  studio.health();
  refreshVoiceRail?.();
  const summary = connectionSummary();
  const target = Math.max(0, state.participants.size - 1);
  const mode = connectionModeLabel(summary, target);
  const overview = document.getElementById('connectionOverview');
  if (overview) {
    overview.classList.remove('idle','wait','backup','direct');
    overview.classList.add(mode.tone);
    const title = overview.querySelector('b'); if (title) title.textContent = mode.title;
    const copy = overview.querySelector('small'); if (copy) copy.textContent = mode.copy;
  }
  const roomCopy = document.getElementById('roomConnectionCopy');
  if (roomCopy) {
    const {link, text} = callHeaderStatus(summary, target);
    if (roomCopy.textContent !== text) roomCopy.textContent = text;
    if (roomCopy.dataset.link !== link) roomCopy.dataset.link = link;
    roomCopy.title='Диагностика · '+roomRoute(true).detail;
  }
  const banner = document.getElementById('connectionBannerSlot');
  if (banner && !banner.querySelector('.link-bar')) banner.innerHTML = iceBanner(summary);
}
function refreshPeerTelemetry(peerId) {
  if (state.phase !== 'room') return;
  const p = participant(peerId);
  const link = state.peers.get(peerId);
  const card = document.querySelector(`[data-peer-card="${CSS.escape(String(peerId || ''))}"]`);
  if (card && p) {
    const cs = link?.pc?.connectionState || 'new';
    card.dataset.quality = link?.quality || 'checking';
    const existing = card.querySelector('.peer-badges');
    if (existing) {
      const box = document.createElement('div'); box.innerHTML = routeBadge(link, cs);
      existing.replaceWith(box.firstElementChild);
    }
    const stateLine = card.querySelector('[data-peer-state]');
    if (stateLine && !p.muted && !speakingNow(p)) stateLine.textContent = connectionSubtitle(link, cs);
  }
  refreshConnectionUi();
}
// Visible speaking = sender's detector OR the audio this device is actually receiving.
function speakingNow(p) { return Boolean(p && !p.muted && (p.speaking || p.meterSpeaking)); }
// 12.0 voice: loss protection in the offer/answer, evening out other people's loudness, left/right by the place on
// the field, «плохая связь».
const autoLevel = createAutoLevel(), linkWatch = createLinkWatch(), voiceOutApplied = new Map();
const BIG_ROOM = 7;   // from this many people on, silence is not sent (DTX): 11 outgoing streams of silence would be pure waste
const voiceSdpOptions = () => ({fec: localStorage.getItem('voxora-fec') !== '0', dtx: state.audioQuality === 'economy' || state.participants.size >= BIG_ROOM, ptime: 20, maxBitrate: audioBitrateTarget()});
const latencyModeLabel = () => state.latencyMode === 'stable' ? 'Стабильная' : state.latencyMode === 'balanced' ? 'Сбалансированная' : 'Минимальная';
const connectionModeLabelText = () => state.connectionMode === 'relay' ? 'TURN (через сервер)' : state.connectionMode === 'direct-prefer' ? 'Приоритет прямой P2P' : 'Авто (P2P + сервер)';
const effectiveIcePolicy = link => (state.forceRelay || state.connectionMode === 'relay' || (state.connectionMode === 'auto' && state.turnConfigured && link?.preferRelay)) ? 'relay' : 'all';
function voiceOut(peerId) {
  const base = state.voiceSoloId && state.voiceSoloId !== peerId ? 0 : (participant(peerId)?.volume ?? 100);
  const percent = allowedPercent(effectiveVolume(base, autoLevel.gain(peerId), state.levelPeers), {canSpeak: participant(peerId)?.canSpeak, owner: peerId === state.roomOwnerId});
  return {percent: percent * (state.outputVoiceLevel / 100)};
}
function applyVoiceOutput(peerId) {
  const audio = state.audios.get(peerId); if (!audio) return;
  const out = voiceOut(peerId); voiceOutApplied.set(peerId, out);
  updateVoiceVolume(audio, out.percent).catch(() => {});
}
function refreshVoiceOutputs(force = false) {
  for (const id of state.audios.keys()) {
    const out = voiceOut(id), was = voiceOutApplied.get(id);
    if (force || !was || Math.abs(was.percent - out.percent) >= Math.max(3, was.percent * .04)) applyVoiceOutput(id);
  }
  for (const id of [...voiceOutApplied.keys()]) if (!state.audios.has(id)) { voiceOutApplied.delete(id); autoLevel.forget(id); }
}
setInterval(() => { if (state.phase === 'room' && state.levelPeers) refreshVoiceOutputs(); }, 400);
function announceLinks() {
  if (state.phase !== 'room') return;
  const links = [...state.peers].filter(([, l]) => l.pc?.connectionState === 'connected').map(([id, l]) => ({id, quality: l.quality}));
  for (const note of linkWatch.update(Date.now(), links)) {
    if (note.kind === 'self') showToast('Похоже, у тебя плохая связь: голоса могут прерываться. Проверь Wi‑Fi или кабель.', 'warn');
    else { const p = participant(note.id); if (p) showToast(`У ${p.name} плохая связь — голос может прерываться`, 'warn'); }
  }
}
function applyMeteredVoice(peerId, level, speaking, rms = 0) {
  if (state.phase !== 'room' || peerId === state.selfId) return;
  const p = participant(peerId); if (!p) return;
  if (state.levelPeers) autoLevel.sample(peerId, {rms, speaking: Boolean(speaking), now: performance.now()});
  const was = speakingNow(p);
  p.meterSpeaking = Boolean(speaking);
  updateAvatarVoiceLevel(peerId, speakingNow(p) ? level : 0);
  if (was !== speakingNow(p)) refreshSpeakingUi(peerId);
}
function refreshSpeakingUi(peerId) {
  const p = participant(peerId); if (!p) return;
  const safe = CSS.escape(String(peerId || ''));
  const speaking = speakingNow(p);
  if (peerId === state.selfId) document.documentElement.toggleAttribute('data-self-speaking', speaking && !p.muted);
  document.querySelectorAll(`[data-avatar-peer="${safe}"]`).forEach(el => { el.classList.toggle('is-speaking', speaking); el.classList.toggle('is-muted', Boolean(p.muted)); });
  const card = document.querySelector(`[data-peer-card="${safe}"]`);
  if (card) {
    card.classList.toggle('speaking', speaking);
    card.classList.toggle('muted', Boolean(p.muted));
    const line = card.querySelector('[data-peer-state]');
    if (line) {
      const self = p.id === state.selfId;
      const owner = p.id === state.roomOwnerId;
      const link = state.peers.get(p.id);
      const cs = self ? 'local' : (link?.pc?.connectionState || 'new');
      line.textContent = p.deafened ? 'Звук выключен' : p.muted ? 'Микрофон выключен' : speaking ? 'Говорит сейчас' : self ? (owner ? 'Хозяин комнаты' : 'Это ты') : connectionSubtitle(link, cs);
    }
    const micState = card.querySelector('.mic-state');
    if (micState) {
      micState.classList.toggle('off', Boolean(p.muted));
      micState.innerHTML = p.muted ? icon('micOff') : icon('mic');
    }
    if (p.id === state.selfId) {
      const selfLine = card.querySelector('.self-line b');
      if (selfLine) selfLine.textContent = p.muted ? 'Микрофон сейчас не передаётся' : 'Твой микрофон передаётся участникам комнаты';
    }
  }
  if (p.id === state.selfId) {
    const dock = document.querySelector('.self-profile>div>span');
    if (dock) dock.textContent = state.muted ? 'Микрофон выключен' : state.speaking ? 'Ты говоришь' : 'Готов к разговору';
    const mic = document.getElementById('microphoneOverview');
    if (mic) {
      const title = mic.querySelector('b'), copy = mic.querySelector('small');
      if (title) title.textContent = state.ptt ? 'Push-to-Talk' : state.muted ? 'Выключен' : 'Активен';
      if (copy) copy.textContent = state.ptt ? 'зажми пробел' : state.muted ? 'нажми M' : state.speaking ? 'ты говоришь' : 'готов к разговору';
    }
  }
  refreshAnduSidePanels();
  liveField.refresh();
  applyActiveSpeaker();
}


function refreshSignalingUi() {
  if (state.phase !== 'room') return;
  const footer = document.querySelector('.side-footer small');
  if (footer) footer.textContent = state.signalingOnline ? 'Сервер на связи' : state.signalingPaused ? 'Сервер недоступен' : 'Возвращаем связь';
  const chip = document.querySelector('.room-actions .status-chip');
  if (chip) {
    chip.classList.toggle('online', state.signalingOnline);
    chip.classList.toggle('offline', !state.signalingOnline);
    chip.innerHTML = `<i></i>${state.signalingOnline ? 'Сервер на связи' : state.signalingPaused ? 'Сервер недоступен' : 'Переподключение'}`;
  }
  refreshConnectionUi();
  refreshAnduSidePanels();
}
function syncSoundButton(button) {
  const next = state.deafened ? 'off' : 'on';
  if (button.dataset.state !== next) {
    button.dataset.state = next;
    button.querySelector('svg').outerHTML = icon(state.deafened ? 'volumeOff' : 'headphones');
  }
  button.classList.toggle('danger', state.deafened);
  button.setAttribute('aria-pressed', String(state.deafened));
  button.setAttribute('aria-label', state.deafened ? 'Вернуть звук' : 'Не слышать участников');
  button.querySelector('small').textContent = state.deafened ? 'Звук выкл.' : 'Наушники';
}
function refreshDeafenUi() {
  if (state.phase !== 'room') return;
  refreshVoiceRail?.();
  callAccess(state,pttKeyHint);
  const button = document.getElementById('deafen');
  if (button) syncSoundButton(button);
  refreshAudioUnlockUi();
}
function refreshPttUi() {
  studio.refresh();
  // The switch itself also lives in the settings opened from the lobby; the rest below is room-only.
  const button = document.getElementById('ptt');
  if (button) {
    button.classList.toggle('active', state.ptt);
    button.setAttribute('aria-pressed', String(state.ptt));
    const label = button.querySelector('small'); if (label) label.textContent = state.ptt ? 'Включено' : 'Выключено';
  }
  if (state.phase !== 'room') return;
  refreshLocalControlUi();
}
function refreshLocalControlUi() {
  if (state.phase !== 'room') return;
  refreshVoiceRail?.();
  callAccess(state,pttKeyHint);
  refreshAudioDeviceUi();
  const mute = document.getElementById('mute');
  if (mute) {
    mute.classList.toggle('danger', state.muted);
    mute.classList.toggle('ptt-active', state.ptt);
    mute.setAttribute('aria-pressed', String(state.muted));
    mute.setAttribute('aria-label', state.muted ? 'Включить микрофон' : 'Выключить микрофон');
    // States of the button: on, off, locked (a «только слушать» room: the word is not given yet).
    const locked = !canSpeakNow();
    const next = locked ? 'locked' : state.muted ? 'off' : 'on';
    if (mute.dataset.state !== next) {
      mute.dataset.state = next;
      mute.querySelector('svg').outerHTML = icon(locked || state.muted ? 'micOff' : 'mic');
    }
    mute.classList.toggle('is-locked', locked);
    mute.title = locked ? 'Хозяин комнаты ещё не дал тебе слово — подними руку' : state.ptt ? `Говорить по нажатию: удерживай ${pttKeyHint()} или эту кнопку` : 'Микрофон';
    const label = mute.querySelector('small'); if (label) label.textContent = locked ? 'Слушаю' : state.ptt ? 'Зажми' : state.muted ? 'Выключен' : 'Микрофон';
  }
  const deafen = document.getElementById('deafen');
  if (deafen) syncSoundButton(deafen);
  const self = participant(state.selfId);
  if (self) refreshSpeakingUi(state.selfId);
}



async function openMicrophone(deviceId = state.selectedMic, {signal, fallback = true} = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Браузер не поддерживает доступ к микрофону');
  }
  const acquire = async (id) => {
    const raw=await navigator.mediaDevices.getUserMedia({audio:{...audioConstraints(id),noiseSuppression:false},video:false});
    const processed = await processMicrophone(raw,{enabled:state.noiseSuppression,gateMode:localStorage.getItem('voxora-noise-gate')||'balanced',clickGuard:state.clickGuard,voiceLevel:state.inputVoiceLevel,signal});
    processed.voxoraProcessing?.setLevel?.(state.inputVoiceLevel);
    return processed;
  };
  try {
    return await acquire(deviceId);
  } catch (error) {
    if(signal?.aborted)throw error;
    const canFallback = fallback && Boolean(deviceId) && ['NotFoundError','OverconstrainedError','DevicesNotFoundError'].includes(String(error?.name || ''));
    if (!canFallback) throw error;
    const stream = await acquire('');
    if (deviceId !== 'default') stream.voxoraFallbackMic = deviceId;
    return stream;
  }
}

function audioConstraints(deviceId = state.selectedMic) {
  return {
    deviceId: deviceId ? {exact: deviceId} : undefined,
    echoCancellation: state.echoCancellation,
    noiseSuppression: state.noiseSuppression,
    autoGainControl: state.autoGainControl,
    channelCount: 1,
    sampleRate: 48000
  };
}

// May I unmute? Not in a «только слушать» room until the owner gives the word.
const canSpeakNow = () => state.selfId === state.roomOwnerId || participant(state.selfId)?.canSpeak !== false;
function applyLocalSpeakPermission(allow) {
  if (typeof allow !== 'boolean') return;
  const self = participant(state.selfId);
  if (self) self.canSpeak = allow;
  if (!allow) {
    if (state.localTrack) state.localTrack.enabled = false;
    setMuted(true, {cue:false});
  }
  refreshLocalControlUi();
}
function refreshRoomTopicUi() {
  const line = document.getElementById('roomTopicLine'); if (!line) return;
  line.textContent = state.roomTopic || ''; line.hidden = !state.roomTopic; line.title = state.roomTopic || '';
}
function applyRoomMeta(room) {
  if(room?.createdAt)state.roomCreatedAt=Number(room.createdAt);
  if (!room || typeof room !== 'object') return;
  state.roomOwnerId = String(room.ownerPeerId || '');
  state.roomClosed = Boolean(room.closed);
  if ('listed' in room) state.roomListed = room.listed !== false;
  if ('soundboardPolicy' in room) state.roomSoundboardPolicy = room.soundboardPolicy === 'owner' ? 'owner' : 'everyone';
  if (room.title) state.roomTitle = String(room.title).slice(0, 48);
  // 12.0: «о чём сейчас», a people limit of this room, «только слушать» for newcomers.
  if ('topic' in room) state.roomTopic = String(room.topic || '').slice(0, 120);
  if ('limit' in room) state.roomLimit = Number(room.limit) || state.maxRoomSize || 6;
  if ('listenOnly' in room) { const was = state.roomListenOnly; state.roomListenOnly = Boolean(room.listenOnly); if (was && !state.roomListenOnly) for (const [id, peer] of state.participants) if (peer.canSpeak === false) state.participants.set(id, {...peer, canSpeak: true}); }
  refreshRoomTopicUi();
  state.roomMood = safeChoice(room.mood, ROOM_MOODS, state.roomMood || 'aurora');
  state.roomEmblem = normalizeRoomMark(room.emblem ?? state.roomEmblem);
  state.roomDesign=normalizeRoomDesign(room.design);
  applyDesign(state.design,state.roomDesign,state.phase==='room');
  document.documentElement.dataset.roomMood = state.roomMood;
  if (state.phase === 'room') document.documentElement.dataset.scene = state.roomMood;
  for (const [id, peer] of state.participants) {
    state.participants.set(id, {...peer, role: id === state.roomOwnerId ? 'owner' : 'member'});
  }
}

function applyJoinData(joined) {
  preferredOrigin = joined.preferredOrigin;
  const reconnecting = state.phase === 'room';
  state.voiceSoloId = '';
  if (state.selfId && state.selfId !== joined.peer.id) collaborationFeatures.stopScreen(false);
  if(state.selfId!==joined.peer.id){state.customSounds=[];state.customSoundsLoaded=false;state.customSoundBuffers.clear();activeSoundboardClose?.();}
  signalQueues.clear();
  state.peerRebuilds.clear();
  state.peerHardRecovery.clear();
  resetIceRefresh();
  voiceStateSender.reset();
  state.selfId = joined.peer.id;
  if (joined.version) state.serverVersion = String(joined.version);
  state.token = joined.token;
  state.eventToken = joined.eventToken || joined.token;
  state.iceServers = [];
  applyIceServers(joined);
  state.iceMode = joined.iceMode || 'host-only';
  state.builtinStun = Boolean(joined.builtinStun);
  state.roomProtected = Boolean(joined.roomProtected);
  state.maxRoomSize = joined.maxRoomSize || 6;
  state.afkRule = joined.afk && joined.afk.minutes > 0 ? joined.afk : null;
  if (joined.peer.canSpeak === false) {
    state.muted = true;
    state.speaking = false;
    state.voiceLevel = 0;
    setTimeout(() => {
      if (state.phase === 'room' && state.selfId === joined.peer.id && !canSpeakNow()) {
        showToast('В этой комнате новые участники сначала слушают. Подними руку — хозяин даст слово.', 'neutral', {key: 'listen-only', duration: 9000});
      }
    }, 600);
  }
  restoreRoomHistory(joined.chat || [],reconnecting);
  state.chatPinnedId = String(joined.pinnedId || '');
  queueMicrotask(() => watchTogether.sync(joined.watch || null));
  state.chatNewBelow = 0;
  if (!reconnecting) {
    state.chatReplyTo = null; state.chatEditingId = ''; state.chatDraftBeforeEdit = '';
    state.chatDraft = loadRoomDraft(joined.room?.id || state.roomId);
  } else if (state.chatEditingId && !state.chatMessages.some(m => m.id === state.chatEditingId && m.peerId === state.selfId)) {
    state.chatDraft = state.chatDraftBeforeEdit;
    state.chatEditingId = '';
    state.chatDraftBeforeEdit = '';
  }
  state.chatTypers.clear();
  applyRoomMeta(joined.room);
  state.participants.clear();
  for (const id of [...state.peers.keys()]) closePeer(id);
  state.pendingCandidates.clear();
  state.participants.set(joined.peer.id, {...joined.peer, profile: normalizeProfile(joined.peer.profile, true), volume: 100, previousVolume: 100});
  (joined.peers || []).forEach(p => state.participants.set(p.id, withLocalPrefs({...p, profile: normalizeProfile(p.profile, false)})));
  const local=state.participants.get(state.selfId);if(local)Object.assign(local,{muted:state.muted,deafened:state.deafened,speaking:state.speaking,voiceLevel:state.voiceLevel});
  if(state.localTrack)state.localTrack.enabled=!state.muted;
  applyRoomMeta(joined.room);
  rememberSession(state);
}

function touchSignalingHeartbeat() {
  state.lastSignalingHeartbeatAt = Date.now();
}
function signalingHeartbeatStale(maxAge = 65_000) {
  return Boolean(state.signalingOnline && state.lastSignalingHeartbeatAt && (Date.now() - state.lastSignalingHeartbeatAt > maxAge));
}
async function recoverStaleSignaling(reason = 'heartbeat') {
  if (state.phase !== 'room' || document.hidden || !navigator.onLine || !signalingHeartbeatStale()) return;
  recordSessionMetric('signalingStaleRecoveries');
  state.signalingHadError = true;
  state.signalingOnline = false;
  try { state.eventSource?.close(); } catch {}
  state.eventSource = null;
  refreshSignalingUi();
  scheduleSignalingRecovery(80);
}

function clearSignalingRecovery(resetAttempt = false) {
  if (state.signalingRecoveryTimer) clearTimeout(state.signalingRecoveryTimer);
  state.signalingRecoveryTimer = null;
  if (resetAttempt) { state.signalingRecoveryAttempt = 0; state.signalingPaused = false; }
}
function retrySignalingNow() {
  if (state.phase !== 'room' || state.signalingOnline || state.signalingRecovery || state.eventSource) return;
  clearSignalingRecovery(true);
  scheduleSignalingRecovery(80);
  refreshSignalingUi();
}
function scheduleSignalingRecovery(delay = null) {
  if (state.phase !== 'room' || state.signalingOnline || state.eventSource || state.signalingRecoveryTimer || state.signalingRecovery || !navigator.onLine) return;
  if (state.signalingRecoveryAttempt >= MAX_RECOVERY_ATTEMPTS) {
    state.signalingPaused = true;
    refreshSignalingUi();
    return;
  }
  const wait = Number.isFinite(delay) ? Math.max(60, delay) : signalingRecoveryDelay(state.signalingRecoveryAttempt);
  state.signalingRecoveryTimer = setTimeout(() => {
    state.signalingRecoveryTimer = null;
    if (!navigator.onLine) return;
    state.signalingRecoveryAttempt++;
    recoverSignalingSession().catch(() => scheduleSignalingRecovery());
  }, wait);
}

async function recoverSignalingSession() {
  if (state.phase !== 'room' || state.signalingOnline || state.signalingRecovery) return;
  const recovery = {};
  state.signalingRecovery = recovery;
  const current = () => state.phase === 'room' && state.signalingRecovery === recovery;
  try {
    try {
      const resumed = await api('/api/resume', auth(), {signal: AbortSignal.timeout(8000)});
      if (!current()) return;
      state.eventToken = resumed.eventToken || state.eventToken;
      if (resumed.version) state.serverVersion = String(resumed.version);
      applyIceServers(resumed);
      state.builtinStun = Boolean(resumed.builtinStun);
      applyRoomMeta(resumed.room);
      restoreRoomHistory(resumed.chat,true);
      applyLocalSpeakPermission(resumed.selfCanSpeak ?? resumed.peer?.canSpeak);
      openEvents();
      return;
    } catch (error) {
      if (!current()) return;
      if (error?.status !== 401) throw error;
    }

    try {
      const joined = await api('/api/join', {memberKey: channelsUi.memberKey(), roomId: state.roomId, recover:true, expectedCreatedAt:state.roomCreatedAt, roomTitle: state.roomTitle || state.roomId, roomMood: state.roomMood, roomEmblem: state.roomEmblem, name: state.name, password: state.roomPassword, profile: localProfile(), listed:state.roomListed, muted:state.muted, deafened:state.deafened}, {signal: AbortSignal.timeout(8000)});
      if (!current()) {
        void releaseCancelledJoin(joined);
        return;
      }
      applyJoinData(joined);
      openEvents();
      renderRoom();
    } catch (error) {
      if (!current()) return;
      if(error?.status===410){handleRoomDeleted({roomId:state.roomId});return;}
      if (error?.status === 403 && state.roomProtected) {
        state.roomPassword = '';
        handleRecoveryNeedsPassword();
        return;
      }
      throw error;
    }
  } finally {
    if (state.signalingRecovery === recovery) state.signalingRecovery = null;
  }
}

async function syncRoomState(remotePeers) {
  const token = state.token;
  const current = () => state.phase === 'room' && state.token === token;
  const wanted = new Set((remotePeers || []).map(p => p.id));
  for (const p of remotePeers || []) {
    const previous = participant(p.id);
    state.participants.set(p.id, previous ? {...p, profile: normalizeProfile(p.profile, false), volume: previous.volume ?? 100, previousVolume: previous.previousVolume ?? 100} : withLocalPrefs({...p, profile: normalizeProfile(p.profile, false)}));
    if(p.id===state.selfId)Object.assign(state.participants.get(p.id),{muted:state.muted,speaking:state.speaking,voiceLevel:state.voiceLevel});
    else state.participants.get(p.id).voiceUpdatedAt=performance.now();
  }
  for (const p of [...state.participants.values()]) {
    if (p.id !== state.selfId && !wanted.has(p.id)) {
      signalQueues.discard(p.id);
      state.peerRebuilds.delete(p.id);
      closePeer(p.id);
      state.participants.delete(p.id);
    }
  }
  clearMissingVoiceSolo();
  renderRoom();
  for (const p of remotePeers || []) {
    if (!current()) return;
    if (!state.participants.has(p.id)) continue;
    try { await ensurePeer(p); } catch (error) { if (current()) console.error('peer sync failed', error); }
  }
  if (current()) refreshAudioBitrate();
}


function joinProgressMarkup(){
  if(!currentJoinAttempt?.active)return state.joinNotice?`<p class="join-notice" role="status">${esc(state.joinNotice)}</p>`:'';
  const network=currentJoinAttempt.stage==='server';
  return `<section class="join-progress" aria-label="Ход подключения"><ol><li ${!network?'aria-current="step"':''}><span>${network?'✓':'1'}</span>Микрофон</li><li ${network?'aria-current="step"':''}><span>2</span>Сервер</li><li><span>3</span>Люди</li></ol><p role="status">${network?'Ждём ответ сервера…':'Разреши доступ к микрофону в системном запросе.'}</p><button id="cancelJoin" type="button">Отменить подключение</button></section>`;
}
function releaseCancelledJoin(joined) {
  return releaseJoinSession(joined?.peer?.id, joined?.token);
}
function enterJoinedRoom(joined) {
  applyJoinData(joined);
  state.inviteToken = ''; state.linkInvite = ''; state.linkDraft = ''; state.lobbyRoomIntent = 'join';
  try { localStorage.setItem('voxora-name', state.name); localStorage.setItem('voxora-first-run-v2', '1'); } catch {}
  rememberRoom(state.roomId);
  ensureUiAudio();
  history.pushState({}, '', `/room/${encodeURIComponent(state.roomId)}${state.forceRelay ? '?forceRelay=1' : ''}`);
  if (state.localTrack?.readyState === 'live') startVad(state.localTrack);
  state.phase = 'room';
  try { const saved = viewFor(readViews(localStorage.getItem(VIEWS_KEY)), state.roomId, ROOM_VIEW_MODES, state.roomView); if (saved !== state.roomView) { state.roomView = saved; state.compactRoom = saved === 'compact'; document.documentElement.dataset.roomView = saved; document.documentElement.classList.toggle('compact-room', saved === 'compact'); } } catch {}
  state.roomJoinedAt = Date.now();
  resetSessionMetrics();
  startRoomTicker();
  scheduleTelemetryLoop(1200);
  document.title = `VEYNELO · ${state.roomTitle || state.roomId}`;
  openEvents();
  renderRoom();
  markScreenEnter();
  requestRoomWakeLock();
  setTimeout(() => { try { showIosTipsOnce(); } catch {} }, 2500);
  playUiTone('connected');
}

async function joinRoom() {
  if (state.phase === 'joining') return;
  if (state.eventSounds) ensureUiAudio();
  const cleanName = state.name.trim().slice(0,28);
  const requestedRoomTitle = String(state.roomTitle || state.roomId || '').normalize('NFKC').replace(/\s+/g,' ').trim().slice(0,48);
  const cleanRoom = normalizeRoom(state.roomId);
  if (!cleanName) { state.error = 'Напиши ник'; return renderLobby(); }
  if (!cleanRoom) { state.error = 'Укажи комнату'; return renderLobby(); }
  if (!window.isSecureContext && !isLocalAddress()) { state.error = 'Открой VEYNELO по HTTPS — браузер блокирует микрофон на обычном HTTP.'; return renderLobby(); }
  // Freeze the submitted values before microphone permission or network awaits.
  const pasted = state.lobbyRoomIntent === 'address';
  const invitation = pasted ? state.linkInvite : cleanRoom === normalizeRoom(roomFromPath()) ? state.inviteToken : '';
  const joinRequest={memberKey:channelsUi.memberKey(),invite:invitation||undefined,requireExisting:pasted || Boolean(state.lobbySelectedRoom),roomId:cleanRoom,roomTitle:requestedRoomTitle||cleanRoom,roomMood:state.roomScene,roomEmblem:state.roomEmblem,name:cleanName,password:state.roomPassword,profile:localProfile(),listed:state.roomListed,muted:state.muted,deafened:state.deafened};
  let joined=null,applied=false,listenOnlyFallback=false;
  const attempt=createJoinAttempt({onStage:()=>{
    const slot=document.getElementById('joinProgress');if(slot){const focused=document.activeElement?.id==='cancelJoin';slot.innerHTML=joinProgressMarkup();const cancel=slot.querySelector('#cancelJoin');cancel?.addEventListener('click',()=>attempt.cancel());if(focused)cancel?.focus({preventScroll:true});}
  },onCancel:(reason,stage)=>{
    if(currentJoinAttempt!==attempt)return;
    currentJoinAttempt=null;cleanupMedia();state.phase='lobby';state.lobbyConnectOpen=true;
    state.error=reason==='timeout'?(stage==='microphone'?'Не удалось дождаться микрофона. Проверь системный запрос и попробуй снова.':'Сервер долго не отвечает. Проверь соединение и попробуй снова.'):'';
    state.joinNotice=reason==='timeout'?'':stage==='microphone'?'Вход отменён. Если запрос доступа к микрофону ещё открыт, закрой его.':'Вход отменён. Можно повторить попытку или выбрать другую комнату.';
    renderLobby();document.getElementById('join')?.focus({preventScroll:true});
  }});
  const isCurrent=()=>currentJoinAttempt===attempt&&attempt.active;
  currentJoinAttempt=attempt;
  state.phase = 'joining'; state.error = '';state.joinNotice=''; state.name = cleanName; state.roomId = cleanRoom; state.roomTitle = requestedRoomTitle || cleanRoom;renderLobby();attempt.advance('microphone');
  document.getElementById('cancelJoin')?.focus({preventScroll:true});
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      listenOnlyFallback = true;
      state.stream = null;
      state.localTrack = null;
    } else if (!state.stream || !state.localTrack || state.localTrack.readyState !== 'live') {
      try {
        const stream=await openMicrophone(state.selectedMic,{signal:attempt.signal});
        if(!isCurrent()){stream.getTracks().forEach(track=>track.stop());return;}
        state.stream = stream;
        state.localTrack = state.stream.getAudioTracks()[0];
        if (state.localTrack && 'contentHint' in state.localTrack) state.localTrack.contentHint = 'speech';
        attachMicrophoneLifecycle(state.localTrack);
      } catch (micError) {
        if (!isCurrent() || micError?.name === 'AbortError') throw micError;
        if (micError instanceof DOMException || /^(NotAllowed|Security|PermissionDenied|NotFound|DevicesNotFound|NotReadable|TrackStart|Overconstrained|ConstraintNotSatisfied)Error$/.test(micError?.name || '')) {
          listenOnlyFallback = true;
          state.stream = null;
          state.localTrack = null;
        } else {
          throw micError;
        }
      }
    }
    if (listenOnlyFallback || onFallbackMicrophone() || state.ptt || state.deafened) {
      if (state.deafened && (listenOnlyFallback || onFallbackMicrophone())) state.mutedBeforeDeafen = true;
      state.muted = true;
      joinRequest.muted = true;
    }
    stopLobbyMeter(true);
    try { await refreshDevices(); } catch {}
    if(!isCurrent())return;
    attempt.advance('server');
    // Keep observing the response after cancellation so an issued peer can leave.
    joined = await observeJoinResult(api('/api/join', joinRequest), isCurrent, releaseCancelledJoin);
    if (!joined) return;
    if (!isCurrent()) { void releaseCancelledJoin(joined); return; }
    applied=true;
    enterJoinedRoom(joined);
    attempt.finish();currentJoinAttempt=null;
    if (listenOnlyFallback) showToast('Вошли без микрофона (режим слушателя)', 'neutral', {key: 'microphone'});
    else if (onFallbackMicrophone()) showToast(FALLBACK_MIC_COPY + ' Передача голоса выключена.', 'warn', {key:'microphone'});
  } catch (e) {
    if(joined)void releaseCancelledJoin(joined);
    if(!isCurrent())return;
    attempt.finish();currentJoinAttempt=null;
    if(applied){cleanupAll();state.selfId='';state.token='';state.eventToken='';state.participants.clear();clearStoredSession();}else cleanupMedia();
    state.phase = 'lobby'; state.error = Number.isInteger(e?.status) ? String(e.message) : microphoneError(e); renderLobby();
  }
}

function openEvents() {
  state.eventSource?.close();
  state.signalingOnline = false;
  const es = new EventSource(`/api/events?peerId=${encodeURIComponent(state.selfId)}&eventToken=${encodeURIComponent(state.eventToken)}`);
  state.eventSource = es;
  const handshake = setTimeout(disconnected, 10_000);
  function disconnected(restarting = false) {
    clearTimeout(handshake);
    if (state.eventSource !== es) return;
    es.close();
    state.eventSource = null;
    if (!state.signalingHadError) recordSessionMetric('signalingDrops');
    state.signalingHadError = true;
    state.signalingRestarting ||= restarting;
    state.signalingOnline = false;
    refreshSignalingUi();
    scheduleSignalingRecovery(restarting ? 400 : null);
  }
  function connected() {
    clearTimeout(handshake);
    if (state.eventSource !== es) return false;
    touchSignalingHeartbeat();
    if (state.signalingOnline) return true;
    const recovered = state.signalingHadError;
    state.signalingOnline = true;
    collaborationFeatures.syncMusic();
    state.signalingHadError = false;
    state.signalingRestarting = false;
    clearSignalingRecovery(true);
    if (recovered) {
      recordSessionMetric('signalingRecoveries');
      addRoomEvent('network','Связь с сервером восстановлена','','↻');
    }
    refreshSignalingUi();
    return true;
  }
  // An HTTP 200 without a ready event is not a valid signaling session.
  // Keep the handshake timeout running until the server acknowledges the peer.
  es.addEventListener('ready', event => {
    if (state.eventSource !== es) return;
    applyLocalSpeakPermission(JSON.parse(event.data || '{}').selfCanSpeak);
    if (!connected()) return;
    social.joined();
    collaborationFeatures.retryScreenStop();
    void postState();
  });
  es.addEventListener('heartbeat', () => {
    if (state.eventSource !== es) return;
    touchSignalingHeartbeat();
    collaborationFeatures.retryScreenStop();
    rememberSession(state);
  });
  es.addEventListener('room-state', async e => {
    if (state.eventSource !== es) return;
    touchSignalingHeartbeat();
    const data = JSON.parse(e.data);
    applyRoomMeta(data.room);
    applyLocalSpeakPermission(data.selfCanSpeak);
    restoreRoomHistory(data.chat,true);
    if ('pinnedId' in data) state.chatPinnedId = String(data.pinnedId || '');
    if ('watch' in data) watchTogether.sync(data.watch || null);
    await syncRoomState(data.peers || []);
  });
  es.addEventListener('room-meta', e => {
    if (state.eventSource !== es) return;
    const data = JSON.parse(e.data);
    const previousClosed = state.roomClosed;
    const previousOwner = state.roomOwnerId;
    const previousTitle = state.roomTitle;
    const previousMood = state.roomMood;
    const previousEmblem = state.roomEmblem;
    const previousSoundboardPolicy = state.roomSoundboardPolicy;
    applyRoomMeta(data.room);
    if (previousOwner !== state.roomOwnerId) renderRoom();
    else {
      if (previousClosed !== state.roomClosed) refreshRoomAccessUi();
      if (previousTitle !== state.roomTitle || previousMood !== state.roomMood || previousEmblem !== state.roomEmblem) {
        refreshRoomIdentityUi();
        if (previousTitle !== state.roomTitle) { addRoomEvent('room','Комната переименована',state.roomTitle,'✦'); }
      }
      if (previousSoundboardPolicy !== state.roomSoundboardPolicy) {
        refreshQuickSoundDock();
        refreshOpenSoundboard();
        showToast(state.roomSoundboardPolicy==='owner'?'Саундборд: только хозяин':'Саундборд открыт для всех','neutral');
        addRoomEvent('room','Правила саундборда',soundboardPermissionLabel(),'♫');
      }
    }
  });
  es.addEventListener('owner-changed', e => {
    const data = JSON.parse(e.data);
    state.roomOwnerId = String(data.ownerPeerId || state.roomOwnerId);
    applyRoomMeta({ownerPeerId: state.roomOwnerId, closed: state.roomClosed});
    addRoomEvent('room','Сменился хозяин',state.roomOwnerId===state.selfId?'Теперь хозяин — ты':String(data.ownerName||'Другой участник'),'♛');
    renderRoom();
  });
  es.addEventListener('kicked', e => {
    const data = JSON.parse(e.data || '{}');
    handleKicked(data.message || 'Хозяин комнаты отключил тебя');
  });
  es.addEventListener('room-deleted', e => handleRoomDeleted(JSON.parse(e.data || '{}')));
  es.addEventListener('peer-joined', async e => {
    if (state.eventSource !== es || state.phase !== 'room') return;
    const {peer} = JSON.parse(e.data);
    state.participants.set(peer.id, withLocalPrefs({...peer}));
    playUiTone('join');
    eventLine.announce({kind:'join',name:peer.name});
    callDesktop('notify',{kind:'join',title:'Участник вошёл в комнату',body:`${peer.name} · ${state.roomTitle||state.roomId}`,silent:true});
    addRoomEvent('join',`${peer.name} — вход в комнату`,'','＋');
    void serverPresence.refresh();void collaborationFeatures.refreshDirectory();
    refreshParticipantGrid();
    liveField.offerGreeting(peer.id);
    try { await ensurePeer(peer); await refreshAudioBitrate(); refreshConnectionUi(); } catch (err) { console.error('peer setup failed', err); }
  });
  es.addEventListener('peer-left', e => {
    if (state.eventSource !== es || state.phase !== 'room') return;
    void serverPresence.refresh();void collaborationFeatures.refreshDirectory();
    const {peerId} = JSON.parse(e.data); signalQueues.discard(peerId); state.peerRebuilds.delete(peerId); const leaving = participant(peerId); closePeer(peerId); state.peerHardRecovery.delete(peerId); state.participants.delete(peerId); refreshAudioBitrate(); playUiTone('leave'); if (leaving?.name) { eventLine.announce({kind:'leave',name:leaving.name});callDesktop('notify',{title:'Участник вышел из комнаты',body:`${leaving.name} · ${state.roomTitle||state.roomId}`,silent:true}); addRoomEvent('leave',`${leaving.name} — выход из комнаты`,'','−'); } refreshParticipantGrid();
  });
  es.addEventListener('peer-state', e => {
    const data = JSON.parse(e.data); const p = participant(data.peerId);
    if (!p) return;
    if(data.peerId===state.selfId)return; // A delayed SSE echo must not overwrite local mute/VAD.
    const mutedChanged = p.muted !== Boolean(data.muted)||p.deafened!==Boolean(data.deafened);
    const speaking=Boolean(data.speaking)&&!data.muted;
    const speakingChanged = p.speaking !== speaking;
    // When the received audio is metered locally, it owns the level; the relayed value is a fallback.
    const metered = voiceMeters.has(data.peerId);
    const voiceLevel = metered ? (p.voiceLevel || 0) : speaking?Math.max(0, Math.min(1, Number(data.voiceLevel) || 0)):0;
    state.participants.set(data.peerId, {...p, muted: Boolean(data.muted),deafened:Boolean(data.deafened), speaking, voiceLevel,voiceUpdatedAt:performance.now()});
    if (!metered) updateAvatarVoiceLevel(data.peerId, voiceLevel);
    if (mutedChanged || speakingChanged) refreshSpeakingUi(data.peerId);
  });
  es.addEventListener('peer-music', e => {
    if (state.eventSource !== es) return;
    const data = JSON.parse(e.data), peer = participant(data.peerId);
    if (!peer) return;
    state.participants.set(data.peerId, {...peer, music:data.music});
    refreshParticipantGrid();
  });
  es.addEventListener('peer-activity', e => {
    const data=JSON.parse(e.data), peer=participant(data.peerId); if(!peer)return;
    state.participants.set(data.peerId,{...peer,activity:data.activity}); refreshParticipantGrid();
  });
  es.addEventListener('peer-speak', e => {
    if (state.eventSource !== es) return;
    const data = JSON.parse(e.data), peer = participant(data.peerId); if (!peer) return;
    state.participants.set(data.peerId, {...peer, canSpeak: data.allow !== false, ...(data.allow === false ? {muted: true, speaking: false, voiceLevel:0} : {})}); refreshVoiceOutputs(true);   /* 13.0: the word given or taken is heard at once */
    if (data.peerId === state.selfId) {
      applyLocalSpeakPermission(data.allow !== false);
      if (data.allow === false) { showToast('Хозяин комнаты забрал слово — ты снова слушаешь', 'neutral', {key: 'listen-only'}); }
      else { showToast('Тебе дали слово — включи микрофон, когда будешь готов', 'good', {key: 'listen-only'}); playUiTone('status'); }
    }
    liveField.refresh(); refreshParticipantGrid?.();
  });
  es.addEventListener('peer-screen', e => {
    const data=JSON.parse(e.data), peer=participant(data.peerId); if(!peer||data.peerId===state.selfId)return;
    const started=data.active&&!peer.screenSharing;
    if(started)addRoomEvent('screen', `${peer.name} показывает экран`,'','🖥️');
    state.participants.set(data.peerId,{...peer,screenSharing:Boolean(data.active),screenAudio:Boolean(data.audio),screenPaused:Boolean(data.paused),screenMarks:data.marks!==false}); collaborationFeatures.refreshScreenStage(); liveField.refresh();
    if(started)playUiTone('status');
    if(started)liveField.soundEvent(data.peerId,'🖥️','Показывает экран');
  });
  es.addEventListener('peer-profile', e => {
    const data = JSON.parse(e.data); const p = participant(data.peerId);
    if (!p) return;
    const nextName = String(data.name || p.name).trim().slice(0, 28) || p.name;
    const nameChanged = nextName !== p.name;
    state.participants.set(data.peerId, {...p, name: nextName, profile: normalizeProfile(data.profile, data.peerId === state.selfId)});
    if (data.peerId === state.selfId) state.name = nextName;
    if (nameChanged) renderRoom(); else refreshPeerProfileUi(data.peerId);
  });
  es.addEventListener('sound-library', e => {
    const data = JSON.parse(e.data || '{}');
    state.customSounds = Array.isArray(data.sounds) ? data.sounds : state.customSounds;
    state.customSoundsLoaded = true;
    refreshQuickSoundDock();
    refreshSoundboardLibrary?.();
  });
  es.addEventListener('soundboard', e => {
    const data = JSON.parse(e.data || '{}');
    const effect=String(data.effect||'');
    if (SOUNDBOARD_IDS.has(effect)) { const item=soundboardEffect(effect); liveField.soundEvent(String(data.peerId||''), item?.emoji||'♫', `${String(data.name||'Участник')} · ${item?.name||'звук'}`); if (!social.dnd()) playSoundboardEffect(effect, String(data.name || 'Участник')); addRoomEvent('sound',`${String(data.name||'Участник')} · звук`,item?`${item.emoji} ${item.name}`:'Саундборд','♫'); }
    else if (effect.startsWith('custom:')) { const id=effect.slice(7); const item=(state.customSounds||[]).find(x=>String(x.id)===id); liveField.soundEvent(String(data.peerId||''), '♫', `${String(data.name||'Участник')} · ${item?.name||String(data.soundName||'свой звук')}`); if (!social.dnd()) playCustomSound(id, String(data.name || 'Участник')); addRoomEvent('sound',`${String(data.name||'Участник')} · свой звук`,item?.name||String(data.soundName||'Свой звук'),'♫'); }
  });
  es.addEventListener('chat-message', e => {
    if (state.eventSource === es) receiveRoomMessage(normalizeChatMessage(JSON.parse(e.data || '{}').message));
  });
  es.addEventListener('chat-edited', e => {
    if (state.eventSource === es) editRoomMessage(normalizeChatMessage(JSON.parse(e.data || '{}').message));
  });
  es.addEventListener('chat-reacted', e => {
    if (state.eventSource !== es) return;
    const data = JSON.parse(e.data || '{}');
    const message = normalizeChatMessage(data.message);
    const index = state.chatMessages.findIndex(item => item.id === message.id);
    if (index < 0) return;
    state.chatMessages[index] = {...state.chatMessages[index], reactions:message.reactions};
    refreshChatMessages(false);
    // Someone reacted to *your* message: it flies to you on the field, with a soft cue.
    if (data.added && message.peerId === state.selfId && data.peerId !== state.selfId && !(parsePoll(message.text) && POLL_KEYS.includes(String(data.emoji)))) { liveField.reaction(String(data.peerId), state.selfId, String(data.emoji)); playUiTone('reaction'); }
  });
  es.addEventListener('chat-pin', e => {
    const data = JSON.parse(e.data || '{}');
    state.chatPinnedId = String(data.messageId || '');
    if (state.chatPinnedId) { playUiTone('status'); eventLine.announce({kind:'status', title:`${data.byName || 'Хозяин'} закрепил(а) сообщение`, detail:'📌 в чате'}); }
    refreshChatMessages(false);
    document.querySelectorAll('[data-chat-pin]').forEach(b => { const on = b.dataset.chatPin === state.chatPinnedId; b.title = on ? 'Открепить' : 'Закрепить'; });
  });
  es.addEventListener('watch', e => {
    const data = JSON.parse(e.data || '{}');
    const was = watchTogether.active();
    watchTogether.sync(data.watch || null);
    if (!was && data.watch) playUiTone('status'), eventLine.announce({kind:'status', title:`${data.byName || 'Участник'} включил(а) видео`, detail:'📺 смотрим вместе'});
    if (was && !data.watch) eventLine.announce({kind:'status', title:'Совместный просмотр закончен', detail:''});
  });
  es.addEventListener('chat-deleted', e => {
    if (state.eventSource === es) deleteRoomMessage(String(JSON.parse(e.data || '{}').messageId || ''));
  });
  es.addEventListener('chat-typing', e => {
    const data = JSON.parse(e.data || '{}');
    const peerId = String(data.peerId || ''); if (!peerId || peerId === state.selfId) return;
    if (data.active) {
      const stamp = Number(data.at || Date.now()); state.chatTypers.set(peerId,{name:String(data.name||'Участник').slice(0,28),at:stamp});
      setTimeout(() => { const item=state.chatTypers.get(peerId); if(item?.at===stamp){state.chatTypers.delete(peerId);const typing=document.getElementById('chatTyping');if(typing)typing.textContent=chatTypingCopy();} },5200);
    } else state.chatTypers.delete(peerId);
    const typing = document.getElementById('chatTyping'); if (typing) typing.textContent = chatTypingCopy();
  });
  es.addEventListener('signal', e => {
    if (state.eventSource !== es || state.phase !== 'room') return;
    const {fromPeer, signal} = JSON.parse(e.data);
    if (!state.participants.has(fromPeer.id)) state.participants.set(fromPeer.id, withLocalPrefs(fromPeer));
    // 13.0: one person's signals are handled strictly in the order they came. Before, each was handled on its own, so
    // in a big room a second description (the room switching to "do not send silence") could arrive while the first
    // offer was still being answered: one of the two failed, the link stayed silent until it was asked again seconds later.
    void signalQueues.enqueue(fromPeer.id, current => handleSignal(fromPeer, signal, current), err => {
      state.signalErrors = (state.signalErrors || 0) + 1;
      console.error('signal error', err);
    });
  });
  es.addEventListener('server-stopping', () => disconnected(true));
  es.onerror = () => disconnected();
}

async function ensurePeer(peerInfo, options = {}) {
  const pc = await createPeer(peerInfo, options);
  if (state.peers.get(peerInfo.id)?.pc !== pc) return pc;
  if (shouldInitiate(peerInfo.id) && pc.signalingState === 'stable' && !pc.currentRemoteDescription) {
    await makeOffer(peerInfo.id, false);
  }
  return pc;
}

// One owner for ICE configuration: join/resume/refresh all go through here and
// every live RTCPeerConnection receives the renewed TURN credentials.
function applyIceServers(data) {
  if (!Array.isArray(data?.iceServers)) return;
  state.iceServers = data.iceServers;
  state.iceIssuedAt = Date.now();
  state.iceTtlMs = iceTtlMs(data.iceTtlSeconds);
  if (data.iceMode) state.iceMode = data.iceMode;
  state.turnConfigured = Boolean(data.turnConfigured);
  for (const link of state.peers.values()) {
    if (link.pc.signalingState === 'closed') continue;
    try { link.pc.setConfiguration({...link.pc.getConfiguration(), iceServers: state.iceServers}); link.iceConfigUpdates = Number(link.iceConfigUpdates || 0) + 1; }
    catch (error) { link.iceConfigError = String(error?.name || error?.message || 'error'); }
  }
  scheduleIceRefresh();
}
function stopIceRefresh() {
  if (state.iceRefreshTimer) clearTimeout(state.iceRefreshTimer);
  state.iceRefreshTimer = null;
}
function scheduleIceRefresh(delay = null) {
  stopIceRefresh();
  if (state.phase !== 'room' && state.phase !== 'joining') return;
  if (!state.turnConfigured) return; // STUN-only configurations carry no expiring secret.
  const wait = Number.isFinite(delay) ? delay : iceRefreshDelay(state.iceTtlMs, state.iceIssuedAt);
  state.iceRefreshTimer = setTimeout(() => { state.iceRefreshTimer = null; refreshIceServers().catch(() => scheduleIceRefresh(30_000)); }, wait);
}
const {refresh: refreshIceServers, reset: resetIceRefresh} = createIceRefresher({
  session: () => state.selfId && state.token,
  async load(cancel) {
    const options = () => ({signal: AbortSignal.any([cancel, AbortSignal.timeout(8000)])});
    try { return await api('/api/ice', auth(), options()); }
    catch (error) {
      if (error?.status !== 404) throw error;
      cancel.throwIfAborted();
      return api('/api/resume', auth(), options()); // server older than 7.3
    }
  },
  apply(data) {
    applyIceServers(data);
    recordSessionMetric('iceRefreshes');
  }
});
async function ensureFreshIce() {
  if (!state.turnConfigured || !iceCredentialsStale(state.iceTtlMs, state.iceIssuedAt)) return;
  try { await refreshIceServers(); } catch {}
}
async function createPeer(peerInfo, {preferRelay = false} = {}) {
  if (state.peers.has(peerInfo.id)) return state.peers.get(peerInfo.id).pc;
  if (state.turnConfigured && iceCredentialsStale(state.iceTtlMs, state.iceIssuedAt)) void refreshIceServers().catch(() => {});
  const linkPolicy = effectiveIcePolicy({preferRelay});
  const pc = new RTCPeerConnection({ iceServers: state.iceServers, iceCandidatePoolSize: 4, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require', iceTransportPolicy: linkPolicy });
  const link = { pc, route: 'checking', preferRelay: Boolean(preferRelay), rttMs: null, jitterMs: null, jitterBufferMs: null, prevJbDelay: null, prevJbCount: null, directBadSamples: 0, lastAutoRelayAt: 0, lossPct: null, quality: 'checking', protocol: '', restartAttempts: 0, restartTimer: null, offerInFlight: false, restarting: false, hadFailure: false, prevPacketsReceived: null, prevPacketsLost: null, qualitySamples: [], remoteLossPct: null, remoteJitterMs: null, remoteRttMs: null, localCandidates: {host:0,srflx:0,relay:0,prflx:0}, relayTransports: new Set(), remoteCandidates: {host:0,srflx:0,relay:0,prflx:0}, voiceReceiver: null, candidateBatch: [], candidateTimer: null, sentFirstCandidate: false, createdAt: Date.now() };
  // Both presentation tracks share an MSID for browser A/V synchronization.
  // Voice remains on the original independent microphone stream.
  link.presentation = new MediaStream();
  state.peers.set(peerInfo.id, link);
  state.pendingCandidates.set(peerInfo.id, []);

  // Only the offerer creates slots. The answerer binds its tracks to the
  // received slots after setRemoteDescription; otherwise Chromium can create
  // duplicate, unnegotiated transceivers and make media one-way.
  if (shouldInitiate(peerInfo.id)) {
    addSpeechTransceiver(pc, state.localTrack, state.stream);
    const screenSlot = pc.addTransceiver('video', {direction:'sendrecv', streams:[link.presentation]});
    collaborationFeatures.prepareScreenTransceiver(screenSlot);
    link.screenSender = screenSlot.sender;
    link.screenAudioSender = pc.addTransceiver('audio', {direction:'sendrecv', streams:[link.presentation]}).sender;
    await collaborationFeatures.configureScreenSender(link);
  }
  const isCurrent = () => state.peers.get(peerInfo.id) === link;
  const flushCandidates = async () => {
    if (link.candidateTimer) { clearTimeout(link.candidateTimer); link.candidateTimer = null; }
    if (!isCurrent() || !link.candidateBatch.length) return;
    const batch = link.candidateBatch.splice(0, 32);
    if (batch.length === 1) {
      void sendIceCandidateWithRetry(() => sendSignal(peerInfo.id, {candidate: batch[0]}), isCurrent);
      return;
    }
    try {
      await api('/api/signal', {...auth(), targetId: peerInfo.id, signals: batch.map(candidate => ({candidate}))});
    } catch (error) {
      if (!isCurrent()) return;
      if (error?.status === 400) {
        for (const candidate of batch) void sendIceCandidateWithRetry(() => sendSignal(peerInfo.id, {candidate}), isCurrent);
      } else {
        for (const candidate of batch) void sendIceCandidateWithRetry(() => sendSignal(peerInfo.id, {candidate}), isCurrent);
      }
    }
  };
  pc.onicecandidate = e => {
    if (!isCurrent()) return;
    if (!e.candidate) { link.gatheringDoneAt = Date.now(); void flushCandidates(); return; }
    const kind = candidateType(e.candidate);
    if (kind in link.localCandidates) link.localCandidates[kind]++;
    if (kind === 'relay') { const transport = relayTransport(e.candidate); if (transport) link.relayTransports.add(transport); }
    const candidate = e.candidate.toJSON();
    if (!link.sentFirstCandidate) {
      link.sentFirstCandidate = true;
      void sendIceCandidateWithRetry(() => sendSignal(peerInfo.id, {candidate}), isCurrent);
      return;
    }
    link.candidateBatch.push(candidate);
    if (link.candidateBatch.length >= 12) void flushCandidates();
    else if (!link.candidateTimer) link.candidateTimer = setTimeout(() => { void flushCandidates(); }, 15);
  };
  pc.onicecandidateerror = e => {
    // Only TURN/STUN reachability, never credentials: url + numeric code.
    if (Number(e.errorCode) >= 300) link.lastIceError = `${e.errorCode} ${String(e.url || '').replace(/\?.*$/, '')}`.trim();
  };
  pc.ontrack = e => {
    if (!isCurrent()) return;
    if (e.track.kind === 'video') { collaborationFeatures.attachScreenTrack(peerInfo.id, e.track); return; }
    if(e.transceiver===pc.getTransceivers().filter(item=>item.receiver.track.kind==='audio')[1]){collaborationFeatures.attachScreenTrack(peerInfo.id,e.track);return;}
    link.voiceReceiver = e.receiver || link.voiceReceiver;
    const playoutTarget = targetPlayoutMs({mode: state.latencyMode, quality: link.quality, jitterMs: link.jitterMs ?? 0, lossPct: link.lossPct ?? 0});
    if (playoutTarget !== link.appliedPlayoutMs) {
      link.appliedPlayoutMs = applyReceiverLatency(link.voiceReceiver, playoutTarget);
    }
    const stream = e.streams[0] || new MediaStream([e.track]);
    attachAudio(peerInfo.id, stream);
  };
  pc.onconnectionstatechange = () => { if (isCurrent()) onPeerConnectionState(peerInfo.id); };
  pc.oniceconnectionstatechange = () => {
    if (!isCurrent()) return;
    if (pc.iceConnectionState === 'failed') scheduleRecovery(peerInfo.id, 200);
    refreshPeerTelemetry(peerInfo.id);
  };
  return pc;
}

function automaticAudioBitrateTarget() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const type = String(connection?.effectiveType || '');
  if (connection?.saveData || type === 'slow-2g' || type === '2g') return 40000;
  const remoteCount = Math.max(0, state.participants.size - 1);
  let target = remoteCount >= 8 ? 32000 : remoteCount >= 5 ? 48000 : (remoteCount >= 3 || type === '3g') ? 56000 : 80000;   // 12.0: 9+ people → 32 kbit/s per link
  const connected = [...state.peers.values()].filter(link => link.pc?.connectionState === 'connected');
  if (connected.some(link => link.quality === 'poor')) target = Math.min(target, 40000);
  else if (connected.some(link => link.quality === 'fair')) target = Math.min(target, 56000);
  return target;
}
function audioBitrateTarget() {
  const mode = safeChoice(state.audioQuality, AUDIO_QUALITY_MODES, 'auto');
  if (mode === 'studio') return 96000;
  if (mode === 'balanced') return 64000;
  if (mode === 'economy') return 40000;
  return state.autoBitrateCurrent || automaticAudioBitrateTarget();
}
async function maybeAdaptAudioBitrate(force = false) {
  if (safeChoice(state.audioQuality, AUDIO_QUALITY_MODES, 'auto') !== 'auto') {
    state.autoBitrateCurrent = 0;
    return;
  }
  const desired = automaticAudioBitrateTarget();
  const now = Date.now();
  if (!state.autoBitrateCurrent) {
    state.autoBitrateCurrent = desired;
    state.autoBitrateLastChange = now;
    await refreshAudioBitrate();
    return;
  }
  if (desired === state.autoBitrateCurrent) return;
  const degrading = desired < state.autoBitrateCurrent;
  if (!force && !degrading && now - state.autoBitrateLastChange < 21000) return;
  if (!force && degrading && now - state.autoBitrateLastChange < 5500) return;
  state.autoBitrateCurrent = desired;
  state.autoBitrateLastChange = now;
  recordSessionMetric('bitrateChanges');
  await refreshAudioBitrate();
  refreshConnectionUi();
}
function audioQualityLabel() {
  const mode = safeChoice(state.audioQuality, AUDIO_QUALITY_MODES, 'auto');
  return mode === 'studio' ? 'Максимум' : mode === 'balanced' ? 'Баланс' : mode === 'economy' ? 'Экономия' : 'Авто';
}
async function tuneAudioSender(sender) {
  if (!sender?.getParameters || !sender?.setParameters) return;
  try {
    const parameters = sender.getParameters() || {};
    if (!Array.isArray(parameters.encodings) || !parameters.encodings.length) return;
    parameters.encodings[0].maxBitrate = audioBitrateTarget();
    parameters.encodings[0].priority = 'high';
    if ('networkPriority' in parameters.encodings[0]) parameters.encodings[0].networkPriority = 'high';
    await sender.setParameters(parameters);
  } catch {}
}
async function refreshAudioBitrate() {
  const jobs = [];
  for (const {pc} of state.peers.values()) {
    const sender = pc.getSenders?.().find(item => item.track?.kind === 'audio');
    if (sender) jobs.push(tuneAudioSender(sender));
  }
  await Promise.allSettled(jobs);
}

function addSpeechTransceiver(pc, track, stream) {
  try {
    const transceiver = track
      ? pc.addTransceiver(track, { direction: 'sendrecv', streams: [stream || new MediaStream([track])] })
      : pc.addTransceiver('audio', { direction: 'sendrecv' });
    const caps = window.RTCRtpReceiver?.getCapabilities?.('audio')?.codecs || [];
    if (transceiver.setCodecPreferences && caps.length) {
      const opus = caps.filter(c => String(c.mimeType).toLowerCase() === 'audio/opus');
      const rest = caps.filter(c => String(c.mimeType).toLowerCase() !== 'audio/opus');
      if (opus.length) transceiver.setCodecPreferences([...opus, ...rest]);
    }
    const sender = transceiver.sender;
    const parameters = sender.getParameters?.() || {};
    if (parameters.encodings?.length) {
      parameters.encodings[0].maxBitrate = audioBitrateTarget();
      parameters.encodings[0].priority = 'high';
      if ('networkPriority' in parameters.encodings[0]) parameters.encodings[0].networkPriority = 'high';
      sender.setParameters(parameters).catch(() => {});
    }
  } catch {
    if (track) pc.addTrack(track, stream || new MediaStream([track]));
  }
}

async function makeOffer(peerId, iceRestart) {
  const link = state.peers.get(peerId);
  if (!link || link.pc.signalingState === 'closed' || link.offerInFlight) return;
  if (link.pc.signalingState !== 'stable') return;
  link.offerInFlight = true;
  try {
    if (iceRestart) {
      try { link.pc.restartIce(); } catch {}
    }
    const offer = await link.pc.createOffer({ offerToReceiveAudio: true, iceRestart: Boolean(iceRestart) });
    if (state.peers.get(peerId) !== link) return;
    await link.pc.setLocalDescription({type: offer.type, sdp: tuneVoiceSdp(offer.sdp, voiceSdpOptions())});
    if (state.peers.get(peerId) === link) await sendSignal(peerId, {description: link.pc.localDescription});
  } finally {
    link.offerInFlight = false;
  }
}

const signalQueues = createPeerSignalQueue();
async function handleSignal(fromPeer, signal, queued) {
  if (signal.reaction) { receiveReaction(fromPeer, String(signal.reaction)); return; }
  if (signal.social) { social.receive(fromPeer.id, signal.social); if (signal.hello) social.introduce(fromPeer.id); return; }
  if (signal.greet) { receiveGreeting(fromPeer); return; }
  if (signal.cheer) { receiveCheer(fromPeer, String(signal.cheer)); return; }
  if (signal.screenMark) { collaborationFeatures.receiveMark(fromPeer.id, signal.screenMark); return; }
  // A viewer of my screen asks for less traffic (or back to full quality).
  if (signal.screenPrefer) { collaborationFeatures.setViewerPreference(fromPeer.id, signal.screenPrefer === 'low' ? 'low' : 'full'); return; }
  if (signal.game) return; // Ignore legacy clients' invitations before creating a peer.
  if (signal.lowerHand) {
    if (fromPeer.id !== state.roomOwnerId || !social.mine().hand) return;
    social.setHand(false); playUiTone('status'); eventLine.announce({kind:'hand', title:'Хозяин комнаты опустил твою руку', detail:'тебе дали слово'}); return;
  }
  if (signal.recreateRequest) {
    await rebuildPeerConnection(fromPeer.id, false);
    return;
  }
  const pc = await createPeer(fromPeer);
  const link = state.peers.get(fromPeer.id);
  const current = () => queued() && state.peers.get(fromPeer.id)?.pc === pc;
  if (!current()) return;
  if (signal.restartRequest) {
    if (shouldInitiate(fromPeer.id)) await makeOffer(fromPeer.id, true);
    return;
  }
  if (signal.description) {
    // Tuned copy: our screen encoder starts at a useful bitrate (collaboration.js tuneVideoSdp); nothing is sent back.
    const desc = {type: signal.description.type, sdp: collaborationFeatures.tuneScreenSdp(signal.description.sdp)};
    if (desc.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
    await pc.setRemoteDescription(desc);
    if (!current()) return;
    if (desc.type === 'offer') {
      const screenSenders = await bindAnswerMedia(pc, state.localTrack, state.stream, link.presentation);
      if (current()) {
        Object.assign(link,screenSenders);
        if (screenSenders?.speechSender) await tuneAudioSender(screenSenders.speechSender);
        await collaborationFeatures.configureScreenSender(link);
      }
    }
    if (!current()) return;
    const candidates = state.pendingCandidates.get(fromPeer.id) || [];
    for (const candidate of candidates.splice(0)) {
      if (!current()) return;
      await pc.addIceCandidate(candidate).catch(() => {});
    }
    if (!current()) return;
    if (desc.type === 'offer') {
      const answer = await pc.createAnswer();
      if (!current()) return;
      await pc.setLocalDescription({type: answer.type, sdp: tuneVoiceSdp(answer.sdp, voiceSdpOptions())});
      if (current()) await sendSignal(fromPeer.id, {description: pc.localDescription});
    } else if (desc.type === 'answer' && link) {
      link.restarting = false;
    }
    if (current() && link?.screenSender?.track) await collaborationFeatures.configureScreenSender(link);
  }
  if (signal.candidate && current()) {
    const kind = candidateType(signal.candidate);
    if (link?.remoteCandidates && kind in link.remoteCandidates) link.remoteCandidates[kind]++;
    if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate).catch(() => {});
    else state.pendingCandidates.get(fromPeer.id)?.push(signal.candidate);
  }
}

function onPeerConnectionState(peerId) {
  const link = state.peers.get(peerId);
  if (!link) return;
  const cs = link.pc.connectionState;
  if (cs === 'connected') {
    if (link.hadFailure) { const p = participant(peerId); if (p?.name) showToast(`Связь с ${p.name} восстановлена`, 'good'); link.hadFailure = false; }
    clearTimeout(link.restartTimer);
    link.restartTimer = null;
    link.restartAttempts = 0;
    link.restarting = false;
    inspectPeerPath(peerId);
    setTimeout(() => {
      const current = state.peers.get(peerId);
      if (current === link && current.pc.connectionState === 'connected') state.peerHardRecovery.delete(peerId);
    }, 20_000);
  } else if (cs === 'disconnected') {
    scheduleRecovery(peerId, link.rxFlowing === false ? 800 : 1800);
  } else if (cs === 'failed') {
    link.hadFailure = true;
    setParticipant(peerId, {speaking:false});
    scheduleRecovery(peerId, 300);
  }
  refreshPeerTelemetry(peerId);
}

function scheduleRecovery(peerId, delay) {
  const link = state.peers.get(peerId);
  if (!link || link.restartTimer || link.pc.connectionState === 'closed') return;
  link.restartTimer = setTimeout(() => {
    link.restartTimer = null;
    recoverPeer(peerId).catch(console.error);
  }, delay);
}

async function recoverPeer(peerId) {
  const link = state.peers.get(peerId);
  if (!navigator.onLine || !link || ['connected','closed'].includes(link.pc.connectionState) || link.restarting) return;
  if (state.connectionMode === 'auto' && state.turnConfigured && !state.forceRelay && !link.preferRelay && link.restartAttempts >= 2) {
    await rebuildPeerConnection(peerId, true, {preferRelay: true});
    return;
  }
  if (link.restartAttempts >= 5) {
    const hardAttempts = Number(state.peerHardRecovery.get(peerId) || 0);
    if (hardAttempts >= 2) return;
    state.peerHardRecovery.set(peerId, hardAttempts + 1);
    await rebuildPeerConnection(peerId, true);
    return;
  }
  link.restarting = true;
  link.restartAttempts++;
  recordSessionMetric('iceRestarts');
  try {
    await ensureFreshIce();
    if (state.peers.get(peerId) !== link) return;
    if (shouldInitiate(peerId)) await makeOffer(peerId, true);
    else await sendSignal(peerId, {restartRequest: true});
  } catch {
    link.restarting = false;
  }
  setTimeout(() => {
    const current = state.peers.get(peerId);
    if (current !== link) return;
    current.restarting = false;
    if (!['connected','closed'].includes(current.pc.connectionState)) scheduleRecovery(peerId, Math.min(12_000, 1800 * current.restartAttempts));
  }, 4500);
}

async function rebuildPeerConnection(peerId, notifyPeer = true, {preferRelay} = {}) {
  if (state.peerRebuilds.has(peerId)) return;
  const peer = participant(peerId);
  if (!peer || peerId === state.selfId) return;
  const rebuild = {};
  state.peerRebuilds.set(peerId, rebuild);
  const current = () => state.phase === 'room' && state.peerRebuilds.get(peerId) === rebuild
    && state.participants.has(peerId);
  const oldLink = state.peers.get(peerId);
  const nextPreferRelay = typeof preferRelay === 'boolean' ? preferRelay : Boolean(oldLink?.preferRelay);
  recordSessionMetric('hardRebuilds');
  try {
    await ensureFreshIce();
    if (!current() || state.peers.get(peerId) !== oldLink) return;
    if (notifyPeer) sendSignal(peerId, {recreateRequest: true}).catch(() => {});
    closePeer(peerId);
    await new Promise(resolve => setTimeout(resolve, 120));
    if (!current()) return;
    await ensurePeer(peer, {preferRelay: nextPreferRelay});
    if (!current()) return;
    const name = peer.name || 'участником';
    if (notifyPeer) showToast(`Перестраиваем связь с ${name}`, 'warn');
  } catch (error) {
    console.error('peer rebuild failed', error);
  } finally {
    setTimeout(() => { if (state.peerRebuilds.get(peerId) === rebuild) state.peerRebuilds.delete(peerId); }, 900);
  }
}

function stopTelemetryLoop() {
  if (state.telemetryTimer) clearTimeout(state.telemetryTimer);
  state.telemetryTimer = null;
}
function scheduleTelemetryLoop(delay = 3500) {
  stopTelemetryLoop();
  if (state.phase !== 'room') return;
  state.telemetryTimer = setTimeout(runTelemetryLoop, delay);
}
// 12.0: a link that never started (its first offer or answer was lost, or setting it up failed) used to stay silent
// for ever — recovery only looked at links that had been connected. Now it is asked again every few seconds.
function nudgeStuckLinks() {
  const now = Date.now();
  for (const [id, link] of state.peers) {
    const pc = link.pc;
    if (pc.connectionState !== 'new' || pc.signalingState === 'closed') { link.stuckSince = 0; continue; }
    link.stuckSince ||= now;
    if (now - link.stuckSince < 5000 || link.offerInFlight || (link.nudges || 0) >= 8) continue;
    link.nudges = (link.nudges || 0) + 1; link.stuckSince = now;
    if (!shouldInitiate(id)) sendSignal(id, {restartRequest: true}).catch(() => {});
    else if (pc.signalingState === 'stable') makeOffer(id, false).catch(() => {});
    else if (pc.signalingState === 'have-local-offer' && pc.localDescription) sendSignal(id, {description: pc.localDescription}).catch(() => {});
  }
}
async function runTelemetryLoop() {
  state.telemetryTimer = null;
  if (state.phase !== 'room') return;
  const jobs = [...state.peers.keys()].map(id => inspectPeerPath(id));
  await Promise.allSettled(jobs);
  if (!document.hidden) announceLinks();
  await maybeAdaptAudioBitrate();
  nudgeStuckLinks();
  scheduleTelemetryLoop(document.hidden ? 12_000 : 3500);
}

async function inspectPeerPath(peerId) {
  const link = state.peers.get(peerId);
  if (!link || link.pc.connectionState !== 'connected') return;
  try {
    const reports = await samplePeer(link.pc);
    if (link !== state.peers.get(peerId)) return;
    const pair = selectedPair(reports);
    if (!pair) return;
    const local = reports.get(pair.localCandidateId);
    const remote = reports.get(pair.remoteCandidateId);
    const types = [local?.candidateType, remote?.candidateType].filter(Boolean);
    link.route = types.includes('relay') ? 'turn' : 'direct';
    link.protocol = local?.protocol || remote?.protocol || '';
    link.rttMs = Number.isFinite(pair.currentRoundTripTime) ? Math.max(1, Math.round(pair.currentRoundTripTime * 1000)) : null;
    let inbound = null;
    let remoteInbound = null;
    const voice=link.pc.getTransceivers().find(item=>item.receiver.track.kind==='audio');
    const voiceOutgoing=[...reports.values()].find(stat=>stat.type==='outbound-rtp'&&stat.kind==='audio'&&stat.mid===voice?.mid);
    for (const stat of reports.values()) {
      if (!inbound && stat.type === 'inbound-rtp' && stat.kind === 'audio' && stat.mid===voice?.mid && !stat.isRemote) inbound = stat;
      if (!remoteInbound && stat.type === 'remote-inbound-rtp' && stat.localId===voiceOutgoing?.id) remoteInbound = stat;
    }
    link.pathTypes = `${local?.candidateType || '?'}→${remote?.candidateType || '?'}`;
    const codecStat = (voiceOutgoing?.codecId && reports.get(voiceOutgoing.codecId)) || (inbound?.codecId && reports.get(inbound.codecId));
    if (codecStat?.mimeType) link.codec = String(codecStat.mimeType).split('/').pop().toLowerCase();
    // Opus keeps sending frames while muted, so a connected link whose byte
    // counters stop is a real one-way media fault, not silence.
    const sent = Number(voiceOutgoing?.bytesSent || 0), received = Number(inbound?.bytesReceived || 0);
    const statsNow = Date.now();
    if (link.prevStatsAt && statsNow > link.prevStatsAt) {
      const dtSec = (statsNow - link.prevStatsAt) / 1000;
      if (link.prevBytesSent != null && sent >= link.prevBytesSent) link.txKbps = Math.round(((sent - link.prevBytesSent) * 8) / (dtSec * 1000));
      if (link.prevBytesReceived != null && received >= link.prevBytesReceived) link.rxKbps = Math.round(((received - link.prevBytesReceived) * 8) / (dtSec * 1000));
    }
    link.prevStatsAt = statsNow;
    link.txFlowing = link.prevBytesSent == null ? null : sent > link.prevBytesSent;
    link.rxFlowing = link.prevBytesReceived == null ? null : received > link.prevBytesReceived;
    link.prevBytesSent = sent; link.prevBytesReceived = received;
    if (link.txFlowing === false && state.localTrack?.readyState === 'live') link.txStallSamples = Number(link.txStallSamples || 0) + 1;
    else link.txStallSamples = 0;
    if (link.txStallSamples >= 3 && Date.now() - Number(link.lastMediaStallRecovery || 0) > 60_000) {
      link.txStallSamples = 0;
      link.lastMediaStallRecovery = Date.now();
      recordSessionMetric('outboundStalls');
      rebuildPeerConnection(peerId, true).catch(() => {});
      return;
    }
    if (remoteInbound) {
      link.remoteLossPct = Number.isFinite(remoteInbound.fractionLost) ? Math.max(0, Math.round(remoteInbound.fractionLost * 1000) / 10) : link.remoteLossPct;
      link.remoteJitterMs = Number.isFinite(remoteInbound.jitter) ? Math.max(0, Math.round(remoteInbound.jitter * 1000)) : link.remoteJitterMs;
      link.remoteRttMs = Number.isFinite(remoteInbound.roundTripTime) ? Math.max(1, Math.round(remoteInbound.roundTripTime * 1000)) : link.remoteRttMs;
    }
    if (inbound) {
      const received = Number(inbound.packetsReceived || 0);
      const lost = Math.max(0, Number(inbound.packetsLost || 0));
      let receivedDelta = null;
      if (link.prevPacketsReceived != null && link.prevPacketsLost != null) {
        receivedDelta = Math.max(0, received - link.prevPacketsReceived);
        const lostDelta = Math.max(0, lost - link.prevPacketsLost);
        const totalDelta = receivedDelta + lostDelta;
        link.lossPct = totalDelta > 0 ? Math.round((lostDelta / totalDelta) * 1000) / 10 : 0;
      } else {
        link.lossPct = received + lost > 0 ? Math.round((lost / (received + lost)) * 1000) / 10 : 0;
      }
      link.prevPacketsReceived = received;
      link.prevPacketsLost = lost;
      link.jitterMs = Number.isFinite(inbound.jitter) ? Math.round(inbound.jitter * 1000) : null;
      if (Number.isFinite(inbound.jitterBufferDelay) && Number.isFinite(inbound.jitterBufferEmittedCount)) {
        const jbD = Number(inbound.jitterBufferDelay), jbC = Number(inbound.jitterBufferEmittedCount);
        if (link.prevJbDelay != null && link.prevJbCount != null && jbC > link.prevJbCount && jbD >= link.prevJbDelay) {
          link.jitterBufferMs = Math.round(((jbD - link.prevJbDelay) / (jbC - link.prevJbCount)) * 1000);
        } else if (jbC > 0) {
          link.jitterBufferMs = Math.round((jbD / jbC) * 1000);
        }
        link.prevJbDelay = jbD;
        link.prevJbCount = jbC;
      }
      const peer = participant(peerId);
      if (receivedDelta === 0 && peer?.speaking && !peer?.muted) link.mediaStallSamples = Number(link.mediaStallSamples || 0) + 1;
      else link.mediaStallSamples = 0;
      if (link.mediaStallSamples >= 3 && Date.now() - Number(link.lastMediaStallRecovery || 0) > 60_000) {
        link.mediaStallSamples = 0;
        link.lastMediaStallRecovery = Date.now();
        recordSessionMetric('mediaStalls');
        rebuildPeerConnection(peerId, true).catch(() => {});
      }
    }
    const rtt = Math.max(link.rttMs ?? 0, link.remoteRttMs ?? 0);
    const loss = Math.max(link.lossPct ?? 0, link.remoteLossPct ?? 0);
    const jitter = Math.max(link.jitterMs ?? 0, link.remoteJitterMs ?? 0);
    updateSessionNetworkPeaks(rtt, jitter, loss);
    const sampleQuality = (rtt > 260 || loss > 6 || jitter > 55) ? 'poor' : (rtt > 130 || loss > 2 || jitter > 30) ? 'fair' : 'good';
    link.qualitySamples = [...(link.qualitySamples || []), sampleQuality].slice(-3);
    const poorCount = link.qualitySamples.filter(x => x === 'poor').length;
    const fairCount = link.qualitySamples.filter(x => x === 'fair').length;
    link.quality = poorCount >= 2 ? 'poor' : (poorCount + fairCount >= 2 ? 'fair' : sampleQuality);
    const rx = link.voiceReceiver || link.pc.getReceivers?.().find(r => r.track?.kind === 'audio');
    if (rx) {
      link.voiceReceiver = rx;
      const nextTarget = targetPlayoutMs({mode: state.latencyMode, quality: link.quality, jitterMs: jitter, lossPct: loss});
      if (nextTarget !== link.appliedPlayoutMs) {
        link.appliedPlayoutMs = applyReceiverLatency(rx, nextTarget);
      }
    }
    if (state.connectionMode === 'auto' && state.turnConfigured && !state.forceRelay && link.route === 'direct' && !link.preferRelay) {
      link.directBadSamples = (rtt > 280 || loss > 10) ? Number(link.directBadSamples || 0) + 1 : 0;
      if (link.directBadSamples >= 3 && Date.now() - Number(link.lastAutoRelayAt || 0) > 120_000) {
        link.directBadSamples = 0;
        link.lastAutoRelayAt = Date.now();
        const name = participant(peerId)?.name || 'участником';
        showToast(`Переключили связь с ${name} через сервер для снижения задержки`, 'neutral');
        rebuildPeerConnection(peerId, true, {preferRelay: true}).catch(() => {});
        return;
      }
    } else {
      link.directBadSamples = 0;
    }
    if (!document.hidden) { refreshPeerTelemetry(peerId); liveField.refresh(); }
  } catch {}
}

// Personal reactions ride the existing per-peer signalling relay: only sender and receiver see them.
let lastReactionAt = 0;
function sendReaction(peerId, emoji) {
  const now = Date.now();
  if (!isEmoji(emoji) || now - lastReactionAt < 700 || !participant(peerId)) return false;
  lastReactionAt = now;
  sendSignal(peerId, {reaction: emoji}).catch(() => showToast('Реакция не дошла — нет связи с сервером', 'warn'));
  playUiTone('reaction');
  return true;
}
const reactionSeen = new Map();
function receiveReaction(fromPeer, emoji) {
  if (!isEmoji(emoji) || state.phase !== 'room') return;
  const now = Date.now();
  if (now - Number(reactionSeen.get(fromPeer.id) || 0) < 500) return;
  reactionSeen.set(fromPeer.id, now);
  const name = participant(fromPeer.id)?.name || fromPeer.name || 'Участник';
  liveField.reaction(fromPeer.id, state.selfId, emoji);
  eventLine.announce({kind: 'reaction', title: `${name} → тебе`, detail: emoji});
  playUiTone('reaction');
}
function sendSignal(targetId, signal) {
  return api('/api/signal', {...auth(), targetId, signal});
}
function closePeer(peerId) {
  collaborationFeatures.closePeer(peerId);
  const item = state.peers.get(peerId);
  if (item?.restartTimer) clearTimeout(item.restartTimer);
  if (item?.candidateTimer) clearTimeout(item.candidateTimer);
  state.peers.delete(peerId); state.pendingCandidates.delete(peerId);
  try { item?.pc.close(); } catch {}
  voiceMeters.detach(peerId);
  const audio = state.audios.get(peerId); if (audio) { audio.pause(); releaseVoicePlayback(audio);audio.srcObject = null; }
  state.audios.delete(peerId);
}
// Watchdog for "I suddenly stopped hearing someone": after sleep, an output-device switch or a
// Bluetooth profile change Chromium can leave a voice element paused with no event. Restart it.
setInterval(() => {
  if (state.phase !== 'room' || state.audioUnlockNeeded) return;
  for (const [peerId, audio] of state.audios) {
    if (!audio.srcObject || !audio.paused || !state.participants.has(peerId)) continue;
    recordSessionMetric('playbackRestarts');
    audio.play().catch(error => { if (error?.name === 'NotAllowedError') { state.audioUnlockNeeded = true; refreshAudioUnlockUi(); } });
  }
}, 5000);
async function attachAudio(peerId, stream) {
  let audio = state.audios.get(peerId);
  if (!audio) {
    audio = new Audio();
    audio.autoplay = false;
    audio.playsInline = true;
    state.audios.set(peerId, audio);
  }
  const isCurrent = () => state.audios.get(peerId) === audio;
  audio.muted = state.deafened;
  voiceMeters.attach(peerId, stream);
  try {
    await outputRouter.apply(audio);
  } catch (error) {
    if (isCurrent()) reportOutputError(error);
    return;
  }
  if (!isCurrent()) return;
  try {
    const {percent} = voiceOut(peerId);
    await setVoicePlayback(audio, stream, percent);
    if (!isCurrent()) return;
    await audio.play();
    if (isCurrent() && state.audioUnlockNeeded) {
      state.audioUnlockNeeded = false;
      refreshAudioUnlockUi();
    }
  } catch (error) {
    if (!isCurrent()) return;
    if (error?.name === 'NotAllowedError') {
      state.audioUnlockNeeded = true;
      refreshAudioUnlockUi();
    } else reportOutputError(error);
  }
}

function setMuted(value, {cue = 'auto'} = {}) {
  let nextMuted = Boolean(value);
  if (!nextMuted && state.phase === 'room' && (state.deafened || (state.ptt && cue !== 'ptt'))) return;
  if (!nextMuted && state.phase === 'room' && !canSpeakNow()) { showToast('В этой комнате новые участники сначала слушают. Подними руку — хозяин даст слово.', 'neutral', {key: 'listen-only'}); nextMuted = true; }
  if (!nextMuted && state.phase === 'room' && (!state.localTrack || state.localTrack.readyState !== 'live')) {
    if (!state.ptt && !state.micSwitchBusy) {
      void switchMic(state.selectedMic).then(ok => {
        if (ok && state.phase === 'room' && canSpeakNow() && !state.ptt && !state.deafened) setMuted(false, {cue});
      });
    } else if (state.ptt) {
      showToast('Микрофон не подключён — выбери устройство в настройках', 'warn', {key: 'microphone'});
    }
    return;
  }
  if (state.muted === nextMuted) return;
  state.muted = nextMuted;
  if (state.localTrack) state.localTrack.enabled = !state.muted;
  if (state.muted) { state.speaking = false; state.voiceLevel = 0; }
  const self = participant(state.selfId); if (self) state.participants.set(state.selfId, {...self, muted: state.muted, speaking: state.speaking,voiceLevel:state.voiceLevel});
  updateAvatarVoiceLevel(state.selfId,state.voiceLevel);
  rememberSession(state);
  postState(); refreshLocalControlUi();
  syncDesktopRoomState();
  if (cue !== false && state.phase === 'room') {
    playUiTone(cue === 'ptt' ? (state.muted ? 'ptt-off' : 'ptt-on') : (state.muted ? 'mute' : 'unmute'));
  }
}
function toggleDeafen() {
  if (!state.deafened) {
    state.mutedBeforeDeafen = state.muted;
    state.deafened = true;
    soundboardPlayback.stop();
    state.audios.forEach(a => a.muted = true);
    if (!state.muted) setMuted(true, {cue:false});
  } else {
    state.deafened = false;
    state.audios.forEach(a => a.muted = false);
    const shouldStayMuted = state.ptt || state.mutedBeforeDeafen;
    if (state.muted !== shouldStayMuted) setMuted(shouldStayMuted, {cue:false});
  }
  refreshDeafenUi();
  rememberSession(state);
  const self=participant(state.selfId);if(self)self.deafened=state.deafened;postState();refreshSpeakingUi(state.selfId);
  collaborationFeatures.refreshScreenStage();
  syncDesktopRoomState();
  playUiTone(state.deafened ? 'deafen' : 'undeafen');
}
function togglePtt() {
  state.ptt = !state.ptt;
  try { localStorage.setItem('voxora-ptt', state.ptt ? '1' : '0'); } catch {}
  if (state.ptt && state.phase==='room') setMuted(true, {cue:false});
  refreshPttUi();
}
function setVolume(peerId, volume, slider) {
  volume = Math.max(0, Math.min(200, Number(volume) || 0));
  const p = participant(peerId);
  if (p) {
    const next = {...p, volume, previousVolume: volume > 0 ? volume : (p.previousVolume || 100)};
    state.participants.set(peerId, next); savePeerVolume(next, volume);
  }
  studio.refreshPerson(peerId);
  const audio = state.audios.get(peerId); if (audio) updateVoiceVolume(audio,voiceOut(peerId).percent).catch(error=>showToast('Не удалось включить усиление: '+error.message,'warn'));
  const safe = CSS.escape(String(peerId || ''));
  const card = document.querySelector(`[data-peer-card="${safe}"]`);
  const range = slider || card?.querySelector(`[data-volume="${safe}"]`);
  if (range && Number(range.value) !== volume) range.value = String(volume);
  paintSlider(range);
  const label = range?.nextElementSibling; if (label) label.textContent = `${Math.round(volume)}%`;
  const muteButton = document.querySelector(`[data-peer-mute="${safe}"]`);
  if (muteButton) { muteButton.textContent = volume === 0 ? 'ВЕРНУТЬ' : 'ТИХО'; muteButton.title = volume === 0 ? 'Вернуть звук' : 'Заглушить только у себя'; }
  if (card) {
    card.classList.toggle('local-silenced', volume === 0);
    const name = card.querySelector('.person-name');
    let quiet = name?.querySelector('.quiet-tag');
    if (volume === 0 && name && !quiet) {
      quiet = document.createElement('small'); quiet.className = 'quiet-tag'; quiet.textContent = 'ТИХО У ТЕБЯ'; name.appendChild(quiet);
    } else if (volume > 0) quiet?.remove();
  }
  participantInspector.refresh();
  liveField.refresh();
}
function toggleVoiceSolo(peerId = '') {
  if (state.phase !== 'room') return;
  if (peerId && (peerId === state.selfId || !state.participants.has(peerId))) return;
  state.voiceSoloId = state.voiceSoloId === peerId ? '' : peerId;
  studio.refreshPeople();
  refreshVoiceOutputs(true);
  refreshVoiceRail?.();
  participantInspector.refresh();
}
function clearMissingVoiceSolo() {
  if (state.voiceSoloId && !state.participants.has(state.voiceSoloId)) toggleVoiceSolo();
}
function toggleRemoteMute(peerId) {
  const p = participant(peerId); if (!p) return;
  const nextVolume = (p.volume ?? 100) > 0 ? 0 : (p.previousVolume || 100);
  setVolume(peerId, nextVolume, null);
}
let ambientUpdateAt = 0;
function updateAmbientEnergy(level) {
  if (state.effectiveFx === 'eco' || state.phase !== 'room') return;
  const now = performance.now(); if (now - ambientUpdateAt < 90) return; ambientUpdateAt = now;
  const bounded = Math.max(0, Math.min(1, Number(level) || 0));
  document.documentElement.style.setProperty('--ambient-energy', (.12 + bounded * .88).toFixed(3));
}
// Measured levels are targets; one frame loop applies attack/release so a
// voice decays naturally even when measurements stop arriving.
const voiceTargets = new Map();
let voiceFrame = 0, voiceFrameAt = 0;
function updateAvatarVoiceLevel(peerId, level) {
  const safe = String(peerId || '');
  if (!safe) return;
  // 14.0: my own level on the microphone button (a quiet bar under the icon)
  if (safe === state.selfId) { const mic = document.getElementById('mute'); if (mic) { const shown = state.muted ? 0 : Math.round(Math.max(0, Math.min(1, Number(level) || 0)) * 20) / 20; if (mic._lv !== shown) { mic._lv = shown; mic.style.setProperty('--mic-level', String(shown)); } } }
  const bounded = Math.max(0, Math.min(1, Number(level) || 0));
  voiceTargets.set(safe, loudness(bounded)); // displayed on a perceptual (dB) scale
  // Your own level also lights the microphone button in the dock (--self-voice, 0..1).
  if (safe === state.selfId) { const v = state.muted ? 0 : loudness(bounded); if (Math.abs(v - (updateAvatarVoiceLevel.last || 0)) > .03 || v === 0) { updateAvatarVoiceLevel.last = v; document.getElementById('mute')?.style.setProperty('--self-voice', v.toFixed(2)); } }
  if (!voiceFrame && !document.hidden) { voiceFrameAt = performance.now(); voiceFrame = requestAnimationFrame(stepVoiceLevels); }
  updateAmbientEnergy(bounded);
  updateSpeakerFocus(peerId, bounded);
}
function stepVoiceLevels(now) {
  voiceFrame = 0;
  const elapsed = Math.max(0, Math.min(100, now - voiceFrameAt)); voiceFrameAt = now;
  let moving = false;
  for (const [id, target] of voiceTargets) {
    let settled = true;
    document.querySelectorAll(`[data-avatar-peer="${CSS.escape(id)}"]`).forEach(el => {
      const value = smoothVoice(el._voiceLevel ?? (Number(el.style.getPropertyValue('--voice-level')) || 0), target, elapsed);
      const shown = Math.abs(value - target) < .003 ? target : value;
      if (shown !== el._voiceLevel) { el._voiceLevel = shown; el.style.setProperty('--voice-level', shown.toFixed(3)); }
      if (shown !== target) settled = false;
    });
    if (!settled) moving = true; else if (target === 0) voiceTargets.delete(id);
  }
  // 13.0: at the app's pace, not at the rate of the monitor (the smoothing uses real time, so it looks the same)
  liveField.levels();
  if (moving && !document.hidden) { const gap = frameGap(now); if (gap > 3) { voiceFrame = -1; setTimeout(() => { voiceFrame = requestAnimationFrame(stepVoiceLevels); }, gap); } else voiceFrame = requestAnimationFrame(stepVoiceLevels); }
}

function currentSpeakerCandidate() {
  let best = null;
  for (const peer of state.participants.values()) {
    if (!speakingNow(peer)) continue;
    const level = Math.max(0, Math.min(1, Number(peer.voiceLevel) || 0));
    if (!best || level > best.level) best = {id: peer.id, level};
  }
  return best;
}
// «Сцена»: one person is always large — who speaks now, else who spoke last, else the first other person.
function applyStageLead() {
  const cards = [...document.querySelectorAll('[data-peer-card]')]; if (!cards.length) return;
  if (state.roomView !== 'stage') { cards.forEach(card => card.classList.remove('stage-lead')); return; }
  if (state.activeSpeakerId) state.stageLeadId = state.activeSpeakerId;
  if (!state.stageLeadId || !cards.some(card => card.dataset.peerCard === state.stageLeadId)) state.stageLeadId = (cards.find(card => card.dataset.peerCard !== state.selfId) || cards[0]).dataset.peerCard;
  cards.forEach(card => card.classList.toggle('stage-lead', card.dataset.peerCard === state.stageLeadId));
}
function applyActiveSpeaker(force = false) {
  if (state.phase !== 'room') {
    state.activeSpeakerId = '';
    document.querySelectorAll('[data-peer-card].active-speaker').forEach(el => el.classList.remove('active-speaker'));
    refreshActiveSpeakerRibbon();
    return;
  }
  const candidate = currentSpeakerCandidate();
  const now = performance.now();
  const current = state.activeSpeakerId ? participant(state.activeSpeakerId) : null;
  const currentLevel = Math.max(0, Math.min(1, Number(current?.voiceLevel) || 0));
  let nextId = candidate?.id || '';
  if (!force && state.activeSpeakerId && speakingNow(current) && candidate && candidate.id !== state.activeSpeakerId) {
    const heldFor = now - state.activeSpeakerSince;
    if (heldFor < 700 || candidate.level < currentLevel + .11) nextId = state.activeSpeakerId;
  }
  if (!force && nextId === state.activeSpeakerId) { applyStageLead(); return; }
  state.activeSpeakerId = nextId;
  state.activeSpeakerSince = now;
  document.querySelectorAll('[data-peer-card]').forEach(card => {
    card.classList.toggle('active-speaker', state.focusSpeaker && Boolean(nextId) && card.dataset.peerCard === nextId);
  });
  applyStageLead();
  refreshActiveSpeakerRibbon();
}
function updateSpeakerFocus(peerId, level) {
  if (state.phase !== 'room') return;
  const peer = participant(peerId);
  if (peer) {
    peer.voiceLevel = Math.max(0, Math.min(1, Number(level) || 0));
  }
  applyActiveSpeaker();
}

const voiceStateSender = createRoomStateSender((update, abort) => api('/api/state', update, {
  signal: AbortSignal.any([abort, AbortSignal.timeout(8000)])
}));
function postState() {
  if (!state.signalingOnline) return; // 'ready' sends the latest complete state.
  voiceStateSender.post({...auth(), muted:state.muted, deafened:state.deafened,
    speaking:state.speaking, voiceLevel:state.voiceLevel});
}

function startVad(track) {
  if (state.vadTimer) clearTimeout(state.vadTimer);
  try { state.vadContext?.close(); } catch {}
  try { state.mutedProbe?.stop(); } catch {} state.mutedProbe = null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx(); state.vadContext = ctx; ctx.resume().catch(() => {});
  ctx.onstatechange = () => { if (state.vadContext === ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  const source = ctx.createMediaStreamSource(new MediaStream([track]));
  const analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0; source.connect(analyser);
  const data = new Float32Array(analyser.fftSize),detector=createVoiceActivityDetector(); let previous = false; let lastSent = 0;
  // 14.0: a switched-off track gives silence, so a copy of it (left on, heard by nobody) tells whether I talk while muted
  let probeAnalyser = null, probeData = null, heardMuted = 0, lastMutedHint = 0;
  if (window.voxoraDesktop && !window.voxoraDesktop.smoke) { try { const probe = track.clone(); probe.enabled = true; state.mutedProbe = probe; probeAnalyser = ctx.createAnalyser(); probeAnalyser.fftSize = 1024; ctx.createMediaStreamSource(new MediaStream([probe])).connect(probeAnalyser); probeData = new Float32Array(probeAnalyser.fftSize); } catch { probeAnalyser = null; } }
  const tick = () => {
    analyser.getFloatTimeDomainData(data); let sum = 0;
    for (const x of data) sum += x*x;
    const rms = Math.sqrt(sum/data.length);
    state.inputLevel = Math.min(1, rms / 0.12);
    if(!document.hidden){
      const value=state.muted?0:loudness(state.inputLevel);
      studio.meterValue(value);
      setMeter(document.getElementById('vnDockMeter'),value);
    }
    const now = performance.now();
    if (probeAnalyser && state.muted && !state.ptt && state.phase === 'room') {
      probeAnalyser.getFloatTimeDomainData(probeData); let sum2 = 0; for (const x of probeData) sum2 += x * x;
      heardMuted = Math.sqrt(sum2 / probeData.length) > 0.035 ? heardMuted + 1 : 0;
      if (heardMuted >= 8 && now - lastMutedHint > 30000) { lastMutedHint = now; heardMuted = 0; showToast('Тебя не слышно — микрофон выключен', 'warn'); const mic = document.getElementById('mute'); mic?.classList.add('muted-talk'); setTimeout(() => mic?.classList.remove('muted-talk'), 2600); }
    } else heardMuted = 0;
    const result=detector.sample({rms,now,muted:state.muted||track.readyState!=='live'||!track.enabled,automatic:state.autoSensitivity,sensitivity:state.sensitivity});
    const {speaking,threshold}=result;state.voiceLevel=result.level;
    const meter = document.visibilityState === 'visible' ? document.getElementById('micLevelFill') : null;
    if (meter) meter.style.width = `${Math.round(state.inputLevel * 100)}%`;
    const marker = document.visibilityState === 'visible' ? document.getElementById('micThresholdMarker') : null;
    if (marker) marker.style.left = `${Math.min(98, Math.max(2, threshold / 0.12 * 100))}%`;
    if (speaking !== state.speaking) {
      state.speaking = speaking;
      const self = participant(state.selfId); if (self) state.participants.set(state.selfId, {...self, speaking, voiceLevel: state.voiceLevel});
      refreshSpeakingUi(state.selfId);
    }
    const self=participant(state.selfId);if(self){self.speaking=speaking;self.voiceLevel=state.voiceLevel;}
    if (document.visibilityState === 'visible') updateAvatarVoiceLevel(state.selfId, state.voiceLevel);
    if (speaking !== previous || (speaking && now - lastSent > 420) || (!speaking && now - lastSent > 2500)) { previous = speaking; lastSent = now; postState(); }
    state.vadTimer = setTimeout(tick, document.visibilityState === 'hidden' ? 100 : 40);
  };
  tick();
}

async function refreshDevices() {
  watchDevices();
  const all = await navigator.mediaDevices.enumerateDevices();
  state.devices = all.filter(d => d.kind === 'audioinput');
  state.outputDevices = all.filter(d => d.kind === 'audiooutput');
  if (outputRouter.preferred() !== state.selectedOutput) void outputRouter.reconnect(state.outputDevices).catch(reportOutputError);
  refreshAudioDeviceUi();
}

function audioDeviceStatus(message,tone='neutral') {
  const status=document.getElementById('audioDeviceStatus');if(status){status.textContent=message;status.dataset.tone=tone;}
}
function refreshAudioDeviceUi(){
  studio.refresh();
  for(const [id,devices,selected,kind] of [['micSelect',state.devices,state.selectedMic,'input'],['outputSelect',state.outputDevices,outputRouter.preferred(),'output']]){
    const select=document.getElementById(id);if(!select)continue;
    const markup=deviceOptions(devices,selected,kind,esc);if(select.dataset.options!==markup){select.innerHTML=markup;select.dataset.options=markup;}
    select.value=selected==='default'?'':selected;
    select.disabled=id==='micSelect'?(state.micSwitchBusy||state.processingBusy):state.outputSwitchBusy;
  }
  document.querySelectorAll('#echoToggle,#noiseToggle,#gainToggle,#noiseGateMode').forEach(el=>el.disabled=state.processingBusy||state.micSwitchBusy);
  const fallback=document.getElementById('outputFallback');
  if (fallback) fallback.hidden=outputRouter.preferred()===state.selectedOutput;
  const noiseChoice=state.noiseSuppression?(document.getElementById('noiseGateMode')?.value==='strong'?'strong':'balanced'):'off';
  document.querySelectorAll('[data-noise-level]').forEach(button=>{
    button.disabled=Boolean(state.processingBusy||state.micSwitchBusy);
    button.setAttribute('aria-checked',String(button.dataset.noiseLevel===noiseChoice));
  });
  const mic=state.localTrack,settings=mic?.getSettings?.()||{};
  const level=document.querySelector('.audio-devices .mic-meter-wrap');
  if (level) level.hidden=state.phase !== 'room';
  if (state.phase !== 'room') {
    const name=document.getElementById('currentMicName'),detail=document.getElementById('currentMicDetail');
    if (name) name.textContent=document.getElementById('micSelect')?.selectedOptions[0]?.textContent || 'Микрофон';
    if (detail) detail.textContent=state.micPermission==='denied'?'Доступ запрещён. Разреши микрофон в настройках системы или браузера.':'Проверь микрофон перед входом в комнату.';
    const status=document.querySelector('.processing-status');
    if (status) status.textContent=state.noiseSuppression?'Шумоподавление включится при подключении микрофона.':'Шумоподавление выключено.';
    return;
  }
  const status=document.querySelector('.processing-status');if(status){const ready=mic?.readyState==='live'&&state.stream?.voxoraProcessing?.engine==='RNNoise';status.dataset.ready=String(Boolean(ready&&state.noiseSuppression));status.textContent=ready?(state.noiseSuppression?'RNNoise работает · 48 кГц · локальная обработка':'Шумоподавление выключено'):'Обработка не подтверждена: переподключи микрофон';}
  const name=document.getElementById('currentMicName');if(name)name.textContent=mic?.readyState==='live'?(mic.label||'Микрофон подключён'):'Микрофон недоступен';
  const detail=document.getElementById('currentMicDetail');if(detail)detail.textContent=onFallbackMicrophone()?FALLBACK_MIC_COPY:mic?.readyState==='live'?`${settings.sampleRate?Math.round(settings.sampleRate/1000)+' кГц · ':''}${state.muted?'Не передаётся в комнату':'Передаётся участникам'}`:'Выбери устройство или подключи микрофон заново';
}
let micUiRevision=0,outputOperations=0;
async function switchMic(deviceId,{quiet=false,fallbackFor=''}={}) {
  if(state.processingBusy)return false;
  if(state.phase!=='room'){
    if (state.stream) stopLobbyMeter(false);
    state.selectedMic = deviceId || '';
    try { localStorage.setItem('voxora-direct-mic', state.selectedMic); }
    catch { refreshAudioDeviceUi(); audioDeviceStatus('Микрофон выбран только на этот запуск. Нет доступа к хранилищу.', 'warn'); return true; }
    refreshAudioDeviceUi();
    if (!quiet) audioDeviceStatus('Микрофон выбран — применится при входе в комнату.', 'good');
    return true;
  }
  if (!quiet) state.micRecoveryBusy = false;
  const session=state.selfId,revision=++micUiRevision;state.micSwitchBusy=true;refreshAudioDeviceUi();audioDeviceStatus('Подключаем микрофон…');
  try {
    await microphoneSwitcher.switch(deviceId, {fallbackFor});
    if(session!==state.selfId||revision!==micUiRevision)return false;
    withdrawMicrophoneOffer();
    rememberSession(state);
    void refreshDevices().catch(()=>{});
    if (!quiet) { audioDeviceStatus('Микрофон подключён. Настройка сохранена.','good'); showToast('Микрофон изменён','good',{key:'microphone'}); }
    return true;
  } catch(error) {
    if(error.name==='AbortError'||quiet)return false;
    if(session!==state.selfId||revision!==micUiRevision||state.phase!=='room')return false;
    if(state.localTrack?.readyState!=='live'){setMuted(true,{cue:false});state.speaking=false;state.voiceLevel=0;postState();refreshLocalControlUi();}
    const message=microphoneError(error);audioDeviceStatus(message,'warn');showToast(message,'warn',{key:'microphone'});return false;
  } finally {if(revision===micUiRevision){state.micSwitchBusy=false;refreshAudioDeviceUi();resumeInputDeviceCheck();}}
}

function reportOutputError(error){
  const message=error?.rollbackFailed?'Часть потоков не вернулась на прежний выход. Переподключи наушники и повтори выбор.':'Не удалось переключить звук. Проверь подключение и разрешение на аудиовыход.';
  audioDeviceStatus(message,'warn');showToast(message,'warn',{key:'audio-output'});
}
async function switchOutput(deviceId) {
  outputOperations++;state.outputSwitchBusy=true;refreshAudioDeviceUi();audioDeviceStatus('Переключаем звук…');
  try{await outputRouter.select(deviceId||'');audioDeviceStatus('Голос, трансляция и сигналы используют выбранный выход.','good');showToast('Аудиовыход изменён','good',{key:'audio-output'});return true;}
  catch(error){reportOutputError(error);return false;}
  finally{state.outputSwitchBusy=--outputOperations>0;refreshAudioDeviceUi();}
}

async function applyAudioProcessing(key,value) {
  if(state.processingBusy||state.micSwitchBusy)return;
  const track=state.localTrack,session=state.selfId;
  const next={echoCancellation:state.echoCancellation,noiseSuppression:state.noiseSuppression,autoGainControl:state.autoGainControl,[key]:value};
  if(state.phase!=='room'||!track?.applyConstraints||track.readyState!=='live'){
    Object.assign(state,next);
    for(const [name,pref] of [['echoCancellation','echo'],['noiseSuppression','noise'],['autoGainControl','gain']])try{localStorage.setItem('voxora-'+pref,state[name]?'1':'0');}catch{}
    for(const [id,name] of [['echoToggle','echoCancellation'],['noiseToggle','noiseSuppression'],['gainToggle','autoGainControl']]){const el=document.getElementById(id);if(el)el.checked=state[name];}
    refreshAudioDeviceUi();
    audioDeviceStatus('Настройка сохранена и применится при входе в комнату.','good');
    return;
  }
  state.processingBusy=true;refreshAudioDeviceUi();
  try {
    await track.applyConstraints(next);
    if(track!==state.localTrack||session!==state.selfId)return;
    Object.assign(state,next);
    for(const [name,pref] of [['echoCancellation','echo'],['noiseSuppression','noise'],['autoGainControl','gain']])localStorage.setItem('voxora-'+pref,state[name]?'1':'0');
    audioDeviceStatus('Обработка обновлена. Запиши голос в разделе «Сравнить обработку».','good');
  } catch(error){if(track===state.localTrack&&session===state.selfId)audioDeviceStatus(error.message||'Не удалось изменить обработку голоса','warn');}
  finally{
    state.processingBusy=false;
    resumeInputDeviceCheck();
    for(const [id,name] of [['echoToggle','echoCancellation'],['noiseToggle','noiseSuppression'],['gainToggle','autoGainControl']]){const el=document.getElementById(id);if(el)el.checked=state[name];}
    refreshAudioDeviceUi();
  }
}

function setSensitivity(value) {
  state.sensitivity = Math.max(10, Math.min(100, Number(value) || 65));
  localStorage.setItem('voxora-sensitivity', String(state.sensitivity));
}

function readAvatarFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

async function decodeAvatarFile(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {imageOrientation:'from-image'});
      return {source:bitmap, width:bitmap.width, height:bitmap.height, close:()=>bitmap.close?.()};
    } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Браузер не смог открыть это изображение'));
      element.src = url;
    });
    return {source:image, width:image.naturalWidth, height:image.naturalHeight, close:()=>URL.revokeObjectURL(url)};
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function avatarFileToData(file) {
  if (!file || !AVATAR_MIMES.has(String(file.type || '').toLowerCase())) throw new Error('Выбери изображение PNG, JPG, WebP или GIF');
  if (file.size > AVATAR_SOURCE_LIMIT) throw new Error('Исходное изображение должно быть меньше 20 МБ');
  const direct = await readAvatarFile(file);
  if (direct.length <= AVATAR_DATA_LIMIT) return direct;
  if (file.type === 'image/gif') throw new Error('GIF должен быть не больше 20 МБ');

  const decoded = await decodeAvatarFile(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error('Изображение имеет неверный размер');
    for (const size of [512, 420, 320]) {
      const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d', {alpha:false});
      if (!ctx) throw new Error('Браузер не поддерживает обработку изображений');
      ctx.fillStyle = '#10131c'; ctx.fillRect(0, 0, size, size);
      const scale = Math.max(size / decoded.width, size / decoded.height);
      const width = decoded.width * scale, height = decoded.height * scale;
      ctx.drawImage(decoded.source, (size - width) / 2, (size - height) / 2, width, height);
      for (const [mime, quality] of [['image/webp',.9],['image/webp',.76],['image/jpeg',.82],['image/jpeg',.68]]) {
        const result = canvas.toDataURL(mime, quality);
        if (/^data:image\/(?:webp|jpeg);base64,/i.test(result) && result.length <= AVATAR_DATA_LIMIT) return result;
      }
    }
  } finally { decoded.close(); }
  throw new Error('Не удалось безопасно сжать изображение. Выбери файл поменьше.');
}

function appearanceThemeName(value) {
  return ({obsidian:'Obsidian',neon:'Neon Pulse',glass:'Glass Night',royal:'Royal',minimal:'Minimal Pro'})[value] || value;
}
function appearanceFrameName(value) {
  return ({none:'Без рамки',line:'Линия',soft:'Акцент',signature:'Штрих',gold:'Двойная',crystal:'Пунктир',cyber:'Скобки',royal:'Свечение'})[value] || value;
}
function roomMoodName(value) {
  return ({aurora:'Aurora',nebula:'Nebula',horizon:'Horizon',grid:'Digital Grid',void:'Pure Void'})[value] || value;
}
function roomViewName(value) {
  return ({field:'Поле',grid:'Плитки',stage:'Сцена',compact:'Список'})[value] || value;
}

function openAppearance(focus = '') {
  openAppearanceStudio({state, esc, icon, avatarMarkup, avatarFileToData, pushProfile, avatarStorage, api, auth, applyRoomMeta, applyAppearance, saveAppearancePrefs, renderRoom, renderLobby, showToast, resolvedPerformanceMode, PROFILE_ACCENTS, ROOM_EMBLEMS}, typeof focus === 'string' ? focus : '');
}

// Palette rows use the same icon set as the rest of the app (glyphs stay as a fallback).
const PALETTE_ICONS = {watch:'tv',invite:'link',mic:'mic',deafen:'headphones',ptt:'volume',soundboard:'music',view:'grid',appearance:'palette',events:'clock',repair:'refresh',settings:'settings'};
function openCommandPalette() {
  document.querySelector('.command-palette-bg')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg command-palette-bg';
  const quickSounds = quickSoundItems();
  const actions = [
    {id:'invite', icon:'↗', title:'Пригласить друзей', hint:'Ссылка и системное меню поделиться', keys:keyLabel(keymap.invite), run:()=>copyInvite()},
    {id:'mic', icon:'🎙', title:state.muted?'Включить микрофон':'Выключить микрофон', hint:state.ptt?'Сейчас включено «Говорить по нажатию»':'Мгновенное переключение', keys:keyLabel(keymap.mute), run:()=>!state.ptt&&setMuted(!state.muted)},
    {id:'deafen', icon:'🎧', title:state.deafened?'Вернуть звук':'Не слышать никого', hint:'Голоса и саундборд', keys:keyLabel(keymap.deafen), run:()=>toggleDeafen()},
    {id:'ptt', icon:'PTT', title:state.ptt?'Выключить «Говорить по нажатию»':'Включить «Говорить по нажатию»', hint:'Говорить только пока удерживаешь кнопку', keys:'', run:()=>togglePtt()},
    {id:'soundboard', icon:'♫', title:'Открыть саундборд', hint:'Мяу, кря и свои звуки', keys:keyLabel(keymap.soundboard), run:()=>openSoundboard()},
    {id:'view', icon:'▦', title:`Вид комнаты: ${roomViewName(state.roomView)}`, hint:'Выбрать расположение участников', keys:'', run:()=>openRoomView()},
    {id:'appearance', icon:'✦', title:'Профиль и оформление VEYNELO', hint:'Аватар, тема, рамка и анимации', keys:keyLabel(keymap.appearance), run:()=>openAppearance()},
    {id:'events', icon:'≡', title:'События комнаты', hint:'Что происходило в текущей сессии', keys:'', run:()=>openRoomEvents()},
    {id:'repair', icon:'↻', title:'Восстановить связь', hint:'Перепроверить связь с сервером и людьми', keys:'', run:()=>repairConnections(null)},
    {id:'watch', icon:'📺', title:'Смотреть вместе', hint:'YouTube или видеофайл — у всех синхронно', keys:keyLabel(keymap.watch), run:()=>watchTogether.start()},
    {id:'settings', icon:'⚙', title:'Настройки', hint:'Устройства, звук и диагностика', keys:keyLabel(keymap.settings), run:()=>openSettings()},
    ...quickSounds.map((item,index)=>({id:`sound-${item.key}`,icon:item.emoji,title:`Звук: ${item.name}`,hint:`Любимый звук · Alt+${index+1}`,keys:`Alt+${index+1}`,run:()=>runSoundboardItem(item)}))
  ];
  // 12.0: rooms, channels, people, settings and windows — from the lobby as well as from a room.
  const inRoom = state.phase === 'room', openTab = tab => openSettings(tab);
  const everywhere = [
    ...collaborationFeatures.rooms().map(room => ({id: 'room-' + room.id, iconName: 'headphones', title: room.title, hint: `Комната${room.participants ? ' · в ней ' + room.participants : ''}${room.topic ? ' · ' + room.topic : ''}`, keys: '', run: () => inRoom ? (state.roomId === room.id ? showToast('Ты уже в этой комнате', 'neutral') : collaborationFeatures.openRoom(room.id)) : enterRoomById(room.id, room.title)})),
    ...channelsUi.channels().map(c => ({id: 'channel-' + c.id, iconName: 'hash', title: '#' + c.name, hint: 'Канал', keys: '', run: () => channelsUi.open(c.id)})),
    ...friendsUi.friends().map(friend => ({id: 'friend-' + friend.id, iconName: 'users', title: friend.name, hint: 'Друг · написать лично', keys: '', run: () => channelsUi.openDm({id: friend.id, name: friend.name})})),
    ...friendsUi.groups().map(g => ({id: 'group-' + g.id, iconName: 'users', title: g.name, hint: 'Беседа', keys: '', run: () => channelsUi.openGroup({id: g.id, name: g.name})})),
    ...[['audio', 'Настройки: звук и устройства'], ['voice', 'Настройки: обработка голоса, шум, эхо'], ['interface', 'Настройки: сигналы и уведомления'], ['diagnostics', 'Настройки: диагностика связи'], ['about', 'Настройки: о приложении, перенос настроек']].map(([tab, title]) => ({id: 'settings-' + tab, iconName: 'settings', title, hint: 'Открыть раздел настроек', keys: '', run: () => openTab(tab)})),
    {id: 'search-all', iconName: 'search', title: 'Поиск по всей переписке', hint: 'Каналы, личные сообщения, чат комнаты', keys: '', run: () => channelsUi.openSearch()},
    {id: 'saved', iconName: 'bookmark', title: 'Сохранённое', hint: 'Сообщения, которые ты отложил', keys: '', run: () => channelsUi.openSearch({saved: true})},
    {id: 'schedule', iconName: 'calendar', title: 'События сервера', hint: 'Назначить встречу, отметить «иду»', keys: '', run: () => scheduleUi.open()},
    {id: 'notify-center', iconName: 'bell', title: 'Центр уведомлений', hint: 'Что ты пропустил сегодня и вчера', keys: keyLabel(keymap.notifications), run: () => notifyCenter.toggle()},
    {id: 'keys', iconName: 'settings', title: 'Клавиши', hint: 'Назначить свои клавиши для действий', keys: '', run: () => openKeys()},
    ...(window.voxoraDesktop?.setOverlay ? [{id: 'overlay', iconName: 'game', title: 'Оверлей поверх игр', hint: 'Включить, выбрать угол экрана, «только говорящие»', keys: '', run: () => { openSettings(); setTimeout(() => { document.querySelector('.settings-modal-v55 [data-settings-tab="app"]')?.click(); document.querySelector('.settings-modal-v55 #overlayToggle')?.focus(); }, 80); }}] : []),
    {id: 'profile', iconName: 'users', title: 'Мой профиль', hint: 'Статус, «о себе», шапка, чёрный список', keys: '', run: () => friendsUi.profileDialog()},
    ...(inRoom ? [] : [{id: 'look', iconName: 'palette', title: 'Оформление', hint: 'Тема, цвета, аватар', keys: '', run: () => openAppearance()}]),
    ...(window.voxoraDesktop?.getConnection ? [{id: 'server', iconName: 'server', title: 'Серверы и приложение', hint: 'Переключить сервер, трей, автозапуск', keys: '', run: () => openDesktopServerModal()}] : [])
  ];
  const all = [...(inRoom ? actions : []), ...everywhere];
  wrap.innerHTML = `<section class="modal command-palette"><div class="command-search"><span>${icon('search')}</span><input id="commandSearch" autocomplete="off" placeholder="Комната, канал, человек, настройка или действие…" aria-label="Быстрый переход"><kbd>Esc</kbd></div><div class="command-list" id="commandList"></div><footer><span>↑↓ выбрать · Enter выполнить</span><span><kbd>Ctrl</kbd> + <kbd>K</kbd></span></footer></section>`;
  const list = wrap.querySelector('#commandList');
  const input = wrap.querySelector('#commandSearch');
  let visible = all.slice(); let selected = 0;
  const markSelected = () => {
    list.querySelectorAll('[data-command-index]').forEach(btn => {
      btn.classList.toggle('selected', (Number(btn.dataset.commandIndex) || 0) === selected);
    });
  };
  const draw = () => {
    list.innerHTML = visible.length ? visible.map((a,i)=>`<button class="command-item ${i===selected?'selected':''}" data-command-index="${i}"><i>${a.iconName?icon(a.iconName):PALETTE_ICONS[a.id]?icon(PALETTE_ICONS[a.id]):esc(a.icon||'')}</i><span><b>${esc(a.title)}</b><small>${esc(a.hint)}</small></span>${a.keys?`<kbd>${esc(a.keys)}</kbd>`:''}</button>`).join('') : `<div class="command-empty"><b>Ничего не найдено</b><span>Попробуй «звук», «оформление» или «связь».</span></div>`;
    list.querySelectorAll('[data-command-index]').forEach(btn=>btn.addEventListener('mouseenter',()=>{selected=Number(btn.dataset.commandIndex)||0;markSelected();}));
    list.querySelectorAll('[data-command-index]').forEach(btn=>btn.addEventListener('click',()=>execute(Number(btn.dataset.commandIndex)||0)));
  };
  const close = () => { document.removeEventListener('keydown', onKey, true); wrap.remove(); };
  const execute = index => { const action=visible[index]; if(!action)return; close(); setTimeout(()=>action.run(),0); };
  const filter = () => { const q=String(input.value||'').trim().toLowerCase(); const words=q.split(/\s+/).filter(Boolean); visible=all.filter(a=>{const hay=`${a.title} ${a.hint} ${a.id}`.toLocaleLowerCase('ru');return words.every(w=>hay.includes(w));}); if(q.length>=2)visible.push({id:'search-query',iconName:'search',title:`Искать «${String(input.value).trim()}» в переписке`,hint:'Каналы, личные сообщения, чат комнаты',keys:'',run:()=>channelsUi.openSearch({query:String(input.value).trim()})}); selected=0; draw(); };
  const onKey = e => {
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(e.key==='ArrowDown'){e.preventDefault();if(visible.length){selected=(selected+1)%visible.length;draw();list.querySelector('.selected')?.scrollIntoView({block:'nearest'});}return;}
    if(e.key==='ArrowUp'){e.preventDefault();if(visible.length){selected=(selected-1+visible.length)%visible.length;draw();list.querySelector('.selected')?.scrollIntoView({block:'nearest'});}return;}
    if(e.key==='Enter'){e.preventDefault();execute(selected);}
  };
  document.body.appendChild(wrap); draw(); input.addEventListener('input',filter); wrap.addEventListener('mousedown',e=>{if(e.target===wrap)close()}); document.addEventListener('keydown',onKey,true); setTimeout(()=>input.focus(),0);
}

function openShortcuts() {
  document.querySelector('.shortcuts-modal-bg')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg shortcuts-modal-bg';
  const rows = [
    [keyLabel(keymap.mute), 'Включить / выключить микрофон'],
    [keyLabel(keymap.deafen), 'Не слышать / вернуть звук'],
    [pttKeyHint(), 'Говорить по нажатию'],
    [keyLabel(keymap.invite), 'Открыть приглашение'],
    [keyLabel(keymap.appearance), 'Открыть оформление'],
    [keyLabel(keymap.soundboard), 'Открыть саундборд'],
    [keyLabel(keymap.settings), 'Открыть настройки'],
    [keyLabel(keymap.hand), 'Поднять / опустить руку'],
    [keyLabel(keymap.watch), 'Смотреть вместе: видео у всех синхронно'],
    ['Ctrl / ⌘ + K', 'Открыть быстрые действия'],
    ['?', 'Показать горячие клавиши']
  ];
  wrap.innerHTML = `<section class="modal shortcuts-modal"><header><div><span>БЫСТРОЕ УПРАВЛЕНИЕ</span><h3>Горячие клавиши</h3><p>Работают в комнате, пока курсор не находится в поле ввода.</p></div><button id="closeShortcuts" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="shortcut-list">${rows.map(([key,label]) => `<div><span>${label}</span><kbd>${key}</kbd></div>`).join('')}</div><div class="shortcut-note shortcut-chat"><b>В чате</b><span><code>**жирный**</code> <code>*курсив*</code> <code>~~зачёркнутый~~</code> <code>\`код\`</code> <code>||спойлер||</code></span><span><code>/рулетка а, б, в</code> <code>/кубик</code> <code>/монетка</code> · <kbd>↑</kbd> в пустом поле — изменить своё последнее сообщение</span></div><div class="shortcut-note"><b>Подсказка</b><span>На телефоне все основные действия остаются на нижней панели — клавиатура не нужна.</span></div></section>`;
  document.body.appendChild(wrap);
  { const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'secondary-button shortcuts-edit'; edit.dataset.keysEdit = ''; edit.textContent = 'Назначить свои клавиши'; edit.onclick = () => { wrap.querySelector('#closeModal,[data-close],button[aria-label="Закрыть"]')?.click(); wrap.remove(); openKeys(); }; (wrap.querySelector('.modal') || wrap).append(edit); }
  const close = () => { document.removeEventListener('keydown', onKey); wrap.remove(); };
  const onKey = event => { if (event.key === 'Escape' || event.key === '?') close(); };
  wrap.addEventListener('mousedown', event => { if (event.target === wrap) close(); });
  wrap.querySelector('#closeShortcuts')?.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
}

function clearSettingsFilter(wrap) { const status = wrap.querySelector('.settings-search-feedback'); if (status) status.textContent = ''; wrap.querySelectorAll('.search-miss').forEach(x => x.classList.remove('search-miss')); wrap.querySelector('.settings-search-jump')?.remove(); }
// Words that belong to another window: the search offers to open it instead of saying «ничего не нашлось».
const SETTINGS_JUMP_WORDS = {'Оформление': /(^|\s)(тем|оформл|цвет|фон|светл|т[её]мн|акцент|аватар|рамк|внешн|стил|шрифт|скругл|анимац)/, 'Активность': /(^|\s)(игр|понг|крестик|актив|музык|спотифай|spotify)/};
// Everyday words for things the settings call differently.
const SETTINGS_SYNONYMS = [[/^(динамик|колонк)/, 'наушник'], [/^(раци|ptt|пуш)/, 'говорить по нажати'], [/^(перенос|экспорт|импорт)/, 'настройки в файл']];
const {exportSettings, importSettings} = createSettingsTransfer({
  version: CLIENT_VERSION,
  currentAvatar: () => state.avatarData,
  saveAvatar: avatarStorage,
  toast: showToast
});
// «Сбросить раздел»: only the keys of one settings tab go back to their defaults; everything else stays.
const SETTINGS_SECTIONS = {
  audio: ['Звук', ['voxora-audio-quality', 'voxora-gain', 'voxora-direct-mic', 'voxora-direct-output', 'voxora-voice-input', 'voxora-voice-output']],
  voice: ['Голос', ['voxora-noise', 'voxora-noise-gate', 'voxora-echo', 'voxora-auto-sensitivity', 'voxora-sensitivity', 'voxora-level-peers', 'voxora-click-guard', 'voxora-process-audio', 'voxora-audio-profile']],
  interface: ['Уведомления', ['voxora-event-sounds', 'voxora-ui-sound-volume', 'voxora-notify-sound-volume', 'voxora-notify-prefs', 'voxora-soundboard-volume', 'voxora-soundboard-duck-voice']]
};
Object.assign(SETTINGS_SECTIONS, EXTRA_RESET);   // 12.0: Видео, Трансляция, Клавиши, Вид, Приложение
function resetSettingsSection(tab, {ask = true} = {}) {
  const section = SETTINGS_SECTIONS[tab]; if (!section) return -1;
  if (ask && !confirm(`Вернуть раздел «${section[0]}» к исходным настройкам? Остальные разделы не изменятся. Приложение перезагрузится${state.phase === 'room' ? ' — звонок восстановится сам' : ''}.`)) return 0;
  let changed = 0; for (const key of section[1]) if (localStorage.getItem(key) !== null) { localStorage.removeItem(key); changed++; }
  if (ask) location.reload();
  return changed;
}
window.__voxoraSettingsTransfer = {exportSettings, importSettings, resetSettingsSection};
async function playOutputTest(button,signal) {
  if (state.outputTestBusy || signal?.aborted) return false;
  state.outputTestBusy = true;
  const before = button?.textContent || '';
  if (button) { button.disabled = true; button.textContent = 'Проверяем…'; }
  let ctx = null;
  let audio = null;
  let testStream = null;
  const stop=()=>{audio?.pause();if(audio)audio.srcObject=null;testStream?.getTracks().forEach(track=>track.stop());ctx?.close().catch(()=>{});};
  signal?.addEventListener('abort',stop,{once:true});
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('Аудиовыход недоступен');
    ctx = new AudioCtx();
    const destination = ctx.createMediaStreamDestination();
    testStream = destination.stream;
    audio=new Audio();audio.srcObject=destination.stream;audio.autoplay=false;audio.volume=state.outputVoiceLevel/100;state.outputTestAudio=audio;
    await outputRouter.apply(audio);
    if(signal?.aborted)return;
    await ctx.resume();
    if(signal?.aborted)return;
    const master = ctx.createGain();
    master.gain.value = 0.07;
    master.connect(destination);
    const now = ctx.currentTime;
    [[523.25,0],[659.25,0.11],[783.99,0.22]].forEach(([frequency, offset]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const start = now + offset;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.9, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      osc.connect(gain); gain.connect(master);
      osc.start(start); osc.stop(start + 0.2);
    });
    await audio.play();
    await new Promise(resolve => setTimeout(resolve, 620));
    if (signal?.aborted) return false;
    audioDeviceStatus('Тест завершён. Если мелодию не было слышно, проверь выход и системную громкость.','neutral');
    return true;
  } catch (error) {
    if (!signal?.aborted) audioDeviceStatus('Не удалось воспроизвести сигнал. Проверь выбранный выход и громкость.', 'warn');
    return false;
  } finally {
    signal?.removeEventListener('abort',stop);
    if(state.outputTestAudio===audio)state.outputTestAudio=null;
    try { audio?.pause(); } catch {}
    if (audio) audio.srcObject = null;
    testStream?.getTracks().forEach(track=>track.stop());
    try { await ctx?.close(); } catch {}
    state.outputTestBusy = false;
    if (button?.isConnected) { button.disabled = false; button.textContent = before || 'Проверить звук'; }
  }
}

function openSettings(initialSection) {
  document.querySelector('.settings-modal-v55 #closeModal')?.click();
  const supportsOutput = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype && typeof AudioContext!=='undefined' && 'setSinkId' in AudioContext.prototype;
  const wrap = document.createElement('div'); wrap.className = 'modal-bg';
  wrap.innerHTML = `<section class="modal settings-modal-v55" role="dialog" aria-modal="true" aria-labelledby="settingsTitle"><header><div><h3 id="settingsTitle">Настройки</h3></div><button id="closeModal" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <nav class="settings-tabs" aria-label="Разделы настроек"><input type="search" class="settings-search" placeholder="Поиск настроек" aria-label="Поиск по настройкам" autocomplete="off">${(state.phase === 'room' && state.selfId === state.roomOwnerId) ? '<button type="button" data-settings-tab="room">Комната</button>' : ''}<button type="button" data-settings-tab="audio" class="active">Звук</button><button type="button" data-settings-tab="interface">Сигналы</button><button type="button" data-settings-tab="diagnostics">Диагностика</button></nav>
    ${(state.phase === 'room' && state.selfId === state.roomOwnerId) ? `<div class="settings-section room-identity-settings"><div class="setting-heading"><div><b>Образ комнаты</b><span>Название и лёгкая общая аура видны всем. Личная тема каждого участника не меняется.</span></div><span class="mini-status ok">Хозяин</span></div><label class="setting-label">Название</label><div class="room-title-editor"><input id="roomTitleInput" maxlength="48" value="${esc(state.roomTitle || state.roomId)}" aria-label="Название комнаты"><button id="saveRoomTitle" class="secondary-button">Сохранить</button></div><small class="room-title-slug">Ссылка: /room/${esc(state.roomId)}</small><button type="button" class="room-style-link" data-open-room-studio>${roomTile({id:state.roomId,title:state.roomTitle,emblem:state.roomEmblem},{size:'m'})}<span><b>Знак, обложка и акцент комнаты</b><small>Открыть оформление комнаты — изменения видны всем</small></span><em aria-hidden="true">→</em></button><label class="setting-label top-gap" for="roomTopicInput">О чём сейчас</label><div class="room-title-editor"><input id="roomTopicInput" maxlength="120" placeholder="Например: смотрим «Дюну», начинаем в 20:00" value="${esc(state.roomTopic || '')}" aria-label="Тема комнаты"><button id="saveRoomTopic" class="secondary-button">Сохранить</button></div><small class="room-title-slug">Строка под названием комнаты и на её карточке в лобби. Пустая — ничего не показывается.</small><label class="setting-label top-gap" for="roomLimitSelect">Сколько людей помещается</label><select id="roomLimitSelect">${Array.from({length: Math.max(1, (state.maxRoomSize || 6) - 1)}, (_, i) => i + 2).map(n => `<option value="${n}" ${(state.roomLimit || state.maxRoomSize || 6) === n ? 'selected' : ''}>${n}${n === (state.maxRoomSize || 6) ? ' — как на сервере' : ''}</option>`).join('')}</select><label class="toggle-row top-gap"><div><b>Новые участники сначала слушают</b><span>Вошедший не может включить микрофон, пока ты не дашь ему слово в его карточке. Те, кто уже в комнате, говорят как раньше.</span></div><input type="checkbox" id="roomListenOnly" ${state.roomListenOnly ? 'checked' : ''}><i></i></label><label class="setting-label top-gap">Саундборд</label><select id="roomSoundboardPolicy"><option value="everyone" ${state.roomSoundboardPolicy==='everyone'?'selected':''}>Все участники</option><option value="owner" ${state.roomSoundboardPolicy==='owner'?'selected':''}>Только хозяин</option></select><small class="room-title-slug">Ограничение проверяется сервером, а не только интерфейсом.</small></div>` : ''}
    <div class="settings-section audio-devices">
      <div class="audio-heading"><h4>Устройства</h4><button id="refresh" type="button">${icon('refresh')}Обновить список</button></div>
      <div class="audio-device-grid">
        <div class="audio-device-field">
          <label class="device-title" for="micSelect">${icon('mic')}Микрофон</label>
          <select id="micSelect"></select>
          <label class="audio-fader" for="inputVoiceLevel">Мой голос <output for="inputVoiceLevel">${state.inputVoiceLevel}%</output>
            <input type="range" id="inputVoiceLevel" min="1" max="100" value="${state.inputVoiceLevel}">
          </label>
          <button type="button" id="testInput" class="secondary-button">Проверить микрофон</button>
        </div>
        <div class="audio-device-field">
          ${supportsOutput ? `<label class="device-title" for="outputSelect">${icon('headphones')}Наушники и колонки</label><select id="outputSelect"></select>` : `<b class="device-title">${icon('headphones')}Системный выход</b><p>Устройство можно сменить в настройках системы.</p>`}
          <label class="audio-fader" for="outputVoiceLevel">Голоса собеседников <output for="outputVoiceLevel">${state.outputVoiceLevel}%</output>
            <input type="range" id="outputVoiceLevel" min="1" max="100" value="${state.outputVoiceLevel}">
          </label>
          <button type="button" id="testOutput" class="secondary-button">Проверить звук</button>
        </div>
      </div>
      <p id="outputFallback" hidden>Звук идёт через системный выход. Выбранное устройство подключится при возвращении.</p>
      <div class="audio-current" ${state.phase === 'room' ? '' : 'hidden'}><b id="currentMicName"></b><span id="currentMicDetail"></span></div>
      <div class="mic-meter-wrap" hidden><div class="mic-meter"><i id="micLevelFill"></i><em id="micThresholdMarker"></em></div></div>
      <div id="inputTestMeter" hidden><meter min="0" max="100" value="0" aria-label="Сигнал до обработки"></meter><span></span></div>
      <p id="audioDeviceStatus" class="audio-device-status" role="status"></p>
      <div class="check-all"><button type="button" id="checkAll" class="primary">Проверить всё</button><span>Скажи пару слов за 3 секунды. Затем проверим звук и связь с сервером. Запись не ведётся.</span><ol id="checkAllResult" hidden></ol></div>
      <div class="audio-shortcuts">
        <div class="voice-mode-setting"><div><b>Говорить по нажатию</b><small>Удерживай <kbd>${esc(pttKeyHint())}</kbd> или кнопку микрофона в звонке.</small></div><button id="ptt" type="button" aria-pressed="${state.ptt}" aria-label="Переключить «Говорить по нажатию»"><small>${state.ptt?'Включено':'Выключено'}</small></button></div>
      </div>
    </div>
    <div class="settings-section audio-quality">
      <div class="setting-heading"><div><b>Качество передачи</b><span>Opus адаптируется к размеру комнаты и состоянию сети.</span></div><span class="mini-status ok">${Math.round(audioBitrateTarget()/1000)} Кбит/с</span></div>
      <label class="setting-label" for="audioQualitySelect">Профиль</label>
      <select id="audioQualitySelect">
        <option value="auto" ${state.audioQuality==='auto'?'selected':''}>Авто — рекомендовано</option>
        <option value="studio" ${state.audioQuality==='studio'?'selected':''}>Максимум — до 96 Кбит/с</option>
        <option value="balanced" ${state.audioQuality==='balanced'?'selected':''}>Баланс — 64 Кбит/с</option>
        <option value="economy" ${state.audioQuality==='economy'?'selected':''}>Экономия — 40 Кбит/с</option>
      </select>
      <label class="setting-label top-gap" for="latencyModeSelect">Задержка и буфер</label>
      <select id="latencyModeSelect">
        <option value="low" ${state.latencyMode==='low'?'selected':''}>Минимальная — игры и мгновенный отклик</option>
        <option value="balanced" ${state.latencyMode==='balanced'?'selected':''}>Сбалансированная — автоадаптация</option>
        <option value="stable" ${state.latencyMode==='stable'?'selected':''}>Стабильная — слабый Wi‑Fi / 4G</option>
      </select>
      <label class="setting-label top-gap" for="connectionModeSelect">Способ связи</label>
      <select id="connectionModeSelect">
        <option value="auto" ${state.connectionMode==='auto'?'selected':''}>Авто — прямая связь + автопереход на сервер</option>
        <option value="direct-prefer" ${state.connectionMode==='direct-prefer'?'selected':''}>Приоритет прямой P2P</option>
        <option value="relay" ${state.connectionMode==='relay'?'selected':''}>Через сервер — TURN UDP/TCP</option>
      </select>
      <div class="adaptive-audio-note"><span>Сейчас</span><b>${audioQualityLabel()} · ${Math.round(audioBitrateTarget()/1000)} Кбит/с · ${latencyModeLabel()}</b><small>${state.audioQuality === 'auto' ? 'VEYNELO сама уменьшает исходящий трафик при большой комнате или слабой сети.' : 'Фиксированный профиль действует для новых и текущих соединений.'}</small></div>
    </div>
    <div class="settings-section processing">
      <div class="setting-heading"><div><b>Обработка голоса</b><span>Работает прямо в браузере на твоём устройстве.</span></div></div>
      <p class="processing-status" role="status">${state.stream?.voxoraProcessing?.engine==='RNNoise'?'RNNoise загружен · 48 кГц · обработка локально':'Обработка не подтверждена: переподключи микрофон'} · ${state.noiseSuppression?'включена':'выключена'}</p>
      <div class="noise-level" role="radiogroup" aria-label="Шумоподавление"><span>Шумоподавление</span><div>${[['off','Выкл','Голос как есть'],['balanced','Обычное','Убирает фон, речь не трогает'],['strong','Сильное','Шумная комната, клавиатура']].map(([v,t,d])=>`<button type="button" role="radio" data-noise-level="${v}" aria-checked="${(!state.noiseSuppression?'off':(localStorage.getItem('voxora-noise-gate')==='strong'?'strong':'balanced'))===v}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>
      <details class="noise-fine"><summary>Тонкая настройка</summary>
      <label class="setting-label" for="noiseGateMode">Остаточный шум в паузах</label><select id="noiseGateMode"><option value="balanced">Мягкое подавление</option><option value="strong">Усиленное — может приглушать тихую речь</option><option value="off">Только RNNoise, без подавления пауз</option></select>
      <label class="toggle-row"><div><b>Подавление эха</b><span>Полезно при колонках или встроенном микрофоне.</span></div><input id="echoToggle" type="checkbox" ${state.echoCancellation?'checked':''}><i></i></label>
      <label class="toggle-row"><div><b>Шумоподавление RNNoise</b><span>Локальная обработка голоса: снижает фоновый шум, в том числе во время речи. Проверь результат в наушниках.</span></div><input id="noiseToggle" type="checkbox" ${state.noiseSuppression?'checked':''}><i></i></label></details>
      <label class="toggle-row"><div><b>Автогромкость микрофона</b><span>Выравнивает слишком тихий или громкий голос.</span></div><input id="gainToggle" type="checkbox" ${state.autoGainControl?'checked':''}><i></i></label>
      <label class="toggle-row"><div><b>Глушить щелчки клавиатуры и мыши</b><span>Короткие щелчки в паузах не открывают микрофон. Начало фразы может стать на долю секунды тише.</span></div><input id="clickGuardToggle" type="checkbox" ${state.clickGuard?'checked':''}><i></i></label>
      <label class="toggle-row"><div><b>Выравнивать громкость собеседников</b><span>Тихие становятся громче, громкие — тише. Твои ползунки громкости продолжают действовать.</span></div><input id="levelPeersToggle" type="checkbox" ${state.levelPeers?'checked':''}><i></i></label>
      <label class="toggle-row"><div><b>Авточувствительность</b><span>VEYNELO сама отделяет голос от фонового шума.</span></div><input id="autoSensitivityToggle" type="checkbox" ${state.autoSensitivity?'checked':''}><i></i></label>
      <div class="sensitivity-row ${state.autoSensitivity?'disabled':''}" id="sensitivityRow"><div><span>Чувствительность</span><b id="sensitivityValue">${state.sensitivity}%</b></div><input id="sensitivity" type="range" min="10" max="100" value="${state.sensitivity}" ${state.autoSensitivity?'disabled':''}></div>
    </div>
    <div class="settings-section interface-sounds">
      <div class="setting-heading"><div><b>Звуки интерфейса</b><span>Локальные сигналы действий — собеседники их не слышат.</span></div><span class="mini-status ok">${state.uiSoundVolume}%</span></div>
      <label class="toggle-row"><div><b>Сигналы событий</b><span>Подключение, выход, микрофон, наушники и «Говорить по нажатию».</span></div><input id="eventSoundsToggle" type="checkbox" ${state.eventSounds?'checked':''}><i></i></label>
      <div class="ui-sound-volume"><div><span>Громкость сигналов</span><b id="uiSoundVolumeValue">${state.uiSoundVolume}%</b></div><input id="uiSoundVolume" type="range" min="0" max="100" value="${state.uiSoundVolume}"></div>
      <div class="ui-sound-volume"><div><span>Уведомления от других <small>сообщения, упоминания, рука, вход и выход</small></span><b id="notifySoundVolumeValue">${state.notifySoundVolume}%</b></div><input id="notifySoundVolume" type="range" min="0" max="100" value="${state.notifySoundVolume}"></div>
      <div class="ui-sound-volume"><div><span>Саундборд <small>эффекты, которые запускают участники</small></span><b id="boardSoundVolumeValue">${state.soundboardVolume}%</b></div><input id="boardSoundVolume" type="range" min="0" max="100" value="${state.soundboardVolume}"></div>
      <div class="ui-tone-preview-grid" aria-label="Предпрослушивание звуков">
        <button type="button" data-ui-tone="connected"><span>${icon('login')}</span>Подключение</button>
        <button type="button" data-ui-tone="disconnected"><span>${icon('leave')}</span>Отключение</button>
        <button type="button" data-ui-tone="join"><span>${icon('userPlus')}</span>Кто-то вошёл</button>
        <button type="button" data-ui-tone="leave"><span>${icon('userMinus')}</span>Кто-то вышел</button>
        <button type="button" data-ui-tone="unmute"><span>${icon('mic')}</span>Микрофон вкл.</button>
        <button type="button" data-ui-tone="mute"><span>${icon('micOff')}</span>Микрофон выкл.</button>
        <button type="button" data-ui-tone="undeafen"><span>${icon('volume')}</span>Звук включён</button>
        <button type="button" data-ui-tone="deafen"><span>${icon('volumeOff')}</span>Звук выключен</button>
        <button type="button" data-ui-tone="hand"><span>✋</span>Рука поднята</button>
        <button type="button" data-ui-tone="message"><span>${icon('chat')}</span>Сообщение</button>
        <button type="button" data-ui-tone="mention"><span>@</span>Тебя позвали</button>
      </div>
      <button id="openShortcuts" class="secondary-button shortcut-settings-button">Горячие клавиши <kbd>?</kbd></button>
      <button id="openAboutAndu" class="secondary-button shortcut-settings-button">Как работает VEYNELO <span><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,8h10M9,4l4,4l-4,4></path></svg></span></button>
    </div>
    ${window.voxoraDesktop?.notify ? `<div class="settings-section interface-sounds notify-settings"><div class="setting-heading"><div><b>Уведомления вне приложения</b><span>Карточка в углу экрана в стиле твоей темы, когда окно VEYNELO не на виду.</span></div></div>
      ${NOTIFY_KINDS_UI.map(([kind, label]) => `<label class="toggle-row"><div><b>${label}</b></div><input type="checkbox" data-notify-kind="${kind}" ${notifyPrefs()[kind] ? 'checked' : ''}><i></i></label>`).join('')}
      <div class="notify-grid"><div><label class="setting-label" for="notifySeconds">Сколько показывать</label><select id="notifySeconds">${[[3, '3 секунды'], [6, '6 секунд'], [10, '10 секунд']].map(([v, t]) => `<option value="${v}" ${notifyPrefs().seconds === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label class="setting-label" for="notifyCorner">Угол экрана</label><select id="notifyCorner">${[['bottom-right', 'Справа снизу'], ['bottom-left', 'Слева снизу'], ['top-right', 'Справа сверху'], ['top-left', 'Слева сверху']].map(([v, t]) => `<option value="${v}" ${notifyPrefs().corner === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <button type="button" id="notifyTest" class="secondary-button">Проверить</button></div>` : ''}
    ${window.voxoraDesktop?.setOverlay ? `<div class="settings-section interface-sounds game-overlay-settings"><div class="setting-heading"><div><b>Оверлей поверх игр</b><span>Кто в звонке и кто говорит — маленькой плашкой в углу экрана, пока ты в игре. Клики проходят в игру.</span></div></div>
      <label class="toggle-row"><div><b>Показывать оверлей</b><span>Появляется, когда окно VEYNELO не в фокусе. Работает в оконном и «полноэкранном в окне» режиме игры.</span></div><input id="overlayToggle" type="checkbox" ${localStorage.getItem('voxora-overlay')==='1'?'checked':''}><i></i></label>
      <label class="setting-label" for="overlayCorner">Угол экрана</label><select id="overlayCorner">${[['top-left','Слева сверху'],['top-right','Справа сверху'],['bottom-left','Слева снизу'],['bottom-right','Справа снизу']].map(([v,t])=>`<option value="${v}" ${(localStorage.getItem('voxora-overlay-corner')||'top-left')===v?'selected':''}>${t}</option>`).join('')}</select>
      <label class="toggle-row"><div><b>Только говорящие</b><span>Показывать в оверлее лишь тех, кто сейчас говорит.</span></div><input id="overlaySpeakers" type="checkbox" ${localStorage.getItem('voxora-overlay-speakers')==='1'?'checked':''}><i></i></label></div>` : ''}
    <div class="settings-section diagnostics"><div class="setting-heading"><div><b>Связь и звук</b><span data-call-hint></span></div><span class="mini-status"></span></div>
      <div class="diagnostic-actions">
        <button id="runNetworkTest" class="secondary-button network-test-button" ${state.networkTestBusy ? 'disabled' : ''}>${state.networkTestBusy ? 'Проверяем сеть…' : 'Проверить сеть'}</button>
        <button id="repairConnections" ${state.phase==='room'?'':'hidden'} class="secondary-button repair-button" ${state.manualRepairBusy ? 'disabled' : ''}>${state.manualRepairBusy ? 'Восстанавливаем…' : 'Восстановить связь'}</button>
        <button id="copyDiagnostics" class="secondary-button diagnostic-copy">Посмотреть отчёт</button>
      </div>
      <div class="call-measures" data-live-network></div>
      <div id="networkTestResult" class="network-test-result ${state.networkTestResult?.tone || ''}">${networkTestResultMarkup()}</div>
    </div>
  </section>`;
  document.body.appendChild(wrap);
  collaborationFeatures.mountSettings(wrap);
  const content=document.createElement('div');content.className='settings-content';
  wrap.querySelectorAll('.settings-section').forEach(section=>content.append(section));
  wrap.querySelector('.settings-modal-v55').append(content);
  wrap.querySelector('[data-settings-tab="audio"]').insertAdjacentHTML('afterend','<button type="button" data-settings-tab="voice">Обработка голоса</button>');
  wrap.querySelector('.settings-tabs').insertAdjacentHTML('beforeend','<button type="button" data-settings-tab="about">О приложении</button>');
  // Each section gets its icon (same Lucide set as the rest of the app).
  const SETTINGS_ICONS={room:'crown',audio:'headphones',voice:'mic',interface:'volume',diagnostics:'shield',about:'spark',appearance:'palette',activity:'game'};
  wrap.querySelectorAll('.settings-tabs [data-settings-tab]').forEach(b=>{const name=SETTINGS_ICONS[b.dataset.settingsTab]||(/Оформ/.test(b.textContent)?'palette':/Игр/.test(b.textContent)?'game':'');if(name&&!b.querySelector('svg'))b.insertAdjacentHTML('afterbegin',icon(name));});
  content.insertAdjacentHTML('beforeend',`<section class="settings-section application-about"><span class="about-mark">${markSvg({size:56,tile:true})}</span><h2 aria-label="VEYNELO">${wordmarkSvg({height:40})}</h2><p>Голос, игры и общение на вашем сервере.</p><dl><div><dt>Продукт</dt><dd>Команда VEYNELO</dd></div><div><dt>Разделы</dt><dd><a href="/welcome" target="_blank" rel="noopener">О продукте</a> · <a href="/changelog" target="_blank" rel="noopener">Обновления</a> · <a href="/privacy" target="_blank" rel="noopener">Приватность</a> · <a href="/terms" target="_blank" rel="noopener">Правила</a></dd></div></dl><dl class="about-facts"><div><dt>Версия</dt><dd>${CLIENT_VERSION}</dd></div><div><dt>Сервер</dt><dd>${esc(location.host)}${state.serverVersion ? ` · версия ${esc(state.serverVersion)}` : ''}</dd></div></dl><div class="about-actions"><button type="button" class="secondary-button" id="aboutWhatsNew">Что нового</button><button type="button" class="secondary-button" id="aboutCopyReport">Посмотреть отчёт о связи</button></div><div data-app-updates-panel></div><details class="about-licenses"><summary>Сообщить о проблеме или предложить функцию</summary><p>Отчёт готовится на этом устройстве. Вы сами решаете, кому его отправить.</p><div data-support-settings></div></details><details class="about-licenses"><summary>Лицензии</summary><ul><li>Значки интерфейса — Lucide (ISC).</li><li>Шумоподавление — @sapphi-red/web-noise-suppressor (MIT) и RNNoise (BSD, обёртка Apache-2.0).</li><li>Компоненты оболочки Windows — Wry и Tao.</li><li>Звуки интерфейса и тем — собственные, синтезируются в приложении.</li><li>Записи животных в саундборде — лицензии в файле SOUND_LICENSES.md на сервере.</li></ul></details><div class="settings-transfer"><button type="button" class="secondary-button" id="exportSettings">Сохранить настройки в файл</button><button type="button" class="secondary-button" id="importSettings">Загрузить из файла</button><input type="file" id="importSettingsFile" accept="application/json,.json" hidden><small>Имя, аватар, оформление и настройки. Для входа в аккаунт понадобится пароль.</small></div></section>`);
  content.insertAdjacentHTML('beforeend','<div class="settings-reset" hidden><button type="button" class="secondary-button" id="resetSettingsSection">Сбросить раздел</button><small>Вернёт настройки этого раздела к исходным. Остальные разделы не изменятся.</small></div>');
  const previousFocus=document.activeElement,controller=new AbortController();
  const audioPanel = content.querySelector('.audio-devices');
  const shortcuts = audioPanel.querySelector('.audio-shortcuts');
  const holdToSpeak = shortcuts.querySelector('.voice-mode-setting');
  const suppression = content.querySelector('.noise-level');
  const closeMicComparison = audioPanel && mountMicComparison(audioPanel, {
    openMicrophone:(id, options) => openMicrophone(id, {...options, fallback:false}),
    processingEnabled: () => state.noiseSuppression,
    routeOutput:target => outputRouter.apply(target),
    registerOutput:target => { target.volume=.65*state.outputVoiceLevel/100; state.comparisonAudio = target; return () => { if (state.comparisonAudio === target) state.comparisonAudio = null; }; }
  });
  const {stop:stopNetworkPanel,refresh:refreshLiveNetwork} = mountCallHealth(wrap,state,CLIENT_VERSION);
  const unmountUpdates = mountUpdateSettingsPanel(wrap.querySelector('[data-app-updates-panel]'), {
    clientVersion: CLIENT_VERSION, inRoom: updateBlocked, toast: (message, tone) => showToast(message, tone),
  });
  const close = () => {stopNetworkPanel();unmountUpdates?.();closeMicComparison?.();controller.abort();wrap.remove();restoreFocus(previousFocus);};
  for(const [title,before,action] of [['Оформление','interface',()=>openAppearance('interface')],['Активность','diagnostics',()=>collaborationFeatures.openActivity()]]){const button=document.createElement('button');button.type='button';button.innerHTML=icon(title==='Активность'?'game':'palette')+esc(title);button.onclick=()=>{close();action();};wrap.querySelector(`[data-settings-tab="${before}"]`).before(button);}
  bindDialog(wrap,close,wrap.querySelector('#closeModal'));
  refreshAudioDeviceUi();
  refreshDevices().catch(()=>audioDeviceStatus('Не удалось получить список устройств. Попробуй обновить его.','warn'));
  const meterFill = wrap.querySelector('#micLevelFill'); if (meterFill) meterFill.style.width = `${Math.round(state.inputLevel*100)}%`;
  wrap.querySelector('#closeModal').addEventListener('click', close);
  // 12.0: ten sections in one order; the new ones are built in settings-extra.js.
  restructureSettings({wrap, content, icon, close, inRoom: state.phase === 'room', codecs: SCREEN_CODECS, mountKeys: host => mountKeymapEditor(host, {toast: (m, k) => showToast(m, k), onChange: map => { keymap = map; }}),
    keys: KEY_ACTIONS.map(([id, title]) => [title, keymap[id]]), keyLabel, openKeys, openAppearance, openActivity: () => collaborationFeatures.openActivity(), openMusic: () => collaborationFeatures.openMusic(),
    openServer: window.voxoraDesktop?.getConnection ? () => openDesktopServerModal() : null,
    scheme: () => state.design?.mode || 'dark', setScheme: mode => { state.design = {...state.design, mode}; saveDesign(state.design); applyAppearance(); },
    surface: () => state.design?.surface || 'glass', setSurface: surface => { state.design = {...state.design, surface}; saveDesign(state.design); applyAppearance(); },
    performance: () => state.performanceMode, setPerformance: mode => { state.performanceMode = mode; saveAppearancePrefs(); applyAppearance(); },
    toast: (message, tone) => showToast(message, tone)});
  attachSliders(wrap);
  const sectionPicker = mountSettingsSectionPicker(wrap.querySelector('.settings-tabs'), controller.signal);
  const selectSettingsTab = tab => {
    // Keep a single live control when switching to detailed settings.
    if (tab === 'keys') content.querySelector('.settings-keys').before(holdToSpeak);
    else shortcuts.prepend(holdToSpeak);
    if (tab === 'voice') content.querySelector('.noise-fine').before(suppression);
    else shortcuts.append(suppression);
    holdToSpeak.querySelector('kbd').textContent = pttKeyHint();
    sectionPicker.value = tab;
    content.scrollTop=0;
    const groups = {
      room: ['room-identity-settings'],
      audio: ['audio-devices','audio-quality'],
      voice: ['processing'],
      interface: ['interface-sounds'],
      about: ['application-about'],
      diagnostics: ['diagnostics']
    };
    const shown = SETTINGS_GROUPS[tab] || SETTINGS_GROUPS.audio; void groups;
    wrap.querySelectorAll('.settings-section').forEach(section => { section.hidden = !section.matches(shown); });
    wrap.querySelectorAll('[data-settings-tab]').forEach(button => {button.classList.toggle('active', button.dataset.settingsTab === tab);button.setAttribute('aria-pressed',String(button.dataset.settingsTab===tab));});
    const reset = wrap.querySelector('.settings-reset'); if (reset) { reset.hidden = !SETTINGS_SECTIONS[tab]; reset.dataset.tab = tab; }
  };
  wrap.querySelector('#resetSettingsSection')?.addEventListener('click', () => resetSettingsSection(wrap.querySelector('.settings-reset').dataset.tab));
  wrap.querySelectorAll('[data-settings-tab]').forEach(button => button.addEventListener('click', () => { const q = wrap.querySelector('.settings-search'); if (q) q.value = ''; clearSettingsFilter(wrap); selectSettingsTab(button.dataset.settingsTab); try { localStorage.setItem('voxora-settings-tab', button.dataset.settingsTab); } catch {} }));
  const savedTab = typeof initialSection === 'string' ? initialSection : localStorage.getItem('voxora-settings-tab');
  selectSettingsTab(Array.from(wrap.querySelectorAll('[data-settings-tab]')).some(b => b.dataset.settingsTab === savedTab) ? savedTab : 'audio');
  // Search: show every section that mentions the words, and inside it only the matching rows.
  const search = wrap.querySelector('.settings-search');
  const searchStatus = document.createElement('p');
  searchStatus.className = 'settings-search-feedback';
  searchStatus.setAttribute('role', 'status');
  content.prepend(searchStatus);
  search?.addEventListener('input', () => {
    const typed = search.value.trim().toLocaleLowerCase('ru');
    // Drop the last letter so «эхо» finds «эха», «микрофоны» finds «микрофон».
    const q = SETTINGS_SYNONYMS.find(([re]) => re.test(typed))?.[1] || (typed.length > 2 ? typed.slice(0, -1) : typed);
    clearSettingsFilter(wrap);
    content.scrollTop = 0;
    searchStatus.textContent = '';
    { const reset = wrap.querySelector('.settings-reset'); if (reset && typed.length >= 2) reset.hidden = true; }
    if (typed.length < 2) { selectSettingsTab(wrap.querySelector('[data-settings-tab].active')?.dataset.settingsTab || 'audio'); return; }
    let found = 0;
    wrap.querySelectorAll('.settings-section').forEach(section => {
      const heading = section.querySelector('.setting-heading')?.textContent.toLocaleLowerCase('ru').includes(q) || false;
      const rows = [...section.querySelectorAll('.toggle-row, .noise-level, .check-all, .settings-transfer, .device-actions, .noise-fine')];
      let hit = heading;
      rows.forEach(row => { const m = row.textContent.toLocaleLowerCase('ru').includes(q); if (m) hit = true; row.classList.toggle('search-miss', !heading && !m); if (m && row.tagName === 'DETAILS') row.open = true; });
      if (!hit && section.textContent.toLocaleLowerCase('ru').includes(q)) hit = true;
      section.hidden = !hit; if (hit) found++;
    });
    const jumps = [...wrap.querySelectorAll('.settings-tabs > button:not([data-settings-tab])')].filter(b => SETTINGS_JUMP_WORDS[b.textContent.trim()]?.test(typed)).map(b => [b.textContent.trim(), () => b.click()]);
    // Tray, start with Windows and the server address live in the «Твой сервер» window of the desktop app.
    if (window.voxoraDesktop?.getConnection && /(^|\s)(тре|автозап|запуск|обновл|сворач|адрес|подключ)/.test(typed)) jumps.push(['Приложение и сервер', () => { close(); openDesktopServerModal(); }]);
    if (/^сброс/.test(typed)) jumps.push(['Сбросить раздел', () => { const tab = wrap.querySelector('[data-settings-tab].active')?.dataset.settingsTab; search.value = ''; clearSettingsFilter(wrap); selectSettingsTab(SETTINGS_SECTIONS[tab] ? tab : 'audio'); wrap.querySelector('.settings-reset')?.scrollIntoView({block: 'center'}); wrap.querySelector('#resetSettingsSection')?.focus(); }]);
    if (jumps.length) { const box = document.createElement('p'); box.className = 'settings-search-jump'; box.innerHTML = '<span>Это находится здесь:</span>'; for (const [label, run] of jumps) { const j = document.createElement('button'); j.type = 'button'; j.className = 'secondary-button'; j.textContent = label + ' →'; j.onclick = run; box.append(j); } wrap.querySelector('.settings-section')?.before(box); }
    if (!found && !jumps.length) {
      searchStatus.textContent = 'Ничего не найдено. Попробуй «микрофон», «клавиши» или «уведомления».';
    } else {
      searchStatus.textContent = 'Совпадений по разделам и действиям: ' + (found + jumps.length);
    }
  });
  wrap.querySelector('#overlayToggle')?.addEventListener('change', e => { localStorage.setItem('voxora-overlay', e.currentTarget.checked ? '1' : '0'); syncGameOverlay(true); if (e.currentTarget.checked) showToast('Оверлей появится, когда переключишься в игру', 'good'); });
  wrap.querySelectorAll('[data-notify-kind]').forEach(box => box.addEventListener('change', () => saveNotifyPref(box.dataset.notifyKind, box.checked)));
  wrap.querySelector('#notifySeconds')?.addEventListener('change', e => saveNotifyPref('seconds', Number(e.currentTarget.value)));
  wrap.querySelector('#notifyCorner')?.addEventListener('change', e => saveNotifyPref('corner', e.currentTarget.value));
  // The sample is shown even while VEYNELO is in front (test: true), so the look can be judged right away.
  wrap.querySelector('#notifyTest')?.addEventListener('click', () => callDesktop('notify', {kind: 'dm', test: true, urgent: true, title: 'VEYNELO · тестовое уведомление', body: 'Так выглядит уведомление в твоей теме.', action: 'show-window'}));
  wrap.querySelector('#overlayCorner')?.addEventListener('change', e => { localStorage.setItem('voxora-overlay-corner', e.currentTarget.value); syncGameOverlay(true); });
  wrap.querySelector('#overlaySpeakers')?.addEventListener('change', e => { localStorage.setItem('voxora-overlay-speakers', e.currentTarget.checked ? '1' : '0'); syncGameOverlay(true); });
  mountDeviceChecks(audioPanel, {signal:controller.signal, state, openMicrophone, playOutputTest,
    showToast, version:CLIENT_VERSION, status:audioDeviceStatus, refreshDevices});
  for (const direction of ['input','output']) {
    const id = direction + 'VoiceLevel';
    const slider = audioPanel.querySelector('#' + id);
    slider.addEventListener('input',()=>applyMasterLevel(direction,slider.valueAsNumber));
  }
  wrap.querySelector('#exportSettings')?.addEventListener('click', exportSettings);
  wrap.querySelector('#aboutWhatsNew')?.addEventListener('click', () => { if (!showWhatsNew({version: CLIENT_VERSION, icon})) showToast('Для этой версии список ещё не написан', 'neutral'); });
  wrap.querySelector('#aboutCopyReport')?.addEventListener('click', e => openCallReport(e.currentTarget));
  mountSupportReport(wrap.querySelector('[data-support-settings]'), () => ({
    layout: 'classic', environment: window.voxoraDesktop?.desktop ? 'desktop' : 'browser',
    clientVersion: CLIENT_VERSION, serverVersion: state.serverVersion,
  }));
  wrap.querySelector('#importSettings')?.addEventListener('click', () => wrap.querySelector('#importSettingsFile').click());
  wrap.querySelector('#importSettingsFile')?.addEventListener('change', e => { const f = e.currentTarget.files[0]; e.currentTarget.value = ''; if (f) importSettings(f); });
  // One clear level switch drives the RNNoise toggle and the pause gate below it.
  wrap.querySelectorAll('[data-noise-level]').forEach(button => button.addEventListener('click', () => {
    const level = button.dataset.noiseLevel, toggle = wrap.querySelector('#noiseToggle'), gate = wrap.querySelector('#noiseGateMode');
    wrap.querySelectorAll('[data-noise-level]').forEach(b => b.setAttribute('aria-checked', String(b === button)));
    if (toggle && toggle.checked !== (level !== 'off')) { toggle.checked = level !== 'off'; toggle.dispatchEvent(new Event('change', {bubbles: true})); }
    if (gate && level !== 'off' && gate.value !== level) { gate.value = level; gate.dispatchEvent(new Event('change', {bubbles: true})); }
  }));
  const gateMode=wrap.querySelector('#noiseGateMode');gateMode.value=localStorage.getItem('voxora-noise-gate')||'balanced';
  gateMode.onchange=async()=>{
    const track=state.localTrack, mode=gateMode.value;
    const live=state.phase==='room' && track?.readyState==='live';
    try {
      if (live) {
        await track.applyConstraints({noiseGate:mode});
        if (track!==state.localTrack) return;
      }
      try { localStorage.setItem('voxora-noise-gate',mode); }
      catch { audioDeviceStatus('Не удалось сохранить уровень шумоподавления. Проверь доступ к хранилищу.','warn'); return; }
      audioDeviceStatus(live?'Подавление пауз обновлено.':'Настройка сохранена и применится при входе в комнату.','good');
    } catch (error) {
      gateMode.value=localStorage.getItem('voxora-noise-gate')||'balanced';
      showToast(error.message,'warn');
    } finally { refreshAudioDeviceUi(); }
  };
  wrap.querySelector('#ptt').addEventListener('click',togglePtt);
  wrap.querySelector('#refresh').addEventListener('click', async event => {const button=event.currentTarget;button.disabled=true;try{await refreshDevices();audioDeviceStatus('Список устройств обновлён.','good');}catch{audioDeviceStatus('Не удалось обновить устройства. Проверь доступ к микрофону.','warn');}finally{button.disabled=false;}});
  wrap.querySelector('#saveRoomTitle')?.addEventListener('click', e => saveRoomTitle(wrap.querySelector('#roomTitleInput'), e.currentTarget));
  wrap.querySelectorAll('[data-room-emblem-pick]').forEach(el => el.addEventListener('click', e => saveRoomStyle({emblem:e.currentTarget.dataset.roomEmblemPick}, wrap)));
  wrap.querySelector('[data-open-room-studio]')?.addEventListener('click', () => { wrap.querySelector('#closeModal')?.click(); openAppearance('room'); });
  wrap.querySelector('#roomSoundboardPolicy')?.addEventListener('change', e => saveRoomSoundboardPolicy(e.currentTarget.value));
  const saveRoomOption = async (payload, done) => { try { const result = await api('/api/room/options', {...auth(), ...payload}); applyRoomMeta(result.room); showToast(done, 'good'); } catch (error) { showToast(error.message || 'Не удалось сохранить', 'warn'); } };
  wrap.querySelector('#saveRoomTopic')?.addEventListener('click', () => saveRoomOption({topic: wrap.querySelector('#roomTopicInput').value}, 'Тема комнаты обновлена'));
  wrap.querySelector('#roomTopicInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); wrap.querySelector('#saveRoomTopic').click(); } });
  wrap.querySelector('#roomLimitSelect')?.addEventListener('change', e => saveRoomOption({limit: Number(e.currentTarget.value)}, `В комнату помещается ${e.currentTarget.value}`));
  wrap.querySelector('#roomListenOnly')?.addEventListener('change', e => saveRoomOption({listenOnly: e.currentTarget.checked}, e.currentTarget.checked ? 'Новые участники будут сначала слушать' : 'Все могут говорить сразу'));
  wrap.querySelector('#copyDiagnostics')?.addEventListener('click', e => openCallReport(e.currentTarget));
  wrap.querySelector('#runNetworkTest')?.addEventListener('click', e => runNetworkTest(e.currentTarget, wrap.querySelector('#networkTestResult')));
  wrap.querySelector('#repairConnections')?.addEventListener('click', e => repairConnections(e.currentTarget));
  wrap.querySelector('#openShortcuts')?.addEventListener('click', () => { close(); openShortcuts(); });
  wrap.querySelector('#openAboutAndu')?.addEventListener('click', () => { close(); openLobbyInfo('how'); });
  wrap.querySelector('#micSelect').addEventListener('change', async e => { await switchMic(e.target.value); });
  wrap.querySelector('#outputSelect')?.addEventListener('change', async e => { await switchOutput(e.target.value); collaborationFeatures.refreshScreenStage(); });
  wrap.querySelector('#audioQualitySelect')?.addEventListener('change', async e => {
    state.audioQuality = safeChoice(e.target.value, AUDIO_QUALITY_MODES, 'auto'); state.autoBitrateCurrent = 0;
    localStorage.setItem('voxora-audio-quality', state.audioQuality);
    await maybeAdaptAudioBitrate(true); await refreshAudioBitrate();
    wrap.querySelector('.adaptive-audio-note b').textContent=`${audioQualityLabel()} · ${Math.round(audioBitrateTarget()/1000)} Кбит/с · ${latencyModeLabel()}`;
    wrap.querySelector('.adaptive-audio-note small').textContent=state.audioQuality==='auto'?'VEYNELO сама уменьшает исходящий трафик при большой комнате или слабой сети.':'Фиксированный профиль действует для новых и текущих соединений.';
    wrap.querySelector('.audio-quality .mini-status').textContent=`${Math.round(audioBitrateTarget()/1000)} Кбит/с`;
  });
  wrap.querySelector('#latencyModeSelect')?.addEventListener('change', e => {
    state.latencyMode = safeChoice(e.target.value, LATENCY_MODES, 'low');
    try { localStorage.setItem('voxora-latency-mode', state.latencyMode); } catch {}
    for (const link of state.peers.values()) {
      if (link.voiceReceiver) {
        const nextTarget = targetPlayoutMs({mode: state.latencyMode, quality: link.quality, jitterMs: link.jitterMs ?? 0, lossPct: link.lossPct ?? 0});
        if (nextTarget !== link.appliedPlayoutMs) {
          link.appliedPlayoutMs = applyReceiverLatency(link.voiceReceiver, nextTarget);
        }
      }
    }
    const note = wrap.querySelector('.adaptive-audio-note b');
    if (note) note.textContent = `${audioQualityLabel()} · ${Math.round(audioBitrateTarget()/1000)} Кбит/с · ${latencyModeLabel()}`;
    refreshLiveNetwork();
  });
  wrap.querySelector('#connectionModeSelect')?.addEventListener('change', async e => {
    state.connectionMode = safeChoice(e.target.value, CONNECTION_MODES, 'auto');
    try { localStorage.setItem('voxora-connection-mode', state.connectionMode); } catch {}
    refreshLiveNetwork();
    if (state.phase === 'room' && state.peers.size) {
      const preferRelay = state.connectionMode === 'relay';
      await Promise.allSettled([...state.peers.keys()].map(id => rebuildPeerConnection(id, true, {preferRelay})));
    }
  });
  wrap.querySelector('#echoToggle').addEventListener('change', e => applyAudioProcessing('echoCancellation',e.target.checked));
  wrap.querySelector('#noiseToggle').addEventListener('change', e => applyAudioProcessing('noiseSuppression',e.target.checked));
  wrap.querySelector('#gainToggle').addEventListener('change', e => applyAudioProcessing('autoGainControl',e.target.checked));
  wrap.querySelector('#eventSoundsToggle').addEventListener('change', e => {
    state.eventSounds = e.target.checked;
    localStorage.setItem('voxora-event-sounds', state.eventSounds ? '1' : '0');
    if (state.eventSounds) { ensureUiAudio(); playUiTone('connected', {force:true}); }
  });
  wrap.querySelector('#notifySoundVolume')?.addEventListener('input', e => {
    state.notifySoundVolume = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0));
    localStorage.setItem('voxora-notify-sound-volume', String(state.notifySoundVolume));
    wrap.querySelector('#notifySoundVolumeValue').textContent = `${state.notifySoundVolume}%`;
  });
  wrap.querySelector('#notifySoundVolume')?.addEventListener('change', () => playUiTone('message', {force: true}));
  wrap.querySelector('#boardSoundVolume')?.addEventListener('input', e => {
    state.soundboardVolume = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0));
    localStorage.setItem('voxora-soundboard-volume', String(state.soundboardVolume));
    wrap.querySelector('#boardSoundVolumeValue').textContent = `${state.soundboardVolume}%`;
  });
  wrap.querySelector('#uiSoundVolume')?.addEventListener('input', e => {
    state.uiSoundVolume = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0));
    localStorage.setItem('voxora-ui-sound-volume', String(state.uiSoundVolume));
    wrap.querySelector('#uiSoundVolumeValue').textContent = `${state.uiSoundVolume}%`;
  });
  // 14.0: a switch on every sound tile
  { const off = tonesOff(); wrap.querySelectorAll('[data-ui-tone]').forEach(button => { if (button.nextElementSibling?.classList.contains('tone-switch')) return;
      const kind = button.dataset.uiTone, label = document.createElement('label'); label.className = 'tone-switch'; label.title = 'Включён ли этот звук';
      label.innerHTML = '<input type="checkbox"><span></span>'; const box = label.querySelector('input'); box.checked = !off.has(kind); box.setAttribute('aria-label', 'Звук «' + button.textContent.trim() + '»');
      button.classList.toggle('tone-is-off', !box.checked);
      box.addEventListener('change', () => { const set = tonesOff(); if (box.checked) set.delete(kind); else set.add(kind); localStorage.setItem('voxora-tones-off', JSON.stringify([...set])); button.classList.toggle('tone-is-off', !box.checked); });
      const cell = document.createElement('div'); cell.className = 'tone-cell'; button.replaceWith(cell); cell.append(button, label); }); }
  wrap.querySelectorAll('[data-ui-tone]').forEach(button => button.addEventListener('click', () => {
    playUiTone(button.dataset.uiTone, {force:true});
    button.classList.remove('playing');
    requestAnimationFrame(() => button.classList.add('playing'));
    setTimeout(() => button.classList.remove('playing'), 320);
  }));
  wrap.querySelector('#clickGuardToggle')?.addEventListener('change', e => { state.clickGuard = e.target.checked; localStorage.setItem('voxora-click-guard', state.clickGuard ? '1' : '0'); state.localTrack?.applyConstraints?.({clickGuard: state.clickGuard}).catch(() => {}); });
  wrap.querySelector('#levelPeersToggle')?.addEventListener('change', e => { state.levelPeers = e.target.checked; localStorage.setItem('voxora-level-peers', state.levelPeers ? '1' : '0'); if (!state.levelPeers) autoLevel.reset(); refreshVoiceOutputs(true); });
  wrap.querySelector('#autoSensitivityToggle').addEventListener('change', e => {
    state.autoSensitivity = e.target.checked;
    localStorage.setItem('voxora-auto-sensitivity', state.autoSensitivity ? '1' : '0');
    const slider = wrap.querySelector('#sensitivity');
    slider.disabled = state.autoSensitivity;
    wrap.querySelector('#sensitivityRow').classList.toggle('disabled', state.autoSensitivity);
  });
  wrap.querySelector('#sensitivity').addEventListener('input', e => {
    setSensitivity(e.target.value);
    wrap.querySelector('#sensitivityValue').textContent = `${state.sensitivity}%`;
  });
}


function candidateKind(candidate) {
  const direct = candidate?.type || '';
  if (direct) return direct;
  const raw = String(candidate?.candidate || candidate || '');
  return raw.match(/\styp\s(host|srflx|relay|prflx)\b/i)?.[1]?.toLowerCase() || '';
}
function networkTestResultMarkup() {
  const result = state.networkTestResult;
  if (!result) return '<span>Тест не запускался</span><small>Он не использует микрофон и ничего не передаёт друзьям.</small>';
  return `<span>${esc(result.title)}</span><small>${esc(result.detail)}</small>`;
}
async function runNetworkTest(button, resultHost) {
  if (state.networkTestBusy) return;
  state.networkTestBusy = true;
  const buttonLabel = button?.innerHTML;
  if (button) { button.disabled = true; button.textContent = 'Проверяем сеть…'; }
  if (resultHost) { resultHost.className = 'network-test-result running'; resultHost.innerHTML = '<span>Проверяем маршруты…</span><small>Обычно занимает несколько секунд.</small>'; }
  let pc = null;
  try {
    const attempts = 5;
    const healthStart = performance.now();
    const healthResponse = await fetch('/api/health', {cache:'no-store', signal: AbortSignal.timeout(4000)});
    if (!healthResponse.ok) throw new Error('Сервер комнаты не ответил');
    const firstMs = Math.max(1, Math.round(performance.now() - healthStart)), pings = [firstMs];
    for (let i = 1; i < attempts; i++) { const t0 = performance.now(); try { const r = await fetch('/api/health', {cache:'no-store', signal: AbortSignal.timeout(4000)}); if (r.ok) pings.push(Math.max(1, Math.round(performance.now() - t0))); } catch {} }
    const sortedPings = [...pings].sort((x, y) => x - y), serverMs = sortedPings[Math.floor(sortedPings.length / 2)], worstMs = sortedPings[sortedPings.length - 1];
    const unsteady = pings.length < attempts || worstMs > Math.max(250, serverMs * 4);
    let iceServers = state.iceServers;
    let turnConfigured = state.turnConfigured;
    let turnRequiresSession = false;
    if (state.phase !== 'room' || !iceServers?.length) {
      const fresh = await api('/api/ice', state.phase === 'room' ? auth() : {}, {signal: AbortSignal.timeout(8000)});
      iceServers = fresh.iceServers || [];
      turnConfigured = Boolean(fresh.turnConfigured);
      turnRequiresSession = fresh.turnRequiresSession === true;
    }
    pc = new RTCPeerConnection({iceServers, iceTransportPolicy: state.forceRelay && !turnRequiresSession ? 'relay' : 'all'});
    pc.createDataChannel('voxora-network-test');
    const kinds = new Set();
    const protocols = new Set();
    const relayTransports = new Set();
    let turnError = '';
    const completed = new Promise(resolve => {
      const timer = setTimeout(resolve, turnConfigured ? 7000 : 4200);
      pc.onicecandidate = event => {
        if (!event.candidate) { clearTimeout(timer); resolve(); return; }
        const kind = candidateKind(event.candidate);
        if (kind) kinds.add(kind);
        if (kind === 'relay') { const transport = relayTransport(event.candidate); if (transport) relayTransports.add(transport.toUpperCase()); }
        const protocol = event.candidate.protocol || String(event.candidate.candidate || '').match(/\s(udp|tcp)\s/i)?.[1];
        if (protocol) protocols.add(String(protocol).toUpperCase());
      };
      pc.onicecandidateerror = event => { if (/^turns?:/i.test(String(event.url || '')) && Number(event.errorCode) >= 300) turnError = `${event.errorCode}${event.errorText ? ' ' + event.errorText : ''}`; };
    });
    await pc.setLocalDescription(await pc.createOffer());
    await completed;
    const hasDirect = kinds.has('host') || kinds.has('srflx');
    const hasPublic = kinds.has('srflx');
    const hasRelay = kinds.has('relay');
    let tone = 'good', title = 'Сеть готова', detail = `Сервер ${serverMs} мс · ${[...protocols].join('/') || 'ICE'}`;
    const steadyNote = unsteady ? ` Ответ сервера неровный: обычно ${serverMs} мс, худший ${worstMs} мс${pings.length < attempts ? `, ${attempts - pings.length} из ${attempts} запросов не дошли` : ''} — голос может прерываться.` : '';
    const relayVia = relayTransports.size ? ` через ${[...relayTransports].join('/')}` : '';
    if (state.forceRelay && !turnRequiresSession) {
      if (hasRelay) { title = 'Резервный маршрут готов'; detail = `Запасной путь работает${relayVia} · сервер ${serverMs} мс`; }
      else { tone = 'bad'; title = 'Запасной путь не отвечает'; detail = `Проверь резервную связь на сервере или UDP/TCP-порты TURN.${turnError ? ` Ошибка TURN: ${turnError}.` : ''}`; }
    } else if (turnConfigured && !hasRelay) {
      tone = 'warn'; title = hasPublic ? 'Прямая связь есть, запасной путь не ответил' : 'TURN не ответил';
      detail = `Участникам за строгим NAT или рабочей сетью с ограничениями может не удаться подключиться.${turnError ? ` Ошибка TURN: ${turnError}.` : ''} На сервере должны быть открыты UDP-порты резервного маршрута (по умолчанию 49160–49200) либо настроен coturn.`;
    } else if (hasPublic && hasRelay) {
      title = 'Прямая связь и запасной путь готовы'; detail = `STUN и TURN${relayVia} доступны · сервер ${serverMs} мс`;
    } else if (hasPublic) {
      title = 'Прямая связь готова'; detail = `Прямая связь через интернет возможна · сервер ${serverMs} мс`;
    } else if (hasRelay) {
      tone = 'warn'; title = 'Резерв готов'; detail = 'Проверка получила резервный маршрут через сервер.';
    } else if (hasDirect) {
      tone = 'warn'; title = 'Связь только внутри своей сети'; detail = 'Для друзей через интернет хозяину сервера, возможно, придётся включить запасной путь.';
    } else {
      tone = 'bad'; title = 'Путь для голоса не найден'; detail = 'Во время проверки не удалось получить сетевые адреса для связи. Попробуй ещё раз в комнате или на другой сети.';
    }
    if (turnRequiresSession) {
      if (tone === 'good') tone = 'warn';
      if (state.forceRelay) title = 'TURN проверяется в комнате';
      detail += ' Войди в комнату и запусти проверку ещё раз, чтобы проверить запасной маршрут.';
    }
    if (steadyNote) { detail += steadyNote; if (tone === 'good') tone = 'warn'; }
    state.networkTestResult = {tone,title,detail,summary:`${title}; ping=${serverMs}/${worstMs}ms x${pings.length}; candidates=${[...kinds].join(',') || 'none'}; relay=${[...relayTransports].join(',') || '-'}; turnConfigured=${turnConfigured ? 'yes' : 'no'}; turnError=${turnError || '-'}; server=${serverMs}ms`};
  } catch (error) {
    state.networkTestResult = {tone:'bad',title:'Тест сети не прошёл',detail:error?.message || 'Не удалось проверить сеть',summary:`failed: ${error?.message || 'unknown'}`};
  } finally {
    try { pc?.close(); } catch {}
    state.networkTestBusy = false;
    if (button) { button.disabled = false; button.innerHTML = buttonLabel || 'Проверить сеть'; }
    if (resultHost) { resultHost.className = `network-test-result ${state.networkTestResult?.tone || ''}`; resultHost.innerHTML = networkTestResultMarkup(); }
  }
}

async function repairConnections(button) {
  if (state.manualRepairBusy || state.phase !== 'room') return;
  state.manualRepairBusy = true;
  if (button) { button.disabled = true; button.textContent = 'Восстанавливаем…'; }
  try {
    ensureUiAudio()?.resume?.().catch(() => {});
    state.vadContext?.resume?.().catch(() => {});
    if (!state.signalingOnline && !state.eventSource && navigator.onLine) {
      clearSignalingRecovery(true);
      await recoverSignalingSession().catch(() => scheduleSignalingRecovery(500));
    }
    const jobs = [];
    for (const [peerId, link] of state.peers) {
      const cs = link?.pc?.connectionState || 'new';
      if (cs === 'failed' || cs === 'disconnected') jobs.push(rebuildPeerConnection(peerId, true));
      else if (cs === 'new' || cs === 'connecting') jobs.push(recoverPeer(peerId));
      else if (cs === 'connected') jobs.push(inspectPeerPath(peerId));
    }
    await Promise.allSettled(jobs);
    await maybeAdaptAudioBitrate(true);
    refreshConnectionUi();
    if (state.signalingOnline) showToast('Проверка связи завершена.', 'good');
    else showToast('Сервер пока не отвечает. Проверь подключение к сети.', 'warn');
  } finally {
    state.manualRepairBusy = false;
    if (button?.isConnected) { button.disabled = false; button.textContent = 'Восстановить связь'; }
  }
}

function diagnosticsText() {
  return callReport(state, CLIENT_VERSION);
}

function openCallReport(button) {
  previewReport(button, diagnosticsText());
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly',''); ta.style.position='fixed'; ta.style.opacity='0';
  const focus=document.activeElement;
  document.body.appendChild(ta);
  try { ta.select(); return document.execCommand('copy'); }
  catch { return false; }
  finally { ta.remove(); focus?.focus({preventScroll:true}); }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return fallbackCopy(text); }
}
async function shareInvite() {
  const url = roomUrl();
  if (navigator.share) {
    try {
      await navigator.share({ title: `VEYNELO · ${state.roomTitle || state.roomId}`, text: state.roomProtected ? 'Заходи в голосовую VEYNELO. Пароль отправлю отдельно.' : 'Заходи в голосовую VEYNELO.', url });
      return true;
    } catch (error) { if (error?.name === 'AbortError') return false; }
  }
  if (!await copyText(url)) { showToast('Скопируй ссылку вручную из поля приглашения.', 'warn'); return false; }
  showToast('Ссылка скопирована', 'good'); return true;
}
function copyInvite() {
  const existing = document.querySelector('.invite-modal-bg');
  if (existing) { existing.querySelector('#inviteUrl')?.focus(); return; }
  const opener = document.activeElement;
  const url = roomUrl();
  const wrap = document.createElement('div'); wrap.className = 'modal-bg invite-modal-bg';
  wrap.innerHTML = `<section class="modal invite-modal" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
    <header><div><h3 id="inviteTitle">Пригласить в комнату</h3></div><button id="closeInvite" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="invite-room-card">
      <div class="invite-room-icon">${roomTile({id:state.roomId,title:state.roomTitle,emblem:state.roomEmblem},{size:'m',lock:state.roomProtected})}</div>
      <div><b>${esc(state.roomTitle || state.roomId)}</b><small>${state.roomProtected ? 'Для обычной ссылки нужен пароль' : 'Можно открыть в браузере'}</small></div>
    </div>
    <label class="invite-link-field"><span>Ссылка-приглашение</span><div><input id="inviteUrl" readonly value="${esc(url)}"><button id="copyInviteLink">Копировать</button></div></label>
    ${state.selfId===state.roomOwnerId?`<details class="invite-expiring"><summary>${icon('clock')}<span>Ссылка со сроком действия</span></summary><div class="invite-expiring-body"><div class="invite-choice" role="group" aria-label="Срок"><button type="button" data-inv-hours="1">1 час</button><button type="button" data-inv-hours="24" aria-pressed="true">1 день</button><button type="button" data-inv-hours="168">7 дней</button></div><div class="invite-choice" role="group" aria-label="Сколько раз"><button type="button" data-inv-uses="1">1 вход</button><button type="button" data-inv-uses="10">10 входов</button><button type="button" data-inv-uses="0" aria-pressed="true">без лимита</button></div><button type="button" class="secondary-button" id="makeExpiringInvite">Создать ссылку</button><small>${state.roomProtected ? 'По такой ссылке войдут без пароля — пока она действует.' : 'Когда срок выйдет, ссылка перестанет открывать комнату.'}</small><label class="invite-link-field" hidden><div><input id="expiringInviteUrl" aria-label="Временная ссылка" readonly><button type="button" id="copyExpiringInvite">Копировать</button></div></label></div></details>`:''}
    ${state.roomProtected ? `<div class="invite-password-note">${icon('shield')}<div><b>Пароль не вставлен в ссылку</b><span>Отправь пароль другу отдельно. Так безопаснее.</span></div></div>` : ''}
    <div class="invite-actions"><button id="shareInvite" ${navigator.share?'':'hidden'} class="primary invite-share">${icon('share')}<span>${navigator.share ? 'Поделиться' : 'Скопировать ссылку'}</span></button><button id="doneInvite" class="secondary-button">Готово</button></div>
    <div id="inviteResult" role="status"></div>
  </section>`;
  document.body.appendChild(wrap);
  let onKey = null;
  const close = () => { if (onKey) document.removeEventListener('keydown', onKey); wrap.remove(); opener?.focus({preventScroll:true}); };
  const result = wrap.querySelector('#inviteResult');
  const copyField = async field => {
    const ok=await copyText(field.value);
    result.textContent = ok ? 'Ссылка скопирована' : 'Буфер обмена недоступен. Скопируй ссылку вручную.';
    if (!ok) { field.focus(); field.select(); }
    return ok;
  };
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  wrap.querySelector('#closeInvite')?.addEventListener('click', close);
  wrap.querySelector('#doneInvite')?.addEventListener('click', close);
  wrap.querySelector('#inviteUrl')?.addEventListener('click', e => e.currentTarget.select());
  wrap.querySelector('#copyInviteLink')?.addEventListener('click', async e => {
    const button = e.currentTarget;
    if (!await copyField(wrap.querySelector('#inviteUrl'))) return;
    button.textContent='Скопировано';
    setTimeout(()=>{ if(button.isConnected) button.textContent='Копировать'; }, 1300);
  });
  wrap.querySelector('#shareInvite')?.addEventListener('click', shareInvite);
  // Expiring link: 1 hour / 1 day / 7 days, 1 / 10 / unlimited uses (server.mjs /api/invite/create).
  wrap.querySelectorAll('.invite-choice').forEach(group => group.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; group.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
  wrap.querySelector('#makeExpiringInvite')?.addEventListener('click', async e => {
    const hours = Number(wrap.querySelector('[data-inv-hours][aria-pressed=true]')?.dataset.invHours || 24), uses = Number(wrap.querySelector('[data-inv-uses][aria-pressed=true]')?.dataset.invUses || 0);
    const submit=e.currentTarget;
    submit.disabled=true; result.textContent='Создаём ссылку…';
    try {
      const made = await api('/api/invite/create', {...auth(), hours, uses});
      const link = new URL(made.path, linkOrigin(location.origin,preferredOrigin)).href, field = wrap.querySelector('#expiringInviteUrl');
      if(!wrap.isConnected)return;
      field.value = link; field.closest('label').hidden = false;
      if(!await copyField(field))return;
      result.textContent=`Ссылка скопирована · действует до ${new Date(made.expiresAt).toLocaleString('ru-RU', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'})}`;
    } catch (error) { result.textContent = error.message || 'Не удалось создать приглашение. Попробуй ещё раз.'; } finally { submit.disabled = false; }
  });
  wrap.querySelector('#copyExpiringInvite')?.addEventListener('click', () => copyField(wrap.querySelector('#expiringInviteUrl')));
  onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
}
function handleRecoveryNeedsPassword() {
  cleanupAll();
  clearStoredSession();
  history.replaceState({}, '', `/room/${encodeURIComponent(state.roomId)}`);
  state.phase = 'lobby';
  state.error = 'Чтобы вернуться в комнату, введи её пароль.';
  state.selfId = '';
  state.token = '';
  state.eventToken = '';
  state.roomOwnerId = '';
  state.roomClosed = false;
  state.roomSoundboardPolicy = 'everyone';
  resetRoomRetry();
  state.chatMessages = []; state.chatOpen = false; state.chatUnread = 0; state.chatNewBelow = 0; state.chatDraft = ''; state.chatReplyTo = null; state.chatEditingId = ''; state.chatDraftBeforeEdit = ''; state.chatTypers.clear();
  state.signalingOnline = false;
  state.signalingHadError = false;
  state.participants.clear();
  state.roomEvents=[]; state.roomEventsUnread=0;
  renderLobby();
}

function runRoomViewTransition(change) {
  // Apply synchronously: document-wide ViewTransition may time out while resizing
  // or leaving a call. Animate only the cards, never freeze the media workspace.
  change();
  animateArrival(document.querySelectorAll('.people-grid > .person-card'),{stagger:20});
}
function setRoomView(value) {
  const next=safeChoice(value,ROOM_VIEW_MODES,'grid');
  if(state.roomView===next)return;
  selectSegment(document.getElementById('vnViews'),next);
  runRoomViewTransition(() => {
    state.roomView = next; state.compactRoom = next === 'compact';
    saveAppearancePrefs(); applyAppearance(); mountLiveFieldIfNeeded(); applyStageLead();
    const button = document.getElementById('roomViewQuick');
    if (button) { button.title = `Вид: ${roomViewName(next)}`; const label = button.querySelector('[data-room-view-label]'); if (label) label.textContent = roomViewName(next); }
    applyActiveSpeaker(true);
  });
}
function openRoomView() {
  if(document.querySelector('.room-view-dialog'))return;
  const trigger=document.activeElement,wrap=document.createElement('div');wrap.className='modal-bg';
  const descriptions={field:'Люди вокруг тебя. Ближе — громче, дальше — тише',grid:'Плитки с индивидуальными регуляторами громкости',stage:'Акцент на активном говорящем',compact:'Плотный список — больше места для контента'};
  wrap.innerHTML=`<section class="modal room-view-dialog" role="dialog" aria-modal="true" aria-labelledby="roomViewTitle"><header><div><h3 id="roomViewTitle">Вид комнаты</h3><p>Меняется только у тебя. Разговор не прерывается.</p></div><button data-view-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="room-layout-options">${ROOM_VIEW_MODES.map(mode=>`<button type="button" data-layout-pick="${mode}" aria-pressed="${state.roomView===mode}"><span class="layout-preview layout-${mode}" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>${roomViewName(mode)}</b><small>${descriptions[mode]}</small></button>`).join('')}</div><footer><span>Настройка сохраняется на этом устройстве.</span><button data-view-done type="button">Готово</button></footer></section>`;
  const close=()=>{wrap.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});};
  document.body.append(wrap);bindDialog(wrap,close,wrap.querySelector('[aria-pressed=true]'));
  wrap.querySelector('[data-view-close]').onclick=close;wrap.querySelector('[data-view-done]').onclick=close;
  wrap.querySelectorAll('[data-layout-pick]').forEach(button=>button.onclick=()=>{setRoomView(button.dataset.layoutPick);wrap.querySelectorAll('[data-layout-pick]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));});
}

async function saveRoomTitle(input, button) {
  if (state.selfId !== state.roomOwnerId) return;
  const title = String(input?.value || '').normalize('NFKC').replace(/[<>\u0000-\u001F]/g,'').replace(/\s+/g,' ').trim().slice(0,48);
  if (!title) { showToast('Название не может быть пустым', 'warn'); return; }
  if (button) button.disabled = true;
  try {
    const result = await api('/api/room/options', {...auth(), title});
    applyRoomMeta(result.room);
    refreshRoomIdentityUi();
    showToast('Название комнаты обновлено', 'good');
  } catch (error) {
    showToast(error.message || 'Не удалось переименовать комнату', 'warn');
  } finally { if (button) button.disabled = false; }
}
function refreshRoomIdentityUi() {
  const title = document.querySelector('.room-title-wrap h2');
  if (title) title.title = title.textContent = state.roomTitle || state.roomId;
  document.querySelectorAll('[data-room-emblem]').forEach(emblem => { emblem.innerHTML = roomTileInner({emblem:state.roomEmblem,title:state.roomTitle,id:state.roomId}); });
  document.documentElement.dataset.roomMood = safeChoice(state.roomMood, ROOM_MOODS, 'aurora');
  if (state.phase === 'room') document.documentElement.dataset.scene = safeChoice(state.roomMood, ROOM_MOODS, 'aurora');
  document.title = `VEYNELO · ${state.roomTitle || state.roomId}`;
}
function refreshRoomAccessUi() {
  const badge = document.getElementById('roomClosedBadge');
  if (badge) badge.hidden = !state.roomClosed;
  refreshConnectionUi();
  const button = document.getElementById('roomAccess');
  if (button) {
    button.classList.toggle('closed', state.roomClosed);
    button.setAttribute('aria-label', state.roomClosed ? 'Открыть вход в комнату' : 'Закрыть вход в комнату');
    const iconSlot = button.querySelector('[data-room-access-icon]');
    const label = button.querySelector('[data-room-access-label]');
    if (iconSlot) iconSlot.innerHTML = icon(state.roomClosed ? 'unlock' : 'lock');
    if (label) label.textContent = state.roomClosed ? 'Закрыт' : 'Открыт';
  }
}
function refreshRoomStyleControls(root = document) {
  root.querySelectorAll?.('[data-room-emblem-pick]').forEach(el => el.classList.toggle('selected', el.dataset.roomEmblemPick === state.roomEmblem));
  root.querySelectorAll?.('[data-room-mood-pick]').forEach(el => el.classList.toggle('selected', el.dataset.roomMoodPick === state.roomMood));
}
async function saveRoomStyle(patch, root = document) {
  if (state.selfId !== state.roomOwnerId) return;
  const payload = {...auth()};
  if (patch.emblem) payload.emblem = normalizeRoomMark(patch.emblem);
  if (patch.mood) payload.mood = safeChoice(patch.mood, ROOM_MOODS, state.roomMood || 'aurora');
  try {
    const result = await api('/api/room/options', payload);
    applyRoomMeta(result.room);
    refreshRoomIdentityUi();
    refreshRoomStyleControls(root);
    showToast('Образ комнаты обновлён', 'good');
  } catch (error) { showToast(error.message || 'Не удалось изменить оформление комнаты', 'warn'); }
}

async function saveRoomSoundboardPolicy(value) {
  if (state.selfId !== state.roomOwnerId) return;
  const policy = value === 'owner' ? 'owner' : 'everyone';
  try {
    const result = await api('/api/room/options', {...auth(), soundboardPolicy: policy});
    applyRoomMeta(result.room); refreshQuickSoundDock(); showToast(policy==='owner'?'Саундборд оставлен хозяину':'Саундборд открыт для всех','good');
  } catch (error) { showToast(error.message || 'Не удалось изменить правила саундборда','warn'); }
}

async function toggleRoomAccess() {
  if (state.selfId !== state.roomOwnerId) return;
  const desired = !state.roomClosed;
  try {
    const result = await api('/api/room/options', {...auth(), closed: desired});
    applyRoomMeta(result.room);
    refreshRoomAccessUi();
    showToast(desired ? 'Вход в комнату закрыт' : 'Вход в комнату открыт', desired ? 'warn' : 'good', {key:'room-access',duration:2600});
  } catch (error) {
    showToast(error.message || 'Не удалось изменить доступ', 'warn');
  }
}

function openKickConfirm(peerId) {
  if (state.selfId !== state.roomOwnerId) return;
  const peer = participant(peerId);
  if (!peer || peerId === state.selfId) return;
  const existing = document.querySelector('.kick-modal-bg');
  if (existing) existing.remove();
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg kick-modal-bg';
  wrap.innerHTML = `<section class="modal kick-modal" role="dialog" aria-modal="true" aria-label="Удаление участника из комнаты">
    <header><div><span>УПРАВЛЕНИЕ КОМНАТОЙ</span><h3>Убрать ${esc(peer.name)}?</h3><p>Соединение этого участника будет закрыто. Позже он сможет войти снова, если комната открыта и знает пароль.</p></div><button id="closeKick" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="kick-person">${avatarMarkup(peer, 'kick-avatar')}<div><b>${esc(peer.name)}</b><span>Участник комнаты</span></div></div>
    <div class="kick-actions"><button id="cancelKick" class="secondary-button">Отмена</button><button id="confirmKick" class="danger-action">${icon('userx')}<span>Убрать из комнаты</span></button></div>
  </section>`;
  document.body.appendChild(wrap);
  const previousFocus=document.activeElement;
  const close = () => {wrap.remove();restoreFocus(previousFocus);};
  bindDialog(wrap,close,wrap.querySelector('#cancelKick'));
  wrap.querySelector('#closeKick')?.addEventListener('click', close);
  wrap.querySelector('#cancelKick')?.addEventListener('click', close);
  wrap.querySelector('#confirmKick')?.addEventListener('click', async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await api('/api/admin/kick', {...auth(), targetId: peerId});
      showToast(`${peer.name} отключён от комнаты`, 'neutral');
      close();
    } catch (error) {
      button.disabled = false;
      showToast(error.message || 'Не удалось убрать участника', 'warn');
    }
  });
}

function handleRoomDeleted(data) {
  if(state.phase!=='room'||data.roomId!==state.roomId)return;
  try{localStorage.setItem('voxora-recent-rooms',JSON.stringify(recentRooms().filter(id=>id!==data.roomId)));}catch{}
  document.querySelectorAll('.modal-bg').forEach(wrap=>{wrap.querySelector('[data-feature-close], #close, header > button')?.click();});
  playUiTone('disconnected');
  state.roomId=randomRoom();state.roomTitle=state.roomId;state.roomPassword='';
  handleKicked('Комната удалена хозяином. Все участники отключены.');
  collaborationFeatures.refreshDirectory();
}
function handleKicked(message) {
  cleanupAll();
  clearStoredSession();
  history.pushState({}, '', '/');
  document.title = 'VEYNELO';
  state.phase = 'lobby';
  state.error = message;
  state.roomJoinedAt = 0;
  state.selfId = '';
  state.token = '';
  state.eventToken = '';
  state.roomOwnerId = '';
  state.roomClosed = false;
  state.roomSoundboardPolicy = 'everyone';
  state.roomProtected = false;
  state.signalingOnline = false;
  state.signalingHadError = false;
  resetRoomRetry();
  state.chatMessages = []; state.chatOpen = false; state.chatUnread = 0; state.chatNewBelow = 0; state.chatDraft = ''; state.chatReplyTo = null; state.chatEditingId = ''; state.chatDraftBeforeEdit = ''; state.chatTypers.clear();
  state.participants.clear();
  clearSignalingRecovery();
  renderLobby();
}

async function switchRoomSession(room, password, signal) {
  const source = auth();
  const sourceRoom = state.roomId;
  const current = () => !signal.aborted && state.phase === 'room' && state.roomId === sourceRoom && state.selfId === source.peerId && state.token === source.token;
  if (!current() || room.id === sourceRoom) return false;
  // Observe a late response too, so cancellation releases any peer already created by the server.
  const existing = room.createdAt ? {recover:true, expectedCreatedAt:Number(room.createdAt)} : {};
  const joined = await api('/api/join', {
    ...existing, memberKey:channelsUi.memberKey(), roomId:room.id, roomTitle:room.title,
    name:state.name, password, profile:localProfile(), muted:state.muted, deafened:state.deafened
  });
  if (!current()) {
    void releaseCancelledJoin(joined);
    return false;
  }

  clearStoredSession();
  state.phase = 'joining';
  cleanupAll({keepMicrophone:true});
  void releaseCancelledJoin({peer:{id:source.peerId}, token:source.token});
  state.selfId = state.token = state.eventToken = '';
  state.roomId = room.id;
  state.roomTitle = room.title;
  state.roomPassword = password;
  state.inviteToken = '';
  state.lobbySelectedRoom = null;
  state.error = '';
  state.signalingOnline = state.signalingHadError = false;
  state.chatOpen = false;
  state.chatUnread = 0;
  state.chatReactPicker = '';
  state.roomEvents = [];
  state.roomEventsUnread = 0;
  state.speaking = false;
  state.voiceLevel = state.inputLevel = 0;
  state.muted = Boolean(state.muted || state.deafened || state.ptt || joined.peer.canSpeak === false || state.localTrack?.readyState !== 'live');
  try {
    enterJoinedRoom(joined);
    if (state.localTrack?.readyState !== 'live') void recoverMicrophone('Микрофон отключён');
    return true;
  } catch (error) {
    void releaseCancelledJoin(joined);
    void leaveRoom();
    throw error;
  }
}

async function leaveRoom() {
  playUiTone('disconnected');
  void releaseJoinSession(state.selfId, state.token);
  clearStoredSession();
  cleanupAll(); history.pushState({}, '', '/'); document.title = 'VEYNELO';
  state.phase='lobby'; state.error=''; state.roomJoinedAt=0; state.selfId=''; state.token=''; state.eventToken=''; state.roomOwnerId=''; state.roomClosed=false; state.roomSoundboardPolicy='everyone'; state.roomProtected=false; state.signalingOnline=false; state.signalingHadError=false; state.chatMessages=[]; state.chatOpen=false; state.chatUnread=0; state.chatNewBelow=0; state.chatDraft=''; state.chatReplyTo=null; state.chatEditingId=''; state.chatDraftBeforeEdit=''; state.chatTypers.clear(); state.participants.clear(); clearSignalingRecovery(); renderLobby();
}
function cleanupMedia({keepMicrophone = false} = {}) {
  microphoneSwitcher.cancel();
  micUiRevision++;state.micSwitchBusy=false;state.micRecoveryBusy=false;
  clearTimeout(state.deviceChangeTimer);state.deviceChangeTimer=null;micDeviceCheckPending=false;
  clearTimeout(micReturnTimer);withdrawMicrophoneOffer();
  stopLobbyMeter(true);
  clearMicSystemMuteTimer();
  state.micSystemMutedAt = 0;
  if (state.vadTimer) clearTimeout(state.vadTimer); state.vadTimer = null;
  try { state.vadContext?.close(); } catch {} state.vadContext = null; try { state.mutedProbe?.stop(); } catch {} state.mutedProbe = null;
  if (keepMicrophone) return;
  if (state.localTrack) state.localTrack.onended = state.localTrack.onmute = state.localTrack.onunmute = null;
  state.localTrack?.stop(); state.localTrack = null;
  state.stream?.getTracks().forEach(t => t.stop()); state.stream = null;
}
function cleanupAll({keepMicrophone = false} = {}) {
  state.voiceSoloId = '';
  social.reset();
  document.querySelector('.room-view-dialog [data-view-close]')?.click();
  activeSoundboardClose?.();state.customSounds=[];state.customSoundsLoaded=false;state.customSoundBuffers.clear();
  workspaceLayoutCleanup?.();workspaceLayoutCleanup=null;
  document.querySelector('.settings-modal-v55 #closeModal')?.click();
  participantInspector.close(false);
  chatSearch.reset();
  collaborationFeatures.cleanup();
  stopRoomTicker();
  stopTelemetryLoop();
  stopIceRefresh();
  resetIceRefresh();
  voiceStateSender.reset();
  state.wakeRecovery = null;
  state.lastWakeRecoveryAt = 0;
  state.peerHardRecovery.clear();
  state.peerRebuilds.clear();
  signalQueues.clear();
  releaseRoomWakeLock();
  clearSignalingRecovery(true);
  state.signalingRecovery = null;
  state.signalingRestarting = false;
  state.eventSource?.close(); state.eventSource = null;
  if (state.chatTypingStopTimer) clearTimeout(state.chatTypingStopTimer);
  state.chatTypingStopTimer = null; state.chatTypers.clear();
  state.chatSending = null;
  roomTray?.clear();
  roomTray = null;
  chatReadingPosition = null;
  state.chatFirstUnreadId = state.chatUnreadFrom = '';
  state.lastSignalingHeartbeatAt = 0;
  for (const id of [...state.peers.keys()]) closePeer(id);
  voiceMeters.close();
  eventLine.clear();
  liveField.destroy();
  watchTogether.close();
  cleanupMedia({keepMicrophone});
  state.audioUnlockNeeded = false;
  soundboardPlayback.stop();
}


// 13.0: a new version of the page is applied when it does not cut a conversation (a reload also means a new
// microphone prompt on a phone).
let reloadTimer=0;
function reloadWhenFree() {
  if(reloadTimer)return;
  const check=()=>{
    reloadTimer=0;
    if(updateBlocked()||document.querySelector('.modal-bg,[data-pending-send]')){
      reloadTimer=setTimeout(check,2500);
      return;
    }
    location.reload();
  };
  reloadTimer=setTimeout(check,450);
}
// 13.0: the room appears in one soft step after the lobby (the lobby has its own entrance), instead of a hard cut.
function markScreenEnter() {
  const main = app.querySelector(':scope > main'); if (!main || document.documentElement.dataset.motion === 'off') return;
  main.classList.add('screen-enter'); setTimeout(() => main.classList.remove('screen-enter'), 420);
}
function setBackgroundVisualState(hidden = document.hidden) {
  state.backgroundVisualsPaused = Boolean(hidden);
  document.documentElement.dataset.background = hidden ? '1' : '0';
}
async function recoverAfterWake(reason = 'wake') {
  if (state.phase !== 'room' || state.wakeRecovery || !navigator.onLine) return;
  const now = Date.now();
  if (now - state.lastWakeRecoveryAt < 1200) return;
  state.lastWakeRecoveryAt = now;
  const recovery = {};
  state.wakeRecovery = recovery;
  if (reason === 'sleep' || reason === 'pageshow') recordSessionMetric('wakeRecoveries');
  try {
    ensureUiAudio()?.resume?.().catch(() => {});
    state.vadContext?.resume?.().catch(() => {});
    state.stream?.voxoraProcessing?.context.resume().catch(() => {});
    void requestRoomWakeLock();
    if (!state.signalingOnline) scheduleSignalingRecovery(120);
    else if (signalingHeartbeatStale()) recoverStaleSignaling(reason);
    if (state.signalingOnline) await ensureFreshIce(); // timers do not run while the machine sleeps
    if (state.wakeRecovery !== recovery || !navigator.onLine) return;
    for (const [peerId, link] of state.peers) {
      const cs = link?.pc?.connectionState || 'new';
      if (cs === 'failed' || cs === 'disconnected') scheduleRecovery(peerId, 120);
      else if (cs === 'new' || cs === 'connecting') scheduleRecovery(peerId, 650);
      else if (cs === 'connected') inspectPeerPath(peerId);
    }
    refreshConnectionUi();
    scheduleTelemetryLoop(600);
    if (reason === 'sleep' && state.signalingOnline) showToast('Сервер на связи после сна', 'good');
  } finally {
    if (state.wakeRecovery === recovery) state.wakeRecovery = null;
  }
}
function startLifecycleWatchdog() {
  if (state.lifecycleTimer) clearTimeout(state.lifecycleTimer);
  state.lifecycleLastTick = Date.now();
  const tick = () => {
    const now = Date.now();
    const gap = now - state.lifecycleLastTick;
    state.lifecycleLastTick = now;
    if (state.phase === 'room' && gap > 28_000) recoverAfterWake('sleep');
    else if (state.phase === 'room' && signalingHeartbeatStale()) recoverStaleSignaling('watchdog');
    state.lifecycleTimer = setTimeout(tick, document.hidden ? 15_000 : 10_000);
  };
  state.lifecycleTimer = setTimeout(tick, 10_000);
}
async function handleVisibilityLifecycle() {
  const hidden = document.hidden;
  setBackgroundVisualState(hidden);
  if (state.phase !== 'room') return;
  social.visibility(hidden);
  if (hidden) {
    hiddenSince = Date.now();
    releaseRoomWakeLock();
    scheduleTelemetryLoop(14_000);
    return;
  }
  if (state.chatOpen && state.chatUnread) { state.chatUnread = 0; state.chatFirstUnreadId = ''; refreshChatBadge(); }
  // 13.0: after a long time away (a locked phone, another app) the server connection is checked now, not when the
  // heartbeat finally looks old; the microphone gets a moment to come back before it is asked for again
  visibleSince = Date.now();
  if (hiddenSince && longAway(Date.now() - hiddenSince) && state.signalingOnline) state.lastSignalingHeartbeatAt = 1;
  hiddenSince = 0;
  checkMicrophoneOnReturn();
  await recoverAfterWake('visible');
  runTelemetryLoop();
}

let keymap = loadKeymap();
let pttKeyHeld = false, pttPointerHeld = false;
const pttKeyCode = () => keymap.ptt || 'Space';
function pttKeyHint() { return keyLabel(pttKeyCode()); }
function runKeyAction(id) {
  if (id === 'ptt') return false;
  if (id === 'mute') { if (state.ptt) return false; setMuted(!state.muted); return true; }
  if (id === 'deafen') { toggleDeafen(); return true; }
  if (id === 'chat') { setAnduMobilePanel(state.chatOpen ? '' : 'chat'); return true; }
  if (id === 'screen') { document.getElementById('shareScreen')?.click(); return true; }
  if (id === 'hand') { toggleMyHand(); return true; }
  if (id === 'invite') { copyInvite(); return true; }
  if (id === 'watch') { watchTogether.start(); return true; }
  if (id === 'soundboard') { openSoundboard(); return true; }
  if (id === 'appearance') { openAppearance(); return true; }
  if (id === 'settings') { openSettings(); return true; }
  if (id === 'notifications') { notifyCenter.toggle(); return true; }
  return false;
}
function openKeys() { openKeymapDialog({toast: (m, k) => showToast(m, k), onChange: map => { keymap = map; }}); }
// Enter a room from the lobby by its id (tray «Недавние комнаты», quick switch).
function enterRoomById(id, title = '') {
  if (state.phase === 'room') {
    if (state.roomId === id) return showToast('Ты уже в этой комнате', 'neutral');
    if (collaborationFeatures.rooms().some(room => room.id === id)) return collaborationFeatures.openRoom(id);
    return showToast('Обнови список комнат, чтобы выбрать эту комнату', 'neutral');
  }
  if (state.phase === 'joining') return;
  state.roomId = id; state.roomTitle = title || id; state.roomPassword = ''; state.lobbyConnectOpen = true; state.lobbyRoomIntent = 'join'; state.lobbySelectedRoom = null; state.error = '';
  renderLobby(); if (state.name.trim()) joinRoom();
}
// Files dropped on the window: on a person of the field — into the direct messages with that friend; anywhere else —
// into the conversation that is open, or into the room chat.
window.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
window.addEventListener('drop', async e => {
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length || e.defaultPrevented) return;
  e.preventDefault(); if (e.target.closest?.('.modal-bg')) return;
  const fromTray = roomTray;
  const toRoomChat = () => { if (state.phase !== 'room' || fromTray !== roomTray) return showToast('Открой канал, личную переписку или комнату — и перетащи файл туда', 'neutral'); if (!document.getElementById('chatComposer')?.getClientRects().length) setAnduMobilePanel('chat'); setTimeout(() => {
    if (fromTray !== roomTray) return;
    fromTray?.add(files);
    document.getElementById('chatComposer')?.focus();
  }, 180); };
  const personEl = e.target.closest?.('.field-person:not(.is-self)'), person = personEl && participant(personEl.dataset.fieldPeer);
  if (person) {
    if (!person.member || !friendsUi.account()) { showToast(`Лично файл можно отправить только другу. Он добавлен в чат комнаты — отправь его там.`, 'neutral'); return toRoomChat(); }
    const data = await channelsUi.getJson('/api/account/card?member=' + encodeURIComponent(person.member)).catch(() => null), account = data?.account;
    if (!account?.friend) { showToast(`${person.name} не в друзьях — лично отправить нельзя. Файл добавлен в чат комнаты.`, 'neutral'); return toRoomChat(); }
    await channelsUi.openDm({id: account.id, name: account.name}); channelsUi.attach(files); showToast(`Файл прикреплён к личному сообщению для ${account.name} — нажми Enter, чтобы отправить`, 'good'); return;
  }
  if (channelsUi.isOpen() && channelsUi.attach(files)) return;
  toRoomChat();
});
// Ctrl+K works in the lobby too (inside a room the main key handler opens it).
window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK' && state.phase !== 'room' && !document.querySelector('.command-palette-bg')) { e.preventDefault(); openCommandPalette(); } });
function handleDesktopTrayAction(action) {
  if (action === 'leave') { if (state.phase === 'room') leaveRoom(); return; }
  if (action.startsWith('status:')) { if (state.phase === 'room') { social.setStatus(action.slice(7)); syncDesktopRoomState(); } return; }
  if (action.startsWith('join:')) { enterRoomById(action.slice(5)); return; }
  if (action === 'open-server') { openDesktopServerModal(); return; }
  // Windows woke up or the network changed: restore audio, ICE and signalling without leaving the room.
  if (action === 'system-resume') {
    if (state.phase === 'room') {
      const token = state.token;
      scheduleSignalingRecovery(300);
      setTimeout(() => {
        if (state.token === token) void recoverAfterWake('sleep');
      }, 900);
    }
    return;
  }
  if (action === 'show-window') return;
  if (action.startsWith('notice:')) { notifyCenter.openEntry(action.slice(7)); return; }
  if (action === 'open-conversation') { channelsUi.openPending(); return; }
  if (state.phase !== 'room') { showToast('Сначала войди в комнату', 'neutral'); return; }
  if (action === 'show-chat') { setAnduMobilePanel('chat'); return; }
  if (action === 'toggle-mute') {
    if (state.ptt) showToast('В режиме «Говорить по нажатию» микрофон управляется удержанием кнопки', 'neutral');
    else setMuted(!state.muted);
    return;
  }
  if (action === 'toggle-deafen') toggleDeafen();
}

window.addEventListener('keydown', e => {
  if (state.phase !== 'room' || e.repeat || e.isComposing || e.defaultPrevented || document.querySelector('.modal-bg')) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') {e.preventDefault();chatSearch.show();return;}
  if (e.key==='Escape' && chatSearch.opened && state.chatOpen) {e.preventDefault();chatSearch.close();return;}
  if (e.key === 'Escape' && document.querySelector('.andu-shell.mobile-channels-open, .andu-shell.mobile-members-open, .andu-shell.chat-panel-open')) { e.preventDefault(); setAnduMobilePanel(''); return; }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); openCommandPalette(); return; }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyJ') { e.preventDefault(); setAnduMobilePanel(state.chatOpen ? '' : 'chat'); return; }
  if (['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName) || e.target?.isContentEditable) return;
  if (state.ptt && e.code === pttKeyCode()) { e.preventDefault(); pttKeyHeld = true; setMuted(false, {cue:'ptt'}); return; }
  // Single keys are the person's own choice (keymap.js, «Клавиши»); they work only inside this window.
  if (!e.ctrlKey && !e.metaKey && !e.altKey) { const action = actionForKey(keymap, e.code); if (action && action !== 'ptt' && runKeyAction(action)) { e.preventDefault(); return; } }
  if (e.altKey && ['Digit1','Digit2','Digit3'].includes(e.code)) { const item=quickSoundItems()[Number(e.code.slice(-1))-1]; if(item){e.preventDefault();runSoundboardItem(item);} return; }
  if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { e.preventDefault(); openShortcuts(); }
});
window.addEventListener('keyup', e => {
  if (e.code !== pttKeyCode()) return;
  const wasHeld = pttKeyHeld;
  pttKeyHeld = false;
  if (state.phase !== 'room' || !state.ptt || !wasHeld || pttPointerHeld) return;
  e.preventDefault(); setMuted(true, {cue:'ptt'});
});
window.addEventListener('pointerup', () => {
  if (!pttPointerHeld) return;
  pttPointerHeld = false;
  if (state.phase === 'room' && state.ptt && !pttKeyHeld && !state.muted) setMuted(true, {cue:'ptt'});
});
window.addEventListener('pointercancel', () => {
  if (!pttPointerHeld) return;
  pttPointerHeld = false;
  if (state.phase === 'room' && state.ptt && !pttKeyHeld && !state.muted) setMuted(true, {cue:'ptt'});
});
window.addEventListener('blur', () => {
  pttKeyHeld = false;
  pttPointerHeld = false;
  if (state.phase === 'room' && state.ptt && !state.muted) setMuted(true, {cue:'ptt'});
});
window.addEventListener('beforeunload', () => {
  // Не отправляем /leave: сервер держит короткое окно восстановления,
  // поэтому обычное обновление страницы может вернуть ту же сессию.
  rememberSession(state);
});
window.addEventListener('popstate', () => { if (state.phase === 'room') leaveRoom(); });
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&currentJoinAttempt?.active){event.preventDefault();currentJoinAttempt.cancel();}});
document.addEventListener('visibilitychange', handleVisibilityLifecycle);
window.addEventListener('pageshow', event => { setBackgroundVisualState(false); if (state.phase === 'room' && event.persisted) recoverAfterWake('pageshow'); });
window.addEventListener('pagehide', () => setBackgroundVisualState(true));
{ let netTimer = 0; const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  conn?.addEventListener?.('change', () => { if (state.phase !== 'room') return; clearTimeout(netTimer); netTimer = setTimeout(() => { for (const [id, link] of state.peers) if (!['connected', 'closed'].includes(link.pc.connectionState)) scheduleRecovery(id, 100); }, 800); }); }
// 14.0: the state of the connection is told in one place — the bar (link-bar.js); the separate notices are gone
installLinkBar({
  read: () => ({online: navigator.onLine, signaling: state.signalingOnline !== false, phase: state.phase, healthOk: state.healthOk !== false, paused: state.signalingPaused}),
  retry: retrySignalingNow
});
window.addEventListener('online', () => {
  if (state.phase === 'room') {
    showToast('Интернет снова доступен', 'good');
    retrySignalingNow();
    for (const [peerId, link] of state.peers) {
      if (['connected', 'closed'].includes(link.pc.connectionState)) continue;
      if (link.restartAttempts >= 5) {
        link.restartAttempts = 0;
        state.peerHardRecovery.delete(peerId);
      }
      clearTimeout(link.restartTimer);
      link.restartTimer = null;
      scheduleRecovery(peerId, 120);
    }
    recoverAfterWake('online');
  } else if (state.phase === 'lobby') {
    void tryRestoreSession();
  }
});
// 13.0: watching for plugged devices starts with the first look at the device list, not with the app — before that
// it kept two helper processes of the browser engine (audio and camera services, ~200 MB) alive in an idle lobby.
let watchingDevices = false;
function watchDevices() { if (watchingDevices) return; watchingDevices = true; navigator.mediaDevices?.addEventListener?.('devicechange', handleMediaDeviceChange); }

async function installApp() {
  if (!state.installPrompt) return;
  try { await state.installPrompt.prompt(); await state.installPrompt.userChoice; } catch {}
  state.installPrompt = null;
  if (state.phase === 'lobby') renderLobby();
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  state.installPrompt = event;
  if (state.phase === 'lobby') renderLobby();
});
window.addEventListener('appinstalled', () => {
  state.installPrompt = null;
  if (state.phase === 'lobby') renderLobby();
});


async function tryRestoreSession() {
  if (state.phase !== 'lobby') return false;
  const saved = readSession();
  if (!saved) return false;
  const pathRoom = roomFromPath();
  if (pathRoom && normalizeRoom(pathRoom) !== normalizeRoom(saved.roomId)) {
    clearStoredSession();
    return false;
  }
  if (!window.isSecureContext && !isLocalAddress()) return false;
  state.phase = 'joining';
  state.name = String(saved.name || state.name || '').slice(0, 28);
  state.roomId = normalizeRoom(saved.roomId);
  state.roomTitle = state.roomId;
  state.error = '';
  state.joinNotice = '';
  let resumed;
  const attempt = createJoinAttempt({
    onStage: () => renderLobby(),
    onCancel: () => {
      if (currentJoinAttempt !== attempt) return;
      currentJoinAttempt = null;
      clearStoredSession();
      if (resumed) void releaseCancelledJoin(resumed);
      cleanupMedia();
      state.phase = 'lobby';
      state.lobbyConnectOpen = true;
      state.joinNotice = 'Восстановление звонка остановлено. Можно войти в комнату вручную.';
      renderLobby();
      document.getElementById('join')?.focus({preventScroll:true});
    }
  });
  const current = () => currentJoinAttempt === attempt && attempt.active;
  currentJoinAttempt = attempt;
  // Restore the room before any capture. A listener stays a listener on reload.
  try {
    attempt.advance('server');
    try {
      resumed = await observeJoinResult(api('/api/resume', {
        peerId:saved.peerId, token:saved.token, resetScreen:true
      }), current, releaseCancelledJoin);
    } catch (error) {
      if (!current()) return false;
      if (error?.status !== 401 || !Number.isFinite(saved.createdAt)) throw error;
      resumed = await observeJoinResult(api('/api/join', {
        memberKey: channelsUi.memberKey(), roomId: state.roomId, name: state.name,
        recover: true, expectedCreatedAt: saved.createdAt, resetScreen: true, profile: localProfile(),
        muted: true, deafened: saved.deafened === true
      }), current, releaseCancelledJoin);
    }
    if (!resumed) return false;
    if (!current()) { void releaseCancelledJoin(resumed); return false; }
    Object.assign(state, restoredAudioState(saved, resumed.peer, state.ptt));
    if (saved.listener === false && state.micPermission === 'granted' && resumed.peer.canSpeak !== false) {
      attempt.advance('microphone');
      try {
        const stream = await openMicrophone(state.selectedMic, {signal:attempt.signal, fallback:false});
        if (!current()) {
          stream.getTracks().forEach(track => track.stop());
          return false;
        }
        state.stream = stream;
        state.localTrack = stream.getAudioTracks()[0];
        if (state.localTrack && 'contentHint' in state.localTrack) state.localTrack.contentHint = 'speech';
        attachMicrophoneLifecycle(state.localTrack);
      } catch (error) {
        if (!current()) return false;
        showToast(microphoneError(error), 'warn', {key:'microphone'});
      }
    }
    if (!microphoneIsLive()) {
      state.muted = true;
      state.mutedBeforeDeafen = true;
    }
    state.speaking = false;
    state.voiceLevel = 0;
    applyJoinData(resumed);
    rememberRoom(state.roomId);
    if (!pathRoom) history.replaceState({}, '', `/room/${encodeURIComponent(state.roomId)}${location.search}${location.hash}`);
    try { localStorage.setItem('voxora-name', state.name); } catch {}
    ensureUiAudio();
    if (state.localTrack) startVad(state.localTrack);
    void refreshDevices().catch(() => {});
    state.phase = 'room';
    try { const saved = viewFor(readViews(localStorage.getItem(VIEWS_KEY)), state.roomId, ROOM_VIEW_MODES, state.roomView); if (saved !== state.roomView) { state.roomView = saved; state.compactRoom = saved === 'compact'; document.documentElement.dataset.roomView = saved; document.documentElement.classList.toggle('compact-room', saved === 'compact'); } } catch {}
    state.roomJoinedAt = Date.now();
    resetSessionMetrics();
    startRoomTicker();
    scheduleTelemetryLoop(1200);
    document.title = `VEYNELO · ${state.roomTitle || state.roomId}`;
    openEvents();
    renderRoom();
    requestRoomWakeLock();
    attempt.finish();
    currentJoinAttempt = null;
    showToast(state.localTrack ? 'Связь восстановлена, ты снова в комнате' : 'Связь восстановлена. Микрофон выключен.', 'good');
    return true;
  } catch (error) {
    if (!current()) return false;
    attempt.finish();
    currentJoinAttempt = null;
    if (resumed) {
      void releaseCancelledJoin(resumed);
      cleanupAll();
    } else cleanupMedia();
    if (resumed || [401, 403, 409, 410, 423].includes(error?.status)) clearStoredSession();
    state.phase = 'lobby';
    state.selfId = '';
    state.token = '';
    state.eventToken = '';
    state.roomOwnerId = '';
    state.roomClosed = false;
  state.roomSoundboardPolicy = 'everyone';
    state.participants.clear();
    state.error = error?.status === 403 ? 'Чтобы вернуться в комнату, введи её пароль.' : '';
    renderLobby();
    return false;
  }
}

function updatePreflight() {
  const checks=app.querySelector('.lobby-preflight');
  if (!checks || state.phase!=='lobby')return;
  const focused=document.activeElement?.id==='runLobbyPreflight';
  checks.outerHTML=lobbyPreflightMarkup();
  const retry=document.getElementById('runLobbyPreflight');
  retry?.addEventListener('click',e=>runLobbyPreflight(e.currentTarget));
  if (focused)retry?.focus({preventScroll:true});
}
// Keep health and permission updates local. Rebuilding this page would
// replace a focused password field and trigger another directory GET.
function paintLobbyHealth() {
  const server=app.querySelector('.lobby-v55 #lobbyServer');
  if(!server)return;
  studio.health();
  server.innerHTML=serverLabel(state,isLocalAddress());
  server.setAttribute('aria-label',state.healthOk?'Сервер доступен':'Нет связи с сервером');
  const me=app.querySelector('#lobbySidebarProfile small');
  if(me){me.dataset.online=String(state.healthOk);me.textContent=state.healthOk?'В сети':'Не в сети';}
  const banner=app.querySelector('.lobby-v55 > .version-banner');
  if(state.versionMismatch&&!banner) {
    app.querySelector('.v55-topbar').insertAdjacentHTML('afterend',versionMismatchBanner());
    bindVersionRefresh();
  }
  if(!state.versionMismatch)banner?.remove();
  updatePreflight();
  app.querySelector('#lobbyConnectCard')?.__paintCreatePreview?.();
}
async function loadHealth() {
  try {
    const started = performance.now();
    const res = await fetch('/api/health', {cache:'no-store',signal:AbortSignal.timeout(8000)});
    if (!res.ok) { state.healthOk = false; return; }
    const info = await res.json();
    state.healthLatencyMs = Math.max(1, Math.round(performance.now() - started));
    state.healthOk = Boolean(info.ok);
    state.serverVersion = String(info.version || '');
    { const notice = String(info.notice || '').slice(0, 160); if (notice !== (state.serverNotice || '')) { state.serverNotice = notice; paintServerNotice(); } }
    state.versionMismatch = (state.serverVersion || '').localeCompare(CLIENT_VERSION, 'en', {numeric:true}) > 0;
    state.serverUptimeSeconds = Number(info.uptimeSeconds || 0);
    state.serverRooms = Number(info.rooms || 0);
    state.serverPeers = Number(info.peers || 0);
    state.serverRuntime = String(info.runtime || '');
    state.serverDeployment = String(info.deployment || '');
    if (Number.isFinite(info.maxRoomSize)) state.maxRoomSize = info.maxRoomSize;
  } catch { state.healthOk = false; }
  finally { state.healthChecked = true; paintLobbyHealth(); }
}

// Read-only support hook: the same text as «Посмотреть отчёт» (no secrets).
Object.defineProperty(window, 'voxoraDiagnostics', {value: () => diagnosticsText(), configurable: true});
async function bootstrap() {
  try{const saved=await avatarStorage();if(typeof saved==='string'&&(!saved||validAvatarSource(saved)))state.avatarData=saved;else if(state.avatarData)await avatarStorage(state.avatarData);}catch{console.warn('Avatar storage unavailable; using legacy profile');}
  await setupPowerAwareness();
  await refreshMicrophonePermission();
  setBackgroundVisualState(document.hidden);
  startLifecycleWatchdog();
  applyAppearance();
  render();
  loadHealth();
  const restoration = tryRestoreSession();
  if ('serviceWorker' in navigator && (window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadingForUpdate) return;
      reloadingForUpdate = true;
      showToast('VEYNELO обновлена — применяю новую версию', 'good');
      reloadWhenFree();
    }, {once:true});
    navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'}).then(registration => registration.update().catch(() => {})).catch(() => {});
  }
  await restoration;
  if(document.documentElement.dataset.addressPending==='true'&&state.phase==='lobby'){
    showToast('Подключиться к veynelo.ru не удалось. Адрес сохранён. Повтори попытку в меню «Сервер».','warn');
  }
  void openPushTarget(location.href, true);
}
window.voxoraDesktop?.onTrayAction?.(handleDesktopTrayAction);
async function openPushTarget(address, cold = false) {
  let url;
  try { url = new URL(address, location.origin); } catch { return; }
  if (url.origin !== location.origin) return;
  const message = /^#m\/(channel|dm|group)\/([a-z0-9-]{2,60})\/([a-z0-9-]{6,64})$/i.exec(url.hash);
  if (message) {
    if (cold) history.replaceState(null, '', url.pathname + url.search);
    if (message[1] === 'channel' && !channelsUi.channels().some(channel => channel.id === message[2])) {
      await channelsUi.refresh();
    }
    await channelsUi.openMessage(message[1], message[2], message[3]).catch(() => {
      showToast('Не удалось открыть сообщение', 'warn');
    });
    return;
  }
  if (cold && url.searchParams.get('notify') !== 'room') return;
  const match = /^\/room\/([^/]+)$/.exec(url.pathname);
  if (!match) return;
  let room;
  try { room = decodeURIComponent(match[1]); } catch { return; }
  if (!room || room !== normalizeRoom(room)) return;
  if (cold) {
    url.searchParams.delete('notify');
    history.replaceState(null, '', url.pathname + url.search);
  }
  if (state.phase === 'room') {
    if (state.roomId !== room) showToast('Сначала выйди из текущей комнаты', 'neutral');
    return;
  }
  enterRoomById(room, room);
}
navigator.serviceWorker?.addEventListener?.('message', event => {
  if (event.data?.type === 'voxora-open') void openPushTarget(event.data.url);
});
document.addEventListener('error',event=>{const image=event.target;if(image instanceof HTMLImageElement&&image.classList.contains('game-icon')){const fallback=document.createElement('span');fallback.className='game-fallback';fallback.innerHTML=icon('game');image.replaceWith(fallback);}},true);
window.matchMedia?.('(prefers-color-scheme: light)').addEventListener('change',()=>{if(state.design.mode==='system')applyAppearance();});
setInterval(()=>{
  if(state.phase!=='room')return;
  const now=performance.now();
  for(const peer of state.participants.values()){
    if(peer.id===state.selfId||!peer.speaking)continue;
    if(!peer.voiceUpdatedAt)peer.voiceUpdatedAt=now;
    const next=visibleVoiceState(peer,now);
    if(!next.speaking){Object.assign(peer,next);updateAvatarVoiceLevel(peer.id,0);refreshSpeakingUi(peer.id);}
  }
},350);
bootstrap();

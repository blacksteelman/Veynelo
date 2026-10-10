# Open-source references for Voxora 7.3

## Local noise suppression, 7.3

The release vendors @sapphi-red/web-noise-suppressor 0.4.1 (MIT), RNNoise WASM (Apache-2.0 wrapper and BSD RNNoise). Runtime and licenses live in public/vendor/noise. The worklet has a documented local patch to report readiness/errors and start its message port. The model is served by Voxora itself; microphone audio is not sent to a third-party denoising service. Synthetic attenuation, bypass and resource cleanup were tested in Electron; physical microphone and voice-quality evaluation remain necessary. See VOXORA-NOTICE.txt for provenance.

## Audio-device routing, 6.16

The new transaction module is independently implemented, with no third-party code or package added. Output routing was checked against the platform documentation for [AudioContext.setSinkId](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/setSinkId) and [HTMLMediaElement.setSinkId](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/setSinkId). The empty sink ID restores the default device. Non-default routing can be rejected or unsupported; Voxora applies a shared selection only when all live targets succeed and attempts rollback on failure. The selector is exposed only when both APIs exist. This does not promise support in every browser or test real hardware.

## Epic Games library discovery, 6.16

The local `.item` field names and manifest location were checked against the open-source Legendary project's [EGL metadata model](https://github.com/legendary-gl/legendary/blob/master/legendary/models/egl.py) and [EGL filesystem implementation](https://github.com/legendary-gl/legendary/blob/master/legendary/lfs/egl.py). Voxora's bounded JavaScript reader is independently implemented: no Legendary code, package, credentials, network client or binary is copied or bundled. It reads installation metadata only, validates the executable inside a local game directory, and supplies approved roots to the original native helper. The helper returns matched opaque IDs, not process paths. This is not Epic account integration.

## Viewer controls and game discovery, 6.16

The player and bounded Steam VDF parser are original code, without copied third-party components. Fullscreen and native PiP follow the [Fullscreen API](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen) and [Picture-in-Picture API](https://developer.mozilla.org/en-US/docs/Web/API/Picture-in-Picture_API). Unsupported PiP exposes an in-app mini-player instead. Desktop grants fullscreen only to its trusted main frame via [Electron session permission handlers](https://www.electronjs.org/docs/latest/api/session).

Windows executable paths are read locally with [QueryFullProcessImageNameW](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-queryfullprocessimagenamew); [GetLongPathNameW](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getlongpathnamew) normalizes 8.3 aliases. Only matches against installed Steam game roots or explicit executable rules leave the native helper. Game names, not paths or process inventories, are published. No external game-catalogue request or binary dependency was added.

Voxora's event sounds use original Web Audio code. Animal recording licenses are listed separately in `SOUND_LICENSES.md`.

The architecture was informed by two mature open-source voice clients:

- [Jitsi Meet](https://github.com/jitsi/jitsi-meet) (Apache-2.0): central registration of named sounds and event-driven playback for participant joins and leaves.
- [Mumble](https://github.com/mumble-voip/mumble) (BSD-3-Clause): separate notification categories for self mute/unmute, self deafen/undeafen, user join/leave, plus suppression of remote-event cues while deafened.

Voxora applies those general patterns through its own `UI_TONE_PATTERNS` registry, generated oscillator envelopes, master event-volume control, previews, duplicate-event throttling, and explicit links from every relevant UI action.

## Application audio, 6.16

The original C# helper follows the documented Windows process-loopback API sequence in Microsoft's [ApplicationLoopback sample](https://github.com/microsoft/Windows-classic-samples/tree/main/Samples/ApplicationLoopback) and [AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS](https://learn.microsoft.com/en-us/windows/win32/api/audioclientactivationparams/ns-audioclientactivationparams-audioclient_process_loopback_params). COM identifiers were checked against the Windows contracts and NAudio interface declarations. No third-party capture binary/native npm module is bundled: `desktop/native/ProcessAudio.cs` is compiled with the Windows .NET Framework compiler.

Only INCLUDE_TARGET_PROCESS_TREE is used. No whole-device fallback or EXCLUDE_TARGET_PROCESS_TREE. Source consent and window/process association stay in Electron's main process. The browser requests systemAudio/windowAudio exclusion and discards audio unless the source identifies itself as a browser tab; see [Screen Capture API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia).

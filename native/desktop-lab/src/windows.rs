//! Optional, local test host. Never writes to an existing VEYNELO profile.
mod profile;
mod tray;
use profile::Profile;
use std::{env, error::Error};
use tao::{
    dpi::{LogicalSize, PhysicalPosition, PhysicalSize},
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, DeviceEventFilter, EventLoopBuilder},
    platform::windows::IconExtWindows,
    window::{Icon, Window, WindowBuilder},
};
use tray::Tray;
use veynelo_desktop_lab::{Action, Local, Room};
use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
use wry::{
    NewWindowResponse, PageLoadEvent, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows,
};

type Problem = Box<dyn Error>;
#[derive(Debug)]
enum App {
    Status(Room),
    Menu(String),
    Key(u32),
    Reset,
}

const TITLE: &str = "VEYNELO NEXT · Локальная проверка";
pub fn show_error(detail: &str) {
    let wide = |message: &str| message.encode_utf16().chain([0]).collect::<Vec<_>>();
    let caption = wide(TITLE);
    let body = wide(detail);
    // SAFETY: both owned UTF-16 buffers remain live throughout MessageBoxW.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            body.as_ptr(),
            caption.as_ptr(),
            MB_ICONERROR | MB_OK,
        );
    }
}

fn present(window: &Window, web: &WebView) {
    window.set_visible(true);
    window.set_minimized(false);
    let _ = web.set_visible(true);
    window.set_focus();
    let _ = web.focus();
}
fn dispatch(web: &WebView, room: Room, action: Action) {
    if let Some(script) = action.code(room) {
        let _ = web.evaluate_script(script);
    }
}
fn launch_view(
    window: &Window,
    context: &mut WebContext,
    local: Local,
    proxy: tao::event_loop::EventLoopProxy<App>,
) -> Result<WebView, Problem> {
    let opened = proxy.clone();
    let web = WebViewBuilder::new_with_web_context(context)
        // Explicit empty override. Wry 0.58 otherwise supplies Chromium
        // feature exclusions. Keep normal WebView2 security and prompts.
        .with_additional_browser_args("")
        .with_devtools(false)
        .with_autoplay(false)
        .with_browser_extensions_enabled(false)
        .with_hotkeys_zoom(true)
        .with_navigation_handler(move |url| local.accepts(&url))
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_initialization_script_for_main_only(local.bridge(), true)
        .with_on_page_load_handler(move |event, _| {
            if matches!(event, PageLoadEvent::Started) {
                let _ = opened.send_event(App::Reset);
            }
        })
        .with_ipc_handler(move |req| {
            if let Some(snapshot) = local.message(&req.uri().to_string(), req.body()) {
                let _ = proxy.send_event(App::Status(snapshot));
            }
        })
        .with_url(format!("{}/", local.origin()))
        .build(window)
        .map_err(|e| {
            format!("Не удалось открыть WebView2. Проверьте Microsoft Edge WebView2 Runtime. ({e})")
        })?;
    Ok(web)
}

pub fn run(local: Local) -> Result<(), Problem> {
    // Environment overrides can point WebView2 to an unrelated profile,
    // a non-system runtime or extra switches. Never rewrite machine settings.
    if [
        "WEBVIEW2_USER_DATA_FOLDER",
        "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER",
    ]
    .iter()
    .any(|name| env::var_os(name).is_some_and(|s| !s.is_empty()))
    {
        return Err("Заданы внешние параметры WebView2. Локальная проверка требует отдельный профиль и системный WebView2.".into());
    }
    let events = EventLoopBuilder::<App>::with_user_event().build();
    events.set_device_event_filter(DeviceEventFilter::Always);
    let mut profile = Profile::open(local.port(), &events)?;
    let mut builder = WindowBuilder::new()
        .with_title(format!("{TITLE} · {}", local.port()))
        .with_visible(false)
        .with_resizable(true)
        .with_window_icon(Some(Icon::from_resource(1, None)?))
        .with_min_inner_size(LogicalSize::new(520., 330.));
    if let Some(saved) = profile.position {
        builder = builder
            .with_position(PhysicalPosition::new(saved.rect.left, saved.rect.top))
            .with_inner_size(PhysicalSize::new(saved.rect.width, saved.rect.height));
    } else {
        builder = builder.with_inner_size(LogicalSize::new(1220., 760.));
    }
    let window = builder.build(&events)?;
    if let Some(saved) = profile.position {
        let outer = window.outer_size();
        let inner = window.inner_size();
        window.set_inner_size(PhysicalSize::new(
            saved
                .rect
                .width
                .saturating_sub(outer.width.saturating_sub(inner.width)),
            saved
                .rect
                .height
                .saturating_sub(outer.height.saturating_sub(inner.height)),
        ));
        window.set_outer_position(PhysicalPosition::new(saved.rect.left, saved.rect.top));
        if saved.maximized {
            window.set_maximized(true);
        }
    }
    let mut context = WebContext::new(Some(profile.web_dir()?));
    let web = launch_view(&window, &mut context, local, events.create_proxy())?;
    let mut tray = Tray::new(events.create_proxy()).ok();
    let mut room = Room::default();
    window.set_visible(true);
    let _ = web.focus();
    // Run only on input, IPC, tray actions and lifecycle messages. Hiding
    // never pauses WebRTC. Page visibility controls the visual work budget.
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        let mut exiting = false;
        match event {
            Event::UserEvent(App::Status(next)) if next != room => {
                room = next;
                if let Some(tray) = tray.as_mut() {
                    tray.refresh(room);
                }
                if !room.joined && !window.is_visible() {
                    present(&window, &web);
                }
            }
            Event::UserEvent(App::Reset) => {
                room = Room::default();
                if let Some(tray) = tray.as_mut() {
                    tray.refresh(room);
                }
                if !window.is_visible() {
                    present(&window, &web);
                }
            }
            Event::UserEvent(App::Menu(key)) => match key.as_str() {
                "show" => present(&window, &web),
                "mic" => dispatch(&web, room, Action::Mute),
                "sound" => dispatch(&web, room, Action::Deafen),
                "messages" => {
                    present(&window, &web);
                    dispatch(&web, room, Action::Chat);
                }
                "leave" => dispatch(&web, room, Action::Leave),
                "keys" => {
                    if let Some(tray) = tray.as_mut() {
                        tray.refresh(room);
                    }
                }
                "exit" => exiting = true,
                _ => {}
            },
            Event::UserEvent(App::Key(id)) => {
                if let Some(action) = tray.as_ref().and_then(|tray| tray.shortcut(id)) {
                    dispatch(&web, room, action);
                }
            }
            Event::WindowEvent {
                window_id, event, ..
            } if window_id == window.id() => match event {
                WindowEvent::CloseRequested => {
                    if room.joined
                        && window.is_visible()
                        && tray.as_ref().is_some_and(Tray::allows_hide)
                    {
                        profile.capture(&window);
                        if web.set_visible(false).is_ok() {
                            window.set_visible(false);
                        } else {
                            window.set_minimized(true);
                        }
                    } else {
                        exiting = true;
                    }
                }
                WindowEvent::Destroyed => exiting = true,
                WindowEvent::Moved(_)
                | WindowEvent::Resized(_)
                | WindowEvent::ScaleFactorChanged { .. } => {
                    profile.capture(&window);
                }
                _ => {}
            },
            Event::LoopDestroyed => {
                let _ = &context;
            }
            _ => {}
        }
        if exiting {
            profile.capture(&window);
            if let Some(tray) = tray.as_mut() {
                tray.exit();
            }
            if let Err(e) = profile.save() {
                eprintln!("Geometry: {e}");
            }
            *flow = ControlFlow::Exit;
        }
    });
}

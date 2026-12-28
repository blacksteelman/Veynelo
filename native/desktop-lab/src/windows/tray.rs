use super::{App, Problem, show_error};
use global_hotkey::{
    GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState,
    hotkey::{Code, HotKey, Modifiers},
};
use tao::event_loop::EventLoopProxy;
use tray_icon::{
    Icon, TrayIcon, TrayIconBuilder,
    menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem},
};
use veynelo_desktop_lab::{Action, Room};

// Only two opt-in RegisterHotKey registrations, during a call. No hook on
// other applications and no global PTT (a lost keyup must never open a mic).
struct Keys {
    manager: GlobalHotKeyManager,
    mute: HotKey,
    deafen: HotKey,
}
impl Keys {
    fn new() -> Result<Self, Problem> {
        let manager = GlobalHotKeyManager::new()?;
        let chord = Some(Modifiers::CONTROL | Modifiers::SHIFT);
        let mute = HotKey::new_with_repeat(chord, Code::KeyM, false);
        let deafen = HotKey::new_with_repeat(chord, Code::KeyD, false);
        manager.register(mute)?;
        if let Err(e) = manager.register(deafen) {
            let _ = manager.unregister(mute);
            return Err(e.into());
        }
        Ok(Self {
            manager,
            mute,
            deafen,
        })
    }
}
impl Drop for Keys {
    fn drop(&mut self) {
        let _ = self.manager.unregister(self.deafen);
        let _ = self.manager.unregister(self.mute);
    }
}

pub struct Tray {
    icon: TrayIcon,
    status: MenuItem,
    mute: MenuItem,
    deafen: MenuItem,
    messages: MenuItem,
    leave: MenuItem,
    shortcuts: CheckMenuItem,
    background: CheckMenuItem,
    keys: Option<Keys>,
}
impl Tray {
    pub fn new(proxy: EventLoopProxy<App>) -> Result<Self, Problem> {
        let open = MenuItem::with_id("show", "Открыть VEYNELO NEXT", true, None);
        let status = MenuItem::with_id("info", "Главная", false, None);
        let mute = MenuItem::with_id("mic", "Микрофон", false, None);
        let deafen = MenuItem::with_id("sound", "Наушники", false, None);
        let messages = MenuItem::with_id("messages", "Показать чат", false, None);
        let leave = MenuItem::with_id("leave", "Выйти из комнаты", false, None);
        let shortcuts = CheckMenuItem::with_id(
            "keys",
            "Вызов · Ctrl+Shift+M и Ctrl+Shift+D",
            false,
            false,
            None,
        );
        let background = CheckMenuItem::with_id(
            "hide",
            "Закрывать в трей во время разговора",
            true,
            false,
            None,
        );
        let exit = MenuItem::with_id("exit", "Завершить проверку", true, None);
        let menu = Menu::with_items(&[
            &open,
            &status,
            &PredefinedMenuItem::separator(),
            &mute,
            &deafen,
            &messages,
            &leave,
            &PredefinedMenuItem::separator(),
            &shortcuts,
            &background,
            &PredefinedMenuItem::separator(),
            &exit,
        ])?;
        let icon = TrayIconBuilder::new()
            .with_icon(Icon::from_resource(1, Some((32, 32)))?)
            .with_tooltip(Room::default().tooltip())
            .with_menu_on_left_click(true)
            .with_menu(Box::new(menu))
            .build()?;
        let copy = proxy.clone();
        MenuEvent::set_event_handler(Some(std::sync::Arc::new(move |event: MenuEvent| {
            let _ = copy.send_event(App::Menu(event.id().0.clone()));
        })));
        GlobalHotKeyEvent::set_event_handler(Some(move |event: GlobalHotKeyEvent| {
            if event.state() == HotKeyState::Pressed {
                let _ = proxy.send_event(App::Key(event.id()));
            }
        }));
        Ok(Self {
            icon,
            status,
            mute,
            deafen,
            messages,
            leave,
            shortcuts,
            background,
            keys: None,
        })
    }
    pub fn allows_hide(&self) -> bool {
        self.background.is_checked()
    }
    pub fn shortcut(&self, id: u32) -> Option<Action> {
        let keys = self.keys.as_ref()?;
        if id == keys.mute.id() {
            Some(Action::Mute)
        } else if id == keys.deafen.id() {
            Some(Action::Deafen)
        } else {
            None
        }
    }
    pub fn refresh(&mut self, room: Room) {
        self.shortcuts.set_enabled(room.joined);
        if !room.joined {
            self.shortcuts.set_checked(false);
        }
        if self.shortcuts.is_checked() {
            if self.keys.is_none() {
                match Keys::new() {
                    Ok(keys) => self.keys = Some(keys),
                    Err(_) => {
                        self.shortcuts.set_checked(false);
                        show_error(
                            "Не удалось назначить клавиши. Возможно, их уже использует другое приложение. Обе команды отключены.",
                        );
                    }
                }
            }
        } else {
            self.keys = None;
        }
        let _ = self.icon.set_tooltip(Some(room.tooltip()));
        self.status.set_text(if room.joined {
            format!("В комнате · {}", room.participants)
        } else {
            "Главная".into()
        });
        self.mute.set_enabled(Action::Mute.code(room).is_some());
        self.mute.set_text(if room.ptt {
            "Микрофон · PTT"
        } else if room.muted {
            "Включить микрофон"
        } else {
            "Выключить микрофон"
        });
        self.deafen.set_enabled(room.joined);
        self.deafen.set_text(if room.deafened {
            "Вернуть звук"
        } else {
            "Отключить звук"
        });
        self.messages.set_enabled(room.joined);
        self.messages.set_text(if room.unread == 0 {
            "Показать чат".to_string()
        } else {
            format!("Показать чат · {}", room.unread)
        });
        self.leave.set_enabled(room.joined);
    }
    pub fn exit(&mut self) {
        self.keys = None;
        let _ = self.icon.set_visible(false);
    }
}

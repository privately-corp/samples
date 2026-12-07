//! FaceAssure demo, Rust edition.
//!
//! A single native window (tao) hosting a system web view (wry: WKWebView on macOS). The app:
//!   1. asks the backend (../FaceAssureSimpleBackend) to sign a JWT: `POST /sessions`,
//!   2. navigates the web view to the returned FaceAssure URL (`?token=...`),
//!
//! The result is not shown here: Privately sends it to the webhook configured in the backend.
//!
//! Backend: defaults to http://localhost:3000, override with `FACEASSURE_BACKEND_URL=http://... cargo run`.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::thread;

use serde_json::{json, Value};
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder};
use tao::window::WindowBuilder;
use wry::{PermissionKind, PermissionResponse, WebViewBuilder};

/// Messages sent from worker threads / the web view to the event loop.
#[derive(Debug)]
enum UserEvent {
    /// A message posted by a page through `window.ipc.postMessage(...)`.
    Ipc(String),
    /// Navigate to the FaceAssure page.
    LoadUrl(String),
    /// Replace the page with a local HTML screen.
    ShowHtml(String),
}

/// Adds a small "Close" button on top of the FaceAssure page (http/https pages only, main frame only),
/// so the user can go back to the start screen. The local screens (about:blank) don't get it.
const OVERLAY_SCRIPT: &str = r#"
(function () {
  if (window.top !== window) return;
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
  window.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('button');
    b.textContent = 'Close';
    b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:6px 14px;' +
      'border:0;border-radius:6px;background:rgba(0,0,0,.65);color:#fff;font:13px -apple-system,sans-serif;cursor:pointer';
    b.addEventListener('click', function () { window.ipc.postMessage('reset'); });
    document.documentElement.appendChild(b);
  });
})();
"#;

const STYLE: &str = r#"
<style>
  :root { color-scheme: light dark; }
  body { font: 15px -apple-system, BlinkMacSystemFont, sans-serif; margin: 0; min-height: 100vh;
         display: flex; align-items: center; justify-content: center; }
  main { max-width: 440px; padding: 24px; text-align: center; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p { color: #888; margin: 0 0 20px; }
  button { font: inherit; padding: 8px 20px; border-radius: 8px; border: 0; background: #0a84ff; color: #fff; cursor: pointer; }
</style>
"#;

fn page(body: &str) -> String {
    format!("<!doctype html><meta charset=\"utf-8\">{STYLE}<main>{body}</main>")
}

fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn start_page() -> String {
    page(
        "<h1>FaceAssure demo</h1>\
         <p>Runs the FaceAssure age check in this window. The result is sent to your webhook, not shown here.</p>\
         <button onclick=\"window.ipc.postMessage('start')\">Start age check</button>",
    )
}

fn creating_page() -> String {
    page("<p>Creating session&hellip;</p>")
}

fn error_page(message: &str) -> String {
    page(&format!(
        "<h1>Something went wrong</h1><p>{}</p>\
         <button onclick=\"window.ipc.postMessage('start')\">Try again</button> \
         <button onclick=\"window.ipc.postMessage('reset')\" style=\"background:#666\">Back</button>",
        escape(message)
    ))
}

fn backend_url() -> String {
    std::env::var("FACEASSURE_BACKEND_URL")
        .unwrap_or_else(|_| "http://localhost:3000".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn describe(err: ureq::Error) -> String {
    match err {
        ureq::Error::Status(code, _) => format!("Backend returned HTTP {code}"),
        other => format!("Cannot reach the backend at {}: {other}", backend_url()),
    }
}

/// Asks the backend for a signed URL and sends it to the event loop.
/// Does nothing if `run_id` is no longer the current run (the user closed or restarted meanwhile).
fn create_session(
    run_id: u64,
    current: Arc<AtomicU64>,
    proxy: tao::event_loop::EventLoopProxy<UserEvent>,
) {
    let event = match request_session() {
        Ok(url) => UserEvent::LoadUrl(url),
        Err(message) => UserEvent::ShowHtml(error_page(&message)),
    };
    if current.load(Ordering::SeqCst) == run_id {
        let _ = proxy.send_event(event);
    }
}

fn request_session() -> Result<String, String> {
    let session: Value = ureq::post(&format!("{}/sessions", backend_url()))
        .send_json(json!({ "age": 18 }))
        .map_err(describe)?
        .into_json()
        .map_err(|e| format!("Invalid backend response: {e}"))?;
    session
        .get("url")
        .and_then(Value::as_str)
        .map(str::to_owned)
        .ok_or_else(|| "The backend response has no `url`.".to_string())
}

#[cfg(target_os = "macos")]
fn install_app_menu() {
    use muda::{Menu, PredefinedMenuItem, Submenu};
    // A minimal menu so Cmd+Q / Cmd+H / Cmd+C / Cmd+V work (tao creates no menu by itself).
    let menu = Menu::new();
    let app = Submenu::new("FaceAssure Demo", true);
    let edit = Submenu::new("Edit", true);
    let _ = app.append_items(&[
        &PredefinedMenuItem::hide(None),
        &PredefinedMenuItem::separator(),
        &PredefinedMenuItem::quit(None),
    ]);
    let _ = edit.append_items(&[
        &PredefinedMenuItem::cut(None),
        &PredefinedMenuItem::copy(None),
        &PredefinedMenuItem::paste(None),
        &PredefinedMenuItem::select_all(None),
    ]);
    let _ = menu.append_items(&[&app, &edit]);
    menu.init_for_nsapp();
    // The menu must outlive the event loop.
    std::mem::forget(menu);
}

fn main() -> wry::Result<()> {
    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();

    #[cfg(target_os = "macos")]
    install_app_menu();

    let window = WindowBuilder::new()
        .with_title("FaceAssure Demo")
        .with_inner_size(LogicalSize::new(960.0, 760.0))
        .build(&event_loop)
        .expect("failed to create the window");

    let ipc_proxy = proxy.clone();
    let webview = WebViewBuilder::new()
        .with_html(start_page())
        .with_initialization_script(OVERLAY_SCRIPT)
        // The FaceAssure page asks for the camera (macOS still shows its own one-time prompt, which needs
        // NSCameraUsageDescription: see scripts/bundle-macos.sh). Nothing else is granted.
        .with_permission_handler(|kind| match kind {
            PermissionKind::Camera => PermissionResponse::Allow,
            _ => PermissionResponse::Deny,
        })
        .with_ipc_handler(move |request| {
            let _ = ipc_proxy.send_event(UserEvent::Ipc(request.body().to_string()));
        })
        .build(&window)?;

    let current_run = Arc::new(AtomicU64::new(0));

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *control_flow = ControlFlow::Exit,
            Event::UserEvent(UserEvent::Ipc(message)) => match message.as_str() {
                "start" => {
                    let run_id = current_run.fetch_add(1, Ordering::SeqCst) + 1;
                    let _ = webview.load_html(&creating_page());
                    let (current, proxy) = (current_run.clone(), proxy.clone());
                    thread::spawn(move || create_session(run_id, current, proxy));
                }
                "reset" => {
                    // Invalidates a pending request so its answer is ignored.
                    current_run.fetch_add(1, Ordering::SeqCst);
                    let _ = webview.load_html(&start_page());
                }
                _ => {}
            },
            Event::UserEvent(UserEvent::LoadUrl(url)) => {
                let _ = webview.load_url(&url);
            }
            Event::UserEvent(UserEvent::ShowHtml(html)) => {
                let _ = webview.load_html(&html);
            }
            _ => {}
        }
    });
}

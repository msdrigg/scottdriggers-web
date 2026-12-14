import AppKit
import WebKit

// Each checkout uses its own notification name. No network control port.
let channel = Notification.Name(CommandLine.arguments[1])
let messages = DistributedNotificationCenter.default()
if CommandLine.arguments[2] == "toggle" {
    messages.postNotificationName(channel, object: nil, userInfo: nil, deliverImmediately: true)
    exit(0)
}

final class PreviewWindow: NSWindow {
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        if event.modifierFlags.intersection(.deviceIndependentFlagsMask) == .command {
            switch event.charactersIgnoringModifiers?.lowercased() {
            case "r":
                (contentView as? WKWebView)?.reloadFromOrigin()
                return true
            case "w":
                performClose(nil)
                return true
            default:
                break
            }
        }
        return super.performKeyEquivalent(with: event)
    }
}

final class Preview: NSObject, NSWindowDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let web = WKWebView()
    private var urlObservation: NSKeyValueObservation?
    let window: NSWindow
    let base = URL(string: CommandLine.arguments[2])!

    override init() {
        let screen = NSScreen.main!.visibleFrame
        let width = min(780, max(420, screen.width * 0.42))
        let frame = NSRect(x: screen.maxX - width, y: screen.minY,
                           width: width, height: screen.height - 32)
        window = PreviewWindow(contentRect: frame, styleMask: [.titled, .closable, .resizable, .miniaturizable],
                          backing: .buffered, defer: false)
        super.init()
        window.title = "Scott Driggers · Site preview"
        window.contentView = web
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.setFrameAutosaveName(channel.rawValue)
        web.navigationDelegate = self
        // URL observation also catches Next.js history changes without a page load.
        urlObservation = web.observe(\.url, options: [.new]) { [weak self] view, _ in
            guard let base = self?.base, let url = view.url,
                  url.scheme == base.scheme, url.host == base.host, url.port == base.port,
                  let path = URLComponents(url: url, resolvingAgainstBaseURL: true)?.percentEncodedPath
            else { return }
            FileHandle.standardOutput.write(Data((path + "\n").utf8))
        }
        web.allowsBackForwardNavigationGestures = true
        web.isInspectable = true
        messages.addObserver(self, selector: #selector(toggle), name: channel, object: nil)
        NSWorkspace.shared.notificationCenter.addObserver(
            self, selector: #selector(updateLevel),
            name: NSWorkspace.didActivateApplicationNotification, object: nil)
        updateLevel()
        window.orderFrontRegardless()
    }

    @objc func updateLevel() {
        let current = NSWorkspace.shared.frontmostApplication
        let editing = current?.bundleIdentifier == "dev.zed.Zed" ||
                      current?.processIdentifier == ProcessInfo.processInfo.processIdentifier
        window.level = editing ? .floating : .normal
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        window.orderOut(nil)
        return false
    }

    @objc func toggle() {
        if window.isMiniaturized { window.deminiaturize(nil) }
        else if window.isVisible { window.orderOut(nil) }
        else { window.orderFrontRegardless() }
    }

    func show(_ path: String) {
        if let url = URL(string: path, relativeTo: base) {
            web.load(URLRequest(url: url))
        }
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && url.absoluteString.hasPrefix("blob:" + base.absoluteString + "/") {
            decisionHandler(.download)
        } else if url.scheme == base.scheme && url.host == base.host && url.port == base.port {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated && ["http", "https"].contains(url.scheme) {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction,
                 didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.url : nil)
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let preview = Preview()
DispatchQueue.global().async {
    while let path = readLine() {
        DispatchQueue.main.async { preview.show(path) }
    }
    DispatchQueue.main.async { app.terminate(nil) }
}
app.run()

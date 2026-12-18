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
    var web: WKWebView!
    var findBar: FindBar!

    // An accessory app has no menu bar, so no Edit menu routes ⌘C, ⌘V or ⌘A.
    // Send those to the first responder: the page or the find field.
    private func send(_ action: Selector) -> Bool {
        NSApp.sendAction(action, to: nil, from: self)
    }

    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        let key = event.charactersIgnoringModifiers?.lowercased()
        if flags == .command {
            switch key {
            case "r":
                web.reloadFromOrigin()
                return true
            case "w":
                performClose(nil)
                return true
            case "f":
                findBar.show()
                return true
            case "g":
                findBar.search(backwards: false)
                return true
            case "c":
                if send(#selector(NSText.copy(_:))) { return true }
            case "x":
                if send(#selector(NSText.cut(_:))) { return true }
            case "v":
                if send(#selector(NSText.paste(_:))) { return true }
            case "a":
                if send(#selector(NSText.selectAll(_:))) { return true }
            default:
                break
            }
        } else if flags == [.command, .shift], key == "g" {
            findBar.search(backwards: true)
            return true
        }
        return super.performKeyEquivalent(with: event)
    }
}

// WKWebView has no public find bar on macOS, so this one drives WKWebView.find.
// Return finds the next match, Shift-Return the previous, Escape closes it.
final class FindBar: NSView, NSSearchFieldDelegate {
    let field = NSSearchField()
    let status = NSTextField(labelWithString: "")
    let web: WKWebView

    init(web: WKWebView) {
        self.web = web
        super.init(frame: .zero)
        field.placeholderString = "Find in page"
        field.delegate = self
        field.sendsSearchStringImmediately = true
        status.textColor = .secondaryLabelColor
        status.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        let previous = NSButton(image: NSImage(systemSymbolName: "chevron.up", accessibilityDescription: "Previous")!,
                                target: self, action: #selector(previousMatch))
        let next = NSButton(image: NSImage(systemSymbolName: "chevron.down", accessibilityDescription: "Next")!,
                            target: self, action: #selector(nextMatch))
        let done = NSButton(title: "Done", target: self, action: #selector(close))
        for button in [previous, next, done] { button.bezelStyle = .accessoryBarAction }
        let row = NSStackView(views: [field, status, previous, next, done])
        row.spacing = 6
        row.edgeInsets = NSEdgeInsets(top: 5, left: 8, bottom: 5, right: 8)
        row.translatesAutoresizingMaskIntoConstraints = false
        status.setContentHuggingPriority(.required, for: .horizontal)
        addSubview(row)
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: leadingAnchor),
            row.trailingAnchor.constraint(equalTo: trailingAnchor),
            row.topAnchor.constraint(equalTo: topAnchor),
            row.bottomAnchor.constraint(equalTo: bottomAnchor),
        ])
        isHidden = true
    }

    required init?(coder: NSCoder) { fatalError() }

    func show() {
        isHidden = false
        window?.makeFirstResponder(field)
        field.currentEditor()?.selectAll(nil)
    }

    @objc func nextMatch() { search(backwards: false) }
    @objc func previousMatch() { search(backwards: true) }

    func search(backwards: Bool) {
        if isHidden { show() }
        let text = field.stringValue
        guard !text.isEmpty else { status.stringValue = ""; return }
        let configuration = WKFindConfiguration()
        configuration.backwards = backwards
        configuration.caseSensitive = false
        configuration.wraps = true
        web.find(text, configuration: configuration) { [weak self] result in
            self?.status.stringValue = result.matchFound ? "" : "Not found"
        }
    }

    @objc func close() {
        isHidden = true
        status.stringValue = ""
        window?.makeFirstResponder(web)
    }

    func controlTextDidChange(_ notification: Notification) { search(backwards: false) }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        switch selector {
        case #selector(NSResponder.insertNewline(_:)):
            search(backwards: NSApp.currentEvent?.modifierFlags.contains(.shift) == true)
            return true
        case #selector(NSResponder.cancelOperation(_:)):
            close()
            return true
        default:
            return false
        }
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
        let window = PreviewWindow(contentRect: frame, styleMask: [.titled, .closable, .resizable, .miniaturizable],
                                   backing: .buffered, defer: false)
        let findBar = FindBar(web: web)
        let content = NSStackView(views: [findBar, web])
        content.orientation = .vertical
        content.spacing = 0
        content.alignment = .width
        content.detachesHiddenViews = true
        web.setContentHuggingPriority(.defaultLow, for: .vertical)
        window.web = web
        window.findBar = findBar
        window.contentView = content
        self.window = window
        super.init()
        window.title = "Scott Driggers · Site preview"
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

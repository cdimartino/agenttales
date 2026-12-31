import Foundation
import AppKit

let args = CommandLine.arguments
let service = AgentTales(args)
if args.contains("--list") || args.contains("--follow") { service.report(args.contains("--list")) }

let app = NSApplication.shared
let menu = Menu(service)
app.mainMenu = mainMenu()
if let icon = Bundle.main.url(forResource: "icon", withExtension: "svg") { app.applicationIconImage = NSImage(contentsOf: icon) }
menu.open = { PageWindow.show(service, $0, $1) }
app.delegate = menu
app.run()

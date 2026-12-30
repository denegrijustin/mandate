# Put MANDATE on an iPhone

**Status: not tested on a real iPhone.** Offline restart was tested in desktop Chromium with an emulated phone screen.

What you have is a web build that can be installed from Safari. It is not an Xcode project and not a signed app.

## Path 1: install from an HTTPS address (recommended)

Browsers allow offline web apps only from a secure address. Opening `index.html` as a file does not work.

1. Open https://elskatemm.com/mandate/ once the web copy is live. Or put the contents of `dist/` on any static host that serves HTTPS. All paths are relative, so a subfolder such as `/mandate/` works.
2. Open that address in Safari on the iPhone.
3. Tap Share, then Add to Home Screen.
4. Open the game from its icon once while online and wait a few seconds for the files to download.
5. Turn on airplane mode and open it again to check.

Saves made in a Safari tab may not appear in the installed app. Export the career in Safari and import it in the app if you started there. iOS can clear web storage, so export careers you care about.

## Path 2: try it over home Wi-Fi

`npm run build && node tools/serve.mjs --lan` prints an address your phone can open. It plays, but it is not a secure address, so it does not install for offline use.

## Path 3: a native app later

A Capacitor wrapper needs a Mac with Xcode and an Apple ID. An app signed with a free Apple ID stops opening after about a week and must be installed again. A paid Apple Developer membership lasts longer. That costs money, so it needs JD's decision first.

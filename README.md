<div align="center">
<img src="./resources/icon.png" width="128px" alt="Loopify Icon">
<br>
<br>
<strong>Loopify</strong> — A macOS menu bar companion for Spotify that lets you loop any A–B section of a track and control playback directly from the menu bar dropdown.
<br>
<br>
<img src="./resources/screenshot.png" width="320px" alt="Loopify Screenshot">
</div>

## Features

- **Menu Bar Popover**: Left-click the menu bar icon to toggle the floating window, right-click for the context menu (**Open Loopify** / **Quit Loopify**), and click outside to hide.
- **Full Spotify Playback Controls**: Previous track, Play / Pause, Next track, clickable seekable progress bar, and volume slider.
- **A–B Track Looping**: Set start (**Set A**) and end (**Set B**) points on any playing track and toggle continuous looping between them.
- **Auto-Launch with Spotify**: Optional macOS `LaunchAgent` (`com.loopify.spotify-watcher`) that automatically opens `/Applications/Loopify.app` whenever Spotify starts.

## Requirements

- macOS with the Spotify desktop app installed
- macOS Automation permission granted to Loopify / Terminal to control Spotify via AppleScript (`osascript`)
- For development: Node `v14.21.3` (managed via `nvm`) and `yarn`

## Development & Packaging

All common commands are wrapped in [Makefile](Makefile) with Node `v14.21.3` on `PATH`:

```sh
make dev      # Start Webpack dev server + Electron in hot-reload mode
make build    # Build production main & renderer bundles
make start    # Run the production build locally
make package  # Build and package Loopify.app into release/mac/
make lint     # Run ESLint
make test     # Run Jest tests
```

## Installing & Auto-Launching with Spotify

1. Package the app and copy it to `/Applications`:
   ```sh
   make package
   rm -rf /Applications/Loopify.app && cp -R release/mac/Loopify.app /Applications/Loopify.app
   ```
2. Drag `/Applications/Loopify.app` to your Dock if you want quick access next to Spotify.
3. **Optional — Auto-launch Loopify when Spotify opens**: create `~/Library/LaunchAgents/com.loopify.spotify-watcher.plist` and load it with `launchctl`:
   ```sh
   mkdir -p ~/Library/LaunchAgents
   cat << 'EOF' > ~/Library/LaunchAgents/com.loopify.spotify-watcher.plist
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
   <dict>
     <key>Label</key>
     <string>com.loopify.spotify-watcher</string>
     <key>ProgramArguments</key>
     <array>
       <string>/bin/sh</string>
       <string>-c</string>
       <string>PID_FILE="/tmp/loopify-spotify-pid"; SPOTIFY_PID=$(/usr/bin/pgrep -x Spotify | /usr/bin/head -n 1); if [ -n "$SPOTIFY_PID" ]; then PREV_PID=$(/bin/cat "$PID_FILE" 2&gt;/dev/null); if [ "$SPOTIFY_PID" != "$PREV_PID" ]; then echo "$SPOTIFY_PID" &gt; "$PID_FILE"; if ! /usr/bin/pgrep -x Loopify &gt;/dev/null 2&gt;&amp;1; then /usr/bin/open -a /Applications/Loopify.app; fi; fi; else /bin/rm -f "$PID_FILE"; fi</string>
     </array>
     <key>RunAtLoad</key>
     <true/>
     <key>StartInterval</key>
     <integer>3</integer>
   </dict>
   </plist>
   EOF
   launchctl load ~/Library/LaunchAgents/com.loopify.spotify-watcher.plist
   ```
   To disable it later:
   ```sh
   launchctl unload ~/Library/LaunchAgents/com.loopify.spotify-watcher.plist
   ```

## Acknowledgement

- Originally created by [Pattarawat Chormai (`heytitle/loopify`)](https://github.com/heytitle/loopify)
- [Electron React Boilerplate team](https://github.com/electron-react-boilerplate/electron-react-boilerplate)

## License

MIT © Pattarawat Chormai, updated by Niya Shroff (see [LICENSE](LICENSE))

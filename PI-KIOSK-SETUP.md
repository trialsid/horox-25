# Raspberry Pi Kiosk Setup

Deploy HOROX-25 as an auto-starting kiosk on Raspberry Pi. The Display view (`localhost:3000`) runs fullscreen in Chromium with auto-granted camera and audio permissions.

## Prerequisites

- Raspberry Pi with Raspberry Pi OS (Desktop version, not Lite)
- Node.js 18+ installed
- Git installed
- The repo cloned to `/home/pi/HOROX-25` (adjust paths if different)
- `.env.local` with `GEMINI_API_KEY` present in the repo root

## 1. Install Dependencies

```bash
cd /home/pi/HOROX-25
npm install
npm run build
```

Verify it runs manually first:
```bash
npm run server
# Open http://localhost:3000 in browser — should show the display view
```

## 2. Create the Node Server Systemd Service

This starts the server automatically on boot, before Chromium launches.

```bash
sudo nano /etc/systemd/system/horox.service
```

Paste:

```ini
[Unit]
Description=HOROX-25 Node Server
After=network.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/HOROX-25
ExecStart=/usr/bin/node server/index.js
Restart=on-failure
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable horox.service
sudo systemctl start horox.service

# Verify it's running
sudo systemctl status horox.service
curl http://localhost:3000  # should return HTML
```

## 3. Create the Chromium Kiosk Autostart

This launches Chromium in kiosk mode after the desktop loads.

```bash
mkdir -p /home/pi/.config/autostart
nano /home/pi/.config/autostart/horox-kiosk.desktop
```

Paste:

```ini
[Desktop Entry]
Type=Application
Name=HOROX Kiosk
Exec=/bin/bash /home/pi/HOROX-25/kiosk.sh
X-GNOME-Autostart-enabled=true
```

Now create the kiosk launch script:

```bash
nano /home/pi/HOROX-25/kiosk.sh
```

Paste:

```bash
#!/bin/bash

# Wait for the Node server to be ready
echo "Waiting for HOROX server..."
until curl -s http://localhost:3000 > /dev/null 2>&1; do
    sleep 2
done
echo "Server is up, launching kiosk..."

# Disable screen blanking / power saving
xset s off
xset -dpms
xset s noblank

# Kill any existing Chromium instances
pkill -f chromium-browser || true
sleep 1

# Launch Chromium in kiosk mode
chromium-browser \
    --kiosk \
    --noerrdialogs \
    --disable-infobars \
    --disable-session-crashed-bubble \
    --disable-restore-session-state \
    --autoplay-policy=no-user-gesture-required \
    --use-fake-ui-for-media-stream \
    --disable-features=TranslateUI \
    --check-for-update-interval=31536000 \
    --disable-component-update \
    http://localhost:3000
```

Make it executable:

```bash
chmod +x /home/pi/HOROX-25/kiosk.sh
```

## 4. Disable Screen Blanking Permanently

Prevent the screen from going to sleep:

```bash
sudo nano /etc/xdg/lxsession/LXDE-pi/autostart
```

Add these lines (if not present):

```
@xset s off
@xset -dpms
@xset s noblank
```

## 5. Key Chromium Flags Explained

| Flag | Purpose |
|------|---------|
| `--kiosk` | Fullscreen, no UI chrome, no address bar |
| `--autoplay-policy=no-user-gesture-required` | Allows audio playback without user click |
| `--use-fake-ui-for-media-stream` | Auto-grants camera/mic permission (no prompt) |
| `--noerrdialogs` | Suppresses error dialogs |
| `--disable-session-crashed-bubble` | No "Chrome didn't shut down correctly" bar |
| `--disable-restore-session-state` | Don't show "restore pages" prompt |
| `--disable-infobars` | No info bars (e.g., "Chrome is being controlled by...") |

## 6. Reboot and Test

```bash
sudo reboot
```

After reboot:
1. The Node server should start automatically (systemd)
2. Desktop loads, kiosk.sh waits for server, then launches Chromium fullscreen
3. Display view appears at `localhost:3000` with camera active (no permission prompt)
4. Open operator view from phone: `http://<pi-ip>:3000/operator`

## Troubleshooting

**Check server logs:**
```bash
sudo journalctl -u horox.service -f
```

**Check if server is running:**
```bash
sudo systemctl status horox.service
```

**Restart server:**
```bash
sudo systemctl restart horox.service
```

**Exit kiosk mode temporarily (for debugging):**
```
Alt+F4 or connect via SSH
```

**Camera not working:**
```bash
# Check if the webcam is detected
ls /dev/video*
# Should show /dev/video0
```

**Find Pi's IP (for operator access from phone):**
```bash
hostname -I
```

## Updating the App

```bash
cd /home/pi/HOROX-25
git pull
npm install
npm run build
sudo systemctl restart horox.service
# Refresh Chromium or reboot
```

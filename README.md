<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Divya Drishti (దివ్య దృష్టి) — AI Horoscope Kiosk

An AI-powered temple horoscope kiosk for live events like jatharas (temple fairs). An operator enters a customer's details on their phone, the server generates a personalized Telugu horoscope using Google Gemini, and a public display screen plays a divine visual experience with audio narration.

## Architecture

```
┌──────────────┐    Socket.io     ┌──────────────┐    Socket.io     ┌──────────────┐
│   Operator   │ ◄──────────────► │    Server     │ ◄──────────────► │   Display    │
│  (Phone)     │                  │  (Node.js)    │                  │  (TV/Pi)     │
│  /operator   │                  │  Port 3000    │                  │  /           │
└──────────────┘                  └──────────────┘                  └──────────────┘
                                         │
                                         │ Gemini API
                                         ▼
                                  ┌──────────────┐
                                  │ Google Gemini │
                                  │  2.5 Flash   │
                                  └──────────────┘
```

**Server-authoritative** — all generation, state management, and playback tracking happen on the server. The display and operator are pure views connected via Socket.io.

## The Three Views

### Display (`/`) — Public TV Screen
The display is a visual-only screen meant for a TV or monitor. No controls, no text, no UI — just atmosphere.

- **Idle State:** Animated cosmic attract loop with rotating zodiac rings, floating particles, pulsing star, and Telugu title "దివ్య దృష్టి" to draw in customers from the fair crowd.
- **Playing State:** When a session plays, transitions to a divine consultation visual — the AI-generated prophecy image (or sacred geometry mandala fallback) with Ken Burns zoom, golden particle effects, and the customer's name. Audio plays through the browser (connected to speakers/headphones).

### Operator (`/operator`) — Phone Remote Control
The operator's mobile interface for managing the queue.

- **Form:** Enter customer details (name, age, gender, profession, place, problem). Quick mode and detailed mode. Optional AI image generation toggle.
- **Queue:** Two sections — "In Progress" (pending/generating with live timers and step indicators) and "Sessions" (ready/playing/completed).
- **Controls:** Play, Stop, view horoscope text, remove sessions.
- **Live Progress:** Server-side playback clock shows real-time progress independent of browser tab state.

### Test (`/test`) — Diagnostics
Server-side Gemini diagnostics page for testing and comparing generations.

- Editable user details form
- Generate text multiple times — each result is preserved as a collapsible card for side-by-side comparison
- Play audio for any generated text
- Test image generation
- All calls go through the server's REST API (`/api/test/*`), testing the same code path as production

## AI Generation Pipeline

The server uses **Google Gemini 2.5 Flash** for all generation:

| Step | Model | Output |
|------|-------|--------|
| Text | `gemini-3-flash-preview` | Telugu horoscope (~300+ words) |
| Image | `gemini-2.5-flash-image` | Oil painting of devotee in temple |
| Audio | `gemini-2.5-flash-preview-tts` | Telugu narration (Charon voice) |

Text generates first (needed for TTS input), then image and audio generate **in parallel**.

### Prompt Engineering — Demographic Context Engine

The text generation uses a sophisticated prompt system:

1. **Demographic Engine** — 11 profession categories (farmer, student, driver, business, homemaker, teacher, IT employee, govt servant, laborer, tailor) + 7 age-bracket fallbacks, each with gender-aware life context.
2. **Example-Based Struggle Generation** — Curated topic pools (120+ hyperlocal struggles like "borewell motor burnout", "mandal office arguments", "loan shark pressure") are passed as *examples of specificity level*, not as directives. Gemini invents its own unique struggles at the same gut-level depth, ensuring every reading is different.
3. **Rudranna Persona** — Full system instruction defining the character (fierce rural Telangana Siddhanti at Maldakal Thimmappa Swamy Jathara), linguistic rules (Gadwal dialect vocab), dramatic pacing rules (ellipses, short sentences, double line breaks).
4. **Structured Output** — Invocation, emotional state reading, dual revelation (explicit question + 3 hidden struggles), profession analysis, remedy, and Kala Gnanam prophecy (warning + positive prediction).

### Ambient Audio

The `AudioPlayer` component adds a live **background drone** using Web Audio API oscillators during playback — independent of the Gemini TTS output. This creates the temple atmosphere.

## Setup

**Prerequisites:** Node.js 18+, a [Google Gemini API key](https://aistudio.google.com/apikey)

```bash
# Install
npm install

# Create .env.local in project root
echo "GEMINI_API_KEY=your_key_here" > .env.local

# Build frontend + start server
npm run build
npm run server
```

The server serves everything on **port 3000**:
- `http://localhost:3000/` — Display
- `http://localhost:3000/operator` — Operator
- `http://localhost:3000/test` — Diagnostics

### Raspberry Pi / Kiosk Deployment

For a real kiosk setup:

1. Run the server on the Pi: `npm run server`
2. Open Chromium in kiosk mode on the Pi pointing to `http://localhost:3000/`
3. Connect the Pi's audio output to speakers or headphones
4. On operator's phone (same network), open `http://<PI_IP>:3000/operator`

### Development

For frontend hot-reload during development:

```bash
# Terminal 1 — Vite dev server (port 5173)
npm run dev

# Terminal 2 — Backend server (port 3000)
npm run server
```

The frontend auto-detects which port it's running on and connects to the server on port 3000.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router
- **Backend:** Node.js, Express 5, Socket.io
- **AI:** Google Gemini 2.5 Flash (text, image, TTS)
- **Audio:** Web Audio API (playback, ambient drone synthesis)

## Session Persistence

Generated sessions are stored on disk at `public/sessions/<id>/`:
- `meta.json` — session metadata and status
- `horoscope.txt` — generated Telugu text
- `vision.png` — AI prophecy image (if enabled)
- `prophecy.wav` — TTS audio narration

Sessions survive server restarts and are restored into the queue on boot.

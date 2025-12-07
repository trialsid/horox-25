<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Divya Drishti: AI-Powered Horoscope Kiosk

This project implements a unique AI-powered horoscope kiosk experience, leveraging the Google Gemini API for generating personalized horoscopes (text, audio, and image). The system operates with a dual-view architecture: a public-facing display for seekers and a remote operator console for input and control.

## Kiosk Operating Model (UX)

The Divya Drishti Kiosk is designed for interactive public use, managed by an operator using a mobile device on the same network.

### 1. The Display View (Kiosk Screen - `http://<PI-IP>:5173/`)
This view is typically shown on a large screen (e.g., via HDMI on a Raspberry Pi) and is the main interface for the "Seeker" (customer).

*   **Awaiting Seeker:** Initially, the display shows a welcoming screen, "Awaiting Seeker," indicating it's ready for input.
*   **Consulting the Stars...:** Once the operator submits details, the display transitions to a dynamic loading screen, showing "Consulting the Stars..." and "Synthesizing Voice..." animations with a timer, as the Gemini AI processes the request.
*   **Playing Horoscope:** After generation, the display presents the prophecy image, horoscope text, and an interactive audio player. A prominent "glowing headphones" icon and animated audio bars signify active playback.
*   **Session Reset:** After the audio completes, the display automatically resets to the "Awaiting Seeker" state, ready for the next customer.

### 2. The Operator Console (Mobile Device - `http://<PI-IP>:5173/operator`)
This view is accessed by the kiosk operator via a mobile browser, acting as a remote control for the display.

*   **Form Submission:** The operator uses a detailed or quick form to enter seeker's details (name, age, profession, problem, etc.). Upon submission, the data is sent wirelessly to the Display View.
*   **Connection Status:** The console clearly indicates its connection status to the backend server.
*   **Real-time Playback Control:**
    *   **Play/Pause:** The operator can remotely play or pause the audio playing on the Display. The button dynamically switches between play and pause icons based on the Display's actual playback state.
    *   **Reset Session:** An explicit "Reset Session" button allows the operator to instantly return the Display View to the "Awaiting Seeker" state, even mid-playback or during generation errors.
*   **Last Submitted:** Displays the name of the last submitted seeker for quick reference.

## Technical Stack

*   **Frontend:** React, TypeScript, Vite
*   **Styling:** Tailwind CSS (implied by class names in components)
*   **State Management:** React Hooks (`useState`, `useRef`, `useEffect`)
*   **Routing:** React Router DOM
*   **AI Integration:** Google Gemini API (for text, audio, and image generation)
*   **Backend / Communication:** Node.js, Express, Socket.io (for real-time communication between Operator and Display)
*   **Audio Processing:** Web Audio API

## Run Locally

**Prerequisites:** Node.js (v18 or higher recommended), npm

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd HOROX-25
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Set your Gemini API Key:**
    Create a file named `.env.local` in the project root and add your Gemini API key:
    ```
    GEMINI_API_KEY=YOUR_GEMINI_API_KEY_HERE
    ```
    *(Ensure this file is in your .gitignore for security.)*

4.  **Start the Backend Server (Socket.io):**
    Open a **new terminal window** and run:
    ```bash
    npm run server
    ```
    This will start the communication server on `http://0.0.0.0:3000`.

5.  **Start the Frontend Application (Vite):**
    Open **another new terminal window** and run:
    ```bash
    npm run dev
    ```
    This will start the React application on `http://0.0.0.0:5173`.

## Usage

Once both the server and frontend are running:

1.  **On the Raspberry Pi (Display View):**
    *   Open a web browser (e.g., Chromium) and navigate to:
        `http://localhost:5173/` or `http://<RASPBERRY_PI_IP>:5173/`
    *   This will show the "Awaiting Seeker" screen.

2.  **On the Operator's Mobile Device (Operator Console):**
    *   Ensure your mobile device is connected to the same network as the Raspberry Pi (e.g., via hotspot).
    *   Open a web browser and navigate to:
        `http://<RASPBERRY_PI_IP>:5173/operator`
    *   You can now fill out the form, submit requests, and control audio playback on the Display View.
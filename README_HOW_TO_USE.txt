========================================================================
  TikTok Live Chat Overlay — Quick Start Guide (Any Windows PC)
========================================================================

BEFORE YOU START (Important!)
  If you downloaded this as a .zip file from GitHub:
  1. Right-click the .zip file -> click "Extract All..." -> Extract.
  2. Open the extracted folder (do NOT run files from inside the .zip).

------------------------------------------------------------------------
  STEP 1: First-Time Setup (Only needed once)
------------------------------------------------------------------------
  Double-click:  1_Start_Stream_Chat.bat   (or 0_Setup_First_Time.bat)

  This automatically:
    - Installs Python 3.12 if your PC doesn't have it
    - Installs all required libraries into a private local folder (.venv)
    - Downloads the Cloudflare Tunnel helper for Transparent Links
    - Creates a "TikTok Live Chat" shortcut with the app icon for your PC
    - Launches the app!

------------------------------------------------------------------------
  STEP 2: Using the App
------------------------------------------------------------------------
  - Left Panel (Preview & Live):
      * Test Messages: click Send / Start Preview to preview your chat
      * TikTok Live: enter your @username and click Connect
      * Transparent Link (Live Studio): click "Start Transparent Link",
        copy the https:// link, and paste it into:
        TikTok Live Studio -> Add Source -> Link (100% transparent!)
      * Desktop Overlay: floats over your game for you to read chat
        (Ctrl+Shift+L = Lock/Move | Ctrl+Shift+H = Show/Hide)

  - Right Panel (Design & Style):
      * Custom Art -> "Open Custom Art" to choose or import PNGs
      * Fonts, Size & Spacing, Colors, and Transitions & Animations
      * Click "Save & Run" to save your look permanently

------------------------------------------------------------------------
  STEP 3: Closing the App
------------------------------------------------------------------------
  - Closing the Settings window hides it to the system tray (bottom-right
    near the Windows clock) so your overlay keeps running.
  - To exit completely: right-click the tray icon -> "Exit",
    OR double-click "2_Stop_Stream_Chat.bat".
========================================================================

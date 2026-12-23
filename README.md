# FramePilot

[Website](https://f1nn2010.github.io/framepilot/) · [Windows x64 download](https://github.com/f1nn2010/framepilot/releases/latest) · [Report an issue](https://github.com/f1nn2010/framepilot/issues)

FramePilot is an open-source timeline editor for Windows. Ask a local CLI to propose an edit, review its shots, then apply it or branch into a separate version. Manual edits work without an AI account.

![Reviewing a proposed cut](docs/editor.png)

## Install

1. Install FFmpeg with ffprobe and drawtext support. Tested on FFmpeg 9. On Windows you can use `winget install Gyan.FFmpeg`. Install Node.js 24 for the optional local MCP server. Restart your terminal after installation.
2. Extract the entire unsigned release ZIP. Open FramePilot.exe. Keep the adjacent runtime files in place.
3. For agent edits install and sign in to [Codex](https://github.com/openai/codex), [Claude Code](https://claude.com/product/claude-code) or [Antigravity](https://antigravity.google/). The CLI executable must be on PATH or in a detected Windows install directory. Use `codex login`, `claude auth login` or run `agy`. Choose a provider and model in Agent. The CLI default uses your account default. Availability and usage limits depend on your account.
4. Import video, describe a change and review the send dialog. Compare the proposal with the original. Select a shot in the review list to jump to it. Try a follow-up or recover an earlier reply as its own cut.

Codex and Antigravity have been tested with live CLI edits. Claude Code support is experimental and has not been verified with a signed-in session. Recent CLI versions are required. The tested versions include Codex 0.166.0 and Claude Code 2.1.353 for sign-in detection.

## Editing

Drag shot edges to trim. Double-click to adjust framing, speed, volume, fade and title. Space toggles playback, S splits, Ctrl+Z undoes and Ctrl+E opens export. Render preview checks the actual filters at reduced resolution. Quick playback approximates effects. Export creates a new 30 fps H.264/AAC MP4. Up to 120 sequential video clips, one music bed and six hours per cut. No compositing.

Import SRT captions in source time. Optional English transcription uses faster-whisper 1.2.1 and NumPy installed in a Python virtual environment at `%LOCALAPPDATA%\FramePilotSpeech` and a locally cached Systran faster-whisper tiny.en or small.en model in the default Hugging Face cache.

## Privacy and storage

Projects, conversations and previews stay in the local Electron user data folder under AppData. Back up this folder and your original media together. Keep originals in place. Archived projects can be restored using the archive icon beside Projects.

Sending an edit shares the prompt, recent conversation, source names, edit settings, times, silence data and transcript excerpts with the selected CLI. Optional visual sheets include 12 samples per video for up to six videos. Antigravity reads a temporary brief and sheets in sandboxed plan mode. Provider policies and local CLI configuration apply. Never send sensitive content to a provider without appropriate permission.

MCP is enabled by default and can be disabled per provider. FramePilot starts a local stdio server on a temporary snapshot, calls inspect_timeline and checks proposed ranges using check_cut. find_dialogue searches transcript text. Codex and Claude also receive server configuration. Antigravity uses the application-side checks. The snapshot can include all project transcripts. The server exposes no file editing or shell tools.

## Development

Use Windows x64, Node 24, npm and the media prerequisites. Run `npm ci`, `npm test` and `npm start`. Tests exercise the local MCP client and server, including rejected ranges. Static site files are in docs. Original code is MIT licensed. Lucide icons have their own notice in lucide-LICENSE.txt. The portable distribution includes Electron and Chromium notices.

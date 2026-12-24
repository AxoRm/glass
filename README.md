<p align="center">
  <strong>English</strong> &nbsp;·&nbsp; <a href="README.ru.md">Русский</a>
</p>

<h1 align="center"><img src="docs/preview.svg" width="100%" alt="Glass"></h1>

<p align="center">
  <strong>Ask about your screen or get live answers during a call.</strong><br>Glass puts the answer in a small overlay above your work.
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-Windows-x64-Setup.exe"><img src="docs/readme/windows.svg" width="216" alt="Download Windows x64 · Setup.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-macOS-arm64.dmg"><img src="docs/readme/macos.svg" width="216" alt="Download macOS · Apple silicon · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-Linux-x64.AppImage"><img src="docs/readme/linux.svg" width="216" alt="Download Linux x64 · AppImage"></a>
  <br>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-Windows-x64-Portable.exe"><img src="docs/readme/portable.svg" width="216" alt="Download Windows x64 · Portable.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-macOS-x64.dmg"><img src="docs/readme/intel.svg" width="216" alt="Download macOS · Intel · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/Glass-0.4.4-Linux-x64.deb"><img src="docs/readme/deb.svg" width="216" alt="Download Linux x64 · DEB"></a>
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/tag/v0.4.4">Glass 0.4.4</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.4/SHA256SUMS.txt">SHA-256 checksums</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases">All releases</a>
</p>

<details>
<summary><strong>Which file should I download?</strong></summary>

- **Windows x64** — Use **Setup.exe** to install Glass or **Portable.exe** to run it without installing.
- **macOS** — Choose the DMG for your Mac. In **About This Mac**, an Apple M-series chip means **Apple silicon**. An Intel processor means **Intel**.
- **Linux x64** — Use **DEB** on Debian or Ubuntu. To run **AppImage**, allow the file to run as a program in its properties.

These builds are unsigned. Windows or macOS may show a warning. Download from this repository and compare the file’s SHA-256 hash with the checksums above.

</details>

## What you can do with Glass

- **Follow a task step by step.** Open **Listen → Live guide** and show the task. Glass can highlight a button or suggest a line of code over your editor.
- **Ask about your screen.** Open **Ask**, leave **Screen** checked and type or paste a question like “Which month had the most orders?”
- **Ask out loud.** In **Listen → Realtime**, choose **Microphone** to ask a question yourself or **System audio** to get answers to questions you hear on a call.
- **Read and reuse the answer.** Read it right above your work. Click **Copy answer** and paste it into a chat or document with **Ctrl + V** or **⌘ + V**. **Ask** copies the question and answer together. **Realtime** copies the latest answer.

## Screen capture and privacy

Live guide highlights may appear in screenshots or recordings. With protection on, the main Glass windows stay out of screenshots, screen and window captures, and screen recordings in [supported apps](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable-macos-windows). Turn protection on or off in **Settings → Controls → Hide Glass from supported screen captures**.

**If someone can see your monitor**, click **Hide** to take the overlay off your screen. Press **Ctrl + Alt + H** on Windows or Linux, or **⌘ + ⌥ + H** on Mac, to bring it back. In the tray menu, choose **Show** followed by the app name. The default is **Show Glass**.

**Hide** ends Live guide, including audio. Realtime and Transcript keep listening when hidden. Use **Stop** to end it. To launch straight into the tray, see [Start in the tray](docs/HIDDEN-LAUNCH.md).

## First launch

Select **Skip for now** to explore Glass without a key. You can set shortcuts, choose a tray icon and edit instructions. Glass remembers your choice.

On first launch, **On device** opens local setup. **Connect a model** lets you add an API key. Both options are available later in Settings.

### Work offline

1. Start [LM Studio](https://lmstudio.ai/download) or [Ollama](https://ollama.com/download) with a downloaded model. Open **Settings → Local**, enable **Local only** and click **Scan for models**. Choose a **Vision** model for screenshots.
2. For voice questions, select **Whisper Tiny** (78 MB) and click **Download**. On Windows x64, Glass also installs the speech engine. On Mac, run [`brew install whisper.cpp`](https://formulae.brew.sh/formula/whisper.cpp) first. On Linux, add [whisper-cli](https://github.com/ggml-org/whisper.cpp#quick-start) to your PATH.
3. In **Listen → Realtime**, pick a model for spoken questions. It can be different from the one you use for **Ask** and summaries. After a pause, Whisper transcribes the speech and the local model writes a reply.

Starting from scratch? Run Ollama and open **Starter models** under **Local**. Click **Download both models** for Gemma 3 4B and Whisper Tiny (about 3.5 GB). After setup, keep the selected app running. With **Local only** on, Glass processes requests on your computer. If the local server is unavailable, Glass shows an error.

### Use an API

Turn off **Local only**, add a key under **Settings → Providers** and choose your answer and speech recognition models under **Settings → Models**. [OpenAI bills API usage separately from a ChatGPT subscription](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform).

## Get step-by-step help on screen

1. Open **Listen → Live guide**. Choose a vision model and the display you want to share. Close private windows on that display.
2. Keep **Screen only**, or add the microphone, system audio or both with everyone's permission. Enter a goal or say what you need. Click **Start Live guide**.
3. Show the task, then switch to your editor. Glass remembers the task and suggests one step at a time. A frame points to a control or line of code. You can click through it, type the suggested line yourself or use **Copy text**. Check each suggestion before using it.

<p align="center">
  <img src="docs/readme/guide-setup.png" width="43%" alt="Live guide with a local vision model, one display and a goal">
  <img src="docs/readme/guide-step.png" width="43%" alt="A step suggesting return sum(prices), with controls to copy the text and pause the screen">
</p>

<p align="center"><img src="docs/readme/guide-hint.png" width="345" alt="The suggested line as it appears over the editor"></p>

Glass checks for changes locally. It sends a snapshot on start, on resume and when you click **Check now**. Screen changes and speech trigger automatic snapshots at most once every five seconds. **Pause screen** pauses snapshots while audio continues. **Stop** or **Hide** ends the guide.

With GPT Realtime, OpenAI receives snapshots and the audio you select. API charges apply. For offline use, choose a local vision model in LM Studio or Ollama. Add Whisper for audio. **Screen only** works without Whisper.

## Live answers during a call

<img src="docs/readme/realtime.svg" width="100%" alt="Realtime example. Muting the microphone stops its waveform. System audio stays on and Glass finishes the answer about caching.">

1. Open **Listen → Realtime** and pick a local model or GPT Realtime.
2. Choose **System audio** for the other side of a call or **Microphone + system audio** for both sides.
3. Pick **Live answers** under **Instruction**, then click **Start Realtime**. Glass starts writing after a pause and finishes the answer even if you start speaking.

**Mute mic** stops your microphone input to Glass. **Mute system audio** stops all computer audio going to Glass, including the other person’s voice. Neither button changes the call app.

> Get everyone’s permission before starting. GPT Realtime sends your selected audio and confirmed screenshots to OpenAI. Your key needs Realtime API access.

<details>
<summary><strong>Noise filtering, reasoning and audio setup</strong></summary>

- **Noise filter** — Choose **Headset or close mic** or **Laptop or room mic**. OpenAI applies the filter to the combined audio stream. You can change it during a session or select **Off**.
- **Reasoning effort** — For GPT Realtime 2 and 2.1, start with **Low**. Higher levels may take longer. The setting for **Ask** and summaries is separate under **Settings → Models** and depends on the selected model.
- **macOS** — Allow microphone and screen recording access with system audio.
- **Linux** — System audio needs `parec` from `pulseaudio-utils` and an output monitor in PulseAudio or a PulseAudio-compatible PipeWire setup.

If you hear an echo, try headphones to keep speaker audio out of the microphone.

</details>

For a record of the call, open **Listen → Transcript** and choose a language and audio source. Glass saves the transcript and sends the text to your selected model for a summary.

### Attach a screenshot to a spoken question

While someone is speaking or after the answer appears, click **Attach screen** or press **Ctrl + Alt + X** (**⌘ + ⌥ + X** on Mac). If you have multiple monitors, pick one under **Screenshot** before starting.

<p align="center">
  <img src="docs/readme/attach.png" width="43%" alt="Preview of an order table before sending a screenshot">
  <img src="docs/readme/local-answer.png" width="43%" alt="Local answer with the order counts 142 and 179 and the subject of the recording">
</p>

In this example, Whisper transcribed a recording and Gemma 4 read the table. The instruction asked for the two order counts and the topic of the recording.

Check the image and the question time. If someone asks another question, **Use newer question** moves the screenshot to it. Confirm with **Use screenshot** for a local model or **Send to OpenAI** for GPT Realtime. Press **Esc** in the preview to cancel. Hiding Glass also clears the draft.

This button is available on models that accept images. An update stays in the same answer card and may incur an additional API charge.

## Ask about your screen

<img src="docs/readme/ask.svg" width="100%" alt="Ask example. With Screen checked, Glass compares 80 orders in March with 100 in April and calculates a 25% increase.">

Open **Ask** and type a question. Leave **Screen** checked to send a screenshot to a model that supports images. Clear **Screen** to send just the text. Check what’s visible before you submit.

## Write your own instructions

Open **Edit instructions** in **Listen** or **Settings → Models**. The library opens in your browser. Keep Glass running while you edit.

![An editable copy of the Live answers template named Short answers in the Glass instruction library.](docs/readme/instructions-en.png)

Search by name or by a phrase in the prompt. Select **Use a copy** to change a template or **New instruction** to start from scratch. Save it, then choose it in **Settings → Models → Instruction for Ask** or in **Listen** before the next session.

## Providers and app icons

<p align="center">
  <img src="docs/readme/providers.png" width="43%" alt="Providers with the local Ollama model field open">
  <img src="docs/readme/tray.png" width="43%" alt="Windows icons with the generic Application icon selected">
</p>

In **Settings → Controls → Icon**, enter an app name and click **Save name**. The name and selected icon update the tray and windows. On Windows, choose **Windows icons → Application** for the standard window icon. Click **Apply in Windows and restart** to use the name and icon in Task Manager too. Your profile and settings are kept. Stop Listen and wait for any answer to finish before restarting.

You can also choose a PNG or JPG up to 5 MB, or an ICO on Windows. Glass saves a copy, so you can move the original. **Reset** restores the Glass name and icon; apply and restart to restore them in Task Manager. Windows process appearance requires a packaged build. Glass stores a separate runtime copy in your profile for this appearance.

## Manage memory use

<p align="center">
  <img src="docs/readme/performance.png" width="43%" alt="Performance settings with Balanced selected and five processes running">
</p>

Open **Settings → Controls → Performance** to see how many processes Glass is running. The count varies with your operating system, open panels and audio sessions.

| Mode | How it works |
| --- | --- |
| **Balanced** | Glass loads each panel the first time you open it and keeps it ready. This is the default. |
| **Save memory** | Glass frees memory three seconds after you close an empty panel. Reopening it may take a little longer. |
| **Fast switching** | Glass loads every panel in advance. Panels open faster and use more memory. |

You can switch modes during a call. Glass keeps your audio session running and retains your drafts and answers. It remembers your choice the next time you start the app.

## Keyboard shortcuts

Hold **Ctrl + Alt** on Windows and Linux or **⌘ + ⌥** on Mac, then press a key below.

| Key | Action |
| --- | --- |
| <kbd>H</kbd> | Hide or restore Glass |
| <kbd>V</kbd> | Mute or unmute your microphone in Glass |
| <kbd>N</kbd> | Mute or unmute computer audio in Glass |
| <kbd>X</kbd> | Attach a screenshot in Realtime or check the screen now in Live guide |
| <kbd>L</kbd> | Open Listen or stop the session |
| <kbd>A</kbd> | Ask with a screenshot |
| <kbd>S</kbd> | Open settings |

Change a shortcut in **Settings → Controls → Edit shortcuts**. Click **Edit**, press the new combination and save. During a session the mute shortcuts for active sources also work with Glass hidden.

## Configuration and development

<details>
<summary><strong>Refresh model lists and add model IDs</strong></summary>

Glass fetches model lists from OpenAI, Gemini, Anthropic and Deepgram when you connect. It refreshes them every 24 hours by default. Choose **Settings → Models → Refresh models** to check sooner. If a provider is offline, Glass uses the last saved list or built-in options. Model access depends on your account.

Copy [config.example.json](config.example.json) to `~/.pickleglass/config.json` or `%USERPROFILE%\.pickleglass\config.json` on Windows. Use exact model IDs and restart Glass. This example checks every six hours.

```json
{
  "modelCatalog": {
    "refreshHours": 6,
    "providers": {
      "openai": { "realtimeModels": ["gpt-realtime-mini"] }
    }
  }
}
```

Enter keys in Glass and keep them out of the config file. Key storage requires the operating system’s credential store, such as Secret Service or KWallet on Linux. Keep your profile, database and logs private. You can set an HTTP or HTTPS proxy for OpenAI in **Settings → Controls**.

</details>

<details>
<summary><strong>Build from source</strong></summary>

Use Node.js 20, npm, Git and Python 3.11. Native modules may require Visual Studio Build Tools with C++ on Windows, Xcode Command Line Tools on macOS, or `build-essential` and `libsecret-1-dev` on Linux.

```sh
git clone https://github.com/AxoRm/glass.git
cd glass
npm ci
npm --prefix pickleglass_web ci
npm run build:web
npm start
```

Run `npm test` and `npm run lint`. Build on the target OS with `npm run build:win`, `npm run build:mac` or `npm run build:linux`. Packages appear in `dist`. Run `node scripts/check-package.js` to test the packaged app in a temporary profile.

[GitHub Actions](.github/workflows/build.yml) builds for all three platforms and generates `SHA256SUMS.txt`.

</details>

Glass is based on [pickle-com/glass](https://github.com/pickle-com/glass). [GPL-3.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/AxoRm/glass/issues)

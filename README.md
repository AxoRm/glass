<p align="center">
  <strong>English</strong> &nbsp;·&nbsp; <a href="README.ru.md">Русский</a>
</p>

<h1 align="center"><a href="#keyboard-shortcuts" title="Keyboard shortcuts"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-preview.png"><img src="docs/preview.svg" width="100%" alt="Glass · Keyboard shortcuts"></picture></a></h1>

<p align="center">
  <strong>Ask out loud. See the next line of code right in your editor.</strong><br>
  With <a href="#screen-capture-and-privacy">capture protection</a> on, supported screen shares and recordings show your work without Glass.
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Windows-x64-Setup.exe"><img src="docs/readme/windows.svg" width="216" alt="Download Windows x64 · Setup.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-macOS-arm64.dmg"><img src="docs/readme/macos.svg" width="216" alt="Download macOS · Apple silicon · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Linux-x64.AppImage"><img src="docs/readme/linux.svg" width="216" alt="Download Linux x64 · AppImage"></a>
  <br>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Windows-x64-Portable.exe"><img src="docs/readme/portable.svg" width="216" alt="Download Windows x64 · Portable.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-macOS-x64.dmg"><img src="docs/readme/intel.svg" width="216" alt="Download macOS · Intel · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Linux-x64.deb"><img src="docs/readme/deb.svg" width="216" alt="Download Linux x64 · DEB"></a>
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/tag/v0.6.3">Glass 0.6.3</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/SHA256SUMS.txt">SHA-256 checksums</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases">All releases</a>
</p>

<details>
<summary><strong>Which file should I download?</strong></summary>

- **Windows x64** — Use **Setup.exe** to install Glass or **Portable.exe** to run it without installing.
- **macOS** — Choose the DMG for your Mac. In **About This Mac**, an Apple M-series chip means **Apple silicon**. An Intel processor means **Intel**.
- **Linux x64** — Use **DEB** on Debian or Ubuntu. To run **AppImage**, allow the file to run as a program in its properties.

These builds are unsigned. Windows or macOS may show a warning. Download from this repository and compare the file’s SHA-256 hash with the checksums above.

</details>

## Glass in action

<p align="center">
  <a href="#live-guide"><img src="docs/readme/go-guide.svg" width="140" alt="Live guide · Follow a step on screen"></a>
  <a href="#live-answers-during-a-call"><img src="docs/readme/go-realtime.svg" width="140" alt="Realtime · Ask out loud"></a>
  <a href="#ask-about-your-screen"><img src="docs/readme/go-ask.svg" width="140" alt="Ask · Ask about a screenshot"></a>
  <a href="#control-the-overlay"><img src="docs/readme/go-controls.svg" width="140" alt="Controls · Adjust theme and transparency"></a>
</p>

<p align="center">
  <a href="#first-launch">First launch</a> &nbsp;·&nbsp;
  <a href="#work-offline">Work offline</a> &nbsp;·&nbsp;
  <a href="#search-the-web">Web search</a> &nbsp;·&nbsp;
  <a href="#keyboard-shortcuts">Keyboard shortcuts</a>
</p>

Click any of the four demos below to see its settings and examples.

## Live guide

Show Glass a task, then switch to your editor on the same display. Glass remembers the task and suggests one step at a time. In this example, it suggests `return sum(prices)` and then highlights **Run**. You decide what to paste and when to run it.

<details>
<summary><strong>See the Live guide setup and first step</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-live-guide.png"><img src="docs/readme/live-guide.svg" width="100%" alt="Paste the suggested line, hide the panels with Ctrl + Alt + H and toggle the outline with Ctrl + Alt + G. Click Run to see 42."></picture></summary>

<p align="center">
  <img src="docs/readme/guide-setup.png" width="350" alt="Live guide with a local vision model, one display and a goal">
  <img src="docs/readme/guide-step.png" width="350" alt="A step suggesting return sum(prices), with controls to copy the text and pause the screen">
</p>

<p align="center"><img src="docs/readme/guide-hint.png" width="345" alt="The suggested line as it appears over the editor"></p>

</details>

1. Open **Listen → Live guide**. Choose a [local vision model](#work-offline) or [GPT Realtime](#use-an-api). Under **Screen**, pick a display and close any private windows on it.
2. For silent help, keep **Screen only**. To ask out loud, choose **Microphone** under **Audio source**. To include a call, choose **System audio** or **Microphone + system audio** with everyone’s permission.
3. Show the task. You can add a **Goal** such as “Help me finish the total function.” Click **Start Live guide**, then ask your question if you’re using the microphone. Wait for **Screen read** before switching to your editor.
4. Glass shows suggested text directly on the line. Review it, then type it yourself or click **Copy text** and paste it. Buttons still get a frame you can click through. **Hide highlight** hides the frame or inline text until you choose **Show highlight**. The guide keeps running.

### When does Glass send a screenshot?

Glass sends a snapshot of the selected display on start and on **Resume screen**. It checks for changes locally. A screen change or a spoken request can trigger another snapshot, at most once every two seconds. Frequent screen changes may increase API costs.

- **Check now** sends a snapshot immediately, without a preview. Press **Ctrl + Alt + X** on Windows or Linux, or **⌘ + ⌥ + X** on Mac.
- **Pause screen** pauses snapshots. Your selected audio stays on.
- **Hide** hides the panels. The highlight stays visible and Live guide keeps checking the selected display. Press **Ctrl + Alt + G** (**⌘ + ⌥ + G** on Mac) to hide or restore just the highlight, even with the panels hidden. Press **Stop** to end the session.

With **GPT Realtime**, OpenAI receives the snapshots and selected audio. API charges apply. To work offline, run a vision model in LM Studio or Ollama. You only need Whisper if you enable audio.

On a new screen, Glass clears the old step and discards late replies. When you recheck the same screen, **Last step** lets you read the previous suggestion. **Text only** means the model gave advice without locating a target. Try a more specific goal or press **Check now**.

[↑ Back to demos](#glass-in-action)

## Which mode should I use?

| Open | When to use it |
| --- | --- |
| **Listen → [Live guide](#live-guide)** | Get step-by-step help as Glass takes new snapshots of one display. |
| **[Ask](#ask-about-your-screen)** | Type a question. Check **Screen** to include one screenshot. |
| **Listen → [Realtime](#live-answers-during-a-call)** | Ask out loud or listen to a call. You preview and confirm each screenshot. |
| **Listen → [Transcript](#transcript)** | Save a transcript and summary without sharing your screen. |

## Screen capture and privacy

Under **Settings → Controls**, **Hide Glass from supported screen captures** applies to Glass windows, including Live guide text and highlights. You can change it during a session. In [supported apps](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable-macos-windows), protection excludes Glass from screenshots and screen recordings. Support varies by system and capture method. Check a short recording before you share your screen.

Glass excludes its own windows from snapshots for Ask, Realtime and Live guide on supported Windows systems, even with capture protection off. Where Glass cannot see behind a panel, it masks that part of the image. Move the panel away from the task if necessary.

**Ctrl + Alt + H** (**⌘ + ⌥ + H** on Mac) hides and restores the panels. In Live guide, **Ctrl + Alt + G** (**⌘ + ⌥ + G** on Mac) controls the highlight separately. You can also use **Show Glass** in the tray to restore the panels.

**Live guide keeps taking snapshots while the panels are hidden.** Choose **Pause screen** before hiding the panels if you want to pause snapshots. Audio stays on in Live guide, Realtime and Transcript. Click **Stop** to end the session. To launch straight into the tray, see [Start in the tray](docs/HIDDEN-LAUNCH.md).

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

## Live answers during a call

<details>
<summary><strong>Find the microphone and reasoning settings</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-realtime.png"><img src="docs/readme/realtime.svg" width="100%" alt="Mute mic silences the microphone. Glass keeps receiving system audio and finishes the answer about caching."></picture></summary>

In **Listen → Realtime**, select **gpt-realtime-2.1** to see **Reasoning effort**. The default is **Low**. For **Live guide**, set the level here, switch tabs in the same window and select the same model. You can skip **Start Realtime**.

<p align="center">
  <img src="docs/readme/reasoning.png" width="420" alt="Reasoning effort for GPT Realtime 2.1, from Minimal to Extra high">
</p>

</details>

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

### Attach a screenshot to a spoken question

While someone is speaking or after the answer appears, click **Attach screen** or press **Ctrl + Alt + X** (**⌘ + ⌥ + X** on Mac). If you have multiple monitors, pick one under **Screenshot** before starting.

<p align="center">
  <img src="docs/readme/attach.png" width="350" alt="Preview of an order table before sending a screenshot">
  <img src="docs/readme/local-answer.png" width="350" alt="Local answer with the order counts 142 and 179 and the subject of the recording">
</p>

In this example, Whisper transcribed a recording and Gemma 4 read the table. The instruction asked for the two order counts and the topic of the recording.

Check the image and the question time. If someone asks another question, **Use newer question** moves the screenshot to it. Confirm with **Use screenshot** for a local model or **Send to OpenAI** for GPT Realtime. Press **Esc** in the preview to cancel. Hiding Glass also clears the draft.

This button is available on models that accept images. An update stays in the same answer card and may incur an additional API charge.

### Transcript

For a record of the call, open **Listen → Transcript** and choose a language and audio source. Glass saves the transcript and sends the text to your selected model for a summary.

[↑ Back to demos](#glass-in-action)

## Ask about your screen

<details>
<summary><strong>Compare Screen and Search</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-ask.png"><img src="docs/readme/ask.svg" width="100%" alt="With Screen on, Ask reads the chart. The user clicks Submit, then copies the 25% increase calculated from 80 and 100 orders."></picture></summary>

For this example, **Screen** is off and **Search** is on. The sample reply shows where to find **Sources**. [Check which models support search](#search-the-web).

<p align="center">
  <img src="docs/readme/search.png" width="690" alt="Sample Ask panel with Search checked and a link under Sources">
</p>

</details>

Open **Ask** and type or paste a question. Leave **Screen** checked to send a screenshot to a model that supports images. Clear **Screen** to send just the text. Check what’s visible before you submit.

Read the answer above your work. **Copy answer** copies the question and reply together in Ask or just the latest reply in Realtime. Paste into another app with **Ctrl + V** or **⌘ + V**.

While Glass is hidden, **Ctrl + Alt + A** (**⌘ + ⌥ + A** on Mac) sends a screenshot to your selected Ask model. Show Glass with **Ctrl + Alt + H** (**⌘ + ⌥ + H** on Mac) to read the reply.

### Search the web

- **Ask** · Check **Search** next to **Screen**. The two options work independently. For a text question with sources, leave only **Search** checked. Open a link under **Sources** to check the answer. Search requires a compatible OpenAI or Anthropic model.
- **Realtime** · Turn on **Search** before starting or next to **Attach screen** during a call. A compatible OpenAI Realtime model can send a short text question to GPT-5.4 mini for web search. This extra request can incur charges.

Search starts off. It’s unavailable in Local only, Live guide and Transcript. Avoid including private details in search questions.

[↑ Back to demos](#glass-in-action)

## Control the overlay

Open **Settings → Controls** and choose **Dark** or **Light**.

<details>
<summary><strong>Open the color picker and transparency settings</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-controls.png"><img src="docs/readme/controls.svg" width="100%" alt="Switch to Light, then drag Background to 40%. The hills show through the answer while its text stays solid."></picture></summary>

<p align="center">
  <img src="docs/readme/palette.png" width="310" alt="Light theme with the Accent color picker open">
  <img src="docs/readme/transparency.png" width="310" alt="Four transparency sliders in the dark theme">
</p>

</details>

- **Colors** · Select **Accent** for primary actions or **Buttons & fields** for secondary controls. Drag in the square, move the **Hue** slider or enter a six-digit hex color. Each theme saves its own colors. **Reset** restores this theme’s colors.
- **Transparency** · Set the background, text, controls and icons independently from 0% to 100%. At 100% a layer becomes invisible. If you lose sight of the controls, right-click the Glass tray icon and choose **Reset transparency**. This keeps your theme and colors.
- **Show tray icon** · Turn this off to remove the icon from the system tray or Mac menu bar. Glass remembers the setting. Use the **Show or hide Glass** shortcut to bring back the panel. If the icon is off, opening Glass again while it’s running brings up **Controls**, where you can reset transparency or turn the icon back on.

| What you want to do | How to do it |
| --- | --- |
| Select text in Glass while keeping the editor cursor | On Windows, turn on **Match cursor** on the toolbar and leave **Pass clicks** off. You can still scroll, copy an answer and click Glass buttons. |
| Click or scroll in the app under an answer | Press **Ctrl + Alt + C** (**⌘ + ⌥ + C** on Mac) or turn on **Settings → Controls → Pass clicks through Ask and Listen**. A yellow dot by Settings shows when it’s on. Press the shortcut again to interact with the answer. |
| Move the toolbar or Settings | Drag the dots on the toolbar or the Settings title. Both windows stay interactive with **Pass clicks** on. |

**Match cursor** uses the control underneath to choose a pointer, such as a text cursor over code or a resize cursor over a divider. Custom controls can look different. Glass shows an arrow when it can’t identify a control.

### CSS cursors in Edge and Chrome

If you see an arrow over a draggable chart or a zoom control, try the optional **Glass Cursor** extension for Windows.

1. [Download Glass Cursor](https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Browser.zip) and unzip it into a folder you can keep.
2. Open `edge://extensions` or `chrome://extensions`. Turn on **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`.
3. Turn on **Match cursor** in Glass. On the page you want to use, click **Glass Cursor** in the browser’s Extensions menu. Its badge reads **ON**. Click again or reload the page to turn it off.

The extension adds temporary classes to visible elements on that page so Windows can report their CSS cursor to Glass. It makes no network requests. Some sites may react to class changes. If a layout changes, turn the extension off and reload the page.

The extension works in the main document. Embedded frames, hover-only styles and elements missing from the accessibility tree can differ. Glass keeps the pointer visible when a site hides it and skips custom cursor images. **Match cursor** leaves clicks in Glass. Use **Pass clicks** to interact with the page underneath.

[↑ Back to demos](#glass-in-action)

## Write your own instructions

Open **Edit instructions** in **Settings → Models** or in **Listen** with Realtime or Transcript selected. Keep Glass running while you edit in your browser. In Live guide, describe your task in **Goal** instead.

![An editable copy of the Live answers template named Short answers in the Glass instruction library.](docs/readme/instructions-en.png)

Search by name or by a phrase in the prompt. Select **Use a copy** to change a template or **New instruction** to start from scratch. Save it, then choose it in **Settings → Models → Instruction for Ask** or in **Listen** before the next session.

## Providers and app icons

<p align="center">
  <img src="docs/readme/providers.png" width="350" alt="Providers with the local Ollama model field open">
  <img src="docs/readme/tray.png" width="350" alt="Windows icons with the generic Application icon selected">
</p>

In **Settings → Controls → Icon**, enter an app name and click **Save name**. The name and selected icon update the tray and windows. On Windows, choose **Windows icons → Application** for the standard window icon. Click **Apply in Windows and restart** to use the name and icon in Task Manager too. Your profile and settings are kept. Stop Listen and wait for any answer to finish before restarting.

You can also choose a PNG or JPG up to 5 MB, or an ICO on Windows. Glass saves a copy, so you can move the original. **Reset** restores the Glass name and icon; apply and restart to restore them in Task Manager. Windows process appearance requires a packaged build. Glass stores a separate runtime copy in your profile for this appearance.

## Manage memory use

<p align="center">
  <img src="docs/readme/performance.png" width="350" alt="Performance settings with Balanced selected and five processes running">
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
| <kbd>H</kbd> | Hide or restore Glass panels |
| <kbd>G</kbd> | Hide or restore the Live guide highlight or inline text |
| <kbd>C</kbd> | Switch click-through on or off for Ask and Listen |
| <kbd>J</kbd> / <kbd>K</kbd> | Scroll the Ask answer down or up |
| <kbd>V</kbd> | Mute or unmute your microphone in Glass |
| <kbd>N</kbd> | Mute or unmute computer audio in Glass |
| <kbd>X</kbd> | Preview a screenshot in Realtime or send one immediately in Live guide |
| <kbd>L</kbd> | Open Listen or stop the session |
| <kbd>A</kbd> | Ask with a screenshot |
| <kbd>S</kbd> | Open settings |

Change a shortcut in **Settings → Controls → Edit shortcuts**. Click **Edit**, press the new combination and save. In Realtime and Transcript, the mute shortcuts for active sources also work with Glass hidden.

[↑ Back to demos](#glass-in-action)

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

Run `npm test` and `npm run lint`. Build on the target OS with `npm run build:win`, `npm run build:mac` or `npm run build:linux`. Packages appear in `dist`. Run `node scripts/check-package.js` to test the packaged app in a temporary profile. On a Windows desktop, `node scripts/check-pointer.js` checks cursor matching over a separate test editor.

[GitHub Actions](.github/workflows/build.yml) builds for all three platforms and generates `SHA256SUMS.txt`.

</details>

Glass is based on [pickle-com/glass](https://github.com/pickle-com/glass). [GPL-3.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/AxoRm/glass/issues)

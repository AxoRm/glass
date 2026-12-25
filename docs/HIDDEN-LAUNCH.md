# Start Glass in the background

Open Glass once and either connect a model or select **Skip for now**. After that, the `--background` option starts Glass with its windows hidden, even without an API key.

- **Windows** — Add a space and `--background` after the closing quote in the shortcut’s **Target** field. From the repository, you can also double-click [Start-Glass-Hidden.vbs](../Start-Glass-Hidden.vbs). It checks `dist/win-unpacked` first, then looks for a portable build in `dist`.
- **macOS** — Run `open -a Glass --args --background`.
- **Linux** — Launch the AppImage with `--background`. Tray and global shortcut support depend on your desktop environment.

Press **Ctrl + Alt + H** on Windows or Linux, **⌘ + ⌥ + H** on Mac, or choose **Show Glass** in the tray. If Live guide is running, screenshots and selected audio continue with the panels hidden. Press **Ctrl + Alt + G** (**⌘ + ⌥ + G** on Mac) to toggle the frame or inline text. Choose **Pause screen** to pause screenshots or **Stop** to end the session. Use the tray menu to reset transparency, mute either source, stop the session or quit.

With Glass hidden, **Ctrl + Alt + A** (**⌘ + ⌥ + A** on Mac) sends a screenshot to the selected Ask model. Show Glass to read the reply. Check what’s on the screen before pressing the shortcut.

The icon is on by default. Turn off **Settings → Controls → Show tray icon** to remove it. To open **Controls** without the icon or a shortcut, launch the running app again without `--background`. You can restore the icon, reset transparency or quit Glass there.

Choose the app name and icon in **Settings → Controls → Icon**. On Windows, **Windows icons → Application** uses the generic window icon. **Apply in Windows and restart** also updates the name and icon in Task Manager while keeping your profile. **Reset** restores the original name and icon; apply and restart to restore them in Task Manager too. The app remains visible in the system’s process monitor.

[Back to Glass](../README.md)

# Start Glass in the tray

Open Glass once and either connect a model or select **Skip for now**. After that, the `--background` option starts Glass in the tray even without an API key.

- **Windows** — Add a space and `--background` after the closing quote in the shortcut’s **Target** field. From the repository, you can also double-click [Start-Glass-Hidden.vbs](../Start-Glass-Hidden.vbs). It checks `dist/win-unpacked` first, then looks for a portable build in `dist`.
- **macOS** — Run `open -a Glass --args --background`.
- **Linux** — Launch the AppImage with `--background`. Tray and global shortcut support depend on your desktop environment.

Press **Ctrl + Alt + H** on Windows or Linux, **⌘ + ⌥ + H** on Mac, or choose **Show** followed by the app name in the tray menu. Hiding Glass keeps an active audio session running. Use the tray menu to mute either source, stop the session or quit.

In **Settings → Controls → Icon**, enter a name and click **Save name**. The tray menu, tooltip and window titles update immediately. Your icon appears in the tray and, on Windows and Linux, on app windows too. For the standard Windows icon, choose **Windows icons → Application**. **Reset** restores the original name and icon. Glass stays visible in the system process monitor.

[Back to Glass](../README.md)

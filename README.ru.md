<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>Русский</strong>
</p>

<h1 align="center"><img src="docs/preview.svg" width="100%" alt="Glass"></h1>

<p align="center">
  <strong>Задайте вопрос по экрану или получите подсказку во время разговора.</strong><br>Glass показывает ответ поверх рабочего окна.
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-Windows-x64-Setup.exe"><img src="docs/readme/windows.svg" width="216" alt="Скачать Windows x64 · Setup.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-macOS-arm64.dmg"><img src="docs/readme/macos.svg" width="216" alt="Скачать macOS · Apple silicon · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-Linux-x64.AppImage"><img src="docs/readme/linux.svg" width="216" alt="Скачать Linux x64 · AppImage"></a>
  <br>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-Windows-x64-Portable.exe"><img src="docs/readme/portable.svg" width="216" alt="Скачать Windows x64 · Portable.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-macOS-x64.dmg"><img src="docs/readme/intel.svg" width="216" alt="Скачать macOS · Intel · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/Glass-0.3.4-Linux-x64.deb"><img src="docs/readme/deb.svg" width="216" alt="Скачать Linux x64 · DEB"></a>
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/tag/v0.3.4">Glass 0.3.4</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases/download/v0.3.4/SHA256SUMS.txt">Контрольные суммы</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases">Все версии</a>
</p>

<details>
<summary><strong>Какой файл скачать?</strong></summary>

- **Windows x64** — Запустите **Setup.exe** для установки или **Portable.exe** для работы без установки.
- **macOS** — В меню Apple откройте «Об этом Mac». Для чипов Apple серии M выберите DMG **Apple silicon**, для процессора Intel — **Intel**.
- **Linux x64** — В Debian и Ubuntu можно установить **DEB**. Для запуска **AppImage** разрешите выполнение файла в его свойствах.

Сборки без издательской подписи. Windows и macOS могут показать предупреждение. Скачивайте файлы из этого репозитория и сверяйте их контрольные суммы SHA-256 по ссылке выше.

</details>

## Что можно делать в Glass

- **Задавать вопросы по экрану.** Откройте **Ask**, оставьте флажок **Screen** и введите или вставьте вопрос. Например, «В каком месяце было больше всего заказов?»
- **Спрашивать голосом.** В **Listen → Realtime** выберите **Microphone**, чтобы задать вопрос вслух, или **System audio**, чтобы получить ответ на вопрос собеседника.
- **Читать и копировать ответы.** Ответ появляется поверх рабочего окна. Нажмите **Copy answer** и вставьте текст в чат или документ через **Ctrl + V** или **⌘ + V**. В **Ask** копируется вопрос вместе с ответом, в **Realtime** — последний ответ.

## Запись экрана и приватность

При включённой защите окна Glass не видны на скриншотах, при захвате экрана или отдельного окна и на видеозаписи экрана в [поддерживаемых приложениях](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable-macos-windows). Включить или выключить защиту можно в **Settings → Controls → Hide Glass from supported screen captures**.

**Если кто-то смотрит на ваш монитор**, нажмите **Hide**, чтобы убрать панель с экрана. Вернуть её можно через **Ctrl + Alt + H** в Windows и Linux или **⌘ + ⌥ + H** на Mac. В меню трея для этого есть команда **Show Glass**.

**Если скрыть панель во время разговора, аудиосессия продолжится.** Чтобы завершить её, нажмите **Stop**. Можно настроить [запуск сразу в трее](docs/HIDDEN-LAUNCH-RU.md).

## Первый запуск

Нажмите **Skip for now**, чтобы открыть Glass без ключа. Можно настроить горячие клавиши, выбрать значок трея и отредактировать инструкции. Glass запомнит ваш выбор.

Когда понадобятся ответы, нажмите **Connect a model** или откройте меню **⋮** и перейдите в **Settings → Providers**.

- **Локальная модель** — Запустите Ollama, выберите **Ollama**, введите название модели и нажмите **Load**. Если модели нет на компьютере, Glass начнёт её загрузку.
- **Облачная модель** — Добавьте ключ API провайдера. В **Settings → Models** выберите отдельные модели для ответов и распознавания речи. Модель OpenAI Realtime выбирается в **Listen**.

## Подсказки во время разговора

<img src="docs/readme/realtime.svg" width="100%" alt="Пример Realtime. После отключения микрофона Glass продолжает слушать звук компьютера и дописывает ответ на вопрос о кэше.">

1. Добавьте ключ API OpenAI в **Settings → Providers**. Откройте **Listen → Realtime** и выберите модель.
2. Выберите **System audio**, чтобы Glass слышал собеседника, или **Microphone + system audio**, чтобы слышал обе стороны.
3. В поле **Instruction** выберите **Live answers** и нажмите **Start Realtime**. После паузы Glass начнёт печатать ответ и допишет его, даже если вы заговорите.

**Mute mic** отключает микрофон для Glass. **Mute system audio** отключает весь звук компьютера для Glass, включая голос собеседника. Обе кнопки оставляют звук в приложении для звонков без изменений.

> Перед началом получите согласие участников. В режиме Realtime выбранные источники звука передаются OpenAI. Нужен доступ к Realtime API. За использование может взиматься плата.

<details>
<summary><strong>Фильтр шума, уровень рассуждения и настройка звука</strong></summary>

- **Noise filter** — Для гарнитуры выберите **Headset or close mic**, для встроенного микрофона ноутбука — **Laptop or room mic**. OpenAI применяет фильтр к общему аудиопотоку. Фильтр можно менять во время разговора или отключить через **Off**.
- **Reasoning effort** — Для GPT Realtime 2 и 2.1 начните с **Low**. Более высокий уровень может увеличить время ответа. Для **Ask** и конспектов уровень задаётся отдельно в **Settings → Models** и зависит от выбранной модели.
- **macOS** — Разрешите доступ к микрофону и записи экрана с системным звуком.
- **Linux** — Для системного звука нужны `parec` из пакета `pulseaudio-utils` и работающий монитор выхода PulseAudio или PipeWire с поддержкой PulseAudio.

Если голос собеседника дублируется, попробуйте наушники, чтобы звук из динамиков не попадал в микрофон.

</details>

Для конспекта откройте **Listen → Transcript** и выберите язык и источник звука. Glass сохранит расшифровку и отправит текст выбранной модели для составления конспекта.

## Вопросы по экрану

<img src="docs/readme/ask.svg" width="100%" alt="Пример Ask. По графику с 80 заказами в марте и 100 в апреле Glass рассчитывает рост на 25%.">

Откройте **Ask** и введите вопрос. Оставьте **Screen** включённым, чтобы отправить снимок экрана модели с поддержкой изображений. Снимите флажок для отправки только текста. Перед отправкой проверьте, что видно на экране.

## Свои инструкции

Откройте **Edit instructions** в **Listen** или **Settings → Models**. Библиотека откроется в браузере. Оставьте Glass запущенным, пока редактируете инструкции.

![Шаблон Live answers в библиотеке инструкций Glass](docs/instructions.png)

Найдите шаблон по названию или фрагменту текста. Нажмите **Use a copy**, чтобы изменить копию, или **New instruction**, чтобы начать с нуля. Сохраните инструкцию и выберите её в **Settings → Models → Instruction for Ask** или в **Listen** перед следующей сессией.

## Провайдеры и значки трея

<p align="center">
  <img src="docs/readme/providers.png" width="43%" alt="Вкладка Providers с полем для названия локальной модели Ollama">
  <img src="docs/readme/tray.png" width="43%" alt="В Windows icons выбран стандартный значок окна Application">
</p>

В **Settings → Controls → Tray icon** введите название и нажмите **Save name**. Название видно при наведении и в меню трея. Для стандартного значка окна в Windows выберите **Windows icons → Application**. Меняется только значок в трее. Glass остаётся виден в диспетчере задач.

Можно выбрать PNG или JPG до 5 МБ, а в Windows ещё и ICO. Glass сохраняет копию, поэтому исходный файл можно переместить. **Reset tray** возвращает название Glass и исходный значок.

## Горячие клавиши

Зажмите **Ctrl + Alt** в Windows и Linux или **⌘ + ⌥** на Mac и нажмите одну из клавиш.

| Клавиша | Действие |
| --- | --- |
| <kbd>H</kbd> | Скрыть или вернуть окна Glass |
| <kbd>V</kbd> | Выключить или включить микрофон в Glass |
| <kbd>N</kbd> | Выключить или включить звук компьютера в Glass |
| <kbd>L</kbd> | Открыть Listen или остановить сессию |
| <kbd>A</kbd> | Задать вопрос со снимком экрана |
| <kbd>S</kbd> | Открыть настройки |

Сочетания меняются в **Settings → Controls → Edit shortcuts**. Нажмите **Edit**, введите новое сочетание и сохраните. Во время сессии клавиши выбранных источников звука работают и при скрытой панели.

## Настройка и разработка

<details>
<summary><strong>Обновление каталогов и добавление моделей</strong></summary>

Glass запрашивает каталоги OpenAI, Gemini, Anthropic и Deepgram при подключении и по умолчанию обновляет их раз в 24 часа. **Settings → Models → Refresh models** запускает проверку вручную. При сбое сети остаётся последний сохранённый список или встроенные варианты. Доступ к модели зависит от ключа и тарифа провайдера.

Скопируйте [config.example.json](config.example.json) в `~/.pickleglass/config.json` или `%USERPROFILE%\.pickleglass\config.json` в Windows. Укажите точные идентификаторы моделей и перезапустите Glass. В этом примере каталог обновляется раз в шесть часов.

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

Вводите ключи только в Glass и не добавляйте их в конфигурационный файл. Для сохранения ключей нужно доступное системное хранилище. В Linux подойдёт Secret Service или KWallet. Не публикуйте папку профиля, базу данных и журналы Glass. Для OpenAI в **Settings → Controls** можно задать HTTP или HTTPS прокси.

</details>

<details>
<summary><strong>Сборка из исходников</strong></summary>

Используйте Node.js 20, npm, Git и Python 3.11. Для нативных модулей могут потребоваться Visual Studio Build Tools с C++ на Windows, Xcode Command Line Tools на Mac или `build-essential` и `libsecret-1-dev` на Linux.

```sh
git clone https://github.com/AxoRm/glass.git
cd glass
npm ci
npm --prefix pickleglass_web ci
npm run build:web
npm start
```

Для проверки запустите `npm test` и `npm run lint`. На соответствующей ОС соберите приложение командой `npm run build:win`, `npm run build:mac` или `npm run build:linux`. Готовые файлы появятся в `dist`. Команда `node scripts/check-package.js` проверяет упакованное приложение во временном профиле.

[GitHub Actions](.github/workflows/build.yml) собирает версии для трёх платформ и формирует `SHA256SUMS.txt`.

</details>

Glass основан на [pickle-com/glass](https://github.com/pickle-com/glass). [Лицензия GPL-3.0](LICENSE) · [Участие в проекте](CONTRIBUTING.md) · [Сообщить об ошибке](https://github.com/AxoRm/glass/issues)

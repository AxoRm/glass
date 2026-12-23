# Glass

**Вопрос звучит в разговоре, ответ появляется поверх рабочего окна.** Glass умеет слушать микрофон и звук компьютера, разбирать снимок экрана и работать с вашими инструкциями.

![Демонстрация Realtime. После отключения микрофона Glass продолжает выводить ответ на вопрос о кэше.](docs/preview.svg)

[Скачать Glass 0.3.2](https://github.com/AxoRm/glass/releases/tag/v0.3.2)　·　[Все версии](https://github.com/AxoRm/glass/releases)　·　[Сообщить об ошибке](https://github.com/AxoRm/glass/issues)

## Скачать

| Система | Установка | Другой вариант |
| --- | --- | --- |
| Windows x64 | [Setup.exe](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-Windows-x64-Setup.exe) | [Portable.exe без установки](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-Windows-x64-Portable.exe) |
| macOS | [DMG для Apple Silicon](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-macOS-arm64.dmg) | [DMG для Intel](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-macOS-x64.dmg) |
| Linux x64 | [DEB для Debian и Ubuntu](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-Linux-x64.deb) | [AppImage](https://github.com/AxoRm/glass/releases/download/v0.3.2/Glass-0.3.2-Linux-x64.AppImage) |

У сборок нет издательской подписи. macOS и Windows могут показать предупреждение. Скачивайте файлы из этого репозитория и сверяйте [контрольные суммы SHA-256](https://github.com/AxoRm/glass/releases/download/v0.3.2/SHA256SUMS.txt). Для AppImage разрешите запуск файла в его свойствах.

## Как получить ответ во время разговора

1. Нажмите **Connect a model**, выберите **OpenAI** и введите свой ключ API. Если Glass уже настроен, ключ можно добавить в **Settings → Providers**.
2. Откройте **Listen → Realtime** и выберите модель. Для **GPT Realtime 2** и **2.1** в поле **Reasoning effort** можно задать уровень рассуждения. Начните с **Low**. Более высокий уровень может увеличить время ответа.
3. В **Audio source** укажите **Microphone + system audio**, чтобы слышать обе стороны. Если нужны только вопросы собеседника, выберите **System audio**.
4. В **Instruction** выберите **Live answers** и нажмите **Start Realtime**. После паузы в речи Glass начнёт печатать ответ. Если вы заговорите, уже начатый ответ продолжит выводиться.
5. Во время разговора **Mute mic** отключает микрофон в Glass, а **Mute system audio** убирает из потока весь звук компьютера, включая голос собеседника. Оба источника можно включить обратно. **Stop** завершает сессию.

Чтобы приглушить фоновый шум и оставить речь, используйте **Noise filter**. Для гарнитуры выберите **Headset or close mic**, для встроенного микрофона ноутбука — **Laptop or room mic**. **Off** отключает фильтр OpenAI. Фильтр работает на стороне провайдера с общим аудиопотоком. Его можно менять во время разговора.

> Аудио передаётся выбранному провайдеру только после запуска сессии. В режиме Realtime это OpenAI. Нужен доступ к Realtime API, за использование может взиматься плата. Получите согласие участников. Отключение микрофона в Glass не меняет настройки приложения для звонков. **Hide** скрывает окна, при этом запущенная сессия продолжается.

На macOS разрешите доступ к микрофону и записи экрана с системным звуком. В Linux для системного звука нужен `parec` из пакета `pulseaudio-utils` и работающий монитор выхода PulseAudio или PipeWire с совместимостью PulseAudio. Если звук собеседника попадает в микрофон дважды, используйте наушники.

## Вопросы по экрану и заметки

| Действие | Где найти |
| --- | --- |
| Задать вопрос по окну или документу | Нажмите **Ask**, введите вопрос и оставьте **Screen** включённым. Glass отправит снимок экрана модели. |
| Отправить только текст | Снимите флажок **Screen** перед отправкой. |
| Записать разговор и получить конспект | В **Listen → Transcript** выберите язык и источник. Расшифровка сохраняется, для конспекта используется модель из **Settings → Models**. |
| Выбрать модель | В **Settings → Providers** подключите провайдера. В **Models** выберите отдельные модели для ответов и расшифровки. |
| Изменить уровень рассуждения | В **Settings → Models → Reasoning effort** выберите уровень для Ask и конспектов. Список зависит от выбранной модели OpenAI. В Realtime уровень задаётся отдельно. |

## Свои инструкции

Откройте **Edit instructions** в Listen или в настройках. В браузере появится библиотека. Оставьте Glass запущенным. Найдите шаблон по названию или фрагменту текста, нажмите **Use a copy**, измените инструкцию и сохраните. Для новой инструкции с нуля нажмите **New instruction**.

![Библиотека инструкций Glass с шаблоном Live answers](docs/instructions.png)

Для **Ask** выберите инструкцию в **Settings → Models**. Для **Listen** выберите её перед началом сессии. Изменения применятся при следующем запуске сессии.

## Горячие клавиши

| Действие | Windows и Linux | Mac |
| --- | --- | --- |
| Выключить или включить микрофон в Glass | `Ctrl+Alt+V` | `⌘⌥V` |
| Выключить или включить звук компьютера в Glass | `Ctrl+Alt+N` | `⌘⌥N` |
| Скрыть или вернуть окна | `Ctrl+Alt+H` | `⌘⌥H` |
| Открыть Listen или остановить сессию | `Ctrl+Alt+L` | `⌘⌥L` |
| Быстрый запрос со снимком экрана | `Ctrl+Alt+A` | `⌘⌥A` |
| Открыть настройки | `Ctrl+Alt+S` | `⌘⌥S` |

В **Settings → Controls → Tray icon** можно задать своё название и выбрать значок трея. Название видно при наведении и в меню значка. Поддерживаются PNG и JPG до 5 МБ, в Windows — также ICO и набор стандартных значков из **Windows icons**. Glass сохраняет копию изображения, поэтому исходный файл можно переместить. Изменения применяются сразу и сохраняются после перезапуска. **Reset tray** возвращает название Glass и исходный значок.

Комбинации меняются в **Settings → Controls → Edit shortcuts**. Нажмите **Edit**, введите сочетание и сохраните. Во время сессии клавиши выбранных источников работают и при скрытой панели. В трее можно вернуть панель, отключить любой источник или остановить прослушивание. [Запуск в трее](docs/HIDDEN-LAUNCH-RU.md).

## Как обновляются модели

Glass запрашивает каталоги OpenAI, Gemini, Anthropic и Deepgram при подключении и обновляет их по расписанию. По умолчанию список хранится 24 часа. **Refresh models** запускает проверку вручную. При сбое сети остаётся последний сохранённый список или встроенные варианты. Доступ к модели зависит от ключа и тарифа провайдера.

Для своего интервала и дополнительных моделей скопируйте [config.example.json](config.example.json) в `~/.pickleglass/config.json` (Windows — `%USERPROFILE%\.pickleglass\config.json`). Укажите точные идентификаторы моделей и перезапустите Glass. Пример для проверки раз в шесть часов приведён ниже.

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

В конфиге нет ключей. Вводите их в приложении. Не публикуйте папку профиля, базу данных и журналы Glass. Для сохранения ключей нужно доступное системное хранилище. В Linux подойдёт Secret Service или KWallet. Для OpenAI в **Settings → Controls** можно задать HTTP или HTTPS прокси.

<details>
<summary><b>Сборка из исходников</b></summary>

Используйте Node.js 20, npm, Git и Python 3.11. Для нативных модулей могут потребоваться Visual Studio Build Tools с C++ на Windows, Xcode Command Line Tools на Mac или `build-essential` и `libsecret-1-dev` на Linux.

```sh
git clone https://github.com/AxoRm/glass.git
cd glass
npm ci
npm --prefix pickleglass_web ci
npm run build:web
npm start
```

Проверки — `npm test` и `npm run lint`. На соответствующей ОС соберите приложение командой `npm run build:win`, `npm run build:mac` или `npm run build:linux`. Готовые файлы появятся в `dist`. Команда `node scripts/check-package.js` запускает упакованное приложение во временном профиле и проверяет библиотеку инструкций.

[GitHub Actions](.github/workflows/build.yml) собирает четыре варианта для трёх платформ и формирует `SHA256SUMS.txt`.

</details>

Glass основан на [pickle-com/glass](https://github.com/pickle-com/glass). [Лицензия GPL-3.0](LICENSE) · [Участие в проекте](CONTRIBUTING.md)

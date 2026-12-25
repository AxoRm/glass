<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>Русский</strong>
</p>

<h1 align="center"><img src="docs/preview.svg" width="100%" alt="Glass"></h1>

<p align="center">
  <strong>Вы видите подсказку прямо в строке кода.</strong><br>
  Зрители видят редактор без окон Glass, если включена <a href="#запись-экрана-и-приватность">защита</a> и программа захвата её поддерживает.
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-Windows-x64-Setup.exe"><img src="docs/readme/windows.svg" width="216" alt="Скачать Windows x64 · Setup.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-macOS-arm64.dmg"><img src="docs/readme/macos.svg" width="216" alt="Скачать macOS · Apple silicon · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-Linux-x64.AppImage"><img src="docs/readme/linux.svg" width="216" alt="Скачать Linux x64 · AppImage"></a>
  <br>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-Windows-x64-Portable.exe"><img src="docs/readme/portable.svg" width="216" alt="Скачать Windows x64 · Portable.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-macOS-x64.dmg"><img src="docs/readme/intel.svg" width="216" alt="Скачать macOS · Intel · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/Glass-0.4.6-Linux-x64.deb"><img src="docs/readme/deb.svg" width="216" alt="Скачать Linux x64 · DEB"></a>
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/tag/v0.4.6">Glass 0.4.6</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases/download/v0.4.6/SHA256SUMS.txt">Контрольные суммы</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases">Все версии</a>
</p>

<details>
<summary><strong>Какой файл скачать?</strong></summary>

- **Windows x64** — Запустите **Setup.exe** для установки или **Portable.exe** для работы без установки.
- **macOS** — В меню Apple откройте «Об этом Mac». Для чипов Apple серии M выберите DMG **Apple silicon**, для процессора Intel — **Intel**.
- **Linux x64** — В Debian и Ubuntu можно установить **DEB**. Для запуска **AppImage** разрешите выполнение файла в его свойствах.

Сборки без издательской подписи. Windows и macOS могут показать предупреждение. Скачивайте файлы из этого репозитория и сверяйте их контрольные суммы SHA-256 по ссылке выше.

</details>

**Новое в 0.4.6** · [Match cursor и Pass clicks](#управление-панелью) · В Windows Glass остаётся поверх обычных окон при переключении приложений. Повторный запуск Portable больше не удаляет файлы работающей копии.

## Live guide

Покажите Glass условие задачи и откройте редактор на том же мониторе. Glass запомнит условие и будет подсказывать по одному шагу. В этом примере он предлагает строку `return sum(prices)`, а затем выделяет кнопку **Run**. Вы сами решаете, что вставить и когда запустить код.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/guide-hint.png">
  <img src="docs/readme/live-guide.svg" width="100%" alt="Live guide подсказывает return sum(prices) во второй строке. Вы вставляете код и нажимаете подсвеченную кнопку Run. Программа выводит 42.">
</picture>

1. Откройте **Listen → Live guide**. Выберите [локальную модель с поддержкой изображений](#без-интернета) или [GPT Realtime](#через-api). В поле **Screen** укажите монитор и закройте на нём окна с личными данными.
2. Для работы без звука оставьте **Screen only**. Чтобы спросить вслух, выберите **Microphone** в поле **Audio source**. Чтобы Glass услышал собеседника, с согласия участников выберите **System audio** или **Microphone + system audio**.
3. Откройте условие. При желании укажите цель в **Goal**, например «Помоги дописать функцию total». Нажмите **Start Live guide**. Если выбрали микрофон, теперь можно задать вопрос. Дождитесь надписи **Screen read** и перейдите в редактор.
4. Код и текст появляются прямо в строке без рамки. Проверьте подсказку и наберите текст сами или нажмите **Copy text** и вставьте его. Кнопки Glass выделяет рамкой, через которую можно нажимать. **Hide highlight** убирает текущую подсказку с экрана. Сеанс продолжается.

<details>
<summary><strong>Как выглядят настройки, ответ и подсветка в Glass</strong></summary>

<p align="center">
  <img src="docs/readme/guide-setup.png" width="43%" alt="Запуск Live guide с локальной моделью, выбранным экраном и целью">
  <img src="docs/readme/guide-step.png" width="43%" alt="Подсказка return sum(prices) и кнопки копирования текста и паузы">
</p>

<p align="center"><img src="docs/readme/guide-hint.png" width="345" alt="Полупрозрачная строка поверх редактора"></p>

</details>

### Когда Glass отправляет снимок экрана?

Модель получает снимок выбранного монитора при запуске и после нажатия **Resume screen**. Glass отслеживает изменения на компьютере. Если содержимое экрана изменилось или прозвучал вопрос, Glass может отправить новый снимок, но не чаще раза в пять секунд.

- **Check now** сразу отправляет снимок без предпросмотра. Сочетание клавиш — **Ctrl + Alt + X** в Windows и Linux или **⌘ + ⌥ + X** на Mac.
- **Pause screen** приостанавливает отправку снимков. Выбранные источники звука остаются включёнными.
- **Stop** или **Hide** завершает сеанс вместе со звуком. Когда вы вернёте панель, Live guide нужно будет запустить заново.

В режиме **GPT Realtime** снимки и выбранный звук получает OpenAI. Использование API оплачивается отдельно. Для работы без интернета запустите модель с поддержкой изображений в LM Studio или Ollama. Whisper нужен только для звука.

## Какой режим выбрать?

| Что открыть | Когда использовать |
| --- | --- |
| **Listen → [Live guide](#live-guide)** | Нужны подсказки по шагам. Glass сам делает снимки выбранного монитора. |
| **[Ask](#вопросы-по-экрану)** | Вы пишете вопрос. Чтобы приложить один снимок, включите **Screen**. |
| **Listen → [Realtime](#подсказки-во-время-разговора)** | Вы задаёте вопрос вслух или слушаете собеседника. Каждый снимок вы проверяете и подтверждаете сами. |
| **Listen → [Transcript](#transcript)** | Нужны расшифровка и конспект разговора без снимков экрана. |

## Запись экрана и приватность

В **Settings → Controls** переключатель **Hide Glass from supported screen captures** управляет защитой окон Glass, включая текст и рамки Live guide. Настройку можно менять во время сеанса. В [поддерживаемых приложениях](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable-macos-windows) защита исключает окна Glass из снимков и записей экрана. Результат зависит от системы и способа захвата. Перед демонстрацией проверьте короткую запись.

**Если кто-то смотрит на ваш монитор**, нажмите **Hide**, чтобы убрать панель с экрана. Вернуть её можно через **Ctrl + Alt + H** в Windows и Linux или **⌘ + ⌥ + H** на Mac. В трее выберите **Show** с именем приложения. По умолчанию это **Show Glass**.

**Hide** останавливает Live guide вместе со звуком. В Realtime и Transcript аудиосессия при скрытии продолжается. Чтобы завершить её, нажмите **Stop**. Можно настроить [запуск сразу в трее](docs/HIDDEN-LAUNCH-RU.md).

## Первый запуск

Нажмите **Skip for now**, чтобы открыть Glass без ключа. Можно настроить горячие клавиши, выбрать значок трея и отредактировать инструкции. Glass запомнит ваш выбор.

При первом запуске **On device** открывает локальные модели, а **Connect a model** позволяет ввести ключ API. Эти настройки доступны и позже.

### Без интернета

1. Откройте [LM Studio](https://lmstudio.ai/download) или [Ollama](https://ollama.com/download) с загруженной моделью. В **Settings → Local** включите **Local only** и нажмите **Scan for models**. Для вопросов по экрану выберите модель с пометкой **Vision**.
2. Для голосовых вопросов выберите **Whisper Tiny** (78 МБ) и нажмите **Download**. В Windows x64 Glass также установит программу распознавания. На Mac сначала выполните [`brew install whisper.cpp`](https://formulae.brew.sh/formula/whisper.cpp), в Linux добавьте [whisper-cli](https://github.com/ggml-org/whisper.cpp#quick-start) в PATH.
3. В **Listen → Realtime** выберите модель для ответов на голосовые вопросы. Она может отличаться от модели для **Ask** и конспектов. Whisper распознаёт речь после паузы, затем локальная модель пишет ответ.

Если у вас ещё нет моделей, запустите Ollama и откройте **Starter models** в разделе **Local**. Кнопка **Download both models** загружает Gemma 3 4B и Whisper Tiny (около 3,5 ГБ). После загрузки оставьте выбранное приложение запущенным. В режиме **Local only** Glass обрабатывает запросы на компьютере. Если локальный сервер недоступен, Glass покажет ошибку.

### Через API

Выключите **Local only**, добавьте ключ в **Settings → Providers** и выберите модели для ответов и распознавания речи в **Settings → Models**. [Подписка ChatGPT и использование OpenAI API оплачиваются отдельно](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform).

## Подсказки во время разговора

<img src="docs/readme/realtime.svg" width="100%" alt="Пример Realtime. После отключения микрофона Glass продолжает слушать звук компьютера и дописывает ответ на вопрос о кэше.">

1. Откройте **Listen → Realtime** и выберите локальную модель или GPT Realtime.
2. Выберите **System audio**, чтобы Glass слышал собеседника, или **Microphone + system audio**, чтобы слышал обе стороны.
3. В поле **Instruction** выберите **Live answers** и нажмите **Start Realtime**. После паузы Glass начнёт печатать ответ и допишет его, даже если вы заговорите.

**Mute mic** отключает микрофон для Glass. **Mute system audio** отключает весь звук компьютера для Glass, включая голос собеседника. Обе кнопки оставляют звук в приложении для звонков без изменений.

> Получите согласие участников перед началом. При выборе GPT Realtime выбранные источники звука и подтверждённые снимки передаются OpenAI. Нужен доступ к Realtime API.

<details>
<summary><strong>Фильтр шума, уровень рассуждения и настройка звука</strong></summary>

- **Noise filter** — Для гарнитуры выберите **Headset or close mic**, для встроенного микрофона ноутбука — **Laptop or room mic**. OpenAI применяет фильтр к общему аудиопотоку. Фильтр можно менять во время разговора или отключить через **Off**.
- **Reasoning effort** — Для GPT Realtime 2 и 2.1 начните с **Low**. Более высокий уровень может увеличить время ответа. Для **Ask** и конспектов уровень задаётся отдельно в **Settings → Models** и зависит от выбранной модели.
- **macOS** — Разрешите доступ к микрофону и записи экрана с системным звуком.
- **Linux** — Для системного звука нужны `parec` из пакета `pulseaudio-utils` и работающий монитор выхода PulseAudio или PipeWire с поддержкой PulseAudio.

Если голос собеседника дублируется, попробуйте наушники, чтобы звук из динамиков не попадал в микрофон.

</details>

### Добавить снимок к голосовому вопросу

Пока собеседник говорит или когда ответ уже появился, нажмите **Attach screen** или **Ctrl + Alt + X** (на Mac **⌘ + ⌥ + X**). Если мониторов несколько, выберите нужный перед запуском в поле **Screenshot**.

<p align="center">
  <img src="docs/readme/attach.png" width="43%" alt="Предпросмотр снимка таблицы с заказами перед отправкой">
  <img src="docs/readme/local-answer.png" width="43%" alt="Ответ локальной модели с числами 142 и 179 и темой записи">
</p>

В этом примере Whisper распознал речь из записи, а Gemma 4 прочитала таблицу. В инструкции попросили назвать количество заказов за оба месяца и тему записи.

Проверьте кадр и время вопроса. Если уже прозвучал следующий вопрос, кнопка **Use newer question** перенесёт снимок к нему. Подтвердите через **Use screenshot** для локальной модели или **Send to OpenAI** для GPT Realtime. Чтобы отменить, нажмите **Esc** в предпросмотре. Скрытие панели также удаляет черновик.

Кнопка доступна у моделей с поддержкой изображений. Уточнение обновляет ту же карточку ответа. При работе через API оно может тарифицироваться отдельно.

### Transcript

Для конспекта откройте **Listen → Transcript** и выберите язык и источник звука. Glass сохранит расшифровку и отправит текст выбранной модели для составления конспекта.

## Вопросы по экрану

<img src="docs/readme/ask.svg" width="100%" alt="Пример Ask. По графику с 80 заказами в марте и 100 в апреле Glass рассчитывает рост на 25%.">

Откройте **Ask** и введите или вставьте вопрос. Оставьте **Screen** включённым, чтобы отправить снимок экрана модели с поддержкой изображений. Снимите флажок для отправки только текста. Перед отправкой проверьте, что видно на экране.

Ответ появится поверх рабочего окна. Кнопка **Copy answer** в Ask копирует вопрос вместе с ответом, в Realtime — только последний ответ. Вставьте текст в другое приложение через **Ctrl + V** или **⌘ + V**.

## Управление панелью

| Что хотите сделать | Как это работает |
| --- | --- |
| Выделить ответ в Glass и сохранить курсор редактора | В Windows включите **Match cursor** на панели и оставьте **Pass clicks** выключенным. Можно прокручивать и копировать ответ, нажимать кнопки Glass. |
| Нажать на кнопку или прокрутить страницу под ответом | Нажмите **Ctrl + Alt + C** (на Mac **⌘ + ⌥ + C**) или включите **Settings → Controls → Pass clicks through Ask and Listen**. Пока клики проходят сквозь Ask и Listen, рядом с настройками горит жёлтая точка. Нажмите сочетание ещё раз, чтобы вернуться к ответу. |
| Передвинуть панель или настройки | Тяните панель за точки слева, а настройки за заголовок **Settings**. Оба окна остаются доступны при включённом **Pass clicks**. |

**Match cursor** подбирает курсор по элементу под окном Glass. Над кодом появляется текстовый курсор, над разделителем панелей — стрелки для изменения размера. На нестандартных элементах форма может отличаться. Если распознать элемент не удалось, Glass покажет обычную стрелку.

## Свои инструкции

Нажмите **Edit instructions** в **Settings → Models** или в **Listen**, выбрав Realtime или Transcript. Библиотека откроется в браузере. Оставьте Glass запущенным, пока редактируете инструкции. В Live guide опишите задачу в поле **Goal**.

![Шаблон Live answers в библиотеке инструкций Glass](docs/instructions.png)

Найдите шаблон по названию или фрагменту текста. Нажмите **Use a copy**, чтобы изменить копию, или **New instruction**, чтобы начать с нуля. Сохраните инструкцию и выберите её в **Settings → Models → Instruction for Ask** или в **Listen** перед следующей сессией.

## Провайдеры и значок приложения

<p align="center">
  <img src="docs/readme/providers.png" width="43%" alt="Вкладка Providers с полем для названия локальной модели Ollama">
  <img src="docs/readme/tray.png" width="43%" alt="В Windows icons выбран стандартный значок окна Application">
</p>

В **Settings → Controls → Icon** введите имя приложения и нажмите **Save name**. Имя и выбранный значок применяются к трею и окнам. Для стандартного значка окна в Windows выберите **Windows icons → Application**. Нажмите **Apply in Windows and restart**, чтобы применить имя и значок также в Диспетчере задач. Профиль и настройки сохраняются. Перед перезапуском остановите Listen и дождитесь завершения ответа.

Можно выбрать PNG или JPG до 5 МБ, а в Windows ещё и ICO. Glass сохраняет копию, поэтому исходный файл можно переместить. **Reset** возвращает имя Glass и исходный значок. Для возврата в Диспетчере задач также примените настройки с перезапуском. Эта возможность доступна в собранной Windows-версии; для выбранного оформления Glass хранит отдельную копию программы в профиле.

## Как снизить расход памяти

<p align="center">
  <img src="docs/readme/performance.png" width="43%" alt="В разделе Performance выбран режим Balanced, запущено пять процессов">
</p>

Откройте **Settings → Controls → Performance**. Рядом с заголовком видно текущее число процессов Glass. Оно зависит от открытых панелей, системы и работы со звуком.

| Режим | Как работает |
| --- | --- |
| **Balanced** | Glass загружает панель при первом открытии и держит её в памяти. Это режим по умолчанию. |
| **Save memory** | Через три секунды после закрытия пустой панели Glass освобождает её память. В следующий раз панель может открыться чуть медленнее. |
| **Fast switching** | Все панели загружаются заранее. Они быстрее открываются и занимают больше памяти. |

Режим можно менять во время разговора. Glass продолжит слушать и сохранит открытые ответы и черновики. Выбранный режим сохранится после перезапуска.

## Горячие клавиши

Зажмите **Ctrl + Alt** в Windows и Linux или **⌘ + ⌥** на Mac и нажмите одну из клавиш.

| Клавиша | Действие |
| --- | --- |
| <kbd>H</kbd> | Скрыть или вернуть окна Glass |
| <kbd>C</kbd> | Включить или выключить пропуск кликов через Ask и Listen |
| <kbd>J</kbd> / <kbd>K</kbd> | Прокрутить ответ Ask вниз или вверх |
| <kbd>V</kbd> | Выключить или включить микрофон в Glass |
| <kbd>N</kbd> | Выключить или включить звук компьютера в Glass |
| <kbd>X</kbd> | Открыть предпросмотр снимка в Realtime или сразу отправить снимок в Live guide |
| <kbd>L</kbd> | Открыть Listen или остановить сессию |
| <kbd>A</kbd> | Задать вопрос со снимком экрана |
| <kbd>S</kbd> | Открыть настройки |

Сочетания меняются в **Settings → Controls → Edit shortcuts**. Нажмите **Edit**, введите новое сочетание и сохраните. В Realtime и Transcript отключить выбранные источники звука с клавиатуры можно и при скрытой панели.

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

Для проверки запустите `npm test` и `npm run lint`. На соответствующей ОС соберите приложение командой `npm run build:win`, `npm run build:mac` или `npm run build:linux`. Готовые файлы появятся в `dist`. Команда `node scripts/check-package.js` проверяет упакованное приложение во временном профиле. В Windows команда `node scripts/check-pointer.js` проверяет смену курсора над отдельным тестовым редактором.

[GitHub Actions](.github/workflows/build.yml) собирает версии для трёх платформ и формирует `SHA256SUMS.txt`.

</details>

Glass основан на [pickle-com/glass](https://github.com/pickle-com/glass). [Лицензия GPL-3.0](LICENSE) · [Участие в проекте](CONTRIBUTING.md) · [Сообщить об ошибке](https://github.com/AxoRm/glass/issues)

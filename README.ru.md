<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>Русский</strong>
</p>

<h1 align="center"><a href="#горячие-клавиши" title="Горячие клавиши"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-preview.png"><img src="docs/preview.svg" width="100%" alt="Glass · Горячие клавиши"></picture></a></h1>

<p align="center">
  <strong>Вы видите подсказку прямо в строке кода.</strong><br>
  Зрители видят редактор без окон Glass, если включена <a href="#запись-экрана-и-приватность">защита</a> и программа захвата её поддерживает.
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Windows-x64-Setup.exe"><img src="docs/readme/windows.svg" width="216" alt="Скачать Windows x64 · Setup.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-macOS-arm64.dmg"><img src="docs/readme/macos.svg" width="216" alt="Скачать macOS · Apple silicon · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Linux-x64.AppImage"><img src="docs/readme/linux.svg" width="216" alt="Скачать Linux x64 · AppImage"></a>
  <br>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Windows-x64-Portable.exe"><img src="docs/readme/portable.svg" width="216" alt="Скачать Windows x64 · Portable.exe"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-macOS-x64.dmg"><img src="docs/readme/intel.svg" width="216" alt="Скачать macOS · Intel · DMG"></a>
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Linux-x64.deb"><img src="docs/readme/deb.svg" width="216" alt="Скачать Linux x64 · DEB"></a>
</p>

<p align="center">
  <a href="https://github.com/AxoRm/glass/releases/tag/v0.6.3">Glass 0.6.3</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases/download/v0.6.3/SHA256SUMS.txt">Контрольные суммы</a> &nbsp;·&nbsp;
  <a href="https://github.com/AxoRm/glass/releases">Все версии</a>
</p>

<details>
<summary><strong>Какой файл скачать?</strong></summary>

- **Windows x64** — Запустите **Setup.exe** для установки или **Portable.exe** для работы без установки.
- **macOS** — В меню Apple откройте «Об этом Mac». Для чипов Apple серии M выберите DMG **Apple silicon**, для процессора Intel — **Intel**.
- **Linux x64** — В Debian и Ubuntu можно установить **DEB**. Для запуска **AppImage** разрешите выполнение файла в его свойствах.

Сборки без издательской подписи. Windows и macOS могут показать предупреждение. Скачивайте файлы из этого репозитория и сверяйте их контрольные суммы SHA-256 по ссылке выше.

</details>

## Как работает Glass

<p align="center">
  <a href="#live-guide"><img src="docs/readme/go-guide.svg" width="140" alt="Live guide · Подсказки на экране"></a>
  <a href="#подсказки-во-время-разговора"><img src="docs/readme/go-realtime.svg" width="140" alt="Realtime · Голосовые вопросы"></a>
  <a href="#вопросы-по-экрану"><img src="docs/readme/go-ask.svg" width="140" alt="Ask · Вопросы по снимку экрана"></a>
  <a href="#управление-панелью"><img src="docs/readme/go-controls.svg" width="140" alt="Controls · Тема и прозрачность"></a>
</p>

<p align="center">
  <a href="#первый-запуск">Первый запуск</a> &nbsp;·&nbsp;
  <a href="#без-интернета">Без интернета</a> &nbsp;·&nbsp;
  <a href="#поиск-в-интернете">Поиск в интернете</a> &nbsp;·&nbsp;
  <a href="#горячие-клавиши">Горячие клавиши</a>
</p>

Нажмите на любую из четырёх анимаций ниже, чтобы раскрыть настройки и примеры.

## Live guide

Покажите Glass условие задачи и откройте редактор на том же мониторе. Glass запомнит условие и будет подсказывать по одному шагу. В этом примере он предлагает строку `return sum(prices)`, а затем выделяет кнопку **Run**. Вы сами решаете, что вставить и когда запустить код.

<details>
<summary><strong>Настройки Live guide и первый шаг</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-live-guide.png"><img src="docs/readme/live-guide.svg" width="100%" alt="Вставьте строку, скройте панели через Ctrl + Alt + H и переключите рамку через Ctrl + Alt + G. Нажмите Run, чтобы получить 42."></picture></summary>

<p align="center">
  <img src="docs/readme/guide-setup.png" width="350" alt="Запуск Live guide с локальной моделью, выбранным экраном и целью">
  <img src="docs/readme/guide-step.png" width="350" alt="Подсказка return sum(prices) и кнопки копирования текста и паузы">
</p>

<p align="center"><img src="docs/readme/guide-hint.png" width="345" alt="Полупрозрачная строка поверх редактора"></p>

</details>

1. Откройте **Listen → Live guide**. Выберите [локальную модель с поддержкой изображений](#без-интернета) или [GPT Realtime](#через-api). В поле **Screen** укажите монитор и закройте на нём окна с личными данными.
2. Для работы без звука оставьте **Screen only**. Чтобы спросить вслух, выберите **Microphone** в поле **Audio source**. Чтобы Glass услышал собеседника, с согласия участников выберите **System audio** или **Microphone + system audio**.
3. Откройте условие. При желании укажите цель в **Goal**, например «Помоги дописать функцию total». Нажмите **Start Live guide**. Если выбрали микрофон, теперь можно задать вопрос. Дождитесь надписи **Screen read** и перейдите в редактор.
4. Код и текст появляются прямо в строке без рамки. Проверьте подсказку и наберите текст сами или нажмите **Copy text** и вставьте его. Кнопки Glass выделяет рамкой, через которую можно нажимать. **Hide highlight** убирает рамку или текст до нажатия **Show highlight**. Сеанс продолжается.

### Когда Glass отправляет снимок экрана?

Модель получает снимок выбранного монитора при запуске и после нажатия **Resume screen**. Glass отслеживает изменения на компьютере. Если содержимое экрана изменилось или прозвучал вопрос, Glass может отправить новый снимок, но не чаще раза в две секунды. Если экран часто меняется, расходы на API могут вырасти.

- **Check now** сразу отправляет снимок без предпросмотра. Сочетание клавиш — **Ctrl + Alt + X** в Windows и Linux или **⌘ + ⌥ + X** на Mac.
- **Pause screen** приостанавливает отправку снимков. Выбранные источники звука остаются включёнными.
- **Hide** скрывает панели. Рамка остаётся, Live guide продолжает проверять выбранный экран. **Ctrl + Alt + G** (**⌘ + ⌥ + G** на Mac) скрывает и возвращает рамку или текст даже при скрытых панелях. **Stop** завершает сеанс.

В режиме **GPT Realtime** снимки и выбранный звук получает OpenAI. Использование API оплачивается отдельно. Для работы без интернета запустите модель с поддержкой изображений в LM Studio или Ollama. Whisper нужен только для звука.

При смене экрана Glass убирает прежнюю подсказку и отбрасывает запоздалый ответ. При повторной проверке того же экрана предыдущая подсказка доступна с пометкой **Last step**. Если видите **Text only**, модель дала совет без координат. Уточните цель или нажмите **Check now**.

[↑ К примерам](#как-работает-glass)

## Какой режим выбрать?

| Что открыть | Когда использовать |
| --- | --- |
| **Listen → [Live guide](#live-guide)** | Нужны подсказки по шагам. Glass сам делает снимки выбранного монитора. |
| **[Ask](#вопросы-по-экрану)** | Вы пишете вопрос. Чтобы приложить один снимок, включите **Screen**. |
| **Listen → [Realtime](#подсказки-во-время-разговора)** | Вы задаёте вопрос вслух или слушаете собеседника. Каждый снимок вы проверяете и подтверждаете сами. |
| **Listen → [Transcript](#transcript)** | Нужны расшифровка и конспект разговора без снимков экрана. |

## Запись экрана и приватность

В **Settings → Controls** переключатель **Hide Glass from supported screen captures** управляет защитой окон Glass, включая текст и рамки Live guide. Настройку можно менять во время сеанса. В [поддерживаемых приложениях](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable-macos-windows) защита исключает окна Glass из снимков и записей экрана. Результат зависит от системы и способа захвата. Перед демонстрацией проверьте короткую запись.

В поддерживаемых версиях Windows Glass исключает свои окна из снимков для Ask, Realtime и Live guide, даже когда защита от захвата выключена. Если система не показывает содержимое под панелью, Glass закрашивает эту область на снимке. При необходимости переместите панель в сторону.

**Ctrl + Alt + H** (**⌘ + ⌥ + H** на Mac) скрывает и возвращает панели. В Live guide **Ctrl + Alt + G** (**⌘ + ⌥ + G** на Mac) отдельно управляет подсветкой. Вернуть панели можно и через **Show Glass** в трее.

**Live guide продолжает делать снимки при скрытых панелях.** Если нужна пауза, перед скрытием нажмите **Pause screen**. В Live guide, Realtime и Transcript выбранный звук остаётся включённым. Чтобы завершить сеанс, нажмите **Stop**. Можно настроить [запуск сразу в трее](docs/HIDDEN-LAUNCH-RU.md).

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

<details>
<summary><strong>Настройки микрофона и уровня рассуждения</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-realtime.png"><img src="docs/readme/realtime.svg" width="100%" alt="После нажатия Mute mic Glass продолжает слушать звук компьютера и дописывает ответ о кэше."></picture></summary>

В **Listen → Realtime** выберите **gpt-realtime-2.1**. Под моделью появится **Reasoning effort**. По умолчанию выбран **Low**. Для **Live guide** задайте уровень здесь, перейдите на его вкладку в том же окне и выберите ту же модель. Нажимать **Start Realtime** не нужно.

<p align="center">
  <img src="docs/readme/reasoning.png" width="420" alt="Пять уровней Reasoning effort для GPT Realtime 2.1 от Minimal до Extra high">
</p>

</details>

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
  <img src="docs/readme/attach.png" width="350" alt="Предпросмотр снимка таблицы с заказами перед отправкой">
  <img src="docs/readme/local-answer.png" width="350" alt="Ответ локальной модели с числами 142 и 179 и темой записи">
</p>

В этом примере Whisper распознал речь из записи, а Gemma 4 прочитала таблицу. В инструкции попросили назвать количество заказов за оба месяца и тему записи.

Проверьте кадр и время вопроса. Если уже прозвучал следующий вопрос, кнопка **Use newer question** перенесёт снимок к нему. Подтвердите через **Use screenshot** для локальной модели или **Send to OpenAI** для GPT Realtime. Чтобы отменить, нажмите **Esc** в предпросмотре. Скрытие панели также удаляет черновик.

Кнопка доступна у моделей с поддержкой изображений. Уточнение обновляет ту же карточку ответа. При работе через API оно может тарифицироваться отдельно.

### Transcript

Для конспекта откройте **Listen → Transcript** и выберите язык и источник звука. Glass сохранит расшифровку и отправит текст выбранной модели для составления конспекта.

[↑ К примерам](#как-работает-glass)

## Вопросы по экрану

<details>
<summary><strong>Чем отличаются Screen и Search</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-ask.png"><img src="docs/readme/ask.svg" width="100%" alt="В Ask включён Screen. После нажатия Submit Glass показывает рост заказов с 80 до 100 на 25%. Пользователь копирует ответ."></picture></summary>

Здесь **Screen** выключен, а **Search** включён. В примере ответа видно, где искать ссылки на источники в разделе **Sources**. [Какие модели поддерживают поиск](#поиск-в-интернете).

<p align="center">
  <img src="docs/readme/search.png" width="690" alt="Пример ответа в Ask с включённым Search и ссылкой в разделе Sources">
</p>

</details>

Откройте **Ask** и введите или вставьте вопрос. Оставьте **Screen** включённым, чтобы отправить снимок экрана модели с поддержкой изображений. Снимите флажок для отправки только текста. Перед отправкой проверьте, что видно на экране.

Ответ появится поверх рабочего окна. Кнопка **Copy answer** в Ask копирует вопрос вместе с ответом, в Realtime — только последний ответ. Вставьте текст в другое приложение через **Ctrl + V** или **⌘ + V**.

Когда Glass скрыт, **Ctrl + Alt + A** (на Mac **⌘ + ⌥ + A**) отправляет снимок экрана выбранной модели Ask. Чтобы прочитать ответ, верните Glass сочетанием **Ctrl + Alt + H** (на Mac **⌘ + ⌥ + H**).

### Поиск в интернете

- **Ask** · Включите **Search** рядом с **Screen**. Флажки работают независимо. Чтобы задать вопрос без снимка и получить ссылки, оставьте только **Search**. Источники открываются в разделе **Sources** под ответом. Нужна совместимая модель OpenAI или Anthropic.
- **Realtime** · Включите **Search** перед началом разговора или рядом с **Attach screen** во время сеанса. Совместимая модель OpenAI Realtime может передать короткий текст вопроса в GPT-5.4 mini для поиска. За этот запрос может взиматься дополнительная плата.

По умолчанию поиск выключен. В режимах Local only, Live guide и Transcript он недоступен. Не включайте личные данные в поисковые запросы.

[↑ К примерам](#как-работает-glass)

## Управление панелью

В **Settings → Controls** выберите тёмную (**Dark**) или светлую (**Light**) тему.

<details>
<summary><strong>Палитра и настройки прозрачности</strong><br><br><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/still-controls.png"><img src="docs/readme/controls.svg" width="100%" alt="Выбрана светлая тема, прозрачность фона увеличена до 40%. Сквозь фон видны холмы, текст остаётся непрозрачным."></picture></summary>

<p align="center">
  <img src="docs/readme/palette.png" width="310" alt="Выбор цвета Accent в светлой теме">
  <img src="docs/readme/transparency.png" width="310" alt="Четыре ползунка прозрачности в тёмной теме">
</p>

</details>

- **Colors** · Нажмите **Accent** для основных кнопок или **Buttons & fields** для остальных кнопок и полей. Выберите оттенок на полосе **Hue** и цвет в квадрате или введите шестизначный код HEX. У каждой темы свои цвета. **Reset** восстанавливает исходную палитру выбранной темы.
- **Transparency** · У фона, текста, кнопок с полями и значков отдельные ползунки от 0 до 100%. При 100% соответствующая часть интерфейса исчезает. Чтобы вернуть видимость, нажмите правой кнопкой на значок Glass в трее и выберите **Reset transparency**. Тема и цвета сохранятся.
- **Show tray icon** · Снимите галочку, чтобы убрать значок из трея или строки меню Mac. Glass запомнит выбор. Вернуть панель можно сочетанием **Show or hide Glass**. Если значок выключен, запустите работающий Glass ещё раз. Откроется вкладка **Controls**, где можно сбросить прозрачность или вернуть значок.

| Что хотите сделать | Как это работает |
| --- | --- |
| Выделить ответ в Glass и сохранить курсор редактора | В Windows включите **Match cursor** на панели и оставьте **Pass clicks** выключенным. Можно прокручивать и копировать ответ, нажимать кнопки Glass. |
| Нажать на кнопку или прокрутить страницу под ответом | Нажмите **Ctrl + Alt + C** (на Mac **⌘ + ⌥ + C**) или включите **Settings → Controls → Pass clicks through Ask and Listen**. Пока клики проходят сквозь Ask и Listen, рядом с настройками горит жёлтая точка. Нажмите сочетание ещё раз, чтобы вернуться к ответу. |
| Передвинуть панель или настройки | Тяните панель за точки слева, а настройки за заголовок **Settings**. Оба окна остаются доступны при включённом **Pass clicks**. |

**Match cursor** подбирает курсор по элементу под окном Glass. Над кодом появляется текстовый курсор, над разделителем панелей — стрелки для изменения размера. На нестандартных элементах форма может отличаться. Если распознать элемент не удалось, Glass покажет обычную стрелку.

### CSS-курсоры в Edge и Chrome

Если над графиком или кнопкой увеличения вы видите обычную стрелку, попробуйте расширение **Glass Cursor** для Windows.

1. [Скачайте Glass Cursor](https://github.com/AxoRm/glass/releases/download/v0.6.3/Glass-0.6.3-Browser.zip) и распакуйте архив в папку, которую не будете удалять.
2. Откройте `edge://extensions` или `chrome://extensions`. Включите **Режим разработчика**, нажмите **Загрузить распакованное расширение** и выберите папку с файлом `manifest.json`.
3. Включите **Match cursor** в Glass. На нужной странице нажмите **Glass Cursor** в меню расширений браузера. На значке появится **ON**. Чтобы отключить расширение на странице, нажмите ещё раз или перезагрузите вкладку.

Расширение добавляет видимым элементам страницы временные классы. По ним Glass узнаёт форму курсора через Windows. Расширение не делает сетевых запросов. Некоторые сайты реагируют на изменение классов. Если вёрстка изменилась, выключите расширение и обновите страницу.

Расширение работает в основном документе. Во встроенных фреймах, на элементах со стилем только при наведении и там, где браузер не передаёт элемент Windows, курсор может отличаться. Glass оставляет указатель видимым и пропускает пользовательские картинки курсора. При включённом **Match cursor** клики остаются в Glass. Чтобы нажимать на элементы страницы под ответом, включите **Pass clicks**.

[↑ К примерам](#как-работает-glass)

## Свои инструкции

Нажмите **Edit instructions** в **Settings → Models** или в **Listen**, выбрав Realtime или Transcript. Библиотека откроется в браузере. Оставьте Glass запущенным, пока редактируете инструкции. В Live guide опишите задачу в поле **Goal**.

![Шаблон Live answers в библиотеке инструкций Glass](docs/instructions.png)

Найдите шаблон по названию или фрагменту текста. Нажмите **Use a copy**, чтобы изменить копию, или **New instruction**, чтобы начать с нуля. Сохраните инструкцию и выберите её в **Settings → Models → Instruction for Ask** или в **Listen** перед следующей сессией.

## Провайдеры и значок приложения

<p align="center">
  <img src="docs/readme/providers.png" width="350" alt="Вкладка Providers с полем для названия локальной модели Ollama">
  <img src="docs/readme/tray.png" width="350" alt="В Windows icons выбран стандартный значок окна Application">
</p>

В **Settings → Controls → Icon** введите имя приложения и нажмите **Save name**. Имя и выбранный значок применяются к трею и окнам. Для стандартного значка окна в Windows выберите **Windows icons → Application**. Нажмите **Apply in Windows and restart**, чтобы применить имя и значок также в Диспетчере задач. Профиль и настройки сохраняются. Перед перезапуском остановите Listen и дождитесь завершения ответа.

Можно выбрать PNG или JPG до 5 МБ, а в Windows ещё и ICO. Glass сохраняет копию, поэтому исходный файл можно переместить. **Reset** возвращает имя Glass и исходный значок. Для возврата в Диспетчере задач также примените настройки с перезапуском. Эта возможность доступна в собранной Windows-версии; для выбранного оформления Glass хранит отдельную копию программы в профиле.

## Как снизить расход памяти

<p align="center">
  <img src="docs/readme/performance.png" width="350" alt="В разделе Performance выбран режим Balanced, запущено пять процессов">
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
| <kbd>H</kbd> | Скрыть или вернуть панели Glass |
| <kbd>G</kbd> | Скрыть или вернуть рамку или текст Live guide |
| <kbd>C</kbd> | Включить или выключить пропуск кликов через Ask и Listen |
| <kbd>J</kbd> / <kbd>K</kbd> | Прокрутить ответ Ask вниз или вверх |
| <kbd>V</kbd> | Выключить или включить микрофон в Glass |
| <kbd>N</kbd> | Выключить или включить звук компьютера в Glass |
| <kbd>X</kbd> | Открыть предпросмотр снимка в Realtime или сразу отправить снимок в Live guide |
| <kbd>L</kbd> | Открыть Listen или остановить сессию |
| <kbd>A</kbd> | Задать вопрос со снимком экрана |
| <kbd>S</kbd> | Открыть настройки |

Сочетания меняются в **Settings → Controls → Edit shortcuts**. Нажмите **Edit**, введите новое сочетание и сохраните. В Realtime и Transcript отключить выбранные источники звука с клавиатуры можно и при скрытой панели.

[↑ К примерам](#как-работает-glass)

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

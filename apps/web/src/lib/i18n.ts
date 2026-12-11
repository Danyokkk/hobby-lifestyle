/**
 * English and Russian. The app is written in English; RU maps an English text to its Russian text.
 *   t("Today")                     in client components (useT from ./i18n-client)
 *   translate("Today", lang)       anywhere else (server components)
 * Text with {placeholders} is translated first, then filled in, so word order can differ.
 * Unknown text stays English.
 */
export type Lang = "en" | "ru";

export function translate(text: string, lang: Lang | string, vars?: Record<string, string | number>): string {
  let s = lang === "ru" ? (RU[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Russian plural: 1 день, 2 дня, 5 дней. */
export function plural(n: number, lang: Lang | string, en: [string, string], ru: [string, string, string]): string {
  if (lang !== "ru") return n === 1 ? en[0] : en[1];
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return ru[2];
  if (b === 1) return ru[0];
  if (b >= 2 && b <= 4) return ru[1];
  return ru[2];
}

export const RU: Record<string, string> = {
  // Shell and navigation
  Today: "Сегодня",
  Calendar: "Календарь",
  Goals: "Цели",
  Habits: "Привычки",
  Stats: "Статистика",
  Community: "Сообщество",
  Connections: "Подключения",
  Settings: "Настройки",
  Admin: "Админка",
  "New goal": "Новая цель",
  "Search and commands": "Поиск и команды",
  Collapse: "Свернуть",
  "Expand sidebar": "Развернуть панель",
  "Collapse sidebar": "Свернуть панель",
  "Light theme": "Светлая тема",
  "Dark theme": "Тёмная тема",
  "Toggle dark theme": "Переключить тёмную тему",
  "Sign out": "Выйти",
  Level: "Уровень",
  "You are exploring a demo account: everything works, and it is removed after 7 days.":
    "Это демо-аккаунт: всё работает, а через 7 дней он удаляется.",
  "Create your own": "Создать свой",
  "Jump anywhere or run a command": "Перейти куда угодно или выполнить команду",
  "Search, jump, or ask the assistant…": "Поиск, переход или вопрос ассистенту…",
  "Press Enter to ask the assistant.": "Нажмите Enter, чтобы спросить ассистента.",
  "Toggle theme": "Сменить тему",
  "Open the assistant": "Открыть ассистента",
  "Show me around (live tutorial)": "Покажи, что где (живой урок)",

  // Greetings
  "Good morning": "Доброе утро",
  "Good afternoon": "Добрый день",
  "Good evening": "Добрый вечер",
  "Late night": "Доброй ночи",
  Hello: "Привет",
  Hi: "Привет",

  // Today
  "Next up": "Дальше",
  "Start lesson": "Начать урок",
  Details: "Подробнее",
  "Your goals": "Ваши цели",
  "All goals →": "Все цели →",
  "Calendar →": "Календарь →",
  "Nothing planned today. A rest day counts too.": "Сегодня ничего не запланировано. День отдыха тоже считается.",
  "All caught up 🎉": "Всё сделано 🎉",
  "Nothing left on your plan. Set the next goal and your coach writes the next chapter.":
    "В плане больше ничего нет. Поставьте следующую цель, и тренер напишет новую главу.",
  "Set a goal and your coach plans every session.": "Поставьте цель, и тренер распланирует каждое занятие.",
  Skipped: "Пропущено",
  Streak: "Серия",
  Best: "Рекорд",
  "XP to level": "XP до уровня",
  "Daily habits": "Ежедневные привычки",
  "Manage →": "Управлять →",
  "Tiny daily habits keep a hobby alive between sessions.": "Маленькие ежедневные привычки поддерживают хобби между занятиями.",
  "Ask your coach": "Спросите тренера",
  "Type or talk…": "Напишите или скажите…",
  "🏁 Milestone:": "🏁 Этап:",
  "Milestone: {name}": "Этап: {name}",
  "{done} of {planned} sessions done this week · {time} practised": "{done} из {planned} занятий на этой неделе · {time} практики",
  "Move tonight's session to tomorrow": "Перенеси сегодняшнее занятие на завтра",
  "What should I focus on this week?": "На чём сосредоточиться на этой неделе?",
  "Give me a 10-minute warm-up": "Дай разминку на 10 минут",
  "days left": "дн. осталось",
  Start: "Начать",
  done: "сделано",

  // Session sheet
  "Lesson plan": "План урока",
  Steps: "Шаги",
  Tutorials: "Материалы",
  Notes: "Заметки",
  "What went well, what felt hard… (or press the mic and talk)": "Что получилось, что было трудно… (или нажмите на микрофон и скажите)",
  "Save note": "Сохранить заметку",
  "Note saved": "Заметка сохранена",
  "Mark done": "Отметить выполненным",
  "Mark as not done": "Снять отметку",
  Skip: "Пропустить",
  "Move it": "Перенести",
  "Save new time": "Сохранить новое время",
  "Moved. Google Calendar follows in a moment.": "Перенесено. Google Календарь обновится через минуту.",
  "Google Calendar follows in a moment.": "Google Календарь обновится через минуту.",
  "In Google Calendar": "В Google Календаре",
  "Delete session": "Удалить занятие",
  "Delete this session for good?": "Удалить это занятие навсегда?",
  "Delete for good": "Удалить навсегда",
  "Keep it": "Оставить",
  Keep: "Оставить",
  Delete: "Удалить",
  Cancel: "Отмена",
  Close: "Закрыть",
  "Could not move it.": "Не получилось перенести.",
  "That did not work. Try again.": "Не получилось. Попробуйте ещё раз.",

  // Calendar
  Day: "День",
  Week: "Неделя",
  Month: "Месяц",
  Agenda: "Список",
  Previous: "Назад",
  Next: "Дальше",
  "No sessions this week yet.": "На этой неделе пока нет занятий.",
  "No sessions this month.": "В этом месяце нет занятий.",
  "Nothing planned from this day on.": "С этого дня ничего не запланировано.",
  more: "ещё",
  min: "мин",

  // Lesson mode
  "Close lesson": "Закрыть урок",
  "Step {n} of {total}": "Шаг {n} из {total}",
  Step: "Шаг",
  "Step done": "Шаг выполнен",
  "Next step": "Следующий шаг",
  "Finish lesson": "Завершить урок",
  "Focus. Space to pause.": "Фокус. Пробел — пауза.",
  "Press play when ready": "Нажмите «плей», когда будете готовы",
  "Tutorials for this lesson": "Материалы к уроку",
  "How did it go? Talk or type.": "Как прошло? Скажите или напишите.",
  "Lesson done!": "Урок завершён!",
  "focused minutes. That is how skills are built.": "минут сосредоточенной практики. Так и растут навыки.",
  "Back to today": "К сегодняшнему дню",
  "See progress": "Смотреть прогресс",
  "Level up!": "Новый уровень!",
  "· lesson": "· урок",
  "· week": "· неделя",

  // New goal wizard
  "What do you want to learn?": "Чему вы хотите научиться?",
  "What is your goal?": "Какая у вас цель?",
  "Where are you now?": "С какого вы уровня?",
  "How much time do you have?": "Сколько у вас времени?",
  "Your plan": "Ваш план",
  "Your own hobby": "Своё хобби",
  "Name your hobby (e.g. any skill you want)": "Назовите хобби (любой навык)",
  "Say it the way you would tell a friend. Your coach turns it into weekly milestones and lessons.":
    "Скажите так, как сказали бы другу. Тренер превратит это в недельные этапы и уроки.",
  "Write your own goal": "Напишите свою цель",
  "Tip: press the mic and just talk.": "Совет: нажмите на микрофон и просто говорите.",
  "By when?": "К какому сроку?",
  "4 weeks": "4 недели",
  "8 weeks": "8 недель",
  "20 weeks": "20 недель",
  "3 months": "3 месяца",
  "Minutes per session": "Минут на занятие",
  "Sessions per week": "Занятий в неделю",
  "When are you usually free?": "Когда вы обычно свободны?",
  "Tap the times that work. Sessions go there, and into Google Calendar if it is connected.":
    "Отметьте удобное время. Занятия встанут туда и в Google Календарь, если он подключён.",
  Morning: "Утро",
  Midday: "День",
  Evening: "Вечер",
  Back: "Назад",
  Continue: "Дальше",
  "Build my plan": "Составить план",
  "Reading your goal": "Читаю вашу цель",
  "Designing your curriculum": "Продумываю программу",
  "Outline ready: writing the lessons": "План готов: пишу уроки",
  "Putting it in your calendar": "Добавляю в календарь",
  "Your plan is ready: {sessions} sessions over {weeks} weeks": "План готов: {sessions} занятий за {weeks} нед.",
  "Built in {s} s by your AI coach. Every session has a time, steps and tutorials.":
    "Составлен за {s} с вашим ИИ-тренером. У каждого занятия есть время, шаги и материалы.",
  "Built in {s} s from the built-in coach. Every session has a time, steps and tutorials.":
    "Составлен за {s} с встроенным тренером. У каждого занятия есть время, шаги и материалы.",
  "Open my plan": "Открыть мой план",
  "Something went wrong": "Что-то пошло не так",
  "The connection dropped. Try again.": "Связь прервалась. Попробуйте ещё раз.",
  "Could not build the plan.": "Не удалось составить план.",
  Beginner: "Новичок",
  "Some experience": "Немного опыта",
  Intermediate: "Средний",
  Advanced: "Продвинутый",
  Guitar: "Гитара",
  Running: "Бег",
  Drawing: "Рисование",
  Cooking: "Кулинария",
  Piano: "Фортепиано",
  Photography: "Фотография",
  Yoga: "Йога",
  Languages: "Языки",
  Chess: "Шахматы",
  Pottery: "Гончарное дело",

  // Habits
  "Small things, every day": "Мелочи, каждый день",
  "Tiny habits keep your hobby alive between sessions. Each tick is +10 XP and keeps your streak burning.":
    "Маленькие привычки поддерживают хобби между занятиями. Каждая отметка — +10 XP и огонь вашей серии.",
  "New habit, e.g. 5 minutes of scales": "Новая привычка, например 5 минут гамм",
  Add: "Добавить",
  "Every day": "Каждый день",
  "No habits yet. Add one above: the smaller, the better.": "Привычек пока нет. Добавьте одну выше: чем меньше, тем лучше.",
  "Delete habit": "Удалить привычку",
  "this week": "на этой неделе",
  "{n}× a week": "{n}× в неделю",

  // Goals
  Archive: "В архив",
  "Goal archived": "Цель в архиве",
  "Goal deleted": "Цель удалена",
  Reached: "Достигнуто",
  "Skill mastered": "Навык освоен",
  "To learn": "Изучить",
  Practising: "Практикую",
  Mastered: "Освоено",
  "Skill board": "Доска навыков",
  Milestones: "Этапы",
  Sessions: "Занятия",
  of: "из",
  missed: "пропущено",
  skipped: "пропущено",
  planned: "запланировано",
  "Your active goals": "Ваши активные цели",
  "Every goal has a weekly plan, lessons and a skill board.": "У каждой цели есть план по неделям, уроки и доска навыков.",
  "No goals yet": "Целей пока нет",
  "Set your first goal and your coach plans every session.": "Поставьте первую цель, и тренер распланирует каждое занятие.",
  "{n}% done": "{n}% готово",

  // Stats
  "Your progress": "Ваш прогресс",
  "Every minute you practise, counted.": "Каждая минута практики на счету.",
  "Minutes per week": "Минут в неделю",
  "last 12 weeks": "последние 12 недель",
  "By hobby": "По хобби",
  "Finish a session to see it here.": "Завершите занятие, чтобы увидеть его здесь.",
  "Practice heatmap": "Карта практики",
  "Recent XP": "Последние XP",
  "No XP yet.": "XP пока нет.",
  "Total practice": "Всего практики",
  Practised: "Практики",
  "Current streak": "Текущая серия",
  "Total XP": "Всего XP",
  "{n}% of planned": "{n}% от плана",
  "Best: {n}": "Рекорд: {n}",
  "Sessions done": "Занятий сделано",
  Completion: "Выполнение",

  // Community
  "Practise together": "Практикуйтесь вместе",
  "The leaderboard counts XP from sessions and habits.": "Рейтинг считает XP за занятия и привычки.",
  Leaderboard: "Рейтинг",
  You: "Вы",

  // Settings
  Profile: "Профиль",
  "How you appear on the leaderboard and in the assistant.": "Как вас видят в рейтинге и в ассистенте.",
  Name: "Имя",
  Save: "Сохранить",
  "Name saved": "Имя сохранено",
  "Free time": "Свободное время",
  "New plans and the assistant use these times. Your time zone: detected automatically.":
    "Новые планы и ассистент используют это время. Часовой пояс определяется автоматически.",
  "Save free time": "Сохранить время",
  "Free time saved": "Время сохранено",
  "Look and language": "Вид и язык",
  Privacy: "Конфиденциальность",
  "You are in control of what is shared.": "Вы решаете, чем делиться.",
  "Help the assistant learn": "Помогать ассистенту учиться",
  "Your chats are kept so the assistant improves for everyone; the Hobby Lifestyle team can review them. Personal details are never turned into shared knowledge. Off: chats stay private to you.":
    "Ваши чаты сохраняются, чтобы ассистент становился лучше для всех; команда Hobby Lifestyle может их просматривать. Личные данные никогда не попадают в общие знания. Выключено: чаты остаются только вашими.",
  "Thanks! Your chats help the assistant learn.": "Спасибо! Ваши чаты помогают ассистенту учиться.",
  "Your chats are no longer used for learning.": "Ваши чаты больше не используются для обучения.",
  "Show me on the leaderboard": "Показывать меня в рейтинге",
  "Others see your name and XP, nothing else.": "Другие видят только ваше имя и XP.",
  "Download my data": "Скачать мои данные",
  "Sign-in": "Вход",
  "Passkeys use Face ID, Touch ID or your phone: no password to remember.": "Ключи доступа используют Face ID, Touch ID или телефон: пароль не нужен.",
  "Add a passkey": "Добавить ключ доступа",
  "Passkey added. Next time, sign in with one touch.": "Ключ добавлен. В следующий раз вход в одно касание.",
  "Live tutorials": "Живые уроки",
  "Replay the guided tours any time, or ask the assistant to show you something.":
    "Повторите обзор в любой момент или попросите ассистента что-то показать.",
  "The app in 60 seconds": "Приложение за 60 секунд",

  // Assistant
  "Hobby Lifestyle": "Hobby Lifestyle",
  "Hobby Lifestyle Assistant": "Ассистент Hobby Lifestyle",
  "Open the Hobby Lifestyle Assistant": "Открыть ассистента Hobby Lifestyle",
  "Coach and guide · ⌘J": "Тренер и гид · ⌘J",
  "New chat": "Новый чат",
  "Ask me anything about your hobby, or tell me what to change. I can move sessions, add habits, start lessons and show you around. Press the mic and just talk.":
    "Спросите что угодно о хобби или скажите, что поменять. Я могу переносить занятия, добавлять привычки, запускать уроки и показывать, что где. Нажмите на микрофон и просто говорите.",
  "Chats help the assistant get better for everyone: they are kept and reviewed by the Hobby Lifestyle team. You can switch this off any time in Settings → Privacy.":
    "Чаты помогают ассистенту становиться лучше для всех: команда Hobby Lifestyle их сохраняет и просматривает. Это можно выключить в Настройки → Конфиденциальность.",
  "Got it": "Понятно",
  "Your chats are not used for learning (you switched it off in Settings).": "Ваши чаты не используются для обучения (вы выключили это в настройках).",
  "Thinking…": "Думаю…",
  Send: "Отправить",
  Stop: "Стоп",
  "Read aloud": "Читать вслух",
  Helpful: "Полезно",
  "Not helpful": "Бесполезно",
  "Ask: “": "Спросить: «",
  "What can you do?": "Что ты умеешь?",
  "Show me around": "Покажи, что где",
  "What should I practise tonight?": "Что мне практиковать сегодня вечером?",
  "Move my next session to tomorrow": "Перенеси следующее занятие на завтра",
  "How am I doing this week?": "Как у меня дела на этой неделе?",
  "Add a 5-minute daily habit": "Добавь ежедневную привычку на 5 минут",
  "Make this week a bit easier": "Сделай эту неделю чуть легче",
  "Explain the calendar views": "Объясни виды календаря",
  "Help me write a goal": "Помоги сформулировать цель",
  "Suggest a tiny habit": "Предложи маленькую привычку",
  "How do I connect Google Calendar?": "Как подключить Google Календарь?",

  // Live tutorials (tours)
  "Live tutorial ·": "Живой урок ·",
  "Close tutorial": "Закрыть урок",
  Done: "Готово",
  "Welcome to Hobby Lifestyle 👋": "Добро пожаловать в Hobby Lifestyle 👋",
  "A 60-second tour of how your AI coach turns a hobby into a plan you actually follow. Use the arrows or press → .":
    "Обзор за 60 секунд: как ИИ-тренер превращает хобби в план, которому вы правда следуете. Листайте стрелками или нажмите → .",
  "Your next lesson": "Ваш следующий урок",
  "Every session has a time, steps and tutorials. Press Start lesson for a live, timed lesson with a focus timer.":
    "У каждого занятия есть время, шаги и материалы. Нажмите «Начать урок» — будет живой урок с таймером.",
  "Streak and level": "Серия и уровень",
  "Practise or tick a habit each day to keep the flame alive. Every finished session earns XP and levels you up.":
    "Практикуйтесь или отмечайте привычку каждый день, чтобы огонь не гас. Каждое занятие даёт XP и повышает уровень.",
  "Tiny daily habits": "Маленькие привычки",
  "Five minutes a day keeps a hobby alive between sessions. One tap, a little confetti, +10 XP.":
    "Пять минут в день поддерживают хобби между занятиями. Одно касание, немного конфетти, +10 XP.",
  "Day, week, month and agenda views. Drag a session to move it; Google Calendar follows.":
    "Виды: день, неделя, месяц и список. Перетащите занятие, чтобы перенести; Google Календарь подстроится.",
  "Start any hobby": "Начните любое хобби",
  "Say what you want to learn. Your coach writes week-by-week milestones and a lesson for every session, in seconds.":
    "Скажите, чему хотите научиться. Тренер за секунды напишет этапы по неделям и урок для каждого занятия.",
  "Google Calendar in one click, and plug Hobby Lifestyle into ChatGPT, Claude, Gemini or the CLI.":
    "Google Календарь в один клик и подключение Hobby Lifestyle к ChatGPT, Claude, Gemini или командной строке.",
  "Your coach, always here": "Тренер всегда рядом",
  "Ask anything, by voice too. It can move sessions, add habits, start lessons, and show you around. Shortcut: ⌘J.":
    "Спрашивайте что угодно, и голосом тоже. Он переносит занятия, добавляет привычки, запускает уроки и показывает, что где. Клавиши: ⌘J.",
  "Four ways to see your plan": "Четыре способа видеть план",
  "Day and week show times, month gives the big picture, agenda lists what is next.":
    "День и неделя показывают время, месяц — общую картину, список — что дальше.",
  "Drag to reschedule": "Перетащите, чтобы перенести",
  "In the week view, drag a session to another day or time. It snaps to 15 minutes and Google Calendar updates too.":
    "В виде «Неделя» перетащите занятие на другой день или время. Шаг — 15 минут, Google Календарь обновится тоже.",
  "Tap for details": "Нажмите для подробностей",
  "Tap a session to see its steps and tutorials, start the lesson, mark it done, skip it or delete it.":
    "Нажмите на занятие: шаги и материалы, начать урок, отметить, пропустить или удалить.",
  "Live lessons": "Живые уроки",
  "Start lesson opens a full-screen lesson: each step has a timer, a coaching tip and tutorials. Space pauses. Finish for XP and confetti.":
    "«Начать урок» открывает урок на весь экран: у каждого шага таймер, совет и материалы. Пробел — пауза. В конце — XP и конфетти.",
  "Add a tiny habit": "Добавьте маленькую привычку",
  "Pick an emoji, name it, choose how often. The smaller the habit, the longer the streak.":
    "Выберите эмодзи, назовите, укажите частоту. Чем меньше привычка, тем длиннее серия.",
  "Tick it off": "Отмечайте",
  "Tap a day to tick it. The heatmap shows your last 20 weeks; the flame counts your streak.":
    "Нажмите на день, чтобы отметить. Карта показывает последние 20 недель, огонь считает серию.",
  "Google Calendar in one click": "Google Календарь в один клик",
  "Connect once. Sessions appear in a calendar of their own, and changes you make in Google come back to your plan.":
    "Подключите один раз. Занятия появятся в отдельном календаре, а изменения в Google вернутся в ваш план.",
  "Use it from any AI": "Пользуйтесь из любого ИИ",
  "Create a token, pick your AI, copy the setup. Then ask ChatGPT or Claude to move tonight's practice.":
    "Создайте токен, выберите ИИ, скопируйте настройку. Потом попросите ChatGPT или Claude перенести вечернюю практику.",

  // Connections
  "Plug in your world": "Подключите свой мир",
  "Your plan lives in Google Calendar, and any AI you use can read and change it.":
    "Ваш план живёт в Google Календаре, и любой ваш ИИ может его читать и менять.",
  "Google Calendar": "Google Календарь",
  "Not connected": "Не подключён",
  "Connected · synced": "Подключён · синхронизирован",
  "Calendar API is off in Google Cloud": "Calendar API выключен в Google Cloud",
  "Needs attention": "Нужно внимание",
  "One click. Hobby Lifestyle makes its own calendar, called": "Один клик. Hobby Lifestyle создаёт свой календарь под названием",
  ", and keeps it in sync both ways: move or delete an event in Google and your plan follows. It never touches your other calendars.":
    " и синхронизирует его в обе стороны: перенесите или удалите событие в Google — и план подстроится. Другие календари не трогаются.",
  "Google says the Calendar API is switched off for this app. The owner turns it on in Google Cloud Console → APIs & Services → Google Calendar API → Enable. Then press Sync now.":
    "Google сообщает, что Calendar API выключен для этого приложения. Владелец включает его в Google Cloud Console → APIs & Services → Google Calendar API → Enable. Затем нажмите «Синхронизировать».",
  "Google asked to connect again. Press Reconnect.": "Google просит подключиться заново. Нажмите «Переподключить».",
  "Google sign-in is not set up on this server.": "Вход через Google на этом сервере не настроен.",
  "Connect Google Calendar": "Подключить Google Календарь",
  Reconnect: "Переподключить",
  "Sync now": "Синхронизировать",
  Disconnect: "Отключить",
  "Disconnect and remove the calendar": "Отключить и удалить календарь",
  "Disconnect, keep it": "Отключить, календарь оставить",
  "Disconnected and the Hobby Lifestyle calendar was removed": "Отключено, календарь Hobby Lifestyle удалён",
  "Disconnected; the calendar stays in Google": "Отключено; календарь остался в Google",
  "Demo accounts cannot connect a calendar. Create your own account to try it.":
    "Демо-аккаунт не может подключить календарь. Создайте свой аккаунт, чтобы попробовать.",
  "Google Calendar connected": "Google Календарь подключён",
  "Your sessions are being added now.": "Ваши занятия уже добавляются.",
  "Your AI, any AI": "Ваш ИИ, любой ИИ",
  "Connect ChatGPT, Claude, Gemini, Cursor or OpenClaw over MCP, or automate with the CLI and API.":
    "Подключите ChatGPT, Claude, Gemini, Cursor или OpenClaw через MCP или автоматизируйте через CLI и API.",
  "1. Create a personal token": "1. Создайте личный токен",
  "2. Add it to your AI": "2. Добавьте его в свой ИИ",
  Create: "Создать",
  "Copy it now: it is shown only once. The setups on the right already include it.":
    "Скопируйте сейчас: он показывается один раз. Настройки справа его уже содержат.",
  Copy: "Копировать",
  Revoke: "Отозвать",
  "Token revoked": "Токен отозван",
  "used {when}": "использован {when}",
  "Tools available: get_overview, list_sessions, move_session, complete_session, skip_session, add_session, create_habit, create_goal.":
    "Доступные инструменты: get_overview, list_sessions, move_session, complete_session, skip_session, add_session, create_habit, create_goal.",
  never: "никогда",
  "just now": "только что",
  Connect: "Подключите",
  "Pick your Google account and allow “calendars made by this app”.": "Выберите аккаунт Google и разрешите «календари, созданные этим приложением».",
  "Sessions appear": "Появляются занятия",
  "Every session lands in the Hobby Lifestyle calendar with its steps and a link to the lesson.":
    "Каждое занятие попадает в календарь Hobby Lifestyle с шагами и ссылкой на урок.",
  "Change it anywhere": "Меняйте где удобно",
  "Drag it in Google or in the app: both stay the same, within minutes.": "Перетащите в Google или в приложении: всё совпадёт за пару минут.",
  "MCP server URL": "Адрес MCP-сервера",
  "Connector URL": "Адрес коннектора",
  "Run this where OpenClaw runs (2026.6 or newer), then check it: the probe lists the Hobby Lifestyle tools.":
    "Выполните это там, где работает OpenClaw (2026.6 или новее), затем проверьте: probe покажет инструменты Hobby Lifestyle.",
  "Then ask your OpenClaw agent “What should I practise tonight?”. Any other stdio MCP client works through mcp-remote.":
    "Затем спросите агента OpenClaw «Что мне практиковать сегодня вечером?». Любой другой stdio-клиент MCP работает через mcp-remote.",
  'Install it once with Node 22+, sign in with your token, then try: today, week, done <id>, move <id> <date> <time>, ask "…".':
    "Установите один раз (Node 22+), войдите с токеном и попробуйте: today, week, done <id>, move <id> <date> <time>, ask \"…\".",
  "Add the server": "Добавьте сервер",
  "Notifications": "Уведомления",
  "Notifications: {n} new": "Уведомления: новых {n}",
  "Mark all read": "Прочитать все",
  "All clear. Nothing needs you right now.": "Всё в порядке. Сейчас ничего не требует внимания.",
  "{title} at {time}": "{title} в {time}",
  "Next: {title}": "Дальше: {title}",
  "Keep your streak alive": "Не прерывайте серию",
  "Practise today to keep your {n}-day streak.": "Позанимайтесь сегодня, чтобы сохранить серию ({n} дн.).",
  "A tick takes a second and keeps the streak going.": "Отметка занимает секунду и поддерживает серию.",
  "Deadline today": "Срок сегодня",
  "Session done": "Занятие выполнено",
  "Habit ticked": "Привычка отмечена",
  "Progress brought over": "Прогресс перенесён",
  "Reward": "Награда",
  "Google Calendar needs you": "Google Календарю нужно ваше внимание",
  "Reconnect it so your sessions stay in sync.": "Подключите его заново, чтобы занятия синхронизировались.",
  "New": "Новое",
  "Looked at your plan": "Посмотрел ваш план",
  "Checked your sessions": "Проверил занятия",
  "Moved a session to {date} {start}": "Перенёс занятие на {date} {start}",
  "Marked a session done": "Отметил занятие выполненным",
  "Skipped a session": "Пропустил занятие",
  "Added “{title}”": "Добавил «{title}»",
  "New habit: {title}": "Новая привычка: {title}",
  "Opening {path}": "Открываю {path}",
  "Starting a live tutorial": "Запускаю живой урок",
  "Allow the microphone to talk to Hobby Lifestyle.": "Разрешите доступ к микрофону, чтобы говорить с Hobby Lifestyle.",
  "Could not understand the recording.": "Не удалось разобрать запись.",
  "Listening…": "Слушаю…",
  "Writing it down…": "Записываю…",
  "Ask or tell me what to do…": "Спросите или скажите, что сделать…",
  "Talk": "Сказать голосом",
  "Stop dictation": "Остановить диктовку",
  "Dictate with your voice": "Продиктовать голосом",
  "Check it": "Проверьте",
  "Other stdio clients": "Другие stdio-клиенты",
  Install: "Установка",
  "Sign in once": "Войдите один раз",
  "Use it": "Пользуйтесь",
  "Settings → Apps & Connectors → Advanced → turn on Developer mode.": "Настройки → Apps & Connectors → Advanced → включите Developer mode.",
  "Create → name it Hobby Lifestyle → paste the URL below → Authentication: none (the token is in the URL).":
    "Create → назовите Hobby Lifestyle → вставьте адрес ниже → Authentication: none (токен уже в адресе).",
  "In a chat, pick Hobby Lifestyle from + → ask “What should I practise tonight?”":
    "В чате выберите Hobby Lifestyle через + → спросите «Что мне практиковать сегодня вечером?»",
  "Claude (web or desktop): Settings → Connectors → Add custom connector → paste the URL.":
    "Claude (веб или приложение): Settings → Connectors → Add custom connector → вставьте адрес.",
  "Claude Code: run the command below in your terminal.": "Claude Code: выполните команду ниже в терминале.",
  "Gemini CLI: add this to ~/.gemini/settings.json, then run gemini and type /mcp.":
    "Gemini CLI: добавьте это в ~/.gemini/settings.json, запустите gemini и введите /mcp.",
  "Cursor → Settings → MCP → Add new global MCP server, paste this into mcp.json.":
    "Cursor → Settings → MCP → Add new global MCP server, вставьте это в mcp.json.",

  // Wizard step titles, days, palette
  "What is the goal?": "Какая цель?",
  "Where are you starting?": "С чего начинаете?",
  "When can you practise?": "Когда вы можете заниматься?",
  Mon: "Пн",
  Tue: "Вт",
  Wed: "Ср",
  Thu: "Чт",
  Fri: "Пт",
  Sat: "Сб",
  Sun: "Вс",
  Tomorrow: "Завтра",
  "This week": "Эта неделя",
  Assistant: "Ассистент",
  "Go to": "Перейти",
  Actions: "Действия",

  // Assistant suggestions (sent as the question, so the reply comes in Russian)
  "What should I focus on today?": "На чём мне сосредоточиться сегодня?",
  "Move my next session to tomorrow evening": "Перенеси следующее занятие на завтрашний вечер",
  "Show me how the calendar works": "Покажи, как работает календарь",
  "Find me a free evening this week": "Найди мне свободный вечер на этой неделе",
  "Skip Saturday's session": "Пропусти субботнее занятие",
  "How am I doing on my goal?": "Как я продвигаюсь к цели?",
  "Make next week a bit harder": "Сделай следующую неделю чуть сложнее",
  "What does the skill board do?": "Зачем нужна доска навыков?",
  "Suggest a tiny daily habit for my hobby": "Предложи маленькую ежедневную привычку для моего хобби",
  "Why do streaks matter?": "Почему серии важны?",
  "How do I use this with ChatGPT or Claude?": "Как пользоваться этим из ChatGPT или Claude?",
  "Show me around the app": "Покажи, что где в приложении",

  // Goals list and community (server pages)
  "What you are learning": "Чему вы учитесь",
  "Every goal has weekly milestones, a skill board and a lesson for every session.": "У каждой цели есть этапы по неделям, доска навыков и урок для каждого занятия.",
  "Past deadline": "Срок прошёл",
  active: "активна",
  archived: "в архиве",
  "{done} of {total} sessions · {weeks} weeks": "{done} из {total} занятий · {weeks} нед.",
  "No goals yet. Tell your coach what you want to learn.": "Целей пока нет. Расскажите тренеру, чему хотите научиться.",
  "Everyone learning something. Turn yourself off the board in Settings.": "Все, кто чему-то учится. Скрыть себя из рейтинга можно в настройках.",
  "(you)": "(вы)",
  "Level {n}": "Уровень {n}",
  "The board is empty. Finish a session to be the first.": "Рейтинг пуст. Завершите занятие, чтобы стать первым.",
};

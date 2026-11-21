"""English and Russian.

The app is written in English. Every piece of text that can appear in
Russian has an entry in RU (English text -> Russian text). Two ways in:

    tr("Today", lang)          in Python (state, toasts, generated plans)
    t("Today")                 in components (see components/ui.py)

Text with {placeholders} is translated first, then formatted, so word order
can differ between languages. tests/test_i18n.py fails when a t("...") or
_t("...") in the code has no Russian entry.
"""

from __future__ import annotations

LANGS = (("en", "English"), ("ru", "Русский"))

DAYS_SHORT = {
    "en": ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"),
    "ru": ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"),
}
DAYS_LONG = {
    "en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
    "ru": ("Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"),
}
MONTHS_SHORT = {
    "en": ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
    # Genitive, as in "14 ноя".
    "ru": ("янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"),
}
MONTHS_LONG = {
    "en": ("January", "February", "March", "April", "May", "June", "July", "August", "September",
           "October", "November", "December"),
    "ru": ("Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь",
           "Октябрь", "Ноябрь", "Декабрь"),
}


def tr(text: str, lang: str) -> str:
    """Translate one English text; unknown text is returned unchanged."""
    if lang != "ru" or not text:
        return text
    return RU.get(text, text)


def plural(n: int, lang: str, en: tuple[str, str], ru: tuple[str, str, str]) -> str:
    """'1 day' / '5 days'; Russian has three forms: 1 день, 2 дня, 5 дней."""
    if lang != "ru":
        return en[0] if n == 1 else en[1]
    if n % 10 == 1 and n % 100 != 11:
        return ru[0]
    if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14):
        return ru[1]
    return ru[2]


def first_lower(text: str) -> str:
    """'Song 2 and faster changes' -> 'song 2 and faster changes' (keeps 'G, C, D')."""
    return text[:1].lower() + text[1:]


# ---------- plan content (researcher catalog, goals, agents) ----------

CONTENT_RU = {
    # Hobbies, levels, fitness, resource kinds
    "Guitar": "Гитара", "Running": "Бег", "Drawing": "Рисование", "Chess": "Шахматы",
    "Beginner": "Новичок", "Intermediate": "Средний", "Advanced": "Продвинутый",
    "Light": "Лёгкий", "Moderate": "Умеренный", "Active": "Активный",
    "Video": "Видео", "Drill": "Упражнение", "Article": "Статья", "App": "Приложение", "Book": "Книга",
    # Goals
    "Play 5 songs on guitar": "Сыграть 5 песен на гитаре",
    "Run 5 km without stopping": "Пробежать 5 км без остановки",
    "Draw a portrait from life": "Нарисовать портрет с натуры",
    "Reach 1200 rating on Lichess": "Рейтинг 1200 на Lichess",
    # Guitar
    "Beginner course, grade 1": "Курс для начинающих, уровень 1",
    "One-minute chord changes": "Смена аккордов за минуту",
    "Chord sheets with strumming patterns": "Аккорды с ритмическими схемами",
    "Metronome and tuner": "Метроном и тюнер",
    "Open chords and clean strumming": "Открытые аккорды и чистый бой",
    "G, C, D and Em ringing clearly, down-strums only.": "G, C, D и Em звучат чисто, только удары вниз.",
    "Song 1 with four chord changes": "Песня 1 с четырьмя сменами аккордов",
    "Change chords on the beat without stopping.": "Меняйте аккорды в долю, без остановок.",
    "Song 2 and faster changes": "Песня 2 и более быстрые смены",
    "One-minute changes drill every session.": "Упражнение «смены за минуту» на каждом занятии.",
    "Strumming pattern D-D-U-U-D-U": "Бой D-D-U-U-D-U",
    "Keep the hand moving, even on missed strings.": "Рука не останавливается, даже если промахнулись по струнам.",
    "Songs 3 and 4 at full tempo": "Песни 3 и 4 в полном темпе",
    "Play along with the recording.": "Играйте вместе с записью.",
    "F chord and song 5": "Аккорд F и песня 5",
    "Small barre first, then the full shape.": "Сначала малое баре, потом полное.",
    "Run-throughs without stopping": "Прогоны без остановок",
    "Mistakes are fine, stopping is not.": "Ошибаться можно, останавливаться нельзя.",
    "Play all songs start to finish": "Все песни от начала до конца",
    "Record a full set and listen back.": "Запишите весь сет и переслушайте.",
    "Chord changes": "Смена аккордов",
    "Two-minute changes on the hardest pair, then {milestone}.":
        "Две минуты смен на самой трудной паре, затем: {milestone}.",
    "Song practice": "Работа над песней",
    "Section by section: {milestone}.": "По частям: {milestone}.",
    "Strumming with metronome": "Бой под метроном",
    "Metronome at {tempo} bpm, then 10 bpm faster.": "Метроном на {tempo} уд/мин, затем на 10 быстрее.",
    "Play-through": "Прогон",
    "One recorded take. Note the two roughest spots.": "Один записанный дубль. Отметьте два самых слабых места.",
    # Running
    "Couch to 5K plan": "План «С дивана до 5 км»",
    "Easy-pace heart rate guide": "Пульс для лёгкого темпа",
    "Ten-minute mobility routine": "10 минут на подвижность",
    "Interval timer": "Интервальный таймер",
    "Run 1 min, walk 90 s": "Бег 1 мин, шаг 90 с",
    "Six rounds at a pace you can talk at.": "Шесть раундов в темпе, в котором можно говорить.",
    "Run 3 min, walk 90 s": "Бег 3 мин, шаг 90 с",
    "Keep it easy, the walking is part of it.": "Легко: ходьба тоже часть тренировки.",
    "Run 5 min, walk 2 min": "Бег 5 мин, шаг 2 мин",
    "Three rounds, steady breathing.": "Три раунда, ровное дыхание.",
    "Run 8 min twice": "Бег 8 мин дважды",
    "One walk break in the middle.": "Один перерыв на шаг посередине.",
    "Run 20 minutes": "Бег 20 минут",
    "No walk breaks, slow is fine.": "Без шага; медленно — это нормально.",
    "Run 25 minutes": "Бег 25 минут",
    "Add strides at the end.": "В конце добавьте ускорения.",
    "Run 4 km": "Бег 4 км",
    "Hold an even pace.": "Держите ровный темп.",
    "Start slower than you think.": "Начните медленнее, чем хочется.",
    "Easy run": "Лёгкий бег",
    "{milestone}": "{milestone}",
    "Intervals": "Интервалы",
    "Warm up 5 min, then {milestone}": "Разминка 5 мин, затем: {milestone}",
    "Mobility and strength": "Подвижность и сила",
    "Hips, calves and a short plank series.": "Бёдра, икры и короткая серия планок.",
    "Long easy run": "Длинный лёгкий бег",
    "Slightly longer than last week: {milestone}": "Чуть дольше, чем на прошлой неделе: {milestone}",
    # Drawing
    "Lesson 1: lines, ellipses, boxes": "Урок 1: линии, эллипсы, коробки",
    "Figure drawing fundamentals": "Основы рисования фигуры",
    "Timed gesture references": "Референсы для набросков на время",
    "Drawing the Head and Hands": "Рисование головы и рук",
    "Confident lines and ellipses": "Уверенные линии и эллипсы",
    "Ghost each line before drawing it.": "Сначала проведите линию в воздухе, потом рисуйте.",
    "Boxes in two-point perspective": "Коробки в двухточечной перспективе",
    "Twenty boxes, check with extended lines.": "Двадцать коробок, проверка продлёнными линиями.",
    "Light and shadow on simple forms": "Свет и тень на простых формах",
    "Sphere, cylinder, cube with one light.": "Шар, цилиндр и куб при одном источнике света.",
    "Gesture drawing": "Быстрые наброски",
    "30-second poses, capture the line of action.": "Позы по 30 секунд, ловите линию движения.",
    "Proportions of the head": "Пропорции головы",
    "Loomis head from three angles.": "Голова по Лумису с трёх ракурсов.",
    "Hands and simple objects": "Руки и простые предметы",
    "Break shapes down into boxes first.": "Сначала разбейте формы на коробки.",
    "Still life from observation": "Натюрморт с натуры",
    "Three objects, one light source.": "Три предмета, один источник света.",
    "Finished portfolio piece": "Готовая работа для портфолио",
    "Plan, sketch, render, sign.": "План, эскиз, проработка, подпись.",
    "Warm-up lines": "Разминка: линии",
    "Five minutes of lines and ellipses, then {milestone}.": "Пять минут линий и эллипсов, затем: {milestone}.",
    "Study": "Этюд",
    "Observation sketch": "Набросок с натуры",
    "Draw something on your desk, focus on {milestone}.": "Нарисуйте предмет со стола, фокус: {milestone}.",
    "Timed gestures": "Наброски на время",
    "Twenty 30-second poses, then five 2-minute poses.": "Двадцать поз по 30 секунд, затем пять по 2 минуты.",
    # Chess
    "Puzzle training by theme": "Задачи по темам",
    "Opening principles": "Принципы дебюта",
    "Logical Chess: Move by Move": "Логика шахмат: ход за ходом",
    "Endgame practice": "Практика эндшпиля",
    "Centre, develop, castle: no early queen moves.": "Центр, развитие, рокировка: без ранних ходов ферзём.",
    "Forks and pins": "Вилки и связки",
    "Thirty themed puzzles, untimed.": "Тридцать тематических задач без таймера.",
    "King and pawn endgames": "Пешечные эндшпили",
    "Opposition and the square rule.": "Оппозиция и правило квадрата.",
    "Choose one opening as White": "Один дебют за белых",
    "Learn the first six moves and the ideas.": "Выучите первые шесть ходов и их идеи.",
    "Discovered attacks and skewers": "Вскрытые нападения и линейные удары",
    "Themed puzzles, then mixed.": "Тематические задачи, затем смешанные.",
    "Rook endgames": "Ладейные эндшпили",
    "Lucena and Philidor positions.": "Позиции Лусены и Филидора.",
    "Calculation": "Расчёт вариантов",
    "Write down three candidate moves before moving.": "Перед ходом запишите три хода-кандидата.",
    "Rated games with review": "Рейтинговые партии с разбором",
    "Play, then find your biggest mistake.": "Сыграйте и найдите свою главную ошибку.",
    "Tactics puzzles": "Тактические задачи",
    "Twenty puzzles: {milestone}.": "Двадцать задач: {milestone}.",
    "Opening review": "Повторение дебюта",
    "Replay three model games, then {milestone}.": "Разберите три образцовые партии, затем: {milestone}.",
    "Rapid game and review": "Рапид и разбор",
    "One 15+10 game, review it without an engine first.": "Одна партия 15+10, сначала разбор без движка.",
    "Endgame drill": "Отработка эндшпиля",
    # Helpers (agents) and goal checks
    "Found {resources} guides and a learning path of {stages} stages for {level} {hobby}.":
        "Материалов: {resources}. Путь обучения: этапов — {stages} ({hobby}, уровень «{level}»).",
    "Placed {sessions} sessions over {weeks} weeks, about {per_week} a week, only in your free slots.":
        "Занятий: {sessions} за {weeks} нед., примерно {per_week} в неделю, только в свободное время.",
    "Found {people} people learning {hobby} at a similar level.":
        "Людей вашего уровня ({hobby}): {people}.",
    "Describe the goal, for example: Play 5 songs on guitar.":
        "Опишите цель, например: Сыграть 5 песен на гитаре.",
    "Keep the goal under 80 characters.": "Цель должна быть короче 80 символов.",
    "Pick a deadline date.": "Выберите дату дедлайна.",
    "Give yourself at least one week.": "Дайте себе хотя бы неделю.",
    "Pick a deadline within 16 weeks. Split bigger goals into steps.":
        "Выберите срок до 16 недель. Большие цели делите на шаги.",
    "Add at least one free time slot of 15 minutes or more in your profile.":
        "Добавьте в профиле хотя бы одно свободное окно от 15 минут.",
}

# Screen text. Filled from the components; see tests/test_i18n.py.
UI_RU: dict[str, str] = {
    # Navigation and common words
    "Today": "Сегодня", "Tomorrow": "Завтра", "Yesterday": "Вчера",
    "Plan": "План", "Community": "Сообщество", "Scores": "Очки", "Profile": "Профиль", "Plans": "Тарифы",
    "Mon": "Пн", "Tue": "Вт", "Wed": "Ср", "Thu": "Чт", "Fri": "Пт", "Sat": "Сб", "Sun": "Вс",
    "min": "мин", "pts": "очк.", "due": "до", "month": "мес.", "you": "вы", "W": "Н",
    "Done": "Готово", "Done.": "Готово.", "Undo": "Отменить", "Skip": "Пропустить", "Skipped": "Пропущено",
    "Planned": "В плане", "Restore": "Вернуть", "Back": "Назад", "Next": "Далее", "Continue": "Продолжить",
    "Close": "Закрыть", "Send": "Отправить", "Message": "Сообщение", "Remove": "Удалить", "Add": "Добавить",
    "Move": "Перенести", "Move to": "Перенести на", "Session": "Занятие", "Sessions": "Занятий",
    "Weeks": "Недель", "Week": "Неделя", "Month": "Месяц", "Reminders": "Напоминания", "Rest": "Отдых",
    "Past": "Прошла", "This week": "Эта неделя", "Language": "Язык", "Speak": "Сказать голосом",
    "Listening...": "Слушаю...", "Hobby": "Хобби", "Level": "Уровень", "Day": "День", "From": "С", "To": "До",
    "All hobbies": "Все хобби", "All levels": "Все уровни", "Basic": "Базовый", "Everything": "Всё включено",
    "Researcher": "Исследователь", "Planner": "Планировщик", "Connector": "Связной",
    "Free time": "Свободное время", "Fitness": "Физподготовка", "Skills": "Навыки",
    "Session length": "Длина занятия",
    # Top bar and streak
    "Daily streak": "Серия дней",
    "Daily streak: finish at least one thing every day.": "Серия дней: выполняйте хотя бы одно дело каждый день.",
    "+{points} points. Streak: {days} {label}.": "+{points} очк. Серия: {days} {label}.",
    "+{points} points. {title} done.": "+{points} очк. «{title}» — готово.",
    "Goal reached: {goal}. +{points} points.": "Цель достигнута: {goal}. +{points} очк.",
    # Today
    "To do today": "На сегодня",
    "Today counts. Your streak is safe.": "Сегодня засчитано. Серия в безопасности.",
    "Finish one thing today to keep your streak.": "Сделайте сегодня одно дело, чтобы сохранить серию.",
    "Ask your Hobby Assistant": "Спросите Hobby-ассистента",
    "Tips, motivation, or change your plan by voice": "Советы, мотивация или изменения плана голосом",
    "Daily practice": "Ежедневная практика", "Any day": "Любой день",
    "Ten minutes of anything for your hobby. Keeps the streak on rest days.":
        "Десять минут на ваше хобби. Сохраняет серию в дни отдыха.",
    "Your goal": "Ваша цель", "Next up": "Дальше",
    "That session no longer exists.": "Этого занятия больше нет.",
    "Skipped {title}.": "Пропущено: {title}.",
    # Session sheet
    "Next free slot": "Ближайшее окно", "Add to Google Calendar": "В Google Календарь",
    "Choose a free slot": "Выберите свободное окно",
    "No free slots in the next two weeks. Add one in Profile.":
        "Свободных окон на две недели нет. Добавьте их в профиле.",
    "Only your free time slots are offered.": "Предлагаются только ваши свободные окна.",
    "Choose a new time first.": "Сначала выберите новое время.",
    "Moved to {day} at {time}.": "Перенесено: {day}, {time}.",
    "No free slot in the next two weeks. Add one in Profile.":
        "Свободных окон на две недели нет. Добавьте их в профиле.",
    # Plan
    "Training plan": "План тренировок", "New goal": "Новая цель",
    "Previous week": "Предыдущая неделя", "Next week": "Следующая неделя",
    "Previous month": "Предыдущий месяц", "Next month": "Следующий месяц",
    "Tap a session to move or skip it.": "Нажмите на занятие, чтобы перенести или пропустить.",
    "Tap a day to open its week.": "Нажмите на день, чтобы открыть его неделю.",
    "Week {week} of {weeks}": "Неделя {week} из {weeks}", "Outside the plan": "Вне плана",
    "Notify": "Напомнить",
    "Each reminder arrives 15 minutes before the session. Next 7 days:":
        "Напоминание приходит за 15 минут до занятия. Ближайшие 7 дней:",
    "No upcoming sessions": "Ближайших занятий нет",
    "Reminders appear here for the next 7 days.": "Здесь появятся напоминания на 7 дней вперёд.",
    "Google Calendar": "Google Календарь",
    "Download the plan, then in Google Calendar open Settings, Import, and choose the file. "
    "Each session can also be added on its own.":
        "Скачайте план, затем в Google Календаре откройте «Настройки» → «Импорт» и выберите файл. "
        "Каждое занятие можно добавить и отдельно.",
    "Add plan to Google Calendar": "Добавить план в Google Календарь",
    "No upcoming sessions to export.": "Нет ближайших занятий для экспорта.",
    "Plan saved. In Google Calendar: Settings, Import, choose the file.":
        "План сохранён. В Google Календаре: «Настройки» → «Импорт», выберите файл.",
    "Weekly milestones": "Цели по неделям", "How this plan was built": "Как построен план",
    "Guides and resources": "Материалы и гайды", "Sessions in your timetable": "Занятия в вашем расписании",
    "People at your level": "Люди вашего уровня", "Only in your free time.": "Только в свободное время.",
    "Edit free time": "Изменить свободное время", "Open community": "Открыть сообщество",
    # Goal
    "Skill goal planner": "Планировщик целей", "Learn a new hobby": "Освойте новое хобби",
    "Set a target and a deadline. We fit the training into your free time.":
        "Задайте цель и срок. Мы впишем тренировки в ваше свободное время.",
    "Target": "Цель", "Use example": "Пример",
    "Something you can check, like a number of songs or a distance.":
        "То, что можно проверить: число песен или дистанцию.",
    "Current level": "Текущий уровень", "Deadline": "Срок",
    "Between 1 and 16 weeks from today.": "От 1 до 16 недель от сегодня.",
    "Build my plan": "Построить план", "Building your plan...": "Строим план...",
    "Your helpers": "Ваши помощники", "Plan ready:": "План готов:", "See the timetable": "Открыть расписание",
    "Your {weeks}-week plan is ready.": "План на {weeks} нед. готов.",
    # Community
    "Hobby chatrooms": "Чаты по хобби", "Members": "Участников", "No messages yet": "Сообщений пока нет",
    "Say hi and share what you are practising this week.":
        "Поздоровайтесь и расскажите, что практикуете на этой неделе.",
    "Message the room": "Сообщение в чат", "Characters left": "Осталось символов",
    "Requested": "Запрос отправлен", "Connect": "Связаться", "Nobody yet": "Пока никого",
    "We will suggest people as they join.": "Мы предложим людей, когда они присоединятся.",
    "Others see your name, level and points, never your timetable.":
        "Другие видят имя, уровень и очки, но не ваше расписание.",
    "Write a message first.": "Сначала напишите сообщение.",
    "Keep it under {count} characters.": "Не длиннее {count} символов.",
    "Request sent to {name}.": "Запрос отправлен: {name}.",
    # Scores
    "Hobby tracker": "Трекер хобби", "Total points": "Всего очков", "Sessions done": "Занятий выполнено",
    "this goal": "по этой цели", "Goals reached": "Целей достигнуто", "How points work": "Как начисляются очки",
    "Completed session": "Выполненное занятие", "10 points, plus 1 for every 5 minutes": "10 очков и ещё 1 за каждые 5 минут",
    "5 points for 10 minutes on any day": "5 очков за 10 минут в любой день",
    "Goal reached": "Цель достигнута", "150 points": "150 очков",
    "Days in a row with at least one thing done. A day with nothing done starts it again.":
        "Дни подряд, когда сделано хотя бы одно дело. День без дел обнуляет серию.",
    "Leaderboard": "Рейтинг", "No one here yet": "Здесь пока никого",
    "Try another hobby or level.": "Попробуйте другое хобби или уровень.",
    "You are hidden from leaderboards.": "Вы скрыты из рейтингов.", "Change in Profile": "Изменить в профиле",
    # Profile and onboarding
    "Weekly timetable": "Расписание на неделю",
    "When are you free to practise? The planner only uses these slots.":
        "Когда вы свободны? Планировщик использует только эти окна.",
    "No free time yet": "Свободного времени пока нет", "Add your first slot below.": "Добавьте первое окно ниже.",
    "Add free slot": "Добавить окно", "Free minutes a week": "Свободных минут в неделю",
    "Fitness level": "Уровень подготовки",
    "Little regular exercise right now.": "Сейчас почти нет регулярных нагрузок.",
    "Active a few times a week.": "Активность несколько раз в неделю.",
    "Training most days.": "Тренировки почти каждый день.",
    "Used to pace active hobbies like running.": "Нужно, чтобы дозировать нагрузку, например в беге.",
    "Skills you already have": "Что вы уже умеете", "Barre chords, 5 km run, ...": "Баре, бег 5 км, ...",
    "New skill": "Новый навык", "Preferred session length": "Длина занятия",
    "Shorter slots keep their own length.": "Короткие окна сохраняют свою длину.",
    "Privacy": "Приватность", "Show me on leaderboards": "Показывать меня в рейтингах",
    "Name, level, points and streak.": "Имя, уровень, очки и серия.",
    "Your timetable, plan and reminders are only visible to you.":
        "Ваше расписание, план и напоминания видите только вы.",
    "Run setup": "Настройка", "Subscription": "Подписка", "Compare plans": "Сравнить тарифы",
    "Replay the quick tour": "Пройти краткий тур снова",
    "Save and set a goal": "Сохранить и задать цель", "Step {step} of {total}": "Шаг {step} из {total}",
    "Pick a start and an end time.": "Выберите начало и конец.",
    "A slot needs at least 15 minutes, ending after it starts.": "Окно — минимум 15 минут, конец позже начала.",
    "Overlaps your {day} {start}-{end} slot.": "Пересекается с окном {day} {start}-{end}.",
    "Added {day} {start}-{end}.": "Добавлено: {day} {start}-{end}.",
    "You appear on leaderboards again.": "Вы снова в рейтингах.",
    "Type a skill, for example: Barre chords.": "Введите навык, например: баре.",
    "Keep it under 40 characters.": "Не длиннее 40 символов.", "Already on your list.": "Уже в списке.",
    "Add at least one free slot so the planner has time to use.":
        "Добавьте хотя бы одно окно, чтобы планировщику было что использовать.",
    "Profile saved. Now set a goal.": "Профиль сохранён. Теперь задайте цель.",
    # Plans
    "Current plan": "Текущий тариф", "Monthly, cancel any time.": "Помесячно, отмена в любой момент.",
    "You are on this plan": "У вас этот тариф", "Choose Basic": "Выбрать «Базовый»",
    "Choose Everything": "Выбрать «Всё включено»", "{plan} is now your plan.": "Теперь у вас тариф «{plan}».",
    "One hobby, planned around your week.": "Одно хобби, спланированное под вашу неделю.",
    "Every hobby, every helper, no limits.": "Все хобби, все помощники, без ограничений.",
    "One active goal with a generated training plan": "Одна активная цель с готовым планом",
    "Week and month timetable views": "Расписание на неделю и месяц",
    "Move, skip and reschedule sessions": "Перенос и пропуск занятий",
    "Session reminders": "Напоминания о занятиях",
    "Points, streaks and the leaderboard for your hobby": "Очки, серии и рейтинг по вашему хобби",
    "Read and post in one hobby chatroom": "Один чат по хобби",
    "Everything in Basic": "Всё из «Базового»", "Unlimited goals, several hobbies at once": "Без лимита целей, несколько хобби сразу",
    "Hobby Assistant with voice": "Hobby-ассистент с голосом",
    "Researcher picks fresh guides each week": "Исследователь подбирает новые материалы каждую неделю",
    "Connector matches you with practice partners": "Связной находит партнёров для практики",
    "All chatrooms and all leaderboards": "Все чаты и все рейтинги",
    # Quick tour
    "Quick tour": "Краткий тур", "Let's start": "Начнём",
    "Welcome to Hobby Lifestyle": "Добро пожаловать в Hobby Lifestyle",
    "Your hobby plan, fitted into your free time. Pick a language to start.":
        "План для вашего хобби, вписанный в свободное время. Выберите язык.",
    "Keep the fire going": "Не дайте огню погаснуть",
    "Finish at least one thing every day: a session or the 10-minute daily practice. Tap Done and your streak grows.":
        "Каждый день делайте хотя бы одно: занятие или 10-минутную практику. Нажмите «Готово» — серия растёт.",
    "Your plan": "Ваш план",
    "Plan shows your week. Tap a session to move or skip it, or add it to Google Calendar.":
        "В «Плане» — ваша неделя. Нажмите на занятие, чтобы перенести, пропустить или добавить в Google Календарь.",
    "Your Hobby Assistant": "Ваш Hobby-ассистент",
    "Ask for a tip, a pep talk or what to practise, or tell it to move a session. Type or use your voice.":
        "Попросите совет, поддержку или план на сегодня, или перенести занятие. Пишите или говорите.",
    # Hobby Assistant
    "Hobby Assistant": "Hobby-ассистент",
    "Ask for a tip, a pep talk or what to practise, or tell it to move a session.":
        "Попросите совет, поддержку или план на сегодня, или перенести занятие.",
    "Ask anything about your hobby": "Спросите что угодно о хобби",
    "What should I practise today?": "Что мне сегодня практиковать?", "Cheer me up": "Подбодри меня",
    "Move today's session to tomorrow": "Перенеси сегодняшнее занятие на завтра",
    "How does the streak work?": "Как работает серия?",
    "Move tonight's session to tomorrow": "Перенеси вечернее занятие на завтра",
    "Skip today": "Пропусти сегодня", "I finished today's session": "Я закончил сегодняшнее занятие",
    "Make sessions 30 minutes": "Сделай занятия по 30 минут",
    "Speech input is not available here. Type your request instead.":
        "Голосовой ввод здесь недоступен. Напишите запрос.",
    "Could not hear that. Try again or type it.": "Не расслышал. Попробуйте ещё раз или напишите.",
    "The assistant could not reach the AI service, so the offline planner answered.":
        "Ассистент не смог связаться с ИИ, поэтому ответил офлайн-планировщик.",
    # Offline assistant replies
    "{title} ({day} {time}, {minutes} min)": "{title} ({day} {time}, {minutes} мин)",
    "Type or say what you want to change, for example: {example}.":
        "Напишите или скажите, что изменить, например: {example}.",
    "Pick a length between 10 and 120 minutes.": "Выберите длину от 10 до 120 минут.",
    "Done. Upcoming sessions are now up to {minutes} minutes, within your free slots.":
        "Готово. Ближайшие занятия теперь до {minutes} мин, в пределах свободных окон.",
    "Reminders are on for all upcoming sessions.": "Напоминания включены для всех ближайших занятий.",
    "Reminders are off for all upcoming sessions.": "Напоминания выключены для всех ближайших занятий.",
    "Nothing planned from today on. Set a new goal to get a fresh plan.":
        "С сегодняшнего дня ничего не запланировано. Задайте новую цель, чтобы получить план.",
    "Next up: {session}. {detail}": "Дальше: {session}. {detail}",
    "There is no planned session left to change.": "Не осталось запланированных занятий.",
    "Nothing left today. Next up: {session}.": "На сегодня ничего не осталось. Дальше: {session}.",
    "Nice work. Marked {title} as done.": "Отлично! «{title}» отмечено как выполненное.",
    "Skipped {session}.": "Пропущено: {session}.",
    "No free slot in the next two weeks. Add one in Profile, then try again.":
        "Свободных окон на две недели нет. Добавьте их в профиле и попробуйте снова.",
    "Moved. {title} is now on {day} {date} at {time}.": "Перенесено. «{title}» теперь в {day}, {date}-го в {time}.",
    "Moved. {missed} has no open slot, so {title} is now on {day} {date} at {time}.":
        "Перенесено. В {missed} нет свободного окна, поэтому «{title}» теперь в {day}, {date}-го в {time}.",
    "I can move, skip or complete sessions, change their length, and switch reminders. Try: {example}.":
        "Я могу переносить, пропускать и отмечать занятия, менять их длину и включать напоминания. "
        "Попробуйте: {example}.",
    # AI planner: live trace on New goal
    "Checker": "Проверка",
    "The Researcher is looking for guides...": "Исследователь ищет материалы...",
    "The Planner ({model}) is writing your plan...": "Планировщик ({model}) составляет план...",
    "The Planner is fixing the plan...": "Планировщик исправляет план...",
    "Checking the plan...": "Проверяем план...",
    "Drafted {sessions} sessions with {model}.": "Черновик от {model}: занятий — {sessions}.",
    "Sent a corrected plan with {sessions} sessions.": "Исправленный план: занятий — {sessions}.",
    "Found {count} problems and sent them back: {list}.": "Нашли проблем: {count}, отправили на исправление: {list}.",
    " and {count} more": " и ещё {count}",
    " (+{count} like it)": " (+{count} таких же)",
    "Passed every check: only free slots, no overlaps, weekly time kept, every week covered.":
        "Все проверки пройдены: только свободные окна, без наложений, недельное время соблюдено, "
        "каждая неделя занята.",
    "Kept {kept} sessions from the best draft and removed {removed} that broke the rules.":
        "Из лучшего черновика оставили занятий: {kept}, убрали нарушающих правила: {removed}.",
    "The AI planner stopped ({reason}), so the built-in planner made the plan.":
        "ИИ-планировщик остановился ({reason}), поэтому план составил встроенный планировщик.",
    "Something went wrong while building the plan. Please try again.":
        "Не получилось составить план. Попробуйте ещё раз.",
    "Built-in planner": "Встроенный планировщик",
    "AI planner": "ИИ-планировщик",
    "1 draft": "1 черновик",
    "{count} drafts": "черновиков: {count}",
    # why the AI planner stopped
    "time limit reached": "вышло время",
    "still had problems after the last draft": "ошибки остались и в последнем черновике",
    "no free slots before the deadline": "до дедлайна нет свободных окон",
    "the model answered without a plan": "модель ответила без плана",
    "the API key was not accepted": "API-ключ не принят",
    "the model is busy or out of credit": "модель занята или закончился баланс",
    "could not reach the model": "нет связи с моделью",
    "the model name was not found": "модель с таким названием не найдена",
    "the model rejected the request": "модель отклонила запрос",
    "the model could not answer": "модель не смогла ответить",
    # what the Checker found (the model reads these in English)
    "Week {week} has no milestone.": "У недели {week} нет этапа.",
    "Week {week} has {count} milestones; give it exactly one.": "У недели {week} этапов: {count}, нужен один.",
    "Milestone week {week} is outside weeks 1 to {weeks}.": "Этап недели {week} вне недель 1–{weeks}.",
    "The milestone for week {week} has no title.": "У этапа недели {week} нет названия.",
    "{slot} is not one of the free slots. Use only the listed slot ids.": "{slot} — не свободное окно.",
    "{slot} is used twice. Use each slot at most once.": "{slot} занято дважды.",
    "{slot} is {minutes} min; sessions need at least {least} min.":
        "{slot}: {minutes} мин, а нужно не меньше {least} мин.",
    "{slot} is {minutes} min but that free slot is only {most} min.":
        "{slot}: {minutes} мин, а окно всего {most} мин.",
    "The session in {slot} has no title.": "У занятия в {slot} нет названия.",
    "The session in {slot} uses an unknown resource; pick one from the list.":
        "Занятие в {slot} ссылается на неизвестный материал.",
    "Week {week} has no sessions; it has free slots, so use at least one.":
        "На неделе {week} нет занятий, хотя есть свободные окна.",
    "Week {week} has {count} sessions; the limit is {limit}.": "На неделе {week} занятий: {count}, лимит — {limit}.",
    "Week {week} adds up to {total} min; the weekly budget is {limit} min.":
        "Неделя {week}: {total} мин при лимите {limit} мин.",
    "Runs on {first} and {second} are on back-to-back days; leave a rest day between.":
        "Пробежки {first} и {second} идут подряд — нужен день отдыха.",
    "The plan was not valid JSON for submit_plan. Send it again.": "План пришёл в неверном формате.",
}

RU: dict[str, str] = {**CONTENT_RU, **UI_RU}

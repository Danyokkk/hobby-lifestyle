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
    "+{points} points. Streak: {days} {label}.": "+{points} очк. Серия: {days} {label}.",
    "+{points} points. {title} done.": "+{points} очк. «{title}» — готово.",
    "Goal reached: {goal}. +{points} points.": "Цель достигнута: {goal}. +{points} очк.",
    # Today
    "To do today": "На сегодня",
    "Today counts. Your streak is safe.": "Сегодня засчитано. Серия в безопасности.",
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
    "Requested": "Запрос отправлен", "Connect": "Люди",
    "We will suggest people as they join.": "Мы предложим людей, когда они присоединятся.",
    "Others see your name, level and points, never your timetable.":
        "Другие видят имя, уровень и очки, но не ваше расписание.",
    "Write a message first.": "Сначала напишите сообщение.",
    "Keep it under {count} characters.": "Не длиннее {count} символов.",
    "Request sent to {name}.": "Запрос отправлен: {name}.",
    # Scores
    "Hobby tracker": "Трекер хобби", "Total points": "Всего очков", "Sessions done": "Занятий выполнено",
    "this goal": "по этой цели", "Goals reached": "Целей достигнуто", "How points work": "Как начисляются очки",
    "Completed session": "Выполненное занятие",
    "Goal reached": "Цель достигнута",
    "Leaderboard": "Рейтинг", "No one here yet": "Здесь пока никого",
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
    "Your plan": "Ваш план",
    "Your Hobby Assistant": "Ваш Hobby-ассистент",
    "Ask for a tip, a pep talk or what to practise, or tell it to move a session. Type or use your voice.":
        "Попросите совет, поддержку или план на сегодня, или перенести занятие. Пишите или говорите.",
    # Hobby Assistant
    "Hobby Assistant": "Hobby-ассистент",
    "Ask for a tip, a pep talk or what to practise, or tell it to move a session.":
        "Попросите совет, поддержку или план на сегодня, или перенести занятие.",
    "Ask anything about your hobby": "Спросите что угодно о хобби",
    "What should I practise today?": "Что мне сегодня практиковать?", "Cheer me up": "Подбодри меня",
    "Move tonight's session to tomorrow": "Перенеси вечернее занятие на завтра",
    "Skip today": "Пропусти сегодня", "I finished today's session": "Сегодняшнее занятие выполнено",
    "Make sessions 30 minutes": "Сделай занятия по 30 минут",
    "Speech input is not available here. Type your request instead.":
        "Голосовой ввод здесь недоступен. Напишите запрос.",
    "Could not hear that. Try again or type it.": "Не удалось расслышать. Попробуйте ещё раз или напишите.",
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
    "The Planner is writing your plan...": "Планировщик составляет план...",
    "The Planner is fixing the plan...": "Планировщик исправляет план...",
    "Checking the plan...": "Проверяем план...",
    "Wrote a draft with {sessions} sessions.": "Составлен черновик: занятий — {sessions}.",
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
    "the AI gave no plan": "ИИ не прислал план",
    "the API key was not accepted": "API-ключ не принят",
    "the AI service is busy": "ИИ-сервис занят",
    "could not reach the AI service": "нет связи с ИИ-сервисом",
    "the AI service is not set up right": "ИИ-сервис настроен неверно",
    "the AI service turned the request down": "ИИ-сервис отклонил запрос",
    "the AI service could not answer": "ИИ-сервис не смог ответить",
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
    # the streak (Duolingo style)
    "A day runs from 00:00 to 24:00 your time. One finished session or the daily practice counts.":
        "День длится с 00:00 до 24:00 по вашему времени. Засчитывается одно занятие или ежедневная практика.",
    "A few minutes of anything for your hobby. Keeps the streak on rest days.":
        "Несколько минут чего угодно для хобби. Сохраняет серию в дни отдыха.",
    "A freeze saved your streak": "Заморозка спасла серию",
    "A missed day uses one automatically. You get a fresh set every Monday.":
        "Пропущенный день тратит одну заморозку автоматически. Каждый понедельник — новый набор.",
    "Daily practice is already done today.": "Ежедневная практика сегодня уже выполнена.",
    "Daily streak: tap to see your streak calendar": "Серия дней: нажмите, чтобы открыть календарь серии",
    "Day {count} done. Come back tomorrow to keep it going.": "День {count} засчитан. Возвращайтесь завтра, чтобы продолжить.",
    "Days in a row with something done. Missed days use a streak freeze ({freezes} each week); with none left, "
    "it starts again.":
        "Дни подряд, когда что-то сделано. Пропуск тратит заморозку ({freezes} в неделю); если их нет, серия "
        "начинается заново.",
    "Days this month": "Дней в этом месяце",
    "Do one small thing today: a {minutes}-minute practice is enough.":
        "Сделайте сегодня что-то небольшое: хватит практики на {minutes} мин.",
    "Do one thing before midnight:": "Успейте до полуночи:",
    "Frozen": "Заморожено",
    "Frozen this month": "Заморожено в этом месяце",
    "Keep your streak": "Сохраните серию",
    "Longest streak": "Лучшая серия",
    "Missed": "Пропущено",
    "No session today. A {minutes}-minute practice keeps your {count}-day streak.":
        "Сегодня занятий нет. Практика на {minutes} мин сохранит серию ({count} дн.).",
    "Start a new streak": "Начните новую серию",
    "Streak extended": "Серия продлена",
    "Streak freezes": "Заморозки серии",
    "Streak freezes left this week": "Заморозок осталось на этой неделе",
    "That is a real habit now. Few people get this far.": "Это уже настоящая привычка. Так далеко доходят немногие.",
    "This slot is often a struggle": "Это время часто срывается",
    "Today counts": "Сегодня засчитано",
    "Yesterday was covered by a streak freeze. {left} left this week, refilled on Monday.":
        "Вчерашний день закрыла заморозка. На этой неделе осталось: {left}, в понедельник пополнятся.",
    "{count}-day streak!": "Серия {count} дн.!",
    "{title} at {time} keeps your streak alive. You have done this {count} {days} in a row.":
        "«{title}» в {time} сохранит серию. Вы занимаетесь уже {count} {days} подряд.",
    "{title} at {time} tends to slip for you. If today gets busy, the {minutes}-minute practice still keeps your "
    "{count}-day streak.":
        "«{title}» в {time} у вас часто срывается. Если день будет загружен, практика на {minutes} мин всё равно "
        "сохранит серию ({count} дн.).",
    "Finish at least one thing every day: a session or the daily practice. Tap the fire to see your streak calendar. "
    "Two streak freezes each week cover a missed day.":
        "Делайте хотя бы одно дело каждый день: занятие или ежедневную практику. Нажмите на огонь, чтобы открыть "
        "календарь серии. Две заморозки в неделю закрывают пропущенный день.",
    "How do streak freezes work?": "Как работают заморозки серии?",
    # points, levels and the admin
    "A new level every {level} points": "Новый уровень каждые {level} очк.",
    "Admin": "Админ",
    "Admin is switched off": "Админка выключена",
    "Admin password": "Пароль администратора",
    "Admin: scoring rules": "Админ: правила очков",
    "Back to defaults": "Вернуть по умолчанию",
    "Bonus for reaching a goal": "Бонус за достижение цели",
    "Changes apply to everyone on their next page load. Points from the current plan and the daily practice are "
    "counted again with the new values.":
        "Изменения применяются для всех при следующей загрузке страницы. Очки текущего плана и ежедневной практики "
        "пересчитываются по новым значениям.",
    "Daily practice length (min)": "Длина ежедневной практики (мин)",
    "Enter the admin password to change the rules.": "Введите пароль администратора, чтобы изменить правила.",
    "Learning a hobby is slow. Points and the streak make small daily progress visible, so it is easier to keep "
    "going on days when you do not feel it.":
        "Хобби осваивается медленно. Очки и серия делают маленький ежедневный прогресс заметным — так проще "
        "продолжать, даже когда его не чувствуешь.",
    "Levels": "Уровни",
    "Levels to climb, a place on the leaderboard with people at your level, and proof of how far you have come.":
        "Уровни для роста, место в рейтинге среди людей вашего уровня и наглядный путь, который вы прошли.",
    "Lock": "Заблокировать",
    "Lv": "Ур.",
    "Minutes for 1 bonus point": "Минут за 1 бонусное очко",
    "Points and level: open Scores": "Очки и уровень: открыть «Очки»",
    "Points count the practice you actually did: every finished session, every daily practice, every goal.":
        "Очки считают реальную практику: каждое занятие, каждую ежедневную практику, каждую цель.",
    "Points for the daily practice": "Очки за ежедневную практику",
    "Points per level": "Очков на уровень",
    "Points per session": "Очки за занятие",
    "Points, levels and streaks": "Очки, уровни и серии",
    "Rules are back to the defaults.": "Правила сброшены к значениям по умолчанию.",
    "Rules saved. Everyone sees them on their next page load.":
        "Правила сохранены. Все увидят их при следующей загрузке страницы.",
    "Save rules": "Сохранить правила",
    "Scoring rules": "Правила очков",
    "Set ADMIN_PASSWORD in the .env file and restart the app to turn it on.":
        "Укажите ADMIN_PASSWORD в файле .env и перезапустите приложение, чтобы включить её.",
    "Show the leaderboard on Scores": "Показывать рейтинг на странице «Очки»",
    "Streak freezes per week": "Заморозок серии в неделю",
    "The admin sets these numbers for everyone.": "Эти значения задаёт администратор для всех.",
    "Unlock": "Открыть",
    "Unlock the admin page first.": "Сначала откройте админку.",
    "Use whole numbers only.": "Используйте только целые числа.",
    "Warn hours before midnight": "Предупреждать за сколько часов до полуночи",
    "What they are": "Что это",
    "What they give you": "Что они дают",
    "Why we have them": "Зачем они нужны",
    "Wrong password.": "Неверный пароль.",
    # profiles
    "Current": "Текущий",
    "Log in": "Войти",
    "Name": "Имя",
    "City": "Город",
    "Your name": "Ваше имя",
    "Kyiv": "Киев",
    "Keep the name under 28 characters.": "Имя должно быть короче 28 символов.",
    "points to the next level": "очков до следующего уровня",
    "{goal} points": "Очков: {goal}",
    "{practice} points for {practice_minutes} minutes on any day": "Очков: {practice} за {practice_minutes} мин в любой день",
    "{session} points, plus 1 for every {minutes} minutes": "Очков: {session}, плюс 1 за каждые {minutes} мин",
    # Google Calendar both ways
    "Add it once. Every change to your plan shows up there by itself: sessions, reminders and a streak check-in "
    "on rest days.":
        "Добавьте один раз — все изменения плана появятся там сами: занятия, напоминания и отметка серии в дни отдыха.",
    "Apple or Outlook": "Apple или Outlook",
    "Calendar address copied.": "Адрес календаря скопирован.",
    "Calendar synced. Your plan already fits around it.": "Календарь синхронизирован. План уже с ним не пересекается.",
    "Connect it and sessions move out of the way when you are busy. Read only: the app never changes your calendar.":
        "Подключите его — и занятия сами уйдут с занятого времени. Только чтение: приложение не меняет ваш календарь.",
    "Copy address": "Скопировать адрес",
    "Could not read that calendar. Check the address and try again.":
        "Не удалось прочитать календарь. Проверьте адрес и попробуйте ещё раз.",
    "Disconnect": "Отключить",
    "Google Calendar on a computer: Settings, pick your calendar, Integrate calendar, copy the Secret address in "
    "iCal format.":
        "Google Календарь на компьютере: Настройки, выберите календарь, «Интеграция календаря», скопируйте "
        "«Секретный адрес в формате iCal».",
    "Google reads this calendar over the internet, so it starts updating once the app runs at a public address. "
    "Apple Calendar on this computer works now.":
        "Google читает этот календарь через интернет, поэтому обновления начнутся, когда приложение будет доступно по "
        "публичному адресу. Календарь Apple на этом компьютере работает уже сейчас.",
    "Google refreshes subscribed calendars every few hours.": "Google обновляет подписанные календари раз в несколько часов.",
    "Hobby Lifestyle calendar": "Календарь Hobby Lifestyle",
    "On": "Вкл.",
    "Or download the plan once (.ics)": "Или скачать план один раз (.ics)",
    "Paste the secret address in iCal format (it starts with https://).":
        "Вставьте секретный адрес в формате iCal (он начинается с https://).",
    "Plan shows your week. Tap a session to move or skip it. Add the Hobby Lifestyle calendar to Google Calendar "
    "once and it keeps itself up to date.":
        "В «Плане» — ваша неделя. Нажмите на занятие, чтобы перенести или пропустить его. Добавьте календарь "
        "Hobby Lifestyle в Google Календарь один раз — дальше он обновляется сам.",
    "Secret address in iCal format": "Секретный адрес в формате iCal",
    "Stop updating this calendar": "Остановить обновление календаря",
    "Sync now": "Синхронизировать",
    "Synced at {time}. Busy times in the next 4 weeks: {count}.": "Синхронизировано в {time}. Занятых промежутков на 4 недели: {count}.",
    "Syncing...": "Синхронизация...",
    "The Hobby Lifestyle calendar stopped updating. Remove it in Google Calendar.":
        "Календарь Hobby Lifestyle больше не обновляется. Удалите его в Google Календаре.",
    "Where do I find it?": "Где его найти?",
    "Your calendar changed, so sessions moved to free times: {count}.":
        "Календарь изменился, поэтому занятия перенесены на свободное время: {count}.",
    "Your calendar is disconnected.": "Календарь отключён.",
    "Your own calendar": "Ваш календарь",
    # what the assistant learned
    "Clear what it learned": "Очистить изученное",
    "Cleared. The assistant starts learning again from now.": "Очищено. Ассистент начнёт изучать вас заново.",
    "Forget this": "Забыть",
    "Learned from what you finish, skip and move, and from what you tell the assistant. Saved with your account; "
    "clear it any time.":
        "Изучено по тому, что вы выполняете, пропускаете и переносите, и по вашим словам ассистенту. Хранится в вашем "
        "аккаунте, очистить можно в любой момент.",
    "Plan an extra session this week": "Добавь ещё одно занятие на этой неделе",
    "Still learning your rhythm: finish or skip a few sessions and tips will get personal.":
        "Ассистент ещё изучает ваш ритм: выполните или пропустите несколько занятий — и советы станут личными.",
    "What your assistant learned": "Что узнал ассистент",
    "You finish {rate}% of your sessions.": "Вы выполняете {rate}% занятий.",
    "You follow through best in the {part}.": "Лучше всего у вас получается заниматься {part}.",
    "You usually keep your streak around {hour}:00.": "Обычно вы продлеваете серию около {hour}:00.",
    "Your usual session is about {minutes} minutes.": "Обычное занятие у вас — около {minutes} мин.",
    "{day} is your most reliable day.": "{day} — ваш самый надёжный день.",
    "{day} sessions get skipped or moved most often.": "{day}: занятия чаще всего пропускаются или переносятся.",
    "morning": "утром",
    "afternoon": "днём",
    "evening": "вечером",
    "night": "ночью",
    # ---------- accounts ----------
    "Account": "Аккаунт",
    "At least 8 characters, letters and numbers.": "Минимум 8 символов, буквы и цифры.",
    "Cancel": "Отмена",
    "Continue with Google": "Войти через Google",
    "Create account": "Создать аккаунт",
    "Delete": "Удалить",
    "Delete account": "Удалить аккаунт",
    "Delete for good": "Удалить навсегда",
    "Demo account, removed after 7 days": "Демо-аккаунт, удалится через 7 дней",
    "Email": "Почта",
    "Email or password is wrong.": "Неверная почта или пароль.",
    "Google sign-in did not finish. Please try again.": "Вход через Google не завершился. Попробуйте ещё раз.",
    "Keep my progress": "Сохранить прогресс",
    "Learn a new hobby in the time you actually have.": "Осваивайте новое хобби в то время, которое у вас правда есть.",
    "Like it? Keep this progress: add an email and a password.":
        "Нравится? Сохраните прогресс: добавьте почту и пароль.",
    "Log in or sign up": "Вход или регистрация",
    "Password": "Пароль",
    "Profile and settings": "Профиль и настройки",
    "Removes your plan, progress and messages for good.": "Удаляет ваш план, прогресс и сообщения навсегда.",
    "Saved. This is now your account.": "Сохранено. Теперь это ваш аккаунт.",
    "Sign out": "Выйти",
    "Sign up": "Регистрация",
    "That sign-in link expired. Please try again.": "Ссылка для входа устарела. Попробуйте ещё раз.",
    "The demo is a private copy with sample progress. Nothing to sign up for.":
        "Демо — ваша личная копия с примером прогресса. Регистрироваться не нужно.",
    "This account uses Google sign-in.": "Этот аккаунт входит через Google.",
    "Too many tries. Wait 15 minutes and try again.": "Слишком много попыток. Подождите 15 минут и попробуйте снова.",
    "Try the demo": "Попробовать демо",
    "Terms": "Условия",
    "Your account and everything in it was deleted.": "Аккаунт и всё, что в нём было, удалены.",
    "or": "или",
    "Enter a valid email address.": "Введите правильный адрес почты.",
    "Use at least 8 characters for the password.": "Пароль должен быть не короче 8 символов.",
    "Keep the password under 128 characters.": "Пароль должен быть короче 128 символов.",
    "Mix letters with numbers or symbols.": "Добавьте к буквам цифры или символы.",
    "Enter your name.": "Введите имя.",
    "An account with this email already exists. Log in instead.":
        "Аккаунт с этой почтой уже есть. Войдите в него.",
    # ---------- web research ----------
    "The Researcher is searching the web for guides...": "Исследователь ищет материалы в интернете...",
    "Searched the web and proposed {count} guides, videos and drills.":
        "Поискал в интернете и предложил материалов: {count} (статьи, видео, упражнения).",
    "Opened every link: kept {kept} that work, dropped {dropped}.":
        "Открыл каждую ссылку: рабочих оставлено {kept}, убрано {dropped}.",
    "Used {count} checked links found for this goal earlier.":
        "Взял проверенные ссылки, найденные для этой цели раньше: {count}.",
    "Web search gave nothing usable ({reason}), so the built-in list is used.":
        "Поиск в интернете не дал подходящего ({reason}), поэтому взят встроенный список.",
    "no API key": "нет API-ключа",
    "the search took too long": "поиск занял слишком много времени",
    "the search failed": "поиск не удался",
    "no link passed the check": "ни одна ссылка не прошла проверку",
    # ---------- plan health ----------
    "Plan health": "Состояние плана",
    "All good: every session fits your free time and nothing is overdue.":
        "Всё в порядке: занятия в свободном времени, ничего не просрочено.",
    "Fix all": "Исправить всё",
    "Fixed. {count} sessions changed.": "Исправлено. Изменено занятий: {count}.",
    "No free time left to fix that. Add free slots in your profile.":
        "Не осталось свободного времени, чтобы это исправить. Добавьте свободные окна в профиле.",
    "{count} past sessions are still open. Mark what you did as done.":
        "Прошедших занятий без отметки: {count}. Отметьте то, что сделали.",
    "Mark them skipped": "Отметить пропущенными",
    "{count} sessions are outside your free time.": "Занятий вне вашего свободного времени: {count}.",
    "Move into free time": "Перенести в свободное время",
    "{count} sessions clash with busy times in your calendar.":
        "Занятий, которые пересекаются с делами в календаре: {count}.",
    "Move them": "Перенести",
    "{count} days have two sessions.": "Дней с двумя занятиями: {count}.",
    "Spread them out": "Разнести по дням",
    "Week {week} is much heavier than the others ({minutes} min).":
        "Неделя {week} намного тяжелее остальных ({minutes} мин).",
    "Move one session out": "Перенести одно занятие",
    "{count} sessions are at times you usually skip.": "Занятий в то время, которое вы обычно пропускаете: {count}.",
    "Move to better times": "Перенести на удобное время",
    "You finished {done} of {past} sessions so far. At this pace you will do about {percent}% of the plan by the "
    "deadline.":
        "Выполнено {done} из {past} занятий. В таком темпе к сроку вы пройдёте около {percent}% плана.",
    "Add a catch-up session": "Добавить занятие, чтобы догнать",
}

# Google Calendar sync, Connect, the guard, installing the app, the profile card.
SYNC_RU: dict[str, str] = {
    "No matches yet": "Пока нет совпадений",
    "People who share your hobbies show up here as they join. Invite a friend, or add more hobbies in your profile.": "Люди с вашими хобби появятся здесь, когда присоединятся. Пригласите друга или добавьте хобби в профиле.",
    "No one at your level yet. Invite a friend to practise together.": "На вашем уровне пока никого. Пригласите друга заниматься вместе.",
    "Try another hobby or level, or invite friends from Connect.": "Попробуйте другое хобби или уровень или пригласите друзей в разделе «Люди».",
    "Click Integrate calendar and copy the Secret address in iCal format.": "Нажмите «Интеграция календаря» и скопируйте «Закрытый адрес в формате iCal».",
    "Google is not set up on this server yet, so the one-click connect is off. Whoever runs the app turns it on once, in about 5 minutes:": "Google на этом сервере ещё не настроен, поэтому подключение в один клик выключено. Тот, кто запускает приложение, включает его один раз, минут за 5:",
    "iCloud: in Calendar on icloud.com, tap the share icon next to a calendar, turn on Public Calendar, copy the link (webcal:// works too).": "iCloud: в Календаре на icloud.com нажмите значок «Поделиться» рядом с календарём, включите «Публичный календарь» и скопируйте ссылку (webcal:// тоже подходит).",
    "On the left, under Settings for my calendars, click your calendar.": "Слева, в разделе «Настройки моих календарей», нажмите на свой календарь.",
    "Open Google Calendar settings": "Открыть настройки Google Календаря",
    "Outlook or Apple Calendar instead?": "У вас Outlook или Apple Календарь?",
    "Outlook.com: Settings, Calendar, Shared calendars, Publish a calendar, pick Can view all details, Publish, copy the ICS link.": "Outlook.com: Параметры, Календарь, Общие календари, Опубликовать календарь, выберите «Может просматривать все сведения», Опубликовать, скопируйте ссылку ICS.",
    "Paste it here:": "Вставьте его сюда:",
    "That is a link to the Google Calendar page. Copy the Secret address in iCal format instead: it ends in basic.ics.": "Это ссылка на страницу Google Календаря. Скопируйте вместо неё «Закрытый адрес в формате iCal»: он заканчивается на basic.ics.",
    "Until then, a calendar link works for busy times (below).": "А пока занятое время можно взять по ссылке на календарь (ниже).",
    "on a computer (the phone app does not show it)": "на компьютере (в приложении на телефоне этого нет)",
    "A streak freeze saved your streak": "Заморозка сохранила вашу серию",
    "Accept": "Принять",
    "Access removed": "Доступ отозван",
    "Add Hobby Lifestyle to your Home Screen": "Добавьте Hobby Lifestyle на экран «Домой»",
    "Add a friend and you see each other's practice times, so you can keep each other going or practise together.":
        "Добавьте друга: вы будете видеть время занятий друг друга, чтобы поддерживать друг друга или заниматься "
        "вместе.",
    "Add friend": "Добавить в друзья",
    "Add to Home Screen": "На экран «Домой»",
    "Add to Home screen": "Добавить на главный экран",
    "Avatar colour": "Цвет аватара",
    "Calendar": "Календарь",
    "Changes from Google Calendar": "Изменения из Google Календаря",
    "Choose": "Выберите",
    "Connect Google Calendar": "Подключить Google Календарь",
    "Connect calendar": "Подключить календарь",
    "Connect again": "Подключить снова",
    "Connect matches you with people by these. Your plan is for the first one.":
        "По ним «Люди» подбирают вам единомышленников. План составлен для первого.",
    "Connect: friends, invites and a shared practice week": "«Люди»: друзья, приглашения и общая неделя занятий",
    "Day streak": "Дней подряд",
    "Decline": "Отклонить",
    "Find people who share your hobbies, add them as friends and see when you both practise.":
        "Находите людей с теми же хобби, добавляйте в друзья и смотрите, когда вы оба занимаетесь.",
    "Friend": "Друг",
    "Friend requests": "Заявки в друзья",
    "Friends": "Друзья",
    "Friends can see my practice times": "Друзья видят время моих занятий",
    "Google Calendar access was removed. Connect it again.": "Доступ к Google Календарю отозван. Подключите его снова.",
    "Google Calendar connected. Your sessions are on their way there.":
        "Google Календарь подключён. Занятия уже переносятся туда.",
    "Google Calendar did not connect. Please try again.": "Google Календарь не подключился. Попробуйте ещё раз.",
    "Google Calendar is disconnected and the Hobby Lifestyle calendar was removed.":
        "Google Календарь отключён, календарь Hobby Lifestyle удалён.",
    "Google is not set up on this server yet.": "Вход через Google на этом сервере пока не настроен.",
    "Google sign-in also connects Google Calendar, so your sessions sync both ways.":
        "Вход через Google сразу подключает Google Календарь: занятия синхронизируются в обе стороны.",
    "I can only help with your hobbies, your plan and this app. What are you practising this week?":
        "Я помогаю только с хобби, вашим планом и этим приложением. Чем вы занимаетесь на этой неделе?",
    "Install app": "Установить приложение",
    "Install the app": "Установить приложение",
    "Invite a friend": "Пригласить друга",
    "Invite link copied. Send it to a friend.": "Ссылка скопирована. Отправьте её другу.",
    "It opens full screen like an app, works offline and is one tap away.":
        "Открывается на весь экран, как приложение, работает без сети и всегда под рукой.",
    "Keep your progress first (Account), then add friends.":
        "Сначала сохраните прогресс (Аккаунт), потом добавляйте друзей.",
    "Keep your progress first (Account), then connect Google Calendar.":
        "Сначала сохраните прогресс (Аккаунт), потом подключайте Google Календарь.",
    "Keep your progress first (Account), then invite friends.":
        "Сначала сохраните прогресс (Аккаунт), потом приглашайте друзей.",
    "Menu": "Меню",
    "Move or delete a session there and the plan follows.": "Перенесите или удалите занятие там, и план изменится.",
    "Name, hobbies, level, points and streak. Also suggests you in Connect.":
        "Имя, хобби, уровень, очки и серия. А ещё вас будут предлагать в разделе «Люди».",
    "New here? Run setup: four quick steps and the planner knows when you are free.":
        "Вы здесь впервые? Пройдите настройку: четыре коротких шага, и планировщик узнает, когда вы свободны.",
    "Not now": "Не сейчас",
    "On iOS 26 Share is in the ⋯ menu next to the address.": "В iOS 26 «Поделиться» находится в меню ⋯ рядом с адресом.",
    "Only its own calendar, plus when you are busy (not what). Disconnect any time.":
        "Только свой отдельный календарь и то, когда вы заняты (но не чем). Отключить можно в любой момент.",
    "Open Connect": "Открыть «Люди»",
    "Other calendar apps": "Другие календари",
    "Others see your name, hobbies, level and points, never your timetable.":
        "Другие видят ваше имя, хобби, уровень и очки, но не ваше расписание.",
    "Plan shows your week. Tap a session to move or skip it. Connect Google Calendar once and your sessions "
    "stay in sync both ways.":
        "В «Плане» ваша неделя. Нажмите на занятие, чтобы перенести или пропустить его. Подключите Google Календарь "
        "один раз, и занятия будут синхронизироваться в обе стороны.",
    "Points": "Очки",
    "Practise with me on Hobby Lifestyle": "Занимайся со мной в Hobby Lifestyle",
    "Practise with people like you": "Занимайтесь вместе с единомышленниками",
    "Ranked by the hobbies you share, then by level.": "Сначала по общим хобби, потом по уровню.",
    "Read only. Apple Calendar or Outlook fetch your plan by themselves: sessions, reminders and a streak check-in "
    "on rest days.":
        "Только чтение. Apple Календарь или Outlook сами забирают ваш план: занятия, напоминания и отметку серии "
        "в дни отдыха.",
    "Ready": "Доступна",
    "Remove friend": "Удалить из друзей",
    "Removes your plan, progress, friends and the Google Calendar link for good.":
        "Навсегда удаляет план, прогресс, друзей и связь с Google Календарём.",
    "Rest day": "День отдыха",
    "Same time": "В одно время",
    "Send your link. When they open it and sign in, you are friends right away and see each other's practice week.":
        "Отправьте ссылку. Когда друг откроет её и войдёт, вы сразу станете друзьями и увидите недели занятий "
        "друг друга.",
    "Session titles and times only. Never your free time or notes.":
        "Только названия и время занятий. Свободное время и заметки не видны.",
    "Share": "Поделиться",
    "Share invite link": "Поделиться приглашением",
    "Sorry, I cannot help with that. Ask me about your hobby or your plan.":
        "Извините, с этим я не помогу. Спросите меня о вашем хобби или плане.",
    "Subscribe in another calendar app": "Подписка в другом календаре",
    "Synced at {time}": "Синхронизировано в {time}",
    "Tap": "Нажмите",
    "That person cannot be added.": "Этого человека нельзя добавить.",
    "The calendar feed stopped updating. Remove it from your calendar app.":
        "Календарь больше не обновляется. Удалите его из своего приложения календаря.",
    "The goal text did not pass the safety check, so the built-in planner made the plan.":
        "Текст цели не прошёл проверку безопасности, поэтому план составил встроенный планировщик.",
    "This week with friends": "Эта неделя с друзьями",
    "Two-way Google Calendar sync": "Двусторонняя синхронизация с Google Календарём",
    "Two-way sync with the Hobby Lifestyle calendar in": "Двусторонняя синхронизация с календарём Hobby Lifestyle в",
    "Use initials instead of the photo": "Показывать инициалы вместо фото",
    "Used this week": "Уже использована на этой неделе",
    "Waiting for an answer": "Ждёт ответа",
    "Wants to practise with you": "Хочет заниматься с вами",
    "Will retry in a minute": "Повтор через минуту",
    "You": "Вы",
    "You and {name} are friends now.": "Теперь вы с {name} друзья.",
    "You both do": "Вы оба занимаетесь:",
    "Your hobbies": "Ваши хобби",
    "Your matches": "Подходящие люди",
    "Your sessions go into a Hobby Lifestyle calendar in your Google account and stay in sync both ways. "
    "Sessions also move out of the way when you are busy.":
        "Занятия попадут в календарь Hobby Lifestyle в вашем аккаунте Google и будут синхронизироваться в обе "
        "стороны. А если вы заняты, занятия сами сдвинутся.",
    "Your shared week shows up here": "Здесь появится ваша общая неделя",
    "added: {count}": "добавлено: {count}",
    "at the top right": "вверху справа",
    "in the toolbar": "на панели внизу",
    "moved: {count}": "перенесено: {count}",
    "next to the address": "рядом с адресом",
    "removed: {count}": "удалено: {count}",
}

# The setup guide, avatar picker and other polish.
POLISH_RU: dict[str, str] = {
    "Finish setup to unlock this.": "Завершите настройку, и это откроется.",
    "Let's set you up": "Давайте всё настроим",
    "Step": "Шаг", "of": "из",
    "Your week": "Ваша неделя", "Your goal": "Ваша цель", "Your plan": "Ваш план",
    "Tell us when you are free to practise.": "Скажите, когда вы свободны для занятий.",
    "Pick a hobby, a target and a deadline.": "Выберите хобби, цель и срок.",
    "We fit the training into your week.": "Мы впишем тренировки в вашу неделю.",
    "Add at least one free slot, then press Continue.": "Добавьте хотя бы одно окно и нажмите «Продолжить».",
    "Fill in the goal and press Build my plan.": "Заполните цель и нажмите «Построить план».",
    "Choose an avatar": "Выберите аватар",
    "Upload your own photo, or use one of these instead.": "Загрузите своё фото или выберите один из этих.",
    "Upload a photo": "Загрузить фото", "Saving...": "Сохраняем...", "Shuffle": "Перемешать",
    "Use initials": "Только инициалы", "Avatar": "Аватар", "Avatars": "Аватары", "Change avatar": "Сменить аватар",
    "Save": "Сохранить", "Avatar saved.": "Аватар сохранён.", "Photo saved.": "Фото сохранено.",
    "That file is not a picture we can use. Try a JPG or PNG under 8 MB.":
        "Этот файл не подходит. Попробуйте JPG или PNG до 8 МБ.",
    "Something went wrong while saving the photo. Please try again.":
        "Не удалось сохранить фото. Попробуйте ещё раз.",
    "How your plan is made": "Как составляется план",
    "Four helpers work for you, one after another. It takes about a minute, and you watch each step.":
        "На вас работают четыре помощника, один за другим. Это занимает около минуты, и вы видите каждый шаг.",
    "Finds guides, videos and drills for your hobby and checks that every link opens.":
        "Находит материалы, видео и упражнения для вашего хобби и проверяет, что каждая ссылка открывается.",
    "Writes your week-by-week plan and picks the days and times from the free time you set in Profile.":
        "Пишет план по неделям и выбирает дни и время из свободных окон, которые вы указали в профиле.",
    "Rejects any session that lands outside your free time or on top of another one, and sends it back to be fixed.":
        "Отклоняет занятие, которое выпало за свободное время или наложилось на другое, и отправляет на исправление.",
    "Finds people at your level to practise with (open People to meet them).":
        "Находит людей вашего уровня для совместных занятий (знакомьтесь во вкладке «Люди»).",
    "Your calendar": "Ваш календарь",
    "Then every session is put on your calendar in the app, and into Google Calendar too if you connect it.":
        "Потом каждое занятие попадает в календарь приложения, а если подключить Google Календарь, то и в него.",
    "Your sessions are sent to the Hobby Lifestyle calendar in": "Занятия отправляются в календарь Hobby Lifestyle в",
    "Move one there and the plan follows.": "Перенесите занятие там, и план подстроится.",
    "Want these on your phone's calendar too? Connect Google Calendar and every session is added there.":
        "Хотите видеть их и в календаре телефона? Подключите Google Календарь, и каждое занятие появится там.",
    "Other calendar apps can follow your plan: open Profile, Calendar.":
        "Другие календари тоже могут следовать за планом: откройте профиль, раздел «Календарь».",
    "Dates": "Даты",
    "Each session sits inside a free slot you set in Profile, never on top of another session, and the weekly time "
    "you chose is kept.":
        "Каждое занятие стоит в свободном окне из профиля, не накладывается на другое, а выбранное недельное время "
        "соблюдается.",
    "The first weeks": "Первые недели",
    "The rest of the weeks are in the timetable.": "Остальные недели смотрите в расписании.",
    "Made by the built-in planner and checked by the Checker.":
        "План составил встроенный планировщик, а помощник «Проверка» его проверил.",
    "Written by the AI Planner and checked by the Checker.": "План написал ИИ-планировщик, а помощник «Проверка» его проверил.",
    "Not switched on yet": "Ещё не включено",
    "Google says the Calendar API is not switched on for this app yet, so nothing can be sent to your calendar. "
    "Whoever runs the app turns it on once in Google Cloud (APIs & Services, Library, Google Calendar API, Enable), "
    "then press Sync now.":
        "Google сообщает, что Calendar API для этого приложения ещё не включён, поэтому в ваш календарь ничего не "
        "отправить. Тот, кто запускает приложение, включает его один раз в Google Cloud (APIs & Services, Library, "
        "Google Calendar API, Enable), затем нажмите «Синхронизировать».",
    "Delete goal": "Удалить цель",
    "Delete goal for good": "Удалить цель навсегда",
    "Delete this goal and every session in it? Your points and streak stay.":
        "Удалить цель и все её занятия? Очки и серия сохранятся.",
    "Session deleted.": "Занятие удалено.",
    "Goal deleted. Your points and streak stay.": "Цель удалена. Очки и серия сохранены.",
    "Pick a hobby first.": "Сначала выберите хобби.",
    "Your own": "Своё",
    "Your own hobby": "Своё хобби",
    "Name your hobby, for example Pottery or Piano": "Назовите своё хобби, например гончарное дело или фортепиано",
    "Name your hobby with letters, up to 32 characters.": "Назовите хобби буквами, не длиннее 32 символов.",
    "Change with a new goal": "Сменить через новую цель",
    "Beginner tutorials": "Уроки для начинающих",
    "Overview": "Обзор",
    "Community tips": "Советы сообщества",
    "Basics and setup": "Основы и подготовка",
    "Get what you need and learn the core moves slowly.": "Подготовьте всё нужное и медленно освойте основы.",
    "A daily warm-up": "Ежедневная разминка",
    "Pick a short routine and repeat it every session.": "Выберите короткую разминку и повторяйте её каждое занятие.",
    "First small project": "Первый небольшой проект",
    "Something you can finish in a week, start to end.": "То, что можно закончить за неделю от начала до конца.",
    "One technique at a time": "По одному приёму за раз",
    "Choose the weakest skill and drill only that.": "Выберите самый слабый навык и тренируйте только его.",
    "A bigger project": "Проект побольше",
    "Combine what you learned into one piece of work.": "Соедините всё изученное в одной работе.",
    "Learn from others": "Учитесь у других",
    "Copy one example from someone better and note what differs.":
        "Повторите пример того, кто умеет лучше, и отметьте разницу.",
    "Polish": "Доводка",
    "Go back over your work and fix the two roughest parts.": "Вернитесь к работе и исправьте два самых слабых места.",
    "Show your result": "Покажите результат",
    "Finish, record or share it, and note what to learn next.":
        "Закончите, запишите или покажите результат и решите, что учить дальше.",
    "Warm-up and basics": "Разминка и основы",
    "Ten minutes of warm-up, then {milestone}.": "Десять минут разминки, затем: {milestone}.",
    "Technique drill": "Отработка приёма",
    "One skill, slowly, until it feels easy: {milestone}.": "Один навык, медленно, пока не станет легко: {milestone}.",
    "Project time": "Работа над проектом",
    "Work on your project: {milestone}.": "Работайте над проектом: {milestone}.",
    "Review": "Разбор",
    "Look back at the week: what improved, what to try next.": "Оглянитесь на неделю: что улучшилось и что попробовать дальше.",
    "Pick your level.": "Выберите свой уровень.",
    "Write your own goal": "Напишите свою цель",
    "You pick your hobby and level when you set your goal.": "Хобби и уровень вы выберете, когда поставите цель.",
    "Sessions this month: {count}": "Занятий в этом месяце: {count}",
    "No sessions yet. Build a plan with New goal.": "Занятий пока нет. Составьте план через «Новая цель».",
    "No sessions this month. Your plan runs {first} to {last}: use the arrows.":
        "В этом месяце занятий нет. План идёт с {first} по {last}: листайте стрелками.",
    "Everything else in the app opens as soon as the plan is ready.":
        "Остальное приложение откроется, как только план будет готов.",
    "day streak": "дн. подряд",
    "left": "осталось",
    "Time left today to keep the streak": "Сколько осталось сегодня, чтобы сохранить серию",
    "No sign-up: a private copy with sample progress.": "Без регистрации: личная копия с примером прогресса.",
    "Redo setup": "Пройти настройку заново",
}

RU: dict[str, str] = {**CONTENT_RU, **UI_RU, **SYNC_RU, **POLISH_RU}

/** Ready-made goals to tap in onboarding (the first one is the default when the step is skipped). */
type Idea = { en: string; ru: string };
const IDEAS: Record<string, Idea[]> = {
  Guitar: [
    { en: "Play 5 songs around a campfire", ru: "Сыграть 5 песен у костра" },
    { en: "Change between G, C and D without stopping", ru: "Менять аккорды G, C и D без остановок" },
    { en: "Play my favourite song from start to end", ru: "Сыграть любимую песню от начала до конца" },
  ],
  Running: [
    { en: "Run 5 km without stopping", ru: "Пробежать 5 км без остановки" },
    { en: "Run three times a week for a month", ru: "Бегать три раза в неделю целый месяц" },
    { en: "Finish a 10 km race", ru: "Финишировать на забеге 10 км" },
  ],
  Drawing: [
    { en: "Draw a realistic portrait", ru: "Нарисовать реалистичный портрет" },
    { en: "Fill a sketchbook with daily sketches", ru: "Заполнить скетчбук ежедневными набросками" },
    { en: "Draw people in motion", ru: "Рисовать людей в движении" },
  ],
  Cooking: [
    { en: "Cook 10 new dinners from scratch", ru: "Приготовить 10 новых ужинов с нуля" },
    { en: "Master five sauces", ru: "Освоить пять соусов" },
    { en: "Bake a proper loaf of bread", ru: "Испечь настоящий хлеб" },
  ],
  Piano: [
    { en: "Play a simple piece with both hands", ru: "Сыграть простую пьесу двумя руками" },
    { en: "Read sheet music at a slow tempo", ru: "Читать ноты в медленном темпе" },
    { en: "Play my favourite song by ear", ru: "Подобрать любимую песню на слух" },
  ],
  Photography: [
    { en: "Shoot in manual mode with confidence", ru: "Уверенно снимать в ручном режиме" },
    { en: "Make a 12-photo portfolio", ru: "Собрать портфолио из 12 снимков" },
    { en: "Take sharp photos in low light", ru: "Делать чёткие снимки при слабом свете" },
  ],
  Yoga: [
    { en: "Do a 20-minute flow on my own", ru: "Делать 20-минутный комплекс самостоятельно" },
    { en: "Touch my toes with straight legs", ru: "Достать до пальцев ног с прямыми ногами" },
    { en: "Hold a crow pose for 10 seconds", ru: "Удержать позу ворона 10 секунд" },
  ],
  Languages: [
    { en: "Hold a 10-minute conversation", ru: "Поддержать разговор 10 минут" },
    { en: "Learn the 500 most common words", ru: "Выучить 500 самых частых слов" },
    { en: "Watch a film without subtitles", ru: "Посмотреть фильм без субтитров" },
  ],
  Chess: [
    { en: "Reach 1200 rating online", ru: "Достичь рейтинга 1200 онлайн" },
    { en: "Know two openings by heart", ru: "Знать два дебюта наизусть" },
    { en: "Solve 300 tactics puzzles", ru: "Решить 300 тактических задач" },
  ],
  Pottery: [
    { en: "Throw a bowl on the wheel", ru: "Вытянуть миску на гончарном круге" },
    { en: "Make a set of four mugs", ru: "Сделать набор из четырёх кружек" },
    { en: "Glaze and fire my first pieces", ru: "Покрыть глазурью и обжечь первые работы" },
  ],
};

export function goalIdeas(hobby: string, lang: string): string[] {
  const list = IDEAS[hobby];
  if (list) return list.map((i) => (lang === "ru" ? i.ru : i.en));
  const h = hobby.trim();
  return lang === "ru"
    ? [`Освоить основы: ${h}`, `Заниматься «${h}» три раза в неделю месяц`, `Сделать первый настоящий проект: ${h}`]
    : [`Get comfortable with the basics of ${h.toLowerCase()}`, `Practise ${h.toLowerCase()} three times a week for a month`, `Finish a first real ${h.toLowerCase()} project`];
}

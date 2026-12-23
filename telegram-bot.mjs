import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { pathToFileURL } from "node:url";

function readToken() {
  if (process.env.TELEGRAM_BOT_TOKEN) return process.env.TELEGRAM_BOT_TOKEN.trim();
  for (const path of ["/workspace/.telegram-token", new URL("../.telegram-token", import.meta.url)]) {
    try {
      return readFileSync(path, "utf8").trim();
    } catch {
      /* next */
    }
  }
  return "";
}

const HOME = ["/data", "/home/container", "/tmp"].find((dir) => existsSync(dir)) || "/tmp";
const RESET_PATH = `${HOME}/cikl-bot-reset.json`;
const STATE_PATH = `${HOME}/cikl-bot-users.json`;

function loadReset() {
  try {
    return JSON.parse(readFileSync(RESET_PATH, "utf8"));
  } catch {
    return {};
  }
}

function markReset(chatId) {
  const marks = loadReset();
  marks[String(chatId)] = Date.now();
  writeFileSync(RESET_PATH, JSON.stringify(marks));
}

function takeReset(chatId) {
  const marks = loadReset();
  const key = String(chatId);
  if (!marks[key]) return false;
  delete marks[key];
  writeFileSync(RESET_PATH, JSON.stringify(marks));
  return true;
}
const REPORT_CHAT = -1005912321988;

const NOTES = [
  "Жим — оригинал 70×5×5. Присед и тяга короче: ноги и спина так не восстанавливаются.",
  "Те же проценты, меньше подходов в приседе и тяге.",
  "Тяжёлые тройки. В тяге подходов меньше, чем в жиме.",
  "Двойки. Амплитуда стабильная, без лишних повторов.",
  "Волна. В тяге верх — одиночка, не двойка на 90%.",
  "Разгрузка. Тяга ещё легче жима.",
  "Проходка. Только со страхующим. Техника развалилась — стоп.",
];

const CYCLE = {
  bench: [
    { heavy: [[70, 5, 5]], light: [[60, 8, 3]] },
    { heavy: [[75, 4, 5]], light: [[65, 6, 3]] },
    { heavy: [[80, 3, 6]], light: [[70, 5, 4]] },
    { heavy: [[85, 2, 5]], light: [[75, 4, 5]] },
    { heavy: [[80, 4, 2], [85, 3, 2], [90, 2, 2]], light: [[80, 3, 6]] },
    { light: [[60, 5, 5]] },
    { max: true },
  ],
  squat: [
    { heavy: [[70, 5, 4]], light: [[60, 6, 3]] },
    { heavy: [[75, 4, 4]], light: [[65, 5, 3]] },
    { heavy: [[80, 3, 5]], light: [[70, 4, 3]] },
    { heavy: [[85, 2, 4]], light: [[75, 3, 4]] },
    { heavy: [[80, 3, 2], [85, 2, 2], [90, 1, 2]], light: [[75, 3, 4]] },
    { light: [[55, 5, 4]] },
    { max: true },
  ],
  deadlift: [
    { heavy: [[70, 3, 4]], light: [[55, 5, 3]] },
    { heavy: [[75, 3, 4]], light: [[60, 4, 3]] },
    { heavy: [[80, 2, 4]], light: [[65, 3, 3]] },
    { heavy: [[85, 2, 3]], light: [[70, 3, 3]] },
    { heavy: [[80, 2, 2], [85, 1, 2], [90, 1, 1]], light: [[65, 3, 3]] },
    { light: [[50, 4, 3]] },
    { max: true },
  ],
};

const CUE = {
  squat: "Ниже параллели, колени по носкам, воздух в живот до съёма. Не до отказа.",
  bench: "Лопатки вниз и вместе, гриф на низ груди, пауза, таз на скамье, стопы в пол.",
  deadlift: "Гриф у ног. Сначала ноги, угол спины до колен, потом локаут. Спину не круглить.",
};

const POOLS = {
  squat: [
    ["Присед с паузой 2 сек", "тот же присед, внизу замереть на 2 сек и встать без отбива", 4, 3],
    ["Фронтальный присед", "штанга лежит на ключицах, локти вперёд, корпус почти вертикально", 4, 4],
    ["Присед на ящик", "сел на ящик ниже параллели, пауза, встал без отскока", 4, 3],
    ["Гуд морнинг", "штанга на плечах. Наклон вперёд тазом, колени чуть согнуты, спина прямая. Вес небольшой", 3, 6],
    ["Жим ногами", "в тренажёре, стопы на ширине приседа. Поясницу от спинки не отрывать", 3, 8],
    ["Разгибания ног", "сидя в тренажёре, выпрямить колени и задержать. Дожиг квадрицепса, не основа", 3, 10],
    ["Сгибания ног", "в тренажёре, пятки к ягодицам. Задняя поверхность бедра", 3, 10],
  ],
  bench: [
    ["Скоростной жим", "обычный жим лёгким весом: вниз спокойно, вверх максимально быстро", 5, 3],
    ["Жим 1+2+3", "три жима подряд. Первый — стоп на трети, второй на половине, третий полный", 5, 3],
    ["Жим с паузой", "опустил на грудь, видимая пауза, потом сразу вверх. Без отбива", 4, 3],
    ["Жим узким хватом", "хват уже соревновательного, локти ближе к корпусу. Работает трицепс", 4, 5],
    ["Брусья", "отжимания на брусьях, корпус чуть вперёд. Болит плечо — не делать", 3, 8],
    ["Разгибания на блоке", "стоя у блока, разогнуть локти. Это дожим жима, без рывка", 3, 10],
  ],
  deadlift: [
    ["Тяга с паузой под коленом", "становая, замереть когда гриф у колен, потом дотянуть", 4, 3],
    ["Тяга с дефицитом", "встал на платформу 2–4 см, гриф ниже обычного. Учишь длинный старт", 4, 3],
    ["Румынская тяга", "ноги почти прямые, штанга скользит по бёдрам, таз назад. До пола не опускать", 3, 6],
    ["Тяга в наклоне", "наклон около 45°, тянешь гриф к низу живота и сводишь лопатки", 4, 6],
    ["Гиперэкстензия", "на римском стуле поднимаешь корпус до прямой линии. Вверху не перегибаться", 3, 8],
    ["Подтягивания", "вис на перекладине, подбородок выше неё. Не выходит — резинка или гравитрон", 4, 6],
    ["Тяга с плинтов", "гриф уже на уровне колен, тянешь только верх. Спина не круглится", 4, 3],
  ],
  arms: [
    ["Подъём на бицепс", "штанга на бицепс стоя, спина к стене, без раскачки корпусом", 4, 6],
    ["Молотки", "гантели, ладони смотрят друг на друга, локти прижаты", 3, 8],
    ["Французский жим", "лёжа, опускаешь гриф или гантели ко лбу. Локти не разъезжаются", 3, 8],
    ["Разгибания канатом", "блок, канат вниз. Внизу кисти развернуть в стороны", 3, 10],
  ],
  glutes: [
    ["Болгарские выпады", "задняя нога на лавке, корпус чуть вперёд. Переднее колено по носку", 3, 10],
    ["Зашагивания на тумбу", "шаг на тумбу, толчок пяткой, корпус чуть вперёд. Вторая нога не отталкивается", 3, 10],
    ["Жим ногами", "стопы выше середины платформы, упор в пятку. Поясницу от спинки не отрывать", 3, 12],
    ["Отведение бедра", "в тренажёре или кроссовере в сторону. Задержи, когда нога ушла в сторону", 3, 15],
    ["Мах ногой назад", "у кроссовера, корпус наклонён, нога идёт назад и вверх. Без раскачки", 3, 12],
    ["Сгибания ног", "в тренажёре, пятки к ягодицам. Задняя поверхность бедра", 3, 12],
    ["Выпады назад", "шаг назад, заднее колено к полу. Корпус чуть наклонён", 3, 10],
    ["Обратная гиперэкстензия", "бёдра на подушке, ноги поднимаешь до линии корпуса. Без рывка", 3, 12],
  ],
  chest: [
    ["Жим гантелей на наклонной", "скамья 30°, локти под кистью. Вверху не бить гантели", 3, 10],
    ["Сведение в кроссовере", "свести руки перед собой и задержать. Локти чуть согнуты", 3, 12],
    ["Жим узким хватом", "хват уже обычного, локти ближе к корпусу. Это трицепс, не новый рекорд", 3, 8],
    ["Разгибания на блоке", "локти прижаты, разогнуть и задержать. Читинг корпусом не нужен", 3, 12],
  ],
  back: [
    ["Тяга верхнего блока", "тяни к верху груди, лопатки вниз. Не отклоняйся назад всем телом", 4, 10],
    ["Тяга гантели в наклоне", "опора коленом и рукой, локоть к поясу. Спина не круглится", 3, 10],
    ["Подтягивания", "подбородок выше перекладины. Не выходит — резинка или гравитрон", 4, 6],
    ["Тяга горизонтального блока", "ручка к животу, грудь вперёд, лопатки свести в конце", 3, 12],
  ],
  legs: [
    ["Жим ногами", "стопы на ширине приседа, поясницу от спинки не отрывать", 3, 12],
    ["Разгибания ног", "выпрямить колени и задержать. Это дожиг квадрицепса", 3, 12],
    ["Сгибания ног", "пятки к ягодицам, без рывка. Задняя поверхность бедра", 3, 12],
    ["Выпады", "шаг назад, переднее колено по носку. Корпус чуть наклонён", 3, 10],
  ],
  shoulders: [
    ["Жим гантелей сидя", "спина к спинке, не прогибаться в пояснице. Вес, чтобы осталось 2 повтора", 4, 8],
    ["Махи в стороны", "локти чуть выше кистей, без раскачки. Небольшой вес", 3, 15],
    ["Махи в наклоне", "корпус почти параллелен полу, руки в стороны. Задняя дельта", 3, 15],
    ["Подъём на бицепс", "спина к стене, без раскачки. Вверху задержать", 3, 10],
    ["Французский жим", "лёжа, ко лбу. Локти не разъезжаются", 3, 10],
  ],
};

function weekPlan(week) {
  const bench = CYCLE.bench[week - 1];
  return { max: !!bench.max, heavy: bench.heavy, note: NOTES[week - 1] };
}

function liftRows(lift, week, intensity) {
  const plan = CYCLE[lift][week - 1];
  if (!plan || plan.max) return null;
  return plan[intensity] ?? null;
}

function roundTo(kg, step) {
  const snapped = Math.round(kg / step) * step;
  return Math.round(snapped * 1000) / 1000;
}

function fmt(kg) {
  const rounded = Math.round(kg * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
}

function pctText(pct) {
  return Number.isInteger(pct) ? String(pct) : String(pct).replace(".", ",");
}

function kgOf(oneRm, pct, step) {
  return roundTo((oneRm * pct) / 100, step);
}

function times(n, one, few, many) {
  const n10 = n % 10;
  const n100 = n % 100;
  const word = n10 === 1 && n100 !== 11 ? one : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? few : many;
  return `${n} ${word}`;
}

function setsReps(sets, reps) {
  const repsText = times(reps, "раз", "раза", "раз");
  if (sets === 1) return `1 подход на ${repsText}`;
  return `${times(sets, "подход", "подхода", "подходов")} по ${repsText}`;
}

function workLines(oneRm, step, rows) {
  return rows.map(([pct, reps, sets]) => {
    return `${fmt(kgOf(oneRm, pct, step))} кг — ${setsReps(sets, reps)} (${pctText(pct)}%)`;
  });
}

function warmupLine(oneRm, step, firstPct) {
  const ladder = firstPct >= 85 ? [[40, 5], [55, 3], [70, 2]] : [[40, 6], [50, 5]];
  const bits = ladder
    .filter(([pct]) => pct < firstPct - 3)
    .map(([pct, reps]) => `${fmt(kgOf(oneRm, pct, step))} кг на ${times(reps, "раз", "раза", "раз")}`);
  return `разминка, по одному подходу: ${bits.join(", ")}`;
}

function accReps(week, index) {
  if (week >= 4 && week <= 5) return [6, 8, 5][index % 3];
  if (week === 6 || week === 7) return [12, 15, 10][index % 3];
  return [8, 10, 12][index % 3];
}

function pickAcc(poolName, week, slot, count) {
  const pool = POOLS[poolName];
  const start = (week * 2 + slot) % pool.length;
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const [name, note, fixedSets, fixedReps] = pool[(start + i) % pool.length];
    const sets = fixedSets ?? (week >= 4 && week <= 5 ? 3 : week === 6 ? 2 : 3);
    const reps = fixedReps ?? accReps(week, i);
    lines.push(`— ${name} — ${setsReps(sets, reps)}`, note);
  }
  return lines;
}

function liftBlock(label, lift, intensity, user) {
  const plan = CYCLE[lift]?.[Math.max(0, (user.week || 1) - 1)];
  const rows = !plan || plan.max || intensity === "max" ? null : plan[intensity];
  const lines = [`${label}`];
  if (!rows) return lines;
  const first = rows[0][0];
  lines.push(`Разминка: ${warmupLine(user.oneRm[lift], user.step, first)}`);
  for (const line of workLines(user.oneRm[lift], user.step, rows)) lines.push(line);
  lines.push(CUE[lift]);
  return lines;
}

function projectionText(user) {
  const lifts = [
    ["Присед", "squat"],
    ["Жим", "bench"],
    ["Становая", "deadlift"],
  ];
  const attempts = [
    [90, "первая, должна быть чистой"],
    [100, "вторая, текущий максимум"],
    [102.5, "третья, если вторая прошла легко"],
  ];
  const lines = [
    "Прикидка на проходку. Считается от твоих максимумов, шаг 2,5 кг.",
    "Теория цикла: если на 5-й неделе 90% прошли без развала, третья попытка это 102,5%. Вторую еле встал — третью не бери. Только со страхующим.",
  ];
  if (user.female) lines.push("Женский режим проходку не делает. Ниже цифры обычного цикла.");
  let nowSum = 0;
  let topSum = 0;
  for (const [title, lift] of lifts) {
    const max = user.oneRm[lift];
    const third = kgOf(max, 102.5, user.step);
    nowSum += max;
    topSum += third;
    lines.push("", `${title}, сейчас ${fmt(max)} кг`);
    for (const [pct, name] of attempts) lines.push(`${name}: ${fmt(kgOf(max, pct, user.step))} кг`);
  }
  lines.push("", `Сумма сейчас ${fmt(nowSum)} кг. Если закроешь все третьи — ${fmt(topSum)} кг.`);
  return lines.join("\n");
}

function attemptLines(lift, user) {
  const rows = [
    [50, 5, 1, "разминка"],
    [70, 3, 1, "разминка"],
    [80, 1, 1, "подводка"],
    [90, 1, 1, "первая"],
    [100, 1, 1, "вторая"],
    [102.5, 1, 1, "третья, по самочувствию"],
  ];
  const used = rows;
  return used.map(([pct, reps, sets, name]) => {
    return `${name}: ${fmt(kgOf(user.oneRm[lift], pct, user.step))} кг — ${setsReps(sets, reps)}`;
  });
}

const TZ = "Europe/Moscow";
const WEEKDAY_NAME = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const DAY_BUTTON = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const DEFAULT_DAYS = [1, 3, 5, 0];

function isHasell(user) {
  return String(user?.username || "").toLowerCase() === "hasellz";
}

function useFive(user, week) {
  return week === 2 && isHasell(user) && !user?.bb && !user?.female;
}

function gymDays(user, week) {
  if (useFive(user, week)) return [1, 2, 3, 5, 6];
  const raw = Array.isArray(user?.gymDays) ? user.gymDays.map(Number) : [];
  const unique = [...new Set(raw.filter((day) => day >= 0 && day <= 6))];
  if (unique.length !== 4) return DEFAULT_DAYS.slice();
  return unique.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
}

function daySlot(user, weekday, week) {
  const index = gymDays(user, week).indexOf(weekday);
  return index === -1 ? null : index;
}

function fiveDaySpec(slot, weekday) {
  if (slot == null) return null;
  const name = DAY_BUTTON[weekday] || "";
  return [
    { title: `🦵 ${name} · присед`, blocks: [["Присед, тяжёлый", "squat", "heavy"]], pool: "squat", slot: 1 },
    { title: `💪 ${name} · жим`, blocks: [["Жим лёжа, тяжёлый", "bench", "heavy"]], pool: "bench", slot: 2 },
    { title: `⛓ ${name} · лёгкая тяга`, blocks: [["Становая, лёгкая", "deadlift", "light"]], pool: "deadlift", slot: 3, count: 2 },
    { title: `⛓ ${name} · становая`, blocks: [["Становая, тяжёлая", "deadlift", "heavy"]], pool: "deadlift", slot: 4, count: 2 },
    {
      title: `✋ ${name} · лёгкий присед и жим`,
      blocks: [
        ["Присед, лёгкий", "squat", "light"],
        ["Жим лёжа, лёгкий", "bench", "light"],
      ],
      pool: "arms",
      slot: 5,
      count: 2,
    },
  ][slot] ?? null;
}

function daysKeyboard(selected) {
  const mark = (day) => ({ text: selected.includes(day) ? `${DAY_BUTTON[day]} ✓` : DAY_BUTTON[day], callback_data: `day:${day}` });
  return {
    inline_keyboard: [
      [1, 2, 3, 4].map(mark),
      [5, 6, 0].map(mark),
      [{ text: selected.length === 4 ? "Сохранить" : `Выбрано ${selected.length} из 4`, callback_data: "days:save" }],
    ],
  };
}

function daysText(user, selected) {
  const order = [...selected].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const names = user?.bb
    ? ["грудь", "спина", "ноги", "плечи и руки"]
    : user?.female
      ? ["ноги", "жим", "румынская", "ягодицы"]
      : ["присед и лёгкая тяга", "тяжёлый жим", "становая и лёгкий присед", "лёгкий жим и руки"];
  const lines = order.map((day, index) => `${DAY_BUTTON[day]} — ${names[index]}`);
  return `Отметь 4 дня, когда ходишь в зал.\n\n${lines.join("\n") || "Пока ничего не выбрано."}`;
}
const KEYBOARD = {
  keyboard: [
    [{ text: "⚡️ Сегодня" }, { text: "📅 Неделя" }],
    [{ text: "📊 Отчеты" }, { text: "ℹ️ Информация" }],
    [{ text: "ЖЕНСКИЙ РЕЖИМ" }],
  ],
  resize_keyboard: true,
};

function keyboardFor(chatId) {
  const user = store[String(chatId)];
  const mode = user?.female ? "ЖЕНСКИЙ РЕЖИМ: ВКЛ" : "ЖЕНСКИЙ РЕЖИМ";
  const bb = user?.bb ? "БОДИБИЛДИНГ: ВКЛ" : "БОДИБИЛДИНГ";
  return {
    keyboard: [
      [{ text: "⚡️ Сегодня" }, { text: "📅 Неделя" }],
      [{ text: "📊 Отчеты" }, { text: "ℹ️ Информация" }],
      [{ text: mode }],
      [{ text: bb }],
      [{ text: "ПРИКИДОЧНЫЕ ЦИФРЫ" }],
      [{ text: "НАСТРОЙКА" }, { text: "РЕФЕРАЛКА" }],
    ],
    resize_keyboard: true,
  };
}

const INFO = [
  [
    "Как устроен цикл",
    "7 недель, проценты от твоего 1ПМ. Жим — схема с проходкой. Присед и тяга короче: меньше повторов и подходов, тяга на волне заканчивается одиночкой.",
    "Пн — тяжёлый присед и лёгкая тяга. Ср — тяжёлый жим. Пт — тяжёлая тяга и лёгкий присед. Вс — лёгкий жим и руки.",
    "Неделя 6 — разгрузка. Неделя 7 — проходка только со страхующим.",
    "Колтон: одно тяжёлое занятие на движение, не три тяжёлых приседа в неделю. После базы — пауза, узкий жим, дефицит. Спина и трицепс отдельно. Неделя 6 для восстановления, не для героизма.",
    "Головинский: сначала соревновательное, потом вариация того же движения, изоляция в конце. Не до отказа. Тягу не грузить объёмом жима.",
  ].join("\n\n"),
  [
    "🦵 Присед",
    "Глубина ниже параллели, колени по носкам, воздух в живот до съёма.",
    "Головинский: вторая атака — пауза 2 сек или фронтальный, легче базы.",
    "Колтон: после приседа румынская, жим ногами, сгибания ног. Не отказ на последнем повторе базы.",
    "",
    "💪 Жим",
    "Сарычев: лопатки свести и опустить к ногам ещё до съёма. Локти к корпусу, в широчайшие. Гриф на низ груди, не на шею. Пауза без отбива. Таз не отрывать. Стопы в пол и толкнуть ногами.",
    "Гегемон: пауза — навык, её надо жать отдельно. Если гриф поехал криво, подход закончен, вес не добавлять.",
    "Головинский: скоростной жим и жим 1+2+3. Жим с бруска безэкипировочному почти ничего не даёт.",
    "Суставы важнее лишних 2,5 кг. Недосып и голод копят усталость быстрее, чем неделя процентов.",
    "",
    "⛓ Становая",
    "Кокляев: гриф скользит по ногам, как в шкафу. Старт ногами, угол спины держится, пока гриф не прошёл колени, потом локаут. Со штангой не бороться.",
    "Поясницу не круглить ради веса. Слабый верх — тяга с плинтов. Слабый старт — дефицит и пауза под коленом.",
    "Головинский: гиперэкстензии без переразгиба и подтягивания. Ягодичный мост в программу не ставится.",
  ].join("\n"),
];

function zonedParts(date = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatted.formatToParts(date).map((part) => [part.type, part.value]));
  const weekday = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts.weekday];
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function mondayOf(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekday = utc.getUTCDay();
  const shift = weekday === 0 ? -6 : 1 - weekday;
  utc.setUTCDate(utc.getUTCDate() + shift);
  return utc.toISOString().slice(0, 10);
}

function addDays(dateStr, count) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + count);
  return utc.toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86400000);
}

function programWeek(startMonday, dateStr) {
  const passed = daysBetween(startMonday, dateStr);
  if (passed < 0) return null;
  const week = Math.floor(passed / 7) + 1;
  return week > 7 ? null : week;
}

function sessionSpec(week, slot, weekday) {
  if (slot == null) return null;
  const name = DAY_BUTTON[weekday] || "";
  const plan = weekPlan(week);
  if (plan.max) {
    if (slot !== 0) return null;
    return { max: true, title: `🏆 ${name} · проходка` };
  }
  if (!plan.heavy) {
    const easy = [
      { title: `🦵 ${name} · присед`, blocks: [["Присед, лёгкий", "squat", "light"]], pool: "squat", slot: 1, count: 2 },
      { title: `💪 ${name} · жим`, blocks: [["Жим лёжа, лёгкий", "bench", "light"]], pool: "bench", slot: 2, count: 2 },
      { title: `⛓ ${name} · становая`, blocks: [["Становая, лёгкая", "deadlift", "light"]], pool: "deadlift", slot: 3, count: 2 },
    ];
    return easy[slot] ?? null;
  }
  const days = [
    {
      title: `🦵 ${name} · присед и лёгкая тяга`,
      blocks: [
        ["Присед, тяжёлый", "squat", "heavy"],
        ["Становая, лёгкая", "deadlift", "light"],
      ],
      pool: "squat",
      slot: 1,
    },
    {
      title: `💪 ${name} · жим`,
      blocks: [["Жим лёжа, тяжёлый", "bench", "heavy"]],
      pool: "bench",
      slot: 2,
    },
    {
      title: `⛓ ${name} · становая и лёгкий присед`,
      blocks: [
        ["Становая, тяжёлая", "deadlift", "heavy"],
        ["Присед, лёгкий", "squat", "light"],
      ],
      pool: "deadlift",
      slot: 3,
    },
    {
      title: `✋ ${name} · руки`,
      blocks: [["Жим лёжа, лёгкий", "bench", "light"]],
      pool: "arms",
      slot: 4,
    },
  ];
  return days[slot] ?? null;
}

const FEMALE_MAIN = {
  squat: [
    [65, 10, 3],
    [67.5, 10, 3],
    [70, 8, 4],
    [65, 12, 3],
    [70, 8, 4],
    [55, 10, 2],
    [65, 10, 3],
  ],
  bench: [
    [60, 10, 3],
    [62.5, 10, 3],
    [65, 8, 3],
    [60, 12, 3],
    [65, 8, 4],
    [50, 12, 2],
    [60, 10, 3],
  ],
  rdl: [
    [50, 10, 3],
    [52.5, 10, 3],
    [55, 8, 4],
    [50, 12, 3],
    [55, 8, 4],
    [45, 10, 2],
    [50, 10, 3],
  ],
};

function femaleDay(slot, weekday) {
  if (slot == null) return null;
  const name = DAY_BUTTON[weekday] || "";
  return [
    { title: `${name} · ноги`, kind: "squat", slot: 1, count: 4 },
    { title: `${name} · жим`, kind: "bench", slot: 2, count: 3, arm: true },
    { title: `${name} · румынская`, kind: "rdl", slot: 3, count: 4 },
    { title: `${name} · ягодицы`, kind: "pump", slot: 4, count: 4, arm: true },
  ][slot] ?? null;
}

function renderFemale(user, week, weekday, compact) {
  const spec = femaleDay(daySlot(user, weekday), weekday);
  if (!spec) return null;
  const lines = [];
  if (!compact) {
    lines.push(`Неделя ${week} из 7 · ${WEEKDAY_NAME[weekday]}`, "");
    lines.push("Гипертрофия: повторы, не проходка и не тяжёлые двойки. В запасе оставляй 1–2 раза.");
    lines.push("");
  }
  lines.push(spec.title);
  if (spec.kind !== "pump") {
    const [pct, reps, sets] = FEMALE_MAIN[spec.kind][week - 1];
    const lift = spec.kind === "rdl" ? "deadlift" : spec.kind;
    const label = spec.kind === "squat" ? "Присед" : spec.kind === "bench" ? "Жим лёжа" : "Румынская тяга";
    lines.push("", label);
    lines.push(warmupLine(user.oneRm[lift], user.step, pct));
    const fromDead = spec.kind === "rdl" ? " от максимума становой, это не сама становая" : "";
    lines.push(`${fmt(kgOf(user.oneRm[lift], pct, user.step))} кг — ${setsReps(sets, reps)} (${pctText(pct)}%${fromDead})`);
    if (spec.kind === "rdl") {
      lines.push("Таз назад, гриф скользит по бёдрам, колени мягкие. Внизу растяни ягодицу и заднюю поверхность. С пола не рвать.");
    } else if (spec.kind === "squat") {
      lines.push("Глубина спокойная, без отбива. Это не тяжёлый присед на мало повторов.");
    } else {
      lines.push("Лопатки вместе, без отбива. Не в отказ.");
    }
  }
  const count = week === 6 ? Math.max(2, spec.count - 1) : spec.count;
  lines.push("", "Подсобка");
  lines.push(...pickAcc("glutes", week, spec.slot, count));
  if (spec.arm) {
    const [name, note] = POOLS.arms[(week + spec.slot) % POOLS.arms.length];
    lines.push(`— ${name} — ${setsReps(2, 12)}`, `${note}. Руки коротко, не до отказа.`);
  }
  lines.push("", "Отдых 1,5–2 мин.");
  return lines.join("\n");
}

const BB_MAIN = {
  squat: [
    [60, 10, 4],
    [62.5, 8, 4],
    [65, 8, 4],
    [67.5, 8, 3],
    [65, 10, 4],
    [50, 8, 3],
    [60, 12, 3],
  ],
  bench: [
    [60, 10, 4],
    [62.5, 10, 4],
    [65, 8, 4],
    [67.5, 8, 4],
    [65, 10, 4],
    [50, 10, 3],
    [60, 12, 3],
  ],
  rdl: [
    [50, 10, 3],
    [52.5, 10, 3],
    [55, 8, 4],
    [55, 8, 3],
    [52.5, 10, 3],
    [45, 8, 2],
    [50, 12, 3],
  ],
};

function bodyDay(slot, weekday) {
  if (slot == null) return null;
  const name = DAY_BUTTON[weekday] || "";
  return [
    {
      title: `${name} · грудь`,
      pool: "chest",
      slot: 1,
      count: 3,
      moves: [{ kind: "bench", label: "Жим лёжа", cue: "Лопатки вместе, без отбива. Это объём на грудь, не соревновательный жим." }],
    },
    {
      title: `${name} · спина`,
      pool: "back",
      slot: 2,
      count: 3,
      moves: [{ kind: "rdl", label: "Румынская тяга", note: " от максимума становой, это не сама становая", cue: "Таз назад, гриф по бёдрам. Спина жёсткая, до пола не бросать." }],
    },
    {
      title: `${name} · ноги`,
      pool: "legs",
      slot: 3,
      count: 3,
      moves: [
        { kind: "squat", label: "Присед", cue: "Глубина спокойная, без отбива. В запасе 2 повтора." },
        { kind: "rdl", label: "Румынская тяга", note: " от максимума становой", cue: "Задняя поверхность и ягодицы. Легче, чем присед в этот день." },
      ],
    },
    {
      title: `${name} · плечи и руки`,
      pool: "shoulders",
      slot: 4,
      count: 4,
      moves: [],
    },
  ][slot] ?? null;
}

function renderBody(user, week, weekday, compact) {
  const spec = bodyDay(daySlot(user, weekday), weekday);
  if (!spec) return null;
  const lines = [];
  if (!compact) {
    lines.push(`Неделя ${week} из 7 · ${WEEKDAY_NAME[weekday]}`, "");
    lines.push("Бодибилдинг: сначала база на повторы, потом изоляция. В каждом подходе оставь 1–3 повтора. Неделя 6 легче. Неделя 7 без проходки, потом цикл сначала.");
    lines.push("");
  }
  lines.push(spec.title);
  for (const move of spec.moves) {
    const [pct, reps, sets] = BB_MAIN[move.kind][week - 1];
    const lift = move.kind === "rdl" ? "deadlift" : move.kind;
    lines.push("", move.label);
    lines.push(warmupLine(user.oneRm[lift], user.step, pct));
    lines.push(`${fmt(kgOf(user.oneRm[lift], pct, user.step))} кг — ${setsReps(sets, reps)} (${pctText(pct)}%${move.note || ""})`);
    lines.push(move.cue);
  }
  if (!spec.moves.length) {
    lines.push("", "Базы сегодня нет. Вес в подсобке такой, чтобы последний повтор был тяжёлым, но ещё один чистый раз оставался.");
  }
  const count = week === 6 ? Math.max(2, spec.count - 1) : spec.count;
  lines.push("", "Подсобка");
  lines.push(...pickAcc(spec.pool, week, spec.slot, count));
  lines.push("", "Отдых 1,5–2 мин. Последние повторы медленные, без рывка корпусом.");
  return lines.join("\n");
}

function hasTraining(user, week, weekday) {
  const slot = daySlot(user, weekday, week);
  if (slot == null || !week) return false;
  if (useFive(user, week)) return Boolean(fiveDaySpec(slot, weekday));
  if (user.bb) return true;
  if (user.female) return Boolean(femaleDay(slot, weekday));
  return Boolean(sessionSpec(week, slot, weekday));
}

function renderSession(user, week, weekday, compact = false) {
  if (user.bb) return renderBody(user, week, weekday, compact);
  if (user.female) return renderFemale(user, week, weekday, compact);
  const spec = useFive(user, week) ? fiveDaySpec(daySlot(user, weekday, week), weekday) : sessionSpec(week, daySlot(user, weekday), weekday);
  if (!spec) return null;
  const lines = [];
  if (!compact) {
    lines.push(`📅 Неделя ${week} из 7 · ${WEEKDAY_NAME[weekday]}`, "");
    lines.push("Как читать: 90 кг — 4 подхода по 5 раз. Подход — один заход к штанге. 5 раз — сколько подъёмов в этом заходе. 70% — доля от твоего максимума.");
    if (useFive(user, week)) lines.push("Эта неделя пятидневная: те же проценты, но присед, жим и тяга разнесены по разным дням.");
    lines.push("");
  }
  lines.push(spec.title);
  if (spec.max) {
    lines.push("Три движения. Между ними 5–8 мин. Третью попытку можно пропустить.");
    for (const lift of ["squat", "bench", "deadlift"]) {
      const title = lift === "squat" ? "Присед" : lift === "bench" ? "Жим лёжа" : "Становая";
      lines.push("", title, ...attemptLines(lift, user), CUE[lift]);
    }
    return lines.join("\n");
  }
  for (const [label, lift, intensity] of spec.blocks) {
    const rows = liftRows(lift, week, intensity);
    if (!rows) continue;
    const first = rows[0][0];
    lines.push("", label);
    lines.push(warmupLine(user.oneRm[lift], user.step, first));
    lines.push(...workLines(user.oneRm[lift], user.step, rows));
    lines.push(CUE[lift]);
  }
  const count = spec.count ?? (week >= 4 ? 2 : 3);
  lines.push("", "Подсобка");
  lines.push(...pickAcc(spec.pool, week, spec.slot, count));
  lines.push("", "Отдых между тяжёлыми подходами 3–4 мин. Между лёгкими и подсобкой — 2 мин.");
  return lines.join("\n");
}

function upcoming(user, dateStr, weekday) {
  for (let offset = 1; offset <= 14; offset += 1) {
    const date = addDays(dateStr, offset);
    const nextWeekday = (weekday + offset) % 7;
    const week = programWeek(user.startMonday, date);
    if (!week) {
      if (daysBetween(user.startMonday, date) < 0) continue;
      return null;
    }
    if (hasTraining(user, week, nextWeekday)) return { date, weekday: nextWeekday, week };
  }
  return null;
}

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split("-");
  return `${Number(day)}.${month}.${year}`;
}

function blank() {
  return {
    phase: "squat",
    oneRm: { squat: 0, bench: 0, deadlift: 0 },
    step: 2.5,
    week: 1,
    startMonday: "",
    sent: {},
    reports: [],
    doneNote: false,
    female: false,
    gymDays: [1, 3, 5, 0],
    freeForever: false,
    paidUntil: 0,
    trialUntil: 0,
    trialDates: [],
    referredBy: "",
  };
}

function load() {
  try {
    return JSON.parse(readFileSync(STATE_PATH, "utf8"));
  } catch {
    return {};
  }
}

const store = load();
const dirty = new Set();
let pool;
function getPool() {
  if (!pool) {
    throw new Error("database pool is not ready");
  }
  return pool;
}
async function reloadDb() {
  if (!process.env.DATABASE_URL) return;
  if (!pool) {
    const pg = (await import("pg")).default;
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  }
  const { rows } = await getPool().query("select key, value from bot_state");
  for (const key of Object.keys(store)) delete store[key];
  for (const row of rows) store[row.key] = row.value;
}
async function flushDb() {
  if (!process.env.DATABASE_URL || dirty.size === 0) return;
  const client = getPool();
  for (const key of dirty) {
    await client.query(
      `insert into bot_state (key, value, updated_at) values ($1, $2::jsonb, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, JSON.stringify(store[key] ?? {})],
    );
  }
  dirty.clear();
}
function save(chatId) {
  if (process.env.DATABASE_URL) {
    if (chatId) dirty.add(String(chatId));
    else for (const key of Object.keys(store)) dirty.add(key);
    return;
  }
  const disk = load();
  if (chatId) disk[String(chatId)] = store[String(chatId)];
  else Object.assign(disk, store);
  const tmp = `${STATE_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(disk));
  renameSync(tmp, STATE_PATH);
}
function userOf(chatId) {
  const key = String(chatId);
  if (!store[key]) store[key] = blank();
  return store[key];
}

const ASK = {
  squat: "1/3. Присед. Одноповторный максимум, только число.",
  bench: "2/3. Жим лёжа. Одноповторный максимум, только число.",
  deadlift: "3/3. Становая. Одноповторный максимум, только число.",
};
const STEP = ["squat", "bench", "deadlift"];
const LIFT_NAME = { squat: "Присед", bench: "Жим", deadlift: "Становая" };

function parseNamed(text, user) {
  const t = text.toLowerCase().replace(/ё/g, "е");
  let found = 0;
  const rules = [
    [/присед\w*\s*[:=]?\s*(\d+(?:[.,]\d+)?)/, "squat"],
    [/жим\w*(?:\s+лежа)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)/, "bench"],
    [/(?:станов\w*|тяга|тягу)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/, "deadlift"],
  ];
  for (const [pattern, lift] of rules) {
    const match = t.match(pattern);
    if (!match) continue;
    const value = Number(match[1].replace(",", "."));
    if (value >= 20 && value <= 500) {
      user.oneRm[lift] = value;
      found += 1;
    }
  }
  return found;
}

function ready(user) {
  const rm = user?.oneRm;
  return Boolean(rm) && rm.squat >= 20 && rm.bench >= 20 && rm.deadlift >= 20;
}

function missingPhase(user) {
  if (user.oneRm.squat < 20) return "squat";
  if (user.oneRm.bench < 20) return "bench";
  if (user.oneRm.deadlift < 20) return "deadlift";
  return "ready";
}

const token = readToken();
export const WEBHOOK_SECRET = "cikl-sbd-hook";

async function api(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!data.ok) throw new Error(`${method}: ${data.description ?? response.status}`);
  return data.result;
}

async function reply(chatId, text) {
  await api("sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4000),
    reply_markup: keyboardFor(chatId),
  });
}

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const BILLING_FLAG = `${HOME}/cikl-bot-billing.json`;
const WEEK_ALIGN_FLAG = `${HOME}/cikl-bot-week2.json`;

function hasAccess(user) {
  return Boolean(user?.freeForever) || (typeof user?.paidUntil === "number" && user.paidUntil > Date.now());
}

const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;

function ensureTrial(user) {
  if (hasAccess(user)) return;
  if (!user.trialUntil) user.trialUntil = Date.now() + TRIAL_MS;
  if (!Array.isArray(user.trialDates)) user.trialDates = [];
}

function trialState(user) {
  if (hasAccess(user)) return "full";
  if (!user.trialUntil) return "new";
  if (user.trialUntil <= Date.now()) return "expired";
  if (user.trialDates.length >= 2) return "used";
  return "active";
}

function freeNames() {
  if (!Array.isArray(store.__freeNames)) store.__freeNames = [];
  return store.__freeNames;
}

function markFree(user) {
  const name = String(user?.username || "").replace(/^@/, "").toLowerCase();
  if (name && freeNames().includes(name)) user.freeForever = true;
}

function rememberFree(name) {
  const clean = String(name || "").replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{4,}$/.test(clean)) return;
  const list = freeNames();
  if (!list.includes(clean)) list.push(clean);
  store.__freeNames = list;
  save("__freeNames");
}

function isAdmin(from) {
  if (!from) return false;
  if (from.id === 7792236947) return true;
  return String(from.username || "").toLowerCase() === "hasellz";
}

function grantMonth(user) {
  const base = Math.max(Date.now(), Number(user.paidUntil) || 0);
  user.paidUntil = base + MONTH_MS;
}

function grandfatherExisting() {
  if (existsSync(BILLING_FLAG)) return [];
  const rows = [];
  for (const [id, user] of Object.entries(store)) {
    if (!/^-?\d+$/.test(id) || !user || typeof user !== "object") continue;
    user.freeForever = true;
    save(id);
    const at = user.username ? `@${user.username}` : "";
    rows.push(`${id} ${user.name || ""} ${at}`.trim());
  }
  writeFileSync(BILLING_FLAG, JSON.stringify({ at: new Date().toISOString(), users: rows.length }));
  console.log("grandfathered", rows.length);
  return rows;
}

async function notifyAdmin(text) {
  try {
    await api("sendMessage", { chat_id: 7792236947, text: text.slice(0, 4000) });
  } catch (error) {
    console.error("notify", error instanceof Error ? error.message : "error");
  }
}

async function notifyNewUser(chatId, user) {
  const who = user.name || "без имени";
  const at = user.username ? `@${user.username}` : "без username";
  const status = user.freeForever ? "сейчас в своих, бесплатно" : "в своих нет, дальше только оплата";
  const via = user.referredBy
    ? String(user.referredBy) === "7792236947"
      ? "От тебя"
      : `От ${whoLabel(user.referredBy)}`
    : "Без ссылки";
  await notifyAdmin(`Новый в боте.\n${who}\n${at}\nid: ${chatId}\n${via}\n${status}\n\nУбрать из своих: кик ${chatId}`);
}

function whoLabel(id) {
  const user = store[String(id)];
  if (!user) return String(id);
  const at = user.username ? `@${user.username}` : "";
  return [user.name, at].filter(Boolean).join(" ") || String(id);
}

function refLink(chatId) {
  return `https://t.me/BarankaTrenBot?start=r${chatId}`;
}

function broughtBy(chatId) {
  return Object.entries(store)
    .filter(([id, item]) => /^-?\d+$/.test(id) && String(item?.referredBy) === String(chatId))
    .map(([id]) => id);
}

function ownRefText(chatId) {
  const ids = broughtBy(chatId);
  const lines = [`Твоя ссылка:\n${refLink(chatId)}`, "", `Пришли по ней: ${ids.length}`];
  for (const id of ids) lines.push(`• ${whoLabel(id)}`);
  return lines.join("\n");
}

function applyRef(user, chatId, payload) {
  const match = String(payload || "").match(/^r(\d{5,})$/i);
  if (!match) return false;
  const fromId = match[1];
  if (fromId === String(chatId) || user.referredBy) return false;
  user.referredBy = fromId;
  return true;
}

function referralReport() {
  const people = Object.entries(store).filter(([id, user]) => /^-?\d+$/.test(id) && user && typeof user === "object");
  const groups = new Map();
  for (const [id, user] of people) {
    const parent = user.referredBy ? String(user.referredBy) : "";
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent).push(id);
  }
  const lines = ["Кто от кого", ""];
  const mine = groups.get("7792236947") || [];
  lines.push(`От тебя: ${mine.length}`);
  for (const id of mine) lines.push(`• ${whoLabel(id)}`);
  for (const [parent, ids] of groups) {
    if (!parent || parent === "7792236947") continue;
    lines.push("", `${whoLabel(parent)}: ${ids.length}`);
    for (const id of ids) lines.push(`• ${whoLabel(id)}`);
  }
  const plain = groups.get("") || [];
  lines.push("", `Без ссылки: ${plain.length}`);
  for (const id of plain) lines.push(`• ${whoLabel(id)}`);
  return lines.join("\n");
}

function resolveUserId(token) {
  if (/^-?\d+$/.test(token)) return store[token] ? token : "";
  const name = token.replace(/^@/, "").toLowerCase();
  for (const [id, user] of Object.entries(store)) {
    if (!/^-?\d+$/.test(id)) continue;
    if (String(user?.username || "").toLowerCase() === name) return id;
  }
  return "";
}

const WATCH_UNTIL = Date.parse("2026-12-15T21:50:00Z");

async function announceStart(chatId, user) {
  if (Date.now() >= WATCH_UNTIL) return;
  const row = {
    id: chatId,
    name: user.name || "",
    username: user.username || "",
    squat: user.oneRm?.squat || 0,
    bench: user.oneRm?.bench || 0,
    deadlift: user.oneRm?.deadlift || 0,
    referredBy: user.referredBy || "",
  };
  console.log(`STARTER ${JSON.stringify(row)}`);
}

function paidDate(user) {
  return new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "numeric", month: "long" }).format(new Date(user.paidUntil));
}

async function sendPaywall(chatId, kind = "done") {
  const lead =
    kind === "locked"
      ? "Неделя и прикидка в тесте закрыты. Два дня по кнопке «Сегодня» уже показывают, как ляжет вес под твои максимумы. Весь цикл и попытки на проходке откроются после оплаты."
      : "Два дня позади, а это ещё не цикл. Дальше неделя под твои максимумы, прикидка попыток и все 7 недель без обрыва. Оплата на 30 дней, и программа не останавливается.";
  await api("sendMessage", {
    chat_id: chatId,
    text: `${lead}\n\n200 звёзд или 299₽ картой.`,
    reply_markup: {
      inline_keyboard: [
        [{ text: "200 звёзд", callback_data: "pay_stars" }],
        [{ text: "Картой 299₽", callback_data: "pay_card" }],
      ],
    },
  });
}

async function sendStarsInvoice(chatId) {
  const invoice = {
    chat_id: chatId,
    title: "Доступ на 30 дней",
    description: "Тренировки, отчёты и прикидка. 200 звёзд за месяц.",
    payload: `sub30:${chatId}`,
    currency: "XTR",
    prices: [{ label: "30 дней", amount: 200 }],
  };
  try {
    await api("sendInvoice", invoice);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/provider_token/i.test(message)) throw error;
    await api("sendInvoice", { ...invoice, provider_token: "" });
  }
}

async function onCallback(query) {
  const chatId = query.message?.chat?.id;
  const data = query.data || "";
  if (data.startsWith("day:") || data === "days:save") {
    if (!chatId || query.message?.chat?.type !== "private") return;
    if (!process.env.DATABASE_URL) {
      const fresh = load();
      if (fresh[String(chatId)]) store[String(chatId)] = fresh[String(chatId)];
    }
    const user = userOf(chatId);
    if (!Array.isArray(user.dayPick)) user.dayPick = gymDays(user).slice();
    if (data.startsWith("day:")) {
      const day = Number(data.slice(4));
      if (user.dayPick.includes(day)) user.dayPick = user.dayPick.filter((item) => item !== day);
      else if (user.dayPick.length >= 4) {
        await api("answerCallbackQuery", { callback_query_id: query.id, text: "Нужно ровно 4 дня. Сначала сними лишний.", show_alert: true });
        return;
      } else user.dayPick.push(day);
      save(chatId);
      await api("answerCallbackQuery", { callback_query_id: query.id });
      await api("editMessageText", {
        chat_id: chatId,
        message_id: query.message.message_id,
        text: daysText(user, user.dayPick),
        reply_markup: daysKeyboard(user.dayPick),
      });
      return;
    }
    if (user.dayPick.length !== 4) {
      await api("answerCallbackQuery", { callback_query_id: query.id, text: "Отметь ровно 4 дня.", show_alert: true });
      return;
    }
    user.gymDays = gymDays({ gymDays: user.dayPick });
    delete user.dayPick;
    save(chatId);
    await api("answerCallbackQuery", { callback_query_id: query.id, text: "Дни сохранил" });
    await reply(chatId, `Дни зала: ${daysText(user, user.gymDays).split("\n\n")[1]}`);
    return;
  }
  try {
    await api("answerCallbackQuery", { callback_query_id: query.id });
  } catch {
    /* already answered */
  }
  if (!chatId || query.message?.chat?.type !== "private") return;
  if (query.data === "pay_stars") {
    await sendStarsInvoice(chatId);
    return;
  }
  if (query.data === "pay_card") {
    await api("sendMessage", {
      chat_id: chatId,
      text: `Картой: 299₽ за 30 дней.\nНапиши @hasellz и пришли свой id: ${chatId}\nПосле оплаты доступ откроется.`,
      reply_markup: { inline_keyboard: [[{ text: "Написать @hasellz", url: "https://t.me/hasellz" }]] },
    });
  }
}

async function onPaid(message) {
  const chatId = message.chat.id;
  const user = userOf(chatId);
  grantMonth(user);
  save(chatId);
  await reply(chatId, `Оплата звёздами прошла. Доступ до ${paidDate(user)}. Жми «Неделя».`);
}

async function sendPlain(chatId, text) {
  await api("sendMessage", { chat_id: chatId, text: text.slice(0, 4000) });
}

function ensureStart(user) {
  if (user.startMonday) return;
  const now = zonedParts();
  const thisMonday = mondayOf(now.date);
  const heavyStillAhead = gymDays(user).some((weekday) => {
    const date = addDays(thisMonday, weekday === 0 ? 6 : weekday - 1);
    return date >= now.date;
  });
  user.startMonday = heavyStillAhead ? thisMonday : addDays(thisMonday, 7);
  user.sent = {};
  user.doneNote = false;
}

function enrolledText(user) {
  const now = zonedParts();
  const next = upcoming(user, now.date, now.weekday);
  const lines = [
    `Присед ${fmt(user.oneRm.squat)}, жим ${fmt(user.oneRm.bench)}, становая ${fmt(user.oneRm.deadlift)}.`,
    "Сегодня — этот день. Неделя — только текущая. Отчеты — база в чат. Информация — техника.",
  ];
  const week = programWeek(user.startMonday, now.date);
  if (next && !hasTraining(user, week, now.weekday)) {
    lines.push(`Ближайшая — ${WEEKDAY_NAME[next.weekday]}, ${formatDate(next.date)}.`);
  }
  return lines.join("\n");
}

function weekChunks(user) {
  const now = zonedParts();
  const passed = daysBetween(user.startMonday, now.date);
  if (passed >= 0 && Math.floor(passed / 7) + 1 > 7) {
    return ["7 недель закрыты. Напиши /start для нового цикла."];
  }
  const week = passed < 0 ? 1 : Math.floor(passed / 7) + 1;
  const monday = addDays(user.startMonday, (week - 1) * 7);
  const header = useFive(user, week)
    ? `📅 Неделя ${week} / 7 · 5 дней\nКак читать: 90 кг — 4 подхода по 5 раз. Объём базы тот же, просто разнесён: пн присед, вт жим, ср лёгкая тяга, пт становая, сб лёгкий присед и жим.`
    : user.bb
    ? `Неделя ${week} / 7 · бодибилдинг\nГипертрофия, не проходка. Грудь, спина, ноги, плечи и руки. В подходе запас 1–3 повтора. Неделя 6 легче, седьмая без максимума.`
    : user.female
    ? `Неделя ${week} / 7 · женский режим\nГипертрофия, не пауэрлифтинг. Присед и жим на повторы. Вместо становой — румынская. Дальше ягодицы и ноги, руки коротко.`
    : `📅 Неделя ${week} / 7\nКак читать: 90 кг — 4 подхода по 5 раз. Подход — один заход. 5 раз — подъёмы в заходе. 70% — от твоего максимума.`;
  const blocks = [];
  for (const weekday of gymDays(user, week)) {
    const session = renderSession(user, week, weekday, true);
    if (!session) continue;
    const date = addDays(monday, weekday === 0 ? 6 : weekday - 1);
    blocks.push(`${formatDate(date)}\n${session}`);
  }
  const chunks = [];
  let buf = header;
  for (const block of blocks) {
    const next = `${buf}\n\n${block}`;
    if (next.length > 3800) {
      chunks.push(buf);
      buf = block;
    } else buf = next;
  }
  chunks.push(buf);
  return chunks;
}

function dayReport(user, week, weekday, dateStr) {
  const spec = useFive(user, week) ? fiveDaySpec(daySlot(user, weekday, week), weekday) : sessionSpec(week, daySlot(user, weekday), weekday);
  if (!spec) return null;
  const who = user.name || (user.username ? `@${user.username}` : "Атлет");
  const lines = [who, `Неделя ${week} · ${formatDate(dateStr)} · ${WEEKDAY_NAME[weekday]}`];
  if (spec.max) {
    for (const lift of ["squat", "bench", "deadlift"]) {
      const title = lift === "squat" ? "Присед" : lift === "bench" ? "Жим" : "Становая";
      lines.push("", title);
      for (const line of attemptLines(lift, user)) {
        if (line.startsWith("разминка")) continue;
        lines.push(line);
      }
    }
    return lines.join("\n");
  }
  for (const [label, lift, intensity] of spec.blocks) {
    const rows = liftRows(lift, week, intensity);
    if (!rows) continue;
    lines.push("", label);
    for (const line of workLines(user.oneRm[lift], user.step, rows)) lines.push(line);
  }
  return lines.join("\n");
}

async function sendSession(chatId, user, week, weekday) {
  const text = renderSession(user, week, weekday);
  if (!text) return false;
  await reply(chatId, text);
  return true;
}

async function sendReport(chatId, user, date) {
  const now = zonedParts();
  if (daysBetween(now.date, date) > 0) {
    await reply(chatId, "Эта дата ещё не наступила. Напиши день, когда тренировка уже была.");
    return false;
  }
  user.lastReport = date;
  user.pending = "video";
  save(chatId);
  if (user.pendingClip) {
    await forwardClip(chatId, user, user.pendingClip);
    return true;
  }
  await reply(chatId, `Дата ${formatDate(date)}. Пришли видео техники за этот день. Я перешлю его в чат, там его оценят.`);
  return true;
}

async function forwardClip(chatId, user, messageId) {
  const who = user.name || (user.username ? `@${user.username}` : "Атлет");
  const when = formatDate(user.lastReport);
  const base = { chat_id: REPORT_CHAT, from_chat_id: chatId, message_id: messageId };
  try {
    await api("copyMessage", { ...base, caption: `${who} · ${when}` });
  } catch {
    await api("copyMessage", base);
  }
  user.reports = Array.isArray(user.reports) ? user.reports : [];
  if (!user.reports.includes(user.lastReport)) user.reports.push(user.lastReport);
  user.reported = user.lastReport;
  user.pendingClip = 0;
  save(chatId);
  await reply(chatId, `Видео за ${when} ушло в чат.`);
}

function weekdayOf(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function parseReportDate(raw, today) {
  const text = raw.trim().toLowerCase().replace(/ё/g, "е");
  if (text === "сегодня") return today;
  if (text === "вчера") return addDays(today, -1);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dotted = text.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
  let year;
  let month;
  let day;
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (dotted) {
    day = Number(dotted[1]);
    month = Number(dotted[2]);
    year = dotted[3] ? Number(dotted[3]) : Number(today.slice(0, 4));
    if (year < 100) year += 2000;
  } else return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

async function onText(chatId, text, from) {
  if (!process.env.DATABASE_URL) {
    const fresh = load();
    if (fresh[String(chatId)]) store[String(chatId)] = fresh[String(chatId)];
  }
  const key = String(chatId);
  const isNew = !store[key];
  const user = userOf(chatId);
  if (from) {
    const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
    if (name) user.name = name;
    if (from.username) user.username = from.username;
  }
  markFree(user);
  if (isNew && !isAdmin(from) && !/^\/start/i.test(String(text).trim())) {
    save(chatId);
    await notifyNewUser(chatId, user);
  }
  user.phase = STEP.includes(user.phase) || user.phase === "ready" ? user.phase : missingPhase(user);
  const raw = text.trim();
  const lower = raw
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0F\u200D]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (/^\/start/.test(lower) || lower === "заново") {
    const payload = raw.match(/^\/start(?:@\w+)?\s+(\S+)/i);
    const already = user.phase === "ready" || Number(user.oneRm?.squat) >= 20;
    if (payload && already && lower !== "заново") {
      if (applyRef(user, chatId, payload[1])) {
        save(chatId);
        await notifyNewUser(chatId, user);
      }
      await reply(chatId, "Ты уже в боте. Жми «Сегодня».");
      return;
    }
    const freshUser = blank();
    freshUser.freeForever = Boolean(user.freeForever);
    freshUser.paidUntil = Number(user.paidUntil) || 0;
    freshUser.trialUntil = Number(user.trialUntil) || 0;
    freshUser.trialDates = Array.isArray(user.trialDates) ? user.trialDates.slice() : [];
    freshUser.gymDays = gymDays(user);
    freshUser.referredBy = user.referredBy || "";
    if (from) {
      const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
      if (name) freshUser.name = name;
      if (from.username) freshUser.username = from.username;
    }
    markFree(freshUser);
    if (payload) applyRef(freshUser, chatId, payload[1]);
    store[String(chatId)] = freshUser;
    save(chatId);
    await announceStart(chatId, freshUser);
    if (isNew && !isAdmin(from)) await notifyNewUser(chatId, freshUser);
    const open = hasAccess(freshUser) || isAdmin(from);
    await reply(chatId, open ? `Три максимума по очереди. После третьего сразу пришлю неделю.\n\n${ASK.squat}` : `Три максимума по очереди. Программу открою после оплаты.\n\n${ASK.squat}`);
    return;
  }

  if (lower === "рефералка" || lower === "ссылка") {
    await reply(chatId, ownRefText(chatId));
    if (isAdmin(from)) await reply(chatId, referralReport());
    return;
  }

  const grant = raw.match(/^доступ\s+(-?\d+)$/i);
  if (grant && isAdmin(from)) {
    const id = grant[1];
    const target = userOf(id);
    grantMonth(target);
    save(id);
    await reply(chatId, `Доступ для ${id} открыт до ${paidDate(target)}.`);
    try {
      await reply(id, `Оплата прошла. Доступ до ${paidDate(target)}. Жми «Неделя».`);
    } catch {
      /* user has not started the bot */
    }
    return;
  }

  const own = lower.match(/^свой\s+(@?[a-z0-9_]{4,})$/);
  if (own && isAdmin(from)) {
    const name = own[1].replace(/^@/, "").toLowerCase();
    rememberFree(name);
    const id = resolveUserId(name);
    if (id) {
      store[id].freeForever = true;
      save(id);
      try {
        await reply(id, "Ты в своих. Бот для тебя бесплатный. Жми «Сегодня».");
      } catch {
        /* has not opened the bot */
      }
    }
    await reply(chatId, id ? `В своих: @${name}` : `Запомнил @${name}. Как зайдёт в бота — будет бесплатно.`);
    return;
  }

  const kick = lower.match(/^кик\s+(@?[a-z0-9_]{4,}|\d+)$/);
  if (kick && isAdmin(from)) {
    const id = resolveUserId(kick[1]);
    if (!id) {
      await reply(chatId, "Такого в боте нет. Нужен id из сообщения о новом.");
      return;
    }
    const target = store[id];
    target.freeForever = false;
    const uname = String(target.username || "").toLowerCase();
    if (uname && Array.isArray(store.__freeNames)) {
      store.__freeNames = store.__freeNames.filter((name) => name !== uname);
      save("__freeNames");
    }
    target.paidUntil = 0;
    target.trialUntil = 1;
    target.trialDates = ["used", "used"];
    save(id);
    const at = target.username ? `@${target.username}` : id;
    await reply(chatId, `Убрал из своих: ${at}. Дальше только оплата.`);
    try {
      await sendPaywall(id);
    } catch {
      /* user has not opened the bot */
    }
    return;
  }

  if (!isAdmin(from)) {
    const state = trialState(user);
    if ((state === "expired" || state === "used") && /^(сегодня|неделя|отчеты|информация|прикидочные цифры|женский режим|бодибилдинг|настройка)/.test(lower)) {
      await sendPaywall(chatId, "done");
      return;
    }
    if ((state === "active" || state === "new") && /^(неделя|прикидочные цифры)/.test(lower)) {
      await sendPaywall(chatId, "locked");
      return;
    }
  }

  if (lower === "настройка") {
    user.dayPick = gymDays(user).slice();
    save(chatId);
    await api("sendMessage", {
      chat_id: chatId,
      text: daysText(user, user.dayPick),
      reply_markup: daysKeyboard(user.dayPick),
    });
    return;
  }

  if (lower === "информация") {
    for (const chunk of INFO) await reply(chatId, chunk);
    return;
  }

  if (/^женский режим/.test(lower)) {
    user.female = !user.female;
    if (user.female) user.bb = false;
    user.pending = user.pending === "report" ? "" : user.pending;
    save(chatId);
    await reply(
      chatId,
      user.female
        ? "Женский режим включён. Это гипертрофия, не пауэрлифтинг: присед и жим на повторы, вместо становой румынская, дальше ягодицы и ноги. Руки коротко. Ещё раз на кнопку — выключится."
        : "Женский режим выключен. Снова обычная программа.",
    );
    return;
  }

  if (/^бодибилдинг/.test(lower)) {
    user.bb = !user.bb;
    if (user.bb) user.female = false;
    user.pending = user.pending === "report" ? "" : user.pending;
    save(chatId);
    await reply(
      chatId,
      user.bb
        ? "Бодибилдинг включён. Четыре дня: грудь, спина, ноги, плечи и руки. База остаётся, но на повторы и с запасом 1–3 раза, без проходки. Неделя 6 легче. Ещё раз на кнопку — выключится."
        : "Бодибилдинг выключен. Снова программа на присед, жим и становую.",
    );
    return;
  }

  if (/^прикидочные цифры/.test(lower)) {
    if (!ready(user)) {
      await reply(chatId, `Сначала максимумы.\n${ASK[user.phase] || ASK.squat}`);
      return;
    }
    await reply(chatId, projectionText(user));
    return;
  }

  if (/^(сегодня|неделя|отчеты)$/.test(lower) && !ready(user)) {
    await reply(chatId, `Сначала максимумы.\n${ASK[user.phase] || ASK.squat}`);
    return;
  }

  if (ready(user) && user.phase !== "ready") user.phase = "ready";

  if (ready(user) && lower === "сегодня") {
    if (user.pending === "report") {
      try {
        await sendReport(chatId, user, zonedParts().date);
      } catch (error) {
        console.error("report", error instanceof Error ? error.message : "error");
        await reply(chatId, "Не отправилось. Бот должен быть в чате отчётов и иметь право писать.");
      }
      return;
    }
    ensureStart(user);
    save(chatId);
    const now = zonedParts();
    const week = programWeek(user.startMonday, now.date);
    if (daysBetween(user.startMonday, now.date) >= 49) {
      await reply(chatId, "7 недель закрыты. Напиши /start для нового цикла.");
      return;
    }
    if (!week || !(await sendSession(chatId, user, week, now.weekday))) {
      const next = upcoming(user, now.date, now.weekday);
      await reply(chatId, next ? `Сегодня отдых. Ближайшая — ${WEEKDAY_NAME[next.weekday]}, ${formatDate(next.date)}.` : "Сегодня отдых.");
      return;
    }
    if (!hasAccess(user) && !isAdmin(from)) {
      ensureTrial(user);
      if (!user.trialDates.includes(now.date)) user.trialDates.push(now.date);
      save(chatId);
      if (user.trialDates.length >= 2) await sendPaywall(chatId, "done");
    }
    return;
  }

  if (ready(user) && lower === "неделя") {
    ensureStart(user);
    save(chatId);
    for (const chunk of weekChunks(user)) await reply(chatId, chunk);
    user.pushedWeek = programWeek(user.startMonday, zonedParts().date);
    save(chatId);
    return;
  }

  if (ready(user) && lower === "отчеты") {
    user.pending = "report";
    save(chatId);
    await reply(chatId, "За какой день видео?\nНапиши дату тренировки, например 10.12.2026. Можно «сегодня» или «вчера».");
    return;
  }

  if (ready(user) && user.pending === "report" && lower !== "неделя" && lower !== "информация") {
    const date = parseReportDate(raw, zonedParts().date);
    if (!date) {
      await reply(chatId, "Не понял дату. Напиши так: 10.12.2026");
      return;
    }
    try {
      await sendReport(chatId, user, date);
    } catch (error) {
      console.error("report", error instanceof Error ? error.message : "error");
      await reply(chatId, "Не отправилось. Бот должен быть в чате отчётов и иметь право писать.");
    }
    return;
  }

  const named = parseNamed(raw, user);
  const bare = raw.match(/^\d+(?:[.,]\d+)?$/);
  if (!named && bare) {
    const value = Number(bare[0].replace(",", "."));
    if (value < 20 || value > 500) {
      await reply(chatId, "Нужен максимум от 20 до 500 кг. Пришли число ещё раз.");
      return;
    }
    const slot = STEP.includes(user.phase) ? user.phase : missingPhase(user);
    if (slot === "ready") {
      await reply(chatId, `Сейчас присед ${fmt(user.oneRm.squat)}, жим ${fmt(user.oneRm.bench)}, становая ${fmt(user.oneRm.deadlift)}.\nЗамена: жим 150. Заново все три — /start.`);
      return;
    }
    user.oneRm[slot] = value;
    const next = STEP[STEP.indexOf(slot) + 1];
    user.phase = next || "ready";
    if (user.phase === "ready") {
      ensureStart(user);
      save(chatId);
      if (!hasAccess(user) && !isAdmin(from)) {
        ensureTrial(user);
        save(chatId);
        await announceStart(chatId, user);
        await reply(chatId, `${LIFT_NAME[slot]} ${fmt(value)}. Максимумы записал.\n\nТест на 3 дня. Жми «Сегодня»: открою два тренировочных дня. Неделя и прикидка — после оплаты.`);
        return;
      }
      await reply(chatId, `${LIFT_NAME[slot]} ${fmt(value)}.\n\n${enrolledText(user)}`);
      await announceStart(chatId, user);
      for (const chunk of weekChunks(user)) await reply(chatId, chunk);
      user.pushedWeek = programWeek(user.startMonday, zonedParts().date);
      save(chatId);
      return;
    }
    save(chatId);
    await reply(chatId, `${LIFT_NAME[slot]} ${fmt(value)}.\n\n${ASK[user.phase]}`);
    return;
  }
  if (named) {
    user.phase = missingPhase(user);
    save(chatId);
    if (ready(user)) {
      ensureStart(user);
      save(chatId);
      if (!hasAccess(user) && !isAdmin(from)) {
        ensureTrial(user);
        save(chatId);
        await announceStart(chatId, user);
        await reply(chatId, "Максимумы обновил. Жми «Сегодня»: в тесте два тренировочных дня.");
        return;
      }
      await announceStart(chatId, user);
      await reply(chatId, "Максимумы обновил. Жми «Неделя».");
      return;
    }
    await reply(chatId, ASK[user.phase]);
    return;
  }
  if (!ready(user)) {
    await reply(chatId, ASK[user.phase] || ASK.squat);
    return;
  }
  if (!hasAccess(user) && !isAdmin(from)) {
    await sendPaywall(chatId);
    return;
  }
  await reply(chatId, "Жми «Сегодня», «Неделя», «Отчеты» или «Информация».");
}

async function onClip(message) {
  const chatId = message.chat.id;
  if (!process.env.DATABASE_URL) {
    const fresh = load();
    if (fresh[String(chatId)]) store[String(chatId)] = fresh[String(chatId)];
  }
  const key = String(chatId);
  const isNew = !store[key];
  const user = userOf(chatId);
  const from = message.from;
  if (from) {
    const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
    if (name) user.name = name;
    if (from.username) user.username = from.username;
  }
  markFree(user);
  if (isNew && !isAdmin(from)) {
    save(chatId);
    await notifyNewUser(chatId, user);
  }
  if (!ready(user)) {
    await reply(chatId, `Сначала максимумы.\n${ASK[user.phase] || ASK.squat}`);
    return;
  }
  if (!hasAccess(user) && !isAdmin(message.from)) {
    await sendPaywall(chatId);
    return;
  }
  if (user.pending !== "video" || !user.lastReport) {
    user.pending = "report";
    user.pendingClip = message.message_id;
    save(chatId);
    await reply(chatId, "За какой день это видео? Напиши дату, например 10.12.2026.");
    return;
  }
  try {
    await forwardClip(chatId, user, message.message_id);
  } catch (error) {
    console.error("clip", error instanceof Error ? error.message : "error");
    await reply(chatId, "Видео не ушло. Бот должен быть в чате отчётов и иметь право писать.");
  }
}

async function pushCurrentWeek() {
  const now = zonedParts();
  const align = !existsSync(WEEK_ALIGN_FLAG);
  const anchor = addDays(mondayOf(now.date), -7);
  for (const [id, user] of Object.entries(store)) {
    if (!/^\d+$/.test(id) || !user || typeof user !== "object" || Array.isArray(user)) continue;
    if (!ready(user)) continue;
    if (align) {
      const current = user.startMonday ? programWeek(user.startMonday, now.date) : null;
      if (current == null || current < 2) user.startMonday = anchor;
      save(id);
    }
    const week = programWeek(user.startMonday, now.date);
    if (!week || user.pushedWeek === week) continue;
    try {
      for (const chunk of weekChunks(user)) await reply(id, chunk);
      user.pushedWeek = week;
      save(id);
      console.log("pushed", week, id, user.username || "");
    } catch (error) {
      console.error("push", id, error instanceof Error ? error.message : "error");
    }
  }
  if (align) writeFileSync(WEEK_ALIGN_FLAG, JSON.stringify({ at: new Date().toISOString(), anchor }));
  if (process.env.DATABASE_URL) await flushDb();
}

async function remindDue() {
  const now = zonedParts();
  if (now.hour !== 23 || now.minute > 5) return;
  if (process.env.DATABASE_URL) await reloadDb();
  const disk = process.env.DATABASE_URL ? store : load();
  for (const [id, user] of Object.entries(disk)) {
    if (!/^\d+$/.test(id) || !user || typeof user !== "object" || Array.isArray(user)) continue;
    if (!ready(user) || !user.startMonday || !hasAccess(user)) continue;
    const reports = Array.isArray(user.reports) ? user.reports : [];
    if (reports.includes(now.date) || user.reported === now.date || user.reminded === now.date) continue;
    const week = programWeek(user.startMonday, now.date);
    if (!hasTraining(user, week, now.weekday)) continue;
    store[id] = user;
    user.reminded = now.date;
    save(id);
    try {
      await reply(id, "Сегодня была тренировка, видео техники ещё нет. Жми «Отчеты», напиши дату и пришли видео.");
    } catch (error) {
      console.error("remind", id, error instanceof Error ? error.message : "error");
    }
  }
  await flushDb();
}

async function processMessage(message) {
  if (!message || message.chat?.type !== "private") return;
  if (message.successful_payment) {
    await onPaid(message);
    return;
  }
  const file = message.document;
  const clip = message.video || message.video_note || (file && String(file.mime_type || "").startsWith("video/"));
  if (clip) await onClip(message);
  else if (message.text) await onText(message.chat.id, message.text, message.from);
}

async function dispatchUpdate(update) {
  if (update?.pre_checkout_query) {
    await api("answerPreCheckoutQuery", { pre_checkout_query_id: update.pre_checkout_query.id, ok: true });
    return;
  }
  if (update?.callback_query) {
    await onCallback(update.callback_query);
    return;
  }
  await processMessage(update?.message);
}

export async function handleUpdate(update) {
  await reloadDb();
  try {
    await dispatchUpdate(update);
  } finally {
    await flushDb();
  }
}

export async function ensureWebhook(origin) {
  const url = `${String(origin).replace(/\/$/, "")}/api/telegram`;
  await api("setWebhook", {
    url,
    secret_token: WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query", "pre_checkout_query"],
    drop_pending_updates: false,
  });
}

export { remindDue };

async function main() {
  if (!token) {
    console.error("TELEGRAM_BOT_TOKEN is missing");
    process.exit(1);
  }
  const me = await api("getMe", {});
  const kept = grandfatherExisting();
  rememberFree("ssshyr");
  rememberFree("swartiz");
  for (const [id, user] of Object.entries(store)) {
    if (!/^-?\d+$/.test(id) || !user?.username) continue;
    const before = Boolean(user.freeForever);
    markFree(user);
    if (user.freeForever && !before) save(id);
  }
  if (process.env.DATABASE_URL) await flushDb();
  const roster = Object.entries(store)
    .filter(([id, user]) => /^\d+$/.test(id) && user && typeof user === "object" && !Array.isArray(user))
    .map(([id, user]) => `${id}@${user.username || "-"}`)
    .join(" ");
  console.log("roster", roster || "empty");
  if (kept.length) {
    await notifyAdmin(`Бесплатными оставил тех, кто уже был в боте.\nКик из своих: кик id\n\n${kept.join("\n")}`);
  }
  console.log(`polling @${me.username}`);
  await pushCurrentWeek();
  setInterval(() => {
    remindDue().catch((error) => console.error("remind", error instanceof Error ? error.message : "error"));
    pushCurrentWeek().catch((error) => console.error("push", error instanceof Error ? error.message : "error"));
  }, 30000);
  let offset = 0;
  for (;;) {
    try {
      const updates = await api("getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message", "callback_query", "pre_checkout_query"],
      });
      for (const update of updates) {
        offset = update.update_id + 1;
        try {
          await dispatchUpdate(update);
        } catch (error) {
          console.error("handler", error instanceof Error ? error.message : "error");
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "error";
      console.error("poll", message);
      if (message.toLowerCase().includes("webhook")) return;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

if (process.argv.includes("--preview")) {
  const now = zonedParts();
  const sample = {
    phase: "ready",
    oneRm: { squat: 180, bench: 120, deadlift: 220 },
    step: 2.5,
    week: 1,
    startMonday: mondayOf(now.date),
    sent: {},
  };
  console.log(enrolledText(sample));
  console.log("\n--- today", now.date, WEEKDAY_NAME[now.weekday]);
  console.log(renderSession(sample, 1, now.weekday) ?? "(отдых)");
  const next = upcoming(sample, now.date, now.weekday);
  console.log("\n--- next", next);
  if (next) console.log(renderSession(sample, next.week, next.weekday));
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "fatal");
    process.exit(1);
  });
}

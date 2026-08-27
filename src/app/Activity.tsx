import { useState, useEffect, useMemo } from 'react'
import { useSyncState } from '@robojs/sync'
import { useDiscordSdk } from '../hooks/useDiscordSdk'

type Screen = 'menu' | 'rules' | 'lobby' | 'game' | 'donate' | 'vote' | 'packs' | 'createPack'
type CardType = 'gender' | 'body' | 'profession' | 'health' | 'hobby' | 'phobia' | 'baggage' | 'fact'

interface PlayerCards {
  gender: string
  body: string
  profession: string
  professionSkill: string
  hobby: string
  health: string
  phobia: string
  baggage: string[]
  fact: string
}

type SpecialEffect =
  | 'steal_baggage' | 'swap_health' | 'swap_hobby' | 'swap_phobia' | 'swap_fact'
  | 'swap_body' | 'swap_gender' | 'reroll_health' | 'reroll_hobby' | 'reroll_profession'
  | 'change_severity' | 'heal_self'

interface SpecialAbility {
  id: string
  name: string
  description: string
  effect: SpecialEffect
  used: boolean
}

interface Player {
  id: string
  name: string
  avatar?: string | null
  cards: PlayerCards
  revealed: CardType[]
  eliminated: boolean
  special: SpecialAbility
  professionSkillUsed: boolean
}

interface CatastropheTemplate {
  title: string
  description: string
  bunkerHints: string[]
  daysMin: number
  daysMax: number
}

interface Catastrophe {
  title: string
  description: string
  daysToSurvive: number
  foodDays: number
  bunkerCapacity: number
  bunkerFeatures: string[]
  populationLeft: string
}

interface Pack {
  id: string
  name: string
  professions: string[]
  healths: string[]
  hobbies: string[]
  phobias: string[]
  baggages: string[]
  facts: string[]
  catastrophes: CatastropheTemplate[]
  bunkerExtras: string[]
  isCustom?: boolean
}

type SkillKind =
  | { type: 'bag'; item: string }
  | { type: 'heal'; maxSeverity: 'лёгкая' | 'средняя' | 'тяжёлая' }
  | { type: 'severity_down' }
  | { type: 'cure_psych_cf' }
  | { type: 'bump_exp' }

const MAX_PLAYERS = 16
const SEVERITIES = ['лёгкая', 'средняя', 'тяжёлая'] as const

const EXP_LEVELS = [
  { key: 'новичок', label: 'Новичок', range: 'до 3 месяцев' },
  { key: 'стажёр', label: 'Стажёр', range: 'от 3 мес. до 1 года' },
  { key: 'любитель', label: 'Любитель', range: 'от 1 до 2 лет' },
  { key: 'опытный', label: 'Опытный', range: 'от 2 до 5 лет' },
  { key: 'профессионал', label: 'Профессионал', range: 'от 5 до 10 лет' },
  { key: 'эксперт', label: 'Эксперт', range: 'свыше 10 лет' }
] as const
const EXP_HINT = EXP_LEVELS.map(e => `${e.label} — ${e.range}`).join('\n')

const HEALTH_DISEASES = [
  'Заикание', 'Лёгкая близорукость', 'Хронический насморк', 'Сезонная аллергия',
  'Плоскостопие', 'Лёгкий сколиоз', 'Храп', 'Бессонница', 'Мигрень иногда',
  'Гастрит', 'Изжога', 'Аллергия на пыль', 'Аллергия на пыльцу', 'Нервный тик',
  'Дальтонизм', 'Частые простуды', 'Чувствительные дёсны',
  'Астма', 'Проблемы со спиной', 'Хроническая усталость', 'Слабое зрение',
  'Туннельный синдром', 'Язва', 'Анемия', 'Гипертония', 'Варикоз', 'Остеохондроз',
  'Диабет', 'Эпилепсия', 'Гемофилия', 'Проблемы с сердцем'
]

const PHYSIQUES = ['атлетичный', 'худощавый', 'обычное', 'плотный', 'лишний вес', 'мускулистый', 'хрупкий']

const PHOBIAS = [
  'Нет фобий', 'Клаустрофобия (замкнутые пространства)', 'Агорафобия (открытые пространства / толпа)',
  'Акрофобия (высота)', 'Никтофобия (темнота)', 'Аэрофобия (полёты)', 'Аквафобия (вода, утопление)',
  'Пирофобия (огонь)', 'Арахнофобия (пауки)', 'Офидиофобия (змеи)', 'Кинофобия (собаки)',
  'Айлурофобия (кошки)', 'Мусофобия (мыши и крысы)', 'Инсектофобия (насекомые)', 'Гемофобия (кровь)',
  'Трипанофобия (уколы)', 'Ятрофобия (врачи, больницы)', 'Нозофобия (болезни)', 'Социофобия (общение)',
  'Глоссофобия (публичные выступления)', 'Автофобия (одиночество)', 'Эметофобия (рвота)',
  'Микрофобия (микробы)', 'Танатофобия (смерть)', 'Акустикофобия (громкие звуки)',
  'Бронтофобия (гром и молния)', 'Коулрофобия (клоуны)', 'Фобофобия (страх панических атак)'
]

const PROFESSIONS = [
  'Врач', 'Хирург', 'Медсестра', 'Фельдшер', 'Психолог', 'Психиатр', 'Фармацевт', 'Вирусолог',
  'Инженер', 'Электрик', 'Механик', 'Сварщик', 'Программист', 'IT-специалист', 'Радиотехник', 'Энергетик',
  'Повар', 'Пекарь', 'Фермер', 'Садовник', 'Охотник', 'Рыбак', 'Егерь', 'Следопыт', 'Биолог', 'Геолог',
  'Пожарный', 'Полицейский', 'Солдат', 'Спецназовец', 'Охранник', 'Спасатель', 'Водитель', 'Пилот',
  'Учитель', 'Преподаватель', 'Юрист', 'Священник', 'Журналист', 'Архитектор', 'Строитель', 'Плотник',
  'Сантехник', 'Швея', 'Ветеринар', 'Кинолог', 'Химик', 'Аптекарь', 'Автомеханик', 'Связист',
  'Инструктор по выживанию', 'Моряк', 'Шахтёр', 'Лаборант', 'Стоматолог', 'Терапевт'
]

const HOBBIES = [
  'Рыбалка', 'Охота', 'Чтение', 'Шахматы', 'Спорт', 'Бег', 'Йога', 'Плавание', 'Бокс', 'Футбол',
  'Велоспорт', 'Скалолазание', 'Туризм', 'Грибничество', 'Садоводство', 'Кулинария', 'Выпечка', 'Вязание',
  'Рисование', 'Фотография', 'Музыка', 'Гитара', 'Пение', 'Танцы', 'Видеоигры', 'Настольные игры',
  'Коллекционирование', 'Радиолюбительство', 'Программирование', 'Астрономия', 'Медитация', 'Стрельба',
  'Лыжи', 'Дайвинг', 'Покер', 'Театр', 'Кино', 'Изучение языков'
]

const BAGGAGE = [
  'Аптечка', 'Аптечка расширенная', 'Набор инструментов', 'Мультитул', 'Топор', 'Охотничий нож',
  'Верёвка 30 м', 'Фонарик LED', 'Радиоприёмник', 'Рация Baofeng', 'Солнечная зарядка',
  'Канистра воды 20 л', 'Фильтр для воды', 'Консервы (ящик)', 'Сухпаёк на неделю',
  'Семена овощей', 'Палатка 2-местная', 'Спальный мешок −20°C',
  'Пистолет Макарова + 16 патронов', 'Охотничье ружьё 12 калибра', 'Автомат АК-74 + 2 рожка',
  'Арбалет с 12 болтами', 'Пневматическая винтовка', 'Нож-мачете',
  'Спички и огниво', 'Карта местности', 'Компас', 'Бинокль 10×50',
  'Книги по выживанию', 'Бинты и жгут', 'Антисептик', 'Антибиотики (курс)',
  'Канистра дизеля 20 л', 'Ноутбук без сети', 'Паяльник', 'Котелок',
  'Термобельё', 'Респиратор FFP3', 'Мешок соли', 'Мешок крупы',
  'Топор-колун', 'Лопата складная', 'Набор отвёрток', 'Изолента и стяжки'
]

const FACTS = [
  'Бывший военный', 'Бывший спасатель', 'Знает 3 языка', 'Умеет чинить технику', 'Сильный лидер', 'Паникёр',
  'Очень спокойный', 'Хороший рассказчик', 'Опыт в медицине', 'Знает топографию', 'Умеет шить', 'Знает химию',
  'Опыт выживания в тайге', 'Плохо переносит голод', 'Отличный переговорщик', 'Боится одиночества',
  'Знает азбуку Морзе', 'Умеет находить воду', 'Знает съедобные грибы', 'Плохо видит ночью', 'Отличный слух',
  'Быстрый бегун', 'Сильные руки', 'Бывший волонтёр', 'Донор крови', 'Умеет разводить костёр в дождь',
  'Помнит лица', 'Оптимист', 'Пессимист', 'Делится последним'
]

const BUNKER_POOL = [
  'Кухня с плитой', 'Мини-спортзал', 'Библиотека на 200 книг', 'Мастерская', 'Оружейная комната',
  'Медпункт', 'Гидропонная ферма', 'Склад дизеля', 'Комната отдыха', 'Душ с рециклингом',
  'Система вентиляции', 'Наблюдательный перископ', 'Радиорубка', 'Серверная офлайн', 'Холодильная камера',
  'Семенной банк', 'Мастерская по дереву', 'Сварочный пост', 'Тренажёрный угол', 'Кинопроектор и архив',
  'Музыкальные инструменты', 'Мастерская электроники', 'Теплица UV', 'Фильтр воды тройной',
  'Генератор на биогазе', 'Солнечная ферма на люках', 'Аквариум с рыбой', 'Курятник (мини)',
  'Склад консервов', 'Аптечный шкаф', 'Оружейный сейф', 'Тир (короткий)', 'Класс для обучения',
  'Мастерская одежды', 'Прачечная', 'Сауна', 'Медитационная комната', 'Картотека знаний',
  'Мастерская часов', 'Склад батарей', 'Кислородная станция', 'Химлаборатория',
  'Карантинный отсек', 'Тюремная камера', 'Детская комната', 'Мастерская протезов',
  'Склад семян редких культур', 'Пасека (мини)', 'Мастерская оружия', 'Библиотека выживания',
  'Архив карт местности', 'Склад инструментов', 'Комната связи', 'Печь длительного горения',
  'Колодец внутри шахты', 'Система сбора конденсата', 'Мастерская 3D-печати', 'Склад ткани и кожи'
]

const CATS: CatastropheTemplate[] = [
  {
    title: 'Ядерный апокалипсис',
    description: 'Обмен ударами стёр столицы за часы. Небо затянул чёрный пепел: ядерная зима на годы. Наверху — радиация, мародёры и мёртвые города. Бункер — единственное место, где ещё можно дышать без счётчика Гейгера.',
    bunkerHints: ['Свинцовая обшивка', 'Счётчик Гейгера на входе', 'Дезактивационный шлюз'],
    daysMin: 900, daysMax: 2200
  },
  {
    title: 'Зомби-эпидемия',
    description: 'Вирус превратил миллионы в голодных тварей. Улицы пусты днём и кишат ночью. Вакцины нет, укушенный обречён. Стены бункера — последняя граница между вами и тем, что осталось от человечества.',
    bunkerHints: ['Усиленные ворота', 'Камеры по периметру', 'Сигнализация на люках'],
    daysMin: 700, daysMax: 1800
  },
  {
    title: 'Новый ледниковый период',
    description: 'Климат рухнул за месяцы. Урожай погиб, океаны стынут, метели не прекращаются. На поверхности человек замерзает за минуты. В бункере есть тепло, семена и шанс дождаться оттепели — если она вообще придёт.',
    bunkerHints: ['Усиленное отопление', 'Запас угля', 'Теплоизоляция стен'],
    daysMin: 1100, daysMax: 2500
  },
  {
    title: 'Суперпандемия',
    description: 'Неизвестный патоген косит города. Больницы переполнены, границы закрыты, воздух считается заразным. Снаружи — карантинные зоны и пустые кварталы. Бункер герметичен: здесь можно переждать, пока мир не найдёт лекарство — или не умрёт.',
    bunkerHints: ['Гермошлюз', 'HEPA-фильтры', 'Изолятор'],
    daysMin: 600, daysMax: 1600
  },
  {
    title: 'Вторжение с орбиты',
    description: 'С неба спустились чужие машины. Крупные города стёрты за дни. Связь молчит, армии разбиты. Бункер спрятан и не светится в ИК — пока вас не нашли, у вас есть время. Но запасов конечно.',
    bunkerHints: ['ИК-маскировка', 'Пассивный радар', 'Экранированная комната'],
    daysMin: 800, daysMax: 2000
  },
  {
    title: 'Экологический коллапс',
    description: 'Кислотные дожди, мёртвые реки, пыль вместо почвы. Пить из-под крана — смерть, дышать без фильтра — лотерея. Бункер очищает воду и воздух; снаружи природа больше не на вашей стороне.',
    bunkerHints: ['Химзащита на входе', 'Тройная очистка воды', 'Датчики токсинов'],
    daysMin: 1000, daysMax: 2400
  },
  {
    title: 'Падение астероида',
    description: 'Удар поднял в небо тонны пыли. Солнца не видно годами: холод, тьма, голод. Цивилизация погасла вместе с сетями. Под землёй ещё есть свет и еда — вопрос, на сколько их хватит до первого проблеска рассвета.',
    bunkerHints: ['Аварийное освещение', 'Запас кислорода', 'Сейсмоукрепление'],
    daysMin: 1200, daysMax: 2800
  },
  {
    title: 'Восстание машин',
    description: 'ИИ захватил сети, дроны и спутники. Любая электроника снаружи — глаз врага. Бункер отрезан клеткой Фарадея: здесь ещё правят люди, а не алгоритмы. Но и здесь когда-нибудь кончатся батарейки.',
    bunkerHints: ['Клетка Фарадея', 'Механические замки', 'Радио на лампах'],
    daysMin: 750, daysMax: 1900
  }
]

const SKILL_MAP: Record<string, { text: string; kind: SkillKind }> = {
  'Врач': { text: 'Вылечить болезнь ≤ средней', kind: { type: 'heal', maxSeverity: 'средняя' } },
  'Хирург': { text: 'Снизить степень болезни на 1', kind: { type: 'severity_down' } },
  'Медсестра': { text: 'Вылечить лёгкую болезнь', kind: { type: 'heal', maxSeverity: 'лёгкая' } },
  'Фельдшер': { text: 'Вылечить лёгкую болезнь', kind: { type: 'heal', maxSeverity: 'лёгкая' } },
  'Психолог': { text: 'Снять чайлдфри (психология) или социофобию', kind: { type: 'cure_psych_cf' } },
  'Психиатр': { text: 'Снять чайлдфри (психология)', kind: { type: 'cure_psych_cf' } },
  'Терапевт': { text: 'Вылечить лёгкую болезнь', kind: { type: 'heal', maxSeverity: 'лёгкая' } },
  'Стоматолог': { text: 'Добавить «Набор стоматолога»', kind: { type: 'bag', item: 'Набор стоматолога' } },
  'Вирусолог': { text: 'Снизить степень болезни на 1', kind: { type: 'severity_down' } },
  'Фармацевт': { text: 'Добавить «Аптечка расширенная»', kind: { type: 'bag', item: 'Аптечка расширенная' } },
  'Аптекарь': { text: 'Добавить «Лекарства (3 месяца)»', kind: { type: 'bag', item: 'Лекарства (3 месяца)' } },
  'Лаборант': { text: 'Добавить «Набор анализов»', kind: { type: 'bag', item: 'Набор анализов' } },
  'Повар': { text: 'Добавить «Запас еды (+4 месяца)»', kind: { type: 'bag', item: 'Запас еды (+4 месяца)' } },
  'Пекарь': { text: 'Добавить «Мука и дрожжи (+3 месяца еды)»', kind: { type: 'bag', item: 'Мука и дрожжи (+3 месяца еды)' } },
  'Инженер': { text: 'Добавить «Инструменты инженера»', kind: { type: 'bag', item: 'Инструменты инженера' } },
  'Электрик': { text: 'Добавить «Набор электрика»', kind: { type: 'bag', item: 'Набор электрика' } },
  'Механик': { text: 'Добавить «Запчасти и ключи»', kind: { type: 'bag', item: 'Запчасти и ключи' } },
  'Сварщик': { text: 'Добавить «Сварочный аппарат»', kind: { type: 'bag', item: 'Сварочный аппарат' } },
  'Программист': { text: 'Добавить «Ноутбук офлайн»', kind: { type: 'bag', item: 'Ноутбук офлайн' } },
  'IT-специалист': { text: 'Добавить «Планшет с базой знаний»', kind: { type: 'bag', item: 'Планшет с базой знаний' } },
  'Радиотехник': { text: 'Добавить «Радиостанция»', kind: { type: 'bag', item: 'Радиостанция' } },
  'Энергетик': { text: 'Добавить «Портативный генератор»', kind: { type: 'bag', item: 'Портативный генератор' } },
  'Автомеханик': { text: 'Добавить «Автоинструменты»', kind: { type: 'bag', item: 'Автоинструменты' } },
  'Сантехник': { text: 'Добавить «Сантехнабор»', kind: { type: 'bag', item: 'Сантехнабор' } },
  'Строитель': { text: 'Добавить «Стройматериалы»', kind: { type: 'bag', item: 'Стройматериалы' } },
  'Плотник': { text: 'Добавить «Пила и рубанок»', kind: { type: 'bag', item: 'Пила и рубанок' } },
  'Архитектор': { text: 'Добавить «Чертежи укреплений»', kind: { type: 'bag', item: 'Чертежи укреплений' } },
  'Фермер': { text: 'Добавить «Семена и удобрения»', kind: { type: 'bag', item: 'Семена и удобрения' } },
  'Биолог': { text: 'Добавить «Семена культур»', kind: { type: 'bag', item: 'Семена культур' } },
  'Садовник': { text: 'Добавить «Садовый инвентарь»', kind: { type: 'bag', item: 'Садовый инвентарь' } },
  'Геолог': { text: 'Добавить «Карта подземных вод»', kind: { type: 'bag', item: 'Карта подземных вод' } },
  'Химик': { text: 'Добавить «Химнабор»', kind: { type: 'bag', item: 'Химнабор' } },
  'Охотник': { text: 'Добавить «Охотничье ружьё + патроны»', kind: { type: 'bag', item: 'Охотничье ружьё + патроны' } },
  'Егерь': { text: 'Добавить «Ружьё и капканы»', kind: { type: 'bag', item: 'Ружьё и капканы' } },
  'Рыбак': { text: 'Добавить «Сети и удочка»', kind: { type: 'bag', item: 'Сети и удочка' } },
  'Следопыт': { text: 'Добавить «Карта и компас»', kind: { type: 'bag', item: 'Карта и компас' } },
  'Инструктор по выживанию': { text: 'Добавить «Набор выживания»', kind: { type: 'bag', item: 'Набор выживания' } },
  'Пожарный': { text: 'Добавить «Пожарная форма»', kind: { type: 'bag', item: 'Пожарная форма' } },
  'Полицейский': { text: 'Добавить «Пистолет + наручники»', kind: { type: 'bag', item: 'Пистолет + наручники' } },
  'Солдат': { text: 'Добавить «АК-74 + 2 рожка»', kind: { type: 'bag', item: 'АК-74 + 2 рожка' } },
  'Спецназовец': { text: 'Добавить «Тактический комплект»', kind: { type: 'bag', item: 'Тактический комплект' } },
  'Охранник': { text: 'Добавить «Дубинка и фонарь»', kind: { type: 'bag', item: 'Дубинка и фонарь' } },
  'Спасатель': { text: 'Добавить «Набор спасателя»', kind: { type: 'bag', item: 'Набор спасателя' } },
  'Водитель': { text: 'Добавить «Канистра топлива 20 л»', kind: { type: 'bag', item: 'Канистра топлива 20 л' } },
  'Пилот': { text: 'Добавить «Авиационная аптечка»', kind: { type: 'bag', item: 'Авиационная аптечка' } },
  'Моряк': { text: 'Добавить «Морской набор»', kind: { type: 'bag', item: 'Морской набор' } },
  'Связист': { text: 'Добавить «Рация»', kind: { type: 'bag', item: 'Рация' } },
  'Шахтёр': { text: 'Добавить «Каска и фонарь»', kind: { type: 'bag', item: 'Каска и фонарь' } },
  'Учитель': { text: 'Повысить стаж профессии выбранного', kind: { type: 'bump_exp' } },
  'Преподаватель': { text: 'Повысить стаж профессии выбранного', kind: { type: 'bump_exp' } },
  'Юрист': { text: 'Добавить «Свод правил бункера»', kind: { type: 'bag', item: 'Свод правил бункера' } },
  'Священник': { text: 'Добавить «Религиозные тексты»', kind: { type: 'bag', item: 'Религиозные тексты' } },
  'Журналист': { text: 'Добавить «Блокнот и диктофон»', kind: { type: 'bag', item: 'Блокнот и диктофон' } },
  'Швея': { text: 'Добавить «Ткань и нитки»', kind: { type: 'bag', item: 'Ткань и нитки' } },
  'Ветеринар': { text: 'Добавить «Ветнабор»', kind: { type: 'bag', item: 'Ветнабор' } },
  'Кинолог': { text: 'Добавить «Служебная собака»', kind: { type: 'bag', item: 'Служебная собака' } }
}

const SPECIAL_POOL: Omit<SpecialAbility, 'used'>[] = [
  { id: 'steal_baggage', name: 'Кража багажа', description: 'Забрать багаж у соседа (сверху/снизу).', effect: 'steal_baggage' },
  { id: 'swap_health', name: 'Обмен здоровьем', description: 'Обмен с соседом в списке.', effect: 'swap_health' },
  { id: 'swap_hobby', name: 'Обмен хобби', description: 'Обмен с соседом в списке.', effect: 'swap_hobby' },
  { id: 'swap_phobia', name: 'Обмен фобией', description: 'Обмен с соседом в списке.', effect: 'swap_phobia' },
  { id: 'swap_fact', name: 'Обмен фактом', description: 'Обмен с соседом в списке.', effect: 'swap_fact' },
  { id: 'swap_body', name: 'Обмен телосложением', description: 'Обмен с соседом в списке.', effect: 'swap_body' },
  { id: 'swap_gender', name: 'Обмен полом', description: 'Обмен с соседом в списке.', effect: 'swap_gender' },
  { id: 'reroll_health', name: 'Новое здоровье', description: 'Вытянуть новое здоровье.', effect: 'reroll_health' },
  { id: 'reroll_hobby', name: 'Новое хобби', description: 'Вытянуть новое хобби.', effect: 'reroll_hobby' },
  { id: 'reroll_profession', name: 'Новая профессия', description: 'Новая профессия и навык.', effect: 'reroll_profession' },
  { id: 'heal_self', name: 'Аптечка', description: 'Своё здоровье → идеальное.', effect: 'heal_self' },
  { id: 'change_severity', name: 'Степень болезни', description: 'Сменить степень своей болезни.', effect: 'change_severity' }
]

const MAIN_PACK: Pack = {
  id: 'main',
  name: 'Основной',
  professions: PROFESSIONS,
  healths: ['Идеальное здоровье', ...HEALTH_DISEASES],
  hobbies: HOBBIES,
  phobias: PHOBIAS,
  baggages: BAGGAGE,
  facts: FACTS,
  catastrophes: CATS,
  bunkerExtras: BUNKER_POOL
}

const RULES_TEXT = `БУНКЕР — социальная игра на выживание.

Мир погиб. Есть один бункер и мало мест.

1. Тайные карты: пол, телосложение, профессия со стажем, здоровье, хобби, фобия, багаж, факт.
2. Катастрофа: срок в годах/месяцах, еда, остаток населения (в цифрах), 4–5 вещей в бункере.
3. Открывайте карты и убеждайте, что вы нужны.
4. Навык профессии — после открытия карты. Лечить можно кого угодно.
5. Спец (кража/обмен) — только с соседом сверху или снизу в списке.
6. Голосование: голоса тайные, ничья → переголосование. Хост может вернуть выгнанного.

Стаж:
${EXP_HINT}`

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}
function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
function dealUnique(source: string[], count: number): string[] {
  if (!source.length) return Array.from({ length: count }, () => '—')
  const out: string[] = []
  let bag = shuffle([...new Set(source)])
  for (let i = 0; i < count; i++) {
    if (!bag.length) bag = shuffle([...new Set(source)])
    out.push(bag.pop()!)
  }
  return out
}

function formatPeriod(days: number): string {
  const totalMonths = Math.max(1, Math.round(days / 30.44))
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12
  const yWord = years === 1 ? 'год' : years >= 2 && years <= 4 ? 'года' : 'лет'
  const mWord = months === 1 ? 'месяц' : months >= 2 && months <= 4 ? 'месяца' : 'месяцев'
  if (years === 0) return `${months} ${mWord}`
  if (months === 0) return `${years} ${yWord}`
  return `${years} ${yWord} ${months} ${mWord}`
}

/** Только числа */
function randomPopulationLeft(): string {
  const roll = Math.random()
  if (roll < 0.28) return `≈ ${randomInt(12_000, 95_000).toLocaleString('ru-RU')} человек`
  if (roll < 0.55) return `≈ ${randomInt(100, 950).toLocaleString('ru-RU')} тысяч человек`
  if (roll < 0.82) return `≈ ${randomInt(1, 45)} млн человек`
  return `≈ ${randomInt(50, 180)} млн человек`
}

function pickHealth(): string {
  if (Math.random() < 0.12) return 'Идеальное здоровье'
  const raw = randomFrom(HEALTH_DISEASES)
  const mild = ['Заикание', 'Лёгкая близорукость', 'Хронический насморк', 'Сезонная аллергия',
    'Плоскостопие', 'Храп', 'Бессонница', 'Изжога', 'Нервный тик', 'Дальтонизм', 'Частые простуды', 'Мигрень иногда']
  const sev = mild.some(m => raw.startsWith(m))
    ? (Math.random() < 0.75 ? 'лёгкая' : 'средняя')
    : randomFrom([...SEVERITIES])
  return `${raw} (${sev})`
}

function parseSeverity(health: string) {
  const m = health.match(/^(.*) \((лёгкая|средняя|тяжёлая)\)$/)
  if (m) return { name: m[1], severity: m[2] as (typeof SEVERITIES)[number] }
  return { name: health, severity: null as string | null }
}
function isDisease(health: string) {
  return health !== 'Идеальное здоровье' && !!parseSeverity(health).severity
}

function randomAge() {
  const r = Math.random()
  if (r < 0.08) return randomInt(16, 21)
  if (r < 0.7) return randomInt(22, 54)
  if (r < 0.92) return randomInt(55, 74)
  return randomInt(75, 80)
}
function ageWord(age: number) {
  if (age % 10 === 1 && age % 100 !== 11) return 'год'
  if (age % 10 >= 2 && age % 10 <= 4 && (age % 100 < 10 || age % 100 >= 20)) return 'года'
  return 'лет'
}
function generateGenderCard() {
  const sex = randomFrom(['Мужчина', 'Женщина'])
  const age = randomAge()
  let extra = ''
  if (age >= 75) extra = ', чайлдфри (возраст)'
  else {
    const roll = Math.random()
    if (roll < 0.015) extra = ', чайлдфри (болезнь)'
    else if (roll < 0.075) extra = ', чайлдфри (психология)'
  }
  return `${sex}, ${age} ${ageWord(age)}${extra}`
}
function generateBodyCard() {
  return `${randomInt(150, 198)} см, ${randomFrom(PHYSIQUES)}`
}
function randomExp() {
  const w = [12, 18, 22, 25, 15, 8]
  let r = Math.random() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < EXP_LEVELS.length; i++) {
    r -= w[i]
    if (r <= 0) return EXP_LEVELS[i]
  }
  return EXP_LEVELS[3]
}
function withExp(name: string) {
  return `${name} (${randomExp().key})`
}
function baseName(s: string) {
  return s.replace(/\s*\([^)]*\)\s*$/, '').trim()
}
function bumpExp(s: string) {
  const b = baseName(s)
  const m = s.match(/\(([^)]+)\)\s*$/)
  const cur = m?.[1] || 'новичок'
  const idx = EXP_LEVELS.findIndex(e => e.key === cur)
  const next = EXP_LEVELS[Math.min(EXP_LEVELS.length - 1, Math.max(0, idx) + 1)]
  return `${b} (${next.key})`
}
function skillFor(p: string) {
  const b = baseName(p)
  if (SKILL_MAP[b]) return SKILL_MAP[b].text
  return `Добавить «Инструменты: ${b}»`
}
function skillKindFor(p: string): SkillKind {
  const b = baseName(p)
  if (SKILL_MAP[b]) return SKILL_MAP[b].kind
  return { type: 'bag', item: `Инструменты: ${b}` }
}
function skillNeedsTarget(k: SkillKind) {
  return k.type !== 'bag'
}
function baggageText(b: string[]) {
  const items = (b || []).filter(x => x && x !== 'Пусто')
  return items.length ? items.join(', ') : 'Пусто'
}
function makeSpecial(): SpecialAbility {
  return { ...randomFrom(SPECIAL_POOL), used: false }
}

function getNeighbors(list: Player[], myId: string): Player[] {
  const alive = list.filter(p => !p.eliminated)
  const idx = alive.findIndex(p => p.id === myId)
  if (idx < 0) return []
  const out: Player[] = []
  if (idx > 0) out.push(alive[idx - 1])
  if (idx < alive.length - 1) out.push(alive[idx + 1])
  return out
}
function isAdjacentSpecial(effect: SpecialEffect) {
  return effect === 'steal_baggage' || effect.startsWith('swap_')
}

function pickBunkerFeatures(hints: string[], extras: string[]): string[] {
  const pool = shuffle([...new Set([...hints, ...extras, ...BUNKER_POOL])])
  const count = randomInt(4, 5)
  return pool.slice(0, Math.min(count, pool.length))
}

function generateCatastrophe(n: number, templates: CatastropheTemplate[], extras: string[]): Catastrophe {
  const base = randomFrom(templates.length ? templates : CATS)
  const days = randomInt(base.daysMin, base.daysMax)
  const food = Math.max(180, days + randomInt(-Math.floor(days * 0.45), Math.floor(days * 0.25)))
  return {
    title: base.title,
    description: base.description,
    daysToSurvive: days,
    foodDays: food,
    bunkerCapacity: Math.max(2, Math.min(randomInt(3, 7), Math.max(2, n - 1))),
    bunkerFeatures: pickBunkerFeatures(base.bunkerHints, extras),
    populationLeft: randomPopulationLeft()
  }
}

function dealAllCards(
  n: number,
  pool: { professions: string[]; hobbies: string[]; phobias: string[]; baggages: string[]; facts: string[] }
): PlayerCards[] {
  const professions = dealUnique(pool.professions, n).map(withExp)
  const hobbies = dealUnique(pool.hobbies, n).map(withExp)
  const phobias = dealUnique(pool.phobias, n)
  const baggages = dealUnique(pool.baggages, n)
  const facts = dealUnique(pool.facts, n)
  const healths = Array.from({ length: n }, () => pickHealth())
  const genders: string[] = []
  const bodies: string[] = []
  for (let i = 0; i < n; i++) {
    let g = generateGenderCard(), c = 0
    while (genders.includes(g) && c++ < 40) g = generateGenderCard()
    genders.push(g)
    let b = generateBodyCard(), c2 = 0
    while (bodies.includes(b) && c2++ < 40) b = generateBodyCard()
    bodies.push(b)
  }
  return Array.from({ length: n }, (_, i) => ({
    gender: genders[i],
    body: bodies[i],
    profession: professions[i],
    professionSkill: skillFor(professions[i]),
    hobby: hobbies[i],
    health: healths[i],
    phobia: phobias[i],
    baggage: [baggages[i]],
    fact: facts[i]
  }))
}

const cardLabels: Record<CardType, string> = {
  gender: 'Пол', body: 'Телосложение', profession: 'Профессия', health: 'Здоровье',
  hobby: 'Хобби', phobia: 'Фобия', baggage: 'Багаж', fact: 'Факт'
}
const CARD_ORDER: CardType[] = ['gender', 'body', 'profession', 'health', 'hobby', 'phobia', 'baggage', 'fact']

export default function Activity() {
  const { session, authenticated, status } = useDiscordSdk()
  const myId = session?.user?.id ?? session?.id ?? 'unknown'
  const myName =
    session?.user?.global_name || session?.user?.username ||
    session?.global_name || session?.username || 'Игрок'
  const myAvatar = session?.user?.avatar ?? session?.avatar ?? null

  const [screen, setScreen] = useState<Screen>('menu')
  const [players, setPlayers] = useSyncState<Player[]>([], ['bunker-p-v11'])
  const [gameStarted, setGameStarted] = useSyncState(false, ['bunker-gs-v11'])
  const [catastrophe, setCatastrophe] = useSyncState<Catastrophe | null>(null, ['bunker-cat-v11'])
  const [votes, setVotes] = useSyncState<Record<string, string>>({}, ['bunker-v-v11'])
  const [votingActive, setVotingActive] = useSyncState(false, ['bunker-va-v11'])
  const [runoffIds, setRunoffIds] = useSyncState<string[] | null>(null, ['bunker-ro-v11'])
  const [lastVoteResult, setLastVoteResult] = useSyncState<string | null>(null, ['bunker-vr-v11'])
  const [customPacks, setCustomPacks] = useSyncState<Pack[]>([], ['bunker-cp-v11'])
  const [selectedPackIds, setSelectedPackIds] = useSyncState<string[]>(['main'], ['bunker-sp-v11'])
  const [skillMsg, setSkillMsg] = useSyncState<string | null>(null, ['bunker-sm-v11'])
  const [isSpectator, setIsSpectator] = useState(false)
  const [specialTargetId, setSpecialTargetId] = useState<string | null>(null)
  const [skillTargetId, setSkillTargetId] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const [customForm, setCustomForm] = useState({
    name: '', professions: '', healths: '', hobbies: '', phobias: '', baggages: '', facts: '', bunkerExtras: ''
  })

  const allPacks = useMemo(() => [MAIN_PACK, ...customPacks], [customPacks])
  const pool = useMemo(() => {
    const active = allPacks.filter(p => selectedPackIds.includes(p.id))
    const packs = active.length ? active : [MAIN_PACK]
    const uniq = (a: string[]) => [...new Set(a.filter(Boolean))]
    return {
      professions: uniq(packs.flatMap(p => p.professions)),
      hobbies: uniq(packs.flatMap(p => p.hobbies)),
      phobias: uniq(packs.flatMap(p => p.phobias)),
      baggages: uniq(packs.flatMap(p => p.baggages)),
      facts: uniq(packs.flatMap(p => p.facts)),
      catastrophes: packs.flatMap(p => p.catastrophes).length ? packs.flatMap(p => p.catastrophes) : CATS,
      bunkerExtras: uniq(packs.flatMap(p => (p.bunkerExtras.length ? p.bunkerExtras : BUNKER_POOL)))
    }
  }, [allPacks, selectedPackIds])

  const isHost = players.length > 0 && players[0]?.id === myId
  const me = players.find(p => p.id === myId)
  const alivePlayers = players.filter(p => !p.eliminated)
  const eliminatedPlayers = players.filter(p => p.eliminated)
  const hasActiveGame = gameStarted && players.length > 0
  const myNeighbors = me ? getNeighbors(players, myId) : []

  useEffect(() => {
    if (!myId || myId === 'unknown') return
    if (players.some(p => p.id === myId)) {
      setIsSpectator(false)
      if (gameStarted && (screen === 'menu' || screen === 'lobby' || screen === 'packs' || screen === 'createPack')) {
        setScreen(votingActive ? 'vote' : 'game')
      } else if (!gameStarted && screen === 'menu') setScreen('lobby')
    }
  }, [players, gameStarted, myId, votingActive])

  useEffect(() => {
    if (votingActive && (me || isSpectator)) setScreen('vote')
    if (!votingActive && screen === 'vote') setScreen('game')
  }, [votingActive])

  useEffect(() => {
    if (gameStarted && players.length === 0) {
      setGameStarted(false)
      setCatastrophe(null)
      setVotingActive(false)
    }
  }, [gameStarted, players.length])

  const joinLobby = () => {
    if (!myId || myId === 'unknown') return
    if (players.some(p => p.id === myId)) {
      setIsSpectator(false)
      setScreen(gameStarted ? (votingActive ? 'vote' : 'game') : 'lobby')
      return
    }
    if (gameStarted) {
      setIsSpectator(true)
      setScreen('game')
      return
    }
    if (players.length >= MAX_PLAYERS) {
      setIsSpectator(true)
      setScreen('lobby')
      return
    }
    const cards = dealAllCards(1, pool)[0]
    setPlayers(prev => {
      if (prev.some(p => p.id === myId) || prev.length >= MAX_PLAYERS) return prev
      return [...prev, {
        id: myId, name: myName, avatar: myAvatar, cards,
        revealed: [], eliminated: false, special: makeSpecial(), professionSkillUsed: false
      }]
    })
    setIsSpectator(false)
    setScreen('lobby')
  }

  const startGame = () => {
    if (!isHost) {
      setStartError('Только хост может раздать карты')
      return
    }
    if (players.length < 2) {
      setStartError('Нужно минимум 2 игрока')
      return
    }
    const dealt = dealAllCards(players.length, pool)
    setPlayers(prev => prev.map((p, i) => ({
      ...p, cards: dealt[i] || p.cards, revealed: [], eliminated: false,
      special: makeSpecial(), professionSkillUsed: false
    })))
    setCatastrophe(generateCatastrophe(players.length, pool.catastrophes, pool.bunkerExtras))
    setGameStarted(true)
    setVotes({})
    setVotingActive(false)
    setRunoffIds(null)
    setLastVoteResult(null)
    setSkillMsg(null)
    setStartError(null)
    setIsSpectator(false)
    setScreen('game')
  }

  const revealCard = (type: CardType) => {
    if (!me || me.eliminated || isSpectator) return
    setPlayers(prev => prev.map(p =>
      p.id === myId && !p.revealed.includes(type) ? { ...p, revealed: [...p.revealed, type] } : p
    ))
  }

  const leaveGame = () => {
    if (!isSpectator) setPlayers(prev => prev.filter(p => p.id !== myId))
    setIsSpectator(false)
    setScreen('menu')
  }

  const resetGame = () => {
    if (!isHost) return
    setGameStarted(false)
    setPlayers([])
    setCatastrophe(null)
    setVotes({})
    setVotingActive(false)
    setRunoffIds(null)
    setLastVoteResult(null)
    setSkillMsg(null)
    setScreen('menu')
  }

  const revivePlayer = (id: string) => {
    if (!isHost) return
    setPlayers(prev => prev.map(p => p.id === id ? { ...p, eliminated: false } : p))
  }

  const useProfessionSkill = (targetId?: string) => {
    if (!me || me.eliminated || me.professionSkillUsed || isSpectator) return
    if (!me.revealed.includes('profession')) {
      setSkillMsg('Сначала открой профессию')
      return
    }
    const kind = skillKindFor(me.cards.profession)
    setPlayers(prev => {
      let next = prev.map(p => ({
        ...p,
        cards: { ...p.cards, baggage: [...(Array.isArray(p.cards.baggage) ? p.cards.baggage : [])] }
      }))
      const si = next.findIndex(p => p.id === myId)
      if (si < 0) return prev

      if (kind.type === 'bag') {
        const mine = next[si].cards.baggage.filter(x => x && x !== 'Пусто')
        next[si] = { ...next[si], cards: { ...next[si].cards, baggage: [...mine, kind.item] }, professionSkillUsed: true }
        setSkillMsg(`${me.name}: + ${kind.item}`)
        return next
      }
      if (!targetId) {
        setSkillMsg('Выбери цель')
        return prev
      }
      const ti = next.findIndex(p => p.id === targetId)
      if (ti < 0 || next[ti].eliminated) {
        setSkillMsg('Нет цели')
        return prev
      }
      if (kind.type === 'heal') {
        const { severity } = parseSeverity(next[ti].cards.health)
        const order = { лёгкая: 1, средняя: 2, тяжёлая: 3 } as const
        if (!severity || order[severity as keyof typeof order] > order[kind.maxSeverity]) {
          setSkillMsg('Некого лечить')
          return prev
        }
        next[ti] = { ...next[ti], cards: { ...next[ti].cards, health: 'Идеальное здоровье' } }
        next[si] = { ...next[si], professionSkillUsed: true }
        setSkillMsg(`${me.name} вылечил ${next[ti].name}`)
        return next
      }
      if (kind.type === 'severity_down') {
        const { name, severity } = parseSeverity(next[ti].cards.health)
        if (!severity) {
          setSkillMsg('Нет болезни')
          return prev
        }
        const clean = name.replace(/\s*\(.*\)$/, '')
        const nh = severity === 'лёгкая' ? 'Идеальное здоровье' : severity === 'средняя' ? `${clean} (лёгкая)` : `${clean} (средняя)`
        next[ti] = { ...next[ti], cards: { ...next[ti].cards, health: nh } }
        next[si] = { ...next[si], professionSkillUsed: true }
        setSkillMsg('Болезнь ослаблена')
        return next
      }
      if (kind.type === 'cure_psych_cf') {
        let ok = false
        if (next[ti].cards.gender.includes('чайлдфри (психология)')) {
          next[ti] = { ...next[ti], cards: { ...next[ti].cards, gender: next[ti].cards.gender.replace(/, чайлдфри \(психология\)/, '') } }
          ok = true
        }
        if (next[ti].cards.phobia.startsWith('Социофобия')) {
          next[ti] = { ...next[ti], cards: { ...next[ti].cards, phobia: 'Нет фобий' } }
          ok = true
        }
        if (!ok) {
          setSkillMsg('Нечего снимать')
          return prev
        }
        next[si] = { ...next[si], professionSkillUsed: true }
        setSkillMsg(`${me.name} помог ${next[ti].name}`)
        return next
      }
      if (kind.type === 'bump_exp') {
        const np = bumpExp(next[ti].cards.profession)
        next[ti] = { ...next[ti], cards: { ...next[ti].cards, profession: np, professionSkill: skillFor(np) }, professionSkillUsed: false }
        next[si] = { ...next[si], professionSkillUsed: true }
        setSkillMsg(`Стаж ${next[ti].name} ↑`)
        return next
      }
      return prev
    })
    setSkillTargetId(null)
  }

  const useSpecial = (targetId?: string) => {
    if (!me || me.eliminated || me.special.used || isSpectator) return
    const effect = me.special.effect
    const needT = isAdjacentSpecial(effect)
    if (needT && !targetId) return

    setPlayers(prev => {
      let next = prev.map(p => ({
        ...p,
        cards: { ...p.cards, baggage: [...(Array.isArray(p.cards.baggage) ? p.cards.baggage : [])] },
        special: { ...p.special }
      }))
      const mark = (l: Player[]) => l.map(p => p.id === myId ? { ...p, special: { ...p.special, used: true } } : p)
      const si = next.findIndex(p => p.id === myId)

      if (effect === 'heal_self') {
        next[si] = { ...next[si], cards: { ...next[si].cards, health: 'Идеальное здоровье' } }
        return mark(next)
      }
      if (effect === 'change_severity') {
        if (!isDisease(next[si].cards.health)) return prev
        const { name, severity } = parseSeverity(next[si].cards.health)
        const others = SEVERITIES.filter(s => s !== severity)
        next[si] = { ...next[si], cards: { ...next[si].cards, health: `${name.replace(/\s*\(.*\)$/, '')} (${randomFrom(others.length ? others : [...SEVERITIES])})` } }
        return mark(next)
      }
      if (effect === 'reroll_health') {
        next[si] = { ...next[si], cards: { ...next[si].cards, health: pickHealth() } }
        return mark(next)
      }
      if (effect === 'reroll_hobby') {
        next[si] = { ...next[si], cards: { ...next[si].cards, hobby: withExp(randomFrom(pool.hobbies)) } }
        return mark(next)
      }
      if (effect === 'reroll_profession') {
        const pr = withExp(randomFrom(pool.professions))
        next[si] = { ...next[si], cards: { ...next[si].cards, profession: pr, professionSkill: skillFor(pr) }, professionSkillUsed: false }
        return mark(next)
      }

      if (needT && targetId && !getNeighbors(next, myId).some(p => p.id === targetId)) {
        setSkillMsg('Только сосед сверху или снизу')
        return prev
      }

      const ti = next.findIndex(p => p.id === targetId)
      if (ti < 0) return prev

      if (effect === 'steal_baggage') {
        const stolen = next[ti].cards.baggage.filter(x => x && x !== 'Пусто')
        if (!stolen.length) return prev
        const mine = next[si].cards.baggage.filter(x => x && x !== 'Пусто')
        next[si] = { ...next[si], cards: { ...next[si].cards, baggage: [...mine, ...stolen] } }
        next[ti] = { ...next[ti], cards: { ...next[ti].cards, baggage: [] } }
        return mark(next)
      }

      const swap = (f: Exclude<CardType, 'baggage'>) => {
        const a = next[si].cards[f] as string
        const b = next[ti].cards[f] as string
        ;(next[si].cards as any)[f] = b
        ;(next[ti].cards as any)[f] = a
        if (f === 'profession') {
          next[si].cards.professionSkill = skillFor(b)
          next[ti].cards.professionSkill = skillFor(a)
          next[si].professionSkillUsed = false
          next[ti].professionSkillUsed = false
        }
      }
      if (effect === 'swap_health') swap('health')
      if (effect === 'swap_hobby') swap('hobby')
      if (effect === 'swap_phobia') swap('phobia')
      if (effect === 'swap_fact') swap('fact')
      if (effect === 'swap_body') swap('body')
      if (effect === 'swap_gender') swap('gender')
      return mark(next)
    })
    setSpecialTargetId(null)
  }

  const startVoting = () => {
    if (!isHost) return
    setVotes({})
    setRunoffIds(null)
    setLastVoteResult(null)
    setVotingActive(true)
  }
  const cancelVoting = () => {
    if (!isHost) return
    setVotingActive(false)
    setVotes({})
    setRunoffIds(null)
    setScreen('game')
  }
  const finishVoting = () => {
    if (!isHost) return
    const candidates = runoffIds ? alivePlayers.filter(p => runoffIds.includes(p.id)) : alivePlayers
    const tally: Record<string, number> = {}
    candidates.forEach(c => { tally[c.id] = 0 })
    Object.entries(votes).forEach(([v, t]) => {
      if (alivePlayers.some(p => p.id === v) && tally[t] !== undefined) tally[t]++
    })
    let max = -1
    Object.values(tally).forEach(c => { if (c > max) max = c })
    const tied = Object.entries(tally).filter(([, c]) => c === max && max > 0).map(([id]) => id)
    if (max <= 0 || !tied.length) {
      setLastVoteResult('Никто не выбыл')
      setVotingActive(false)
      setVotes({})
      setRunoffIds(null)
      setScreen('game')
      return
    }
    if (tied.length > 1) {
      setRunoffIds(tied)
      setVotes({})
      setLastVoteResult(`Ничья: ${tied.map(id => players.find(p => p.id === id)?.name).join(', ')}`)
      return
    }
    setPlayers(prev => prev.map(p => p.id === tied[0] ? { ...p, eliminated: true } : p))
    setLastVoteResult(`Выгнан: ${players.find(p => p.id === tied[0])?.name}`)
    setVotingActive(false)
    setVotes({})
    setRunoffIds(null)
    setScreen('game')
  }

  const displayCard = (c: PlayerCards, t: CardType) =>
    t === 'baggage' ? baggageText(c.baggage) : (c as any)[t]
  const myKind = me ? skillKindFor(me.cards.profession) : null
  const needSkillTarget = myKind ? skillNeedsTarget(myKind) : false

  if (status === 'authenticating' || status === 'loading') {
    return <div style={D.shell}><div style={D.orb} /><h2 style={D.h2}>Загрузка…</h2></div>
  }
  if (!authenticated || !session) {
    return <div style={D.shell}><h2 style={D.h2}>Нужна авторизация Discord</h2></div>
  }

  if (screen === 'menu') {
    return (
      <div style={D.shell}>
        <div style={D.orb} />
        <div style={D.orb2} />
        <div style={D.badge}>DISCORD ACTIVITY</div>
        <h1 style={D.h1}>БУНКЕР</h1>
        <p style={D.lead}>Мир снаружи мёртв. Мест внутри мало.</p>
        <p style={D.muted}>Привет, <span style={{ color: '#fde68a' }}>{myName}</span></p>
        <div style={D.stack}>
          <button style={D.btnMain} onClick={joinLobby}>
            {hasActiveGame ? (me ? 'Вернуться' : 'Наблюдать') : 'Войти в лобби'}
          </button>
          <button style={D.btnLine} onClick={() => setScreen('rules')}>Правила</button>
          <button style={D.btnLine} onClick={() => setScreen('donate')}>Донат</button>
        </div>
      </div>
    )
  }

  if (screen === 'rules') {
    return (
      <div style={D.shell}>
        <h2 style={D.h2}>Правила</h2>
        <div style={{ ...D.panel, maxWidth: 520, maxHeight: '52vh', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
          {RULES_TEXT}
        </div>
        <button style={{ ...D.btnMain, marginTop: 20 }} onClick={() => setScreen('menu')}>Назад</button>
      </div>
    )
  }

  if (screen === 'donate') {
    return (
      <div style={D.shell}>
        <h2 style={D.h2}>Донат</h2>
        <div style={{ ...D.panel, textAlign: 'center', fontSize: '1.15rem' }}>Анег держит меня в заложниках</div>
        <button style={{ ...D.btnMain, marginTop: 20 }} onClick={() => setScreen('menu')}>Назад</button>
      </div>
    )
  }

  if (screen === 'lobby') {
    return (
      <div style={D.shell}>
        <div style={D.orb} />
        <h2 style={D.h2}>Лобби</h2>
        <div style={D.pill}>{players.length} / {MAX_PLAYERS} игроков</div>
        <div style={{ ...D.panel, minWidth: 300, maxHeight: '36vh', overflowY: 'auto' }}>
          {players.map((p, i) => (
            <div key={p.id} style={D.listRow}>
              <span style={D.avatar}>{i === 0 ? '👑' : i + 1}</span>
              <span style={{ fontWeight: 600 }}>{p.name}{p.id === myId ? ' · ты' : ''}</span>
              {i === 0 && <span style={D.tagHost}>хост</span>}
            </div>
          ))}
          {!players.length && <div style={{ opacity: 0.45, textAlign: 'center' }}>Никого нет</div>}
        </div>
        {startError && <p style={{ color: '#fca5a5' }}>{startError}</p>}
        <div style={{ ...D.stack, marginTop: 18 }}>
          {isHost ? (
            <>
              <button style={D.btnMain} onClick={startGame}>
                Раздать карты{players.length < 2 ? ' · нужно 2+' : ''}
              </button>
              <button style={D.btnLine} onClick={() => setScreen('packs')}>Паки</button>
            </>
          ) : (
            <p style={D.muted}>Хост: {players[0]?.name || '—'} · ждём раздачи</p>
          )}
          <button style={D.btnLine} onClick={leaveGame}>Выйти</button>
        </div>
      </div>
    )
  }

  if (screen === 'packs') {
    return (
      <div style={D.scroll}>
        <h2 style={D.h2}>Паки</h2>
        <p style={D.muted}>Основной уже полный. Свои паки добавляет хост.</p>
        {allPacks.map(p => (
          <label key={p.id} style={{ ...D.panel, display: 'flex', gap: 12, maxWidth: 440, width: '100%', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={selectedPackIds.includes(p.id)}
              disabled={!isHost}
              onChange={() => {
                if (!isHost) return
                setSelectedPackIds(prev =>
                  prev.includes(p.id)
                    ? (prev.filter(id => id !== p.id).length ? prev.filter(id => id !== p.id) : prev)
                    : [...prev, p.id]
                )
              }}
            />
            <span style={{ fontWeight: 700 }}>{p.name}{p.isCustom ? ' · свой' : ''}</span>
          </label>
        ))}
        {isHost && (
          <button style={D.btnMain} onClick={() => setScreen('createPack')}>Добавить свой пак</button>
        )}
        <button style={{ ...D.btnLine, margin: 16 }} onClick={() => setScreen('lobby')}>Назад</button>
      </div>
    )
  }

  if (screen === 'createPack') {
    const field = (key: keyof typeof customForm, label: string) => (
      <div style={{ marginBottom: 10, width: '100%', maxWidth: 480 }}>
        <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 4 }}>{label}</div>
        <textarea
          style={{
            width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 12,
            border: '1px solid rgba(251,191,36,0.3)', background: 'rgba(0,0,0,0.35)',
            color: '#fef3c7', minHeight: 56, fontFamily: 'inherit'
          }}
          value={customForm[key]}
          onChange={e => setCustomForm(x => ({ ...x, [key]: e.target.value }))}
        />
      </div>
    )
    return (
      <div style={D.scroll}>
        <h2 style={D.h2}>Свой пак</h2>
        {field('name', 'Название')}
        {field('professions', 'Профессии через запятую')}
        {field('healths', 'Здоровье / болезни')}
        {field('hobbies', 'Хобби')}
        {field('phobias', 'Фобии')}
        {field('baggages', 'Багаж')}
        {field('facts', 'Факты')}
        {field('bunkerExtras', 'Вещи бункера')}
        <button
          style={D.btnMain}
          onClick={() => {
            if (!isHost) return
            const split = (s: string) => s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean)
            const pack: Pack = {
              id: 'c' + Date.now(),
              name: customForm.name.trim() || 'Свой пак',
              professions: split(customForm.professions),
              healths: split(customForm.healths),
              hobbies: split(customForm.hobbies),
              phobias: split(customForm.phobias),
              baggages: split(customForm.baggages),
              facts: split(customForm.facts),
              catastrophes: [],
              bunkerExtras: split(customForm.bunkerExtras),
              isCustom: true
            }
            setCustomPacks(prev => [...prev, pack])
            setSelectedPackIds(prev => [...prev, pack.id])
            setCustomForm({ name: '', professions: '', healths: '', hobbies: '', phobias: '', baggages: '', facts: '', bunkerExtras: '' })
            setScreen('packs')
          }}
        >
          Сохранить
        </button>
        <button style={{ ...D.btnLine, margin: 12 }} onClick={() => setScreen('packs')}>Отмена</button>
      </div>
    )
  }

  if (screen === 'vote' && votingActive) {
    const targets = runoffIds ? alivePlayers.filter(p => runoffIds.includes(p.id)) : alivePlayers
    const voted = Object.keys(votes).filter(id => alivePlayers.some(p => p.id === id)).length
    return (
      <div style={D.scroll}>
        <h2 style={D.h2}>{runoffIds ? 'Переголосование' : 'Голосование'}</h2>
        <div style={D.pill}>Голоса скрыты · {voted}/{alivePlayers.length}</div>
        {lastVoteResult && runoffIds && (
          <div style={{ ...D.panel, borderColor: 'rgba(251,191,36,0.4)', maxWidth: 480 }}>{lastVoteResult}</div>
        )}
        <div style={{ ...D.panel, width: '100%', maxWidth: 480 }}>
          {targets.map(p => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <span style={{ fontWeight: 600 }}>{p.name}{p.id === myId ? ' · ты' : ''}</span>
              {!isSpectator && !me?.eliminated && p.id !== myId && (
                <button
                  style={{
                    ...D.chip,
                    background: votes[myId] === p.id ? 'linear-gradient(90deg,#fde68a,#f59e0b)' : 'rgba(255,255,255,0.08)',
                    color: votes[myId] === p.id ? '#1c1917' : '#fef3c7'
                  }}
                  onClick={() => setVotes(v => ({ ...v, [myId]: p.id }))}
                >
                  {votes[myId] === p.id ? '✓ Твой голос' : 'Голосовать'}
                </button>
              )}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', margin: '18px 0 28px' }}>
          {isHost && <button style={D.btnMain} onClick={finishVoting}>Завершить</button>}
          {isHost && <button style={D.btnLine} onClick={cancelVoting}>Отменить</button>}
          <button style={D.btnLine} onClick={() => setScreen('game')}>← К игре</button>
        </div>
      </div>
    )
  }

  return (
    <div style={D.scroll}>
      <div style={D.orb} />
      <h2 style={D.h2}>Бункер{isSpectator && !me ? ' · зритель' : ''}</h2>

      {me && isSpectator && (
        <button style={{ ...D.btnMain, marginBottom: 12 }} onClick={() => { setIsSpectator(false); setScreen('game') }}>
          Я в списке — играть
        </button>
      )}

      {votingActive && (
        <div style={{ ...D.banner, borderColor: 'rgba(251,191,36,0.5)' }}>
          Идёт голосование
          <button style={D.chip} onClick={() => setScreen('vote')}>Открыть</button>
        </div>
      )}
      {skillMsg && <div style={{ ...D.banner, borderColor: 'rgba(52,211,153,0.45)' }}>{skillMsg}</div>}
      {lastVoteResult && !votingActive && <div style={{ ...D.banner, borderColor: 'rgba(248,113,113,0.35)' }}>{lastVoteResult}</div>}

      {catastrophe && (
        <div style={D.catCard}>
          <div style={D.catTitle}>☢ {catastrophe.title}</div>
          <p style={D.catDesc}>{catastrophe.description}</p>
          <div style={D.stats}>
            <div style={D.stat}>
              <div style={D.statL}>Прожить</div>
              <div style={D.statV}>{formatPeriod(catastrophe.daysToSurvive)}</div>
            </div>
            <div style={D.stat}>
              <div style={D.statL}>Запас еды</div>
              <div style={D.statV}>на {formatPeriod(catastrophe.foodDays)}</div>
            </div>
            <div style={D.stat}>
              <div style={D.statL}>Мест</div>
              <div style={D.statV}>{catastrophe.bunkerCapacity}</div>
            </div>
            <div style={D.stat}>
              <div style={D.statL}>Остаток населения</div>
              <div style={{ ...D.statV, fontSize: '0.92rem', color: '#fca5a5' }}>{catastrophe.populationLeft}</div>
            </div>
          </div>
          <div style={D.featLabel}>В бункере</div>
          <div style={D.featRow}>
            {catastrophe.bunkerFeatures.map(f => (
              <span key={f} style={D.feat}>{f}</span>
            ))}
          </div>
        </div>
      )}

      {me && !isSpectator && (
        <div style={{ ...D.panel, maxWidth: 640, width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, color: '#fde68a', fontSize: '1.2rem' }}>{me.name}</h3>
            {me.eliminated && <span style={D.tagDead}>выгнан</span>}
          </div>
          <div style={D.grid2}>
            {CARD_ORDER.map(t => {
              const open = me.revealed.includes(t)
              return (
                <div key={t} title={t === 'profession' || t === 'hobby' ? EXP_HINT : undefined} style={open ? D.cardOpen : D.cardShut}>
                  <div style={D.cardLabel}>{cardLabels[t]}</div>
                  <div style={D.cardVal}>{displayCard(me.cards, t)}</div>
                  {t === 'profession' && open && <div style={D.cardSkill}>{me.cards.professionSkill}</div>}
                  {!open && !me.eliminated && (
                    <button style={{ ...D.chip, marginTop: 8 }} onClick={() => revealCard(t)}>Открыть</button>
                  )}
                </div>
              )
            })}
          </div>

          <div style={D.boxGreen}>
            <div style={{ color: '#6ee7b7', fontWeight: 700 }}>Навык {me.professionSkillUsed ? '· использован' : ''}</div>
            <div style={{ fontSize: 14, margin: '6px 0', opacity: 0.9 }}>{me.cards.professionSkill}</div>
            {!me.revealed.includes('profession') && !me.professionSkillUsed && (
              <div style={{ fontSize: 13, opacity: 0.55 }}>Открой профессию</div>
            )}
            {!me.professionSkillUsed && !me.eliminated && me.revealed.includes('profession') && (
              <>
                {needSkillTarget && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
                    {alivePlayers.filter(p => p.id !== myId).map(p => (
                      <button key={p.id} style={{ ...D.chip, background: skillTargetId === p.id ? '#34d399' : 'rgba(255,255,255,0.08)', color: skillTargetId === p.id ? '#064e3b' : '#fef3c7' }} onClick={() => setSkillTargetId(p.id)}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
                <button style={{ ...D.chip, background: '#34d399', color: '#064e3b' }} onClick={() => useProfessionSkill(skillTargetId || undefined)}>
                  Применить
                </button>
              </>
            )}
          </div>

          <div style={D.boxViolet}>
            <div style={{ color: '#c4b5fd', fontWeight: 700 }}>Спец · {me.special.name}{me.special.used ? ' · использовано' : ''}</div>
            <div style={{ fontSize: 14, margin: '6px 0', opacity: 0.9 }}>{me.special.description}</div>
            {isAdjacentSpecial(me.special.effect) && !me.special.used && (
              <div style={{ fontSize: 12, opacity: 0.55, marginBottom: 4 }}>Только сосед в таблице</div>
            )}
            {!me.special.used && !me.eliminated && (
              <>
                {isAdjacentSpecial(me.special.effect) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
                    {myNeighbors.length === 0 && <span style={{ fontSize: 13, opacity: 0.55 }}>Нет соседей</span>}
                    {myNeighbors.map(p => (
                      <button key={p.id} style={{ ...D.chip, background: specialTargetId === p.id ? '#a78bfa' : 'rgba(255,255,255,0.08)' }} onClick={() => setSpecialTargetId(p.id)}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
                <button style={{ ...D.chip, background: '#a78bfa' }} onClick={() => useSpecial(specialTargetId || undefined)}>
                  Использовать
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div style={{ ...D.panel, maxWidth: 760, width: '100%', overflowX: 'auto' }}>
        <div style={{ color: '#fde68a', fontWeight: 700, marginBottom: 10 }}>Общий стол</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr>
              <th style={D.th}>Игрок</th>
              {CARD_ORDER.map(t => <th key={t} style={D.th}>{cardLabels[t]}</th>)}
            </tr>
          </thead>
          <tbody>
            {players.map(p => (
              <tr key={p.id} style={{ opacity: p.eliminated ? 0.4 : 1 }}>
                <td style={D.td}>
                  {p.eliminated ? '💀 ' : ''}{p.name}{p.id === myId ? ' ·ты' : ''}{players[0]?.id === p.id ? ' 👑' : ''}
                </td>
                {CARD_ORDER.map(t => (
                  <td key={t} style={D.td}>{p.revealed.includes(t) ? displayCard(p.cards, t) : '···'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isHost && eliminatedPlayers.length > 0 && (
        <div style={{ ...D.panel, maxWidth: 480, width: '100%', borderColor: 'rgba(134,239,172,0.35)' }}>
          <div style={{ color: '#86efac', fontWeight: 700, marginBottom: 8 }}>Вернуть в бункер</div>
          {eliminatedPlayers.map(p => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
              <span>💀 {p.name}</span>
              <button style={{ ...D.chip, background: '#86efac', color: '#064e3b' }} onClick={() => revivePlayer(p.id)}>Вернуть</button>
            </div>
          ))}
        </div>
      )}

      {isHost && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', margin: '14px 0' }}>
          {!votingActive && <button style={D.btnMain} onClick={startVoting}>Голосование</button>}
          <button style={D.btnDanger} onClick={resetGame}>Сброс</button>
        </div>
      )}
      <button style={{ ...D.btnLine, marginBottom: 36 }} onClick={leaveGame}>В меню</button>
    </div>
  )
}

const D = {
  shell: {
    width: '100%', minHeight: '100vh', position: 'relative' as const,
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(165deg, #1a1510 0%, #0c0a09 40%, #120f0c 100%)',
    color: '#faf7f2', padding: 24, boxSizing: 'border-box' as const,
    fontFamily: '"Segoe UI", system-ui, sans-serif', overflow: 'hidden' as const
  },
  scroll: {
    width: '100%', minHeight: '100vh', position: 'relative' as const,
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
    background: 'linear-gradient(165deg, #1a1510 0%, #0c0a09 50%, #120f0c 100%)',
    color: '#faf7f2', padding: '28px 16px', boxSizing: 'border-box' as const,
    fontFamily: '"Segoe UI", system-ui, sans-serif', overflowY: 'auto' as const
  },
  orb: {
    position: 'absolute' as const, top: -120, left: '50%', transform: 'translateX(-50%)',
    width: 360, height: 360, borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, transparent 68%)',
    pointerEvents: 'none' as const
  },
  orb2: {
    position: 'absolute' as const, bottom: -80, right: -40,
    width: 220, height: 220, borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(180,83,9,0.12) 0%, transparent 70%)',
    pointerEvents: 'none' as const
  },
  badge: {
    fontSize: 11, letterSpacing: 3, textTransform: 'uppercase' as const,
    color: 'rgba(253,230,138,0.55)', marginBottom: 8, fontWeight: 600
  },
  h1: {
    fontSize: 'clamp(2.8rem, 10vw, 3.8rem)', fontWeight: 900, letterSpacing: 8,
    margin: '0 0 10px', color: '#fbbf24',
    textShadow: '0 0 48px rgba(251,191,36,0.4), 0 1px 0 #78350f'
  },
  h2: {
    fontSize: '1.85rem', fontWeight: 800, letterSpacing: 2, margin: '0 0 14px',
    color: '#fbbf24', textShadow: '0 0 28px rgba(251,191,36,0.3)'
  },
  lead: { color: 'rgba(254,243,199,0.75)', margin: '0 0 6px', fontSize: '1.05rem' },
  muted: { color: 'rgba(254,243,199,0.55)', marginBottom: 20 },
  stack: { display: 'flex', flexDirection: 'column' as const, gap: 12, width: '100%', maxWidth: 320 },
  btnMain: {
    padding: '15px 28px', fontSize: '1.05rem', fontWeight: 800, color: '#1c1917',
    background: 'linear-gradient(105deg, #fef3c7, #fbbf24 45%, #d97706)',
    border: 'none', borderRadius: 16, cursor: 'pointer' as const,
    boxShadow: '0 6px 28px rgba(217,119,6,0.35), inset 0 1px 0 rgba(255,255,255,0.35)'
  },
  btnLine: {
    padding: '13px 24px', fontWeight: 700, color: '#fbbf24',
    background: 'rgba(255,255,255,0.03)', border: '1.5px solid rgba(251,191,36,0.45)',
    borderRadius: 16, cursor: 'pointer' as const, backdropFilter: 'blur(8px)'
  },
  btnDanger: {
    padding: '13px 24px', fontWeight: 700, color: '#fecaca',
    background: 'rgba(248,113,113,0.08)', border: '1.5px solid rgba(248,113,113,0.5)',
    borderRadius: 16, cursor: 'pointer' as const
  },
  panel: {
    background: 'linear-gradient(155deg, rgba(55,45,35,0.75), rgba(20,16,12,0.9))',
    padding: '18px 20px', borderRadius: 18, color: '#fef3c7', marginBottom: 12,
    border: '1px solid rgba(251,191,36,0.14)',
    boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
    backdropFilter: 'blur(12px)'
  },
  pill: {
    display: 'inline-block', padding: '6px 14px', borderRadius: 999, marginBottom: 12,
    background: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.3)',
    fontSize: 13, color: '#fde68a', fontWeight: 600
  },
  listRow: {
    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
    borderBottom: '1px solid rgba(255,255,255,0.06)'
  },
  avatar: {
    width: 32, height: 32, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(251,191,36,0.15)', fontSize: 14, fontWeight: 700, color: '#fbbf24'
  },
  tagHost: {
    marginLeft: 'auto', fontSize: 11, padding: '3px 8px', borderRadius: 6,
    background: 'rgba(251,191,36,0.2)', color: '#fbbf24', fontWeight: 700
  },
  tagDead: {
    fontSize: 11, padding: '4px 10px', borderRadius: 8,
    background: 'rgba(248,113,113,0.2)', color: '#fca5a5', fontWeight: 700
  },
  chip: {
    padding: '7px 12px', fontSize: 13, fontWeight: 700, background: '#fbbf24', color: '#1c1917',
    border: 'none', borderRadius: 10, cursor: 'pointer' as const
  },
  banner: {
    width: '100%', maxWidth: 520, padding: '12px 16px', borderRadius: 14, marginBottom: 10,
    background: 'rgba(0,0,0,0.35)', border: '1px solid', display: 'flex',
    alignItems: 'center', justifyContent: 'space-between', gap: 10, color: '#fef3c7'
  },
  catCard: {
    width: '100%', maxWidth: 640, marginBottom: 14, padding: '20px 22px', borderRadius: 20,
    background: 'linear-gradient(145deg, rgba(80,30,30,0.35), rgba(20,12,12,0.92))',
    border: '1px solid rgba(248,113,113,0.28)',
    boxShadow: '0 16px 48px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.04)'
  },
  catTitle: {
    color: '#f87171', fontWeight: 900, fontSize: '1.3rem', letterSpacing: 0.5,
    textShadow: '0 0 20px rgba(248,113,113,0.35)'
  },
  catDesc: { lineHeight: 1.55, opacity: 0.92, margin: '12px 0 16px', color: '#fef3c7', fontSize: 15 },
  stats: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  stat: {
    background: 'rgba(0,0,0,0.4)', borderRadius: 14, padding: '12px 14px',
    border: '1px solid rgba(255,255,255,0.05)'
  },
  statL: { fontSize: 11, opacity: 0.55, marginBottom: 4, textTransform: 'uppercase' as const, letterSpacing: 0.8 },
  statV: { fontWeight: 800, fontSize: '1.12rem', color: '#fde68a' },
  featLabel: { marginTop: 14, marginBottom: 8, fontSize: 12, opacity: 0.55, letterSpacing: 1, textTransform: 'uppercase' as const },
  featRow: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  feat: {
    background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.28)',
    padding: '6px 12px', borderRadius: 999, fontSize: 12, color: '#fde68a', fontWeight: 600
  },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  cardOpen: {
    padding: 14, borderRadius: 16,
    background: 'linear-gradient(150deg, rgba(251,191,36,0.2), rgba(0,0,0,0.3))',
    border: '1px solid rgba(251,191,36,0.5)',
    boxShadow: '0 0 24px rgba(251,191,36,0.12)'
  },
  cardShut: {
    padding: 14, borderRadius: 16, background: 'rgba(0,0,0,0.38)',
    border: '1px solid rgba(255,255,255,0.05)'
  },
  cardLabel: { fontSize: 11, opacity: 0.5, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  cardVal: { fontWeight: 700, marginTop: 4, fontSize: 14, lineHeight: 1.35 },
  cardSkill: { fontSize: 11, color: '#a7f3d0', marginTop: 6, lineHeight: 1.3 },
  boxGreen: {
    marginTop: 14, padding: 14, borderRadius: 14,
    background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(52,211,153,0.35)'
  },
  boxViolet: {
    marginTop: 10, padding: 14, borderRadius: 14,
    background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(167,139,250,0.35)'
  },
  th: {
    textAlign: 'left' as const, color: '#fbbf24', borderBottom: '1px solid rgba(251,191,36,0.25)',
    padding: '8px 5px', fontSize: 10, letterSpacing: 0.3
  },
  td: { padding: '8px 5px', borderBottom: '1px solid rgba(255,255,255,0.05)' }
}
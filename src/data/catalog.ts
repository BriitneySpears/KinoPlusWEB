export type GenreId =
  | 'scifi'
  | 'thriller'
  | 'drama'
  | 'comedy'
  | 'series'
  | 'detective';

export interface GenreItem {
  id: GenreId;
  name: string;
  subtitle: string;
  count: number;
  bgColor: string;
  textColor: string;
  accentShapeColor: string;
}

export interface MovieItem {
  id: string;
  title: string;
  originalTitle?: string;
  type: 'film' | 'series';
  genre: GenreId;
  genreLabel: string;
  year: number;
  duration: string;
  country: string;
  ageRating: string;
  rating: string;
  director: string;
  cast: string[];
  description: string;
  posterUrl?: string;
  /** Used when posterUrl is absent to render a cohesive editorial poster */
  posterTheme?: {
    from: string;
    via: string;
    to: string;
    accent: string;
    motif: 'aperture' | 'horizon' | 'grid' | 'arch' | 'wave';
    code: string;
  };
  featured?: boolean;
  isNew?: boolean;
}

export const HERO_ARTWORK_URL =
  '/src/assets/images/hero_kino_plus_1798830480689.jpg';

export const GENRES: GenreItem[] = [
  {
    id: 'scifi',
    name: 'Фантастика',
    subtitle: 'Экспедиции и будущее',
    count: 24,
    bgColor: '#19A7D6',
    textColor: '#0E171C',
    accentShapeColor: 'rgba(255,255,255,0.22)',
  },
  {
    id: 'thriller',
    name: 'Триллеры',
    subtitle: 'Напряжённые истории',
    count: 31,
    bgColor: '#F06A2E',
    textColor: '#1D110A',
    accentShapeColor: 'rgba(255,255,255,0.2)',
  },
  {
    id: 'drama',
    name: 'Драмы',
    subtitle: 'Авторское и сильное',
    count: 48,
    bgColor: '#D457C7',
    textColor: '#1A0D19',
    accentShapeColor: 'rgba(255,255,255,0.22)',
  },
  {
    id: 'comedy',
    name: 'Комедии',
    subtitle: 'Лёгкий вечерний выбор',
    count: 29,
    bgColor: '#FFE01B',
    textColor: '#0F0F0F',
    accentShapeColor: 'rgba(15,15,15,0.09)',
  },
  {
    id: 'series',
    name: 'Сериалы',
    subtitle: 'Сезоны целиком',
    count: 19,
    bgColor: '#4BC47C',
    textColor: '#0C1A12',
    accentShapeColor: 'rgba(255,255,255,0.2)',
  },
  {
    id: 'detective',
    name: 'Детективы',
    subtitle: 'Тайны и расследования',
    count: 22,
    bgColor: '#8B7AE8',
    textColor: '#131024',
    accentShapeColor: 'rgba(255,255,255,0.2)',
  },
];

export const MOVIES: MovieItem[] = [
  {
    id: 'severny-svet',
    title: 'Северный свет',
    type: 'film',
    genre: 'scifi',
    genreLabel: 'Фантастика',
    year: 2026,
    duration: '2 ч 14 мин',
    country: 'Россия, Норвегия',
    ageRating: '12+',
    rating: '8.3',
    director: 'Антон Мельников',
    cast: ['Екатерина Сафонова', 'Иван Корнеев', 'Маркус Линд'],
    description:
      'Полярная исследовательница отправляется на заброшенный фьорд после того, как приборы фиксируют повторяющийся световой сигнал с глубины ледника. То, что начинается как техническая проверка, превращается в тихую историю о выборе и памяти.',
    posterUrl: '/src/assets/images/poster_severny_svet_1798830480700.jpg',
    featured: true,
    isNew: true,
  },
  {
    id: 'nochnoy-rejs',
    title: 'Ночной рейс',
    type: 'film',
    genre: 'thriller',
    genreLabel: 'Триллер',
    year: 2026,
    duration: '1 ч 48 мин',
    country: 'Франция, Бельгия',
    ageRating: '16+',
    rating: '7.9',
    director: 'Лукас Вернер',
    cast: ['Даниэль Моро', 'Клэр Дюпон', 'Павел Громов'],
    description:
      'Одна дождливая ночь, один старый седан и короткая поездка между двумя кварталами, которая затягивается до рассвета. Напряжённый камерный триллер без лишних спецэффектов — только дорога, диалоги и игра на выдержку.',
    posterUrl: '/src/assets/images/poster_nochnoy_rejs_1798830481268.jpg',
    isNew: true,
  },
  {
    id: 'gorod-bez-sna',
    title: 'Город без сна',
    type: 'series',
    genre: 'detective',
    genreLabel: 'Детектив',
    year: 2025,
    duration: '8 серий',
    country: 'Россия',
    ageRating: '18+',
    rating: '8.5',
    director: 'Сергей Волков',
    cast: ['Артём Белов', 'Мария Крылова', 'Олег Назаров'],
    description:
      'Архитектор возвращается в родной мегаполис, чтобы разобрать архивы пропавшего брата. Каждая новая крыша и старая карта приводят к следующему адресу, о котором город давно предпочёл забыть.',
    posterUrl: '/src/assets/images/poster_gorod_bez_sna_1798830483034.jpg',
  },
  {
    id: 'posledniy-mayak',
    title: 'Последний маяк',
    type: 'film',
    genre: 'drama',
    genreLabel: 'Драма',
    year: 2025,
    duration: '2 ч 02 мин',
    country: 'Шотландия, Ирландия',
    ageRating: '12+',
    rating: '8.1',
    director: 'Ольга Романова',
    cast: ['Виктор Тихонов', 'Анна Соколова', 'Лиам Грей'],
    description:
      'На скалистом мысе закрывают последний обитаемый маяк. Двое незнакомцев — молодой смотритель и приезжая документалистка — проводят вместе неделю перед тем, как свет погаснет навсегда.',
    posterUrl: '/src/assets/images/poster_posledniy_mayak_1798830483807.jpg',
  },
  {
    id: 'tihiy-sezon',
    title: 'Тихий сезон',
    type: 'film',
    genre: 'comedy',
    genreLabel: 'Комедия',
    year: 2026,
    duration: '1 ч 39 мин',
    country: 'Италия, Россия',
    ageRating: '12+',
    rating: '7.6',
    director: 'Никита Лебедев',
    cast: ['Полина Галкина', 'Дмитрий Ветров', 'Марко Беллони'],
    description:
      'Тёплая история о редакторе, которая приезжает на неделю в маленькое бистро перевести старый дневник, но случайно становится главной героиней чужих планов, споров и очень вкусных завтраков.',
    posterUrl: '/src/assets/images/poster_tihiy_sezon_1798830482294.jpg',
    isNew: true,
  },
  {
    id: 'karta-vetrov',
    title: 'Карта ветров',
    type: 'series',
    genre: 'series',
    genreLabel: 'Сериалы',
    year: 2025,
    duration: '6 серий',
    country: 'Россия',
    ageRating: '12+',
    rating: '8.0',
    director: 'Ирина Данилова',
    cast: ['Максим Орлов', 'София Мишина'],
    description:
      'Метеорологическая экспедиция на восточном побережье оказывается отрезанной от связи. Спокойный сериал о людях, которые учатся договариваться, когда за окном меняется погода.',
    posterTheme: {
      from: '#1F1F1F',
      via: '#181818',
      to: '#101010',
      accent: '#FFE01B',
      motif: 'wave',
      code: '06',
    },
  },
  {
    id: 'shestaya-liniya',
    title: 'Шестая линия',
    type: 'film',
    genre: 'thriller',
    genreLabel: 'Триллер',
    year: 2024,
    duration: '1 ч 54 мин',
    country: 'Германия',
    ageRating: '16+',
    rating: '7.4',
    director: 'Томас Келлер',
    cast: ['Анна Вебер', 'Ян Рихтер'],
    description:
      'Диспетчер ночной линии метро замечает состав, которого нет ни в одном расписании. Точный, сдержанный триллер в духе европейского городского нуара.',
    posterTheme: {
      from: '#202020',
      via: '#171717',
      to: '#0F0F0F',
      accent: '#F06A2E',
      motif: 'grid',
      code: '07',
    },
  },
  {
    id: 'vtoroy-dubl',
    title: 'Второй дубль',
    type: 'film',
    genre: 'comedy',
    genreLabel: 'Комедия',
    year: 2025,
    duration: '1 ч 34 мин',
    country: 'Россия',
    ageRating: '12+',
    rating: '7.7',
    director: 'Кирилл Савин',
    cast: ['Егор Чернов', 'Дарья Смирнова'],
    description:
      'Независимая съёмочная группа пытается доснять короткометражку за один выходной в загородном доме, где всё идёт не по сценарию.',
    posterTheme: {
      from: '#222222',
      via: '#181818',
      to: '#101010',
      accent: '#FFE01B',
      motif: 'aperture',
      code: '08',
    },
  },
  {
    id: 'dolgoe-eho',
    title: 'Долгое эхо',
    type: 'series',
    genre: 'drama',
    genreLabel: 'Драма',
    year: 2026,
    duration: '10 серий',
    country: 'Дания',
    ageRating: '16+',
    rating: '8.2',
    director: 'Фрея Хольм',
    cast: ['Каспер Йенсен', 'Эмма Линд'],
    description:
      'Семейная радиостанция на маленьком острове собирает старые магнитные ленты жителей. Каждая серия — одна запись и история, которую через двадцать лет слышат заново.',
    posterTheme: {
      from: '#202020',
      via: '#171717',
      to: '#0F0F0F',
      accent: '#D457C7',
      motif: 'horizon',
      code: '09',
    },
  },
  {
    id: 'arhiv-nulevogo',
    title: 'Архив нулевого',
    type: 'film',
    genre: 'detective',
    genreLabel: 'Детектив',
    year: 2024,
    duration: '2 ч 08 мин',
    country: 'Польша, Чехия',
    ageRating: '16+',
    rating: '7.8',
    director: 'Марек Ковальски',
    cast: ['Пётр Новак', 'Елена Кравцова'],
    description:
      'Реставратор киноплёнки находит в закрытой коробке безымянную хронику 1978 года. Расшифровка одного кадра открывает дело, которое считали закрытым полвека.',
    posterTheme: {
      from: '#1E1E1E',
      via: '#161616',
      to: '#0F0F0F',
      accent: '#19A7D6',
      motif: 'arch',
      code: '10',
    },
  },
];

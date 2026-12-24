import type { ChangelogCategory, Nullable } from "@app/shared";

import { parseISO } from "date-fns";

import { createLogger } from "../core/logger.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { createSeedClient } from "./seed-client.js";

const logger = createLogger("seed.changelog");

type ChangelogSeedEntry = {
  bodyEn: string;
  bodyUk: string;
  category: ChangelogCategory;
  publishedAt: string;
  slug: string;
  titleEn: string;
  titleUk: string;
  version: Nullable<string>;
};

const CHANGELOG_ENTRIES: ChangelogSeedEntry[] = [
  {
    bodyEn: "Pick book genres from a shared catalog and add your own custom ones.",
    bodyUk: "Обирайте жанри книг зі спільного каталогу та додавайте власні.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:25.000Z",
    slug: "genres",
    titleEn: "Genres",
    titleUk: "Жанри",
    version: null,
  },
  {
    bodyEn: "Upload and crop book covers to bring your library to life.",
    bodyUk: "Завантажуйте та обрізайте обкладинки книг, щоб бібліотека виглядала жваво.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:30.000Z",
    slug: "book-covers",
    titleEn: "Book covers",
    titleUk: "Обкладинки книг",
    version: null,
  },
  {
    bodyEn:
      "Rating stars now snap cleanly to half or full, and a duplicate series-part link opens the book's edit page.",
    bodyUk:
      "Зірки рейтингу тепер чітко фіксуються на половині або цілій зірці, а посилання на дубль частини серії відкриває сторінку редагування книги.",
    category: "fix",
    publishedAt: "2026-07-10T12:40:05.000Z",
    slug: "reading-polish",
    titleEn: "Rating and link fixes",
    titleUk: "Виправлення рейтингу та посилань",
    version: null,
  },
  {
    bodyEn:
      "Add books to your personal library, track reading statuses, and open a detailed page for each book.",
    bodyUk:
      "Додавайте книги до особистої бібліотеки, ведіть статуси читання та відкривайте детальну сторінку кожної книги.",
    category: "feature",
    publishedAt: "2026-06-30T00:00:00.000Z",
    slug: "book-library",
    titleEn: "My library and book page",
    titleUk: "Моя бібліотека та картка книги",
    version: null,
  },
  {
    bodyEn:
      "Every book now has a full page with reading progress, rating, cover, and one-click quick actions.",
    bodyUk:
      "Кожна книга тепер має повноцінну сторінку: прогрес читання, рейтинг, обкладинка та швидкі дії в один клік.",
    category: "feature",
    publishedAt: "2026-07-10T12:41:00.000Z",
    slug: "book-details",
    titleEn: "Detailed book page",
    titleUk: "Детальна сторінка книги",
    version: null,
  },
  {
    bodyEn: "Group books into series and track which part is next to read.",
    bodyUk: "Об'єднуйте книги в серії та стежте, яка частина наступна до прочитання.",
    category: "feature",
    publishedAt: "2026-07-03T00:00:00.000Z",
    slug: "series",
    titleEn: "Book series",
    titleUk: "Серії книг",
    version: null,
  },
  {
    bodyEn: "The reading-impression text limit is now 5000 characters.",
    bodyUk: "Ліміт тексту вражень від читання збільшено до 5000 символів.",
    category: "improvement",
    publishedAt: "2026-07-10T12:40:15.000Z",
    slug: "longer-impressions",
    titleEn: "Longer reading impressions",
    titleUk: "Довші враження від читання",
    version: null,
  },
  {
    bodyEn:
      "Plan your reading order: add books to a queue, reorder them, and start reading right from it.",
    bodyUk:
      "Плануйте порядок читання: додавайте книги в чергу, змінюйте послідовність і починайте читати прямо звідти.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:50.000Z",
    slug: "reading-queue",
    titleEn: "Reading queue",
    titleUk: "Черга читання",
    version: null,
  },
  {
    bodyEn: "Mark books as favorites and collect them on a dedicated favorites page.",
    bodyUk: "Позначайте улюблені книги та збирайте їх на окремій сторінці обраного.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:45.000Z",
    slug: "favorites",
    titleEn: "Favorites",
    titleUk: "Обране",
    version: null,
  },
  {
    bodyEn: "Keep track of books you lent out or borrowed, with a full loan history.",
    bodyUk: "Ведіть облік книг, які ви позичили комусь або взяли почитати, з історією позик.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:40.000Z",
    slug: "loans",
    titleEn: "Book loans",
    titleUk: "Позики книг",
    version: null,
  },
  {
    bodyEn: "Create your own book lists, add books to them, and arrange them however you like.",
    bodyUk: "Створюйте власні списки книг, додавайте до них книги та впорядковуйте на свій смак.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:55.000Z",
    slug: "custom-lists",
    titleEn: "Custom lists",
    titleUk: "Власні списки",
    version: null,
  },
  {
    bodyEn: "Follow app updates in the What's New feed, with an unread indicator.",
    bodyUk: "Слідкуйте за оновленнями застосунку у стрічці «Що нового» з позначкою непрочитаних.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:20.000Z",
    slug: "whats-new",
    titleEn: "What's New feed",
    titleUk: "Стрічка «Що нового»",
    version: null,
  },
  {
    bodyEn: "Track ordered books in transit, and review your delivery history and statistics.",
    bodyUk: "Відстежуйте замовлені книги в дорозі та переглядайте історію доставок і статистику.",
    category: "feature",
    publishedAt: "2026-07-10T12:40:35.000Z",
    slug: "delivery",
    titleEn: "Book deliveries",
    titleUk: "Доставки книг",
    version: null,
  },
  {
    bodyEn: "The series sequence on the book page now shows book covers.",
    bodyUk: "У розділі послідовності серії на сторінці книги тепер показуються обкладинки книг.",
    category: "improvement",
    publishedAt: "2026-07-10T12:40:10.000Z",
    slug: "series-book-covers",
    titleEn: "Covers in the series sequence",
    titleUk: "Обкладинки в послідовності серії",
    version: null,
  },
  {
    bodyEn:
      "Your library now shows books as poster-style cards — cover art with reading-status and ownership badges, quick actions, and genre chips.",
    bodyUk:
      "Бібліотека тепер показує книги як картки-постери: обкладинка з позначками статусу читання й власності, швидкі дії та чипи жанрів.",
    category: "improvement",
    publishedAt: "2026-07-11T06:00:00.000Z",
    slug: "library-cards-redesign",
    titleEn: "Refreshed library cards",
    titleUk: "Оновлені картки бібліотеки",
    version: null,
  },
  {
    bodyEn:
      "Filter your library with a rating range slider and multi-select pickers for authors, publishers, tags, and genres, then apply them together. Summary cards now surface extra stats like series and author counts and your current reading progress.",
    bodyUk:
      "Фільтруйте бібліотеку повзунком діапазону рейтингу та мультивибором авторів, видавців, тегів і жанрів, а потім застосовуйте їх разом. Картки підсумків тепер показують додаткову статистику: кількість серій та авторів і ваш поточний прогрес читання.",
    category: "improvement",
    publishedAt: "2026-07-12T06:00:00.000Z",
    slug: "library-filters-summary",
    titleEn: "Improved library filters and stats",
    titleUk: "Покращені фільтри та статистика бібліотеки",
    version: null,
  },
  {
    bodyEn:
      "Refreshed the empty-state illustrations across the app and added a localized page-not-found screen for unknown links.",
    bodyUk:
      "Оновили ілюстрації порожніх станів у застосунку та додали локалізовану сторінку, коли за посиланням нічого не знайдено.",
    category: "improvement",
    publishedAt: "2026-07-13T12:00:00.000Z",
    slug: "empty-states-refresh",
    titleEn: "Refreshed empty states and 404 page",
    titleUk: "Оновлені порожні стани та сторінка 404",
    version: null,
  },
  {
    bodyEn:
      "The book page now shows a reading-activity chart with key stats and a pace forecast, plus a full day-by-day history of your progress updates.",
    bodyUk:
      "Сторінка книги тепер показує графік активності читання з ключовою статистикою та прогнозом темпу, а також повну історію оновлень прогресу за днями.",
    category: "feature",
    publishedAt: "2026-07-16T00:00:00.000Z",
    slug: "reading-progress-history",
    titleEn: "Reading statistics and history",
    titleUk: "Статистика та історія читання",
    version: null,
  },
  {
    bodyEn:
      "Keep notes on your books and series — organize them by category, pin the important ones, mark favorites, and hide spoilers.",
    bodyUk:
      "Ведіть нотатки до книг і серій — впорядковуйте їх за категоріями, закріплюйте важливі, позначайте улюблені та ховайте спойлери.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:00.000Z",
    slug: "notes",
    titleEn: "Notes",
    titleUk: "Нотатки",
    version: null,
  },
  {
    bodyEn:
      "Save favorite quotes from your books with page references, mark the ones you love, and hide spoilers.",
    bodyUk:
      "Зберігайте улюблені цитати з книг із зазначенням сторінок, позначайте найкращі та ховайте спойлери.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:01.000Z",
    slug: "quotes",
    titleEn: "Quotes",
    titleUk: "Цитати",
    version: null,
  },
  {
    bodyEn:
      "Browse, search, and sort the dedications from your books, and mark the ones that stay with you.",
    bodyUk:
      "Переглядайте, шукайте та сортуйте присвяти з ваших книг і позначайте ті, що западають у душу.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:02.000Z",
    slug: "dedications",
    titleEn: "Book dedications",
    titleUk: "Присвяти книг",
    version: null,
  },
  {
    bodyEn:
      "Build a wishlist of books to buy, add store links with prices, and see the best current offer at a glance.",
    bodyUk:
      "Складайте список книг до купівлі, додавайте посилання на магазини з цінами та одразу бачте найкращу пропозицію.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:03.000Z",
    slug: "books-to-buy",
    titleEn: "Books to buy",
    titleUk: "Книги до купівлі",
    version: null,
  },
  {
    bodyEn:
      "Organize books with your own tags — create and edit them, give them colors, and see how often you use each one.",
    bodyUk:
      "Впорядковуйте книги власними тегами — створюйте й редагуйте їх, задавайте кольори та дивіться, як часто ви користуєтеся кожним.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:04.000Z",
    slug: "tags",
    titleEn: "Tags",
    titleUk: "Теги",
    version: null,
  },
  {
    bodyEn:
      "A new home page greets you after signing in — library summary cards, a deliveries widget, and an overview of your reading progress.",
    bodyUk:
      "Нова головна сторінка вітає вас після входу — картки підсумків бібліотеки, віджет доставок та огляд вашого прогресу читання.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:05.000Z",
    slug: "home-dashboard",
    titleEn: "Home dashboard",
    titleUk: "Головна панель",
    version: null,
  },
  {
    bodyEn:
      "Spot when series books sit out of order in your reading queue and fix the sequence with a one-click preview.",
    bodyUk:
      "Помічайте, коли книги серії стоять у черзі читання не за порядком, і виправляйте послідовність одним кліком із попереднім переглядом.",
    category: "feature",
    publishedAt: "2026-07-18T06:00:06.000Z",
    slug: "series-order-check",
    titleEn: "Series order check",
    titleUk: "Перевірка порядку серій",
    version: null,
  },
  {
    bodyEn:
      "When adding a book to the reading queue you can now set a priority reason and a target date, shown back on the book and in the queue.",
    bodyUk:
      "Додаючи книгу в чергу читання, тепер можна вказати причину пріоритету та цільову дату — вони показуються на книзі та в черзі.",
    category: "improvement",
    publishedAt: "2026-07-18T06:00:07.000Z",
    slug: "reading-queue-priority",
    titleEn: "Reading-queue priority",
    titleUk: "Пріоритет у черзі читання",
    version: null,
  },
  {
    bodyEn: "Assign several authors to a single book.",
    bodyUk: "Призначайте кілька авторів одній книзі.",
    category: "improvement",
    publishedAt: "2026-07-18T06:00:08.000Z",
    slug: "multiple-authors",
    titleEn: "Multiple authors",
    titleUk: "Кілька авторів",
    version: null,
  },
  {
    bodyEn: "Series now carry their own genres, just like books do.",
    bodyUk: "Серії тепер мають власні жанри, як і книги.",
    category: "improvement",
    publishedAt: "2026-07-18T06:00:09.000Z",
    slug: "series-genres",
    titleEn: "Series genres",
    titleUk: "Жанри серій",
    version: null,
  },
  {
    bodyEn: "Books marked 18+ now show an adult-content badge on cards and rows.",
    bodyUk:
      "Книги з позначкою 18+ тепер показують значок дорослого контенту на картках і в рядках.",
    category: "improvement",
    publishedAt: "2026-07-18T06:00:10.000Z",
    slug: "adult-age-badge",
    titleEn: "18+ age badge",
    titleUk: "Значок 18+",
    version: null,
  },
  {
    bodyEn:
      "Browse the publishers in your library with their ratings and purchases, open a page for each one, and manage your own custom publishers.",
    bodyUk:
      "Переглядайте видавництва своєї бібліотеки з їхніми рейтингами й покупками, відкривайте сторінку кожного та керуйте власними видавництвами.",
    category: "feature",
    publishedAt: "2026-07-24T00:00:00.000Z",
    slug: "publishers",
    titleEn: "Publishers",
    titleUk: "Видавництва",
    version: null,
  },
  {
    bodyEn:
      "Keep a cast of characters for each book — add them with roles, mark favorites, and hide spoilers.",
    bodyUk:
      "Ведіть список персонажів для кожної книги — додавайте їх із ролями, позначайте улюблених і ховайте спойлери.",
    category: "feature",
    publishedAt: "2026-07-24T00:00:01.000Z",
    slug: "characters",
    titleEn: "Characters",
    titleUk: "Персонажі",
    version: null,
  },
  {
    bodyEn:
      "Build a timeline of a book's key events to remember what happened, with support for several parallel timelines.",
    bodyUk:
      "Створюйте хронологію ключових подій книги, щоб пам'ятати, що сталося, з підтримкою кількох паралельних ліній.",
    category: "feature",
    publishedAt: "2026-07-24T00:00:02.000Z",
    slug: "book-timeline",
    titleEn: "Event timeline",
    titleUk: "Хронологія подій",
    version: null,
  },
  {
    bodyEn:
      "Your reading queue now shows summary cards and its total page volume, and you can filter it by status, format, genre, rating, and more.",
    bodyUk:
      "Черга читання тепер показує картки підсумків і загальний обсяг сторінок, а фільтрувати її можна за статусом, форматом, жанром, рейтингом та іншим.",
    category: "improvement",
    publishedAt: "2026-07-24T00:00:03.000Z",
    slug: "reading-queue-insights",
    titleEn: "Reading-queue insights and filters",
    titleUk: "Огляд і фільтри черги читання",
    version: null,
  },
  {
    bodyEn:
      "The series page now highlights read pages, your reading window, and favorite book in the series, plus genres, years, and publishers.",
    bodyUk:
      "Сторінка серії тепер показує прочитані сторінки, період читання й улюблену книгу серії, а також жанри, роки та видавництва.",
    category: "improvement",
    publishedAt: "2026-07-24T00:00:04.000Z",
    slug: "series-details-stats",
    titleEn: "Richer series details",
    titleUk: "Докладніша сторінка серії",
    version: null,
  },
  {
    bodyEn:
      "Get reminders about book returns and deliveries in the notification bell and by email. The bell now has two tabs: Reminders and What's New.",
    bodyUk:
      "Отримуйте нагадування про повернення книг і про доставки у дзвіночку сповіщень і на пошту. Дзвіночок тепер має дві вкладки: «Нагадування» і «Що нового».",
    category: "feature",
    publishedAt: "2026-07-31T00:00:00.000Z",
    slug: "reminders",
    titleEn: "Reminders",
    titleUk: "Нагадування",
    version: null,
  },
  {
    bodyEn:
      "A settings page is now available: turn loan and delivery emails on or off, choose how many days ahead to be reminded about a return, and set your time zone. You can also send yourself a test notification from there.",
    bodyUk:
      "З'явилася сторінка налаштувань: вмикайте листи про позики та доставки, задавайте, за скільки днів нагадувати про повернення, і обирайте свій часовий пояс. Звідти ж можна надіслати собі тестове сповіщення.",
    category: "feature",
    publishedAt: "2026-07-31T00:00:01.000Z",
    slug: "settings",
    titleEn: "Settings",
    titleUk: "Налаштування",
    version: null,
  },
  {
    bodyEn:
      "An uploaded cover now appears in your library by itself as soon as it is ready, without reloading the page.",
    bodyUk:
      "Завантажена обкладинка тепер з'являється в бібліотеці сама, щойно буде готова, без перезавантаження сторінки.",
    category: "improvement",
    publishedAt: "2026-07-31T00:00:02.000Z",
    slug: "live-cover-updates",
    titleEn: "Covers without a reload",
    titleUk: "Обкладинки без перезавантаження",
    version: null,
  },
  {
    bodyEn:
      "The series list is rebuilt: switch between grid and list views, narrow things down with advanced filters and see the matching count with active-filter chips, and let the sidebar point out the series that need attention. Cards now carry a cover fan, clearer progress, and a badge showing whether you already own the next book.",
    bodyUk:
      "Список серій оновлено: перемикайтеся між сіткою та списком, звужуйте добірку розширеними фільтрами й бачте кількість результатів із чипами активних фільтрів, а бічна панель підкаже серії, які потребують уваги. На картках тепер віяло обкладинок, зрозуміліший прогрес і позначка, чи наступна книга вже у вас.",
    category: "improvement",
    publishedAt: "2026-08-05T00:00:00.000Z",
    slug: "series-list-overhaul",
    titleEn: "A rebuilt series list",
    titleUk: "Оновлений список серій",
    version: null,
  },
  {
    bodyEn:
      "The dedications page got a rework: summary cards at the top, a compact list view next to the cards, and a new flow to add a dedication by picking the book it belongs to.",
    bodyUk:
      "Сторінку присвят перероблено: картки підсумків угорі, компактний вигляд списком поруч із картками та новий спосіб додати присвяту, обравши книгу, якій вона належить.",
    category: "improvement",
    publishedAt: "2026-08-05T00:00:01.000Z",
    slug: "dedications-revamp",
    titleEn: "Dedications, reworked",
    titleUk: "Присвяти, оновлено",
    version: null,
  },
  {
    bodyEn:
      "Your lists now open with summary cards: how many lists you keep, how many distinct books they hold, the average and largest list, and how many books sit in more than one list. The sidebar points out the lists that need attention, and sort labels now read the same way across lists and series.",
    bodyUk:
      "Списки тепер відкриваються картками підсумків: скільки у вас списків, скільки різних книг вони містять, середній і найбільший список, а також скільки книг потрапило одразу в кілька списків. Бічна панель підкаже списки, які потребують уваги, а підписи сортування тепер однакові для списків і серій.",
    category: "improvement",
    publishedAt: "2026-08-05T00:00:02.000Z",
    slug: "lists-summary-overview",
    titleEn: "Lists at a glance",
    titleUk: "Списки з першого погляду",
    version: null,
  },
  {
    bodyEn:
      "The whole app is rebuilt for small screens. Book cards sit two per row in the grid and turn into compact rows in list view, the toolbar folds into a single row with icon-only filters and a bottom-sheet sort picker, and the desktop sidebars step aside. The same pattern now covers the library, favorites, series, dedications, the reading queue, lists, loans, deliveries, quotes, notes, books to buy, publishers, genres and tags, and the home page.",
    bodyUk:
      "Увесь застосунок перебудовано під малі екрани. Картки книг стоять по дві в ряд у сітці й перетворюються на компактні рядки у вигляді списку, панель інструментів згортається в один рядок із фільтрами-іконками та вибором сортування знизу, а бічні панелі відступають. Той самий підхід тепер охоплює бібліотеку, обране, серії, присвяти, чергу читання, списки, позики, доставки, цитати, нотатки, книги до купівлі, видавництва, жанри й теги та головну сторінку.",
    category: "improvement",
    publishedAt: "2026-08-07T00:00:00.000Z",
    slug: "mobile-redesign",
    titleEn: "Book Nest on a phone",
    titleUk: "Book Nest на телефоні",
    version: null,
  },
  {
    bodyEn:
      "Statistics and the side blocks no longer trail the end of the page on a phone. Every list page now has an overview button that opens a full-screen panel with tabs: detailed stats, top genres and tags, recently added, and whatever else that page keeps in its sidebar. It closes with the button, Escape, a tap outside, or the system Back button.",
    bodyUk:
      "Статистика та бічні блоки більше не тягнуться в кінці сторінки на телефоні. Кожна сторінка зі списком тепер має кнопку огляду, яка відкриває повноекранну панель із вкладками: детальна статистика, топ жанрів і тегів, нещодавно додані та все інше, що сторінка тримає в бічній панелі. Панель закривається кнопкою, клавішею Escape, дотиком поза нею або системною кнопкою «Назад».",
    category: "feature",
    publishedAt: "2026-08-07T00:00:01.000Z",
    slug: "mobile-overview-panel",
    titleEn: "Page overview on mobile",
    titleUk: "Огляд сторінки на телефоні",
    version: null,
  },
  {
    bodyEn:
      "The book page reflows on small screens: statuses and the favorite and menu buttons move to their own row above the title, the title takes the full width, the cover shrinks, and the dedication and genres run underneath. Tags show four at a time with a chip that reveals the rest, and quick info and statuses sit under the header instead of in a sidebar.",
    bodyUk:
      "Сторінка книги перебудовується на малих екранах: статуси та кнопки обраного й меню переходять в окремий рядок над назвою, назва займає всю ширину, обкладинка зменшується, а присвята та жанри йдуть нижче. Теги показують по чотири з чипом, який розкриває решту, а швидка інформація та статуси стають під шапкою замість бічної панелі.",
    category: "improvement",
    publishedAt: "2026-08-07T00:00:02.000Z",
    slug: "book-page-mobile",
    titleEn: "The book page on a phone",
    titleUk: "Сторінка книги на телефоні",
    version: null,
  },
  {
    bodyEn:
      "Your lists page now works like the library: search, sort, a filter sheet for fill, description, size and attention, and every applied filter shown as a chip you can remove. Switch between grid and list view, and load more lists as you go instead of waiting for all of them. Filtering and counting now happen on the server, so the attention numbers cover your whole library rather than the part already loaded, and a book in the trash no longer keeps a list in the wrong size bucket.",
    bodyUk:
      "Сторінка списків тепер працює як бібліотека: пошук, сортування, панель фільтрів за наповненням, описом, розміром і увагою, а кожен застосований фільтр показано чипом, який можна зняти. Перемикайтеся між сіткою та списком і довантажуйте наступні списки замість очікування всіх одразу. Фільтрація та підрахунок тепер відбуваються на сервері, тож числа про увагу охоплюють усю бібліотеку, а не лише завантажену частину, а книга в кошику більше не тримає список у неправильному діапазоні розміру.",
    category: "improvement",
    publishedAt: "2026-08-07T00:00:03.000Z",
    slug: "lists-filters-view-mode",
    titleEn: "Filters and a list view for your lists",
    titleUk: "Фільтри та вигляд списком для ваших списків",
    version: null,
  },
  {
    bodyEn:
      'The buy list is now called the wishlist everywhere, and the ownership status reads "On the wishlist" so the label names the page it feeds. More importantly, the shop and price you enter when adding a book are finally saved where the wishlist reads them — until now they were written somewhere the page never looked, so the offer you typed simply never appeared. Shop and link now go together, and re-entering an offer for the same shop updates the price instead of failing.',
    bodyUk:
      "Список покупок тепер усюди називається списком бажань, а статус володіння читається як «У списку бажань», тож підпис називає сторінку, на яку веде. Головне ж інше: магазин і ціна, які ви вводите, додаючи книгу, нарешті зберігаються там, звідки їх читає список бажань — досі вони потрапляли туди, куди сторінка не дивиться, і введена пропозиція просто не з'являлася. Магазин і посилання тепер вводяться разом, а повторна пропозиція для того самого магазину оновлює ціну замість помилки.",
    category: "improvement",
    publishedAt: "2026-08-07T00:00:04.000Z",
    slug: "wishlist-store-links",
    titleEn: "The wishlist keeps where to buy",
    titleUk: "Список бажань запам'ятовує, де купити",
    version: null,
  },
  {
    bodyEn:
      "The wishlist now remembers the day a book landed on it, and four cards above the list turn that into a picture: how many books you want, how many arrived in the last month, how many fill a gap in a series you already own part of, how many continue one past your last part, and how many have been waiting longer than six months. Sorting by date follows the same rule, so a book you have owned for a year but only wanted since yesterday no longer pretends to be the oldest wish on the list.",
    bodyUk:
      "Список бажань тепер памʼятає день, коли книга до нього потрапила, а чотири картки над списком складають із цього картину: скільки книг ви хочете, скільки додано за останній місяць, скільки закривають пропуск у серії, частину якої ви вже маєте, скільки продовжують серію далі за вашу останню частину і скільки чекають довше за шість місяців. Сортування за датою тепер працює за тим самим правилом, тож книга, яка рік стоїть у бібліотеці, а в списку бажань лише з учора, більше не вдає найдавніше бажання.",
    category: "improvement",
    publishedAt: "2026-08-10T00:00:00.000Z",
    slug: "wishlist-entry-date-counts",
    titleEn: "The wishlist counts what you are waiting for",
    titleUk: "Список бажань рахує, чого ви чекаєте",
    version: null,
  },
  {
    bodyEn:
      "You can now set a goal to read a set number of books from one of your lists by a date you choose. The list itself shows a card with how far along you are, the goal page lists the books that count toward it, and progress follows what you actually read instead of waiting to be updated by hand. A goal can be edited, archived or deleted at any time, and since a list holds one open goal, archiving the current one frees the slot for the next.",
    bodyUk:
      "Тепер ви можете поставити ціль: прочитати певну кількість книг з одного зі своїх списків до обраної дати. На самому списку з'являється картка з тим, наскільки ви просунулися, а на сторінці цілі видно книги, які до неї зараховуються, і поступ рахується з того, що ви читаєте, а не з ручних позначок. Ціль можна змінити, заархівувати або видалити будь-коли, а оскільки список тримає одну відкриту ціль, архівування звільняє місце для наступної.",
    category: "feature",
    publishedAt: "2026-08-10T00:00:00.000Z",
    slug: "reading-goals",
    titleEn: "Reading goals",
    titleUk: "Цілі з читання",
    version: null,
  },
  {
    bodyEn:
      "The page of a single list now carries a sidebar with what the list is about, what you are currently reading from it, related lists and summary numbers. Quick tabs and advanced filters tell you how many books sit behind each value before you pick it, books can be dragged into the order you want, several books can be selected at once and handled together or removed in one go, a whole list can be duplicated, and every book row has a menu with the next sensible step for it.",
    bodyUk:
      "Сторінка окремого списку тепер має бічну панель: про що цей список, що ви зараз із нього читаєте, споріднені списки та підсумкові цифри. Швидкі вкладки й розширені фільтри показують, скільки книг стоїть за кожним значенням ще до вибору, книги можна перетягувати в потрібному порядку, обирати кілька одразу й виконувати дію для всіх обраних, зокрема прибирати їх зі списку, дублювати весь список, а меню біля кожної книги пропонує наступну доречну дію.",
    category: "improvement",
    publishedAt: "2026-08-10T00:00:01.000Z",
    slug: "list-details-overhaul",
    titleEn: "The list page, rebuilt",
    titleUk: "Оновлена сторінка списку",
    version: null,
  },
  {
    bodyEn:
      "The wishlist and the reading queue used to load every book and narrow it down in the browser, so a filter only covered what had already loaded and a safety cap could trim the result before sorting. Both now search, filter and sort on the server across your whole collection. The store and author options describe the full list instead of the part left after filtering, and the wishlist on a phone now has the same shape as the library.",
    bodyUk:
      "Список бажань і черга читання раніше завантажували всі книги й відсіювали їх уже в браузері, тож фільтр працював лише по тому, що встигло завантажитися, а обмеження на кількість могло обрізати результат ще до сортування. Тепер пошук, фільтри та сортування виконуються на сервері по всій колекції. Варіанти магазинів і авторів описують увесь список, а не його відфільтровану частину, а список бажань на телефоні має той самий вигляд, що й бібліотека.",
    category: "improvement",
    publishedAt: "2026-08-11T00:00:00.000Z",
    slug: "whole-collection-filtering",
    titleEn: "Filtering across the whole collection",
    titleUk: "Фільтри по всій колекції",
    version: null,
  },
  {
    bodyEn:
      "Alphabetical lists now sort by Ukrainian rules, so І sits between З and Й, Є comes after Е, and Ґ right after Г. Before this, І and Є jumped to the top of the list ahead of А and Ґ fell to the very bottom after Я, which you could see in the library, the wishlist, series, publishers, lists, characters, tags, genres, loans and deliveries, including when sorting by author.",
    bodyUk:
      "Списки за абеткою тепер упорядковуються за українськими правилами: І стоїть між З і Й, Є після Е, а Ґ одразу після Г. Раніше І та Є опинялися на початку перед А, а Ґ у самому кінці після Я, і це було помітно в бібліотеці, списку бажань, серіях, видавництвах, списках, персонажах, тегах, жанрах, позиках і доставках, зокрема під час сортування за автором.",
    category: "fix",
    publishedAt: "2026-08-12T00:00:00.000Z",
    slug: "ukrainian-alphabet-sorting",
    titleEn: "Ukrainian alphabetical sorting",
    titleUk: "Сортування за українською абеткою",
    version: null,
  },
  {
    bodyEn:
      "Author and genre filters in the library, favorites, the reading queue, the wishlist and on the series page now offer only the values those pages actually hold, with the number of books behind each one. If the author you want is not on the list, start typing the name and the search continues on the server over the same set of books. The series list is now filtered and sorted on the server, so the selection and the order cover your whole collection instead of the part already loaded, and search matches author names too. The filters you pick stay in the page address, so a filtered view can be shared and survives a reload.",
    bodyUk:
      "Фільтри за автором і жанром у бібліотеці, обраному, черзі читання, списку бажань і на сторінці серій тепер пропонують лише те, що на цій сторінці справді є, і поруч із кожним значенням стоїть кількість книг за ним. Якщо потрібного автора не видно в переліку, почніть вводити ім'я: пошук піде на сервер у межах тих самих книг. Список серій тепер фільтрується та сортується на сервері, тож добірка й порядок охоплюють усю колекцію, а не лише завантажену частину, а пошук знаходить серії ще й за іменем автора. Обрані фільтри лишаються в адресі сторінки, тож посиланням можна поділитися, і воно переживе перезавантаження.",
    category: "improvement",
    publishedAt: "2026-08-12T00:00:01.000Z",
    slug: "facet-filters-everywhere",
    titleEn: "Filters with book counts",
    titleUk: "Фільтри з кількістю книг",
    version: null,
  },
  {
    bodyEn:
      "A list page now has quick filters for favorites, the reading queue and books that belong to a series. The book card and the page header were rebuilt, and the whole page lays out properly on a phone. Adding a book to a list or taking it out now refreshes the lists it appears in right away instead of leaving the old membership on screen.",
    bodyUk:
      "На сторінці окремого списку з'явилися швидкі фільтри для обраного, черги читання та книг, що входять до серії. Картку книги й шапку сторінки перебудовано, а вся сторінка тепер нормально розкладається на телефоні. Коли ви додаєте книгу до списку або прибираєте її звідти, списки, у яких вона є, оновлюються одразу, а не показують попередній стан.",
    category: "improvement",
    publishedAt: "2026-08-12T00:00:02.000Z",
    slug: "list-page-quick-filters",
    titleEn: "Quick filters on a list page",
    titleUk: "Швидкі фільтри на сторінці списку",
    version: null,
  },
  {
    bodyEn:
      "The About block on a list page counted books that belong to a series instead of the series themselves, so a list of nine books from three series showed nine series. The count is now right, and the three most common genres are ordered by name when several of them hold the same number of books.",
    bodyUk:
      "У блоці «Про список» кількість серій рахувала книги, що входять до серій, а не самі серії, тож список із дев'яти книг із трьох серій показував дев'ять серій. Тепер число правильне, а три найчастіші жанри при однаковій кількості книг стоять за назвою.",
    category: "fix",
    publishedAt: "2026-08-12T00:00:03.000Z",
    slug: "list-overview-counts",
    titleEn: "List overview counts",
    titleUk: "Підрахунки в блоці «Про список»",
    version: null,
  },
  {
    bodyEn:
      "The two pages for active loans, the books you lent out and the books you have to return, are now built the same way. Each of them has its own stat cards on top: how many books are with people and with how many of them, how many are due back within the coming week, how many are overdue and how many went out with no return date at all. A sidebar shows what needs attention and who is holding the most of your books, and clicking a row narrows the list to exactly those loans. Quick filter chips with counts sit above the list, sorting now names the direction it goes in, and a show more button replaced the pager. Every loan carries its own menu: change the return date, push it by 7 or 14 days, set a reminder a chosen number of days before the book is due, correct the loan or mark the book as returned.",
    bodyUk:
      "Сторінки «Треба повернути» та «Передано іншим» перебудовано за однією схемою. Угорі кожної з них тепер свої картки статистики: скільки книг у людей і в скількох саме, скільки треба повернути найближчого тижня, скільки прострочено і скільки віддано взагалі без дати повернення. Збоку стоїть блок про те, що потребує уваги, і про те, у кого зараз найбільше ваших книг, а клік по рядку одразу звужує список до цих позик. Над списком з'явилися швидкі фільтри з кількостями, сортування називає ще й напрямок, а замість посторінкового переходу працює кнопка «Показати ще». Кожна позика має власне меню: змінити дату повернення, відсунути її на 7 або 14 днів, налаштувати нагадування за обрану кількість днів до строку, виправити позику чи позначити книгу поверненою.",
    category: "improvement",
    publishedAt: "2026-08-13T00:00:00.000Z",
    slug: "loans-overview-rework",
    titleEn: "Reworked active loan pages",
    titleUk: "Оновлені сторінки активних позик",
    version: null,
  },
  {
    bodyEn:
      "A reading goal now remembers which books its list held on the day you created it and counts only those. A book added to the list later does not join a goal that is already running, and a book taken out of the list still counts toward it. A book counts if you finished it between the day the goal started and its deadline, or the day it was archived if that came first.",
    bodyUk:
      "Ціль читання тепер запам'ятовує книги, які були в її списку в день створення, і рахує тільки їх. Книга, додана до списку пізніше, не приєднується до вже початої цілі, а прибрана зі списку далі рахується. Книга зараховується, якщо ви дочитали її між днем створення цілі та її дедлайном або днем архівації, якщо він настав раніше.",
    category: "improvement",
    publishedAt: "2026-08-13T00:00:01.000Z",
    slug: "reading-goal-snapshot",
    titleEn: "What a reading goal counts",
    titleUk: "Що рахує ціль читання",
    version: null,
  },
  {
    bodyEn:
      "A third page joins the two for active loans, this one for loans that are already finished. Summary cards sit on top, a sidebar collects the main facts about closed loans, and a period filter keeps the list to the stretch of time you care about. Every row tells the whole timeline: when the book changed hands, when it was due back, when it actually came back and how long that took. Clicking a row opens a panel with the full story of that loan, and if the dates were entered wrong back then, they can be corrected right there. Search, filters and sorting live in the page address, and the list grows with a show more button.",
    bodyUk:
      "Поруч із двома сторінками активних позик з'явилася третя, для тих, що вже завершені. Угорі картки з підсумками, збоку блок із головним про завершені позики, а фільтр за періодом лишає в списку тільки потрібний відрізок часу. Кожен рядок веде свою хронологію: коли книгу передали, коли обіцяли повернути, коли повернули насправді та скільки це тривало. Клік по рядку відкриває панель з усією історією позики, а якщо дати колись ввели неправильно, їх можна виправити просто звідти. Пошук, фільтри та сортування лишаються в адресі сторінки, а список доростає кнопкою «Показати ще».",
    category: "feature",
    publishedAt: "2026-08-14T00:00:00.000Z",
    slug: "loan-history",
    titleEn: "Loan history",
    titleUk: "Історія позик",
    version: null,
  },
  {
    bodyEn:
      "A delivery is no longer one book on its own. On the Books in transit page you now create a whole order at once: the store, the date, the currency, several books with their prices, the delivery cost and a discount, and you split the books between parcels. The order card runs everything after that: edit the amounts, the order date and the note, set the price of a single book, add a parcel or correct its tracking number, cancel a book or a whole parcel with the books it carries, and mark a parcel as received straight from its menu. The book picker offers only books that are not already on their way, and a long list of books folds up so the card stays readable.",
    bodyUk:
      "Доставка більше не рахується по одній книзі. На сторінці «Книги в дорозі» тепер створюється ціле замовлення одразу: магазин, дата, валюта, кілька книг із цінами, вартість доставки й знижка, а книги розкладаються по посилках. Далі всім керує картка замовлення: у ній можна змінити суми, дату замовлення та нотатку, вказати ціну окремої книги, додати посилку чи виправити її ТТН, скасувати книгу або цілу посилку разом із книгами, які вона везе, а отримати посилку тепер можна просто з її меню. У виборі книг пропонуються лише ті, що ще не їдуть у жодному замовленні, а довгий перелік книг згортається, щоб картка лишалася читабельною.",
    category: "feature",
    publishedAt: "2026-08-16T00:00:00.000Z",
    slug: "delivery-orders-and-parcels",
    titleEn: "Orders and parcels",
    titleUk: "Замовлення та посилки",
    version: null,
  },
  {
    bodyEn:
      "A shipment now moves to its next status in one click, straight from the order card. The status is spelled out next to the badge, the shipment menu can send it back a step, and a parcel waiting at a pickup point can carry the date it is held until.",
    bodyUk:
      "Посилка тепер переходить до наступного статусу одним кліком просто з картки замовлення. Статус підписаний поруч зі значком, у меню посилки його можна повернути на крок назад, а посилці на відділенні можна вказати дату, до якої її зберігають.",
    category: "feature",
    publishedAt: "2026-08-17T00:00:00.000Z",
    slug: "shipment-status-one-click",
    titleEn: "One-click shipment status",
    titleUk: "Статус посилки одним кліком",
    version: null,
  },
  {
    bodyEn:
      "The Books in transit page now has a side block that lists only the deliveries needing something from you: parcels whose pickup window has closed or is about to, parcels running late, orders the store has not shipped for over a week, dispatched parcels with no tracking number, parcels with no delivery date, and books not yet assigned to a parcel. Each row says how many, and clicking it shows exactly those deliveries in the list. When nothing needs you, the block says so.",
    bodyUk:
      "На сторінці «Книги в дорозі» збоку з’явився блок, який показує лише ті доставки, з якими треба щось зробити: посилки з простроченим або близьким кінцем зберігання, ті, що затримуються, замовлення, які магазин не відправив понад тиждень, відправлені посилки без ТТН, посилки без дати доставки та книги, не розподілені між посилками. Кожен рядок каже, скільки їх, а клік по ньому показує в списку саме ці доставки. Якщо все гаразд, блок так і каже.",
    category: "feature",
    publishedAt: "2026-08-18T00:00:00.000Z",
    slug: "delivery-attention-cases",
    titleEn: "Needs attention",
    titleUk: "Потребують уваги",
    version: null,
  },
  {
    bodyEn:
      "The top of the Books in transit page has been rebuilt. Eight quick filters became five that do not overlap: all, awaiting dispatch, in transit, ready for pickup and delayed, each with its own count. There are now four stat cards instead of five: books in transit, expected this week, active orders and order value, each with an extra line of detail. Order value is taken from the full order total with delivery and discount included, and expected this week now means from today until Sunday, counting only the parcels still on their way. A side block shows the delivery arriving next, with the date, the store, the service and what is inside, and a line under the toolbar tells you how many of the books are on screen right now.",
    bodyUk:
      "Верх сторінки «Книги в дорозі» перебудовано. Замість восьми швидких фільтрів лишилося п'ять, які не перетинаються між собою: усі, очікують відправлення, у дорозі, чекають на відділенні та затримуються, і кожен показує свою кількість. Карток статистики тепер чотири замість п'яти: книги в дорозі, очікуються цього тижня, активні замовлення та вартість замовлень, кожна з додатковим рядком подробиць. Вартість рахується по сумі всього замовлення разом із доставкою та знижкою, а «цього тижня» тепер означає від сьогодні до неділі й лише ті посилки, що ще їдуть. Збоку з'явився блок про найближчу доставку: коли вона буде, з якого магазину, якою службою і що всередині, а рядок під панеллю інструментів каже, скільки книг із загальної кількості зараз на екрані.",
    category: "improvement",
    publishedAt: "2026-08-18T00:00:01.000Z",
    slug: "delivery-in-transit-overview",
    titleEn: "Books in transit at a glance",
    titleUk: "Огляд книг у дорозі",
    version: null,
  },
  {
    bodyEn:
      "The Books in transit page now shows what your library gains once the parcels arrive, not just where they are. A side block counts the series that will finally be complete, the gaps in a series that will close, the queued books that become readable, the series you will be able to carry on, and the books that belong to an active reading goal. The three most useful lines are shown first, the rest open on request, and the block stays away when arriving books change nothing worth mentioning.",
    bodyUk:
      "Сторінка «Книги в дорозі» тепер показує не лише де посилки, а й що зміниться в бібліотеці, коли вони приїдуть. Збоку з’явився блок, який рахує серії, що нарешті стануть повними, прогалини в серіях, які закриються, книги з черги читання, які стануть доступними, серії, які можна буде продовжити, і книги, що входять до активних цілей. Спершу показані три найкорисніші рядки, решта відкриваються за запитом, а якщо отримання нічого не змінює, блока просто немає.",
    category: "feature",
    publishedAt: "2026-08-19T00:00:00.000Z",
    slug: "delivery-arrival-impact",
    titleEn: "What arriving will change",
    titleUk: "Що зміниться після отримання",
    version: null,
  },
  {
    bodyEn:
      "Books in transit now has a filter panel next to the quick filters. Narrow the list by store, order date, how many books are still on their way, delivery service, expected delivery date, whether an order travels in one parcel or several, currency, order total, and whether the total is recorded at all. Pick several stores or services and any of them counts; combine sections and all of them must hold. Nothing applies until you press Apply, the button carries a count of the sections in use, and a matched order keeps all of its parcels and books on the card. The order total on a card now comes from the whole order rather than the books on screen, so filtering the list no longer changes the sum.",
    bodyUk:
      "На сторінці «Книги в дорозі» поруч зі швидкими фільтрами з’явилася панель розширених. Звужуйте список за магазином, датою замовлення, кількістю книг, які ще їдуть, службою доставки, очікуваною датою, тим, чи їде замовлення однією посилкою чи кількома, валютою, вартістю замовлення та наявністю суми. Кілька магазинів або служб працюють як «будь-який із них», а різні секції складаються разом. Нічого не застосовується, доки ви не натиснете «Застосувати», на кнопці видно кількість задіяних секцій, а знайдене замовлення лишається на картці цілим - з усіма посилками й книгами. Сума замовлення на картці тепер рахується по всьому замовленню, а не по книгах на екрані, тож фільтрація списку більше не змінює її.",
    category: "feature",
    publishedAt: "2026-08-19T00:00:00.000Z",
    slug: "delivery-advanced-filters",
    titleEn: "Advanced filters for books in transit",
    titleUk: "Розширені фільтри для книг у дорозі",
    version: null,
  },
  {
    bodyEn:
      "Marking parcels as received on the Books in transit page now works in bulk. Selection moved from the page header to the toolbar next to sorting and filters, and the checkbox sits on each parcel that can still be received rather than on individual books. Pick several parcels and confirm: all of them are marked as arrived in one step together with the books they carry, and if one of them was received or cancelled in the meantime you are told. The bar at the bottom shows how many parcels are selected and how many books they hold. Books not yet assigned to a parcel are not selectable here, because there is nothing physical to confirm as arrived; they are still received one at a time from the book's own page.",
    bodyUk:
      "Позначати посилки отриманими на сторінці «Книги в дорозі» тепер можна групою. Режим вибору переїхав із шапки сторінки на панель інструментів поруч із сортуванням і фільтрами, а прапорець стоїть на кожній посилці, яку ще можна отримати, а не на окремих книгах. Оберіть кілька посилок і підтвердьте: усі вони стануть отриманими за один раз разом із книгами, які везуть, а якщо якусь тим часом уже отримали або скасували, ви побачите про це повідомлення. Внизу видно, скільки посилок вибрано і скільки в них книг. Книги, ще не розподілені між посилками, тут не вибираються, бо підтверджувати прибуття нема чого: їх, як і раніше, отримують поодинці зі сторінки книги.",
    category: "improvement",
    publishedAt: "2026-08-19T00:00:00.000Z",
    slug: "delivery-bulk-receive-parcels",
    titleEn: "Receiving parcels in bulk",
    titleUk: "Групове отримання посилок",
    version: null,
  },
  {
    bodyEn:
      "Every order now carries a currency and a single final total, so an order card can no longer show a dash where the price belongs. A free order became a state you pick yourself, instead of a zero that looked the same as a price nobody had entered. Books that arrived free but with paid delivery stay an ordinary order with a book price of zero. The old sum known and sum not known filter and the line about how many totals were recorded are gone, because there is nothing left for them to say.",
    bodyUk:
      "Кожне замовлення тепер має валюту й одну підсумкову суму, тож на картці більше не буває прочерку там, де мала стояти ціна. Безкоштовне замовлення стало окремим станом, який ви обираєте самі, замість нуля, що його не відрізниш від невведеної ціни. Книги, які приїхали безкоштовно, але з платною доставкою, лишаються звичайним замовленням із ціною книги нуль. Фільтр «сума відома / сума невідома» та рядок про повноту сум прибрані, бо їм більше нема чого сказати.",
    category: "improvement",
    publishedAt: "2026-08-19T00:00:01.000Z",
    slug: "order-total-and-free",
    titleEn: "Every order has a final total",
    titleUk: "Кожне замовлення має підсумкову суму",
    version: null,
  },
  {
    bodyEn:
      "The delivery history page is no longer a flat list of books: rows are grouped into orders, then parcels, then the books inside them, so it is clear when several books arrived together. The received tab gained its own side block with the latest receipt, the received books still waiting to be read, and what the receipt changed in your series. Filtering moved to the same side panel the active deliveries use, where store, delivery service and currency now take several values at once, alongside new filters for book count and for receipt and cancellation dates. The cancelled tab now says both what a cancelled book still needs from you and where those books ended up: bought later, reordered, back on the wishlist, borrowed from someone, or still undecided. Comments written on an order and on a parcel are finally visible on the cards.",
    bodyUk:
      "Сторінка «Історія доставок» більше не плаский перелік книг: рядки згруповані в замовлення, посилки та книги всередині них, тож видно, коли кілька книг приїхали разом. На вкладці отриманих збоку з’явився власний блок: останнє отримання, отримані книги, які ще чекають на прочитання, і те, що отримання змінило в серіях. Фільтри переїхали в ту саму бічну панель, що й у списку активних доставок: магазин, служба доставки та валюта тепер приймають кілька значень одразу, а поруч з’явилися кількість книг і дати отримання та скасування. Вкладка скасованих тепер каже і що зі скасованою книгою робити далі, і чим усе скінчилося: книгу купили пізніше, замовили знову, повернули до списку бажань, позичили в когось чи так і не вирішили. Коментарі, написані до замовлення й до посилки, нарешті видно на картках.",
    category: "improvement",
    publishedAt: "2026-08-20T00:00:00.000Z",
    slug: "delivery-history-rework",
    titleEn: "Reworked delivery history",
    titleUk: "Оновлена історія доставок",
    version: null,
  },
  {
    bodyEn:
      "The spending statistics page is now a dashboard you can decide from. Pick a period and, if you want, compare it with the previous one or with the same stretch last year. Four headline numbers sit on top: what you spent, what is still on its way, the average book price and the average order. Below them the page shows where the money actually goes once delivery and discounts are counted, where orders are stuck and for how long, which store is the better deal, and which month cost the most. Every amount keeps UAH, EUR and USD on separate scales and never adds them together, and almost everything on the page is a way into the filtered lists, with the back button bringing the statistics back as you left them.",
    bodyUk:
      "Сторінка статистики витрат стала панеллю, за якою можна ухвалювати рішення. Оберіть період і за бажанням порівняйте його з попереднім або з тим самим відрізком торік. Угорі чотири головні числа: скільки витрачено, скільки ще їде, середня ціна книги та середнє замовлення. Нижче видно, куди насправді йдуть гроші з урахуванням доставки та знижок, де й наскільки застрягли замовлення, який магазин вигідніший і який місяць вийшов найдорожчим. Кожна сума тримає гривні, євро та долари на окремих шкалах і ніколи не складає їх разом, а майже кожен блок веде до відфільтрованих списків, і кнопка «Назад» повертає статистику такою, якою ви її залишили.",
    category: "feature",
    publishedAt: "2026-08-21T00:00:00.000Z",
    slug: "order-spending-statistics",
    titleEn: "Book spending statistics",
    titleUk: "Статистика витрат на книги",
    version: null,
  },
  {
    bodyEn:
      "You can now set a monthly book budget on the statistics page, separately for each currency. The page shows how much of the month is already spent against it, and a forecast for the end of the month while it is still running. Changing the budget opens a new version instead of rewriting the old one, so a month that has already ended keeps the amount it was actually judged against. A budget planned for a future month can be cancelled before it starts.",
    bodyUk:
      "На сторінці статистики тепер можна задати місячний бюджет на книги окремо для кожної валюти. Видно, наскільки місяць уже його вибрав, і прогноз на його кінець, поки місяць ще триває. Зміна бюджету не переписує старий, а відкриває нову версію, тож місяць, який уже завершився, зберігає ту суму, за якою його й оцінювали. Бюджет, запланований на майбутній місяць, можна скасувати, доки він не почався.",
    category: "feature",
    publishedAt: "2026-08-21T00:00:01.000Z",
    slug: "monthly-book-budget",
    titleEn: "Monthly book budget",
    titleUk: "Місячний бюджет на книги",
    version: null,
  },
  {
    bodyEn:
      "The person you lend books to is now a thing of its own, not a name retyped on every loan. There is a page listing all of them, with search and a split between active and archived, and a person's card opens from every place their name appears: an active loan row, a history row and the sidebar blocks. The card holds how to reach them, which of your books they are holding, what you still owe them and how their past loans ended. A new loan can start from there instead of from a book, and someone you no longer lend to can be archived, with all of their past loans left untouched. The loans you already had were matched to the people they named, so nothing had to be entered again.",
    bodyUk:
      "Людина, якій ви позичаєте книги, тепер існує сама по собі, а не як ім'я, що його доводилося вводити наново на кожній позиці. З'явилася окрема сторінка з переліком усіх таких людей, із пошуком і поділом на активних та архівних, а картка людини відкривається з кожного місця, де стоїть її ім'я: з рядка активної позики, з історії позик і з бічних блоків. У картці видно, як із людиною зв'язатися, які ваші книги вона тримає зараз, що ви винні їй і чим закінчилися минулі позики. Звідти ж можна почати нову позику, не шукаючи спершу книгу, а того, кому ви більше не позичаєте, можна відправити в архів, і всі його минулі позики лишаються на місці. Наявні позики самі підв'язалися до людей, яких вони називали, тож вводити щось наново не довелося.",
    category: "feature",
    publishedAt: "2026-08-21T00:00:02.000Z",
    slug: "loan-contacts",
    titleEn: "The people you lend to",
    titleUk: "Люди, яким ви позичаєте",
    version: null,
  },
  {
    bodyEn:
      "A statistics page now shows how your reading went over a period you choose: how many reads you finished and pages you got through, how that compares with the period before, which genres, authors, publishers and languages you read most, how your ratings are spread, which books were new discoveries and which records you set. Pick a calendar year, the last 12 months, your own dates or all time.",
    bodyUk:
      "З'явилася окрема сторінка статистики: за обраний період видно, скільки читань ви завершили і скільки сторінок прочитали, як це виглядає поруч із попереднім періодом, які жанри, авторів, видавництва й мови ви читаєте найчастіше, як розподілилися ваші оцінки, що стало новим відкриттям і які рекорди ви поставили. Період беріть за календарний рік, за останні 12 місяців, за власні дати або за весь час.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:00.000Z",
    slug: "reading-statistics",
    titleEn: "Reading statistics",
    titleUk: "Статистика читання",
    version: null,
  },
  {
    bodyEn:
      "Statistics carry a calendar of the days you actually read, with your longest and current streaks and your most active weekday. Click any day to see what you were reading then, or switch the calendar from activity to books to read the period as a diary.",
    bodyUk:
      "У статистиці є календар днів, коли ви справді читали: найдовша і поточна серії днів поспіль та найактивніший день тижня. Клік по дню показує, що ви читали того дня, а перемикач з активності на книги перетворює календар на читацький щоденник.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:01.000Z",
    slug: "reading-calendar",
    titleEn: "Reading calendar",
    titleUk: "Читацький календар",
    version: null,
  },
  {
    bodyEn:
      "You can now hand over several books to one person in one go: pick every book in the loan dialog and set the date, the return term and the reminder once, and a loan is recorded for each book.",
    bodyUk:
      "Тепер можна передати людині кілька книг за один раз: оберіть у вікні позики всі потрібні книги, а дату, термін повернення й нагадування вкажіть один раз, і запис створиться для кожної книги.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:02.000Z",
    slug: "loan-batch-lend",
    titleEn: "Lending several books at once",
    titleUk: "Позика кількох книг одразу",
    version: null,
  },
  {
    bodyEn:
      "The lent and borrowed pages now filter by person, by loan date, by return term, by whether a reminder is set and by whether a note is there. Everything you pick shows up as a chip above the list and can be dropped one at a time.",
    bodyUk:
      "На сторінках «Треба повернути» та «Передано іншим» з'явилися фільтри за людиною, за датою позики, за терміном повернення, за наявністю нагадування і за наявністю нотатки. Усе обране стоїть чипами над списком, і кожен знімається окремо.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:03.000Z",
    slug: "loans-advanced-filters",
    titleEn: "Advanced loan filters",
    titleUk: "Розширені фільтри позик",
    version: null,
  },
  {
    bodyEn:
      "Loan history now filters the way the active loan pages do: by direction, by person, by loan date and by return date, with quick filters for returned on time, returned late and returned with no deadline. A line above the list says how many records you are seeing out of the total.",
    bodyUk:
      "Історія позик тепер фільтрується так само, як активні позики: за напрямком, за людиною, за датою позики та за датою повернення, а швидкі фільтри ділять список на повернені вчасно, із запізненням і без визначеного строку. Над списком видно, скільки записів показано із загальної кількості.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:04.000Z",
    slug: "loan-history-filters",
    titleEn: "Loan history filters",
    titleUk: "Фільтри в історії позик",
    version: null,
  },
  {
    bodyEn:
      "While you record a loan, the caption next to each name says how many books that person is holding right now, or how many you took from them, instead of counting every loan ever. The list of people also scrolls all the way to the last name instead of stopping at the eighth.",
    bodyUk:
      "Коли ви записуєте позику, біля кожного імені видно, скільки книг ця людина тримає зараз або скільки ви взяли в неї, а не скільки позик було за весь час. Список людей тепер гортається до останнього імені, а не обривається на восьмому.",
    category: "improvement",
    publishedAt: "2026-09-06T00:00:05.000Z",
    slug: "loan-contact-holdings",
    titleEn: "Books a person is holding now",
    titleUk: "Скільки книг людина тримає зараз",
    version: null,
  },
  {
    bodyEn:
      "The people list now opens on your active contacts only. Archived people sit behind the Filters button, and when you bring them back a removable chip above the list says so, so it is always clear why someone is missing.",
    bodyUk:
      "Список людей тепер відкривається лише на активних контактах. Архівовані сховані за кнопкою «Фільтри», а коли ви їх вмикаєте, над списком стоїть знімний чип, тож завжди зрозуміло, чому когось не видно.",
    category: "improvement",
    publishedAt: "2026-09-06T00:00:06.000Z",
    slug: "loan-contacts-active-by-default",
    titleEn: "Contacts without the archived ones",
    titleUk: "Контакти без архівованих",
    version: null,
  },
  {
    bodyEn:
      "The returned-on-time card divided by every finished loan, including the ones that never had a deadline, so the share came out lower than it really was. It now counts only loans that had a deadline, and if none of them did the card says so instead of showing zero. The average duration shows a dash when there is too little data, where it used to read as zero days.",
    bodyUk:
      "Картка «Повернуто вчасно» рахувала відсоток від усіх завершених позик, зокрема тих, яким ви ніколи не ставили строку, тож частка виходила меншою за справжню. Тепер вона рахується лише серед позик зі строком, а якщо строку не було в жодної, картка так і каже замість нуля. Середня тривалість показує прочерк, коли даних замало, замість «0 днів».",
    category: "fix",
    publishedAt: "2026-09-06T00:00:07.000Z",
    slug: "loan-on-time-share",
    titleEn: "The on-time return share",
    titleUk: "Частка вчасних повернень",
    version: null,
  },
  {
    bodyEn:
      "Creating a new person while you record a loan no longer opens a second window on top of the first one: the form appears as a step inside the dialog you are already in. The date, note and reminder you have already filled in are kept, where stepping back used to wipe them.",
    bodyUk:
      "Створення нової людини під час запису позики більше не відкриває друге вікно поверх першого: форма з'являється кроком у тому самому вікні. Дата, нотатка й нагадування, які ви вже заповнили, зберігаються, хоча раніше крок назад стирав їх.",
    category: "fix",
    publishedAt: "2026-09-06T00:00:08.000Z",
    slug: "loan-contact-inline-create",
    titleEn: "Adding a person inside the loan dialog",
    titleUk: "Нова людина просто у вікні позики",
    version: null,
  },
  {
    bodyEn:
      "The spending statistics page now lets you choose the currency the money figures are shown in, and every amount and chart switches together. Nothing is converted: the page shows exactly what you spent in the currency you picked.",
    bodyUk:
      "На сторінці статистики витрат можна обрати валюту, у якій показувати гроші, і всі суми та графіки перемикаються разом. Суми не конвертуються: сторінка показує саме те, що ви витратили в обраній валюті.",
    category: "improvement",
    publishedAt: "2026-09-06T00:00:09.000Z",
    slug: "spending-statistics-currency",
    titleEn: "Currency for the spending statistics",
    titleUk: "Валюта показників у статистиці витрат",
    version: null,
  },
  {
    bodyEn:
      "Figures on the spending statistics page are clickable now: a click opens exactly the orders the figure was built from, split into in transit, received and cancelled, with a count beside each.",
    bodyUk:
      "Числа на сторінці статистики витрат тепер клікабельні: клік відкриває саме ті замовлення, з яких це число склалося, поділені на ті, що в дорозі, отримані та скасовані, з кількістю біля кожної групи.",
    category: "feature",
    publishedAt: "2026-09-06T00:00:10.000Z",
    slug: "spending-statistics-drilldown",
    titleEn: "From a figure to the orders behind it",
    titleUk: "Від числа до замовлень",
    version: null,
  },
  {
    bodyEn:
      "A change to the monthly book budget can now start from a month you choose instead of the current one, and you can just as well plan for a currency to stop having a budget from a given month. Scheduled changes are listed on the budget card, and each one can be cancelled before it takes effect.",
    bodyUk:
      "Зміну місячного бюджету на книги тепер можна застосувати з обраного місяця, а не лише з поточного, і так само можна запланувати, що з певного місяця бюджету в цій валюті не буде. Заплановані зміни перелічені на картці бюджету, і кожну можна скасувати, поки вона не набула чинності.",
    category: "improvement",
    publishedAt: "2026-09-06T00:00:11.000Z",
    slug: "book-budget-scheduled-changes",
    titleEn: "Planning the book budget ahead",
    titleUk: "Бюджет на книги наперед",
    version: null,
  },
  {
    bodyEn:
      "Clicking into the publisher field while you add or edit a book no longer closes the suggestion list that has just opened.",
    bodyUk:
      "Клік у поле видавництва, коли ви додаєте чи редагуєте книгу, більше не закриває підказки, які щойно відкрилися.",
    category: "fix",
    publishedAt: "2026-09-06T00:00:12.000Z",
    slug: "publisher-picker-stays-open",
    titleEn: "The publisher list stays open",
    titleUk: "Список видавництв не закривається",
    version: null,
  },
  {
    bodyEn:
      "The quotes page has two new side blocks. The first brings back one quote a day from your own archive, saved at least 30 days ago, with the book, the page and how long ago you wrote it down, and a button to read it in full. The pick stays the same all day, skips the quotes you have seen recently and never takes one marked as a spoiler. The second, for a month after you finish a book, reminds you how many quotes you collected from it and how many of those are favorites or carry a comment, and takes you straight to that book's quotes. Both blocks are there on a phone too, in the page overview, and stay away when there is nothing to show.",
    bodyUk:
      "На сторінці цитат збоку з'явилися два блоки. Перший щодня повертає одну цитату з вашого архіву, збережену щонайменше 30 днів тому: книга, сторінка, як давно ви її записали, і кнопка, щоб прочитати її повністю. Вибір тримається цілий день, не повторює нещодавно показані цитати й ніколи не бере ті, що позначені спойлером. Другий протягом місяця після того, як ви дочитали книгу, нагадує, скільки цитат ви з неї зібрали і скільки з них улюблені чи з коментарем, та веде одразу до цитат саме цієї книги. Обидва блоки є і на телефоні, в огляді сторінки, і зникають, коли показувати нема чого.",
    category: "feature",
    publishedAt: "2026-09-11T00:00:00.000Z",
    slug: "quote-rediscovery-and-recap",
    titleEn: "Quotes that come back to you",
    titleUk: "Цитати, які повертаються",
    version: null,
  },
  {
    bodyEn:
      "The quotes page used to narrow the list to one book at a time. The Filters button now opens a panel where you can pick several books, several authors and a range of dates the quotes were added in, and it offers only the books and authors you actually have quotes from. The quick filters now carry counts, so before you click you can see how many quotes each one would show. Active filters appear as removable chips that you can clear one by one or all at once with Clear all, and a line beneath them says how many quotes are shown out of how many. Clearing filters no longer resets your sort order.",
    bodyUk:
      "Раніше список цитат можна було звузити лише до однієї книги. Тепер кнопка «Фільтри» відкриває панель, де можна обрати кілька книг, кілька авторів і проміжок дат, коли цитати було додано, причому там є тільки ті книги й автори, цитати з яких у вас справді є. Швидкі фільтри тепер мають лічильники, тож ще до кліку видно, скільки цитат покаже кожен. Активні фільтри з'являються знімними чипами, які можна прибрати по одному або всі разом кнопкою «Очистити все», а рядок під ними підказує, скільки цитат показано і скільки їх усього. Скидання фільтрів більше не змінює сортування.",
    category: "feature",
    publishedAt: "2026-09-11T00:00:01.000Z",
    slug: "quotes-filters-sheet",
    titleEn: "More ways to filter quotes",
    titleUk: "Більше способів фільтрувати цитати",
    version: null,
  },
  {
    bodyEn:
      "The quotes page has a Grid and List switch in the toolbar. Grid keeps two equal columns, and List gives every quote the full width. Cards now keep the same width whether a quote runs two lines or twenty. Numbered pages are gone: the list grows with a Load more button, as on the dedications page, and changing a filter takes you back to the start of the list. The button for adding a quote has moved out of the filter bar into the page header.",
    bodyUk:
      "На панелі інструментів сторінки цитат з'явився перемикач між сіткою та списком. У сітці дві однакові колонки, а в списку кожна цитата займає всю ширину. Картки тепер однакової ширини, чи то цитата на два рядки, чи на двадцять. Нумерованих сторінок більше немає: список доповнюється кнопкою «Показати ще», як на сторінці присвят, а зміна фільтра повертає вас на початок списку. Кнопка додавання цитати переїхала з панелі фільтрів до заголовка сторінки.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:02.000Z",
    slug: "quotes-grid-list-view",
    titleEn: "Quotes as a grid or a list",
    titleUk: "Цитати сіткою або списком",
    version: null,
  },
  {
    bodyEn:
      "The summary row on the quotes page used to repeat the numbers the quick filters already show. It now has four cards: how many books you have quotes from, how many quotes such a book gets on average, the book you quote most and the author you quote most. A quote from a book with two authors counts for both of them. When several books or authors share the top count, the card tells you how many share it instead of naming one, and when every book holds a single quote it says so. The statistics block in the side panel is gone, since the cards now cover it.",
    bodyUk:
      "Рядок підсумків на сторінці цитат раніше повторював ті самі числа, що вже є на швидких фільтрах. Тепер у ньому чотири картки: зі скількох книг у вас є цитати, скільки цитат у середньому припадає на таку книгу, книга, з якої у вас найбільше цитат, і автор, якого ви цитуєте найчастіше. Цитата з книги двох авторів зараховується кожному з них. Якщо першість ділять кілька книг чи авторів, картка не називає когось одного, а показує, скільки їх. Коли ж у кожній книзі лише по одній цитаті, картка так і каже. Блок статистики в бічній панелі прибрано, бо картки його замінили.",
    category: "feature",
    publishedAt: "2026-09-11T00:00:03.000Z",
    slug: "quotes-overview-cards",
    titleEn: "A summary of your quotes",
    titleUk: "Підсумки ваших цитат",
    version: null,
  },
  {
    bodyEn:
      "Deleting a search down to one character used to leave the list filtered by the longer search from a moment before, so the field and the results no longer matched. The only ways out were the clear button or typing a second character back. Now a search that is too short to run clears the search, so the list always matches what the field shows. On the quotes page the search hint also tells you what it looks through: the quote, the book, the author and your comment.",
    bodyUk:
      "Коли ви стирали пошук до одного символу, список лишався відфільтрованим за попереднім, довшим запитом, і поле пошуку розходилося з результатами. Позбутися цього можна було лише кнопкою очищення або дописавши другий символ. Тепер надто короткий запит просто скидає пошук, тож список завжди відповідає тому, що написано в полі. А на сторінці цитат підказка в полі пошуку тепер пояснює, що шукати можна за цитатою, книгою, автором або коментарем.",
    category: "fix",
    publishedAt: "2026-09-11T00:00:04.000Z",
    slug: "search-short-draft",
    titleEn: "Search after erasing letters",
    titleUk: "Пошук після стирання літер",
    version: null,
  },
  {
    bodyEn:
      "In the purchase dynamics section of the spending statistics page, the chart now has a card beside it, and on a phone or tablet the card moves below the chart. When you are not comparing periods, the card lists up to three key facts of the period, such as the month you spent the most in. When you compare, it lists up to four noticeable changes, and if there are none it falls back to the key facts instead of staying empty. The hint over a bar now names that bar's own period and shows its value, plus the matching value from the period you compare with. The percent change in that hint is fixed too: growth of 5,206% used to read as 52.1%.",
    bodyUk:
      "У розділі «Динаміка покупок» на сторінці статистики витрат поруч із графіком тепер є окрема картка, а на телефоні й планшеті вона опускається під графік. Коли порівняння вимкнене, картка показує до трьох ключових фактів за період, наприклад місяць із найбільшими витратами. Коли ви порівнюєте періоди, вона показує до чотирьох помітних змін, а якщо таких немає, повертається до ключових фактів і не лишається порожньою. Підказка над стовпчиком тепер називає період саме цього стовпчика й показує його значення, а під час порівняння ще й значення з відповідного періоду. Виправлено й відсоток зміни в цій підказці: зростання на 5206% раніше показувалося як 52,1%.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:05.000Z",
    slug: "spending-dynamics-insights",
    titleEn: "Insights beside purchase dynamics",
    titleUk: "Висновки поруч із динамікою покупок",
    version: null,
  },
  {
    bodyEn:
      "On the spending statistics page, the block about what drives the actual cost of a book now takes you step by step from a book's average starting price to its actual cost. In between you see how much discounts, delivery and the gap with the order total moved the price, and the page says in words how far above or below the starting price the actual cost ended up. The delivery and discount cards below it are more detailed now. For delivery you see how many orders had it, how much delivery comes to per book on average and its share of all spend. For discounts you see how many orders had one, what share of the book price before the discount they made up and how much you saved per book on average.",
    bodyUk:
      "На сторінці статистики витрат блок «Що впливає на фактичну вартість книги» тепер крок за кроком веде від середньої початкової ціни книги до її фактичної вартості. Між ними видно, наскільки ціну змінили знижки, доставка та різниця з підсумком замовлення, і словами пояснено, на скільки фактична вартість вийшла дорожчою чи дешевшою за початкову ціну. Картки із загальними сумами доставки та знижок під ним тепер докладніші. Для доставки видно, скільки замовлень було з доставкою, скільки доставки в середньому припадає на одну книгу і яку частку всіх витрат вона становить. Для знижок видно, скільки замовлень було зі знижкою, яку частку від ціни книг до знижки вони становили і скільки в середньому заощаджено на одній книзі.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:06.000Z",
    slug: "spending-price-bridge",
    titleEn: "From starting price to actual cost",
    titleUk: "Від початкової ціни до фактичної вартості",
    version: null,
  },
  {
    bodyEn:
      "On the spending statistics page, the store ranking and the store comparison now sit together in one Stores section, and the ranking pages through five stores at a time. Each store in the ranking shows the actual cost per book when you rank by spend, or books per order when you rank by orders or books. In the ranking by spend, the best value store is marked with a crown. The comparison chart now has labelled axes, so it is clear it sets the actual cost per book in a store against its average order. Clicking a store's point or choosing it from the keyboard now keeps the link to that store's orders open under the chart, where it used to vanish as soon as you moved the pointer toward it. The note on why some stores are missing from the chart now opens with a tap too.",
    bodyUk:
      "На сторінці статистики витрат рейтинг магазинів і їх порівняння тепер зібрані в одному розділі «Магазини», а рейтинг гортається по п'ять магазинів на сторінку. Кожен магазин у рейтингу показує фактичну вартість книги, коли обрано «Витрати», або скільки книг припадає на замовлення, коли обрано «Замовлення» чи «Книги». У рейтингу за витратами найвигідніший магазин позначено короною. Діаграма порівняння тепер має підписані осі, тож одразу видно, що вона зіставляє фактичну вартість книги в магазині із середнім чеком. Якщо натиснути на точку магазину або вибрати її з клавіатури, посилання на його замовлення тепер лишається під діаграмою, хоча раніше зникало, щойно ви вели до нього курсор. Пояснення, чому деяких магазинів немає на діаграмі, тепер відкривається й дотиком.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:07.000Z",
    slug: "spending-store-comparison",
    titleEn: "Stores ranked and compared",
    titleUk: "Рейтинг і порівняння магазинів",
    version: null,
  },
  {
    bodyEn:
      "The purchase calendar now sits higher on the spending statistics page, and under the legend it says how many orders it left out because they have no order date. If the calendar is empty, it tells you why: nothing was bought in the selected period, one year inside a longer period had no purchases, or none of your orders has an order date. Shading now follows how your active days are spread, so one very busy day no longer turns every other day pale, and two days with similar activity get a similar shade. Only the months the period covers get a label, and on a short period the label no longer disappears.",
    bodyUk:
      "Календар покупок тепер стоїть вище на сторінці статистики витрат, а під легендою видно, скільки замовлень він не показав, бо в них немає дати оформлення. Якщо календар порожній, він пояснює причину: за вибраний період нічого не куплено, в одному з років довшого періоду покупок не було або жодне ваше замовлення не має дати оформлення. Насиченість кольору тепер залежить від того, як розподілені ваші активні дні, тож один дуже активний день більше не робить блідими всі інші, а два дні зі схожою активністю мають схожий відтінок. Підпис отримують лише ті місяці, які охоплює період, і в короткому періоді він більше не зникає.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:08.000Z",
    slug: "purchase-calendar-coverage",
    titleEn: "A clearer purchase calendar",
    titleUk: "Зрозуміліший календар покупок",
    version: null,
  },
  {
    bodyEn:
      "Records on the spending statistics page now leave out everything cancelled, so neither a cancelled order nor a cancelled book in an order can set a record, even when the rest of the page counts cancelled orders. When several results are tied, the record shows up to three of them. The record for the most books bought in one store now appears as well. Clicking the highest spending month opens the orders from only the part of that month inside the period you chose. The most expensive orders now come five per page, and the ranking numbers carry on from one page to the next.",
    bodyUk:
      "Рекорди на сторінці статистики витрат тепер не враховують нічого скасованого, тож ні скасоване замовлення, ні скасована книга в замовленні більше не можуть встановити рекорд, навіть коли решта сторінки враховує скасовані замовлення. Якщо кілька результатів рівні, у рекорді видно до трьох із них. Також з'явився рекорд за кількістю книг, куплених в одному магазині. Клік по місяцю з найбільшими витратами відкриває замовлення лише за ту частину місяця, яка входить у вибраний період. Найдорожчі замовлення тепер розбиті на сторінки по п'ять, і нумерація місць не починається заново на кожній сторінці.",
    category: "improvement",
    publishedAt: "2026-09-11T00:00:09.000Z",
    slug: "spending-records-ties",
    titleEn: "Records and the most expensive orders",
    titleUk: "Рекорди й найдорожчі замовлення",
    version: null,
  },
  {
    bodyEn:
      "On the spending statistics page, the longest bar in the delivery statuses and active orders blocks always filled its whole track, even when the number beside it said something else. Every bar now shows its real share of the total. The active orders block keeps all four age groups visible even when some are empty, and orders without an order date sit apart under a divider. When you compare periods, each delivery status shows how much its count went up or down, and on a wide screen the two cards now line up at the same height.",
    bodyUk:
      "На сторінці статистики витрат найдовша смуга в блоках «Статуси доставки» та «Активні замовлення» завжди заповнювала всю шкалу, хоча число поруч показувало інше. Тепер кожна смуга показує справжню частку від загальної кількості. Блок активних замовлень показує всі чотири групи за часом від оформлення, навіть якщо якась із них порожня, а замовлення без дати оформлення стоять окремо, під роздільною лінією. Під час порівняння періодів кожен статус доставки показує, на скільки змінилася його кількість, а на широкому екрані обидві картки тепер однакової висоти.",
    category: "fix",
    publishedAt: "2026-09-11T00:00:10.000Z",
    slug: "delivery-status-bars-share",
    titleEn: "Delivery bars show the real share",
    titleUk: "Смуги доставки показують справжню частку",
    version: null,
  },
  {
    bodyEn:
      "Notes now have their own section in the sidebar with two pages, Book notes and Series notes, and your old links to notes still open. Each page has its own summary cards, search, sorting and a Filters panel whose counts update as you pick other filters. Quick chips show all notes, favorites, pinned notes, notes without spoilers or only those with spoilers, and you can switch between a grid and a list. Cards have a new look and open in full in a separate window, and a note marked as a spoiler stays hidden until you choose to reveal it. A series note no longer asks for a chapter or page.",
    bodyUk:
      "Нотатки тепер мають окремий розділ у бічному меню з двома сторінками: «Нотатки книг» і «Нотатки до серій», а ваші старі посилання на нотатки й далі відкриваються. На кожній сторінці є свої картки підсумків, пошук, сортування та панель «Фільтри», лічильники в якій оновлюються, коли ви обираєте інші фільтри. Швидкі фільтри показують усі нотатки, улюблені, закріплені, без спойлерів або лише зі спойлерами, а вигляд можна перемикати між сіткою та списком. Картки отримали новий вигляд і відкриваються повністю в окремому вікні, а нотатка зі спойлером лишається прихованою, доки ви її не відкриєте. Нотатка до серії більше не просить вказати розділ чи сторінку.",
    category: "improvement",
    publishedAt: "2026-09-19T00:00:00.000Z",
    slug: "notes-books-and-series-pages",
    titleEn: "Separate pages for book and series notes",
    titleUk: "Окремі сторінки нотаток книг і серій",
    version: null,
  },
  {
    bodyEn:
      "The book notes page has two new side blocks. Revisit a note brings back one of your earlier notes, and After finishing shows how many notes, favorites and pinned notes you left on a book you recently finished, with a link to them. On the series notes page, Before you continue the series gathers what to recall from the previous parts before you start the next book or while you are reading it.",
    bodyUk:
      "На сторінці нотаток книг збоку з'явилися два блоки. «Згадати нотатку» повертає одну з ваших давніших нотаток, а «Після завершення» показує, скільки нотаток, улюблених і закріплених ви залишили до нещодавно дочитаної книги, і веде до них. На сторінці нотаток до серій блок «Перед продовженням серії» збирає те, що варто згадати з попередніх частин перед наступною книгою або під час її читання.",
    category: "feature",
    publishedAt: "2026-09-19T00:00:01.000Z",
    slug: "notes-contextual-reminders",
    titleEn: "Notes that remind you in time",
    titleUk: "Нотатки, що нагадують вчасно",
    version: null,
  },
  {
    bodyEn:
      'When you add a book to a series, the publisher field now fills in on its own: we take the publisher that most books of that series already have, and a note under the field says which one it is and how many books it covers. You can change it or clear it. On the series page, a publisher shared by several books now shows how many, like "Vivat (5), КСД (2)".',
    bodyUk:
      "Коли ви додаєте книгу до серії, поле видавництва тепер заповнюється автоматично: підставляємо те, яке стоїть у більшості книг цієї серії, а під полем видно, яке саме і скільки книг воно охоплює. Значення можна змінити або очистити. На сторінці серії біля видавництва, спільного для кількох книг, тепер видно їхню кількість, наприклад «Vivat (5), КСД (2)».",
    category: "feature",
    publishedAt: "2026-09-22T00:00:00.000Z",
    slug: "series-publisher-suggestion",
    titleEn: "Series publisher suggestion",
    titleUk: "Підказка видавництва серії",
    version: null,
  },
  {
    bodyEn:
      "Saving the Edit book form used to erase the page count even if you never touched that field, and a book in transit also lost the Price in its delivery details. Both numbers now stay as you saved them, whether you change another field or save without changing anything.",
    bodyUk:
      "Раніше кожне збереження форми «Редагувати книгу» стирало кількість сторінок, навіть якщо ви цього поля не торкалися, а в книги в дорозі зникала ще й «Вартість» у деталях доставки. Тепер обидва числа лишаються такими, як ви їх зберегли, хоч ви змінюєте інше поле, хоч зберігаєте форму взагалі без змін.",
    category: "fix",
    publishedAt: "2026-09-22T00:00:01.000Z",
    slug: "book-form-keeps-numbers",
    titleEn: "Book edits keep the page count and price",
    titleUk: "Редагування книги зберігає кількість сторінок і вартість",
    version: null,
  },
  {
    bodyEn:
      'Genres and tags no longer share one page with a switch: the menu now has two separate items, Genres and Tags. The Genres page has search, sorting, quick filters and six summary cards, and its genre cards sit three to a row, show book covers and how many you have read, and open your library filtered by that genre. The side blocks Not visited in a while, New for you and Something to rate suggest where to look next. Tags can be shown as a grid or a list, the page opens with the newest tags first, and Edit and Delete now sit in a menu on each tag. In Tag structure each type has its own icon, Where they’re used shows the split as one bar with a legend, and the numbers now say what they count, like "28 tags · 88%".',
    bodyUk:
      "Жанри й теги більше не ділять одну сторінку з перемикачем: у меню тепер два окремі пункти, «Жанри» і «Теги». На сторінці жанрів є пошук, сортування, швидкі фільтри й шість карток підсумків, а картки жанрів стоять по три в ряд, показують обкладинки книг і скільки з них прочитано та відкривають бібліотеку з цим жанром. Бічні блоки «Давно не повертались», «Новий для вас» і «Є що оцінити» підказують, куди зазирнути далі. Теги можна переглядати сіткою або списком, сторінка відкривається з новими тегами на початку, а «Редагувати» й «Видалити» тепер у меню кожного тегу. У блоці «Структура тегів» кожен тип має свою іконку, «Де використовуються» показує розподіл однією смугою з легендою, а біля чисел тепер видно, що саме пораховано, наприклад «28 тегів · 88%».",
    category: "improvement",
    publishedAt: "2026-09-23T00:00:00.000Z",
    slug: "genres-and-tags-pages",
    titleEn: "Separate Genres and Tags pages",
    titleUk: "Окремі сторінки жанрів і тегів",
    version: null,
  },
  {
    bodyEn:
      "The Publishers page now has search, twelve sort options, quick and advanced filters, four summary cards and a Needs attention block that leads to books without a publisher, and the search and filters bar spans the full page width. Publisher cards are lighter and more compact, reading top to bottom as name, books and rating, three stats and the date of the latest addition, and cards in one row line up with each other. In Still unread the publisher and its unread book count fit on one line, and in Best rated the rating sits on the right with the number of ratings under the name. A publisher's page has two tabs: Overview, with the latest added book, what you are reading now, your wishlist and series, and Books, with all of that publisher's books, search and filters. When you edit your own publisher you can search the country list, and a publisher can be deleted only when no books are linked to it.",
    bodyUk:
      "Сторінка «Видавництва» тепер має пошук, дванадцять варіантів сортування, швидкі й розширені фільтри, чотири картки підсумків і блок «Потребують уваги», що веде до книг без видавництва, а пошук і фільтри займають усю ширину сторінки. Картки видавництв стали легшими й компактнішими: згори донизу йдуть назва, книги й рейтинг, три показники та дата останнього поповнення, а картки в одному ряду вирівняні між собою. У блоці «Ще не прочитано» видавництво й кількість непрочитаних книг уміщуються в один рядок, у «Найкраще оцінено» оцінка тепер праворуч, а кількість оцінок під назвою. Сторінка видавництва має дві вкладки: «Огляд» з останньою доданою книгою, тим, що ви зараз читаєте, списком бажань і серіями, та «Книги» з усіма книгами цього видавництва, пошуком і фільтрами. Під час редагування власного видавництва країну можна знайти пошуком, а видалити видавництво можна лише тоді, коли до нього не прив'язано жодної книги.",
    category: "improvement",
    publishedAt: "2026-09-23T00:00:01.000Z",
    slug: "publishers-archive-rework",
    titleEn: "Reworked publisher pages",
    titleUk: "Оновлені сторінки видавництв",
    version: null,
  },
  {
    bodyEn:
      "While you are reading a book, its Characters tab leaves out anyone whose first appearance is recorded later than the page you are on. They are missing from the list, the counts and search, and their page says the character is unavailable in this book. Once you finish the book, that limit lifts. The edit page has a new Spoilers section where you choose which fields stay hidden in this book until you press Show: the name, status, details, appearance, species, image or your impression. There you can also hide that the character appears in the book at all, and the rest of your settings are kept.",
    bodyUk:
      "Поки ви читаєте книгу, вкладка «Персонажі» не показує тих, чия перша поява записана далі за сторінку, на якій ви зараз. Їх немає ні в списку, ні в лічильниках, ні в пошуку, а їхня сторінка повідомляє, що персонаж недоступний у цій книзі. Щойно ви дочитаєте книгу, це обмеження знімається. На сторінці редагування з'явився розділ «Спойлери», де можна вибрати, які поля в цій книзі будуть приховані, доки ви не натиснете «Показати»: ім'я, статус, дані, зовнішність, вид, зображення чи ваше враження. Там само можна приховати сам факт появи персонажа в книзі, і решта налаштувань при цьому збережеться.",
    category: "feature",
    publishedAt: "2026-09-23T00:00:02.000Z",
    slug: "characters-spoiler-guard",
    titleEn: "Characters without spoilers",
    titleUk: "Персонажі без спойлерів",
    version: null,
  },
  {
    bodyEn:
      "A character now opens on its own page instead of a side panel: first what is recorded about it in this book, then its general profile and every other book it appears in. You now edit a character on a separate page too, where the shared details and the details for this book are saved separately, so if one part fails to save, the other is kept. Instead of two ways to add a character there is now one Add character window: search by name, add someone from another book in one click, or create a new one with just a name. You now delete a character entirely from its page, and the confirmation lists everything that goes with it.",
    bodyUk:
      "Персонаж тепер відкривається на окремій сторінці, а не в бічній панелі: спершу те, що записано про нього в цій книзі, далі загальний профіль і всі інші книги, де він з'являється. Редагувати персонажа тепер теж можна на окремій сторінці, де загальні дані й дані цієї книги зберігаються окремо, тож якщо одна частина не збережеться, друга не пропаде. Замість двох способів додати персонажа тепер є одне вікно «Додати персонажа»: шукайте за іменем, додайте когось з іншої книги одним кліком або створіть нового, вказавши лише ім'я. Повністю видалити персонажа тепер можна на його сторінці, і вікно підтвердження перелічує все, що зникне разом із ним.",
    category: "feature",
    publishedAt: "2026-09-24T00:00:00.000Z",
    slug: "characters-own-page",
    titleEn: "A page for every character",
    titleUk: "Окрема сторінка для кожного персонажа",
    version: null,
  },
  {
    bodyEn:
      "A character's other names are now split into those used in every book and those that belong only to this book, and search on the Characters tab finds the character by them too. In the Role in the story section you can mark a point-of-view character, set the narrator type and record the first appearance: chapter, page and a note. New characters no longer get Supporting importance and Alive status by default. Until you choose, they show Not specified, and characters you already have keep their values. Name, image, species and your attitude can be set for this book only, and each field shows whether the main value is in use and lets you switch back to it.",
    bodyUk:
      "Інші імена персонажа тепер поділено на ті, що діють в усіх книгах, і ті, що належать лише цій книзі, а пошук на вкладці «Персонажі» знаходить його й за ними. У розділі «Роль у розповіді» можна позначити POV-персонажа, вказати тип наратора і записати першу появу: розділ, сторінку та нотатку. Нові персонажі більше не отримують автоматично важливість «Другорядний» і статус «Живий». Поки ви нічого не вибрали, там стоїть «Не вказано», а вже додані персонажі зберігають свої значення. Ім'я, зображення, вид і ваше ставлення можна задати лише для цієї книги, а кожне поле показує, чи діє основне значення, і дає до нього повернутися.",
    category: "improvement",
    publishedAt: "2026-09-24T00:00:01.000Z",
    slug: "character-book-details",
    titleEn: "Character details per book",
    titleUk: "Дані персонажа для кожної книги",
    version: null,
  },
  {
    bodyEn:
      "Every tag now shows in its own color everywhere, the way it does on the Tags page: on book cards, on the book page, and in the tags field of the book form along with its suggestions. The tag filter on All books, Favorites, Wishlist and Reading queue shows each tag in its color, and the tags you pick look the same in the Filters panel and above the book list. If you opened a filter from a link, selected tags beyond the first twenty used to show as unknown, and now each one shows its name and color. When you add or edit a tag, the color picker names the chosen color and shows how the tag will look, and the Tag palette block on the Tags page shows each color with its tag count underneath.",
    bodyUk:
      "Кожен тег тепер скрізь має свій колір, як на сторінці «Теги»: у картках книг, на сторінці книги та в полі тегів у формі книги разом із підказками. У фільтрі за тегами на сторінках «Усі книги», «Улюблені», «Список бажань» і «Черга читання» кожен тег теж у своєму кольорі, і так само виглядають вибрані теги в панелі «Фільтри» та над списком книг. Раніше фільтр, відкритий за посиланням, показував вибрані теги поза першою двадцяткою як невідомі, а тепер кожен має свою назву й колір. Під час додавання чи редагування тегу вибір кольору називає обраний колір і показує, як виглядатиме тег, а в блоці «Палітра тегів» на сторінці «Теги» під кожним кольором видно кількість тегів.",
    category: "improvement",
    publishedAt: "2026-09-24T00:00:02.000Z",
    slug: "tag-colors-everywhere",
    titleEn: "Tags in their own colors",
    titleUk: "Теги у власних кольорах",
    version: null,
  },
  {
    bodyEn:
      'If you opened your books from a genre link, the genre was applied, but the Filters panel only said "1 genre" and the genre itself was buried deep in the list. Now a field with one selected value shows its name, and every selected value appears under the field, where you can remove it. When you open the list, the selected options come first. This works in the Filters panel on the books, series, lists, notes and quotes pages.',
    bodyUk:
      "Якщо ви відкривали книги за посиланням жанру, жанр застосовувався, але панель «Фільтри» показувала лише «1 жанр», а сам жанр губився глибоко в списку. Тепер, коли вибрано одне значення, поле показує його назву, а кожне вибране значення видно під полем, і там його можна прибрати. Коли ви розгортаєте список, вибрані варіанти йдуть першими. Це працює в панелі «Фільтри» на сторінках книг, серій, списків, нотаток і цитат.",
    category: "fix",
    publishedAt: "2026-09-24T00:00:03.000Z",
    slug: "facet-filter-selected-values",
    titleEn: "Selected values in filters",
    titleUk: "Вибрані значення у фільтрах",
    version: null,
  },
  {
    bodyEn:
      "Quick filters in the library and on the Favorites, To return, Lent out, Dedications, Books in transit and Publishers pages now show how many results each one opens under your current search and advanced filters. Before, most of them showed library-wide totals that did not change as you searched, Books in transit hid its numbers during a search, and Publishers had none at all. A filter at zero stays clickable, All gets a count too, and while the numbers load or refresh the filters stay in place at the same width, so the row no longer jumps. Counts look the same on every page, including notes, tags, genres, quotes and lists, and on a phone every filter is easier to tap. On the loans pages, the line that says how many loans are shown now counts them against the loans that match your search, not against every active loan.",
    bodyUk:
      "Швидкі фільтри в бібліотеці та на сторінках «Улюблені», «Треба повернути», «Передано іншим», «Присвяти», «Книги в дорозі» й «Видавництва» тепер показують, скільки результатів відкриє кожен із них з урахуванням поточного пошуку та розширених фільтрів. Раніше більшість із них показувала загальні цифри по всій бібліотеці, які не змінювалися під час пошуку, сторінка «Книги в дорозі» ховала числа, щойно ви щось шукали, а на сторінці «Видавництва» їх не було зовсім. Фільтр із нулем лишається активним, фільтр «Усі» теж показує свою кількість, а поки числа завантажуються чи оновлюються, фільтри стоять на місці й не змінюють ширини, тож рядок більше не стрибає. Кількості виглядають однаково на всіх сторінках, зокрема в нотатках, тегах, жанрах, цитатах і списках, а на телефоні в кожен фільтр легше влучити пальцем. На сторінках позик рядок «Показано … із …» тепер порівнює показані позики з тими, що відповідають пошуку, а не з усіма активними.",
    category: "improvement",
    publishedAt: "2026-09-24T00:00:04.000Z",
    slug: "quick-filter-counts",
    titleEn: "Quick filters count what they show",
    titleUk: "Швидкі фільтри рахують те, що показують",
    version: null,
  },
  {
    bodyEn:
      "The library, favorites, lists, tags, genres, publishers, loans, deliveries, notes, quotes, dedications, characters and a book's event timeline no longer make you press a button to see more. The next part of the list loads on its own as you scroll down, a little before you reach the end. If it fails to load, everything already on screen stays put and a button to try again appears at the bottom. Before, a failed load could replace the whole list with an error message.",
    bodyUk:
      "Бібліотека, улюблені, списки, теги, жанри, видавництва, позики, доставки, нотатки, цитати, присвяти, персонажі та хронологія подій книги більше не просять натискати «Показати ще». Наступна частина списку підвантажується сама, поки ви гортаєте донизу, ще до того, як дійдете до кінця. Якщо завантажити її не вдалося, усе вже показане лишається на екрані, а внизу з'являється кнопка, щоб спробувати ще раз. Раніше в такому разі замість усього списку могло з'явитися повідомлення про помилку.",
    category: "improvement",
    publishedAt: "2026-09-25T00:00:00.000Z",
    slug: "endless-scroll",
    titleEn: "Endless scrolling in lists",
    titleUk: "Нескінченна прокрутка списків",
    version: null,
  },
  {
    bodyEn:
      "When you add a new book to a series, including from the series page, its genres now fill in on their own. If the series has its own genres, we use those; otherwise we take up to five genres that more than half of the books in the series share, so a series with a single book passes on that book's genres. A note under the field says where the genres came from, and you can change them. If you already picked genres yourself, the form keeps them and offers the series genres as a suggestion instead.",
    bodyUk:
      "Коли ви додаєте нову книгу до серії, зокрема зі сторінки серії, її жанри тепер заповнюються автоматично. Якщо в серії вказано власні жанри, підставляємо їх, а якщо ні, беремо до п'яти жанрів, які мають більше половини книг серії, тож серія з однією книгою передає жанри саме цієї книги. Під полем видно, звідки взялися жанри, і їх можна змінити. Якщо ви вже обрали жанри самі, форма їх не замінює, а пропонує взяти жанри серії.",
    category: "feature",
    publishedAt: "2026-09-26T00:00:00.000Z",
    slug: "series-genres-prefill",
    titleEn: "Genres from the series",
    titleUk: "Жанри з серії",
    version: null,
  },
  {
    bodyEn:
      "In the event timeline you can now mark an event as a Spoiler. With the Spoiler guard on, these events and any event beyond your current page stay hidden in the timeline view, the list and the event window until you choose Show event. Timelines now use the same eight colors as tags: a new timeline gets the first color not yet taken, and your existing timelines got colors from the new palette. The Overview shows the whole book at a glance, each summary card or chart opens the matching events with fresh filters instead of adding to the ones you had, and Filters has a new Without a chapter option. The event form is split into sections you can collapse, and following a related event keeps you in the same window.",
    bodyUk:
      "У хронології подій тепер можна позначити подію як «Спойлер». Коли увімкнено «Захист від спойлерів», такі події, а також усі, що стоять далі вашої поточної сторінки, приховані у стрічці, списку та вікні події, доки ви не натиснете «Показати подію». Часові лінії тепер мають ті самі вісім кольорів, що й теги: нова лінія отримує перший ще не зайнятий колір, а наявні лінії отримали кольори з нової палітри. «Огляд» показує всю книгу одразу, кожна картка підсумків і діаграма відкриває відповідні події з чистими фільтрами замість того, щоб додаватися до попередніх, а у «Фільтрах» з'явився пункт «Без зазначеного розділу». Форму події розбито на розділи, які можна згортати, а пов'язана подія відкривається в тому самому вікні.",
    category: "improvement",
    publishedAt: "2026-09-26T00:00:01.000Z",
    slug: "timeline-spoilers-and-palette",
    titleEn: "Timeline spoilers and colors",
    titleUk: "Спойлери й кольори в хронології",
    version: null,
  },
  {
    bodyEn:
      "A character's Species field is now a search instead of free text, over a shared list of 114 ready-made species such as human, elf, orc, vampire and dragon, each found by its Ukrainian or English name. Before you type, it shows Popular and Your recent species, and below them you can scroll through the whole list: your own species first, then the ready-made ones by category. If nothing fits, create your own species right in the field: only you can see it, and if one with the same or a similar name already exists, the field shows it first so you don't end up with a duplicate. In Manage your own species you can search your list, filter it by In use or Not used with a count on each, and use one menu on each row to rename a species, delete it, or merge it into another so its characters move over. Renaming shows similar species and offers to merge into one that already has the new name, and a species that is still in use cannot be deleted: the window says why and offers to merge it instead. Species in this book works the same way, and spoiler hiding still applies to it. The species your characters already had are kept: names that match the list now point to it, and the rest became your own species.",
    bodyUk:
      "Поле «Вид» у персонажа тепер працює як пошук, а не як вільний текст: воно шукає у спільному переліку зі 114 готових видів, як-от людина, ельф, орк, вампір і дракон, і знаходить кожен за українською або англійською назвою. Поки ви нічого не ввели, поле показує «Популярні» та «Ваші нещодавні», а нижче можна прогорнути весь перелік: спершу ваші власні види, потім готові, згруповані за категоріями. Якщо потрібного немає, створіть власний вид просто в полі: його бачите лише ви, а якщо вид із такою самою чи схожою назвою вже є, поле спершу покаже його, щоб не з’явився дублікат. У вікні «Керування власними видами» є пошук і фільтри «Використовуються» та «Не використовуються» з кількістю видів, а через одне меню в рядку вид можна перейменувати, видалити або об’єднати з іншим, щоб його персонажі перейшли до того виду. Під час перейменування видно схожі види й можна одразу об’єднати з тим, що вже має таку назву, а вид, який ще використовується, видалити не можна: вікно пояснить чому й запропонує натомість об’єднати його з іншим. Поле «Вид у цій книзі» працює так само, і приховування спойлерів на нього теж діє. Види, які вже були у ваших персонажів, збереглися: назви, що є в переліку, тепер посилаються на нього, а решта стали вашими власними видами.",
    category: "feature",
    publishedAt: "2026-10-10T00:00:00.000Z",
    slug: "character-species-catalog",
    titleEn: "Species catalog for characters",
    titleUk: "Каталог видів для персонажів",
    version: null,
  },
  {
    bodyEn:
      "If you created the same publisher twice, you can now merge the extra one into the right one. On your own publisher's page, open the actions menu, choose Merge into another and pick where its books should go: one of your other publishers or one from the catalog. Every book moves over, including those in the trash, and the emptied duplicate is removed, while a catalog publisher you merge into stays exactly as it was. Before, a publisher whose books were all in the trash could still be deleted, and those books quietly lost their publisher. Now a publisher with any linked books, in the trash or not, can't be deleted, and the delete window offers Merge into another instead.",
    bodyUk:
      "Якщо ви випадково створили те саме видавництво двічі, тепер зайве можна обʼєднати з потрібним. На сторінці власного видавництва відкрийте меню дій, виберіть «Обʼєднати з іншим» і вкажіть, куди перенести книги: до іншого вашого видавництва чи до видавництва з каталогу. Туди переходять усі його книги, зокрема ті, що в кошику, після чого порожній дублікат видаляється, а видавництво з каталогу, до якого ви їх переносите, лишається без жодних змін. Раніше видавництво, усі книги якого були в кошику, все одно можна було видалити, і ці книги непомітно втрачали видавництво. Тепер видавництво, до якого привʼязана хоч одна книга, у кошику чи ні, видалити не можна, а вікно видалення натомість пропонує «Обʼєднати з іншим».",
    category: "feature",
    publishedAt: "2026-10-13T00:00:00.000Z",
    slug: "publisher-merge",
    titleEn: "Merging duplicate publishers",
    titleUk: "Обʼєднання дублікатів видавництв",
    version: null,
  },
  {
    bodyEn:
      'When you type a publisher in the book form, the name is now compared with every name each publisher has and with its Latin or Cyrillic spelling, so "Віват" finds "Видавництво Vivat". A publisher that already has this name is listed under This publisher already exists, and close matches are listed under Similar publishers. If a publisher was found by one of its other names, the name that matched is now shown under it. A name you typed but did not pick from the list no longer disappears when you save the book: if one publisher matches, it is used, if several do, you are asked to choose, and if none does, you are asked to confirm a new publisher. If the check fails, the suggestion list and the Edit publisher window now say so, and if you enter a name there that is already taken, you see which publisher uses it. Before, a publisher whose name matched another one could not be saved at all, even when you changed only its country, founded year or website, and now it saves with a note that you can merge the two.',
    bodyUk:
      "Коли ви вводите видавництво у формі книги, назва тепер звіряється з усіма назвами кожного видавництва, а також із її написанням латиницею чи кирилицею, тож «Віват» знаходить «Видавництво Vivat». Видавництво, яке вже має таку назву, зʼявляється в розділі «Це видавництво вже є», а близькі варіанти потрапляють до розділу «Схожі видавництва». Якщо видавництво знайшлося за іншою своєю назвою, під ним тепер видно, яка саме назва збіглася. Назва, яку ви ввели, але не вибрали зі списку, більше не зникає під час збереження книги: якщо збіг один, форма візьме його, якщо їх кілька, попросить вибрати, а якщо збігів немає, попросить підтвердити нове видавництво. Коли перевірка не вдається, про це тепер повідомляють і список підказок, і вікно «Редагувати видавництво», а якщо ввести там уже зайняту назву, ви побачите, яке видавництво її використовує. Раніше видавництво, чия назва збігалася з назвою іншого, взагалі не вдавалося зберегти, навіть коли ви змінювали лише країну, рік заснування чи сайт, а тепер зміни зберігаються, і під назвою зʼявляється підказка, що ці видавництва можна обʼєднати.",
    category: "improvement",
    publishedAt: "2026-10-13T00:00:01.000Z",
    slug: "publisher-name-matching",
    titleEn: "Recognizing publishers by any name",
    titleUk: "Розпізнавання видавництв за будь-якою назвою",
    version: null,
  },
  {
    bodyEn:
      "In the event form, the Chapter field now suggests the chapters this book already uses in your notes, quotes and events, and shows how often each one appears. Picking a suggestion keeps one chapter from being saved under several spellings, and you can still type a new one. The timeline switcher is now a dropdown next to search, and Manage timelines sits next to Timeline overview. When you switch to a single timeline, its events are sorted in Timeline order, unless you picked a different sort yourself. Save and add another now carries the chapter, page, in-story time and location over to the next event. Hidden spoiler events now look the same in the Timeline and Table views and in the event window.",
    bodyUk:
      "У формі події поле «Розділ» тепер підказує розділи, які вже є в нотатках, цитатах і подіях цієї книги, і показує, скільки разів трапляється кожен. Підказки допомагають записувати той самий розділ завжди однаково, а власну назву, як і раніше, можна ввести вручну. Часові лінії тепер перемикаються через спадний список поруч із пошуком, а кнопка «Керувати лініями» стоїть біля кнопки «Огляд хронології». Коли ви вибираєте окрему лінію, її події сортуються за внутрішньою хронологією, якщо тільки ви не задали сортування самі. Кнопка «Зберегти й додати ще» тепер переносить у наступну подію розділ, сторінку, внутрішньосюжетний час і локацію. Приховані події зі спойлерами тепер виглядають однаково у стрічці, таблиці та вікні події.",
    category: "improvement",
    publishedAt: "2026-10-13T00:00:02.000Z",
    slug: "timeline-chapter-suggestions",
    titleEn: "Timeline chapter suggestions",
    titleUk: "Підказки розділів у хронології",
    version: null,
  },
  {
    bodyEn:
      "Roles on the character edit page are now picked in one field, like tags: choose or type up to five, hide any of them as a spoiler with the eye, and find the roles you created for other characters under Your roles. Status and Gender no longer need a separate box for your own value: pick from the list or just type it, and the statuses you created for other characters appear under Your statuses. Under First appearance, Chapter suggests the chapters you have already recorded for this book, and Page no longer accepts a number past the book's page count. Other names now fit in one compact field, each shown with its type: click a name to edit it, and add up to 30 names for all books and 30 more for this book. In the new Character image panel you can add, replace or remove the main avatar without leaving the page, choose the main avatar or a separate portrait for this book, and drag an image onto the panel or paste it. We also fixed a bug where saving a character could quietly delete roles or other names that were hidden as spoilers.",
    bodyUk:
      "Ролі на сторінці редагування персонажа тепер вибираються в одному полі, як теги: можна вибрати або ввести до п'яти, кожну сховати як спойлер, натиснувши на око, а ролі, які ви створили для інших персонажів, з'являються в групі «Ваші ролі». Для «Статусу» й «Гендеру» більше не потрібне окреме поле для власного варіанта: виберіть значення зі списку або просто введіть своє, а статуси, створені для інших персонажів, з'являються в групі «Ваші статуси». У блоці «Перша поява» поле «Розділ» підказує розділи, які ви вже вказували для цієї книги, а в полі «Сторінка» не можна вказати число, більше за кількість сторінок у книзі. Інші імена тепер уміщуються в одне компактне поле, де кожне показано разом із типом: натисніть на ім'я, щоб змінити його, і додайте до 30 імен для всіх книг та ще 30 для цієї книги. У новій панелі «Зображення персонажа» можна додати, замінити або прибрати основний аватар, не виходячи зі сторінки, вибрати для цієї книги основний аватар або окремий портрет, а також перетягнути зображення на панель чи вставити його. Ми також виправили помилку: раніше збереження персонажа могло непомітно видалити ролі чи інші імена, приховані як спойлер.",
    category: "improvement",
    publishedAt: "2026-10-13T00:00:03.000Z",
    slug: "character-edit-rework",
    titleEn: "Reworked character editing",
    titleUk: "Оновлене редагування персонажа",
    version: null,
  },
  {
    bodyEn:
      "Unreliable used to be one of the options in Narration method, so you could not record a narrator who tells the story in the first person and cannot be trusted. Now Unreliable narrator has its own switch in the Role in the story section, which appears when Point-of-view character (POV) is on, and you can combine it with any narration method. Turn on Mark as spoiler under it, and the character page keeps this hidden until you press Show. Characters you had already marked as unreliable kept the mark, and you can now also set how they tell the story.",
    bodyUk:
      "Раніше «Ненадійний» був одним із варіантів у полі «Спосіб оповіді», тож не можна було записати оповідача, який веде розповідь від першої особи й водночас не заслуговує на довіру. Тепер «Ненадійний оповідач» має власний перемикач у розділі «Роль у розповіді», який з'являється, коли ввімкнено «Персонаж із власною перспективою (POV)», і його можна поєднати з будь-яким способом оповіді. Якщо ввімкнути під ним «Позначити як спойлер», сторінка персонажа ховатиме цю позначку, доки ви не натиснете «Показати». Персонажі, яких ви вже позначили як ненадійних, цю позначку зберегли, а тепер їм можна ще й указати спосіб оповіді.",
    category: "feature",
    publishedAt: "2026-10-13T00:00:04.000Z",
    slug: "character-unreliable-narrator",
    titleEn: "Unreliable narrator",
    titleUk: "Ненадійний оповідач",
    version: null,
  },
  {
    bodyEn:
      "Characters now has its own item in the sidebar, under Catalog, so you no longer need a direct link to open that page. The sidebar is grouped into Books, Catalog, Records and Tracking, with Home on its own at the top. When the sidebar is collapsed, Notes, Borrowed books and Deliveries open a small menu with their pages instead of jumping straight to the first one. Settings now sits at the bottom, just above the button that collapses the sidebar. Items that used to share a name are easier to tell apart: Book notes, Series notes and Delivery statistics.",
    bodyUk:
      "Раніше сторінку «Персонажі» можна було відкрити лише за прямим посиланням, а тепер вона має свій пункт у бічній панелі, у розділі «Каталог». Бічну панель поділено на розділи «Книги», «Каталог», «Записи» та «Облік», а «Головна» стоїть окремо вгорі. Коли панель згорнута, «Нотатки», «Позичені книги» й «Доставки» відкривають невелике меню зі своїми сторінками, а не переносять одразу на першу з них. «Налаштування» тепер унизу, над кнопкою, що згортає панель. Пункти, які раніше мали однакові назви, тепер легко розрізнити: «Нотатки до книг», «Нотатки до серій» і «Статистика доставок».",
    category: "improvement",
    publishedAt: "2026-10-13T00:00:05.000Z",
    slug: "sidebar-sections",
    titleEn: "Sidebar with sections",
    titleUk: "Бічна панель із розділами",
    version: null,
  },
  {
    bodyEn:
      "In the note and quote forms, the Chapter field now suggests the chapters this book already uses in notes, quotes, timeline events and characters' first appearances, and shows how often each one appears. Picking a suggestion keeps one chapter from being saved under several spellings. You can still type a new one, and a chapter you save shows up in suggestions right away.",
    bodyUk:
      "У формах нотатки й цитати поле «Розділ» тепер підказує розділи цієї книги, які вже вказані в нотатках, цитатах, подіях хронології та в першій появі персонажів, і показує, скільки разів трапляється кожен. Підказки допомагають записувати той самий розділ завжди однаково. Власну назву, як і раніше, можна ввести вручну, а щойно збережений розділ одразу з'являється серед підказок.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:00.000Z",
    slug: "notes-quotes-chapter-suggestions",
    titleEn: "Chapter suggestions in notes and quotes",
    titleUk: "Підказки розділів у нотатках і цитатах",
    version: null,
  },
  {
    bodyEn:
      "Book and series notes can now have a short title: add it in the Title field above the note text, up to 120 characters, or leave it empty. The title appears on note cards, in the notes blocks on book and series pages, in the full note view and in the Revisit a note and Before you continue the series blocks, and search on the notes pages now looks in titles too. The title of a spoiler note stays hidden together with its text until you reveal it.",
    bodyUk:
      "Нотатки до книг і до серій тепер можуть мати короткий заголовок: додайте його в полі «Заголовок» над текстом нотатки, до 120 символів, або залиште порожнім. Заголовок видно на картках нотаток, у блоках нотаток на сторінках книги й серії, у повному перегляді нотатки та в блоках «Згадати нотатку» й «Перед продовженням серії», а пошук на сторінках нотаток тепер шукає і в заголовках. Заголовок нотатки зі спойлером лишається прихованим разом із текстом, доки ви її не відкриєте.",
    category: "feature",
    publishedAt: "2026-10-19T10:10:02.000Z",
    slug: "note-titles",
    titleEn: "Note titles",
    titleUk: "Заголовки нотаток",
    version: null,
  },
  {
    bodyEn:
      "In the event form, the Location field now suggests the locations this book's events already use, and shows how often each one appears. Pick one, type to narrow the list, or enter a new location. If the book is part of a series, the suggestions are shared across all its books, so a location added in one book shows up in the others.",
    bodyUk:
      "У формі події поле «Локація» тепер підказує локації, які вже вказані в подіях цієї книги, і показує, скільки разів трапляється кожна. Виберіть підказку, введіть кілька літер, щоб звузити список, або додайте нову локацію. Якщо книга входить до серії, підказки спільні для всіх її книг, тож локація, додана в одній книзі, з'являється і в інших.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:03.000Z",
    slug: "timeline-location-suggestions",
    titleEn: "Timeline location suggestions",
    titleUk: "Підказки локацій у хронології",
    version: null,
  },
  {
    bodyEn:
      "A character's page now has two tabs: Overview, with everything it showed before, and Facts, where you keep separate facts about the character in the selected book. Each fact has a title and text, plus an optional chapter and page, and the page cannot go past the book's page count. Facts appear as cards, newest first, load as you scroll and can be searched by title or text, and a long one opens in full with Read in full. You can edit or delete any fact, and if you close the form or leave the page with unsaved changes, you are asked first, so a draft is not lost by accident. Facts belong to the character in one book, so without a selected book the tab asks you to choose one. When you remove a character from a book, the confirmation now says how many of its facts will be deleted.",
    bodyUk:
      "На сторінці персонажа тепер дві вкладки: «Огляд» з усім, що там було й раніше, і «Факти», де можна вести окремі факти про персонажа в обраній книзі. Кожен факт має назву й текст, а також необов'язкові розділ і сторінку, причому сторінка не може перевищувати кількість сторінок у книзі. Факти відображаються картками, спершу найновіші, довантажуються під час прокручування, їх можна шукати за назвою або текстом, а довгий факт відкривається повністю кнопкою «Читати повністю». Будь-який факт можна змінити або видалити, а якщо закрити форму чи залишити сторінку з незбереженими змінами, спершу з'явиться запитання, тож чернетка не загубиться випадково. Факти належать персонажу в конкретній книзі, тому без обраної книги вкладка попросить її обрати. Коли ви прибираєте персонажа з книги, підтвердження тепер показує, скільки його фактів буде видалено.",
    category: "feature",
    publishedAt: "2026-10-19T10:10:05.000Z",
    slug: "character-facts",
    titleEn: "Character facts",
    titleUk: "Факти про персонажа",
    version: null,
  },
  {
    bodyEn:
      "A book's page now has a Notes tab right after Overview, and the My notes block is gone from Overview. The tab label shows how many notes the book has. Inside, you can search this book's notes by title, text, chapter, custom category and page, use the All, Favorites, Pinned, No spoilers and With spoilers quick filters with their counts, filter by several categories at once and pick one of five ways to sort, with By page as the default. The list keeps loading as you scroll, and Add note opens the form with this book already selected. Filters and sorting are kept in the page address, so a link opens the same list and the browser's Back and Forward buttons work as expected. If you switch to another tab of the book and come back, you return to the same place in the list. Spoiler notes stay hidden until you reveal them, as before.",
    bodyUk:
      "На сторінці книги з'явилася вкладка «Нотатки», одразу після вкладки «Огляд», а блоку «Мої нотатки» в огляді більше немає. На назві вкладки видно, скільки в книзі нотаток. Усередині є пошук серед нотаток цієї книги за заголовком, текстом, розділом, власною категорією та сторінкою, швидкі фільтри «Усі», «Улюблені», «Закріплені», «Без спойлерів» і «Зі спойлерами» з кількістю, фільтр за кількома категоріями одразу і п'ять способів сортування, де за замовчуванням діє «За сторінкою». Список довантажується під час прокручування, а кнопка «Додати нотатку» відкриває форму, де цю книгу вже вибрано. Фільтри й сортування зберігаються в адресі сторінки, тож за посиланням відкриється той самий список, а кнопки «Назад» і «Вперед» у браузері працюють як слід. Якщо перейти на іншу вкладку книги й повернутися, ви опинитеся на тому ж місці списку. Нотатки зі спойлерами, як і раніше, приховані, доки ви їх не відкриєте.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:06.000Z",
    slug: "book-notes-tab",
    titleEn: "Notes tab on the book page",
    titleUk: "Вкладка «Нотатки» на сторінці книги",
    version: null,
  },
  {
    bodyEn:
      "A book's page now has a Quotes tab right after Notes, and the quotes block is gone from Overview. When the book has quotes, the tab label shows how many. Inside, you can search this book's quotes by text, comment, chapter and page, and use the All, Favorites, With a comment, No spoilers and With spoilers quick filters with their counts. Quotes are sorted by page by default, so they follow the reading order, and you can also show the newest or the oldest first. They appear in a single column and load 20 at a time as you scroll. The search, filter and sorting are kept in the page address, so a link opens the same list. If you switch to another tab of the book and come back, you return to the same place in the list. Spoiler quotes stay hidden until you reveal them, in search results too. You can still add a quote right from the tab.",
    bodyUk:
      "На сторінці книги з'явилася вкладка «Цитати», одразу після вкладки «Нотатки», а блоку з цитатами в огляді більше немає. Якщо в книзі є цитати, на назві вкладки видно, скільки їх. Усередині є пошук серед цитат цієї книги за текстом, коментарем, розділом і сторінкою та швидкі фільтри «Усі», «Улюблені», «З коментарем», «Без спойлерів» і «Зі спойлерами» з кількістю. За замовчуванням цитати впорядковані за сторінкою, тобто в порядку читання, а ще їх можна показати спершу нові або спершу старі. Цитати йдуть однією колонкою й довантажуються під час прокручування, по 20 за раз. Пошук, фільтр і сортування зберігаються в адресі сторінки, тож за посиланням відкриється той самий список. Якщо перейти на іншу вкладку книги й повернутися, ви опинитеся на тому ж місці списку. Цитати зі спойлерами, як і раніше, приховані, доки ви їх не відкриєте, зокрема й у результатах пошуку. Додати цитату можна прямо з вкладки.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:07.000Z",
    slug: "book-quotes-tab",
    titleEn: "Quotes tab on the book page",
    titleUk: "Вкладка «Цитати» на сторінці книги",
    version: null,
  },
  {
    bodyEn:
      "You can now record how characters are related to each other. A character's page has a Relationships tab for the selected book or across all books, with search, filters by type and status, and several ways to sort. On a book's Characters tab you can switch between List, Relationships and an interactive Graph, where you can zoom, focus on one character, group characters and find the shortest path between two of them. A series page now has a Characters tab with the same three views, shown as of a book you pick, by default the last one you finished, so later parts stay out of sight. A relationship is added in two steps, first who and what type, then its status, description and where it starts and ends in a book, and you can edit it, remove it from one book or delete it entirely. Spoilers stay hidden until you reveal them: a spoiler type or description is covered, a relationship that starts further than where you are in the book does not appear, and an ended one is not shown as ended until you reach that point.",
    bodyUk:
      "Тепер можна відзначати, як персонажі пов'язані між собою. На сторінці персонажа з'явилася вкладка «Зв'язки» для обраної книги або для всіх книг одразу, з пошуком, фільтрами за типом та статусом і кількома способами сортування. На вкладці «Персонажі» в книзі можна перемикатися між режимами «Список», «Зв'язки» та інтерактивним «Граф», де можна масштабувати, зосередитися на одному персонажі, групувати персонажів і знаходити найкоротший шлях між двома з них. На сторінці серії з'явилася вкладка «Персонажі» з тими самими трьома режимами, яка показує стан на обрану книгу серії, за замовчуванням на останню прочитану, тож наступні частини не потрапляють на очі. Зв'язок додається у два кроки: спершу хто і який тип, потім статус, опис і де він починається й закінчується в книзі. Його можна змінити, прибрати з однієї книги або видалити повністю. Спойлери приховані, доки ви їх не відкриєте: тип чи опис зі спойлером закрито, зв'язок, що починається далі, ніж ви дочитали, не показується, а завершений не позначається завершеним, поки ви не дійдете до цього місця.",
    category: "feature",
    publishedAt: "2026-10-19T10:10:08.000Z",
    slug: "character-relationships",
    titleEn: "Character relationships",
    titleUk: "Зв'язки між персонажами",
    version: null,
  },
  {
    bodyEn:
      "Characters are no longer hidden from a book. Before, a character whose first appearance came later than the page you were on, or whose presence in the book you had hidden, was missing from the Characters tab, its counts and search. Now every character always appears in the list, the counts, search, series pages and the editor, and only the details you marked as spoilers stay covered. On a character's page you reveal them one at a time with Show: each field, the hidden roles, the names used in this book, the names used everywhere and the spoiler forms each open separately. A lock appears only where something is actually hidden, and everything is covered again when you reload the page. The option to hide that a character appears in a book at all is gone. In the editor the Spoilers section now shows all switches at once, and a switch stays off and unavailable until you fill in its field. Relationships that start further than where you are in the book still stay out of sight until you reach them.",
    bodyUk:
      "Персонажі більше не зникають із книги. Раніше персонаж, чия перша поява записана далі за сторінку, на якій ви зараз, або чию появу в книзі ви приховали, не показувався на вкладці «Персонажі», у лічильниках і в пошуку. Тепер кожен персонаж завжди є в списку, лічильниках, пошуку, на сторінках серій і в редакторі, а закритими лишаються тільки дані, які ви позначили як спойлери. На сторінці персонажа їх відкривають по одному кнопкою «Показати»: кожне поле, приховані ролі, імена в цій книзі, загальні імена та спойлерні форми відкриваються окремо. Замок з'являється лише там, де справді щось приховано, а після перезавантаження сторінки все знову закрито. Можливості приховати сам факт появи персонажа в книзі більше немає. У редакторі розділ «Спойлери» тепер показує всі перемикачі одразу, а перемикач вимкнений і недоступний, доки ви не заповните його поле. Зв'язки, що починаються далі, ніж ви дочитали, як і раніше, не показуються, поки ви не дійдете до цього місця.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:01.000Z",
    slug: "character-spoiler-reveal",
    titleEn: "Spoilers revealed field by field",
    titleUk: "Спойлери відкриваються по одному",
    version: null,
  },
  {
    bodyEn:
      "Character cards on a book's Characters tab are now more compact: a short description of up to three lines, the first two roles with a +N for the rest, species and status at the bottom, and one lock badge showing how many groups are hidden. You can now filter the list by importance, including Not specified, show only Favorites or only POV characters, and clear the filters in one click. The filters are kept in the page address together with search, so a link opens the same list.",
    bodyUk:
      "Картки на вкладці «Персонажі» в книзі стали компактнішими: короткий опис до трьох рядків, перші дві ролі з позначкою +N для решти, вид і статус унизу та один значок замка, що показує, скільки груп приховано. Тепер список можна фільтрувати за важливістю, зокрема «Не вказано», показувати лише улюблених або лише POV-персонажів і скидати фільтри одним натиском. Фільтри зберігаються в адресі сторінки разом із пошуком, тож за посиланням відкриється той самий список.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:04.000Z",
    slug: "character-roster-filters",
    titleEn: "Character filters in a book",
    titleUk: "Фільтри персонажів у книзі",
    version: null,
  },
  {
    bodyEn:
      "The Goals page now shows all your reading goals in one place. At the top you see how many are active, reached and in need of attention, plus your success rate. You can filter goals by status and sort them by date or progress. Statistics already linked to this page, but until now the page was not there. Use New goal to create a goal right from it: pick one of your lists that already has books, then set how many to read and by when. A goal's page is now split into Overview, Books and Activity tabs. Its books and its history of events load as you scroll, and you can filter the history by event type. When you finish a book, its goal updates without reloading the page.",
    bodyUk:
      "На сторінці «Цілі читання» тепер зібрано всі ваші цілі. Угорі видно, скільки з них активних, виконаних і таких, що потребують уваги, а також вашу успішність. Цілі можна фільтрувати за статусом і сортувати за датою або прогресом. Статистика вже вела на цю сторінку, але досі її не було. Кнопкою «Нова ціль» ціль можна створити просто тут: оберіть один зі своїх списків, у якому вже є книги, і вкажіть, скільки прочитати й до якої дати. Сторінка цілі тепер має вкладки «Огляд», «Книги» та «Історія». Книги та історія подій довантажуються під час прокручування, а історію можна відфільтрувати за типом події. Щойно ви дочитаєте книгу, її ціль оновиться без перезавантаження сторінки.",
    category: "feature",
    publishedAt: "2026-10-19T10:10:09.000Z",
    slug: "reading-goals-catalog",
    titleEn: "Reading goals page",
    titleUk: "Сторінка цілей читання",
    version: null,
  },
  {
    bodyEn:
      'Statistics are now split into Overview, Activity, Tastes and Progress tabs that share one period selector, so switching tabs keeps your period. Every section you had before is still there, even for a period with no reading. The Overview shows four key numbers: reads finished, pages read, average rating and active days. Each one opens its section on the right tab. Below them you get a compact chart with insights beside it, your latest finished books and your current goal. Click a bar of the chart to see exactly which books you finished or which pages you read in those days. The reading calendar now counts each month, marks days the history may be missing with a dashed cell and a question mark, and shows book covers for each day. "Today" follows the time zone in your profile rather than your device.',
    bodyUk:
      "Статистику тепер поділено на вкладки «Огляд», «Активність», «Вподобання» та «Прогрес» зі спільним вибором періоду, тож під час перемикання вкладок період зберігається. Усі розділи, що були раніше, на місці, навіть якщо за період ви нічого не читали. В огляді є чотири ключові показники: скільки прочитано, скільки сторінок, середня оцінка та активні дні. Кожен із них відкриває свій розділ на потрібній вкладці. Нижче є компактний графік із висновками поруч, нещодавно завершені книги та ваша поточна ціль. Натисніть на стовпчик графіка, щоб побачити, які саме книги ви дочитали або які сторінки прочитали в ці дні. Календар читання тепер показує підсумки за кожен місяць, позначає пунктирною клітинкою зі знаком питання дні, за які даних може не бути, і показує обкладинки книг за кожен день. «Сьогодні» тепер визначається за часовим поясом із вашого профілю, а не за пристроєм.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:10.000Z",
    slug: "statistics-tabs",
    titleEn: "Statistics tabs and overview",
    titleUk: "Вкладки й огляд у статистиці",
    version: null,
  },
  {
    bodyEn:
      "On the Activity tab of your statistics, the reading calendar now keeps the chosen mode and month in the page address, so a link or a return from another tab opens the same month. In Books by day mode, the month summary shows exactly how many different books you read that month, or a lower bound marked with ≥ when older history is incomplete. The dynamics chart on this tab now also tells you how the period compares with the one you compare it to, for pages or for finished reads.",
    bodyUk:
      "На вкладці «Активність» у статистиці календар читання тепер зберігає обраний режим і місяць в адресі сторінки, тож посилання або повернення з іншої вкладки відкриває той самий місяць. У режимі «Книги за днями» підсумок місяця показує точну кількість різних книг, які ви читали того місяця, або нижню межу зі знаком ≥, якщо давніша історія неповна. Графік динаміки на цій вкладці тепер також підказує, як період відрізняється від того, з яким ви його порівнюєте, за сторінками або за дочитаними книгами.",
    category: "improvement",
    publishedAt: "2026-10-19T10:10:11.000Z",
    slug: "statistics-activity-calendar",
    titleEn: "Reading calendar and dynamics on the Activity tab",
    titleUk: "Календар і динаміка на вкладці «Активність»",
    version: null,
  },
  {
    bodyEn:
      "In the filters on the Characters page, every importance, role, gender, attitude, species and group option now shows how many characters it would find. The numbers take the other filters you picked into account and update as you change them, before you press Apply. A filter does not narrow its own counts, so after choosing Male you still see how many characters are Female.",
    bodyUk:
      "У фільтрах на сторінці «Персонажі» біля кожного варіанта важливості, ролі, гендеру, ставлення, виду та групи тепер видно, скільки персонажів він знайде. Числа враховують інші обрані фільтри й оновлюються, щойно ви щось змінюєте, ще до натискання «Застосувати». Фільтр не звужує власні числа, тож обравши «Чоловіча», ви й далі бачите, скільки персонажів мають позначку «Жіноча».",
    category: "improvement",
    publishedAt: "2026-10-20T00:00:00.000Z",
    slug: "characters-filter-counts",
    titleEn: "Character filters with counts",
    titleUk: "Фільтри персонажів із кількістю",
    version: null,
  },
  {
    bodyEn:
      "A book's relationship graph now has its own page: open it from the Characters tab with Open relationship map. It replaces the Graph mode on that tab, and old links to it lead to the new page. The map has three views. Around a character shows the people connected to the one you pick, one to three steps away, and you can expand any branch further. Family tree is built from the parents and children you recorded, one to three generations up and down. Whole network shows everyone, grouped by character groups, by how connected they are or by importance. How are two characters connected? finds the shortest chain between two characters and walks you through it step by step. Each view remembers its own layout, the map can go full screen, and details open in a side panel, or in a sheet from the bottom on a phone. Spoilers stay hidden according to how far you have read. Series graphs work as before.",
    bodyUk:
      "Граф зв'язків книги тепер має окрему сторінку: відкрийте її з вкладки «Персонажі» кнопкою «Відкрити карту зв'язків». Вона замінює режим «Граф» на цій вкладці, а старі посилання на нього ведуть на нову сторінку. На карті три режими. «Навколо персонажа» показує тих, хто пов'язаний з обраним персонажем, на відстані від одного до трьох кроків, і будь-яку гілку можна розгорнути далі. «Родинне дерево» будується з записаних вами батьків і дітей, на одне-три покоління вгору та вниз. «Уся мережа» показує всіх персонажів, згрупованих за групами персонажів, за кількістю зв'язків або за важливістю. «Як пов'язані два персонажі?» знаходить найкоротший ланцюжок між двома персонажами й проводить вас ним крок за кроком. Кожен режим запам'ятовує власне розташування, карту можна розгорнути на весь екран, а подробиці відкриваються в бічній панелі, а на телефоні в панелі знизу. Спойлери приховані відповідно до того, скільки ви прочитали. Графи серій працюють як і раніше.",
    category: "feature",
    publishedAt: "2026-10-23T00:00:00.000Z",
    slug: "book-relationship-map",
    titleEn: "Relationship map for a book",
    titleUk: "Карта зв'язків книги",
    version: null,
  },
  {
    bodyEn:
      "The reading calendar now has its own page: open Reading calendar in the sidebar right after Statistics, or press Open the calendar on the Activity tab of your statistics. The page shows the Activity calendar for a whole year next to Books by day for one month. One year picker serves both, the books month moves on its own, and both stay in the page address. In Books by day, each month counts your reading days, books with progress and pages read. Each day shows up to two covers and how many more books there were, and days that have not come yet or have no saved record are marked. Click a day on the activity calendar and choose Show in the books calendar to jump straight to it. Old statistics links to the calendar open the new page on the same month.",
    bodyUk:
      "Читацький календар тепер має окрему сторінку: відкрийте «Читацький календар» у бічному меню одразу після пункту «Статистика» або натисніть «Відкрити календар» на вкладці «Активність» у статистиці. На сторінці розділ «Календар активності» показує цілий рік, а поруч розділ «Книги за днями» показує один місяць. Рік обирається один для обох, місяць книжкового календаря гортається окремо, і обидва зберігаються в адресі сторінки. У «Книгах за днями» кожен місяць підсумовують дні з читанням, книги з прогресом і прочитані сторінки. Кожен день показує до двох обкладинок і скільки ще книг поза ними, а дні, які ще не настали або не мають збережених записів, позначено окремо. Натисніть день у календарі активності й виберіть «Показати в календарі книг», щоб одразу перейти до нього. Старі посилання на календар у статистиці відкривають нову сторінку на тому самому місяці.",
    category: "feature",
    publishedAt: "2026-11-17T00:00:01.000Z",
    slug: "reading-calendar-page",
    titleEn: "Reading calendar page",
    titleUk: "Сторінка читацького календаря",
    version: null,
  },
  {
    bodyEn:
      "On the Activity tab of your statistics, the new Reading by weekday section shows on how many different Mondays, Tuesdays and other weekdays you read, and how many pages. Pick a weekday to see its totals for the period; your busiest one is picked first. Reading habits now say what each figure counts, the weekday tile is now called Top day by pages, and a figure shows Not determined when the history of the period is incomplete. Reading dynamics now counts Completions and says that a reread counts separately. On the Overview tab, your current goal now says how many books are left and tells you when it has not started yet.",
    bodyUk:
      "На вкладці «Активність» у статистиці з'явився розділ «Читання за днями тижня»: він показує, у скільки різних понеділків, вівторків та інших днів ви читали і скільки сторінок прочитали. Виберіть день тижня, щоб побачити його підсумки за період; спершу вибрано найактивніший. «Читацькі звички» тепер пояснюють, що рахує кожен показник, плитка дня тижня тепер називається «Лідер за сторінками», а якщо історія за період неповна, показник має позначку «Не визначено». «Динаміка читання» тепер рахує «Завершення» й пояснює, що повторне прочитання враховується окремо. На вкладці «Огляд» поточна ціль тепер показує, скільки книг лишилося, і повідомляє, якщо вона ще не почалася.",
    category: "improvement",
    publishedAt: "2026-11-17T00:00:02.000Z",
    slug: "statistics-activity-habits",
    titleEn: "Habits and weekdays on the Activity tab",
    titleUk: "Звички й дні тижня на вкладці «Активність»",
    version: null,
  },
  {
    bodyEn:
      "On the Tastes tab, press a row ranked by number of reads in Genres, Authors, Publishers or Languages to see the exact finished reads behind its number. They open in a popover on a computer and in a panel from the bottom on a phone. A read stays in the row it was counted in, even if you edit the book later. In the rankings by rating, each bar now shows the average on the scale of 10. Top rated reads show the finish date with the year. The 8+ figure, the top 3 publisher share and the language shares say which reads they are counted among. On the Progress tab, each section says whether it follows the selected period or shows the current state. A goal one book short no longer shows 100%, and the series section explains that its counts overlap and do not add up.",
    bodyUk:
      "На вкладці «Вподобання» натисніть рядок рейтингу за кількістю читань у розділі «Жанри», «Автори», «Видавництва» чи «Мови», щоб побачити саме ті завершені читання, з яких складено його число. Вони відкриваються у спливному вікні на комп'ютері й у панелі знизу на телефоні. Читання лишається в тому рядку, де його враховано, навіть якщо пізніше ви зміните книгу. У рейтингах за оцінкою смуга тепер показує середню оцінку за шкалою до 10. Найкраще оцінені читання показують дату завершення з роком. Показник 8+, частка топ-3 видавництв і частки мов пояснюють, серед яких читань їх пораховано. На вкладці «Прогрес» кожен розділ пояснює, чи враховує він вибраний період, чи показує поточний стан. Ціль, якій бракує однієї книги, більше не показує 100%, а розділ серій пояснює, що його числа перетинаються й не підсумовуються.",
    category: "improvement",
    publishedAt: "2026-11-17T00:00:03.000Z",
    slug: "taste-ranking-reads",
    titleEn: "Finished reads behind taste rankings",
    titleUk: "Завершені читання в рейтингах вподобань",
    version: null,
  },
  {
    bodyEn:
      "Adding a relationship now starts from the book: pick the book first, then choose both characters from its cast and a type, and fill in the details for that book on the second step. Relationship types you name yourself and the roles you give characters are saved to your own lists, Your custom types and Your roles, and are suggested the next time you add or edit a relationship. Both lists already include the types and roles from relationships you created before.",
    bodyUk:
      "Додавання зв'язку тепер починається з книги: спершу оберіть книгу, потім обох персонажів з її складу й тип, а на другому кроці заповніть подробиці для цієї книги. Власні типи зв'язків і ролі, які ви даєте персонажам, зберігаються у ваших списках «Ваші власні типи» та «Ваші ролі» й підказуються, коли ви наступного разу додаєте або редагуєте зв'язок. У ці списки вже потрапили типи й ролі зі зв'язків, які ви створили раніше.",
    category: "feature",
    publishedAt: "2026-11-17T00:00:04.000Z",
    slug: "relationships-book-first-dictionaries",
    titleEn: "Book-first relationships with your own types and roles",
    titleUk: "Зв'язки від книги та підказки ваших типів і ролей",
    version: null,
  },
  {
    bodyEn:
      "Cards on the Characters page now show the covers of up to three books the character appears in, and each cover opens its book. The +N button opens the full list, Books with this character, in a popup, or in a panel from the bottom on a phone.",
    bodyUk:
      "Картки на сторінці «Персонажі» тепер показують обкладинки до трьох книг, у яких з'являється персонаж, і кожна обкладинка відкриває свою книгу. Кнопка +N відкриває повний список «Книги з персонажем» у спливному вікні, а на телефоні в панелі знизу.",
    category: "improvement",
    publishedAt: "2026-11-17T00:00:05.000Z",
    slug: "character-cards-books",
    titleEn: "Books on character cards",
    titleUk: "Книги на картках персонажів",
    version: null,
  },
  {
    bodyEn:
      "Days in the app used to come from the server clock or your device instead of your profile, so for a few hours around midnight some dates were a day off. A loan could still show as due after it was already overdue, and a parcel due today could show as due tomorrow. A book bought or returned just after midnight got yesterday's date, and reading and series dates could show a day early. Now the time zone in Settings decides the day everywhere: goals, loans and loan history, deliveries and their statistics, the reading queue forecast, reading history, series and genres. Delivery weeks start on the day you chose under First day of the week. Receipt and return days you typed earlier are moved to your time zone, and the time zone search now finds current names such as Europe/Kyiv.",
    bodyUk:
      "Раніше дні в застосунку рахувалися за годинником сервера або вашого пристрою, а не за профілем, тож кілька годин після півночі деякі дати зсувалися на день. Позика могла ще показуватися зі строком повернення, хоча вже була прострочена, а посилка, яка мала прийти сьогодні, значилася завтрашньою. Книга, куплена чи повернута одразу після півночі, отримувала вчорашню дату, а дати читання й серій могли з'являтися на день раніше. Тепер день скрізь визначає часовий пояс у «Налаштуваннях»: у цілях, позиках та їхній історії, доставках і їхній статистиці, прогнозі черги читання, історії читання, серіях і жанрах. Тижні в доставках починаються з дня, який ви обрали в полі «Перший день тижня». Дні отримання й повернення, які ви вводили раніше, перенесено у ваш часовий пояс, а пошук часового поясу тепер знаходить сучасні назви, як-от Europe/Kyiv.",
    category: "fix",
    publishedAt: "2026-11-17T00:00:06.000Z",
    slug: "reader-time-zone-days",
    titleEn: "Days in your own time zone",
    titleUk: "Дні у вашому часовому поясі",
    version: null,
  },
  {
    bodyEn:
      "When a page had already loaded and a later refresh failed, it used to turn into a full error screen, and the book edit form lost what you had typed. Now the data stays on screen with a short notice and a Retry button. Summary cards, the delivery widget on the home page and other sections that fail on their own show an error card with Try again instead of zeros or nothing. Error pages and error messages in dialogs are now translated. When you change a filter, sort or search, the old results dim until the new ones arrive and the counter says Updating…. After a retry, keyboard focus lands on the list, and the focus ring is easier to see. The series list once again loads all its pages instead of stopping after the second one.",
    bodyUk:
      "Коли сторінка вже завантажилася, а наступне оновлення не вдавалося, вона перетворювалася на повний екран помилки, а форма редагування книги втрачала введене. Тепер дані лишаються на екрані з коротким повідомленням і кнопкою «Повторити». Картки зведення, віджет доставок на головній та інші розділи, які не завантажилися, показують картку помилки з кнопкою «Спробувати ще раз» замість нулів або порожнечі. Сторінки помилок і повідомлення про помилки в діалогах тепер перекладені. Коли ви змінюєте фільтр, сортування чи пошук, старі результати тьмяніють, доки не з'являться нові, а лічильник показує «Оновлюємо…». Після повторної спроби фокус клавіатури переходить до списку, а рамку фокуса тепер краще видно. Список серій знову завантажує всі сторінки, а не зупиняється після другої.",
    category: "fix",
    publishedAt: "2026-11-17T00:00:07.000Z",
    slug: "error-states-retry",
    titleEn: "Failed loads and retries",
    titleUk: "Помилки завантаження та повторна спроба",
    version: null,
  },
  {
    bodyEn:
      "The home page has been rebuilt around your reading day. It greets you by the time of day, shows four counters for your books, reading, finished and favorites that open those books, and has an Add a book button. Currently reading shows your books in progress with page and percent, lets you update progress right from the card, turns into a carousel when there are several, marks a reread and gently reminds you after a week without progress. This week marks the days you read, counts the pages read this week and your days in a row, and opens the calendar. Reading goal shows your nearest goal with progress, pace and days left, or lets you set one right on the home page. What to read next suggests one book at a time, first from your reading queue, then the next book of a favorite series, then your library, says why it picked it and offers Another book. When you start a book from the queue, you still choose whether to remove it from the queue. Book memory of the day brings back one of your quotes or book notes, hides spoilers until you choose to show them and lets you mark the memory as a favorite. Needs attention collects overdue loans, parcels ready for pickup or running late, goals at risk, books without progress, series order issues and close queue target dates, and anything critical shows as a banner at the top. Recently on the shelf shows the books added in the last 30 days, and a new empty library opens with a welcome screen that helps you add your first book.",
    bodyUk:
      "Головну сторінку перебудовано навколо вашого читацького дня. Вона вітає вас відповідно до пори доби, показує чотири лічильники: книги, читаю, прочитано й улюблені, кожен з яких відкриває ці книги, а також кнопку «Додати книгу». У блоці «Зараз читаю» видно книги в процесі зі сторінкою та відсотком: прогрес можна оновити просто з картки, кілька книг гортаються каруселлю, перечитування позначене, а після тижня без прогресу з'являється м'яке нагадування. «Цей тиждень» позначає дні з читанням, рахує сторінки за тиждень і дні поспіль та веде до календаря. «Читацька ціль» показує найближчу ціль із прогресом, темпом і кількістю днів, що лишилися, або дає поставити ціль просто з головної. «Що читати далі» радить по одній книзі: спершу з черги читання, потім наступну книгу улюбленої серії, потім щось із бібліотеки, пояснює свій вибір і пропонує «Інша книга». Якщо почати читати книгу з черги, ви, як і раніше, вирішуєте, чи прибрати її з черги. «Книжковий спогад дня» щодня повертає одну з ваших цитат чи нотаток до книги, ховає спойлери, доки ви не захочете їх побачити, і дає позначити спогад як улюблений. «Потребує уваги» збирає прострочені позики, посилки, які можна забирати або які затримуються, цілі під загрозою, книги без прогресу, порушений порядок серій і близькі бажані дати з черги, а щось критичне показується банером угорі. «Нещодавно на полиці» показує книги, додані за останні 30 днів, а нова порожня бібліотека відкривається вітальним екраном, який допоможе додати першу книгу.",
    category: "feature",
    publishedAt: "2026-11-24T00:00:02.000Z",
    slug: "home-reading-day",
    titleEn: "New home page",
    titleUk: "Нова головна сторінка",
    version: null,
  },
  {
    bodyEn:
      "A goal's page is now easier to read. A compact header and a progress block at the top show where you are and where the plan says you should be today. The Overview tab shows your pace and expected finish, lists every risk reason, including the new warning that at the current pace the goal may finish late, and shows a checkpoint timeline that tells a checkpoint reached late from a missed one. On the Books tab, each filter shows how many books it holds, and books in progress show their page progress. The Activity tab groups events by day. A goal without a name now gets the same short title everywhere, such as Read 5 books, and on a phone Archive and Delete move into a menu.",
    bodyUk:
      "Сторінку цілі стало легше читати. Компактна шапка й блок прогресу вгорі показують, де ви зараз і де мали б бути сьогодні за планом. Вкладка «Огляд» показує темп і прогноз завершення, усі причини ризику, зокрема нове попередження, що за поточним темпом ціль може завершитися із запізненням, а також шкалу контрольних точок, де видно, яку точку досягнуто із запізненням, а яку пропущено. На вкладці «Книги» кожен фільтр показує, скільки в ньому книг, а для книг у процесі видно прогрес за сторінками. На вкладці «Історія» події згруповано за днями. Ціль без назви тепер скрізь має однакову коротку назву, наприклад «Прочитати 5 книг», а на телефоні «Архівувати» й «Видалити» перенесено в меню.",
    category: "improvement",
    publishedAt: "2026-11-24T00:00:01.000Z",
    slug: "reading-goal-page-rework",
    titleEn: "Reading goal page",
    titleUk: "Сторінка читацької цілі",
    version: null,
  },
  {
    bodyEn:
      "The family tree on a book's relationship map now has two modes. Character branch works as before, and Whole genealogy shows every generation of the book's families on one canvas. Generations are laid out family by family, partners from other families line up through their marriages, and unrelated families stand side by side with no invented common ancestor. Zoom moves from an overview to the details without shifting the cards, search takes you straight to a character, and you can highlight a family branch or a house, shown in the In focus chip. Large branches collapse into +3 descendants and expand again, and there is a mini map and full screen. The tree itself has been redesigned: cards with portraits, a label for every generation and different lines for marriages, siblings and guardianship. Whole genealogy keeps its own layout, separate from the branch. Spoilers stay hidden: relationships beyond the page you have reached do not appear.",
    bodyUk:
      "Родинне дерево на карті зв'язків книги тепер має два режими. «Гілка персонажа» працює як і раніше, а «Увесь родовід» показує всі покоління родин книги на одному полотні. Покоління вибудовано окремо для кожної родини, партнери з інших родин стають у ряд завдяки шлюбам, а не пов'язані між собою родини стоять поруч без вигаданого спільного предка. Масштаб змінюється від загального огляду до подробиць, і картки при цьому не зсуваються, пошук одразу переводить до персонажа, а родинну гілку чи дім можна підсвітити, і це видно на позначці «У фокусі». Великі гілки згортаються до «+3 нащадки» й розгортаються знову, а ще є мінікарта й повноекранний режим. Саме дерево отримало новий вигляд: картки з портретами, підпис для кожного покоління й різні лінії для шлюбів, братів і сестер та опікунства. «Увесь родовід» зберігає власне розташування, окремо від гілки. Спойлери приховано: зв'язки, які починаються далі за сторінку, до якої ви дочитали, не з'являються.",
    category: "improvement",
    publishedAt: "2026-11-26T00:00:01.000Z",
    slug: "relationship-tree-whole-genealogy",
    titleEn: "Whole genealogy in the family tree",
    titleUk: "Увесь родовід у родинному дереві",
    version: null,
  },
  {
    bodyEn:
      "Whole network on a book's relationship map no longer draws every group at once on a large book. It opens on an overview of up to twelve groups, with more groups page by page. Pick a group to focus on it: you see its first members and a ring of neighbouring groups, a breadcrumb leads back to the overview, and pages reveal more members. The browser Back button also returns you to the overview. A side panel explains the selected group, character or the link between two groups, and search finds groups and characters, opens the right group and centres on the character. Around a character now has round portraits and lines coloured by type of relationship. Under the graph, a compact list shows every pair on the map with its own search and lets you reach each pair from the keyboard. Maps with 12 or more characters get a mini map, and details sit beside the graph on a wide screen or open in a panel from the bottom on a phone. Both views have a mini map and remember where you left the view.",
    bodyUk:
      "«Уся мережа» на карті зв'язків книги більше не малює всі групи одразу, коли книга велика. Вона відкривається оглядом до дванадцяти груп, а решта груп гортається сторінками. Оберіть групу, щоб зосередитися на ній: ви побачите її перших учасників і коло сусідніх груп, ланцюжок навігації веде назад до огляду, а сторінки відкривають решту учасників. Кнопка «Назад» у браузері теж повертає до огляду. Бічна панель пояснює вибрану групу, персонажа або зв'язок між двома групами, а пошук знаходить групи й персонажів, відкриває потрібну групу й ставить персонажа в центр. У режимі «Навколо персонажа» тепер круглі портрети й лінії, забарвлені за видом зв'язку. Під графом компактний список показує всі пари на карті, має власний пошук і дає дістатися до кожної пари з клавіатури. На картах із 12 і більше персонажами з'являється мінікарта, а подробиці відкриваються поруч із графом на широкому екрані або в панелі знизу на телефоні. Обидва режими мають мінікарту й запам'ятовують, де ви залишили огляд.",
    category: "improvement",
    publishedAt: "2026-11-26T00:00:02.000Z",
    slug: "relationship-map-network-and-person",
    titleEn: "Clearer network and character views on the relationship map",
    titleUk: "Зрозуміліші мережа й режим персонажа на карті зв'язків",
    version: null,
  },
  {
    bodyEn:
      "When you create a goal for a list, the form now shows before saving how many of the list's books will count and how many already count right away. Counting starts on the day you create the goal in your time zone, and the deadline day is included. A form opened from the list picker has a Change list action that takes you back to the picker with your search kept, and unsaved changes still ask before they are discarded. Under the progress bar on a goal's page there is now one clear next step: continue the book you are reading, or open the goal's books filtered to Not counted yet. Pace advice is now given in whole days, such as finish about 1 book every 12 days, instead of a fractional number of books behind. The goal page links back to the goals catalog with your status, sort and view restored. The success rate card now says how many goals with a result it is based on, such as 0 of 2 goals with a result.",
    bodyUk:
      "Коли ви створюєте ціль для списку, форма ще до збереження показує, скільки книг зі списку зараховуватимуться і скільки з них зараховано одразу. Відлік починається з дня створення цілі у вашому часовому поясі, а день дедлайну теж враховується. Форма, відкрита з вибору списку, має дію «Змінити список», яка повертає до вибору й зберігає ваш пошук, а незбережені зміни, як і раніше, не зникнуть без підтвердження. Під смугою прогресу на сторінці цілі тепер є один зрозумілий наступний крок: продовжити книгу, яку ви читаєте, або відкрити книги цілі з фільтром «Ще не зараховано». Поради щодо темпу тепер подано в цілих днях, наприклад «дочитуйте приблизно 1 книгу кожні 12 днів», а не як дробове відставання в книгах. Зі сторінки цілі можна повернутися до каталогу цілей, і там відновляться ваші статус, сортування та вигляд. Картка відсотка успіху тепер показує, на скількох цілях із результатом вона ґрунтується, наприклад «0 з 2 цілей із результатом».",
    category: "improvement",
    publishedAt: "2026-11-26T00:00:03.000Z",
    slug: "reading-goal-count-before-saving",
    titleEn: "Reading goal creation and next steps",
    titleUk: "Створення цілі та наступний крок",
    version: null,
  },
  {
    bodyEn:
      "You can now link a book note to characters from that book. The note form has a Linked characters field where you search the book's characters and link up to 20, and a note started from a character's page already has that character linked. Note cards show the linked characters as small chips that open the character's profile, the first few followed by +N, and on spoiler notes the names stay hidden until you open the note. A character's page has a new Notes tab with every note about the character, with search, sorting, quick filters, a filter by other characters, list and grid views and a switch between this book and all books, and from a card you can unlink a note from the character. The character's overview shows the three most recent notes and how many there are. The notes archive has a new Characters filter, which covers notes without spoilers only. When you merge two characters, their notes stay linked to the merged one. Series notes are not linked to characters.",
    bodyUk:
      "Тепер нотатку до книги можна пов'язати з персонажами цієї книги. У формі нотатки з'явилося поле «Пов'язані персонажі», де можна знайти персонажів книги й пов'язати до 20 із них, а нотатка, створена зі сторінки персонажа, вже пов'язана з ним. На картках нотаток пов'язані персонажі показані невеликими позначками, що відкривають профіль персонажа: спершу кілька перших, далі +N, а в нотатках зі спойлерами імена приховані, доки ви не відкриєте нотатку. На сторінці персонажа з'явилася вкладка «Нотатки» з усіма нотатками про нього, з пошуком, сортуванням, швидкими фільтрами, фільтром за іншими персонажами, виглядом списком або сіткою та перемиканням між цією книгою й усіма книгами, а з картки нотатку можна відв'язати від персонажа. В огляді персонажа видно три найновіші нотатки та їхню кількість. В архіві нотаток з'явився фільтр «Персонажі», який охоплює лише нотатки без спойлерів. Коли ви об'єднуєте двох персонажів, їхні нотатки лишаються пов'язаними з об'єднаним персонажем. Нотатки до серій із персонажами не пов'язуються.",
    category: "feature",
    publishedAt: "2026-12-11T00:00:00.000Z",
    slug: "notes-linked-characters",
    titleEn: "Notes linked to characters",
    titleUk: "Нотатки, пов'язані з персонажами",
    version: null,
  },
  {
    bodyEn:
      "Selecting several items now works the same way in All books, Favorites, My library, a list, Books in transit and the Trash. Chosen books and parcels stay selected while you search, filter or turn pages, and you can review the whole selection. If some of them are not in the current results, the app asks whether to apply the action to all selected items or only to the ones shown. In the Trash you can now restore several books at once. Before you change a status, receive parcels or restore books, you see how many items will change and why some will not. You can select up to 100 items at a time.",
    bodyUk:
      "Вибір кількох елементів тепер працює однаково на сторінках «Усі книги», «Улюблені», «Моя бібліотека», «Книги в дорозі» та «Кошик», а також в окремому списку. Вибрані книги й посилки лишаються вибраними, коли ви шукаєте, фільтруєте чи гортаєте сторінки, і весь вибір можна переглянути. Якщо частини вибраного немає в поточних результатах, застосунок запитає, застосувати дію до всього вибраного чи лише до показаного. У кошику тепер можна відновити кілька книг одразу. Перед зміною статусу, отриманням посилок або відновленням книг видно, скільки елементів зміниться і чому деякі не зміняться. За раз можна вибрати до 100 елементів.",
    category: "improvement",
    publishedAt: "2026-12-24T00:00:00.000Z",
    slug: "unified-bulk-selection",
    titleEn: "Selecting several items at once",
    titleUk: "Вибір кількох елементів одразу",
    version: null,
  },
];

type PrismaClientInstance = InstanceType<typeof PrismaClient>;

async function seedChangelog(): Promise<void> {
  const prisma = createSeedClient();

  try {
    await seedEntries(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

async function seedEntries(prisma: PrismaClientInstance): Promise<void> {
  const slugs = CHANGELOG_ENTRIES.map((entry) => entry.slug);
  const existing = await prisma.changelogEntry.findMany({
    select: { slug: true },
    where: { slug: { in: slugs } },
  });
  const existingSlugs = new Set(existing.map((row) => row.slug));

  for (const entry of CHANGELOG_ENTRIES) {
    const publishedAt = parseISO(entry.publishedAt);
    await prisma.changelogEntry.upsert({
      create: {
        bodyEn: entry.bodyEn,
        bodyUk: entry.bodyUk,
        category: entry.category,
        publishedAt,
        slug: entry.slug,
        titleEn: entry.titleEn,
        titleUk: entry.titleUk,
        version: entry.version,
      },
      update: {
        bodyEn: entry.bodyEn,
        bodyUk: entry.bodyUk,
        category: entry.category,
        publishedAt,
        titleEn: entry.titleEn,
        titleUk: entry.titleUk,
        version: entry.version,
      },
      where: { slug: entry.slug },
    });
  }

  const created = CHANGELOG_ENTRIES.filter((entry) => !existingSlugs.has(entry.slug)).length;
  logger.info({ created, updated: CHANGELOG_ENTRIES.length - created }, "changelog entries seeded");
}

seedChangelog()
  .then(() => {
    process.exit(0);
  })
  .catch((error: unknown) => {
    logger.error({ error: String(error) }, "changelog seed failed");
    process.exit(1);
  });

// The small icon before the heading of a table row; it is seen on phones, where every row is a card
import AudioLines from '@lucide/astro/icons/audio-lines';
import AudioWaveform from '@lucide/astro/icons/audio-waveform';
import Calculator from '@lucide/astro/icons/calculator';
import CalendarDays from '@lucide/astro/icons/calendar-days';
import ChartColumn from '@lucide/astro/icons/chart-column';
import Clapperboard from '@lucide/astro/icons/clapperboard';
import Coins from '@lucide/astro/icons/coins';
import Copy from '@lucide/astro/icons/copy';
import CreditCard from '@lucide/astro/icons/credit-card';
import Disc3 from '@lucide/astro/icons/disc-3';
import DiscAlbum from '@lucide/astro/icons/disc-album';
import FileChartColumn from '@lucide/astro/icons/file-chart-column';
import FileText from '@lucide/astro/icons/file-text';
import Flame from '@lucide/astro/icons/flame';
import Gift from '@lucide/astro/icons/gift';
import Globe from '@lucide/astro/icons/globe';
import Headphones from '@lucide/astro/icons/headphones';
import Heart from '@lucide/astro/icons/heart';
import Image from '@lucide/astro/icons/image';
import LayoutGrid from '@lucide/astro/icons/layout-grid';
import Link from '@lucide/astro/icons/link';
import ListMusic from '@lucide/astro/icons/list-music';
import Megaphone from '@lucide/astro/icons/megaphone';
import MessageCircle from '@lucide/astro/icons/message-circle';
import Mic from '@lucide/astro/icons/mic';
import Music from '@lucide/astro/icons/disc-2';
import PenLine from '@lucide/astro/icons/pen-line';
import Percent from '@lucide/astro/icons/percent';
import Radar from '@lucide/astro/icons/radar';
import Rocket from '@lucide/astro/icons/rocket';
import Search from '@lucide/astro/icons/search';
import Send from '@lucide/astro/icons/send';
import ShieldCheck from '@lucide/astro/icons/shield-check';
import SlidersVertical from '@lucide/astro/icons/sliders-vertical';
import TrendingUp from '@lucide/astro/icons/trending-up';
import Users from '@lucide/astro/icons/users';
import Zap from '@lucide/astro/icons/zap';

export const rowIcons: Record<string, typeof Music> = {
  'Короткие видео': Clapperboard, 'Питчинг': ListMusic, 'Рассылка по базе': Send, 'Рассылка relyzgo': Send, 'Реклама в VK': Megaphone, 'Посевы': MessageCircle, 'Инструменты площадок': SlidersVertical,
  '«Нитро»': Rocket, '«Искра»': Flame, '«Импульс»': Zap, 'VK Реклама': Megaphone, '«ФастТрек»': Rocket,
  'Release Radar': Radar, 'Discover Weekly': Search, 'Marquee и Showcase': Megaphone,
  'Пресейв': CalendarDays, 'Сохранение': Heart, 'Прослушивание': Headphones, 'Переход по ссылке': Link,
  'Аудио': AudioLines, 'Обложка': Image, 'Данные': FileText, 'Права': ShieldCheck, 'Дата': CalendarDays,
  'Кто найдёт песню': Search, 'Деньги': Coins, 'Статистика': ChartColumn, 'Обложка и авторы': Image, 'Другие площадки': LayoutGrid, 'Жалоба на копию': Copy,
  'Песня скачана на платном тарифе Suno': CreditCard, 'Песня с бесплатного тарифа': Gift, 'Слова ваши, музыка из нейросети': PenLine, 'Взяли чужое стихотворение': FileText, 'Голос похож на известного певца': Mic, 'Дописали бит и спели сами': AudioWaveform,
  'Сингл': Music, 'EP': Disc3, 'Альбом': DiscAlbum,
  'Показать друзьям': Users, 'Проверить припев': Headphones, 'Собрать слушателей': TrendingUp, 'Заработать': Coins, 'Выйти за границу': Globe,
  'Музыка': Music, 'Запись голоса': Mic, 'Сведение': SlidersVertical, 'Выпуск на площадки': LayoutGrid, 'Продвижение': Megaphone,
  'Подписка': CreditCard, 'Доля роялти': Percent, 'Разовая оплата': Coins,
  'Подписка слушателя': Headphones, 'Страна': Globe, 'Месяц': CalendarDays, 'Договор': FileText, 'Соавторы': Users,
};
// small bare icons of a story's list, by the third word of an item (src/deep.ts)
export const listIcons: Record<string, typeof Music> = { percent: Percent, card: CreditCard, calc: Calculator, report: FileChartColumn, coins: Coins, shield: ShieldCheck, album: DiscAlbum, doc: FileText };

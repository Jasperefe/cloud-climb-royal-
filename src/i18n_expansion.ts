import type { LanguageCode } from './i18n';

/** Strings for the expansion arenas (101-160) and the pause menu. Missing languages fall back to English. */
export type ExpansionKey =
  | 'arena5Name'
  | 'arena6Name'
  | 'arena7Name'
  | 'arenaHintGlacier'
  | 'arenaHintStorm'
  | 'arenaHintCandy'
  | 'pauseTitle'
  | 'pauseResume'
  | 'pauseRestart'
  | 'pauseHome'
  | 'bannerNewArena';

type Row = [string, string, string, string, string, string, string, string, string, string, string];

const KEYS: ExpansionKey[] = [
  'arena5Name',
  'arena6Name',
  'arena7Name',
  'arenaHintGlacier',
  'arenaHintStorm',
  'arenaHintCandy',
  'pauseTitle',
  'pauseResume',
  'pauseRestart',
  'pauseHome',
  'bannerNewArena',
];

const ROWS: Partial<Record<LanguageCode, Row>> = {
  en: ['Frostbite Glacier', 'Thunderstorm Skyway', 'Candy Bounce Kingdom', '❄️ Every tile is slick ice — control your slide!', '⚡ Nothing stands still — ride the storm!', '🍭 Bounce, bounce, bounce — aim your landings!', '⏸ PAUSED', '▶ RESUME', '↻ RESTART', '⌂ HOME', 'NEW ARENA: {name}!'],
  es: ['Glaciar Escarcha', 'Autopista de Tormenta', 'Reino Rebote Dulce', '❄️ ¡Todo es hielo resbaladizo — controla el deslizamiento!', '⚡ ¡Nada se queda quieto — domina la tormenta!', '🍭 ¡Rebota sin parar — apunta bien al caer!', '⏸ PAUSA', '▶ CONTINUAR', '↻ REINICIAR', '⌂ INICIO', '¡NUEVA ARENA: {name}!'],
  fr: ['Glacier Givré', 'Autoroute Orageuse', 'Royaume des Bonbons Rebondissants', '❄️ Tout est glace glissante — maîtrise ta glissade !', '⚡ Rien ne reste immobile — dompte la tempête !', '🍭 Rebondis sans arrêt — vise bien tes atterrissages !', '⏸ PAUSE', '▶ REPRENDRE', '↻ RECOMMENCER', '⌂ ACCUEIL', 'NOUVELLE ARÈNE : {name} !'],
  pt: ['Geleira Congelante', 'Via da Tempestade', 'Reino Doce Saltitante', '❄️ Tudo é gelo escorregadio — controle o deslize!', '⚡ Nada fica parado — domine a tempestade!', '🍭 Quique sem parar — mire nas aterrissagens!', '⏸ PAUSADO', '▶ CONTINUAR', '↻ REINICIAR', '⌂ INÍCIO', 'NOVA ARENA: {name}!'],
  de: ['Frostbiss-Gletscher', 'Gewitter-Himmelsbahn', 'Bonbon-Hüpfkönigreich', '❄️ Alles ist glattes Eis — kontrolliere dein Rutschen!', '⚡ Nichts steht still — reite den Sturm!', '🍭 Hüpf, hüpf, hüpf — ziele beim Landen!', '⏸ PAUSE', '▶ WEITER', '↻ NEUSTART', '⌂ MENÜ', 'NEUE ARENA: {name}!'],
  it: ['Ghiacciaio Gelido', 'Autostrada Tempestosa', 'Regno dei Dolci Rimbalzanti', '❄️ Tutto è ghiaccio scivoloso — controlla la scivolata!', '⚡ Niente sta fermo — cavalca la tempesta!', '🍭 Rimbalza senza sosta — mira bene gli atterraggi!', '⏸ PAUSA', '▶ RIPRENDI', '↻ RICOMINCIA', '⌂ MENU', 'NUOVA ARENA: {name}!'],
  ja: ['フロストバイト氷河', 'サンダーストーム・スカイウェイ', 'キャンディ・バウンス王国', '❄️ 足場はすべてツルツルの氷！滑りをコントロール！', '⚡ 止まっている足場はない！嵐を乗りこなせ！', '🍭 跳ねて跳ねて跳ねまくれ！着地をねらえ！', '⏸ 一時停止', '▶ 再開', '↻ やり直す', '⌂ ホーム', '新アリーナ：{name}！'],
  ko: ['서리 빙하', '뇌우 스카이웨이', '캔디 바운스 왕국', '❄️ 모든 발판이 미끄러운 얼음! 미끄러짐을 조절하세요!', '⚡ 멈춰 있는 건 없어요! 폭풍을 타세요!', '🍭 통통 튀어 올라요! 착지를 노리세요!', '⏸ 일시정지', '▶ 계속', '↻ 다시 시작', '⌂ 홈', '새 아레나: {name}!'],
  zh: ['霜冻冰川', '雷暴天路', '糖果弹跳王国', '❄️ 每块平台都是滑冰——控制你的滑行！', '⚡ 没有平台是静止的——驾驭风暴！', '🍭 弹弹弹——瞄准落点！', '⏸ 已暂停', '▶ 继续', '↻ 重新开始', '⌂ 主页', '新竞技场：{name}！'],
  ar: ['نهر الصقيع الجليدي', 'طريق العاصفة الرعدية', 'مملكة الحلوى القافزة', '❄️ كل منصة جليد زلق — تحكّم في انزلاقك!', '⚡ لا شيء ثابت — امتطِ العاصفة!', '🍭 اقفز ثم اقفز — صوّب هبوطك!', '⏸ متوقف', '▶ استئناف', '↻ إعادة', '⌂ الرئيسية', 'ساحة جديدة: {name}!'],
  hi: ['फ्रॉस्टबाइट ग्लेशियर', 'थंडरस्टॉर्म स्काईवे', 'कैंडी बाउंस किंगडम', '❄️ हर टाइल फिसलन भरी बर्फ है — फिसलन को काबू करो!', '⚡ कुछ भी स्थिर नहीं — तूफ़ान की सवारी करो!', '🍭 उछलो, उछलो — लैंडिंग पर निशाना लगाओ!', '⏸ रुका हुआ', '▶ जारी रखें', '↻ फिर से शुरू', '⌂ होम', 'नया एरीना: {name}!'],
  ru: ['Ледник Мороза', 'Грозовая Небесная Трасса', 'Конфетное Королевство Прыжков', '❄️ Всё покрыто скользким льдом — контролируй скольжение!', '⚡ Ничто не стоит на месте — оседлай бурю!', '🍭 Прыгай, прыгай — целься при приземлении!', '⏸ ПАУЗА', '▶ ПРОДОЛЖИТЬ', '↻ ЗАНОВО', '⌂ МЕНЮ', 'НОВАЯ АРЕНА: {name}!'],
  tr: ['Ayaz Buzulu', 'Fırtına Gökyolu', 'Şeker Zıplama Krallığı', '❄️ Her zemin kaygan buz — kaymanı kontrol et!', '⚡ Hiçbir şey sabit değil — fırtınayı yakala!', '🍭 Zıpla, zıpla — inişini iyi hedefle!', '⏸ DURAKLATILDI', '▶ DEVAM', '↻ YENİDEN', '⌂ ANA MENÜ', 'YENİ ARENA: {name}!'],
  pl: ['Lodowiec Mrozu', 'Burzowa Podniebna Droga', 'Cukierkowe Królestwo Skoków', '❄️ Każda płyta to śliski lód — panuj nad poślizgiem!', '⚡ Nic nie stoi w miejscu — ujarzmij burzę!', '🍭 Skacz, skacz — celuj przy lądowaniu!', '⏸ PAUZA', '▶ WZNÓW', '↻ OD NOWA', '⌂ MENU', 'NOWA ARENA: {name}!'],
  nl: ['Vriesgletsjer', 'Onweer-Hemelweg', 'Snoep Stuiterrijk', '❄️ Elke tegel is glad ijs — beheers je glijden!', '⚡ Niets staat stil — berijd de storm!', '🍭 Stuiter, stuiter — mik je landing!', '⏸ GEPAUZEERD', '▶ VERDER', '↻ OPNIEUW', '⌂ MENU', 'NIEUWE ARENA: {name}!'],
  id: ['Gletser Beku', 'Jalur Langit Badai', 'Kerajaan Permen Memantul', '❄️ Semua pijakan es licin — kendalikan luncuranmu!', '⚡ Tak ada yang diam — taklukkan badai!', '🍭 Pantul, pantul — bidik pendaratanmu!', '⏸ JEDA', '▶ LANJUT', '↻ ULANGI', '⌂ BERANDA', 'ARENA BARU: {name}!'],
  vi: ['Sông Băng Giá Buốt', 'Đường Trời Giông Bão', 'Vương Quốc Kẹo Nảy', '❄️ Mọi ô đều là băng trơn — kiểm soát cú trượt!', '⚡ Không gì đứng yên — cưỡi cơn bão!', '🍭 Nảy, nảy, nảy — canh điểm đáp!', '⏸ TẠM DỪNG', '▶ TIẾP TỤC', '↻ CHƠI LẠI', '⌂ TRANG CHỦ', 'ĐẤU TRƯỜNG MỚI: {name}!'],
  th: ['ธารน้ำแข็งเยือกแข็ง', 'ทางฟ้าพายุฝนฟ้าคะนอง', 'อาณาจักรลูกอมเด้งดึ๋ง', '❄️ ทุกแผ่นเป็นน้ำแข็งลื่น — คุมการไถลให้ดี!', '⚡ ไม่มีอะไรอยู่นิ่ง — โต้พายุไปเลย!', '🍭 เด้ง เด้ง เด้ง — เล็งจุดลงให้แม่น!', '⏸ หยุดชั่วคราว', '▶ เล่นต่อ', '↻ เริ่มใหม่', '⌂ หน้าหลัก', 'อารีน่าใหม่: {name}!'],
  uk: ['Льодовик Морозу', 'Грозова Небесна Траса', 'Цукеркове Королівство Стрибків', '❄️ Усе вкрите слизьким льодом — контролюй ковзання!', '⚡ Ніщо не стоїть на місці — осідлай бурю!', '🍭 Стрибай, стрибай — цілься при приземленні!', '⏸ ПАУЗА', '▶ ПРОДОВЖИТИ', '↻ ЗАНОВО', '⌂ МЕНЮ', 'НОВА АРЕНА: {name}!'],
  sv: ['Köldbettsglaciären', 'Åskvädrets Himlaväg', 'Godisstudsriket', '❄️ Varje platta är halt is — kontrollera glidet!', '⚡ Inget står still — rid stormen!', '🍭 Studsa, studsa — sikta på landningen!', '⏸ PAUSAD', '▶ FORTSÄTT', '↻ OMSTART', '⌂ MENY', 'NY ARENA: {name}!'],
};

export function getExpansionString(lang: LanguageCode, key: string): string | undefined {
  const idx = KEYS.indexOf(key as ExpansionKey);
  if (idx < 0) return undefined;
  return (ROWS[lang] ?? ROWS.en)![idx] ?? ROWS.en![idx];
}

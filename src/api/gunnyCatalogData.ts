export type GunnyWeaponId =
  | 'lugach'
  | 'samset'
  | 'phao'
  | 'phitieu'
  | 'luudan'
  | 'tulanh'
  | 'boomerang'
  | 'ronglua';

export type GunnyAvatarId = 'knight' | 'mage' | 'ranger' | 'cyber';
export type GunnyMapId = 'bridge' | 'gulu' | 'antcave' | 'icepeak' | 'volcano';
export type GunnyBossId =
  | 'ant_queen'
  | 'gulu_king'
  | 'mathias'
  | 'frost_empress'
  | 'sky_dragon';
export type GunnyGameMode = 'solo_pvp' | 'boss_raid' | 'online_pvp';
export type GunnyPvpFormat = 'teams' | 'ffa';
export type GunnyPveMode =
  | 'campaign'
  | 'boss_rush'
  | 'nightmare'
  | 'timed_raid'
  | 'chaos_mutator';
export type GunnyBotDifficulty = 'easy' | 'medium' | 'hard';
export type GunnyLeaderboardFilter = 'all' | 'member' | 'guest';
export type GunnyLeaderboardModeFilter =
  | 'all'
  | 'solo_pvp'
  | 'online_pvp'
  | 'boss_raid'
  | 'boss_rush'
  | 'nightmare'
  | 'chaos_mutator'
  | 'timed_raid'
  | 'pvp_2v2'
  | 'pvp_4p_ffa';
export type GunnyLeaderboardSort =
  | 'elo'
  | 'wins'
  | 'boss_clears'
  | 'pit_kos'
  | 'best_score'
  | 'total_kills'
  | 'best_streak';

export interface GunnyWeaponOption {
  id: GunnyWeaponId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  minAngle: number;
  maxAngle: number;
  baseDamage: number;
  craterRadius: number;
  delay: number;
  accent: string;
  powNameVi: string;
  powNameEn: string;
  powNameJa: string;
  iconPath: string;
}

export interface GunnyAvatarOption {
  id: GunnyAvatarId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  accent: string;
  iconPath: string;
}

export interface GunnyMapOption {
  id: GunnyMapId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  tagVi: string;
  tagEn: string;
  tagJa: string;
  accent: string;
  bannerPath: string;
}

export interface GunnyBossOption {
  id: GunnyBossId;
  mapId: GunnyMapId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  subtitleVi: string;
  subtitleEn: string;
  subtitleJa: string;
  maxHp: number;
  stage: 1 | 2 | 3 | 4 | 5;
  maxPhases: 2 | 3;
  accent: string;
  iconPath: string;
}

export interface GunnyPveModeOption {
  id: GunnyPveMode;
  nameVi: string;
  descVi: string;
  badgeVi: string;
  accent: string;
}

export interface GunnyPvpFormatOption {
  id: '1v1' | '2v2' | '3ffa' | '4ffa';
  labelVi: string;
  maxPlayers: 2 | 3 | 4;
  pvpFormat: GunnyPvpFormat;
  teamSize: 1 | 2;
}

export const GUNNY_TEAM_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: '#38bdf8',
  2: '#f43f5e',
  3: '#10b981',
  4: '#a855f7',
};

export const GUNNY_PVP_FORMAT_OPTIONS: ReadonlyArray<GunnyPvpFormatOption> = [
  { id: '1v1', labelVi: '1v1', maxPlayers: 2, pvpFormat: 'teams', teamSize: 1 },
  { id: '2v2', labelVi: '2v2', maxPlayers: 4, pvpFormat: 'teams', teamSize: 2 },
  { id: '3ffa', labelVi: '3P FFA', maxPlayers: 3, pvpFormat: 'ffa', teamSize: 1 },
  { id: '4ffa', labelVi: '4P FFA', maxPlayers: 4, pvpFormat: 'ffa', teamSize: 1 },
];

export const GUNNY_PVE_MODE_OPTIONS: ReadonlyArray<GunnyPveModeOption> = [
  {
    id: 'campaign',
    nameVi: 'Chiến Dịch',
    descVi: 'Chinh phục từng ải Boss 1-5 với độ khó tăng tiến và đầy đủ kỹ năng đặc trưng.',
    badgeVi: 'Chuẩn',
    accent: '#ea580c',
  },
  {
    id: 'boss_rush',
    nameVi: 'Liên Đấu',
    descVi: 'Đánh liên hoàn 3 hoặc 5 Boss không nghỉ; hồi 40% HP và +1 đạo cụ giữa mỗi đợt.',
    badgeVi: '3/5 Boss',
    accent: '#dc2626',
  },
  {
    id: 'nightmare',
    nameVi: 'Ác Mộng',
    descVi: 'Boss +45% HP, +25% sát thương, ra chiêu nhanh hơn và chuyển pha sớm (75% / 40%).',
    badgeVi: 'Siêu Khó',
    accent: '#7c3aed',
  },
  {
    id: 'timed_raid',
    nameVi: 'Đột Kích 20T',
    descVi: 'Hạ gục Boss trong tối đa 20 lượt trước khi Boss hóa Cuồng Nộ hủy diệt toàn đội.',
    badgeVi: '20 Lượt',
    accent: '#0284c7',
  },
  {
    id: 'chaos_mutator',
    nameVi: 'Hỗn Loạn',
    descVi: '2 Biến Thể chiến trường xoay vòng mỗi 3 vòng: Cuồng Phong, Đất Yếu, Mưa Thiên Thạch...',
    badgeVi: 'Biến Thể',
    accent: '#059669',
  },
];

export const GUNNY_WEAPON_OPTIONS: ReadonlyArray<GunnyWeaponOption> = [
  {
    id: 'lugach',
    nameVi: 'Lu Gạch',
    nameEn: 'Stone Brick',
    nameJa: 'レンガ砲',
    minAngle: 15,
    maxAngle: 65,
    baseDamage: 215,
    craterRadius: 44,
    delay: 145,
    accent: '#c2410c',
    powNameVi: 'Mưa Gạch Thiên Thạch',
    powNameEn: 'Meteor Brick Rain',
    powNameJa: 'メテオレンガ雨',
    iconPath: './minigames/gunny/wpn-lugach.webp',
  },
  {
    id: 'samset',
    nameVi: 'Sấm Sét',
    nameEn: 'Thunderbolt',
    nameJa: 'サンダーボルト',
    minAngle: 20,
    maxAngle: 65,
    baseDamage: 220,
    craterRadius: 30,
    delay: 125,
    accent: '#2563eb',
    powNameVi: 'Lôi Đình Cửu Thiên',
    powNameEn: 'Nine Heavens Thunder',
    powNameJa: '九天雷撃',
    iconPath: './minigames/gunny/wpn-samset.webp',
  },
  {
    id: 'phao',
    nameVi: 'Pháo',
    nameEn: 'Royal Cannon',
    nameJa: 'ロイヤル砲',
    minAngle: 15,
    maxAngle: 55,
    baseDamage: 245,
    craterRadius: 40,
    delay: 155,
    accent: '#b91c1c',
    powNameVi: 'Đại Bác Hủy Diệt',
    powNameEn: 'Annihilator Cannon',
    powNameJa: '破壊の大砲',
    iconPath: './minigames/gunny/wpn-phao.webp',
  },
  {
    id: 'phitieu',
    nameVi: 'Phi Tiêu',
    nameEn: 'Ninja Darts',
    nameJa: '手裏剣',
    minAngle: 25,
    maxAngle: 65,
    baseDamage: 200,
    craterRadius: 26,
    delay: 105,
    accent: '#059669',
    powNameVi: 'Bão Phi Tiêu Đoạt Mệnh',
    powNameEn: 'Fatal Shuriken Storm',
    powNameJa: '必殺手裏剣嵐',
    iconPath: './minigames/gunny/wpn-phitieu.webp',
  },
  {
    id: 'luudan',
    nameVi: 'Lựu Đạn',
    nameEn: 'Frag Grenade',
    nameJa: '手榴弾',
    minAngle: 20,
    maxAngle: 65,
    baseDamage: 225,
    craterRadius: 36,
    delay: 130,
    accent: '#15803d',
    powNameVi: 'Liên Hoàn Lựu Đạn',
    powNameEn: 'Cluster Grenade Barrage',
    powNameJa: '連環グレネード',
    iconPath: './minigames/gunny/wpn-luudan.webp',
  },
  {
    id: 'tulanh',
    nameVi: 'Tủ Lạnh',
    nameEn: 'Frost Fridge',
    nameJa: '冷凍キャノン',
    minAngle: 20,
    maxAngle: 55,
    baseDamage: 215,
    craterRadius: 38,
    delay: 145,
    accent: '#0284c7',
    powNameVi: 'Bão Tuyết Băng Hà',
    powNameEn: 'Glacial Blizzard',
    powNameJa: '氷河ブリザード',
    iconPath: './minigames/gunny/wpn-tulanh.webp',
  },
  {
    id: 'boomerang',
    nameVi: 'Boomerang',
    nameEn: 'Wind Boomerang',
    nameJa: '風ブーメラン',
    minAngle: 15,
    maxAngle: 65,
    baseDamage: 235,
    craterRadius: 28,
    delay: 120,
    accent: '#0d9488',
    powNameVi: 'Vòng Xoáy Thần Phong',
    powNameEn: 'Gale Spirit Vortex',
    powNameJa: '神風トルネード',
    iconPath: './minigames/gunny/wpn-boomerang.webp',
  },
  {
    id: 'ronglua',
    nameVi: 'Rồng Lửa',
    nameEn: 'Fire Dragon',
    nameJa: '火炎竜砲',
    minAngle: 20,
    maxAngle: 70,
    baseDamage: 240,
    craterRadius: 38,
    delay: 135,
    accent: '#dc2626',
    powNameVi: 'Hỏa Long Nộ Hống',
    powNameEn: 'Inferno Dragon Roar',
    powNameJa: '火龍の咆哮',
    iconPath: './minigames/gunny/wpn-ronglua.webp',
  },
];

export const GUNNY_AVATAR_OPTIONS: ReadonlyArray<GunnyAvatarOption> = [
  {
    id: 'knight',
    nameVi: 'Hiệp Sĩ Gà',
    nameEn: 'Gulu Knight',
    nameJa: 'チキン騎士',
    accent: '#2563eb',
    iconPath: './minigames/gunny/gunner-knight.webp',
  },
  {
    id: 'mage',
    nameVi: 'Pháp Sư Lửa',
    nameEn: 'Pyro Mage',
    nameJa: '炎の魔導士',
    accent: '#dc2626',
    iconPath: './minigames/gunny/gunner-mage.webp',
  },
  {
    id: 'ranger',
    nameVi: 'Xạ Thủ Gió',
    nameEn: 'Wind Ranger',
    nameJa: '風の狙撃手',
    accent: '#059669',
    iconPath: './minigames/gunny/gunner-ranger.webp',
  },
  {
    id: 'cyber',
    nameVi: 'Chiến Binh Công Nghệ',
    nameEn: 'Cyber Trooper',
    nameJa: 'サイバー兵',
    accent: '#0891b2',
    iconPath: './minigames/gunny/gunner-cyber.webp',
  },
];

export const GUNNY_MAP_OPTIONS: ReadonlyArray<GunnyMapOption> = [
  {
    id: 'bridge',
    nameVi: 'Cầu Treo Gà Rừng',
    nameEn: 'Jungle Suspension Bridge',
    nameJa: '密林の吊り橋',
    tagVi: 'Đào hố cực nhanh',
    tagEn: 'Fast Pit-KO deck',
    tagJa: '落とし穴決戦',
    accent: '#15803d',
    bannerPath: './minigames/gunny/arena-bridge.webp',
  },
  {
    id: 'gulu',
    nameVi: 'Vương Quốc Gà',
    nameEn: 'Gulu Kingdom',
    nameJa: 'グル王国',
    tagVi: 'Thành trì cổ điển',
    tagEn: 'Classic citadel',
    tagJa: '王道キャッスル',
    accent: '#ca8a04',
    bannerPath: './minigames/gunny/arena-gulu.webp',
  },
  {
    id: 'antcave',
    nameVi: 'Hang Kiến Cổ Đại',
    nameEn: 'Ancient Ant Cave',
    nameJa: '古代アリの巣',
    tagVi: 'Địa hình tầng lớp',
    tagEn: 'Layered ledges',
    tagJa: '多層ダンジョン',
    accent: '#b45309',
    bannerPath: './minigames/gunny/arena-antcave.webp',
  },
  {
    id: 'icepeak',
    nameVi: 'Băng Đảo Tuyết Sơn',
    nameEn: 'Frostpeak Glacier',
    nameJa: '極寒の雪山',
    tagVi: 'Gió mạnh biến thiên',
    tagEn: 'High wind variance',
    tagJa: '強風ステージ',
    accent: '#0284c7',
    bannerPath: './minigames/gunny/arena-icepeak.webp',
  },
  {
    id: 'volcano',
    nameVi: 'Pháo Đài Hắc Ám',
    nameEn: 'Dark Obsidian Fortress',
    nameJa: '暗黒火山要塞',
    tagVi: 'Vực dung nham',
    tagEn: 'Magma abyss',
    tagJa: '溶岩の深淵',
    accent: '#b91c1c',
    bannerPath: './minigames/gunny/arena-volcano.webp',
  },
];

export const GUNNY_BOSS_OPTIONS: ReadonlyArray<GunnyBossOption> = [
  {
    id: 'ant_queen',
    mapId: 'antcave',
    nameVi: 'Kiến Chúa',
    nameEn: 'Ant Queen',
    nameJa: '女王アリ',
    subtitleVi: 'Ải 1: Hang Kiến Cổ Đại & Độc Axit',
    subtitleEn: 'Stage 1: Ancient Ant Cave',
    subtitleJa: '第1戦: 古代アリの巣',
    maxHp: 4200,
    stage: 1,
    maxPhases: 2,
    accent: '#b45309',
    iconPath: './minigames/gunny/boss-antqueen.webp',
  },
  {
    id: 'gulu_king',
    mapId: 'gulu',
    nameVi: 'Vua Gà Gulu',
    nameEn: 'Gulu Chicken King',
    nameJa: 'グル国王',
    subtitleVi: 'Ải 2: Tường Băng & Phá Băng Quét Sân',
    subtitleEn: 'Stage 2: Ice Wall & Shatter',
    subtitleJa: '第2戦: 氷壁と氷砕撃',
    maxHp: 5600,
    stage: 2,
    maxPhases: 2,
    accent: '#d97706',
    iconPath: './minigames/gunny/boss-guluking.webp',
  },
  {
    id: 'mathias',
    mapId: 'volcano',
    nameVi: 'Vua Bom Mathias',
    nameEn: 'Bomb King Mathias',
    nameJa: '爆弾王マティアス',
    subtitleVi: 'Ải 3 (3 Pha): Khiên Dung Nham, Thiên Thạch & Cuồng Nộ',
    subtitleEn: 'Stage 3 (3 Phases): Magma Shield, Meteors & Enrage',
    subtitleJa: '第3戦: 溶岩盾と隕石嵐',
    maxHp: 8200,
    stage: 3,
    maxPhases: 3,
    accent: '#dc2626',
    iconPath: './minigames/gunny/boss-mathias.webp',
  },
  {
    id: 'frost_empress',
    mapId: 'icepeak',
    nameVi: 'Nữ Hoàng Băng Giá',
    nameEn: 'Frost Empress',
    nameJa: '氷雪の女帝',
    subtitleVi: 'Ải 4 (3 Pha): Khiên Băng Giá, Bão Tuyết & Tia Đông Cứng',
    subtitleEn: 'Stage 4 (3 Phases): Frost Shield & Cryo Beam',
    subtitleJa: '第4戦: 氷結結界と極寒光線',
    maxHp: 9200,
    stage: 4,
    maxPhases: 3,
    accent: '#0284c7',
    iconPath: './minigames/gunny/boss-frostempress.webp',
  },
  {
    id: 'sky_dragon',
    mapId: 'bridge',
    nameVi: 'Hắc Long Hủy Diệt',
    nameEn: 'Sky Dragon',
    nameJa: '破壊の黒竜',
    subtitleVi: 'Ải 5 (3 Pha): Khiên Vảy Rồng, Mưa Thiên Thạch & Hơi Thở Tận Thế',
    subtitleEn: 'Stage 5 (3 Phases): Dragon Scale Shield & Apocalypse Breath',
    subtitleJa: '第5戦: 龍鱗盾と終末の息吹',
    maxHp: 10600,
    stage: 5,
    maxPhases: 3,
    accent: '#9333ea',
    iconPath: './minigames/gunny/boss-skydragon.webp',
  },
];

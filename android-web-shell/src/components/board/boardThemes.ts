import type { BoardGameSlug } from './boardTypes';

export interface BoardSkinMeta {
  id: string;
  nameVi: string;
  swatchA: string;
  swatchB: string;
  accent: string;
  frameColor: string;
  frameTrim: string;
  lightSquare: string;
  darkSquare: string;
  gridLine: string;
  accentBrass: string;
  legalDot: string;
  lastMoveFill: string;
}

export const BOARD_TITLES_VI: Record<BoardGameSlug, string> = {
  chess: 'Cờ Vua',
  xiangqi: 'Cờ Tướng',
  domino: 'Cờ Domino',
  go: 'Cờ Vây',
};

export const BOARD_SKINS_BY_GAME: Record<BoardGameSlug, readonly BoardSkinMeta[]> = {
  chess: [
    {
      id: 'obsidian_marble',
      nameVi: 'Đá Obsidian',
      swatchA: '#1c2430',
      swatchB: '#d8d2c5',
      accent: '#c8a45e',
      frameColor: '#161b24',
      frameTrim: '#c8a45e',
      lightSquare: '#e6dfd3',
      darkSquare: '#344152',
      gridLine: '#8c6a32',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(200, 164, 94, 0.72)',
      lastMoveFill: 'rgba(212, 180, 124, 0.34)',
    },
    {
      id: 'royal_walnut',
      nameVi: 'Gỗ Óc Chó',
      swatchA: '#5b3a24',
      swatchB: '#e9d8bd',
      accent: '#c8a45e',
      frameColor: '#2c1c12',
      frameTrim: '#d4b47c',
      lightSquare: '#efe1c8',
      darkSquare: '#6d472c',
      gridLine: '#8c6a32',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(16, 148, 108, 0.72)',
      lastMoveFill: 'rgba(200, 164, 94, 0.38)',
    },
    {
      id: 'emerald_salon',
      nameVi: 'Ngọc Lục Bảo',
      swatchA: '#1b4d3e',
      swatchB: '#e7e2d3',
      accent: '#d4b47c',
      frameColor: '#132a23',
      frameTrim: '#c8a45e',
      lightSquare: '#ecebe2',
      darkSquare: '#235948',
      gridLine: '#8c6a32',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(212, 180, 124, 0.8)',
      lastMoveFill: 'rgba(212, 180, 124, 0.35)',
    },
  ],
  xiangqi: [
    {
      id: 'imperial_rosewood',
      nameVi: 'Gỗ Trắc Hoàng Gia',
      swatchA: '#6b2d23',
      swatchB: '#ead5b4',
      accent: '#c8a45e',
      frameColor: '#3a1a12',
      frameTrim: '#d4b47c',
      lightSquare: '#dfb984',
      darkSquare: '#c99f68',
      gridLine: '#4a2515',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(180, 42, 42, 0.78)',
      lastMoveFill: 'rgba(200, 164, 94, 0.42)',
    },
    {
      id: 'obsidian_jade',
      nameVi: 'Hắc Ngọc Phỉ Thúy',
      swatchA: '#132a27',
      swatchB: '#d8e4df',
      accent: '#d4b47c',
      frameColor: '#122420',
      frameTrim: '#c8a45e',
      lightSquare: '#172e29',
      darkSquare: '#112420',
      gridLine: '#a89060',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(52, 211, 153, 0.8)',
      lastMoveFill: 'rgba(212, 180, 124, 0.3)',
    },
    {
      id: 'alabaster_gold',
      nameVi: 'Bạch Ngọc Ánh Kim',
      swatchA: '#d9cfc0',
      swatchB: '#f7f3eb',
      accent: '#8c6a32',
      frameColor: '#c7b89c',
      frameTrim: '#8c6a32',
      lightSquare: '#f4efe3',
      darkSquare: '#e6dcc8',
      gridLine: '#6e5226',
      accentBrass: '#8c6a32',
      legalDot: 'rgba(153, 27, 27, 0.75)',
      lastMoveFill: 'rgba(140, 106, 50, 0.28)',
    },
  ],
  domino: [
    {
      id: 'monte_carlo_emerald',
      nameVi: 'Thảm Ngọc Monte Carlo',
      swatchA: '#0d4a3a',
      swatchB: '#f2ece0',
      accent: '#d4b47c',
      frameColor: '#1a2420',
      frameTrim: '#c8a45e',
      lightSquare: '#155443',
      darkSquare: '#0f3d31',
      gridLine: '#c8a45e',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(212, 180, 124, 0.85)',
      lastMoveFill: 'rgba(212, 180, 124, 0.28)',
    },
    {
      id: 'obsidian_velvet',
      nameVi: 'Nhung Đen Obsidian',
      swatchA: '#161b24',
      swatchB: '#e6dfd3',
      accent: '#c8a45e',
      frameColor: '#1d222d',
      frameTrim: '#d4b47c',
      lightSquare: '#1c222e',
      darkSquare: '#141821',
      gridLine: '#c8a45e',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(212, 180, 124, 0.85)',
      lastMoveFill: 'rgba(212, 180, 124, 0.25)',
    },
    {
      id: 'ivory_walnut',
      nameVi: 'Ngà Voi & Óc Chó',
      swatchA: '#4a3222',
      swatchB: '#f6f0e4',
      accent: '#b89451',
      frameColor: '#362317',
      frameTrim: '#d4b47c',
      lightSquare: '#573a27',
      darkSquare: '#422b1c',
      gridLine: '#d4b47c',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(212, 180, 124, 0.85)',
      lastMoveFill: 'rgba(212, 180, 124, 0.3)',
    },
  ],
  go: [
    {
      id: 'kyoto_hinoki',
      nameVi: 'Gỗ Hinoki Kyoto',
      swatchA: '#cfa262',
      swatchB: '#262320',
      accent: '#8c6a32',
      frameColor: '#8d6535',
      frameTrim: '#d4b47c',
      lightSquare: '#dfb97c',
      darkSquare: '#cfa361',
      gridLine: '#2d2115',
      accentBrass: '#c8a45e',
      legalDot: 'rgba(140, 106, 50, 0.7)',
      lastMoveFill: 'rgba(200, 164, 94, 0.45)',
    },
    {
      id: 'obsidian_zen',
      nameVi: 'Đá Thiền Obsidian',
      swatchA: '#1d242e',
      swatchB: '#e8e6e1',
      accent: '#c8a45e',
      frameColor: '#161b24',
      frameTrim: '#c8a45e',
      lightSquare: '#232934',
      darkSquare: '#1b2029',
      gridLine: '#9c865e',
      accentBrass: '#d4b47c',
      legalDot: 'rgba(212, 180, 124, 0.7)',
      lastMoveFill: 'rgba(212, 180, 124, 0.35)',
    },
    {
      id: 'celadon_mist',
      nameVi: 'Men Ngọc Celadon',
      swatchA: '#5f7d76',
      swatchB: '#f1f5f3',
      accent: '#d4b47c',
      frameColor: '#486056',
      frameTrim: '#c8a45e',
      lightSquare: '#c8d9d0',
      darkSquare: '#b4c9be',
      gridLine: '#283d35',
      accentBrass: '#8c6a32',
      legalDot: 'rgba(40, 61, 53, 0.55)',
      lastMoveFill: 'rgba(200, 164, 94, 0.4)',
    },
  ],
};

export function getBoardSkinSpec(game: BoardGameSlug, skinId?: string): BoardSkinMeta {
  const list = BOARD_SKINS_BY_GAME[game];
  return list.find((s) => s.id === skinId) ?? list[0];
}

export const BOARD_RULES_SHORT_VI: Record<BoardGameSlug, readonly string[]> = {
  chess: [
    'Trắng đi trước, Đen đi sau; mục tiêu là chiếu bí Vua đối phương.',
    'Hỗ trợ đầy đủ luật FIDE: Nhập thành (O-O / O-O-O), Bắt tốt qua đường, Phong cấp (Hậu/Xe/Tượng/Mã).',
    'Hòa khi hết nước đi hợp lệ không bị chiếu (Stalemate), lặp thế 3 lần, 50 nước hoặc thiếu lực chiếu bí.',
  ],
  xiangqi: [
    'Đỏ đi trước trên bàn 9x10 có Sở Hà - Hán Giới; Tướng và Sĩ chỉ đi trong Cung.',
    'Tượng đi chéo 2 ô không qua sông (bị cản Mắt Tượng); Mã đi chữ Nhật (bị cản Chân Mã); Pháo ăn quân phải nhảy qua đúng 1 ngòi.',
    'Cấm Lộ Mặt Tướng (hai Tướng nhìn thẳng nhau); bên hết nước đi (Khốn Tướng) bị xử thua.',
  ],
  domino: [
    'Bộ 28 quân Double-6 (0-0 đến 6-6), mỗi người chia 7 quân; quân đôi lớn nhất đi trước ở ván 1.',
    'Ghép đầu quân trùng số với đầu trái hoặc đầu phải của chuỗi trên bàn.',
    'Chế độ Rút Kho: hết nước thì rút cho tới khi đi được; Chế độ Chặn Bài: bỏ lượt, khi khóa bàn người ít điểm nhất thắng toàn bộ điểm đối thủ.',
  ],
  go: [
    'Đen đi trước trên bàn 9x9, 13x13 hoặc 19x19; quân đặt tại giao điểm đường kẻ, hết khí sẽ bị bắt.',
    'Cấm tự sát và cấm lặp lại trạng thái bàn (Ko / Superko). Trắng hưởng Komi 6.5 (9x9/13x13) hoặc 7.5 (19x19).',
    'Hai lượt Pass liên tiếp mở chế độ Tính Điểm Trung Quốc (Quân + Đất + Komi); chạm nhóm quân chết để đánh dấu rồi Xác nhận.',
  ],
};

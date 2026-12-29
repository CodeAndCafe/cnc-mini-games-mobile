import type { LocaleCode } from '../../shell/shellTypes';

export interface GunnyUiStrings {
  title: string;
  windLabel: string;
  turnLabel: string;
  yourTurn: string;
  enemyTurn: string;
  fireHold: string;
  charging: string;
  skipBtn: string;
  powReady: string;
  powActive: string;
  energyLabel: string;
  angleLabel: string;
  victoryTitle: string;
  defeatTitle: string;
  drawTitle: string;
  damageStat: string;
  pitKoStat: string;
  scoreStat: string;
  playAgain: string;
  rematchPending: string;
  waitingRematchTitle: string;
  waitingRematchRoom: string;
  exitArena: string;
  leaveTitle: string;
  leaveDesc: string;
  stayBtn: string;
  leaveBtn: string;
  recenterBtn: string;
  muteBtn: string;
  unmuteBtn: string;
  frozenNotice: string;
  sealedNotice: string;
  weakPointWarn: string;
  pitKoPopup: string;
  critPopup: string;
  thawedPopup: string;
  frozenPopup: string;
}

const GUNNY_STRINGS_VI: GunnyUiStrings = {
  title: 'Gunny II: Huyền Thoại Gà',
  windLabel: 'GIÓ',
  turnLabel: 'Lượt',
  yourTurn: 'Lượt của bạn',
  enemyTurn: 'Lượt đối thủ',
  fireHold: 'GIỮ BẮN',
  charging: 'ĐANG NẠP',
  skipBtn: 'Bỏ lượt',
  powReady: 'POW Sẵn Sàng!',
  powActive: 'POW KÍCH HOẠT',
  energyLabel: 'Thể lực',
  angleLabel: 'Góc',
  victoryTitle: 'CHIẾN THẮNG RỰC RỠ!',
  defeatTitle: 'THẤT BẠI ĐÁNG TIẾC!',
  drawTitle: 'HÒA KỊCH TÍNH!',
  damageStat: 'Tổng sát thương',
  pitKoStat: 'Đào hố KO',
  scoreStat: 'Điểm trận',
  playAgain: 'Bắn Lại',
  rematchPending: 'Đang tạo tái đấu...',
  waitingRematchTitle: 'Đang chờ đối thủ vào phòng tái đấu...',
  waitingRematchRoom: 'Phòng',
  exitArena: 'Về Sảnh',
  leaveTitle: 'Rời khỏi chiến trường?',
  leaveDesc: 'Tiến độ trận đấu hiện tại sẽ kết thúc nếu bạn thoát ngay bây giờ.',
  stayBtn: 'Ở Lại Bắn Tiếp',
  leaveBtn: 'Thoát Trận',
  recenterBtn: 'Tâm Camera',
  muteBtn: 'Tắt tiếng',
  unmuteBtn: 'Bật tiếng',
  frozenNotice: 'Đang bị Đóng Băng! Lượt tự bỏ qua.',
  sealedNotice: 'Bị Phong Ấn đạo cụ lượt này!',
  weakPointWarn: 'Bắn trúng điểm yếu hoặc đóng Băng để ngắt chiêu!',
  pitKoPopup: 'ĐÀO HỐ KO!',
  critPopup: 'BẠO KÍCH!',
  thawedPopup: 'PHÁ BĂNG!',
  frozenPopup: 'ĐÓNG BĂNG!',
};

export function getGunnyStrings(_locale: LocaleCode = 'vi'): GunnyUiStrings {
  return GUNNY_STRINGS_VI;
}

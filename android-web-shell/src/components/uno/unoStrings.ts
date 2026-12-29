import type { LocaleCode } from '../../shell/shellTypes';
import type { UnoActiveColor, UnoMode } from './unoTypes';

export interface UnoUiStrings {
  title: string;
  modeClassic: string;
  modeParty: string;
  modeNoMercy: string;
  roundLabel: string;
  targetLabel: string;
  singleRoundLabel: string;
  yourTurn: string;
  waitingTurn: string;
  chooseColorHint: string;
  chooseSwapHint: string;
  challengeTurnHint: string;
  drawnDecisionHint: string;
  drawPileLabel: string;
  takePenaltyBtn: string;
  drawCardBtn: string;
  unoBtn: string;
  unoArmed: string;
  unoSafe: string;
  catchUnoBtn: string;
  jumpInBadge: string;
  sortColor: string;
  sortValue: string;
  cardsSuffix: string;
  mercyDanger: string;
  eliminatedBadge: string;
  stackBanner: string;
  colorRed: string;
  colorYellow: string;
  colorGreen: string;
  colorBlue: string;
  colorPickerTitle: string;
  colorPickerDesc: string;
  challengeTitle: string;
  challengeDesc: string;
  challengePriorColor: string;
  challengeAcceptBtn: string;
  challengeCallBluffBtn: string;
  challengeStackBtn: string;
  challengeGuiltyTitle: string;
  challengeLegalTitle: string;
  challengeProofLabel: string;
  swapTitle: string;
  swapDesc: string;
  drawnTitle: string;
  drawnPlayBtn: string;
  drawnKeepBtn: string;
  rulesTitle: string;
  rulesCloseBtn: string;
  rulesDeck108: string;
  rulesDeck168: string;
  ruleStack2: string;
  ruleStack4: string;
  ruleCrossStack: string;
  ruleSevenZero: string;
  ruleJumpIn: string;
  ruleDrawUntil: string;
  ruleChallenge: string;
  ruleForcePlay: string;
  ruleMercy25: string;
  leaveTitle: string;
  leaveDesc: string;
  stayBtn: string;
  leaveBtn: string;
  roundOverTitle: string;
  matchVictoryTitle: string;
  matchDefeatTitle: string;
  reasonEmptyHand: string;
  reasonLastStanding: string;
  reasonStalemate: string;
  pointsAwardedLabel: string;
  totalScoreLabel: string;
  nextRoundBtn: string;
  waitingHostNextRound: string;
  playAgainBtn: string;
  rematchLoadingBtn: string;
  rematchWaitingNotice: string;
  rematchOfferedNotice: string;
  backToHubBtn: string;
  muteLabel: string;
  unmuteLabel: string;
  rulesAria: string;
  emotesAria: string;
  leaveAria: string;
  directionCw: string;
  directionCcw: string;
  youBadge: string;
  botBadge: string;
  onlineBadge: string;
  soloBadge: string;
}

const UNO_STRINGS_VI: UnoUiStrings = {
  title: 'UNO Đại Chiến',
  modeClassic: 'Classic 108',
  modeParty: 'Party Luật Nhà',
  modeNoMercy: 'No Mercy 168',
  roundLabel: 'Ván',
  targetLabel: 'Mốc',
  singleRoundLabel: '1 Ván',
  yourTurn: 'Lượt của bạn!',
  waitingTurn: 'Đang chờ lượt',
  chooseColorHint: 'Chọn màu chủ đạo',
  chooseSwapHint: 'Chọn người đổi bài',
  challengeTurnHint: 'Tố cáo hay chấp nhận +4?',
  drawnDecisionHint: 'Đánh ngay lá vừa rút?',
  drawPileLabel: 'Chồng Rút',
  takePenaltyBtn: 'Rút phạt',
  drawCardBtn: 'Rút bài',
  unoBtn: 'UNO!',
  unoArmed: 'ĐÃ HÔ UNO',
  unoSafe: 'AN TOÀN',
  catchUnoBtn: 'BẮT UNO! +2',
  jumpInBadge: 'JUMP!',
  sortColor: 'Xếp Màu',
  sortValue: 'Xếp Số',
  cardsSuffix: 'lá',
  mercyDanger: 'NGUY HIỂM KO',
  eliminatedBadge: 'MERCY KO',
  stackBanner: 'CỘNG DỒN',
  colorRed: 'Đỏ',
  colorYellow: 'Vàng',
  colorGreen: 'Xanh Lá',
  colorBlue: 'Xanh Dương',
  colorPickerTitle: 'Chọn Màu Chủ Đạo',
  colorPickerDesc: 'Chạm vào 1 trong 4 màu để tiếp tục vòng đánh.',
  challengeTitle: 'Tố Cáo Wild +4?',
  challengeDesc: 'Nếu đối thủ vẫn còn lá màu cũ, họ phải rút 4 lá. Nếu hợp lệ, bạn rút 6 lá!',
  challengePriorColor: 'Màu trước đó',
  challengeAcceptBtn: 'Chấp nhận rút +4',
  challengeCallBluffBtn: 'Tố cáo Gian Lận!',
  challengeStackBtn: 'Cộng dồn Wild +4!',
  challengeGuiltyTitle: 'BẮT QUẢ TANG GIAN LẬN! Đối thủ rút +4',
  challengeLegalTitle: 'LÁ HỢP LỆ! Người tố cáo rút +6',
  challengeProofLabel: 'Bằng chứng trên tay',
  swapTitle: 'Đổi Toàn Bộ Bài (Lá 7)',
  swapDesc: 'Chọn 1 đối thủ để hoán đổi toàn bộ bài trên tay.',
  drawnTitle: 'Lá vừa rút đánh được ngay!',
  drawnPlayBtn: 'Đánh Ngay',
  drawnKeepBtn: 'Giữ & Qua Lượt',
  rulesTitle: 'Luật Chơi Hiện Tại',
  rulesCloseBtn: 'Đóng',
  rulesDeck108: 'Bộ 108 lá chuẩn Mattel',
  rulesDeck168: 'Bộ 168 lá No Mercy Hỗn Chiến',
  ruleStack2: 'Cộng dồn +2',
  ruleStack4: 'Cộng dồn +4',
  ruleCrossStack: 'Cộng dồn vượt cấp (+2/+4/+6/+10)',
  ruleSevenZero: '7 Đổi bài & 0 Xoay vòng',
  ruleJumpIn: 'Jump-In cướp lượt (trùng màu + số)',
  ruleDrawUntil: 'Rút đến khi đánh được',
  ruleChallenge: 'Tố cáo Wild +4 (+4 / +6)',
  ruleForcePlay: 'Tự động đánh lá vừa rút',
  ruleMercy25: 'Loại trực tiếp khi đạt >= 25 lá',
  leaveTitle: 'Rời khỏi bàn UNO?',
  leaveDesc: 'Ván đấu đang diễn ra sẽ kết thúc nếu bạn quay về sảnh ngay lúc này.',
  stayBtn: 'Ở Lại Đánh Tiếp',
  leaveBtn: 'Rời Bàn',
  roundOverTitle: 'KẾT THÚC VÁN ĐẤU!',
  matchVictoryTitle: 'CHIẾN THẮNG RỰC RỠ!',
  matchDefeatTitle: 'HẸN GẶP LẠI VÁN SAU!',
  reasonEmptyHand: 'Hết bài trên tay',
  reasonLastStanding: 'Sống sót cuối cùng (+250)',
  reasonStalemate: 'Hết chồng rút (Điểm thấp nhất thắng)',
  pointsAwardedLabel: 'Điểm ván',
  totalScoreLabel: 'Tổng điểm',
  nextRoundBtn: 'Ván Tiếp Theo',
  waitingHostNextRound: 'Đang chờ chủ phòng mở ván tiếp theo...',
  playAgainBtn: 'Đánh Lại',
  rematchLoadingBtn: 'Đang tạo phòng...',
  rematchWaitingNotice: 'Đang chờ đối thủ vào phòng tái đấu',
  rematchOfferedNotice: 'Đối thủ đã mời tái đấu - nhấn Đánh Lại để tham gia',
  backToHubBtn: 'Về Sảnh UNO',
  muteLabel: 'Tắt tiếng',
  unmuteLabel: 'Bật tiếng',
  rulesAria: 'Xem luật chơi',
  emotesAria: 'Biểu cảm nhanh',
  leaveAria: 'Rời bàn',
  directionCw: 'Thuận chiều',
  directionCcw: 'Ngược chiều',
  youBadge: 'BẠN',
  botBadge: 'AI',
  onlineBadge: 'ONLINE',
  soloBadge: 'SOLO AI',
};

export function getUnoStrings(_locale: LocaleCode | string = 'vi'): UnoUiStrings {
  return UNO_STRINGS_VI;
}

export function getUnoModeLabel(mode: UnoMode, s: UnoUiStrings): string {
  if (mode === 'party') return s.modeParty;
  if (mode === 'no_mercy') return s.modeNoMercy;
  return s.modeClassic;
}

export function getUnoColorLabel(color: UnoActiveColor, s: UnoUiStrings): string {
  switch (color) {
    case 'R':
      return s.colorRed;
    case 'Y':
      return s.colorYellow;
    case 'G':
      return s.colorGreen;
    case 'B':
      return s.colorBlue;
  }
}

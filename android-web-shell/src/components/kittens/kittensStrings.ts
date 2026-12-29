import type { LocaleCode } from '../../shell/shellTypes';
import { KITTENS_CARD_CATALOG, KITTENS_EMOTES } from './kittensDecks';
import type { KittensCardCode, KittensComboKind, KittensEmoteId, KittensMode } from './kittensTypes';

export interface KittensUiStrings {
  title: string;
  modeClassic: string;
  modeImploding: string;
  modeChaos: string;
  turnLabel: string;
  yourTurn: string;
  waitingTurn: string;
  turnsRemainingLabel: string;
  bombRiskLabel: string;
  hazardsLeftLabel: string;
  drawPileLabel: string;
  discardPileLabel: string;
  drawBtn: string;
  drawAttackedBtn: string;
  implodingTopWarning: string;
  nopeBannerTitle: string;
  nopeCancelledState: string;
  nopeActiveState: string;
  nopeSlapBtn: string;
  yupSlapBtn: string;
  passNopeBtn: string;
  passedNopeBadge: string;
  comboModeBtn: string;
  comboModeOnBtn: string;
  comboPairCta: string;
  comboTripleCta: string;
  comboFiveCta: string;
  comboHintInvalid: string;
  comboClearBtn: string;
  sortCategory: string;
  sortCode: string;
  cardsSuffix: string;
  aliveBadge: string;
  explodedBadge: string;
  blindBadge: string;
  blindHandNotice: string;
  defuseModalTitle: string;
  defuseModalDesc: string;
  implodingModalTitle: string;
  implodingModalDesc: string;
  buryModalTitle: string;
  buryModalDesc: string;
  depthTopLabel: string;
  depthSecondLabel: string;
  depthThirdLabel: string;
  depthFourthLabel: string;
  depthBottomLabel: string;
  depthRandomLabel: string;
  depthSliderLabel: string;
  confirmPlaceBtn: string;
  seeFutureTitle: string;
  seeFutureDesc: string;
  alterFutureTitle: string;
  alterFutureDesc: string;
  futureTopOrderHint: string;
  futureSlotPrefix: string;
  confirmOrderBtn: string;
  closePeekBtn: string;
  favorGiveTitle: string;
  favorGiveDesc: string;
  pickTargetTitle: string;
  pickTargetDesc: string;
  tripleCodeTitle: string;
  tripleCodeDesc: string;
  fiveDiscardTitle: string;
  fiveDiscardDesc: string;
  discardInspectorTitle: string;
  discardEmptyText: string;
  rulesTitle: string;
  rulesCloseBtn: string;
  ruleCoreSummary: string;
  ruleNopeSummary: string;
  ruleComboSummary: string;
  ruleImplodingSummary: string;
  ruleChaosSummary: string;
  leaveTitle: string;
  leaveDesc: string;
  stayBtn: string;
  leaveBtn: string;
  victoryTitle: string;
  defeatTitle: string;
  winnerSubtitle: string;
  statDefuse: string;
  statNope: string;
  statCombo: string;
  playAgainBtn: string;
  rematchLoadingBtn: string;
  rematchWaitingNotice: string;
  rematchOfferedNotice: string;
  backToHubBtn: string;
  cancelBtn: string;
  muteLabel: string;
  unmuteLabel: string;
  rulesAria: string;
  emotesAria: string;
  leaveAria: string;
  onlineBadge: string;
  soloBadge: string;
  directionCw: string;
  directionCcw: string;
  actionLogEmpty: string;
  comboPairName: string;
  comboTripleName: string;
  comboFiveName: string;
}

const KITTENS_STRINGS_VI: KittensUiStrings = {
  title: 'Mèo Nổ Đại Chiến',
  modeClassic: 'Bản Gốc 56',
  modeImploding: 'Mèo Tự Hủy',
  modeChaos: 'Hỗn Chiến Pro',
  turnLabel: 'Lượt',
  yourTurn: 'Lượt của bạn!',
  waitingTurn: 'Đang chờ',
  turnsRemainingLabel: 'Lượt còn lại',
  bombRiskLabel: 'Tỷ Lệ Nổ',
  hazardsLeftLabel: 'Bom còn',
  drawPileLabel: 'Chồng Rút',
  discardPileLabel: 'Chồng Bỏ',
  drawBtn: 'RÚT BÀI',
  drawAttackedBtn: 'RÚT BÀI',
  implodingTopWarning: 'CẢNH BÁO: MÈO TỰ HỦY NGỬA TRÊN ĐỈNH!',
  nopeBannerTitle: 'CỬA SỔ PHẢN ĐÒN NOPE!',
  nopeCancelledState: 'ĐANG HỦY!',
  nopeActiveState: 'HIỆU LỰC!',
  nopeSlapBtn: 'NOPE! CHẶN!',
  yupSlapBtn: 'YUP! PHẢN ĐÒN!',
  passNopeBtn: 'Cho Qua',
  passedNopeBadge: 'Đã cho qua',
  comboModeBtn: 'Ghép Combo',
  comboModeOnBtn: 'Đang chọn',
  comboPairCta: 'ĐÁNH COMBO x2 (Trộm bài)',
  comboTripleCta: 'ĐÁNH COMBO x3 (Đòi lá)',
  comboFiveCta: 'ĐÁNH COMBO x5 (Lấy chồng bỏ)',
  comboHintInvalid: 'Chọn 2 giống / 3 giống / 5 khác loại',
  comboClearBtn: 'Bỏ chọn',
  sortCategory: 'Xếp Loại',
  sortCode: 'Xếp Tên',
  cardsSuffix: 'lá',
  aliveBadge: 'CÒN SỐNG',
  explodedBadge: 'NỔ TUNG',
  blindBadge: 'MÙ BÀI',
  blindHandNotice: 'Dính Lời Nguyền Mù Bài - chạm 1 lá bất kỳ hoặc Rút Bài để hóa giải!',
  defuseModalTitle: 'GỠ BOM THÀNH CÔNG!',
  defuseModalDesc: 'Bí mật chọn vị trí nhét Mèo Nổ trở lại chồng bài rút:',
  implodingModalTitle: 'MÈO TỰ HỦY ĐÃ LẬT NGỬA!',
  implodingModalDesc: 'Đặt lại Mèo Tự Hủy đang ngửa vào chồng bài. Ai rút tiếp sẽ bị loại ngay!',
  buryModalTitle: 'CHÔN BÀI BÍ MẬT',
  buryModalDesc: 'Chỉ mình bạn thấy lá bài này. Chọn vị trí nhét lại vào chồng bài:',
  depthTopLabel: 'Đỉnh #1',
  depthSecondLabel: 'Vị trí #2',
  depthThirdLabel: 'Vị trí #3',
  depthFourthLabel: 'Vị trí #4',
  depthBottomLabel: 'Đáy chồng',
  depthRandomLabel: 'Ngẫu nhiên',
  depthSliderLabel: 'Vị trí chèn (0 = Đỉnh)',
  confirmPlaceBtn: 'Xác Nhận Vị Trí',
  seeFutureTitle: 'NHÌN THẤU TƯƠNG LAI',
  seeFutureDesc: '3 lá trên cùng của chồng bài (từ trên xuống dưới):',
  alterFutureTitle: 'ĐỔI TƯƠNG LAI (x3)',
  alterFutureDesc: 'Nhấn mũi tên để đổi thứ tự 3 lá trên cùng rồi xác nhận:',
  futureTopOrderHint: '#1 là lá rút tiếp theo',
  futureSlotPrefix: 'Vị trí #',
  confirmOrderBtn: 'Lưu Thứ Tự Mới',
  closePeekBtn: 'Đã Hiểu',
  favorGiveTitle: 'BỊ ĐÒI XIN XỎ!',
  favorGiveDesc: 'Chọn 1 lá bài trên tay để giao nộp cho đối thủ:',
  pickTargetTitle: 'Chọn Mục Tiêu',
  pickTargetDesc: 'Chạm vào 1 đối thủ còn sống để áp dụng hiệu ứng:',
  tripleCodeTitle: 'Combo x3 - Chọn Tên Lá Bài',
  tripleCodeDesc: 'Nếu đối thủ có lá này trên tay, họ buộc phải giao cho bạn!',
  fiveDiscardTitle: 'Combo x5 - Chọn Lá Từ Chồng Bỏ',
  fiveDiscardDesc: 'Chọn bất kỳ lá bài không phải bom nào để lấy về tay:',
  discardInspectorTitle: 'Chồng Bài Đã Đánh',
  discardEmptyText: 'Chưa có lá nào trong chồng bỏ.',
  rulesTitle: 'Luật Chơi Mèo Nổ Đại Chiến',
  rulesCloseBtn: 'Đóng',
  ruleCoreSummary: 'Đánh bao nhiêu lá tùy thích rồi Rút Bài kết thúc lượt. Dính Mèo Nổ mà không có Gỡ Bom sẽ bị loại!',
  ruleNopeSummary: 'NOPE chặn mọi lá hành động & combo (chồng lẻ = HỦY, chẵn = YUP!). Không chặn được Gỡ Bom hoặc Bom.',
  ruleComboSummary: 'Combo x2 (2 lá giống / Mèo Hoang): trộm 1 lá mù. x3: đòi đúng tên lá. x5 (5 lá khác nhau): nhặt từ chồng bỏ.',
  ruleImplodingSummary: 'Mèo Tự Hủy lần 1 úp -> lật ngửa nhét lại; lần 2 ngửa -> KO tức thì không thể Gỡ Bom!',
  ruleChaosSummary: 'Mèo Trần Truồng ôm bí mật 1 Mèo Nổ! Bom Nguyên Tử đẩy toàn bộ Mèo Nổ lên đỉnh; Mù Bài úp kín tay đối thủ.',
  leaveTitle: 'Rời khỏi bàn Mèo Nổ?',
  leaveDesc: 'Ván đấu hiện tại sẽ kết thúc nếu bạn quay về sảnh ngay lúc này.',
  stayBtn: 'Ở Lại Chơi Tiếp',
  leaveBtn: 'Rời Bàn',
  victoryTitle: 'SỐNG SÓT CUỐI CÙNG!',
  defeatTitle: 'BẠN ĐÃ NỔ TUNG!',
  winnerSubtitle: 'Chiến binh mèo vô địch bàn đấu',
  statDefuse: 'Gỡ Bom',
  statNope: 'NOPE',
  statCombo: 'Combo',
  playAgainBtn: 'Chơi Ván Mới',
  rematchLoadingBtn: 'Đang tạo phòng...',
  rematchWaitingNotice: 'Đang chờ đối thủ vào phòng tái đấu',
  rematchOfferedNotice: 'Đối thủ đã mời tái đấu - nhấn Chơi Ván Mới để tham gia',
  backToHubBtn: 'Về Sảnh',
  cancelBtn: 'Hủy',
  muteLabel: 'Tắt tiếng',
  unmuteLabel: 'Bật tiếng',
  rulesAria: 'Xem luật chơi',
  emotesAria: 'Biểu cảm nhanh',
  leaveAria: 'Rời bàn',
  onlineBadge: 'ONLINE',
  soloBadge: 'SOLO AI',
  directionCw: 'Thuận chiều',
  directionCcw: 'Ngược chiều',
  actionLogEmpty: 'Trận đấu đã sẵn sàng!',
  comboPairName: 'Combo Đôi x2',
  comboTripleName: 'Combo Ba x3',
  comboFiveName: 'Combo Ngũ Sắc x5',
};

export function getKittensStrings(_locale: LocaleCode | string = 'vi'): KittensUiStrings {
  return KITTENS_STRINGS_VI;
}

export function getKittensModeLabel(mode: KittensMode, s: KittensUiStrings): string {
  if (mode === 'imploding') return s.modeImploding;
  if (mode === 'chaos') return s.modeChaos;
  return s.modeClassic;
}

export function getKittensCardName(code: KittensCardCode, _locale: LocaleCode | string = 'vi'): string {
  const meta = KITTENS_CARD_CATALOG[code];
  return meta ? meta.nameVi : code;
}

export function getKittensCardDesc(code: KittensCardCode, _locale: LocaleCode | string = 'vi'): string {
  const meta = KITTENS_CARD_CATALOG[code];
  return meta ? meta.descVi : '';
}

export function getKittensComboLabel(kind: KittensComboKind | undefined, s: KittensUiStrings): string {
  if (kind === 'pair') return s.comboPairName;
  if (kind === 'triple') return s.comboTripleName;
  if (kind === 'five') return s.comboFiveName;
  return 'Combo';
}

export function getKittensEmoteLabel(id: KittensEmoteId, _locale: LocaleCode | string = 'vi'): string {
  const em = KITTENS_EMOTES[id];
  return em ? em.labelVi : id;
}

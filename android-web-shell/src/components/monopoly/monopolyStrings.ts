import type { LocaleCode } from '../../shell/shellTypes';
import type { GameEvent } from './monopolyTypes';

export interface MonopolyUiStrings {
  gameTitle: string;
  boardEyebrow: string;
  exitAria: string;
  muteOnAria: string;
  muteOffAria: string;
  logAria: string;
  turnPrefix: string;
  botAiTag: string;
  officialRuleTag: string;
  houseRuleTag: string;
  inJailSuffix: string;
  bankruptLabel: string;
  tilesUnit: string;
  hint3d: string;
  hint25d: string;
  hintZoomed: string;
  hint2d: string;
  cam3d: string;
  cam25d: string;
  cam2d: string;
  resetCam: string;
  followOn: string;
  followOff: string;
  loading3d: string;
  webglBadge: string;
  canvas3dBadge: string;
  supplyHouses: string;
  supplyHotels: string;
  supplyPot: string;
  deckChance: string;
  deckChest: string;
  mortgagedStamp: string;
  jailCellLabel: string;
  jailVisitLabel: string;
  tapToRoll: string;
  rollDiceBtn: string;
  doublesBonusTag: string;
  buyBtnPrefix: string;
  auctionBtn: string;
  endTurnBtn: string;
  waitingTurnPrefix: string;
  dockPortfolio: string;
  dockTrade: string;
  dockCurrentTile: string;
  logTitle: string;
  fxDoubles: string;
  fxJail: string;
  fxMonopoly: string;
  fxBankrupt: string;
  fxWin: string;
  fxPositiveCard: string;
  fxNegativeCard: string;
  fxRentWaived: string;
  fxQuickWin: string;
  speedSlow: string;
  speedNormal: string;
  speedFast: string;
  speedAria: string;
  goojfShortBadge: string;
  cardChanceEyebrow: string;
  cardChestEyebrow: string;
  cardDrawingChance: string;
  cardDrawingChest: string;
  cardRouletteLabel: string;
  cardPositiveBadge: string;
  cardNegativeBadge: string;
  cardNeutralBadge: string;
  cardAcceptBtn: string;
  cardContinue: string;
  utilityRollTitle: string;
  utilityRollDesc: string;
  utilityRollBtn: string;
  jailResolveDockBtn: string;
  jailModalEyebrowPrefix: string;
  jailModalTitle: string;
  jailModalDesc: string;
  jailModalNoRentNote: string;
  jailModalTurn3Warn: string;
  jailRollDoublesBtn: string;
  jailPayBailBtn: string;
  jailUseGoojfBtn: string;
  jailConfirmGoojfAsk: string;
  jailConfirmGoojfYes: string;
  jailConfirmGoojfNo: string;
  jailEntryEyebrow: string;
  jailEntryTitle: string;
  jailEntryQuestion: string;
  jailEntryHoldPrefix: string;
  jailEntryUseNowBtn: string;
  jailEntryKeepBtn: string;
  jailTriggerTile: string;
  jailTriggerCard: string;
  jailTriggerDoubles: string;
  taxChoiceEyebrow: string;
  taxChoiceTitle: string;
  taxChoiceDesc: string;
  taxChoiceFixedBtn: string;
  taxChoicePercentBtn: string;
  taxChoiceCheaperTag: string;
  skipBuyBtn: string;
  deedEyebrow: string;
  deedBuyPrice: string;
  deedOwner: string;
  deedMortgagedTag: string;
  deedRentRows: readonly [string, string, string, string, string, string];
  deedBuildCost: string;
  deedRailroadPrefix: string;
  deedRailroadSuffix: string;
  deedUtilityOne: string;
  deedUtilityOneFormula: string;
  deedUtilityBoth: string;
  deedUtilityBothFormula: string;
  deedMortgageLabel: string;
  deedBuyNow: string;
  deedMandatoryAuction: string;
  deedBuildHotel: string;
  deedBuildHouse: string;
  deedSellBuilding: string;
  deedMortgageBtn: string;
  deedUnmortgageBtn: string;
  deedOwnerVisitsLabel: string;
  deedVisitUpgradeHint: string;
  upgradeVisitPrefix: string;
  upgradeHouseBtn: string;
  upgradeHotelBtn: string;
  upgradeNextRentPrefix: string;
  skipUpgradeBtn: string;
  leaveTitle: string;
  leaveDesc: string;
  leaveStay: string;
  leaveConfirm: string;
  victoryEyebrow: string;
  victorySuffix: string;
  playAgainBtn: string;
  rematchPendingBtn: string;
  exitLeaderboardBtn: string;
  waitingRematchTitle: string;
  waitingRematchRoom: string;
  incomingTradeBannerPrefix: string;
  incomingTradeViewBtn: string;
  incomingTradeRejectBtn: string;
  outgoingTradeWaitingPrefix: string;
  reconnectingBanner: string;
  resyncNowBtn: string;
  botTakeoverBanner: string;
  reclaimControlBtn: string;
  roomClosedBanner: string;
  roomClosedExitBtn: string;
}

const MONOPOLY_STRINGS_VI: MonopolyUiStrings = {
  gameTitle: 'Ai Là Tỷ Phú?',
  boardEyebrow: 'VIỆT NAM 40 Ô',
  exitAria: 'Thoát',
  muteOnAria: 'Bật âm thanh',
  muteOffAria: 'Tắt âm thanh',
  logAria: 'Nhật ký',
  turnPrefix: 'Lượt',
  botAiTag: 'Bot AI',
  officialRuleTag: 'Luật Chuẩn',
  houseRuleTag: 'Luật Tự Do',
  inJailSuffix: ' (Tù)',
  bankruptLabel: 'Phá sản',
  tilesUnit: 'ô',
  hint3d: 'Kéo xoay 3D · Chụm phóng · Chạm đúp đặt lại',
  hint25d: 'Chạm ô xem Sổ Đỏ · Chụm để phóng to',
  hintZoomed: 'Kéo để di chuyển · Chạm đúp thu gọn',
  hint2d: 'Chạm bất kỳ ô nào để xem Sổ Đỏ',
  cam3d: '3D',
  cam25d: '2.5D',
  cam2d: '2D',
  resetCam: 'Đặt lại',
  followOn: 'Theo lượt',
  followOff: 'Tự do',
  loading3d: 'Đang khởi tạo bàn cờ 3D...',
  webglBadge: 'WebGL2 3D',
  canvas3dBadge: '3D Iso',
  supplyHouses: 'Nhà',
  supplyHotels: 'KS',
  supplyPot: 'Quỹ',
  deckChance: 'CƠ HỘI',
  deckChest: 'KHÍ VẬN',
  mortgagedStamp: 'THẾ CHẤP',
  jailCellLabel: 'TÙ',
  jailVisitLabel: 'THĂM',
  tapToRoll: 'Chạm tung xúc xắc',
  rollDiceBtn: 'Tung Xúc Xắc',
  doublesBonusTag: '(Lượt Đôi!)',
  buyBtnPrefix: 'Mua',
  auctionBtn: 'Đấu Giá',
  endTurnBtn: 'Kết Thúc Lượt ->',
  waitingTurnPrefix: 'Đang tới lượt',
  dockPortfolio: 'Sổ Đỏ & Xây',
  dockTrade: 'Giao Dịch',
  dockCurrentTile: 'Xem Ô Hiện Tại',
  logTitle: 'Nhật Ký Ván Đấu',
  fxDoubles: 'TUNG ĐÔI!',
  fxJail: 'VÀO TÙ!',
  fxMonopoly: 'ĐỘC QUYỀN!',
  fxBankrupt: 'PHÁ SẢN!',
  fxWin: 'CHIẾN THẮNG!',
  fxPositiveCard: 'LỘC PHÁT!',
  fxNegativeCard: 'RỦI RO!',
  fxRentWaived: 'MIỄN THUÊ!',
  fxQuickWin: 'THẮNG NHANH!',
  speedSlow: '0.7x Chậm',
  speedNormal: '1x Vừa',
  speedFast: '1.5x Nhanh',
  speedAria: 'Đổi tốc độ ván cờ',
  goojfShortBadge: 'Miễn Tù',
  cardChanceEyebrow: 'THẺ CƠ HỘI',
  cardChestEyebrow: 'THẺ KHÍ VẬN',
  cardDrawingChance: 'Đang bốc lá bài Cơ Hội...',
  cardDrawingChest: 'Đang bốc lá bài Khí Vận...',
  cardRouletteLabel: 'ĐANG BỐC THẺ NGẪU NHIÊN...',
  cardPositiveBadge: 'LỘC PHÁT · MAY MẮN',
  cardNegativeBadge: 'RỦI RO · BẤT LỢI',
  cardNeutralBadge: 'BIẾN ĐỘNG BÀN CỜ',
  cardAcceptBtn: 'Nhận Thẻ',
  cardContinue: 'Nhận Thẻ',
  utilityRollTitle: 'Tung Xúc Xắc Công Ty Tiện Ích',
  utilityRollDesc: 'Tung 2 viên xúc xắc mới để tính tiền thuê 120K x tổng điểm cho chủ sở hữu.',
  utilityRollBtn: 'Tung Xúc Xắc (120K x điểm)',
  jailResolveDockBtn: 'Giải Quyết Nhà Tù',
  jailModalEyebrowPrefix: 'NHÀ TÙ · LƯỢT',
  jailModalTitle: 'Chọn cách ra Tù',
  jailModalDesc: 'Trong Tù bạn vẫn có thể xem bàn cờ, tham gia đấu giá, giao dịch và xây dựng.',
  jailModalNoRentNote: 'Luật ở Tù không thu tiền thuê đang bật: bạn sẽ không thu được tiền thuê khi ở trong Tù.',
  jailModalTurn3Warn: 'Lượt 3/3 cuối cùng! Nếu không tung được Đôi, bạn sẽ bắt buộc nộp 750K bảo lãnh.',
  jailRollDoublesBtn: 'Tung xúc xắc tìm Đôi ra Tù',
  jailPayBailBtn: 'Nộp bảo lãnh 750K',
  jailUseGoojfBtn: 'Dùng Thẻ Ra Tù Miễn Phí',
  jailConfirmGoojfAsk: 'Xác nhận dùng 1 Thẻ Ra Tù Miễn Phí ngay bây giờ? Thẻ sẽ trả về đáy bộ bài gốc.',
  jailConfirmGoojfYes: 'Xác Nhận Dùng Thẻ',
  jailConfirmGoojfNo: 'Hủy (Giữ Thẻ)',
  jailEntryEyebrow: 'LỆNH VÀO NHÀ TÙ',
  jailEntryTitle: 'Dùng Thẻ Ra Tù Miễn Phí?',
  jailEntryQuestion: 'Bạn có muốn dùng Thẻ Ra Tù Miễn Phí ngay hay giữ lại?',
  jailEntryHoldPrefix: 'Đang sở hữu',
  jailEntryUseNowBtn: 'Dùng Thẻ Miễn Tù Ngay',
  jailEntryKeepBtn: 'Giữ Lại Thẻ (Vào Tù)',
  jailTriggerTile: 'Dừng tại ô Vào Tù (Ô 30)',
  jailTriggerCard: 'Lệnh Tạm Giam từ bộ thẻ',
  jailTriggerDoubles: 'Tung Đôi 3 lần liên tiếp',
  taxChoiceEyebrow: 'THUẾ THU NHẬP · Ô 04',
  taxChoiceTitle: 'Chọn Mức Nộp Thuế Thu Nhập',
  taxChoiceDesc: 'Luật Cờ Tỷ Phú Việt Nam cho phép chọn nộp mức cố định 2.500K hoặc 10% tổng giá trị tài sản.',
  taxChoiceFixedBtn: 'Nộp cố định',
  taxChoicePercentBtn: 'Nộp 10% tài sản',
  taxChoiceCheaperTag: 'Tiết kiệm hơn',
  skipBuyBtn: 'Bỏ Qua',
  deedEyebrow: 'SỔ ĐỎ ĐỊA DANH',
  deedBuyPrice: 'Giá mua',
  deedOwner: 'Chủ sở hữu',
  deedMortgagedTag: '(Đang thế chấp)',
  deedRentRows: ['Đất trống', '1 Nhà', '2 Nhà', '3 Nhà', '4 Nhà', 'Khách Sạn'],
  deedBuildCost: 'Chi phí xây mỗi nhà / KS',
  deedRailroadPrefix: 'Sở hữu',
  deedRailroadSuffix: 'Nhà Ga',
  deedUtilityOne: 'Sở hữu 1 Công Ty',
  deedUtilityOneFormula: '50K x tổng xúc xắc',
  deedUtilityBoth: 'Sở hữu cả 2 Công Ty',
  deedUtilityBothFormula: '120K x tổng xúc xắc',
  deedMortgageLabel: 'Giá trị thế chấp / Chuộc (+10%)',
  deedBuyNow: 'Mua ngay',
  deedMandatoryAuction: 'Đấu Giá Bắt Buộc',
  deedBuildHotel: '+ Xây Khách Sạn',
  deedBuildHouse: '+ Xây Nhà',
  deedSellBuilding: 'Bán công trình',
  deedMortgageBtn: 'Thế chấp',
  deedUnmortgageBtn: 'Chuộc đất',
  deedOwnerVisitsLabel: 'Số lần chủ ghé thăm',
  deedVisitUpgradeHint: 'Luật lên nhà khi ghé lại: chỉ nâng +1 cấp khi quay lại ô này từ lần ghé thứ 2.',
  upgradeVisitPrefix: 'Lần ghé thứ',
  upgradeHouseBtn: 'Nâng +1',
  upgradeHotelBtn: 'Lên Khách Sạn',
  upgradeNextRentPrefix: 'Thuê mới',
  skipUpgradeBtn: 'Bỏ Qua',
  leaveTitle: 'Rời khỏi ván cờ?',
  leaveDesc: 'Bạn có chắc chắn muốn thoát về sảnh Mini Game không?',
  leaveStay: 'Ở lại bàn cờ',
  leaveConfirm: 'Thoát ra sảnh',
  victoryEyebrow: 'KẾT QUẢ CHUNG CUỘC',
  victorySuffix: 'Chiến Thắng!',
  playAgainBtn: 'Chơi ván mới',
  rematchPendingBtn: 'Đang tạo ván mới...',
  exitLeaderboardBtn: 'Về Bảng Xếp Hạng',
  waitingRematchTitle: 'Đang chờ người chơi khác vào phòng tái đấu...',
  waitingRematchRoom: 'Phòng',
  incomingTradeBannerPrefix: 'Đề nghị giao dịch từ',
  incomingTradeViewBtn: 'Xem Giao Dịch',
  incomingTradeRejectBtn: 'Từ chối',
  outgoingTradeWaitingPrefix: 'Đang chờ phản hồi giao dịch từ',
  reconnectingBanner: 'Mất kết nối tạm thời, đang đồng bộ lại bàn cờ...',
  resyncNowBtn: 'Đồng bộ ngay',
  botTakeoverBanner: 'Bot đang tạm điều khiển do mất kết nối.',
  reclaimControlBtn: 'Tiếp quản lại',
  roomClosedBanner: 'Phòng chơi trực tuyến đã đóng hoặc hết hạn.',
  roomClosedExitBtn: 'Về sảnh',
};

export function getMonopolyStrings(_locale: LocaleCode = 'vi'): MonopolyUiStrings {
  return MONOPOLY_STRINGS_VI;
}

export function getEventMessage(evt: GameEvent | undefined, _locale: LocaleCode = 'vi'): string {
  if (!evt) return '';
  return evt.messageVi || evt.messageEn;
}

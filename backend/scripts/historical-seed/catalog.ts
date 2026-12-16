import { localHotels, localPlans, localRoomTypes } from '../local-seed/catalog.js';
import type { LocalHotelConfig } from '../local-seed/catalog.js';

export const HISTORICAL_SEED_VERSION = 'innvyra-historical-q4-2026-v1';
export const HISTORICAL_DATABASE_NAME = 'innvyra_q4_demo';
export const HISTORICAL_WINDOW = {
  masterDataAt: '2026-09-15T09:00:00+07:00',
  startDate: '2026-10-01',
  endDate: '2026-12-15',
  cutoffDate: '2026-12-16',
} as const;

export const vietnameseRoles = [
  { code: 'ADMIN', name: 'Quản trị hệ thống' },
  { code: 'MANAGER', name: 'Quản lý khách sạn' },
  { code: 'RECEPTIONIST', name: 'Nhân viên lễ tân' },
  { code: 'HOUSEKEEPING', name: 'Nhân viên buồng phòng' },
  { code: 'ACCOUNTANT', name: 'Nhân viên kế toán' },
  { code: 'TECHNICIAN', name: 'Nhân viên kỹ thuật' },
] as const;

export { localHotels, localPlans, localRoomTypes };
export type { LocalHotelConfig };

export interface HistoricalServiceDef {
  code: string;
  name: string;
  unit: string;
  price: string;
  description: string;
}

export const historicalServices: readonly HistoricalServiceDef[] = [
  {
    code: 'WATER',
    name: 'Nước suối đóng chai',
    unit: 'chai',
    price: '25000',
    description: 'Nước khoáng tinh khiết 500ml phục vụ tại phòng.',
  },
  {
    code: 'LAUNDRY',
    name: 'Giặt ủi cao cấp',
    unit: 'kg',
    price: '50000',
    description: 'Dịch vụ giặt ủi lấy trong ngày theo cân nặng.',
  },
  {
    code: 'BREAKFAST',
    name: 'Buffet sáng',
    unit: 'suất',
    price: '150000',
    description: 'Bữa sáng tự chọn Á – Âu tại nhà hàng khách sạn.',
  },
  {
    code: 'AIRPORT',
    name: 'Đưa đón sân bay',
    unit: 'chuyến',
    price: '350000',
    description: 'Xe 4 chỗ đưa đón riêng một chiều giữa sân bay và khách sạn.',
  },
  {
    code: 'MOTORBIKE',
    name: 'Thuê xe máy tay ga',
    unit: 'ngày',
    price: '150000',
    description: 'Cho thuê xe tay ga kèm 2 mũ bảo hiểm cho khách lưu trú.',
  },
  {
    code: 'MASSAGE',
    name: 'Massage thư giãn 60 phút',
    unit: 'suất',
    price: '350000',
    description: 'Liệu trình thư giãn toàn thân bằng tinh dầu thảo mộc.',
  },
  {
    code: 'EXTRA_BED',
    name: 'Giường phụ',
    unit: 'đêm',
    price: '250000',
    description: 'Bố trí thêm giường phụ tiêu chuẩn theo yêu cầu.',
  },
] as const;

export const historicalInventoryCategories = [
  {
    code: 'AMENITY',
    name: 'Đồ dùng phòng',
    description: 'Vật tư tiêu hao cá nhân và tiện nghi phòng khách.',
  },
  {
    code: 'CLEANING',
    name: 'Vật tư vệ sinh',
    description: 'Dung dịch tẩy rửa sẵn dùng, túi rác và hóa chất vệ sinh buồng phòng.',
  },
  {
    code: 'LINEN',
    name: 'Đồ vải',
    description: 'Khăn tắm, khăn mặt, ga giường, vỏ chăn gối tái sử dụng.',
  },
  {
    code: 'EQUIPMENT',
    name: 'Dụng cụ buồng phòng',
    description: 'Xe đẩy, máy hút bụi, cây lau sàn và dụng cụ tác nghiệp buồng phòng.',
  },
  {
    code: 'MINIBAR',
    name: 'Đồ uống & Minibar',
    description: 'Nước khoáng, nước ngọt, trà và cà phê bổ sung phòng khách.',
  },
  {
    code: 'MAINTENANCE',
    name: 'Vật tư kỹ thuật',
    description: 'Bóng đèn, pin điều khiển, phụ kiện điện nước phục vụ bảo trì phòng.',
  },
] as const;

export interface HistoricalSupplierDef {
  code: string;
  baseName: string;
  contactPerson: string;
  notes: string;
}

export const historicalSuppliers: readonly HistoricalSupplierDef[] = [
  {
    code: 'NCC_AMENITY',
    baseName: 'Công ty TNHH Cung Ứng Khách Sạn An Phúc',
    contactPerson: 'Trịnh Quang Huy',
    notes: 'Cung cấp đồ dùng phòng tiêu hao và nước uống minibar.',
  },
  {
    code: 'NCC_LINEN',
    baseName: 'Công ty CP Dệt May Khách Sạn Nam Việt',
    contactPerson: 'Đoàn Thị Thu Thủy',
    notes: 'Cung cấp khăn bông cotton 100%, ga trải giường và vỏ gối.',
  },
  {
    code: 'NCC_CLEANING',
    baseName: 'Công ty Hóa Chất Vệ Sinh Sinh Học EcoClean',
    contactPerson: 'Lương Thế Vinh',
    notes: 'Cung cấp dung dịch vệ sinh sẵn dùng và dụng cụ buồng phòng.',
  },
  {
    code: 'NCC_TECH',
    baseName: 'Công ty TNHH Thiết Bị Kỹ Thuật Tân Phát',
    contactPerson: 'Châu Minh Tiến',
    notes: 'Cung cấp linh kiện điện nước, bóng đèn và vật tư bảo trì.',
  },
] as const;

export interface ExtraInventoryItemDef {
  code: string;
  name: string;
  unit: string;
  category: 'MINIBAR' | 'MAINTENANCE';
  materialType: 'CONSUMABLE' | 'REUSABLE';
  initialQuantity: number;
  unitPrice: string;
  minStock: number;
  description: string;
}

export const extraInventoryItems: readonly ExtraInventoryItemDef[] = [
  {
    code: 'MB_MINERAL_WATER',
    name: 'Nước khoáng đóng chai 500ml',
    unit: 'chai',
    category: 'MINIBAR',
    materialType: 'CONSUMABLE',
    initialQuantity: 320,
    unitPrice: '5500',
    minStock: 48,
    description: 'Nước khoáng phục vụ đặt phòng và bán lẻ tại quầy lễ tân.',
  },
  {
    code: 'MB_SOFT_DRINK',
    name: 'Nước ngọt lon 320ml',
    unit: 'lon',
    category: 'MINIBAR',
    materialType: 'CONSUMABLE',
    initialQuantity: 180,
    unitPrice: '9000',
    minStock: 24,
    description: 'Đồ uống có gas ướp lạnh bổ sung tủ minibar phòng khách.',
  },
  {
    code: 'MB_COFFEE_SACHET',
    name: 'Cà phê hòa tan gói 16g',
    unit: 'gói',
    category: 'MINIBAR',
    materialType: 'CONSUMABLE',
    initialQuantity: 400,
    unitPrice: '2500',
    minStock: 60,
    description: 'Cà phê hòa tan đặt khay trà cà phê miễn phí trong phòng.',
  },
  {
    code: 'TECH_LED_BULB',
    name: 'Bóng đèn LED ánh sáng ấm 9W',
    unit: 'cái',
    category: 'MAINTENANCE',
    materialType: 'CONSUMABLE',
    initialQuantity: 40,
    unitPrice: '38000',
    minStock: 8,
    description: 'Bóng đèn thay thế cho đèn ngủ và đèn trần phòng khách.',
  },
  {
    code: 'TECH_BATTERY_AAA',
    name: 'Pin AAA Alkaline vỉ 2 viên',
    unit: 'vỉ',
    category: 'MAINTENANCE',
    materialType: 'CONSUMABLE',
    initialQuantity: 50,
    unitPrice: '22000',
    minStock: 10,
    description: 'Pin thay thế cho điều khiển điều hòa và TV.',
  },
  {
    code: 'TECH_SHOWER_VALVE',
    name: 'Bộ van khóa nước và ron cao su',
    unit: 'bộ',
    category: 'MAINTENANCE',
    materialType: 'CONSUMABLE',
    initialQuantity: 16,
    unitPrice: '95000',
    minStock: 4,
    description: 'Phụ kiện thay thế nhanh khi xử lý rò rỉ phòng tắm.',
  },
] as const;

export interface HistoricalGuestDef {
  fullName: string;
  gender: 'MALE' | 'FEMALE';
  nationality: string;
  documentType: 'NATIONAL_ID' | 'PASSPORT';
  city: string;
  street: string;
  notes: string;
}

// Guaranteed completely disjoint from every staff fullName in scripts/local-seed/staff.ts.
export const historicalGuests: readonly HistoricalGuestDef[] = [
  { fullName: 'Trịnh Văn Khánh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '115 Nguyễn Huệ, Quận 1', notes: 'Khách công tác thường xuyên, cần hóa đơn VAT.' },
  { fullName: 'Lương Ngọc Diệp', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '42 Tràng Tiền, Hoàn Kiếm', notes: 'Ưu tiên phòng tầng cao, không hút thuốc.' },
  { fullName: 'Đoàn Minh Triết', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Đà Nẵng', street: '88 Bạch Đằng, Hải Châu', notes: 'Thường nhận phòng buổi chiều muộn.' },
  { fullName: 'Châu Thảo Nguyên', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Cần Thơ', street: '29 Hòa Bình, Ninh Kiều', notes: 'Khách du lịch gia đình, cần thêm gối mềm.' },
  { fullName: 'Tô Hoàng Lâm', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hải Phòng', street: '64 Điện Biên Phủ, Hồng Bàng', notes: 'Đi công tác theo đoàn đối tác.' },
  { fullName: 'Kiều Minh Châu', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '204 Pasteur, Quận 3', notes: 'Ưu tiên phòng yên tĩnh, tránh gần thang máy.' },
  { fullName: 'Thái Quốc Cường', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Huế', street: '19 Lê Lợi, TP. Huế', notes: 'Thường sử dụng dịch vụ giặt ủi.' },
  { fullName: 'Cao Mỹ Duyên', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Nha Trang', street: '72 Trần Phú, Lộc Thọ', notes: 'Khách nghỉ dưỡng cuối tuần.' },
  { fullName: 'Hà Trọng Nghĩa', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '108 Kim Mã, Ba Đình', notes: 'Cần xe đưa đón sân bay khi trả phòng.' },
  { fullName: 'Lâm Tường Vi', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '51 Thảo Điền, TP. Thủ Đức', notes: 'Ưa thích phòng có ban công thoáng.' },
  { fullName: 'Quách Tấn Phát', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Bình Dương', street: '14 Đại lộ Bình Dương, Thủ Dầu Một', notes: 'Khách doanh nghiệp ký hợp đồng ngắn hạn.' },
  { fullName: 'Diệp Hồng Nhung', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Vũng Tàu', street: '33 Hạ Long, Phường 2', notes: 'Cần báo thức lúc 06:30 sáng.' },
  { fullName: 'Nghiêm Xuân Bách', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '77 Lý Thường Kiệt, Hoàn Kiếm', notes: 'Khách quen hạng Deluxe.' },
  { fullName: 'Từ Phương Uyên', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Đà Lạt', street: '24 Nguyễn Chí Thanh, Phường 1', notes: 'Dị ứng hải sản khi dùng bữa sáng.' },
  { fullName: 'Mạc Gia Thịnh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '92 Cách Mạng Tháng 8, Quận 3', notes: 'Thường đặt phòng qua điện thoại.' },
  { fullName: 'Khổng Thúy Nga', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Quảng Ninh', street: '18 Hạ Long, Bãi Cháy', notes: 'Đi hội thảo chuyên đề 3 ngày.' },
  { fullName: 'Bạch Công Danh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Đồng Nai', street: '55 Võ Thị Sáu, Biên Hòa', notes: 'Cần chỗ đậu xe ô tô.' },
  { fullName: 'La Khánh Huyền', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '310 Võ Văn Tần, Quận 3', notes: 'Đặt kèm dịch vụ massage thư giãn.' },
  { fullName: 'Phùng Đức Mạnh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Nghệ An', street: '40 Quang Trung, TP. Vinh', notes: 'Khách công tác khu vực miền Trung.' },
  { fullName: 'Âu Thiên Kim', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '128 Hai Bà Trưng, Quận 1', notes: 'Ưu tiên phòng hướng sáng tự nhiên.' },
  { fullName: 'Tống Nhật Minh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '16 Phan Đình Phùng, Ba Đình', notes: 'Yêu cầu bàn làm việc rộng và wifi ổn định.' },
  { fullName: 'Vương Cẩm Ly', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Đà Nẵng', street: '101 Nguyễn Văn Linh, Hải Châu', notes: 'Khách lẻ đặt trực tiếp tại lễ tân.' },
  { fullName: 'Chu Thanh Phong', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Bắc Ninh', street: '27 Lý Thái Tổ, TP. Bắc Ninh', notes: 'Chuyên gia kỹ thuật đi khảo sát dự án.' },
  { fullName: 'Trương Bảo Trân', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '85 Nam Kỳ Khởi Nghĩa, Quận 1', notes: 'Đi cùng gia đình, thường đặt 2 phòng.' },
  { fullName: 'Lại Thế Anh', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Thanh Hóa', street: '62 Lê Hoàn, TP. Thanh Hóa', notes: 'Cần xuất biên nhận thanh toán điện tử.' },
  { fullName: 'Hồ Minh Thư', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Quy Nhơn', street: '15 An Dương Vương, TP. Quy Nhơn', notes: 'Thường thuê xe máy khám phá thành phố.' },
  { fullName: 'Ninh Hoàng Vũ', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '94 Xuân Thủy, Cầu Giấy', notes: 'Khách đặt qua đại lý du lịch.' },
  { fullName: 'Giang Yến Nhi', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '47 Nguyễn Đình Chiểu, Quận 1', notes: 'Thích buffet sáng sớm từ 06:30.' },
  { fullName: 'Triệu Quốc Trung', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Lâm Đồng', street: '11 Phan Bội Châu, Bảo Lộc', notes: 'Khách lưu trú công tác dài ngày.' },
  { fullName: 'Sơn Ngọc Bích', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Kiên Giang', street: '38 Nguyễn Trung Trực, Rạch Giá', notes: 'Đi công tác hội nghị khách hàng.' },
  { fullName: 'Daniel Robert Miller', gender: 'MALE', nationality: 'United States', documentType: 'PASSPORT', city: 'Seattle, WA', street: '1420 Pine Street', notes: 'International business traveler; prefers late breakfast.' },
  { fullName: 'Hannah Claire Bennett', gender: 'FEMALE', nationality: 'United Kingdom', documentType: 'PASSPORT', city: 'London', street: '84 Kensington High St', notes: 'Leisure guest; requested airport pickup.' },
  { fullName: 'Kenji Takahashi', gender: 'MALE', nationality: 'Japan', documentType: 'PASSPORT', city: 'Tokyo', street: '3-14-2 Minato-ku', notes: 'Prefers quiet non-smoking room on upper floor.' },
  { fullName: 'Seo Ji-Hye', gender: 'FEMALE', nationality: 'South Korea', documentType: 'PASSPORT', city: 'Seoul', street: '215 Teheran-ro, Gangnam', notes: 'Holiday guest; enjoys spa massage service.' },
  { fullName: 'Olivier Laurent', gender: 'MALE', nationality: 'France', documentType: 'PASSPORT', city: 'Lyon', street: '28 Rue de la République', notes: 'Cultural tour guest; requests extra towels.' },
  { fullName: 'Clara Lindqvist', gender: 'FEMALE', nationality: 'Sweden', documentType: 'PASSPORT', city: 'Stockholm', street: '12 Sveavägen', notes: 'Remote worker; values strong Wi-Fi.' },
  { fullName: 'Liam Patrick OConnor', gender: 'MALE', nationality: 'Australia', documentType: 'PASSPORT', city: 'Melbourne', street: '250 Collins Street', notes: 'Frequent visitor; books direct.' },
  { fullName: 'Mei-Ling Tan', gender: 'FEMALE', nationality: 'Singapore', documentType: 'PASSPORT', city: 'Singapore', street: '18 Orchard Turn', notes: 'Family weekend getaway.' },
  { fullName: 'Lukas Weber', gender: 'MALE', nationality: 'Germany', documentType: 'PASSPORT', city: 'Munich', street: '45 Maximilianstraße', notes: 'Engineering consultant on short assignment.' },
  { fullName: 'Sofia Rossi', gender: 'FEMALE', nationality: 'Italy', documentType: 'PASSPORT', city: 'Milan', street: '19 Via Torino', notes: 'Food & culture traveler; books airport transfer.' },
  { fullName: 'Trần Hữu Lộc', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '190 Phan Xích Long, Phú Nhuận', notes: 'Khách đặt trực tiếp qua website.' },
  { fullName: 'Nguyễn Quỳnh Giao', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Hà Nội', street: '53 Hoàng Diệu, Ba Đình', notes: 'Yêu cầu phòng 2 giường đơn.' },
  { fullName: 'Lê Vĩnh Hưng', gender: 'MALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'Đà Nẵng', street: '220 Ngũ Hành Sơn, Ngũ Hành Sơn', notes: 'Khách quen cuối tuần.' },
  { fullName: 'Phạm Nhật Lệ', gender: 'FEMALE', nationality: 'Việt Nam', documentType: 'NATIONAL_ID', city: 'TP. Hồ Chí Minh', street: '76 Sư Vạn Hạnh, Quận 10', notes: 'Đi công tác theo lịch cố định hàng tháng.' },
] as const;

export const maintenanceTemplates = [
  {
    title: 'Thay van khóa và ống xả bồn rửa mặt',
    description: 'Phát hiện rỉ nước nhẹ tại khớp nối dưới bồn rửa mặt sau khi khách trả phòng.',
    resolutionNotes: 'Đã thay van khóa mới, kiểm tra áp lực nước ổn định và không còn rò rỉ.',
    priority: 'HIGH' as const,
    blockReason: 'Tạm khóa phòng để thay van khóa nước và kiểm tra chống thấm.',
  },
  {
    title: 'Bảo dưỡng dàn lạnh và vệ sinh lưới lọc điều hòa',
    description: 'Điều hòa làm lạnh chậm hơn bình thường, cần vệ sinh dàn lạnh và nạp gas bổ sung.',
    resolutionNotes: 'Đã vệ sinh dàn lạnh, thông ống thoát nước ngưng và kiểm tra nhiệt độ đạt chuẩn.',
    priority: 'NORMAL' as const,
    blockReason: 'Tạm khóa phòng để vệ sinh, bảo dưỡng hệ thống điều hòa.',
  },
  {
    title: 'Kiểm tra và thay pin ổ khóa từ cửa chính',
    description: 'Ổ khóa từ báo đèn pin yếu và nhận thẻ chậm khi lễ tân kiểm tra phòng.',
    resolutionNotes: 'Đã thay bộ pin mới, căn chỉnh chốt cửa và kiểm tra lại với thẻ chủ.',
    priority: 'HIGH' as const,
    blockReason: 'Tạm khóa phòng để bảo trì ổ khóa từ và kiểm tra an toàn cửa.',
  },
  {
    title: 'Thay bóng đèn ngủ và kiểm tra công tắc đầu giường',
    description: 'Đèn đọc sách bên trái chập chờn và một bóng LED trần ánh sáng yếu.',
    resolutionNotes: 'Đã thay 2 bóng LED mới, siết chặt đầu nối công tắc và kiểm tra cách điện.',
    priority: 'NORMAL' as const,
    blockReason: 'Tạm khóa phòng để kiểm tra hệ thống chiếu sáng và công tắc điện.',
  },
  {
    title: 'Sửa vòi sen tắm nóng lạnh và gioăng cao su',
    description: 'Tay gạt điều chỉnh nhiệt độ vòi sen cứng, cần thay lõi trộn nước.',
    resolutionNotes: 'Đã thay lõi trộn nóng lạnh và ron cao su, chạy thử nước nóng ổn định.',
    priority: 'HIGH' as const,
    blockReason: 'Tạm khóa phòng để sửa chữa thiết bị vệ sinh phòng tắm.',
  },
  {
    title: 'Bảo trì bản lề cửa ban công và kiểm tra gioăng cách âm',
    description: 'Cửa trượt ban công đóng chưa khít hoàn toàn, cần cân chỉnh ray trượt.',
    resolutionNotes: 'Đã cân chỉnh ray trượt, bôi trơn khóa chốt và thay mới đoạn gioăng cao su.',
    priority: 'NORMAL' as const,
    blockReason: 'Tạm khóa phòng để cân chỉnh cửa ban công và kiểm tra cách âm.',
  },
] as const;

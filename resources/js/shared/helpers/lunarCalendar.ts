// Âm lịch Việt Nam: tháng bắt đầu ở ngày có trăng mới (sóc) tính theo giờ Hà Nội (UTC+7);
// tháng chứa Đông chí là tháng 11; năm có 13 tháng thì tháng đầu tiên sau tháng 11 không chứa
// trung khí nào là tháng nhuận. Vị trí Mặt Trời và trăng mới theo công thức của J. Meeus
// (Astronomical Algorithms), đủ chính xác tới ngày cho các năm 1900–2100.
export interface LunarDate {
    day: number;
    month: number;
    year: number;
    isLeapMonth: boolean;
}

const VIETNAM_UTC_OFFSET_DAYS = 7 / 24;
const SYNODIC_MONTH_DAYS = 29.530588853;
// Trăng mới số 0 của chuỗi Meeus: 6/1/1900.
const NEW_MOON_EPOCH_JD = 2415021.076998695;
const DEGREE = Math.PI / 180;
const WINTER_SOLSTICE_SECTOR = 9;

// Số ngày Julius của ngày dương lịch (lịch Gregory).
function julianDayNumber(year: number, month: number, day: number): number {
    const shift = Math.floor((14 - month) / 12);
    const y = year + 4800 - shift;
    const m = month + 12 * shift - 3;

    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

// Ngày (số ngày Julius, giờ Việt Nam) có trăng mới thứ `index` kể từ mốc 1900.
function newMoonDay(index: number): number {
    const t = index / 1236.85;
    const t2 = t * t;
    const t3 = t2 * t;
    const sin = (degrees: number) => Math.sin(degrees * DEGREE);

    const meanNewMoon = 2415020.75933 + 29.53058868 * index + 0.0001178 * t2 - 0.000000155 * t3 + 0.00033 * sin(166.56 + 132.87 * t - 0.009173 * t2);
    const sunAnomaly = 359.2242 + 29.10535608 * index - 0.0000333 * t2 - 0.00000347 * t3;
    const moonAnomaly = 306.0253 + 385.81691806 * index + 0.0107306 * t2 + 0.00001236 * t3;
    const moonLatitude = 21.2964 + 390.67050646 * index - 0.0016528 * t2 - 0.00000239 * t3;

    const correction =
        (0.1734 - 0.000393 * t) * sin(sunAnomaly) +
        0.0021 * sin(2 * sunAnomaly) -
        0.4068 * sin(moonAnomaly) +
        0.0161 * sin(2 * moonAnomaly) -
        0.0004 * sin(3 * moonAnomaly) +
        0.0104 * sin(2 * moonLatitude) -
        0.0051 * sin(sunAnomaly + moonAnomaly) -
        0.0074 * sin(sunAnomaly - moonAnomaly) +
        0.0004 * sin(2 * moonLatitude + sunAnomaly) -
        0.0004 * sin(2 * moonLatitude - sunAnomaly) -
        0.0006 * sin(2 * moonLatitude + moonAnomaly) +
        0.001 * sin(2 * moonLatitude - moonAnomaly) +
        0.0005 * sin(sunAnomaly + 2 * moonAnomaly);
    // Chênh giữa giờ thiên văn và giờ dân dụng (ΔT), tính bằng ngày.
    const deltaT = t < -11 ? 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3 : -0.000278 + 0.000265 * t + 0.000262 * t2;

    return Math.floor(meanNewMoon + correction - deltaT + 0.5 + VIETNAM_UTC_OFFSET_DAYS);
}

// Mặt Trời đang ở cung nào (0–11, mỗi cung 30°, cung 0 bắt đầu ở Xuân phân) lúc nửa đêm đầu ngày, giờ Việt Nam.
function sunSector(julianDay: number): number {
    const t = (julianDay - 2451545.5 - VIETNAM_UTC_OFFSET_DAYS) / 36525;
    const t2 = t * t;
    const meanAnomaly = 357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
    const meanLongitude = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
    const center =
        (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(meanAnomaly * DEGREE) +
        (0.019993 - 0.000101 * t) * Math.sin(2 * meanAnomaly * DEGREE) +
        0.00029 * Math.sin(3 * meanAnomaly * DEGREE);
    const longitude = (((meanLongitude + center) % 360) + 360) % 360;

    return Math.floor(longitude / 30);
}

const newMoonIndexBefore = (julianDay: number) => Math.floor((julianDay - NEW_MOON_EPOCH_JD) / SYNODIC_MONTH_DAYS);

// Ngày bắt đầu tháng 11 âm (tháng chứa Đông chí) của năm dương lịch `year`.
function eleventhMonthStart(year: number): number {
    const index = newMoonIndexBefore(julianDayNumber(year, 12, 31) + 0.076998695);
    const start = newMoonDay(index);

    return sunSector(start) >= WINTER_SOLSTICE_SECTOR ? newMoonDay(index - 1) : start;
}

// Năm 13 tháng: tháng nhuận là tháng đầu tiên sau tháng 11 mà Mặt Trời không đổi cung.
// Trả về số tháng tính từ tháng 11 tới tháng nhuận.
function leapMonthOffset(eleventhStart: number): number {
    const index = Math.floor((eleventhStart - NEW_MOON_EPOCH_JD) / SYNODIC_MONTH_DAYS + 0.5);
    let offset = 1;
    let sector = sunSector(newMoonDay(index + offset));
    let previous: number;

    do {
        previous = sector;
        offset += 1;
        sector = sunSector(newMoonDay(index + offset));
    } while (sector !== previous && offset < 14);

    return offset - 1;
}

export function lunarDateOf(date: Date): LunarDate {
    const solarYear = date.getFullYear();
    const day = julianDayNumber(solarYear, date.getMonth() + 1, date.getDate());

    const index = newMoonIndexBefore(day);
    let monthStart = newMoonDay(index + 1);
    if (monthStart > day) monthStart = newMoonDay(index);

    let eleventhStart = eleventhMonthStart(solarYear);
    let nextEleventhStart = eleventhStart;
    let year: number;
    if (eleventhStart >= monthStart) {
        year = solarYear;
        eleventhStart = eleventhMonthStart(solarYear - 1);
    } else {
        year = solarYear + 1;
        nextEleventhStart = eleventhMonthStart(solarYear + 1);
    }

    const monthsSinceEleventh = Math.floor((monthStart - eleventhStart) / 29);
    let month = monthsSinceEleventh + 11;
    let isLeapMonth = false;

    if (nextEleventhStart - eleventhStart > 365) {
        const leapOffset = leapMonthOffset(eleventhStart);
        if (monthsSinceEleventh >= leapOffset) {
            month = monthsSinceEleventh + 10;
            isLeapMonth = monthsSinceEleventh === leapOffset;
        }
    }

    if (month > 12) month -= 12;
    if (month >= 11 && monthsSinceEleventh < 4) year -= 1;

    return { day: day - monthStart + 1, month, year, isLeapMonth };
}

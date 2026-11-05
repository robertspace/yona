import { t } from '../i18n';

// Tên và mô tả một kiểu không gian theo khoá của nó (net-cafe → THEATER.VENUES.NET_CAFE).
const venueKeyPath = (venueKey: string) => `THEATER.VENUES.${venueKey.toUpperCase().replace(/-/g, '_')}`;

export const venueName = (venueKey: string) => t(`${venueKeyPath(venueKey)}.NAME`);

export const venueDescription = (venueKey: string) => t(`${venueKeyPath(venueKey)}.DESCRIPTION`);

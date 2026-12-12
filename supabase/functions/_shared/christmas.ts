export const CHRISTMAS_START = Date.parse('2026-12-01T00:00:00Z');
export const CHRISTMAS_END = Date.parse('2027-01-08T00:00:00Z');
export const PLUS_OFFER_END = Date.parse('2027-01-02T00:00:00Z');
export const PLUS_REGULAR_CENTS = 199;
export const PLUS_OFFER_CENTS = 99;
export const CHRISTMAS_COUPON = 'mLA7rEl9';
export const isChristmasSeason = (now = Date.now()) => now >= CHRISTMAS_START && now < CHRISTMAS_END;
export const isChristmasOffer = (now = Date.now()) => now >= CHRISTMAS_START && now < PLUS_OFFER_END;
export const plusFirstMonthCents = (now = Date.now()) => isChristmasOffer(now) ? PLUS_OFFER_CENTS : PLUS_REGULAR_CENTS;

/** 이 폰의 시간대입니다. 예: `Asia/Seoul` */
export const phoneTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

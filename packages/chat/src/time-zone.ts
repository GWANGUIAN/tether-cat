/** 지금 쓰는 기기의 시간대입니다. 예: `Asia/Seoul` */
export const deviceTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

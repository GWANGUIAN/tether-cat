/** 핸드셰이크가 이 시간 안에 끝나지 않으면 새로 연결합니다. */
export const HANDSHAKE_TIMEOUT_MS = 10_000;
/** 이 시간 동안 받은 것이 없으면 폰이 PC가 살아 있는지 확인합니다. */
export const PING_AFTER_MS = 25_000;
/** 확인한 뒤 이 시간 안에 아무것도 받지 못하면 끊긴 것으로 봅니다. */
export const PONG_TIMEOUT_MS = 10_000;
/** PC는 폰의 확인이 두 번 넘게 빠지면 폰이 떠난 것으로 봅니다. */
export const PHONE_SILENCE_MS = 2 * (PING_AFTER_MS + PONG_TIMEOUT_MS) + 5_000;
export const REQUEST_TIMEOUT_MS = 30_000;

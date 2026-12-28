import { protocolVersionSchema } from '@tethercat/protocol';
import { z } from 'zod';

/** 재연결 핸드셰이크에 담아 서로 보냅니다. 버전이 다르면 다른 메시지를 읽기 전에 멈춥니다. */
export const reconnectHelloSchema = z.object({ protocolVersion: protocolVersionSchema });

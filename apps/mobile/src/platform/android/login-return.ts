import { App } from '@capacitor/app';
import { type ConnectorLoginAnswer, connectorLoginAnswerSchema } from '@tethercat/protocol';

/** 매니페스트의 App Links와 같은 주소입니다. */
const RETURN_URL = 'https://app.tethercat.app/connect';

/** 브라우저에서 로그인을 마치고 앱으로 돌아온 주소를 읽습니다. 주소는 기록하지 않습니다. */
export const listenForLogins = (listener: (answer: ConnectorLoginAnswer) => void) =>
  App.addListener('appUrlOpen', ({ url }) => {
    const answer = readAnswer(url);
    if (answer) listener(answer);
  });

function readAnswer(address: string): ConnectorLoginAnswer | undefined {
  if (!URL.canParse(address)) return undefined;
  const { origin, pathname, searchParams } = new URL(address);
  if (`${origin}${pathname}` !== RETURN_URL) return undefined;
  const values = ['state', 'code', 'iss', 'error'].flatMap((name) => {
    const value = searchParams.get(name);
    return value === null || value === '' ? [] : [[name, value] as const];
  });
  return connectorLoginAnswerSchema.safeParse(Object.fromEntries(values)).data;
}

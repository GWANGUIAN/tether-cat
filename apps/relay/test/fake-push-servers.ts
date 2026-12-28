/** 시험에서 실제 푸시 서버를 부르지 않게 `fetch`를 바꿉니다. 받은 요청을 그대로 돌려줄 수 있습니다. */
export interface PushedRequest {
  url: string;
  headers: Record<string, string>;
  /** 본문을 base64로 적은 것입니다. */
  body: string;
}

const PUSH_HOST = /(^|\.)(googleapis\.com|push\.apple\.com)$/;

const requests: PushedRequest[] = [];
let answers: { status: number; body: string }[] = [];

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const { hostname } = new URL(request.url);
  if (!PUSH_HOST.test(hostname)) throw new Error(`허용하지 않은 요청: ${hostname}`);
  if (hostname === 'oauth2.googleapis.com') {
    return Response.json({ access_token: 'fake-access-token', expires_in: 3600 });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  requests.push({
    url: request.url,
    headers: Object.fromEntries(request.headers),
    body: btoa(String.fromCharCode(...bytes)),
  });
  const answer = answers.shift() ?? { status: 200, body: '{}' };
  return new Response(answer.body, { status: answer.status });
};

/** 지금까지 받은 요청을 꺼내고 비웁니다. */
export const takePushes = () => requests.splice(0);

/** 다음 요청부터 차례로 돌려줄 답입니다. 다 쓰면 성공으로 답합니다. */
export const setPushAnswers = (next: typeof answers) => {
  answers = next;
};

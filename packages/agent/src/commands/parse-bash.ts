import { type ShellCommand, UnreadableCommandError, type Word } from './shell-command.js';

/**
 * Bash 명령을 프로그램마다 나눕니다. `$(…)` 안의 명령도 함께 돌려줍니다. 변수, 반복문, 괄호처럼
 * 결과를 미리 알 수 없는 문법은 던집니다.
 */
export function parseBash(source: string): ShellCommand[] {
  const parser = new BashParser(source);
  parser.parseList(false);
  return parser.commands;
}

type RedirectTo = 'reads' | 'writes' | 'appends';

interface Heredoc {
  command: ShellCommand;
  end: string;
  /** 끝을 알리는 말을 따옴표로 감싸면 내용을 그대로 넘깁니다. */
  isLiteral: boolean;
  stripsTabs: boolean;
}

const emptyCommand = (): ShellCommand => ({ words: [], reads: [], writes: [], appends: [] });

class BashParser {
  readonly commands: ShellCommand[] = [];
  readonly #source: string;
  #at = 0;
  #heredocs: Heredoc[] = [];

  constructor(source: string) {
    // 줄 끝의 CR은 Bash에서 낱말의 일부가 됩니다. 화면과 다르게 실행되므로 CRLF만 받습니다.
    this.#source = source.replaceAll('\r\n', '\n');
    // oxlint-disable-next-line no-control-regex
    if (/[\u0000-\u0008\u000b-\u001f]/.test(this.#source)) throw unreadable();
  }

  /** `isNested`면 닫는 괄호까지 읽습니다. */
  parseList(isNested: boolean): void {
    let command = emptyCommand();
    const finish = () => {
      const { words, reads, writes, appends } = command;
      if (words.length + reads.length + writes.length + appends.length > 0) {
        this.commands.push(command);
      }
      command = emptyCommand();
    };
    while (this.#at < this.#source.length) {
      const rest = this.#source.slice(this.#at);
      const char = rest.charAt(0);
      if (char === ' ' || char === '\t') {
        this.#at += 1;
      } else if (rest.startsWith('\\\n')) {
        this.#at += 2;
      } else if (char === '\n') {
        this.#at += 1;
        this.#readHeredocs();
        finish();
      } else if (char === '#') {
        const end = rest.indexOf('\n');
        this.#at += end === -1 ? rest.length : end;
      } else if (/^(&&|\|\||;(?!;)|\|(?![&]))/.test(rest)) {
        this.#at += rest.startsWith('&&') || rest.startsWith('||') ? 2 : 1;
        finish();
      } else if (char === ')' && isNested) {
        this.#at += 1;
        if (this.#heredocs.length > 0) throw unreadable();
        finish();
        return;
      } else if (!this.#readRedirect(command, rest)) {
        command.words.push(this.#readWord());
      }
    }
    if (isNested || this.#heredocs.length > 0) throw unreadable();
    finish();
  }

  /** 낱말로 시작하지 않는 기호를 읽습니다. */
  #readRedirect(command: ShellCommand, rest: string): boolean {
    // `2>&1`처럼 이미 열린 출력끼리 잇는 것입니다.
    const duplicate = /^\d?>&[12](?![^\s;|&)])/.exec(rest);
    if (duplicate) {
      this.#at += duplicate[0].length;
      return true;
    }
    const heredoc = /^<<(-?)[ \t]*(?:'([\w.-]+)'|"([\w.-]+)"|([\w.-]+))(?=[\s;|&)]|$)/.exec(rest);
    if (heredoc) {
      const [matched, dash, single, double, bare = ''] = heredoc;
      const literal = single ?? double;
      this.#at += matched.length;
      this.#heredocs.push({
        command,
        end: literal ?? bare,
        isLiteral: literal !== undefined,
        stripsTabs: dash === '-',
      });
      return true;
    }
    const redirect = /^(?:(?:\d|&)?>>|(?:\d|&)?>\|?|0?<)(?![<>&(])/.exec(rest);
    if (!redirect) return false;
    this.#at += redirect[0].length;
    while (/[ \t]/.test(this.#source.charAt(this.#at))) this.#at += 1;
    command[redirectTo(redirect[0])].push(this.#readWord());
    return true;
  }

  #readWord(): Word {
    const word: Word = { text: '', isDynamic: false, isGlob: false };
    const start = this.#at;
    while (this.#at < this.#source.length) {
      const char = this.#source.charAt(this.#at);
      const next = this.#source.charAt(this.#at + 1);
      if (/[\s;|)]/.test(char)) break;
      if (char === '&' && next === '&') break;
      if (char === '>' || char === '<') {
        // `a2>b`에서 `a2`는 낱말입니다. 숫자만 있으면 `#readRedirect`가 먼저 읽습니다.
        break;
      }
      if (char === "'") {
        const end = this.#source.indexOf("'", this.#at + 1);
        if (end === -1) throw unreadable();
        word.text += this.#source.slice(this.#at + 1, end);
        this.#at = end + 1;
      } else if (char === '"') {
        this.#at += 1;
        this.#readDoubleQuoted(word);
      } else if (char === '\\') {
        if (next === '') throw unreadable();
        if (next !== '\n') word.text += next;
        this.#at += 2;
      } else if (char === '$') {
        this.#readDollar(word, /^([?\s/|]|$)/);
      } else if (/[`({}&!]/.test(char) && !this.#isPlainSymbol(char, next, word)) {
        throw unreadable();
      } else if (char === '[' && !(word.text === '' && /\s/.test(next))) {
        throw unreadable();
      } else {
        if (char === '*' || char === '?') word.isGlob = true;
        word.text += char;
        this.#at += 1;
      }
    }
    // 읽을 수 없는 기호에서 멈춰 있지 않게 합니다.
    if (this.#at === start) throw unreadable();
    return word;
  }

  /** `stash@{0}`과 낱말 안의 `!`는 그대로 글자입니다. */
  #isPlainSymbol(char: string, next: string, { text }: Word): boolean {
    if (char === '!') return text !== '' || !/^\s?$/.test(next);
    if (char === '{') return text.endsWith('@') && /^\{\w+\}/.test(this.#source.slice(this.#at));
    return char === '}' && /@\{\w+$/.test(text);
  }

  #readDoubleQuoted(word: Word): void {
    for (;;) {
      const char = this.#source.charAt(this.#at);
      const next = this.#source.charAt(this.#at + 1);
      if (char === '' || char === '`') throw unreadable();
      if (char === '"') {
        this.#at += 1;
        return;
      }
      if (char === '\\' && /[$`"\\\n]/.test(next)) {
        if (next !== '\n') word.text += next;
        this.#at += 2;
      } else if (char === '$') {
        this.#readDollar(word, /^[?\s"/|]/);
      } else {
        word.text += char;
        this.#at += 1;
      }
    }
  }

  /** `literal`은 `$`를 글자로 만드는, 바로 뒤의 문자입니다. */
  #readDollar(word: Word, literal: RegExp): void {
    const rest = this.#source.slice(this.#at + 1);
    if (rest.startsWith('(') && !rest.startsWith('((')) {
      this.#at += 2;
      const outer = this.#heredocs;
      this.#heredocs = [];
      this.parseList(true);
      this.#heredocs = outer;
      word.isDynamic = true;
      return;
    }
    if (!literal.test(rest)) throw unreadable();
    word.text += '$';
    this.#at += 1;
    if (rest.startsWith('?')) {
      word.text += '?';
      this.#at += 1;
    }
  }

  /** 명령이 끝난 다음 줄부터 내용이 이어집니다. */
  #readHeredocs(): void {
    for (const { command, end, isLiteral, stripsTabs } of this.#heredocs.splice(0)) {
      const lines: string[] = [];
      for (;;) {
        if (this.#at >= this.#source.length) throw unreadable();
        const newline = this.#source.indexOf('\n', this.#at);
        const raw = this.#source.slice(this.#at, newline === -1 ? undefined : newline);
        this.#at = newline === -1 ? this.#source.length : newline + 1;
        const line = stripsTabs ? raw.replace(/^\t+/, '') : raw;
        if (line === end) break;
        lines.push(line);
      }
      const body = lines.join('\n');
      if (!isLiteral && /[$`\\]/.test(body)) throw unreadable();
      command.stdin = body;
    }
  }
}

function redirectTo(operator: string): RedirectTo {
  if (operator.includes('>>')) return 'appends';
  return operator.includes('>') ? 'writes' : 'reads';
}

const unreadable = () => new UnreadableCommandError();

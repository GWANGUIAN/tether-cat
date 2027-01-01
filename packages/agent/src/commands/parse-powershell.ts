import { type ShellCommand, UnreadableCommandError, type Word } from './shell-command.js';

/** 구문을 만드는 문자입니다. 변수, 스크립트 블록, 호출 연산자를 모두 받지 않습니다. */
const SYNTAX = /[$(){}@&`<[\]]/;
/** PowerShell은 모양이 비슷한 따옴표와 붙임표도 같은 기호로 읽습니다. */
const LOOKALIKES = /[\u2013-\u2015\u2018-\u201f]/;
const CONSTANT = /^\$(null|true|false)(?![\w:.[])/i;

/** PowerShell 명령을 프로그램마다 나눕니다. 모르는 문법은 던집니다. */
export function parsePowerShell(source: string): ShellCommand[] {
  // oxlint-disable-next-line no-control-regex
  if (LOOKALIKES.test(source) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(source)) {
    throw new UnreadableCommandError();
  }
  const commands: ShellCommand[] = [];
  let command: ShellCommand = { words: [], reads: [], writes: [], appends: [] };
  let at = 0;
  const finish = () => {
    const { words, writes, appends } = command;
    if (words.length + writes.length + appends.length > 0) commands.push(command);
    command = { words: [], reads: [], writes: [], appends: [] };
  };
  const readWord = () => {
    const { word, length } = parseWord(source.slice(at));
    at += length;
    return word;
  };
  while (at < source.length) {
    const rest = source.slice(at);
    const separator = /^(&&|\|\||[;|\n])/.exec(rest);
    const merge = /^[2-6*]>&1(?=[\s;|]|$)/.exec(rest);
    const redirect = /^[2-6*]?(>>|>)(?![>&])/.exec(rest);
    if (/^[ \t\r]/.test(rest)) {
      at += 1;
    } else if (separator) {
      at += separator[0].length;
      finish();
    } else if (rest.startsWith('#')) {
      const end = rest.indexOf('\n');
      at += end === -1 ? rest.length : end;
    } else if (merge) {
      at += merge[0].length;
    } else if (redirect) {
      at += redirect[0].length;
      at += /^[ \t]*/.exec(source.slice(at))?.[0].length ?? 0;
      command[redirect[1] === '>>' ? 'appends' : 'writes'].push(readWord());
    } else {
      command.words.push(readWord());
    }
  }
  finish();
  return commands;
}

function parseWord(source: string): { word: Word; length: number } {
  const word: Word = { text: '', isDynamic: false, isGlob: false };
  let at = 0;
  while (at < source.length) {
    const char = source.charAt(at);
    const constant = CONSTANT.exec(source.slice(at));
    if (/[\s;|>]/.test(char)) break;
    if (constant) {
      word.text += constant[0].toLowerCase();
      at += constant[0].length;
    } else if (char === "'" || char === '"') {
      const isSingle = char === "'";
      const pattern = isSingle ? /^'((?:[^']|'')*)'/ : /^"([^"$`]*)"(?!")/;
      const quoted = pattern.exec(source.slice(at));
      if (!quoted) throw new UnreadableCommandError();
      const text = quoted[1] ?? '';
      word.text += isSingle ? text.replaceAll("''", "'") : text;
      at += quoted[0].length;
    } else if (SYNTAX.test(char)) {
      throw new UnreadableCommandError();
    } else {
      if (char === '*' || char === '?') word.isGlob = true;
      word.text += char;
      at += 1;
    }
  }
  if (at === 0) throw new UnreadableCommandError();
  return { word, length: at };
}

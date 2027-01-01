import { developerPrograms } from './developer-programs.js';
import { always, harmless, type ProgramRule, type ProgramRules, sameRule } from './program-rule.js';

const textOnly: ProgramRule = (args, scope) => {
  scope.text(...args);
  return undefined;
};

const newItem: ProgramRule = (args, scope) => {
  let kind = '';
  for (const [index, { text }] of args.entries()) {
    if (/^-(itemtype|type)$/i.test(text)) kind = args[index + 1]?.text ?? '';
    else if (text.startsWith('-') && !/^-path$/i.test(text)) return 'unknown';
  }
  if (!/^(file|directory)$/i.test(kind)) return 'unknown';
  scope.text(...args.filter(({ text }) => text === kind));
  return undefined;
};

const web: ProgramRule = (args, scope) => {
  for (const [index, arg] of args.entries()) {
    const previous = args[index - 1]?.text ?? '';
    if (/^-outfile$/i.test(previous)) scope.creates(arg);
    else if (/^https?:\/\//.test(arg.text)) scope.text(arg);
    else if (!/^-(uri|outfile|usebasicparsing)$/i.test(arg.text)) return 'sends';
  }
  return undefined;
};

/** 별칭이 Bash의 프로그램과 이름만 같고 다르게 동작하는 것이 많아 표를 따로 둡니다. */
export const powershellPrograms: ProgramRules = {
  ...developerPrograms,
  ...sameRule(
    'get-childitem gci ls dir get-content gc cat type measure-object measure select-object select ' +
      'sort-object sort where-object where format-table ft format-list fl out-string out-null test-path ' +
      'resolve-path split-path join-path get-location gl pwd get-item gi get-process ps gps get-service ' +
      'get-filehash compare-object diff convertto-json convertfrom-json get-command gcm group-object ' +
      'get-unique start-sleep sleep whoami',
    harmless,
  ),
  ...sameRule('mkdir md', harmless),
  ...sameRule('write-output echo write write-host get-date', textOnly),
  ...sameRule('select-string sls', (args, scope) => {
    const index = args.findIndex(({ text }) => /^-pattern$/i.test(text));
    const pattern = args[index + 1];
    if (pattern && !(index === -1 && pattern.text.startsWith('-'))) scope.text(pattern);
    return undefined;
  }),
  ...sameRule('new-item ni', newItem),
  ...sameRule('invoke-webrequest iwr invoke-restmethod irm wget', web),
  'curl.exe': (args, scope) => developerPrograms.curl?.(args, scope),
  ...sameRule('set-location sl cd chdir', (args, scope) => {
    const [folder] = args;
    if (!folder || args.length > 1 || folder.text.startsWith('-')) return 'outside';
    scope.enters(folder);
    return undefined;
  }),
  ...sameRule(
    'remove-item ri clear-content clc clear-item remove-itemproperty rp',
    always('deletes'),
  ),
  ...sameRule(
    'set-content out-file add-content ac copy-item copy cpi cp move-item move mi mv rename-item ren ' +
      'rni tee-object tee',
    always('overwrites'),
  ),
  ...sameRule(
    'set-itemproperty sp new-itemproperty stop-process spps start-service stop-service restart-service ' +
      'set-service restart-computer stop-computer set-executionpolicy set-acl register-scheduledtask ' +
      'install-module install-package',
    always('system'),
  ),
  ...sameRule('start-process saps invoke-item ii', always('screen')),
  ...sameRule(
    'invoke-expression iex invoke-command icm start-job foreach-object foreach import-module ipmo add-type',
    always('hidden'),
  ),
  'send-mailmessage': always('sends'),
};

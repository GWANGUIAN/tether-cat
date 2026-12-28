/** 화면에 보이는 이름입니다. 홈 화면의 이름은 안드로이드의 `values`와 `values-ko`에 있습니다. */
export const appName = /^ko\b/i.test(navigator.language) ? '테더캣' : 'TetherCat';

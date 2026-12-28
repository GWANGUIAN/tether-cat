/**
 * 메뉴와 선택 상자가 열려 있는 스토리에만 씁니다.
 *
 * Radix는 열려 있는 동안 뒤쪽을 `aria-hidden`으로 숨기고 포커스를 안에 가둡니다. 뒤쪽 버튼으로는
 * 포커스가 갈 수 없지만, axe는 버튼이 남아 있다는 것만 보고 오류로 판단합니다.
 */
export const openPopupA11y = {
  a11y: { config: { rules: [{ id: 'aria-hidden-focus', enabled: false }] } },
};

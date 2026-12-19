export function canShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function copyText(text, fallbackTextarea) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 아래 대체 방법 시도 */ }
  try {
    const previous = fallbackTextarea.value;
    fallbackTextarea.value = text;
    fallbackTextarea.focus();
    fallbackTextarea.select();
    const ok = document.execCommand?.('copy');
    fallbackTextarea.value = previous;
    return Boolean(ok);
  } catch {
    return false;
  }
}

export async function shareText(text, title = '어르신 지원금 쉽게 찾기') {
  try {
    await navigator.share({ title, text });
    return 'shared';
  } catch (error) {
    return error?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

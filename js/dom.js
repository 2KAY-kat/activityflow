export function escapeHtml(value) {
  if (value === null || value === undefined) return '';

  const element = document.createElement('div');
  element.textContent = String(value);
  return element.innerHTML;
}

export function setLoading(button, isLoading) {
  if (!button) return;

  button.classList.toggle('btn-loading', isLoading);
  button.disabled = isLoading;
}

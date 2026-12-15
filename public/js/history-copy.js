const button = document.getElementById('history-copy');
const source = document.getElementById('history-plain');

if (button && source && navigator.clipboard) {
  button.addEventListener('click', async () => {
    const original = button.textContent;
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
    } catch (error) {
      button.textContent = 'Copy failed';
    }
    setTimeout(() => {
      button.textContent = original;
    }, 2000);
  });
}

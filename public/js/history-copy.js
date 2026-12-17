function copyMethod(env) {
  if (env.clipboard && env.secure) return 'clipboard';
  if (env.execCommand) return 'textarea';
  return 'none';
}

function copyWithTextarea(doc, text) {
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  doc.body.appendChild(area);
  area.focus();
  area.select();
  let copied;
  try {
    copied = doc.execCommand('copy');
  } catch (error) {
    copied = false;
  }
  doc.body.removeChild(area);
  if (!copied) throw new Error('copy failed');
}

function installHistoryCopy(doc, env) {
  const button = doc.getElementById('history-copy');
  const source = doc.getElementById('history-plain');
  if (!button || !source) return;
  const method = copyMethod(env);
  if (method === 'none') {
    button.hidden = true;
    button.disabled = true;
    return;
  }
  button.addEventListener('click', async () => {
    const original = button.textContent;
    try {
      if (method === 'clipboard') await env.writeText(source.textContent);
      else copyWithTextarea(doc, source.textContent);
      button.textContent = 'Copied';
    } catch (error) {
      button.textContent = 'Copy failed';
    }
    setTimeout(() => {
      button.textContent = original;
    }, 2000);
  });
}

if (typeof document !== 'undefined') {
  installHistoryCopy(document, {
    clipboard: Boolean(navigator.clipboard && navigator.clipboard.writeText),
    secure: window.isSecureContext === true,
    execCommand:
      typeof document.execCommand === 'function' && document.queryCommandSupported
        ? document.queryCommandSupported('copy') !== false
        : typeof document.execCommand === 'function',
    writeText(text) {
      return navigator.clipboard.writeText(text);
    }
  });
}

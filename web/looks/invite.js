// Keep focus and the selection if a poll repeats the same invitation.
export function invite(footer, ask, off) {
  const old = footer.querySelector('.invite');
  if (old?.querySelector('code').textContent === ask) return;
  old?.remove();
  if (!ask) return;
  const box = document.createElement('div');
  box.className = 'invite';
  footer.prepend(box);
  function add(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    box.append(el);
    return el;
  }
  if (off) add('p', 'This project’s look is turned off. To bring it back, run this command.');
  else {
    add('p', 'This page has a plain look made from the project’s name.');
    add('h2', 'Have a look made');
    add('p', 'Paste this to your own coding agent. It uses your agent and some of its tokens.');
  }
  const code = add('code',ask);
  const button = add('button','Copy');
  button.type = 'button';
  button.setAttribute('aria-label',off ? 'Copy command to turn the look on' : 'Copy request for your agent');
  const status = add('span','');
  status.setAttribute('role','status');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(ask);
      status.textContent = 'Copied';
    } catch {
      window.getSelection().selectAllChildren(code);
      status.textContent = 'Text selected. Press Ctrl+C or ⌘C to copy.';
    }
  };
}

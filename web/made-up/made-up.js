import { $, esc, put } from '../page.js';

export const order = 5;
export const home = d => project(d.projects[0]);

// Results also open in a dialog outside the main page.
const localLinks = new MutationObserver(() => {
  for (const link of document.querySelectorAll('a[href^="https://example.com/"]')) {
    link.href = '#made-up';
    link.removeAttribute('target');
    link.onclick = event => {
      event.preventDefault();
      const note = 'This is an example link. It goes nowhere.';
      const status = $('box').open ? link.parentElement : $('made-up').querySelector('[role=status]');
      if ($('box').open) status.replaceChildren(note);
      else status.textContent = note;
    };
  }
});

export function project(data) {
  if (!data?.madeUp) {
    localLinks.disconnect();
    $('made-up')?.remove();
    return;
  }
  localLinks.observe(document.body, { childList:true, subtree:true });
  const { command } = data.madeUp;
  put('made-up', `<span><strong>These projects are made up.</strong> Stop the demo with Ctrl+C to remove them. If any are left behind, run</span>
    <code>${esc(command)}</code><button type="button" aria-label="Copy the removal command">Copy</button><span role="status"></span>`);
  const line = $('made-up'), status = line.querySelector('[role=status]');
  line.querySelector('button').onclick = async () => {
    try {
      await navigator.clipboard.writeText(command);
      status.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(line.querySelector('code'));
      status.textContent = 'Selected. Press Ctrl+C or ⌘C to copy.';
    }
  };
}

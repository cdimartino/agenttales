import { put } from '../page.js';
import { askForm, canSay } from '../ask/form.js';

export const order = 60;

export function project(d, typing) {
  if (!typing) put('feedback', canSay() ? `<h2>Say what you think</h2>${askForm(null, 'Your feedback')}` : '');
}

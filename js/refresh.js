'use strict';

// Ported from the live site: grouped header menu (<details class="nav-group">) and ?service= preselect on the booking form.

(() => {
  const navigation = document.querySelector('#mainNav');
  const groups = [...(navigation?.querySelectorAll('.nav-group') || [])];

  for (const group of groups) {
    group.addEventListener('toggle', () => {
      if (group.open) groups.filter(other => other !== group).forEach(other => { other.open = false; });
    });
  }
  document.addEventListener('pointerdown', event => {
    if (!navigation?.contains(event.target)) groups.forEach(group => { group.open = false; });
  });
  navigation?.addEventListener('keydown', event => {
    const open = groups.find(group => group.open && group.contains(event.target));
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      open.open = false;
      open.querySelector('summary').focus();
    }
  });

  const service = new URLSearchParams(location.search).get('service');
  const select = document.querySelector('#bookingForm #service');
  if (select && [...select.options].some(option => option.value === service)) select.value = service;

  // Visit counting and public reviews are handled by js/engagement.js on this site.
})();

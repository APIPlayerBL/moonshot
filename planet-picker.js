import { createPlanetPreviewRenderer } from './planet-models.js';
import { requirementText, calibrationText } from './planet-picker-data.js';

export function createPlanetPicker({ onSelect, onClose } = {}) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'planet-picker-hud-button'; button.textContent = 'Планеты M';
  button.setAttribute('aria-keyshortcuts', 'M'); button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
  const dialog = document.createElement('dialog');
  dialog.className = 'planet-picker';
  dialog.setAttribute('aria-labelledby', 'planet-picker-title');
  dialog.innerHTML = `<header class="planet-picker-header"><h2 id="planet-picker-title">Выбор планеты</h2><button class="planet-picker-close" type="button" aria-label="Закрыть">×</button></header><div class="planet-picker-content"><label class="planet-picker-group">Система <select aria-label="Выбрать систему"></select></label><div class="planet-picker-grid"></div></div>`;
  document.body.append(dialog);
  const select = dialog.querySelector('select');
  const grid = dialog.querySelector('.planet-picker-grid');
  const closeButton = dialog.querySelector('.planet-picker-close');
  let preview = null;
  let groups = [], current, target, previousFocus;
  function render() {
    const group = groups[Number(select.value)];
    grid.replaceChildren();
    for (const planet of group?.planets || []) {
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'planet-picker-card';
      card.disabled = planet.selectable === false;
      if (planet.id === current) card.classList.add('is-current');
      if (planet.id === target) card.classList.add('is-target');
      const model = document.createElement('div'); model.className = 'planet-preview'; model.dataset.planetId = planet.id;
      const name = document.createElement('strong'); name.textContent = planet.label;
      const status = document.createElement('span'); status.className = 'planet-picker-status';
      const labels = [];
      const description = String(planet.status || '');
      if (planet.id === current && !/текущ/i.test(description)) labels.push('Текущая');
      if (planet.id === target && !/цел[ьиь]/i.test(description)) labels.push('Цель');
      if (description) labels.push(description);
      status.textContent = labels.join(' · ');
      card.append(model, name, status);
      if (planet.required) {
        const requirement = document.createElement('span');
        requirement.className = 'planet-picker-requirement';
        requirement.textContent = requirementText(planet.required);
        card.append(requirement);
      }
      if (planet.calibration) {
        const calibration = document.createElement('span');
        calibration.className = 'planet-picker-requirement';
        calibration.textContent = calibrationText(planet.calibration);
        card.append(calibration);
      }
      card.addEventListener('click', () => { if (onSelect?.(planet.id)) dialog.close(); });
      grid.append(card);
    }
    dialog.querySelector('.planet-picker-content').scrollTop = 0;
    preview?.refresh();
  }
  select.addEventListener('change', render);
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { preview?.dispose(); preview = null; button.setAttribute('aria-expanded', 'false'); previousFocus?.focus?.(); onClose?.(); });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button:not(:disabled), select:not(:disabled)')];
    if (!controls.length) return;
    if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
    else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
  });
  return {
    button,
    get isOpen() { return dialog.open; },
    open(nextGroups, nextCurrent, nextTarget, progression) {
      groups = nextGroups || []; current = nextCurrent; target = nextTarget;
      previousFocus = document.activeElement;
      select.replaceChildren(...groups.map((group, index) => { const option = document.createElement('option'); option.value = index; option.textContent = group.label; return option; }));
      let note = dialog.querySelector('.planet-picker-note');
      if (!note) {
        note = document.createElement('p');
        note.className = 'planet-picker-note';
        grid.before(note);
      }
      note.textContent = requirementText(progression) + ' · Дальние миры приносят больше монет, но редкие звери и модификаторы встречаются реже.';
      let activeIndex = groups.findIndex(group => group.planets?.some(planet => planet.id === target));
      if (activeIndex < 0) activeIndex = groups.findIndex(group => group.planets?.some(planet => planet.id === current));
      select.value = String(Math.max(0, activeIndex)); render();
      if (!dialog.open) dialog.showModal();
      button.setAttribute('aria-expanded', 'true');
      if (!preview) preview = createPlanetPreviewRenderer(grid);
      preview.refresh(); closeButton.focus();
    },
    close() { if (dialog.open) dialog.close(); }
  };
}


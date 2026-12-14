document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('[data-speaker-filters]');
  if (!form) return;

  const locationSelect = form.querySelector('[data-speaker-location]');
  const yearSelect = form.querySelector('[data-speaker-year]');
  const sections = [...document.querySelectorAll('[data-speaker-event]')];
  const empty = document.querySelector('[data-speaker-empty]');
  const validLocations = new Set([...locationSelect.options].map(option => option.value));
  const validYears = new Set([...yearSelect.options].map(option => option.value));
  const params = new URLSearchParams(window.location.search);
  const initialLocation = params.get('location');
  const initialYear = params.get('year');

  if (initialLocation && validLocations.has(initialLocation)) locationSelect.value = initialLocation;
  if (initialYear && validYears.has(initialYear)) yearSelect.value = initialYear;

  const optionLabel = select => select.options[select.selectedIndex].textContent.trim();

  function render() {
    const location = locationSelect.value;
    const year = yearSelect.value;
    let visibleCount = 0;

    sections.forEach(section => {
      const visible = (location === 'all' || section.dataset.location === location) &&
        (year === 'all' || section.dataset.year === year);
      section.hidden = !visible;
      if (visible) visibleCount += 1;
    });

    empty.hidden = visibleCount !== 0;
    empty.textContent = visibleCount === 0
      ? `There are no results for ${optionLabel(locationSelect)}, ${optionLabel(yearSelect)}`
      : '';

    const nextParams = new URLSearchParams();
    if (location !== 'all') nextParams.set('location', location);
    if (year !== 'all') nextParams.set('year', year);
    const query = nextParams.toString();
    history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }

  form.addEventListener('change', render);
  render();

  document.addEventListener('click', event => {
    const trigger = event.target.closest('.speaker-card .producer-card__trigger');
    if (!trigger) return;
    const dialog = document.getElementById(trigger.getAttribute('aria-controls'));
    if (!dialog) return;
    const role = dialog.querySelector('[data-speaker-role]');
    const title = dialog.querySelector('[data-speaker-event-title]');
    const company = dialog.querySelector('[data-speaker-event-company]');
    role.textContent = trigger.dataset.speakerRole || '';
    role.hidden = !role.textContent;
    title.textContent = trigger.dataset.speakerTitle || '';
    title.hidden = !title.textContent;
    company.textContent = trigger.dataset.speakerCompany || '';
    company.hidden = !company.textContent;
  });
});

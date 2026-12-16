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
  const language = document.documentElement.lang === 'es-MX'
    ? 'es'
    : document.documentElement.lang.split('-')[0];
  const noResultsCopy = {
    es: (location, year) => `No hay resultados para ${location}, ${year}`,
    it: (location, year) => `Non ci sono risultati per ${location}, ${year}`,
    vi: (location, year) => `Không có kết quả cho ${location}, ${year}`,
    en: (location, year) => `There are no results for ${location}, ${year}`
  };

  if (initialLocation && validLocations.has(initialLocation)) locationSelect.value = initialLocation;
  if (initialYear && validYears.has(initialYear)) yearSelect.value = initialYear;

  const optionLabel = select => select.options[select.selectedIndex].textContent.trim();

  function enhanceSelect(select, index) {
    const label = select.closest('label');
    const labelText = label.querySelector('span').textContent.trim();
    const wrapper = document.createElement('div');
    const trigger = document.createElement('button');
    const value = document.createElement('span');
    const listbox = document.createElement('div');
    const listboxId = `speaker-filter-listbox-${index}`;

    wrapper.className = 'speaker-select';
    trigger.className = 'speaker-select__trigger';
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', listboxId);
    trigger.setAttribute('aria-label', labelText);
    value.className = 'speaker-select__value';
    listbox.className = 'speaker-select__menu';
    listbox.id = listboxId;
    listbox.setAttribute('role', 'listbox');
    listbox.setAttribute('aria-label', labelText);
    listbox.hidden = true;

    const optionButtons = [...select.options].map(option => {
      const button = document.createElement('button');
      button.className = 'speaker-select__option';
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.dataset.value = option.value;
      button.textContent = option.textContent;
      listbox.append(button);
      return button;
    });

    const sync = () => {
      value.textContent = optionLabel(select);
      optionButtons.forEach(button => {
        const selected = button.dataset.value === select.value;
        button.setAttribute('aria-selected', String(selected));
        button.classList.toggle('is-selected', selected);
      });
    };

    const close = (restoreFocus = false) => {
      listbox.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      wrapper.classList.remove('is-open');
      if (restoreFocus) trigger.focus();
    };

    const open = () => {
      document.querySelectorAll('.speaker-select.is-open').forEach(other => {
        if (other !== wrapper) other.querySelector('.speaker-select__trigger').click();
      });
      listbox.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      wrapper.classList.add('is-open');
    };

    const focusOption = position => {
      const current = optionButtons.indexOf(document.activeElement);
      const selected = optionButtons.findIndex(button => button.dataset.value === select.value);
      let next = current === -1 ? selected : current;
      if (position === 'next') next = Math.min(next + 1, optionButtons.length - 1);
      if (position === 'previous') next = Math.max(next - 1, 0);
      if (position === 'first') next = 0;
      if (position === 'last') next = optionButtons.length - 1;
      optionButtons[Math.max(next, 0)].focus();
    };

    trigger.append(value, document.createElement('span'));
    trigger.lastElementChild.className = 'speaker-select__chevron';
    wrapper.append(trigger, listbox);
    select.after(wrapper);
    label.classList.add('has-custom-select');
    select.classList.add('speaker-native-select');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    sync();

    trigger.addEventListener('click', () => {
      if (listbox.hidden) open(); else close();
    });

    trigger.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (listbox.hidden) open();
      focusOption(event.key === 'ArrowUp' ? 'previous' : event.key === 'Home' ? 'first' : event.key === 'End' ? 'last' : 'next');
    });

    listbox.addEventListener('keydown', event => {
      const actions = {ArrowDown: 'next', ArrowUp: 'previous', Home: 'first', End: 'last'};
      if (actions[event.key]) {
        event.preventDefault();
        focusOption(actions[event.key]);
      } else if (event.key === 'Escape' || event.key === 'Tab') {
        close(event.key === 'Escape');
      }
    });

    optionButtons.forEach(button => button.addEventListener('click', () => {
      select.value = button.dataset.value;
      sync();
      close(true);
      select.dispatchEvent(new Event('change', {bubbles: true}));
    }));

    select.addEventListener('change', sync);
    document.addEventListener('click', event => {
      if (!wrapper.contains(event.target)) close();
    });
  }

  [locationSelect, yearSelect].forEach(enhanceSelect);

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
      ? (noResultsCopy[language] || noResultsCopy.en)(optionLabel(locationSelect), optionLabel(yearSelect))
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

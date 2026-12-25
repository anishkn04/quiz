// Theme switch for the static study pages; the app has its own in app.js.
const button = document.getElementById('themeToggle');
const sync = () => button.setAttribute('aria-pressed', String(document.documentElement.dataset.theme === 'dark'));
button.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  sync();
  try {
    localStorage.setItem('quiz-theme', theme);
  } catch (error) {
    console.warn('Could not save the selected color theme.', error);
  }
});
sync();

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './public/index.html',
    './public/js/**/*.js'
  ],
  theme: {
    extend: {
      colors: {
        'surface': 'rgb(var(--salis-surface) / <alpha-value>)',
        'surface-dim': 'rgb(var(--salis-surface) / <alpha-value>)',
        'background': 'rgb(var(--salis-surface) / <alpha-value>)',
        'surface-lowest': 'rgb(var(--salis-surface-lowest) / <alpha-value>)',
        'surface-container-lowest': 'rgb(var(--salis-surface-lowest) / <alpha-value>)',
        'surface-container-low': 'rgb(var(--salis-surface-low) / <alpha-value>)',
        'surface-container': 'rgb(var(--salis-surface-container) / <alpha-value>)',
        'surface-container-high': 'rgb(var(--salis-surface-high) / <alpha-value>)',
        'surface-container-highest': 'rgb(var(--salis-surface-highest) / <alpha-value>)',
        'surface-bright': 'rgb(var(--salis-surface-bright) / <alpha-value>)',
        'on-surface': 'rgb(var(--salis-on-surface) / <alpha-value>)',
        'on-background': 'rgb(var(--salis-on-surface) / <alpha-value>)',
        'on-surface-variant': 'rgb(var(--salis-on-surface-variant) / <alpha-value>)',
        'outline': 'rgb(var(--salis-outline) / <alpha-value>)',
        'outline-variant': 'rgb(var(--salis-outline-variant) / <alpha-value>)',
        'primary': 'rgb(var(--salis-primary) / <alpha-value>)',
        'on-primary': 'rgb(var(--salis-on-primary) / <alpha-value>)',
        'primary-container': 'rgb(var(--salis-primary-container) / <alpha-value>)',
        'on-primary-container': 'rgb(var(--salis-on-primary-container) / <alpha-value>)',
        'primary-fixed': 'rgb(var(--salis-primary-fixed) / <alpha-value>)',
        'on-primary-fixed': 'rgb(var(--salis-on-primary-fixed) / <alpha-value>)',
        'tertiary': 'rgb(var(--salis-primary) / <alpha-value>)',
        'tertiary-container': 'rgb(var(--salis-tertiary-container) / <alpha-value>)',
        'secondary': 'rgb(var(--salis-secondary) / <alpha-value>)',
        'on-secondary': 'rgb(var(--salis-on-secondary) / <alpha-value>)',
        'secondary-container': 'rgb(var(--salis-secondary-container) / <alpha-value>)',
        'on-secondary-container': 'rgb(var(--salis-on-secondary) / <alpha-value>)',
        'error': 'rgb(var(--salis-error) / <alpha-value>)',
        'on-error': 'rgb(var(--salis-on-error) / <alpha-value>)',
        'error-container': 'rgb(var(--salis-error-container) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['Cairo', 'Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      }
    }
  },
  plugins: [
    require('tailwindcss-animate')
  ]
};


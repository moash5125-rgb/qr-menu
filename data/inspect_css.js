const fs = require('fs');
const css = fs.readFileSync('data/ethanol_style.css', 'utf8');

// Find :root and .dark variables
const rootVars = css.match(/:root\s*\{[^}]+\}/);
const darkVars = css.match(/\.dark\s*\{[^}]+\}/);
console.log('Root vars:', rootVars ? rootVars[0].substring(0, 500) : 'none');
console.log('Dark vars:', darkVars ? darkVars[0].substring(0, 500) : 'none');

// Find custom font-family
const fonts = css.match(/font-family:[^;]+/g);
console.log('Fonts:', Array.from(new Set(fonts || [])));

// Keyframes
const keyframes = css.match(/@keyframes\s+([a-zA-Z0-9_-]+)/g);
console.log('Keyframes:', Array.from(new Set(keyframes || [])));


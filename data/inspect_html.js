const fs = require('fs');
const html = fs.readFileSync('data/ethanol_sample.html', 'utf8');

// Find major section classes or IDs
const sections = html.match(/<(section|header|nav|aside|footer|main)[^>]*>/g) || [];
console.log('Sections/Containers:', sections);

// Find buttons
const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) || [];
console.log('Button count:', buttons.length);
if (buttons.length > 0) {
  console.log('First 4 buttons:');
  buttons.slice(0, 4).forEach(b => console.log('---', b.replace(/<[^>]+>/g, '').trim()));
}


const fs = require('fs');
const html = fs.readFileSync('data/ethanol_sample.html', 'utf8');

// Find CSS link
const cssMatches = html.match(/href="(\/_next\/static\/[^"]+\.css)"/);
console.log('CSS Match:', cssMatches ? cssMatches[1] : 'none');

// Find text snippets / sections
const cleanText = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
                      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
                      .replace(/<[^>]+>/g, ' ')
                      .replace(/\s+/g, ' ');

console.log('Visible text preview:', cleanText.substring(0, 1500));

